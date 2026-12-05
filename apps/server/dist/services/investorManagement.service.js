"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.investorManagementService = exports.InvestorManagementService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../lib/prisma");
const notification_provider_1 = require("../adapters/notification/notification.provider");
const p2p_service_1 = require("./p2p.service");
const investments_service_1 = require("./investments.service");
decimal_js_1.default.set({ precision: 28, rounding: decimal_js_1.default.ROUND_HALF_UP });
const VALID_CATEGORIES = new Set([
    'BUSINESS_DEV',
    'PRODUCT',
    'REVENUE',
    'PARTNERSHIP',
    'OPERATIONS',
    'MILESTONE',
    'ANNOUNCEMENT',
]);
const VALID_PERIOD_TYPES = new Set([
    'MONTHLY',
    'QUARTERLY',
    'ANNUAL',
    'AD_HOC',
]);
const INACTIVE_COMMITMENT_STATUSES = new Set(['CANCELLED', 'DELETED', 'REFUNDED']);
function round2(n) {
    if (!Number.isFinite(n))
        return 0;
    return Number(new decimal_js_1.default(n).toFixed(2));
}
function safeJsonParse(raw, fallback) {
    if (raw === null || raw === undefined || raw === '')
        return fallback;
    if (typeof raw !== 'string')
        return raw;
    try {
        return JSON.parse(raw);
    }
    catch {
        return fallback;
    }
}
function escapeCsvCell(value) {
    const s = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(s)) {
        return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
}
function sanitizeDocs(raw) {
    const arr = Array.isArray(raw) ? raw : safeJsonParse(raw, []);
    if (!Array.isArray(arr))
        return [];
    return arr
        .filter((d) => d && typeof d === 'object' && String(d.url || '').trim())
        .map((d) => ({
        title: String(d.title || 'Supporting Document').trim().slice(0, 180),
        url: String(d.url || '').trim().slice(0, 500),
        category: d.category ? String(d.category).trim().slice(0, 60) : undefined,
        uploadedAt: d.uploadedAt ? String(d.uploadedAt) : new Date().toISOString(),
    }));
}
function sanitizeMilestones(raw) {
    const arr = Array.isArray(raw) ? raw : safeJsonParse(raw, []);
    if (!Array.isArray(arr))
        return [];
    return arr
        .map((m) => {
        if (typeof m === 'string') {
            const title = m.trim();
            return title ? { title } : null;
        }
        if (!m || typeof m !== 'object')
            return null;
        const title = String(m.title || m.milestone || m.name || '').trim();
        if (!title)
            return null;
        return {
            title: title.slice(0, 220),
            date: m.date ? String(m.date).trim().slice(0, 40) : undefined,
            targetDate: m.targetDate ? String(m.targetDate).trim().slice(0, 40) : undefined,
            notes: m.notes ? String(m.notes).trim().slice(0, 400) : undefined,
        };
    })
        .filter(Boolean);
}
class InvestorManagementService {
    schemaEnsured = false;
    /**
     * Idempotently ensure relational tables & extended investment tracking columns exist in MySQL.
     */
    async ensureSchema() {
        if (this.schemaEnsured)
            return;
        await investments_service_1.investmentsService.ensureVentureSchema();
        const columnChecks = [
            [
                'diw_investment_commitments',
                'agreedValuation',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `agreedValuation` DECIMAL(20,2) NULL',
            ],
            [
                'diw_investment_commitments',
                'investmentDate',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `investmentDate` DATETIME(3) NULL',
            ],
            [
                'diw_investment_commitments',
                'investmentStructure',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `investmentStructure` VARCHAR(120) NULL',
            ],
            [
                'diw_investment_commitments',
                'ownershipDetails',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `ownershipDetails` VARCHAR(255) NULL',
            ],
            [
                'diw_investment_commitments',
                'agreementUrl',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `agreementUrl` VARCHAR(500) NULL',
            ],
            [
                'diw_investment_commitments',
                'agreementTitle',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `agreementTitle` VARCHAR(180) NULL',
            ],
            [
                'diw_investment_commitments',
                'supportingDocuments',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `supportingDocuments` TEXT NULL',
            ],
            [
                'diw_investment_commitments',
                'realizedProfitLoss',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `realizedProfitLoss` DECIMAL(20,2) NULL',
            ],
            [
                'diw_investment_commitments',
                'updatedByAdminId',
                'ALTER TABLE `diw_investment_commitments` ADD COLUMN `updatedByAdminId` VARCHAR(191) NULL',
            ],
        ];
        for (const [tableName, colName, ddl] of columnChecks) {
            const rows = (await prisma_1.prisma
                .$queryRawUnsafe(`SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`, tableName, colName)
                .catch(() => []));
            if (Number(rows?.[0]?.cnt || 0) === 0) {
                await prisma_1.prisma.$executeRawUnsafe(ddl).catch(() => { });
            }
        }
        await prisma_1.prisma
            .$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_startup_progress_updates\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`listingId\` VARCHAR(191) NOT NULL,
          \`category\` VARCHAR(40) NOT NULL DEFAULT 'BUSINESS_DEV',
          \`title\` VARCHAR(220) NOT NULL,
          \`summary\` TEXT NOT NULL,
          \`details\` MEDIUMTEXT NULL,
          \`reportPeriod\` VARCHAR(60) NULL,
          \`milestonesAchieved\` TEXT NULL,
          \`milestonesPending\` TEXT NULL,
          \`attachments\` TEXT NULL,
          \`isPublished\` TINYINT(1) NOT NULL DEFAULT 0,
          \`publishedAt\` DATETIME(3) NULL,
          \`createdBy\` VARCHAR(191) NULL,
          \`createdByEmail\` VARCHAR(191) NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          INDEX \`idx_diw_spu_listing_pub\` (\`listingId\`, \`isPublished\`, \`createdAt\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `)
            .catch(() => { });
        await prisma_1.prisma
            .$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_startup_financial_reports\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`listingId\` VARCHAR(191) NOT NULL,
          \`periodLabel\` VARCHAR(80) NOT NULL,
          \`periodType\` VARCHAR(24) NOT NULL DEFAULT 'QUARTERLY',
          \`totalCapitalInvested\` DECIMAL(20,2) NOT NULL DEFAULT 0.00,
          \`currentBusinessValuation\` DECIMAL(20,2) NOT NULL DEFAULT 0.00,
          \`revenueGenerated\` DECIMAL(20,2) NOT NULL DEFAULT 0.00,
          \`operatingExpenses\` DECIMAL(20,2) NOT NULL DEFAULT 0.00,
          \`netOperatingProfitLoss\` DECIMAL(20,2) NOT NULL DEFAULT 0.00,
          \`additionalFundingReceived\` DECIMAL(20,2) NOT NULL DEFAULT 0.00,
          \`capitalUtilizationPct\` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
          \`capitalUtilizationAmount\` DECIMAL(20,2) NOT NULL DEFAULT 0.00,
          \`capitalUtilizationNotes\` TEXT NULL,
          \`performanceSummary\` TEXT NULL,
          \`reportDocumentUrl\` VARCHAR(500) NULL,
          \`reportDocumentTitle\` VARCHAR(180) NULL,
          \`syncUnrealizedValuation\` TINYINT(1) NOT NULL DEFAULT 0,
          \`isPublished\` TINYINT(1) NOT NULL DEFAULT 0,
          \`publishedAt\` DATETIME(3) NULL,
          \`createdBy\` VARCHAR(191) NULL,
          \`createdByEmail\` VARCHAR(191) NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          INDEX \`idx_diw_sfr_listing_pub\` (\`listingId\`, \`isPublished\`, \`createdAt\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `)
            .catch(() => { });
        await prisma_1.prisma
            .$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_investment_change_history\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`entityType\` VARCHAR(40) NOT NULL,
          \`entityId\` VARCHAR(191) NOT NULL,
          \`listingId\` VARCHAR(191) NULL,
          \`commitmentId\` VARCHAR(191) NULL,
          \`action\` VARCHAR(60) NOT NULL,
          \`actorId\` VARCHAR(191) NULL,
          \`actorEmail\` VARCHAR(191) NULL,
          \`summary\` VARCHAR(500) NOT NULL,
          \`beforeJson\` MEDIUMTEXT NULL,
          \`afterJson\` MEDIUMTEXT NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          INDEX \`idx_diw_ich_listing\` (\`listingId\`, \`createdAt\`),
          INDEX \`idx_diw_ich_commit\` (\`commitmentId\`, \`createdAt\`),
          INDEX \`idx_diw_ich_entity\` (\`entityType\`, \`createdAt\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `)
            .catch(() => { });
        this.schemaEnsured = true;
    }
    async logChangeHistory(entry) {
        await this.ensureSchema();
        const id = `ICH-${crypto_1.default.randomUUID()}`;
        await prisma_1.prisma
            .$executeRawUnsafe(`INSERT INTO \`diw_investment_change_history\`
          (\`id\`, \`entityType\`, \`entityId\`, \`listingId\`, \`commitmentId\`, \`action\`, \`actorId\`, \`actorEmail\`, \`summary\`, \`beforeJson\`, \`afterJson\`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, entry.entityType, entry.entityId, entry.listingId || null, entry.commitmentId || null, entry.action.slice(0, 60), entry.actorId || null, entry.actorEmail || null, entry.summary.slice(0, 500), entry.beforeObj !== undefined ? JSON.stringify(entry.beforeObj) : null, entry.afterObj !== undefined ? JSON.stringify(entry.afterObj) : null)
            .catch((err) => {
            console.warn('[InvestorManagement] Failed to write change history:', err?.message);
        });
    }
    async fetchCommitmentExtrasMap(commitmentIds) {
        await this.ensureSchema();
        const map = new Map();
        let rows = [];
        if (commitmentIds && commitmentIds.length > 0) {
            const placeholders = commitmentIds.map(() => '?').join(',');
            rows = (await prisma_1.prisma
                .$queryRawUnsafe(`SELECT id, agreedValuation, investmentDate, investmentStructure, ownershipDetails,
                  agreementUrl, agreementTitle, supportingDocuments, realizedProfitLoss, updatedByAdminId
           FROM \`diw_investment_commitments\`
           WHERE id IN (${placeholders})`, ...commitmentIds)
                .catch(() => []));
        }
        else {
            rows = (await prisma_1.prisma
                .$queryRawUnsafe(`SELECT id, agreedValuation, investmentDate, investmentStructure, ownershipDetails,
                  agreementUrl, agreementTitle, supportingDocuments, realizedProfitLoss, updatedByAdminId
           FROM \`diw_investment_commitments\``)
                .catch(() => []));
        }
        for (const r of rows) {
            map.set(r.id, {
                agreedValuation: r.agreedValuation !== null && r.agreedValuation !== undefined ? Number(r.agreedValuation) : null,
                investmentDate: r.investmentDate ? new Date(r.investmentDate).toISOString() : null,
                investmentStructure: r.investmentStructure || null,
                ownershipDetails: r.ownershipDetails || null,
                agreementUrl: r.agreementUrl || null,
                agreementTitle: r.agreementTitle || null,
                supportingDocuments: sanitizeDocs(r.supportingDocuments),
                realizedProfitLoss: r.realizedProfitLoss !== null && r.realizedProfitLoss !== undefined
                    ? Number(r.realizedProfitLoss)
                    : null,
                updatedByAdminId: r.updatedByAdminId || null,
            });
        }
        return map;
    }
    formatProgressRow(r, startupName) {
        return {
            id: r.id,
            listingId: r.listingId,
            companyName: startupName || r.companyName || null,
            category: (r.category || 'BUSINESS_DEV'),
            title: r.title,
            summary: r.summary,
            details: r.details || '',
            reportPeriod: r.reportPeriod || null,
            milestonesAchieved: sanitizeMilestones(r.milestonesAchieved),
            milestonesPending: sanitizeMilestones(r.milestonesPending),
            attachments: sanitizeDocs(r.attachments),
            isPublished: Boolean(Number(r.isPublished)),
            publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString() : null,
            createdBy: r.createdBy || null,
            createdByEmail: r.createdByEmail || null,
            createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
            updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : new Date().toISOString(),
        };
    }
    formatFinancialRow(r, startupName) {
        const revenue = round2(Number(r.revenueGenerated || 0));
        const expenses = round2(Number(r.operatingExpenses || 0));
        const netOperatingPL = round2(r.netOperatingProfitLoss !== null && r.netOperatingProfitLoss !== undefined
            ? Number(r.netOperatingProfitLoss)
            : revenue - expenses);
        return {
            id: r.id,
            listingId: r.listingId,
            companyName: startupName || r.companyName || null,
            periodLabel: r.periodLabel,
            periodType: (r.periodType || 'QUARTERLY'),
            totalCapitalInvested: round2(Number(r.totalCapitalInvested || 0)),
            currentBusinessValuation: round2(Number(r.currentBusinessValuation || 0)),
            revenueGenerated: revenue,
            operatingExpenses: expenses,
            netOperatingProfitLoss: netOperatingPL,
            additionalFundingReceived: round2(Number(r.additionalFundingReceived || 0)),
            capitalUtilizationPct: round2(Number(r.capitalUtilizationPct || 0)),
            capitalUtilizationAmount: round2(Number(r.capitalUtilizationAmount || 0)),
            capitalUtilizationNotes: r.capitalUtilizationNotes || '',
            performanceSummary: r.performanceSummary || '',
            reportDocumentUrl: r.reportDocumentUrl || null,
            reportDocumentTitle: r.reportDocumentTitle || null,
            syncUnrealizedValuation: Boolean(Number(r.syncUnrealizedValuation)),
            isPublished: Boolean(Number(r.isPublished)),
            publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString() : null,
            createdBy: r.createdBy || null,
            createdByEmail: r.createdByEmail || null,
            createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
            updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : new Date().toISOString(),
            accountingNotice: 'Startup operating profit or loss reflects company operations and is strictly separate from investor realized investment profit or loss.',
        };
    }
    enrichCommitment(c, extra, userObj, listingObj) {
        const grossAmount = round2(Number(c.grossAmount || 0));
        const allocationFeeAmount = round2(Number(c.allocationFeeAmount || 0));
        const netInvestedAmount = round2(Number(c.netInvestedAmount || 0));
        const currentValuationUsd = round2(c.currentValuation !== null && c.currentValuation !== undefined
            ? Number(c.currentValuation)
            : netInvestedAmount);
        const unrealizedValuationChangeUsd = round2(currentValuationUsd - netInvestedAmount);
        const unrealizedReturnPct = netInvestedAmount > 0 ? round2((unrealizedValuationChangeUsd / netInvestedAmount) * 100) : 0;
        // STRICT SEPARATION: Realized P/L ONLY comes from explicit realizedProfitLoss or realized exit distribution!
        const realizedProfitLossUsd = round2(extra?.realizedProfitLoss !== null && extra?.realizedProfitLoss !== undefined
            ? Number(extra.realizedProfitLoss)
            : Number(c.netDistributedProfit || 0));
        const realizedProceedsUsd = round2(Number(c.realizedProceeds || 0));
        const agreedValuation = extra?.agreedValuation !== null && extra?.agreedValuation !== undefined
            ? round2(Number(extra.agreedValuation))
            : listingObj?.valuation
                ? round2(Number(listingObj.valuation))
                : null;
        const investorName = userObj
            ? [userObj.firstName, userObj.lastName].filter(Boolean).join(' ').trim() ||
                userObj.displayName ||
                userObj.email
            : 'Archived Investor';
        return {
            id: c.id,
            investmentCode: c.investmentCode,
            listingId: c.listingId,
            companyName: listingObj?.companyName || 'Unknown Startup',
            startupSlug: listingObj?.slug || null,
            startupIndustry: listingObj?.industry || null,
            startupStage: listingObj?.stage || null,
            startupCurrentValuation: listingObj?.valuation ? round2(Number(listingObj.valuation)) : null,
            startupLogoUrl: listingObj?.logoUrl || null,
            investorUserId: c.investorUserId,
            investor: {
                id: c.investorUserId,
                name: investorName,
                email: userObj?.email || 'deleted-account@avorabank.com',
                accountNumber: (0, p2p_service_1.generateAvoraAccountNumber)(c.investorUserId),
                kycStatus: userObj?.kycStatus || 'UNKNOWN',
                phone: userObj?.phone || null,
            },
            grossAmount,
            allocationFeePct: round2(Number(c.allocationFeePct || 0)),
            allocationFeeAmount,
            netInvestedAmount,
            investmentDate: extra?.investmentDate || (c.createdAt ? new Date(c.createdAt).toISOString() : new Date().toISOString()),
            instrument: c.instrument || 'SAFE',
            investmentStructure: extra?.investmentStructure || c.instrument || 'SAFE',
            ownershipPct: c.ownershipPct !== null && c.ownershipPct !== undefined ? Number(c.ownershipPct) : null,
            ownershipDetails: extra?.ownershipDetails || null,
            agreedValuation,
            currentValuation: currentValuationUsd,
            unrealizedValuationChangeUsd,
            unrealizedReturnPct,
            realizedProfitLossUsd,
            realizedProceedsUsd,
            returnOfCapitalUsd: round2(Number(c.returnOfCapital || 0)),
            status: c.status,
            sourceType: c.sourceType || 'REAL_WALLET',
            agreementUrl: extra?.agreementUrl || null,
            agreementTitle: extra?.agreementTitle || (extra?.agreementUrl ? 'Investment Agreement' : null),
            supportingDocuments: extra?.supportingDocuments || [],
            notes: c.notes || '',
            lockInEnd: c.lockInEnd ? new Date(c.lockInEnd).toISOString() : null,
            maturedAt: c.maturedAt ? new Date(c.maturedAt).toISOString() : null,
            createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : new Date().toISOString(),
            updatedAt: c.updatedAt ? new Date(c.updatedAt).toISOString() : new Date().toISOString(),
        };
    }
    /**
     * Dispatch in-app + email notifications ONLY to investors linked to a specific startup (or a single investor).
     */
    async notifyInvestors(params) {
        let recipientIds = [];
        if (params.targetUserIds && params.targetUserIds.length > 0) {
            recipientIds = Array.from(new Set(params.targetUserIds));
        }
        else {
            const commitments = await prisma_1.prisma.investmentCommitment.findMany({
                where: {
                    listingId: params.listingId,
                    status: { notIn: Array.from(INACTIVE_COMMITMENT_STATUSES) },
                },
                select: { investorUserId: true },
            });
            recipientIds = Array.from(new Set(commitments.map((c) => c.investorUserId)));
        }
        if (recipientIds.length === 0) {
            return { notifiedCount: 0, notifiedUserIds: [] };
        }
        const users = await prisma_1.prisma.user.findMany({
            where: { id: { in: recipientIds } },
            select: { id: true, email: true, firstName: true, lastName: true, status: true },
        });
        const notifiedUserIds = [];
        for (const u of users) {
            try {
                await prisma_1.prisma.userNotification.create({
                    data: {
                        userId: u.id,
                        category: 'INVESTMENT',
                        type: params.type.slice(0, 60),
                        severity: params.severity || 'INFO',
                        title: params.title.slice(0, 180),
                        message: params.message,
                        referenceCode: params.referenceCode ? params.referenceCode.slice(0, 60) : null,
                        actionUrl: '/dashboard?tab=investments',
                        actionLabel: 'View Investor Portal',
                    },
                });
                notifiedUserIds.push(u.id);
            }
            catch (err) {
                console.warn(`[InvestorManagement] Failed in-app notification for ${u.id}:`, err?.message);
            }
            if (u.email && u.status === 'ACTIVE') {
                const greeting = u.firstName ? `Hello ${u.firstName},` : 'Hello Investor,';
                notification_provider_1.notificationService
                    .sendEmail({
                    to: u.email,
                    subject: params.emailSubject,
                    html: `
              <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 640px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
                <div style="background: linear-gradient(135deg, #0f172a 0%, #064e3b 100%); padding: 24px 28px; border-radius: 14px 14px 0 0; color: #ffffff;">
                  <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: #6ee7b7; font-weight: 700;">Avora Bank • Investor Relations</div>
                  <h2 style="margin: 6px 0 0; font-size: 20px; color: #ffffff;">${params.title}</h2>
                </div>
                <div style="border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 14px 14px; padding: 24px 28px; background: #ffffff;">
                  <p style="margin-top: 0;">${greeting}</p>
                  ${params.emailBodyHtml}
                  <p style="margin-top: 22px; font-size: 12px; color: #64748b;">
                    Sign in to your <strong>Avora Bank Investor Dashboard</strong> to view complete progress reports, financial statements, and downloadable documents.
                  </p>
                </div>
              </div>
            `,
                })
                    .catch(() => { });
            }
        }
        return { notifiedCount: notifiedUserIds.length, notifiedUserIds };
    }
    /**
     * Sync unrealized investment valuations across active commitments of a startup.
     * STRICT RULE: NEVER modifies realizedProfitLoss, realizedProceeds, or netDistributedProfit!
     */
    async syncUnrealizedValuationsForStartup(params) {
        if (!Number.isFinite(params.newBusinessValuation) || params.newBusinessValuation <= 0) {
            return 0;
        }
        const newValDec = new decimal_js_1.default(params.newBusinessValuation);
        await prisma_1.prisma.startupListing.update({
            where: { id: params.listingId },
            data: { valuation: newValDec.toFixed(2) },
        });
        const commitments = await prisma_1.prisma.investmentCommitment.findMany({
            where: {
                listingId: params.listingId,
                status: { notIn: ['EXITED', 'CANCELLED', 'DELETED', 'REFUNDED'] },
            },
        });
        if (commitments.length === 0)
            return 0;
        const extrasMap = await this.fetchCommitmentExtrasMap(commitments.map((c) => c.id));
        let updatedCount = 0;
        for (const c of commitments) {
            const extra = extrasMap.get(c.id);
            const netInv = new decimal_js_1.default(c.netInvestedAmount.toString());
            if (netInv.lte(0))
                continue;
            let nextHoldingVal = null;
            if (c.ownershipPct !== null && c.ownershipPct !== undefined && Number(c.ownershipPct) > 0) {
                nextHoldingVal = newValDec.times(new decimal_js_1.default(c.ownershipPct.toString()).div(100));
            }
            else {
                const baselineVal = extra?.agreedValuation && extra.agreedValuation > 0
                    ? extra.agreedValuation
                    : params.previousBusinessValuation > 0
                        ? params.previousBusinessValuation
                        : 0;
                if (baselineVal > 0) {
                    nextHoldingVal = netInv.times(newValDec.div(new decimal_js_1.default(baselineVal)));
                }
            }
            if (!nextHoldingVal || !nextHoldingVal.isFinite() || nextHoldingVal.lt(0))
                continue;
            const unrealizedPct = nextHoldingVal.minus(netInv).div(netInv).times(100);
            await prisma_1.prisma.investmentCommitment.update({
                where: { id: c.id },
                data: {
                    currentValuation: nextHoldingVal.toFixed(2),
                    unrealizedReturnPct: unrealizedPct.toFixed(2),
                },
            });
            updatedCount += 1;
        }
        await this.logChangeHistory({
            entityType: 'VALUATION',
            entityId: params.listingId,
            listingId: params.listingId,
            action: 'SYNC_UNREALIZED_VALUATION',
            actorId: params.actorId,
            actorEmail: params.actorEmail,
            summary: `Synced unrealized valuations for ${updatedCount} active investment(s) at business valuation $${round2(params.newBusinessValuation).toLocaleString()} (${params.reason}). Realized P/L untouched.`,
            beforeObj: { previousBusinessValuation: params.previousBusinessValuation },
            afterObj: { newBusinessValuation: params.newBusinessValuation, updatedCommitments: updatedCount },
        });
        return updatedCount;
    }
    /**
     * ADMIN: Comprehensive central Investor Management overview.
     */
    async getAdminOverview(filters) {
        await this.ensureSchema();
        const [listings, commitments, progressRows, financialRows, historyRows] = await Promise.all([
            prisma_1.prisma.startupListing.findMany({
                orderBy: [{ createdAt: 'desc' }],
                select: {
                    id: true,
                    slug: true,
                    companyName: true,
                    tagline: true,
                    industry: true,
                    stage: true,
                    instrument: true,
                    country: true,
                    city: true,
                    logoUrl: true,
                    valuation: true,
                    fundingTarget: true,
                    verifiedFundsRaised: true,
                    status: true,
                    milestones: true,
                    supportingDocuments: true,
                    createdAt: true,
                },
            }),
            prisma_1.prisma.investmentCommitment.findMany({
                where: {
                    ...(filters?.listingId ? { listingId: filters.listingId } : {}),
                    ...(filters?.investorUserId ? { investorUserId: filters.investorUserId } : {}),
                },
                orderBy: [{ createdAt: 'desc' }],
            }),
            prisma_1.prisma
                .$queryRawUnsafe(filters?.listingId
                ? `SELECT * FROM \`diw_startup_progress_updates\` WHERE \`listingId\` = ? ORDER BY \`createdAt\` DESC LIMIT 300`
                : `SELECT * FROM \`diw_startup_progress_updates\` ORDER BY \`createdAt\` DESC LIMIT 300`, ...(filters?.listingId ? [filters.listingId] : []))
                .catch(() => []),
            prisma_1.prisma
                .$queryRawUnsafe(filters?.listingId
                ? `SELECT * FROM \`diw_startup_financial_reports\` WHERE \`listingId\` = ? ORDER BY \`createdAt\` DESC LIMIT 300`
                : `SELECT * FROM \`diw_startup_financial_reports\` ORDER BY \`createdAt\` DESC LIMIT 300`, ...(filters?.listingId ? [filters.listingId] : []))
                .catch(() => []),
            prisma_1.prisma
                .$queryRawUnsafe(`SELECT * FROM \`diw_investment_change_history\` ORDER BY \`createdAt\` DESC LIMIT 200`)
                .catch(() => []),
        ]);
        const listingMap = new Map(listings.map((l) => [l.id, l]));
        const investorIds = Array.from(new Set(commitments.map((c) => c.investorUserId)));
        const [usersList, extrasMap] = await Promise.all([
            investorIds.length > 0
                ? prisma_1.prisma.user.findMany({
                    where: { id: { in: investorIds } },
                    select: {
                        id: true,
                        email: true,
                        firstName: true,
                        lastName: true,
                        displayName: true,
                        kycStatus: true,
                        phone: true,
                        status: true,
                    },
                })
                : Promise.resolve([]),
            this.fetchCommitmentExtrasMap(commitments.map((c) => c.id)),
        ]);
        const userMap = new Map(usersList.map((u) => [u.id, u]));
        const records = commitments.map((c) => this.enrichCommitment(c, extrasMap.get(c.id), userMap.get(c.investorUserId), listingMap.get(c.listingId)));
        const progressUpdates = progressRows.map((r) => this.formatProgressRow(r, listingMap.get(r.listingId)?.companyName));
        const financialReports = financialRows.map((r) => this.formatFinancialRow(r, listingMap.get(r.listingId)?.companyName));
        const changeHistory = historyRows.map((h) => ({
            id: h.id,
            entityType: h.entityType,
            entityId: h.entityId,
            listingId: h.listingId || null,
            companyName: h.listingId ? listingMap.get(h.listingId)?.companyName || null : null,
            commitmentId: h.commitmentId || null,
            action: h.action,
            actorId: h.actorId || null,
            actorEmail: h.actorEmail || null,
            summary: h.summary,
            before: safeJsonParse(h.beforeJson, null),
            after: safeJsonParse(h.afterJson, null),
            createdAt: h.createdAt ? new Date(h.createdAt).toISOString() : new Date().toISOString(),
        }));
        const activeRecords = records.filter((r) => !INACTIVE_COMMITMENT_STATUSES.has(String(r.status).toUpperCase()));
        const distinctInvestors = new Set(activeRecords.map((r) => r.investorUserId));
        const startups = listings.map((l) => {
            const startupRecs = activeRecords.filter((r) => r.listingId === l.id);
            const startupInvestorIds = new Set(startupRecs.map((r) => r.investorUserId));
            const startupProgress = progressUpdates.filter((p) => p.listingId === l.id);
            const startupFin = financialReports.filter((f) => f.listingId === l.id);
            const latestFin = startupFin[0] || null;
            const latestProg = startupProgress[0] || null;
            const totalInvestedUsd = round2(startupRecs.reduce((s, r) => s + r.netInvestedAmount, 0));
            const totalCurrentValuationUsd = round2(startupRecs.reduce((s, r) => s + r.currentValuation, 0));
            const totalUnrealizedChangeUsd = round2(startupRecs.reduce((s, r) => s + r.unrealizedValuationChangeUsd, 0));
            const totalRealizedProfitLossUsd = round2(startupRecs.reduce((s, r) => s + r.realizedProfitLossUsd, 0));
            return {
                id: l.id,
                slug: l.slug,
                companyName: l.companyName,
                tagline: l.tagline,
                industry: l.industry,
                stage: l.stage,
                instrument: l.instrument,
                country: l.country,
                city: l.city,
                logoUrl: l.logoUrl,
                valuation: round2(Number(l.valuation || 0)),
                fundingTarget: round2(Number(l.fundingTarget || 0)),
                verifiedFundsRaised: round2(Number(l.verifiedFundsRaised || 0)),
                status: l.status,
                investorCount: startupInvestorIds.size,
                recordsCount: startupRecs.length,
                totalInvestedUsd,
                totalCurrentValuationUsd,
                totalUnrealizedChangeUsd,
                totalRealizedProfitLossUsd,
                progressCount: startupProgress.length,
                publishedProgressCount: startupProgress.filter((p) => p.isPublished).length,
                financialReportsCount: startupFin.length,
                publishedFinancialReportsCount: startupFin.filter((f) => f.isPublished).length,
                latestProgress: latestProg,
                latestFinancialReport: latestFin,
            };
        });
        const summary = {
            totalStartups: listings.length,
            fundedStartupsCount: startups.filter((s) => s.recordsCount > 0).length,
            totalInvestors: distinctInvestors.size,
            totalInvestmentRecords: activeRecords.length,
            totalCapitalInvestedUsd: round2(activeRecords.reduce((s, r) => s + r.netInvestedAmount, 0)),
            totalCurrentEstimatedValueUsd: round2(activeRecords.reduce((s, r) => s + r.currentValuation, 0)),
            totalUnrealizedValuationChangeUsd: round2(activeRecords.reduce((s, r) => s + r.unrealizedValuationChangeUsd, 0)),
            totalRealizedProfitLossUsd: round2(activeRecords.reduce((s, r) => s + r.realizedProfitLossUsd, 0)),
            publishedProgressUpdates: progressUpdates.filter((p) => p.isPublished).length,
            publishedFinancialReports: financialReports.filter((f) => f.isPublished).length,
        };
        return {
            summary,
            startups,
            records,
            progressUpdates,
            financialReports,
            changeHistory,
        };
    }
    /**
     * ADMIN: Create and assign a new investor investment record to a startup.
     */
    async createInvestmentRecord(admin, data) {
        await this.ensureSchema();
        const listing = await prisma_1.prisma.startupListing.findUnique({ where: { id: data.listingId } });
        if (!listing)
            throw new Error('Selected startup was not found.');
        let investor = data.investorUserId
            ? await prisma_1.prisma.user.findUnique({ where: { id: data.investorUserId } })
            : null;
        if (!investor && data.investorEmail) {
            investor = await prisma_1.prisma.user.findUnique({
                where: { email: String(data.investorEmail).trim().toLowerCase() },
            });
        }
        if (!investor)
            throw new Error('Selected investor user account was not found.');
        const netAmt = Number(data.totalInvestmentAmount);
        if (!Number.isFinite(netAmt) || netAmt <= 0) {
            throw new Error('Total investment amount must be greater than 0.');
        }
        const feePct = Number.isFinite(Number(data.allocationFeePct)) ? Math.max(0, Number(data.allocationFeePct)) : 0;
        const netDec = new decimal_js_1.default(netAmt);
        const feeDec = netDec.times(feePct).div(100);
        const grossDec = netDec.plus(feeDec);
        const agreedVal = data.agreedValuation !== null && data.agreedValuation !== undefined && Number(data.agreedValuation) > 0
            ? round2(Number(data.agreedValuation))
            : round2(Number(listing.valuation || 0));
        const currentVal = data.currentValuation !== null && data.currentValuation !== undefined && Number(data.currentValuation) >= 0
            ? round2(Number(data.currentValuation))
            : round2(netAmt);
        const unrealizedPct = netAmt > 0 ? round2(((currentVal - netAmt) / netAmt) * 100) : 0;
        let computedOwnership = data.ownershipPct !== null && data.ownershipPct !== undefined && String(data.ownershipPct) !== ''
            ? Number(data.ownershipPct)
            : null;
        if (computedOwnership === null && agreedVal > 0) {
            computedOwnership = Number(new decimal_js_1.default(netAmt).div(agreedVal).times(100).toFixed(4));
        }
        const parsedInvDate = data.investmentDate ? new Date(data.investmentDate) : new Date();
        const validInvDate = isNaN(parsedInvDate.getTime()) ? new Date() : parsedInvDate;
        const investmentCode = `INV-${Date.now().toString().slice(-6)}-${crypto_1.default.randomBytes(2).toString('hex').toUpperCase()}`;
        const status = String(data.status || 'ACTIVE').trim().toUpperCase();
        const instrument = String(data.instrument || listing.instrument || 'SAFE').trim().slice(0, 60);
        const structure = String(data.investmentStructure || instrument).trim().slice(0, 120);
        const sourceType = String(data.sourceType || 'ADMIN_EXTERNAL_VERIFIED').trim().slice(0, 40);
        const realizedPL = data.realizedProfitLoss !== null && data.realizedProfitLoss !== undefined && String(data.realizedProfitLoss) !== ''
            ? round2(Number(data.realizedProfitLoss))
            : 0;
        const supportingDocs = sanitizeDocs(data.supportingDocuments);
        const created = await prisma_1.prisma.investmentCommitment.create({
            data: {
                investmentCode,
                listingId: listing.id,
                investorUserId: investor.id,
                grossAmount: grossDec.toFixed(2),
                allocationFeePct: new decimal_js_1.default(feePct).toFixed(2),
                allocationFeeAmount: feeDec.toFixed(2),
                netInvestedAmount: netDec.toFixed(2),
                instrument,
                ownershipPct: computedOwnership !== null ? new decimal_js_1.default(computedOwnership).toFixed(4) : null,
                sourceType,
                status,
                currentValuation: new decimal_js_1.default(currentVal).toFixed(2),
                unrealizedReturnPct: new decimal_js_1.default(unrealizedPct).toFixed(2),
                notes: data.notes ? String(data.notes).trim() : null,
                createdAt: validInvDate,
            },
        });
        await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_investment_commitments\`
       SET \`agreedValuation\` = ?,
           \`investmentDate\` = ?,
           \`investmentStructure\` = ?,
           \`ownershipDetails\` = ?,
           \`agreementUrl\` = ?,
           \`agreementTitle\` = ?,
           \`supportingDocuments\` = ?,
           \`realizedProfitLoss\` = ?,
           \`updatedByAdminId\` = ?
       WHERE \`id\` = ?`, agreedVal > 0 ? agreedVal.toFixed(2) : null, validInvDate, structure, data.ownershipDetails ? String(data.ownershipDetails).trim().slice(0, 255) : null, data.agreementUrl ? String(data.agreementUrl).trim().slice(0, 500) : null, data.agreementTitle ? String(data.agreementTitle).trim().slice(0, 180) : null, JSON.stringify(supportingDocs), realizedPL.toFixed(2), admin.id, created.id);
        const extrasMap = await this.fetchCommitmentExtrasMap([created.id]);
        const enriched = this.enrichCommitment(created, extrasMap.get(created.id), investor, listing);
        await this.logChangeHistory({
            entityType: 'INVESTMENT_RECORD',
            entityId: created.id,
            listingId: listing.id,
            commitmentId: created.id,
            action: 'CREATE_INVESTMENT_RECORD',
            actorId: admin.id,
            actorEmail: admin.email,
            summary: `Created investment record ${investmentCode} for ${enriched.investor.name} in ${listing.companyName} ($${netAmt.toLocaleString()} USD, ${instrument}).`,
            afterObj: enriched,
        });
        let notificationResult = { notifiedCount: 0, notifiedUserIds: [] };
        if (data.notifyInvestor !== false) {
            notificationResult = await this.notifyInvestors({
                listingId: listing.id,
                companyName: listing.companyName,
                targetUserIds: [investor.id],
                type: 'INVESTMENT_RECORD_CREATED',
                severity: 'SUCCESS',
                title: `Investment Record Added: ${listing.companyName}`,
                message: `Your investment record (${investmentCode}) of $${netAmt.toLocaleString()} USD in ${listing.companyName} (${instrument}) is now live in your Investor Dashboard.`,
                referenceCode: investmentCode,
                emailSubject: `[Avora Bank] Investment Record Added — ${listing.companyName} (${investmentCode})`,
                emailBodyHtml: `
          <p>An investment record has been registered on your Avora Bank Investor Dashboard:</p>
          <ul>
            <li><strong>Startup / Project:</strong> ${listing.companyName}</li>
            <li><strong>Reference Code:</strong> ${investmentCode}</li>
            <li><strong>Invested Amount:</strong> $${netAmt.toLocaleString()} USD</li>
            <li><strong>Structure:</strong> ${structure}</li>
            ${agreedVal > 0 ? `<li><strong>Agreed Valuation:</strong> $${agreedVal.toLocaleString()} USD</li>` : ''}
            ${computedOwnership !== null ? `<li><strong>Ownership / Equity:</strong> ${computedOwnership}%</li>` : ''}
          </ul>
        `,
            });
        }
        return { record: enriched, notificationResult };
    }
    /**
     * ADMIN: Update an existing investor investment record (including reassignment, terms, docs, valuation, or realized P/L).
     */
    async updateInvestmentRecord(admin, commitmentId, data) {
        await this.ensureSchema();
        const existing = await prisma_1.prisma.investmentCommitment.findUnique({ where: { id: commitmentId } });
        if (!existing)
            throw new Error('Investment record not found.');
        const beforeExtrasMap = await this.fetchCommitmentExtrasMap([existing.id]);
        const beforeExtra = beforeExtrasMap.get(existing.id) || {};
        const [existingInvestor, existingListing] = await Promise.all([
            prisma_1.prisma.user.findUnique({ where: { id: existing.investorUserId } }),
            prisma_1.prisma.startupListing.findUnique({ where: { id: existing.listingId } }),
        ]);
        const beforeSnapshot = this.enrichCommitment(existing, beforeExtra, existingInvestor, existingListing);
        const targetListingId = data.listingId || existing.listingId;
        const targetListing = targetListingId === existing.listingId
            ? existingListing
            : await prisma_1.prisma.startupListing.findUnique({ where: { id: targetListingId } });
        if (!targetListing)
            throw new Error('Target startup listing not found.');
        const nextNetAmt = data.totalInvestmentAmount !== undefined && Number.isFinite(Number(data.totalInvestmentAmount))
            ? round2(Number(data.totalInvestmentAmount))
            : round2(Number(existing.netInvestedAmount));
        if (nextNetAmt <= 0)
            throw new Error('Total investment amount must be greater than 0.');
        const nextCurrentVal = data.currentValuation !== undefined &&
            data.currentValuation !== null &&
            String(data.currentValuation) !== '' &&
            Number.isFinite(Number(data.currentValuation))
            ? round2(Number(data.currentValuation))
            : round2(Number(existing.currentValuation ?? nextNetAmt));
        const nextUnrealizedPct = nextNetAmt > 0 ? round2(((nextCurrentVal - nextNetAmt) / nextNetAmt) * 100) : 0;
        const feeAmt = round2(Number(existing.allocationFeeAmount || 0));
        const nextGrossAmt = data.totalInvestmentAmount !== undefined
            ? round2(nextNetAmt + feeAmt)
            : round2(Number(existing.grossAmount));
        const nextOwnershipPct = data.ownershipPct !== undefined
            ? data.ownershipPct === null || String(data.ownershipPct) === ''
                ? null
                : new decimal_js_1.default(data.ownershipPct).toFixed(4)
            : existing.ownershipPct;
        const nextStatus = data.status ? String(data.status).trim().toUpperCase() : existing.status;
        const nextInstrument = data.instrument ? String(data.instrument).trim().slice(0, 60) : existing.instrument;
        const nextRealizedProceeds = data.realizedProceeds !== undefined &&
            data.realizedProceeds !== null &&
            String(data.realizedProceeds) !== ''
            ? new decimal_js_1.default(data.realizedProceeds).toFixed(2)
            : existing.realizedProceeds;
        const updated = await prisma_1.prisma.investmentCommitment.update({
            where: { id: commitmentId },
            data: {
                listingId: targetListing.id,
                grossAmount: new decimal_js_1.default(nextGrossAmt).toFixed(2),
                netInvestedAmount: new decimal_js_1.default(nextNetAmt).toFixed(2),
                instrument: nextInstrument,
                ownershipPct: nextOwnershipPct,
                status: nextStatus,
                currentValuation: new decimal_js_1.default(nextCurrentVal).toFixed(2),
                unrealizedReturnPct: new decimal_js_1.default(nextUnrealizedPct).toFixed(2),
                realizedProceeds: nextRealizedProceeds,
                notes: data.notes !== undefined ? (data.notes ? String(data.notes).trim() : null) : existing.notes,
            },
        });
        const nextAgreedVal = data.agreedValuation !== undefined
            ? data.agreedValuation === null || String(data.agreedValuation) === ''
                ? null
                : round2(Number(data.agreedValuation)).toFixed(2)
            : beforeExtra.agreedValuation !== null && beforeExtra.agreedValuation !== undefined
                ? round2(Number(beforeExtra.agreedValuation)).toFixed(2)
                : null;
        const nextInvDate = data.investmentDate !== undefined && data.investmentDate
            ? new Date(data.investmentDate)
            : beforeExtra.investmentDate
                ? new Date(beforeExtra.investmentDate)
                : existing.createdAt;
        const nextStructure = data.investmentStructure !== undefined
            ? data.investmentStructure
                ? String(data.investmentStructure).trim().slice(0, 120)
                : null
            : beforeExtra.investmentStructure || nextInstrument;
        const nextOwnershipDetails = data.ownershipDetails !== undefined
            ? data.ownershipDetails
                ? String(data.ownershipDetails).trim().slice(0, 255)
                : null
            : beforeExtra.ownershipDetails || null;
        const nextAgreementUrl = data.agreementUrl !== undefined
            ? data.agreementUrl
                ? String(data.agreementUrl).trim().slice(0, 500)
                : null
            : beforeExtra.agreementUrl || null;
        const nextAgreementTitle = data.agreementTitle !== undefined
            ? data.agreementTitle
                ? String(data.agreementTitle).trim().slice(0, 180)
                : null
            : beforeExtra.agreementTitle || null;
        const nextSupportingDocs = data.supportingDocuments !== undefined
            ? sanitizeDocs(data.supportingDocuments)
            : beforeExtra.supportingDocuments || [];
        const nextRealizedPL = data.realizedProfitLoss !== undefined
            ? data.realizedProfitLoss === null || String(data.realizedProfitLoss) === ''
                ? null
                : round2(Number(data.realizedProfitLoss)).toFixed(2)
            : beforeExtra.realizedProfitLoss !== null && beforeExtra.realizedProfitLoss !== undefined
                ? round2(Number(beforeExtra.realizedProfitLoss)).toFixed(2)
                : null;
        await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_investment_commitments\`
       SET \`agreedValuation\` = ?,
           \`investmentDate\` = ?,
           \`investmentStructure\` = ?,
           \`ownershipDetails\` = ?,
           \`agreementUrl\` = ?,
           \`agreementTitle\` = ?,
           \`supportingDocuments\` = ?,
           \`realizedProfitLoss\` = ?,
           \`updatedByAdminId\` = ?
       WHERE \`id\` = ?`, nextAgreedVal, isNaN(nextInvDate.getTime()) ? existing.createdAt : nextInvDate, nextStructure, nextOwnershipDetails, nextAgreementUrl, nextAgreementTitle, JSON.stringify(nextSupportingDocs), nextRealizedPL, admin.id, commitmentId);
        const afterExtrasMap = await this.fetchCommitmentExtrasMap([commitmentId]);
        const afterSnapshot = this.enrichCommitment(updated, afterExtrasMap.get(commitmentId), existingInvestor, targetListing);
        await this.logChangeHistory({
            entityType: 'INVESTMENT_RECORD',
            entityId: commitmentId,
            listingId: targetListing.id,
            commitmentId,
            action: 'UPDATE_INVESTMENT_RECORD',
            actorId: admin.id,
            actorEmail: admin.email,
            summary: `Updated investment ${afterSnapshot.investmentCode} (${afterSnapshot.investor.name} → ${targetListing.companyName}): invested $${afterSnapshot.netInvestedAmount.toLocaleString()}, current est. $${afterSnapshot.currentValuation.toLocaleString()}, realized P/L $${afterSnapshot.realizedProfitLossUsd.toLocaleString()}, status ${afterSnapshot.status}.`,
            beforeObj: beforeSnapshot,
            afterObj: afterSnapshot,
        });
        let notificationResult = { notifiedCount: 0, notifiedUserIds: [] };
        if (data.notifyInvestor) {
            notificationResult = await this.notifyInvestors({
                listingId: targetListing.id,
                companyName: targetListing.companyName,
                targetUserIds: [existing.investorUserId],
                type: 'INVESTMENT_RECORD_UPDATED',
                severity: 'INFO',
                title: `Investment Record Updated: ${targetListing.companyName}`,
                message: `Your investment record (${afterSnapshot.investmentCode}) in ${targetListing.companyName} has been updated. Current estimated value: $${afterSnapshot.currentValuation.toLocaleString()} USD (Unrealized change: ${afterSnapshot.unrealizedValuationChangeUsd >= 0 ? '+' : ''}$${afterSnapshot.unrealizedValuationChangeUsd.toLocaleString()} USD).`,
                referenceCode: afterSnapshot.investmentCode,
                emailSubject: `[Avora Bank] Investment Update — ${targetListing.companyName} (${afterSnapshot.investmentCode})`,
                emailBodyHtml: `
          <p>Your investment record in <strong>${targetListing.companyName}</strong> (${afterSnapshot.investmentCode}) has been updated by the Avora Bank Investment Desk:</p>
          <ul>
            <li><strong>Invested Capital:</strong> $${afterSnapshot.netInvestedAmount.toLocaleString()} USD</li>
            <li><strong>Current Estimated Valuation:</strong> $${afterSnapshot.currentValuation.toLocaleString()} USD</li>
            <li><strong>Unrealized Valuation Change:</strong> ${afterSnapshot.unrealizedValuationChangeUsd >= 0 ? '+' : ''}$${afterSnapshot.unrealizedValuationChangeUsd.toLocaleString()} USD (${afterSnapshot.unrealizedReturnPct}%)</li>
            <li><strong>Realized Profit / Loss:</strong> ${afterSnapshot.realizedProfitLossUsd >= 0 ? '+' : ''}$${afterSnapshot.realizedProfitLossUsd.toLocaleString()} USD</li>
            <li><strong>Status:</strong> ${afterSnapshot.status}</li>
          </ul>
        `,
            });
        }
        return { record: afterSnapshot, notificationResult };
    }
    /**
     * ADMIN: Create or update a Startup Progress & Milestone update.
     */
    async upsertStartupProgress(admin, data) {
        await this.ensureSchema();
        const listing = await prisma_1.prisma.startupListing.findUnique({ where: { id: data.listingId } });
        if (!listing)
            throw new Error('Startup listing not found.');
        const title = String(data.title || '').trim();
        const summary = String(data.summary || '').trim();
        if (!title)
            throw new Error('Update title is required.');
        if (!summary)
            throw new Error('Update summary is required.');
        const rawCat = String(data.category || 'BUSINESS_DEV').trim().toUpperCase();
        const category = VALID_CATEGORIES.has(rawCat) ? rawCat : 'BUSINESS_DEV';
        const achieved = sanitizeMilestones(data.milestonesAchieved);
        const pending = sanitizeMilestones(data.milestonesPending);
        const attachments = sanitizeDocs(data.attachments);
        const shouldPublish = Boolean(data.publish);
        let id = data.id;
        let beforeObj = null;
        let wasAlreadyPublished = false;
        if (id) {
            const existingRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_progress_updates\` WHERE \`id\` = ? LIMIT 1`, id));
            if (!existingRows.length)
                throw new Error('Progress update not found.');
            beforeObj = this.formatProgressRow(existingRows[0], listing.companyName);
            wasAlreadyPublished = Boolean(Number(existingRows[0].isPublished));
            const nextPublished = shouldPublish || wasAlreadyPublished ? 1 : 0;
            const publishedAt = nextPublished
                ? existingRows[0].publishedAt || new Date()
                : null;
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_startup_progress_updates\`
         SET \`listingId\` = ?, \`category\` = ?, \`title\` = ?, \`summary\` = ?, \`details\` = ?,
             \`reportPeriod\` = ?, \`milestonesAchieved\` = ?, \`milestonesPending\` = ?,
             \`attachments\` = ?, \`isPublished\` = ?, \`publishedAt\` = ?
         WHERE \`id\` = ?`, listing.id, category, title.slice(0, 220), summary, data.details ? String(data.details) : null, data.reportPeriod ? String(data.reportPeriod).trim().slice(0, 60) : null, JSON.stringify(achieved), JSON.stringify(pending), JSON.stringify(attachments), nextPublished, publishedAt, id);
        }
        else {
            id = `SPU-${crypto_1.default.randomUUID()}`;
            const publishedAt = shouldPublish ? new Date() : null;
            await prisma_1.prisma.$executeRawUnsafe(`INSERT INTO \`diw_startup_progress_updates\`
          (\`id\`, \`listingId\`, \`category\`, \`title\`, \`summary\`, \`details\`, \`reportPeriod\`,
           \`milestonesAchieved\`, \`milestonesPending\`, \`attachments\`, \`isPublished\`, \`publishedAt\`,
           \`createdBy\`, \`createdByEmail\`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, listing.id, category, title.slice(0, 220), summary, data.details ? String(data.details) : null, data.reportPeriod ? String(data.reportPeriod).trim().slice(0, 60) : null, JSON.stringify(achieved), JSON.stringify(pending), JSON.stringify(attachments), shouldPublish ? 1 : 0, publishedAt, admin.id, admin.email);
        }
        const savedRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_progress_updates\` WHERE \`id\` = ? LIMIT 1`, id));
        const saved = this.formatProgressRow(savedRows[0], listing.companyName);
        await this.logChangeHistory({
            entityType: 'STARTUP_PROGRESS',
            entityId: saved.id,
            listingId: listing.id,
            action: data.id ? (shouldPublish && !wasAlreadyPublished ? 'PUBLISH_PROGRESS_UPDATE' : 'UPDATE_PROGRESS_UPDATE') : (shouldPublish ? 'PUBLISH_PROGRESS_UPDATE' : 'CREATE_PROGRESS_DRAFT'),
            actorId: admin.id,
            actorEmail: admin.email,
            summary: `${shouldPublish ? 'Published' : 'Saved'} ${category} progress update "${saved.title}" for ${listing.companyName}.`,
            beforeObj,
            afterObj: saved,
        });
        let notificationResult = { notifiedCount: 0, notifiedUserIds: [] };
        if (shouldPublish && (!wasAlreadyPublished || !data.id)) {
            notificationResult = await this.notifyInvestors({
                listingId: listing.id,
                companyName: listing.companyName,
                type: 'STARTUP_PROGRESS_UPDATE',
                severity: 'INFO',
                title: `${listing.companyName} Update: ${saved.title}`,
                message: saved.summary,
                referenceCode: saved.reportPeriod || category,
                emailSubject: `[Avora Bank] Startup Progress Update — ${listing.companyName}: ${saved.title}`,
                emailBodyHtml: `
          <p>A new investor update has been published for <strong>${listing.companyName}</strong>:</p>
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:12px 0;">
            <div style="font-size:11px;font-weight:700;color:#059669;text-transform:uppercase;">${category.replace(/_/g, ' ')}${saved.reportPeriod ? ` • ${saved.reportPeriod}` : ''}</div>
            <h3 style="margin:6px 0 8px;">${saved.title}</h3>
            <p style="margin:0;">${saved.summary}</p>
          </div>
          ${achieved.length > 0
                    ? `<p><strong>Milestones Achieved:</strong></p><ul>${achieved.map((m) => `<li>${m.title}${m.date ? ` (${m.date})` : ''}</li>`).join('')}</ul>`
                    : ''}
          ${pending.length > 0
                    ? `<p><strong>Upcoming Milestones:</strong></p><ul>${pending.map((m) => `<li>${m.title}${m.targetDate ? ` (Target: ${m.targetDate})` : ''}</li>`).join('')}</ul>`
                    : ''}
        `,
            });
        }
        return { update: saved, notificationResult };
    }
    async publishStartupProgress(admin, progressId) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_progress_updates\` WHERE \`id\` = ? LIMIT 1`, progressId));
        if (!rows.length)
            throw new Error('Progress update not found.');
        const row = rows[0];
        return this.upsertStartupProgress(admin, {
            id: row.id,
            listingId: row.listingId,
            category: row.category,
            title: row.title,
            summary: row.summary,
            details: row.details,
            reportPeriod: row.reportPeriod,
            milestonesAchieved: sanitizeMilestones(row.milestonesAchieved),
            milestonesPending: sanitizeMilestones(row.milestonesPending),
            attachments: sanitizeDocs(row.attachments),
            publish: true,
        });
    }
    async deleteStartupProgress(admin, progressId) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_progress_updates\` WHERE \`id\` = ? LIMIT 1`, progressId));
        if (!rows.length)
            throw new Error('Progress update not found.');
        const existing = rows[0];
        await prisma_1.prisma.$executeRawUnsafe(`DELETE FROM \`diw_startup_progress_updates\` WHERE \`id\` = ?`, progressId);
        await this.logChangeHistory({
            entityType: 'STARTUP_PROGRESS',
            entityId: progressId,
            listingId: existing.listingId,
            action: 'DELETE_PROGRESS_UPDATE',
            actorId: admin.id,
            actorEmail: admin.email,
            summary: `Deleted startup progress update "${existing.title}".`,
            beforeObj: this.formatProgressRow(existing),
        });
        return { deleted: true, id: progressId };
    }
    /**
     * ADMIN: Create or update a Startup Financial & Profit/Loss Performance Report.
     * STRICT RULE: Startup net operating loss is NEVER automatically recorded as investor realized loss!
     */
    async upsertFinancialReport(admin, data) {
        await this.ensureSchema();
        const listing = await prisma_1.prisma.startupListing.findUnique({ where: { id: data.listingId } });
        if (!listing)
            throw new Error('Startup listing not found.');
        const periodLabel = String(data.periodLabel || '').trim();
        if (!periodLabel)
            throw new Error('Reporting period label (e.g. Q4 2026 or Dec 2026) is required.');
        const rawType = String(data.periodType || 'QUARTERLY').trim().toUpperCase();
        const periodType = VALID_PERIOD_TYPES.has(rawType) ? rawType : 'QUARTERLY';
        const revenue = round2(Number(data.revenueGenerated || 0));
        const expenses = round2(Number(data.operatingExpenses || 0));
        const netOperatingPL = data.netOperatingProfitLoss !== undefined &&
            data.netOperatingProfitLoss !== null &&
            String(data.netOperatingProfitLoss) !== '' &&
            Number.isFinite(Number(data.netOperatingProfitLoss))
            ? round2(Number(data.netOperatingProfitLoss))
            : round2(revenue - expenses);
        const totalCapitalInvested = round2(Number(data.totalCapitalInvested || 0));
        const currentBusinessValuation = round2(Number(data.currentBusinessValuation || Number(listing.valuation || 0)));
        const additionalFunding = round2(Number(data.additionalFundingReceived || 0));
        const utilizationPct = Math.min(100, Math.max(0, round2(Number(data.capitalUtilizationPct || 0))));
        const utilizationAmt = data.capitalUtilizationAmount !== undefined && Number.isFinite(Number(data.capitalUtilizationAmount))
            ? round2(Number(data.capitalUtilizationAmount))
            : round2((totalCapitalInvested * utilizationPct) / 100);
        const shouldPublish = Boolean(data.publish);
        const syncUnrealized = Boolean(data.syncUnrealizedValuation);
        let id = data.id;
        let beforeObj = null;
        let wasAlreadyPublished = false;
        if (id) {
            const existingRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_financial_reports\` WHERE \`id\` = ? LIMIT 1`, id));
            if (!existingRows.length)
                throw new Error('Financial report not found.');
            beforeObj = this.formatFinancialRow(existingRows[0], listing.companyName);
            wasAlreadyPublished = Boolean(Number(existingRows[0].isPublished));
            const nextPublished = shouldPublish || wasAlreadyPublished ? 1 : 0;
            const publishedAt = nextPublished ? existingRows[0].publishedAt || new Date() : null;
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_startup_financial_reports\`
         SET \`listingId\` = ?, \`periodLabel\` = ?, \`periodType\` = ?,
             \`totalCapitalInvested\` = ?, \`currentBusinessValuation\` = ?,
             \`revenueGenerated\` = ?, \`operatingExpenses\` = ?, \`netOperatingProfitLoss\` = ?,
             \`additionalFundingReceived\` = ?, \`capitalUtilizationPct\` = ?, \`capitalUtilizationAmount\` = ?,
             \`capitalUtilizationNotes\` = ?, \`performanceSummary\` = ?,
             \`reportDocumentUrl\` = ?, \`reportDocumentTitle\` = ?,
             \`syncUnrealizedValuation\` = ?, \`isPublished\` = ?, \`publishedAt\` = ?
         WHERE \`id\` = ?`, listing.id, periodLabel.slice(0, 80), periodType, totalCapitalInvested.toFixed(2), currentBusinessValuation.toFixed(2), revenue.toFixed(2), expenses.toFixed(2), netOperatingPL.toFixed(2), additionalFunding.toFixed(2), utilizationPct.toFixed(2), utilizationAmt.toFixed(2), data.capitalUtilizationNotes ? String(data.capitalUtilizationNotes) : null, data.performanceSummary ? String(data.performanceSummary) : null, data.reportDocumentUrl ? String(data.reportDocumentUrl).trim().slice(0, 500) : null, data.reportDocumentTitle ? String(data.reportDocumentTitle).trim().slice(0, 180) : null, syncUnrealized ? 1 : 0, nextPublished, publishedAt, id);
        }
        else {
            id = `SFR-${crypto_1.default.randomUUID()}`;
            const publishedAt = shouldPublish ? new Date() : null;
            await prisma_1.prisma.$executeRawUnsafe(`INSERT INTO \`diw_startup_financial_reports\`
          (\`id\`, \`listingId\`, \`periodLabel\`, \`periodType\`,
           \`totalCapitalInvested\`, \`currentBusinessValuation\`,
           \`revenueGenerated\`, \`operatingExpenses\`, \`netOperatingProfitLoss\`,
           \`additionalFundingReceived\`, \`capitalUtilizationPct\`, \`capitalUtilizationAmount\`,
           \`capitalUtilizationNotes\`, \`performanceSummary\`,
           \`reportDocumentUrl\`, \`reportDocumentTitle\`,
           \`syncUnrealizedValuation\`, \`isPublished\`, \`publishedAt\`,
           \`createdBy\`, \`createdByEmail\`)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, listing.id, periodLabel.slice(0, 80), periodType, totalCapitalInvested.toFixed(2), currentBusinessValuation.toFixed(2), revenue.toFixed(2), expenses.toFixed(2), netOperatingPL.toFixed(2), additionalFunding.toFixed(2), utilizationPct.toFixed(2), utilizationAmt.toFixed(2), data.capitalUtilizationNotes ? String(data.capitalUtilizationNotes) : null, data.performanceSummary ? String(data.performanceSummary) : null, data.reportDocumentUrl ? String(data.reportDocumentUrl).trim().slice(0, 500) : null, data.reportDocumentTitle ? String(data.reportDocumentTitle).trim().slice(0, 180) : null, syncUnrealized ? 1 : 0, shouldPublish ? 1 : 0, publishedAt, admin.id, admin.email);
        }
        const savedRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_financial_reports\` WHERE \`id\` = ? LIMIT 1`, id));
        const saved = this.formatFinancialRow(savedRows[0], listing.companyName);
        let syncedCommitmentsCount = 0;
        if (syncUnrealized && currentBusinessValuation > 0) {
            syncedCommitmentsCount = await this.syncUnrealizedValuationsForStartup({
                listingId: listing.id,
                newBusinessValuation: currentBusinessValuation,
                previousBusinessValuation: Number(listing.valuation || 0),
                actorId: admin.id,
                actorEmail: admin.email,
                reason: `Financial Report ${periodLabel}`,
            });
        }
        await this.logChangeHistory({
            entityType: 'FINANCIAL_REPORT',
            entityId: saved.id,
            listingId: listing.id,
            action: data.id
                ? shouldPublish && !wasAlreadyPublished
                    ? 'PUBLISH_FINANCIAL_REPORT'
                    : 'UPDATE_FINANCIAL_REPORT'
                : shouldPublish
                    ? 'PUBLISH_FINANCIAL_REPORT'
                    : 'CREATE_FINANCIAL_DRAFT',
            actorId: admin.id,
            actorEmail: admin.email,
            summary: `${shouldPublish ? 'Published' : 'Saved'} ${periodType} financial report (${periodLabel}) for ${listing.companyName}: Revenue $${revenue.toLocaleString()}, Operating Expenses $${expenses.toLocaleString()}, Startup Operating P/L ${netOperatingPL >= 0 ? '+' : ''}$${netOperatingPL.toLocaleString()}, Valuation $${currentBusinessValuation.toLocaleString()}.`,
            beforeObj,
            afterObj: saved,
        });
        let notificationResult = { notifiedCount: 0, notifiedUserIds: [] };
        if (shouldPublish && (!wasAlreadyPublished || !data.id)) {
            notificationResult = await this.notifyInvestors({
                listingId: listing.id,
                companyName: listing.companyName,
                type: 'STARTUP_FINANCIAL_REPORT',
                severity: 'INFO',
                title: `${listing.companyName} Financial Report (${periodLabel})`,
                message: `New ${periodType.toLowerCase()} financial performance report published. Revenue: $${revenue.toLocaleString()} | Valuation: $${currentBusinessValuation.toLocaleString()}. Startup operating P/L is reported separately from realized investor returns.`,
                referenceCode: periodLabel,
                emailSubject: `[Avora Bank] Financial Performance Report — ${listing.companyName} (${periodLabel})`,
                emailBodyHtml: `
          <p>A new <strong>${periodType}</strong> financial performance report for <strong>${listing.companyName} (${periodLabel})</strong> has been published:</p>
          <ul>
            <li><strong>Current Business Valuation:</strong> $${currentBusinessValuation.toLocaleString()} USD</li>
            <li><strong>Revenue Generated:</strong> $${revenue.toLocaleString()} USD</li>
            <li><strong>Operating Expenses:</strong> $${expenses.toLocaleString()} USD</li>
            <li><strong>Startup Operating Net Profit / (Loss):</strong> ${netOperatingPL >= 0 ? '+' : ''}$${netOperatingPL.toLocaleString()} USD</li>
            <li><strong>Capital Utilization:</strong> ${utilizationPct}%</li>
          </ul>
          <p style="font-size:12px;color:#475569;background:#f8fafc;border-left:3px solid #0284c7;padding:10px 12px;">
            <strong>Accounting Distinction:</strong> Startup operating profit or loss reflects company operating performance and is NOT automatically treated as your realized investment profit or loss.
          </p>
        `,
            });
        }
        return { report: saved, syncedCommitmentsCount, notificationResult };
    }
    async publishFinancialReport(admin, reportId) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_financial_reports\` WHERE \`id\` = ? LIMIT 1`, reportId));
        if (!rows.length)
            throw new Error('Financial report not found.');
        const r = rows[0];
        return this.upsertFinancialReport(admin, {
            id: r.id,
            listingId: r.listingId,
            periodLabel: r.periodLabel,
            periodType: r.periodType,
            totalCapitalInvested: Number(r.totalCapitalInvested || 0),
            currentBusinessValuation: Number(r.currentBusinessValuation || 0),
            revenueGenerated: Number(r.revenueGenerated || 0),
            operatingExpenses: Number(r.operatingExpenses || 0),
            netOperatingProfitLoss: Number(r.netOperatingProfitLoss || 0),
            additionalFundingReceived: Number(r.additionalFundingReceived || 0),
            capitalUtilizationPct: Number(r.capitalUtilizationPct || 0),
            capitalUtilizationAmount: Number(r.capitalUtilizationAmount || 0),
            capitalUtilizationNotes: r.capitalUtilizationNotes || '',
            performanceSummary: r.performanceSummary || '',
            reportDocumentUrl: r.reportDocumentUrl || null,
            reportDocumentTitle: r.reportDocumentTitle || null,
            syncUnrealizedValuation: Boolean(Number(r.syncUnrealizedValuation)),
            publish: true,
        });
    }
    async deleteFinancialReport(admin, reportId) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_startup_financial_reports\` WHERE \`id\` = ? LIMIT 1`, reportId));
        if (!rows.length)
            throw new Error('Financial report not found.');
        const existing = rows[0];
        await prisma_1.prisma.$executeRawUnsafe(`DELETE FROM \`diw_startup_financial_reports\` WHERE \`id\` = ?`, reportId);
        await this.logChangeHistory({
            entityType: 'FINANCIAL_REPORT',
            entityId: reportId,
            listingId: existing.listingId,
            action: 'DELETE_FINANCIAL_REPORT',
            actorId: admin.id,
            actorEmail: admin.email,
            summary: `Deleted financial report (${existing.periodLabel}).`,
            beforeObj: this.formatFinancialRow(existing),
        });
        return { deleted: true, id: reportId };
    }
    /**
     * INVESTOR PORTAL: Strictly scoped to req.user.userId (zero cross-investor leakage!).
     */
    async getInvestorTrackingDashboard(userId) {
        await this.ensureSchema();
        const [investor, commitments] = await Promise.all([
            prisma_1.prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    displayName: true,
                    kycStatus: true,
                    phone: true,
                },
            }),
            prisma_1.prisma.investmentCommitment.findMany({
                where: {
                    investorUserId: userId,
                    status: { notIn: ['DELETED'] },
                },
                orderBy: [{ createdAt: 'desc' }],
            }),
        ]);
        if (!investor)
            throw new Error('Investor account not found.');
        const investorProfile = {
            id: investor.id,
            name: [investor.firstName, investor.lastName].filter(Boolean).join(' ').trim() ||
                investor.displayName ||
                investor.email,
            email: investor.email,
            accountNumber: (0, p2p_service_1.generateAvoraAccountNumber)(investor.id),
            kycStatus: investor.kycStatus,
        };
        if (commitments.length === 0) {
            return {
                investor: investorProfile,
                generatedAt: new Date().toISOString(),
                summary: {
                    totalInvestedUsd: 0,
                    totalGrossCommittedUsd: 0,
                    currentEstimatedValuationUsd: 0,
                    totalUnrealizedChangeUsd: 0,
                    totalUnrealizedChangePct: 0,
                    totalRealizedProfitLossUsd: 0,
                    totalRealizedProceedsUsd: 0,
                    startupsCount: 0,
                    activeCommitmentsCount: 0,
                    achievedMilestonesCount: 0,
                    upcomingMilestonesCount: 0,
                    publishedReportsCount: 0,
                },
                startups: [],
                announcements: [],
            };
        }
        const listingIds = Array.from(new Set(commitments.map((c) => c.listingId)));
        const placeholders = listingIds.map(() => '?').join(',');
        const [listings, extrasMap, publishedProgressRows, publishedFinancialRows] = await Promise.all([
            prisma_1.prisma.startupListing.findMany({
                where: { id: { in: listingIds } },
                select: {
                    id: true,
                    slug: true,
                    companyName: true,
                    tagline: true,
                    industry: true,
                    stage: true,
                    instrument: true,
                    country: true,
                    city: true,
                    logoUrl: true,
                    valuation: true,
                    fundingTarget: true,
                    verifiedFundsRaised: true,
                    status: true,
                    milestones: true,
                    supportingDocuments: true,
                },
            }),
            this.fetchCommitmentExtrasMap(commitments.map((c) => c.id)),
            prisma_1.prisma
                .$queryRawUnsafe(`SELECT * FROM \`diw_startup_progress_updates\`
           WHERE \`listingId\` IN (${placeholders}) AND \`isPublished\` = 1
           ORDER BY COALESCE(\`publishedAt\`, \`createdAt\`) DESC`, ...listingIds)
                .catch(() => []),
            prisma_1.prisma
                .$queryRawUnsafe(`SELECT * FROM \`diw_startup_financial_reports\`
           WHERE \`listingId\` IN (${placeholders}) AND \`isPublished\` = 1
           ORDER BY COALESCE(\`publishedAt\`, \`createdAt\`) DESC`, ...listingIds)
                .catch(() => []),
        ]);
        const listingMap = new Map(listings.map((l) => [l.id, l]));
        const enrichedRecords = commitments.map((c) => this.enrichCommitment(c, extrasMap.get(c.id), investor, listingMap.get(c.listingId)));
        const activeRecords = enrichedRecords.filter((r) => !INACTIVE_COMMITMENT_STATUSES.has(String(r.status).toUpperCase()));
        let achievedMilestonesTotal = 0;
        let upcomingMilestonesTotal = 0;
        const startups = listingIds
            .map((lid) => {
            const listing = listingMap.get(lid);
            if (!listing)
                return null;
            const myInvestments = enrichedRecords.filter((r) => r.listingId === lid);
            const myActive = myInvestments.filter((r) => !INACTIVE_COMMITMENT_STATUSES.has(String(r.status).toUpperCase()));
            const progressUpdates = publishedProgressRows
                .filter((p) => p.listingId === lid)
                .map((p) => this.formatProgressRow(p, listing.companyName));
            const financialReports = publishedFinancialRows
                .filter((f) => f.listingId === lid)
                .map((f) => this.formatFinancialRow(f, listing.companyName));
            const achievedMilestones = [];
            const upcomingMilestones = [];
            for (const p of progressUpdates) {
                achievedMilestones.push(...p.milestonesAchieved);
                upcomingMilestones.push(...p.milestonesPending);
            }
            achievedMilestonesTotal += achievedMilestones.length;
            upcomingMilestonesTotal += upcomingMilestones.length;
            const documents = [];
            for (const inv of myInvestments) {
                if (inv.agreementUrl) {
                    documents.push({
                        title: inv.agreementTitle || `Investment Agreement (${inv.investmentCode})`,
                        url: inv.agreementUrl,
                        category: 'AGREEMENT',
                        uploadedAt: inv.investmentDate,
                    });
                }
                for (const d of inv.supportingDocuments || []) {
                    documents.push({ ...d, category: d.category || 'INVESTMENT_DOC' });
                }
            }
            for (const fr of financialReports) {
                if (fr.reportDocumentUrl) {
                    documents.push({
                        title: fr.reportDocumentTitle || `${fr.periodLabel} Financial Report`,
                        url: fr.reportDocumentUrl,
                        category: 'FINANCIAL_REPORT',
                        uploadedAt: fr.publishedAt || fr.createdAt,
                    });
                }
            }
            for (const pu of progressUpdates) {
                for (const att of pu.attachments || []) {
                    documents.push({ ...att, category: 'PROGRESS_REPORT', uploadedAt: pu.publishedAt || pu.createdAt });
                }
            }
            const listingDocs = sanitizeDocs(listing.supportingDocuments);
            for (const ld of listingDocs) {
                documents.push({ ...ld, category: ld.category || 'STARTUP_DOCUMENT' });
            }
            const totalInvestedUsd = round2(myActive.reduce((s, r) => s + r.netInvestedAmount, 0));
            const currentEstimatedValueUsd = round2(myActive.reduce((s, r) => s + r.currentValuation, 0));
            const unrealizedChangeUsd = round2(currentEstimatedValueUsd - totalInvestedUsd);
            const unrealizedChangePct = totalInvestedUsd > 0 ? round2((unrealizedChangeUsd / totalInvestedUsd) * 100) : 0;
            const realizedProfitLossUsd = round2(myInvestments.reduce((s, r) => s + r.realizedProfitLossUsd, 0));
            const realizedProceedsUsd = round2(myInvestments.reduce((s, r) => s + r.realizedProceedsUsd, 0));
            return {
                listing: {
                    id: listing.id,
                    slug: listing.slug,
                    companyName: listing.companyName,
                    tagline: listing.tagline,
                    industry: listing.industry,
                    stage: listing.stage,
                    instrument: listing.instrument,
                    country: listing.country,
                    city: listing.city,
                    logoUrl: listing.logoUrl,
                    currentBusinessValuation: round2(Number(listing.valuation || 0)),
                    fundingTarget: round2(Number(listing.fundingTarget || 0)),
                    verifiedFundsRaised: round2(Number(listing.verifiedFundsRaised || 0)),
                    status: listing.status,
                },
                investorTotals: {
                    totalInvestedUsd,
                    currentEstimatedValueUsd,
                    unrealizedChangeUsd,
                    unrealizedChangePct,
                    realizedProfitLossUsd,
                    realizedProceedsUsd,
                },
                investments: myInvestments,
                progressUpdates,
                financialReports,
                milestonesAchieved: achievedMilestones,
                milestonesPending: upcomingMilestones,
                documents,
            };
        })
            .filter(Boolean);
        const totalInvestedUsd = round2(activeRecords.reduce((s, r) => s + r.netInvestedAmount, 0));
        const totalGrossCommittedUsd = round2(activeRecords.reduce((s, r) => s + r.grossAmount, 0));
        const currentEstimatedValuationUsd = round2(activeRecords.reduce((s, r) => s + r.currentValuation, 0));
        const totalUnrealizedChangeUsd = round2(currentEstimatedValuationUsd - totalInvestedUsd);
        const totalUnrealizedChangePct = totalInvestedUsd > 0 ? round2((totalUnrealizedChangeUsd / totalInvestedUsd) * 100) : 0;
        const totalRealizedProfitLossUsd = round2(enrichedRecords.reduce((s, r) => s + r.realizedProfitLossUsd, 0));
        const totalRealizedProceedsUsd = round2(enrichedRecords.reduce((s, r) => s + r.realizedProceedsUsd, 0));
        const announcements = publishedProgressRows
            .map((p) => this.formatProgressRow(p, listingMap.get(p.listingId)?.companyName))
            .slice(0, 15);
        return {
            investor: investorProfile,
            generatedAt: new Date().toISOString(),
            summary: {
                totalInvestedUsd,
                totalGrossCommittedUsd,
                currentEstimatedValuationUsd,
                totalUnrealizedChangeUsd,
                totalUnrealizedChangePct,
                totalRealizedProfitLossUsd,
                totalRealizedProceedsUsd,
                startupsCount: startups.length,
                activeCommitmentsCount: activeRecords.length,
                achievedMilestonesCount: achievedMilestonesTotal,
                upcomingMilestonesCount: upcomingMilestonesTotal,
                publishedReportsCount: publishedProgressRows.length + publishedFinancialRows.length,
            },
            startups,
            announcements,
        };
    }
    /**
     * Generate downloadable CSV statement for a specific investor (strictly scoped to userId).
     */
    async generateInvestorStatementCsv(userId) {
        const dashboard = await this.getInvestorTrackingDashboard(userId);
        const headers = [
            'Investment Code',
            'Startup / Company',
            'Investment Date',
            'Structure / Instrument',
            'Ownership %',
            'Agreed Valuation (USD)',
            'Net Invested (USD)',
            'Current Est. Value (USD)',
            'Unrealized Valuation Change (USD)',
            'Unrealized Return %',
            'Realized Profit / Loss (USD)',
            'Realized Proceeds (USD)',
            'Status',
            'Latest Startup Revenue (USD)',
            'Latest Startup Operating P/L (USD - Distinct from Investor Realized P/L)',
        ];
        const lines = [headers.map(escapeCsvCell).join(',')];
        for (const s of dashboard.startups) {
            const latestFin = s.financialReports?.[0] || null;
            for (const inv of s.investments || []) {
                lines.push([
                    inv.investmentCode,
                    s.listing.companyName,
                    inv.investmentDate ? inv.investmentDate.slice(0, 10) : '',
                    inv.investmentStructure || inv.instrument,
                    inv.ownershipPct !== null ? `${inv.ownershipPct}%` : 'N/A',
                    inv.agreedValuation !== null ? inv.agreedValuation.toFixed(2) : '',
                    inv.netInvestedAmount.toFixed(2),
                    inv.currentValuation.toFixed(2),
                    inv.unrealizedValuationChangeUsd.toFixed(2),
                    `${inv.unrealizedReturnPct.toFixed(2)}%`,
                    inv.realizedProfitLossUsd.toFixed(2),
                    inv.realizedProceedsUsd.toFixed(2),
                    inv.status,
                    latestFin ? latestFin.revenueGenerated.toFixed(2) : '',
                    latestFin ? latestFin.netOperatingProfitLoss.toFixed(2) : '',
                ]
                    .map(escapeCsvCell)
                    .join(','));
            }
        }
        const dateTag = new Date().toISOString().slice(0, 10);
        return {
            filename: `avora-investor-statement-${dashboard.investor.accountNumber}-${dateTag}.csv`,
            csv: lines.join('\r\n'),
        };
    }
    /**
     * ADMIN: Generate full investor portfolio CSV export (optional listingId / investorUserId filter).
     */
    async generateAdminPortfolioCsv(filters) {
        const overview = await this.getAdminOverview(filters);
        const headers = [
            'Investment Code',
            'Investor Name',
            'Investor Email',
            'Account Number',
            'Startup / Company',
            'Investment Date',
            'Structure / Instrument',
            'Ownership %',
            'Agreed Valuation (USD)',
            'Net Invested (USD)',
            'Current Est. Valuation (USD)',
            'Unrealized Change (USD)',
            'Unrealized Return %',
            'Realized Profit / Loss (USD)',
            'Status',
            'Notes',
        ];
        const lines = [headers.map(escapeCsvCell).join(',')];
        for (const r of overview.records) {
            lines.push([
                r.investmentCode,
                r.investor.name,
                r.investor.email,
                r.investor.accountNumber,
                r.companyName,
                r.investmentDate ? r.investmentDate.slice(0, 10) : '',
                r.investmentStructure || r.instrument,
                r.ownershipPct !== null ? `${r.ownershipPct}%` : 'N/A',
                r.agreedValuation !== null ? r.agreedValuation.toFixed(2) : '',
                r.netInvestedAmount.toFixed(2),
                r.currentValuation.toFixed(2),
                r.unrealizedValuationChangeUsd.toFixed(2),
                `${r.unrealizedReturnPct.toFixed(2)}%`,
                r.realizedProfitLossUsd.toFixed(2),
                r.status,
                r.notes || '',
            ]
                .map(escapeCsvCell)
                .join(','));
        }
        const dateTag = new Date().toISOString().slice(0, 10);
        return {
            filename: `avora-admin-investor-management-${dateTag}.csv`,
            csv: lines.join('\r\n'),
        };
    }
}
exports.InvestorManagementService = InvestorManagementService;
exports.investorManagementService = new InvestorManagementService();
