"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.investmentsController = exports.InvestmentsController = void 0;
const investments_service_1 = require("../services/investments.service");
class InvestmentsController {
    /**
     * GET /api/v1/investments/campaigns
     * Protected: List all published startup funding opportunities
     */
    async listCampaigns(req, res, next) {
        try {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            const { industry, category, categories, countryCode, stage, instrument, fundingType, search, sortBy, page, limit, includeClosedHistory, } = req.query;
            const viewerUserId = req.user?.id || req.user?.userId;
            const [result, filterOptions] = await Promise.all([
                investments_service_1.investmentsService.listCampaignsPaginated({
                    industry,
                    category,
                    categories,
                    countryCode,
                    stage,
                    instrument,
                    fundingType,
                    search,
                    sortBy,
                    page,
                    limit: limit || 12,
                    viewerUserId,
                    includeClosedHistory: includeClosedHistory === 'true',
                }),
                investments_service_1.investmentsService.listPublishedFilterOptions(),
            ]);
            res.json({
                success: true,
                data: result.items,
                count: result.items.length,
                total: result.total,
                page: result.page,
                limit: result.limit,
                totalPages: result.totalPages,
                meta: {
                    total: result.total,
                    page: result.page,
                    limit: result.limit,
                    totalPages: result.totalPages,
                },
                categories: filterOptions.categories,
                instruments: filterOptions.instruments,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/investments/campaigns/:slug
     * Public/Protected: Get detailed campaign profile
     */
    async getCampaign(req, res, next) {
        try {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            const userId = req.user?.id || req.user?.userId;
            const role = String(req.user?.role || '').toUpperCase();
            const isAdmin = role === 'ADMIN' || role === 'STAFF' || role === 'SUPER_ADMIN';
            const slug = Array.isArray(req.params.slug) ? req.params.slug[0] : String(req.params.slug);
            const campaign = await investments_service_1.investmentsService.getCampaignBySlug(slug, userId, isAdmin);
            res.json({ success: true, data: campaign });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/fee-quote
     * Calculate dynamic investment allocation fee breakdown
     */
    async calculateFee(req, res, next) {
        try {
            const { grossAmount } = req.body;
            const breakdown = await investments_service_1.investmentsService.calculateInvestmentFee(parseFloat(grossAmount));
            res.json({ success: true, data: breakdown });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/invest
     * Commit and fund investment from wallet (with dynamic allocation fee + audited investor acknowledgement)
     */
    async invest(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const { listingId, grossAmount, instrument, notes, riskAcknowledged, termsAcknowledged, lockInAcknowledged, earlyExitAcknowledged, dueDiligenceAcknowledged, termsVersion, } = req.body;
            const ipAddress = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || req.ip || '').split(',')[0].trim() ||
                undefined;
            const userAgent = String(req.headers['user-agent'] || '').slice(0, 500) || undefined;
            const commitment = await investments_service_1.investmentsService.investInCampaign(userId, {
                listingId,
                grossAmount: parseFloat(grossAmount),
                instrument,
                notes,
                riskAcknowledged: riskAcknowledged === true || riskAcknowledged === 'true',
                termsAcknowledged: termsAcknowledged !== false,
                lockInAcknowledged: lockInAcknowledged !== false,
                earlyExitAcknowledged: earlyExitAcknowledged !== false,
                dueDiligenceAcknowledged: dueDiligenceAcknowledged !== false,
                termsVersion,
                ipAddress,
                userAgent,
            });
            res.status(201).json({
                success: true,
                message: `Successfully allocated $${commitment.netInvestedAmount} USD to startup (Total debited: $${commitment.grossAmount} USD including ${Number(commitment.allocationFeePct).toFixed(1)}% platform fee)!`,
                data: commitment,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/investments/commitments/:id/exit-quote
     * Calculate lock-in status, eligible exit date, and early-exit fee quote
     */
    async getCommitmentExitQuote(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const role = String(req.user?.role || '').toUpperCase();
            const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
            const id = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id);
            const quote = await investments_service_1.investmentsService.getCommitmentExitQuote(id, userId, isAdmin);
            res.json({ success: true, data: quote });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/commitments/:id/redeem
     * Execute maturity redemption or permitted early-exit with automatic backend fee calculation
     */
    async redeemCommitment(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const role = String(req.user?.role || '').toUpperCase();
            const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
            const id = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id);
            const { confirmEarlyExitFee, overrideLockIn, overrideReason } = req.body || {};
            const result = await investments_service_1.investmentsService.redeemOrEarlyExitCommitment({
                commitmentId: id,
                requesterUserId: userId,
                isAdmin,
                confirmEarlyExitFee: confirmEarlyExitFee === true || confirmEarlyExitFee === 'true',
                overrideLockIn: overrideLockIn === true || overrideLockIn === 'true',
                overrideReason,
            });
            res.json({
                success: true,
                message: result.earlyExitFeeAmount > 0
                    ? `Early exit processed! $${result.netPayoutCredited.toFixed(2)} USD credited to your wallet (after $${result.earlyExitFeeAmount.toFixed(2)} early-exit adjustment fee).`
                    : `Maturity redemption processed! $${result.netPayoutCredited.toFixed(2)} USD credited to your wallet.`,
                data: result,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * PATCH /api/v1/investments/listings/:id/profile
     * Founder or Admin: Update startup funding history, yearly timeline, documents, external links, videos & terms
     */
    async updateStartupProfile(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const role = String(req.user?.role || '').toUpperCase();
            const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
            const id = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id);
            const updated = await investments_service_1.investmentsService.updateFounderStartupProfile(userId, id, isAdmin, req.body || {});
            res.json({
                success: true,
                message: 'Startup investment profile, funding history, timeline, and media links updated.',
                data: updated,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/apply
     * Fund Seeker: Apply for startup funding
     */
    async applyForFunding(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const listing = await investments_service_1.investmentsService.applyForFunding(userId, req.body);
            res.status(201).json({
                success: true,
                message: 'Fundraising application submitted! Our due-diligence review team has been assigned.',
                data: listing,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/watchlist/toggle
     */
    async toggleWatchlist(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const { listingId } = req.body;
            const result = await investments_service_1.investmentsService.toggleWatchlist(userId, listingId);
            res.json({ success: true, ...result });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/inquiries
     */
    async submitInquiry(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const inquiry = await investments_service_1.investmentsService.submitInquiry(userId, req.body);
            res.status(201).json({
                success: true,
                message: 'Inquiry submitted to the startup founding team.',
                data: inquiry,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/investments/dashboard
     * Investor Dashboard & Fee/Profit-Sharing Reporting
     */
    async getDashboard(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const data = await investments_service_1.investmentsService.getInvestorDashboard(userId);
            res.json({ success: true, data });
        }
        catch (err) {
            next(err);
        }
    }
}
exports.InvestmentsController = InvestmentsController;
exports.investmentsController = new InvestmentsController();
