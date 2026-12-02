import { Request, Response, NextFunction } from 'express';
import { ventureMatchmakingService } from '../services/ventureMatchmaking.service';

export class VentureMatchmakingController {
  /**
   * GET /api/v1/investments/dealflow/opportunities
   * List dealflow opportunities with search, multi-category filters, preference matching & server-side pagination
   */
  async listOpportunities(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        intent,
        dealType,
        industry,
        category,
        categories,
        stage,
        search,
        status,
        includeClosedHistory,
        matchMyProfile,
        sortBy,
        page,
        limit,
      } = req.query as Record<string, string>;
      const viewerUserId = (req as any).user?.id || (req as any).user?.userId;
      const result = await ventureMatchmakingService.listOpportunitiesPaginated({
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
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/investments/dealflow/opportunities/:id
   * Get single opportunity detail
   */
  async getOpportunity(req: Request, res: Response, next: NextFunction) {
    try {
      const viewerUserId = (req as any).user?.id || (req as any).user?.userId;
      const role = String((req as any).user?.role || '').toUpperCase();
      const isAdmin = role === 'ADMIN' || role === 'STAFF' || role === 'SUPER_ADMIN';
      const opp = await ventureMatchmakingService.getOpportunityById(String(req.params.id), viewerUserId, isAdmin);
      res.json({ success: true, data: opp });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/investments/dealflow/opportunities
   * Create a new dealflow opportunity post (Registered users only)
   */
  async createOpportunity(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.id || (req as any).user?.userId;
      const userRole = (req as any).user?.role;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }
      const opp = await ventureMatchmakingService.createOpportunity(userId, {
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
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/investments/dealflow/opportunities/:id/apply
   * Apply / Express Interest in an opportunity (Registered users only)
   */
  async applyToOpportunity(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.id || (req as any).user?.userId;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Only registered users on Avora Bank can apply to opportunities.',
        });
      }
      const result = await ventureMatchmakingService.applyToOpportunity(userId, String(req.params.id), req.body);
      res.status(201).json({
        success: true,
        message: result.message,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/investments/dealflow/my-posts
   * List opportunities posted by current user
   */
  async getMyOpportunities(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.id || (req as any).user?.userId;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }
      const list = await ventureMatchmakingService.listOpportunities({ userId, status: 'ALL' });
      res.json({ success: true, count: list.length, data: list });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/investments/dealflow/my-applications
   * List applications submitted by current user
   */
  async getMyApplications(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.id || (req as any).user?.userId;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }
      const list = await ventureMatchmakingService.getMyApplications(userId);
      res.json({ success: true, count: list.length, data: list });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/investments/dealflow/my-matches
   * List Avora-mediated matches & scheduled meetings for current user
   */
  async getMyMatches(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.id || (req as any).user?.userId;
      if (!userId) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }
      const list = await ventureMatchmakingService.getMyMatches(userId);
      res.json({ success: true, count: list.length, data: list });
    } catch (err) {
      next(err);
    }
  }

  // =========================================================================
  // ADMIN MATCHMAKING & CURATION DESK
  // =========================================================================

  /**
   * GET /api/v1/admin/dealflow/opportunities
   */
  async adminListOpportunities(req: Request, res: Response, next: NextFunction) {
    try {
      const { intent, dealType, industry, category, categories, stage, status, visibility, search, sortBy, page, limit } =
        req.query as Record<string, string>;
      const result = await ventureMatchmakingService.listOpportunitiesPaginated({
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
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/admin/dealflow/opportunities
   */
  async adminCreateOpportunity(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.id || (req as any).user?.userId;
      const opp = await ventureMatchmakingService.createOpportunity(userId, {
        ...req.body,
        isAdminCreated: true,
      });
      res.status(201).json({
        success: true,
        message: `Dealflow listing ${opp.opportunityCode} created with status ${opp.status} (${opp.displayDestination?.label || opp.visibility}).`,
        data: opp,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/admin/dealflow/applications
   */
  async adminListApplications(req: Request, res: Response, next: NextFunction) {
    try {
      const { opportunityId, status, dealType, intent, category, categories, search, page, limit } =
        req.query as Record<string, string>;
      const result = await ventureMatchmakingService.adminListApplicationsPaginated({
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
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /api/v1/admin/dealflow/applications/:id
   * Facilitate connection / shortlist / decline application
   */
  async adminUpdateApplicationStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const adminId = (req as any).user?.id || (req as any).user?.userId || 'admin';
      const result = await ventureMatchmakingService.adminUpdateApplicationStatus(
        String(req.params.id),
        adminId,
        req.body
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /api/v1/admin/dealflow/opportunities/:id
   */
  async adminUpdateOpportunityStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const adminId = (req as any).user?.id || (req as any).user?.userId || 'admin';
      const adminEmail = (req as any).user?.email || 'admin@avorabank.com';
      const result = await ventureMatchmakingService.adminUpdateOpportunityStatus(
        String(req.params.id),
        adminId,
        {
          ...req.body,
          adminEmail,
        }
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/admin/dealflow/match-suggestions
   */
  async adminGetMatchSuggestions(req: Request, res: Response, next: NextFunction) {
    try {
      const { investorOpportunityId, startupListingId, startupOpportunityId, dealType, category, categories, search, page, limit } =
        req.query as Record<string, string>;
      const data = await ventureMatchmakingService.getAdminMatchSuggestions({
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
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/admin/dealflow/matches
   */
  async adminListMatches(req: Request, res: Response, next: NextFunction) {
    try {
      const { status, dealType, category, categories, search, page, limit } = req.query as Record<string, string>;
      const data = await ventureMatchmakingService.adminListMatches({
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
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/admin/dealflow/matches
   */
  async adminCreateMatch(req: Request, res: Response, next: NextFunction) {
    try {
      const adminId = (req as any).user?.id || (req as any).user?.userId || 'admin';
      const match = await ventureMatchmakingService.adminCreateMatch(adminId, req.body);
      res.status(201).json({
        success: true,
        message: `Mediated match ${match.matchCode} created successfully (Status: ${match.status}).`,
        data: match,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * PATCH /api/v1/admin/dealflow/matches/:id
   */
  async adminUpdateMatch(req: Request, res: Response, next: NextFunction) {
    try {
      const adminId = (req as any).user?.id || (req as any).user?.userId || 'admin';
      const match = await ventureMatchmakingService.adminUpdateMatch(String(req.params.id), adminId, req.body);
      res.json({
        success: true,
        message: `Match ${match.matchCode} updated (Status: ${match.status}).`,
        data: match,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/admin/dealflow/matches/:id/contact
   */
  async adminContactMatchParties(req: Request, res: Response, next: NextFunction) {
    try {
      const adminId = (req as any).user?.id || (req as any).user?.userId || 'admin';
      const result = await ventureMatchmakingService.adminContactMatchParties(
        String(req.params.id),
        adminId,
        req.body
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
}

export const ventureMatchmakingController = new VentureMatchmakingController();
