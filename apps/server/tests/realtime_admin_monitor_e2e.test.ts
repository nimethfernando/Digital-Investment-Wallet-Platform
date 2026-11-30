import assert from 'assert';
import http from 'http';
import express from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../src/lib/prisma';
import { config } from '../src/config';
import adminRoutes from '../src/routes/admin.routes';
import {
  adminActivityStreamService,
  classifySwapAction,
  AdminTxEventPayload,
} from '../src/services/adminActivityStream.service';
import { liquidityRiskService } from '../src/services/liquidityRisk.service';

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

async function httpJson(
  baseUrl: string,
  path: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; body: any }> {
  const res = await fetch(`${baseUrl}${path}`, { headers });
  const text = await res.text();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

async function run() {
  const runPrefix = `E2E-LIVE-${Date.now().toString().slice(-6)}`;
  console.log(`\n=== Real-Time Admin Transaction Monitor E2E Test (${runPrefix}) ===\n`);

  // 1. Find real admin & regular user accounts for authentic JWT signing (no fake users created)
  const adminUser = await prisma.user.findFirst({
    where: { role: 'ADMIN', status: 'ACTIVE' },
    select: { id: true, email: true, role: true, firstName: true, lastName: true },
  });
  const regularUser = await prisma.user.findFirst({
    where: { role: 'USER', status: 'ACTIVE' },
    select: { id: true, email: true, role: true, firstName: true, lastName: true },
  });

  assert(adminUser, 'Active ADMIN user required for live E2E test');
  assert(regularUser, 'Active USER account required for live E2E test');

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

  // Spin up ephemeral HTTP server mounting real adminRoutes
  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', adminRoutes);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/admin`;

  let sseAbort: AbortController | null = null;
  const createdEventIds: string[] = [];

  try {
    // TEST 1: Security — Unauthenticated and non-Admin access strictly rejected
    const unauthRes = await httpJson(baseUrl, '/live-transactions');
    const userRes = await httpJson(baseUrl, '/live-transactions', {
      Authorization: `Bearer ${userToken}`,
    });
    const unauthStreamRes = await fetch(`${baseUrl}/live-transactions/stream`);
    record(
      '1. Strict Admin Auth Enforcement (No Spoofing / Unauthorized Access)',
      unauthRes.status === 401 && userRes.status === 403 && unauthStreamRes.status === 401,
      `unauth=${unauthRes.status}, userRole=${userRes.status}, unauthStream=${unauthStreamRes.status}`
    );

    // TEST 2: Action Classification (Buy BTC / Sell BTC / Swap)
    const buyCls = classifySwapAction('USD', 'BTC');
    const sellCls = classifySwapAction('BTC', 'USD');
    const swapCls = classifySwapAction('BTC', 'ETH');
    record(
      '2. Swap Action Classification (BUY / SELL / SWAP)',
      buyCls.action === 'BUY' &&
        buyCls.category === 'CRYPTO_BUY' &&
        sellCls.action === 'SELL' &&
        sellCls.category === 'CRYPTO_SELL' &&
        swapCls.action === 'SWAP' &&
        swapCls.category === 'EXCHANGE_SWAP',
      `USD->BTC=${buyCls.action}, BTC->USD=${sellCls.action}, BTC->ETH=${swapCls.action}`
    );

    // TEST 3: Open live authenticated SSE stream and await connected handshake
    sseAbort = new AbortController();
    const receivedSseEvents: AdminTxEventPayload[] = [];
    let connectedHandshakeReceived = false;

    const sseResponse = await fetch(`${baseUrl}/live-transactions/stream`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
        Accept: 'text/event-stream',
      },
      signal: sseAbort.signal,
    });
    assert(sseResponse.ok && sseResponse.body, `SSE failed with HTTP ${sseResponse.status}`);

    const reader = sseResponse.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';
    let currentEv = 'message';
    let currentData: string[] = [];

    const pumpSse = (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() ?? '';
          for (const line of lines) {
            if (line === '') {
              if (currentData.length > 0) {
                const raw = currentData.join('\n').trim();
                const evName = currentEv;
                currentEv = 'message';
                currentData = [];
                try {
                  const parsed = JSON.parse(raw);
                  if (evName === 'connected') connectedHandshakeReceived = true;
                  if (evName === 'tx_event' && parsed?.id) {
                    receivedSseEvents.push(parsed as AdminTxEventPayload);
                  }
                } catch {}
              }
            } else if (line.startsWith('event:')) {
              currentEv = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              currentData.push(line.slice(5).trim());
            }
          }
        }
      } catch {
        // aborted on cleanup
      }
    })();

    // Wait briefly for connected handshake
    for (let i = 0; i < 20 && !connectedHandshakeReceived; i++) {
      await new Promise((r) => setTimeout(r, 50));
    }
    record(
      '3. Authenticated SSE Handshake (event: connected)',
      connectedHandshakeReceived,
      `HTTP ${sseResponse.status} text/event-stream`
    );

    // TEST 4: Stream Buy BTC + Sell BTC events in real time (< 500ms)
    const t0 = Date.now();
    const buyRef = `${runPrefix}-BUY-BTC`;
    const sellRef = `${runPrefix}-SELL-BTC`;

    const buyEvt = await adminActivityStreamService.recordEvent({
      referenceCode: buyRef,
      userId: regularUser.id,
      userEmail: regularUser.email,
      userName: `${regularUser.firstName || ''} ${regularUser.lastName || ''}`.trim() || regularUser.email,
      category: 'CRYPTO_BUY',
      action: 'BUY',
      asset: 'BTC',
      amount: '0.02500000',
      counterAsset: 'USD',
      counterAmount: '2150.00',
      fiatValueUsd: '2150.00',
      feeAmount: '10.75',
      feeCurrency: 'USD',
      status: 'COMPLETED',
      paymentStatus: 'AUTO_EXECUTED',
      lifecycleStage: 'Instant Execution — Wallet Credited',
      balanceBefore: '5000.00',
      balanceAfter: '2850.00',
      balanceDelta: '-2150.00 USD → +0.025000 BTC',
      paymentMethod: 'INSTANT_SWAP',
      edgeCaseFlag: 'NONE',
      summary: `Bought 0.025000 BTC for 2,150.00 USD`,
    });
    if (buyEvt) createdEventIds.push(buyEvt.id);

    const sellEvt = await adminActivityStreamService.recordEvent({
      referenceCode: sellRef,
      userId: regularUser.id,
      userEmail: regularUser.email,
      category: 'CRYPTO_SELL',
      action: 'SELL',
      asset: 'BTC',
      amount: '0.01000000',
      counterAsset: 'USD',
      counterAmount: '860.00',
      fiatValueUsd: '860.00',
      feeAmount: '4.30',
      feeCurrency: 'USD',
      status: 'COMPLETED',
      paymentStatus: 'AUTO_EXECUTED',
      lifecycleStage: 'Instant Execution — Wallet Credited',
      balanceDelta: '-0.010000 BTC → +860.00 USD',
      paymentMethod: 'INSTANT_SWAP',
      edgeCaseFlag: 'NONE',
      summary: `Sold 0.010000 BTC for 860.00 USD`,
    });
    if (sellEvt) createdEventIds.push(sellEvt.id);

    // Wait up to 1s for both to arrive on live SSE
    for (let i = 0; i < 20; i++) {
      const hasBuy = receivedSseEvents.some((e) => e.referenceCode === buyRef);
      const hasSell = receivedSseEvents.some((e) => e.referenceCode === sellRef);
      if (hasBuy && hasSell) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const latencyMs = Date.now() - t0;
    const streamedBuy = receivedSseEvents.find((e) => e.referenceCode === buyRef);
    const streamedSell = receivedSseEvents.find((e) => e.referenceCode === sellRef);
    record(
      '4. Real-Time SSE Delivery for BTC Buy & Sell',
      Boolean(streamedBuy && streamedSell && streamedBuy.action === 'BUY' && streamedSell.action === 'SELL'),
      `delivered in ${latencyMs}ms | buyFee=${streamedBuy?.feeAmount}, sellDelta=${streamedSell?.balanceDelta}`
    );

    // TEST 5: Multi-stage BEP-20 Deposit Lifecycle (1/4 -> 2/4 -> 3/4 -> 4/4) + TX Hash
    const depRef = `${runPrefix}-DEP-BSC`;
    const sampleHash = `0x${'a1b2c3d4'.repeat(8)}`;
    const depStages = [
      { status: 'PENDING' as const, paymentStatus: 'AWAITING_PAYMENT', stage: '1/4 Deposit Session Created — Awaiting Transfer', delta: null, flag: 'PENDING' as const },
      { status: 'PROCESSING' as const, paymentStatus: 'PAYMENT_DETECTED', stage: '2/4 On-Chain Transfer Detected (1/12 confs)', delta: null, flag: 'NONE' as const },
      { status: 'PROCESSING' as const, paymentStatus: 'CONFIRMING', stage: '3/4 Confirming on BNB Smart Chain (8/12 confs)', delta: null, flag: 'NONE' as const },
      { status: 'COMPLETED' as const, paymentStatus: 'CONFIRMED', stage: '4/4 Confirmed & Wallet Credited (12/12 confs)', delta: '+1000.00 USDT', flag: 'NONE' as const },
    ];
    for (const s of depStages) {
      const ev = await adminActivityStreamService.recordEvent({
        referenceCode: depRef,
        userId: regularUser.id,
        userEmail: regularUser.email,
        category: 'DEPOSIT',
        action: 'DEPOSIT',
        asset: 'USDT',
        amount: '1000.00',
        fiatValueUsd: '1000.00',
        status: s.status,
        paymentStatus: s.paymentStatus,
        lifecycleStage: s.stage,
        balanceDelta: s.delta,
        txHash: s.status === 'PENDING' ? null : sampleHash,
        paymentMethod: 'USDT_BEP20',
        edgeCaseFlag: s.flag,
        summary: `BEP-20 Deposit ${depRef}: ${s.stage}`,
      });
      if (ev) createdEventIds.push(ev.id);
      await new Promise((r) => setTimeout(r, 15));
    }

    const timelineRes = await httpJson(
      baseUrl,
      `/live-transactions/${encodeURIComponent(depRef)}/timeline`,
      { Authorization: `Bearer ${adminToken}` }
    );
    const tlEvents: AdminTxEventPayload[] = Array.isArray(timelineRes.body?.data) ? timelineRes.body.data : [];
    record(
      '5. Multi-Stage Deposit Lifecycle Timeline (1/4 -> 4/4 + TX Hash)',
      timelineRes.status === 200 &&
        tlEvents.length === 4 &&
        tlEvents[0].status === 'PENDING' &&
        tlEvents[3].status === 'COMPLETED' &&
        tlEvents[3].txHash === sampleHash,
      `stages=${tlEvents.map((x) => x.paymentStatus).join(' -> ')}`
    );

    // TEST 6: Real Backend Service Trigger — Risk-Blocked Swap Streamed Live
    let blockedSwapThrew = false;
    try {
      await liquidityRiskService.evaluateAndExecuteOrQueueSwap({
        userId: regularUser.id,
        fromCurrency: 'BTC',
        toCurrency: 'USD',
        fromAmount: 999999, // triggers real backend liquidity risk block & live event
      });
    } catch {
      blockedSwapThrew = true;
    }
    await new Promise((r) => setTimeout(r, 300));
    const blockedSwapEv = receivedSseEvents.find(
      (e) =>
        e.userId === regularUser.id &&
        ((e.status === 'REJECTED' && e.edgeCaseFlag === 'BLOCKED') ||
          (e.status === 'FAILED' && e.edgeCaseFlag === 'FAILED'))
    );
    if (blockedSwapEv) createdEventIds.push(blockedSwapEv.id);
    record(
      '6. Real Backend Service Instrumentation — Risk-Blocked/Failed Swap Streamed Live',
      blockedSwapThrew && Boolean(blockedSwapEv),
      `threw=${blockedSwapThrew}, status=${blockedSwapEv?.status || 'NONE'}, flag=${blockedSwapEv?.edgeCaseFlag || 'NONE'}, ref=${blockedSwapEv?.referenceCode || 'NONE'}`
    );

    // TEST 7: Edge Cases — DUPLICATE, PARTIAL (Underpaid), CANCELLED, WITHDRAWAL (2% BEP-20 Fee)
    const edgeSpecs = [
      {
        ref: `${runPrefix}-DUP`,
        cat: 'DEPOSIT' as const,
        act: 'DEPOSIT' as const,
        asset: 'USDT',
        amount: '500.00',
        status: 'DUPLICATE' as const,
        paySt: 'REJECTED_DUPLICATE',
        flag: 'DUPLICATE' as const,
        stage: 'Blocked — Duplicate TX Hash Detected',
        fee: null,
      },
      {
        ref: `${runPrefix}-PARTIAL`,
        cat: 'DEPOSIT' as const,
        act: 'DEPOSIT' as const,
        asset: 'USDT',
        amount: '420.00',
        status: 'PARTIAL' as const,
        paySt: 'AMOUNT_MISMATCH',
        flag: 'PARTIAL' as const,
        stage: 'Partial / Underpaid Amount Detected (Expected 500, Received 420)',
        fee: null,
      },
      {
        ref: `${runPrefix}-CANCEL`,
        cat: 'P2P' as const,
        act: 'BUY' as const,
        asset: 'USDT',
        amount: '300.00',
        status: 'CANCELLED' as const,
        paySt: 'CANCELLED',
        flag: 'CANCELLED' as const,
        stage: 'Cancelled — Escrow Unlocked to Seller',
        fee: null,
      },
      {
        ref: `${runPrefix}-WTH-BEP20`,
        cat: 'WITHDRAWAL' as const,
        act: 'WITHDRAWAL' as const,
        asset: 'USDT',
        amount: '1000.00',
        status: 'COMPLETED' as const,
        paySt: 'SETTLED',
        flag: 'NONE' as const,
        stage: 'Settled — 2% BEP-20 Fee Deducted (Net 980.00 USDT)',
        fee: '20.00',
      },
    ];
    for (const sp of edgeSpecs) {
      const ev = await adminActivityStreamService.recordEvent({
        referenceCode: sp.ref,
        userId: regularUser.id,
        userEmail: regularUser.email,
        category: sp.cat,
        action: sp.act,
        asset: sp.asset,
        amount: sp.amount,
        fiatValueUsd: sp.amount,
        feeAmount: sp.fee,
        feeCurrency: sp.fee ? 'USDT' : null,
        status: sp.status,
        paymentStatus: sp.paySt,
        lifecycleStage: sp.stage,
        paymentMethod: sp.cat === 'WITHDRAWAL' ? 'USDT_BEP20' : 'PLATFORM',
        edgeCaseFlag: sp.flag,
        summary: `${sp.ref}: ${sp.stage}`,
      });
      if (ev) createdEventIds.push(ev.id);
    }
    await new Promise((r) => setTimeout(r, 200));

    const dupArrived = receivedSseEvents.some((e) => e.referenceCode === `${runPrefix}-DUP` && e.status === 'DUPLICATE');
    const partialArrived = receivedSseEvents.some((e) => e.referenceCode === `${runPrefix}-PARTIAL` && e.status === 'PARTIAL');
    const cancelArrived = receivedSseEvents.some((e) => e.referenceCode === `${runPrefix}-CANCEL` && e.status === 'CANCELLED');
    const wthArrived = receivedSseEvents.some((e) => e.referenceCode === `${runPrefix}-WTH-BEP20` && e.feeAmount === '20.00000000' || (e.referenceCode === `${runPrefix}-WTH-BEP20` && Number(e.feeAmount) === 20));
    record(
      '7. Edge Cases & 2% BEP-20 Withdrawal Fee Live Push',
      dupArrived && partialArrived && cancelArrived && wthArrived,
      `duplicate=${dupArrived}, partial=${partialArrived}, cancelled=${cancelArrived}, wth2PctFee=${wthArrived}`
    );

    // TEST 8: REST API Filtering (action, status, asset, edgeCasesOnly, search)
    const [buyFilterRes, edgeFilterRes, btcFilterRes] = await Promise.all([
      httpJson(baseUrl, `/live-transactions?search=${encodeURIComponent(runPrefix)}&action=BUY`, {
        Authorization: `Bearer ${adminToken}`,
      }),
      httpJson(baseUrl, `/live-transactions?search=${encodeURIComponent(runPrefix)}&edgeCasesOnly=true`, {
        Authorization: `Bearer ${adminToken}`,
      }),
      httpJson(baseUrl, `/live-transactions?search=${encodeURIComponent(runPrefix)}&asset=BTC`, {
        Authorization: `Bearer ${adminToken}`,
      }),
    ]);

    const buyItems: AdminTxEventPayload[] = Array.isArray(buyFilterRes.body?.data) ? buyFilterRes.body.data : [];
    const edgeItems: AdminTxEventPayload[] = Array.isArray(edgeFilterRes.body?.data) ? edgeFilterRes.body.data : [];
    const btcItems: AdminTxEventPayload[] = Array.isArray(btcFilterRes.body?.data) ? btcFilterRes.body.data : [];

    record(
      '8. REST Filtering (action=BUY, edgeCasesOnly=true, asset=BTC)',
      buyItems.length >= 2 &&
        buyItems.every((x) => x.action === 'BUY') &&
        edgeItems.length >= 4 &&
        edgeItems.some((x) => x.status === 'DUPLICATE') &&
        edgeItems.some((x) => x.status === 'PARTIAL') &&
        edgeItems.some((x) => x.status === 'CANCELLED') &&
        btcItems.length === 2 &&
        btcItems.every((x) => x.asset === 'BTC'),
      `buy=${buyItems.length}, edgeCases=${edgeItems.length}, btc=${btcItems.length}`
    );

    // TEST 9: Server-Side Pagination (Non-overlapping pages + accurate total)
    const [p1Res, p2Res] = await Promise.all([
      httpJson(baseUrl, `/live-transactions?search=${encodeURIComponent(runPrefix)}&page=1&limit=3`, {
        Authorization: `Bearer ${adminToken}`,
      }),
      httpJson(baseUrl, `/live-transactions?search=${encodeURIComponent(runPrefix)}&page=2&limit=3`, {
        Authorization: `Bearer ${adminToken}`,
      }),
    ]);
    const p1Ids = new Set((Array.isArray(p1Res.body?.data) ? p1Res.body.data : []).map((x: any) => x.id));
    const p2Items: any[] = Array.isArray(p2Res.body?.data) ? p2Res.body.data : [];
    const noOverlap = p2Items.every((x) => !p1Ids.has(x.id));
    const totalCount = p1Res.body?.meta?.total || 0;
    record(
      '9. Server-Side Pagination & Summary KPIs',
      p1Ids.size === 3 &&
        p2Items.length === 3 &&
        noOverlap &&
        totalCount >= 10 &&
        typeof p1Res.body?.summary?.volumeUsd24h === 'string',
      `total=${totalCount}, page1=${p1Ids.size}, page2=${p2Items.length}, nonOverlapping=${noOverlap}`
    );

    sseAbort.abort();
    await pumpSse.catch(() => {});
  } finally {
    if (sseAbort) sseAbort.abort();
    server.close();

    // Clean up all synthetic E2E test rows from diw_admin_tx_events
    await prisma
      .$executeRawUnsafe(`DELETE FROM diw_admin_tx_events WHERE referenceCode LIKE ?`, `${runPrefix}%`)
      .catch(() => {});
    if (createdEventIds.length > 0) {
      const placeholders = createdEventIds.map(() => '?').join(',');
      await prisma
        .$executeRawUnsafe(`DELETE FROM diw_admin_tx_events WHERE id IN (${placeholders})`, ...createdEventIds)
        .catch(() => {});
    }
    await prisma.$disconnect();
  }

  const passed = results.filter((r) => r.passed).length;
  console.log(`\n=== E2E Summary: ${passed}/${results.length} Passed ===\n`);
  if (passed !== results.length) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('E2E Test Fatal Error:', err);
  process.exit(1);
});
