"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const package_controller_1 = require("../controllers/package.controller");
const auth_1 = require("../middleware/auth");
const featureControl_service_1 = require("../services/featureControl.service");
const fdEarlyRedemption_service_1 = require("../services/fdEarlyRedemption.service");
const router = (0, express_1.Router)();
// Public FD plans & tiers catalog (visible on /packages to both visitors and authenticated investors)
router.get('/tiers', auth_1.optionalAuthenticateToken, featureControl_service_1.featureControlService.requireFeature('FD_PACKAGES', undefined, { skipComplianceCheck: true }), (req, res, next) => package_controller_1.packageController.getTiers(req, res, next));
// All user-specific package & purchase endpoints require authentication
router.use(auth_1.authenticateToken);
router.get('/', featureControl_service_1.featureControlService.requireFeature('FD_PACKAGES', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) => package_controller_1.packageController.getUserPackages(req, res, next));
router.post('/purchase', featureControl_service_1.featureControlService.requireFeature('FD_PURCHASE', async (req) => {
    await featureControl_service_1.featureControlService.assertCurrencyEnabled(req.body?.currency);
    await featureControl_service_1.featureControlService.assertGatewayEnabled(req.body?.depositMethod);
}), (req, res, next) => package_controller_1.packageController.purchase(req, res, next));
/**
 * FD Early Redemption (breaking an FD before maturity)
 * Users can only QUOTE / REQUEST / CANCEL. Processing is Admin-only (see admin.routes.ts).
 * All amounts are computed server-side; request body amounts are never read.
 */
router.get('/early-redemptions', async (req, res, next) => {
    try {
        const data = await fdEarlyRedemption_service_1.fdEarlyRedemptionService.listForUser(req.user.id);
        res.json({ success: true, data, requests: data });
    }
    catch (err) {
        next(err);
    }
});
router.get('/:id/early-redemption/quote', async (req, res, next) => {
    try {
        const data = await fdEarlyRedemption_service_1.fdEarlyRedemptionService.getQuote(req.user.id, String(req.params.id));
        res.json({ success: true, data });
    }
    catch (err) {
        next(err);
    }
});
router.post('/:id/early-redemption', featureControl_service_1.featureControlService.requireFeature('FD_EARLY_REDEMPTION', undefined, { isExistingPendingSettlement: true }), async (req, res, next) => {
    try {
        const data = await fdEarlyRedemption_service_1.fdEarlyRedemptionService.requestEarlyRedemption(req.user.id, String(req.params.id), {
            acknowledged: req.body?.acknowledged === true || req.body?.acknowledged === 'true',
            reason: req.body?.reason,
            twoFactorCode: req.body?.twoFactorCode,
            ipAddress: req.ip,
        });
        res.status(201).json({
            success: true,
            message: 'Early redemption request submitted and is pending Admin review. It will not be processed automatically.',
            data,
        });
    }
    catch (err) {
        next(err);
    }
});
router.post('/early-redemptions/:requestId/cancel', async (req, res, next) => {
    try {
        const data = await fdEarlyRedemption_service_1.fdEarlyRedemptionService.cancelRequest(req.user.id, String(req.params.requestId));
        res.json({ success: true, message: 'Early redemption request cancelled.', data });
    }
    catch (err) {
        next(err);
    }
});
exports.default = router;
