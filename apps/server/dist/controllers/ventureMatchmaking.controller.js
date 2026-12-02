"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ventureMatchmakingController = exports.VentureMatchmakingController = void 0;
const ventureMatchmaking_service_1 = require("../services/ventureMatchmaking.service");
class VentureMatchmakingController {
    /**
     * GET /api/v1/investments/dealflow/opportunities
     * List dealflow opportunities with search, multi-category filters, preference matching & server-side pagination
     */
    async listOpportunities(req, res, next) {
        try {
            const { intent, dealType, industry, category, categories, stage, search, status, includeClosedHistory, matchMyProfile, sortBy, page, limit, } = req.query;
            const viewerUserId = req.user?.id || req.user?.userId;
            const result = await ventureMatchmaking_service_1.ventureMatchmakingService.listOpportunitiesPaginated({
                intent,
                dealType,
                industry,
                category,
                categories,
                stage,
                search,
                status,
                includeClosedHistory: includeClosedHistory === 'true',
                matchMyProfile: matchMyProfile === 'true',
                sortBy,
                page,
                limit,
                viewerUserId,
            });
            res.json({
                success: true,
                count: result.items.length,
                total: result.total,
                page: result.page,
                limit: result.limit,
                totalPages: result.totalPages,
                hasViewerProfiles: result.hasViewerProfiles,
                availableCategories: result.availableCategories,
                data: result.items,
                meta: {
                    total: result.total,
                    page: result.page,
                    limit: result.limit,
                    totalPages: result.totalPages,
                },
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/investments/dealflow/opportunities/:id
     * Get single opportunity detail
     */
    async getOpportunity(req, res, next) {
        try {
            const viewerUserId = req.user?.id || req.user?.userId;
            const role = String(req.user?.role || '').toUpperCase();
            const isAdmin = role === 'ADMIN' || role === 'STAFF' || role === 'SUPER_ADMIN';
            const opp = await ventureMatchmaking_service_1.ventureMatchmakingService.getOpportunityById(String(req.params.id), viewerUserId, isAdmin);
            res.json({ success: true, data: opp });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/dealflow/opportunities
     * Create a new dealflow opportunity post (Registered users only)
     */
    async createOpportunity(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const userRole = req.user?.role;
            if (!userId) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            const opp = await ventureMatchmaking_service_1.ventureMatchmakingService.createOpportunity(userId, {
                ...req.body,
                isAdminCreated: userRole === 'ADMIN' || userRole === 'STAFF',
            });
            const isLive = opp.status === 'PUBLISHED' || opp.status === 'ACTIVE';
            const isDraft = opp.status === 'DRAFT';
            res.status(201).json({
                success: true,
                message: isLive
                    ? 'Opportunity published live in the Client Dealflow Desk!'
                    : isDraft
                        ? 'Opportunity saved as Draft. Submit it for review when ready.'
                        : 'Opportunity submitted for Admin Compliance Review (Status: PENDING_REVIEW). Once Admin approves and publishes your listing, it will automatically appear in the Client Dealflow Desk.',
                data: opp,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/investments/dealflow/opportunities/:id/apply
     * Apply / Express Interest in an opportunity (Registered users only)
     */
    async applyToOpportunity(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            if (!userId) {
                return res.status(401).json({
                    success: false,
                    message: 'Only registered users on Avora Bank can apply to opportunities.',
                });
            }
            const result = await ventureMatchmaking_service_1.ventureMatchmakingService.applyToOpportunity(userId, String(req.params.id), req.body);
            res.status(201).json({
                success: true,
                message: result.message,
                data: result,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/investments/dealflow/my-posts
     * List opportunities posted by current user
     */
    async getMyOpportunities(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            if (!userId) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            const list = await ventureMatchmaking_service_1.ventureMatchmakingService.listOpportunities({ userId, status: 'ALL' });
            res.json({ success: true, count: list.length, data: list });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/investments/dealflow/my-applications
     * List applications submitted by current user
     */
    async getMyApplications(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            if (!userId) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            const list = await ventureMatchmaking_service_1.ventureMatchmakingService.getMyApplications(userId);
            res.json({ success: true, count: list.length, data: list });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/investments/dealflow/my-matches
     * List Avora-mediated matches & scheduled meetings for current user
     */
    async getMyMatches(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            if (!userId) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            const list = await ventureMatchmaking_service_1.ventureMatchmakingService.getMyMatches(userId);
            res.json({ success: true, count: list.length, data: list });
        }
        catch (err) {
            next(err);
        }
    }
    // =========================================================================
    // ADMIN MATCHMAKING & CURATION DESK
    // =========================================================================
    /**
     * GET /api/v1/admin/dealflow/opportunities
     */
    async adminListOpportunities(req, res, next) {
        try {
            const { intent, dealType, industry, category, categories, stage, status, visibility, search, sortBy, page, limit } = req.query;
            const result = await ventureMatchmaking_service_1.ventureMatchmakingService.listOpportunitiesPaginated({
                intent,
                dealType,
                industry,
                category,
                categories,
                stage,
                status: status || 'ALL',
                visibility: visibility || 'ALL',
                search,
                sortBy,
                page,
                limit: limit || '20',
                isAdmin: true,
            });
            res.json({
                success: true,
                count: result.items.length,
                total: result.total,
                page: result.page,
                limit: result.limit,
                totalPages: result.totalPages,
                availableCategories: result.availableCategories,
                data: result.items,
                meta: {
                    total: result.total,
                    page: result.page,
                    limit: result.limit,
                    totalPages: result.totalPages,
                },
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/admin/dealflow/opportunities
     */
    async adminCreateOpportunity(req, res, next) {
        try {
            const userId = req.user?.id || req.user?.userId;
            const opp = await ventureMatchmaking_service_1.ventureMatchmakingService.createOpportunity(userId, {
                ...req.body,
                isAdminCreated: true,
            });
            res.status(201).json({
                success: true,
                message: `Dealflow listing ${opp.opportunityCode} created with status ${opp.status} (${opp.displayDestination?.label || opp.visibility}).`,
                data: opp,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/admin/dealflow/applications
     */
    async adminListApplications(req, res, next) {
        try {
            const { opportunityId, status, dealType, intent, category, categories, search, page, limit } = req.query;
            const result = await ventureMatchmaking_service_1.ventureMatchmakingService.adminListApplicationsPaginated({
                opportunityId,
                status,
                dealType,
                intent,
                category,
                categories,
                search,
                page,
                limit: limit || '20',
            });
            res.json({
                success: true,
                count: result.items.length,
                total: result.total,
                page: result.page,
                limit: result.limit,
                totalPages: result.totalPages,
                data: result.items,
                meta: {
                    total: result.total,
                    page: result.page,
                    limit: result.limit,
                    totalPages: result.totalPages,
                },
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * PATCH /api/v1/admin/dealflow/applications/:id
     * Facilitate connection / shortlist / decline application
     */
    async adminUpdateApplicationStatus(req, res, next) {
        try {
            const adminId = req.user?.id || req.user?.userId || 'admin';
            const result = await ventureMatchmaking_service_1.ventureMatchmakingService.adminUpdateApplicationStatus(String(req.params.id), adminId, req.body);
            res.json(result);
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * PATCH /api/v1/admin/dealflow/opportunities/:id
     */
    async adminUpdateOpportunityStatus(req, res, next) {
        try {
            const adminId = req.user?.id || req.user?.userId || 'admin';
            const adminEmail = req.user?.email || 'admin@avorabank.com';
            const result = await ventureMatchmaking_service_1.ventureMatchmakingService.adminUpdateOpportunityStatus(String(req.params.id), adminId, {
                ...req.body,
                adminEmail,
            });
            res.json(result);
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/admin/dealflow/match-suggestions
     */
    async adminGetMatchSuggestions(req, res, next) {
        try {
            const { investorOpportunityId, startupListingId, startupOpportunityId, dealType, category, categories, search, page, limit } = req.query;
            const data = await ventureMatchmaking_service_1.ventureMatchmakingService.getAdminMatchSuggestions({
                investorOpportunityId,
                startupListingId,
                startupOpportunityId,
                dealType,
                category,
                categories,
                search,
                page,
                limit: limit || '20',
            });
            res.json({
                success: true,
                data,
                meta: {
                    total: data.total,
                    page: data.page,
                    limit: data.limit,
                    totalPages: data.totalPages,
                },
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * GET /api/v1/admin/dealflow/matches
     */
    async adminListMatches(req, res, next) {
        try {
            const { status, dealType, category, categories, search, page, limit } = req.query;
            const data = await ventureMatchmaking_service_1.ventureMatchmakingService.adminListMatches({
                status,
                dealType,
                category,
                categories,
                search,
                page,
                limit: limit || '20',
            });
            res.json({
                success: true,
                count: data.matches.length,
                total: data.total,
                page: data.page,
                limit: data.limit,
                totalPages: data.totalPages,
                data: data.matches,
                counts: data.counts,
                meta: {
                    total: data.total,
                    page: data.page,
                    limit: data.limit,
                    totalPages: data.totalPages,
                },
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/admin/dealflow/matches
     */
    async adminCreateMatch(req, res, next) {
        try {
            const adminId = req.user?.id || req.user?.userId || 'admin';
            const match = await ventureMatchmaking_service_1.ventureMatchmakingService.adminCreateMatch(adminId, req.body);
            res.status(201).json({
                success: true,
                message: `Mediated match ${match.matchCode} created successfully (Status: ${match.status}).`,
                data: match,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * PATCH /api/v1/admin/dealflow/matches/:id
     */
    async adminUpdateMatch(req, res, next) {
        try {
            const adminId = req.user?.id || req.user?.userId || 'admin';
            const match = await ventureMatchmaking_service_1.ventureMatchmakingService.adminUpdateMatch(String(req.params.id), adminId, req.body);
            res.json({
                success: true,
                message: `Match ${match.matchCode} updated (Status: ${match.status}).`,
                data: match,
            });
        }
        catch (err) {
            next(err);
        }
    }
    /**
     * POST /api/v1/admin/dealflow/matches/:id/contact
     */
    async adminContactMatchParties(req, res, next) {
        try {
            const adminId = req.user?.id || req.user?.userId || 'admin';
            const result = await ventureMatchmaking_service_1.ventureMatchmakingService.adminContactMatchParties(String(req.params.id), adminId, req.body);
            res.json(result);
        }
        catch (err) {
            next(err);
        }
    }
}
exports.VentureMatchmakingController = VentureMatchmakingController;
exports.ventureMatchmakingController = new VentureMatchmakingController();
