"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const admin_controller_1 = require("../controllers/admin.controller");
const ventureMatchmaking_controller_1 = require("../controllers/ventureMatchmaking.controller");
const investorManagement_controller_1 = require("../controllers/investorManagement.controller");
const fdEarlyRedemption_service_1 = require("../services/fdEarlyRedemption.service");
const auth_1 = require("../middleware/auth");
const rate_limiter_1 = require("../middleware/rate-limiter");
const client_1 = require("@prisma/client");
const router = (0, express_1.Router)();
router.use(rate_limiter_1.adminApiLimiter);
router.use(auth_1.requireAdminSecurityHeadersAndCsrf);
router.use(auth_1.authenticateToken);
router.use((0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]));
// User Management operations
router.get('/users', (req, res, next) => admin_controller_1.adminController.getUsers(req, res, next));
router.post('/users/create', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.createUser(req, res, next));
router.get('/users/:id/client-view', (req, res, next) => admin_controller_1.adminController.getUserClientView(req, res, next));
router.get('/users/:id/portfolio-breakdown', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getUserPortfolioBreakdown(req, res, next));
router.get('/tokens', (req, res, next) => admin_controller_1.adminController.getTokenHolders(req, res, next));
router.delete('/tokens/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.deleteTokenHolder(req, res, next));
router.post('/tokens/:id/restore', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.restoreTokenHolder(req, res, next));
router.post('/token/policy', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateTokenPolicy(req, res, next));
router.patch('/token/policy', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateTokenPolicy(req, res, next));
router.get('/newsletter/subscribers', (req, res, next) => admin_controller_1.adminController.getNewsletterSubscribers(req, res, next));
router.delete('/newsletter/subscribers/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.deleteNewsletterSubscriber(req, res, next));
router.get('/users/:id', (req, res, next) => admin_controller_1.adminController.getUserDetails(req, res, next));
router.patch('/users/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateUser(req, res, next));
router.post('/users/:id/adjust-balance', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.adjustUserBalance(req, res, next));
// Platform Configuration & Commissions
router.get('/settings/config', (req, res, next) => admin_controller_1.adminController.getPlatformConfig(req, res, next));
router.post('/settings/config', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updatePlatformConfig(req, res, next));
// Real-Time Exchange Rate Controls
router.get('/rates', (req, res, next) => admin_controller_1.adminController.getExchangeRates(req, res, next));
router.put('/rates', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateExchangeRates(req, res, next));
router.post('/rates/refresh', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.refreshExchangeRates(req, res, next));
// Package operations
router.get('/packages', (req, res, next) => admin_controller_1.adminController.getPackages(req, res, next));
router.get('/packages/plans', (req, res, next) => admin_controller_1.adminController.getPublicFdPlans(req, res, next));
router.post('/packages/plans', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.createPublicFdPlan(req, res, next));
router.patch('/packages/plans/:planId', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updatePublicFdPlan(req, res, next));
router.delete('/packages/plans/:planId', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.deletePublicFdPlan(req, res, next));
router.post('/packages/create', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.createPackage(req, res, next));
router.post('/packages/:id/approve', (req, res, next) => admin_controller_1.adminController.approvePackage(req, res, next));
router.post('/packages/:id/credit-yield', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.creditSinglePackageYield(req, res, next));
router.post('/packages/:id/settle-full', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.settleFullPackage(req, res, next));
router.patch('/packages/:id/tenure', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updatePackageTenure(req, res, next));
router.patch('/packages/:id', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updatePackageTenure(req, res, next));
router.delete('/packages/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.deletePackage(req, res, next));
// FD Early Redemption ("Breaking an FD") review & processing — strictly ADMIN-only approval
router.get('/packages/early-redemptions', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), async (req, res, next) => {
    try {
        const data = await fdEarlyRedemption_service_1.fdEarlyRedemptionService.listForAdmin({
            status: req.query.status ? String(req.query.status) : undefined,
            page: req.query.page ? Number(req.query.page) : 1,
            limit: req.query.limit ? Number(req.query.limit) : 50,
        });
        res.json({ success: true, data, ...data });
    }
    catch (err) {
        next(err);
    }
});
router.post('/packages/early-redemptions/:id/approve', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, async (req, res, next) => {
    try {
        const adminUserId = String(req.user.id);
        const data = await fdEarlyRedemption_service_1.fdEarlyRedemptionService.adminApprove(String(req.params.id), adminUserId, req.body?.adminNotes, req.ip);
        res.json({
            success: true,
            message: `FD early redemption approved: ${data.netAmount} ${data.currency} credited to client, ${data.penaltyAmount} ${data.currency} (${data.penaltyPct}%) recorded as platform income.`,
            data,
        });
    }
    catch (err) {
        next(err);
    }
});
router.post('/packages/early-redemptions/:id/reject', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, async (req, res, next) => {
    try {
        const adminUserId = String(req.user.id);
        const data = await fdEarlyRedemption_service_1.fdEarlyRedemptionService.adminReject(String(req.params.id), adminUserId, req.body?.reason || req.body?.adminNotes || 'Rejected by Admin', req.ip);
        res.json({
            success: true,
            message: 'FD early redemption request rejected.',
            data,
        });
    }
    catch (err) {
        next(err);
    }
});
// Startup Equity & Token Allocation operations
router.get('/investments', (req, res, next) => admin_controller_1.adminController.getInvestments(req, res, next));
router.patch('/investments/listings/:id/valuation', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateStartupValuation(req, res, next));
router.post('/investments/listings/:id/distribute-exit', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.distributeStartupExit(req, res, next));
router.get('/token-allocations', (req, res, next) => admin_controller_1.adminController.getTokenAllocations(req, res, next));
// Deposit operations
router.get('/deposits', (req, res, next) => admin_controller_1.adminController.getDeposits(req, res, next));
router.post('/deposits/scan-blockchain', (req, res, next) => admin_controller_1.adminController.scanBscDeposits(req, res, next));
router.post('/deposits/:id/verify-onchain', (req, res, next) => admin_controller_1.adminController.verifyDepositOnChain(req, res, next));
router.patch('/deposits/:id/tracking-status', (req, res, next) => admin_controller_1.adminController.updateDepositTrackingStatus(req, res, next));
router.post('/deposits/manual', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.createManualDeposit(req, res, next));
router.post('/deposits/:id/approve', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.approveDeposit(req, res, next));
router.post('/deposits/:id/reject', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.rejectDeposit(req, res, next));
// Withdrawal settlement desk operations
router.get('/withdrawals', (req, res, next) => admin_controller_1.adminController.getWithdrawals(req, res, next));
router.post('/withdrawals/:id/approve', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.approveWithdrawal(req, res, next));
router.post('/withdrawals/:id/settle', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.settleWithdrawal(req, res, next));
router.post('/withdrawals/:id/reject', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.rejectWithdrawal(req, res, next));
// KYC Compliance review, private document streaming & manual/email-channel updates
router.get('/kyc', (req, res, next) => admin_controller_1.adminController.getPendingKyc(req, res, next));
router.get('/kyc/:id/document', (req, res, next) => admin_controller_1.adminController.getKycDocumentFile(req, res, next));
router.post('/kyc/manual', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.manualUpdateKyc(req, res, next));
router.patch('/kyc/:id/status', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateKycStatus(req, res, next));
router.post('/kyc/:id/approve', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.approveKyc(req, res, next));
router.post('/kyc/:id/reject', auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.rejectKyc(req, res, next));
// Compliance Policy (KYC Feature Gates, Anti-Spam, Duplicate Detection, New-User Limits)
router.get('/compliance/policy', (req, res, next) => admin_controller_1.adminController.getCompliancePolicy(req, res, next));
router.post('/compliance/policy', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateCompliancePolicy(req, res, next));
router.post('/users/:id/suspicious', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.updateUserSuspiciousStatus(req, res, next));
router.post('/users/:id/verify-email', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.verifyUserEmailAdmin(req, res, next));
// Receiver Address Settings operations
router.get('/settings/addresses', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getReceiverAddresses(req, res, next));
router.post('/settings/addresses', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateReceiverAddresses(req, res, next));
// Strict Admin-only endpoints
router.post('/returns/run', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.triggerMonthlyReturns(req, res, next));
router.get('/ledger/reconcile', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.getLedgerReconciliation(req, res, next));
router.get('/ledger/journals', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.getLedgerJournals(req, res, next));
router.get('/ledger/revenue', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.getPlatformRevenueAnalytics(req, res, next));
router.post('/ledger/claim-revenue', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.claimPlatformRevenue(req, res, next));
router.post('/ledger/purge-e2e-sweeps', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.purgeE2ETestSweeps(req, res, next));
router.post('/system/purge-demo', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.purgeDemoData(req, res, next));
// User Security & Account Controls
router.post('/users/:id/reset-password', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.resetUserPassword(req, res, next));
router.post('/users/:id/disable-2fa', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.disableUser2FA(req, res, next));
router.post('/users/:id/status', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateUserStatus(req, res, next));
router.post('/users/:id/p2p-status', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateUserP2PStatus(req, res, next));
router.patch('/users/:id/credibility', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateUserCredibility(req, res, next));
router.post('/users/:id/credibility', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateUserCredibility(req, res, next));
// Global Money Transfer / Remittance Corridors
router.get('/remittance/transfers', (req, res, next) => admin_controller_1.adminController.getRemittanceTransfers(req, res, next));
router.patch('/remittance/transfers/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.updateRemittanceTransfer(req, res, next));
// Startups & Venture Equity Management
router.post('/investments/listings', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.createStartupListing(req, res, next));
router.put('/investments/listings/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateStartupListing(req, res, next));
router.delete('/investments/listings/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.deleteStartupListing(req, res, next));
router.post('/investments/listings/:id/restore', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.restoreStartupListing(req, res, next));
router.post('/investments/listings/:id/sync-metrics', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.syncStartupListingMetrics(req, res, next));
router.post('/investments/commitments', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.createManualInvestmentCommitment(req, res, next));
router.delete('/investments/commitments/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.deleteMockInvestmentCommitment(req, res, next));
router.post('/investments/commitments/:id/restore', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.restoreInvestmentCommitment(req, res, next));
router.post('/investments/inquiries/:id/reply', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.replyStartupInquiry(req, res, next));
// Investor Management & Startup Investment Tracking Module
router.get('/investor-management/overview', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.getAdminOverview(req, res, next));
router.get('/investor-management/export.csv', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.exportAdminCsv(req, res, next));
router.post('/investor-management/records', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.createRecord(req, res, next));
router.put('/investor-management/records/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.updateRecord(req, res, next));
router.post('/investor-management/startups/:listingId/progress', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.createProgressUpdate(req, res, next));
router.put('/investor-management/progress/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.updateProgressUpdate(req, res, next));
router.post('/investor-management/progress/:id/publish', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.publishProgressUpdate(req, res, next));
router.delete('/investor-management/progress/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => investorManagement_controller_1.investorManagementController.deleteProgressUpdate(req, res, next));
router.post('/investor-management/startups/:listingId/financials', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.createFinancialReport(req, res, next));
router.put('/investor-management/financials/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.updateFinancialReport(req, res, next));
router.post('/investor-management/financials/:id/publish', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => investorManagement_controller_1.investorManagementController.publishFinancialReport(req, res, next));
router.delete('/investor-management/financials/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => investorManagement_controller_1.investorManagementController.deleteFinancialReport(req, res, next));
// Venture Fund Dealflow & Capital Matchmaking Desk
router.get('/dealflow/opportunities', (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminListOpportunities(req, res, next));
router.post('/dealflow/opportunities', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminCreateOpportunity(req, res, next));
router.get('/dealflow/applications', (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminListApplications(req, res, next));
router.patch('/dealflow/applications/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminUpdateApplicationStatus(req, res, next));
router.patch('/dealflow/opportunities/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminUpdateOpportunityStatus(req, res, next));
router.get('/dealflow/match-suggestions', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminGetMatchSuggestions(req, res, next));
router.get('/dealflow/matches', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminListMatches(req, res, next));
router.post('/dealflow/matches', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminCreateMatch(req, res, next));
router.patch('/dealflow/matches/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminUpdateMatch(req, res, next));
router.post('/dealflow/matches/:id/contact', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.adminContactMatchParties(req, res, next));
// P2P Escrow, Corridors, Priority Desk Pricing/Liquidity, Onboarding Applications & Dispute Resolution
router.post('/p2p/assign-merchant', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.assignP2PMerchant(req, res, next));
router.get('/p2p/corridors', (req, res, next) => admin_controller_1.adminController.getP2PCorridors(req, res, next));
router.post('/p2p/corridors', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateP2PCorridors(req, res, next));
router.get('/p2p/priority-desk', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getP2PPriorityDeskConfig(req, res, next));
router.post('/p2p/priority-desk', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateP2PPriorityDeskConfig(req, res, next));
router.get('/p2p/applications', (req, res, next) => admin_controller_1.adminController.getP2PApplications(req, res, next));
router.post('/p2p/applications/:id/review', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.reviewP2PApplication(req, res, next));
router.patch('/p2p/applications/:id/documents', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.updateP2PApplicationDocuments(req, res, next));
router.post('/p2p/applications/:id/request-reupload', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.requestP2PApplicationReupload(req, res, next));
router.get('/p2p/orders', (req, res, next) => admin_controller_1.adminController.getP2POrders(req, res, next));
router.get('/p2p/orders/:id/messages', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getP2POrderMessages(req, res, next));
router.post('/p2p/orders/:id/messages', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.sendP2POrderMessage(req, res, next));
router.post('/p2p/orders/:id/fulfill', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.fulfillP2POrder(req, res, next));
router.post('/p2p/orders/:id/cancel', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.cancelP2POrder(req, res, next));
router.post('/p2p/orders/:id/freeze', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.freezeP2POrder(req, res, next));
router.post('/p2p/orders/:id/resolve', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.resolveP2PDispute(req, res, next));
// OTC Desks & Escrow Trade Management
router.post('/otc/desks/assign', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.assignOtcDesk(req, res, next));
router.get('/otc/corridors', (req, res, next) => admin_controller_1.adminController.getOtcCorridors(req, res, next));
router.post('/otc/corridors', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateOtcCorridors(req, res, next));
router.get('/otc/desks', (req, res, next) => admin_controller_1.adminController.getOtcDesks(req, res, next));
router.patch('/otc/desks/:id', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateOtcDesk(req, res, next));
router.get('/otc/trades', (req, res, next) => admin_controller_1.adminController.getOtcTrades(req, res, next));
router.post('/otc/trades/:id/resolve', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.resolveOtcTrade(req, res, next));
router.get('/otc/inquiries', (req, res, next) => admin_controller_1.adminController.getOtcInquiries(req, res, next));
// Independent Platform-Wide OTC vs P2P Risk Limits (never mixed)
router.get('/risk-limits/otc', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getOtcPlatformRiskLimits(req, res, next));
router.post('/risk-limits/otc', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateOtcPlatformRiskLimits(req, res, next));
router.get('/risk-limits/p2p', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getP2PPlatformRiskLimits(req, res, next));
router.post('/risk-limits/p2p', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateP2PPlatformRiskLimits(req, res, next));
// Institutional Audit Logs & Unified Transaction Lookup
router.get('/transactions/lookup', (req, res, next) => admin_controller_1.adminController.lookupTransaction(req, res, next));
router.get('/audit-logs', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.getAdminAuditLogs(req, res, next));
// System Controls & Announcement Broadcast
router.get('/system/status', (req, res, next) => admin_controller_1.adminController.getSystemStatus(req, res, next));
router.get('/system/email-health', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getEmailHealth(req, res, next));
router.post('/system/email-test', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res) => admin_controller_1.adminController.sendTestEmail(req, res));
router.post('/system/settings', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateSystemStatus(req, res, next));
router.post('/system/self-test', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.runFinancialSelfTest(req, res, next));
router.get('/system/backup-excel/status', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.getExcelBackupStatus(req, res, next));
router.post('/system/backup-excel/config', (0, auth_1.requireRole)([client_1.Role.ADMIN]), (req, res, next) => admin_controller_1.adminController.updateExcelBackupConfig(req, res, next));
router.get('/system/backup-excel/download', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.downloadExcelBackup(req, res, next));
router.post('/system/backup-excel/send', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.sendExcelBackupEmail(req, res, next));
// Platform Analytics Overview, Real-Time Admin Notifications & Live Transaction Monitor (SSE + REST)
router.get('/analytics/overview', (req, res, next) => admin_controller_1.adminController.getPlatformOverviewAnalytics(req, res, next));
router.get('/notifications', (req, res, next) => admin_controller_1.adminController.getAdminNotifications(req, res, next));
router.get('/live-transactions', (req, res, next) => admin_controller_1.adminController.getLiveTransactions(req, res, next));
router.get('/live-transactions/stream', (req, res) => admin_controller_1.adminController.streamLiveTransactions(req, res));
router.get('/live-transactions/:ref/timeline', (req, res, next) => admin_controller_1.adminController.getLiveTransactionTimeline(req, res, next));
// Real-Time Liquidity, Exposure & Swap Risk Governance
router.get('/liquidity-risk', (req, res, next) => admin_controller_1.adminController.getLiquidityRiskOverview(req, res, next));
router.post('/liquidity-risk/config', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateLiquidityRiskConfig(req, res, next));
router.post('/liquidity-risk/swaps/:id/approve', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.approveSwapRequest(req, res, next));
router.post('/liquidity-risk/swaps/:id/reject', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.rejectSwapRequest(req, res, next));
router.post('/users/:id/swap-override', (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.updateUserSwapOverride(req, res, next));
// Central Master Feature Control, Safe Restoration Pre-Checks & Emergency Kill-Switches
router.get('/feature-controls', (req, res, next) => admin_controller_1.adminController.getFeatureControls(req, res, next));
router.get('/feature-controls/:key/precheck', (0, auth_1.requireRole)([client_1.Role.ADMIN, client_1.Role.STAFF]), (req, res, next) => admin_controller_1.adminController.runFeatureRestorationPrecheck(req, res, next));
router.post('/feature-controls/toggle', rate_limiter_1.adminSensitiveActionLimiter, (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.toggleFeatureControl(req, res, next));
router.post('/feature-controls/bulk-toggle', rate_limiter_1.adminSensitiveActionLimiter, (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res, next) => admin_controller_1.adminController.bulkToggleFeatureControls(req, res, next));
router.post('/feature-controls/emergency', rate_limiter_1.adminSensitiveActionLimiter, (0, auth_1.requireRole)([client_1.Role.ADMIN]), auth_1.requireAdmin2FA, (req, res) => admin_controller_1.adminController.setEmergencyKillSwitch(req, res));
exports.default = router;
