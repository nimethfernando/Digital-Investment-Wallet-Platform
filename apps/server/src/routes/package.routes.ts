import { Router } from 'express';
import { packageController } from '../controllers/package.controller';
import { authenticateToken, optionalAuthenticateToken } from '../middleware/auth';
import { featureControlService } from '../services/featureControl.service';
import { fdEarlyRedemptionService } from '../services/fdEarlyRedemption.service';

const router = Router();

// Public FD plans & tiers catalog (visible on /packages to both visitors and authenticated investors)
router.get(
  '/tiers',
  optionalAuthenticateToken,
  featureControlService.requireFeature('FD_PACKAGES', undefined, { skipComplianceCheck: true }),
  (req, res, next) => packageController.getTiers(req, res, next)
);

// All user-specific package & purchase endpoints require authentication
router.use(authenticateToken);

router.get('/', featureControlService.requireFeature('FD_PACKAGES', undefined, { skipComplianceCheck: true, isExistingPendingSettlement: true }), (req, res, next) => packageController.getUserPackages(req, res, next));
router.post(
  '/purchase',
  featureControlService.requireFeature('FD_PURCHASE', async (req) => {
    await featureControlService.assertCurrencyEnabled(req.body?.currency);
    await featureControlService.assertGatewayEnabled(req.body?.depositMethod);
  }),
  (req, res, next) => packageController.purchase(req, res, next)
);

/**
 * FD Early Redemption (breaking an FD before maturity)
 * Users can only QUOTE / REQUEST / CANCEL. Processing is Admin-only (see admin.routes.ts).
 * All amounts are computed server-side; request body amounts are never read.
 */
router.get('/early-redemptions', async (req, res, next) => {
  try {
    const data = await fdEarlyRedemptionService.listForUser((req as any).user.id);
    res.json({ success: true, data, requests: data });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/early-redemption/quote', async (req, res, next) => {
  try {
    const data = await fdEarlyRedemptionService.getQuote((req as any).user.id, String(req.params.id));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/early-redemption', featureControlService.requireFeature('FD_EARLY_REDEMPTION', undefined, { isExistingPendingSettlement: true }), async (req, res, next) => {
  try {
    const data = await fdEarlyRedemptionService.requestEarlyRedemption((req as any).user.id, String(req.params.id), {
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
  } catch (err) {
    next(err);
  }
});

router.post('/early-redemptions/:requestId/cancel', async (req, res, next) => {
  try {
    const data = await fdEarlyRedemptionService.cancelRequest((req as any).user.id, String(req.params.requestId));
    res.json({ success: true, message: 'Early redemption request cancelled.', data });
  } catch (err) {
    next(err);
  }
});

export default router;
