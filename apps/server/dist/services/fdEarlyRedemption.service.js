"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fdEarlyRedemptionService = exports.FdEarlyRedemptionService = exports.FD_EARLY_REDEMPTION_DEFAULT_PENALTY_PCT = void 0;
const client_1 = require("@prisma/client");
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../lib/prisma");
const ledger_service_1 = require("./ledger.service");
const auth_service_1 = require("./auth.service");
const package_service_1 = require("./package.service");
const notification_provider_1 = require("../adapters/notification/notification.provider");
decimal_js_1.default.set({ precision: 28, rounding: decimal_js_1.default.ROUND_HALF_UP });
/**
 * FD Early Redemption ("Breaking an FD") Service
 *
 * Rules (enforced server-side only — the frontend only displays backend-provided figures):
 *  1. A user may only REQUEST an early redemption. Nothing is ever auto-processed.
 *  2. Only an ADMIN (with admin 2FA) may approve/process or reject the request.
 *  3. An approved early redemption deducts the configured penalty
 *     (`package_early_exit_penalty_pct`, default 5%) from the FD principal.
 *  4. The penalty is credited to PLATFORM_FEE_REVENUE_<CUR> (platform income) via a balanced journal.
 *  5. The penalty % is snapshotted at request time so later config changes cannot alter a pending quote.
 *  6. Matured FDs must use normal (penalty-free) principal release — they cannot be "broken".
 */
