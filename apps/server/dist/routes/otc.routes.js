"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const otc_controller_1 = require("../controllers/otc.controller");
const auth_1 = require("../middleware/auth");
const featureControl_service_1 = require("../services/featureControl.service");
const router = (0, express_1.Router)();
const requireOtcModuleRead = featureControl_service_1.featureControlService.requireFeature('OTC_DESK', undefined, {
    skipComplianceCheck: true,
});
const requireOtcCreateRequest = featureControl_service_1.featureControlService.requireFeature('OTC_CREATE_REQUEST', async (req) => {
    const tradeType = String(req.body?.tradeType || req.body?.side || '').toUpperCase();
    const direction = String(req.body?.direction || '').toUpperCase();
    if (tradeType.includes('BUY') || direction === 'DESK_SELLS_USDT') {
        await featureControl_service_1.featureControlService.assertFeatureEnabled('OTC_BUY');
    }
    else if (tradeType.includes('SELL') || direction === 'DESK_BUYS_USDT') {
        await featureControl_service_1.featureControlService.assertFeatureEnabled('OTC_SELL');
    }
    await featureControl_service_1.featureControlService.assertCurrencyEnabled(req.body?.cryptoCurrency);
    await featureControl_service_1.featureControlService.assertCurrencyEnabled(req.body?.fiatCurrency);
});
const requireOtcSettlement = featureControl_service_1.featureControlService.requireFeature('OTC_SETTLEMENT', undefined, {
    skipComplianceCheck: true,
    isExistingPendingSettlement: true,
});
const requireOtcHistory = featureControl_service_1.featureControlService.requireFeature('OTC_HISTORY', undefined, {
    skipComplianceCheck: true,
    isExistingPendingSettlement: true,
});
// Protected: All OTC desk discovery, corridors, rates, operator and customer routes require authentication
router.use(auth_1.authenticateToken);
router.get('/corridors', requireOtcModuleRead, (req, res, next) => otc_controller_1.otcController.getCorridors(req, res, next));
router.get('/desks', requireOtcModuleRead, (req, res, next) => otc_controller_1.otcController.listDesks(req, res, next));
router.get('/rates', requireOtcModuleRead, (req, res, next) => otc_controller_1.otcController.getRates(req, res, next));
// Desk Operator Management
router.post('/apply', requireOtcCreateRequest, (req, res, next) => otc_controller_1.otcController.applyOtcDesk(req, res, next));
router.post('/deposit/refund', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.refundOtcDeposit(req, res, next));
router.get('/my-desk', requireOtcModuleRead, (req, res, next) => otc_controller_1.otcController.getMyDesk(req, res, next));
router.get('/operator-dashboard', requireOtcModuleRead, (req, res, next) => otc_controller_1.otcController.getOperatorDashboard(req, res, next));
router.patch('/my-desk', requireOtcCreateRequest, (req, res, next) => otc_controller_1.otcController.updateMyDesk(req, res, next));
// Quote & Trade Lifecycle
router.get('/my-trades', requireOtcHistory, (req, res, next) => otc_controller_1.otcController.getMyTrades(req, res, next));
router.post('/quote', requireOtcCreateRequest, (req, res, next) => otc_controller_1.otcController.requestQuote(req, res, next));
router.post('/trades/accept-quote', requireOtcCreateRequest, (req, res, next) => otc_controller_1.otcController.acceptQuote(req, res, next));
router.get('/trades/:id', requireOtcHistory, (req, res, next) => otc_controller_1.otcController.getTrade(req, res, next));
router.post('/trades/:id/messages', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.sendMessage(req, res, next));
router.post('/trades/:id/mark-paid', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.markPaid(req, res, next));
router.post('/trades/:id/release', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.releaseEscrow(req, res, next));
router.post('/trades/:id/complete', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.releaseEscrow(req, res, next));
router.post('/trades/:id/dispute', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.disputeTrade(req, res, next));
router.post('/trades/:id/cancel', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.cancelTrade(req, res, next));
// Pre-Trade OTC Desk Inquiries (Ask availability / currency before escrow)
router.post('/desks/:deskId/inquire', requireOtcCreateRequest, (req, res, next) => otc_controller_1.otcController.createInquiry(req, res, next));
router.get('/inquiries', requireOtcHistory, (req, res, next) => otc_controller_1.otcController.getMyInquiries(req, res, next));
router.get('/inquiries/:id', requireOtcHistory, (req, res, next) => otc_controller_1.otcController.getInquiry(req, res, next));
router.post('/inquiries/:id/messages', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.sendInquiryMessage(req, res, next));
// Independent Counter-Based OTC Terminal (Avora-Controlled Escrow & Order-Specific Custody QR)
router.post('/orders/onchain', requireOtcCreateRequest, (req, res, next) => otc_controller_1.otcController.createCustomerOnChainOrder(req, res, next));
router.post('/counter-orders', requireOtcCreateRequest, (req, res, next) => otc_controller_1.otcController.createCounterOrder(req, res, next));
router.get('/counter-orders', requireOtcHistory, (req, res, next) => otc_controller_1.otcController.listMyCounterOrders(req, res, next));
router.get('/counter-orders/:idOrCode', requireOtcHistory, (req, res, next) => otc_controller_1.otcController.getCounterOrder(req, res, next));
router.post('/counter-orders/:idOrCode/accept', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.acceptCounterOrder(req, res, next));
router.post('/counter-orders/:id/verify-tx', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.verifyCounterOrderBscTx(req, res, next));
router.post('/counter-orders/:id/mark-fiat-paid', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.markCounterOrderFiatPaid(req, res, next));
router.post('/counter-orders/:id/complete', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.completeCounterOrderSettlement(req, res, next));
router.post('/counter-orders/:id/cancel', requireOtcSettlement, (req, res, next) => otc_controller_1.otcController.cancelCounterOrder(req, res, next));
exports.default = router;
