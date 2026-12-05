"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.depositService = exports.DepositService = exports.DEFAULT_UPI_PAYMENT_METHODS = exports.BANK_WIRE_ACCOUNTS_CMS_KEY = exports.UPI_PAYMENT_METHODS_CMS_KEY = void 0;
const crypto_1 = __importDefault(require("crypto"));
const client_1 = require("@prisma/client");
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../lib/prisma");
const ledger_service_1 = require("./ledger.service");
const rate_service_1 = require("./rate.service");
const notification_provider_1 = require("../adapters/notification/notification.provider");
const adminActivityStream_service_1 = require("./adminActivityStream.service");
const bscDepositMonitor_service_1 = require("./bscDepositMonitor.service");
const featureControl_service_1 = require("./featureControl.service");
decimal_js_1.default.set({ precision: 28, rounding: decimal_js_1.default.ROUND_HALF_UP });
exports.UPI_PAYMENT_METHODS_CMS_KEY = 'upi_payment_methods_config';
exports.BANK_WIRE_ACCOUNTS_CMS_KEY = 'bank_wire_accounts_config';
// Strictly NO hard-coded UPI IDs or QR details.
// All UPI payment methods are dynamically configured and managed from the Admin Panel.
exports.DEFAULT_UPI_PAYMENT_METHODS = [];
class DepositService {
    /**
     * Retrieve all configured UPI payment methods (Admin view includes inactive; public view filters to isActive === true)
     */
    async getUpiPaymentMethods(includeInactive = false) {
        let list = exports.DEFAULT_UPI_PAYMENT_METHODS;
        try {
            const setting = await prisma_1.prisma.cmsSetting.findUnique({
                where: { key: exports.UPI_PAYMENT_METHODS_CMS_KEY },
            });
            if (setting?.value) {
                const parsed = JSON.parse(setting.value);
                if (Array.isArray(parsed)) {
                    list = parsed.map((m, idx) => {
                        const upiId = String(m.upiId || '').trim();
                        const displayName = String(m.displayName || m.label || `UPI Method ${idx + 1}`).trim();
                        const deepLink = String(m.upiDeepLink || '').trim() ||
                            (upiId
                                ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(displayName)}&cu=INR`
                                : '');
                        return {
                            id: String(m.id || `upi-${idx + 1}`).trim(),
                            displayName,
                            upiId,
                            qrCodeUrl: String(m.qrCodeUrl || '').trim(),
                            upiDeepLink: deepLink,
                            bankName: String(m.bankName || '').trim(),
                            accountDetails: String(m.accountDetails || '').trim(),
                            currency: String(m.currency || 'INR').trim().toUpperCase(),
                            minDeposit: Math.max(1, Number(m.minDeposit) || 500),
                            depositFeePercent: 0, // Strictly 0% Avora fee on UPI deposits per business rule
                            isActive: Boolean(m.isActive !== false),
                            isDefault: Boolean(m.isDefault),
                            sortOrder: Number(m.sortOrder ?? idx + 1),
                            updatedAt: m.updatedAt || new Date().toISOString(),
                        };
                    });
                }
            }
        }
        catch {
            list = exports.DEFAULT_UPI_PAYMENT_METHODS;
        }
        const sorted = [...list].sort((a, b) => {
            if (a.isDefault !== b.isDefault)
                return a.isDefault ? -1 : 1;
            return (a.sortOrder || 0) - (b.sortOrder || 0);
        });
        if (includeInactive) {
            return sorted;
        }
        // Strictly hide disabled/inactive UPI methods from users
        return sorted.filter((m) => m.isActive && Boolean(m.upiId));
    }
    /**
     * Save / replace the Admin-configured list of UPI payment methods
     */
    async saveUpiPaymentMethods(adminUserId, methods) {
        if (!Array.isArray(methods)) {
            throw new Error('upiPaymentMethods must be an array.');
        }
        const nowIso = new Date().toISOString();
        const normalized = methods.map((m, idx) => {
            const upiId = String(m.upiId || '').trim();
            if (!upiId || !upiId.includes('@')) {
                throw new Error(`UPI Method #${idx + 1}: A valid UPI ID (e.g. merchant@upi) is required.`);
            }
            const displayName = String(m.displayName || `Avora UPI Option ${idx + 1}`).trim();
            const deepLink = String(m.upiDeepLink || '').trim() ||
                `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(displayName)}&cu=INR`;
            return {
                id: String(m.id || `upi-${Date.now()}-${idx + 1}`).trim(),
                displayName,
                upiId,
                qrCodeUrl: String(m.qrCodeUrl || '').trim(),
                upiDeepLink: deepLink,
                bankName: String(m.bankName || 'Indian UPI Clearing Bank').trim(),
                accountDetails: String(m.accountDetails || '0% Avora Deposit Service Fee. Upload payment screenshot & 12-digit UTR after transfer.').trim(),
                currency: String(m.currency || 'INR').trim().toUpperCase(),
                minDeposit: Math.max(1, Number(m.minDeposit) || 500),
                depositFeePercent: 0, // Strictly 0% Avora fee on UPI deposits
                isActive: Boolean(m.isActive !== false),
                isDefault: Boolean(m.isDefault),
                sortOrder: Number(m.sortOrder ?? idx + 1),
                updatedAt: nowIso,
            };
        });
        if (normalized.some((m) => m.isActive) && !normalized.some((m) => m.isActive && m.isDefault)) {
            const firstActive = normalized.find((m) => m.isActive);
            if (firstActive)
                firstActive.isDefault = true;
        }
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: exports.UPI_PAYMENT_METHODS_CMS_KEY },
            update: {
                value: JSON.stringify(normalized),
                group: 'DEPOSIT_UPI',
                description: 'Admin-configured UPI Payment Methods (UPI ID, QR Code, Deep Link, Bank Details, Active Status)',
            },
            create: {
                key: exports.UPI_PAYMENT_METHODS_CMS_KEY,
                value: JSON.stringify(normalized),
                group: 'DEPOSIT_UPI',
                description: 'Admin-configured UPI Payment Methods (UPI ID, QR Code, Deep Link, Bank Details, Active Status)',
            },
        });
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'UPDATE_UPI_PAYMENT_METHODS',
                entity: 'CmsSetting',
                entityId: exports.UPI_PAYMENT_METHODS_CMS_KEY,
                details: `Updated ${normalized.length} UPI payment method(s): ${normalized
                    .map((m) => `${m.displayName} (${m.upiId}) [${m.isActive ? 'ACTIVE' : 'INACTIVE'}]`)
                    .join(', ')}`,
            },
        })
            .catch(() => { });
        return this.getUpiPaymentMethods(true);
    }
    /**
     * Retrieve all Admin-configured Bank Wire / Deposit Bank Accounts.
     * Automatically seeds from legacy single-bank settings if multi-bank config has not been saved yet.
     * Public view (`includeInactive = false`) strictly returns active accounts with valid account numbers/IBANs.
     */
    async getBankWireAccounts(includeInactive = false) {
        const legacyKeys = [
            'bank_wire_name',
            'bank_wire_beneficiary',
            'bank_wire_iban',
            'bank_wire_iban_usd',
            'bank_wire_iban_eur',
            'bank_wire_swift',
            exports.BANK_WIRE_ACCOUNTS_CMS_KEY,
        ];
        let list = [];
        try {
            const rows = await prisma_1.prisma.cmsSetting
                .findMany({ where: { key: { in: legacyKeys } } })
                .catch(() => []);
            const map = new Map();
            rows.forEach((r) => map.set(r.key, r.value));
            const read = (k) => {
                const v = map.get(k);
                return v && v.trim().length > 0 ? v.trim() : '';
            };
            const rawJson = map.get(exports.BANK_WIRE_ACCOUNTS_CMS_KEY);
            if (rawJson !== undefined) {
                const parsed = JSON.parse(rawJson);
                if (Array.isArray(parsed)) {
                    list = parsed.map((a, idx) => ({
                        id: String(a.id || `bank-${idx + 1}`).trim(),
                        label: String(a.label || `${a.bankName || 'Bank Account'} (${a.currency || 'USD'})`).trim(),
                        bankName: String(a.bankName || '').trim(),
                        beneficiaryName: String(a.beneficiaryName || 'Avora Bank').trim(),
                        accountNumberOrIban: String(a.accountNumberOrIban || a.iban || '').trim().replace(/\s+/g, ''),
                        swiftOrBic: String(a.swiftOrBic || a.swift || '').trim().toUpperCase(),
                        routingOrIfsc: String(a.routingOrIfsc || '').trim().toUpperCase(),
                        currency: String(a.currency || 'USD').trim().toUpperCase(),
                        country: String(a.country || '').trim(),
                        branchAddress: String(a.branchAddress || '').trim(),
                        instructions: String(a.instructions || '').trim(),
                        minDeposit: Math.max(1, Number(a.minDeposit) || 500),
                        isActive: Boolean(a.isActive !== false),
                        isDefault: Boolean(a.isDefault),
                        sortOrder: Number(a.sortOrder ?? idx + 1),
                        updatedAt: a.updatedAt || new Date().toISOString(),
                    }));
                }
            }
            else {
                // Legacy fallback migration: build USD + EUR entries from single-bank keys
                const bankName = read('bank_wire_name') || 'Avora Bank (Bank of Georgia)';
                const beneficiaryName = read('bank_wire_beneficiary') || 'Avora Bank';
                const ibanUsd = read('bank_wire_iban_usd') || read('bank_wire_iban') || 'GE51BG0000000613125640';
                const ibanEur = read('bank_wire_iban_eur') || 'GE71BG0000000613184450';
                const swift = read('bank_wire_swift') || 'BAGAGE22';
                const nowIso = new Date().toISOString();
                if (ibanUsd) {
                    list.push({
                        id: 'bank-usd-primary',
                        label: `${bankName} — USD Wire`,
                        bankName,
                        beneficiaryName,
                        accountNumberOrIban: ibanUsd,
                        swiftOrBic: swift,
                        routingOrIfsc: '',
                        currency: 'USD',
                        country: 'Georgia',
                        branchAddress: '',
                        instructions: 'Include your Avora Account Number or Deposit Code in the wire transfer reference.',
                        minDeposit: 500,
                        isActive: true,
                        isDefault: true,
                        sortOrder: 1,
                        updatedAt: nowIso,
                    });
                }
                if (ibanEur) {
                    list.push({
                        id: 'bank-eur-primary',
                        label: `${bankName} — EUR SEPA / SWIFT`,
                        bankName,
                        beneficiaryName,
                        accountNumberOrIban: ibanEur,
                        swiftOrBic: swift,
                        routingOrIfsc: '',
                        currency: 'EUR',
                        country: 'Georgia',
                        branchAddress: '',
                        instructions: 'Send SEPA or SWIFT EUR wire and include your Avora Account Number in payment remarks.',
                        minDeposit: 500,
                        isActive: true,
                        isDefault: list.length === 0,
                        sortOrder: 2,
                        updatedAt: nowIso,
                    });
                }
            }
        }
        catch {
            list = [];
        }
        const sorted = [...list].sort((a, b) => {
            if (a.isDefault !== b.isDefault)
                return a.isDefault ? -1 : 1;
            return (a.sortOrder || 0) - (b.sortOrder || 0);
        });
        if (includeInactive) {
            return sorted;
        }
        return sorted.filter((a) => a.isActive && Boolean(a.accountNumberOrIban) && Boolean(a.bankName));
    }
    /**
     * Read Razorpay commission & API configuration from CMS settings or environment
     * Default Commission: 5.0% Total (3.0% Razorpay Gateway Fee + 2.0% Avora Bank Margin)
     */
    async getRazorpayConfig() {
        const keys = [
            'razorpay_commission_percent',
            'razorpay_gateway_fee_percent',
            'razorpay_key_id',
            'razorpay_key_secret',
            'razorpay_webhook_secret',
        ];
        const settings = await prisma_1.prisma.cmsSetting.findMany({
            where: { key: { in: keys } },
        }).catch(() => []);
        const map = new Map();
        settings.forEach((s) => map.set(s.key, s.value));
        const commissionPercent = parseFloat(map.get('razorpay_commission_percent') || '5.0');
        const gatewayFeePercent = parseFloat(map.get('razorpay_gateway_fee_percent') || '3.0');
        const safeCommission = isNaN(commissionPercent) || commissionPercent < 0 ? 5.0 : commissionPercent;
        const safeGatewayFee = isNaN(gatewayFeePercent) || gatewayFeePercent < 0 ? 3.0 : gatewayFeePercent;
        const platformSpreadPercent = Math.max(0, Number((safeCommission - safeGatewayFee).toFixed(2)));
        const keyId = (map.get('razorpay_key_id') ||
            process.env.RAZORPAY_KEY_ID ||
            process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
            '').trim();
        const keySecret = (map.get('razorpay_key_secret') ||
            process.env.RAZORPAY_KEY_SECRET ||
            '').trim();
        const webhookSecret = (map.get('razorpay_webhook_secret') ||
            process.env.RAZORPAY_WEBHOOK_SECRET ||
            '').trim();
        const projectNamespace = (process.env.RAZORPAY_PROJECT_NAMESPACE || 'AVORA_BANK').trim();
        const hasLiveKeys = Boolean(keyId &&
            keySecret &&
            keyId.startsWith('rzp_') &&
            !keyId.includes('placeholder') &&
            !keySecret.includes('placeholder'));
        return {
            commissionPercent: safeCommission,
            gatewayFeePercent: safeGatewayFee,
            platformSpreadPercent,
            keyId,
            keySecret,
            webhookSecret,
            projectNamespace,
            hasLiveKeys,
        };
    }
    /**
     * Read Admin-configurable Deposit & Buy-Crypto Rail Fees from CmsSetting:
     * - deposit_bank_wire_fee_percent (default 5.0% — applies to BOTH Buy Crypto Bank Wire & Wallet Bank Wire)
     * - deposit_upi_fee_percent (default 0.0% — editable anytime by Admin)
     * - deposit_crypto_fee_percent (default 0.0% — applies to non-OTC on-chain deposits, editable anytime)
     */
    async getDepositRailFeeConfig() {
        const rows = await prisma_1.prisma.cmsSetting
            .findMany({
            where: {
                key: {
                    in: [
                        'deposit_bank_wire_fee_percent',
                        'deposit_upi_fee_percent',
                        'deposit_crypto_fee_percent',
                    ],
                },
            },
        })
            .catch(() => []);
        const map = new Map();
        rows.forEach((r) => map.set(r.key, r.value));
        const parseFee = (key, fallback) => {
            const raw = map.get(key);
            if (raw === undefined || raw === null || raw.trim() === '')
                return fallback;
            const n = parseFloat(raw);
            if (!Number.isFinite(n) || n < 0)
                return fallback;
            return Math.min(50, Number(n.toFixed(4)));
        };
        return {
            bankWireFeePercent: parseFee('deposit_bank_wire_fee_percent', 5.0),
            upiFeePercent: parseFee('deposit_upi_fee_percent', 0.0),
            cryptoDepositFeePercent: parseFee('deposit_crypto_fee_percent', 0.0),
        };
    }
    /**
     * Get deposit receiving addresses, networks, and instructions
     */
    async getDepositInstructions() {
        const settingKeys = [
            'usdt_trc20_address',
            'usdt_erc20_address',
            'usdt_bep20_address',
            'bank_wire_name',
            'bank_wire_beneficiary',
            'bank_wire_iban',
            'bank_wire_iban_usd',
            'bank_wire_iban_eur',
            'bank_wire_swift',
        ];
        const checkGate = async (key) => {
            try {
                await featureControl_service_1.featureControlService.assertFeatureEnabled(key);
                return { enabled: true, reason: null };
            }
            catch (err) {
                return { enabled: false, reason: err?.message || `${key} is currently unavailable.` };
            }
        };
        const [settingRows, razorpayCfg, railFees, rawActiveUpiMethods, rawActiveBankAccounts, depositsGate, upiGate, razorpayGate, cardGate, bankWireGate, cryptoOnchainGate, bep20NetworkGate,] = await Promise.all([
            prisma_1.prisma.cmsSetting.findMany({ where: { key: { in: settingKeys } } }).catch(() => []),
            this.getRazorpayConfig(),
            this.getDepositRailFeeConfig(),
            this.getUpiPaymentMethods(false),
            this.getBankWireAccounts(false),
            checkGate('DEPOSITS'),
            checkGate('GATEWAY_UPI_IMPS'),
            checkGate('GATEWAY_RAZORPAY'),
            checkGate('GATEWAY_CARD_PAYMENT'),
            checkGate('GATEWAY_BANK_WIRE'),
            checkGate('GATEWAY_CRYPTO_ONCHAIN'),
            checkGate('NETWORK_USDT_BEP20'),
        ]);
        const upiGatewayEnabled = depositsGate.enabled && upiGate.enabled;
        const activeUpiMethods = upiGatewayEnabled ? rawActiveUpiMethods : [];
        const bep20Enabled = depositsGate.enabled && cryptoOnchainGate.enabled && bep20NetworkGate.enabled;
        const bankWireGatewayEnabled = depositsGate.enabled && bankWireGate.enabled;
        const activeBankAccounts = bankWireGatewayEnabled ? rawActiveBankAccounts : [];
        const bankWireEnabled = bankWireGatewayEnabled && activeBankAccounts.length > 0;
        const cardsEnabled = depositsGate.enabled && razorpayGate.enabled && cardGate.enabled;
        const settingMap = new Map();
        settingRows.forEach((s) => settingMap.set(s.key, s.value));
        const readSetting = (key) => {
            const val = settingMap.get(key);
            return val && val.trim().length > 0 ? val.trim() : '';
        };
        const trc20Address = readSetting('usdt_trc20_address') || process.env.USDT_TRC20_WALLET_ADDRESS || 'TCDhdQoECwa8HUbAQsjZBXth6qT61k9aXm';
        const erc20Address = readSetting('usdt_erc20_address') || process.env.USDT_ERC20_WALLET_ADDRESS || '0x467da810050d0e426875D350C6Ae10e4508f4eD1';
        const bep20Address = readSetting('usdt_bep20_address') || process.env.USDT_BEP20_WALLET_ADDRESS || '0x467da810050d0e426875D350C6Ae10e4508f4eD1';
        const primaryBankAcc = activeBankAccounts[0] || null;
        const primaryUsdAcc = activeBankAccounts.find((a) => a.currency === 'USD') || primaryBankAcc;
        const primaryEurAcc = activeBankAccounts.find((a) => a.currency === 'EUR') || primaryBankAcc;
        const bankName = primaryBankAcc?.bankName || readSetting('bank_wire_name') || 'Avora Bank (Bank of Georgia)';
        const bankBeneficiary = primaryBankAcc?.beneficiaryName || readSetting('bank_wire_beneficiary') || 'Avora Bank';
        const bankIbanUsd = primaryUsdAcc?.accountNumberOrIban || readSetting('bank_wire_iban_usd') || readSetting('bank_wire_iban') || 'GE51BG0000000613125640';
        const bankIbanEur = primaryEurAcc?.accountNumberOrIban || readSetting('bank_wire_iban_eur') || 'GE71BG0000000613184450';
        const bankSwift = primaryBankAcc?.swiftOrBic || readSetting('bank_wire_swift') || 'BAGAGE22';
        return {
            depositsEnabled: depositsGate.enabled,
            depositsDisabledReason: depositsGate.reason,
            usdt: {
                BEP20: {
                    id: 'USDT_BEP20',
                    enabled: bep20Enabled,
                    disabledByAdmin: !bep20Enabled,
                    disabledReason: !depositsGate.enabled
                        ? depositsGate.reason
                        : !cryptoOnchainGate.enabled
                            ? cryptoOnchainGate.reason
                            : bep20NetworkGate.reason,
                    network: 'BEP-20 (BNB Smart Chain)',
                    chain: 'BNB Smart Chain',
                    chainId: bscDepositMonitor_service_1.BSC_CHAIN_ID,
                    tokenContract: bscDepositMonitor_service_1.BSC_USDT_CONTRACT,
                    currency: 'USDT',
                    address: bep20Address,
                    minDeposit: 50,
                    confirmationBlocks: bscDepositMonitor_service_1.DEFAULT_REQUIRED_CONFIRMATIONS,
                    sessionTtlMinutes: bscDepositMonitor_service_1.DEFAULT_SESSION_TTL_MINUTES,
                    depositFeePercent: railFees.cryptoDepositFeePercent,
                    tagline: railFees.cryptoDepositFeePercent > 0
                        ? `Recommended • ${railFees.cryptoDepositFeePercent.toFixed(1)}% Platform Fee • Automatic Blockchain Confirmation`
                        : 'Recommended • 0% Avora Deposit Service Fee • Automatic Blockchain Confirmation',
                    explorerUrl: `https://bscscan.com/address/${bep20Address}`,
                    instructions: [
                        railFees.cryptoDepositFeePercent > 0
                            ? `A ${railFees.cryptoDepositFeePercent.toFixed(1)}% platform deposit processing fee applies; net verified USDT is credited automatically.`
                            : '0% Avora deposit service fee — 100% of your verified BEP-20 deposit amount is credited to your wallet.',
                        'Generate a QR Payment Session for your desired USDT deposit amount.',
                        'Scan the QR code from Trust Wallet, Binance, MetaMask, OKX, or SafePal on BNB Smart Chain (BEP-20).',
                        'Our BSC blockchain monitor automatically detects your transaction and credits your balance after 12 confirmations.',
                        'Minimum deposit: 50 USDT.',
                    ],
                },
                TRC20: {
                    id: 'USDT_TRC20',
                    network: 'TRC-20 (TRON)',
                    chain: 'TRON',
                    currency: 'USDT',
                    address: trc20Address,
                    minDeposit: 50,
                    confirmationBlocks: 1,
                    tagline: 'TRON Network (High Gas Fees)',
                    explorerUrl: `https://tronscan.org/#/address/${trc20Address}`,
                    instructions: [
                        'Send only USDT (Tether) via the TRC-20 (TRON) network to this address.',
                        'Sending any other coin or token to this address will result in permanent loss.',
                        'Minimum deposit: 50 USDT. Deposits below the minimum cannot be recovered.',
                        'Your ledger balance will be credited upon 1 network confirmation and review.',
                    ],
                },
                ERC20: {
                    id: 'USDT_ERC20',
                    network: 'ERC-20 (Ethereum)',
                    chain: 'Ethereum',
                    currency: 'USDT',
                    address: erc20Address,
                    minDeposit: 100,
                    confirmationBlocks: 12,
                    tagline: 'Ethereum Mainnet • Trust Wallet Compatible',
                    explorerUrl: `https://etherscan.io/address/${erc20Address}`,
                    instructions: [
                        'Send only USDT via Ethereum (ERC-20) network to this address.',
                        'Compatible with Trust Wallet, MetaMask, Coinbase Wallet, and Kraken.',
                        'Higher Ethereum gas fees apply on the sender side.',
                        'Minimum deposit: 100 USDT.',
                    ],
                },
            },
            bankWire: {
                id: 'BANK_WIRE',
                gatewayEnabled: bankWireGatewayEnabled,
                enabled: bankWireEnabled,
                disabledByAdmin: !bankWireGatewayEnabled,
                disabledReason: !depositsGate.enabled ? depositsGate.reason : bankWireGate.reason,
                currency: primaryBankAcc?.currency || 'USD',
                depositFeePercent: railFees.bankWireFeePercent,
                tagline: railFees.bankWireFeePercent > 0
                    ? `Institutional SEPA / SWIFT Wire • ${railFees.bankWireFeePercent.toFixed(1)}% Bank Wire Processing Fee`
                    : 'Institutional SEPA / SWIFT Wire • 0% Processing Fee',
                bankName,
                beneficiary: bankBeneficiary,
                iban: bankIbanUsd,
                swift: bankSwift,
                minDeposit: primaryBankAcc?.minDeposit || 500,
                accounts: activeBankAccounts,
                usd: {
                    currency: 'USD',
                    currencyLabel: 'US Dollars ($)',
                    iban: bankIbanUsd,
                    bankName: primaryUsdAcc?.bankName || bankName,
                    beneficiary: primaryUsdAcc?.beneficiaryName || bankBeneficiary,
                    swift: primaryUsdAcc?.swiftOrBic || bankSwift,
                    minDeposit: primaryUsdAcc?.minDeposit || 500,
                },
                eur: {
                    currency: 'EUR',
                    currencyLabel: 'Euros (€)',
                    iban: bankIbanEur,
                    bankName: primaryEurAcc?.bankName || bankName,
                    beneficiary: primaryEurAcc?.beneficiaryName || bankBeneficiary,
                    swift: primaryEurAcc?.swiftOrBic || bankSwift,
                    minDeposit: primaryEurAcc?.minDeposit || 500,
                },
                instructions: [
                    'Choose your preferred active bank account below and send your wire, SEPA, SWIFT, or domestic bank transfer.',
                    ...(railFees.bankWireFeePercent > 0
                        ? [
                            `A ${railFees.bankWireFeePercent.toFixed(1)}% bank wire processing & clearing fee applies; your net amount is credited after Admin verification.`,
                        ]
                        : []),
                    'Always include your Avora Account Number or Deposit Code in the payment reference.',
                    'Upload your transfer receipt and enter your UTR / Wire reference after dispatching.',
                ],
            },
            razorpay: {
                id: 'RAZORPAY',
                enabled: cardsEnabled,
                disabledByAdmin: !cardsEnabled,
                disabledReason: !depositsGate.enabled
                    ? depositsGate.reason
                    : !razorpayGate.enabled
                        ? razorpayGate.reason
                        : cardGate.reason,
                hasLiveKeys: razorpayCfg.hasLiveKeys,
                keyId: razorpayCfg.keyId || null,
                commissionPercent: razorpayCfg.commissionPercent,
                gatewayFeePercent: razorpayCfg.gatewayFeePercent,
                platformSpreadPercent: razorpayCfg.platformSpreadPercent,
                supportedCurrencies: ['USD', 'INR', 'EUR', 'GBP', 'AED'],
                supportedMethods: [
                    'Credit / Debit Cards (Visa, Mastercard, RuPay, Amex)',
                    'UPI (Google Pay, PhonePe, Paytm, BHIM)',
                    'NetBanking (50+ Supported Banks)',
                    'International Cards & Wallets',
                ],
                minDeposit: 10,
                tagline: `Instant Card, UPI & NetBanking • ${razorpayCfg.commissionPercent.toFixed(1)}% Total Fee (${razorpayCfg.gatewayFeePercent.toFixed(1)}% Razorpay + ${razorpayCfg.platformSpreadPercent.toFixed(1)}% Avora Margin)`,
                instructions: [
                    'Pay seamlessly using Credit/Debit Cards, UPI, NetBanking, or International Cards via Razorpay.',
                    `A ${razorpayCfg.commissionPercent.toFixed(1)}% total platform commission applies (${razorpayCfg.gatewayFeePercent.toFixed(1)}% Razorpay gateway processing fee + ${razorpayCfg.platformSpreadPercent.toFixed(1)}% Avora Bank settlement margin).`,
                    'Your net deposit amount is credited directly to your Avora Bank wallet upon payment verification.',
                ],
            },
            upi: {
                id: 'UPI',
                gatewayEnabled: upiGatewayEnabled,
                enabled: upiGatewayEnabled && activeUpiMethods.length > 0,
                disabledByAdmin: !upiGatewayEnabled,
                disabledReason: !depositsGate.enabled ? depositsGate.reason : upiGate.reason,
                depositFeePercent: railFees.upiFeePercent,
                currency: 'INR',
                minDeposit: activeUpiMethods[0]?.minDeposit || 500,
                tagline: railFees.upiFeePercent > 0
                    ? `${railFees.upiFeePercent.toFixed(1)}% Platform UPI Fee • Google Pay, PhonePe, Paytm, BHIM & Indian Bank UPI`
                    : '0% Avora Deposit Service Fee • Google Pay, PhonePe, Paytm, BHIM & Indian Bank UPI',
                methods: activeUpiMethods,
                instructions: [
                    railFees.upiFeePercent > 0
                        ? `A ${railFees.upiFeePercent.toFixed(1)}% Avora UPI processing fee applies; net verified INR is credited after Admin verification.`
                        : '0% Avora deposit service fee — 100% of your verified UPI deposit is credited after Admin verification.',
                    'Select an active official Avora UPI option below and scan the QR code or copy the UPI ID into your UPI app (Google Pay, PhonePe, Paytm, BHIM).',
                    'Complete the payment and enter your 12-digit UPI Reference / UTR number along with your payment confirmation screenshot.',
                    'Your deposit enters PENDING REVIEW and is credited to your wallet or investment once verified and approved by Administration.',
                ],
            },
        };
    }
    /**
     * Create a Razorpay payment order with 5% total platform commission breakdown
     * (3% Razorpay gateway fee + 2% Avora Bank platform margin by default)
     */
    async createRazorpayOrder(userId, params) {
        const rawAmount = parseFloat(String(params.amount));
        if (isNaN(rawAmount) || rawAmount <= 0) {
            throw new Error('Payment amount must be a positive number');
        }
        const user = await prisma_1.prisma.user.findUnique({ where: { id: userId } });
        if (!user)
            throw new Error('User not found');
        const razorpayCfg = await this.getRazorpayConfig();
        const totalCommPct = new decimal_js_1.default(razorpayCfg.commissionPercent);
        const gatewayFeePct = new decimal_js_1.default(razorpayCfg.gatewayFeePercent);
        const platformSpreadPct = decimal_js_1.default.max(new decimal_js_1.default(0), totalCommPct.minus(gatewayFeePct));
        const inputDec = new decimal_js_1.default(rawAmount);
        const feeMode = params.feeMode || 'ADD_ON_TOP';
        let netWalletCredit;
        let grossPayableAmount;
        let razorpayGatewayFee;
        let avoraPlatformFee;
        let totalCommission;
        if (feeMode === 'DEDUCT_FROM_GROSS') {
            // User enters gross amount they are paying (e.g. "You Pay $1,000" on Buy Crypto)
            grossPayableAmount = inputDec;
            razorpayGatewayFee = grossPayableAmount.mul(gatewayFeePct).div(100);
            avoraPlatformFee = grossPayableAmount.mul(platformSpreadPct).div(100);
            totalCommission = razorpayGatewayFee.plus(avoraPlatformFee);
            netWalletCredit = decimal_js_1.default.max(new decimal_js_1.default(0), grossPayableAmount.minus(totalCommission));
        }
        else {
            // Default ADD_ON_TOP: User specifies net amount to credit to wallet/package ($1,000 -> pays $1,050)
            netWalletCredit = inputDec;
            razorpayGatewayFee = netWalletCredit.mul(gatewayFeePct).div(100);
            avoraPlatformFee = netWalletCredit.mul(platformSpreadPct).div(100);
            totalCommission = razorpayGatewayFee.plus(avoraPlatformFee);
            grossPayableAmount = netWalletCredit.plus(totalCommission);
        }
        const walletCurrency = (params.currency || 'USD').toUpperCase();
        const parsedCreditAmt = params.creditAmount !== undefined && params.creditAmount !== null && !isNaN(Number(params.creditAmount))
            ? new decimal_js_1.default(params.creditAmount.toString())
            : null;
        const targetCreditAmount = parsedCreditAmt && parsedCreditAmt.greaterThan(0) ? parsedCreditAmt : netWalletCredit;
        const isCryptoCredit = ['BTC', 'ETH'].includes(walletCurrency);
        const creditDecimals = isCryptoCredit ? 8 : 2;
        const checkoutCurrency = (params.checkoutCurrency || 'USD').toUpperCase();
        const depositCode = `RZP-${Date.now().toString().slice(-6)}${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
        const purposeLabel = params.purpose || 'WALLET_DEPOSIT';
        const unitPurchasePriceUsd = targetCreditAmount.greaterThan(0)
            ? netWalletCredit.dividedBy(targetCreditAmount)
            : new decimal_js_1.default(1);
        const feeSummaryNote = `Razorpay (${purposeLabel}) | Gross Charged: $${grossPayableAmount.toFixed(2)} USD | Total Commission ${totalCommPct.toFixed(1)}%: $${totalCommission.toFixed(2)} (${gatewayFeePct.toFixed(1)}% Razorpay Fee: $${razorpayGatewayFee.toFixed(2)} + ${platformSpreadPct.toFixed(1)}% Avora Margin: $${avoraPlatformFee.toFixed(2)}) | Net Wallet Credit: ${targetCreditAmount.toFixed(creditDecimals)} ${walletCurrency} ($${netWalletCredit.toFixed(2)} USD eq.) (Buy Price: 1 ${walletCurrency} = $${unitPurchasePriceUsd.toFixed(2)} USD | Cost Basis: $${netWalletCredit.toFixed(2)} USD)`;
        let razorpayOrderId = `order_avr_${Date.now().toString(36)}${Math.random().toString(36).substring(2, 6)}`;
        let mode = 'ASSISTED';
        const amountSubunits = Math.max(100, Math.round(grossPayableAmount.toNumber() * 100));
        const namespacedReceipt = `${razorpayCfg.projectNamespace}_${depositCode}`.slice(0, 40);
        if (razorpayCfg.hasLiveKeys) {
            try {
                const basicAuth = Buffer.from(`${razorpayCfg.keyId}:${razorpayCfg.keySecret}`).toString('base64');
                const response = await fetch('https://api.razorpay.com/v1/orders', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Basic ${basicAuth}`,
                    },
                    body: JSON.stringify({
                        amount: amountSubunits,
                        currency: checkoutCurrency,
                        receipt: namespacedReceipt,
                        notes: {
                            project: razorpayCfg.projectNamespace,
                            application: 'avora-bank-wallet',
                            isolatedFrom: 'avora-library',
                            userId,
                            depositCode,
                            purpose: purposeLabel,
                            netWalletCreditUsd: netWalletCredit.toFixed(2),
                            grossPayableUsd: grossPayableAmount.toFixed(2),
                            commissionPercent: totalCommPct.toFixed(2),
                            razorpayFeeUsd: razorpayGatewayFee.toFixed(2),
                            avoraMarginUsd: avoraPlatformFee.toFixed(2),
                        },
                    }),
                });
                if (response.ok) {
                    const orderData = await response.json();
                    if (orderData && orderData.id) {
                        razorpayOrderId = orderData.id;
                        mode = 'LIVE';
                    }
                }
                else {
                    const errText = await response.text().catch(() => '');
                    console.warn('[DepositService] Razorpay API non-200 response, falling back to assisted order:', errText);
                }
            }
            catch (err) {
                console.warn('[DepositService] Razorpay order creation fallback notice:', err);
            }
        }
        const deposit = await prisma_1.prisma.depositRequest.create({
            data: {
                depositCode,
                userId,
                amount: targetCreditAmount.toFixed(8),
                currency: walletCurrency,
                depositMethod: 'RAZORPAY',
                txHashOrRef: razorpayOrderId,
                adminNotes: feeSummaryNote,
                status: client_1.DepositStatus.PENDING,
            },
        });
        const isCryptoPurchase = !['USD', 'INR', 'EUR', 'GBP', 'AED'].includes(walletCurrency);
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: depositCode,
            userId,
            userEmail: user.email,
            userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
            category: isCryptoPurchase ? 'CRYPTO_BUY' : 'DEPOSIT',
            action: isCryptoPurchase ? 'BUY' : 'DEPOSIT',
            asset: walletCurrency,
            amount: targetCreditAmount.toFixed(creditDecimals),
            counterAsset: checkoutCurrency,
            counterAmount: grossPayableAmount.toFixed(2),
            fiatValueUsd: netWalletCredit.toFixed(2),
            feeAmount: totalCommission.toFixed(2),
            feeCurrency: checkoutCurrency,
            status: 'PENDING',
            paymentStatus: 'AWAITING_PAYMENT',
            lifecycleStage: '1/4 Card/Razorpay Order Created',
            txHash: razorpayOrderId,
            paymentMethod: 'RAZORPAY_CARD',
            edgeCaseFlag: 'PENDING',
            summary: `Card/Razorpay ${isCryptoPurchase ? 'Crypto Buy' : 'Deposit'} initialized (${depositCode}): ${targetCreditAmount.toFixed(creditDecimals)} ${walletCurrency} for ${grossPayableAmount.toFixed(2)} ${checkoutCurrency}`,
            metadata: { razorpayOrderId, feeMode, commissionPercent: Number(totalCommPct.toFixed(2)) },
        })
            .catch(() => { });
        return {
            mode,
            keyId: razorpayCfg.hasLiveKeys ? razorpayCfg.keyId : null,
            razorpayOrderId,
            amountSubunits,
            checkoutCurrency,
            walletCurrency,
            feeBreakdown: {
                feeMode,
                commissionPercent: Number(totalCommPct.toFixed(2)),
                gatewayFeePercent: Number(gatewayFeePct.toFixed(2)),
                platformSpreadPercent: Number(platformSpreadPct.toFixed(2)),
                netWalletCredit: targetCreditAmount.toFixed(creditDecimals),
                netWalletCreditUsd: netWalletCredit.toFixed(2),
                razorpayGatewayFee: razorpayGatewayFee.toFixed(2),
                avoraPlatformFee: avoraPlatformFee.toFixed(2),
                totalCommission: totalCommission.toFixed(2),
                grossPayableAmount: grossPayableAmount.toFixed(2),
            },
            deposit: {
                id: deposit.id,
                depositCode: deposit.depositCode,
                amount: targetCreditAmount.toFixed(creditDecimals),
                currency: deposit.currency,
                status: deposit.status,
                txHashOrRef: deposit.txHashOrRef,
            },
            user: {
                name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
                email: user.email,
            },
        };
    }
    /**
     * Verify a Razorpay payment (HMAC-SHA256 signature verification when live keys are set,
     * or payment reference / UTR confirmation) and credit the net amount to user's wallet.
     */
    async verifyRazorpayPayment(userId, params) {
        if (!params.depositId || !params.razorpay_payment_id) {
            throw new Error('depositId and razorpay_payment_id are required');
        }
        const deposit = await prisma_1.prisma.depositRequest.findUnique({
            where: { id: params.depositId },
            include: { user: true },
        });
        if (!deposit || deposit.userId !== userId) {
            throw new Error('Razorpay deposit order not found');
        }
        if (deposit.status === client_1.DepositStatus.APPROVED) {
            return {
                verified: true,
                autoCredited: true,
                status: 'APPROVED',
                deposit,
                message: 'Razorpay payment already verified and credited to your wallet.',
            };
        }
        if (deposit.status !== client_1.DepositStatus.PENDING) {
            throw new Error(`Deposit request is in status ${deposit.status} and cannot be verified.`);
        }
        const razorpayCfg = await this.getRazorpayConfig();
        const paymentIdClean = params.razorpay_payment_id.trim();
        const orderIdToVerify = (params.razorpay_order_id || deposit.txHashOrRef || '').trim();
        await ledger_service_1.ledgerService.assertUniqueTxReference(paymentIdClean, deposit.id);
        // When live Razorpay keys are configured, strictly require & verify cryptographic HMAC-SHA256 signature
        if (razorpayCfg.hasLiveKeys) {
            if (!params.razorpay_signature) {
                throw new Error('Cryptographic Razorpay payment signature is required for verification.');
            }
            const expectedSignature = crypto_1.default
                .createHmac('sha256', razorpayCfg.keySecret)
                .update(`${orderIdToVerify}|${paymentIdClean}`)
                .digest('hex');
            if (expectedSignature !== params.razorpay_signature) {
                adminActivityStream_service_1.adminActivityStreamService
                    .recordEvent({
                    referenceCode: deposit.depositCode,
                    userId: deposit.userId,
                    userEmail: deposit.user?.email,
                    category: 'DEPOSIT',
                    action: 'DEPOSIT',
                    asset: deposit.currency,
                    amount: deposit.amount.toString(),
                    status: 'FAILED',
                    paymentStatus: 'SIGNATURE_FAILED',
                    lifecycleStage: 'Payment Verification Failed (Invalid Signature)',
                    txHash: paymentIdClean,
                    paymentMethod: 'RAZORPAY_CARD',
                    edgeCaseFlag: 'FAILED',
                    summary: `Razorpay signature verification failed on ${deposit.depositCode} (Payment ID: ${paymentIdClean})`,
                })
                    .catch(() => { });
                throw new Error('Razorpay payment signature verification failed');
            }
            const approval = await ledger_service_1.ledgerService.processDepositApproval({
                depositId: deposit.id,
                depositCode: deposit.depositCode,
                userId: deposit.userId,
                amount: deposit.amount.toString(),
                currency: deposit.currency,
                reviewedBy: 'RAZORPAY_GATEWAY_WEBHOOK',
                notes: `${deposit.adminNotes || 'Razorpay Verified'} | Payment ID: ${paymentIdClean}`,
                txHash: paymentIdClean,
            });
            const isCryptoRazor = !['USD', 'INR', 'EUR', 'GBP', 'AED'].includes(deposit.currency.toUpperCase());
            adminActivityStream_service_1.adminActivityStreamService
                .recordEvent({
                referenceCode: deposit.depositCode,
                userId: deposit.userId,
                userEmail: deposit.user?.email,
                category: isCryptoRazor ? 'CRYPTO_BUY' : 'DEPOSIT',
                action: isCryptoRazor ? 'BUY' : 'DEPOSIT',
                asset: deposit.currency,
                amount: deposit.amount.toString(),
                fiatValueUsd: approval.costBasisUsd,
                status: 'COMPLETED',
                paymentStatus: 'CONFIRMED',
                lifecycleStage: '4/4 Payment Verified & Wallet Credited',
                balanceAfter: approval.balanceAfter,
                balanceDelta: `+${deposit.amount.toString()} ${deposit.currency}`,
                txHash: paymentIdClean,
                paymentMethod: 'RAZORPAY_CARD',
                edgeCaseFlag: 'NONE',
                summary: `Razorpay payment verified & credited (${deposit.depositCode}): +${deposit.amount.toString()} ${deposit.currency} (Balance: ${approval.balanceAfter})`,
                metadata: { paymentId: paymentIdClean, unitBuyPriceUsd: approval.unitBuyPriceUsd },
            })
                .catch(() => { });
            notification_provider_1.notificationService.sendEmail({
                to: deposit.user.email,
                subject: `Avora Bank Razorpay Deposit Credited - ${deposit.depositCode}`,
                html: `
          <h3>Razorpay Payment Verified & Credited</h3>
          <p>Your Razorpay payment (ID: <code>${paymentIdClean}</code>) has been verified.</p>
          <p>Net Credited Amount: <strong>$${new decimal_js_1.default(deposit.amount.toString()).toFixed(2)} ${deposit.currency}</strong> (after ${razorpayCfg.commissionPercent.toFixed(1)}% platform & gateway commission).</p>
          <p>New Available Wallet Balance: <strong>$${approval.balanceAfter} ${deposit.currency}</strong>.</p>
        `,
            }).catch(() => { });
            const depDp = ['BTC', 'ETH'].includes(deposit.currency.toUpperCase()) ? 6 : 2;
            notification_provider_1.notificationService.sendAdminAlert(`Crypto/Currency Purchase Credited via Razorpay: ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDp)} ${deposit.currency} @ $${approval.unitBuyPriceUsd}/${deposit.currency} [${deposit.depositCode}]`, `${deposit.user.email} purchased ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDp)} ${deposit.currency} at Purchase Price: 1 ${deposit.currency} = $${approval.unitBuyPriceUsd} USD (Cost Basis: $${approval.costBasisUsd} USD | Payment ID: ${paymentIdClean}).\n` +
                `Liquidity Action Required: Maintain ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDp)} ${deposit.currency} in platform reserve to cover future sell requests against this $${approval.unitBuyPriceUsd}/${deposit.currency} entry price.`, { depositCode: deposit.depositCode, userId: deposit.userId, paymentId: paymentIdClean, amount: deposit.amount.toString(), currency: deposit.currency, unitBuyPriceUsd: approval.unitBuyPriceUsd, costBasisUsd: approval.costBasisUsd }).catch(() => { });
            return {
                verified: true,
                autoCredited: true,
                status: 'APPROVED',
                deposit: approval.deposit,
                balanceAfter: approval.balanceAfter,
                message: `Payment verified via Razorpay! $${new decimal_js_1.default(deposit.amount.toString()).toFixed(2)} ${deposit.currency} (net of ${razorpayCfg.commissionPercent.toFixed(1)}% commission) has been credited to your wallet.`,
            };
        }
        // Assisted Checkout Confirmation (records payment ID / UTR for admin treasury verification — never auto-credits unverified claims)
        const updatedNotes = `${deposit.adminNotes || 'Razorpay Payment'} | Ref/Payment ID: ${paymentIdClean}`;
        const updated = await prisma_1.prisma.depositRequest.update({
            where: { id: deposit.id },
            data: {
                txHashOrRef: paymentIdClean,
                adminNotes: updatedNotes,
            },
        });
        notification_provider_1.notificationService.sendEmail({
            to: deposit.user.email,
            subject: `Avora Bank Razorpay Deposit Received - ${deposit.depositCode}`,
            html: `
        <h3>Razorpay Payment Reference Logged</h3>
        <p>We have received your Razorpay payment reference (<code>${paymentIdClean}</code>) for deposit code <strong>${deposit.depositCode}</strong>.</p>
        <p>Net Wallet Credit (after ${razorpayCfg.commissionPercent.toFixed(1)}% commission): <strong>$${new decimal_js_1.default(deposit.amount.toString()).toFixed(2)} ${deposit.currency}</strong>.</p>
        <p>Status: <strong>PENDING TREASURY VERIFICATION</strong>.</p>
      `,
        }).catch(() => { });
        const depDpPending = ['BTC', 'ETH'].includes(deposit.currency.toUpperCase()) ? 6 : 2;
        const priceMatchPending = updatedNotes.match(/Buy Price:\s*1\s+[A-Z0-9]+\s*=\s*\$?([\d,]+(?:\.\d+)?)/i);
        const unitPriceLabelPending = priceMatchPending ? `$${priceMatchPending[1]}/${deposit.currency}` : `Market Rate`;
        notification_provider_1.notificationService.sendAdminAlert(`New Crypto/Currency Purchase Pending Review: ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpPending)} ${deposit.currency} @ ${unitPriceLabelPending} [${deposit.depositCode}]`, `${deposit.user.email} submitted Razorpay payment reference ${paymentIdClean} to purchase ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpPending)} ${deposit.currency} (Purchase Price: ${unitPriceLabelPending}).\n` +
            `Details: ${updatedNotes}\n` +
            `Liquidity Action Required: Verify payment and ensure ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpPending)} ${deposit.currency} reserve liquidity is maintained. Review in Admin → Deposits.`, { depositCode: deposit.depositCode, userId: deposit.userId, paymentId: paymentIdClean, amount: deposit.amount.toString(), currency: deposit.currency, unitPrice: unitPriceLabelPending }).catch(() => { });
        const isCryptoAssisted = !['USD', 'INR', 'EUR', 'GBP', 'AED'].includes(deposit.currency.toUpperCase());
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: deposit.depositCode,
            userId: deposit.userId,
            userEmail: deposit.user?.email,
            category: isCryptoAssisted ? 'CRYPTO_BUY' : 'DEPOSIT',
            action: isCryptoAssisted ? 'BUY' : 'DEPOSIT',
            asset: deposit.currency,
            amount: deposit.amount.toString(),
            status: 'PROCESSING',
            paymentStatus: 'UNDER_REVIEW',
            lifecycleStage: '2/4 Payment Reference Logged — Pending Treasury Verification',
            txHash: paymentIdClean,
            paymentMethod: 'RAZORPAY_CARD',
            edgeCaseFlag: 'NONE',
            summary: `Razorpay payment ref ${paymentIdClean} submitted for ${deposit.depositCode} (${deposit.amount.toString()} ${deposit.currency}) — awaiting review`,
        })
            .catch(() => { });
        return {
            verified: true,
            autoCredited: false,
            status: 'PENDING',
            deposit: updated,
            message: `Razorpay payment reference (${paymentIdClean}) submitted! Net credit of $${new decimal_js_1.default(deposit.amount.toString()).toFixed(2)} ${deposit.currency} (after ${razorpayCfg.commissionPercent.toFixed(1)}% commission) is queued for treasury verification.`,
        };
    }
    /**
     * Handle Razorpay Webhook events (payment.captured / order.paid)
     * Multi-Project Safe: Because this Razorpay merchant account is shared with Avora Library,
     * any webhook event belonging to Avora Library (or lacking AVORA_BANK project namespace / order match)
     * is safely acknowledged with HTTP 200 (ignored: true) so Razorpay never disables either project's webhook.
     */
    async handleRazorpayWebhook(payload, rawBody, signatureHeader) {
        const razorpayCfg = await this.getRazorpayConfig();
        // 1. Verify webhook signature if secret & signature header are present
        if (razorpayCfg.webhookSecret && signatureHeader && rawBody) {
            const expectedSig = crypto_1.default
                .createHmac('sha256', razorpayCfg.webhookSecret)
                .update(rawBody)
                .digest('hex');
            if (expectedSig !== signatureHeader) {
                // If another project on the same Razorpay account uses a different webhook secret, return ignored 200
                return {
                    received: true,
                    ignored: true,
                    reason: 'Signature mismatch or external project webhook secret',
                };
            }
        }
        const eventType = payload?.event || '';
        const paymentEntity = payload?.payload?.payment?.entity || {};
        const orderEntity = payload?.payload?.order?.entity || {};
        const orderId = (paymentEntity.order_id || orderEntity.id || '').trim();
        const paymentId = (paymentEntity.id || '').trim();
        const receipt = (orderEntity.receipt || paymentEntity.receipt || '').trim();
        const notes = {
            ...(orderEntity.notes || {}),
            ...(paymentEntity.notes || {}),
        };
        // 2. Multi-Project Isolation Check (Avora Bank vs Avora Library)
        if (notes.project && notes.project !== razorpayCfg.projectNamespace && notes.project !== 'AVORA_BANK') {
            return {
                received: true,
                ignored: true,
                project: notes.project,
                reason: `Event belongs to sibling project (${notes.project}) on shared Razorpay merchant account — safely ignored by Avora Bank.`,
            };
        }
        if (receipt && !receipt.startsWith('AVORA_BANK_') && !receipt.startsWith('RZP-')) {
            return {
                received: true,
                ignored: true,
                receipt,
                reason: 'Order receipt prefix belongs to external project (e.g. Avora Library) — safely ignored by Avora Bank.',
            };
        }
        // 3. Locate corresponding Avora Bank DepositRequest
        const deposit = await prisma_1.prisma.depositRequest.findFirst({
            where: {
                OR: [
                    ...(orderId ? [{ txHashOrRef: orderId }] : []),
                    ...(notes.depositCode ? [{ depositCode: String(notes.depositCode) }] : []),
                ],
            },
        });
        if (!deposit) {
            // Order was created by Avora Library or another service sharing the Razorpay merchant account
            return {
                received: true,
                ignored: true,
                orderId,
                reason: 'No matching Avora Bank deposit order (belongs to Avora Library or external project).',
            };
        }
        if (deposit.status === client_1.DepositStatus.APPROVED) {
            return {
                received: true,
                ignored: false,
                alreadyProcessed: true,
                depositCode: deposit.depositCode,
            };
        }
        if (eventType === 'payment.captured' || eventType === 'order.paid') {
            const approval = await ledger_service_1.ledgerService.processDepositApproval({
                depositId: deposit.id,
                depositCode: deposit.depositCode,
                userId: deposit.userId,
                amount: deposit.amount.toString(),
                currency: deposit.currency,
                reviewedBy: 'RAZORPAY_LIVE_WEBHOOK',
                notes: `${deposit.adminNotes || 'Razorpay Webhook Verified'} | Webhook Event: ${eventType} | Payment ID: ${paymentId || orderId}`,
                txHash: paymentId || orderId,
            });
            const isCryptoWh = !['USD', 'INR', 'EUR', 'GBP', 'AED'].includes(deposit.currency.toUpperCase());
            adminActivityStream_service_1.adminActivityStreamService
                .recordEvent({
                referenceCode: deposit.depositCode,
                userId: deposit.userId,
                category: isCryptoWh ? 'CRYPTO_BUY' : 'DEPOSIT',
                action: isCryptoWh ? 'BUY' : 'DEPOSIT',
                asset: deposit.currency,
                amount: deposit.amount.toString(),
                fiatValueUsd: approval.costBasisUsd,
                status: 'COMPLETED',
                paymentStatus: 'CONFIRMED',
                lifecycleStage: `4/4 Razorpay Webhook (${eventType}) Credited`,
                balanceAfter: approval.balanceAfter,
                balanceDelta: `+${deposit.amount.toString()} ${deposit.currency}`,
                txHash: paymentId || orderId,
                paymentMethod: 'RAZORPAY_CARD',
                edgeCaseFlag: 'NONE',
                summary: `Razorpay webhook (${eventType}) settled ${deposit.depositCode}: +${deposit.amount.toString()} ${deposit.currency}`,
            })
                .catch(() => { });
            return {
                received: true,
                ignored: false,
                approved: true,
                depositCode: deposit.depositCode,
                balanceAfter: approval.balanceAfter,
            };
        }
        return {
            received: true,
            ignored: false,
            eventType,
            depositCode: deposit.depositCode,
        };
    }
    /**
     * Submit a deposit request with payment proof
     */
    async createDeposit(userId, data) {
        const amountNum = parseFloat(data.amount.toString());
        if (isNaN(amountNum) || amountNum <= 0) {
            throw new Error('Deposit amount must be a positive number');
        }
        const user = await prisma_1.prisma.user.findUnique({ where: { id: userId } });
        if (!user)
            throw new Error('User not found');
        const isUpiMethod = String(data.depositMethod || '').toUpperCase() === 'UPI' ||
            String(data.depositMethod || '').toUpperCase().startsWith('UPI_');
        const isBankWireMethod = String(data.depositMethod || '').toUpperCase() === 'BANK_WIRE';
        const requestedCurUpper = data.currency ? String(data.currency).trim().toUpperCase() : '';
        const isBankWireCryptoPurchase = isBankWireMethod && ['USDT', 'BTC', 'ETH', 'USDC'].includes(requestedCurUpper);
        let selectedBankAccount = null;
        let bankWireFiatAmountNum = null;
        let bankWireFiatCurrency = null;
        if (isBankWireMethod) {
            await featureControl_service_1.featureControlService.assertFeatureEnabled('GATEWAY_BANK_WIRE');
            const activeBankList = await this.getBankWireAccounts(false);
            if (activeBankList.length === 0) {
                const err = new Error('Bank Wire deposits are currently unavailable. No active receiving bank accounts are configured.');
                err.statusCode = 503;
                throw err;
            }
            if (data.bankAccountId) {
                selectedBankAccount = activeBankList.find((a) => a.id === data.bankAccountId) || null;
                if (!selectedBankAccount) {
                    throw this.createValidationError('The selected bank account is no longer active. Please refresh and choose an active bank account.');
                }
            }
            else if (isBankWireCryptoPurchase && data.fiatCurrency) {
                const reqFiatCur = String(data.fiatCurrency).trim().toUpperCase();
                selectedBankAccount = activeBankList.find((a) => a.currency === reqFiatCur) || activeBankList[0];
            }
            else if (data.currency && !isBankWireCryptoPurchase) {
                const reqCur = requestedCurUpper;
                selectedBankAccount = activeBankList.find((a) => a.currency === reqCur) || activeBankList[0];
            }
            else {
                selectedBankAccount = activeBankList[0];
            }
            const expectedBankCur = (selectedBankAccount.currency || 'USD').toUpperCase();
            if (isBankWireCryptoPurchase) {
                bankWireFiatCurrency = data.fiatCurrency
                    ? String(data.fiatCurrency).trim().toUpperCase()
                    : expectedBankCur;
                if (bankWireFiatCurrency !== expectedBankCur) {
                    throw this.createValidationError(`Currency mismatch: Selected bank account (${selectedBankAccount.label}) accepts ${expectedBankCur} only.`);
                }
                const parsedWireFiat = data.fiatAmount !== undefined && data.fiatAmount !== null && data.fiatAmount !== ''
                    ? parseFloat(String(data.fiatAmount))
                    : amountNum;
                if (!Number.isFinite(parsedWireFiat) || parsedWireFiat <= 0) {
                    throw this.createValidationError(`Valid wire amount in ${expectedBankCur} is required.`);
                }
                bankWireFiatAmountNum = parsedWireFiat;
                if (bankWireFiatAmountNum < (selectedBankAccount.minDeposit || 500)) {
                    throw this.createValidationError(`Minimum Bank Wire amount for ${selectedBankAccount.label} is ${selectedBankAccount.minDeposit || 500} ${expectedBankCur}.`);
                }
            }
            else {
                if (data.currency && requestedCurUpper !== expectedBankCur) {
                    throw this.createValidationError(`Currency mismatch: Selected bank account (${selectedBankAccount.label}) accepts ${expectedBankCur} only.`);
                }
                if (amountNum < (selectedBankAccount.minDeposit || 500)) {
                    throw this.createValidationError(`Minimum deposit amount for ${selectedBankAccount.label} is ${selectedBankAccount.minDeposit || 500} ${expectedBankCur}.`);
                }
            }
        }
        let selectedUpiMethod = null;
        if (isUpiMethod) {
            await featureControl_service_1.featureControlService.assertFeatureEnabled('GATEWAY_UPI_IMPS');
            const activeUpiList = await this.getUpiPaymentMethods(false);
            if (activeUpiList.length === 0) {
                const err = new Error('UPI deposits are currently unavailable. Please select another payment method.');
                err.statusCode = 503;
                throw err;
            }
            if (data.upiMethodId) {
                selectedUpiMethod = activeUpiList.find((m) => m.id === data.upiMethodId) || null;
                if (!selectedUpiMethod) {
                    throw this.createValidationError('The selected UPI payment option is no longer active. Please refresh and select an active UPI option.');
                }
            }
            else {
                selectedUpiMethod = activeUpiList[0];
            }
            const expectedUpiCur = (selectedUpiMethod.currency || 'INR').toUpperCase();
            if (data.currency && String(data.currency).trim().toUpperCase() !== expectedUpiCur) {
                throw this.createValidationError(`Currency mismatch: Selected UPI method only accepts ${expectedUpiCur}.`);
            }
            if (amountNum < (selectedUpiMethod.minDeposit || 500)) {
                throw this.createValidationError(`Minimum deposit amount for ${selectedUpiMethod.displayName} is ${selectedUpiMethod.minDeposit || 500} ${expectedUpiCur}.`);
            }
            if (!data.txHashOrRef || String(data.txHashOrRef).trim().length < 6) {
                throw this.createValidationError('Please provide your 12-digit UPI UTR / Transaction Reference Number so Administration can verify your payment.');
            }
            const rawProof = String(data.proofUrl || '').trim();
            if (!rawProof) {
                throw this.createValidationError('Please upload your UPI payment confirmation screenshot / receipt for Admin verification.');
            }
            if (!rawProof.startsWith('/uploads/') && !/^https:\/\//i.test(rawProof)) {
                throw this.createValidationError('Invalid payment proof URL. Please upload your payment screenshot directly via the form.');
            }
        }
        const depositCode = `DEP-${Date.now().toString().slice(-6)}${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
        const currency = isUpiMethod
            ? selectedUpiMethod?.currency || 'INR'
            : isBankWireCryptoPurchase
                ? requestedCurUpper
                : isBankWireMethod && selectedBankAccount
                    ? selectedBankAccount.currency || 'USD'
                    : data.currency || (data.depositMethod?.startsWith('USDT') ? 'USDT' : 'USD');
        let normalizedHash = data.txHashOrRef?.trim() || null;
        if (normalizedHash && (currency === 'USDT' || data.depositMethod?.includes('BEP20'))) {
            if (/^[0-9a-fA-F]{64}$/.test(normalizedHash)) {
                normalizedHash = `0x${normalizedHash}`;
            }
        }
        if (normalizedHash) {
            try {
                await ledger_service_1.ledgerService.assertUniqueTxReference(normalizedHash);
            }
            catch (dupErr) {
                adminActivityStream_service_1.adminActivityStreamService
                    .recordEvent({
                    referenceCode: depositCode,
                    userId,
                    userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
                    userEmail: user.email,
                    category: 'DEPOSIT',
                    action: 'DEPOSIT',
                    asset: currency.toUpperCase(),
                    amount: amountNum.toString(),
                    status: 'DUPLICATE',
                    paymentStatus: 'REJECTED_DUPLICATE',
                    lifecycleStage: 'Blocked — Duplicate TX Reference / UTR',
                    txHash: normalizedHash,
                    paymentMethod: isUpiMethod ? 'UPI' : data.depositMethod,
                    edgeCaseFlag: 'DUPLICATE',
                    summary: `Duplicate deposit reference ${normalizedHash} blocked for ${user.email} (${amountNum} ${currency.toUpperCase()})`,
                })
                    .catch(() => { });
                throw dupErr;
            }
        }
        let cleanProofUrl = data.proofUrl?.trim() || null;
        if (cleanProofUrl && cleanProofUrl.includes('?__cf_chl')) {
            cleanProofUrl = cleanProofUrl.split('?')[0];
        }
        if (!cleanProofUrl && normalizedHash && (data.depositMethod?.includes('BEP20') || currency === 'USDT')) {
            if (normalizedHash.startsWith('0x')) {
                cleanProofUrl = `https://bscscan.com/tx/${normalizedHash}`;
            }
        }
        const upperDepCur = currency.toUpperCase();
        const [depLiveRates, railFees] = await Promise.all([
            rate_service_1.rateService.getLiveRates().catch(() => ({ rates: { USD: 1, USDT: 1 } })),
            this.getDepositRailFeeConfig(),
        ]);
        const depPerUsd = depLiveRates.rates[upperDepCur] || 1.0;
        const depUnitBuyPriceUsd = upperDepCur === 'USD' || upperDepCur === 'USDT' || upperDepCur === 'USDC'
            ? new decimal_js_1.default(1)
            : depPerUsd > 0
                ? new decimal_js_1.default(1).dividedBy(new decimal_js_1.default(depPerUsd))
                : new decimal_js_1.default(1);
        const depDecimals = ['BTC', 'ETH'].includes(upperDepCur) ? 6 : 2;
        // Server-side tamper-proof Admin deposit/buy-crypto rail fee calculation
        let appliedFeePct = 0;
        let grossAmountForAudit = new decimal_js_1.default(amountNum);
        let netCreditDec = new decimal_js_1.default(amountNum);
        let feeAmountDec = new decimal_js_1.default(0);
        let feeCurrency = upperDepCur;
        if (isBankWireCryptoPurchase) {
            appliedFeePct = railFees.bankWireFeePercent;
            const wireFiatCur = (bankWireFiatCurrency || selectedBankAccount?.currency || 'USD').toUpperCase();
            const wireFiatPerUsd = depLiveRates.rates[wireFiatCur] || 1.0;
            const wireGrossFiatDec = new decimal_js_1.default(bankWireFiatAmountNum ?? amountNum);
            const wireGrossUsdDec = wireFiatCur === 'USD'
                ? wireGrossFiatDec
                : wireFiatPerUsd > 0
                    ? wireGrossFiatDec.dividedBy(new decimal_js_1.default(wireFiatPerUsd))
                    : wireGrossFiatDec;
            const feeUsdDec = wireGrossUsdDec.times(new decimal_js_1.default(appliedFeePct).div(100));
            const netUsdDec = decimal_js_1.default.max(new decimal_js_1.default(0), wireGrossUsdDec.minus(feeUsdDec));
            netCreditDec = depUnitBuyPriceUsd.greaterThan(0)
                ? netUsdDec.dividedBy(depUnitBuyPriceUsd)
                : netUsdDec;
            grossAmountForAudit = depUnitBuyPriceUsd.greaterThan(0)
                ? wireGrossUsdDec.dividedBy(depUnitBuyPriceUsd)
                : wireGrossUsdDec;
            feeCurrency = upperDepCur === 'USDT' || upperDepCur === 'USDC' ? upperDepCur : 'USD';
            feeAmountDec = feeUsdDec;
        }
        else if (isBankWireMethod) {
            appliedFeePct = railFees.bankWireFeePercent;
            grossAmountForAudit = new decimal_js_1.default(amountNum);
            feeAmountDec = grossAmountForAudit.times(new decimal_js_1.default(appliedFeePct).div(100));
            netCreditDec = decimal_js_1.default.max(new decimal_js_1.default(0), grossAmountForAudit.minus(feeAmountDec));
            feeCurrency = upperDepCur;
        }
        else if (isUpiMethod) {
            appliedFeePct = railFees.upiFeePercent;
            grossAmountForAudit = new decimal_js_1.default(amountNum);
            feeAmountDec = grossAmountForAudit.times(new decimal_js_1.default(appliedFeePct).div(100));
            netCreditDec = decimal_js_1.default.max(new decimal_js_1.default(0), grossAmountForAudit.minus(feeAmountDec));
            feeCurrency = upperDepCur;
        }
        else if (['USDT_BEP20', 'USDT_ERC20', 'USDT_TRC20'].includes(String(data.depositMethod || '').toUpperCase()) &&
            railFees.cryptoDepositFeePercent > 0) {
            appliedFeePct = railFees.cryptoDepositFeePercent;
            grossAmountForAudit = new decimal_js_1.default(amountNum);
            feeAmountDec = grossAmountForAudit.times(new decimal_js_1.default(appliedFeePct).div(100));
            netCreditDec = decimal_js_1.default.max(new decimal_js_1.default(0), grossAmountForAudit.minus(feeAmountDec));
            feeCurrency = upperDepCur;
        }
        const depCostBasisUsd = netCreditDec.times(depUnitBuyPriceUsd);
        const feeAuditSegment = feeAmountDec.greaterThan(0)
            ? ` | Gross: ${grossAmountForAudit.toFixed(depDecimals)} ${upperDepCur} | Platform Fee (${appliedFeePct.toFixed(2)}%): Avora Margin: ${feeAmountDec.toFixed(2)} ${feeCurrency} | Net Credit: ${netCreditDec.toFixed(depDecimals)} ${upperDepCur}`
            : ` | Avora Deposit Fee: 0%`;
        const upiMetaLabel = selectedUpiMethod
            ? ` | UPI Desk: ${selectedUpiMethod.displayName} (${selectedUpiMethod.upiId} • ${selectedUpiMethod.bankName})`
            : '';
        const bankWireFiatLabel = isBankWireCryptoPurchase && bankWireFiatAmountNum !== null && bankWireFiatCurrency
            ? ` | Wired Fiat: ${bankWireFiatAmountNum.toFixed(2)} ${bankWireFiatCurrency}`
            : '';
        const bankMetaLabel = selectedBankAccount
            ? ` | Bank Account: ${selectedBankAccount.label} (${selectedBankAccount.bankName} • ${selectedBankAccount.accountNumberOrIban}${selectedBankAccount.swiftOrBic ? ` • SWIFT: ${selectedBankAccount.swiftOrBic}` : ''}${selectedBankAccount.routingOrIfsc ? ` • IFSC/Routing: ${selectedBankAccount.routingOrIfsc}` : ''})${bankWireFiatLabel}`
            : '';
        const linkedPkgNote = data.intendedPackageCode && /^PKG-[A-Z0-9-]+$/i.test(String(data.intendedPackageCode).trim())
            ? ` | Linked FD Package: ${String(data.intendedPackageCode).trim().toUpperCase()}`
            : '';
        const depPriceAuditNote = `Purchase/Deposit of ${netCreditDec.toFixed(depDecimals)} ${upperDepCur} via ${isUpiMethod ? 'UPI' : data.depositMethod}${upiMetaLabel}${bankMetaLabel}${feeAuditSegment}${linkedPkgNote} (Buy Price: 1 ${upperDepCur} = $${depUnitBuyPriceUsd.toFixed(2)} USD | Cost Basis: $${depCostBasisUsd.toFixed(2)} USD)`;
        const deposit = await prisma_1.prisma.depositRequest.create({
            data: {
                depositCode,
                userId,
                amount: netCreditDec.toFixed(8),
                currency: upperDepCur,
                depositMethod: isUpiMethod ? 'UPI' : data.depositMethod,
                proofUrl: cleanProofUrl,
                txHashOrRef: normalizedHash || `REF-${depositCode}`,
                adminNotes: depPriceAuditNote,
                status: client_1.DepositStatus.PENDING,
                trackingStatus: isUpiMethod || data.depositMethod === 'BANK_WIRE' ? 'MANUAL_REVIEW' : 'AWAITING_PAYMENT',
            },
        });
        // Manual proof uploads (such as UPI screenshots or Bank Wire receipts) must NEVER auto-approve merely because a file was uploaded.
        if (process.env.AUTO_APPROVE_DEPOSITS === 'true' && !isUpiMethod && data.depositMethod !== 'BANK_WIRE') {
            try {
                const approval = await ledger_service_1.ledgerService.processDepositApproval({
                    depositId: deposit.id,
                    depositCode: deposit.depositCode,
                    userId: deposit.userId,
                    amount: deposit.amount.toString(),
                    currency: deposit.currency,
                    reviewedBy: 'AUTOMATED_TREASURY_DESK',
                    notes: `Auto-verified (${data.depositMethod} - ${data.txHashOrRef || depositCode}) | ${depPriceAuditNote}`,
                });
                return approval.deposit;
            }
            catch (err) {
                console.warn('[DepositService] Auto-approval notice:', err);
            }
        }
        // Notify user & admin (non-blocking)
        notification_provider_1.notificationService.sendEmail({
            to: user.email,
            subject: `Deposit Request Received - ${depositCode}`,
            html: `
        <h3>Deposit / Crypto Purchase Submitted</h3>
        <p>Your request for net credit of <strong>${netCreditDec.toFixed(depDecimals)} ${upperDepCur}</strong>${feeAmountDec.greaterThan(0) ? ` (after ${appliedFeePct.toFixed(1)}% / ${feeAmountDec.toFixed(2)} ${feeCurrency} platform fee)` : ''} (Indicative Price: <strong>1 ${upperDepCur} = $${depUnitBuyPriceUsd.toFixed(2)} USD</strong> • Net Cost Basis: <strong>$${depCostBasisUsd.toFixed(2)} USD</strong>) via <strong>${data.depositMethod}</strong> has been received.</p>
        <p>Reference Code: <strong>${depositCode}</strong></p>
        <p>Transaction Hash / Ref: <code>${normalizedHash || data.txHashOrRef || 'N/A'}</code></p>
        ${cleanProofUrl ? `<p>Proof Explorer Link: <a href="${cleanProofUrl}">${cleanProofUrl}</a></p>` : ''}
        <p>Status: <strong>PENDING REVIEW</strong>. Note: Displayed cryptocurrency prices may vary due to market fluctuations; final execution is based on the applicable price when your request is processed.</p>
      `,
        }).catch(() => { });
        notification_provider_1.notificationService.sendAdminAlert(`Crypto/Currency Purchase & Deposit Alert: ${netCreditDec.toFixed(depDecimals)} ${upperDepCur} @ $${depUnitBuyPriceUsd.toFixed(2)}/${upperDepCur} [${depositCode}]`, `${user.firstName || 'Client'} (${user.email}) submitted a purchase/deposit for net ${netCreditDec.toFixed(depDecimals)} ${upperDepCur}${feeAmountDec.greaterThan(0) ? ` (Fee ${appliedFeePct.toFixed(1)}%: ${feeAmountDec.toFixed(2)} ${feeCurrency})` : ''} via ${data.depositMethod}.\n` +
            `Purchase Price at Request: 1 ${upperDepCur} = $${depUnitBuyPriceUsd.toFixed(2)} USD (Net Cost Basis: $${depCostBasisUsd.toFixed(2)} USD)\n` +
            `Ref/TX: ${normalizedHash || data.txHashOrRef || 'N/A'}\n` +
            `Liquidity Action Required: Ensure ${netCreditDec.toFixed(depDecimals)} ${upperDepCur} reserve liquidity is maintained for future sell requests. Review in Admin → Deposits.`, { depositCode, userId, email: user.email, amount: netCreditDec.toNumber(), feePercent: appliedFeePct, feeAmount: feeAmountDec.toFixed(2), feeCurrency, currency: upperDepCur, unitBuyPriceUsd: depUnitBuyPriceUsd.toFixed(2), costBasisUsd: depCostBasisUsd.toFixed(2), depositMethod: data.depositMethod, txHashOrRef: normalizedHash || data.txHashOrRef || null }).catch(() => { });
        const isCryptoDep = !['USD', 'INR', 'EUR', 'GBP', 'AED'].includes(upperDepCur);
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: depositCode,
            userId,
            userEmail: user.email,
            userName: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
            category: isCryptoDep ? 'CRYPTO_BUY' : 'DEPOSIT',
            action: isCryptoDep ? 'BUY' : 'DEPOSIT',
            asset: upperDepCur,
            amount: netCreditDec.toFixed(depDecimals),
            fiatValueUsd: depCostBasisUsd.toFixed(2),
            feeAmount: feeAmountDec.toFixed(2),
            feeCurrency,
            status: 'PENDING',
            paymentStatus: isUpiMethod || data.depositMethod === 'BANK_WIRE' ? 'UNDER_REVIEW' : 'AWAITING_PAYMENT',
            lifecycleStage: isUpiMethod
                ? '1/3 UPI Proof Submitted — Awaiting Admin Approval'
                : '1/3 Deposit Submitted — Awaiting Verification',
            txHash: normalizedHash || data.txHashOrRef || null,
            paymentMethod: isUpiMethod ? 'UPI' : data.depositMethod,
            edgeCaseFlag: 'PENDING',
            summary: `${isUpiMethod ? 'UPI' : data.depositMethod} ${isCryptoDep ? 'Crypto Buy' : 'Deposit'} (${depositCode}): Net ${netCreditDec.toFixed(depDecimals)} ${upperDepCur}${feeAmountDec.greaterThan(0) ? ` (Fee ${appliedFeePct.toFixed(1)}%: ${feeAmountDec.toFixed(2)} ${feeCurrency})` : ''} ($${depCostBasisUsd.toFixed(2)} USD)`,
            metadata: {
                depositId: deposit.id,
                proofUrl: cleanProofUrl,
                unitBuyPriceUsd: depUnitBuyPriceUsd.toFixed(2),
                feePercent: appliedFeePct,
                feeAmount: feeAmountDec.toFixed(2),
                feeCurrency,
                grossAmount: grossAmountForAudit.toFixed(depDecimals),
            },
        })
            .catch(() => { });
        return deposit;
    }
    /**
     * Get user's deposit requests
     */
    async getUserDeposits(userId) {
        const deposits = await prisma_1.prisma.depositRequest.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
        });
        return deposits.map((d) => ({
            id: d.id,
            depositCode: d.depositCode,
            amount: new decimal_js_1.default(d.amount.toString()).toFixed(2),
            expectedAmount: d.expectedAmount ? new decimal_js_1.default(d.expectedAmount.toString()).toFixed(2) : new decimal_js_1.default(d.amount.toString()).toFixed(2),
            detectedAmount: d.detectedAmount ? new decimal_js_1.default(d.detectedAmount.toString()).toFixed(2) : null,
            currency: d.currency,
            depositMethod: d.depositMethod,
            network: d.network || (d.depositMethod === 'USDT_BEP20' ? 'BSC_BEP20' : null),
            tokenContract: d.tokenContract || null,
            destinationAddress: d.destinationAddress || null,
            senderAddress: d.senderAddress || null,
            proofUrl: d.proofUrl,
            explorerUrl: d.explorerUrl || (d.txHashOrRef && /^0x[a-fA-F0-9]{64}$/.test(d.txHashOrRef) ? `https://bscscan.com/tx/${d.txHashOrRef}` : null),
            txHashOrRef: d.txHashOrRef,
            status: d.status,
            trackingStatus: d.status === client_1.DepositStatus.APPROVED ? 'CONFIRMED' : d.status === client_1.DepositStatus.REJECTED ? 'REJECTED' : (d.trackingStatus || 'AWAITING_PAYMENT'),
            confirmations: d.confirmations ?? 0,
            requiredConfirmations: d.requiredConfirmations ?? 12,
            blockNumber: d.blockNumber || null,
            expiresAt: d.expiresAt || null,
            detectedAt: d.detectedAt || null,
            confirmedAt: d.confirmedAt || null,
            adminNotes: d.adminNotes,
            createdAt: d.createdAt,
        }));
    }
    /**
     * Admin: Approve a deposit request
     */
    async adminApproveDeposit(depositId, adminUserId, adminNotes, customTxHash) {
        const deposit = await prisma_1.prisma.depositRequest.findUnique({
            where: { id: depositId },
            include: { user: true },
        });
        if (!deposit)
            throw new Error('Deposit request not found');
        if (deposit.status !== client_1.DepositStatus.PENDING) {
            throw new Error(`Deposit is already in status: ${deposit.status}`);
        }
        if (customTxHash) {
            await ledger_service_1.ledgerService.assertUniqueTxReference(customTxHash, depositId);
        }
        const result = await ledger_service_1.ledgerService.processDepositApproval({
            depositId: deposit.id,
            depositCode: deposit.depositCode,
            userId: deposit.userId,
            amount: deposit.amount.toString(),
            currency: deposit.currency,
            reviewedBy: adminUserId,
            notes: adminNotes,
            txHash: customTxHash,
        });
        const finalTx = customTxHash || deposit.txHashOrRef || '';
        const explorerUrl = /^0x[a-fA-F0-9]{64}$/.test(finalTx.trim())
            ? `https://bscscan.com/tx/${finalTx.trim()}`
            : deposit.explorerUrl || null;
        await prisma_1.prisma.depositRequest
            .update({
            where: { id: deposit.id },
            data: {
                trackingStatus: 'CONFIRMED',
                confirmedAt: new Date(),
                confirmations: Math.max(deposit.confirmations || 0, deposit.requiredConfirmations || 12),
                ...(explorerUrl ? { explorerUrl, proofUrl: deposit.proofUrl || explorerUrl } : {}),
            },
        })
            .catch(() => { });
        // Send confirmation email (non-blocking)
        const fmtAmt = new decimal_js_1.default(deposit.amount.toString()).toFixed(2);
        const balLabel = deposit.currency === 'USD' ? `$${result.balanceAfter} USD` : `${result.balanceAfter} ${deposit.currency}`;
        notification_provider_1.notificationService.sendEmail({
            to: deposit.user.email,
            subject: `Deposit Credited to Your Wallet - ${deposit.depositCode}`,
            html: `
        <h3>Deposit Approved</h3>
        <p>Your ${deposit.depositMethod} deposit of <strong>${fmtAmt} ${deposit.currency}</strong> has been verified and credited to your platform wallet${deposit.depositMethod === 'UPI' ? ' (0% Avora Deposit Fee)' : ''}.</p>
        <p>Your new available balance is <strong>${balLabel}</strong>.</p>
      `,
        }).catch(() => { });
        // Create in-app notification for user
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId: deposit.userId,
                category: 'DEPOSIT',
                type: 'DEPOSIT_APPROVED',
                severity: 'SUCCESS',
                title: `Deposit Credited (${deposit.depositCode})`,
                message: `Your ${deposit.depositMethod} deposit of ${fmtAmt} ${deposit.currency} has been verified by Administration and credited to your wallet.`,
                referenceCode: deposit.depositCode,
                amount: fmtAmt,
                currency: deposit.currency,
                status: 'APPROVED',
                actionUrl: '/dashboard',
                actionLabel: 'View Wallet',
            },
        })
            .catch(() => { });
        const depDpApproved = ['BTC', 'ETH'].includes(deposit.currency.toUpperCase()) ? 6 : 2;
        notification_provider_1.notificationService.sendAdminAlert(`Crypto/Currency Purchase Approved & Credited: ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpApproved)} ${deposit.currency} @ $${result.unitBuyPriceUsd}/${deposit.currency} [${deposit.depositCode}]`, `Admin approved ${deposit.user.email}'s purchase/deposit of ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpApproved)} ${deposit.currency} at Purchase Price: 1 ${deposit.currency} = $${result.unitBuyPriceUsd} USD (Total Cost Basis: $${result.costBasisUsd} USD).\n` +
            `Liquidity Action Required: Maintain at least ${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpApproved)} ${deposit.currency} in platform reserve to cover future sell requests against this $${result.unitBuyPriceUsd}/${deposit.currency} entry price.`, { depositCode: deposit.depositCode, userId: deposit.userId, email: deposit.user.email, amount: deposit.amount.toString(), currency: deposit.currency, unitBuyPriceUsd: result.unitBuyPriceUsd, costBasisUsd: result.costBasisUsd }).catch(() => { });
        const isCryptoApp = !['USD', 'INR', 'EUR', 'GBP', 'AED'].includes(deposit.currency.toUpperCase());
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: deposit.depositCode,
            userId: deposit.userId,
            userEmail: deposit.user?.email,
            userName: `${deposit.user?.firstName || ''} ${deposit.user?.lastName || ''}`.trim() || deposit.user?.email,
            category: isCryptoApp ? 'CRYPTO_BUY' : 'DEPOSIT',
            action: isCryptoApp ? 'BUY' : 'DEPOSIT',
            asset: deposit.currency,
            amount: new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpApproved),
            fiatValueUsd: result.costBasisUsd,
            status: 'COMPLETED',
            paymentStatus: 'CONFIRMED',
            lifecycleStage: '3/3 Admin Approved & Wallet Credited',
            balanceAfter: result.balanceAfter,
            balanceDelta: `+${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpApproved)} ${deposit.currency}`,
            txHash: finalTx || null,
            paymentMethod: deposit.depositMethod,
            edgeCaseFlag: 'NONE',
            summary: `Deposit approved & credited (${deposit.depositCode}): +${new decimal_js_1.default(deposit.amount.toString()).toFixed(depDpApproved)} ${deposit.currency} via ${deposit.depositMethod} (New Balance: ${result.balanceAfter})`,
            metadata: { adminUserId, unitBuyPriceUsd: result.unitBuyPriceUsd, explorerUrl },
        })
            .catch(() => { });
        return result;
    }
    /**
     * Admin: Reject a deposit request
     */
    async adminRejectDeposit(depositId, adminUserId, reason) {
        const deposit = await prisma_1.prisma.depositRequest.findUnique({
            where: { id: depositId },
            include: { user: true },
        });
        if (!deposit)
            throw new Error('Deposit request not found');
        if (deposit.status !== client_1.DepositStatus.PENDING) {
            throw new Error(`Deposit is already in status: ${deposit.status}`);
        }
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const freshDeposit = await tx.depositRequest.findUnique({
                where: { id: depositId },
            });
            if (!freshDeposit || freshDeposit.status !== client_1.DepositStatus.PENDING) {
                throw new Error(`Deposit is already in status: ${freshDeposit?.status || 'NOT_FOUND'}`);
            }
            const rejectedDeposit = await tx.depositRequest.update({
                where: { id: depositId },
                data: {
                    status: client_1.DepositStatus.REJECTED,
                    trackingStatus: 'REJECTED',
                    adminNotes: reason,
                    reviewedBy: adminUserId,
                    reviewedAt: new Date(),
                },
            });
            adminActivityStream_service_1.adminActivityStreamService
                .recordEvent({
                referenceCode: deposit.depositCode,
                userId: deposit.userId,
                userEmail: deposit.user?.email,
                userName: `${deposit.user?.firstName || ''} ${deposit.user?.lastName || ''}`.trim() || deposit.user?.email,
                category: 'DEPOSIT',
                action: 'DEPOSIT',
                asset: deposit.currency,
                amount: deposit.amount.toString(),
                status: 'REJECTED',
                paymentStatus: 'REJECTED',
                lifecycleStage: 'Deposit Rejected by Admin',
                txHash: deposit.txHashOrRef || null,
                paymentMethod: deposit.depositMethod,
                edgeCaseFlag: 'REJECTED',
                summary: `Deposit ${deposit.depositCode} rejected: ${reason}`,
                metadata: { adminUserId, reason },
            })
                .catch(() => { });
            const pkgCodeMatch = freshDeposit.adminNotes?.match(/PKG-[A-Z0-9-]+/);
            if (pkgCodeMatch) {
                const linkedPkg = await tx.investmentPackage.findUnique({
                    where: { packageCode: pkgCodeMatch[0] },
                });
                if (linkedPkg && linkedPkg.status === client_1.PackageStatus.PENDING_PAYMENT) {
                    await tx.investmentPackage.update({
                        where: { id: linkedPkg.id },
                        data: {
                            status: client_1.PackageStatus.CANCELLED,
                            adminNotes: `Cancelled because paired deposit ${freshDeposit.depositCode} was rejected: ${reason}`,
                        },
                    });
                }
            }
            return rejectedDeposit;
        }, { timeout: 30000, maxWait: 10000 });
        // Send rejection email (non-blocking)
        const fmtRejAmt = new decimal_js_1.default(deposit.amount.toString()).toFixed(2);
        notification_provider_1.notificationService.sendEmail({
            to: deposit.user.email,
            subject: `Deposit Issue - ${deposit.depositCode}`,
            html: `
        <h3>Deposit Verification Update</h3>
        <p>We were unable to verify your deposit request <strong>${deposit.depositCode}</strong> for <strong>${fmtRejAmt} ${deposit.currency}</strong>.</p>
        <p>Reason provided: <em>${reason}</em></p>
        <p>Please contact support or re-submit with clear transaction proof.</p>
      `,
        }).catch(() => { });
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId: deposit.userId,
                category: 'DEPOSIT',
                type: 'DEPOSIT_REJECTED',
                severity: 'CRITICAL',
                title: `Deposit Rejected (${deposit.depositCode})`,
                message: `Your ${deposit.depositMethod} deposit of ${fmtRejAmt} ${deposit.currency} could not be approved. Reason: ${reason}`,
                referenceCode: deposit.depositCode,
                amount: fmtRejAmt,
                currency: deposit.currency,
                status: 'REJECTED',
                actionUrl: '/dashboard',
                actionLabel: 'View Details',
            },
        })
            .catch(() => { });
        return updated;
    }
    /**
     * Admin: List all deposit requests with enriched user & core ledger transaction audit metadata
     */
    async getAllDeposits(filters) {
        const page = filters.page || 1;
        const limit = filters.limit || 500;
        const skip = (page - 1) * limit;
        const where = {};
        if (filters.status)
            where.status = filters.status;
        if (filters.search) {
            where.OR = [
                { depositCode: { contains: filters.search } },
                { user: { email: { contains: filters.search } } },
                { txHashOrRef: { contains: filters.search } },
            ];
        }
        const [deposits, total] = await Promise.all([
            prisma_1.prisma.depositRequest.findMany({
                where,
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            firstName: true,
                            lastName: true,
                            phone: true,
                            country: true,
                            signupLocation: true,
                            kycStatus: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
            }),
            prisma_1.prisma.depositRequest.count({ where }),
        ]);
        const idempotencyKeys = deposits.map((d) => `DEP-APPROVAL-${d.depositCode}`);
        const depositCodes = deposits.map((d) => d.depositCode);
        const txHashRefs = deposits
            .map((d) => d.txHashOrRef)
            .filter((v) => Boolean(v && v.trim() && v.trim() !== 'None'));
        const ledgerTxs = deposits.length > 0
            ? await prisma_1.prisma.transaction.findMany({
                where: {
                    type: 'DEPOSIT',
                    OR: [
                        { idempotencyKey: { in: idempotencyKeys } },
                        { settlementReference: { in: depositCodes } },
                        ...(txHashRefs.length > 0 ? [{ settlementReference: { in: txHashRefs } }] : []),
                    ],
                },
                orderBy: { createdAt: 'desc' },
            }).catch(() => [])
            : [];
        await bscDepositMonitor_service_1.bscDepositMonitorService.markExpiredSessions().catch(() => { });
        const defaultCustodyAddr = await bscDepositMonitor_service_1.bscDepositMonitorService.getCustodyBep20Address().catch(() => '0x467da810050d0e426875D350C6Ae10e4508f4eD1');
        return {
            deposits: deposits.map((d) => {
                const matchedTx = ledgerTxs.find((t) => t.idempotencyKey === `DEP-APPROVAL-${d.depositCode}` ||
                    t.settlementReference === d.depositCode ||
                    (d.txHashOrRef && t.settlementReference === d.txHashOrRef && t.userId === d.userId));
                const rawTx = (d.txHashOrRef || '').trim();
                const isOnChainHash = /^0x[a-fA-F0-9]{64}$/.test(rawTx);
                const explorerUrl = d.explorerUrl ||
                    (isOnChainHash ? `https://bscscan.com/tx/${rawTx}` : null) ||
                    (d.proofUrl && d.proofUrl.includes('bscscan.com/tx/') ? d.proofUrl : null);
                let effectiveTrackingStatus = d.trackingStatus || 'AWAITING_PAYMENT';
                if (d.status === client_1.DepositStatus.APPROVED) {
                    effectiveTrackingStatus = 'CONFIRMED';
                }
                else if (d.status === client_1.DepositStatus.REJECTED) {
                    effectiveTrackingStatus = 'REJECTED';
                }
                else if (effectiveTrackingStatus === 'AWAITING_PAYMENT' &&
                    d.expiresAt &&
                    new Date(d.expiresAt).getTime() < Date.now()) {
                    effectiveTrackingStatus = 'EXPIRED';
                }
                const isBscMethod = d.depositMethod === 'USDT_BEP20' ||
                    d.network === 'BSC_BEP20' ||
                    (d.currency === 'USDT' && d.depositMethod !== 'USDT_TRC20' && d.depositMethod !== 'USDT_ERC20');
                return {
                    id: d.id,
                    userId: d.userId,
                    depositCode: d.depositCode,
                    user: d.user,
                    amount: new decimal_js_1.default(d.amount.toString()).toFixed(2),
                    expectedAmount: d.expectedAmount
                        ? new decimal_js_1.default(d.expectedAmount.toString()).toFixed(2)
                        : new decimal_js_1.default(d.amount.toString()).toFixed(2),
                    detectedAmount: d.detectedAmount !== null && d.detectedAmount !== undefined
                        ? new decimal_js_1.default(d.detectedAmount.toString()).toFixed(2)
                        : isOnChainHash
                            ? new decimal_js_1.default(d.amount.toString()).toFixed(2)
                            : null,
                    currency: d.currency,
                    depositMethod: d.depositMethod,
                    network: d.network || (isBscMethod ? 'BNB Smart Chain (BEP-20)' : d.depositMethod),
                    tokenContract: d.tokenContract || (isBscMethod ? bscDepositMonitor_service_1.BSC_USDT_CONTRACT : null),
                    destinationAddress: d.destinationAddress || (isBscMethod ? defaultCustodyAddr : null),
                    senderAddress: d.senderAddress || null,
                    proofUrl: d.proofUrl,
                    explorerUrl,
                    txHashOrRef: d.txHashOrRef,
                    status: d.status,
                    trackingStatus: effectiveTrackingStatus,
                    confirmations: d.status === client_1.DepositStatus.APPROVED
                        ? Math.max(d.confirmations || 0, d.requiredConfirmations || 12)
                        : d.confirmations || 0,
                    requiredConfirmations: d.requiredConfirmations || 12,
                    blockNumber: d.blockNumber || null,
                    sessionStartBlock: d.sessionStartBlock || null,
                    expiresAt: d.expiresAt || null,
                    detectedAt: d.detectedAt || null,
                    confirmedAt: d.confirmedAt || d.reviewedAt || null,
                    adminNotes: d.adminNotes,
                    reviewedBy: d.reviewedBy,
                    reviewedAt: d.reviewedAt,
                    createdAt: d.createdAt,
                    updatedAt: d.updatedAt,
                    ledgerTransactionCode: matchedTx?.transactionCode || null,
                    ledgerTransactionId: matchedTx?.id || null,
                    settlementReference: matchedTx?.settlementReference || d.txHashOrRef || null,
                    balanceBefore: matchedTx?.balanceBefore ? new decimal_js_1.default(matchedTx.balanceBefore.toString()).toFixed(2) : null,
                    balanceAfter: matchedTx?.balanceAfter ? new decimal_js_1.default(matchedTx.balanceAfter.toString()).toFixed(2) : null,
                    ledgerNotes: matchedTx?.notes || null,
                };
            }),
            total,
            page,
            totalPages: Math.ceil(total / limit),
        };
    }
    /**
     * Sanitize crypto wallet addresses by removing invisible Unicode format chars, whitespace,
     * and common QR / wallet URI prefixes (e.g. ethereum:, bsc:, smartchain:, tron:, ?query, @chainId).
     */
    sanitizeWalletAddress(raw) {
        if (raw === null || raw === undefined)
            return '';
        let cleaned = String(raw)
            .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '')
            .replace(/\s+/g, '')
            .trim();
        cleaned = cleaned.replace(/^(ethereum|bsc|smartchain|bnb|tron|usdt):/i, '');
        cleaned = cleaned.replace(/^\/\//, '');
        if (cleaned.includes('?'))
            cleaned = cleaned.split('?')[0];
        if (cleaned.includes('@'))
            cleaned = cleaned.split('@')[0];
        if (cleaned.includes('/')) {
            const parts = cleaned.split('/').filter(Boolean);
            const matchedAddr = parts.find((p) => /^0x[a-fA-F0-9]{40}$/.test(p) || /^T[a-zA-Z0-9]{33}$/.test(p));
            if (matchedAddr)
                cleaned = matchedAddr;
        }
        return cleaned.trim();
    }
    createValidationError(message) {
        const err = new Error(message);
        err.statusCode = 400;
        return err;
    }
    /**
     * Get all receiver addresses and bank wire settings for Admin management
     */
    async getReceiverSettings() {
        const keys = [
            'usdt_bep20_address',
            'usdt_erc20_address',
            'usdt_trc20_address',
            'bank_wire_name',
            'bank_wire_beneficiary',
            'bank_wire_iban',
            'bank_wire_iban_usd',
            'bank_wire_iban_eur',
            'bank_wire_swift',
            exports.UPI_PAYMENT_METHODS_CMS_KEY,
            exports.BANK_WIRE_ACCOUNTS_CMS_KEY,
        ];
        const settings = await prisma_1.prisma.cmsSetting.findMany({
            where: { key: { in: keys } },
        }).catch(() => []);
        const map = new Map();
        settings.forEach((s) => map.set(s.key, s.value));
        const nonEmpty = (k) => {
            const v = map.get(k);
            return v && v.trim().length > 0 ? v.trim() : '';
        };
        const [upiPaymentMethods, bankWireAccounts] = await Promise.all([
            this.getUpiPaymentMethods(true),
            this.getBankWireAccounts(true),
        ]);
        const primaryActiveBank = bankWireAccounts.find((a) => a.isActive) || bankWireAccounts[0] || null;
        const primaryUsdBank = bankWireAccounts.find((a) => a.isActive && a.currency === 'USD') || primaryActiveBank;
        const primaryEurBank = bankWireAccounts.find((a) => a.isActive && a.currency === 'EUR') || primaryActiveBank;
        const ibanUsd = primaryUsdBank?.accountNumberOrIban || nonEmpty('bank_wire_iban_usd') || nonEmpty('bank_wire_iban') || 'GE51BG0000000613125640';
        const ibanEur = primaryEurBank?.accountNumberOrIban || nonEmpty('bank_wire_iban_eur') || 'GE71BG0000000613184450';
        return {
            usdt_bep20_address: nonEmpty('usdt_bep20_address') || process.env.USDT_BEP20_WALLET_ADDRESS || '0x467da810050d0e426875D350C6Ae10e4508f4eD1',
            usdt_erc20_address: nonEmpty('usdt_erc20_address') || process.env.USDT_ERC20_WALLET_ADDRESS || '0x467da810050d0e426875D350C6Ae10e4508f4eD1',
            usdt_trc20_address: nonEmpty('usdt_trc20_address') || process.env.USDT_TRC20_WALLET_ADDRESS || 'TCDhdQoECwa8HUbAQsjZBXth6qT61k9aXm',
            bank_wire_name: primaryActiveBank?.bankName || nonEmpty('bank_wire_name') || 'Avora Bank (Bank of Georgia)',
            bank_wire_beneficiary: primaryActiveBank?.beneficiaryName || nonEmpty('bank_wire_beneficiary') || 'Avora Bank',
            bank_wire_iban: ibanUsd,
            bank_wire_iban_usd: ibanUsd,
            bank_wire_iban_eur: ibanEur,
            bank_wire_swift: primaryActiveBank?.swiftOrBic || nonEmpty('bank_wire_swift') || 'BAGAGE22',
            bank_wire_accounts: bankWireAccounts,
            upi_payment_methods: upiPaymentMethods,
            updatedAt: settings.length > 0 ? settings.reduce((latest, s) => (s.updatedAt > latest ? s.updatedAt : latest), settings[0].updatedAt) : new Date(),
        };
    }
    /**
     * Update receiver addresses, bank wire accounts, and UPI payment methods (Admin only).
     * Validates ALL inputs up front before committing atomically in a single DB transaction so
     * partial saves or silent validation aborts can never occur.
     */
    async updateReceiverSettings(adminUserId, data) {
        const updates = [];
        let newBep20Address = null;
        // 1. Validate & sanitize ALL wallet addresses FIRST (before writing anything to DB)
        if (data.usdt_bep20_address !== undefined && data.usdt_bep20_address !== null) {
            const addr = this.sanitizeWalletAddress(data.usdt_bep20_address);
            if (addr && !/^0x[a-fA-F0-9]{40}$/.test(addr)) {
                throw this.createValidationError(`Invalid BEP-20 (BNB Chain) address ("${addr.slice(0, 20)}...", length ${addr.length}). Must be a 42-character 0x-prefixed hex string.`);
            }
            if (addr) {
                newBep20Address = addr;
                updates.push({
                    key: 'usdt_bep20_address',
                    value: addr,
                    group: 'DEPOSIT_WALLET',
                    description: 'USDT BEP-20 Receiver Address for Client Deposits',
                });
            }
        }
        if (data.usdt_erc20_address !== undefined && data.usdt_erc20_address !== null) {
            const addr = this.sanitizeWalletAddress(data.usdt_erc20_address);
            if (addr && !/^0x[a-fA-F0-9]{40}$/.test(addr)) {
                throw this.createValidationError(`Invalid ERC-20 (Ethereum) address ("${addr.slice(0, 20)}...", length ${addr.length}). Must be a 42-character 0x-prefixed hex string.`);
            }
            if (addr) {
                updates.push({
                    key: 'usdt_erc20_address',
                    value: addr,
                    group: 'DEPOSIT_WALLET',
                    description: 'USDT ERC-20 Receiver Address for Client Deposits',
                });
            }
        }
        if (data.usdt_trc20_address !== undefined && data.usdt_trc20_address !== null) {
            const addr = this.sanitizeWalletAddress(data.usdt_trc20_address);
            if (addr && !/^T[a-zA-Z0-9]{33}$/.test(addr)) {
                throw this.createValidationError(`Invalid TRC-20 (TRON) address ("${addr.slice(0, 20)}...", length ${addr.length}). Must start with T and be 34 characters long.`);
            }
            if (addr) {
                updates.push({
                    key: 'usdt_trc20_address',
                    value: addr,
                    group: 'DEPOSIT_WALLET',
                    description: 'USDT TRC-20 Receiver Address for Client Deposits',
                });
            }
        }
        // 2. Validate & normalize multi-bank accounts list (when provided) BEFORE writing anything to DB
        let normalizedBankAccounts = null;
        if (Array.isArray(data.bank_wire_accounts)) {
            const nowIso = new Date().toISOString();
            const stripInvisible = (s) => String(s ?? '').replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '').trim();
            normalizedBankAccounts = data.bank_wire_accounts.map((a, idx) => {
                const bankName = stripInvisible(a.bankName);
                const beneficiaryName = stripInvisible(a.beneficiaryName);
                const accountNumberOrIban = stripInvisible(a.accountNumberOrIban).replace(/\s+/g, '');
                const currency = (stripInvisible(a.currency) || 'USD').toUpperCase();
                if (!bankName) {
                    throw this.createValidationError(`Bank Account #${idx + 1}: Bank Name is required.`);
                }
                if (!beneficiaryName) {
                    throw this.createValidationError(`Bank Account #${idx + 1}: Beneficiary / Account Holder Name is required.`);
                }
                if (!accountNumberOrIban || accountNumberOrIban.length < 5) {
                    throw this.createValidationError(`Bank Account #${idx + 1}: A valid Account Number or IBAN (min 5 characters) is required.`);
                }
                if (!/^[A-Z]{3,5}$/.test(currency)) {
                    throw this.createValidationError(`Bank Account #${idx + 1}: Valid 3-letter currency code is required.`);
                }
                const label = stripInvisible(a.label) || `${bankName} — ${currency}`;
                return {
                    id: stripInvisible(a.id) || `bank-${Date.now()}-${idx + 1}`,
                    label,
                    bankName,
                    beneficiaryName,
                    accountNumberOrIban,
                    swiftOrBic: stripInvisible(a.swiftOrBic).toUpperCase(),
                    routingOrIfsc: stripInvisible(a.routingOrIfsc).toUpperCase(),
                    currency,
                    country: stripInvisible(a.country),
                    branchAddress: stripInvisible(a.branchAddress),
                    instructions: stripInvisible(a.instructions),
                    minDeposit: Math.max(1, Number(a.minDeposit) || 500),
                    isActive: Boolean(a.isActive !== false),
                    isDefault: Boolean(a.isDefault),
                    sortOrder: Number(a.sortOrder ?? idx + 1),
                    updatedAt: nowIso,
                };
            });
            if (normalizedBankAccounts.some((a) => a.isActive) &&
                !normalizedBankAccounts.some((a) => a.isActive && a.isDefault)) {
                const firstActive = normalizedBankAccounts.find((a) => a.isActive);
                if (firstActive)
                    firstActive.isDefault = true;
            }
            updates.push({
                key: exports.BANK_WIRE_ACCOUNTS_CMS_KEY,
                value: JSON.stringify(normalizedBankAccounts),
                group: 'DEPOSIT_BANK',
                description: 'Admin-configured Multi-Currency Bank Wire / Deposit Bank Accounts',
            });
            // Keep legacy single-bank keys synced to the primary active accounts for backward compatibility
            const primaryAcc = normalizedBankAccounts.find((a) => a.isActive && a.isDefault) || normalizedBankAccounts.find((a) => a.isActive) || normalizedBankAccounts[0];
            const usdAcc = normalizedBankAccounts.find((a) => a.isActive && a.currency === 'USD') || primaryAcc;
            const eurAcc = normalizedBankAccounts.find((a) => a.isActive && a.currency === 'EUR');
            if (primaryAcc) {
                updates.push({ key: 'bank_wire_name', value: primaryAcc.bankName, group: 'DEPOSIT_BANK', description: 'Primary Beneficiary Bank Name' }, { key: 'bank_wire_beneficiary', value: primaryAcc.beneficiaryName, group: 'DEPOSIT_BANK', description: 'Primary Beneficiary Account Name' }, { key: 'bank_wire_swift', value: primaryAcc.swiftOrBic, group: 'DEPOSIT_BANK', description: 'Primary Bank SWIFT / BIC Code' });
            }
            if (usdAcc) {
                updates.push({ key: 'bank_wire_iban_usd', value: usdAcc.accountNumberOrIban, group: 'DEPOSIT_BANK', description: 'Primary USD Account / IBAN' }, { key: 'bank_wire_iban', value: usdAcc.accountNumberOrIban, group: 'DEPOSIT_BANK', description: 'Default Account / IBAN' });
            }
            if (eurAcc) {
                updates.push({
                    key: 'bank_wire_iban_eur',
                    value: eurAcc.accountNumberOrIban,
                    group: 'DEPOSIT_BANK',
                    description: 'Primary EUR Account / IBAN',
                });
            }
        }
        else {
            // Legacy single-bank payload support (when bank_wire_accounts array is not supplied)
            if (data.bank_wire_name !== undefined && data.bank_wire_name !== null) {
                updates.push({
                    key: 'bank_wire_name',
                    value: String(data.bank_wire_name).trim(),
                    group: 'DEPOSIT_BANK',
                    description: 'Beneficiary Bank Name for Wire Deposits',
                });
            }
            if (data.bank_wire_beneficiary !== undefined && data.bank_wire_beneficiary !== null) {
                updates.push({
                    key: 'bank_wire_beneficiary',
                    value: String(data.bank_wire_beneficiary).trim(),
                    group: 'DEPOSIT_BANK',
                    description: 'Beneficiary Corporate Account Name',
                });
            }
            if ((data.bank_wire_iban_usd !== undefined && data.bank_wire_iban_usd !== null) ||
                (data.bank_wire_iban !== undefined && data.bank_wire_iban !== null)) {
                const val = String(data.bank_wire_iban_usd || data.bank_wire_iban || '').trim().replace(/\s+/g, '');
                updates.push({
                    key: 'bank_wire_iban_usd',
                    value: val,
                    group: 'DEPOSIT_BANK',
                    description: 'Beneficiary Bank USD Account IBAN',
                });
                updates.push({
                    key: 'bank_wire_iban',
                    value: val,
                    group: 'DEPOSIT_BANK',
                    description: 'Beneficiary Bank Default IBAN',
                });
            }
            if (data.bank_wire_iban_eur !== undefined && data.bank_wire_iban_eur !== null) {
                updates.push({
                    key: 'bank_wire_iban_eur',
                    value: String(data.bank_wire_iban_eur).trim().replace(/\s+/g, ''),
                    group: 'DEPOSIT_BANK',
                    description: 'Beneficiary Bank EUR Account IBAN',
                });
            }
            if (data.bank_wire_swift !== undefined && data.bank_wire_swift !== null) {
                updates.push({
                    key: 'bank_wire_swift',
                    value: String(data.bank_wire_swift).trim().toUpperCase(),
                    group: 'DEPOSIT_BANK',
                    description: 'Beneficiary Bank BIC / SWIFT Code',
                });
            }
        }
        // 3. Validate UPI payment methods BEFORE writing anything to DB
        let normalizedUpi = null;
        if (Array.isArray(data.upi_payment_methods)) {
            const nowIso = new Date().toISOString();
            normalizedUpi = data.upi_payment_methods.map((m, idx) => {
                const upiId = String(m.upiId || '')
                    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '')
                    .trim();
                if (!upiId || !upiId.includes('@')) {
                    throw this.createValidationError(`UPI Method #${idx + 1}: A valid UPI ID (e.g. merchant@upi) is required.`);
                }
                const displayName = String(m.displayName || `Avora UPI Option ${idx + 1}`).trim();
                const deepLink = String(m.upiDeepLink || '').trim() ||
                    `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(displayName)}&cu=INR`;
                return {
                    id: String(m.id || `upi-${Date.now()}-${idx + 1}`).trim(),
                    displayName,
                    upiId,
                    qrCodeUrl: String(m.qrCodeUrl || '').trim(),
                    upiDeepLink: deepLink,
                    bankName: String(m.bankName || 'Indian UPI Clearing Bank').trim(),
                    accountDetails: String(m.accountDetails || '0% Avora Deposit Service Fee. Upload payment screenshot & 12-digit UTR after transfer.').trim(),
                    currency: String(m.currency || 'INR').trim().toUpperCase(),
                    minDeposit: Math.max(1, Number(m.minDeposit) || 500),
                    depositFeePercent: 0,
                    isActive: Boolean(m.isActive !== false),
                    isDefault: Boolean(m.isDefault),
                    sortOrder: Number(m.sortOrder ?? idx + 1),
                    updatedAt: nowIso,
                };
            });
            if (normalizedUpi.some((m) => m.isActive) && !normalizedUpi.some((m) => m.isActive && m.isDefault)) {
                const firstActive = normalizedUpi.find((m) => m.isActive);
                if (firstActive)
                    firstActive.isDefault = true;
            }
            updates.push({
                key: exports.UPI_PAYMENT_METHODS_CMS_KEY,
                value: JSON.stringify(normalizedUpi),
                group: 'DEPOSIT_UPI',
                description: 'Admin-configured UPI Payment Methods (UPI ID, QR Code, Deep Link, Bank Details, Active Status)',
            });
        }
        // 4. Diff against current DB rows in ONE query so we only upsert changed/new keys
        // (cuts remote MySQL save latency from ~14s down to ~1.5s and prevents client timeout).
        const existingRows = updates.length > 0
            ? await prisma_1.prisma.cmsSetting
                .findMany({
                where: { key: { in: updates.map((u) => u.key) } },
                select: { key: true, value: true },
            })
                .catch(() => [])
            : [];
        const existingMap = new Map();
        existingRows.forEach((r) => existingMap.set(r.key, r.value));
        const previousBep20Value = existingMap.get('usdt_bep20_address') || '';
        const changedUpdates = updates.filter((item) => existingMap.get(item.key) !== item.value);
        // 5. Persist ALL changed settings atomically in a single database transaction
        if (changedUpdates.length > 0) {
            await prisma_1.prisma.$transaction(changedUpdates.map((item) => prisma_1.prisma.cmsSetting.upsert({
                where: { key: item.key },
                create: {
                    key: item.key,
                    value: item.value,
                    group: item.group,
                    description: item.description,
                },
                update: {
                    value: item.value,
                    group: item.group,
                    description: item.description,
                },
            })));
        }
        // 6. If BEP-20 custody address changed, immediately expire unpaid AWAITING_PAYMENT QR sessions
        // that still point to the previous address so users immediately receive the new QR address.
        if (newBep20Address &&
            previousBep20Value &&
            previousBep20Value.trim().toLowerCase() !== newBep20Address.toLowerCase()) {
            await prisma_1.prisma.depositRequest
                .updateMany({
                where: {
                    currency: 'USDT',
                    depositMethod: 'USDT_BEP20',
                    status: client_1.DepositStatus.PENDING,
                    trackingStatus: 'AWAITING_PAYMENT',
                    detectedAt: null,
                    NOT: { destinationAddress: newBep20Address },
                },
                data: {
                    trackingStatus: 'EXPIRED',
                    expiresAt: new Date(),
                },
            })
                .catch(() => { });
        }
        // 7. Audit logs (only for actually modified groups, non-blocking so logging never masks saved settings)
        const walletAndBankChanged = changedUpdates.filter((u) => u.key !== exports.UPI_PAYMENT_METHODS_CMS_KEY && u.key !== exports.BANK_WIRE_ACCOUNTS_CMS_KEY);
        if (walletAndBankChanged.length > 0) {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminUserId,
                    action: 'UPDATE_RECEIVER_ADDRESSES',
                    entity: 'CmsSetting',
                    entityId: 'DEPOSIT_WALLETS',
                    details: `Updated receiver settings: ${walletAndBankChanged.map((u) => `${u.key}=${u.value}`).join(', ')}`,
                },
            })
                .catch(() => { });
        }
        const bankAccountsChanged = changedUpdates.some((u) => u.key === exports.BANK_WIRE_ACCOUNTS_CMS_KEY);
        if (normalizedBankAccounts !== null && bankAccountsChanged) {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminUserId,
                    action: 'UPDATE_BANK_WIRE_ACCOUNTS',
                    entity: 'CmsSetting',
                    entityId: exports.BANK_WIRE_ACCOUNTS_CMS_KEY,
                    details: `Updated ${normalizedBankAccounts.length} bank wire account(s): ${normalizedBankAccounts
                        .map((a) => `${a.label} (${a.currency} • ${a.accountNumberOrIban}) [${a.isActive ? 'ACTIVE' : 'PAUSED'}]`)
                        .join(', ')}`,
                },
            })
                .catch(() => { });
        }
        const upiChanged = changedUpdates.some((u) => u.key === exports.UPI_PAYMENT_METHODS_CMS_KEY);
        if (normalizedUpi !== null && upiChanged) {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminUserId,
                    action: 'UPDATE_UPI_PAYMENT_METHODS',
                    entity: 'CmsSetting',
                    entityId: exports.UPI_PAYMENT_METHODS_CMS_KEY,
                    details: `Updated ${normalizedUpi.length} UPI payment method(s): ${normalizedUpi
                        .map((m) => `${m.displayName} (${m.upiId}) [${m.isActive ? 'ACTIVE' : 'INACTIVE'}]`)
                        .join(', ')}`,
                },
            })
                .catch(() => { });
        }
        return this.getReceiverSettings();
    }
}
exports.DepositService = DepositService;
exports.depositService = new DepositService();
