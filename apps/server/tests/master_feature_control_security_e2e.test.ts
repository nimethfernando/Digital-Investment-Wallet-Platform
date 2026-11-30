import assert from 'assert';
import http from 'http';
import express from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../src/lib/prisma';
import { config } from '../src/config';
import apiRoutes from '../src/routes';
import { featureControlService } from '../src/services/featureControl.service';

interface TestResult {
  name: string;
  passed: boolean;
  detail?: string;
}

const results: TestResult[] = [];
function record(name: string, passed: boolean, detail?: string) {
  results.push({ name, passed, detail });
  console.log(`${passed ? '✅ PASS' : '❌ FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

async function httpReq(
  baseUrl: string,
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; body: any; headers: Headers }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers };
}

async function run() {
  const runId = `MFC-E2E-${Date.now().toString().slice(-6)}`;
  console.log(`\n=== Master Feature Control & Secure Admin Access E2E Test (${runId}) ===\n`);

  const adminUser = await prisma.user.findFirst({
    where: { role: 'ADMIN', status: 'ACTIVE', twoFactorEnabled: false },
    select: { id: true, email: true, role: true },
  }) || await prisma.user.findFirst({
    where: { role: 'ADMIN', status: 'ACTIVE' },
    select: { id: true, email: true, role: true },
  });
  const regularUser = await prisma.user.findFirst({
    where: { role: 'USER', status: 'ACTIVE' },
    select: { id: true, email: true, role: true },
  });

  assert(adminUser, 'Active ADMIN user required');
  assert(regularUser, 'Active USER account required');

  const adminToken = jwt.sign(
    { userId: adminUser.id, email: adminUser.email, role: adminUser.role },
    config.jwtSecret,
    { expiresIn: '10m' }
  );
  const userToken = jwt.sign(
    { userId: regularUser.id, email: regularUser.email, role: regularUser.role },
    config.jwtSecret,
    { expiresIn: '10m' }
  );

  // Save current CMS feature config & emergency state to restore 100% cleanly after tests
  const savedV2 = await prisma.cmsSetting.findUnique({ where: { key: 'PLATFORM_FEATURE_CONTROLS_V2' } });
  const savedEm = await prisma.cmsSetting.findUnique({ where: { key: 'PLATFORM_EMERGENCY_KILL_SWITCH_V1' } });

  const app = express();
  app.use(express.json());
  app.use('/api/v1', apiRoutes);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;
  const adminPath = config.adminApiPath.startsWith('/') ? config.adminApiPath : `/${config.adminApiPath}`;

  try {
    // 1. Retired Predictable Admin Routes Return Generic 404 (Never Redirect or Leak)
    const [legacyAdmin, legacyAdministrator, legacyWp] = await Promise.all([
      httpReq(baseUrl, '/admin/feature-controls', { headers: { Authorization: `Bearer ${adminToken}` } }),
      httpReq(baseUrl, '/administrator/users'),
      httpReq(baseUrl, '/wp-admin'),
    ]);
    record(
      '1. Predictable /admin, /administrator, /wp-admin APIs Return Generic 404',
      legacyAdmin.status === 404 && legacyAdministrator.status === 404 && legacyWp.status === 404,
      `/admin=${legacyAdmin.status}, /administrator=${legacyAdministrator.status}, /wp-admin=${legacyWp.status}`
    );

    // 2. Secure Admin API Enforces Auth, RBAC, Security Headers & Anti-CSRF Origin Check
    const [unauthAdmin, userRoleAdmin, csrfBlockedAdmin, validAdminGet] = await Promise.all([
      httpReq(baseUrl, `${adminPath}/feature-controls`),
      httpReq(baseUrl, `${adminPath}/feature-controls`, { headers: { Authorization: `Bearer ${userToken}` } }),
      httpReq(baseUrl, `${adminPath}/feature-controls/toggle`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${adminToken}`,
          Origin: 'https://evil-attacker.example.com',
        },
        body: { featureKey: 'OTC_DESK', status: 'DISABLED', reason: 'CSRF test', confirmedSensitive: true },
      }),
      httpReq(baseUrl, `${adminPath}/feature-controls`, { headers: { Authorization: `Bearer ${adminToken}` } }),
    ]);
    const hasNoIndex = String(validAdminGet.headers.get('x-robots-tag') || '').includes('noindex');
    record(
      '2. Secure Admin API Auth, RBAC, Anti-CSRF Origin Guard & NoIndex Headers',
      unauthAdmin.status === 401 &&
        userRoleAdmin.status === 403 &&
        csrfBlockedAdmin.status === 403 &&
        validAdminGet.status === 200 &&
        hasNoIndex,
      `unauth=${unauthAdmin.status}, nonAdmin=${userRoleAdmin.status}, csrf=${csrfBlockedAdmin.status}, validAdmin=${validAdminGet.status}, noindex=${hasNoIndex}`
    );

    // 3. Parent -> Child Hierarchical Cascade Enforcement (Disable OTC_DESK -> blocks OTC_BUY, OTC_CREATE_REQUEST & GET /otc/desks)
    await featureControlService.toggleFeature({
      featureKey: 'OTC_DESK',
      status: 'MAINTENANCE',
      reason: `${runId}: OTC maintenance test`,
      internalNote: 'Private admin-only internal note',
      incidentRef: runId,
      adminId: adminUser.id,
      ipAddress: '127.0.0.1',
    });

    const [otcDesksRes, otcQuoteRes, publicFlagsRes] = await Promise.all([
      httpReq(baseUrl, '/otc/desks', { headers: { Authorization: `Bearer ${userToken}` } }),
      httpReq(baseUrl, '/otc/quote', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userToken}` },
        body: { deskId: 'x', tradeType: 'BUY_USDT', cryptoCurrency: 'USDT', fiatCurrency: 'USD', amount: 100 },
      }),
      httpReq(baseUrl, '/cms/feature-flags', { headers: { Authorization: `Bearer ${userToken}` } }),
    ]);
    const otcBuyFlag = publicFlagsRes.body?.data?.featureMap?.OTC_BUY;
    const otcDeskFlag = publicFlagsRes.body?.data?.featureMap?.OTC_DESK;
    record(
      '3. Parent -> Child Hierarchy Cascade + API Enforcement + Public Note Stripping',
      otcDesksRes.status === 503 &&
        otcQuoteRes.status === 503 &&
        otcBuyFlag?.effectiveEnabled === false &&
        otcBuyFlag?.inheritedFromParent === 'OTC_DESK' &&
        otcDeskFlag?.internalNote === null,
      `desks=${otcDesksRes.status}, quote=${otcQuoteRes.status}, childInherited=${otcBuyFlag?.inheritedFromParent}, internalNoteHidden=${otcDeskFlag?.internalNote === null}`
    );

    // 4. Granular Sub-Feature Control (Restore OTC_DESK, disable only P2P_BUY -> P2P_SELL remains enabled)
    await featureControlService.toggleFeature({
      featureKey: 'OTC_DESK',
      status: 'ENABLED',
      reason: `${runId}: Restore OTC parent`,
      adminId: adminUser.id,
    });
    await featureControlService.toggleFeature({
      featureKey: 'P2P_BUY',
      status: 'DISABLED',
      reason: `${runId}: Disable P2P Buy only`,
      adminId: adminUser.id,
    });
    const afterSub = await featureControlService.getAllFeatures();
    const p2pParentOn = afterSub.featureMap['P2P_TRADING']?.effectiveEnabled === true;
    const p2pBuyOff = afterSub.featureMap['P2P_BUY']?.effectiveEnabled === false;
    const p2pSellOn = afterSub.featureMap['P2P_SELL']?.effectiveEnabled === true;
    const p2pBuyOrderRes = await httpReq(baseUrl, '/p2p/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
      body: { side: 'BUY', cryptoCurrency: 'USDT', fiatCurrency: 'INR', amount: 10 },
    });
    record(
      '4. Granular Sub-Feature Toggle (P2P_BUY OFF while P2P_TRADING & P2P_SELL stay ON)',
      p2pParentOn && p2pBuyOff && p2pSellOn && p2pBuyOrderRes.status === 403,
      `parent=${p2pParentOn}, buy=${p2pBuyOff}, sell=${p2pSellOn}, buyApiStatus=${p2pBuyOrderRes.status}`
    );

    // 5. Temporary Disable with Auto-Enable Expiration
    await featureControlService.toggleFeature({
      featureKey: 'FD_PACKAGES',
      status: 'TEMPORARILY_SUSPENDED',
      reason: `${runId}: Scheduled short suspension`,
      scheduledEndAt: new Date(Date.now() - 2000).toISOString(), // already elapsed -> auto-restores on next read
      autoEnable: true,
      adminId: adminUser.id,
    });
    const autoEval = await featureControlService.getAllFeatures();
    record(
      '5. Scheduled Temporary Disable + Automatic Auto-Enable Restoration',
      autoEval.featureMap['FD_PACKAGES']?.effectiveEnabled === true &&
        autoEval.featureMap['FD_PACKAGES']?.status === 'ENABLED',
      `status=${autoEval.featureMap['FD_PACKAGES']?.status}, enabled=${autoEval.featureMap['FD_PACKAGES']?.effectiveEnabled}`
    );

    // 6. Emergency Platform-Wide Kill Switch (Selective Group Targeting)
    await featureControlService.setEmergencyKillSwitch({
      active: true,
      affectedGroups: ['WITHDRAWALS', 'INVESTMENTS'],
      reason: `${runId}: Security incident drill`,
      incidentRef: runId,
      pendingTxPolicy: 'ALLOW_COMPLETION',
      adminId: adminUser.id,
      ipAddress: '127.0.0.1',
    });

    const [wthRes, campRes, otcStillOkRes] = await Promise.all([
      httpReq(baseUrl, '/withdrawals', {
        method: 'POST',
        headers: { Authorization: `Bearer ${userToken}` },
        body: { amount: 50, currency: 'USDT', payoutMethod: 'USDT_BEP20' },
      }),
      httpReq(baseUrl, '/investments/campaigns', {
        headers: { Authorization: `Bearer ${userToken}` },
      }),
      httpReq(baseUrl, '/otc/corridors', {
        headers: { Authorization: `Bearer ${userToken}` },
      }),
    ]);
    record(
      '6. Emergency Kill Switch Selectively Suspends WITHDRAWALS & INVESTMENTS while OTC Stays Online',
      wthRes.status === 403 &&
        wthRes.body?.code === 'EMERGENCY_SUSPENDED' &&
        campRes.status === 403 &&
        otcStillOkRes.status === 200,
      `withdraw=${wthRes.status}/${wthRes.body?.code}, startups=${campRes.status}, otcCorridors=${otcStillOkRes.status}`
    );

    // 7. Safe Restoration Pre-Flight Health & Readiness Validation
    const precheckWhileEmergency = await httpReq(baseUrl, `${adminPath}/feature-controls/WITHDRAWALS/precheck`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    await featureControlService.setEmergencyKillSwitch({
      active: false,
      affectedGroups: [],
      reason: `${runId}: Drill complete — deactivate emergency mode`,
      incidentRef: runId,
      adminId: adminUser.id,
    });
    const precheckAfterClear = await httpReq(baseUrl, `${adminPath}/feature-controls/WITHDRAWALS/precheck`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    record(
      '7. Safe Restoration Pre-Check (Detects Active Emergency Lock, Passes Once Cleared)',
      precheckWhileEmergency.status === 200 &&
        precheckWhileEmergency.body?.data?.overallStatus === 'BLOCKED' &&
        precheckAfterClear.status === 200 &&
        precheckAfterClear.body?.data?.canRestore === true,
      `duringEmergency=${precheckWhileEmergency.body?.data?.overallStatus}, afterClear=${precheckAfterClear.body?.data?.overallStatus}`
    );

    // 8. Dynamic Future Module Registration + Alias Resolution
    const dynKey = `FUTURE_STAKING_${Date.now().toString().slice(-4)}`;
    await featureControlService.toggleFeature({
      featureKey: dynKey,
      status: 'DISABLED',
      reason: `${runId}: Dynamic module test`,
      adminId: adminUser.id,
      customMeta: {
        label: 'Future Staking Module',
        category: 'CORE_MODULES',
        routes: ['/staking'],
        description: 'Dynamically registered future module',
      },
    });
    const withDyn = await featureControlService.getAllFeatures();
    let aliasBlocked = false;
    try {
      await featureControlService.assertFeatureEnabled(dynKey);
    } catch (e: any) {
      aliasBlocked = e.code === 'FEATURE_DISABLED';
    }
    record(
      '8. Dynamic Future Module Registration & Enforcement Without Code Changes',
      Boolean(withDyn.featureMap[dynKey]) &&
        withDyn.featureMap[dynKey].effectiveEnabled === false &&
        aliasBlocked,
      `registered=${Boolean(withDyn.featureMap[dynKey])}, enforced=${aliasBlocked}`
    );

    // 9. Immutable Database Audit Log Contains All Actions, Admin Identity, IP, Source & Incident Ref
    const auditHistory = await featureControlService.getHistory(50);
    const runAudits = auditHistory.filter(
      (a) => a.reason.includes(runId) || a.incidentRef === runId || a.source === 'AUTO_RESTORE'
    );
    const hasEmergencyAudit = runAudits.some((a) => a.action === 'EMERGENCY_ACTIVATED');
    const hasAutoRestoreAudit = runAudits.some((a) => a.source === 'AUTO_RESTORE');
    const hasIpAndAdmin = runAudits.some((a) => a.ipAddress === '127.0.0.1' && Boolean(a.adminEmail));
    record(
      '9. Immutable DB Feature Control Audit Log (Admin, IP, Source, Incident Ref, Auto-Restore)',
      runAudits.length >= 5 && hasEmergencyAudit && hasAutoRestoreAudit && hasIpAndAdmin,
      `entries=${runAudits.length}, emergency=${hasEmergencyAudit}, autoRestore=${hasAutoRestoreAudit}, ipRecorded=${hasIpAndAdmin}`
    );
  } finally {
    server.close();

    // Restore original CmsSetting snapshots cleanly
    if (savedV2) {
      await prisma.cmsSetting
        .upsert({
          where: { key: 'PLATFORM_FEATURE_CONTROLS_V2' },
          update: { value: savedV2.value },
          create: { key: 'PLATFORM_FEATURE_CONTROLS_V2', group: 'FEATURE_CONTROL', value: savedV2.value },
        })
        .catch(() => {});
    } else {
      await prisma.cmsSetting.delete({ where: { key: 'PLATFORM_FEATURE_CONTROLS_V2' } }).catch(() => {});
    }

    if (savedEm) {
      await prisma.cmsSetting
        .upsert({
          where: { key: 'PLATFORM_EMERGENCY_KILL_SWITCH_V1' },
          update: { value: savedEm.value },
          create: { key: 'PLATFORM_EMERGENCY_KILL_SWITCH_V1', group: 'FEATURE_CONTROL', value: savedEm.value },
        })
        .catch(() => {});
    } else {
      await prisma.cmsSetting.delete({ where: { key: 'PLATFORM_EMERGENCY_KILL_SWITCH_V1' } }).catch(() => {});
    }

    // Remove synthetic E2E audit rows
    await prisma
      .$executeRawUnsafe(
        `DELETE FROM diw_feature_control_audit WHERE reason LIKE ? OR incidentRef = ? OR featureKey LIKE 'FUTURE_STAKING_%'`,
        `%${runId}%`,
        runId
      )
      .catch(() => {});
    await prisma
      .$executeRawUnsafe(
        `DELETE FROM diw_feature_control_audit WHERE source = 'AUTO_RESTORE' AND featureKey = 'FD_PACKAGES' AND createdAt >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)`
      )
      .catch(() => {});
    await prisma.adminAuditLog
      .deleteMany({
        where: {
          OR: [
            { details: { contains: runId } },
            { details: { contains: 'evil-attacker.example.com' } },
            { action: { in: ['LEGACY_ADMIN_ROUTE_PROBE', 'UNAUTHORIZED_ADMIN_API_ATTEMPT', 'CSRF_ORIGIN_BLOCKED_ADMIN'] }, createdAt: { gte: new Date(Date.now() - 120_000) } },
          ],
        },
      })
      .catch(() => {});

    await prisma.$disconnect();
  }

  const passed = results.filter((r) => r.passed).length;
  console.log(`\n=== E2E Summary: ${passed}/${results.length} Passed ===\n`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Master Feature Control E2E Fatal Error:', err);
  process.exit(1);
});
