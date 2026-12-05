"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const investments_controller_1 = require("../controllers/investments.controller");
const ventureMatchmaking_controller_1 = require("../controllers/ventureMatchmaking.controller");
const investorManagement_controller_1 = require("../controllers/investorManagement.controller");
const auth_1 = require("../middleware/auth");
const featureControl_service_1 = require("../services/featureControl.service");
const router = (0, express_1.Router)();
const requireVentureRead = featureControl_service_1.featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, {
    skipComplianceCheck: true,
});
const requireDealflowRead = featureControl_service_1.featureControlService.requireFeature('LENDER_INVESTOR_MATCHING', undefined, {
    skipComplianceCheck: true,
});
// Public / Guest-preview read-only browse endpoints (optional auth enriches watchlist & matched-only access)
router.get('/campaigns', auth_1.optionalAuthenticateToken, requireVentureRead, (req, res, next) => investments_controller_1.investmentsController.listCampaigns(req, res, next));
router.get('/campaigns/:slug', auth_1.optionalAuthenticateToken, requireVentureRead, (req, res, next) => investments_controller_1.investmentsController.getCampaign(req, res, next));
router.post('/fee-quote', auth_1.optionalAuthenticateToken, requireVentureRead, (req, res, next) => investments_controller_1.investmentsController.calculateFee(req, res, next));
// Browse Capital & Dealflow Matchmaking Opportunities (public published CLIENT_DEALFLOW + matched for signed-in users)
router.get('/dealflow/opportunities', auth_1.optionalAuthenticateToken, requireDealflowRead, (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.listOpportunities(req, res, next));
router.get('/dealflow/opportunities/:id', auth_1.optionalAuthenticateToken, requireDealflowRead, (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.getOpportunity(req, res, next));
// Protected: All capital commitments, applications, watchlist, inquiries, portfolio dashboards & dealflow actions require sign-in
router.use(auth_1.authenticateToken);
router.post('/invest', featureControl_service_1.featureControlService.requireFeature('STARTUP_INVEST'), (req, res, next) => investments_controller_1.investmentsController.invest(req, res, next));
router.post('/apply', featureControl_service_1.featureControlService.requireFeature('STARTUP_APPLICATIONS'), (req, res, next) => investments_controller_1.investmentsController.applyForFunding(req, res, next));
router.post('/watchlist/toggle', requireVentureRead, (req, res, next) => investments_controller_1.investmentsController.toggleWatchlist(req, res, next));
router.post('/inquiries', requireVentureRead, (req, res, next) => investments_controller_1.investmentsController.submitInquiry(req, res, next));
router.get('/dashboard', featureControl_service_1.featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) => investments_controller_1.investmentsController.getDashboard(req, res, next));
router.get('/investor-tracking', featureControl_service_1.featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) => investorManagement_controller_1.investorManagementController.getMyInvestorTracking(req, res, next));
router.get('/investor-tracking/statement.csv', featureControl_service_1.featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) => investorManagement_controller_1.investorManagementController.downloadMyStatementCsv(req, res, next));
router.get('/commitments/:id/exit-quote', featureControl_service_1.featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) => investments_controller_1.investmentsController.getCommitmentExitQuote(req, res, next));
router.post('/commitments/:id/redeem', featureControl_service_1.featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { isExistingPendingSettlement: true }), (req, res, next) => investments_controller_1.investmentsController.redeemCommitment(req, res, next));
router.patch('/listings/:id/profile', featureControl_service_1.featureControlService.requireFeature('STARTUP_APPLICATIONS', undefined, { skipComplianceCheck: true }), (req, res, next) => investments_controller_1.investmentsController.updateStartupProfile(req, res, next));
// Protected: Dealflow Opportunity Post & Application Lifecycle
router.post('/dealflow/opportunities', featureControl_service_1.featureControlService.requireFeature('LENDER_INVESTOR_MATCHING'), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.createOpportunity(req, res, next));
router.post('/dealflow/opportunities/:id/apply', featureControl_service_1.featureControlService.requireFeature('LENDER_INVESTOR_MATCHING'), (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.applyToOpportunity(req, res, next));
router.get('/dealflow/my-posts', requireDealflowRead, (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.getMyOpportunities(req, res, next));
router.get('/dealflow/my-applications', requireDealflowRead, (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.getMyApplications(req, res, next));
router.get('/dealflow/my-matches', requireDealflowRead, (req, res, next) => ventureMatchmaking_controller_1.ventureMatchmakingController.getMyMatches(req, res, next));
exports.default = router;
