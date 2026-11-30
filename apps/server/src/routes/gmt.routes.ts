import { Router } from 'express';
import { Role } from '@prisma/client';
import { gmtController } from '../controllers/gmt.controller';
import { authenticateToken, requireRole } from '../middleware/auth';
import { featureControlService } from '../services/featureControl.service';

const router = Router();

// Protected: All Global Money Transfer countries, quotes, tracking, and transfer routes require authentication
router.use(authenticateToken);

router.get('/countries', featureControlService.requireFeature('REMITTANCE', undefined, { skipComplianceCheck: true }), (req, res) => gmtController.getCountries(req, res));
router.post('/quote', featureControlService.requireFeature('REMITTANCE', undefined, { skipComplianceCheck: true }), (req, res, next) => gmtController.calculateQuote(req, res, next));
router.get('/track/:code', (req, res, next) => gmtController.trackTransferPublic(req, res, next));

router.post(
  '/transfers',
  featureControlService.requireFeature('REMITTANCE', async (req) => {
    await featureControlService.assertCurrencyEnabled(req.body?.sourceCurrency || req.body?.sendCurrency);
    await featureControlService.assertCurrencyEnabled(req.body?.targetCurrency || req.body?.receiveCurrency);
    await featureControlService.assertGatewayEnabled(req.body?.payoutMethod);
  }),
  (req, res, next) => gmtController.createTransfer(req, res, next)
);
router.get('/transfers', (req, res, next) => gmtController.listUserTransfers(req, res, next));
router.get('/transfers/:code', (req, res, next) => gmtController.getTransfer(req, res, next));

// Admin routes
router.get('/admin/transfers', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => gmtController.listAllTransfersAdmin(req, res, next));
router.patch('/admin/transfers/:id', requireRole([Role.ADMIN, Role.STAFF]), (req, res, next) => gmtController.updateTransferStatusAdmin(req, res, next));

export default router;

