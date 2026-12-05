import { Router } from 'express';
import { adminController } from '../controllers/admin.controller';
import { ventureMatchmakingController } from '../controllers/ventureMatchmaking.controller';
import { investorManagementController } from '../controllers/investorManagement.controller';
import { fdEarlyRedemptionService } from '../services/fdEarlyRedemption.service';
import { authenticateToken, requireRole, requireAdmin2FA, requireAdminSecurityHeadersAndCsrf } from '../middleware/auth';
import { adminApiLimiter, adminSensitiveActionLimiter } from '../middleware/rate-limiter';
import { Role } from '@prisma/client';

const router = Router();

router.use(adminApiLimiter);
router.use(requireAdminSecurityHeadersAndCsrf);
router.use(authenticateToken);
router.use(requireRole([Role.ADMIN, Role.STAFF]));

// User Management operations
router.get('/users', (req, res, next) => adminController.getUsers(req, res, next));
router.post('/users/create', requireRole([Role.ADMIN]), (req, res, next) => adminController.createUser(req, res, next));
router.get('/users/:id/client-view', (req, res, next) => adminController.getUserClientView(req, res, next));
router.get('/users/:id/portfolio-breakdown', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.getUserPortfolioBreakdown(req, res, next));
router.get('/tokens', (req, res, next) => adminController.getTokenHolders(req, res, next));
router.delete('/tokens/:id', requireRole([Role.ADMIN]), (req, res, next) => adminController.deleteTokenHolder(req, res, next));
router.post('/tokens/:id/restore', requireRole([Role.ADMIN]), (req, res, next) => adminController.restoreTokenHolder(req, res, next));
router.post('/token/policy', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateTokenPolicy(req, res, next));
router.patch('/token/policy', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateTokenPolicy(req, res, next));
router.get('/newsletter/subscribers', (req, res, next) => adminController.getNewsletterSubscribers(req, res, next));
router.delete('/newsletter/subscribers/:id', requireRole([Role.ADMIN]), (req, res, next) => adminController.deleteNewsletterSubscriber(req, res, next));
router.get('/users/:id', (req, res, next) => adminController.getUserDetails(req, res, next));
router.patch('/users/:id', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateUser(req, res, next));
router.post('/users/:id/adjust-balance', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.adjustUserBalance(req, res, next));

// Platform Configuration & Commissions
router.get('/settings/config', (req, res, next) => adminController.getPlatformConfig(req, res, next));
router.post('/settings/config', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updatePlatformConfig(req, res, next));

// Real-Time Exchange Rate Controls
router.get('/rates', (req, res, next) => adminController.getExchangeRates(req, res, next));
router.put('/rates', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateExchangeRates(req, res, next));
router.post('/rates/refresh', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.refreshExchangeRates(req, res, next));

// Package operations
router.get('/packages', (req, res, next) => adminController.getPackages(req, res, next));
router.get('/packages/plans', (req, res, next) => adminController.getPublicFdPlans(req, res, next));
router.post('/packages/plans', requireRole([Role.ADMIN]), (req, res, next) => adminController.createPublicFdPlan(req, res, next));
router.patch('/packages/plans/:planId', requireRole([Role.ADMIN]), (req, res, next) => adminController.updatePublicFdPlan(req, res, next));
router.delete('/packages/plans/:planId', requireRole([Role.ADMIN]), (req, res, next) => adminController.deletePublicFdPlan(req, res, next));
router.post('/packages/create', requireRole([Role.ADMIN]), (req, res, next) => adminController.createPackage(req, res, next));
router.post('/packages/:id/approve', (req, res, next) => adminController.approvePackage(req, res, next));
router.post('/packages/:id/credit-yield', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.creditSinglePackageYield(req, res, next));
router.post('/packages/:id/settle-full', requireAdmin2FA, (req, res, next) => adminController.settleFullPackage(req, res, next));
router.patch('/packages/:id/tenure', requireAdmin2FA, (req, res, next) => adminController.updatePackageTenure(req, res, next));
router.patch('/packages/:id', requireAdmin2FA, (req, res, next) => adminController.updatePackageTenure(req, res, next));
router.delete('/packages/:id', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.deletePackage(req, res, next));

