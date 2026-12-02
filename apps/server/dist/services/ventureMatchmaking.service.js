"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ventureMatchmakingService = exports.VentureMatchmakingService = exports.OPPORTUNITY_LIFECYCLE_STATUSES = exports.MATCH_LIFECYCLE_STATUSES = void 0;
exports.describeOpportunityDisplayDestination = describeOpportunityDisplayDestination;
const prisma_1 = require("../lib/prisma");
const decimal_js_1 = __importDefault(require("decimal.js"));
const notification_provider_1 = require("../adapters/notification/notification.provider");
const startupCategories_1 = require("../constants/startupCategories");
exports.MATCH_LIFECYCLE_STATUSES = [
    'PENDING',
    'CONTACTED',
    'MEETING_SCHEDULED',
    'IN_DISCUSSION',
    'COMPLETED',
    'SUCCESSFUL',
    'REJECTED',
    'CLOSED',
];
exports.OPPORTUNITY_LIFECYCLE_STATUSES = [
    'DRAFT',
    'SUBMITTED',
    'PENDING_REVIEW',
    'UNDER_REVIEW',
    'CHANGES_REQUESTED',
    'APPROVED',
    'PUBLISHED',
    'ACTIVE',
    'MATCHED',
    'SUSPENDED',
    'REJECTED',
    'EXPIRED',
    'CLOSED',
];
function describeOpportunityDisplayDestination(status, visibility = 'CLIENT_DEALFLOW', promotedListingId) {
    const normStatus = String(status || 'PENDING_REVIEW').toUpperCase();
    const normVis = String(visibility || 'CLIENT_DEALFLOW').toUpperCase();
    if (normStatus === 'PUBLISHED' || normStatus === 'ACTIVE' || normStatus === 'MATCHED') {
        if (normVis === 'MATCHED_ONLY') {
            return {
                isLive: true,
                scope: 'MATCHED_ONLY',
                label: 'Live — Private to Matched & Shortlisted Investors/Lenders Only',
                clientUrl: '/investments?tab=dealflow',
                description: 'Visible only to Admin, the listing sponsor, and investors/lenders whom Admin has Shortlisted or Connected.',
                promotedListingId: promotedListingId || null,
            };
        }
        return {
            isLive: true,
            scope: 'CLIENT_DEALFLOW',
            label: promotedListingId
                ? 'Live in Client Dealflow (/investments?tab=dealflow) + Promoted to Curated Startup Portfolio (/investments)'
                : 'Live in Client Portal → Venture & Lending Dealflow Desk (/investments?tab=dealflow)',
            clientUrl: '/investments?tab=dealflow',
            description: 'Automatically visible to authenticated investors, lenders, and founders in the Client Dealflow Marketplace according to category, deal type, and investment criteria.',
            promotedListingId: promotedListingId || null,
        };
    }
    if (normStatus === 'APPROVED') {
        return {
            isLive: false,
            scope: 'ADMIN_AND_CREATOR_ONLY',
            label: 'Approved (Unpublished) — Ready to Publish',
            clientUrl: null,
            description: 'Approved by Admin compliance review, but NOT yet publicly visible to clients until Admin clicks Publish.',
            promotedListingId: promotedListingId || null,
        };
    }
    if (normStatus === 'CHANGES_REQUESTED') {
        return {
            isLive: false,
            scope: 'ADMIN_AND_CREATOR_ONLY',
            label: 'Changes Requested — Awaiting Creator Updates',
            clientUrl: null,
            description: 'Hidden from public dealflow while Admin has requested additional information or revisions from the submitter.',
            promotedListingId: promotedListingId || null,
        };
    }
    if (normStatus === 'DRAFT' ||
        normStatus === 'SUBMITTED' ||
        normStatus === 'PENDING_REVIEW' ||
        normStatus === 'UNDER_REVIEW') {
        return {
            isLive: false,
            scope: 'ADMIN_AND_CREATOR_ONLY',
            label: normStatus === 'DRAFT'
                ? 'Draft — Hidden from Public Dealflow'
                : 'Pending Admin Review — Hidden from Public Dealflow',
            clientUrl: null,
            description: 'Hidden from external investors and lenders. Visible only to Admin in the Dealflow Review Queue and to the creator in My Dealflow Activity.',
            promotedListingId: promotedListingId || null,
        };
    }
    if (normStatus === 'SUSPENDED' || normStatus === 'REJECTED') {
        return {
            isLive: false,
            scope: 'REMOVED_FROM_CLIENT_VISIBILITY',
            label: normStatus === 'SUSPENDED'
                ? 'Suspended — Immediately Removed from Active Client Visibility'
                : 'Rejected — Hidden from Active Client Visibility',
            clientUrl: null,
            description: 'Removed from client/investor dealflow browse. Blocked from receiving any applications or commitments.',
            promotedListingId: promotedListingId || null,
        };
    }
    return {
        isLive: false,
        scope: 'ARCHIVED_HISTORY',
        label: normStatus === 'EXPIRED'
            ? 'Expired — Closed to New Applications'
            : 'Closed / Completed — Historical Record Only',
        clientUrl: null,
        description: 'Deal window has concluded. Blocked from accepting new applications or investments on the backend.',
        promotedListingId: promotedListingId || null,
    };
}
class VentureMatchmakingService {
    schemaReady = false;
    async ensureSchema() {
        if (this.schemaReady)
            return;
        try {
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS diw_venture_opportunities (
          id VARCHAR(36) NOT NULL PRIMARY KEY,
          opportunityCode VARCHAR(32) NOT NULL UNIQUE,
          userId VARCHAR(36) NOT NULL,
          title VARCHAR(255) NOT NULL,
          description TEXT NOT NULL,
          intent VARCHAR(32) NOT NULL,
          dealType VARCHAR(32) NOT NULL,
          targetAmount DECIMAL(20, 2) NOT NULL,
          minAmount DECIMAL(20, 2) NULL,
          maxAmount DECIMAL(20, 2) NULL,
          currency VARCHAR(10) NOT NULL DEFAULT 'USD',
          preferredTerms TEXT NULL,
          expectedInterestRate DECIMAL(8, 2) NULL,
          tenureMonths INT NULL,
          industry VARCHAR(100) NOT NULL,
          stage VARCHAR(50) NULL,
          locationCountry VARCHAR(100) NULL,
          locationCountryCode VARCHAR(10) NULL,
          status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
          applicantCount INT NOT NULL DEFAULT 0,
          contactEmail VARCHAR(255) NULL,
          contactPhone VARCHAR(50) NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_opp_intent_type (intent, dealType),
          INDEX idx_opp_status (status),
          INDEX idx_opp_user (userId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS diw_opportunity_applications (
          id VARCHAR(36) NOT NULL PRIMARY KEY,
          applicationCode VARCHAR(32) NOT NULL UNIQUE,
          opportunityId VARCHAR(36) NOT NULL,
          applicantUserId VARCHAR(36) NOT NULL,
          applicantRole VARCHAR(32) NOT NULL,
          proposedAmount DECIMAL(20, 2) NOT NULL,
          proposedTerms TEXT NULL,
          applicantNote TEXT NOT NULL,
          pitchDeckUrl VARCHAR(500) NULL,
          status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW',
          adminNotes TEXT NULL,
          connectedAt DATETIME NULL,
          connectedByAdminId VARCHAR(36) NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_app_opp (opportunityId),
          INDEX idx_app_user (applicantUserId),
          INDEX idx_app_status (status),
          UNIQUE KEY unq_user_opp (applicantUserId, opportunityId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
            const alterColumns = [
                `ALTER TABLE diw_venture_opportunities ADD COLUMN visibility VARCHAR(32) NOT NULL DEFAULT 'CLIENT_DEALFLOW'`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN approvedBy VARCHAR(191) NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN approvedByEmail VARCHAR(191) NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN approvedAt DATETIME NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN publishedBy VARCHAR(191) NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN publishedByEmail VARCHAR(191) NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN publishedAt DATETIME NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN rejectedReason TEXT NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN expiresAt DATETIME NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN adminNotes TEXT NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN promotedListingId VARCHAR(64) NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN documentUrl VARCHAR(500) NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN externalUrl VARCHAR(500) NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN categories TEXT NULL`,
                `ALTER TABLE diw_venture_opportunities ADD COLUMN changeRequestNotes TEXT NULL`,
            ];
            for (const sql of alterColumns) {
                try {
                    await prisma_1.prisma.$executeRawUnsafe(sql);
                }
                catch {
                    // Column already exists
                }
            }
            // Create Mediated Startup–Investor / Startup–Lender Matches & Meetings table
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS diw_venture_matches (
          id VARCHAR(36) NOT NULL PRIMARY KEY,
          matchCode VARCHAR(32) NOT NULL UNIQUE,
          initiatorDirection VARCHAR(32) NOT NULL DEFAULT 'ADMIN_CURATED',
          investorOpportunityId VARCHAR(36) NULL,
          investorUserId VARCHAR(36) NOT NULL,
          startupListingId VARCHAR(36) NULL,
          startupOpportunityId VARCHAR(36) NULL,
          startupUserId VARCHAR(36) NULL,
          dealType VARCHAR(32) NOT NULL DEFAULT 'EQUITY_INVESTMENT',
          proposedAmount DECIMAL(20, 2) NULL,
          currency VARCHAR(10) NOT NULL DEFAULT 'USD',
          matchScore INT NOT NULL DEFAULT 0,
          matchReasons TEXT NULL,
          status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
          internalNotes TEXT NULL,
          sharedSummary TEXT NULL,
          contactedInvestorAt DATETIME NULL,
          contactedStartupAt DATETIME NULL,
          meetingScheduledAt DATETIME NULL,
          meetingMode VARCHAR(40) NULL,
          meetingLink VARCHAR(500) NULL,
          meetingAgenda TEXT NULL,
          meetingNotes TEXT NULL,
          activityLog LONGTEXT NULL,
          createdByAdminId VARCHAR(36) NULL,
          createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_vm_investor (investorUserId),
          INDEX idx_vm_startup (startupUserId),
          INDEX idx_vm_status (status),
          INDEX idx_vm_inv_opp (investorOpportunityId),
          INDEX idx_vm_st_list (startupListingId),
          INDEX idx_vm_st_opp (startupOpportunityId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
            // Normalize legacy 'ACTIVE' rows to 'PUBLISHED' so lifecycle status is explicit
            try {
                await prisma_1.prisma.$executeRawUnsafe(`
          UPDATE diw_venture_opportunities
          SET status = 'PUBLISHED',
              approvedBy = COALESCE(approvedBy, 'SYSTEM_DESK'),
              approvedByEmail = COALESCE(approvedByEmail, 'avorabank@gmail.com'),
              approvedAt = COALESCE(approvedAt, createdAt),
              publishedBy = COALESCE(publishedBy, 'SYSTEM_DESK'),
              publishedByEmail = COALESCE(publishedByEmail, 'avorabank@gmail.com'),
              publishedAt = COALESCE(publishedAt, createdAt)
          WHERE status = 'ACTIVE'
        `);
            }
            catch {
                // Ignore
            }
            this.schemaReady = true;
        }
        catch (err) {
            console.warn('[VentureMatchmakingService] ensureSchema warning:', err?.message || err);
        }
    }
    /**
     * List dealflow opportunities with multi-category filtering, preference matching, sorting, and server-side pagination
     */
    async listOpportunitiesPaginated(params) {
        await this.ensureSchema();
        // Auto-expire any PUBLISHED/ACTIVE opportunity whose expiresAt has passed
        try {
            await prisma_1.prisma.$executeRawUnsafe(`
        UPDATE diw_venture_opportunities
        SET status = 'EXPIRED'
        WHERE status IN ('PUBLISHED', 'ACTIVE')
          AND expiresAt IS NOT NULL
          AND expiresAt < NOW()
      `);
        }
        catch {
            // Ignore
        }
        const conditions = [];
        const values = [];
        if (params?.isAdmin) {
            if (params?.status && params.status !== 'ALL') {
                const reqStatus = String(params.status).toUpperCase();
                if (reqStatus === 'PUBLISHED' || reqStatus === 'ACTIVE') {
                    conditions.push(`o.status IN ('PUBLISHED', 'ACTIVE', 'MATCHED')`);
                }
                else if (reqStatus === 'PENDING_REVIEW' || reqStatus === 'UNDER_REVIEW') {
                    conditions.push(`o.status IN ('PENDING_REVIEW', 'UNDER_REVIEW', 'SUBMITTED')`);
                }
                else {
                    conditions.push('o.status = ?');
                    values.push(reqStatus);
                }
            }
            if (params?.visibility && params.visibility !== 'ALL') {
                conditions.push('o.visibility = ?');
                values.push(String(params.visibility).toUpperCase());
            }
        }
        else if (params?.userId) {
            // Creator viewing their own submitted posts ("My Dealflow Activity")
            conditions.push('o.userId = ?');
            values.push(params.userId);
        }
        else {
            // Client Dealflow Browse (/investments?tab=dealflow)
            // Strict status rule: Never expose DRAFT, SUBMITTED, PENDING_REVIEW, UNDER_REVIEW, CHANGES_REQUESTED, APPROVED (unpublished), SUSPENDED, or REJECTED
            if (params?.includeClosedHistory) {
                conditions.push(`o.status IN ('PUBLISHED', 'ACTIVE', 'MATCHED', 'CLOSED', 'EXPIRED')`);
            }
            else {
                conditions.push(`o.status IN ('PUBLISHED', 'ACTIVE', 'MATCHED')`);
            }
            const viewerId = params?.viewerUserId ? String(params.viewerUserId) : '';
            if (viewerId) {
                conditions.push(`(
          COALESCE(o.visibility, 'CLIENT_DEALFLOW') = 'CLIENT_DEALFLOW'
          OR o.userId = ?
          OR EXISTS (
            SELECT 1 FROM diw_opportunity_applications ma
            WHERE ma.opportunityId = o.id
              AND ma.applicantUserId = ?
              AND ma.status IN ('SHORTLISTED', 'CONNECTED')
          )
        )`);
                values.push(viewerId, viewerId);
            }
            else {
                conditions.push(`COALESCE(o.visibility, 'CLIENT_DEALFLOW') = 'CLIENT_DEALFLOW'`);
            }
        }
        if (params?.intent && params.intent !== 'ALL') {
            conditions.push('o.intent = ?');
            values.push(params.intent);
        }
        if (params?.dealType && params.dealType !== 'ALL') {
            conditions.push('o.dealType = ?');
            values.push(params.dealType);
        }
        if (params?.stage && params.stage !== 'ALL') {
            conditions.push('LOWER(COALESCE(o.stage, \'\')) LIKE ?');
            values.push(`%${params.stage.trim().toLowerCase()}%`);
        }
        if (params?.search && params.search.trim()) {
            const q = `%${params.search.trim()}%`;
            conditions.push('(o.title LIKE ? OR o.description LIKE ? OR o.industry LIKE ? OR COALESCE(o.categories, \'\') LIKE ? OR o.preferredTerms LIKE ? OR o.opportunityCode LIKE ? OR u.email LIKE ?)');
            values.push(q, q, q, q, q, q, q);
        }
        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const sql = `
      SELECT 
        o.*,
        u.email as creatorEmail,
        u.firstName as creatorFirstName,
        u.lastName as creatorLastName,
        u.country as creatorCountry,
        u.kycStatus as creatorKycStatus
      FROM diw_venture_opportunities o
      LEFT JOIN diw_users u ON o.userId = u.id
      ${whereClause}
      ORDER BY o.createdAt DESC;
    `;
        const rawRows = (await prisma_1.prisma.$queryRawUnsafe(sql, ...values));
        // Multi-category filter (matches if ANY selected category overlaps opportunity's categories[] or industry)
        const requestedCategories = (0, startupCategories_1.parseCategoryList)(params?.categories ||
            (params?.category && params.category !== 'ALL' ? params.category : undefined) ||
            (params?.industry && params.industry !== 'ALL' ? params.industry : undefined));
        const reqCatLower = new Set(requestedCategories.map((c) => c.toLowerCase()));
        let filteredRows = rawRows;
        if (reqCatLower.size > 0) {
            filteredRows = rawRows.filter((r) => {
                const oppCats = (0, startupCategories_1.parseCategoryList)(r.categories, r.industry).map((c) => c.toLowerCase());
                return oppCats.some((oc) => reqCatLower.has(oc) ||
                    Array.from(reqCatLower).some((rc) => oc.includes(rc) || rc.includes(oc)));
            });
        }
        // Fetch viewer's own profiles to compute preference-based matching (categories + funding type + budget)
        const viewerId = params?.viewerUserId ? String(params.viewerUserId) : '';
        let viewerProfiles = [];
        if (viewerId && !params?.isAdmin && !params?.userId) {
            const [viewerOpps, viewerStartups] = await Promise.all([
                prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_opportunities WHERE userId = ? AND status NOT IN ('REJECTED', 'SUSPENDED', 'EXPIRED', 'CLOSED')`, viewerId).catch(() => []),
                prisma_1.prisma.startupListing
                    .findMany({
                    where: {
                        fundSeekerUserId: viewerId,
                        status: { notIn: ['REJECTED', 'SUSPENDED', 'CLOSED', 'DELETED'] },
                    },
                })
                    .catch(() => []),
            ]);
            viewerProfiles = [
                ...(viewerOpps || []).map((vo) => ({
                    intent: vo.intent,
                    dealType: vo.dealType,
                    categories: (0, startupCategories_1.parseCategoryList)(vo.categories, vo.industry),
                    industry: vo.industry,
                    targetAmount: Number(vo.targetAmount || 0),
                    minAmount: vo.minAmount ? Number(vo.minAmount) : null,
                    maxAmount: vo.maxAmount ? Number(vo.maxAmount) : null,
                    stage: vo.stage,
                    locationCountry: vo.locationCountry,
                })),
                ...(viewerStartups || []).map((st) => ({
                    intent: 'SEEKING_CAPITAL',
                    dealType: String(st.instrument || '').toUpperCase() === 'DEBT'
                        ? 'DEBT_LOAN'
                        : String(st.instrument || '').toUpperCase() === 'REVENUE_SHARE'
                            ? 'HYBRID_OTHER'
                            : 'EQUITY_INVESTMENT',
                    categories: (0, startupCategories_1.parseCategoryList)(st.categories, st.industry),
                    industry: st.industry,
                    targetAmount: Number(st.fundingTarget || 0),
                    minAmount: Number(st.minInvestment || 0),
                    maxAmount: Number(st.fundingTarget || 0),
                    stage: st.stage,
                    locationCountry: st.country,
                })),
            ];
        }
        // Compute per-row match score against viewer's profiles when available
        const rowScores = new Map();
        if (viewerProfiles.length > 0) {
            for (const r of filteredRows) {
                if (r.userId === viewerId)
                    continue;
                const oppCats = (0, startupCategories_1.parseCategoryList)(r.categories, r.industry);
                let best = { score: 0, matchedCategories: [], reasons: [] };
                for (const vp of viewerProfiles) {
                    // Match opposite sides (investor vs startup) or category overlap
                    if (vp.intent && r.intent && vp.intent === r.intent)
                        continue;
                    const comp = vp.intent === 'OFFERING_CAPITAL'
                        ? this.computeCompatibilityScore(vp, {
                            dealType: r.dealType,
                            targetAmount: Number(r.targetAmount || 0),
                            minAmount: r.minAmount ? Number(r.minAmount) : null,
                            industry: r.industry || 'General',
                            categories: oppCats,
                            stage: r.stage || '',
                            country: r.locationCountry || '',
                            tenureMonths: r.tenureMonths ? Number(r.tenureMonths) : null,
                        })
                        : this.computeCompatibilityScore(r, {
                            dealType: vp.dealType,
                            targetAmount: Number(vp.targetAmount || 0),
                            minAmount: vp.minAmount ? Number(vp.minAmount) : null,
                            industry: vp.industry || 'General',
                            categories: vp.categories,
                            stage: vp.stage || '',
                            country: vp.locationCountry || '',
                            tenureMonths: null,
                        });
                    if (comp.score > best.score) {
                        best = {
                            score: comp.score,
                            matchedCategories: comp.matchedCategories,
                            reasons: comp.reasons,
                        };
                    }
                }
                if (best.score > 0) {
                    rowScores.set(String(r.id), best);
                }
            }
        }
        if (params?.matchMyProfile && viewerProfiles.length > 0) {
            filteredRows = filteredRows.filter((r) => {
                const s = rowScores.get(String(r.id));
                return Boolean(s && (s.matchedCategories.length > 0 || s.score >= 50));
            });
        }
        // Server-side sorting
        const sortBy = String(params?.sortBy || (params?.matchMyProfile ? 'relevance' : 'newest')).toLowerCase();
        filteredRows.sort((a, b) => {
            if (sortBy === 'relevance') {
                const sa = rowScores.get(String(a.id))?.score || 0;
                const sb = rowScores.get(String(b.id))?.score || 0;
                if (sb !== sa)
                    return sb - sa;
            }
            else if (sortBy === 'target_desc') {
                return Number(b.targetAmount || 0) - Number(a.targetAmount || 0);
            }
            else if (sortBy === 'target_asc') {
                return Number(a.targetAmount || 0) - Number(b.targetAmount || 0);
            }
            else if (sortBy === 'applicants_desc') {
                return Number(b.applicantCount || 0) - Number(a.applicantCount || 0);
            }
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
        // Server-side pagination
        const total = filteredRows.length;
        const rawLimit = Number(params?.limit);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 20;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const rawPage = Number(params?.page);
        const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(Math.floor(rawPage), totalPages) : 1;
        const offset = (page - 1) * limit;
        const pagedRows = filteredRows.slice(offset, offset + limit);
        const oppIds = pagedRows.map((r) => String(r.id)).filter(Boolean);
        let appRows = [];
        if (oppIds.length > 0) {
            const placeholders = oppIds.map(() => '?').join(',');
            appRows = (await prisma_1.prisma
                .$queryRawUnsafe(`SELECT a.*, u.email as applicantEmail, u.firstName as applicantFirstName, u.lastName as applicantLastName
           FROM diw_opportunity_applications a
           LEFT JOIN diw_users u ON a.applicantUserId = u.id
           WHERE a.opportunityId IN (${placeholders})
           ORDER BY a.createdAt DESC`, ...oppIds)
                .catch(() => []));
        }
        const appsByOpp = new Map();
        for (const a of appRows) {
            const oid = String(a.opportunityId);
            if (!appsByOpp.has(oid))
                appsByOpp.set(oid, []);
            appsByOpp.get(oid).push(a);
        }
        const items = pagedRows.map((r) => {
            const formatted = this.formatOpportunityRow(r, {
                applications: appsByOpp.get(String(r.id)) || [],
                isAdmin: Boolean(params?.isAdmin),
                viewerUserId: viewerId,
            });
            const matchInfo = rowScores.get(String(r.id));
            return {
                ...formatted,
                viewerMatchScore: matchInfo ? matchInfo.score : null,
                viewerMatchedCategories: matchInfo ? matchInfo.matchedCategories : [],
                viewerMatchReasons: matchInfo ? matchInfo.reasons : [],
            };
        });
        return {
            items,
            total,
            page,
            limit,
            totalPages,
            hasViewerProfiles: viewerProfiles.length > 0,
            availableCategories: [...startupCategories_1.STARTUP_CATEGORIES],
        };
    }
    /**
     * Backwards-compatible list helper returning the paginated items array directly
     */
    async listOpportunities(params) {
        const res = await this.listOpportunitiesPaginated({ limit: 100, ...params });
        return res.items;
    }
    /**
     * Get single opportunity by ID
     */
    async getOpportunityById(id, viewerUserId, isAdmin = false) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`
      SELECT 
        o.*,
        u.email as creatorEmail,
        u.firstName as creatorFirstName,
        u.lastName as creatorLastName,
        u.country as creatorCountry,
        u.kycStatus as creatorKycStatus
      FROM diw_venture_opportunities o
      LEFT JOIN diw_users u ON o.userId = u.id
      WHERE o.id = ? OR o.opportunityCode = ?
      LIMIT 1;
    `, id, id));
        if (!rows || rows.length === 0) {
            throw new Error('Dealflow opportunity not found.');
        }
        const rawOpp = rows[0];
        const oppApps = (await prisma_1.prisma
            .$queryRawUnsafe(`SELECT a.*, u.email as applicantEmail, u.firstName as applicantFirstName, u.lastName as applicantLastName
         FROM diw_opportunity_applications a
         LEFT JOIN diw_users u ON a.applicantUserId = u.id
         WHERE a.opportunityId = ?
         ORDER BY a.createdAt DESC`, rawOpp.id)
            .catch(() => []));
        const normStatus = String(rawOpp.status || 'PENDING_REVIEW').toUpperCase();
        const normVis = String(rawOpp.visibility || 'CLIENT_DEALFLOW').toUpperCase();
        const isCreator = Boolean(viewerUserId && rawOpp.userId === viewerUserId);
        const isMatchedApplicant = Boolean(viewerUserId &&
            oppApps.some((a) => a.applicantUserId === viewerUserId &&
                ['SHORTLISTED', 'CONNECTED'].includes(String(a.status).toUpperCase())));
        if (!isAdmin && !isCreator) {
            if (!['PUBLISHED', 'ACTIVE', 'MATCHED', 'CLOSED', 'EXPIRED'].includes(normStatus)) {
                throw new Error('This deal listing is not currently published for public viewing.');
            }
            if (normVis === 'MATCHED_ONLY' && !isMatchedApplicant) {
                throw new Error('This deal listing is private and restricted to shortlisted or connected counterparties.');
            }
        }
        const opp = this.formatOpportunityRow(rawOpp, {
            applications: oppApps,
            isAdmin,
            viewerUserId,
        });
        let userApplication = null;
        if (viewerUserId) {
            const found = oppApps.find((a) => a.applicantUserId === viewerUserId);
            if (found) {
                userApplication = this.formatApplicationRow(found);
            }
        }
        return { ...opp, userApplication };
    }
    /**
     * Create a new dealflow opportunity post (Registered users or Admin)
     * User submissions enter PENDING_REVIEW (or DRAFT if saveAsDraft=true) so Admin reviews -> approves -> publishes.
     */
    async createOpportunity(userId, data) {
        await this.ensureSchema();
        // Verify user exists
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true, firstName: true, lastName: true, country: true, role: true },
        });
        if (!user)
            throw new Error('Unauthorized. Registered account required.');
        const title = (data.title || '').trim();
        if (!title || title.length < 5) {
            throw new Error('Title must be at least 5 characters long.');
        }
        const description = (data.description || '').trim();
        if (!description || description.length < 20) {
            throw new Error('Please provide a detailed description (at least 20 characters).');
        }
        const targetAmount = new decimal_js_1.default(data.targetAmount || 0);
        if (!targetAmount.isFinite() || targetAmount.lessThanOrEqualTo(0)) {
            throw new Error('Target funding/investment amount must be greater than zero.');
        }
        const categories = (0, startupCategories_1.parseCategoryList)(data.categories, data.industry);
        if (categories.length === 0) {
            throw new Error('Please select at least one startup category / industry sector.');
        }
        const primaryIndustry = categories[0];
        const normalizedDealType = data.dealType === 'DEBT_LOAN'
            ? 'DEBT_LOAN'
            : data.dealType === 'HYBRID_OTHER'
                ? 'HYBRID_OTHER'
                : 'EQUITY_INVESTMENT';
        const minAmount = data.minAmount ? new decimal_js_1.default(data.minAmount) : null;
        const maxAmount = data.maxAmount ? new decimal_js_1.default(data.maxAmount) : null;
        const expectedInterestRate = data.expectedInterestRate ? new decimal_js_1.default(data.expectedInterestRate) : null;
        const tenureMonths = data.tenureMonths ? parseInt(data.tenureMonths.toString(), 10) : null;
        const oppId = `opp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const oppCode = `OPP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const isAdminUser = Boolean(data.isAdminCreated || user.role === 'ADMIN' || user.role === 'STAFF');
        let initialStatus = data.saveAsDraft ? 'DRAFT' : 'PENDING_REVIEW';
        if (isAdminUser && data.status && exports.OPPORTUNITY_LIFECYCLE_STATUSES.includes(data.status)) {
            initialStatus = data.status;
        }
        const visibility = data.visibility === 'MATCHED_ONLY' ? 'MATCHED_ONLY' : 'CLIENT_DEALFLOW';
        const now = new Date();
        const isApprovedOrPublished = ['APPROVED', 'PUBLISHED', 'ACTIVE'].includes(initialStatus);
        const isPublished = ['PUBLISHED', 'ACTIVE'].includes(initialStatus);
        const approvedBy = isApprovedOrPublished ? user.id : null;
        const approvedByEmail = isApprovedOrPublished ? user.email : null;
        const approvedAt = isApprovedOrPublished ? now : null;
        const publishedBy = isPublished ? user.id : null;
        const publishedByEmail = isPublished ? user.email : null;
        const publishedAt = isPublished ? now : null;
        const expiresAtDate = data.expiresAt ? new Date(data.expiresAt) : null;
        await prisma_1.prisma.$executeRawUnsafe(`
      INSERT INTO diw_venture_opportunities (
        id, opportunityCode, userId, title, description, intent, dealType,
        targetAmount, minAmount, maxAmount, currency, preferredTerms,
        expectedInterestRate, tenureMonths, industry, categories, stage, locationCountry,
        locationCountryCode, status, contactEmail, contactPhone,
        visibility, approvedBy, approvedByEmail, approvedAt,
        publishedBy, publishedByEmail, publishedAt, expiresAt, adminNotes,
        documentUrl, externalUrl
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, oppId, oppCode, userId, title, description, data.intent, normalizedDealType, targetAmount.toFixed(2), minAmount ? minAmount.toFixed(2) : null, maxAmount ? maxAmount.toFixed(2) : null, (data.currency || 'USD').toUpperCase(), data.preferredTerms || null, expectedInterestRate ? expectedInterestRate.toFixed(2) : null, tenureMonths, primaryIndustry, JSON.stringify(categories), data.stage || null, data.locationCountry || user.country || 'Global', data.locationCountryCode || null, initialStatus, data.contactEmail || user.email, data.contactPhone || null, visibility, approvedBy, approvedByEmail, approvedAt, publishedBy, publishedByEmail, publishedAt, expiresAtDate && !isNaN(expiresAtDate.getTime()) ? expiresAtDate : null, data.adminNotes ? data.adminNotes.trim() : null, data.documentUrl ? String(data.documentUrl).trim().slice(0, 500) : null, data.externalUrl ? String(data.externalUrl).trim().slice(0, 500) : null);
        // Notify Admin of new opportunity
        notification_provider_1.notificationService
            .sendAdminAlert(`[Dealflow] New Opportunity (${initialStatus}): ${title}`, `New dealflow opportunity posted by ${user.email}: ${title} (${data.intent} - ${data.dealType}, Target: $${targetAmount.toFixed(2)} USD, Status: ${initialStatus})`, {
            opportunityCode: oppCode,
            title,
            intent: data.intent,
            dealType: data.dealType,
            status: initialStatus,
            targetAmount: `$${targetAmount.toFixed(2)} USD`,
            creatorEmail: user.email,
            creatorName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
        })
            .catch(() => { });
        return this.getOpportunityById(oppId, userId, isAdminUser);
    }
    /**
     * Apply / Express Interest in an Opportunity (Registered users only)
     */
    async applyToOpportunity(userId, opportunityId, data) {
        await this.ensureSchema();
        // Verify applicant is a registered platform user
        const applicant = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phone: true,
                country: true,
                kycStatus: true,
                createdAt: true,
            },
        });
        if (!applicant) {
            throw new Error('Only registered users on Avora Bank can apply to dealflow opportunities.');
        }
        // Verify opportunity exists and is active
        const oppRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_opportunities WHERE id = ? LIMIT 1`, opportunityId));
        if (!oppRows || oppRows.length === 0) {
            throw new Error('Opportunity not found.');
        }
        const opp = oppRows[0];
        const oppStatus = String(opp.status || '').toUpperCase();
        if (opp.expiresAt && new Date(opp.expiresAt) < new Date()) {
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE diw_venture_opportunities SET status = 'EXPIRED' WHERE id = ?`, opp.id);
            throw new Error('This deal listing has expired and is no longer accepting new applications.');
        }
        if (!['PUBLISHED', 'ACTIVE', 'MATCHED'].includes(oppStatus)) {
            throw new Error(`This opportunity is currently ${oppStatus} and not accepting applications.`);
        }
        // Prevent creator from applying to their own opportunity
        if (opp.userId === userId) {
            throw new Error('You cannot apply to your own opportunity post.');
        }
        // Check duplicate application
        const existing = (await prisma_1.prisma.$queryRawUnsafe(`SELECT id FROM diw_opportunity_applications WHERE opportunityId = ? AND applicantUserId = ? LIMIT 1`, opportunityId, userId));
        if (existing && existing.length > 0) {
            throw new Error('You have already submitted an application for this opportunity.');
        }
        const note = (data.applicantNote || '').trim();
        if (!note || note.length < 15) {
            throw new Error('Please include a detailed note (at least 15 characters) explaining your profile and requirements.');
        }
        const proposedAmount = new decimal_js_1.default(data.proposedAmount || opp.targetAmount);
        if (!proposedAmount.isFinite() || proposedAmount.lessThanOrEqualTo(0)) {
            throw new Error('Proposed amount must be greater than zero.');
        }
        const appId = `app_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const appCode = `APP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        await prisma_1.prisma.$executeRawUnsafe(`
      INSERT INTO diw_opportunity_applications (
        id, applicationCode, opportunityId, applicantUserId, applicantRole,
        proposedAmount, proposedTerms, applicantNote, pitchDeckUrl, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, appId, appCode, opportunityId, userId, data.applicantRole || (opp.intent === 'OFFERING_CAPITAL' ? 'STARTUP_FOUNDER' : 'INVESTOR'), proposedAmount.toFixed(2), data.proposedTerms || null, note, data.pitchDeckUrl || null, 'PENDING_REVIEW');
        // Increment applicant count on opportunity
        await prisma_1.prisma.$executeRawUnsafe(`UPDATE diw_venture_opportunities SET applicantCount = applicantCount + 1 WHERE id = ?`, opportunityId);
        // Notify Admin of new application to collect & filter
        notification_provider_1.notificationService
            .sendAdminAlert(`[Dealflow] New Application for ${opp.title}`, `Registered applicant ${applicant.email} applied for ${opp.title} (${opp.opportunityCode}) with proposed amount $${proposedAmount.toFixed(2)} USD. Note: ${note.slice(0, 150)}`, {
            applicationCode: appCode,
            opportunityTitle: opp.title,
            opportunityCode: opp.opportunityCode,
            applicantEmail: applicant.email,
            applicantName: `${applicant.firstName || ''} ${applicant.lastName || ''}`.trim() || applicant.email,
            applicantKyc: applicant.kycStatus,
            proposedAmount: `$${proposedAmount.toFixed(2)} USD`,
            noteSnippet: note.slice(0, 150),
        })
            .catch(() => { });
        return {
            id: appId,
            applicationCode: appCode,
            opportunityId,
            applicantUserId: userId,
            status: 'PENDING_REVIEW',
            proposedAmount: proposedAmount.toFixed(2),
            message: 'Your application has been received and submitted to the Dealflow Curation Desk.',
        };
    }
    /**
     * Get user's own applications
     */
    async getMyApplications(userId) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`
      SELECT 
        a.*,
        o.opportunityCode,
        o.title as opportunityTitle,
        o.intent as opportunityIntent,
        o.dealType as opportunityDealType,
        o.targetAmount as opportunityTargetAmount,
        o.currency as opportunityCurrency,
        o.industry as opportunityIndustry,
        o.stage as opportunityStage,
        o.status as opportunityStatus
      FROM diw_opportunity_applications a
      JOIN diw_venture_opportunities o ON a.opportunityId = o.id
      WHERE a.applicantUserId = ?
      ORDER BY a.createdAt DESC;
    `, userId));
        return rows.map((r) => this.formatApplicationRow(r));
    }
    /**
     * ADMIN: List all applications across opportunities with deep filtering & server-side pagination
     */
    async adminListApplicationsPaginated(filters) {
        await this.ensureSchema();
        const conditions = [];
        const values = [];
        if (filters?.opportunityId && filters.opportunityId !== 'ALL') {
            conditions.push('a.opportunityId = ?');
            values.push(filters.opportunityId);
        }
        if (filters?.status && filters.status !== 'ALL') {
            conditions.push('a.status = ?');
            values.push(filters.status);
        }
        if (filters?.dealType && filters.dealType !== 'ALL') {
            conditions.push('o.dealType = ?');
            values.push(filters.dealType);
        }
        if (filters?.intent && filters.intent !== 'ALL') {
            conditions.push('o.intent = ?');
            values.push(filters.intent);
        }
        if (filters?.search && filters.search.trim()) {
            const q = `%${filters.search.trim()}%`;
            conditions.push('(o.title LIKE ? OR COALESCE(o.categories, \'\') LIKE ? OR a.applicantNote LIKE ? OR a.applicationCode LIKE ? OR u.email LIKE ? OR u.firstName LIKE ? OR u.lastName LIKE ?)');
            values.push(q, q, q, q, q, q, q);
        }
        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const sql = `
      SELECT 
        a.*,
        o.opportunityCode,
        o.title as opportunityTitle,
        o.intent as opportunityIntent,
        o.dealType as opportunityDealType,
        o.targetAmount as opportunityTargetAmount,
        o.currency as opportunityCurrency,
        o.industry as opportunityIndustry,
        o.categories as opportunityCategories,
        o.stage as opportunityStage,
        o.preferredTerms as opportunityTerms,
        o.userId as opportunityCreatorUserId,
        creator.email as creatorEmail,
        creator.firstName as creatorFirstName,
        creator.lastName as creatorLastName,
        u.email as applicantEmail,
        u.firstName as applicantFirstName,
        u.lastName as applicantLastName,
        u.phone as applicantPhone,
        u.country as applicantCountry,
        u.kycStatus as applicantKycStatus,
        u.createdAt as applicantJoinedAt
      FROM diw_opportunity_applications a
      JOIN diw_venture_opportunities o ON a.opportunityId = o.id
      JOIN diw_users u ON a.applicantUserId = u.id
      LEFT JOIN diw_users creator ON o.userId = creator.id
      ${whereClause}
      ORDER BY a.createdAt DESC;
    `;
        let rows = (await prisma_1.prisma.$queryRawUnsafe(sql, ...values));
        const reqCats = (0, startupCategories_1.parseCategoryList)(filters?.categories || (filters?.category && filters.category !== 'ALL' ? filters.category : undefined));
        if (reqCats.length > 0) {
            const reqSet = new Set(reqCats.map((c) => c.toLowerCase()));
            rows = rows.filter((r) => {
                const cats = (0, startupCategories_1.parseCategoryList)(r.opportunityCategories, r.opportunityIndustry).map((c) => c.toLowerCase());
                return cats.some((oc) => reqSet.has(oc) || Array.from(reqSet).some((rc) => oc.includes(rc) || rc.includes(oc)));
            });
        }
        const total = rows.length;
        const rawLimit = Number(filters?.limit);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 20;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const rawPage = Number(filters?.page);
        const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(Math.floor(rawPage), totalPages) : 1;
        const offset = (page - 1) * limit;
        return {
            items: rows.slice(offset, offset + limit).map((r) => this.formatApplicationRow(r)),
            total,
            page,
            limit,
            totalPages,
        };
    }
    async adminListApplications(filters) {
        const res = await this.adminListApplicationsPaginated({ limit: 100, ...filters });
        return res.items;
    }
    /**
     * ADMIN: Update Application Status & Facilitate Connection
     */
    async adminUpdateApplicationStatus(applicationId, adminId, data) {
        await this.ensureSchema();
        const appRows = (await prisma_1.prisma.$queryRawUnsafe(`
      SELECT 
        a.*,
        o.title as opportunityTitle,
        o.opportunityCode,
        o.userId as creatorUserId,
        creator.email as creatorEmail,
        creator.firstName as creatorFirstName,
        u.email as applicantEmail,
        u.firstName as applicantFirstName
      FROM diw_opportunity_applications a
      JOIN diw_venture_opportunities o ON a.opportunityId = o.id
      JOIN diw_users u ON a.applicantUserId = u.id
      LEFT JOIN diw_users creator ON o.userId = creator.id
      WHERE a.id = ? LIMIT 1;
    `, applicationId));
        if (!appRows || appRows.length === 0) {
            throw new Error('Application not found.');
        }
        const app = appRows[0];
        const connectedAt = data.status === 'CONNECTED' ? new Date() : app.connectedAt;
        const connectedByAdminId = data.status === 'CONNECTED' ? adminId : app.connectedByAdminId;
        await prisma_1.prisma.$executeRawUnsafe(`
      UPDATE diw_opportunity_applications 
      SET status = ?, adminNotes = ?, connectedAt = ?, connectedByAdminId = ?
      WHERE id = ?
    `, data.status, data.adminNotes !== undefined ? data.adminNotes : app.adminNotes, connectedAt, connectedByAdminId, applicationId);
        // If marked CONNECTED, notify both parties!
        if (data.status === 'CONNECTED') {
            // Notify Applicant
            notification_provider_1.notificationService
                .sendEmail({
                to: app.applicantEmail,
                subject: `Avora Dealflow Connection: ${app.opportunityTitle}`,
                html: `
            <h3>Dealflow Match Established!</h3>
            <p>Hello ${app.applicantFirstName || 'Member'},</p>
            <p>Our Venture & Capital Desk has reviewed your application for <strong>${app.opportunityTitle}</strong> (${app.opportunityCode}) and connected your profile with the opportunity sponsor.</p>
            <p><strong>Desk Facilitation Note:</strong> ${data.connectionNotes || data.adminNotes || 'Sponsor details have been shared for direct coordination.'}</p>
            <p>Our team will follow up directly to assist with due diligence, legal documentation, and secure settlement.</p>
          `,
            })
                .catch(() => { });
            // Notify Opportunity Creator
            if (app.creatorEmail) {
                notification_provider_1.notificationService
                    .sendEmail({
                    to: app.creatorEmail,
                    subject: `Relevant Applicant Connected for Your Post: ${app.opportunityTitle}`,
                    html: `
              <h3>Relevant Match Connected!</h3>
              <p>Hello ${app.creatorFirstName || 'Member'},</p>
              <p>Avora Bank Dealflow Curation has matched a qualified registered applicant for your posting: <strong>${app.opportunityTitle}</strong>.</p>
              <p><strong>Applicant:</strong> ${app.applicantFirstName} (${app.applicantEmail})</p>
              <p><strong>Proposed Amount:</strong> $${app.proposedAmount} USD</p>
              <p><strong>Desk Note:</strong> ${data.connectionNotes || data.adminNotes || 'Match approved.'}</p>
            `,
                })
                    .catch(() => { });
            }
        }
        return {
            success: true,
            applicationId,
            status: data.status,
            connectedAt,
            message: data.status === 'CONNECTED'
                ? 'Application marked as CONNECTED. Both parties notified.'
                : `Application status updated to ${data.status}.`,
        };
    }
    /**
     * ADMIN: Update Opportunity Lifecycle Status, Visibility, Deal Terms, or Promote to Curated Startup Campaign
     */
    async adminUpdateOpportunityStatus(opportunityId, adminId, data) {
        await this.ensureSchema();
        const existingRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_opportunities WHERE id = ? OR opportunityCode = ? LIMIT 1`, opportunityId, opportunityId));
        if (!existingRows || existingRows.length === 0) {
            throw new Error('Dealflow listing not found.');
        }
        const existing = existingRows[0];
        const id = String(existing.id);
        const adminUser = adminId && adminId !== 'admin'
            ? await prisma_1.prisma.user.findUnique({ where: { id: adminId }, select: { id: true, email: true } }).catch(() => null)
            : null;
        const adminEmail = data.adminEmail || adminUser?.email || 'admin@avorabank.com';
        const now = new Date();
        const nextStatus = data.status && exports.OPPORTUNITY_LIFECYCLE_STATUSES.includes(String(data.status).toUpperCase())
            ? String(data.status).toUpperCase()
            : String(existing.status || 'PENDING_REVIEW').toUpperCase();
        const nextVisibility = data.visibility && ['CLIENT_DEALFLOW', 'MATCHED_ONLY'].includes(String(data.visibility).toUpperCase())
            ? String(data.visibility).toUpperCase()
            : String(existing.visibility || 'CLIENT_DEALFLOW').toUpperCase();
        let approvedBy = existing.approvedBy || null;
        let approvedByEmail = existing.approvedByEmail || null;
        let approvedAt = existing.approvedAt ? new Date(existing.approvedAt) : null;
        let publishedBy = existing.publishedBy || null;
        let publishedByEmail = existing.publishedByEmail || null;
        let publishedAt = existing.publishedAt ? new Date(existing.publishedAt) : null;
        if (['APPROVED', 'PUBLISHED', 'ACTIVE', 'MATCHED'].includes(nextStatus) && !approvedAt) {
            approvedBy = adminId;
            approvedByEmail = adminEmail;
            approvedAt = now;
        }
        if (['PUBLISHED', 'ACTIVE', 'MATCHED'].includes(nextStatus)) {
            publishedBy = adminId;
            publishedByEmail = adminEmail;
            publishedAt = publishedAt || now;
        }
        const rejectedReason = nextStatus === 'REJECTED'
            ? data.rejectedReason !== undefined
                ? String(data.rejectedReason || '').trim() || 'Rejected during compliance review'
                : existing.rejectedReason || 'Rejected during compliance review'
            : data.rejectedReason !== undefined
                ? data.rejectedReason
                : existing.rejectedReason;
        const changeRequestNotes = nextStatus === 'CHANGES_REQUESTED'
            ? data.changeRequestNotes !== undefined
                ? String(data.changeRequestNotes || '').trim() ||
                    String(data.adminNotes || '').trim() ||
                    'Please provide updated details or supporting documentation for compliance review.'
                : existing.changeRequestNotes ||
                    String(data.adminNotes || '').trim() ||
                    'Please provide updated details or supporting documentation for compliance review.'
            : data.changeRequestNotes !== undefined
                ? data.changeRequestNotes
                : existing.changeRequestNotes || null;
        const adminNotes = data.adminNotes !== undefined ? data.adminNotes : existing.adminNotes || null;
        let expiresAt = existing.expiresAt ? new Date(existing.expiresAt) : null;
        if (data.expiresAt !== undefined) {
            expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;
        }
        if (['PUBLISHED', 'ACTIVE', 'MATCHED'].includes(nextStatus) &&
            expiresAt &&
            !isNaN(expiresAt.getTime()) &&
            expiresAt.getTime() <= now.getTime()) {
            expiresAt = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
        }
        const nextTitle = data.title !== undefined && String(data.title).trim() ? String(data.title).trim() : existing.title;
        const nextCategories = data.categories !== undefined
            ? (0, startupCategories_1.parseCategoryList)(data.categories, data.industry || existing.industry)
            : (0, startupCategories_1.parseCategoryList)(existing.categories, data.industry || existing.industry);
        const nextIndustry = data.categories !== undefined && nextCategories.length > 0
            ? nextCategories[0]
            : data.industry !== undefined && String(data.industry).trim()
                ? String(data.industry).trim()
                : existing.industry;
        const nextDealType = data.dealType && ['EQUITY_INVESTMENT', 'DEBT_LOAN', 'HYBRID_OTHER'].includes(data.dealType)
            ? data.dealType
            : existing.dealType;
        const nextStage = data.stage !== undefined && String(data.stage).trim() ? String(data.stage).trim() : existing.stage;
        const nextTargetAmount = data.targetAmount !== undefined && Number.isFinite(Number(data.targetAmount))
            ? Number(data.targetAmount)
            : Number(existing.targetAmount || 0);
        const nextMinAmount = data.minAmount !== undefined
            ? data.minAmount === null || String(data.minAmount) === ''
                ? null
                : Number(data.minAmount)
            : existing.minAmount !== null
                ? Number(existing.minAmount)
                : null;
        const nextMaxAmount = data.maxAmount !== undefined
            ? data.maxAmount === null || String(data.maxAmount) === ''
                ? null
                : Number(data.maxAmount)
            : existing.maxAmount !== null
                ? Number(existing.maxAmount)
                : null;
        const nextRate = data.expectedInterestRate !== undefined
            ? data.expectedInterestRate === null || String(data.expectedInterestRate) === ''
                ? null
                : Number(data.expectedInterestRate)
            : existing.expectedInterestRate !== null
                ? Number(existing.expectedInterestRate)
                : null;
        const nextTenure = data.tenureMonths !== undefined
            ? data.tenureMonths === null || String(data.tenureMonths) === ''
                ? null
                : Number(data.tenureMonths)
            : existing.tenureMonths !== null
                ? Number(existing.tenureMonths)
                : null;
        const nextTerms = data.preferredTerms !== undefined ? data.preferredTerms : existing.preferredTerms;
        const nextCountry = data.locationCountry !== undefined && String(data.locationCountry).trim()
            ? String(data.locationCountry).trim()
            : existing.locationCountry;
        const nextDesc = data.description !== undefined && String(data.description).trim()
            ? String(data.description).trim()
            : existing.description;
        let promotedListingId = existing.promotedListingId || null;
        if (data.promoteToCuratedCampaign && !promotedListingId) {
            const slug = nextTitle
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/(^-|-$)/g, '')
                .slice(0, 40) +
                '-' +
                Math.random().toString(36).substring(2, 6);
            const createdCampaign = await prisma_1.prisma.startupListing.create({
                data: {
                    slug,
                    companyName: nextTitle,
                    tagline: `${nextStage || 'Venture Round'} • ${nextIndustry} (${existing.opportunityCode})`,
                    country: nextCountry || 'Global',
                    countryCode: existing.locationCountryCode || 'US',
                    city: nextCountry || 'Global',
                    industry: nextIndustry || 'Fintech & Payments',
                    stage: 'SEED',
                    instrument: nextDealType === 'DEBT_LOAN'
                        ? 'DEBT'
                        : nextDealType === 'HYBRID_OTHER'
                            ? 'REVENUE_SHARE'
                            : 'SAFE',
                    valuation: new decimal_js_1.default(Math.max(nextTargetAmount * 4, 1000000).toFixed(2)),
                    fundingTarget: new decimal_js_1.default(Math.max(nextTargetAmount, 10000).toFixed(2)),
                    verifiedFundsRaised: new decimal_js_1.default('0.00'),
                    investorCount: 0,
                    minInvestment: new decimal_js_1.default((nextMinAmount && nextMinAmount > 0 ? nextMinAmount : 1000).toFixed(2)),
                    pitchOverview: nextDesc,
                    termsAndNotes: nextTerms || null,
                    dueDiligenceSummary: `Approved & promoted from Venture & Lending Dealflow Desk (${existing.opportunityCode}) by ${adminEmail}.`,
                    startDate: now,
                    deadline: expiresAt || new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
                    lockInMonths: nextTenure && nextTenure > 0 ? nextTenure : 12,
                    expectedReturnPct: new decimal_js_1.default((nextRate && nextRate > 0 ? nextRate : 12).toFixed(2)),
                    logoUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=200&auto=format&fit=crop&q=80',
                    coverImageUrl: 'https://images.unsplash.com/photo-1559136555-9303baea8ebd?w=1200&auto=format&fit=crop&q=80',
                    status: ['PUBLISHED', 'ACTIVE', 'MATCHED'].includes(nextStatus) ? 'PUBLISHED' : 'APPROVED',
                    dueDiligenceStatus: 'VERIFIED',
                    fundSeekerUserId: existing.userId || null,
                },
            });
            promotedListingId = createdCampaign.id;
            if (nextCategories.length > 0) {
                await prisma_1.prisma
                    .$executeRawUnsafe(`UPDATE diw_startup_listings SET categories = ? WHERE id = ?`, JSON.stringify(nextCategories), promotedListingId)
                    .catch(() => { });
            }
        }
        await prisma_1.prisma.$executeRawUnsafe(`UPDATE diw_venture_opportunities
       SET status = ?,
           visibility = ?,
           approvedBy = ?,
           approvedByEmail = ?,
           approvedAt = ?,
           publishedBy = ?,
           publishedByEmail = ?,
           publishedAt = ?,
           rejectedReason = ?,
           changeRequestNotes = ?,
           adminNotes = ?,
           expiresAt = ?,
           title = ?,
           industry = ?,
           categories = ?,
           dealType = ?,
           stage = ?,
           targetAmount = ?,
           minAmount = ?,
           maxAmount = ?,
           expectedInterestRate = ?,
           tenureMonths = ?,
           preferredTerms = ?,
           locationCountry = ?,
           description = ?,
           promotedListingId = ?
       WHERE id = ?`, nextStatus, nextVisibility, approvedBy, approvedByEmail, approvedAt, publishedBy, publishedByEmail, publishedAt, rejectedReason || null, changeRequestNotes || null, adminNotes, expiresAt && !isNaN(expiresAt.getTime()) ? expiresAt : null, nextTitle, nextIndustry, nextCategories.length > 0 ? JSON.stringify(nextCategories) : existing.categories || null, nextDealType, nextStage, nextTargetAmount, nextMinAmount, nextMaxAmount, nextRate, nextTenure, nextTerms || null, nextCountry, nextDesc, promotedListingId, id);
        // Notify creator on meaningful lifecycle changes (CHANGES_REQUESTED, REJECTED, APPROVED, PUBLISHED)
        if (existing.userId && nextStatus !== String(existing.status || '').toUpperCase()) {
            const creatorUser = await prisma_1.prisma.user
                .findUnique({ where: { id: existing.userId }, select: { id: true, email: true, firstName: true } })
                .catch(() => null);
            if (['CHANGES_REQUESTED', 'REJECTED', 'APPROVED', 'PUBLISHED'].includes(nextStatus)) {
                const notifTitle = nextStatus === 'CHANGES_REQUESTED'
                    ? `Changes Requested: ${nextTitle} (${existing.opportunityCode})`
                    : nextStatus === 'PUBLISHED'
                        ? `Listing Approved & Published: ${nextTitle}`
                        : nextStatus === 'APPROVED'
                            ? `Listing Approved: ${nextTitle}`
                            : `Listing Update (${nextStatus}): ${nextTitle}`;
                const notifMessage = nextStatus === 'CHANGES_REQUESTED'
                    ? `Avora Review Desk requested updates before publishing your listing: ${changeRequestNotes}`
                    : nextStatus === 'REJECTED'
                        ? `Your listing was not approved: ${rejectedReason}`
                        : nextStatus === 'PUBLISHED'
                            ? `Your listing ${existing.opportunityCode} has been approved and is now live in the Venture & Lending Dealflow Desk.`
                            : `Your listing ${existing.opportunityCode} passed compliance review and is approved for publication.`;
                await prisma_1.prisma.userNotification
                    .create({
                    data: {
                        userId: existing.userId,
                        category: 'ACCOUNT',
                        type: `DEALFLOW_OPPORTUNITY_${nextStatus}`,
                        severity: nextStatus === 'PUBLISHED' || nextStatus === 'APPROVED'
                            ? 'SUCCESS'
                            : nextStatus === 'CHANGES_REQUESTED'
                                ? 'WARNING'
                                : 'ERROR',
                        title: notifTitle.slice(0, 180),
                        message: notifMessage,
                        referenceCode: existing.opportunityCode,
                        status: nextStatus,
                        actionUrl: '/investments?tab=dealflow',
                        actionLabel: 'View My Activity',
                    },
                })
                    .catch(() => { });
                if (creatorUser?.email) {
                    notification_provider_1.notificationService
                        .sendEmail({
                        to: creatorUser.email,
                        subject: notifTitle,
                        html: `
                <div style="font-family:sans-serif;color:#1e293b;">
                  <h3>${notifTitle}</h3>
                  <p>Hello ${creatorUser.firstName || 'Member'},</p>
                  <p>${notifMessage}</p>
                  <p>Reference: <strong>${existing.opportunityCode}</strong></p>
                </div>
              `,
                    })
                        .catch(() => { });
                }
            }
        }
        if (adminId && adminId !== 'admin') {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminId,
                    action: `DEALFLOW_OPPORTUNITY_${nextStatus}`,
                    entity: 'VentureOpportunity',
                    entityId: id,
                    details: `Updated dealflow listing ${existing.opportunityCode} (${nextTitle}): status ${existing.status} -> ${nextStatus}, visibility=${nextVisibility}${promotedListingId ? `, promotedListingId=${promotedListingId}` : ''}.`,
                },
            })
                .catch(() => { });
        }
        const updated = await this.getOpportunityById(id, undefined, true);
        return {
            success: true,
            opportunityId: id,
            status: updated.status,
            visibility: updated.visibility,
            displayDestination: updated.displayDestination,
            data: updated,
            message: `Listing ${updated.opportunityCode} updated to ${updated.status} (${updated.displayDestination.label}).`,
        };
    }
    /**
     * Helper formatting
     */
    formatOpportunityRow(r, context) {
        const apps = context?.applications || [];
        const shortlistedApps = apps.filter((a) => String(a.status).toUpperCase() === 'SHORTLISTED');
        const connectedApps = apps.filter((a) => String(a.status).toUpperCase() === 'CONNECTED');
        const pendingApps = apps.filter((a) => String(a.status).toUpperCase() === 'PENDING_REVIEW');
        const rawStatus = String(r.status || 'PENDING_REVIEW').toUpperCase();
        const normalizedStatus = rawStatus === 'ACTIVE'
            ? 'PUBLISHED'
            : exports.OPPORTUNITY_LIFECYCLE_STATUSES.includes(rawStatus)
                ? rawStatus
                : 'PENDING_REVIEW';
        const visibility = String(r.visibility || 'CLIENT_DEALFLOW').toUpperCase() === 'MATCHED_ONLY'
            ? 'MATCHED_ONLY'
            : 'CLIENT_DEALFLOW';
        const displayDestination = describeOpportunityDisplayDestination(normalizedStatus, visibility, r.promotedListingId);
        const viewerId = context?.viewerUserId || '';
        const isMatchedForViewer = Boolean(viewerId) &&
            apps.some((a) => a.applicantUserId === viewerId &&
                ['SHORTLISTED', 'CONNECTED'].includes(String(a.status).toUpperCase()));
        const creatorFullName = `${r.creatorFirstName || ''} ${r.creatorLastName || ''}`.trim() ||
            r.creatorEmail ||
            'Confidential Member';
        const categories = (0, startupCategories_1.parseCategoryList)(r.categories, r.industry);
        return {
            id: r.id,
            opportunityCode: r.opportunityCode,
            userId: r.userId,
            creatorName: creatorFullName,
            creatorEmail: context?.isAdmin || r.userId === viewerId
                ? r.creatorEmail || r.contactEmail || 'Confidential Member'
                : 'Mediated via Avora Desk',
            title: r.title,
            description: r.description,
            intent: r.intent,
            dealType: r.dealType,
            targetAmount: Number(r.targetAmount || 0),
            minAmount: r.minAmount ? Number(r.minAmount) : null,
            maxAmount: r.maxAmount ? Number(r.maxAmount) : null,
            currency: r.currency || 'USD',
            preferredTerms: r.preferredTerms || null,
            expectedInterestRate: r.expectedInterestRate ? Number(r.expectedInterestRate) : null,
            tenureMonths: r.tenureMonths ? Number(r.tenureMonths) : null,
            industry: r.industry || categories[0] || 'Other',
            categories,
            stage: r.stage || null,
            locationCountry: r.locationCountry || 'Global',
            locationCountryCode: r.locationCountryCode || null,
            status: normalizedStatus,
            rawStatus,
            visibility,
            approvedBy: r.approvedBy || null,
            approvedByEmail: r.approvedByEmail || null,
            approvedAt: r.approvedAt || null,
            publishedBy: r.publishedBy || null,
            publishedByEmail: r.publishedByEmail || null,
            publishedAt: r.publishedAt || null,
            rejectedReason: r.rejectedReason || null,
            changeRequestNotes: r.changeRequestNotes || null,
            expiresAt: r.expiresAt || null,
            adminNotes: context?.isAdmin || r.userId === viewerId ? r.adminNotes || null : null,
            promotedListingId: r.promotedListingId || null,
            displayDestination,
            isMatchedForViewer,
            applicantCount: apps.length > 0 ? apps.length : Number(r.applicantCount || 0),
            pendingReviewCount: pendingApps.length,
            shortlistedCount: shortlistedApps.length,
            connectedCount: connectedApps.length,
            matchedParties: context?.isAdmin || r.userId === viewerId
                ? [...connectedApps, ...shortlistedApps].map((a) => ({
                    id: a.id,
                    applicationCode: a.applicationCode,
                    applicantUserId: a.applicantUserId,
                    applicantName: `${a.applicantFirstName || ''} ${a.applicantLastName || ''}`.trim() ||
                        a.applicantEmail ||
                        'Matched Party',
                    applicantEmail: a.applicantEmail || '',
                    applicantRole: a.applicantRole,
                    proposedAmount: Number(a.proposedAmount || 0),
                    status: a.status,
                    connectedAt: a.connectedAt,
                }))
                : [],
            contactEmail: context?.isAdmin || r.userId === viewerId ? r.contactEmail || null : null,
            contactPhone: context?.isAdmin || r.userId === viewerId ? r.contactPhone || null : null,
            documentUrl: r.documentUrl || null,
            externalUrl: r.externalUrl || null,
            createdAt: r.createdAt,
            updatedAt: r.updatedAt,
            creator: {
                email: context?.isAdmin || r.userId === viewerId ? r.creatorEmail || 'Confidential Member' : 'Mediated via Avora Desk',
                firstName: r.creatorFirstName || '',
                lastName: r.creatorLastName || '',
                country: r.creatorCountry || '',
                kycStatus: r.creatorKycStatus || 'UNVERIFIED',
            },
        };
    }
    formatApplicationRow(r) {
        return {
            id: r.id,
            applicationCode: r.applicationCode,
            opportunityId: r.opportunityId,
            applicantUserId: r.applicantUserId,
            applicantRole: r.applicantRole,
            proposedAmount: Number(r.proposedAmount || 0),
            proposedTerms: r.proposedTerms || null,
            applicantNote: r.applicantNote,
            pitchDeckUrl: r.pitchDeckUrl || null,
            status: r.status,
            adminNotes: r.adminNotes || null,
            connectedAt: r.connectedAt || null,
            connectedByAdminId: r.connectedByAdminId || null,
            createdAt: r.createdAt,
            updatedAt: r.updatedAt,
            opportunity: r.opportunityTitle
                ? {
                    code: r.opportunityCode,
                    title: r.opportunityTitle,
                    intent: r.opportunityIntent,
                    dealType: r.opportunityDealType,
                    targetAmount: Number(r.opportunityTargetAmount || 0),
                    currency: r.opportunityCurrency || 'USD',
                    industry: r.opportunityIndustry,
                    categories: (0, startupCategories_1.parseCategoryList)(r.opportunityCategories, r.opportunityIndustry),
                    stage: r.opportunityStage,
                    terms: r.opportunityTerms,
                    creatorEmail: r.creatorEmail,
                    creatorName: `${r.creatorFirstName || ''} ${r.creatorLastName || ''}`.trim() || r.creatorEmail,
                }
                : undefined,
            applicant: r.applicantEmail
                ? {
                    id: r.applicantUserId,
                    email: r.applicantEmail,
                    name: `${r.applicantFirstName || ''} ${r.applicantLastName || ''}`.trim() || r.applicantEmail,
                    phone: r.applicantPhone || '',
                    country: r.applicantCountry || '',
                    kycStatus: r.applicantKycStatus || 'UNVERIFIED',
                    joinedAt: r.applicantJoinedAt,
                }
                : undefined,
        };
    }
    // =========================================================================
    // MEDIATED STARTUP–INVESTOR / STARTUP–LENDER MATCHING & MEETING WORKFLOW
    // =========================================================================
    computeCompatibilityScore(investorOpp, startup) {
        let score = 15; // Baseline active-profile score
        const reasons = [];
        const invDeal = String(investorOpp.dealType || '').toUpperCase();
        const stDeal = String(startup.dealType || '').toUpperCase();
        if (invDeal === stDeal) {
            score += 25;
            reasons.push(invDeal === 'DEBT_LOAN'
                ? 'Funding Type Match: Loan / Debt'
                : invDeal === 'HYBRID_OTHER'
                    ? 'Funding Type Match: Hybrid / Other'
                    : 'Funding Type Match: Equity Investment');
        }
        else if (stDeal === 'HYBRID_OTHER' || invDeal === 'HYBRID_OTHER' || stDeal === 'HYBRID' || invDeal === 'HYBRID') {
            score += 14;
            reasons.push('Flexible / Hybrid Funding Structure');
        }
        // Multi-Category / Sector overlap matching
        const invCats = (0, startupCategories_1.parseCategoryList)(investorOpp.categories, investorOpp.industry);
        const stCats = (0, startupCategories_1.parseCategoryList)(startup.categories, startup.industry);
        const matchedCategories = [];
        for (const sc of stCats) {
            const scLower = sc.toLowerCase();
            const scTokens = scLower.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
            const hit = invCats.some((ic) => {
                const icLower = ic.toLowerCase();
                if (icLower === scLower || icLower.includes(scLower) || scLower.includes(icLower))
                    return true;
                const icTokens = icLower.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
                return icTokens.some((t) => scTokens.includes(t));
            });
            if (hit && !matchedCategories.includes(sc)) {
                matchedCategories.push(sc);
            }
        }
        const invInd = String(investorOpp.industry || '').toLowerCase();
        if (matchedCategories.length > 0) {
            const catBoost = matchedCategories.length >= 3 ? 30 : matchedCategories.length === 2 ? 25 : 20;
            score += catBoost;
            reasons.push(`Matched Categories: ${matchedCategories.join(', ')}`);
        }
        else if (invInd.includes('general') || invInd.includes('all') || invInd.includes('multi')) {
            score += 10;
            reasons.push('Sector-Agnostic Investor Mandate');
        }
        // Budget vs Target Amount overlap
        const invTarget = Number(investorOpp.targetAmount || 0);
        const invMin = Number(investorOpp.minAmount || 0);
        const invMax = Number(investorOpp.maxAmount || invTarget || 0);
        const stTarget = Number(startup.targetAmount || 0);
        const stMin = Number(startup.minAmount || 0);
        if (stTarget > 0 && invMax > 0) {
            if ((invMin <= stTarget && invMax >= stTarget) || (stMin > 0 && invMax >= stMin && invMin <= stTarget)) {
                score += 18;
                reasons.push(`Budget Fit ($${(invMin || invTarget).toLocaleString()}–$${invMax.toLocaleString()} vs $${stTarget.toLocaleString()} target)`);
            }
            else if (invMax >= stTarget * 0.25) {
                score += 9;
                reasons.push('Partial / Co-Investment Ticket Fit');
            }
        }
        // Geography / Market alignment
        const invGeo = String(investorOpp.locationCountry || 'Global').toLowerCase();
        const stGeo = String(startup.country || '').toLowerCase();
        if (invGeo === 'global' || invGeo.includes('global') || invGeo.includes('worldwide')) {
            score += 6;
            reasons.push('Global Geography Mandate');
        }
        else if (invGeo && stGeo && (invGeo === stGeo || invGeo.includes(stGeo) || stGeo.includes(invGeo))) {
            score += 7;
            reasons.push(`Market Match: ${startup.country}`);
        }
        // Stage alignment
        const invStage = String(investorOpp.stage || '').toLowerCase();
        const stStage = String(startup.stage || '').toLowerCase();
        if (invStage && stStage && (invStage === stStage || invStage.includes(stStage) || stStage.includes(invStage))) {
            score += 5;
            reasons.push(`Stage Match: ${startup.stage}`);
        }
        return { score: Math.min(100, score), reasons, matchedCategories };
    }
    /**
     * ADMIN: Smart Match Suggestions Engine
     * Cross-matches Investor/Lender profiles (OFFERING_CAPITAL) against BOTH:
     *  1) Full Startup Profiles (diw_startup_listings)
     *  2) Seeking Capital Startup/Borrower Dealflow Posts (diw_venture_opportunities where intent='SEEKING_CAPITAL')
     */
    async getAdminMatchSuggestions(filters) {
        await this.ensureSchema();
        const [investorOpps, startupOpps, startupListings, startupCatRows, existingMatches] = await Promise.all([
            prisma_1.prisma.$queryRawUnsafe(`
        SELECT o.*, u.email as creatorEmail, u.firstName as creatorFirstName, u.lastName as creatorLastName,
               u.phone as creatorPhone, u.country as creatorCountry, u.kycStatus as creatorKycStatus
        FROM diw_venture_opportunities o
        LEFT JOIN diw_users u ON o.userId = u.id
        WHERE o.intent = 'OFFERING_CAPITAL'
          AND o.status NOT IN ('REJECTED', 'SUSPENDED', 'CLOSED', 'EXPIRED')
        ORDER BY o.createdAt DESC
      `),
            prisma_1.prisma.$queryRawUnsafe(`
        SELECT o.*, u.email as creatorEmail, u.firstName as creatorFirstName, u.lastName as creatorLastName,
               u.phone as creatorPhone, u.country as creatorCountry, u.kycStatus as creatorKycStatus
        FROM diw_venture_opportunities o
        LEFT JOIN diw_users u ON o.userId = u.id
        WHERE o.intent = 'SEEKING_CAPITAL'
          AND o.status NOT IN ('REJECTED', 'SUSPENDED', 'CLOSED', 'EXPIRED')
        ORDER BY o.createdAt DESC
      `),
            prisma_1.prisma.startupListing
                .findMany({
                where: { status: { notIn: ['REJECTED', 'SUSPENDED', 'CLOSED', 'DELETED'] } },
                include: {
                    fundSeeker: {
                        select: { id: true, email: true, firstName: true, lastName: true, phone: true, country: true, kycStatus: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            })
                .catch(() => []),
            prisma_1.prisma
                .$queryRawUnsafe(`SELECT id, categories FROM diw_startup_listings`)
                .catch(() => []),
            prisma_1.prisma.$queryRawUnsafe(`
        SELECT investorOpportunityId, startupListingId, startupOpportunityId, status
        FROM diw_venture_matches
        WHERE status NOT IN ('REJECTED', 'CLOSED')
      `),
        ]);
        const listingCatsById = new Map((startupCatRows || []).map((r) => [String(r.id), r.categories]));
        const reqCats = (0, startupCategories_1.parseCategoryList)(filters?.categories || (filters?.category && filters.category !== 'ALL' ? filters.category : undefined));
        const reqCatSet = new Set(reqCats.map((c) => c.toLowerCase()));
        const matchedPairs = new Set();
        for (const m of existingMatches || []) {
            if (m.investorOpportunityId && m.startupListingId) {
                matchedPairs.add(`IO:${m.investorOpportunityId}|SL:${m.startupListingId}`);
            }
            if (m.investorOpportunityId && m.startupOpportunityId) {
                matchedPairs.add(`IO:${m.investorOpportunityId}|SO:${m.startupOpportunityId}`);
            }
        }
        const suggestions = [];
        const q = (filters?.search || '').trim().toLowerCase();
        for (const inv of investorOpps || []) {
            if (filters?.investorOpportunityId && filters.investorOpportunityId !== 'ALL' && inv.id !== filters.investorOpportunityId) {
                continue;
            }
            if (filters?.dealType && filters.dealType !== 'ALL' && inv.dealType !== filters.dealType) {
                continue;
            }
            // 1. Pair with full StartupListing profiles
            for (const st of startupListings || []) {
                if (filters?.startupListingId && filters.startupListingId !== 'ALL' && st.id !== filters.startupListingId) {
                    continue;
                }
                if (st.fundSeekerUserId && st.fundSeekerUserId === inv.userId)
                    continue;
                if (matchedPairs.has(`IO:${inv.id}|SL:${st.id}`))
                    continue;
                const stDealType = String(st.instrument || '').toUpperCase() === 'DEBT'
                    ? 'DEBT_LOAN'
                    : String(st.instrument || '').toUpperCase() === 'REVENUE_SHARE'
                        ? 'HYBRID_OTHER'
                        : 'EQUITY_INVESTMENT';
                const invCategories = (0, startupCategories_1.parseCategoryList)(inv.categories, inv.industry);
                const stCategories = (0, startupCategories_1.parseCategoryList)(listingCatsById.get(String(st.id)), st.industry);
                if (reqCatSet.size > 0) {
                    const combined = [...invCategories, ...stCategories].map((c) => c.toLowerCase());
                    const hasCat = combined.some((c) => reqCatSet.has(c) || Array.from(reqCatSet).some((rc) => c.includes(rc) || rc.includes(c)));
                    if (!hasCat)
                        continue;
                }
                const { score, reasons, matchedCategories } = this.computeCompatibilityScore(inv, {
                    dealType: stDealType,
                    targetAmount: Number(st.fundingTarget || 0),
                    minAmount: Number(st.minInvestment || 0),
                    industry: st.industry || 'General',
                    categories: stCategories,
                    stage: st.stage || '',
                    country: st.country || '',
                    tenureMonths: st.lockInMonths || null,
                });
                if (q) {
                    const hay = `${inv.title} ${inv.creatorEmail} ${inv.industry} ${invCategories.join(' ')} ${st.companyName} ${st.industry} ${stCategories.join(' ')} ${st.country}`.toLowerCase();
                    if (!hay.includes(q))
                        continue;
                }
                suggestions.push({
                    suggestionKey: `IO:${inv.id}|SL:${st.id}`,
                    score,
                    reasons,
                    matchedCategories,
                    dealType: inv.dealType,
                    suggestedAmount: Math.min(Number(inv.maxAmount || inv.targetAmount || 0) || Number(st.fundingTarget || 0), Number(st.fundingTarget || 0)),
                    investor: {
                        opportunityId: inv.id,
                        opportunityCode: inv.opportunityCode,
                        userId: inv.userId,
                        title: inv.title,
                        name: `${inv.creatorFirstName || ''} ${inv.creatorLastName || ''}`.trim() || inv.creatorEmail || 'Investor',
                        email: inv.creatorEmail || inv.contactEmail || '',
                        phone: inv.creatorPhone || inv.contactPhone || '',
                        dealType: inv.dealType,
                        budget: Number(inv.targetAmount || 0),
                        minTicket: inv.minAmount ? Number(inv.minAmount) : null,
                        maxTicket: inv.maxAmount ? Number(inv.maxAmount) : null,
                        industry: inv.industry,
                        categories: invCategories,
                        stage: inv.stage,
                        country: inv.locationCountry || inv.creatorCountry || 'Global',
                        tenureMonths: inv.tenureMonths ? Number(inv.tenureMonths) : null,
                        kycStatus: inv.creatorKycStatus || 'NOT_STARTED',
                    },
                    startup: {
                        source: 'STARTUP_LISTING',
                        startupListingId: st.id,
                        startupOpportunityId: null,
                        code: st.slug,
                        userId: st.fundSeekerUserId || null,
                        companyName: st.companyName,
                        founderName: st.fundSeeker
                            ? `${st.fundSeeker.firstName || ''} ${st.fundSeeker.lastName || ''}`.trim() || st.fundSeeker.email
                            : 'Listed Venture',
                        founderEmail: st.fundSeeker?.email || '',
                        dealType: stDealType,
                        instrument: st.instrument,
                        fundingTarget: Number(st.fundingTarget || 0),
                        industry: st.industry,
                        categories: stCategories,
                        stage: st.stage,
                        country: st.country,
                        pitchDeckUrl: st.pitchDeckUrl || null,
                        dueDiligenceStatus: st.dueDiligenceStatus,
                    },
                });
            }
            // 2. Pair with SEEKING_CAPITAL startup/borrower posts
            for (const stOpp of startupOpps || []) {
                if (filters?.startupOpportunityId && filters.startupOpportunityId !== 'ALL' && stOpp.id !== filters.startupOpportunityId) {
                    continue;
                }
                if (stOpp.userId === inv.userId)
                    continue;
                if (matchedPairs.has(`IO:${inv.id}|SO:${stOpp.id}`))
                    continue;
                const invCategories = (0, startupCategories_1.parseCategoryList)(inv.categories, inv.industry);
                const stOppCategories = (0, startupCategories_1.parseCategoryList)(stOpp.categories, stOpp.industry);
                if (reqCatSet.size > 0) {
                    const combined = [...invCategories, ...stOppCategories].map((c) => c.toLowerCase());
                    const hasCat = combined.some((c) => reqCatSet.has(c) || Array.from(reqCatSet).some((rc) => c.includes(rc) || rc.includes(c)));
                    if (!hasCat)
                        continue;
                }
                const { score, reasons, matchedCategories } = this.computeCompatibilityScore(inv, {
                    dealType: stOpp.dealType,
                    targetAmount: Number(stOpp.targetAmount || 0),
                    minAmount: stOpp.minAmount ? Number(stOpp.minAmount) : null,
                    industry: stOpp.industry || 'General',
                    categories: stOppCategories,
                    stage: stOpp.stage || '',
                    country: stOpp.locationCountry || '',
                    tenureMonths: stOpp.tenureMonths ? Number(stOpp.tenureMonths) : null,
                });
                if (q) {
                    const hay = `${inv.title} ${inv.creatorEmail} ${inv.industry} ${invCategories.join(' ')} ${stOpp.title} ${stOpp.creatorEmail} ${stOpp.industry} ${stOppCategories.join(' ')}`.toLowerCase();
                    if (!hay.includes(q))
                        continue;
                }
                suggestions.push({
                    suggestionKey: `IO:${inv.id}|SO:${stOpp.id}`,
                    score,
                    reasons,
                    matchedCategories,
                    dealType: inv.dealType,
                    suggestedAmount: Math.min(Number(inv.maxAmount || inv.targetAmount || 0) || Number(stOpp.targetAmount || 0), Number(stOpp.targetAmount || 0)),
                    investor: {
                        opportunityId: inv.id,
                        opportunityCode: inv.opportunityCode,
                        userId: inv.userId,
                        title: inv.title,
                        name: `${inv.creatorFirstName || ''} ${inv.creatorLastName || ''}`.trim() || inv.creatorEmail || 'Investor',
                        email: inv.creatorEmail || inv.contactEmail || '',
                        phone: inv.creatorPhone || inv.contactPhone || '',
                        dealType: inv.dealType,
                        budget: Number(inv.targetAmount || 0),
                        minTicket: inv.minAmount ? Number(inv.minAmount) : null,
                        maxTicket: inv.maxAmount ? Number(inv.maxAmount) : null,
                        industry: inv.industry,
                        categories: invCategories,
                        stage: inv.stage,
                        country: inv.locationCountry || inv.creatorCountry || 'Global',
                        tenureMonths: inv.tenureMonths ? Number(inv.tenureMonths) : null,
                        kycStatus: inv.creatorKycStatus || 'NOT_STARTED',
                    },
                    startup: {
                        source: 'SEEKING_OPPORTUNITY',
                        startupListingId: null,
                        startupOpportunityId: stOpp.id,
                        code: stOpp.opportunityCode,
                        userId: stOpp.userId,
                        companyName: stOpp.title,
                        founderName: `${stOpp.creatorFirstName || ''} ${stOpp.creatorLastName || ''}`.trim() ||
                            stOpp.creatorEmail ||
                            'Startup Applicant',
                        founderEmail: stOpp.creatorEmail || stOpp.contactEmail || '',
                        dealType: stOpp.dealType,
                        instrument: stOpp.dealType === 'DEBT_LOAN' ? 'DEBT' : 'EQUITY',
                        fundingTarget: Number(stOpp.targetAmount || 0),
                        industry: stOpp.industry,
                        categories: stOppCategories,
                        stage: stOpp.stage || 'Seed',
                        country: stOpp.locationCountry || stOpp.creatorCountry || 'Global',
                        pitchDeckUrl: stOpp.documentUrl || null,
                        externalUrl: stOpp.externalUrl || null,
                        dueDiligenceStatus: stOpp.status,
                    },
                });
            }
        }
        suggestions.sort((a, b) => b.score - a.score);
        const total = suggestions.length;
        const rawLimit = Number(filters?.limit);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 20;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const rawPage = Number(filters?.page);
        const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(Math.floor(rawPage), totalPages) : 1;
        const offset = (page - 1) * limit;
        return {
            suggestions: suggestions.slice(offset, offset + limit),
            total,
            page,
            limit,
            totalPages,
            investorProfiles: (investorOpps || []).map((inv) => ({
                id: inv.id,
                opportunityCode: inv.opportunityCode,
                userId: inv.userId,
                title: inv.title,
                name: `${inv.creatorFirstName || ''} ${inv.creatorLastName || ''}`.trim() || inv.creatorEmail || 'Investor',
                email: inv.creatorEmail || inv.contactEmail || '',
                dealType: inv.dealType,
                targetAmount: Number(inv.targetAmount || 0),
                industry: inv.industry,
                categories: (0, startupCategories_1.parseCategoryList)(inv.categories, inv.industry),
                stage: inv.stage,
                country: inv.locationCountry || 'Global',
                status: inv.status,
            })),
            startupProfiles: [
                ...(startupListings || []).map((st) => ({
                    source: 'STARTUP_LISTING',
                    id: st.id,
                    code: st.slug,
                    userId: st.fundSeekerUserId || null,
                    companyName: st.companyName,
                    email: st.fundSeeker?.email || '',
                    dealType: String(st.instrument || '').toUpperCase() === 'DEBT' ? 'DEBT_LOAN' : 'EQUITY_INVESTMENT',
                    fundingTarget: Number(st.fundingTarget || 0),
                    industry: st.industry,
                    categories: (0, startupCategories_1.parseCategoryList)(listingCatsById.get(String(st.id)), st.industry),
                    stage: st.stage,
                    country: st.country,
                    status: st.status,
                })),
                ...(startupOpps || []).map((stOpp) => ({
                    source: 'SEEKING_OPPORTUNITY',
                    id: stOpp.id,
                    code: stOpp.opportunityCode,
                    userId: stOpp.userId,
                    companyName: stOpp.title,
                    email: stOpp.creatorEmail || stOpp.contactEmail || '',
                    dealType: stOpp.dealType,
                    fundingTarget: Number(stOpp.targetAmount || 0),
                    industry: stOpp.industry,
                    categories: (0, startupCategories_1.parseCategoryList)(stOpp.categories, stOpp.industry),
                    stage: stOpp.stage,
                    country: stOpp.locationCountry || 'Global',
                    status: stOpp.status,
                })),
            ],
        };
    }
    /**
     * ADMIN: Create a new Mediated Match pairing an Investor/Lender with a Startup
     */
    async adminCreateMatch(adminId, input) {
        await this.ensureSchema();
        if (!input.investorOpportunityId && !input.investorUserId) {
            throw new Error('An Investor/Lender profile or user is required to create a match.');
        }
        if (!input.startupListingId && !input.startupOpportunityId) {
            throw new Error('A Startup profile or funding application is required to create a match.');
        }
        // Resolve investor opportunity & user
        let invOpp = null;
        if (input.investorOpportunityId) {
            const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_opportunities WHERE id = ? LIMIT 1`, input.investorOpportunityId));
            if (!rows.length)
                throw new Error('Selected Investor/Lender requirement not found.');
            invOpp = rows[0];
        }
        const investorUserId = input.investorUserId || invOpp?.userId;
        if (!investorUserId)
            throw new Error('Could not resolve Investor/Lender user account.');
        // Resolve startup listing or startup opportunity
        let stListing = null;
        let stOpp = null;
        if (input.startupListingId) {
            stListing = await prisma_1.prisma.startupListing.findUnique({ where: { id: input.startupListingId } });
            if (!stListing)
                throw new Error('Selected Startup profile not found.');
        }
        if (input.startupOpportunityId) {
            const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_opportunities WHERE id = ? LIMIT 1`, input.startupOpportunityId));
            if (!rows.length)
                throw new Error('Selected Startup funding post not found.');
            stOpp = rows[0];
        }
        const startupUserId = input.startupUserId || stListing?.fundSeekerUserId || stOpp?.userId || null;
        if (startupUserId && startupUserId === investorUserId) {
            throw new Error('Investor/Lender and Startup cannot belong to the exact same user account.');
        }
        // Duplicate active match check
        const dupCheck = (await prisma_1.prisma.$queryRawUnsafe(`SELECT id, matchCode FROM diw_venture_matches
       WHERE investorUserId = ?
         AND ((? IS NOT NULL AND startupListingId = ?) OR (? IS NOT NULL AND startupOpportunityId = ?))
         AND status NOT IN ('REJECTED', 'CLOSED')
       LIMIT 1`, investorUserId, input.startupListingId || null, input.startupListingId || null, input.startupOpportunityId || null, input.startupOpportunityId || null));
        if (dupCheck.length > 0) {
            throw new Error(`An active match (${dupCheck[0].matchCode}) already exists between this Investor/Lender and Startup.`);
        }
        const dealType = (input.dealType ||
            invOpp?.dealType ||
            stOpp?.dealType ||
            (stListing?.instrument === 'DEBT' ? 'DEBT_LOAN' : 'EQUITY_INVESTMENT')).toUpperCase();
        let stListingCategories = [];
        if (stListing?.id) {
            const catRows = (await prisma_1.prisma
                .$queryRawUnsafe(`SELECT categories FROM diw_startup_listings WHERE id = ? LIMIT 1`, stListing.id)
                .catch(() => []));
            stListingCategories = (0, startupCategories_1.parseCategoryList)(catRows?.[0]?.categories, stListing.industry);
        }
        const { score, reasons } = invOpp
            ? this.computeCompatibilityScore(invOpp, {
                dealType,
                targetAmount: Number(stListing?.fundingTarget || stOpp?.targetAmount || 0),
                minAmount: Number(stListing?.minInvestment || stOpp?.minAmount || 0),
                industry: stListing?.industry || stOpp?.industry || 'General',
                categories: stListing
                    ? stListingCategories
                    : (0, startupCategories_1.parseCategoryList)(stOpp?.categories, stOpp?.industry),
                stage: stListing?.stage || stOpp?.stage || '',
                country: stListing?.country || stOpp?.locationCountry || '',
                tenureMonths: stListing?.lockInMonths || stOpp?.tenureMonths || null,
            })
            : { score: 75, reasons: ['Admin Curated Direct Mediation'] };
        const parsedAmt = input.proposedAmount
            ? Number(input.proposedAmount)
            : Number(stListing?.fundingTarget || stOpp?.targetAmount || invOpp?.targetAmount || 0);
        const meetingDate = input.meetingScheduledAt ? new Date(input.meetingScheduledAt) : null;
        const hasValidMeeting = Boolean(meetingDate && !isNaN(meetingDate.getTime()));
        const initialStatus = hasValidMeeting
            ? 'MEETING_SCHEDULED'
            : input.notifyPartiesNow
                ? 'CONTACTED'
                : 'PENDING';
        const matchId = `mch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const matchCode = `MCH-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
        const nowIso = new Date().toISOString();
        const initialTimeline = [
            {
                at: nowIso,
                actor: 'ADMIN',
                action: 'MATCH_CREATED',
                detail: `Created mediated match ${matchCode} (Score: ${score}%, Status: ${initialStatus}).`,
            },
        ];
        await prisma_1.prisma.$executeRawUnsafe(`INSERT INTO diw_venture_matches (
        id, matchCode, initiatorDirection, investorOpportunityId, investorUserId,
        startupListingId, startupOpportunityId, startupUserId, dealType,
        proposedAmount, currency, matchScore, matchReasons, status,
        internalNotes, sharedSummary, meetingScheduledAt, meetingMode,
        meetingLink, meetingAgenda, activityLog, createdByAdminId
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, matchId, matchCode, input.initiatorDirection || 'ADMIN_CURATED', input.investorOpportunityId || null, investorUserId, input.startupListingId || null, input.startupOpportunityId || null, startupUserId, dealType, Number.isFinite(parsedAmt) && parsedAmt > 0 ? parsedAmt.toFixed(2) : null, (input.currency || invOpp?.currency || stOpp?.currency || 'USD').toUpperCase(), score, JSON.stringify(reasons), initialStatus, input.internalNotes?.trim() || null, input.sharedSummary?.trim() || null, hasValidMeeting ? meetingDate : null, input.meetingMode?.trim() || (hasValidMeeting ? 'VIDEO_CALL' : null), input.meetingLink?.trim() || null, input.meetingAgenda?.trim() || null, JSON.stringify(initialTimeline), adminId);
        if (adminId && adminId !== 'admin') {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminId,
                    action: 'DEALFLOW_MATCH_CREATED',
                    entity: 'VentureMatch',
                    entityId: matchId,
                    details: `Created mediated match ${matchCode} (${dealType}, Score ${score}%) pairing investor ${investorUserId} with startup ${stListing?.companyName || stOpp?.title || 'profile'}.`,
                },
            })
                .catch(() => { });
        }
        if (input.notifyPartiesNow || hasValidMeeting) {
            await this.adminContactMatchParties(matchId, adminId, {
                recipients: 'BOTH',
                subject: hasValidMeeting
                    ? `Avora Mediation: Meeting Scheduled (${matchCode})`
                    : `Avora Mediation: Qualified Match Identified (${matchCode})`,
                message: input.sharedSummary?.trim() ||
                    'Avora Bank Venture & Lending Mediation Desk has identified a strong match for your funding profile and would like to facilitate an introduction.',
                includeMeetingDetails: hasValidMeeting,
            }).catch(() => { });
        }
        return this.getMatchById(matchId, true);
    }
    /**
     * ADMIN: List all mediated matches with full hydrated Investor/Lender + Startup profiles & server-side pagination
     */
    async adminListMatches(filters) {
        await this.ensureSchema();
        const conditions = [];
        const values = [];
        if (filters?.status && filters.status !== 'ALL') {
            conditions.push('m.status = ?');
            values.push(String(filters.status).toUpperCase());
        }
        if (filters?.dealType && filters.dealType !== 'ALL') {
            conditions.push('m.dealType = ?');
            values.push(String(filters.dealType).toUpperCase());
        }
        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT m.* FROM diw_venture_matches m ${whereClause} ORDER BY m.updatedAt DESC`, ...values));
        const hydrated = await this.hydrateMatches(rows, true);
        const q = (filters?.search || '').trim().toLowerCase();
        const reqCats = (0, startupCategories_1.parseCategoryList)(filters?.categories || (filters?.category && filters.category !== 'ALL' ? filters.category : undefined));
        const reqCatSet = new Set(reqCats.map((c) => c.toLowerCase()));
        let filtered = hydrated;
        if (reqCatSet.size > 0) {
            filtered = filtered.filter((m) => {
                const cats = [...(m.investor?.categories || []), ...(m.startup?.categories || [])].map((c) => c.toLowerCase());
                return cats.some((c) => reqCatSet.has(c) || Array.from(reqCatSet).some((rc) => c.includes(rc) || rc.includes(c)));
            });
        }
        if (q) {
            filtered = filtered.filter((m) => {
                const hay = `${m.matchCode} ${m.status} ${m.dealType} ${m.investor?.name || ''} ${m.investor?.email || ''} ${m.investor?.opportunityTitle || ''} ${(m.investor?.categories || []).join(' ')} ${m.startup?.companyName || ''} ${m.startup?.founderEmail || ''} ${m.startup?.industry || ''} ${(m.startup?.categories || []).join(' ')} ${m.internalNotes || ''}`.toLowerCase();
                return hay.includes(q);
            });
        }
        const total = filtered.length;
        const rawLimit = Number(filters?.limit);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 20;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const rawPage = Number(filters?.page);
        const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(Math.floor(rawPage), totalPages) : 1;
        const offset = (page - 1) * limit;
        const pagedMatches = filtered.slice(offset, offset + limit);
        // Summary status counts across ALL matches
        const allStatusRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT status, COUNT(*) as cnt FROM diw_venture_matches GROUP BY status`));
        const counts = {
            TOTAL: 0,
            PENDING: 0,
            CONTACTED: 0,
            MEETING_SCHEDULED: 0,
            IN_DISCUSSION: 0,
            COMPLETED: 0,
            SUCCESSFUL: 0,
            REJECTED: 0,
            CLOSED: 0,
        };
        for (const r of allStatusRows || []) {
            const st = String(r.status || '').toUpperCase();
            const c = Number(r.cnt || 0);
            counts.TOTAL += c;
            if (st in counts)
                counts[st] = c;
        }
        return { matches: pagedMatches, counts, total, page, limit, totalPages };
    }
    /**
     * User: View my mediated matches & scheduled meetings (Investor/Lender OR Startup Founder)
     */
    async getMyMatches(userId) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_matches
       WHERE investorUserId = ? OR startupUserId = ?
       ORDER BY updatedAt DESC
       LIMIT 100`, userId, userId));
        const hydrated = await this.hydrateMatches(rows, false);
        return hydrated.map((m) => ({
            ...m,
            myRole: m.investorUserId === userId ? 'INVESTOR_LENDER' : 'STARTUP_FOUNDER',
        }));
    }
    async getMatchById(matchId, isAdmin = true) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_matches WHERE id = ? OR matchCode = ? LIMIT 1`, matchId, matchId));
        if (!rows.length)
            throw new Error('Mediated match not found.');
        const hydrated = await this.hydrateMatches(rows, isAdmin);
        return hydrated[0];
    }
    /**
     * ADMIN: Update match status, internal notes, shared summary, or meeting schedule/outcome
     */
    async adminUpdateMatch(matchId, adminId, input) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_matches WHERE id = ? OR matchCode = ? LIMIT 1`, matchId, matchId));
        if (!rows.length)
            throw new Error('Mediated match not found.');
        const existing = rows[0];
        let nextStatus = String(existing.status || 'PENDING').toUpperCase();
        if (input.status) {
            const cand = String(input.status).toUpperCase();
            if (!exports.MATCH_LIFECYCLE_STATUSES.includes(cand)) {
                throw new Error(`Invalid match status: ${input.status}. Allowed: ${exports.MATCH_LIFECYCLE_STATUSES.join(', ')}`);
            }
            nextStatus = cand;
        }
        let nextMeetingAt = existing.meetingScheduledAt ? new Date(existing.meetingScheduledAt) : null;
        if (input.meetingScheduledAt !== undefined) {
            if (!input.meetingScheduledAt) {
                nextMeetingAt = null;
            }
            else {
                const d = new Date(input.meetingScheduledAt);
                if (isNaN(d.getTime()))
                    throw new Error('Invalid meetingScheduledAt date/time.');
                nextMeetingAt = d;
                if (!input.status && (nextStatus === 'PENDING' || nextStatus === 'CONTACTED')) {
                    nextStatus = 'MEETING_SCHEDULED';
                }
            }
        }
        const nextAmount = input.proposedAmount !== undefined
            ? input.proposedAmount === null || String(input.proposedAmount) === ''
                ? null
                : Number(input.proposedAmount).toFixed(2)
            : existing.proposedAmount;
        let timeline = [];
        try {
            timeline = existing.activityLog ? JSON.parse(existing.activityLog) : [];
            if (!Array.isArray(timeline))
                timeline = [];
        }
        catch {
            timeline = [];
        }
        const changes = [];
        if (nextStatus !== existing.status)
            changes.push(`Status: ${existing.status} → ${nextStatus}`);
        if (input.meetingScheduledAt !== undefined && nextMeetingAt) {
            changes.push(`Meeting scheduled for ${nextMeetingAt.toUTCString()} (${input.meetingMode || existing.meetingMode || 'VIDEO_CALL'})`);
        }
        if (input.meetingNotes !== undefined && input.meetingNotes !== existing.meetingNotes) {
            changes.push('Updated post-meeting notes/outcome');
        }
        if (input.internalNotes !== undefined && input.internalNotes !== existing.internalNotes) {
            changes.push('Updated internal mediation notes');
        }
        if (changes.length > 0) {
            timeline.push({
                at: new Date().toISOString(),
                actor: 'ADMIN',
                action: nextStatus !== existing.status ? `STATUS_${nextStatus}` : 'MATCH_UPDATED',
                detail: changes.join(' • '),
            });
        }
        await prisma_1.prisma.$executeRawUnsafe(`UPDATE diw_venture_matches
       SET status = ?,
           internalNotes = ?,
           sharedSummary = ?,
           proposedAmount = ?,
           meetingScheduledAt = ?,
           meetingMode = ?,
           meetingLink = ?,
           meetingAgenda = ?,
           meetingNotes = ?,
           activityLog = ?
       WHERE id = ?`, nextStatus, input.internalNotes !== undefined ? input.internalNotes : existing.internalNotes, input.sharedSummary !== undefined ? input.sharedSummary : existing.sharedSummary, nextAmount, nextMeetingAt, input.meetingMode !== undefined ? input.meetingMode : existing.meetingMode, input.meetingLink !== undefined ? input.meetingLink : existing.meetingLink, input.meetingAgenda !== undefined ? input.meetingAgenda : existing.meetingAgenda, input.meetingNotes !== undefined ? input.meetingNotes : existing.meetingNotes, JSON.stringify(timeline), existing.id);
        if (adminId && adminId !== 'admin') {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminId,
                    action: `DEALFLOW_MATCH_${nextStatus}`,
                    entity: 'VentureMatch',
                    entityId: existing.id,
                    details: `Updated mediated match ${existing.matchCode}: ${changes.join('; ') || 'details saved'}`,
                },
            })
                .catch(() => { });
        }
        if (input.notifyParties) {
            await this.adminContactMatchParties(existing.id, adminId, {
                recipients: 'BOTH',
                subject: nextStatus === 'MEETING_SCHEDULED'
                    ? `Avora Mediation Meeting Scheduled — ${existing.matchCode}`
                    : `Avora Mediation Update (${nextStatus}) — ${existing.matchCode}`,
                message: input.sharedSummary ||
                    existing.sharedSummary ||
                    `Your mediated match ${existing.matchCode} status has been updated to ${nextStatus}.`,
                includeMeetingDetails: Boolean(nextMeetingAt),
            }).catch(() => { });
        }
        return this.getMatchById(existing.id, true);
    }
    /**
     * ADMIN: Contact & notify Investor/Lender and/or Startup via Email + In-App Notification
     */
    async adminContactMatchParties(matchId, adminId, input) {
        await this.ensureSchema();
        const match = await this.getMatchById(matchId, true);
        const cleanMsg = String(input.message || '').trim();
        if (!cleanMsg) {
            throw new Error('Outreach message is required.');
        }
        const recipients = (input.recipients || 'BOTH').toUpperCase();
        const subject = (input.subject || '').trim() || `Avora Venture & Lending Mediation Update (${match.matchCode})`;
        const meetingHtml = input.includeMeetingDetails && match.meetingScheduledAt
            ? `<div style="margin:12px 0;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">
             <p style="margin:0 0 6px 0;"><strong>Facilitated Meeting Details:</strong></p>
             <p style="margin:0;">Date &amp; Time: <strong>${new Date(match.meetingScheduledAt).toUTCString()}</strong></p>
             <p style="margin:0;">Mode: <strong>${match.meetingMode || 'VIDEO_CALL'}</strong></p>
             ${match.meetingLink ? `<p style="margin:0;">Meeting Link / Location: <a href="${match.meetingLink}">${match.meetingLink}</a></p>` : ''}
             ${match.meetingAgenda ? `<p style="margin:4px 0 0 0;">Agenda: ${match.meetingAgenda}</p>` : ''}
           </div>`
            : '';
        const notified = [];
        const now = new Date();
        if ((recipients === 'BOTH' || recipients === 'INVESTOR') && match.investor?.email) {
            notification_provider_1.notificationService
                .sendEmail({
                to: match.investor.email,
                subject,
                html: `
            <div style="font-family:sans-serif;color:#1e293b;">
              <h3>${subject}</h3>
              <p>Hello ${match.investor.name || 'Investor / Lender'},</p>
              <p><strong>Match Reference:</strong> ${match.matchCode} (${match.startup?.companyName || 'Matched Startup'})</p>
              <p>${cleanMsg.replace(/\n/g, '<br/>')}</p>
              ${meetingHtml}
              <p>Log in to Avora Bank → Investments → Venture &amp; Lending Dealflow → <strong>My Dealflow Activity</strong> to view your match and meeting details.</p>
            </div>
          `,
            })
                .catch(() => { });
            if (match.investorUserId) {
                await prisma_1.prisma.userNotification
                    .create({
                    data: {
                        userId: match.investorUserId,
                        category: 'ACCOUNT',
                        type: 'DEALFLOW_MATCH_OUTREACH',
                        severity: input.includeMeetingDetails ? 'SUCCESS' : 'INFO',
                        title: subject.slice(0, 180),
                        message: `${cleanMsg}${input.includeMeetingDetails && match.meetingScheduledAt ? ` | Meeting: ${new Date(match.meetingScheduledAt).toUTCString()}` : ''}`,
                        referenceCode: match.matchCode,
                        amount: match.proposedAmount ? String(match.proposedAmount) : null,
                        currency: match.currency || 'USD',
                        status: match.status,
                        actionUrl: '/investments?tab=dealflow',
                        actionLabel: 'View Match',
                    },
                })
                    .catch(() => { });
            }
            notified.push(`Investor (${match.investor.email})`);
        }
        if ((recipients === 'BOTH' || recipients === 'STARTUP') && (match.startup?.founderEmail || match.startupUserId)) {
            if (match.startup?.founderEmail) {
                notification_provider_1.notificationService
                    .sendEmail({
                    to: match.startup.founderEmail,
                    subject,
                    html: `
              <div style="font-family:sans-serif;color:#1e293b;">
                <h3>${subject}</h3>
                <p>Hello ${match.startup.founderName || 'Founder'},</p>
                <p><strong>Match Reference:</strong> ${match.matchCode} (${match.investor?.opportunityTitle || 'Matched Investor / Lender'})</p>
                <p>${cleanMsg.replace(/\n/g, '<br/>')}</p>
                ${meetingHtml}
                <p>Log in to Avora Bank → Investments → Venture &amp; Lending Dealflow → <strong>My Dealflow Activity</strong> to view your match and meeting details.</p>
              </div>
            `,
                })
                    .catch(() => { });
            }
            if (match.startupUserId) {
                await prisma_1.prisma.userNotification
                    .create({
                    data: {
                        userId: match.startupUserId,
                        category: 'ACCOUNT',
                        type: 'DEALFLOW_MATCH_OUTREACH',
                        severity: input.includeMeetingDetails ? 'SUCCESS' : 'INFO',
                        title: subject.slice(0, 180),
                        message: `${cleanMsg}${input.includeMeetingDetails && match.meetingScheduledAt ? ` | Meeting: ${new Date(match.meetingScheduledAt).toUTCString()}` : ''}`,
                        referenceCode: match.matchCode,
                        amount: match.proposedAmount ? String(match.proposedAmount) : null,
                        currency: match.currency || 'USD',
                        status: match.status,
                        actionUrl: '/investments?tab=dealflow',
                        actionLabel: 'View Match',
                    },
                })
                    .catch(() => { });
            }
            notified.push(`Startup (${match.startup?.founderEmail || match.startup?.companyName})`);
        }
        // Update contacted timestamps, status (PENDING -> CONTACTED), and activity log
        const nextStatus = match.status === 'PENDING'
            ? input.includeMeetingDetails && match.meetingScheduledAt
                ? 'MEETING_SCHEDULED'
                : 'CONTACTED'
            : match.status;
        const timeline = Array.isArray(match.activityLog) ? [...match.activityLog] : [];
        timeline.push({
            at: now.toISOString(),
            actor: 'ADMIN',
            action: 'PARTIES_CONTACTED',
            detail: `Contacted ${notified.join(' & ') || recipients}: "${cleanMsg.slice(0, 140)}"`,
        });
        await prisma_1.prisma.$executeRawUnsafe(`UPDATE diw_venture_matches
       SET status = ?,
           contactedInvestorAt = ?,
           contactedStartupAt = ?,
           activityLog = ?
       WHERE id = ?`, nextStatus, recipients === 'BOTH' || recipients === 'INVESTOR' ? now : match.contactedInvestorAt || null, recipients === 'BOTH' || recipients === 'STARTUP' ? now : match.contactedStartupAt || null, JSON.stringify(timeline), match.id);
        if (adminId && adminId !== 'admin') {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminId,
                    action: 'DEALFLOW_MATCH_CONTACTED',
                    entity: 'VentureMatch',
                    entityId: match.id,
                    details: `Contacted ${notified.join(' & ')} for match ${match.matchCode}. Subject: ${subject}`,
                },
            })
                .catch(() => { });
        }
        const updated = await this.getMatchById(match.id, true);
        return {
            success: true,
            notified,
            data: updated,
            message: `Notification & email dispatched to ${notified.join(' & ') || recipients}.`,
        };
    }
    async hydrateMatches(rows, isAdmin) {
        if (!rows || rows.length === 0)
            return [];
        const userIds = Array.from(new Set(rows.flatMap((r) => [r.investorUserId, r.startupUserId]).filter(Boolean).map(String)));
        const oppIds = Array.from(new Set(rows.flatMap((r) => [r.investorOpportunityId, r.startupOpportunityId]).filter(Boolean).map(String)));
        const listingIds = Array.from(new Set(rows.map((r) => r.startupListingId).filter(Boolean).map(String)));
        const [users, opps, listings, listingCatRows] = await Promise.all([
            userIds.length
                ? prisma_1.prisma.user
                    .findMany({
                    where: { id: { in: userIds } },
                    select: { id: true, email: true, firstName: true, lastName: true, phone: true, country: true, kycStatus: true },
                })
                    .catch(() => [])
                : [],
            oppIds.length
                ? prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_venture_opportunities WHERE id IN (${oppIds.map(() => '?').join(',')})`, ...oppIds).catch(() => [])
                : [],
            listingIds.length
                ? prisma_1.prisma.startupListing
                    .findMany({
                    where: { id: { in: listingIds } },
                })
                    .catch(() => [])
                : [],
            listingIds.length
                ? prisma_1.prisma.$queryRawUnsafe(`SELECT id, categories FROM diw_startup_listings WHERE id IN (${listingIds.map(() => '?').join(',')})`, ...listingIds).catch(() => [])
                : [],
        ]);
        const userMap = new Map(users.map((u) => [u.id, u]));
        const oppMap = new Map((opps || []).map((o) => [o.id, o]));
        const listingMap = new Map((listings || []).map((l) => [l.id, l]));
        const listingCatMap = new Map((listingCatRows || []).map((r) => [String(r.id), r.categories]));
        return rows.map((r) => {
            const invUser = userMap.get(r.investorUserId);
            const stUser = r.startupUserId ? userMap.get(r.startupUserId) : null;
            const invOpp = r.investorOpportunityId ? oppMap.get(r.investorOpportunityId) : null;
            const stOpp = r.startupOpportunityId ? oppMap.get(r.startupOpportunityId) : null;
            const stListing = r.startupListingId ? listingMap.get(r.startupListingId) : null;
            let parsedReasons = [];
            try {
                parsedReasons = r.matchReasons ? JSON.parse(r.matchReasons) : [];
            }
            catch { }
            let parsedTimeline = [];
            try {
                parsedTimeline = r.activityLog ? JSON.parse(r.activityLog) : [];
            }
            catch { }
            let startupDocs = [];
            if (stListing?.supportingDocuments) {
                try {
                    const parsed = JSON.parse(stListing.supportingDocuments);
                    if (Array.isArray(parsed))
                        startupDocs = parsed;
                }
                catch { }
            }
            if (stListing?.pitchDeckUrl) {
                startupDocs.unshift({ title: 'Pitch Deck / Investor Presentation', url: stListing.pitchDeckUrl });
            }
            if (stOpp?.documentUrl) {
                startupDocs.push({ title: 'Startup Supporting Document', url: stOpp.documentUrl });
            }
            return {
                id: r.id,
                matchCode: r.matchCode,
                initiatorDirection: r.initiatorDirection,
                investorOpportunityId: r.investorOpportunityId || null,
                investorUserId: r.investorUserId,
                startupListingId: r.startupListingId || null,
                startupOpportunityId: r.startupOpportunityId || null,
                startupUserId: r.startupUserId || null,
                dealType: r.dealType,
                proposedAmount: r.proposedAmount ? Number(r.proposedAmount) : null,
                currency: r.currency || 'USD',
                matchScore: Number(r.matchScore || 0),
                matchReasons: parsedReasons,
                status: r.status,
                internalNotes: isAdmin ? r.internalNotes || null : null,
                sharedSummary: r.sharedSummary || null,
                contactedInvestorAt: r.contactedInvestorAt || null,
                contactedStartupAt: r.contactedStartupAt || null,
                meetingScheduledAt: r.meetingScheduledAt || null,
                meetingMode: r.meetingMode || null,
                meetingLink: r.meetingLink || null,
                meetingAgenda: r.meetingAgenda || null,
                meetingNotes: isAdmin ? r.meetingNotes || null : r.meetingNotes || null,
                activityLog: isAdmin ? parsedTimeline : parsedTimeline.filter((e) => e.action !== 'MATCH_UPDATED'),
                createdAt: r.createdAt,
                updatedAt: r.updatedAt,
                investor: {
                    userId: r.investorUserId,
                    name: invUser
                        ? `${invUser.firstName || ''} ${invUser.lastName || ''}`.trim() || invUser.email
                        : 'Investor / Lender',
                    email: isAdmin ? invUser?.email || invOpp?.contactEmail || '' : 'Mediated via Avora Desk',
                    phone: isAdmin ? invUser?.phone || invOpp?.contactPhone || '' : null,
                    country: invOpp?.locationCountry || invUser?.country || 'Global',
                    kycStatus: invUser?.kycStatus || 'NOT_STARTED',
                    opportunityCode: invOpp?.opportunityCode || null,
                    opportunityTitle: invOpp?.title || 'Direct Capital Mandate',
                    budget: invOpp ? Number(invOpp.targetAmount || 0) : r.proposedAmount ? Number(r.proposedAmount) : null,
                    minTicket: invOpp?.minAmount ? Number(invOpp.minAmount) : null,
                    maxTicket: invOpp?.maxAmount ? Number(invOpp.maxAmount) : null,
                    industry: invOpp?.industry || null,
                    categories: (0, startupCategories_1.parseCategoryList)(invOpp?.categories, invOpp?.industry),
                    stage: invOpp?.stage || null,
                    tenureMonths: invOpp?.tenureMonths ? Number(invOpp.tenureMonths) : null,
                    preferredTerms: invOpp?.preferredTerms || null,
                },
                startup: {
                    source: stListing ? 'STARTUP_LISTING' : 'SEEKING_OPPORTUNITY',
                    userId: r.startupUserId || null,
                    code: stListing?.slug || stOpp?.opportunityCode || null,
                    companyName: stListing?.companyName || stOpp?.title || 'Startup Venture',
                    founderName: stUser
                        ? `${stUser.firstName || ''} ${stUser.lastName || ''}`.trim() || stUser.email
                        : 'Startup Founder',
                    founderEmail: isAdmin ? stUser?.email || stOpp?.contactEmail || '' : 'Mediated via Avora Desk',
                    founderPhone: isAdmin ? stUser?.phone || stOpp?.contactPhone || '' : null,
                    industry: stListing?.industry || stOpp?.industry || 'General',
                    categories: stListing
                        ? (0, startupCategories_1.parseCategoryList)(listingCatMap.get(String(stListing.id)), stListing.industry)
                        : (0, startupCategories_1.parseCategoryList)(stOpp?.categories, stOpp?.industry),
                    stage: stListing?.stage || stOpp?.stage || null,
                    country: stListing?.country || stOpp?.locationCountry || 'Global',
                    fundingTarget: Number(stListing?.fundingTarget || stOpp?.targetAmount || 0),
                    instrument: stListing?.instrument || (stOpp?.dealType === 'DEBT_LOAN' ? 'DEBT' : 'EQUITY'),
                    dueDiligenceStatus: stListing?.dueDiligenceStatus || stOpp?.status || 'UNDER_REVIEW',
                    documents: startupDocs,
                    externalUrl: stOpp?.externalUrl || null,
                },
            };
        });
    }
}
exports.VentureMatchmakingService = VentureMatchmakingService;
exports.ventureMatchmakingService = new VentureMatchmakingService();
