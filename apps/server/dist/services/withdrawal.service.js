"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withdrawalService = exports.WithdrawalService = void 0;
const client_1 = require("@prisma/client");
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../lib/prisma");
const ledger_service_1 = require("./ledger.service");
const auth_service_1 = require("./auth.service");
const rate_service_1 = require("./rate.service");
const package_service_1 = require("./package.service");
const notification_provider_1 = require("../adapters/notification/notification.provider");
const adminActivityStream_service_1 = require("./adminActivityStream.service");
decimal_js_1.default.set({ precision: 28, rounding: decimal_js_1.default.ROUND_HALF_UP });
class WithdrawalService {
    validationError(message) {
        const err = new Error(message);
        err.status = 400;
        return err;
    }
    /**
     * Submit a new withdrawal request
     * Enforces:
     * 1. 24h Security Cooldown after password reset/change
     * 2. 2FA verification if enabled
     * 3. 1st-of-the-month submission window rule (configurable via CMS settings)
     * 4. Principal release maturity / smart available-balance fallback
     * 5. Network validation (TRC20 vs BEP20) for USDT crypto payouts
     * 6. Double-entry allocation (availableBalance -> pendingSettlement)
     */
    async requestWithdrawal(userId, params) {
        let amountDec = new decimal_js_1.default(params.amount.toString());
        const currency = (params.currency || 'USD').toUpperCase();
        const minSetting = await prisma_1.prisma.cmsSetting
            .findUnique({ where: { key: 'withdrawal_min_amount_usd' } })
            .catch(() => null);
        const minWithdrawalLimit = new decimal_js_1.default(minSetting?.value || '10.00');
        if (amountDec.lessThan(minWithdrawalLimit)) {
            throw this.validationError(`Minimum withdrawal amount is $${minWithdrawalLimit.toFixed(2)} ${currency}.`);
        }
        // 1. Enforce 24-48h Security Cooldown
        await auth_service_1.authService.checkWithdrawalLock(userId);
        // 2. Enforce 2FA verification if user has 2FA enabled
        await auth_service_1.authService.verify2faForUser(userId, params.twoFactorCode);
        // 3. Enforce 1st-of-month window check
        const windowDaySetting = await prisma_1.prisma.cmsSetting.findUnique({
            where: { key: 'withdrawal_window_day' },
        });
        const strictWindowSetting = await prisma_1.prisma.cmsSetting.findUnique({
            where: { key: 'withdrawal_window_strict' },
        });
        const isStrict = strictWindowSetting?.value === 'true'; // default false in dev/testing unless set
        const allowedDay = parseInt(windowDaySetting?.value || '1', 10);
        const today = new Date();
        if (isStrict && today.getUTCDate() !== allowedDay) {
            throw this.validationError(`Withdrawals may only be submitted on the ${allowedDay}st of each month. Current date: ${today.toISOString().split('T')[0]}`);
        }
        let effectiveWithdrawalType = params.withdrawalType === 'PRINCIPAL_RELEASE' ? 'PRINCIPAL_RELEASE' : 'MONTHLY_RETURNS';
        let effectivePackageId = params.packageId || undefined;
        // 4. Validate & Smartly Resolve Principal Release vs Available Balance
        if (effectiveWithdrawalType === 'PRINCIPAL_RELEASE') {
            if (effectivePackageId) {
                const pkg = await prisma_1.prisma.investmentPackage.findUnique({
                    where: { id: effectivePackageId },
                });
                if (!pkg || pkg.userId !== userId) {
                    throw this.validationError('Specified package does not exist or belong to your account');
                }
                if (pkg.status === 'SETTLED' || pkg.status === 'CANCELLED') {
                    throw this.validationError(`Package ${pkg.packageCode} has already been settled or cancelled.`);
                }
                if (pkg.status !== 'MATURED') {
                    (0, package_service_1.assertPackageRedemptionEligible)(pkg, today);
                }
                if (pkg.status === 'ACTIVE') {
                    const relRes = await ledger_service_1.ledgerService.releaseMaturedPrincipal(pkg.id, userId, false);
                    if (amountDec.equals(new decimal_js_1.default(relRes.grossAmount))) {
                        amountDec = new decimal_js_1.default(relRes.netAmountReceived);
                    }
                }
            }
            else {
                const userPackages = await prisma_1.prisma.investmentPackage.findMany({
                    where: { userId },
                    orderBy: { createdAt: 'desc' },
                });
                const eligiblePkg = userPackages.find((p) => p.status === 'MATURED' || (p.status === 'ACTIVE' && (!p.lockInEnd || p.lockInEnd <= today)));
                if (eligiblePkg) {
                    effectivePackageId = eligiblePkg.id;
                    if (eligiblePkg.status === 'ACTIVE') {
                        const relRes = await ledger_service_1.ledgerService.releaseMaturedPrincipal(eligiblePkg.id, userId, false);
                        if (amountDec.equals(new decimal_js_1.default(relRes.grossAmount))) {
                            amountDec = new decimal_js_1.default(relRes.netAmountReceived);
                        }
                    }
                }
                else {
                    // Fallback check: if user has sufficient liquid wallet balance, process from available balance smoothly
                    const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
                    const balRow = wallet.balances.find((b) => b.currency === currency);
                    const currentAvail = new decimal_js_1.default((balRow?.availableBalance ?? 0).toString());
                    if (currentAvail.greaterThanOrEqualTo(amountDec)) {
                        effectiveWithdrawalType = 'MONTHLY_RETURNS';
                    }
                    else {
                        const activeLockedPkg = userPackages.find((p) => p.status === 'ACTIVE' && p.lockInEnd && p.lockInEnd > today);
                        const fmtAvail = `${currency === 'USD' ? '$' : ''}${currentAvail.toFixed(2)} ${currency}`;
                        if (activeLockedPkg) {
                            throw this.validationError(`No matured FD package is ready for principal release yet (Package ${activeLockedPkg.packageCode} matures on ${activeLockedPkg.lockInEnd.toISOString().split('T')[0]}). Your current Available ${currency} Balance is ${fmtAvail}.`);
                        }
                        throw this.validationError(`No FD packages found on your account for principal release. Please select "Available ${currency} Wallet" (Current available balance: ${fmtAvail}).`);
                    }
                }
            }
        }
        // 5. Validate & Normalize Payout Details (including TRC20 vs BEP20 network validation)
        const normalizedDetails = { ...(params.payoutDetails || {}) };
        if (params.payoutMethod === 'USDT_WALLET') {
            const rawAddress = String(normalizedDetails.address || '').trim();
            const rawNetwork = String(normalizedDetails.network || '').toUpperCase().trim();
            if (!rawAddress) {
                throw this.validationError('Please enter a destination USDT wallet address.');
            }
            const isBep20 = rawNetwork.includes('BEP') ||
                rawNetwork.includes('BSC') ||
                (!rawNetwork && rawAddress.startsWith('0x'));
            const network = isBep20 ? 'BEP20' : 'TRC20';
            if (network === 'BEP20') {
                if (!/^0x[a-fA-F0-9]{40}$/.test(rawAddress)) {
                    throw this.validationError('Invalid BEP20 wallet address. BNB Smart Chain (BEP20) addresses must start with "0x" and be 42 hexadecimal characters long.');
                }
            }
            else {
                const trc20Setting = await prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_trc20_enabled' } }).catch(() => null);
                if (trc20Setting?.value !== 'true') {
                    throw this.validationError('TRON (TRC20) network is currently disabled for withdrawals to eliminate network gas friction. Please select BNB Smart Chain (BEP20) with a 0x address.');
                }
                if (!/^T[1-9A-HJ-NP-Za-km-z]{32,35}$/.test(rawAddress)) {
                    throw this.validationError('Invalid TRC20 wallet address. TRON (TRC20) addresses must start with "T" and be 34 characters long.');
                }
            }
            normalizedDetails.address = rawAddress;
            normalizedDetails.network = network;
            normalizedDetails.networkLabel =
                network === 'BEP20' ? 'BNB Smart Chain (BEP20)' : 'TRON Network (TRC20)';
        }
        if (!normalizedDetails.sourceBalance) {
            normalizedDetails.sourceBalance =
                effectiveWithdrawalType === 'PRINCIPAL_RELEASE' ? 'FD_PRINCIPAL' : `${currency}_WALLET`;
        }
        if (!normalizedDetails.sourceBalanceLabel) {
            normalizedDetails.sourceBalanceLabel =
                effectiveWithdrawalType === 'PRINCIPAL_RELEASE'
                    ? 'Matured FD Package Principal'
                    : currency === 'USDT'
                        ? 'Available USDT Wallet'
                        : 'Available USD Wallet';
        }
        // 6. Compute Real-Time Currency Conversion & Withdrawal Pricing (Admin-controlled FX rates & fee/spread)
        const [feeSetting, bankWireFeeSetting, intlFeeSetting, domFeeSetting, cryptoFeeSetting, bep20FeeSetting, fxSpreadSetting,] = await Promise.all([
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_fee_percent' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_bank_wire_fee_percent' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_international_fee_percent' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_domestic_fee_percent' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_crypto_fee_percent' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_bep20_fee_percent' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'withdrawal_fx_spread_percent' } }).catch(() => null),
        ]);
        const defaultFeePct = Math.max(0, Number(feeSetting?.value || '0') || 0);
        const bankWireFeePct = bankWireFeeSetting?.value
            ? Math.max(0, Number(bankWireFeeSetting.value))
            : intlFeeSetting?.value
                ? Math.max(0, Number(intlFeeSetting.value))
                : 5.0; // 5% minimum standard for bank withdrawals
        const intlFeePct = bankWireFeePct;
        const domFeePct = domFeeSetting?.value ? Math.max(0, Number(domFeeSetting.value)) : 5.0;
        const rawCryptoFeeNum = Number(bep20FeeSetting?.value ?? cryptoFeeSetting?.value ?? '2.0');
        // Mandatory 2% withdrawal fee for BEP-20 (BNB Smart Chain) withdrawals
        const cryptoFeePct = !Number.isFinite(rawCryptoFeeNum) || rawCryptoFeeNum <= 0 || rawCryptoFeeNum === 1.0
            ? 2.0
            : Math.max(2.0, rawCryptoFeeNum);
        const fxSpreadPct = Math.max(0, Number(fxSpreadSetting?.value || '0') || 0);
        // Determine withdrawal rail & applicable fee percentage
        const isCrypto = params.payoutMethod === 'USDT_WALLET';
        const isBep20Withdrawal = isCrypto && String(normalizedDetails.network || 'BEP20').toUpperCase() === 'BEP20';
        const isDomestic = params.payoutMethod === 'BANK_TRANSFER' &&
            (Boolean(normalizedDetails.isDomestic) ||
                String(normalizedDetails.withdrawalRail || '').toUpperCase() === 'DOMESTIC_LOCAL' ||
                String(normalizedDetails.withdrawalRail || '').toUpperCase() === 'DOMESTIC');
        let feePct = defaultFeePct;
        let effectiveRail = isCrypto ? 'USDT_BLOCKCHAIN' : 'INTERNATIONAL_SWIFT';
        if (isBep20Withdrawal) {
            feePct = cryptoFeePct; // Strictly 2% (or configured >= 2%) for BEP-20 withdrawals
            effectiveRail = 'USDT_BEP20';
        }
        else if (isCrypto) {
            feePct = cryptoFeePct;
        }
        else if (isDomestic) {
            feePct = domFeePct;
            effectiveRail = 'DOMESTIC_LOCAL';
        }
        else {
            feePct = intlFeePct;
            effectiveRail = 'INTERNATIONAL_SWIFT';
        }
        const rawPayoutCurrency = String(normalizedDetails.payoutCurrency || normalizedDetails.currency || currency)
            .trim()
            .toUpperCase();
        const payoutCurrency = params.payoutMethod === 'USDT_WALLET' ? 'USDT' : rawPayoutCurrency || currency;
        const benchmarkRateNum = payoutCurrency === 'USD' || payoutCurrency === 'USDT'
            ? 1.0
            : await rate_service_1.rateService.getRate(payoutCurrency);
        const benchmarkRateDec = new decimal_js_1.default(benchmarkRateNum || 1);
        const effectiveRateDec = payoutCurrency === currency || (payoutCurrency === 'USDT' && currency === 'USDT')
            ? new decimal_js_1.default(1)
            : benchmarkRateDec.times(new decimal_js_1.default(1).minus(new decimal_js_1.default(fxSpreadPct).div(100)));
        const withdrawalFeeAmount = amountDec
            .times(new decimal_js_1.default(feePct).div(100))
            .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        const netSettlementAmount = decimal_js_1.default.max(new decimal_js_1.default(0), amountDec.minus(withdrawalFeeAmount));
        const estimatedPayoutAmount = netSettlementAmount
            .times(effectiveRateDec)
            .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
        normalizedDetails.payoutCurrency = payoutCurrency;
        normalizedDetails.withdrawalRail = effectiveRail;
        normalizedDetails.benchmarkExchangeRate = Number(benchmarkRateDec.toFixed(6));
        normalizedDetails.effectiveExchangeRate = Number(effectiveRateDec.toFixed(6));
        normalizedDetails.withdrawalFeePct = feePct;
        normalizedDetails.fxSpreadPct = fxSpreadPct;
        normalizedDetails.grossAmount = amountDec.toFixed(2);
        normalizedDetails.withdrawalFeeAmount = withdrawalFeeAmount.toFixed(2);
        normalizedDetails.netSettlementAmount = netSettlementAmount.toFixed(2);
        normalizedDetails.estimatedPayoutAmount = estimatedPayoutAmount.toFixed(2);
        const requestCode = `WTH-${Date.now().toString().slice(-6)}${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
        const idempotencyKey = `WTH-REQ-${userId}-${requestCode}`;
        const user = await prisma_1.prisma.user.findUnique({ where: { id: userId } });
        if (!user)
            throw new Error('User not found');
        const payoutDesc = params.payoutMethod === 'USDT_WALLET'
            ? `USDT_WALLET (${normalizedDetails.network})`
            : params.payoutMethod;
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            // Lock user wallet
            const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
            const lockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, currency);
            const availBal = new decimal_js_1.default(lockedBal.availableBalance.toString());
            const pendingSettlement = new decimal_js_1.default(lockedBal.pendingSettlement.toString());
            if (availBal.lessThan(amountDec)) {
                const fmtAvail = `${currency === 'USD' ? '$' : ''}${availBal.toFixed(2)} ${currency}`;
                const fmtReq = `${currency === 'USD' ? '$' : ''}${amountDec.toFixed(2)} ${currency}`;
                throw this.validationError(`Insufficient available ${currency} balance (Available: ${fmtAvail}, Requested: ${fmtReq}).`);
            }
            const newAvail = availBal.minus(amountDec);
            const newPending = pendingSettlement.plus(amountDec);
            // Update balances
            await tx.walletBalance.update({
                where: { id: lockedBal.id },
                data: {
                    availableBalance: newAvail.toFixed(8),
                    pendingSettlement: newPending.toFixed(8),
                },
            });
            // Double-entry: Debit User Available Liability, Credit Pending Settlement Transit Liability
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey,
                referenceType: client_1.JournalReferenceType.WITHDRAWAL_REQUEST,
                referenceId: requestCode,
                notes: `Withdrawal request ${requestCode} via ${payoutDesc} from ${normalizedDetails.sourceBalanceLabel}`,
                createdBy: userId,
                entries: [
                    {
                        accountId: `USER_AVAILABLE_${currency}`,
                        userId,
                        direction: 'DEBIT',
                        amount: amountDec.toFixed(8),
                        currency,
                    },
                    {
                        accountId: `PENDING_SETTLEMENT_TRANSIT_${currency}`,
                        userId,
                        direction: 'CREDIT',
                        amount: amountDec.toFixed(8),
                        currency,
                    },
                ],
            });
            // Record User-facing Transaction
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-WTH-${requestCode}`,
                    userId,
                    packageId: effectivePackageId || null,
                    type: client_1.TransactionType.WITHDRAWAL_REQUEST,
                    amount: amountDec.toFixed(8),
                    currency,
                    status: client_1.TransactionStatus.PENDING,
                    balanceBefore: availBal.toFixed(8),
                    balanceAfter: newAvail.toFixed(8),
                    settlementReference: requestCode,
                    createdBy: userId,
                    idempotencyKey,
                    notes: `Withdrawal requested via ${payoutDesc} (${normalizedDetails.sourceBalanceLabel}) | Requested: ${amountDec.toFixed(2)} ${currency} | Fee (${feePct}%): -${withdrawalFeeAmount.toFixed(2)} ${currency} | Net Payout: ${netSettlementAmount.toFixed(2)} ${currency}`,
                },
            });
            // Create WithdrawalRequest Record
            const withdrawal = await tx.withdrawalRequest.create({
                data: {
                    requestCode,
                    userId,
                    packageId: effectivePackageId || null,
                    withdrawalType: effectiveWithdrawalType,
                    amount: amountDec.toFixed(8),
                    currency,
                    payoutMethod: params.payoutMethod,
                    payoutDetails: JSON.stringify(normalizedDetails),
                    status: client_1.WithdrawalStatus.REQUESTED,
                    requestWindowDate: today,
                },
            });
            return { withdrawal, balanceAfter: newAvail.toFixed(2) };
        }, { timeout: 30000, maxWait: 10000 });
        // Email notification (non-blocking)
        notification_provider_1.notificationService.sendEmail({
            to: user.email,
            subject: `Withdrawal Request Received - ${requestCode}`,
            html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h3>Withdrawal Request Submitted</h3>
          <p>We received your withdrawal request of <strong>${currency === 'USD' ? '$' : ''}${amountDec.toFixed(2)} ${currency}</strong> from <strong>${normalizedDetails.sourceBalanceLabel}</strong> via <strong>${payoutDesc}</strong>.</p>
          <p>Reference: <strong>${requestCode}</strong></p>
          <p>Target processing window is ~15 business days. You can track status on your investor dashboard.</p>
        </div>
      `,
        }).catch(() => { });
        notification_provider_1.notificationService.sendAdminAlert(`New Withdrawal Request [${requestCode}]`, `${user.firstName || 'Client'} (${user.email}) requested withdrawal of ${amountDec.toFixed(4)} ${currency} via ${payoutDesc} (Source: ${normalizedDetails.sourceBalanceLabel}).\nReview & approve in Admin → Alerts & Pending Queue or Settlements.`, { requestCode, userId, email: user.email, amount: amountDec.toFixed(4), currency, payoutMethod: params.payoutMethod }).catch(() => { });
        // NOTE: Newly submitted withdrawal requests intentionally route first to Admin Alerts & Pending Queue
        // and Settlements for compliance review. They enter Live Transactions (adminActivityStreamService)
        // once Admin approves or settles/rejects the request.
        return result;
    }
    /**
     * Admin: Approve a pending withdrawal request for payout dispatch.
     * Transitions status from REQUESTED / UNDER_REVIEW -> APPROVED and publishes
     * the approved withdrawal into the Live Activity (Live Transactions) stream.
     */
    async adminApproveWithdrawal(withdrawalId, adminUserId, adminNotes) {
        const wth = await prisma_1.prisma.withdrawalRequest.findUnique({
            where: { id: withdrawalId },
            include: { user: true },
        });
        if (!wth)
            throw new Error('Withdrawal request not found');
        if (wth.status !== client_1.WithdrawalStatus.REQUESTED &&
            wth.status !== client_1.WithdrawalStatus.UNDER_REVIEW) {
            throw this.validationError(`Withdrawal ${wth.requestCode} cannot be approved from status: ${wth.status}`);
        }
        const amountDec = new decimal_js_1.default(wth.amount.toString());
        let parsedDetails = {};
        try {
            parsedDetails = wth.payoutDetails ? JSON.parse(wth.payoutDetails) : {};
        }
        catch {
            parsedDetails = {};
        }
        const feeAmtStr = parsedDetails?.withdrawalFeeAmount
            ? new decimal_js_1.default(String(parsedDetails.withdrawalFeeAmount)).toFixed(2)
            : '0.00';
        const netAmtStr = parsedDetails?.netSettlementAmount
            ? new decimal_js_1.default(String(parsedDetails.netSettlementAmount)).toFixed(2)
            : amountDec.minus(new decimal_js_1.default(feeAmtStr)).toFixed(2);
        const feePct = Number(parsedDetails?.withdrawalFeePct || 0);
        const payoutDesc = wth.payoutMethod === 'USDT_WALLET' && parsedDetails?.network
            ? `USDT_WALLET (${parsedDetails.network})`
            : wth.payoutMethod;
        const updated = await prisma_1.prisma.withdrawalRequest.update({
            where: { id: withdrawalId },
            data: {
                status: client_1.WithdrawalStatus.APPROVED,
                reviewedBy: adminUserId,
                adminNotes: adminNotes?.trim() ? adminNotes.trim() : wth.adminNotes,
            },
        });
        // Notify client that their withdrawal has been approved and queued for dispatch
        notification_provider_1.notificationService
            .sendEmail({
            to: wth.user.email,
            subject: `Withdrawal Approved - ${wth.requestCode}`,
            html: `
          <div style="font-family: sans-serif; padding: 20px;">
            <h3>Withdrawal Approved</h3>
            <p>Your withdrawal request <strong>${wth.requestCode}</strong> for <strong>${wth.currency === 'USD' ? '$' : ''}${amountDec.toFixed(2)} ${wth.currency}</strong> via <strong>${payoutDesc}</strong> has been approved by our Operations Desk.</p>
            <p>Net Payout Queued: <strong>${netAmtStr} ${wth.currency}</strong>${Number(feeAmtStr) > 0 ? ` (after ${feePct}% fee: ${feeAmtStr} ${wth.currency})` : ''}.</p>
            <p>You will receive final payout reference / TX hash once settlement is dispatched.</p>
          </div>
        `,
        })
            .catch(() => { });
        // Publish into Real-Time Live Activity (Live Transactions) upon Admin approval
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: wth.requestCode,
            userId: wth.userId,
            userEmail: wth.user?.email,
            userName: `${wth.user?.firstName || ''} ${wth.user?.lastName || ''}`.trim() || wth.user?.email,
            category: 'WITHDRAWAL',
            action: 'WITHDRAWAL',
            asset: wth.currency,
            amount: amountDec.toFixed(4),
            feeAmount: feeAmtStr,
            feeCurrency: wth.currency,
            status: 'PROCESSING',
            paymentStatus: 'APPROVED',
            lifecycleStage: '2/3 Approved by Admin — Queued for Payout Dispatch',
            balanceDelta: `Approved -${amountDec.toFixed(2)} ${wth.currency} (Fee: ${feeAmtStr}, Net Payout: ${netAmtStr})`,
            paymentMethod: wth.payoutMethod,
            edgeCaseFlag: 'NONE',
            summary: `Withdrawal approved by Admin (${wth.requestCode}): ${amountDec.toFixed(2)} ${wth.currency} via ${payoutDesc} • Fee (${feePct}%): ${feeAmtStr} ${wth.currency} • Net Payout: ${netAmtStr} ${wth.currency}`,
            metadata: {
                withdrawalId: wth.id,
                adminUserId,
                feePct,
                netSettlementAmount: netAmtStr,
                payoutMethod: wth.payoutMethod,
            },
        })
            .catch(() => { });
        return updated;
    }
    /**
     * Admin: Approve and settle withdrawal
     */
    async adminSettleWithdrawal(withdrawalId, adminUserId, settlementReference, adminNotes) {
        const cleanRef = (settlementReference || '').trim();
        if (cleanRef.length < 4) {
            throw this.validationError('A valid payout settlement reference / TX hash (minimum 4 characters) is required');
        }
        const wth = await prisma_1.prisma.withdrawalRequest.findUnique({
            where: { id: withdrawalId },
            include: { user: true },
        });
        if (!wth)
            throw new Error('Withdrawal request not found');
        if (wth.status !== client_1.WithdrawalStatus.REQUESTED &&
            wth.status !== client_1.WithdrawalStatus.UNDER_REVIEW &&
            wth.status !== client_1.WithdrawalStatus.APPROVED) {
            throw new Error(`Withdrawal is already in status: ${wth.status}`);
        }
        const duplicateWth = await prisma_1.prisma.withdrawalRequest.findFirst({
            where: {
                settlementReference: cleanRef,
                status: client_1.WithdrawalStatus.SETTLED,
                id: { not: withdrawalId },
            },
        });
        if (duplicateWth) {
            throw this.validationError(`Settlement reference ${cleanRef} has already been used on withdrawal ${duplicateWth.requestCode}.`);
        }
        const amountDec = new decimal_js_1.default(wth.amount.toString());
        const idempotencyKey = `WTH-SETTLE-${wth.requestCode}`;
        const wallet = await ledger_service_1.ledgerService.ensureWallet(wth.userId);
        const settled = await prisma_1.prisma.$transaction(async (tx) => {
            // Lock user wallet first to serialize concurrent settlement/rejection
            const lockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, wth.currency);
            const freshWth = await tx.withdrawalRequest.findUnique({
                where: { id: withdrawalId },
            });
            if (!freshWth ||
                (freshWth.status !== client_1.WithdrawalStatus.REQUESTED &&
                    freshWth.status !== client_1.WithdrawalStatus.UNDER_REVIEW &&
                    freshWth.status !== client_1.WithdrawalStatus.APPROVED)) {
                throw new Error(`Withdrawal is already in status: ${freshWth?.status || 'NOT_FOUND'}`);
            }
            const pendingSettlement = new decimal_js_1.default(lockedBal.pendingSettlement.toString());
            if (pendingSettlement.lessThan(amountDec)) {
                throw new Error(`Cannot settle withdrawal ${wth.requestCode}: pending settlement balance (${pendingSettlement.toFixed(2)} ${wth.currency}) is lower than withdrawal amount (${amountDec.toFixed(2)} ${wth.currency}).`);
            }
            const newPending = pendingSettlement.minus(amountDec);
            await tx.walletBalance.update({
                where: { id: lockedBal.id },
                data: { pendingSettlement: newPending.toFixed(8) },
            });
            let parsedDetails = {};
            try {
                parsedDetails = wth.payoutDetails ? JSON.parse(wth.payoutDetails) : {};
            }
            catch {
                parsedDetails = {};
            }
            const netUpper = String(parsedDetails?.network || '').toUpperCase();
            const isTrc20 = netUpper.includes('TRC');
            let finalRef = cleanRef;
            if (wth.currency === 'USDT' || wth.payoutMethod === 'USDT_WALLET') {
                if (isTrc20 && /^0x[0-9a-fA-F]{64}$/.test(finalRef)) {
                    finalRef = finalRef.slice(2);
                }
                else if (!isTrc20 && /^[0-9a-fA-F]{64}$/.test(finalRef)) {
                    finalRef = `0x${finalRef}`;
                }
            }
            // Double-entry: Debit Pending Settlement Transit, Credit Net Treasury Payout + Platform Withdrawal Fee Revenue
            const upperWthCur = (wth.currency || 'USD').toUpperCase();
            const treasuryAccount = wth.payoutMethod === 'USDT_WALLET'
                ? 'PLATFORM_TREASURY_USDT'
                : upperWthCur === 'USD'
                    ? 'PLATFORM_TREASURY_USD'
                    : `PLATFORM_TREASURY_${upperWthCur}`;
            const isBep20Settle = wth.payoutMethod === 'USDT_WALLET' &&
                (netUpper.includes('BEP') || netUpper.includes('BSC') || !isTrc20);
            const storedFeePctNum = Number(parsedDetails?.withdrawalFeePct ?? 0);
            const effectiveSettleFeePct = isBep20Settle && (!Number.isFinite(storedFeePctNum) || storedFeePctNum < 2.0)
                ? 2.0
                : Number.isFinite(storedFeePctNum) && storedFeePctNum > 0
                    ? storedFeePctNum
                    : 0;
            const computedFeeFromPct = amountDec
                .times(new decimal_js_1.default(effectiveSettleFeePct).div(100))
                .toDecimalPlaces(2, decimal_js_1.default.ROUND_HALF_UP);
            const rawStoredFeeDec = new decimal_js_1.default(new decimal_js_1.default(String(parsedDetails?.withdrawalFeeAmount || '0')).toFixed(8));
            const rawFeeDec = decimal_js_1.default.max(rawStoredFeeDec, computedFeeFromPct);
            const feeDec = rawFeeDec.greaterThan(0) && rawFeeDec.lessThan(amountDec) ? rawFeeDec : new decimal_js_1.default(0);
            const netSettlementDec = amountDec.minus(feeDec);
            parsedDetails.withdrawalFeePct = effectiveSettleFeePct;
            parsedDetails.grossAmount = amountDec.toFixed(2);
            parsedDetails.withdrawalFeeAmount = feeDec.toFixed(2);
            parsedDetails.netSettlementAmount = netSettlementDec.toFixed(2);
            const settleEntries = [
                {
                    accountId: `PENDING_SETTLEMENT_TRANSIT_${upperWthCur}`,
                    userId: wth.userId,
                    direction: 'DEBIT',
                    amount: amountDec.toFixed(8),
                    currency: upperWthCur,
                },
            ];
            if (netSettlementDec.greaterThan(0)) {
                settleEntries.push({
                    accountId: treasuryAccount,
                    direction: 'CREDIT',
                    amount: netSettlementDec.toFixed(8),
                    currency: upperWthCur,
                });
            }
            if (feeDec.greaterThan(0)) {
                settleEntries.push({
                    accountId: `PLATFORM_FEE_REVENUE_${upperWthCur}`,
                    direction: 'CREDIT',
                    amount: feeDec.toFixed(8),
                    currency: upperWthCur,
                });
            }
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey,
                referenceType: client_1.JournalReferenceType.WITHDRAWAL_SETTLEMENT,
                referenceId: wth.requestCode,
                notes: feeDec.greaterThan(0)
                    ? `Settled withdrawal ${wth.requestCode} (Net payout: ${netSettlementDec.toFixed(2)} ${upperWthCur}, Platform fee: ${feeDec.toFixed(2)} ${upperWthCur}, Ref: ${finalRef})`
                    : `Settled withdrawal ${wth.requestCode} (Ref: ${finalRef})`,
                createdBy: adminUserId,
                entries: settleEntries,
            });
            // Transaction Record (User Payout + Platform Fee if applicable)
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-SETTLE-${wth.requestCode}`,
                    userId: wth.userId,
                    packageId: wth.packageId,
                    type: client_1.TransactionType.WITHDRAWAL_SETTLEMENT,
                    amount: netSettlementDec.toFixed(8),
                    currency: upperWthCur,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: lockedBal.availableBalance,
                    balanceAfter: lockedBal.availableBalance,
                    settlementReference: finalRef,
                    createdBy: adminUserId,
                    idempotencyKey,
                    notes: `Withdrawal settled. Net payout: ${netSettlementDec.toFixed(2)} ${upperWthCur}${feeDec.greaterThan(0) ? ` (after ${parsedDetails?.withdrawalFeePct || 0}% fee: ${feeDec.toFixed(2)} ${upperWthCur})` : ''}. Ref: ${finalRef}`,
                },
            });
            if (feeDec.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `TX-WTHF-${wth.requestCode.slice(-14)}`,
                        userId: wth.userId,
                        packageId: wth.packageId,
                        type: client_1.TransactionType.FEE,
                        amount: feeDec.toFixed(8),
                        currency: upperWthCur,
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: lockedBal.availableBalance,
                        balanceAfter: lockedBal.availableBalance,
                        settlementReference: wth.requestCode,
                        createdBy: adminUserId,
                        idempotencyKey: `${idempotencyKey}-FEE`,
                        notes: `${parsedDetails?.withdrawalFeePct || 0}% Withdrawal processing fee collected on ${wth.requestCode}`,
                    },
                });
            }
            // Update WithdrawalRequest
            const updatedWth = await tx.withdrawalRequest.update({
                where: { id: withdrawalId },
                data: {
                    status: client_1.WithdrawalStatus.SETTLED,
                    payoutDetails: JSON.stringify(parsedDetails),
                    settlementReference: finalRef,
                    adminNotes: adminNotes || null,
                    reviewedBy: adminUserId,
                    settledAt: new Date(),
                },
            });
            return updatedWth;
        }, { timeout: 45000, maxWait: 15000 });
        // Email alert (non-blocking)
        notification_provider_1.notificationService.sendEmail({
            to: wth.user.email,
            subject: `Withdrawal Settled - ${wth.requestCode}`,
            html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h3>Withdrawal Dispatched</h3>
          <p>Your withdrawal of <strong>${wth.currency === 'USD' ? '$' : ''}${amountDec.toFixed(2)} ${wth.currency}</strong> has been completed.</p>
          <p>Payout Reference / UTR / TX Hash: <strong>${settled.settlementReference || settlementReference}</strong></p>
        </div>
      `,
        }).catch(() => { });
        let settledDetails = {};
        try {
            settledDetails = settled.payoutDetails ? JSON.parse(settled.payoutDetails) : {};
        }
        catch { }
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: wth.requestCode,
            userId: wth.userId,
            userEmail: wth.user?.email,
            userName: `${wth.user?.firstName || ''} ${wth.user?.lastName || ''}`.trim() || wth.user?.email,
            category: 'WITHDRAWAL',
            action: 'WITHDRAWAL',
            asset: wth.currency,
            amount: amountDec.toFixed(4),
            feeAmount: settledDetails.withdrawalFeeAmount ? String(settledDetails.withdrawalFeeAmount) : undefined,
            feeCurrency: wth.currency,
            status: 'COMPLETED',
            paymentStatus: 'SETTLED',
            lifecycleStage: '3/3 Settled & Payout Dispatched',
            balanceDelta: `Settled ${amountDec.toFixed(2)} ${wth.currency} (Net: ${settledDetails.netSettlementAmount || amountDec.toFixed(2)} ${wth.currency})`,
            txHash: settled.settlementReference || settlementReference,
            paymentMethod: wth.payoutMethod,
            edgeCaseFlag: 'NONE',
            summary: `Withdrawal settled (${wth.requestCode}): ${amountDec.toFixed(2)} ${wth.currency} via ${wth.payoutMethod} (Ref/TX: ${settled.settlementReference || settlementReference})`,
            metadata: { adminUserId, feePct: settledDetails.withdrawalFeePct || 0, netSent: settledDetails.netSettlementAmount },
        })
            .catch(() => { });
        return settled;
    }
    /**
     * Admin: Reject withdrawal and refund funds to available balance
     */
    async adminRejectWithdrawal(withdrawalId, adminUserId, reason) {
        const wth = await prisma_1.prisma.withdrawalRequest.findUnique({
            where: { id: withdrawalId },
            include: { user: true },
        });
        if (!wth)
            throw new Error('Withdrawal request not found');
        if (wth.status !== client_1.WithdrawalStatus.REQUESTED &&
            wth.status !== client_1.WithdrawalStatus.UNDER_REVIEW &&
            wth.status !== client_1.WithdrawalStatus.APPROVED) {
            throw new Error(`Cannot reject withdrawal in status: ${wth.status}`);
        }
        const amountDec = new decimal_js_1.default(wth.amount.toString());
        const idempotencyKey = `WTH-REJECT-${wth.requestCode}`;
        const wallet = await ledger_service_1.ledgerService.ensureWallet(wth.userId);
        const rejected = await prisma_1.prisma.$transaction(async (tx) => {
            // Lock user wallet first to serialize concurrent settlement/rejection
            const lockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, wth.currency);
            const freshWth = await tx.withdrawalRequest.findUnique({
                where: { id: withdrawalId },
            });
            if (!freshWth ||
                (freshWth.status !== client_1.WithdrawalStatus.REQUESTED &&
                    freshWth.status !== client_1.WithdrawalStatus.UNDER_REVIEW &&
                    freshWth.status !== client_1.WithdrawalStatus.APPROVED)) {
                throw new Error(`Cannot reject withdrawal in status: ${freshWth?.status || 'NOT_FOUND'}`);
            }
            const availBal = new decimal_js_1.default(lockedBal.availableBalance.toString());
            const pendingBal = new decimal_js_1.default(lockedBal.pendingSettlement.toString());
            if (pendingBal.lessThan(amountDec)) {
                throw new Error('Cannot refund withdrawal: pending settlement balance is lower than withdrawal amount (already processed).');
            }
            const newAvail = availBal.plus(amountDec);
            const newPending = pendingBal.minus(amountDec);
            await tx.walletBalance.update({
                where: { id: lockedBal.id },
                data: {
                    availableBalance: newAvail.toFixed(8),
                    pendingSettlement: newPending.toFixed(8),
                },
            });
            // Double-entry reversing journal: Debit Pending Settlement, Credit Available Liability
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey,
                referenceType: client_1.JournalReferenceType.WITHDRAWAL_REJECTED,
                referenceId: wth.requestCode,
                notes: `Rejected withdrawal ${wth.requestCode}. Reason: ${reason}`,
                createdBy: adminUserId,
                entries: [
                    {
                        accountId: `PENDING_SETTLEMENT_TRANSIT_${(wth.currency || 'USD').toUpperCase()}`,
                        userId: wth.userId,
                        direction: 'DEBIT',
                        amount: amountDec.toFixed(8),
                        currency: wth.currency,
                    },
                    {
                        accountId: `USER_AVAILABLE_${(wth.currency || 'USD').toUpperCase()}`,
                        userId: wth.userId,
                        direction: 'CREDIT',
                        amount: amountDec.toFixed(8),
                        currency: wth.currency,
                    },
                ],
            });
            // Transaction Record
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-REJ-${wth.requestCode}`,
                    userId: wth.userId,
                    packageId: wth.packageId,
                    type: client_1.TransactionType.REVERSAL,
                    amount: amountDec.toFixed(8),
                    currency: wth.currency,
                    status: client_1.TransactionStatus.REVERSED,
                    balanceBefore: availBal.toFixed(8),
                    balanceAfter: newAvail.toFixed(8),
                    settlementReference: wth.requestCode,
                    createdBy: adminUserId,
                    idempotencyKey,
                    notes: `Withdrawal rejected & refunded: ${reason}`,
                },
            });
            // Update WithdrawalRequest
            const updatedWth = await tx.withdrawalRequest.update({
                where: { id: withdrawalId },
                data: {
                    status: client_1.WithdrawalStatus.REJECTED,
                    adminNotes: reason,
                    reviewedBy: adminUserId,
                },
            });
            adminActivityStream_service_1.adminActivityStreamService
                .recordEvent({
                referenceCode: wth.requestCode,
                userId: wth.userId,
                userEmail: wth.user?.email,
                userName: `${wth.user?.firstName || ''} ${wth.user?.lastName || ''}`.trim() || wth.user?.email,
                category: 'WITHDRAWAL',
                action: 'WITHDRAWAL',
                asset: wth.currency,
                amount: amountDec.toFixed(4),
                status: 'REJECTED',
                paymentStatus: 'REFUNDED',
                lifecycleStage: 'Withdrawal Rejected — Funds Returned to Available Balance',
                balanceBefore: availBal.toFixed(8),
                balanceAfter: newAvail.toFixed(8),
                balanceDelta: `+${amountDec.toFixed(2)} ${wth.currency} Refunded`,
                paymentMethod: wth.payoutMethod,
                edgeCaseFlag: 'REJECTED',
                summary: `Withdrawal rejected & refunded (${wth.requestCode}): ${reason}`,
                metadata: { adminUserId, reason },
            })
                .catch(() => { });
            return updatedWth;
        }, { timeout: 30000, maxWait: 10000 });
        // Email alert (non-blocking)
        notification_provider_1.notificationService.sendEmail({
            to: wth.user.email,
            subject: `Withdrawal Request Update - ${wth.requestCode}`,
            html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h3>Withdrawal Rejected</h3>
          <p>Your withdrawal request of <strong>$${amountDec.toFixed(2)} ${wth.currency}</strong> could not be processed.</p>
          <p>Reason: <em>${reason}</em></p>
          <p>The funds have been returned to your available platform wallet balance.</p>
        </div>
      `,
        }).catch(() => { });
        return rejected;
    }
    /**
     * Get user's withdrawal requests
     */
    async getUserWithdrawals(userId) {
        const list = await prisma_1.prisma.withdrawalRequest.findMany({
            where: { userId },
            include: { package: { select: { packageCode: true } } },
            orderBy: { createdAt: 'desc' },
        });
        return list.map((w) => ({
            id: w.id,
            requestCode: w.requestCode,
            withdrawalType: w.withdrawalType,
            packageCode: w.package?.packageCode || null,
            amount: new decimal_js_1.default(w.amount.toString()).toFixed(2),
            currency: w.currency,
            payoutMethod: w.payoutMethod,
            payoutDetails: JSON.parse(w.payoutDetails || '{}'),
            status: w.status,
            settlementReference: w.settlementReference,
            createdAt: w.createdAt,
            settledAt: w.settledAt,
        }));
    }
    /**
     * Admin: List all withdrawal requests
     */
    async getAllWithdrawals(filters) {
        const page = filters.page || 1;
        const limit = filters.limit || 20;
        const skip = (page - 1) * limit;
        const where = {};
        if (filters.status)
            where.status = filters.status;
        if (filters.search) {
            where.OR = [
                { requestCode: { contains: filters.search } },
                { user: { email: { contains: filters.search } } },
            ];
        }
        const [withdrawals, total] = await Promise.all([
            prisma_1.prisma.withdrawalRequest.findMany({
                where,
                include: {
                    user: { select: { id: true, email: true, firstName: true, lastName: true } },
                    package: { select: { packageCode: true } },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            prisma_1.prisma.withdrawalRequest.count({ where }),
        ]);
        return {
            withdrawals: withdrawals.map((w) => ({
                id: w.id,
                requestCode: w.requestCode,
                user: w.user,
                withdrawalType: w.withdrawalType,
                packageCode: w.package?.packageCode || null,
                amount: new decimal_js_1.default(w.amount.toString()).toFixed(2),
                currency: w.currency,
                payoutMethod: w.payoutMethod,
                payoutDetails: JSON.parse(w.payoutDetails || '{}'),
                status: w.status,
                settlementReference: w.settlementReference,
                adminNotes: w.adminNotes,
                createdAt: w.createdAt,
                settledAt: w.settledAt,
            })),
            total,
            page,
            totalPages: Math.ceil(total / limit),
        };
    }
}
exports.WithdrawalService = WithdrawalService;
exports.withdrawalService = new WithdrawalService();
