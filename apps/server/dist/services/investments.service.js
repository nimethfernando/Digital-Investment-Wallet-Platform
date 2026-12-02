"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.investmentsService = exports.InvestmentsService = void 0;
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../lib/prisma");
const ledger_service_1 = require("./ledger.service");
const client_1 = require("@prisma/client");
const notification_provider_1 = require("../adapters/notification/notification.provider");
const startupCategories_1 = require("../constants/startupCategories");
const adminActivityStream_service_1 = require("./adminActivityStream.service");
decimal_js_1.default.set({ precision: 28, rounding: decimal_js_1.default.ROUND_HALF_UP });
class InvestmentsService {
    schemaEnsured = false;
    /**
     * Idempotently ensure crowdfunding management, lock-in, supporting documents,
     * and provider fund tracking columns exist in MySQL without blocking boot.
     */
    async ensureVentureSchema() {
        if (this.schemaEnsured)
            return;
        try {
            const checks = [
                ['diw_startup_listings', 'startDate', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `startDate` DATETIME(3) NULL'],
                ['diw_startup_listings', 'lockInMonths', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `lockInMonths` INT NOT NULL DEFAULT 12'],
                ['diw_startup_listings', 'maturityDate', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `maturityDate` DATETIME(3) NULL'],
                ['diw_startup_listings', 'expectedReturnPct', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `expectedReturnPct` DECIMAL(8,2) NOT NULL DEFAULT 0.00'],
                ['diw_startup_listings', 'performancePct', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `performancePct` DECIMAL(8,2) NOT NULL DEFAULT 0.00'],
                ['diw_startup_listings', 'termsAndNotes', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `termsAndNotes` TEXT NULL'],
                ['diw_startup_listings', 'supportingDocuments', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `supportingDocuments` TEXT NULL'],
                ['diw_startup_listings', 'registrationDetails', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `registrationDetails` TEXT NULL'],
                ['diw_startup_listings', 'officialLinks', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `officialLinks` TEXT NULL'],
                ['diw_startup_listings', 'contactInfo', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `contactInfo` TEXT NULL'],
                ['diw_startup_listings', 'riskFactors', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `riskFactors` TEXT NULL'],
                ['diw_startup_listings', 'providerName', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerName` VARCHAR(150) NULL'],
                ['diw_startup_listings', 'providerInvestedAmount', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerInvestedAmount` DECIMAL(20,2) NOT NULL DEFAULT 0.00'],
                ['diw_startup_listings', 'providerTransferredAt', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerTransferredAt` DATETIME(3) NULL'],
                ['diw_startup_listings', 'providerExpectedReturnAmount', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerExpectedReturnAmount` DECIMAL(20,2) NOT NULL DEFAULT 0.00'],
                ['diw_startup_listings', 'providerExpectedReturnDate', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerExpectedReturnDate` DATETIME(3) NULL'],
                ['diw_startup_listings', 'providerActualReceivedAmount', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerActualReceivedAmount` DECIMAL(20,2) NOT NULL DEFAULT 0.00'],
                ['diw_startup_listings', 'providerReceivedAt', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerReceivedAt` DATETIME(3) NULL'],
                ['diw_startup_listings', 'providerNotes', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `providerNotes` TEXT NULL'],
                ['diw_startup_listings', 'visibility', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `visibility` VARCHAR(32) NOT NULL DEFAULT \'CLIENT_DEALFLOW\''],
                ['diw_startup_listings', 'approvedBy', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `approvedBy` VARCHAR(191) NULL'],
                ['diw_startup_listings', 'approvedByEmail', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `approvedByEmail` VARCHAR(191) NULL'],
                ['diw_startup_listings', 'approvedAt', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `approvedAt` DATETIME(3) NULL'],
                ['diw_startup_listings', 'publishedBy', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `publishedBy` VARCHAR(191) NULL'],
                ['diw_startup_listings', 'publishedByEmail', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `publishedByEmail` VARCHAR(191) NULL'],
                ['diw_startup_listings', 'publishedAt', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `publishedAt` DATETIME(3) NULL'],
                ['diw_startup_listings', 'rejectedReason', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `rejectedReason` TEXT NULL'],
                ['diw_startup_listings', 'commitmentPeriodMonths', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `commitmentPeriodMonths` INT NOT NULL DEFAULT 12'],
                ['diw_startup_listings', 'earlyExitPermitted', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `earlyExitPermitted` TINYINT(1) NOT NULL DEFAULT 0'],
                ['diw_startup_listings', 'earlyExitFeePct', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `earlyExitFeePct` DECIMAL(8,2) NOT NULL DEFAULT 5.00'],
                ['diw_startup_listings', 'earlyExitConditions', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `earlyExitConditions` TEXT NULL'],
                ['diw_startup_listings', 'exitConditions', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `exitConditions` TEXT NULL'],
                ['diw_startup_listings', 'distributionStructure', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `distributionStructure` TEXT NULL'],
                ['diw_startup_listings', 'previousFundingHistory', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `previousFundingHistory` TEXT NULL'],
                ['diw_startup_listings', 'yearlyTimeline', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `yearlyTimeline` TEXT NULL'],
                ['diw_startup_listings', 'videos', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `videos` TEXT NULL'],
                ['diw_startup_listings', 'verificationClassification', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `verificationClassification` TEXT NULL'],
                ['diw_startup_listings', 'termsVersion', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `termsVersion` VARCHAR(64) NOT NULL DEFAULT \'AVR-VENTURE-TERMS-v2026.4\''],
                ['diw_startup_listings', 'categories', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `categories` TEXT NULL'],
                ['diw_startup_listings', 'changeRequestNotes', 'ALTER TABLE `diw_startup_listings` ADD COLUMN `changeRequestNotes` TEXT NULL'],
                ['diw_investment_commitments', 'lockInEnd', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `lockInEnd` DATETIME(3) NULL'],
                ['diw_investment_commitments', 'maturedAt', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `maturedAt` DATETIME(3) NULL'],
                ['diw_investment_commitments', 'sourceType', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `sourceType` VARCHAR(40) NOT NULL DEFAULT \'REAL_WALLET\''],
                ['diw_investment_commitments', 'termsVersion', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `termsVersion` VARCHAR(64) NULL'],
                ['diw_investment_commitments', 'acknowledgedAt', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `acknowledgedAt` DATETIME(3) NULL'],
                ['diw_investment_commitments', 'acknowledgementPayload', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `acknowledgementPayload` TEXT NULL'],
                ['diw_investment_commitments', 'earlyExitPermitted', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `earlyExitPermitted` TINYINT(1) NOT NULL DEFAULT 0'],
                ['diw_investment_commitments', 'earlyExitFeePct', 'ALTER TABLE `diw_investment_commitments` ADD COLUMN `earlyExitFeePct` DECIMAL(8,2) NOT NULL DEFAULT 5.00'],
            ];
            for (const [tableName, colName, ddl] of checks) {
                const rows = (await prisma_1.prisma
                    .$queryRawUnsafe(`SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`, tableName, colName)
                    .catch(() => []));
                if (Number(rows?.[0]?.cnt || 0) === 0) {
                    await prisma_1.prisma.$executeRawUnsafe(ddl).catch(() => { });
                }
            }
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_investment_acknowledgements\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`userId\` VARCHAR(191) NOT NULL,
          \`commitmentId\` VARCHAR(191) NOT NULL,
          \`investmentCode\` VARCHAR(191) NOT NULL,
          \`listingId\` VARCHAR(191) NOT NULL,
          \`termsVersion\` VARCHAR(64) NOT NULL,
          \`lockInMonths\` INT NOT NULL DEFAULT 12,
          \`earlyExitPermitted\` TINYINT(1) NOT NULL DEFAULT 0,
          \`earlyExitFeePct\` DECIMAL(8,2) NOT NULL DEFAULT 5.00,
          \`riskDisclosureAccepted\` TINYINT(1) NOT NULL DEFAULT 1,
          \`termsAccepted\` TINYINT(1) NOT NULL DEFAULT 1,
          \`dueDiligenceAcknowledged\` TINYINT(1) NOT NULL DEFAULT 1,
          \`ipAddress\` VARCHAR(100) NULL,
          \`userAgent\` VARCHAR(500) NULL,
          \`acknowledgedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          INDEX \`idx_diw_inv_ack_user\` (\`userId\`),
          INDEX \`idx_diw_inv_ack_commit\` (\`commitmentId\`),
          INDEX \`idx_diw_inv_ack_listing\` (\`listingId\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `).catch(() => { });
            // Migrate legacy 15.00% default rows to the product-specific 5.00% Startup early-exit deduction rule
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_startup_listings\` SET \`earlyExitFeePct\` = 5.00 WHERE \`earlyExitFeePct\` = 15.00`).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_investment_commitments\` SET \`earlyExitFeePct\` = 5.00 WHERE \`earlyExitFeePct\` = 15.00`).catch(() => { });
            this.schemaEnsured = true;
        }
        catch {
            // Non-fatal fallback
        }
    }
    safeParseJson(raw, fallback = null) {
        if (!raw)
            return fallback;
        if (typeof raw !== 'string')
            return raw;
        try {
            return JSON.parse(raw);
        }
        catch {
            return fallback ?? raw;
        }
    }
    /**
     * Ensure default institutional startup campaigns exist in the database
     */
    async ensureDefaultCampaigns() {
        await this.ensureVentureSchema();
        const count = await prisma_1.prisma.startupListing.count();
        if (count > 0)
            return;
        const defaults = [
            {
                slug: 'avora-pay-mena-corridor',
                companyName: 'AvoraPay MENA Liquidity Rail',
                tagline: 'Instant multi-currency B2B clearing between UAE, Georgia, and South Asia.',
                country: 'United Arab Emirates',
                countryCode: 'AE',
                city: 'Dubai',
                industry: 'Fintech & Payments',
                stage: 'SERIES_A',
                instrument: 'EQUITY',
                valuation: new decimal_js_1.default('18500000.00'),
                fundingTarget: new decimal_js_1.default('1500000.00'),
                verifiedFundsRaised: new decimal_js_1.default('1145000.00'),
                minInvestment: new decimal_js_1.default('500.00'),
                investorCount: 142,
                deadline: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
                status: 'PUBLISHED',
                dueDiligenceStatus: 'VERIFIED',
                pitchOverview: 'AvoraPay MENA operates institutional settlement corridors connecting DIFC treasury desks with South Asian and Caucasian commercial banks with T+0 finality.',
                problemSolution: 'Cross-border SME trade in the GCC-South Asia corridor suffers from 3-5 day SWIFT delays and 4%+ FX spreads. AvoraPay settles in under 4 hours.',
                businessModel: '0.65% take-rate on gross B2B settlement volume + institutional treasury SaaS licensing.',
                marketOpportunity: '$140B annual bilateral trade volume between UAE, Sri Lanka, India, and Georgia.',
            },
            {
                slug: 'kura-hydro-grid-georgia',
                companyName: 'Kura Hydro & Green Compute',
                tagline: 'Run-of-river hydroelectric micro-grids powering Tier-3 AI data centers in Georgia.',
                country: 'Georgia',
                countryCode: 'GE',
                city: 'Tbilisi',
                industry: 'Clean Energy & Infrastructure',
                stage: 'GROWTH',
                instrument: 'REVENUE_SHARE',
                valuation: new decimal_js_1.default('24000000.00'),
                fundingTarget: new decimal_js_1.default('2000000.00'),
                verifiedFundsRaised: new decimal_js_1.default('1680000.00'),
                minInvestment: new decimal_js_1.default('1000.00'),
                investorCount: 89,
                deadline: new Date(Date.now() + 38 * 24 * 60 * 60 * 1000),
                status: 'PUBLISHED',
                dueDiligenceStatus: 'VERIFIED',
                pitchOverview: 'Combining sovereign-backed PPA hydro generation in Western Georgia with high-margin GPU colocation hosting.',
                problemSolution: 'European AI compute faces $0.22+/kWh grid costs. Kura Hydro delivers $0.038/kWh 100% renewable baseload power.',
                businessModel: 'Long-term USD-denominated compute hosting contracts and grid surplus feed-in tariffs.',
                marketOpportunity: 'Rapidly expanding Eurasian cloud and sovereign AI infrastructure market.',
            },
            {
                slug: 'ceylon-agri-chain-lk',
                companyName: 'Ceylon AgriChain Exports',
                tagline: 'Tokenized export trade finance for premium Sri Lankan tea, spice, and coconut producers.',
                country: 'Sri Lanka',
                countryCode: 'LK',
                city: 'Colombo',
                industry: 'Supply Chain & Trade Finance',
                stage: 'SEED',
                instrument: 'SAFE',
                valuation: new decimal_js_1.default('8200000.00'),
                fundingTarget: new decimal_js_1.default('750000.00'),
                verifiedFundsRaised: new decimal_js_1.default('592500.00'),
                minInvestment: new decimal_js_1.default('250.00'),
                investorCount: 214,
                deadline: new Date(Date.now() + 52 * 24 * 60 * 60 * 1000),
                status: 'PUBLISHED',
                dueDiligenceStatus: 'VERIFIED',
                pitchOverview: 'Financing verified export letters of credit for 1,800+ certified Sri Lankan agricultural exporters shipping to EU and UK supermarkets.',
                problemSolution: 'Exporters wait 60-90 days for overseas buyer settlement. Ceylon AgriChain advances 85% upon bill-of-lading verification.',
                businessModel: '1.8% per 60-day invoice factoring cycle backed by marine cargo insurance and irrevocable LCs.',
                marketOpportunity: '$3.2B annual Sri Lankan agricultural and specialty food export sector.',
            },
            {
                slug: 'neural-shield-kyb-uk',
                companyName: 'NeuralShield Autonomous KYB',
                tagline: 'AI-driven corporate registry verification and perpetual AML monitoring for digital banks.',
                country: 'United Kingdom',
                countryCode: 'GB',
                city: 'London',
                industry: 'AI & RegTech',
                stage: 'SEED',
                instrument: 'SAFE',
                valuation: new decimal_js_1.default('12000000.00'),
                fundingTarget: new decimal_js_1.default('1000000.00'),
                verifiedFundsRaised: new decimal_js_1.default('740000.00'),
                minInvestment: new decimal_js_1.default('500.00'),
                investorCount: 118,
                deadline: new Date(Date.now() + 29 * 24 * 60 * 60 * 1000),
                status: 'PUBLISHED',
                dueDiligenceStatus: 'VERIFIED',
                pitchOverview: 'Automated UBO graph resolution across 160+ corporate registries in under 90 seconds.',
                problemSolution: 'Manual corporate onboarding (KYB) takes 2-4 weeks and costs $450+ per entity. NeuralShield reduces onboarding time by 94%.',
                businessModel: 'Annual enterprise SaaS subscriptions + per-verification API consumption pricing.',
                marketOpportunity: '$18B global RegTech and financial crime compliance market.',
            },
        ];
        for (const d of defaults) {
            await prisma_1.prisma.startupListing
                .upsert({
                where: { slug: d.slug },
                update: {},
                create: d,
            })
                .catch(() => { });
        }
    }
    /**
     * Describe where a Curated Startup Campaign is displayed based on its lifecycle status & visibility
     */
    describeStartupDisplayDestination(status, visibility = 'CLIENT_DEALFLOW', slug) {
        const normStatus = String(status || 'UNDER_REVIEW').toUpperCase();
        const normVis = String(visibility || 'CLIENT_DEALFLOW').toUpperCase();
        if (normStatus === 'PUBLISHED' || normStatus === 'ACTIVE') {
            if (normVis === 'MATCHED_ONLY') {
                return {
                    isLive: true,
                    scope: 'MATCHED_ONLY',
                    label: 'Live — Private to Matched / Invited Investors Only',
                    clientUrl: '/investments',
                    description: 'Hidden from public browse. Visible only to Admin, the founder, and investors matched or invited to this round.',
                    slug: slug || null,
                };
            }
            return {
                isLive: true,
                scope: 'CLIENT_DEALFLOW',
                label: 'Live in Client Portal → Curated Startup Portfolio (/investments)',
                clientUrl: '/investments',
                description: 'Automatically visible to authenticated investors in the Curated Startup Portfolio tab (/investments) according to industry, stage, and ticket criteria.',
                slug: slug || null,
            };
        }
        if (normStatus === 'APPROVED') {
            return {
                isLive: false,
                scope: 'ADMIN_AND_FOUNDER_ONLY',
                label: 'Approved (Unpublished) — Not Publicly Visible Yet',
                clientUrl: null,
                description: 'Approved by due diligence, but not yet visible to investors until Admin clicks Publish.',
                slug: slug || null,
            };
        }
        if (normStatus === 'CHANGES_REQUESTED') {
            return {
                isLive: false,
                scope: 'ADMIN_AND_FOUNDER_ONLY',
                label: 'Changes Requested — Awaiting Startup Updates',
                clientUrl: null,
                description: 'Hidden from external investors while Admin has requested additional details or revisions from the founder.',
                slug: slug || null,
            };
        }
        if (normStatus === 'DRAFT' || normStatus === 'SUBMITTED' || normStatus === 'PENDING_REVIEW' || normStatus === 'UNDER_REVIEW') {
            return {
                isLive: false,
                scope: 'ADMIN_AND_FOUNDER_ONLY',
                label: normStatus === 'DRAFT'
                    ? 'Draft — Hidden from Investors'
                    : 'Pending Review — Hidden from External Users',
                clientUrl: null,
                description: 'Not visible to external investors. Visible only in the Admin Review Queue.',
                slug: slug || null,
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
                description: 'Removed from client/investor browse and blocked from accepting any commitments.',
                slug: slug || null,
            };
        }
        return {
            isLive: false,
            scope: 'ARCHIVED_HISTORY',
            label: normStatus === 'EXPIRED'
                ? 'Expired — Closed to New Commitments'
                : 'Closed / Completed Round — Historical Record Only',
            clientUrl: null,
            description: 'Round has concluded. Blocked on the backend from accepting new investments.',
            slug: slug || null,
        };
    }
    /**
     * List startup funding campaigns with multi-category filtering, funding type, sorting, and server-side pagination
     */
    async listCampaignsPaginated(filters) {
        await this.ensureVentureSchema();
        // Auto-expire any PUBLISHED campaign whose deadline has passed
        try {
            await prisma_1.prisma.$executeRawUnsafe(`
        UPDATE diw_startup_listings
        SET status = 'EXPIRED'
        WHERE status = 'PUBLISHED'
          AND deadline IS NOT NULL
          AND deadline < NOW()
      `);
        }
        catch {
            // Ignore
        }
        const where = filters?.includeClosedHistory
            ? { status: { in: ['PUBLISHED', 'CLOSED', 'EXPIRED'] } }
            : { status: 'PUBLISHED' };
        if (filters?.countryCode && filters.countryCode !== 'ALL') {
            where.countryCode = filters.countryCode.toUpperCase();
        }
        if (filters?.stage && filters.stage !== 'ALL') {
            where.stage = filters.stage;
        }
        if (filters?.instrument && filters.instrument !== 'ALL') {
            where.instrument = filters.instrument;
        }
        else if (filters?.fundingType && filters.fundingType !== 'ALL') {
            const ft = String(filters.fundingType).toUpperCase();
            if (ft === 'DEBT_LOAN') {
                where.instrument = { in: ['DEBT', 'LOAN', 'CONVERTIBLE_NOTE'] };
            }
            else if (ft === 'HYBRID_OTHER') {
                where.instrument = { in: ['REVENUE_SHARE', 'HYBRID', 'CONVERTIBLE_NOTE'] };
            }
            else if (ft === 'EQUITY_INVESTMENT') {
                where.instrument = { in: ['EQUITY', 'SAFE'] };
            }
        }
        const campaigns = await prisma_1.prisma.startupListing.findMany({
            where,
            orderBy: [{ verifiedFundsRaised: 'desc' }, { createdAt: 'desc' }],
        });
        // Enforce visibility metadata (CLIENT_DEALFLOW vs MATCHED_ONLY) & fetch extended startup profile columns
        const metaRows = (await prisma_1.prisma
            .$queryRawUnsafe(`SELECT id, visibility, approvedBy, approvedByEmail, approvedAt, publishedBy, publishedByEmail, publishedAt, rejectedReason,
                changeRequestNotes, categories,
                commitmentPeriodMonths, earlyExitPermitted, earlyExitFeePct, earlyExitConditions, exitConditions, distributionStructure,
                previousFundingHistory, yearlyTimeline, videos, verificationClassification, termsVersion
         FROM diw_startup_listings`)
            .catch(() => []));
        const metaById = new Map(metaRows.map((m) => [String(m.id), m]));
        let viewerCommittedListingIds = new Set();
        if (filters?.viewerUserId) {
            const commits = await prisma_1.prisma.investmentCommitment
                .findMany({
                where: { investorUserId: filters.viewerUserId },
                select: { listingId: true },
            })
                .catch(() => []);
            viewerCommittedListingIds = new Set(commits.map((c) => String(c.listingId)));
        }
        const reqCats = (0, startupCategories_1.parseCategoryList)(filters?.categories ||
            (filters?.category && filters.category !== 'ALL' ? filters.category : undefined) ||
            (filters?.industry && filters.industry !== 'ALL' ? filters.industry : undefined));
        const reqCatSet = new Set(reqCats.map((c) => c.toLowerCase()));
        const q = (filters?.search || '').trim().toLowerCase();
        let formatted = campaigns
            .filter((c) => {
            const meta = metaById.get(String(c.id));
            const vis = String(meta?.visibility || 'CLIENT_DEALFLOW').toUpperCase();
            if (vis === 'MATCHED_ONLY') {
                if (!filters?.viewerUserId)
                    return false;
                if (c.fundSeekerUserId === filters.viewerUserId)
                    return true;
                return viewerCommittedListingIds.has(String(c.id));
            }
            return true;
        })
            .map((c) => {
            const meta = metaById.get(String(c.id)) || {};
            return this.formatCampaign({ ...c, ...meta });
        });
        if (reqCatSet.size > 0) {
            formatted = formatted.filter((c) => {
                const cats = (c.categories || []).map((x) => x.toLowerCase());
                const ind = String(c.industry || '').toLowerCase();
                return (cats.some((x) => reqCatSet.has(x) || Array.from(reqCatSet).some((rc) => x.includes(rc) || rc.includes(x))) ||
                    Array.from(reqCatSet).some((rc) => ind.includes(rc) || rc.includes(ind)));
            });
        }
        if (q) {
            formatted = formatted.filter((c) => {
                const hay = `${c.companyName} ${c.tagline} ${c.industry} ${(c.categories || []).join(' ')} ${c.country} ${c.pitchOverview || ''}`.toLowerCase();
                return hay.includes(q);
            });
        }
        const sortBy = String(filters?.sortBy || 'most_funded').toLowerCase();
        formatted.sort((a, b) => {
            if (sortBy === 'newest') {
                return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            }
            if (sortBy === 'target_desc') {
                return Number(b.fundingTarget || 0) - Number(a.fundingTarget || 0);
            }
            if (sortBy === 'min_asc') {
                return Number(a.minInvestment || 0) - Number(b.minInvestment || 0);
            }
            return Number(b.verifiedFundsRaised || 0) - Number(a.verifiedFundsRaised || 0);
        });
        const total = formatted.length;
        const rawLimit = Number(filters?.limit);
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 100) : 12;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const rawPage = Number(filters?.page);
        const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.min(Math.floor(rawPage), totalPages) : 1;
        const offset = (page - 1) * limit;
        return {
            items: formatted.slice(offset, offset + limit),
            total,
            page,
            limit,
            totalPages,
        };
    }
    /**
     * Backwards-compatible list helper returning the campaigns array directly
     */
    async listCampaigns(filters) {
        const res = await this.listCampaignsPaginated({ limit: 100, ...filters });
        return res.items;
    }
    /**
     * List all distinct categories (industries) and instruments across published listings + canonical startup categories
     */
    async listPublishedFilterOptions() {
        await this.ensureVentureSchema();
        const [rows, catRows] = await Promise.all([
            prisma_1.prisma.startupListing.findMany({
                where: { status: 'PUBLISHED' },
                select: { industry: true, instrument: true },
                orderBy: { createdAt: 'desc' },
            }),
            prisma_1.prisma
                .$queryRawUnsafe(`SELECT categories FROM diw_startup_listings WHERE status = 'PUBLISHED'`)
                .catch(() => []),
        ]);
        const catMap = new Map();
        for (const c of startupCategories_1.STARTUP_CATEGORIES) {
            catMap.set(c.toLowerCase(), c);
        }
        const instSet = new Set(['EQUITY', 'SAFE', 'DEBT', 'REVENUE_SHARE']);
        for (const r of rows) {
            const ind = String(r.industry || '').trim();
            if (ind && !catMap.has(ind.toLowerCase())) {
                catMap.set(ind.toLowerCase(), ind);
            }
            const inst = String(r.instrument || '').trim().toUpperCase();
            if (inst)
                instSet.add(inst);
        }
        for (const cr of catRows || []) {
            for (const c of (0, startupCategories_1.parseCategoryList)(cr.categories)) {
                if (!catMap.has(c.toLowerCase())) {
                    catMap.set(c.toLowerCase(), c);
                }
            }
        }
        return {
            categories: Array.from(catMap.values()),
            instruments: Array.from(instSet).sort(),
        };
    }
    /**
     * Get single startup campaign by slug
     */
    async getCampaignBySlug(slug, userId, isAdmin = false) {
        await this.ensureVentureSchema();
        const campaign = await prisma_1.prisma.startupListing.findUnique({
            where: { slug },
            include: {
                inquiries: {
                    take: 10,
                    orderBy: { createdAt: 'desc' },
                    select: { id: true, subject: true, message: true, response: true, status: true, createdAt: true },
                },
            },
        });
        if (!campaign) {
            const err = new Error('Startup funding opportunity not found.');
            err.status = 404;
            throw err;
        }
        const metaRows = (await prisma_1.prisma
            .$queryRawUnsafe(`SELECT id, visibility, approvedBy, approvedByEmail, approvedAt, publishedBy, publishedByEmail, publishedAt, rejectedReason,
                changeRequestNotes, categories,
                commitmentPeriodMonths, earlyExitPermitted, earlyExitFeePct, earlyExitConditions, exitConditions, distributionStructure,
                previousFundingHistory, yearlyTimeline, videos, verificationClassification, termsVersion
         FROM diw_startup_listings
         WHERE id = ?
         LIMIT 1`, campaign.id)
            .catch(() => []));
        const extraMeta = metaRows?.[0] || {};
        const normStatus = String(campaign.status || '').toUpperCase();
        const normVis = String(extraMeta?.visibility || 'CLIENT_DEALFLOW').toUpperCase();
        const isFounder = Boolean(userId && campaign.fundSeekerUserId && campaign.fundSeekerUserId === userId);
        let hasCommitment = false;
        if (userId) {
            const commit = await prisma_1.prisma.investmentCommitment
                .findFirst({ where: { investorUserId: userId, listingId: campaign.id }, select: { id: true } })
                .catch(() => null);
            hasCommitment = Boolean(commit);
        }
        if (!isAdmin && !isFounder) {
            if (!['PUBLISHED', 'CLOSED', 'EXPIRED'].includes(normStatus)) {
                const err = new Error('This startup offering is not currently published for public viewing.');
                err.status = 404;
                throw err;
            }
            if (normVis === 'MATCHED_ONLY' && !hasCommitment) {
                const err = new Error('This startup offering is restricted to matched investors.');
                err.status = 403;
                throw err;
            }
        }
        let isWatchlisted = false;
        if (userId) {
            const w = await prisma_1.prisma.investmentWatchlist.findUnique({
                where: { userId_listingId: { userId, listingId: campaign.id } },
            });
            isWatchlisted = Boolean(w);
        }
        return {
            ...this.formatCampaign({ ...campaign, ...extraMeta }),
            isWatchlisted,
            inquiries: campaign.inquiries,
        };
    }
    /**
     * Build default enriched 360-degree startup investment profile fallbacks when JSON columns are empty
     */
    getDefaultProfileFallbacks(c) {
        const company = String(c.companyName || 'Portfolio Venture');
        const stage = String(c.stage || 'SEED').toUpperCase();
        const instrument = String(c.instrument || 'EQUITY').toUpperCase();
        const targetNum = Number(c.fundingTarget || 1000000);
        const valNum = Number(c.valuation || 10000000);
        const lockMonths = Math.max(1, Number(c.lockInMonths ?? 12));
        const slug = String(c.slug || 'startup');
        const defaultFounders = [
            {
                name: company.includes('AvoraPay')
                    ? 'Tariq Al-Mansoor'
                    : company.includes('Kura')
                        ? 'Giorgi Beridze'
                        : company.includes('Ceylon')
                            ? 'Rohan Jayawardena'
                            : 'Dr. Eleanor Vance',
                role: 'Chief Executive Officer & Co-Founder',
                bio: `14+ years leading institutional treasury, infrastructure, and cross-border scaling across ${c.country || 'global markets'}.`,
                linkedinUrl: `https://www.linkedin.com/company/${slug}`,
                verificationBadge: 'AVORA_VERIFIED',
            },
            {
                name: company.includes('AvoraPay')
                    ? 'Nino Kvaratskhelia'
                    : company.includes('Kura')
                        ? 'Levan Chkhaidze'
                        : company.includes('Ceylon')
                            ? 'Dilshan Perera'
                            : 'Marcus Sterling',
                role: 'Chief Operating & Financial Officer',
                bio: 'Former corporate finance director and regulatory compliance officer overseeing audited capital deployment.',
                linkedinUrl: `https://www.linkedin.com/company/${slug}`,
                verificationBadge: 'AVORA_VERIFIED',
            },
        ];
        const defaultPreviousFundingHistory = stage === 'SERIES_A' || stage === 'GROWTH'
            ? [
                {
                    roundName: 'Pre-Seed Angel Syndicate',
                    fundingYear: '2024',
                    stage: 'PRE_SEED',
                    amountRaisedUsd: Math.round(targetNum * 0.25),
                    valuationUsd: Math.round(valNum * 0.35),
                    leadInvestors: 'Regional Angel Syndicate & Founders Capital',
                    useOfFunds: 'Core protocol engineering, entity registration, and initial regulatory licensing.',
                    verificationBadge: 'AVORA_VERIFIED',
                },
                {
                    roundName: 'Institutional Seed Round',
                    fundingYear: '2025',
                    stage: 'SEED',
                    amountRaisedUsd: Math.round(targetNum * 0.55),
                    valuationUsd: Math.round(valNum * 0.65),
                    leadInvestors: 'Eurasian FinTech Ventures & Private Family Offices',
                    useOfFunds: 'Commercial corridor launch, enterprise client onboarding, and audited security certification.',
                    verificationBadge: 'THIRD_PARTY_INDEPENDENT',
                },
            ]
            : [
                {
                    roundName: 'Founder & Angel Pre-Seed Round',
                    fundingYear: '2025',
                    stage: 'PRE_SEED',
                    amountRaisedUsd: Math.round(targetNum * 0.3),
                    valuationUsd: Math.round(valNum * 0.55),
                    leadInvestors: 'Founding Partners & Strategic Industry Angels',
                    useOfFunds: 'MVP build, pilot commercial contracts, and legal setup.',
                    verificationBadge: 'STARTUP_PROVIDED',
                },
            ];
        const defaultYearlyTimeline = [
            {
                year: '2024',
                headline: 'Incorporation, Core Platform Build & Pilot Launch',
                revenueUsd: Math.round(targetNum * 0.22),
                fundingRaisedUsd: Math.round(targetNum * 0.25),
                growthPct: 110,
                milestones: 'Completed corporate incorporation, secured initial commercial licenses, and launched MVP with pilot institutional clients.',
                productLaunches: 'Core v1.0 platform & settlement engine.',
                partnerships: 'Onboarded 12 regional commercial and logistics partners.',
                futurePlans: 'Scale commercial operations into full production.',
                verificationBadge: 'AVORA_VERIFIED',
            },
            {
                year: '2025',
                headline: 'Commercial Expansion, Revenue Scale & Institutional Audits',
                revenueUsd: Math.round(targetNum * 0.68),
                fundingRaisedUsd: Math.round(targetNum * 0.55),
                growthPct: 215,
                milestones: 'Expanded recurring B2B client base by 3.1x, completed annual independent financial audit, and achieved positive unit economics.',
                productLaunches: 'Enterprise API v2.4, automated settlement dashboard, and treasury reporting suite.',
                partnerships: 'Signed multi-year agreements with regulated financial and trade counterparts.',
                futurePlans: 'Prepare for international corridor scaling in 2026.',
                verificationBadge: 'THIRD_PARTY_INDEPENDENT',
            },
            {
                year: '2026',
                headline: `Active ${stage.replace('_', ' ')} Expansion Round & Cross-Border Scale`,
                revenueUsd: Math.round(targetNum * 1.35),
                fundingRaisedUsd: Number(c.verifiedFundsRaised || 0),
                growthPct: 185,
                milestones: `Opened ${stage.replace('_', ' ')} allocation on Avora Venture Desk; expanding regional settlement capacity and institutional partnerships.`,
                productLaunches: 'Next-generation institutional liquidity hub & automated compliance engine.',
                partnerships: 'Strategic expansion across UAE, Georgia, UK, and South Asia.',
                futurePlans: 'Target 2.5x annual run-rate expansion and structured investor distribution / secondary liquidity milestones.',
                verificationBadge: 'STARTUP_PROVIDED',
            },
        ];
        const defaultSupportingDocuments = [
            {
                title: '2024 Annual Financial Report',
                category: 'FINANCIAL_STATEMENT',
                year: '2024',
                url: `/api/v1/investments/campaigns/${slug}/documents/2024-annual-financial-report`,
                uploadedAt: '2025-02-15',
                verificationBadge: 'THIRD_PARTY_INDEPENDENT',
                summary: 'Audited balance sheet, income statement, and cash-flow notes for FY 2024.',
            },
            {
                title: '2025 Revenue & Performance Report',
                category: 'REVENUE_REPORT',
                year: '2025',
                url: `/api/v1/investments/campaigns/${slug}/documents/2025-revenue-performance-report`,
                uploadedAt: '2026-01-20',
                verificationBadge: 'AVORA_VERIFIED',
                summary: 'Year-on-year gross turnover, unit economics, customer retention, and margin breakdown.',
            },
            {
                title: '2026 Investor Presentation',
                category: 'INVESTOR_PRESENTATION',
                year: '2026',
                url: c.pitchDeckUrl || `/api/v1/investments/campaigns/${slug}/documents/2026-investor-presentation`,
                uploadedAt: '2026-03-01',
                verificationBadge: 'STARTUP_PROVIDED',
                summary: 'Executive deck covering market thesis, competitive moat, product architecture, and round terms.',
            },
            {
                title: '2026 Business Plan & Use of Funds Memorandum',
                category: 'BUSINESS_PLAN',
                year: '2026',
                url: `/api/v1/investments/campaigns/${slug}/documents/2026-business-plan`,
                uploadedAt: '2026-03-05',
                verificationBadge: 'STARTUP_PROVIDED',
                summary: '24-month capital deployment schedule, hiring roadmap, lock-in governance, and exit scenarios.',
            },
        ];
        const defaultOfficialLinks = {
            website: `https://${slug}.example.com`,
            youtube: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            linkedin: `https://www.linkedin.com/company/${slug}`,
            twitter: `https://x.com/${slug.replace(/-/g, '')}`,
            instagram: `https://www.instagram.com/${slug.replace(/-/g, '')}`,
            facebook: `https://www.facebook.com/${slug.replace(/-/g, '')}`,
            appStore: '',
            googlePlay: '',
            github: `https://github.com/${slug}`,
            pressMedia: `https://${slug}.example.com/press`,
            registryUrl: `https://registry.gov.example/entity/${slug.toUpperCase()}`,
            pitchDeck: c.pitchDeckUrl || `/api/v1/investments/campaigns/${slug}/documents/2026-investor-presentation`,
        };
        const defaultVideos = [
            {
                title: 'Founder Message & Vision Overview',
                category: 'FOUNDER_MESSAGE',
                youtubeUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
                description: `Executive briefing from the founding team of ${company} on unit economics, regulatory moat, and capital deployment.`,
                verificationBadge: 'STARTUP_PROVIDED',
            },
            {
                title: 'Live Product & Infrastructure Demo',
                category: 'PRODUCT_DEMO',
                youtubeUrl: 'https://www.youtube.com/watch?v=ysz5S6PUM-U',
                description: `End-to-end walkthrough of ${company}'s production platform and real-time institutional workflows.`,
                verificationBadge: 'STARTUP_PROVIDED',
            },
        ];
        const defaultUseOfFunds = {
            'Product Engineering & Core Infrastructure': '40%',
            'Market Expansion & Institutional Licensing': '30%',
            'Working Capital & Settlement Reserve': '20%',
            'Legal, Audit & Regulatory Compliance': '10%',
        };
        const defaultVerificationClassification = {
            corporateIdentityAndKyb: {
                label: 'Corporate Registration, Entity Good Standing & Founder KYB',
                status: c.dueDiligenceStatus === 'VERIFIED' ? 'AVORA_VERIFIED' : 'STARTUP_PROVIDED',
                notes: 'Corporate registry extracts, articles of association, and UBO identity records checked by Avora Compliance Desk.',
            },
            escrowAndAllocationMechanics: {
                label: 'Escrow Custody, Cap-Table Nominee Record & Fee Schedule',
                status: 'AVORA_VERIFIED',
                notes: 'All investor commitments settle through Avora double-entry venture escrow ledger with immutable journal IDs.',
            },
            historicalFinancials: {
                label: 'Historical Financial Statements (2024–2025)',
                status: c.dueDiligenceStatus === 'VERIFIED' ? 'THIRD_PARTY_INDEPENDENT' : 'STARTUP_PROVIDED',
                notes: 'Based on management and auditor statements uploaded to the data room.',
            },
            forwardProjectionsAndValuation: {
                label: 'Forward Revenue Projections, Target Valuation & Growth Forecasts',
                status: 'NOT_INDEPENDENTLY_VERIFIED',
                notes: 'Prepared by startup management. Forward-looking performance is not guaranteed and remains subject to commercial execution risk.',
            },
            externalLinksAndMedia: {
                label: 'Public Social Profiles, Press & Video Presentations',
                status: 'PUBLICLY_AVAILABLE',
                notes: 'External links and video presentations are provided for background context.',
            },
        };
        const defaultExitConditions = instrument === 'REVENUE_SHARE'
            ? `Principal plus accrued revenue-share distributions settle at the conclusion of the ${lockMonths}-month lock-in period or upon full contractual payout cap achievement.`
            : `Exit liquidity occurs upon a qualified liquidity event (Series B/C institutional buyout, strategic M&A acquisition, secondary nominee window, or scheduled ${lockMonths}-month maturity redemption review).`;
        const defaultDistributionStructure = instrument === 'REVENUE_SHARE'
            ? 'Periodic pro-rata revenue-share distributions credited directly to investor USD wallets, subject to the platform profit-share fee solely on net realized profit above principal.'
            : `Pro-rata capital return + net realized gain distribution upon exit/buyout settlement. Platform profit-share fee (${Number(c.profitShareFeePct ?? 5)}%) applies strictly to net realized profit above original invested principal.`;
        return {
            defaultFounders,
            defaultPreviousFundingHistory,
            defaultYearlyTimeline,
            defaultSupportingDocuments,
            defaultOfficialLinks,
            defaultVideos,
            defaultUseOfFunds,
            defaultVerificationClassification,
            defaultExitConditions,
            defaultDistributionStructure,
        };
    }
    /**
     * Helper to parse JSON fields safely and provide a complete 360-degree investment profile
     */
    formatCampaign(c) {
        const target = new decimal_js_1.default(c.fundingTarget?.toString() || '1');
        const raised = new decimal_js_1.default(c.verifiedFundsRaised?.toString() || '0');
        const remainingDec = decimal_js_1.default.max(new decimal_js_1.default(0), target.minus(raised));
        const progressPct = Math.min(100, Math.round(raised.dividedBy(target).times(100).toNumber()));
        const fallbacks = this.getDefaultProfileFallbacks(c);
        const rawDocs = this.safeParseJson(c.supportingDocuments, []);
        const supportingDocuments = Array.isArray(rawDocs) && rawDocs.length > 0
            ? rawDocs.map((d, idx) => ({
                title: d.title || d.name || `Supporting Document #${idx + 1}`,
                category: d.category || d.type || 'FINANCIAL_STATEMENT',
                year: d.year || '2026',
                url: d.url || '#',
                uploadedAt: d.uploadedAt || '2026-03-01',
                verificationBadge: d.verificationBadge || 'STARTUP_PROVIDED',
                summary: d.summary || 'Supporting due-diligence document provided in the startup data room.',
            }))
            : fallbacks.defaultSupportingDocuments;
        const rawLinks = this.safeParseJson(c.officialLinks, null);
        const officialLinks = rawLinks && typeof rawLinks === 'object' && Object.keys(rawLinks).length > 0
            ? { ...fallbacks.defaultOfficialLinks, ...rawLinks }
            : fallbacks.defaultOfficialLinks;
        const contact = this.safeParseJson(c.contactInfo, {});
        const rawFounders = this.safeParseJson(c.founders, []);
        const founders = Array.isArray(rawFounders) && rawFounders.length > 0 ? rawFounders : fallbacks.defaultFounders;
        const rawPrevFunding = this.safeParseJson(c.previousFundingHistory, []);
        const previousFundingHistory = Array.isArray(rawPrevFunding) && rawPrevFunding.length > 0
            ? rawPrevFunding
            : fallbacks.defaultPreviousFundingHistory;
        const rawTimeline = this.safeParseJson(c.yearlyTimeline, []);
        const yearlyTimeline = Array.isArray(rawTimeline) && rawTimeline.length > 0
            ? rawTimeline
            : fallbacks.defaultYearlyTimeline;
        const rawVideos = this.safeParseJson(c.videos, []);
        const videos = Array.isArray(rawVideos) && rawVideos.length > 0 ? rawVideos : fallbacks.defaultVideos;
        const rawUseOfFunds = this.safeParseJson(c.useOfFunds, null);
        const useOfFunds = rawUseOfFunds && typeof rawUseOfFunds === 'object' && Object.keys(rawUseOfFunds).length > 0
            ? rawUseOfFunds
            : fallbacks.defaultUseOfFunds;
        const rawVerif = this.safeParseJson(c.verificationClassification, null);
        const verificationClassification = rawVerif && typeof rawVerif === 'object' && Object.keys(rawVerif).length > 0
            ? rawVerif
            : fallbacks.defaultVerificationClassification;
        const lockInMonths = Math.max(0, Number(c.lockInMonths ?? 12));
        const commitmentPeriodMonths = Math.max(lockInMonths, Number(c.commitmentPeriodMonths ?? (lockInMonths || 12)));
        const earlyExitPermitted = Boolean(Number(c.earlyExitPermitted ?? 0) === 1 || c.earlyExitPermitted === true);
        const rawEarlyExitFee = Number(c.earlyExitFeePct ?? 5.0);
        const earlyExitFeePct = rawEarlyExitFee === 15.0 ? 5.0 : rawEarlyExitFee;
        const earlyExitConditions = c.earlyExitConditions ||
            (earlyExitPermitted
                ? `Permitted subject to a ${earlyExitFeePct.toFixed(2)}% early-exit liquidity adjustment fee deducted automatically from principal prior to maturity.`
                : `Strict Lock-In: Early withdrawal is not permitted prior to the completion of the ${lockInMonths}-month lock-in period.`);
        const exitConditions = c.exitConditions || fallbacks.defaultExitConditions;
        const distributionStructure = c.distributionStructure || fallbacks.defaultDistributionStructure;
        const termsVersion = String(c.termsVersion || 'AVR-VENTURE-TERMS-v2026.4');
        const { providerName: _pn, providerInvestedAmount: _pia, providerTransferredAt: _pta, providerExpectedReturnAmount: _pera, providerExpectedReturnDate: _perd, providerActualReceivedAmount: _para, providerReceivedAt: _pra, providerNotes: _pnotes, ...publicFields } = c;
        const visibility = String(c.visibility || 'CLIENT_DEALFLOW').toUpperCase() === 'MATCHED_ONLY'
            ? 'MATCHED_ONLY'
            : 'CLIENT_DEALFLOW';
        const categories = (0, startupCategories_1.parseCategoryList)(c.categories, c.industry);
        return {
            ...publicFields,
            categories,
            changeRequestNotes: c.changeRequestNotes || null,
            visibility,
            displayDestination: this.describeStartupDisplayDestination(c.status, visibility, c.slug),
            fundingTarget: Number(c.fundingTarget),
            verifiedFundsRaised: Number(c.verifiedFundsRaised),
            remainingRequirement: Number(remainingDec.toFixed(2)),
            valuation: Number(c.valuation),
            minInvestment: Number(c.minInvestment),
            allocationFeePct: Number(c.allocationFeePct),
            profitShareFeePct: Number(c.profitShareFeePct),
            lockInMonths,
            commitmentPeriodMonths,
            earlyExitPermitted,
            earlyExitFeePct,
            earlyExitConditions,
            exitConditions,
            distributionStructure,
            termsVersion,
            expectedReturnPct: Number(c.expectedReturnPct ?? 0),
            performancePct: Number(c.performancePct ?? 0),
            startDate: c.startDate || null,
            maturityDate: c.maturityDate || null,
            termsAndNotes: c.termsAndNotes ||
                `This ${c.instrument || 'EQUITY'} investment carries a ${lockInMonths}-month lock-in period. Capital is at risk and returns are not guaranteed.`,
            supportingDocuments,
            registrationDetails: c.registrationDetails ||
                `Registered corporate entity in ${c.city || ''}, ${c.country || 'Global'} • Due Diligence Status: ${c.dueDiligenceStatus || 'UNDER_REVIEW'}`,
            officialLinks,
            contactInfo: contact && typeof contact === 'object' ? contact : {},
            riskFactors: c.riskFactors ||
                'Startup and early-stage venture investments carry a high degree of risk, including illiquidity, dilution, and potential loss of 100% of invested capital. Returns are not guaranteed. Investors should conduct independent due diligence and invest only capital they can afford to lose.',
            progressPct,
            useOfFunds,
            milestones: this.safeParseJson(c.milestones, []),
            financialHighlights: this.safeParseJson(c.financialHighlights, null),
            founders,
            previousFundingHistory,
            yearlyTimeline,
            videos,
            verificationClassification,
        };
    }
    /**
     * Read dynamic Startup Equity fee & limit parameters from CmsSetting
     */
    async getStartupFeeConfig() {
        const settings = await prisma_1.prisma.cmsSetting
            .findMany({
            where: {
                key: {
                    in: [
                        'startup_allocation_fee_percent',
                        'startup_profit_share_percent',
                        'startup_early_exit_fee_percent',
                        'startup_min_investment_usd',
                    ],
                },
            },
        })
            .catch(() => []);
        const map = {};
        settings.forEach((s) => {
            map[s.key] = s.value;
        });
        const alloc = parseFloat(map['startup_allocation_fee_percent'] || '5.0');
        const profit = parseFloat(map['startup_profit_share_percent'] || '5.0');
        const earlyExit = parseFloat(map['startup_early_exit_fee_percent'] || '5.0');
        const minInv = parseFloat(map['startup_min_investment_usd'] || '250');
        return {
            allocationFeePct: Number.isFinite(alloc) && alloc >= 0 ? alloc : 5.0,
            profitSharePct: Number.isFinite(profit) && profit >= 0 ? profit : 5.0,
            earlyExitFeePct: Number.isFinite(earlyExit) && earlyExit >= 0 ? earlyExit : 5.0,
            minInvestmentUsd: Number.isFinite(minInv) && minInv > 0 ? minInv : 250,
        };
    }
    /**
     * Calculate dynamic Investment Allocation Fee (Added On Top)
     */
    async calculateInvestmentFee(targetInvestment) {
        if (!targetInvestment || targetInvestment <= 0) {
            throw new Error('Please enter a valid investment amount.');
        }
        const feeCfg = await this.getStartupFeeConfig();
        const netDec = new decimal_js_1.default(targetInvestment);
        const ALLOCATION_FEE_PCT = new decimal_js_1.default(feeCfg.allocationFeePct);
        const allocationFeeAmount = netDec.times(ALLOCATION_FEE_PCT.dividedBy(100));
        const totalRequired = netDec.plus(allocationFeeAmount);
        return {
            investmentAmount: netDec.toFixed(2),
            allocationFeePct: ALLOCATION_FEE_PCT.toFixed(2),
            profitShareFeePct: new decimal_js_1.default(feeCfg.profitSharePct).toFixed(2),
            allocationFeeAmount: allocationFeeAmount.toFixed(2),
            totalRequired: totalRequired.toFixed(2),
            grossContribution: totalRequired.toFixed(2),
            netAmountAllocated: netDec.toFixed(2),
            feeDescription: `${feeCfg.allocationFeePct}% Platform Allocation Fee added to startup investment`,
        };
    }
    /**
     * Invest in Startup Campaign
     * Enforces:
     *  - 5% Allocation Fee Added On Top
     *  - Wallet balance deduction
     *  - Campaign funds raised & investor count increment
     *  - Double-entry ledger recording
     *  - Audited Investor Acknowledgement record (User ID, Investment ID, Timestamp, Terms Version, Lock-In & Early-Exit Terms)
     */
    async investInCampaign(userId, data) {
        await this.ensureVentureSchema();
        if (data.riskAcknowledged !== true) {
            throw new Error('You must read and acknowledge the Risk Disclosure, Lock-In Period, and Investment Terms before investing.');
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, firstName: true, lastName: true, email: true, status: true },
        });
        if (!user || user.status !== 'ACTIVE') {
            throw new Error('User account is inactive or not found.');
        }
        const campaign = await prisma_1.prisma.startupListing.findUnique({
            where: { id: data.listingId },
        });
        if (!campaign || campaign.status !== 'PUBLISHED') {
            throw new Error(`Startup campaign is currently ${campaign?.status || 'unavailable'} and is not actively open for investment.`);
        }
        if (campaign.deadline && new Date(campaign.deadline) < new Date()) {
            await prisma_1.prisma.startupListing
                .update({ where: { id: campaign.id }, data: { status: 'EXPIRED' } })
                .catch(() => { });
            throw new Error('This startup campaign has passed its closing deadline and is closed to new investments.');
        }
        const extraRows = (await prisma_1.prisma
            .$queryRawUnsafe(`SELECT commitmentPeriodMonths, earlyExitPermitted, earlyExitFeePct, earlyExitConditions, termsVersion
         FROM diw_startup_listings
         WHERE id = ?
         LIMIT 1`, campaign.id)
            .catch(() => []));
        const extraMeta = extraRows?.[0] || {};
        const feeCfgForExit = await this.getStartupFeeConfig();
        const earlyExitPermitted = Boolean(Number(extraMeta.earlyExitPermitted ?? 0) === 1);
        const rawMetaExitPct = Number(extraMeta.earlyExitFeePct ?? feeCfgForExit.earlyExitFeePct);
        const earlyExitFeePct = rawMetaExitPct === 15.0 ? feeCfgForExit.earlyExitFeePct : rawMetaExitPct;
        const termsVersion = String(data.termsVersion || extraMeta.termsVersion || 'AVR-VENTURE-TERMS-v2026.4');
        const minInv = new decimal_js_1.default(campaign.minInvestment.toString());
        const netDec = new decimal_js_1.default(new decimal_js_1.default(data.grossAmount).toFixed(8)); // Target amount allocated to startup
        if (netDec.lessThan(minInv)) {
            throw new Error(`Minimum investment for this campaign is $${minInv.toFixed(2)} USD.`);
        }
        const feeCalc = await this.calculateInvestmentFee(data.grossAmount);
        const feeDec = new decimal_js_1.default(new decimal_js_1.default(feeCalc.allocationFeeAmount).toFixed(8));
        const totalToDebit = netDec.plus(feeDec); // Target investment + platform allocation fee
        const profitShareDec = new decimal_js_1.default(feeCalc.profitShareFeePct || '5.00');
        const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
        const invRand = Math.random().toString(36).substring(2, 5).toUpperCase();
        const investmentCode = `INV-${Date.now().toString().slice(-6)}-${invRand}`;
        const acknowledgedAt = new Date();
        const commitment = await prisma_1.prisma.$transaction(async (tx) => {
            // Lock both wallet balance rows in deterministic order to prevent concurrent double-spend
            const usdRow = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, 'USD');
            const usdtRow = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, 'USDT');
            const usdAvail = new decimal_js_1.default(usdRow.availableBalance.toString());
            const usdtAvail = new decimal_js_1.default(usdtRow.availableBalance.toString());
            let debitCurrency = 'USD';
            let targetRow = usdRow;
            let currentBal = usdAvail;
            if (usdAvail.greaterThanOrEqualTo(totalToDebit)) {
                debitCurrency = 'USD';
                targetRow = usdRow;
                currentBal = usdAvail;
            }
            else if (usdtAvail.greaterThanOrEqualTo(totalToDebit)) {
                debitCurrency = 'USDT';
                targetRow = usdtRow;
                currentBal = usdtAvail;
            }
            else {
                throw new Error(`Insufficient funds. Investment requires $${totalToDebit.toFixed(2)} ($${netDec.toFixed(2)} allocated to startup + $${feeDec.toFixed(2)} (${feeCalc.allocationFeePct}% fee)). Available: $${usdAvail.toFixed(2)} USD / ${usdtAvail.toFixed(2)} USDT.`);
            }
            const balAfterNet = currentBal.minus(netDec);
            const newBal = currentBal.minus(totalToDebit);
            // 1. Deduct wallet available balance
            await tx.walletBalance.update({
                where: { id: targetRow.id },
                data: { availableBalance: newBal.toFixed(8) },
            });
            // 2. Check if investor is new to this campaign (distinct investor count) & increment funds
            const priorInvestorCommitments = await tx.investmentCommitment.count({
                where: { listingId: campaign.id, investorUserId: userId },
            });
            await tx.startupListing.update({
                where: { id: campaign.id },
                data: {
                    verifiedFundsRaised: { increment: Number(netDec.toFixed(2)) },
                    ...(priorInvestorCommitments === 0 ? { investorCount: { increment: 1 } } : {}),
                },
            });
            // 3. Create InvestmentCommitment (with lock-in end computed from round maturityDate or lockInMonths)
            const now = acknowledgedAt;
            const lockMonths = Math.max(0, Number(campaign.lockInMonths ?? 12));
            const computedLockEnd = campaign.maturityDate && new Date(campaign.maturityDate) > now
                ? new Date(campaign.maturityDate)
                : lockMonths > 0
                    ? new Date(new Date(now).setMonth(now.getMonth() + lockMonths))
                    : null;
            const initialPerfPct = Number(campaign.performancePct || 0);
            const initialVal = initialPerfPct !== 0
                ? new decimal_js_1.default(netDec.times(new decimal_js_1.default(1).plus(new decimal_js_1.default(initialPerfPct).div(100))).toFixed(2))
                : netDec;
            const inv = await tx.investmentCommitment.create({
                data: {
                    investmentCode,
                    listingId: campaign.id,
                    investorUserId: userId,
                    grossAmount: totalToDebit,
                    allocationFeePct: new decimal_js_1.default(feeCalc.allocationFeePct),
                    allocationFeeAmount: feeDec,
                    netInvestedAmount: netDec,
                    instrument: data.instrument || campaign.instrument,
                    sourceType: 'REAL_WALLET',
                    status: 'CLEARED_FUNDS',
                    currentValuation: initialVal,
                    unrealizedReturnPct: new decimal_js_1.default(initialPerfPct.toFixed(2)),
                    lockInEnd: computedLockEnd,
                    realizedProceeds: new decimal_js_1.default('0.00'),
                    returnOfCapital: new decimal_js_1.default('0.00'),
                    eligibleNetProfit: new decimal_js_1.default('0.00'),
                    profitShareFeePct: profitShareDec,
                    profitShareFeeAmount: new decimal_js_1.default('0.00'),
                    netDistributedProfit: new decimal_js_1.default('0.00'),
                    settlementReference: investmentCode,
                    notes: data.notes || `Invested in ${campaign.companyName} (${data.instrument || campaign.instrument})`,
                },
            });
            const ackPayload = {
                userId,
                userEmail: user.email,
                commitmentId: inv.id,
                investmentCode,
                listingId: campaign.id,
                companyName: campaign.companyName,
                termsVersion,
                lockInMonths: lockMonths,
                lockInEnd: computedLockEnd ? computedLockEnd.toISOString() : null,
                earlyExitPermitted,
                earlyExitFeePct,
                riskAcknowledged: true,
                termsAcknowledged: data.termsAcknowledged !== false,
                lockInAcknowledged: data.lockInAcknowledged !== false,
                earlyExitAcknowledged: data.earlyExitAcknowledged !== false,
                dueDiligenceAcknowledged: data.dueDiligenceAcknowledged !== false,
                ipAddress: data.ipAddress || null,
                userAgent: data.userAgent || null,
                acknowledgedAt: acknowledgedAt.toISOString(),
            };
            await tx
                .$executeRawUnsafe(`UPDATE diw_investment_commitments
             SET termsVersion = ?, acknowledgedAt = ?, acknowledgementPayload = ?, earlyExitPermitted = ?, earlyExitFeePct = ?
             WHERE id = ?`, termsVersion, acknowledgedAt, JSON.stringify(ackPayload), earlyExitPermitted ? 1 : 0, earlyExitFeePct, inv.id)
                .catch(() => { });
            const ackId = `ACK-${investmentCode}`;
            await tx
                .$executeRawUnsafe(`INSERT INTO diw_investment_acknowledgements
              (id, userId, commitmentId, investmentCode, listingId, termsVersion, lockInMonths, earlyExitPermitted, earlyExitFeePct,
               riskDisclosureAccepted, termsAccepted, dueDiligenceAcknowledged, ipAddress, userAgent, acknowledgedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?, ?, ?)`, ackId, userId, inv.id, investmentCode, campaign.id, termsVersion, lockMonths, earlyExitPermitted ? 1 : 0, earlyExitFeePct, data.ipAddress ? String(data.ipAddress).slice(0, 100) : null, data.userAgent ? String(data.userAgent).slice(0, 500) : null, acknowledgedAt)
                .catch(() => { });
            await tx.adminAuditLog
                .create({
                data: {
                    userId,
                    action: 'INVESTOR_TERMS_AND_RISK_ACKNOWLEDGED',
                    entity: 'InvestmentCommitment',
                    entityId: inv.id,
                    details: `Investor acknowledged ${termsVersion} (Lock-In: ${lockMonths}m, Early Exit: ${earlyExitPermitted ? `Permitted @ ${earlyExitFeePct}% fee` : 'Strict Lock-In'}) for ${campaign.companyName} | ${JSON.stringify(ackPayload)}`,
                },
            })
                .catch(() => { });
            // 4. Balanced Double-Entry Ledger Journal: Debit User Available, Credit Venture Escrow + Platform Fee Revenue
            const invJournalEntries = [
                {
                    accountId: `USER_AVAILABLE_${debitCurrency}`,
                    userId,
                    direction: 'DEBIT',
                    amount: totalToDebit.toFixed(8),
                    currency: debitCurrency,
                },
                {
                    accountId: `USER_VENTURE_ESCROW_${debitCurrency}`,
                    userId,
                    direction: 'CREDIT',
                    amount: netDec.toFixed(8),
                    currency: debitCurrency,
                },
            ];
            if (feeDec.greaterThan(0)) {
                invJournalEntries.push({
                    accountId: `PLATFORM_FEE_REVENUE_${debitCurrency}`,
                    direction: 'CREDIT',
                    amount: feeDec.toFixed(8),
                    currency: debitCurrency,
                });
            }
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `INV-JRN-${investmentCode}`,
                referenceType: client_1.JournalReferenceType.INVESTMENT_ALLOCATION,
                referenceId: investmentCode,
                notes: `Venture equity investment in ${campaign.companyName} ($${netDec.toFixed(2)} principal + $${feeDec.toFixed(2)} [${feeCalc.allocationFeePct}%] platform fee)`,
                createdBy: userId,
                entries: invJournalEntries,
            });
            // 5. Record ledger transactions (Allocation + Platform Fee)
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-${investmentCode}`,
                    userId,
                    type: client_1.TransactionType.INVESTMENT_ALLOCATION,
                    amount: netDec.toFixed(8),
                    currency: debitCurrency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: currentBal.toFixed(8),
                    balanceAfter: balAfterNet.toFixed(8),
                    idempotencyKey: `INV-ALLOC-${investmentCode}`,
                    notes: `Investment in ${campaign.companyName} (Startup Allocation: $${netDec.toFixed(2)}, ${feeCalc.allocationFeePct}% Fee: $${feeDec.toFixed(2)}, Total Debited: $${totalToDebit.toFixed(2)}, Terms: ${termsVersion})`,
                    settlementReference: investmentCode,
                },
            });
            if (feeDec.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `TX-INVF-${investmentCode.replace('INV-', '')}`,
                        userId,
                        type: client_1.TransactionType.INVESTMENT_FEE,
                        amount: feeDec.toFixed(8),
                        currency: debitCurrency,
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: balAfterNet.toFixed(8),
                        balanceAfter: newBal.toFixed(8),
                        idempotencyKey: `INV-FEE-${investmentCode}`,
                        notes: `${feeCalc.allocationFeePct}% Platform Allocation Fee for ${campaign.companyName} (${investmentCode})`,
                        settlementReference: investmentCode,
                    },
                });
            }
            return {
                ...inv,
                termsVersion,
                acknowledgedAt,
                acknowledgement: ackPayload,
            };
        }, { timeout: 45000, maxWait: 15000 });
        notification_provider_1.notificationService.sendAdminAlert(`New Venture Allocation [${commitment.investmentCode}]`, `User ${userId} committed gross $${new decimal_js_1.default(commitment.grossAmount.toString()).toFixed(2)} (Net: $${new decimal_js_1.default(commitment.netInvestedAmount.toString()).toFixed(2)}, Fee: $${new decimal_js_1.default(commitment.allocationFeeAmount.toString()).toFixed(2)}, Terms: ${termsVersion}) into listing ${data.listingId}.`, {
            investmentCode: commitment.investmentCode,
            userId,
            listingId: data.listingId,
            grossAmount: commitment.grossAmount.toString(),
            termsVersion,
        }).catch(() => { });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: commitment.investmentCode,
            userId,
            userEmail: user.email,
            userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
            category: 'STARTUP_INVESTMENT',
            action: 'INVEST',
            asset: 'USD',
            amount: new decimal_js_1.default(commitment.netInvestedAmount.toString()).toFixed(2),
            fiatValueUsd: new decimal_js_1.default(commitment.grossAmount.toString()).toFixed(2),
            feeAmount: new decimal_js_1.default(commitment.allocationFeeAmount.toString()).toFixed(2),
            feeCurrency: 'USD',
            status: 'COMPLETED',
            paymentStatus: 'CLEARED_FUNDS',
            lifecycleStage: 'Startup Allocation Cleared & Escrow Locked',
            balanceDelta: `-$${new decimal_js_1.default(commitment.grossAmount.toString()).toFixed(2)} USD (Net $${new decimal_js_1.default(commitment.netInvestedAmount.toString()).toFixed(2)} + Fee $${new decimal_js_1.default(commitment.allocationFeeAmount.toString()).toFixed(2)})`,
            paymentMethod: 'WALLET_ESCROW',
            edgeCaseFlag: 'NONE',
            summary: `Startup Investment (${commitment.investmentCode}): ${user.email} allocated $${new decimal_js_1.default(commitment.netInvestedAmount.toString()).toFixed(2)} to ${campaign.companyName}`,
            metadata: { listingId: campaign.id, companyName: campaign.companyName, termsVersion },
        })
            .catch(() => { });
        return commitment;
    }
    /**
     * Calculate Lock-In & Early-Exit / Maturity Redemption Quote for a Startup Investment Commitment
     */
    async getCommitmentExitQuote(commitmentId, requesterUserId, isAdmin = false) {
        await this.ensureVentureSchema();
        const commitment = await prisma_1.prisma.investmentCommitment.findUnique({
            where: { id: commitmentId },
        });
        if (!commitment) {
            throw new Error('Startup investment commitment not found.');
        }
        if (!isAdmin && requesterUserId && commitment.investorUserId !== requesterUserId) {
            throw new Error('Unauthorized: You do not own this startup investment commitment.');
        }
        const listing = await prisma_1.prisma.startupListing.findUnique({
            where: { id: commitment.listingId },
        });
        const extraListingRows = (await prisma_1.prisma
            .$queryRawUnsafe(`SELECT commitmentPeriodMonths, earlyExitPermitted, earlyExitFeePct, earlyExitConditions, exitConditions, termsVersion
         FROM diw_startup_listings
         WHERE id = ?
         LIMIT 1`, commitment.listingId)
            .catch(() => []));
        const listingExtra = extraListingRows?.[0] || {};
        const extraCommitRows = (await prisma_1.prisma
            .$queryRawUnsafe(`SELECT termsVersion, acknowledgedAt, acknowledgementPayload, earlyExitPermitted, earlyExitFeePct
         FROM diw_investment_commitments
         WHERE id = ?
         LIMIT 1`, commitment.id)
            .catch(() => []));
        const commitExtra = extraCommitRows?.[0] || {};
        const now = new Date();
        const lockInMonths = Math.max(0, Number(listing?.lockInMonths ?? 12));
        const commitmentPeriodMonths = Math.max(lockInMonths, Number(listingExtra.commitmentPeriodMonths ?? (lockInMonths || 12)));
        const startDate = new Date(commitment.createdAt);
        const lockInEndDate = commitment.lockInEnd
            ? new Date(commitment.lockInEnd)
            : listing?.maturityDate
                ? new Date(listing.maturityDate)
                : lockInMonths > 0
                    ? new Date(new Date(startDate).setMonth(startDate.getMonth() + lockInMonths))
                    : startDate;
        const isLockInComplete = now >= lockInEndDate;
        const daysRemaining = isLockInComplete
            ? 0
            : Math.max(1, Math.ceil((lockInEndDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
        const feeCfg = await this.getStartupFeeConfig();
        const earlyExitPermitted = Boolean(Number(commitExtra.earlyExitPermitted ?? listingExtra.earlyExitPermitted ?? 0) === 1);
        const rawCommitExitPct = Number(commitExtra.earlyExitFeePct ?? listingExtra.earlyExitFeePct ?? feeCfg.earlyExitFeePct);
        const earlyExitFeePct = !Number.isFinite(rawCommitExitPct) || rawCommitExitPct === 15.0
            ? feeCfg.earlyExitFeePct
            : rawCommitExitPct;
        const netInvested = new decimal_js_1.default(commitment.netInvestedAmount.toString());
        const isAlreadyExited = String(commitment.status || '').toUpperCase() === 'EXITED';
        let applicableEarlyExitFee = new decimal_js_1.default(0);
        let estimatedNetPayout = netInvested;
        let canInvestorExitNow = false;
        let exitMode = 'LOCKED_NOT_PERMITTED';
        let statusMessage = '';
        let deductionReason = '0% Startup Maturity Redemption (Lock-In Completed)';
        if (isAlreadyExited) {
            exitMode = 'ALREADY_EXITED';
            canInvestorExitNow = false;
            statusMessage = 'This startup investment has already been exited and settled.';
            deductionReason = 'Already exited and settled';
        }
        else if (isLockInComplete) {
            exitMode = 'MATURED_EXIT';
            canInvestorExitNow = true;
            applicableEarlyExitFee = new decimal_js_1.default(0);
            estimatedNetPayout = netInvested;
            statusMessage = 'Lock-in period completed. Eligible for standard maturity redemption with 0% early-exit penalty.';
            deductionReason = '0% Deduction — Standard Startup Maturity Redemption (Lock-in period completed)';
        }
        else if (earlyExitPermitted) {
            exitMode = 'EARLY_EXIT_WITH_FEE';
            canInvestorExitNow = true;
            applicableEarlyExitFee = new decimal_js_1.default(netInvested.times(new decimal_js_1.default(earlyExitFeePct).div(100)).toFixed(2));
            estimatedNetPayout = decimal_js_1.default.max(new decimal_js_1.default(0), netInvested.minus(applicableEarlyExitFee));
            deductionReason = `${earlyExitFeePct.toFixed(2)}% Startup Investment Early-Exit Deduction (withdrawn before ${lockInEndDate.toISOString().slice(0, 10)})`;
            statusMessage = `Investment is within its ${lockInMonths}-month lock-in (${daysRemaining} days remaining until ${lockInEndDate
                .toISOString()
                .slice(0, 10)}). Early exit is permitted subject to a ${earlyExitFeePct.toFixed(2)}% early-exit fee ($${applicableEarlyExitFee.toFixed(2)}).`;
        }
        else {
            exitMode = 'LOCKED_NOT_PERMITTED';
            canInvestorExitNow = false;
            applicableEarlyExitFee = new decimal_js_1.default(0);
            estimatedNetPayout = new decimal_js_1.default(0);
            deductionReason = `Strict ${lockInMonths}-Month Lock-In (Early exit not permitted prior to ${lockInEndDate.toISOString().slice(0, 10)})`;
            statusMessage = `Redemption Locked: This investment has a strict ${lockInMonths}-month lock-in period until ${lockInEndDate
                .toISOString()
                .slice(0, 10)} (${daysRemaining} days remaining). Early withdrawal is not permitted under the investment terms.`;
        }
        return {
            commitmentId: commitment.id,
            investmentCode: commitment.investmentCode,
            listingId: commitment.listingId,
            companyName: listing?.companyName || 'Startup Venture',
            status: commitment.status,
            startDate: startDate.toISOString(),
            lockInMonths,
            commitmentPeriodMonths,
            eligibleExitDate: lockInEndDate.toISOString(),
            isLockInComplete,
            daysRemaining,
            earlyExitPermitted,
            earlyExitFeePct: Number(earlyExitFeePct.toFixed(2)),
            earlyExitConditions: listingExtra.earlyExitConditions ||
                (earlyExitPermitted
                    ? `Early exit permitted with a ${earlyExitFeePct.toFixed(2)}% early-exit fee deducted from principal.`
                    : `Strict ${lockInMonths}-month lock-in. Early withdrawal is not permitted before ${lockInEndDate
                        .toISOString()
                        .slice(0, 10)}.`),
            netInvestedAmount: Number(netInvested.toFixed(2)),
            applicableEarlyExitFee: Number(applicableEarlyExitFee.toFixed(2)),
            estimatedNetPayout: Number(estimatedNetPayout.toFixed(2)),
            grossAmount: Number(netInvested.toFixed(2)),
            applicableDeduction: Number(applicableEarlyExitFee.toFixed(2)),
            deductionPercentage: isLockInComplete ? 0 : Number(earlyExitFeePct.toFixed(2)),
            netAmountReceived: Number(estimatedNetPayout.toFixed(2)),
            deductionReason,
            canInvestorExitNow,
            exitMode,
            statusMessage,
            termsVersion: commitExtra.termsVersion || listingExtra.termsVersion || 'AVR-VENTURE-TERMS-v2026.4',
            acknowledgedAt: commitExtra.acknowledgedAt || commitment.createdAt,
        };
    }
    /**
     * Execute Investor or Admin Redemption / Early Exit for a Single Commitment
     * Enforces strict backend lock-in and early-exit validation + audit trail
     */
    async redeemOrEarlyExitCommitment(params) {
        const isAdmin = Boolean(params.isAdmin);
        const quote = await this.getCommitmentExitQuote(params.commitmentId, params.requesterUserId, isAdmin);
        if (quote.exitMode === 'ALREADY_EXITED') {
            throw new Error('This startup investment commitment has already been exited and settled.');
        }
        const isForcedAdminOverride = isAdmin && !quote.isLockInComplete && Boolean(params.overrideLockIn);
        if (!quote.isLockInComplete) {
            if (!quote.earlyExitPermitted && !isForcedAdminOverride) {
                throw new Error(isAdmin
                    ? `Lock-In Protection: Commitment ${quote.investmentCode} is locked until ${quote.eligibleExitDate.slice(0, 10)} (${quote.daysRemaining} days remaining) and early exit is not permitted under product terms. To force an administrative override, enable overrideLockIn and supply a mandatory audit reason.`
                    : quote.statusMessage);
            }
            if (isForcedAdminOverride) {
                if (!params.overrideReason || String(params.overrideReason).trim().length < 10) {
                    throw new Error('Admin Lock-In Override requires an explicit audit reason of at least 10 characters.');
                }
            }
            else if (quote.earlyExitPermitted && params.confirmEarlyExitFee !== true) {
                throw new Error(`Early exit before ${quote.eligibleExitDate.slice(0, 10)} incurs a ${quote.earlyExitFeePct}% early-exit fee ($${quote.applicableEarlyExitFee.toFixed(2)}). Please confirm the early-exit fee deduction to proceed.`);
            }
        }
        const commitment = await prisma_1.prisma.investmentCommitment.findUnique({
            where: { id: params.commitmentId },
        });
        if (!commitment) {
            throw new Error('Startup investment commitment not found.');
        }
        const netInvested = new decimal_js_1.default(commitment.netInvestedAmount.toString());
        const feeAmount = isForcedAdminOverride
            ? new decimal_js_1.default(0)
            : new decimal_js_1.default(quote.applicableEarlyExitFee.toFixed(2));
        const netPayout = decimal_js_1.default.max(new decimal_js_1.default(0), netInvested.minus(feeAmount));
        const settleRef = `EXIT-${commitment.investmentCode}-${Date.now().toString().slice(-5)}`;
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const wallet = await ledger_service_1.ledgerService.ensureWallet(commitment.investorUserId);
            const usdRow = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, 'USD');
            const balBefore = new decimal_js_1.default(usdRow.availableBalance.toString());
            const balAfter = balBefore.plus(netPayout);
            await tx.walletBalance.update({
                where: { id: usdRow.id },
                data: { availableBalance: balAfter.toFixed(8) },
            });
            const updatedCommitment = await tx.investmentCommitment.update({
                where: { id: commitment.id },
                data: {
                    status: 'EXITED',
                    maturedAt: new Date(),
                    realizedProceeds: { increment: Number(netPayout.toFixed(2)) },
                    returnOfCapital: { increment: Number(netPayout.toFixed(2)) },
                    settlementReference: settleRef,
                    notes: `${commitment.notes || ''} | ${isForcedAdminOverride
                        ? `[ADMIN LOCK-IN OVERRIDE EXIT: ${params.overrideReason}]`
                        : quote.isLockInComplete
                            ? `[MATURED REDEMPTION: $${netPayout.toFixed(2)}]`
                            : `[EARLY EXIT WITH ${quote.earlyExitFeePct}% FEE (-$${feeAmount.toFixed(2)}) -> NET $${netPayout.toFixed(2)}]`}`.trim(),
                },
            });
            // Decrement active campaign verifiedFundsRaised if early exit before round close
            await tx.startupListing
                .update({
                where: { id: commitment.listingId },
                data: {
                    verifiedFundsRaised: {
                        decrement: Math.min(Number(netInvested.toFixed(2)), Number(netInvested.toFixed(2))),
                    },
                },
            })
                .catch(() => { });
            const journalEntries = [
                {
                    accountId: 'USER_VENTURE_ESCROW_USD',
                    userId: commitment.investorUserId,
                    direction: 'DEBIT',
                    amount: netInvested.toFixed(8),
                    currency: 'USD',
                },
                {
                    accountId: 'USER_AVAILABLE_USD',
                    userId: commitment.investorUserId,
                    direction: 'CREDIT',
                    amount: netPayout.toFixed(8),
                    currency: 'USD',
                },
            ];
            if (feeAmount.greaterThan(0)) {
                journalEntries.push({
                    accountId: 'PLATFORM_FEE_REVENUE_USD',
                    direction: 'CREDIT',
                    amount: feeAmount.toFixed(8),
                    currency: 'USD',
                });
            }
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `JRN-${settleRef}`,
                referenceType: client_1.JournalReferenceType.INVESTMENT_ALLOCATION,
                referenceId: settleRef,
                notes: isForcedAdminOverride
                    ? `Admin override early exit for ${commitment.investmentCode} (${quote.companyName}): ${params.overrideReason}`
                    : quote.isLockInComplete
                        ? `Matured startup investment redemption for ${commitment.investmentCode} (${quote.companyName})`
                        : `Early exit for ${commitment.investmentCode} (${quote.companyName}) with ${quote.earlyExitFeePct}% early-exit fee ($${feeAmount.toFixed(2)})`,
                createdBy: params.requesterUserId,
                entries: journalEntries,
            });
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-${settleRef}`,
                    userId: commitment.investorUserId,
                    type: client_1.TransactionType.INVESTMENT_DISTRIBUTION,
                    amount: netPayout.toFixed(8),
                    currency: 'USD',
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: balBefore.toFixed(8),
                    balanceAfter: balAfter.toFixed(8),
                    idempotencyKey: `TX-IDEMP-${settleRef}`,
                    notes: isForcedAdminOverride
                        ? `Admin Override Exit: ${quote.companyName} (${commitment.investmentCode}) — Reason: ${params.overrideReason}`
                        : quote.isLockInComplete
                            ? `Maturity Redemption: ${quote.companyName} (${commitment.investmentCode})`
                            : `Early Exit Settlement: ${quote.companyName} (${commitment.investmentCode}) — Gross $${netInvested.toFixed(2)} less ${quote.earlyExitFeePct}% early-exit deduction ($${feeAmount.toFixed(2)}) = Net $${netPayout.toFixed(2)}`,
                    settlementReference: settleRef,
                },
            });
            if (feeAmount.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `TX-INVEXITF-${settleRef.replace(/^EXIT-/, '')}`,
                        userId: commitment.investorUserId,
                        type: client_1.TransactionType.INVESTMENT_FEE,
                        amount: feeAmount.toFixed(8),
                        currency: 'USD',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: balAfter.toFixed(8),
                        balanceAfter: balAfter.toFixed(8),
                        idempotencyKey: `TX-IDEMP-FEE-${settleRef}`,
                        notes: `${quote.earlyExitFeePct}% Startup Early-Exit Deduction on ${quote.companyName} (${commitment.investmentCode}) | Gross: $${netInvested.toFixed(2)} | Deduction: $${feeAmount.toFixed(2)} | Net Received: $${netPayout.toFixed(2)}`,
                        settlementReference: settleRef,
                    },
                });
            }
            await tx.adminAuditLog.create({
                data: {
                    userId: params.requesterUserId,
                    action: isForcedAdminOverride
                        ? 'ADMIN_LOCKED_INVESTMENT_EXIT_OVERRIDE'
                        : quote.isLockInComplete
                            ? 'INVESTMENT_MATURITY_REDEMPTION'
                            : 'INVESTMENT_EARLY_EXIT_WITH_FEE',
                    entity: 'InvestmentCommitment',
                    entityId: commitment.id,
                    details: `${isForcedAdminOverride
                        ? String(params.overrideReason).trim()
                        : quote.isLockInComplete
                            ? `Standard maturity redemption after ${quote.lockInMonths}-month lock-in`
                            : `Investor early exit with ${quote.earlyExitFeePct}% fee ($${feeAmount.toFixed(2)})`} | ${JSON.stringify({
                        investmentCode: commitment.investmentCode,
                        companyName: quote.companyName,
                        netInvestedAmount: netInvested.toFixed(2),
                        earlyExitFeeAmount: feeAmount.toFixed(2),
                        netPayoutCredited: netPayout.toFixed(2),
                        eligibleExitDate: quote.eligibleExitDate,
                        isLockInComplete: quote.isLockInComplete,
                        isForcedAdminOverride,
                        settleRef,
                    })}`,
                },
            });
            const deductionReason = isForcedAdminOverride
                ? `0% Deduction — Admin Lock-In Override (${params.overrideReason})`
                : quote.isLockInComplete
                    ? '0% Deduction — Standard Startup Maturity Redemption (Lock-In Completed)'
                    : `${quote.earlyExitFeePct.toFixed(2)}% Startup Investment Early-Exit Deduction`;
            return {
                commitment: updatedCommitment,
                netInvestedAmount: Number(netInvested.toFixed(2)),
                earlyExitFeeAmount: Number(feeAmount.toFixed(2)),
                netPayoutCredited: Number(netPayout.toFixed(2)),
                grossAmount: Number(netInvested.toFixed(2)),
                applicableDeduction: Number(feeAmount.toFixed(2)),
                deductionPercentage: isForcedAdminOverride || quote.isLockInComplete ? 0 : Number(quote.earlyExitFeePct.toFixed(2)),
                netAmountReceived: Number(netPayout.toFixed(2)),
                deductionReason,
                settlementReference: settleRef,
                exitMode: isForcedAdminOverride ? 'ADMIN_OVERRIDE_EXIT' : quote.exitMode,
            };
        }, { timeout: 30000 });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: result.settlementReference,
            userId: commitment.investorUserId,
            category: 'STARTUP_INVESTMENT',
            action: 'REDEMPTION',
            asset: 'USD',
            amount: result.netAmountReceived.toFixed(2),
            fiatValueUsd: result.netAmountReceived.toFixed(2),
            feeAmount: result.applicableDeduction.toFixed(2),
            feeCurrency: 'USD',
            status: 'COMPLETED',
            paymentStatus: 'SETTLED',
            lifecycleStage: result.exitMode === 'ADMIN_OVERRIDE_EXIT'
                ? 'Admin Override Exit Settled'
                : result.deductionPercentage > 0
                    ? 'Early Exit Settled (Fee Deducted)'
                    : 'Maturity Redemption Settled',
            balanceDelta: `+$${result.netAmountReceived.toFixed(2)} USD`,
            paymentMethod: 'WALLET_BALANCE',
            edgeCaseFlag: 'NONE',
            summary: `${quote.companyName} (${commitment.investmentCode}) exited: Gross $${result.grossAmount.toFixed(2)} | Fee $${result.applicableDeduction.toFixed(2)} | Net +$${result.netAmountReceived.toFixed(2)} USD`,
            metadata: { commitmentId: commitment.id, exitMode: result.exitMode },
        })
            .catch(() => { });
        return result;
    }
    /**
     * Apply for Funding (Fund Seeker Registration Wizard)
     */
    async applyForFunding(userId, data) {
        await this.ensureVentureSchema();
        const categories = (0, startupCategories_1.parseCategoryList)(data.categories, data.industry);
        if (categories.length === 0) {
            throw new Error('Please select at least one startup category / industry sector.');
        }
        const primaryIndustry = categories[0];
        const resolvedInstrument = data.instrument ||
            (data.fundingType === 'DEBT_LOAN'
                ? 'DEBT'
                : data.fundingType === 'HYBRID_OTHER'
                    ? 'REVENUE_SHARE'
                    : 'SAFE');
        const slug = data.companyName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') +
            '-' +
            Date.now().toString().slice(-4);
        const deadline = new Date();
        deadline.setDate(deadline.getDate() + 60); // 60-day campaign
        const feeCfg = await this.getStartupFeeConfig();
        const lockMonths = Math.max(1, Number(data.lockInMonths ?? 24));
        const commitMonths = Math.max(lockMonths, Number(data.commitmentPeriodMonths ?? lockMonths));
        const computedMaturity = data.maturityDate
            ? new Date(data.maturityDate)
            : new Date(new Date().setMonth(new Date().getMonth() + lockMonths));
        const listing = await prisma_1.prisma.startupListing.create({
            data: {
                slug,
                companyName: data.companyName,
                tagline: data.tagline,
                country: data.country,
                countryCode: (data.countryCode || 'AE').toUpperCase(),
                city: data.city,
                industry: primaryIndustry,
                stage: data.stage || 'SEED',
                instrument: resolvedInstrument,
                valuation: new decimal_js_1.default(data.valuation || 1000000),
                fundingTarget: new decimal_js_1.default(data.fundingTarget || 100000),
                minInvestment: new decimal_js_1.default(data.minInvestment || feeCfg.minInvestmentUsd || 250),
                lockInMonths: lockMonths,
                maturityDate: computedMaturity,
                deadline,
                status: 'PENDING_REVIEW',
                dueDiligenceStatus: 'UNDER_REVIEW',
                pitchOverview: data.pitchOverview,
                problemSolution: data.problemSolution || null,
                businessModel: data.businessModel || null,
                marketOpportunity: data.marketOpportunity || null,
                useOfFunds: data.useOfFunds ? JSON.stringify(data.useOfFunds) : null,
                founders: data.founders ? JSON.stringify(data.founders) : null,
                pitchDeckUrl: data.pitchDeckUrl || null,
                supportingDocuments: data.supportingDocuments ? JSON.stringify(data.supportingDocuments) : null,
                officialLinks: data.officialLinks ? JSON.stringify(data.officialLinks) : null,
                riskFactors: data.riskFactors || null,
                fundSeekerUserId: userId,
            },
        });
        const startupFeeCfg = await this.getStartupFeeConfig();
        const resolvedEarlyExitFeePct = Number(data.earlyExitFeePct !== undefined && data.earlyExitFeePct !== null
            ? data.earlyExitFeePct
            : startupFeeCfg.earlyExitFeePct);
        await prisma_1.prisma
            .$executeRawUnsafe(`UPDATE diw_startup_listings
         SET categories = ?,
             commitmentPeriodMonths = ?,
             earlyExitPermitted = ?,
             earlyExitFeePct = ?,
             earlyExitConditions = ?,
             exitConditions = ?,
             distributionStructure = ?,
             previousFundingHistory = ?,
             yearlyTimeline = ?,
             videos = ?
         WHERE id = ?`, JSON.stringify(categories), commitMonths, data.earlyExitPermitted ? 1 : 0, Number.isFinite(resolvedEarlyExitFeePct) && resolvedEarlyExitFeePct >= 0 ? resolvedEarlyExitFeePct : 5.0, data.earlyExitConditions || null, data.exitConditions || null, data.distributionStructure || null, data.previousFundingHistory ? JSON.stringify(data.previousFundingHistory) : null, data.yearlyTimeline ? JSON.stringify(data.yearlyTimeline) : null, data.videos ? JSON.stringify(data.videos) : null, listing.id)
            .catch(() => { });
        notification_provider_1.notificationService
            .sendAdminAlert(`New Startup Funding Application [${listing.companyName}]`, `Founder user ${userId} submitted ${listing.companyName} (${listing.country}, Target: $${Number(data.fundingTarget || 0).toLocaleString()}, Lock-In: ${lockMonths}m) for due-diligence review.`, { listingId: listing.id, slug: listing.slug, companyName: listing.companyName, userId })
            .catch(() => { });
        return this.getCampaignBySlug(listing.slug, userId);
    }
    /**
     * Update Startup Profile by Founder or Admin (Funding History, Timeline, Documents, External Links, Videos, Terms)
     */
    async updateFounderStartupProfile(userId, listingId, isAdmin, data) {
        await this.ensureVentureSchema();
        const existing = await prisma_1.prisma.startupListing.findUnique({ where: { id: listingId } });
        if (!existing) {
            throw new Error('Startup listing not found.');
        }
        if (!isAdmin && existing.fundSeekerUserId !== userId) {
            throw new Error('Unauthorized: Only the startup founder or an Administrator can update this profile.');
        }
        const prismaPatch = {};
        if (data.companyName !== undefined)
            prismaPatch.companyName = String(data.companyName).trim();
        if (data.tagline !== undefined)
            prismaPatch.tagline = String(data.tagline).trim();
        if (data.businessModel !== undefined)
            prismaPatch.businessModel = String(data.businessModel);
        if (data.pitchOverview !== undefined)
            prismaPatch.pitchOverview = String(data.pitchOverview);
        if (data.problemSolution !== undefined)
            prismaPatch.problemSolution = String(data.problemSolution);
        if (data.marketOpportunity !== undefined)
            prismaPatch.marketOpportunity = String(data.marketOpportunity);
        if (data.riskFactors !== undefined)
            prismaPatch.riskFactors = String(data.riskFactors);
        if (data.termsAndNotes !== undefined)
            prismaPatch.termsAndNotes = String(data.termsAndNotes);
        if (data.minInvestment !== undefined)
            prismaPatch.minInvestment = new decimal_js_1.default(Number(data.minInvestment));
        if (data.lockInMonths !== undefined)
            prismaPatch.lockInMonths = Math.max(0, Number(data.lockInMonths));
        if (data.maturityDate !== undefined) {
            prismaPatch.maturityDate = data.maturityDate ? new Date(data.maturityDate) : null;
        }
        if (data.founders !== undefined) {
            prismaPatch.founders = typeof data.founders === 'string' ? data.founders : JSON.stringify(data.founders);
        }
        if (data.useOfFunds !== undefined) {
            prismaPatch.useOfFunds = typeof data.useOfFunds === 'string' ? data.useOfFunds : JSON.stringify(data.useOfFunds);
        }
        if (data.supportingDocuments !== undefined) {
            prismaPatch.supportingDocuments =
                typeof data.supportingDocuments === 'string'
                    ? data.supportingDocuments
                    : JSON.stringify(data.supportingDocuments);
        }
        if (data.officialLinks !== undefined) {
            prismaPatch.officialLinks =
                typeof data.officialLinks === 'string' ? data.officialLinks : JSON.stringify(data.officialLinks);
        }
        if (Object.keys(prismaPatch).length > 0) {
            await prisma_1.prisma.startupListing.update({
                where: { id: listingId },
                data: prismaPatch,
            });
        }
        const rawSets = [];
        const rawParams = [];
        if (data.commitmentPeriodMonths !== undefined) {
            rawSets.push('commitmentPeriodMonths = ?');
            rawParams.push(Math.max(0, Number(data.commitmentPeriodMonths)));
        }
        if (data.earlyExitPermitted !== undefined) {
            rawSets.push('earlyExitPermitted = ?');
            rawParams.push(data.earlyExitPermitted ? 1 : 0);
        }
        if (data.earlyExitFeePct !== undefined) {
            rawSets.push('earlyExitFeePct = ?');
            rawParams.push(Number(data.earlyExitFeePct));
        }
        if (data.earlyExitConditions !== undefined) {
            rawSets.push('earlyExitConditions = ?');
            rawParams.push(data.earlyExitConditions || null);
        }
        if (data.exitConditions !== undefined) {
            rawSets.push('exitConditions = ?');
            rawParams.push(data.exitConditions || null);
        }
        if (data.distributionStructure !== undefined) {
            rawSets.push('distributionStructure = ?');
            rawParams.push(data.distributionStructure || null);
        }
        if (data.previousFundingHistory !== undefined) {
            rawSets.push('previousFundingHistory = ?');
            rawParams.push(typeof data.previousFundingHistory === 'string'
                ? data.previousFundingHistory
                : JSON.stringify(data.previousFundingHistory));
        }
        if (data.yearlyTimeline !== undefined) {
            rawSets.push('yearlyTimeline = ?');
            rawParams.push(typeof data.yearlyTimeline === 'string'
                ? data.yearlyTimeline
                : JSON.stringify(data.yearlyTimeline));
        }
        if (data.videos !== undefined) {
            rawSets.push('videos = ?');
            rawParams.push(typeof data.videos === 'string' ? data.videos : JSON.stringify(data.videos));
        }
        if (data.verificationClassification !== undefined && isAdmin) {
            rawSets.push('verificationClassification = ?');
            rawParams.push(typeof data.verificationClassification === 'string'
                ? data.verificationClassification
                : JSON.stringify(data.verificationClassification));
        }
        if (rawSets.length > 0) {
            await prisma_1.prisma
                .$executeRawUnsafe(`UPDATE diw_startup_listings SET ${rawSets.join(', ')} WHERE id = ?`, ...rawParams, listingId)
                .catch(() => { });
        }
        return this.getCampaignBySlug(existing.slug, userId);
    }
    /**
     * Toggle Watchlist
     */
    async toggleWatchlist(userId, listingId) {
        const existing = await prisma_1.prisma.investmentWatchlist.findUnique({
            where: { userId_listingId: { userId, listingId } },
        });
        if (existing) {
            await prisma_1.prisma.investmentWatchlist.delete({
                where: { id: existing.id },
            });
            return { watchlisted: false, message: 'Removed from watchlist.' };
        }
        else {
            await prisma_1.prisma.investmentWatchlist.create({
                data: { userId, listingId },
            });
            return { watchlisted: true, message: 'Saved to your watchlist.' };
        }
    }
    /**
     * Submit Inquiry / Request Intro / Express Interest
     */
    async submitInquiry(userId, data) {
        const inquiry = await prisma_1.prisma.investmentInquiry.create({
            data: {
                listingId: data.listingId,
                investorUserId: userId,
                type: data.type || 'QUESTION',
                subject: data.subject,
                message: data.message,
            },
        });
        notification_provider_1.notificationService.sendAdminAlert(`New Venture Investor Inquiry [${data.type || 'QUESTION'}]`, `Investor ${userId} submitted inquiry "${data.subject}" on listing ${data.listingId}: ${data.message.slice(0, 200)}`, { inquiryId: inquiry.id, listingId: data.listingId, investorUserId: userId, subject: data.subject }).catch(() => { });
        return inquiry;
    }
    /**
     * Get Personalised Investor Dashboard
     * Implements exact fee and profit-sharing reporting:
     *  - Gross contribution
     *  - 5% allocation fee
     *  - Net amount invested
     *  - Realized proceeds
     *  - 5% profit-share fee (only on realized profit!)
     *  - Net profit payable to investor
     */
    async getInvestorDashboard(userId) {
        await this.ensureVentureSchema();
        // Fetch raw rows without required Prisma listing includes so orphaned listingId records cannot crash the dashboard.
        const [rawCommitments, rawWatchlist, rawInquiries] = await Promise.all([
            prisma_1.prisma.investmentCommitment.findMany({
                where: {
                    investorUserId: userId,
                    sourceType: { not: 'ADMIN_DISPLAY_MOCK' },
                },
                orderBy: { createdAt: 'desc' },
            }),
            prisma_1.prisma.investmentWatchlist.findMany({
                where: { userId },
                orderBy: { createdAt: 'desc' },
            }),
            prisma_1.prisma.investmentInquiry.findMany({
                where: { investorUserId: userId },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        const referencedListingIds = Array.from(new Set([
            ...rawCommitments.map((c) => c.listingId),
            ...rawWatchlist.map((w) => w.listingId),
            ...rawInquiries.map((i) => i.listingId),
        ].filter(Boolean)));
        const referencedListings = referencedListingIds.length > 0
            ? await prisma_1.prisma.startupListing
                .findMany({
                where: { id: { in: referencedListingIds } },
            })
                .catch(() => [])
            : [];
        const listingById = new Map(referencedListings.map((l) => [l.id, l]));
        const extraListingMetaRows = referencedListingIds.length > 0
            ? (await prisma_1.prisma
                .$queryRawUnsafe(`SELECT id, commitmentPeriodMonths, earlyExitPermitted, earlyExitFeePct, earlyExitConditions, exitConditions, distributionStructure, termsVersion
               FROM diw_startup_listings`)
                .catch(() => []))
            : [];
        const extraListingMetaById = new Map(extraListingMetaRows.map((m) => [String(m.id), m]));
        const extraCommitMetaRows = rawCommitments.length > 0
            ? (await prisma_1.prisma
                .$queryRawUnsafe(`SELECT id, termsVersion, acknowledgedAt, acknowledgementPayload, earlyExitPermitted, earlyExitFeePct
               FROM diw_investment_commitments
               WHERE investorUserId = ?`, userId)
                .catch(() => []))
            : [];
        const extraCommitMetaById = new Map(extraCommitMetaRows.map((m) => [String(m.id), m]));
        const commitments = rawCommitments.map((c) => ({
            ...c,
            listing: listingById.get(c.listingId) || null,
        }));
        const watchlist = rawWatchlist
            .map((w) => ({
            ...w,
            listing: listingById.get(w.listingId) || null,
        }))
            .filter((w) => Boolean(w.listing));
        const inquiries = rawInquiries.map((inq) => {
            const l = listingById.get(inq.listingId);
            return {
                ...inq,
                listing: l ? { id: l.id, companyName: l.companyName, slug: l.slug } : null,
            };
        });
        // Ledger Totals
        let totalGrossCommitted = new decimal_js_1.default(0);
        let totalAllocationFees = new decimal_js_1.default(0);
        let totalNetInvested = new decimal_js_1.default(0);
        let totalRealizedProceeds = new decimal_js_1.default(0);
        let totalEligibleNetProfit = new decimal_js_1.default(0);
        let totalProfitShareFees = new decimal_js_1.default(0);
        let totalNetDistributedProfit = new decimal_js_1.default(0);
        for (const c of commitments) {
            totalGrossCommitted = totalGrossCommitted.plus(new decimal_js_1.default(c.grossAmount.toString()));
            totalAllocationFees = totalAllocationFees.plus(new decimal_js_1.default(c.allocationFeeAmount.toString()));
            totalNetInvested = totalNetInvested.plus(new decimal_js_1.default(c.netInvestedAmount.toString()));
            totalRealizedProceeds = totalRealizedProceeds.plus(new decimal_js_1.default(c.realizedProceeds.toString()));
            totalEligibleNetProfit = totalEligibleNetProfit.plus(new decimal_js_1.default(c.eligibleNetProfit.toString()));
            totalProfitShareFees = totalProfitShareFees.plus(new decimal_js_1.default(c.profitShareFeeAmount.toString()));
            totalNetDistributedProfit = totalNetDistributedProfit.plus(new decimal_js_1.default(c.netDistributedProfit.toString()));
        }
        const feeCfg = await this.getStartupFeeConfig();
        return {
            summary: {
                totalInvestmentsCount: commitments.length,
                totalGrossCommitted: totalGrossCommitted.toFixed(2),
                totalAllocationFees: totalAllocationFees.toFixed(2),
                totalNetInvested: totalNetInvested.toFixed(2),
                totalRealizedProceeds: totalRealizedProceeds.toFixed(2),
                totalEligibleNetProfit: totalEligibleNetProfit.toFixed(2),
                totalProfitShareFees: totalProfitShareFees.toFixed(2),
                totalNetDistributedProfit: totalNetDistributedProfit.toFixed(2),
                feeRules: {
                    allocationFeePct: `${feeCfg.allocationFeePct}%`,
                    profitShareFeePct: `${feeCfg.profitSharePct}%`,
                    profitShareBasis: 'Eligible net realized profit only (no fees on unrealized valuation)',
                },
            },
            commitments: commitments.map((c) => {
                const netNum = Number(c.netInvestedAmount);
                const rawCurVal = c.currentValuation ? Number(c.currentValuation) : netNum;
                const rawRetPct = c.unrealizedReturnPct ? Number(c.unrealizedReturnPct) : 0;
                const listingVal = c.listing?.valuation ? Number(c.listing.valuation) : 0;
                // Guard legacy rows created when currentValuation mistakenly stored company valuation instead of investor holding value
                const normalizedHoldingVal = rawRetPct === 0 && listingVal > 0 && rawCurVal === listingVal && netNum < listingVal
                    ? netNum
                    : rawCurVal;
                const lockMonths = Number(c.listing?.lockInMonths ?? 12);
                const lockEnd = c.lockInEnd ||
                    c.listing?.maturityDate ||
                    (lockMonths > 0
                        ? new Date(new Date(c.createdAt).setMonth(new Date(c.createdAt).getMonth() + lockMonths))
                        : null);
                const now = new Date();
                const isLockInEnded = lockEnd ? now >= new Date(lockEnd) : true;
                const daysRemaining = lockEnd && !isLockInEnded
                    ? Math.max(0, Math.ceil((new Date(lockEnd).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
                    : 0;
                const profitLossUsd = normalizedHoldingVal - netNum;
                const docs = this.safeParseJson(c.listing?.supportingDocuments, []);
                const lMeta = extraListingMetaById.get(String(c.listingId)) || {};
                const cMeta = extraCommitMetaById.get(String(c.id)) || {};
                const earlyExitPermitted = Boolean(Number(cMeta.earlyExitPermitted ?? lMeta.earlyExitPermitted ?? 0) === 1);
                const earlyExitFeePct = Number(cMeta.earlyExitFeePct ?? lMeta.earlyExitFeePct ?? 15.0);
                const isAlreadyExited = String(c.status || '').toUpperCase() === 'EXITED';
                const applicableEarlyExitFee = isAlreadyExited || isLockInEnded
                    ? 0
                    : earlyExitPermitted
                        ? Number((netNum * (earlyExitFeePct / 100)).toFixed(2))
                        : 0;
                const estimatedNetExitPayout = isAlreadyExited
                    ? Number(c.realizedProceeds || 0)
                    : isLockInEnded
                        ? netNum
                        : earlyExitPermitted
                            ? Math.max(0, Number((netNum - applicableEarlyExitFee).toFixed(2)))
                            : 0;
                const canRedeemOrEarlyExit = !isAlreadyExited && (isLockInEnded || earlyExitPermitted);
                const termsVersion = String(cMeta.termsVersion || lMeta.termsVersion || 'AVR-VENTURE-TERMS-v2026.4');
                const acknowledgedAt = cMeta.acknowledgedAt || c.createdAt;
                const exitConditions = lMeta.exitConditions ||
                    `Exit liquidity occurs upon round maturity (${lockEnd ? new Date(lockEnd).toISOString().slice(0, 10) : `${lockMonths} months`}) or a qualified liquidity event.`;
                const earlyExitConditions = lMeta.earlyExitConditions ||
                    (earlyExitPermitted
                        ? `Early exit permitted prior to maturity subject to a ${earlyExitFeePct.toFixed(2)}% early-exit adjustment fee.`
                        : `Strict ${lockMonths}-month lock-in. Early withdrawal is not permitted prior to maturity.`);
                return {
                    id: c.id,
                    investmentCode: c.investmentCode,
                    companyName: c.listing?.companyName || 'Archived Campaign',
                    slug: c.listing?.slug || '',
                    industry: c.listing?.industry || 'Venture',
                    country: c.listing?.country || 'Global',
                    listing: c.listing
                        ? {
                            id: c.listing.id,
                            slug: c.listing.slug,
                            companyName: c.listing.companyName,
                            logoUrl: c.listing.logoUrl,
                            industry: c.listing.industry,
                            country: c.listing.country,
                            stage: c.listing.stage,
                            valuation: listingVal,
                            lockInMonths: lockMonths,
                            commitmentPeriodMonths: Number(lMeta.commitmentPeriodMonths ?? lockMonths),
                            maturityDate: c.listing.maturityDate,
                            earlyExitPermitted,
                            earlyExitFeePct,
                            earlyExitConditions,
                            exitConditions,
                            distributionStructure: lMeta.distributionStructure || null,
                            expectedReturnPct: Number(c.listing.expectedReturnPct ?? 0),
                            performancePct: Number(c.listing.performancePct ?? 0),
                            providerName: c.listing.providerName || null,
                            startDate: c.listing.startDate || null,
                            termsAndNotes: c.listing.termsAndNotes || null,
                            supportingDocuments: Array.isArray(docs) ? docs : [],
                        }
                        : null,
                    instrument: c.instrument,
                    ownershipPct: c.ownershipPct ? Number(c.ownershipPct) : null,
                    grossAmount: Number(c.grossAmount),
                    allocationFeePct: Number(c.allocationFeePct),
                    allocationFeeAmount: Number(c.allocationFeeAmount),
                    netInvestedAmount: netNum,
                    profitShareFeePct: Number(c.profitShareFeePct),
                    status: c.status,
                    currentValuation: normalizedHoldingVal,
                    unrealizedReturnPct: rawRetPct,
                    profitLossUsd,
                    lockInMonths: lockMonths,
                    commitmentPeriodMonths: Number(lMeta.commitmentPeriodMonths ?? lockMonths),
                    lockInEnd: lockEnd,
                    expectedMaturityDate: c.listing?.maturityDate || lockEnd,
                    isLockInEnded,
                    daysRemaining,
                    earlyExitPermitted,
                    earlyExitFeePct,
                    earlyExitConditions,
                    exitConditions,
                    applicableEarlyExitFee,
                    estimatedNetExitPayout,
                    canRedeemOrEarlyExit,
                    termsVersion,
                    acknowledgedAt,
                    realizedProceeds: Number(c.realizedProceeds),
                    returnOfCapital: Number(c.returnOfCapital),
                    eligibleNetProfit: Number(c.eligibleNetProfit),
                    profitShareFeeAmount: Number(c.profitShareFeeAmount),
                    netDistributedProfit: Number(c.netDistributedProfit),
                    settlementReference: c.settlementReference || c.investmentCode,
                    notes: c.notes,
                    createdAt: c.createdAt,
                };
            }),
            watchlist: watchlist.map((w) => this.formatCampaign(w.listing)),
            inquiries,
        };
    }
}
exports.InvestmentsService = InvestmentsService;
exports.investmentsService = new InvestmentsService();
