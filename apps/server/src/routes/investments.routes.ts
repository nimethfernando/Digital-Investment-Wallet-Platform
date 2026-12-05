import { Router } from 'express';
import { investmentsController } from '../controllers/investments.controller';
import { ventureMatchmakingController } from '../controllers/ventureMatchmaking.controller';
import { investorManagementController } from '../controllers/investorManagement.controller';
import { authenticateToken, optionalAuthenticateToken } from '../middleware/auth';
import { featureControlService } from '../services/featureControl.service';

const router = Router();

const requireVentureRead = featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, {
  skipComplianceCheck: true,
});
const requireDealflowRead = featureControlService.requireFeature('LENDER_INVESTOR_MATCHING', undefined, {
  skipComplianceCheck: true,
});

// Public / Guest-preview read-only browse endpoints (optional auth enriches watchlist & matched-only access)
router.get('/campaigns', optionalAuthenticateToken, requireVentureRead, (req, res, next) =>
  investmentsController.listCampaigns(req, res, next)
);
router.get('/campaigns/:slug', optionalAuthenticateToken, requireVentureRead, (req, res, next) =>
  investmentsController.getCampaign(req, res, next)
);
router.post('/fee-quote', optionalAuthenticateToken, requireVentureRead, (req, res, next) =>
  investmentsController.calculateFee(req, res, next)
);

// Browse Capital & Dealflow Matchmaking Opportunities (public published CLIENT_DEALFLOW + matched for signed-in users)
router.get('/dealflow/opportunities', optionalAuthenticateToken, requireDealflowRead, (req, res, next) =>
  ventureMatchmakingController.listOpportunities(req, res, next)
);
router.get('/dealflow/opportunities/:id', optionalAuthenticateToken, requireDealflowRead, (req, res, next) =>
  ventureMatchmakingController.getOpportunity(req, res, next)
);

// Protected: All capital commitments, applications, watchlist, inquiries, portfolio dashboards & dealflow actions require sign-in
router.use(authenticateToken);
router.post(
  '/invest',
  featureControlService.requireFeature('STARTUP_INVEST'),
  (req, res, next) => investmentsController.invest(req, res, next)
);
router.post(
  '/apply',
  featureControlService.requireFeature('STARTUP_APPLICATIONS'),
  (req, res, next) => investmentsController.applyForFunding(req, res, next)
);
router.post('/watchlist/toggle', requireVentureRead, (req, res, next) => investmentsController.toggleWatchlist(req, res, next));
router.post('/inquiries', requireVentureRead, (req, res, next) => investmentsController.submitInquiry(req, res, next));
router.get('/dashboard', featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) => investmentsController.getDashboard(req, res, next));
router.get('/investor-tracking', featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) =>
  investorManagementController.getMyInvestorTracking(req, res, next)
);
router.get('/investor-tracking/statement.csv', featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) =>
  investorManagementController.downloadMyStatementCsv(req, res, next)
);
router.get('/commitments/:id/exit-quote', featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) =>
  investmentsController.getCommitmentExitQuote(req, res, next)
);
router.post('/commitments/:id/redeem', featureControlService.requireFeature('VENTURE_INVESTMENTS', undefined, { isExistingPendingSettlement: true }), (req, res, next) =>
  investmentsController.redeemCommitment(req, res, next)
);
router.patch('/listings/:id/profile', featureControlService.requireFeature('STARTUP_APPLICATIONS', undefined, { skipComplianceCheck: true }), (req, res, next) =>
  investmentsController.updateStartupProfile(req, res, next)
);

// Protected: Dealflow Opportunity Post & Application Lifecycle
router.post('/dealflow/opportunities', featureControlService.requireFeature('LENDER_INVESTOR_MATCHING'), (req, res, next) =>
  ventureMatchmakingController.createOpportunity(req, res, next)
);
router.post('/dealflow/opportunities/:id/apply', featureControlService.requireFeature('LENDER_INVESTOR_MATCHING'), (req, res, next) =>
  ventureMatchmakingController.applyToOpportunity(req, res, next)
);
router.get('/dealflow/my-posts', requireDealflowRead, (req, res, next) =>
  ventureMatchmakingController.getMyOpportunities(req, res, next)
);
router.get('/dealflow/my-applications', requireDealflowRead, (req, res, next) =>
  ventureMatchmakingController.getMyApplications(req, res, next)
);
router.get('/dealflow/my-matches', requireDealflowRead, (req, res, next) =>
  ventureMatchmakingController.getMyMatches(req, res, next)
);

export default router;

