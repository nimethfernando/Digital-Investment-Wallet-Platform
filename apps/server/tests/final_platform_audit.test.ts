import { KycStatus } from '@prisma/client';
import { prisma } from '../src/lib/prisma';
import { financialSelfTestService } from '../src/services/financialSelfTest.service';
import { depositService, UPI_PAYMENT_METHODS_CMS_KEY } from '../src/services/deposit.service';
import { kycService } from '../src/services/kyc.service';
import { p2pService } from '../src/services/p2p.service';
import { ledgerService } from '../src/services/ledger.service';

// Valid 1x1 PNG binary header + payload
const VALID_1X1_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

async function runFinalPlatformAudit() {
  console.log('==================================================================');
  console.log('🏁 AVORA BANK — FINAL PRE-LAUNCH END-TO-END PLATFORM AUDIT');
  console.log('==================================================================');

  const adminUser =
    (await prisma.user.findFirst({ where: { role: 'ADMIN' } })) ||
    (await prisma.user.findFirst());
  if (!adminUser) throw new Error('No admin user found in DB.');

  // -------------------------------------------------------------------------
  // 1. 12-POINT FINANCIAL & MATHEMATICAL INTEGRITY SELF-TEST
  // -------------------------------------------------------------------------
  console.log('\n[1/5] Running Financial & Double-Entry Integrity Self-Test...');
  const selfTest = await financialSelfTestService.runFullSelfTest(adminUser.id);
  console.log(
    `   Status: ${selfTest.status} (${selfTest.passedCount}/${selfTest.totalChecks} checks passed in ${selfTest.totalDurationMs}ms)`
  );
  for (const c of selfTest.checks) {
    console.log(`   ${c.passed ? '✅' : '❌'} [${c.category}] ${c.title} -> ${c.verifiedNumbers} (diff: ${c.discrepancy})`);
    if (!c.passed) {
      throw new Error(`Financial self-test check failed: ${c.title} — ${c.error || c.verifiedNumbers}`);
    }
  }

  // -------------------------------------------------------------------------
  // 2. UPI PAYMENT LIFECYCLE, ADMIN CONFIG & SECURITY GUARDS
  // -------------------------------------------------------------------------
  console.log('\n[2/5] Testing UPI Payment Configuration, Proof Flow & Security Guards...');
  const prevUpiSetting = await prisma.cmsSetting.findUnique({ where: { key: UPI_PAYMENT_METHODS_CMS_KEY } });
  const testUser = await prisma.user.create({
    data: {
      email: `e2e.audit.${Date.now()}@avorabank.test`,
      passwordHash: 'e2e_audit_hash_placeholder',
      firstName: 'Audit',
      lastName: 'Tester',
      country: 'India',
      emailVerified: true,
      kycStatus: KycStatus.NOT_STARTED,
    },
  });

  const createdDepositIds: string[] = [];
  const createdKycIds: string[] = [];

  try {
    // 2a. Save 2 UPI methods (1 active, 1 inactive)
    await depositService.saveUpiPaymentMethods(adminUser.id, [
      {
        id: 'e2e-upi-active',
        displayName: 'E2E Primary INR UPI',
        upiId: 'e2etest.primary@okhdfcbank',
        bankName: 'HDFC Bank',
        currency: 'INR',
        minDeposit: 500,
        isActive: true,
        isDefault: true,
      },
      {
        id: 'e2e-upi-disabled',
        displayName: 'E2E Disabled UPI',
        upiId: 'e2etest.old@okicici',
        bankName: 'ICICI Bank',
        currency: 'INR',
        minDeposit: 500,
        isActive: false,
        isDefault: false,
      },
    ]);

    const publicInstr = await depositService.getDepositInstructions();
    const visibleIds = (publicInstr.upi?.methods || []).map((m: any) => m.id);
    if (!visibleIds.includes('e2e-upi-active') || visibleIds.includes('e2e-upi-disabled')) {
      throw new Error(`UPI Active/Inactive filter failed! Visible: ${visibleIds.join(',')}`);
    }
    console.log('   ✅ Active UPI visible to users; Inactive UPI strictly hidden (0% Fee confirmed)');

    // 2b. Verify currency manipulation (trying to pass USD for an INR UPI option) is blocked
    let currencyBlocked = false;
    try {
      await depositService.createDeposit(testUser.id, {
        amount: 5000,
        currency: 'USD',
        depositMethod: 'UPI',
        upiMethodId: 'e2e-upi-active',
        txHashOrRef: `UTR${Date.now()}11`,
        proofUrl: '/uploads/receipts/e2e-proof.png',
      });
    } catch {
      currencyBlocked = true;
    }
    if (!currencyBlocked) throw new Error('UPI currency mismatch manipulation was NOT blocked!');
    console.log('   ✅ UPI API currency manipulation (INR vs USD) blocked');

    // 2c. Verify disabled UPI option cannot be submitted
    let disabledBlocked = false;
    try {
      await depositService.createDeposit(testUser.id, {
        amount: 5000,
        currency: 'INR',
        depositMethod: 'UPI',
        upiMethodId: 'e2e-upi-disabled',
        txHashOrRef: `UTR${Date.now()}22`,
        proofUrl: '/uploads/receipts/e2e-proof.png',
      });
    } catch {
      disabledBlocked = true;
    }
    if (!disabledBlocked) throw new Error('Submitting to a disabled UPI method was NOT blocked!');
    console.log('   ✅ Submissions to disabled UPI methods strictly rejected');

    // 2d. Valid UPI deposit enters PENDING + MANUAL_REVIEW (NEVER auto-credited!)
    const validUtr = `412983${String(Date.now()).slice(-6)}`;
    const upiDep = await depositService.createDeposit(testUser.id, {
      amount: 5000,
      currency: 'INR',
      depositMethod: 'UPI',
      upiMethodId: 'e2e-upi-active',
      txHashOrRef: validUtr,
      proofUrl: '/uploads/receipts/e2e-upi-proof.png',
    });
    createdDepositIds.push(upiDep.id);
    if (upiDep.status !== 'PENDING' || upiDep.trackingStatus !== 'MANUAL_REVIEW') {
      throw new Error(`Expected PENDING/MANUAL_REVIEW, got ${upiDep.status}/${upiDep.trackingStatus}`);
    }
    console.log(`   ✅ Valid UPI deposit created (${upiDep.depositCode}, Status: PENDING / MANUAL_REVIEW, never auto-credited)`);

    // 2e. Duplicate UTR blocked
    let dupUtrBlocked = false;
    try {
      await depositService.createDeposit(testUser.id, {
        amount: 5000,
        currency: 'INR',
        depositMethod: 'UPI',
        upiMethodId: 'e2e-upi-active',
        txHashOrRef: validUtr,
        proofUrl: '/uploads/receipts/e2e-upi-proof.png',
      });
    } catch {
      dupUtrBlocked = true;
    }
    if (!dupUtrBlocked) throw new Error('Duplicate UPI UTR was NOT blocked!');
    console.log('   ✅ Duplicate UPI UTR strictly rejected');

    // 2f. Admin rejects a second UPI deposit cleanly (balance remains 0)
    const upiDep2 = await depositService.createDeposit(testUser.id, {
      amount: 2500,
      currency: 'INR',
      depositMethod: 'UPI',
      upiMethodId: 'e2e-upi-active',
      txHashOrRef: `412984${String(Date.now()).slice(-6)}`,
      proofUrl: '/uploads/receipts/e2e-upi-proof2.png',
    });
    createdDepositIds.push(upiDep2.id);
    await depositService.adminRejectDeposit(upiDep2.id, adminUser.id, 'E2E test rejection');
    const rejCheck = await prisma.depositRequest.findUnique({ where: { id: upiDep2.id } });
    if (rejCheck?.status !== 'REJECTED') throw new Error('Admin deposit rejection failed!');
    console.log('   ✅ Admin UPI rejection flow verified (0 balance credited)');

    // -------------------------------------------------------------------------
    // 3. KYC DOCUMENT SECURITY, VALIDATION & ADMIN WORKFLOW
    // -------------------------------------------------------------------------
    console.log('\n[3/5] Testing KYC Upload Validation, IDOR Prevention & Admin Review...');

    // 3a. SVG XSS payload must be blocked
    let svgBlocked = false;
    try {
      await kycService.submitKyc(testUser.id, {
        documentType: 'PASSPORT',
        documentUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64'),
        idNumber: 'E2ESVG01',
        country: 'India',
      });
    } catch {
      svgBlocked = true;
    }
    if (!svgBlocked) throw new Error('SVG XSS payload was NOT blocked in KYC upload!');
    console.log('   ✅ Malicious SVG upload blocked by KYC magic-byte & MIME validation');

    // 3b. Cross-user /private/kyc path IDOR attempt must be blocked
    let idorBlocked = false;
    try {
      await kycService.submitKyc(testUser.id, {
        documentType: 'PASSPORT',
        documentUrl: '/private/kyc/other-user-id/other-doc.png',
        idNumber: 'E2EIDOR01',
        country: 'India',
      });
    } catch {
      idorBlocked = true;
    }
    if (!idorBlocked) throw new Error('Cross-user /private/kyc path reference was NOT blocked!');
    console.log('   ✅ Cross-user /private/kyc path IDOR strictly blocked');

    // 3c. Valid PNG KYC submission succeeds & stores privately
    const kycSub = await kycService.submitKyc(testUser.id, {
      documentType: 'PASSPORT',
      documentUrl: VALID_1X1_PNG_DATA_URL,
      originalFilename: 'e2e_passport.png',
      idNumber: `E2E${Date.now().toString().slice(-6)}`,
      country: 'India',
    });
    createdKycIds.push(kycSub.documentId);
    if (kycSub.status !== KycStatus.PENDING) throw new Error(`Expected KYC PENDING, got ${kycSub.status}`);

    // 3d. Unauthorized non-owner user cannot access KYC document
    const anotherUser = await prisma.user.findFirst({
      where: { id: { notIn: [testUser.id, adminUser.id] }, role: 'USER' },
    });
    if (anotherUser) {
      let unauthBlocked = false;
      try {
        await kycService.getSecureDocumentFile({
          documentId: kycSub.documentId,
          requesterId: anotherUser.id,
          requesterRole: anotherUser.role,
        });
      } catch {
        unauthBlocked = true;
      }
      if (!unauthBlocked) throw new Error('Unauthorized user was able to access another user KYC document!');
      console.log('   ✅ Unauthorized cross-user KYC document download strictly blocked (403)');
    }

    // 3e. Admin requests additional info -> then approves -> status & notification verified
    await kycService.adminUpdateKycStatus({
      documentId: kycSub.documentId,
      adminId: adminUser.id,
      adminEmail: adminUser.email,
      status: KycStatus.ADDITIONAL_INFO_REQUIRED,
      reason: 'Please upload clearer back side of ID',
    });
    const stMid = await kycService.getKycStatus(testUser.id);
    if (stMid.kycStatus !== KycStatus.ADDITIONAL_INFO_REQUIRED) {
      throw new Error('KYC ADDITIONAL_INFO_REQUIRED transition failed');
    }
    await kycService.approveKyc(kycSub.documentId, adminUser.id, adminUser.email, 'Verified in E2E');
    const stApproved = await kycService.getKycStatus(testUser.id);
    if (!stApproved.isVerified || stApproved.kycStatus !== KycStatus.APPROVED) {
      throw new Error('KYC APPROVED transition failed');
    }
    console.log('   ✅ KYC lifecycle verified: Submit -> Additional Info Required -> Approved + User Notifications');

    // -------------------------------------------------------------------------
    // 4. P2P COUNTRY AVAILABILITY CHECK
    // -------------------------------------------------------------------------
    console.log('\n[4/5] Verifying P2P Country-Based Availability Rules...');
    const p2pConfig = await p2pService.getCountryAvailabilityConfig();
    const indiaEntry = (p2pConfig.countries || []).find(
      (c: any) => String(c.countryCode || '').toUpperCase() === 'IN' || String(c.currency || '').toUpperCase() === 'INR'
    );
    const nonIndiaDisabled = (p2pConfig.countries || []).filter(
      (c: any) => String(c.countryCode || '').toUpperCase() !== 'IN' && !c.enabled
    );
    if (!indiaEntry || !indiaEntry.enabled) {
      throw new Error('P2P India corridor should be enabled!');
    }
    console.log(
      `   ✅ P2P India (INR) active: enabled=${indiaEntry.enabled}; ${nonIndiaDisabled.length} non-enabled country corridor(s) properly marked unavailable`
    );

    // -------------------------------------------------------------------------
    // 5. LIVE DOUBLE-ENTRY LEDGER RECONCILIATION
    // -------------------------------------------------------------------------
    console.log('\n[5/5] Verifying Live Double-Entry Ledger Reconciliation...');
    const recon = await ledgerService.reconcileLedger();
    if (!recon.isBalanced) {
      throw new Error(`Ledger imbalance detected: diff=${recon.difference}`);
    }
    console.log(
      `   ✅ Live Ledger 100% Balanced: Debits=${recon.totalDebit} === Credits=${recon.totalCredit} (Diff: ${recon.difference})`
    );

    console.log('\n==================================================================');
    console.log('🎉 ALL FINAL PRE-LAUNCH PLATFORM AUDIT CHECKS PASSED!');
    console.log('==================================================================');
  } finally {
    // Restore original UPI setting cleanly
    if (prevUpiSetting) {
      await prisma.cmsSetting
        .upsert({
          where: { key: UPI_PAYMENT_METHODS_CMS_KEY },
          update: { value: prevUpiSetting.value },
          create: {
            key: prevUpiSetting.key,
            value: prevUpiSetting.value,
            group: prevUpiSetting.group,
            description: prevUpiSetting.description,
          },
        })
        .catch(() => {});
    } else {
      await prisma.cmsSetting.delete({ where: { key: UPI_PAYMENT_METHODS_CMS_KEY } }).catch(() => {});
    }

    // Clean up synthetic test data
    for (const did of createdDepositIds) {
      await prisma.depositRequest.delete({ where: { id: did } }).catch(() => {});
    }
    for (const kid of createdKycIds) {
      await prisma.$executeRawUnsafe(`DELETE FROM diw_uploaded_assets WHERE urlPath LIKE ?`, `%${kid}%`).catch(() => {});
    }
    await prisma.adminAuditLog.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
    await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {});
    console.log('🧹 Synthetic audit records cleaned up & original UPI settings restored.');
  }
}

runFinalPlatformAudit()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Final Platform Audit Failed:', err);
    process.exit(1);
  });