exports.FD_EARLY_REDEMPTION_DEFAULT_PENALTY_PCT = 5.0;
const MAX_PENALTY_PCT = 50.0;
function httpError(message, status = 400, code) {
    const err = new Error(message);
    err.status = status;
    if (code)
        err.code = code;
    return err;
}
class FdEarlyRedemptionService {
    schemaReady = false;
    async ensureSchema() {
        if (this.schemaReady)
            return;
        await prisma_1.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`diw_fd_early_redemptions\` (
        \`id\` VARCHAR(36) NOT NULL,
        \`requestCode\` VARCHAR(40) NOT NULL,
        \`packageId\` VARCHAR(36) NOT NULL,
        \`packageCode\` VARCHAR(30) NOT NULL,
        \`userId\` VARCHAR(36) NOT NULL,
        \`currency\` VARCHAR(10) NOT NULL DEFAULT 'USD',
        \`principalAmount\` DECIMAL(20,8) NOT NULL,
        \`penaltyPct\` DECIMAL(8,4) NOT NULL,
        \`penaltyAmount\` DECIMAL(20,8) NOT NULL,
        \`netAmount\` DECIMAL(20,8) NOT NULL,
        \`maturityDate\` DATETIME NULL,
        \`daysRemainingAtRequest\` INT NULL,
        \`status\` VARCHAR(20) NOT NULL DEFAULT 'PENDING_REVIEW',
        \`userReason\` TEXT NULL,
        \`userAcknowledgedAt\` DATETIME NULL,
        \`adminNotes\` TEXT NULL,
        \`reviewedBy\` VARCHAR(36) NULL,
        \`reviewedByEmail\` VARCHAR(191) NULL,
        \`reviewedAt\` DATETIME NULL,
        \`ledgerReference\` VARCHAR(64) NULL,
        \`requestIp\` VARCHAR(45) NULL,
        \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_fd_er_code\` (\`requestCode\`),
        KEY \`idx_fd_er_pkg\` (\`packageId\`, \`status\`),
        KEY \`idx_fd_er_user\` (\`userId\`, \`createdAt\`),
        KEY \`idx_fd_er_status\` (\`status\`, \`createdAt\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
        this.schemaReady = true;
    }
    /** Reads the configured penalty % (server-side source of truth), clamped to a safe range. */
    async getPenaltyPct() {
        const row = await prisma_1.prisma.cmsSetting
            .findUnique({ where: { key: 'package_early_exit_penalty_pct' } })
            .catch(() => null);
        const raw = Number(row?.value ?? exports.FD_EARLY_REDEMPTION_DEFAULT_PENALTY_PCT);
        if (!Number.isFinite(raw) || raw < 0)
            return exports.FD_EARLY_REDEMPTION_DEFAULT_PENALTY_PCT;
        return Math.min(raw, MAX_PENALTY_PCT);
    }
    /** Pure server-side calculation. Penalty is rounded to 2dp; net = principal - penalty. */
    computeBreakdown(principal, penaltyPct) {
        const principalDec = new decimal_js_1.default(principal);
        const pctDec = new decimal_js_1.default(penaltyPct);
        const penaltyDec = principalDec.times(pctDec).div(100).toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const netDec = principalDec.minus(penaltyDec);
        return { principalDec, pctDec, penaltyDec, netDec };
    }
    async loadOwnedActivePackage(userId, packageId) {
        const pkg = await prisma_1.prisma.investmentPackage.findUnique({ where: { id: packageId } });
        if (!pkg || pkg.userId !== userId) {
            throw httpError('FD package not found on your account.', 404, 'FD_NOT_FOUND');
        }
        if (pkg.status !== client_1.PackageStatus.ACTIVE) {
            throw httpError(`FD ${pkg.packageCode} is in status ${pkg.status}. Only ACTIVE FDs can be considered for early redemption.`, 400, 'FD_INVALID_STATUS_FOR_EARLY_REDEMPTION');
        }
        const evalResult = (0, package_service_1.evaluatePackageRedemptionEligibility)(pkg, new Date());
        if (evalResult.isRedeemable) {
            throw httpError(`FD ${pkg.packageCode} has already reached its maturity/eligible redemption date. Use the standard principal release (no early-redemption deduction applies).`, 400, 'FD_ALREADY_MATURED');
        }
        return { pkg, evalResult };
    }
    async findPendingForPackage(packageId) {
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_fd_early_redemptions\` WHERE \`packageId\` = ? AND \`status\` = 'PENDING_REVIEW' LIMIT 1`, packageId));
        return rows[0] || null;
    }
    mapRow(r) {
        if (!r)
            return null;
        return {
            id: r.id,
            requestCode: r.requestCode,
            packageId: r.packageId,
            packageCode: r.packageCode,
            userId: r.userId,
            currency: r.currency,
            principalAmount: new decimal_js_1.default(String(r.principalAmount)).toFixed(2),
            penaltyPct: Number(r.penaltyPct),
            penaltyAmount: new decimal_js_1.default(String(r.penaltyAmount)).toFixed(2),
            netAmount: new decimal_js_1.default(String(r.netAmount)).toFixed(2),
            maturityDate: r.maturityDate,
            daysRemainingAtRequest: r.daysRemainingAtRequest,
            status: r.status,
            userReason: r.userReason,
            userAcknowledgedAt: r.userAcknowledgedAt,
            adminNotes: r.adminNotes,
            reviewedBy: r.reviewedBy,
            reviewedByEmail: r.reviewedByEmail,
            reviewedAt: r.reviewedAt,
            ledgerReference: r.ledgerReference,
            createdAt: r.createdAt,
            updatedAt: r.updatedAt,
            userEmail: r.userEmail,
            userName: r.userFirstName ? `${r.userFirstName} ${r.userLastName || ''}`.trim() : undefined,
        };
    }
    /** User: preview the early redemption quote (no state change). */
    async getQuote(userId, packageId) {
        await this.ensureSchema();
        const { pkg, evalResult } = await this.loadOwnedActivePackage(userId, packageId);
        const pending = await this.findPendingForPackage(pkg.id);
        const penaltyPct = pending ? Number(pending.penaltyPct) : await this.getPenaltyPct();
        const { principalDec, penaltyDec, netDec } = this.computeBreakdown(pkg.amount.toString(), penaltyPct);
        return {
            packageId: pkg.id,
            packageCode: pkg.packageCode,
            currency: pkg.currency,
            principalAmount: principalDec.toFixed(2),
            penaltyPct,
            penaltyAmount: penaltyDec.toFixed(2),
            netAmount: netDec.toFixed(2),
            maturityDate: evalResult.eligibleRedemptionDate,
            daysRemaining: evalResult.daysRemaining,
            requiresAdminApproval: true,
            pendingRequest: this.mapRow(pending),
            disclosures: [
                `Early redemption before maturity is NOT automatic and requires Admin review and approval.`,
                `If approved, a ${penaltyPct}% early redemption deduction (${penaltyDec.toFixed(2)} ${pkg.currency}) is taken from your FD principal.`,
                `Amount credited to your available wallet if approved: ${netDec.toFixed(2)} ${pkg.currency}.`,
                `Monthly returns already credited remain in your wallet; no further scheduled returns are paid after an approved early redemption.`,
                `Monthly returns continue on schedule while your request is under review. You may cancel a pending request at any time before Admin action.`,
            ],
        };
    }
    /** User: submit an early redemption request (status PENDING_REVIEW — never auto-processed). */
    async requestEarlyRedemption(userId, packageId, params) {
        await this.ensureSchema();
        if (params.acknowledged !== true) {
            throw httpError('You must acknowledge the early redemption deduction and Admin approval requirement before submitting.', 400, 'FD_EARLY_REDEMPTION_ACK_REQUIRED');
        }
        // Same security gates as a withdrawal: credential-change cooldown + 2FA (if enabled)
        await auth_service_1.authService.checkWithdrawalLock(userId);
        await auth_service_1.authService.verify2faForUser(userId, params.twoFactorCode);
        const { pkg, evalResult } = await this.loadOwnedActivePackage(userId, packageId);
        const existing = await this.findPendingForPackage(pkg.id);
        if (existing) {
            throw httpError(`An early redemption request (${existing.requestCode}) is already pending Admin review for FD ${pkg.packageCode}.`, 409, 'FD_EARLY_REDEMPTION_ALREADY_PENDING');
        }
        const penaltyPct = await this.getPenaltyPct();
        const { principalDec, penaltyDec, netDec } = this.computeBreakdown(pkg.amount.toString(), penaltyPct);
        if (netDec.lessThanOrEqualTo(0)) {
            throw httpError('Net early redemption amount must be greater than zero.', 400);
        }
        const id = `fder-${Date.now()}-${Math.random().toString(36).substring(2, 10)}`;
        const requestCode = `FDER-${Date.now().toString().slice(-7)}${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
        const reason = String(params.reason || '').trim().slice(0, 1000) || null;
        await prisma_1.prisma.$executeRawUnsafe(`INSERT INTO \`diw_fd_early_redemptions\`
        (\`id\`, \`requestCode\`, \`packageId\`, \`packageCode\`, \`userId\`, \`currency\`, \`principalAmount\`,
         \`penaltyPct\`, \`penaltyAmount\`, \`netAmount\`, \`maturityDate\`, \`daysRemainingAtRequest\`, \`status\`,
         \`userReason\`, \`userAcknowledgedAt\`, \`requestIp\`)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?, NOW(), ?)`, id, requestCode, pkg.id, pkg.packageCode, userId, pkg.currency, principalDec.toFixed(8), penaltyPct, penaltyDec.toFixed(8), netDec.toFixed(8), evalResult.eligibleRedemptionDate, evalResult.daysRemaining ?? null, reason, params.ipAddress ? String(params.ipAddress).slice(0, 45) : null);
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId,
                action: 'FD_EARLY_REDEMPTION_REQUESTED',
                entity: 'InvestmentPackage',
                entityId: pkg.id,
                details: JSON.stringify({
                    requestCode,
                    packageCode: pkg.packageCode,
                    principal: principalDec.toFixed(2),
                    penaltyPct,
                    penaltyAmount: penaltyDec.toFixed(2),
                    netAmount: netDec.toFixed(2),
                    currency: pkg.currency,
                    reason,
                }),
                ipAddress: params.ipAddress ? String(params.ipAddress).slice(0, 45) : null,
            },
        })
            .catch(() => { });
        const user = await prisma_1.prisma.user.findUnique({ where: { id: userId } });
        if (user) {
            notification_provider_1.notificationService
                .sendEmail({
                to: user.email,
                subject: `FD Early Redemption Request Received - ${requestCode}`,
                html: `
            <div style="font-family: sans-serif; padding: 20px;">
              <h3>Early Redemption Request Submitted</h3>
              <p>Your request to redeem FD <strong>${pkg.packageCode}</strong> before maturity is now <strong>pending Admin review</strong>. It will not be processed automatically.</p>
              <ul>
                <li>FD principal: ${principalDec.toFixed(2)} ${pkg.currency}</li>
                <li>Early redemption deduction (${penaltyPct}%): -${penaltyDec.toFixed(2)} ${pkg.currency}</li>
                <li>Amount credited if approved: <strong>${netDec.toFixed(2)} ${pkg.currency}</strong></li>
              </ul>
              <p>Reference: <strong>${requestCode}</strong></p>
            </div>
          `,
            })
                .catch(() => { });
            notification_provider_1.notificationService
                .sendAdminAlert(`FD Early Redemption Request [${requestCode}]`, `${user.firstName || 'Client'} (${user.email}) requested early redemption of FD ${pkg.packageCode}: principal ${principalDec.toFixed(2)} ${pkg.currency}, ${penaltyPct}% deduction ${penaltyDec.toFixed(2)}, net ${netDec.toFixed(2)}.\nReview in Admin → Packages & Yields → FD Early Redemptions.`, { requestCode, userId, packageCode: pkg.packageCode })
                .catch(() => { });
        }
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_fd_early_redemptions\` WHERE \`id\` = ?`, id));
        return this.mapRow(rows[0]);
    }
    /** User: cancel own pending request. */
    async cancelRequest(userId, requestId) {
        await this.ensureSchema();
        const affected = await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_fd_early_redemptions\`
         SET \`status\` = 'CANCELLED', \`adminNotes\` = COALESCE(\`adminNotes\`, 'Cancelled by client before review')
       WHERE \`id\` = ? AND \`userId\` = ? AND \`status\` = 'PENDING_REVIEW'`, requestId, userId);
        if (!affected) {
            throw httpError('No pending early redemption request found to cancel.', 404);
        }
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId,
                action: 'FD_EARLY_REDEMPTION_CANCELLED_BY_USER',
                entity: 'FdEarlyRedemption',
                entityId: requestId,
                details: 'Client cancelled pending early redemption request',
            },
        })
            .catch(() => { });
        return { success: true };
    }
    async listForUser(userId) {
        await this.ensureSchema();
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_fd_early_redemptions\` WHERE \`userId\` = ? ORDER BY \`createdAt\` DESC LIMIT 100`, userId));
        return rows.map((r) => this.mapRow(r));
    }
    async listForAdmin(filters) {
        await this.ensureSchema();
        const page = Math.max(1, Number(filters.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(filters.limit) || 50));
        const offset = (page - 1) * limit;
        const status = filters.status ? String(filters.status).toUpperCase() : '';
        const where = status ? 'WHERE r.`status` = ?' : '';
        const args = status ? [status] : [];
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT r.*, u.email AS userEmail, u.firstName AS userFirstName, u.lastName AS userLastName
         FROM \`diw_fd_early_redemptions\` r
         LEFT JOIN \`diw_users\` u ON u.id = r.userId
         ${where}
         ORDER BY FIELD(r.\`status\`, 'PENDING_REVIEW') DESC, r.\`createdAt\` DESC
         LIMIT ${limit} OFFSET ${offset}`, ...args));
        const countRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT COUNT(*) AS c FROM \`diw_fd_early_redemptions\` r ${where}`, ...args));
        const summaryRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT \`status\`, COUNT(*) AS c, COALESCE(SUM(\`penaltyAmount\`),0) AS penalty
         FROM \`diw_fd_early_redemptions\` GROUP BY \`status\``));
        const summary = {};
        for (const s of summaryRows) {
            summary[String(s.status)] = {
                count: Number(s.c),
                penaltyTotal: new decimal_js_1.default(String(s.penalty || 0)).toFixed(2),
            };
        }
        return {
            requests: rows.map((r) => this.mapRow(r)),
            total: Number(countRows[0]?.c || 0),
            page,
            limit,
            summary,
            currentPenaltyPct: await this.getPenaltyPct(),
        };
    }
    /**
     * Admin: approve & process an early redemption.
     * Atomic: locks wallet row, re-validates package + request, posts balanced journal,
     * credits net to user available balance, books penalty as platform income, closes the FD.
     */
    async adminApprove(requestId, adminUserId, adminNotes, ipAddress) {
        await this.ensureSchema();
        const reqRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_fd_early_redemptions\` WHERE \`id\` = ?`, requestId));
        const reqRow = reqRows[0];
        if (!reqRow)
            throw httpError('Early redemption request not found.', 404);
        if (reqRow.status !== 'PENDING_REVIEW') {
            throw httpError(`Request ${reqRow.requestCode} is already ${reqRow.status}.`, 409);
        }
        const admin = await prisma_1.prisma.user.findUnique({ where: { id: adminUserId } });
        const wallet = await ledger_service_1.ledgerService.ensureWallet(reqRow.userId);
        const currency = String(reqRow.currency || 'USD').toUpperCase();
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const lockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, currency);
            // Re-read request with row lock to block double approval
            const freshReqRows = (await tx.$queryRawUnsafe(`SELECT * FROM \`diw_fd_early_redemptions\` WHERE \`id\` = ? FOR UPDATE`, requestId));
            const freshReq = freshReqRows[0];
            if (!freshReq || freshReq.status !== 'PENDING_REVIEW') {
                throw httpError(`Request is no longer pending (status: ${freshReq?.status || 'NOT_FOUND'}).`, 409);
            }
            const pkg = await tx.investmentPackage.findUnique({ where: { id: freshReq.packageId } });
            if (!pkg || pkg.userId !== freshReq.userId)
                throw httpError('FD package not found.', 404);
            if (pkg.status !== client_1.PackageStatus.ACTIVE) {
                throw httpError(`FD ${pkg.packageCode} is in status ${pkg.status}; it can no longer be early-redeemed. Reject this request instead.`, 409);
            }
            if ((0, package_service_1.evaluatePackageRedemptionEligibility)(pkg, new Date()).isRedeemable) {
                throw httpError(`FD ${pkg.packageCode} has reached maturity while this request was pending. No early redemption deduction may be applied — reject this request and process the standard principal release instead.`, 409, 'FD_MATURED_DURING_REVIEW');
            }
            // Recompute from the actual package principal + snapshotted penalty % (never trust stored amounts blindly)
            const { principalDec, pctDec, penaltyDec, netDec } = this.computeBreakdown(pkg.amount.toString(), String(freshReq.penaltyPct));
            if (!principalDec.equals(new decimal_js_1.default(String(freshReq.principalAmount)))) {
                throw httpError(`FD principal changed since the request was made (request: ${new decimal_js_1.default(String(freshReq.principalAmount)).toFixed(2)}, current: ${principalDec.toFixed(2)}). Reject and ask the client to resubmit.`, 409);
            }
            const lockedPrinc = new decimal_js_1.default(lockedBal.lockedPrincipal.toString());
            if (lockedPrinc.lessThan(principalDec)) {
                throw httpError(`Insufficient locked principal (${lockedPrinc.toFixed(2)} ${currency}) to process early redemption of ${principalDec.toFixed(2)} ${currency}.`, 409);
            }
            const availBefore = new decimal_js_1.default(lockedBal.availableBalance.toString());
            const availAfter = availBefore.plus(netDec);
            await tx.walletBalance.update({
                where: { id: lockedBal.id },
                data: {
                    availableBalance: availAfter.toFixed(8),
                    lockedPrincipal: lockedPrinc.minus(principalDec).toFixed(8),
                },
            });
            const ledgerRef = `FDER-${pkg.packageCode}`;
            const entries = [
                {
                    accountId: `USER_LOCKED_PRINCIPAL_${currency}`,
                    userId: pkg.userId,
                    direction: 'DEBIT',
                    amount: principalDec.toFixed(8),
                    currency,
                },
                {
                    accountId: `USER_AVAILABLE_${currency}`,
                    userId: pkg.userId,
                    direction: 'CREDIT',
                    amount: netDec.toFixed(8),
                    currency,
                },
            ];
            if (penaltyDec.greaterThan(0)) {
                entries.push({
                    accountId: `PLATFORM_FEE_REVENUE_${currency}`,
                    direction: 'CREDIT',
                    amount: penaltyDec.toFixed(8),
                    currency,
                });
            }
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `FD-EARLY-REDEMPTION-${pkg.packageCode}`,
                referenceType: client_1.JournalReferenceType.PRINCIPAL_RELEASE,
                referenceId: freshReq.requestCode,
                notes: `Early redemption of FD ${pkg.packageCode} (${freshReq.requestCode}): principal ${principalDec.toFixed(2)} ${currency}, ${pctDec.toString()}% deduction ${penaltyDec.toFixed(2)} → platform income, net ${netDec.toFixed(2)} credited to client.`,
                createdBy: adminUserId,
                entries,
            });
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-FDER-${freshReq.requestCode.slice(-14)}`,
                    userId: pkg.userId,
                    packageId: pkg.id,
                    type: client_1.TransactionType.PRINCIPAL_RELEASE,
                    amount: netDec.toFixed(8),
                    currency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: availBefore.toFixed(8),
                    balanceAfter: availAfter.toFixed(8),
                    settlementReference: freshReq.requestCode,
                    createdBy: adminUserId,
                    idempotencyKey: `FD-EARLY-REDEMPTION-${pkg.packageCode}-NET`,
                    notes: `FD ${pkg.packageCode} early redemption (Admin approved). Principal ${principalDec.toFixed(2)} ${currency} − ${pctDec.toString()}% early redemption deduction ${penaltyDec.toFixed(2)} ${currency} = ${netDec.toFixed(2)} ${currency} credited.`,
                },
            });
            if (penaltyDec.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `TX-FDPEN-${freshReq.requestCode.slice(-14)}`,
                        userId: pkg.userId,
                        packageId: pkg.id,
                        type: client_1.TransactionType.FEE,
                        amount: penaltyDec.toFixed(8),
                        currency,
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: availAfter.toFixed(8),
                        balanceAfter: availAfter.toFixed(8),
                        settlementReference: freshReq.requestCode,
                        createdBy: adminUserId,
                        idempotencyKey: `FD-EARLY-REDEMPTION-${pkg.packageCode}-PENALTY`,
                        notes: `${pctDec.toString()}% FD early redemption deduction on ${pkg.packageCode} (${freshReq.requestCode}) → Platform income`,
                    },
                });
            }
            const noteLine = `[${new Date().toISOString()}] EARLY REDEEMED via ${freshReq.requestCode}: principal ${principalDec.toFixed(2)}, deduction ${penaltyDec.toFixed(2)} (${pctDec.toString()}%), net ${netDec.toFixed(2)} ${currency}. Approved by ${admin?.email || adminUserId}.`;
            await tx.investmentPackage.update({
                where: { id: pkg.id },
                data: {
                    status: client_1.PackageStatus.SETTLED,
                    adminNotes: pkg.adminNotes ? `${pkg.adminNotes}\n${noteLine}` : noteLine,
                },
            });
            await tx.$executeRawUnsafe(`UPDATE \`diw_fd_early_redemptions\`
             SET \`status\` = 'APPROVED', \`adminNotes\` = ?, \`reviewedBy\` = ?, \`reviewedByEmail\` = ?,
                 \`reviewedAt\` = NOW(), \`ledgerReference\` = ?, \`penaltyAmount\` = ?, \`netAmount\` = ?
           WHERE \`id\` = ?`, adminNotes ? String(adminNotes).slice(0, 2000) : null, adminUserId, admin?.email || null, ledgerRef, penaltyDec.toFixed(8), netDec.toFixed(8), requestId);
            return {
                requestCode: freshReq.requestCode,
                packageCode: pkg.packageCode,
                userId: pkg.userId,
                currency,
                principalAmount: principalDec.toFixed(2),
                penaltyPct: Number(pctDec.toString()),
                penaltyAmount: penaltyDec.toFixed(2),
                netAmount: netDec.toFixed(2),
                balanceAfter: availAfter.toFixed(2),
            };
        }, { timeout: 45000, maxWait: 15000 });
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'FD_EARLY_REDEMPTION_APPROVED',
                entity: 'InvestmentPackage',
                entityId: reqRow.packageId,
                details: JSON.stringify({ ...result, adminNotes: adminNotes || null }),
                ipAddress: ipAddress ? String(ipAddress).slice(0, 45) : null,
            },
        })
            .catch(() => { });
        const user = await prisma_1.prisma.user.findUnique({ where: { id: result.userId } });
        if (user) {
            notification_provider_1.notificationService
                .sendEmail({
                to: user.email,
                subject: `FD Early Redemption Approved - ${result.requestCode}`,
                html: `
            <div style="font-family: sans-serif; padding: 20px;">
              <h3>Early Redemption Processed</h3>
              <p>Your early redemption of FD <strong>${result.packageCode}</strong> has been approved.</p>
              <ul>
                <li>FD principal: ${result.principalAmount} ${result.currency}</li>
                <li>Early redemption deduction (${result.penaltyPct}%): -${result.penaltyAmount} ${result.currency}</li>
                <li>Credited to your available wallet: <strong>${result.netAmount} ${result.currency}</strong></li>
              </ul>
            </div>
          `,
            })
                .catch(() => { });
        }
        return result;
    }
    /** Admin: reject a pending request (no ledger movement). */
    async adminReject(requestId, adminUserId, reason, ipAddress) {
        await this.ensureSchema();
        const cleanReason = String(reason || '').trim();
        if (cleanReason.length < 3)
            throw httpError('A rejection reason is required.', 400);
        const rows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM \`diw_fd_early_redemptions\` WHERE \`id\` = ?`, requestId));
        const row = rows[0];
        if (!row)
            throw httpError('Early redemption request not found.', 404);
        const admin = await prisma_1.prisma.user.findUnique({ where: { id: adminUserId } });
        const affected = await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_fd_early_redemptions\`
         SET \`status\` = 'REJECTED', \`adminNotes\` = ?, \`reviewedBy\` = ?, \`reviewedByEmail\` = ?, \`reviewedAt\` = NOW()
       WHERE \`id\` = ? AND \`status\` = 'PENDING_REVIEW'`, cleanReason.slice(0, 2000), adminUserId, admin?.email || null, requestId);
        if (!affected)
            throw httpError(`Request ${row.requestCode} is no longer pending.`, 409);
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'FD_EARLY_REDEMPTION_REJECTED',
                entity: 'InvestmentPackage',
                entityId: row.packageId,
                details: JSON.stringify({ requestCode: row.requestCode, packageCode: row.packageCode, reason: cleanReason }),
                ipAddress: ipAddress ? String(ipAddress).slice(0, 45) : null,
            },
        })
            .catch(() => { });
        const user = await prisma_1.prisma.user.findUnique({ where: { id: row.userId } });
        if (user) {
            notification_provider_1.notificationService
                .sendEmail({
                to: user.email,
                subject: `FD Early Redemption Request Update - ${row.requestCode}`,
                html: `
            <div style="font-family: sans-serif; padding: 20px;">
              <h3>Early Redemption Not Approved</h3>
              <p>Your request to redeem FD <strong>${row.packageCode}</strong> early was not approved.</p>
              <p>Reason: <em>${cleanReason}</em></p>
              <p>Your FD remains active and continues under its original terms.</p>
            </div>
          `,
            })
                .catch(() => { });
        }
        return { success: true, requestCode: row.requestCode };
    }
    /** Used by other services to block conflicting actions while a request is pending. */
    async hasPendingRequest(packageId) {
        await this.ensureSchema();
        return Boolean(await this.findPendingForPackage(packageId));
    }
}
exports.FdEarlyRedemptionService = FdEarlyRedemptionService;
exports.fdEarlyRedemptionService = new FdEarlyRedemptionService();
