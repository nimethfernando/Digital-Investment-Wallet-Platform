"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const config_1 = require("../config");
const prisma_1 = require("../lib/prisma");
const auth_routes_1 = __importDefault(require("./auth.routes"));
const cms_routes_1 = __importDefault(require("./cms.routes"));
const upload_routes_1 = __importDefault(require("./upload.routes"));
const wallet_routes_1 = __importDefault(require("./wallet.routes"));
const package_routes_1 = __importDefault(require("./package.routes"));
const admin_routes_1 = __importDefault(require("./admin.routes"));
const p2p_routes_1 = __importDefault(require("./p2p.routes"));
const otc_routes_1 = __importDefault(require("./otc.routes"));
const gmt_routes_1 = __importDefault(require("./gmt.routes"));
const token_routes_1 = __importDefault(require("./token.routes"));
const investments_routes_1 = __importDefault(require("./investments.routes"));
const withdrawal_routes_1 = __importDefault(require("./withdrawal.routes"));
const ticket_routes_1 = __importDefault(require("./ticket.routes"));
const router = (0, express_1.Router)();
router.use('/auth', auth_routes_1.default);
router.use('/cms', cms_routes_1.default);
router.use(['/upload', '/uploads'], upload_routes_1.default);
router.use('/wallet', wallet_routes_1.default);
router.use('/packages', package_routes_1.default);
// Secure non-obvious administrative API mount (default: /ops-console, configurable via ADMIN_API_PATH)
const secureAdminApiPath = config_1.config.adminApiPath.startsWith('/') ? config_1.config.adminApiPath : `/${config_1.config.adminApiPath}`;
router.use(secureAdminApiPath, admin_routes_1.default);
// Retire predictable legacy admin API paths — return generic 404 (never redirect or reveal real endpoint)
router.use(['/admin', '/administrator', '/wp-admin', '/cpanel'], (req, res) => {
    const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || null;
    prisma_1.prisma.adminAuditLog
        .create({
        data: {
            action: 'LEGACY_ADMIN_ROUTE_PROBE',
            entity: 'SecurityGate',
            entityId: req.originalUrl.slice(0, 120),
            ipAddress: ip,
            details: `Probe on retired predictable admin path ${req.method} ${req.originalUrl}. UA: ${String(req.headers['user-agent'] || '').slice(0, 160)}`,
        },
    })
        .catch(() => { });
    res.status(404).json({ success: false, message: 'Resource not found' });
});
router.use('/p2p', p2p_routes_1.default);
router.use('/otc', otc_routes_1.default);
router.use('/gmt', gmt_routes_1.default);
router.use('/token', token_routes_1.default);
router.use('/investments', investments_routes_1.default);
router.use('/withdrawals', withdrawal_routes_1.default);
router.use('/tickets', ticket_routes_1.default);
router.get('/health', (req, res) => {
    res.json({
        status: 'HEALTHY',
        service: 'Avora Bank Core API Engine',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
    });
});
exports.default = router;