// FD Early Redemption ("Breaking an FD") review & processing — strictly ADMIN-only approval
router.get('/packages/early-redemptions', requireRole([Role.ADMIN, Role.STAFF]), async (req, res, next) => {
  try {
    const data = await fdEarlyRedemptionService.listForAdmin({
      status: req.query.status ? String(req.query.status) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 50,
    });
    res.json({ success: true, data, ...data });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/packages/early-redemptions/:id/approve',
  requireRole([Role.ADMIN]),
  requireAdmin2FA,
  async (req, res, next) => {
    try {
      const adminUserId = String((req as any).user.id);
      const data = await fdEarlyRedemptionService.adminApprove(
        String(req.params.id),
        adminUserId,
        req.body?.adminNotes,
        req.ip
      );
      res.json({
        success: true,
        message: `FD early redemption approved: ${data.netAmount} ${data.currency} credited to client, ${data.penaltyAmount} ${data.currency} (${data.penaltyPct}%) recorded as platform income.`,
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/packages/early-redemptions/:id/reject',
  requireRole([Role.ADMIN]),
  requireAdmin2FA,
  async (req, res, next) => {
    try {
      const adminUserId = String((req as any).user.id);
      const data = await fdEarlyRedemptionService.adminReject(
        String(req.params.id),
        adminUserId,
        req.body?.reason || req.body?.adminNotes || 'Rejected by Admin',
        req.ip
      );
      res.json({
        success: true,
        message: 'FD early redemption request rejected.',
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Startup Equity & Token Allocation operations
router.get('/investments', (req, res, next) => adminController.getInvestments(req, res, next));
router.patch('/investments/listings/:id/valuation', requireAdmin2FA, (req, res, next) => adminController.updateStartupValuation(req, res, next));
router.post('/investments/listings/:id/distribute-exit', requireAdmin2FA, (req, res, next) => adminController.distributeStartupExit(req, res, next));
router.get('/token-allocations', (req, res, next) => adminController.getTokenAllocations(req, res, next));

// Deposit operations
router.get('/deposits', (req, res, next) => adminController.getDeposits(req, res, next));
router.post('/deposits/scan-blockchain', (req, res, next) => adminController.scanBscDeposits(req, res, next));
router.post('/deposits/:id/verify-onchain', (req, res, next) => adminController.verifyDepositOnChain(req, res, next));
router.patch('/deposits/:id/tracking-status', (req, res, next) => adminController.updateDepositTrackingStatus(req, res, next));
router.post('/deposits/manual', requireRole([Role.ADMIN]), (req, res, next) => adminController.createManualDeposit(req, res, next));
router.post('/deposits/:id/approve', requireAdmin2FA, (req, res, next) => adminController.approveDeposit(req, res, next));
router.post('/deposits/:id/reject', requireAdmin2FA, (req, res, next) => adminController.rejectDeposit(req, res, next));

// Withdrawal settlement desk operations
router.get('/withdrawals', (req, res, next) => adminController.getWithdrawals(req, res, next));
router.post('/withdrawals/:id/approve', requireAdmin2FA, (req, res, next) => adminController.approveWithdrawal(req, res, next));
router.post('/withdrawals/:id/settle', requireAdmin2FA, (req, res, next) => adminController.settleWithdrawal(req, res, next));
router.post('/withdrawals/:id/reject', requireAdmin2FA, (req, res, next) => adminController.rejectWithdrawal(req, res, next));

// KYC Compliance review, private document streaming & manual/email-channel updates
router.get('/kyc', (req, res, next) => adminController.getPendingKyc(req, res, next));
router.get('/kyc/:id/document', (req, res, next) => adminController.getKycDocumentFile(req, res, next));
router.post('/kyc/manual', requireAdmin2FA, (req, res, next) => adminController.manualUpdateKyc(req, res, next));
router.patch('/kyc/:id/status', requireAdmin2FA, (req, res, next) => adminController.updateKycStatus(req, res, next));
router.post('/kyc/:id/approve', requireAdmin2FA, (req, res, next) => adminController.approveKyc(req, res, next));
router.post('/kyc/:id/reject', requireAdmin2FA, (req, res, next) => adminController.rejectKyc(req, res, next));

// Compliance Policy (KYC Feature Gates, Anti-Spam, Duplicate Detection, New-User Limits)
router.get('/compliance/policy', (req, res, next) => adminController.getCompliancePolicy(req, res, next));
router.post('/compliance/policy', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateCompliancePolicy(req, res, next));
router.post('/users/:id/suspicious', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.updateUserSuspiciousStatus(req, res, next));
router.post('/users/:id/verify-email', requireRole([Role.ADMIN]), (req, res, next) => adminController.verifyUserEmailAdmin(req, res, next));

// Receiver Address Settings operations
router.get(
  '/settings/addresses',
  requireRole([Role.ADMIN, Role.STAFF]),
  (req, res, next) => adminController.getReceiverAddresses(req, res, next)
);

router.post(
  '/settings/addresses',
  requireRole([Role.ADMIN]),
  (req, res, next) => adminController.updateReceiverAddresses(req, res, next)
);

// Strict Admin-only endpoints
router.post(
  '/returns/run',
  requireRole([Role.ADMIN]),
  requireAdmin2FA,
  (req, res, next) => adminController.triggerMonthlyReturns(req, res, next)
);

router.get(
  '/ledger/reconcile',
  requireRole([Role.ADMIN]),
  (req, res, next) => adminController.getLedgerReconciliation(req, res, next)
);

router.get(
  '/ledger/journals',
  requireRole([Role.ADMIN]),
  (req, res, next) => adminController.getLedgerJournals(req, res, next)
);

router.get(
  '/ledger/revenue',
  requireRole([Role.ADMIN]),
  (req, res, next) => adminController.getPlatformRevenueAnalytics(req, res, next)
);

router.post(
  '/ledger/claim-revenue',
  requireRole([Role.ADMIN]),
  requireAdmin2FA,
  (req, res, next) => adminController.claimPlatformRevenue(req, res, next)
);

router.post(
  '/ledger/purge-e2e-sweeps',
  requireRole([Role.ADMIN]),
  (req, res, next) => adminController.purgeE2ETestSweeps(req, res, next)
);

router.post(
  '/system/purge-demo',
  requireRole([Role.ADMIN]),
  requireAdmin2FA,
  (req, res, next) => adminController.purgeDemoData(req, res, next)
);


// User Security & Account Controls
router.post('/users/:id/reset-password', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.resetUserPassword(req, res, next));
router.post('/users/:id/disable-2fa', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.disableUser2FA(req, res, next));
router.post('/users/:id/status', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateUserStatus(req, res, next));
router.post('/users/:id/p2p-status', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateUserP2PStatus(req, res, next));
router.patch('/users/:id/credibility', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateUserCredibility(req, res, next));
router.post('/users/:id/credibility', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateUserCredibility(req, res, next));

// Global Money Transfer / Remittance Corridors
router.get('/remittance/transfers', (req, res, next) => adminController.getRemittanceTransfers(req, res, next));
router.patch('/remittance/transfers/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.updateRemittanceTransfer(req, res, next));

// Startups & Venture Equity Management
router.post('/investments/listings', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.createStartupListing(req, res, next));
router.put('/investments/listings/:id', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateStartupListing(req, res, next));
router.delete('/investments/listings/:id', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.deleteStartupListing(req, res, next));
router.post('/investments/listings/:id/restore', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.restoreStartupListing(req, res, next));
router.post('/investments/listings/:id/sync-metrics', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.syncStartupListingMetrics(req, res, next));
router.post('/investments/commitments', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.createManualInvestmentCommitment(req, res, next));
router.delete('/investments/commitments/:id', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.deleteMockInvestmentCommitment(req, res, next));
router.post('/investments/commitments/:id/restore', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.restoreInvestmentCommitment(req, res, next));
router.post('/investments/inquiries/:id/reply', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.replyStartupInquiry(req, res, next));

// Investor Management & Startup Investment Tracking Module
router.get('/investor-management/overview', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.getAdminOverview(req, res, next)
);
router.get('/investor-management/export.csv', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.exportAdminCsv(req, res, next)
);
router.post('/investor-management/records', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.createRecord(req, res, next)
);
router.put('/investor-management/records/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.updateRecord(req, res, next)
);
router.post('/investor-management/startups/:listingId/progress', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.createProgressUpdate(req, res, next)
);
router.put('/investor-management/progress/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.updateProgressUpdate(req, res, next)
);
router.post('/investor-management/progress/:id/publish', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.publishProgressUpdate(req, res, next)
);
router.delete('/investor-management/progress/:id', requireRole([Role.ADMIN]), (req, res, next) =>
  investorManagementController.deleteProgressUpdate(req, res, next)
);
router.post('/investor-management/startups/:listingId/financials', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.createFinancialReport(req, res, next)
);
router.put('/investor-management/financials/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.updateFinancialReport(req, res, next)
);
router.post('/investor-management/financials/:id/publish', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  investorManagementController.publishFinancialReport(req, res, next)
);
router.delete('/investor-management/financials/:id', requireRole([Role.ADMIN]), (req, res, next) =>
  investorManagementController.deleteFinancialReport(req, res, next)
);

// Venture Fund Dealflow & Capital Matchmaking Desk
router.get('/dealflow/opportunities', (req, res, next) =>
  ventureMatchmakingController.adminListOpportunities(req, res, next)
);
router.post('/dealflow/opportunities', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminCreateOpportunity(req, res, next)
);
router.get('/dealflow/applications', (req, res, next) =>
  ventureMatchmakingController.adminListApplications(req, res, next)
);
router.patch('/dealflow/applications/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminUpdateApplicationStatus(req, res, next)
);
router.patch('/dealflow/opportunities/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminUpdateOpportunityStatus(req, res, next)
);
router.get('/dealflow/match-suggestions', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminGetMatchSuggestions(req, res, next)
);
router.get('/dealflow/matches', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminListMatches(req, res, next)
);
router.post('/dealflow/matches', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminCreateMatch(req, res, next)
);
router.patch('/dealflow/matches/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminUpdateMatch(req, res, next)
);
router.post('/dealflow/matches/:id/contact', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  ventureMatchmakingController.adminContactMatchParties(req, res, next)
);

// P2P Escrow, Corridors, Priority Desk Pricing/Liquidity, Onboarding Applications & Dispute Resolution
router.post('/p2p/assign-merchant', requireRole([Role.ADMIN]), (req, res, next) => adminController.assignP2PMerchant(req, res, next));
router.get('/p2p/corridors', (req, res, next) => adminController.getP2PCorridors(req, res, next));
router.post('/p2p/corridors', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateP2PCorridors(req, res, next));
router.get('/p2p/priority-desk', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.getP2PPriorityDeskConfig(req, res, next));
router.post('/p2p/priority-desk', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateP2PPriorityDeskConfig(req, res, next));
router.get('/p2p/applications', (req, res, next) => adminController.getP2PApplications(req, res, next));
router.post('/p2p/applications/:id/review', requireRole([Role.ADMIN, Role.STAFF]), requireAdmin2FA, (req, res, next) =>
  adminController.reviewP2PApplication(req, res, next)
);
router.patch('/p2p/applications/:id/documents', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  adminController.updateP2PApplicationDocuments(req, res, next)
);
router.post('/p2p/applications/:id/request-reupload', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) =>
  adminController.requestP2PApplicationReupload(req, res, next)
);
router.get('/p2p/orders', (req, res, next) => adminController.getP2POrders(req, res, next));
router.get('/p2p/orders/:id/messages', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.getP2POrderMessages(req, res, next));
router.post('/p2p/orders/:id/messages', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.sendP2POrderMessage(req, res, next));
router.post('/p2p/orders/:id/fulfill', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.fulfillP2POrder(req, res, next));
router.post('/p2p/orders/:id/cancel', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.cancelP2POrder(req, res, next));
router.post('/p2p/orders/:id/freeze', requireRole([Role.ADMIN]), (req, res, next) => adminController.freezeP2POrder(req, res, next));
router.post('/p2p/orders/:id/resolve', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.resolveP2PDispute(req, res, next));

// OTC Desks & Escrow Trade Management
router.post('/otc/desks/assign', requireRole([Role.ADMIN]), (req, res, next) => adminController.assignOtcDesk(req, res, next));
router.get('/otc/corridors', (req, res, next) => adminController.getOtcCorridors(req, res, next));
router.post('/otc/corridors', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateOtcCorridors(req, res, next));
router.get('/otc/desks', (req, res, next) => adminController.getOtcDesks(req, res, next));
router.patch('/otc/desks/:id', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateOtcDesk(req, res, next));
router.get('/otc/trades', (req, res, next) => adminController.getOtcTrades(req, res, next));
router.post('/otc/trades/:id/resolve', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.resolveOtcTrade(req, res, next));
router.get('/otc/inquiries', (req, res, next) => adminController.getOtcInquiries(req, res, next));

// Independent Platform-Wide OTC vs P2P Risk Limits (never mixed)
router.get('/risk-limits/otc', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.getOtcPlatformRiskLimits(req, res, next));
router.post('/risk-limits/otc', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateOtcPlatformRiskLimits(req, res, next));
router.get('/risk-limits/p2p', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.getP2PPlatformRiskLimits(req, res, next));
router.post('/risk-limits/p2p', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateP2PPlatformRiskLimits(req, res, next));

// Institutional Audit Logs & Unified Transaction Lookup
router.get('/transactions/lookup', (req, res, next) => adminController.lookupTransaction(req, res, next));
router.get('/audit-logs', requireRole([Role.ADMIN]), (req, res, next) => adminController.getAdminAuditLogs(req, res, next));

// System Controls & Announcement Broadcast
router.get('/system/status', (req, res, next) => adminController.getSystemStatus(req, res, next));
router.get('/system/email-health', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.getEmailHealth(req, res, next));
router.post('/system/email-test', requireRole([Role.ADMIN]), (req, res) => adminController.sendTestEmail(req, res));
router.post('/system/settings', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateSystemStatus(req, res, next));
router.post('/system/self-test', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.runFinancialSelfTest(req, res, next));
router.get('/system/backup-excel/status', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.getExcelBackupStatus(req, res, next));
router.post('/system/backup-excel/config', requireRole([Role.ADMIN]), (req, res, next) => adminController.updateExcelBackupConfig(req, res, next));
router.get('/system/backup-excel/download', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.downloadExcelBackup(req, res, next));
router.post('/system/backup-excel/send', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.sendExcelBackupEmail(req, res, next));

// Platform Analytics Overview, Real-Time Admin Notifications & Live Transaction Monitor (SSE + REST)
router.get('/analytics/overview', (req, res, next) => adminController.getPlatformOverviewAnalytics(req, res, next));
router.get('/notifications', (req, res, next) => adminController.getAdminNotifications(req, res, next));
router.get('/live-transactions', (req, res, next) => adminController.getLiveTransactions(req, res, next));
router.get('/live-transactions/stream', (req, res) => adminController.streamLiveTransactions(req, res));
router.get('/live-transactions/:ref/timeline', (req, res, next) => adminController.getLiveTransactionTimeline(req, res, next));

// Real-Time Liquidity, Exposure & Swap Risk Governance
router.get('/liquidity-risk', (req, res, next) => adminController.getLiquidityRiskOverview(req, res, next));
router.post('/liquidity-risk/config', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateLiquidityRiskConfig(req, res, next));
router.post('/liquidity-risk/swaps/:id/approve', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.approveSwapRequest(req, res, next));
router.post('/liquidity-risk/swaps/:id/reject', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.rejectSwapRequest(req, res, next));
router.post('/users/:id/swap-override', requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.updateUserSwapOverride(req, res, next));

// Central Master Feature Control, Safe Restoration Pre-Checks & Emergency Kill-Switches
router.get('/feature-controls', (req, res, next) => adminController.getFeatureControls(req, res, next));
router.get('/feature-controls/:key/precheck', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => adminController.runFeatureRestorationPrecheck(req, res, next));
router.post('/feature-controls/toggle', adminSensitiveActionLimiter, requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.toggleFeatureControl(req, res, next));
router.post('/feature-controls/bulk-toggle', adminSensitiveActionLimiter, requireRole([Role.ADMIN]), requireAdmin2FA, (req, res, next) => adminController.bulkToggleFeatureControls(req, res, next));
router.post('/feature-controls/emergency', adminSensitiveActionLimiter, requireRole([Role.ADMIN]), requireAdmin2FA, (req, res) => adminController.setEmergencyKillSwitch(req, res));

export default router;
