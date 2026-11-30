import { Router } from 'express';
import { config } from '../config';
import { prisma } from '../lib/prisma';
import authRoutes from './auth.routes';
import cmsRoutes from './cms.routes';
import uploadRoutes from './upload.routes';
import walletRoutes from './wallet.routes';
import packageRoutes from './package.routes';
import adminRoutes from './admin.routes';
import p2pRoutes from './p2p.routes';
import otcRoutes from './otc.routes';
import gmtRoutes from './gmt.routes';
import tokenRoutes from './token.routes';
import investmentsRoutes from './investments.routes';
import withdrawalRoutes from './withdrawal.routes';
import ticketRoutes from './ticket.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/cms', cmsRoutes);
router.use(['/upload', '/uploads'], uploadRoutes);
router.use('/wallet', walletRoutes);
router.use('/packages', packageRoutes);

// Secure non-obvious administrative API mount (default: /ops-console, configurable via ADMIN_API_PATH)
const secureAdminApiPath = config.adminApiPath.startsWith('/') ? config.adminApiPath : `/${config.adminApiPath}`;
router.use(secureAdminApiPath, adminRoutes);

// Retire predictable legacy admin API paths — return generic 404 (never redirect or reveal real endpoint)
router.use(['/admin', '/administrator', '/wp-admin', '/cpanel'], (req, res) => {
  const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || null;
  prisma.adminAuditLog
    .create({
      data: {
        action: 'LEGACY_ADMIN_ROUTE_PROBE',
        entity: 'SecurityGate',
        entityId: req.originalUrl.slice(0, 120),
        ipAddress: ip,
        details: `Probe on retired predictable admin path ${req.method} ${req.originalUrl}. UA: ${String(req.headers['user-agent'] || '').slice(0, 160)}`,
      },
    })
    .catch(() => {});
  res.status(404).json({ success: false, message: 'Resource not found' });
});

router.use('/p2p', p2pRoutes);
router.use('/otc', otcRoutes);
router.use('/gmt', gmtRoutes);
router.use('/token', tokenRoutes);
router.use('/investments', investmentsRoutes);
router.use('/withdrawals', withdrawalRoutes);
router.use('/tickets', ticketRoutes);

router.get('/health', (req, res) => {
  res.json({
    status: 'HEALTHY',
    service: 'Avora Bank Core API Engine',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

export default router;
