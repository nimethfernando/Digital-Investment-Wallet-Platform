import { Router } from 'express';
import { otcController } from '../controllers/otc.controller';
import { authenticateToken } from '../middleware/auth';
import { featureControlService } from '../services/featureControl.service';

const router = Router();

const requireOtcModuleRead = featureControlService.requireFeature('OTC_DESK', undefined, {
  skipComplianceCheck: true,
});

const requireOtcCreateRequest = featureControlService.requireFeature('OTC_CREATE_REQUEST', async (req) => {
  const tradeType = String(req.body?.tradeType || req.body?.side || '').toUpperCase();
  if (tradeType.includes('BUY')) {
    await featureControlService.assertFeatureEnabled('OTC_BUY');
  } else if (tradeType.includes('SELL')) {
    await featureControlService.assertFeatureEnabled('OTC_SELL');
  }
  await featureControlService.assertCurrencyEnabled(req.body?.cryptoCurrency);
  await featureControlService.assertCurrencyEnabled(req.body?.fiatCurrency);
});

const requireOtcSettlement = featureControlService.requireFeature('OTC_SETTLEMENT', undefined, {
  skipComplianceCheck: true,
  isExistingPendingSettlement: true,
});

const requireOtcHistory = featureControlService.requireFeature('OTC_HISTORY', undefined, {
  skipComplianceCheck: true,
  isExistingPendingSettlement: true,
});

// Protected: All OTC desk discovery, corridors, rates, operator and customer routes require authentication
router.use(authenticateToken);

router.get('/corridors', requireOtcModuleRead, (req, res, next) => otcController.getCorridors(req, res, next));
router.get('/desks', requireOtcModuleRead, (req, res, next) => otcController.listDesks(req, res, next));
router.get('/rates', requireOtcModuleRead, (req, res, next) => otcController.getRates(req, res, next));

// Desk Operator Management
router.post('/apply', requireOtcCreateRequest, (req, res, next) => otcController.applyOtcDesk(req, res, next));
router.post('/deposit/refund', requireOtcSettlement, (req, res, next) => otcController.refundOtcDeposit(req, res, next));
router.get('/my-desk', requireOtcModuleRead, (req, res, next) => otcController.getMyDesk(req, res, next));
router.patch('/my-desk', requireOtcCreateRequest, (req, res, next) => otcController.updateMyDesk(req, res, next));

// Quote & Trade Lifecycle
router.get('/my-trades', requireOtcHistory, (req, res, next) => otcController.getMyTrades(req, res, next));
router.post('/quote', requireOtcCreateRequest, (req, res, next) => otcController.requestQuote(req, res, next));
router.post('/trades/accept-quote', requireOtcCreateRequest, (req, res, next) => otcController.acceptQuote(req, res, next));
router.get('/trades/:id', requireOtcHistory, (req, res, next) => otcController.getTrade(req, res, next));
router.post('/trades/:id/messages', requireOtcSettlement, (req, res, next) => otcController.sendMessage(req, res, next));
router.post('/trades/:id/mark-paid', requireOtcSettlement, (req, res, next) => otcController.markPaid(req, res, next));
router.post('/trades/:id/release', requireOtcSettlement, (req, res, next) => otcController.releaseEscrow(req, res, next));
router.post('/trades/:id/complete', requireOtcSettlement, (req, res, next) => otcController.releaseEscrow(req, res, next));
router.post('/trades/:id/dispute', requireOtcSettlement, (req, res, next) => otcController.disputeTrade(req, res, next));
router.post('/trades/:id/cancel', requireOtcSettlement, (req, res, next) => otcController.cancelTrade(req, res, next));

// Pre-Trade OTC Desk Inquiries (Ask availability / currency before escrow)
router.post('/desks/:deskId/inquire', requireOtcCreateRequest, (req, res, next) => otcController.createInquiry(req, res, next));
router.get('/inquiries', requireOtcHistory, (req, res, next) => otcController.getMyInquiries(req, res, next));
router.get('/inquiries/:id', requireOtcHistory, (req, res, next) => otcController.getInquiry(req, res, next));
router.post('/inquiries/:id/messages', requireOtcSettlement, (req, res, next) => otcController.sendInquiryMessage(req, res, next));

export default router;
