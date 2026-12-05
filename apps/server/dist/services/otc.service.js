"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.otcService = exports.OtcService = exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS = exports.OTC_PLATFORM_RISK_LIMITS_KEY = exports.OTC_CORRIDORS_CONFIG_KEY = exports.DEFAULT_OTC_CORRIDORS = void 0;
const decimal_js_1 = __importDefault(require("decimal.js"));
const crypto_1 = __importDefault(require("crypto"));
const qrcode_1 = __importDefault(require("qrcode"));
const prisma_1 = require("../lib/prisma");
const ledger_service_1 = require("./ledger.service");
const rate_service_1 = require("./rate.service");
const auth_service_1 = require("./auth.service");
const config_1 = require("../config");
const notification_provider_1 = require("../adapters/notification/notification.provider");
const client_1 = require("@prisma/client");
const p2p_helpers_1 = require("./p2p.helpers");
const adminActivityStream_service_1 = require("./adminActivityStream.service");
const bscDepositMonitor_service_1 = require("./bscDepositMonitor.service");
decimal_js_1.default.set({ precision: 28, rounding: decimal_js_1.default.ROUND_HALF_UP });
exports.DEFAULT_OTC_CORRIDORS = [
    {
        id: 'in',
        countryCode: 'IN',
        countryName: 'India',
        flag: '🇮🇳',
        primaryCurrency: 'INR',
        supportedCurrencies: ['INR', 'USD', 'USDT'],
        allowedPaymentMethods: ['Physical Cash', 'Bank Transfer', 'RTGS / NEFT', 'IMPS', 'UPI', 'Google Pay (GPay)'],
        crossBorderAllowed: true,
        crossBorderCurrencies: ['USD', 'USDT'],
        physicalCashEnabled: true,
        enabled: true,
    },
    {
        id: 'lk',
        countryCode: 'LK',
        countryName: 'Sri Lanka',
        flag: '🇱🇰',
        primaryCurrency: 'LKR',
        supportedCurrencies: ['LKR', 'USD', 'USDT'],
        allowedPaymentMethods: ['Cash Pickup (Fort)', 'Commercial Bank Transfer', 'Commercial Bank CEFTS', 'Sampath Bank Vishwa', 'Bank Transfer'],
        crossBorderAllowed: true,
        crossBorderCurrencies: ['USD', 'USDT'],
        physicalCashEnabled: true,
        enabled: true,
    },
    {
        id: 'ae',
        countryCode: 'AE',
        countryName: 'United Arab Emirates',
        flag: '🇦🇪',
        primaryCurrency: 'AED',
        supportedCurrencies: ['AED', 'USD', 'USDT'],
        allowedPaymentMethods: ['VIP Lounge Cash Settlement', 'AED Local Bank Wire', 'Emirates NBD', 'FAB Transfer', 'Manager Cheque'],
        crossBorderAllowed: true,
        crossBorderCurrencies: ['USD', 'USDT'],
        physicalCashEnabled: true,
        enabled: true,
    },
    {
        id: 'ge',
        countryCode: 'GE',
        countryName: 'Georgia',
        flag: '🇬🇪',
        primaryCurrency: 'GEL',
        supportedCurrencies: ['GEL', 'USD', 'EUR', 'USDT'],
        allowedPaymentMethods: ['Regional OTC Settlement', 'Bank of Georgia', 'TBC Bank', 'Liberty Bank'],
        crossBorderAllowed: true,
        crossBorderCurrencies: ['USD', 'EUR', 'USDT'],
        physicalCashEnabled: true,
        enabled: true,
    },
    {
        id: 'eu',
        countryCode: 'EU',
        countryName: 'European Union',
        flag: '🇪🇺',
        primaryCurrency: 'EUR',
        supportedCurrencies: ['EUR', 'USD', 'USDT'],
        allowedPaymentMethods: ['SEPA Instant', 'Revolut', 'Wise', 'Physical Cash', 'Bank Transfer'],
        crossBorderAllowed: true,
        crossBorderCurrencies: ['USD', 'USDT'],
        physicalCashEnabled: true,
        enabled: true,
    },
    {
        id: 'us',
        countryCode: 'US',
        countryName: 'United States',
        flag: '🇺🇸',
        primaryCurrency: 'USD',
        supportedCurrencies: ['USD', 'USDT', 'USDC'],
        allowedPaymentMethods: ['Domestic Wire (Fedwire)', 'ACH Transfer', 'Zelle', 'Physical Cash'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        physicalCashEnabled: true,
        enabled: true,
    },
    {
        id: 'gb',
        countryCode: 'GB',
        countryName: 'United Kingdom',
        flag: '🇬🇧',
        primaryCurrency: 'GBP',
        supportedCurrencies: ['GBP', 'EUR', 'USD', 'USDT'],
        allowedPaymentMethods: ['Faster Payments (FPS)', 'CHAPS Wire', 'SEPA Instant', 'Revolut', 'Physical Cash'],
        crossBorderAllowed: true,
        crossBorderCurrencies: ['EUR', 'USD', 'USDT'],
        physicalCashEnabled: true,
        enabled: true,
    },
];
exports.OTC_CORRIDORS_CONFIG_KEY = 'otc_corridors_config';
exports.OTC_PLATFORM_RISK_LIMITS_KEY = 'otc_platform_risk_limits';
exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS = {
    enabled: true,
    minPerTxUsdt: 10,
    maxPerTxUsdt: 250000,
    maxDailyVolumePerDeskUsdt: 1000000,
    allowWalkInOnChainBep20: true,
    requireDeskOnlineForCounterOrders: true,
};
const DEFAULT_DESK_LOCATION_FALLBACKS = {
    'desk-cmb-1': {
        landmark: 'Opposite Galadari Hotel & Echelon Square Lotus Entrance',
        latitude: 6.9327,
        longitude: 79.8442,
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.9327,79.8442',
    },
    'desk-tbs-1': {
        landmark: 'Beside St. George Monument & Liberty Square Metro Exit',
        latitude: 41.6934,
        longitude: 44.8015,
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=41.6934,44.8015',
    },
    'desk-dxb-1': {
        landmark: 'Opposite Burj Khalifa & Dubai Mall Metro Link Bridge',
        latitude: 25.1972,
        longitude: 55.2744,
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=25.1972,55.2744',
    },
    'desk-lon-1': {
        landmark: 'Adjacent to Berkeley Square Gardens (3 min from Green Park Station)',
        latitude: 51.5096,
        longitude: -0.1456,
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=51.5096,-0.1456',
    },
};
class OtcService {
    schemaEnsured = false;
    /**
     * Retrieves active OTC Market Corridors (Country -> Supported Currencies -> Settlement Rails)
     */
    async getCorridorConfigs() {
        try {
            const setting = await prisma_1.prisma.cmsSetting.findUnique({
                where: { key: exports.OTC_CORRIDORS_CONFIG_KEY },
            });
            if (setting?.value) {
                const parsed = JSON.parse(setting.value);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return parsed;
                }
            }
        }
        catch {
            // Fallback to default OTC corridors
        }
        return exports.DEFAULT_OTC_CORRIDORS;
    }
    /**
     * Saves and updates OTC Market Corridors & Settlement Rails (Admin controlled)
     */
    async saveCorridorConfigs(adminUserId, configs) {
        if (!Array.isArray(configs) || configs.length === 0) {
            throw new Error('Invalid OTC corridors configuration. At least one corridor is required.');
        }
        const validated = configs.map((c) => {
            const countryCode = String(c.countryCode || '').trim().toUpperCase();
            const primaryCurrency = String(c.primaryCurrency || '').trim().toUpperCase();
            const supportedCurrencies = Array.from(new Set([
                primaryCurrency,
                ...(Array.isArray(c.supportedCurrencies)
                    ? c.supportedCurrencies.map((cur) => String(cur).trim().toUpperCase()).filter(Boolean)
                    : []),
            ]));
            const allowedPaymentMethods = Array.from(new Set(Array.isArray(c.allowedPaymentMethods)
                ? c.allowedPaymentMethods.map((m) => String(m).trim()).filter(Boolean)
                : []));
            return {
                id: String(c.id || countryCode.toLowerCase()).trim(),
                countryCode,
                countryName: String(c.countryName || countryCode).trim(),
                flag: String(c.flag || '🌐').trim(),
                primaryCurrency,
                supportedCurrencies,
                allowedPaymentMethods: allowedPaymentMethods.length > 0 ? allowedPaymentMethods : ['Physical Cash', 'Bank Transfer'],
                crossBorderAllowed: Boolean(c.crossBorderAllowed),
                crossBorderCurrencies: Array.isArray(c.crossBorderCurrencies)
                    ? c.crossBorderCurrencies.map((cur) => String(cur).trim().toUpperCase()).filter(Boolean)
                    : supportedCurrencies.filter((cur) => cur !== primaryCurrency),
                physicalCashEnabled: c.physicalCashEnabled !== undefined ? Boolean(c.physicalCashEnabled) : true,
                enabled: c.enabled !== undefined ? Boolean(c.enabled) : true,
            };
        });
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: exports.OTC_CORRIDORS_CONFIG_KEY },
            update: {
                value: JSON.stringify(validated),
                group: 'OTC',
                description: 'OTC Country Corridors, Supported Currencies & Settlement Rails Configuration',
            },
            create: {
                key: exports.OTC_CORRIDORS_CONFIG_KEY,
                value: JSON.stringify(validated),
                group: 'OTC',
                description: 'OTC Country Corridors, Supported Currencies & Settlement Rails Configuration',
            },
        });
        await prisma_1.prisma.adminAuditLog.create({
            data: {
                userId: adminUserId,
                action: 'UPDATE_OTC_CORRIDORS',
                entity: 'CmsSetting',
                entityId: exports.OTC_CORRIDORS_CONFIG_KEY,
                details: `Updated ${validated.length} OTC country corridors and settlement rails`,
            },
        }).catch(() => { });
        return validated;
    }
    async ensureOtcSchema() {
        if (this.schemaEnsured)
            return;
        try {
            await prisma_1.prisma.$executeRawUnsafe(`
        ALTER TABLE \`diw_users\` ADD COLUMN \`isAvailable\` BOOLEAN NOT NULL DEFAULT true
      `).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`
        ALTER TABLE \`diw_users\` ADD COLUMN \`availabilityUpdatedAt\` DATETIME(3) NULL
      `).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_otc_inquiries\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`inquiryCode\` VARCHAR(30) NOT NULL,
          \`deskId\` VARCHAR(191) NOT NULL,
          \`customerId\` VARCHAR(191) NOT NULL,
          \`operatorId\` VARCHAR(191) NOT NULL,
          \`subject\` VARCHAR(180) NOT NULL,
          \`status\` VARCHAR(30) NOT NULL DEFAULT 'OPEN',
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          UNIQUE INDEX \`diw_otc_inquiries_inquiryCode_key\` (\`inquiryCode\`),
          INDEX \`diw_otc_inquiries_deskId_customerId_status_idx\` (\`deskId\`, \`customerId\`, \`status\`),
          INDEX \`diw_otc_inquiries_operatorId_status_idx\` (\`operatorId\`, \`status\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_otc_inquiry_messages\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`inquiryId\` VARCHAR(191) NOT NULL,
          \`senderId\` VARCHAR(191) NOT NULL,
          \`senderName\` VARCHAR(120) NOT NULL,
          \`senderRole\` VARCHAR(20) NOT NULL DEFAULT 'USER',
          \`message\` TEXT NOT NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          INDEX \`diw_otc_inquiry_messages_inquiryId_createdAt_idx\` (\`inquiryId\`, \`createdAt\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_otc_counter_orders\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`orderCode\` VARCHAR(30) NOT NULL,
          \`deskId\` VARCHAR(191) NOT NULL,
          \`operatorId\` VARCHAR(191) NOT NULL,
          \`customerId\` VARCHAR(191) NULL,
          \`customerName\` VARCHAR(150) NULL,
          \`customerContact\` VARCHAR(150) NULL,
          \`direction\` VARCHAR(30) NOT NULL,
          \`settlementMode\` VARCHAR(40) NOT NULL,
          \`cryptoAmount\` DECIMAL(20, 8) NOT NULL,
          \`fiatAmount\` DECIMAL(20, 8) NOT NULL,
          \`fiatCurrency\` VARCHAR(10) NOT NULL,
          \`quotedRate\` DECIMAL(20, 8) NOT NULL,
          \`fiatPaymentMethod\` VARCHAR(80) NOT NULL,
          \`fiatPaymentRef\` VARCHAR(180) NULL,
          \`fiatPaidAt\` DATETIME(3) NULL,
          \`customerWalletAddress\` VARCHAR(100) NULL,
          \`linkedTradeId\` VARCHAR(191) NULL,
          \`linkedDepositId\` VARCHAR(191) NULL,
          \`blockchainTxHash\` VARCHAR(100) NULL,
          \`blockchainExplorerUrl\` VARCHAR(500) NULL,
          \`blockchainStatus\` VARCHAR(40) NULL,
          \`blockchainConfirmations\` INT NOT NULL DEFAULT 0,
          \`status\` VARCHAR(40) NOT NULL DEFAULT 'AWAITING_CUSTOMER',
          \`notes\` TEXT NULL,
          \`expiresAt\` DATETIME(3) NULL,
          \`completedAt\` DATETIME(3) NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          UNIQUE INDEX \`diw_otc_counter_orders_orderCode_key\` (\`orderCode\`),
          INDEX \`diw_otc_counter_orders_operatorId_createdAt_idx\` (\`operatorId\`, \`createdAt\`),
          INDEX \`diw_otc_counter_orders_customerId_createdAt_idx\` (\`customerId\`, \`createdAt\`),
          INDEX \`diw_otc_counter_orders_linkedDepositId_idx\` (\`linkedDepositId\`),
          INDEX \`diw_otc_counter_orders_linkedTradeId_idx\` (\`linkedTradeId\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `).catch(() => { });
            // Commission-enforced OTC on-chain escrow tracking columns (idempotent migrations)
            const counterOrderAlters = [
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`operatorFee\` DECIMAL(20, 8) NOT NULL DEFAULT 0`,
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`platformFee\` DECIMAL(20, 8) NOT NULL DEFAULT 0`,
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`netCryptoAmount\` DECIMAL(20, 8) NOT NULL DEFAULT 0`,
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`escrowStatus\` VARCHAR(30) NOT NULL DEFAULT 'NONE'`,
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`escrowHolderUserId\` VARCHAR(191) NULL`,
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`commissionCollected\` BOOLEAN NOT NULL DEFAULT false`,
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`commissionCollectedAt\` DATETIME(3) NULL`,
                `ALTER TABLE \`diw_otc_counter_orders\` ADD COLUMN \`customerConfirmedAt\` DATETIME(3) NULL`,
            ];
            for (const sql of counterOrderAlters) {
                await prisma_1.prisma.$executeRawUnsafe(sql).catch(() => { });
            }
            this.schemaEnsured = true;
        }
        catch {
            // ignore concurrent schema init
        }
    }
    /**
     * Anti-bypass contact leakage guard for pre-trade OTC inquiries.
     * Blocks phone numbers, emails, WhatsApp/Telegram handles, and external wallet addresses
     * before an Avora OTC order is formally initiated and confirmed.
     */
    assertNoOffPlatformContactLeak(rawText) {
        const text = String(rawText || '').trim();
        if (!text)
            return;
        const lowered = text.toLowerCase();
        // Block email addresses
        if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text)) {
            throw new Error('Off-platform contact details (emails, phone numbers, WhatsApp/Telegram, or external wallet addresses) cannot be shared before confirming an OTC order inside Avora. Confirm INR liquidity here, then start your registered OTC order to unlock the counter address.');
        }
        // Block external EVM (0x...) or Tron (T...) wallet addresses
        if (/\b0x[a-fA-F0-9]{20,}\b/.test(text) || /\bT[1-9A-HJ-NP-Za-km-z]{30,}\b/.test(text)) {
            throw new Error('External wallet addresses cannot be shared in pre-trade chat. Every external USDT OTC transfer must use an order-specific Avora custody deposit QR generated after order confirmation.');
        }
        // Block phone numbers (7+ consecutive or spaced/dashed digits, excluding plain fiat amounts like 100,000 or 200000)
        const phonePattern = /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]\d{3,4}[\s.-]?\d{3,4}|\b[6-9]\d{9}\b|\b\d{10,15}\b)/;
        if (phonePattern.test(text)) {
            throw new Error('Phone numbers cannot be shared in pre-trade OTC inquiries. Confirm liquidity here, then initiate and confirm your OTC order inside Avora to unlock the verified counter location and settlement room.');
        }
        // Block off-platform messaging & bypass solicitation phrases
        const forbiddenTokens = [
            'whatsapp',
            'wa.me',
            'telegram',
            't.me/',
            'wechat',
            'signal app',
            'call me on',
            'my number',
            'phone number',
            'contact me outside',
            'outside avora',
            'off platform',
            'off-platform',
            'trust wallet direct',
            'direct wallet',
        ];
        if (forbiddenTokens.some((tok) => lowered.includes(tok))) {
            throw new Error('Off-platform contact or direct external settlement solicitation is prohibited before order confirmation. Keep coordination inside Avora and start your registered OTC order so escrow and commission protection apply.');
        }
    }
    parseCoord(val) {
        if (val === null || val === undefined || val === '')
            return null;
        const n = Number(val);
        return Number.isFinite(n) ? n : null;
    }
    buildGoogleMapsUrl(params) {
        const rawUrl = typeof params.googleMapsUrl === 'string' ? params.googleMapsUrl.trim() : '';
        if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
            return rawUrl;
        }
        if (params.latitude !== null &&
            params.latitude !== undefined &&
            params.longitude !== null &&
            params.longitude !== undefined &&
            Number.isFinite(params.latitude) &&
            Number.isFinite(params.longitude)) {
            return `https://www.google.com/maps/search/?api=1&query=${params.latitude},${params.longitude}`;
        }
        const queryParts = [params.locationAddress, params.city, params.country]
            .map((s) => (s || '').trim())
            .filter(Boolean);
        const query = queryParts.length > 0 ? queryParts.join(', ') : params.landmark || 'Avora Bank OTC';
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    }
    parseDeskLocationMeta(desk) {
        let parsed = {};
        if (typeof desk?.adminNotes === 'string' && desk.adminNotes.trim()) {
            const trimmed = desk.adminNotes.trim();
            if (trimmed.startsWith('{')) {
                try {
                    const obj = JSON.parse(trimmed);
                    if (obj && typeof obj === 'object') {
                        parsed = obj;
                    }
                }
                catch {
                    parsed = { adminNotes: trimmed };
                }
            }
            else {
                parsed = { adminNotes: trimmed };
            }
        }
        const fallback = DEFAULT_DESK_LOCATION_FALLBACKS[desk?.id] || null;
        const landmark = (parsed.landmark || fallback?.landmark || '').trim() || null;
        const latitude = this.parseCoord(parsed.latitude) ?? (fallback ? fallback.latitude : null);
        const longitude = this.parseCoord(parsed.longitude) ?? (fallback ? fallback.longitude : null);
        const googleMapsUrl = this.buildGoogleMapsUrl({
            googleMapsUrl: parsed.googleMapsUrl || fallback?.googleMapsUrl,
            latitude,
            longitude,
            locationAddress: desk?.locationAddress,
            landmark,
            city: desk?.city,
            country: desk?.country,
        });
        const depositCurrency = parsed.depositCurrency === 'USDT' ? 'USDT' : 'USD';
        const adminNotesText = (parsed.adminNotes || '').trim() || null;
        const customRates = this.sanitizeCustomRates(parsed.customRates);
        const fiatLiquidity = this.sanitizeFiatLiquidity(parsed.fiatLiquidity);
        const liquidityNote = (parsed.liquidityNote || '').trim() || null;
        const otcLimits = this.sanitizeOtcLimits(parsed.otcLimits);
        return {
            landmark,
            googleMapsUrl,
            latitude,
            longitude,
            depositCurrency,
            adminNotesText,
            customRates,
            fiatLiquidity,
            liquidityNote,
            otcLimits,
            rawMeta: parsed,
        };
    }
    sanitizeOtcLimits(raw) {
        const clean = {};
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            return clean;
        const parseOptPos = (v) => {
            if (v === null || v === undefined || v === '')
                return null;
            const n = Number(v);
            return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : null;
        };
        const minTx = parseOptPos(raw.minTransactionUsdt);
        const maxTx = parseOptPos(raw.maxTransactionUsdt);
        const daily = parseOptPos(raw.dailyUsdtLimit);
        const incomingCap = parseOptPos(raw.incomingUsdtCapacity);
        if (minTx !== null)
            clean.minTransactionUsdt = minTx;
        if (maxTx !== null)
            clean.maxTransactionUsdt = maxTx;
        if (daily !== null)
            clean.dailyUsdtLimit = daily;
        if (incomingCap !== null)
            clean.incomingUsdtCapacity = incomingCap;
        return clean;
    }
    sanitizeFiatLiquidity(raw) {
        const clean = {};
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            return clean;
        for (const [currencyKey, rawVal] of Object.entries(raw)) {
            const code = String(currencyKey || '').trim().toUpperCase();
            if (!code || code === 'USDT')
                continue;
            const num = Number(rawVal);
            if (Number.isFinite(num) && num > 0) {
                clean[code] = Number(num.toFixed(2));
            }
        }
        return clean;
    }
    sanitizeCustomRates(raw) {
        const clean = {};
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            return clean;
        for (const [currencyKey, entry] of Object.entries(raw)) {
            const code = String(currencyKey || '').trim().toUpperCase();
            if (!code || !entry || typeof entry !== 'object')
                continue;
            const rawBuy = entry.buyRate;
            const rawSell = entry.sellRate;
            const buyRate = rawBuy !== null && rawBuy !== undefined && rawBuy !== '' && Number.isFinite(Number(rawBuy)) && Number(rawBuy) > 0
                ? Number(rawBuy)
                : null;
            const sellRate = rawSell !== null && rawSell !== undefined && rawSell !== '' && Number.isFinite(Number(rawSell)) && Number(rawSell) > 0
                ? Number(rawSell)
                : null;
            if (buyRate !== null || sellRate !== null) {
                clean[code] = {
                    ...(buyRate !== null ? { buyRate } : {}),
                    ...(sellRate !== null ? { sellRate } : {}),
                };
            }
        }
        return clean;
    }
    encodeDeskLocationMeta(input, existingDesk) {
        const existing = existingDesk ? this.parseDeskLocationMeta(existingDesk).rawMeta : {};
        const nextCustomRates = input.customRates !== undefined
            ? this.sanitizeCustomRates(input.customRates)
            : this.sanitizeCustomRates(existing.customRates);
        const nextFiatLiquidity = input.fiatLiquidity !== undefined
            ? this.sanitizeFiatLiquidity(input.fiatLiquidity)
            : this.sanitizeFiatLiquidity(existing.fiatLiquidity);
        const nextOtcLimits = input.otcLimits !== undefined
            ? this.sanitizeOtcLimits(input.otcLimits)
            : this.sanitizeOtcLimits(existing.otcLimits);
        const merged = {
            ...existing,
            ...(input.landmark !== undefined ? { landmark: input.landmark.trim() || undefined } : {}),
            ...(input.googleMapsUrl !== undefined
                ? { googleMapsUrl: input.googleMapsUrl.trim() || undefined }
                : {}),
            ...(input.latitude !== undefined ? { latitude: this.parseCoord(input.latitude) } : {}),
            ...(input.longitude !== undefined ? { longitude: this.parseCoord(input.longitude) } : {}),
            ...(input.depositCurrency !== undefined ? { depositCurrency: input.depositCurrency } : {}),
            ...(input.adminNotes !== undefined ? { adminNotes: input.adminNotes.trim() || undefined } : {}),
            ...(input.liquidityNote !== undefined ? { liquidityNote: input.liquidityNote.trim() || undefined } : {}),
            customRates: nextCustomRates,
            fiatLiquidity: nextFiatLiquidity,
            otcLimits: nextOtcLimits,
        };
        return JSON.stringify(merged);
    }
    parseStringList(raw, fallback) {
        if (!raw)
            return fallback;
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return parsed.map((v) => String(v).trim()).filter(Boolean);
            }
        }
        catch {
            // fallback to comma split
        }
        return raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    }
    formatDesk(d, includeOperatorContact = false, includeExactLocation = false) {
        const isHouse = Boolean(d.user?.email?.toLowerCase?.().endsWith('@avorabank.com'));
        const userCredibility = d.user?.credibilityLevel || (isHouse ? 'TITANIUM' : 'BRONZE');
        const userMemberSince = d.user?.customMemberSince || (0, p2p_helpers_1.computeHumanTenure)(d.user?.createdAt || d.createdAt);
        const userCredibilityNote = d.user?.credibilityNote || null;
        const finalRating = d.user?.customRating !== null && d.user?.customRating !== undefined
            ? Number(d.user.customRating)
            : new decimal_js_1.default(d.rating.toString()).toNumber();
        const finalCompletedTrades = d.user?.customCompletedOrders !== null && d.user?.customCompletedOrders !== undefined
            ? Number(d.user.customCompletedOrders)
            : d.completedTrades;
        const completionRate = d.totalTrades > 0
            ? ((d.completedTrades / d.totalTrades) * 100).toFixed(1) + '%'
            : '100%';
        const meta = this.parseDeskLocationMeta(d);
        const revealLocation = Boolean(includeExactLocation || includeOperatorContact);
        return {
            id: d.id,
            deskCode: d.deskCode,
            userId: d.userId,
            deskName: d.deskName,
            operatorName: `${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim() || 'Verified Operator',
            operatorDisplayName: d.user?.displayName || null,
            operatorHandle: d.user?.displayName ? `@${d.user.displayName}` : null,
            credibilityLevel: userCredibility,
            memberSince: userMemberSince,
            credibilityNote: userCredibilityNote,
            ...(includeOperatorContact && d.user
                ? {
                    operatorEmail: d.user.email,
                    operatorPhone: d.user.phone || null,
                    operatorKycStatus: d.user.kycStatus,
                }
                : {}),
            country: d.country,
            countryCode: d.countryCode,
            city: d.city,
            locationUnlocked: revealLocation,
            locationAddress: revealLocation
                ? d.locationAddress || `${d.city}, ${d.country}`
                : `${d.city}, ${d.country} — Exact counter address unlocks after OTC order confirmation`,
            landmark: revealLocation ? meta.landmark : null,
            googleMapsUrl: revealLocation ? meta.googleMapsUrl : null,
            latitude: revealLocation ? meta.latitude : null,
            longitude: revealLocation ? meta.longitude : null,
            depositCurrency: meta.depositCurrency,
            adminNotes: meta.adminNotesText,
            customRates: meta.customRates,
            fiatLiquidity: meta.fiatLiquidity,
            liquidityNote: meta.liquidityNote,
            otcLimits: meta.otcLimits,
            supportedCurrencies: this.parseStringList(d.supportedCurrencies, ['USD', 'USDT']),
            settlementMethods: this.parseStringList(d.settlementMethods, ['Bank Transfer']),
            securityDeposit: new decimal_js_1.default(d.securityDeposit.toString()).toFixed(2),
            depositStatus: d.depositStatus,
            status: d.status,
            // Independent OTC Counter Open/Closed status — NEVER coupled to P2P user.isAvailable
            isOnline: d.status === 'ACTIVE' && Boolean(d.isOnline),
            counterStatus: d.status === 'ACTIVE' && Boolean(d.isOnline) ? 'OPEN' : 'CLOSED',
            operatorIsAvailable: d.user?.isAvailable !== false,
            operatorAvailabilityUpdatedAt: d.user?.availabilityUpdatedAt || null,
            isHouseDesk: isHouse,
            buyRateMarginPct: new decimal_js_1.default(d.buyRateMarginPct.toString()).toNumber(),
            sellRateMarginPct: new decimal_js_1.default(d.sellRateMarginPct.toString()).toNumber(),
            totalTrades: Math.max(finalCompletedTrades, d.totalTrades),
            completedTrades: finalCompletedTrades,
            cancelledTrades: d.cancelledTrades,
            completionRate,
            rating: finalRating,
            tradeCount: d._count?.trades ?? Math.max(finalCompletedTrades, d.totalTrades),
            quoteCount: d._count?.quotes ?? 0,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
        };
    }
    /**
     * Ensure default institutional OTC desks exist in the database
     */
    async ensureDefaultDesks() {
        const count = await prisma_1.prisma.otcDesk.count();
        if (count > 0)
            return;
        const defaultDesks = [
            {
                id: 'desk-cmb-1',
                email: 'colombo.otc@avorabank.com',
                firstName: 'Lanka',
                lastName: 'Digital Liquidity Pvt',
                deskCode: 'OTC-LK-0102',
                deskName: 'Colombo Central OTC Desk',
                country: 'Sri Lanka',
                countryCode: 'LK',
                city: 'Colombo',
                locationAddress: 'World Trade Center, West Tower, Level 18, Colombo 01',
                supportedCurrencies: ['LKR', 'USD', 'USDT'],
                settlementMethods: ['Physical Cash (Colombo)', 'Commercial Bank SL', 'Sampath Vishwa', 'Cargills Bank'],
                buyRateMarginPct: 0.85,
                sellRateMarginPct: 0.75,
                totalTrades: 428,
                completedTrades: 426,
                rating: 4.98,
            },
            {
                id: 'desk-tbs-1',
                email: 'avorabank@gmail.com',
                firstName: 'Avora',
                lastName: 'Caucasus Treasury',
                deskCode: 'OTC-GE-0041',
                deskName: 'Georgia Regional OTC Desk',
                country: 'Georgia',
                countryCode: 'GE',
                city: 'Tbilisi',
                locationAddress: 'Tbilisi, Georgia',
                supportedCurrencies: ['GEL', 'USD', 'EUR', 'USDT'],
                settlementMethods: ['Regional OTC Settlement', 'Bank of Georgia (BoG)', 'TBC Bank Instant'],
                buyRateMarginPct: 0.6,
                sellRateMarginPct: 0.5,
                totalTrades: 915,
                completedTrades: 914,
                rating: 4.99,
            },
            {
                id: 'desk-dxb-1',
                email: 'dubai.otc@avorabank.com',
                firstName: 'Gulf',
                lastName: 'Oasis Settlement Desk',
                deskCode: 'OTC-AE-0088',
                deskName: 'Dubai Downtown Private Liquidity Desk',
                country: 'United Arab Emirates',
                countryCode: 'AE',
                city: 'Dubai',
                locationAddress: 'Boulevard Plaza Tower 1, Level 14, Downtown Dubai',
                supportedCurrencies: ['AED', 'USD', 'USDT'],
                settlementMethods: ['AED Local Bank Wire', 'Emirates NBD', 'VIP Lounge Cash Settlement'],
                buyRateMarginPct: 0.5,
                sellRateMarginPct: 0.45,
                totalTrades: 684,
                completedTrades: 681,
                rating: 4.97,
            },
            {
                id: 'desk-lon-1',
                email: 'london.otc@avorabank.com',
                firstName: 'Thames',
                lastName: 'Digital Clearing Ltd',
                deskCode: 'OTC-GB-0019',
                deskName: 'London Mayfair Institutional Desk',
                country: 'United Kingdom',
                countryCode: 'GB',
                city: 'London',
                locationAddress: '24 Berkeley Square, Mayfair, London W1J 6EG',
                supportedCurrencies: ['GBP', 'EUR', 'USD', 'USDT'],
                settlementMethods: ['Faster Payments (FPS)', 'SEPA Instant', 'CHAPS Wire'],
                buyRateMarginPct: 0.7,
                sellRateMarginPct: 0.65,
                totalTrades: 312,
                completedTrades: 310,
                rating: 4.96,
            },
        ];
        for (const d of defaultDesks) {
            try {
                const user = await prisma_1.prisma.user.upsert({
                    where: { email: d.email },
                    update: { kycStatus: 'APPROVED', status: 'ACTIVE' },
                    create: {
                        email: d.email,
                        passwordHash: '$2a$12$eImiTXuWVxfM37uY4JANjQ==',
                        firstName: d.firstName,
                        lastName: d.lastName,
                        role: 'USER',
                        status: 'ACTIVE',
                        kycStatus: 'APPROVED',
                        emailVerified: true,
                        otcDepositLocked: new decimal_js_1.default('1000.00'),
                    },
                });
                const wallet = await ledger_service_1.ledgerService.ensureWallet(user.id);
                await prisma_1.prisma.walletBalance.updateMany({
                    where: { walletId: wallet.id, currency: { in: ['USD', 'USDT'] } },
                    data: { availableBalance: '1000000.00000000' },
                });
                const fallbackLoc = DEFAULT_DESK_LOCATION_FALLBACKS[d.id];
                await prisma_1.prisma.otcDesk.upsert({
                    where: { deskCode: d.deskCode },
                    update: {},
                    create: {
                        id: d.id,
                        deskCode: d.deskCode,
                        userId: user.id,
                        deskName: d.deskName,
                        country: d.country,
                        countryCode: d.countryCode,
                        city: d.city,
                        locationAddress: d.locationAddress,
                        adminNotes: fallbackLoc
                            ? JSON.stringify({
                                landmark: fallbackLoc.landmark,
                                googleMapsUrl: fallbackLoc.googleMapsUrl,
                                latitude: fallbackLoc.latitude,
                                longitude: fallbackLoc.longitude,
                                depositCurrency: 'USD',
                            })
                            : null,
                        supportedCurrencies: JSON.stringify(d.supportedCurrencies),
                        settlementMethods: JSON.stringify(d.settlementMethods),
                        securityDeposit: '1000.00000000',
                        depositStatus: 'ACTIVE',
                        isOnline: true,
                        buyRateMarginPct: new decimal_js_1.default(d.buyRateMarginPct).toFixed(4),
                        sellRateMarginPct: new decimal_js_1.default(d.sellRateMarginPct).toFixed(4),
                        totalTrades: d.totalTrades,
                        completedTrades: d.completedTrades,
                        cancelledTrades: d.totalTrades - d.completedTrades,
                        rating: new decimal_js_1.default(d.rating).toFixed(2),
                        status: 'ACTIVE',
                    },
                });
            }
            catch {
                // Ignore duplicate seed race conditions
            }
        }
    }
    /**
     * List verified OTC desks with location-based filtering
     */
    async listDesks(filters) {
        await this.ensureOtcSchema();
        await this.ensureDefaultDesks();
        const where = { status: 'ACTIVE' };
        if (filters.countryCode)
            where.countryCode = filters.countryCode.toUpperCase();
        if (filters.city)
            where.city = { contains: filters.city };
        const desks = await prisma_1.prisma.otcDesk.findMany({
            where,
            include: {
                user: {
                    select: {
                        id: true,
                        email: true,
                        firstName: true,
                        lastName: true,
                        displayName: true,
                        kycStatus: true,
                        isAvailable: true,
                        availabilityUpdatedAt: true,
                        credibilityLevel: true,
                        customCompletedOrders: true,
                        customRating: true,
                        customMemberSince: true,
                        credibilityNote: true,
                        createdAt: true,
                    },
                },
            },
            orderBy: [{ isOnline: 'desc' }, { completedTrades: 'desc' }, { rating: 'desc' }],
        });
        let result = desks;
        if (filters.currency) {
            const targetCur = filters.currency.toUpperCase();
            result = desks.filter((d) => {
                const list = this.parseStringList(d.supportedCurrencies, []);
                return list.includes(targetCur);
            });
        }
        const formatted = result.map((d) => this.formatDesk(d, false));
        if (filters.isOnline !== undefined) {
            return formatted.filter((d) => d.isOnline === filters.isOnline);
        }
        return formatted;
    }
    /**
     * Apply to operate an OTC Desk (requires $1,000 security deposit locked, unique desk & operator names,
     * and verified physical/Google Maps location). Goes into UNDER_REVIEW until approved by Admin.
     */
    async applyOtcDesk(userId, data) {
        const cleanDeskName = (data.deskName || '').trim().replace(/\s+/g, ' ');
        if (cleanDeskName.length < 4 || cleanDeskName.length > 80) {
            throw new Error('OTC Desk name must be between 4 and 80 characters.');
        }
        const genericDeskNames = new Set(['otc', 'desk', 'otc desk', 'test', 'test desk', 'admin', 'crypto desk']);
        if (genericDeskNames.has(cleanDeskName.toLowerCase())) {
            throw new Error('Please provide a distinct, descriptive OTC Desk name (e.g. "Colombo Metro OTC Liquidity").');
        }
        const cleanAddress = (data.locationAddress || '').trim();
        if (cleanAddress.length < 5) {
            throw new Error('A detailed physical/counter settlement address (minimum 5 characters) is required to register an OTC desk.');
        }
        const lat = this.parseCoord(data.latitude);
        const lng = this.parseCoord(data.longitude);
        const rawMapUrl = (data.googleMapsUrl || '').trim();
        if (rawMapUrl && !/^https?:\/\//i.test(rawMapUrl)) {
            throw new Error('Google Maps link must be a valid https:// URL.');
        }
        const cleanLandmark = (data.landmark || '').trim();
        const resolvedGoogleMapsUrl = this.buildGoogleMapsUrl({
            googleMapsUrl: rawMapUrl,
            latitude: lat,
            longitude: lng,
            locationAddress: cleanAddress,
            landmark: cleanLandmark,
            city: data.city,
            country: data.country,
        });
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            include: { otcDesk: true },
        });
        if (!user || user.status !== 'ACTIVE') {
            throw new Error('User account is not active or not found.');
        }
        if (user.otcDesk && user.otcDesk.status !== 'CLOSED') {
            throw new Error('You already have an active or pending OTC desk registered.');
        }
        // Ensure unique Operator Display Name / Handle so no two operators share an ambiguous name
        let resolvedDisplayName = user.displayName || null;
        if (data.operatorDisplayName && data.operatorDisplayName.trim()) {
            resolvedDisplayName = await auth_service_1.authService.ensureUniqueDisplayName(data.operatorDisplayName, userId);
        }
        else if (!resolvedDisplayName) {
            throw new Error('Please choose a unique Operator Display Name / Trader Handle (e.g. "amit_mumbai") so customers and Admin can clearly identify your account.');
        }
        // Enforce unique OTC Desk Name across all non-closed desks (case-insensitive)
        const existingNamedDesks = await prisma_1.prisma.otcDesk.findMany({
            where: {
                status: { not: 'CLOSED' },
                NOT: { userId },
            },
            select: { id: true, deskName: true },
        });
        const normalizedTargetDeskName = cleanDeskName.toLowerCase();
        if (existingNamedDesks.some((d) => d.deskName.trim().toLowerCase() === normalizedTargetDeskName)) {
            throw new Error(`An OTC Desk named "${cleanDeskName}" is already registered. Please choose a unique desk name.`);
        }
        const depositSetting = await prisma_1.prisma.cmsSetting
            .findUnique({ where: { key: 'otc_security_deposit_usd' } })
            .catch(() => null);
        const depositNum = parseFloat(depositSetting?.value || '1000.00');
        const DEPOSIT_REQUIRED = new decimal_js_1.default(Number.isFinite(depositNum) && depositNum >= 0 ? depositNum : 1000);
        const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
        const deskCode = `OTC-${(data.countryCode || 'INT').toUpperCase()}-${Date.now().toString().slice(-4)}`;
        const txCode = `OTCD-${Date.now().toString().slice(-6)}`;
        const createdDesk = await prisma_1.prisma.$transaction(async (tx) => {
            // Lock both USD and USDT rows deterministically to serialize concurrent desk applications
            const usdBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, 'USD');
            const usdtBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, 'USDT');
            const existingDesk = await tx.otcDesk.findUnique({ where: { userId } });
            if (existingDesk && existingDesk.status !== 'CLOSED') {
                throw new Error('You already have an active or pending OTC desk registered.');
            }
            const usdAvail = new decimal_js_1.default(usdBal.availableBalance?.toString() || '0');
            const usdtAvail = new decimal_js_1.default(usdtBal.availableBalance?.toString() || '0');
            let depositCurrency = 'USD';
            let targetBalId = usdBal.id;
            let currentAvail = usdAvail;
            if (usdAvail.greaterThanOrEqualTo(DEPOSIT_REQUIRED)) {
                depositCurrency = 'USD';
                targetBalId = usdBal.id;
                currentAvail = usdAvail;
            }
            else if (usdtAvail.greaterThanOrEqualTo(DEPOSIT_REQUIRED)) {
                depositCurrency = 'USDT';
                targetBalId = usdtBal.id;
                currentAvail = usdtAvail;
            }
            else {
                throw new Error(`Insufficient funds. An OTC Desk operator requires a security deposit of $${DEPOSIT_REQUIRED.toFixed(2)} USD/USDT. Your available balance: $${usdAvail.toFixed(2)} USD / ${usdtAvail.toFixed(2)} USDT.`);
            }
            const newAvail = currentAvail.minus(DEPOSIT_REQUIRED);
            await tx.walletBalance.update({
                where: { id: targetBalId },
                data: {
                    availableBalance: newAvail.toFixed(8),
                    lockedPrincipal: { increment: DEPOSIT_REQUIRED.toFixed(8) },
                },
            });
            await tx.user.update({
                where: { id: userId },
                data: {
                    otcDepositLocked: { increment: DEPOSIT_REQUIRED.toFixed(8) },
                    ...(resolvedDisplayName && resolvedDisplayName !== user.displayName
                        ? { displayName: resolvedDisplayName }
                        : {}),
                },
            });
            await tx.transaction.create({
                data: {
                    transactionCode: txCode,
                    userId,
                    type: client_1.TransactionType.OTC_DEPOSIT_LOCK,
                    amount: DEPOSIT_REQUIRED.toFixed(8),
                    currency: depositCurrency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: currentAvail.toFixed(8),
                    balanceAfter: newAvail.toFixed(8),
                    notes: `Security deposit of $${DEPOSIT_REQUIRED.toFixed(2)} locked for OTC Desk (${data.deskName} - ${data.city}, ${data.country})`,
                    settlementReference: deskCode,
                },
            });
            const encodedMeta = this.encodeDeskLocationMeta({
                landmark: cleanLandmark,
                googleMapsUrl: resolvedGoogleMapsUrl,
                latitude: lat,
                longitude: lng,
                depositCurrency,
                customRates: data.customRates,
            }, existingDesk);
            const deskPayload = {
                deskCode,
                deskName: cleanDeskName,
                country: data.country.trim(),
                countryCode: data.countryCode.trim().toUpperCase(),
                city: data.city.trim(),
                locationAddress: cleanAddress.slice(0, 255),
                adminNotes: encodedMeta,
                supportedCurrencies: JSON.stringify(Array.isArray(data.supportedCurrencies) ? data.supportedCurrencies : []),
                settlementMethods: JSON.stringify(Array.isArray(data.settlementMethods) ? data.settlementMethods : []),
                securityDeposit: DEPOSIT_REQUIRED.toFixed(8),
                depositStatus: 'ACTIVE',
                isOnline: false,
                buyRateMarginPct: new decimal_js_1.default(data.buyRateMarginPct ?? 1.0).toFixed(4),
                sellRateMarginPct: new decimal_js_1.default(data.sellRateMarginPct ?? 1.0).toFixed(4),
                status: 'UNDER_REVIEW',
            };
            if (existingDesk) {
                return await tx.otcDesk.update({
                    where: { id: existingDesk.id },
                    data: deskPayload,
                    include: { user: true },
                });
            }
            return await tx.otcDesk.create({
                data: {
                    ...deskPayload,
                    userId,
                },
                include: { user: true },
            });
        }, { timeout: 30000, maxWait: 10000 });
        // Notify operator & Admin Compliance team that application is under review
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId,
                category: 'OTC',
                type: 'OTC_DESK_SUBMITTED',
                severity: 'INFO',
                title: 'OTC Desk Application Submitted — Pending Admin Review',
                message: `Your application for "${cleanDeskName}" (${deskCode}) is under Admin Compliance review. $${DEPOSIT_REQUIRED.toFixed(2)} is held in custody escrow.`,
                referenceCode: deskCode,
                amount: DEPOSIT_REQUIRED.toFixed(2),
                currency: 'USD',
                status: 'UNDER_REVIEW',
                actionUrl: '/exchange',
                actionLabel: 'View OTC Status',
            },
        })
            .catch(() => { });
        notification_provider_1.notificationService
            .sendEmail({
            to: user.email,
            subject: `OTC Desk Application Submitted (${deskCode}) — Pending Admin Approval`,
            html: `<p>Your OTC Desk application <strong>${cleanDeskName}</strong> (${deskCode}) has been received with $${DEPOSIT_REQUIRED.toFixed(2)} security deposit held in escrow. Our Compliance team will review and notify you before it goes live.</p>`,
        })
            .catch(() => { });
        const adminEmail = config_1.config.email.adminNotify || config_1.config.email.user || 'admin@avorabank.com';
        notification_provider_1.notificationService
            .sendEmail({
            to: adminEmail,
            subject: `[ADMIN ALERT] New OTC Desk Application Pending Approval (${deskCode})`,
            html: `<p><strong>${cleanDeskName}</strong> (${deskCode}) submitted by ${user.firstName || ''} ${user.lastName || ''} (@${resolvedDisplayName}, ${user.email}) in ${data.city}, ${data.country}. Please review under <strong>Admin &rarr; OTC Desks &amp; Trades</strong>.</p>`,
        })
            .catch(() => { });
        return this.formatDesk(createdDesk, true);
    }
    /**
     * Refund / Release OTC Security Deposit (Operator self-closure)
     */
    async refundOtcDeposit(userId) {
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            include: { otcDesk: true },
        });
        if (!user || !user.otcDesk) {
            throw new Error('No registered OTC desk found for this account.');
        }
        const desk = user.otcDesk;
        if (desk.depositStatus !== 'ACTIVE') {
            throw new Error(`Security deposit is already ${desk.depositStatus.toLowerCase()}.`);
        }
        const meta = this.parseDeskLocationMeta(desk);
        const refundCurrency = meta.depositCurrency;
        const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
        const txCode = `OTCR-${Date.now().toString().slice(-6)}`;
        const depositAmount = new decimal_js_1.default(desk.securityDeposit.toString());
        await prisma_1.prisma.$transaction(async (tx) => {
            const targetBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, refundCurrency);
            const freshDesk = await tx.otcDesk.findUnique({ where: { id: desk.id } });
            if (!freshDesk || freshDesk.depositStatus !== 'ACTIVE') {
                throw new Error('OTC Security deposit has already been refunded or forfeited.');
            }
            const openTrades = await tx.otcTrade.count({
                where: {
                    deskId: desk.id,
                    status: { in: ['IN_PROGRESS', 'PAID', 'DISPUTED'] },
                },
            });
            if (openTrades > 0) {
                throw new Error(`Cannot refund security deposit. You have ${openTrades} active or disputed OTC trade(s) in progress.`);
            }
            const freshDepositAmount = new decimal_js_1.default(freshDesk.securityDeposit.toString());
            const currentAvail = new decimal_js_1.default(targetBal.availableBalance?.toString() || '0');
            const newAvail = currentAvail.plus(freshDepositAmount);
            const currentLocked = new decimal_js_1.default(targetBal.lockedPrincipal?.toString() || '0');
            const newLocked = currentLocked.greaterThanOrEqualTo(freshDepositAmount)
                ? currentLocked.minus(freshDepositAmount)
                : new decimal_js_1.default(0);
            await tx.walletBalance.update({
                where: { id: targetBal.id },
                data: {
                    availableBalance: newAvail.toFixed(8),
                    lockedPrincipal: newLocked.toFixed(8),
                },
            });
            await tx.user.update({
                where: { id: userId },
                data: { otcDepositLocked: 0 },
            });
            await tx.otcDesk.update({
                where: { id: desk.id },
                data: {
                    isOnline: false,
                    status: 'CLOSED',
                    depositStatus: 'REFUNDED',
                },
            });
            await tx.transaction.create({
                data: {
                    transactionCode: txCode,
                    userId,
                    type: client_1.TransactionType.OTC_DEPOSIT_REFUND,
                    amount: freshDepositAmount.toFixed(8),
                    currency: refundCurrency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: currentAvail.toFixed(8),
                    balanceAfter: newAvail.toFixed(8),
                    notes: `Security deposit of $${freshDepositAmount.toFixed(2)} (${refundCurrency}) refunded upon closing OTC Desk (${desk.deskName})`,
                    settlementReference: desk.deskCode,
                },
            });
            await tx.userNotification.create({
                data: {
                    userId,
                    category: 'OTC',
                    type: 'OTC_DEPOSIT_REFUND',
                    severity: 'INFO',
                    title: `OTC Desk Closed & Deposit Refunded ($${freshDepositAmount.toFixed(2)} ${refundCurrency})`,
                    message: `Your OTC Desk (${desk.deskName} - ${desk.deskCode}) has been closed and your 100% refundable security deposit of $${freshDepositAmount.toFixed(2)} ${refundCurrency} has been credited back to your available balance.`,
                    referenceCode: txCode,
                    status: 'UNREAD',
                    actionUrl: '/exchange',
                    actionLabel: 'View OTC Desks',
                },
            });
        }, { timeout: 30000, maxWait: 10000 });
        return {
            success: true,
            message: `OTC Desk closed and $${depositAmount.toFixed(2)} ${refundCurrency} security deposit refunded to your available balance.`,
            deskCode: desk.deskCode,
            refundedAmount: depositAmount.toNumber(),
            refundedCurrency: refundCurrency,
            transactionCode: txCode,
        };
    }
    /**
     * Read dynamic OTC commission split from CmsSetting (Default: 1.5% OTC Broker/Provider + 0.5% Avora Bank Platform = 2.0% Total)
     */
    async getOtcCommissionConfig() {
        const [opSetting, platSetting] = await Promise.all([
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'otc_operator_fee_percent' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'otc_platform_fee_percent' } }).catch(() => null),
        ]);
        const parsedOp = parseFloat(opSetting?.value ?? '1.5');
        const parsedPlat = parseFloat(platSetting?.value ?? '0.5');
        const operatorFeePct = Number.isFinite(parsedOp) && parsedOp >= 0 ? parsedOp : 1.5;
        const platformFeePct = Number.isFinite(parsedPlat) && parsedPlat >= 0 ? parsedPlat : 0.5;
        const totalFeePct = Number((operatorFeePct + platformFeePct).toFixed(4));
        return { operatorFeePct, platformFeePct, totalFeePct };
    }
    /**
     * Request / Generate an OTC Quote
     * Enforces ONLY independent OTC limits (desk.otcLimits + platform OTC risk limits) — NEVER P2P limits.
     * Commission Structure (Admin-configurable, Default 2.0% Total):
     *  - 1.5% allocated to OTC Broker/Provider
     *  - 0.5% allocated to Avora Bank Platform Treasury
     */
    async requestQuote(customerId, params) {
        const desk = await prisma_1.prisma.otcDesk.findFirst({
            where: {
                OR: [{ id: params.deskId }, { deskCode: params.deskId }],
            },
            include: { user: true },
        });
        if (!desk || desk.status !== 'ACTIVE') {
            throw new Error('This OTC Desk is currently inactive or unavailable.');
        }
        if (!desk.isOnline) {
            throw new Error(`OTC Counter "${desk.deskName}" is currently CLOSED by the operator. Send an availability inquiry or try again when the counter reopens.`);
        }
        if (desk.userId === customerId) {
            throw new Error('You cannot request an OTC quote from your own desk.');
        }
        const cryptoAmtDec = new decimal_js_1.default(params.cryptoAmount.toString());
        if (!cryptoAmtDec.isFinite() || cryptoAmtDec.lessThanOrEqualTo(0)) {
            throw new Error('Exchange amount must be greater than 0.');
        }
        const meta = this.parseDeskLocationMeta(desk);
        const [platformOtcRisk, dailyVolDec] = await Promise.all([
            this.getOtcPlatformRiskLimits(),
            this.getOtcDailyVolumeUsdt(desk.id),
        ]);
        // Always block new customer quotes when the OTC operator explicitly closed their counter
        if (!desk.isOnline) {
            throw new Error(`OTC Counter "${desk.deskName}" is currently CLOSED by the operator. Send an availability inquiry or try again when the counter reopens.`);
        }
        // Enforce strictly independent OTC Platform Risk Limits (never coupled to P2P)
        if (platformOtcRisk.enabled) {
            if (cryptoAmtDec.lessThan(platformOtcRisk.minPerTxUsdt)) {
                throw new Error(`OTC amount (${cryptoAmtDec.toFixed(2)} USDT) is below the platform OTC minimum (${platformOtcRisk.minPerTxUsdt} USDT).`);
            }
            if (cryptoAmtDec.greaterThan(platformOtcRisk.maxPerTxUsdt)) {
                throw new Error(`OTC amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds the platform OTC single-transaction limit (${platformOtcRisk.maxPerTxUsdt.toLocaleString()} USDT).`);
            }
            if (dailyVolDec.plus(cryptoAmtDec).greaterThan(platformOtcRisk.maxDailyVolumePerDeskUsdt)) {
                const rem = decimal_js_1.default.max(0, new decimal_js_1.default(platformOtcRisk.maxDailyVolumePerDeskUsdt).minus(dailyVolDec));
                throw new Error(`Desk "${desk.deskName}" has reached the platform daily OTC volume limit. Remaining today: ${rem.toFixed(2)} USDT.`);
            }
        }
        // Enforce strictly independent OTC Desk Limits (never coupled to P2P limits or P2P inventory)
        const deskLimits = meta.otcLimits || {};
        if (deskLimits.minTransactionUsdt && cryptoAmtDec.lessThan(deskLimits.minTransactionUsdt)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) is below ${desk.deskName}'s OTC minimum (${deskLimits.minTransactionUsdt.toLocaleString()} USDT).`);
        }
        if (deskLimits.maxTransactionUsdt && cryptoAmtDec.greaterThan(deskLimits.maxTransactionUsdt)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds ${desk.deskName}'s OTC maximum per transaction (${deskLimits.maxTransactionUsdt.toLocaleString()} USDT).`);
        }
        if (params.tradeType === 'SELL_USDT' &&
            deskLimits.incomingUsdtCapacity &&
            cryptoAmtDec.greaterThan(deskLimits.incomingUsdtCapacity)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds ${desk.deskName}'s incoming OTC USDT capacity (${deskLimits.incomingUsdtCapacity.toLocaleString()} USDT).`);
        }
        if (deskLimits.dailyUsdtLimit && dailyVolDec.plus(cryptoAmtDec).greaterThan(deskLimits.dailyUsdtLimit)) {
            const rem = decimal_js_1.default.max(0, new decimal_js_1.default(deskLimits.dailyUsdtLimit).minus(dailyVolDec));
            throw new Error(`Amount exceeds ${desk.deskName}'s daily OTC limit (${deskLimits.dailyUsdtLimit.toLocaleString()} USDT). Remaining today: ${rem.toFixed(2)} USDT.`);
        }
        const fiatCur = params.fiatCurrency.toUpperCase();
        const [benchmarkRate, commission] = await Promise.all([
            rate_service_1.rateService.getRate(fiatCur),
            this.getOtcCommissionConfig(),
        ]);
        const customEntry = meta.customRates?.[fiatCur];
        const explicitCustomRate = params.tradeType === 'BUY_USDT' ? customEntry?.buyRate : customEntry?.sellRate;
        const marginPct = params.tradeType === 'BUY_USDT'
            ? new decimal_js_1.default(desk.buyRateMarginPct.toString())
            : new decimal_js_1.default(desk.sellRateMarginPct.toString());
        let rateMode = 'MARKET_MARGIN';
        let effectiveRate;
        if (explicitCustomRate && Number.isFinite(explicitCustomRate) && explicitCustomRate > 0) {
            effectiveRate = new decimal_js_1.default(explicitCustomRate);
            rateMode = 'CUSTOM_PROVIDER_RATE';
        }
        else {
            effectiveRate =
                params.tradeType === 'BUY_USDT'
                    ? new decimal_js_1.default(benchmarkRate).times(new decimal_js_1.default(1).plus(marginPct.div(100)))
                    : new decimal_js_1.default(benchmarkRate).times(new decimal_js_1.default(1).minus(marginPct.div(100)));
        }
        const rawFiatAmount = cryptoAmtDec.times(effectiveRate);
        const operatorFee = cryptoAmtDec.times(new decimal_js_1.default(commission.operatorFeePct).div(100));
        const platformFee = cryptoAmtDec.times(new decimal_js_1.default(commission.platformFeePct).div(100));
        const totalFee = operatorFee.plus(platformFee);
        const quoteCode = `QTE-${Date.now().toString().slice(-6)}`;
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
        const quote = await prisma_1.prisma.otcQuote.create({
            data: {
                quoteCode,
                deskId: desk.id,
                customerId,
                tradeType: params.tradeType,
                cryptoAmount: cryptoAmtDec.toFixed(8),
                fiatAmount: rawFiatAmount.toFixed(8),
                fiatCurrency: fiatCur,
                quotedRate: effectiveRate.toFixed(8),
                operatorFee: operatorFee.toFixed(8),
                platformFee: platformFee.toFixed(8),
                totalFee: totalFee.toFixed(8),
                status: 'PENDING',
                expiresAt,
            },
        });
        return {
            id: quote.id,
            quoteCode: quote.quoteCode,
            deskName: desk.deskName,
            location: `${desk.city}, ${desk.country}`,
            locationUnlocked: false,
            locationAddress: `${desk.city}, ${desk.country} — Unlocks immediately after you confirm & reserve this OTC order`,
            landmark: null,
            googleMapsUrl: null,
            tradeType: quote.tradeType,
            rateMode,
            benchmarkRate: new decimal_js_1.default(benchmarkRate).toFixed(4),
            cryptoAmount: new decimal_js_1.default(quote.cryptoAmount.toString()).toFixed(2),
            fiatAmount: new decimal_js_1.default(quote.fiatAmount.toString()).toFixed(2),
            fiatCurrency: quote.fiatCurrency,
            quotedRate: new decimal_js_1.default(quote.quotedRate.toString()).toFixed(4),
            operatorFee: new decimal_js_1.default(quote.operatorFee.toString()).toFixed(4),
            platformFee: new decimal_js_1.default(quote.platformFee.toString()).toFixed(4),
            totalFee: new decimal_js_1.default(quote.totalFee.toString()).toFixed(4),
            operatorFeePct: commission.operatorFeePct,
            platformFeePct: commission.platformFeePct,
            totalFeePct: commission.totalFeePct,
            feeBreakdown: `${commission.operatorFeePct}% OTC Broker/Provider + ${commission.platformFeePct}% Avora Bank Platform (${commission.totalFeePct}% Total)`,
            expiresAt: quote.expiresAt,
        };
    }
    /**
     * Accept Quote and Reserve Seller USDT in Escrow atomically under row lock.
     * - On SELL_USDT (Customer sells USDT -> Desk pays Cash/UPI/Bank): reserves ONLY Customer's USDT (works even at $0 Desk USDT!).
     * - On BUY_USDT (Customer pays Fiat -> Desk delivers USDT): reserves Desk's USDT.
     * - Enforces ONLY independent OTC limits (never P2P limits or P2P inventory).
     */
    async acceptQuoteAndStartTrade(customerId, quoteId) {
        const quote = await prisma_1.prisma.otcQuote.findUnique({
            where: { id: quoteId },
            include: {
                desk: { include: { user: true } },
            },
        });
        if (!quote)
            throw new Error('Quote not found');
        if (quote.customerId !== customerId)
            throw new Error('Unauthorized quote access');
        if (quote.desk.status !== 'ACTIVE') {
            throw new Error('This OTC Desk is no longer active.');
        }
        const cryptoAmountDec = new decimal_js_1.default(quote.cryptoAmount.toString());
        // Re-validate independent OTC limits right before locking escrow
        const meta = this.parseDeskLocationMeta(quote.desk);
        const [platformOtcRisk, dailyVolDec] = await Promise.all([
            this.getOtcPlatformRiskLimits(),
            this.getOtcDailyVolumeUsdt(quote.desk.id),
        ]);
        if (platformOtcRisk.enabled) {
            if (cryptoAmountDec.lessThan(platformOtcRisk.minPerTxUsdt)) {
                throw new Error(`OTC amount is below platform minimum (${platformOtcRisk.minPerTxUsdt} USDT).`);
            }
            if (cryptoAmountDec.greaterThan(platformOtcRisk.maxPerTxUsdt)) {
                throw new Error(`OTC amount exceeds platform OTC maximum (${platformOtcRisk.maxPerTxUsdt.toLocaleString()} USDT).`);
            }
            if (dailyVolDec.plus(cryptoAmountDec).greaterThan(platformOtcRisk.maxDailyVolumePerDeskUsdt)) {
                throw new Error(`Desk "${quote.desk.deskName}" has reached the platform daily OTC volume limit.`);
            }
        }
        const deskLimits = meta.otcLimits || {};
        if (deskLimits.minTransactionUsdt && cryptoAmountDec.lessThan(deskLimits.minTransactionUsdt)) {
            throw new Error(`Amount is below ${quote.desk.deskName}'s OTC minimum (${deskLimits.minTransactionUsdt.toLocaleString()} USDT).`);
        }
        if (deskLimits.maxTransactionUsdt && cryptoAmountDec.greaterThan(deskLimits.maxTransactionUsdt)) {
            throw new Error(`Amount exceeds ${quote.desk.deskName}'s OTC maximum (${deskLimits.maxTransactionUsdt.toLocaleString()} USDT).`);
        }
        if (quote.tradeType === 'SELL_USDT' &&
            deskLimits.incomingUsdtCapacity &&
            cryptoAmountDec.greaterThan(deskLimits.incomingUsdtCapacity)) {
            throw new Error(`Amount exceeds ${quote.desk.deskName}'s incoming OTC USDT capacity (${deskLimits.incomingUsdtCapacity.toLocaleString()} USDT).`);
        }
        if (deskLimits.dailyUsdtLimit && dailyVolDec.plus(cryptoAmountDec).greaterThan(deskLimits.dailyUsdtLimit)) {
            throw new Error(`Amount exceeds ${quote.desk.deskName}'s daily OTC limit (${deskLimits.dailyUsdtLimit.toLocaleString()} USDT).`);
        }
        const tradeCode = `TRD-${Date.now().toString().slice(-6)}`;
        const sellerUserId = quote.tradeType === 'SELL_USDT' ? customerId : quote.desk.userId;
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(sellerUserId);
        const isHouseDesk = Boolean(quote.desk.user?.email?.toLowerCase().endsWith('@avorabank.com'));
        const trade = await prisma_1.prisma.$transaction(async (tx) => {
            // Lock ONLY the seller's USDT row (for SELL_USDT, this is the Customer — Desk can have $0.00 USDT!)
            const sellerUsdt = await ledger_service_1.ledgerService.lockWalletBalance(tx, sellerWallet.id, 'USDT');
            // Re-verify quote status inside transaction to prevent double-accept replay
            const freshQuote = await tx.otcQuote.findUnique({ where: { id: quoteId } });
            if (!freshQuote)
                throw new Error('Quote not found');
            if (freshQuote.status !== 'PENDING') {
                throw new Error(`Quote has already been ${freshQuote.status.toLowerCase()}`);
            }
            if (new Date() > freshQuote.expiresAt) {
                await tx.otcQuote.update({ where: { id: quoteId }, data: { status: 'EXPIRED' } });
                throw new Error('Quote has expired. Please request a fresh quote.');
            }
            let usdtAvail = new decimal_js_1.default(sellerUsdt.availableBalance?.toString() || '0');
            if (usdtAvail.lessThan(cryptoAmountDec) && quote.tradeType === 'BUY_USDT' && isHouseDesk) {
                const replenished = cryptoAmountDec.plus(100000);
                await tx.walletBalance.update({
                    where: { id: sellerUsdt.id },
                    data: { availableBalance: replenished.toFixed(8) },
                });
                usdtAvail = replenished;
            }
            if (usdtAvail.lessThan(cryptoAmountDec)) {
                throw new Error(quote.tradeType === 'SELL_USDT'
                    ? `Your Avora wallet does not have enough available USDT to reserve. Required: ${cryptoAmountDec.toFixed(2)} USDT, Your Available: ${usdtAvail.toFixed(2)} USDT.`
                    : `Desk "${quote.desk.deskName}" has ${usdtAvail.toFixed(2)} USDT available in its Avora wallet (Required: ${cryptoAmountDec.toFixed(2)} USDT). If you are selling YOUR USDT to receive ${quote.fiatCurrency} from the counter, switch Trade Type to "Sell USDT for ${quote.fiatCurrency}" (works even when the desk has $0 USDT).`);
            }
            const nextAvail = usdtAvail.minus(cryptoAmountDec);
            const nextPending = new decimal_js_1.default(sellerUsdt.pendingSettlement?.toString() || '0').plus(cryptoAmountDec);
            await tx.walletBalance.update({
                where: { id: sellerUsdt.id },
                data: {
                    availableBalance: nextAvail.toFixed(8),
                    pendingSettlement: nextPending.toFixed(8),
                },
            });
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `OTC-LOCK-${tradeCode}`,
                referenceType: client_1.JournalReferenceType.OTC_TRADE_SETTLEMENT,
                referenceId: tradeCode,
                notes: `OTC trade ${tradeCode} funds reserved in escrow (${cryptoAmountDec.toFixed(4)} USDT)`,
                createdBy: customerId,
                entries: [
                    {
                        accountId: 'USER_AVAILABLE_USDT',
                        userId: sellerUserId,
                        direction: 'DEBIT',
                        amount: cryptoAmountDec.toFixed(8),
                        currency: 'USDT',
                    },
                    {
                        accountId: 'PENDING_SETTLEMENT_TRANSIT_USDT',
                        userId: sellerUserId,
                        direction: 'CREDIT',
                        amount: cryptoAmountDec.toFixed(8),
                        currency: 'USDT',
                    },
                ],
            });
            await tx.otcQuote.update({
                where: { id: quote.id },
                data: { status: 'ACCEPTED' },
            });
            const createdTrade = await tx.otcTrade.create({
                data: {
                    tradeCode,
                    quoteId: quote.id,
                    deskId: quote.deskId,
                    customerId,
                    operatorId: quote.desk.userId,
                    tradeType: quote.tradeType,
                    cryptoAmount: quote.cryptoAmount,
                    fiatAmount: quote.fiatAmount,
                    fiatCurrency: quote.fiatCurrency,
                    quotedRate: quote.quotedRate,
                    operatorFee: quote.operatorFee,
                    platformFee: quote.platformFee,
                    escrowLocked: true,
                    status: 'IN_PROGRESS',
                },
            });
            // Record Seller's escrow reservation in Transaction History
            await tx.transaction.create({
                data: {
                    transactionCode: `OTCL-${tradeCode}`,
                    userId: sellerUserId,
                    type: client_1.TransactionType.OTC_TRADE,
                    amount: cryptoAmountDec.toFixed(8),
                    currency: 'USDT',
                    status: client_1.TransactionStatus.PENDING,
                    balanceBefore: usdtAvail.toFixed(8),
                    balanceAfter: nextAvail.toFixed(8),
                    settlementReference: tradeCode,
                    notes: `OTC trade ${tradeCode} (${quote.tradeType.replace('_', ' ')}) reserved: -${cryptoAmountDec.toFixed(2)} USDT moved from Available to Pending Settlement until release`,
                },
            });
            const opPctLabel = cryptoAmountDec.greaterThan(0)
                ? new decimal_js_1.default(quote.operatorFee.toString()).div(cryptoAmountDec).times(100).toFixed(2)
                : '1.50';
            const platPctLabel = cryptoAmountDec.greaterThan(0)
                ? new decimal_js_1.default(quote.platformFee.toString()).div(cryptoAmountDec).times(100).toFixed(2)
                : '0.50';
            const totalPctLabel = (parseFloat(opPctLabel) + parseFloat(platPctLabel)).toFixed(2);
            await tx.otcMessage.create({
                data: {
                    tradeId: createdTrade.id,
                    senderId: 'SYSTEM',
                    senderName: 'Avora Security Escrow',
                    message: `${cryptoAmountDec.toFixed(2)} USDT has been reserved in Avora Bank OTC Escrow. Both parties may now coordinate Cash / UPI / Bank settlement. Automatic Commission on completion: ${totalPctLabel}% (${opPctLabel}% OTC Broker, ${platPctLabel}% Avora Bank).`,
                },
            });
            return createdTrade;
        }, { timeout: 30000, maxWait: 10000 });
        const customerUser = await prisma_1.prisma.user
            .findUnique({
            where: { id: customerId },
            select: { firstName: true, lastName: true, displayName: true, email: true },
        })
            .catch(() => null);
        const custLabel = customerUser?.displayName
            ? `@${customerUser.displayName}`
            : `${customerUser?.firstName || ''} ${customerUser?.lastName || ''}`.trim() || 'Client';
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId: quote.desk.userId,
                category: 'OTC',
                type: 'OTC_TRADE_STARTED',
                severity: 'INFO',
                title: `New OTC Trade ${trade.tradeCode} — ${quote.desk.deskName}`,
                message: `${custLabel} reserved ${cryptoAmountDec.toFixed(2)} USDT (${quote.tradeType.replace('_', ' ')} for ${new decimal_js_1.default(quote.fiatAmount.toString()).toFixed(2)} ${quote.fiatCurrency}). Open the OTC trade room to settle.`,
                referenceCode: trade.tradeCode,
                amount: cryptoAmountDec.toFixed(2),
                currency: 'USDT',
                status: 'IN_PROGRESS',
                actionUrl: `/exchange?tradeId=${trade.id}`,
                actionLabel: 'Open OTC Trade',
            },
        })
            .catch(() => { });
        if (quote.desk.user?.email) {
            notification_provider_1.notificationService
                .sendEmail({
                to: quote.desk.user.email,
                subject: `New OTC Trade Started (${trade.tradeCode}) — ${quote.desk.deskName}`,
                html: `<p><strong>${custLabel}</strong> opened OTC Trade <strong>${trade.tradeCode}</strong> for ${cryptoAmountDec.toFixed(2)} USDT (${new decimal_js_1.default(quote.fiatAmount.toString()).toFixed(2)} ${quote.fiatCurrency}). Visit your <strong>OTC Exchange</strong> page to coordinate and complete settlement.</p>`,
            })
                .catch(() => { });
        }
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: trade.tradeCode,
            userId: customerId,
            userName: custLabel,
            userEmail: customerUser?.email || null,
            category: 'OTC',
            action: quote.tradeType === 'BUY_USDT' ? 'BUY' : 'SELL',
            asset: 'USDT',
            amount: cryptoAmountDec.toFixed(2),
            counterAsset: quote.fiatCurrency,
            counterAmount: new decimal_js_1.default(quote.fiatAmount.toString()).toFixed(2),
            fiatValueUsd: cryptoAmountDec.toFixed(2),
            status: 'PENDING',
            paymentStatus: 'ESCROW_LOCKED',
            lifecycleStage: '1/3 OTC Funds Reserved — Settlement In Progress',
            balanceDelta: `-${cryptoAmountDec.toFixed(2)} USDT (Reserved)`,
            paymentMethod: `OTC_${quote.desk.deskName}`,
            edgeCaseFlag: 'PENDING',
            summary: `OTC ${quote.tradeType.replace('_', ' ')} ${trade.tradeCode}: ${cryptoAmountDec.toFixed(2)} USDT (${new decimal_js_1.default(quote.fiatAmount.toString()).toFixed(2)} ${quote.fiatCurrency}) via ${quote.desk.deskName}`,
            metadata: { tradeId: trade.id, deskId: quote.deskId },
        })
            .catch(() => { });
        return trade;
    }
    /**
     * Release Escrow and Distribute Commissions atomically (strict conservation: buyer + operator + platform = escrowed amount)
     */
    async releaseEscrow(tradeId, actorId) {
        const trade = await prisma_1.prisma.otcTrade.findUnique({
            where: { id: tradeId },
            include: {
                desk: true,
                customer: true,
                operator: true,
            },
        });
        if (!trade)
            throw new Error('Trade not found');
        if (trade.status !== 'IN_PROGRESS' && trade.status !== 'PAID') {
            throw new Error(`Trade is already ${trade.status.toLowerCase()}`);
        }
        const sellerUserId = trade.tradeType === 'SELL_USDT' ? trade.customerId : trade.operatorId;
        const buyerUserId = trade.tradeType === 'SELL_USDT' ? trade.operatorId : trade.customerId;
        // Only the Seller (whose USDT is escrowed) or an ADMIN may release escrow to the Buyer
        if (actorId !== sellerUserId) {
            const actor = await prisma_1.prisma.user.findUnique({ where: { id: actorId } });
            if (actor?.role !== 'ADMIN') {
                throw new Error('Only the crypto seller or an Avora Bank administrator can release escrowed funds to the buyer.');
            }
        }
        const cryptoAmountDec = new decimal_js_1.default(new decimal_js_1.default(trade.cryptoAmount.toString()).toFixed(8));
        const operatorFeeDec = decimal_js_1.default.min(cryptoAmountDec, new decimal_js_1.default(new decimal_js_1.default(trade.operatorFee.toString()).toFixed(8)));
        const platformFeeDec = decimal_js_1.default.min(decimal_js_1.default.max(0, cryptoAmountDec.minus(operatorFeeDec)), new decimal_js_1.default(new decimal_js_1.default(trade.platformFee.toString()).toFixed(8)));
        const totalFeeDec = operatorFeeDec.plus(platformFeeDec);
        const buyerNetCrypto = decimal_js_1.default.max(new decimal_js_1.default(0), cryptoAmountDec.minus(totalFeeDec));
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(sellerUserId);
        const buyerWallet = await ledger_service_1.ledgerService.ensureWallet(buyerUserId);
        const operatorWallet = await ledger_service_1.ledgerService.ensureWallet(trade.operatorId);
        const distinctWalletIds = Array.from(new Set([sellerWallet.id, buyerWallet.id, operatorWallet.id])).sort();
        const completed = await prisma_1.prisma.$transaction(async (tx) => {
            const lockedRows = {};
            for (const wid of distinctWalletIds) {
                lockedRows[wid] = await ledger_service_1.ledgerService.lockWalletBalance(tx, wid, 'USDT');
            }
            const freshTrade = await tx.otcTrade.findUnique({ where: { id: tradeId } });
            if (!freshTrade || (freshTrade.status !== 'IN_PROGRESS' && freshTrade.status !== 'PAID')) {
                throw new Error(`Trade ${trade.tradeCode} cannot be released (current status: ${freshTrade?.status || 'NOT_FOUND'}).`);
            }
            const sellerRow = lockedRows[sellerWallet.id];
            const sellerPending = new decimal_js_1.default(sellerRow.pendingSettlement?.toString() || '0');
            if (sellerPending.lessThan(cryptoAmountDec)) {
                throw new Error(`Insufficient escrowed USDT in seller pendingSettlement (${sellerPending.toFixed(2)} USDT vs ${cryptoAmountDec.toFixed(2)} USDT required).`);
            }
            await tx.walletBalance.update({
                where: { id: sellerRow.id },
                data: {
                    pendingSettlement: sellerPending.minus(cryptoAmountDec).toFixed(8),
                },
            });
            // Credit Buyer net crypto (re-reading updated row if buyer shares wallet, though buyer !== seller)
            const buyerRow = lockedRows[buyerWallet.id];
            const buyerAvailBefore = new decimal_js_1.default(buyerRow.availableBalance?.toString() || '0');
            const buyerAvailAfter = buyerAvailBefore.plus(buyerNetCrypto);
            await tx.walletBalance.update({
                where: { id: buyerRow.id },
                data: { availableBalance: buyerAvailAfter.toFixed(8) },
            });
            // Credit Operator 1.0% commission (compute fresh from row in case operator === buyer on SELL_USDT)
            const opRow = lockedRows[operatorWallet.id];
            const opAvailBefore = operatorWallet.id === buyerWallet.id
                ? buyerAvailAfter
                : new decimal_js_1.default(opRow.availableBalance?.toString() || '0');
            const opAvailAfter = opAvailBefore.plus(operatorFeeDec);
            await tx.walletBalance.update({
                where: { id: opRow.id },
                data: { availableBalance: opAvailAfter.toFixed(8) },
            });
            // Update Desk Statistics
            await tx.otcDesk.update({
                where: { id: trade.deskId },
                data: {
                    totalTrades: { increment: 1 },
                    completedTrades: { increment: 1 },
                },
            });
            const updated = await tx.otcTrade.update({
                where: { id: trade.id },
                data: {
                    status: 'COMPLETED',
                    escrowLocked: false,
                    completedAt: new Date(),
                },
            });
            const totalPctStr = cryptoAmountDec.greaterThan(0)
                ? totalFeeDec.div(cryptoAmountDec).times(100).toFixed(2)
                : '2.00';
            const opPctStr = cryptoAmountDec.greaterThan(0)
                ? operatorFeeDec.div(cryptoAmountDec).times(100).toFixed(2)
                : '1.50';
            // Record immutable transaction history entries for seller, buyer & operator
            const sellerAvailSnapshot = new decimal_js_1.default(sellerRow.availableBalance?.toString() || '0');
            const updatedSellerLockTx = await tx.transaction.updateMany({
                where: { transactionCode: `OTCL-${trade.tradeCode}`, userId: sellerUserId },
                data: {
                    status: client_1.TransactionStatus.COMPLETED,
                    notes: `OTC trade ${trade.tradeCode} completed — ${cryptoAmountDec.toFixed(2)} USDT released from escrow to buyer (${buyerNetCrypto.toFixed(2)} net + ${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} platform)`,
                },
            });
            if (updatedSellerLockTx.count === 0) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCS-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                        userId: sellerUserId,
                        type: client_1.TransactionType.OTC_TRADE,
                        amount: cryptoAmountDec.toFixed(8),
                        currency: 'USDT',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: sellerAvailSnapshot.toFixed(8),
                        balanceAfter: sellerAvailSnapshot.toFixed(8),
                        settlementReference: trade.tradeCode,
                        notes: `OTC trade ${trade.tradeCode} completed — ${cryptoAmountDec.toFixed(2)} USDT released from escrow to buyer (${buyerNetCrypto.toFixed(2)} net + ${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} platform)`,
                    },
                });
            }
            await tx.transaction.create({
                data: {
                    transactionCode: `OTCB-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                    userId: buyerUserId,
                    type: client_1.TransactionType.OTC_TRADE,
                    amount: buyerNetCrypto.toFixed(8),
                    currency: 'USDT',
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: buyerAvailBefore.toFixed(8),
                    balanceAfter: buyerAvailAfter.toFixed(8),
                    settlementReference: trade.tradeCode,
                    notes: `OTC trade ${trade.tradeCode} settled (${buyerNetCrypto.toFixed(2)} USDT net credited after ${totalPctStr}% fee: ${operatorFeeDec.toFixed(2)} operator + ${platformFeeDec.toFixed(2)} platform)`,
                },
            });
            if (operatorFeeDec.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCF-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                        userId: trade.operatorId,
                        type: client_1.TransactionType.OTC_TRADE,
                        amount: operatorFeeDec.toFixed(8),
                        currency: 'USDT',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: opAvailBefore.toFixed(8),
                        balanceAfter: opAvailAfter.toFixed(8),
                        settlementReference: trade.tradeCode,
                        notes: `OTC Desk operator ${opPctStr}% commission credited for trade ${trade.tradeCode}`,
                    },
                });
            }
            const platPctStr = cryptoAmountDec.greaterThan(0)
                ? platformFeeDec.div(cryptoAmountDec).times(100).toFixed(2)
                : '0.50';
            const settleEntries = [
                {
                    accountId: 'PENDING_SETTLEMENT_TRANSIT_USDT',
                    userId: sellerUserId,
                    direction: 'DEBIT',
                    amount: cryptoAmountDec.toFixed(8),
                    currency: 'USDT',
                },
            ];
            if (buyerNetCrypto.greaterThan(0)) {
                settleEntries.push({
                    accountId: 'USER_AVAILABLE_USDT',
                    userId: buyerUserId,
                    direction: 'CREDIT',
                    amount: buyerNetCrypto.toFixed(8),
                    currency: 'USDT',
                });
            }
            if (operatorFeeDec.greaterThan(0)) {
                settleEntries.push({
                    accountId: 'USER_AVAILABLE_USDT',
                    userId: trade.operatorId,
                    direction: 'CREDIT',
                    amount: operatorFeeDec.toFixed(8),
                    currency: 'USDT',
                });
            }
            if (platformFeeDec.greaterThan(0)) {
                settleEntries.push({
                    accountId: 'PLATFORM_FEE_REVENUE_USDT',
                    direction: 'CREDIT',
                    amount: platformFeeDec.toFixed(8),
                    currency: 'USDT',
                });
            }
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `OTC-SETTLE-${trade.tradeCode}`,
                referenceType: client_1.JournalReferenceType.OTC_TRADE_SETTLEMENT,
                referenceId: trade.tradeCode,
                notes: `OTC trade ${trade.tradeCode} released (${buyerNetCrypto.toFixed(2)} buyer, ${operatorFeeDec.toFixed(2)} operator, ${platformFeeDec.toFixed(2)} platform)`,
                createdBy: actorId,
                entries: settleEntries,
            });
            if (platformFeeDec.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCP-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                        userId: buyerUserId,
                        type: client_1.TransactionType.FEE,
                        amount: platformFeeDec.toFixed(8),
                        currency: 'USDT',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: buyerAvailAfter.toFixed(8),
                        balanceAfter: buyerAvailAfter.toFixed(8),
                        settlementReference: trade.tradeCode,
                        notes: `Avora Bank OTC Platform ${platPctStr}% fee collected on trade ${trade.tradeCode}`,
                    },
                });
            }
            await tx.otcMessage.create({
                data: {
                    tradeId: trade.id,
                    senderId: 'SYSTEM',
                    senderName: 'Avora Security Escrow',
                    message: `Trade ${trade.tradeCode} successfully completed! ${buyerNetCrypto.toFixed(2)} USDT delivered to buyer. Operator commission: ${operatorFeeDec.toFixed(2)} USDT; Platform fee: ${platformFeeDec.toFixed(2)} USDT.`,
                },
            });
            return updated;
        }, { timeout: 30000, maxWait: 10000 });
        const opPctNote = cryptoAmountDec.greaterThan(0)
            ? operatorFeeDec.div(cryptoAmountDec).times(100).toFixed(2)
            : '1.50';
        const isSellUsdtTrade = trade.tradeType === 'SELL_USDT';
        const operatorTotalCredited = isSellUsdtTrade
            ? buyerNetCrypto.plus(operatorFeeDec)
            : operatorFeeDec;
        await Promise.all([
            prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: trade.operatorId,
                    category: 'OTC',
                    type: 'OTC_COMMISSION_CREDITED',
                    severity: 'SUCCESS',
                    title: isSellUsdtTrade
                        ? `OTC Trade Credited: +${operatorTotalCredited.toFixed(2)} USDT [${trade.tradeCode}]`
                        : `OTC Commission Credited: +${operatorFeeDec.toFixed(2)} USDT [${trade.tradeCode}]`,
                    message: isSellUsdtTrade
                        ? `Trade ${trade.tradeCode} completed! ${buyerNetCrypto.toFixed(2)} USDT net + ${operatorFeeDec.toFixed(2)} USDT (${opPctNote}% broker commission) = +${operatorTotalCredited.toFixed(2)} USDT credited to your USDT wallet.`
                        : `You earned ${operatorFeeDec.toFixed(2)} USDT (${opPctNote}% broker commission) on settled trade ${trade.tradeCode}. Avora Bank fee: ${platformFeeDec.toFixed(2)} USDT.`,
                    referenceCode: trade.tradeCode,
                    amount: operatorTotalCredited.toFixed(2),
                    currency: 'USDT',
                    status: 'COMPLETED',
                    actionUrl: `/exchange?tradeId=${trade.id}`,
                    actionLabel: 'View Settlement',
                },
            })
                .catch(() => { }),
            trade.customerId !== trade.operatorId
                ? prisma_1.prisma.userNotification
                    .create({
                    data: {
                        userId: trade.customerId,
                        category: 'OTC',
                        type: 'OTC_TRADE_COMPLETED',
                        severity: 'SUCCESS',
                        title: isSellUsdtTrade
                            ? `OTC Sell Settled [${trade.tradeCode}]`
                            : `OTC Trade Credited: +${buyerNetCrypto.toFixed(2)} USDT [${trade.tradeCode}]`,
                        message: isSellUsdtTrade
                            ? `Trade ${trade.tradeCode} completed! Your escrowed ${cryptoAmountDec.toFixed(2)} USDT was released to the OTC desk (${buyerNetCrypto.toFixed(2)} net + ${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} bank fee).`
                            : `Trade ${trade.tradeCode} completed! +${buyerNetCrypto.toFixed(2)} USDT has been credited to your available USDT wallet (after ${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} bank fee).`,
                        referenceCode: trade.tradeCode,
                        amount: (isSellUsdtTrade ? cryptoAmountDec : buyerNetCrypto).toFixed(2),
                        currency: 'USDT',
                        status: 'COMPLETED',
                        actionUrl: `/exchange?tradeId=${trade.id}`,
                        actionLabel: 'View Trade',
                    },
                })
                    .catch(() => { })
                : Promise.resolve(),
        ]);
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: trade.tradeCode,
            userId: trade.customerId,
            category: 'OTC',
            action: trade.tradeType === 'BUY_USDT' ? 'BUY' : 'SELL',
            asset: 'USDT',
            amount: buyerNetCrypto.toFixed(2),
            counterAsset: trade.fiatCurrency,
            counterAmount: new decimal_js_1.default(trade.fiatAmount.toString()).toFixed(2),
            fiatValueUsd: cryptoAmountDec.toFixed(2),
            feeAmount: operatorFeeDec.plus(platformFeeDec).toFixed(2),
            feeCurrency: 'USDT',
            status: 'COMPLETED',
            paymentStatus: 'SETTLED',
            lifecycleStage: '3/3 OTC Escrow Released & Settled',
            balanceDelta: `+${buyerNetCrypto.toFixed(2)} USDT (Buyer)`,
            paymentMethod: 'OTC_ESCROW',
            edgeCaseFlag: 'NONE',
            summary: `OTC ${trade.tradeCode} settled: ${buyerNetCrypto.toFixed(2)} USDT delivered | Fees: ${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} bank`,
            metadata: { tradeId: trade.id, actorId },
        })
            .catch(() => { });
        return completed;
    }
    /**
     * Buyer or Operator marks fiat payment as completed (handed cash or completed bank wire)
     */
    async markPaid(tradeId, actorId, note) {
        const trade = await prisma_1.prisma.otcTrade.findUnique({
            where: { id: tradeId },
            include: {
                desk: { include: { user: true } },
                customer: true,
                operator: true,
            },
        });
        if (!trade)
            throw new Error('Trade not found');
        if (trade.status === 'COMPLETED') {
            throw new Error('Trade is already completed.');
        }
        if (trade.status === 'CANCELLED') {
            throw new Error('Trade has been cancelled.');
        }
        const buyerUserId = trade.tradeType === 'SELL_USDT' ? trade.operatorId : trade.customerId;
        const sellerUserId = trade.tradeType === 'SELL_USDT' ? trade.customerId : trade.operatorId;
        const actor = await prisma_1.prisma.user.findUnique({ where: { id: actorId } });
        if (actorId !== buyerUserId && actorId !== sellerUserId && actor?.role !== 'ADMIN') {
            throw new Error('Unauthorized to update this trade payment status.');
        }
        const fiatAmountStr = new decimal_js_1.default(trade.fiatAmount.toString()).toFixed(2);
        const buyerParty = trade.tradeType === 'SELL_USDT' ? trade.operator : trade.customer;
        const buyerName = buyerParty?.firstName
            ? `${buyerParty.firstName} ${buyerParty.lastName || ''}`.trim()
            : trade.tradeType === 'SELL_USDT'
                ? trade.desk?.deskName || 'OTC Desk Operator'
                : 'Buyer';
        const sellerRoleLabel = trade.tradeType === 'SELL_USDT' ? 'Seller' : 'Desk operator';
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const next = await tx.otcTrade.update({
                where: { id: tradeId },
                data: {
                    status: 'PAID',
                },
                include: {
                    desk: true,
                    customer: true,
                    operator: true,
                },
            });
            const auditMsg = note?.trim()
                ? `[PAYMENT COMPLETED]: ${buyerName} marked payment of ${fiatAmountStr} ${trade.fiatCurrency} as sent/handed over. Note: "${note.trim()}". ${sellerRoleLabel}, please verify receipt and complete trade / release escrow.`
                : `[PAYMENT COMPLETED]: ${buyerName} has marked the payment of ${fiatAmountStr} ${trade.fiatCurrency} as completed. ${sellerRoleLabel}, please confirm receipt and complete trade / release escrow.`;
            await tx.otcMessage.create({
                data: {
                    tradeId,
                    senderId: 'SYSTEM',
                    senderName: 'Avora Security Escrow',
                    message: auditMsg,
                },
            });
            return next;
        });
        // Notify seller
        try {
            await prisma_1.prisma.userNotification.create({
                data: {
                    userId: sellerUserId,
                    category: 'OTC',
                    type: 'OTC_TRADE_PAID',
                    severity: 'INFO',
                    title: `Payment Completed — ${trade.tradeCode}`,
                    message: `${buyerName} marked payment of ${fiatAmountStr} ${trade.fiatCurrency} as completed for ${trade.tradeCode}. Please verify receipt and complete trade.`,
                    referenceCode: trade.tradeCode,
                    amount: Number(trade.cryptoAmount || 0).toFixed(2),
                    currency: 'USDT',
                    status: 'PAID',
                    actionUrl: `/exchange?tradeId=${trade.id}`,
                    actionLabel: 'Open OTC Trade',
                },
            });
        }
        catch { }
        return updated;
    }
    /**
     * Raise a dispute on an active IN_PROGRESS or PAID OTC trade
     */
    async disputeTrade(tradeId, userId, reason) {
        const cleanReason = (reason || '').trim();
        if (cleanReason.length < 5) {
            throw new Error('Please provide a clear dispute reason (minimum 5 characters).');
        }
        const trade = await prisma_1.prisma.otcTrade.findUnique({ where: { id: tradeId } });
        if (!trade)
            throw new Error('Trade not found');
        if (trade.customerId !== userId && trade.operatorId !== userId) {
            throw new Error('Unauthorized');
        }
        if (trade.status !== 'IN_PROGRESS' && trade.status !== 'PAID') {
            throw new Error(`Cannot dispute a trade with status ${trade.status}.`);
        }
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const next = await tx.otcTrade.update({
                where: { id: tradeId },
                data: {
                    status: 'DISPUTED',
                    disputeReason: cleanReason,
                },
            });
            await tx.otcMessage.create({
                data: {
                    tradeId,
                    senderId: 'SYSTEM',
                    senderName: 'Avora Security Escrow',
                    message: `DISPUTE OPENED on ${trade.tradeCode}: "${cleanReason}". Escrow remains locked until Avora Compliance adjudicates.`,
                },
            });
            return next;
        });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: trade.tradeCode,
            userId,
            category: 'OTC',
            action: trade.tradeType === 'BUY_USDT' ? 'BUY' : 'SELL',
            asset: 'USDT',
            amount: new decimal_js_1.default(trade.cryptoAmount.toString()).toFixed(2),
            counterAsset: trade.fiatCurrency,
            counterAmount: new decimal_js_1.default(trade.fiatAmount.toString()).toFixed(2),
            status: 'PROCESSING',
            paymentStatus: 'DISPUTED',
            lifecycleStage: 'Dispute Opened — Compliance Review Required',
            paymentMethod: 'OTC_ESCROW',
            edgeCaseFlag: 'HIGH_RISK',
            summary: `OTC Dispute opened on ${trade.tradeCode}: "${cleanReason}"`,
            metadata: { tradeId: trade.id },
        })
            .catch(() => { });
        return updated;
    }
    /**
     * Cancel an uncompleted IN_PROGRESS trade and refund seller escrow
     */
    async cancelTrade(tradeId, userId, reason) {
        const trade = await prisma_1.prisma.otcTrade.findUnique({ where: { id: tradeId } });
        if (!trade)
            throw new Error('Trade not found');
        if (trade.customerId !== userId && trade.operatorId !== userId) {
            throw new Error('Unauthorized');
        }
        if (trade.status !== 'IN_PROGRESS') {
            throw new Error(`Only IN_PROGRESS trades can be cancelled (current status: ${trade.status}).`);
        }
        const sellerUserId = trade.tradeType === 'SELL_USDT' ? trade.customerId : trade.operatorId;
        const cryptoAmountDec = new decimal_js_1.default(trade.cryptoAmount.toString());
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(sellerUserId);
        const cancelled = await prisma_1.prisma.$transaction(async (tx) => {
            const sellerRow = await ledger_service_1.ledgerService.lockWalletBalance(tx, sellerWallet.id, 'USDT');
            const freshTrade = await tx.otcTrade.findUnique({ where: { id: tradeId } });
            if (!freshTrade || freshTrade.status !== 'IN_PROGRESS') {
                throw new Error(`Trade cannot be cancelled (status: ${freshTrade?.status || 'NOT_FOUND'}).`);
            }
            const sellerPending = new decimal_js_1.default(sellerRow.pendingSettlement?.toString() || '0');
            const sellerAvail = new decimal_js_1.default(sellerRow.availableBalance?.toString() || '0');
            const refundAmt = decimal_js_1.default.min(sellerPending, cryptoAmountDec);
            await tx.walletBalance.update({
                where: { id: sellerRow.id },
                data: {
                    pendingSettlement: sellerPending.minus(refundAmt).toFixed(8),
                    availableBalance: sellerAvail.plus(refundAmt).toFixed(8),
                },
            });
            if (refundAmt.greaterThan(0)) {
                await tx.transaction.updateMany({
                    where: { transactionCode: `OTCL-${trade.tradeCode}`, userId: sellerUserId },
                    data: { status: client_1.TransactionStatus.REVERSED },
                });
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCX-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                        userId: sellerUserId,
                        type: client_1.TransactionType.REVERSAL,
                        amount: refundAmt.toFixed(8),
                        currency: 'USDT',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: sellerAvail.toFixed(8),
                        balanceAfter: sellerAvail.plus(refundAmt).toFixed(8),
                        settlementReference: trade.tradeCode,
                        notes: `OTC trade ${trade.tradeCode} cancelled — +${refundAmt.toFixed(2)} USDT unlocked back to available balance`,
                    },
                });
                await ledger_service_1.ledgerService.recordJournal(tx, {
                    idempotencyKey: `OTC-CANCEL-${trade.tradeCode}`,
                    referenceType: client_1.JournalReferenceType.REVERSAL,
                    referenceId: trade.tradeCode,
                    notes: `OTC trade ${trade.tradeCode} cancelled — escrow returned to seller`,
                    createdBy: userId,
                    entries: [
                        {
                            accountId: 'PENDING_SETTLEMENT_TRANSIT_USDT',
                            userId: sellerUserId,
                            direction: 'DEBIT',
                            amount: refundAmt.toFixed(8),
                            currency: 'USDT',
                        },
                        {
                            accountId: 'USER_AVAILABLE_USDT',
                            userId: sellerUserId,
                            direction: 'CREDIT',
                            amount: refundAmt.toFixed(8),
                            currency: 'USDT',
                        },
                    ],
                });
            }
            await tx.otcDesk.update({
                where: { id: trade.deskId },
                data: {
                    totalTrades: { increment: 1 },
                    cancelledTrades: { increment: 1 },
                },
            });
            const next = await tx.otcTrade.update({
                where: { id: tradeId },
                data: {
                    status: 'CANCELLED',
                    escrowLocked: false,
                    disputeReason: reason?.trim() ? `Cancelled: ${reason.trim()}` : 'Cancelled by participant',
                },
            });
            await tx.otcMessage.create({
                data: {
                    tradeId,
                    senderId: 'SYSTEM',
                    senderName: 'Avora Security Escrow',
                    message: `Trade ${trade.tradeCode} cancelled. ${refundAmt.toFixed(2)} USDT unlocked back to seller's available balance.`,
                },
            });
            return next;
        }, { timeout: 30000, maxWait: 10000 });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: trade.tradeCode,
            userId,
            category: 'OTC',
            action: trade.tradeType === 'BUY_USDT' ? 'BUY' : 'SELL',
            asset: 'USDT',
            amount: cryptoAmountDec.toFixed(2),
            counterAsset: trade.fiatCurrency,
            counterAmount: new decimal_js_1.default(trade.fiatAmount.toString()).toFixed(2),
            status: 'CANCELLED',
            paymentStatus: 'CANCELLED',
            lifecycleStage: 'Cancelled — Escrow Refunded to Seller',
            balanceDelta: `+${cryptoAmountDec.toFixed(2)} USDT (Unlocked)`,
            paymentMethod: 'OTC_ESCROW',
            edgeCaseFlag: 'CANCELLED',
            summary: `OTC Trade ${trade.tradeCode} cancelled (${reason?.trim() || 'by participant'}). Escrow unlocked back to seller.`,
            metadata: { tradeId: trade.id },
        })
            .catch(() => { });
        return cancelled;
    }
    /**
     * List authenticated user's OTC trades (as customer or desk operator)
     */
    async getMyTrades(userId) {
        const trades = await prisma_1.prisma.otcTrade.findMany({
            where: {
                OR: [{ customerId: userId }, { operatorId: userId }],
            },
            include: {
                desk: true,
                customer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                operator: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                messages: { orderBy: { createdAt: 'asc' } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 30,
        });
        const rank = (s) => (s === 'DISPUTED' ? 0 : s === 'IN_PROGRESS' ? 1 : 2);
        const lastActivityMs = (t) => {
            const msgs = Array.isArray(t.messages) ? t.messages : [];
            const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : null;
            return Math.max(lastMsg ? new Date(lastMsg.createdAt).getTime() : 0, new Date(t.updatedAt || t.createdAt).getTime());
        };
        const sorted = [...trades].sort((a, b) => {
            const ra = rank(a.status);
            const rb = rank(b.status);
            if (ra !== rb)
                return ra - rb;
            return lastActivityMs(b) - lastActivityMs(a);
        });
        return sorted.map((t) => ({
            ...t,
            desk: t.desk ? this.formatDesk(t.desk, false, true) : null,
        }));
    }
    /**
     * Post a trade chat message
     */
    async postMessage(tradeId, senderId, messageText) {
        const trade = await prisma_1.prisma.otcTrade.findUnique({ where: { id: tradeId } });
        if (!trade)
            throw new Error('Trade not found');
        if (trade.customerId !== senderId && trade.operatorId !== senderId) {
            const senderUser = await prisma_1.prisma.user.findUnique({ where: { id: senderId } });
            if (senderUser?.role !== 'ADMIN') {
                throw new Error('Unauthorized');
            }
        }
        const sender = await prisma_1.prisma.user.findUnique({
            where: { id: senderId },
            select: { id: true, role: true, firstName: true, lastName: true, displayName: true },
        });
        const senderName = sender?.role === 'ADMIN'
            ? 'Avora Compliance Officer'
            : sender?.displayName
                ? `${`${sender.firstName || ''} ${sender.lastName || ''}`.trim() || 'Trader'} (@${sender.displayName})`
                : `${sender?.firstName || ''} ${sender?.lastName || ''}`.trim() || 'User';
        const cleanMsg = messageText.trim();
        const createdMsg = await prisma_1.prisma.otcMessage.create({
            data: {
                tradeId,
                senderId,
                senderName,
                message: cleanMsg,
            },
        });
        await prisma_1.prisma.otcTrade
            .update({
            where: { id: tradeId },
            data: { updatedAt: new Date() },
        })
            .catch(() => { });
        // Notify counterparty / participants in real-time Notification Bell
        const recipientIds = [];
        if (sender?.role === 'ADMIN') {
            if (trade.customerId !== senderId)
                recipientIds.push(trade.customerId);
            if (trade.operatorId !== senderId && trade.operatorId !== trade.customerId) {
                recipientIds.push(trade.operatorId);
            }
        }
        else if (senderId === trade.customerId) {
            recipientIds.push(trade.operatorId);
        }
        else if (senderId === trade.operatorId) {
            recipientIds.push(trade.customerId);
        }
        await Promise.all(recipientIds.map((uid) => prisma_1.prisma.userNotification
            .create({
            data: {
                userId: uid,
                category: 'OTC',
                type: 'OTC_NEW_MESSAGE',
                severity: 'INFO',
                title: `New OTC Message on ${trade.tradeCode}`,
                message: `${senderName}: "${cleanMsg.slice(0, 140)}"`,
                referenceCode: trade.tradeCode,
                status: trade.status,
                actionUrl: `/exchange?tradeId=${trade.id}`,
                actionLabel: 'Open OTC Chat',
            },
        })
            .catch(() => { })));
        // Email all trade participants (OTC operator & customer) on incoming chat message
        if (recipientIds.length > 0) {
            const recipients = await prisma_1.prisma.user
                .findMany({
                where: { id: { in: recipientIds } },
                select: { id: true, email: true, firstName: true },
            })
                .catch(() => []);
            for (const r of recipients) {
                if (!r?.email)
                    continue;
                notification_provider_1.notificationService
                    .sendEmail({
                    to: r.email,
                    subject: `New OTC Chat Message (${trade.tradeCode})`,
                    html: `
              <div style="font-family: sans-serif; padding: 20px; color: #1e293b; max-width: 600px;">
                <h2 style="color: #059669;">New OTC Escrow Message — ${trade.tradeCode}</h2>
                <p>Hello ${r.firstName || 'Trader'},</p>
                <p><strong>${senderName}</strong> sent a new message in OTC trade <strong>${trade.tradeCode}</strong>:</p>
                <blockquote style="background: #f1f5f9; padding: 12px 16px; border-left: 4px solid #059669; margin: 12px 0;">
                  ${cleanMsg}
                </blockquote>
                <p>Visit your <strong>OTC Exchange</strong> portal (<code>/exchange</code>) or click your Notification Bell to reply live.</p>
              </div>
            `,
                })
                    .catch(() => { });
            }
        }
        // If customer messaged an official @avorabank.com house desk (e.g. Colombo Central OTC Desk), also alert Admin
        if (senderId === trade.customerId) {
            const opUser = await prisma_1.prisma.user
                .findUnique({ where: { id: trade.operatorId }, select: { email: true } })
                .catch(() => null);
            if (opUser?.email?.toLowerCase().endsWith('@avorabank.com')) {
                notification_provider_1.notificationService
                    .sendAdminAlert(`OTC Desk Message [${trade.tradeCode}]`, `Customer ${senderName} sent a message to institutional desk on ${trade.tradeCode}:\n"${cleanMsg}"\n\nReply in Admin → OTC Desks & Trades → OTC Escrow Trades.`)
                    .catch(() => { });
            }
        }
        return createdMsg;
    }
    /**
     * Get Trade details with chat history
     */
    async getTrade(tradeId, userId) {
        const trade = await prisma_1.prisma.otcTrade.findUnique({
            where: { id: tradeId },
            include: {
                desk: { include: { user: { select: { id: true, email: true, firstName: true, lastName: true, displayName: true, isAvailable: true, availabilityUpdatedAt: true } } } },
                customer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, phone: true, isAvailable: true } },
                operator: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, phone: true, isAvailable: true } },
                messages: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!trade)
            throw new Error('Trade not found');
        if (trade.customerId !== userId && trade.operatorId !== userId) {
            const user = await prisma_1.prisma.user.findUnique({ where: { id: userId } });
            if (user?.role !== 'ADMIN' && user?.role !== 'STAFF')
                throw new Error('Unauthorized');
        }
        return {
            ...trade,
            desk: trade.desk ? this.formatDesk(trade.desk, false, true) : null,
        };
    }
    /**
     * Get operator's own desk details
     */
    async getMyDesk(userId) {
        const desk = await prisma_1.prisma.otcDesk.findUnique({
            where: { userId },
            include: {
                user: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        displayName: true,
                        email: true,
                        kycStatus: true,
                        isAvailable: true,
                        availabilityUpdatedAt: true,
                    },
                },
                trades: {
                    orderBy: { createdAt: 'desc' },
                    take: 15,
                },
            },
        });
        if (!desk)
            return null;
        await this.ensureOtcSchema();
        const [allDeskTrades, counterRows] = await Promise.all([
            prisma_1.prisma.otcTrade.findMany({
                where: { deskId: desk.id },
                select: {
                    status: true,
                    cryptoAmount: true,
                    operatorFee: true,
                    platformFee: true,
                },
            }),
            prisma_1.prisma.$queryRaw `
        SELECT direction, settlementMode, cryptoAmount, operatorFee, platformFee, linkedTradeId, escrowStatus, commissionCollected, status, blockchainStatus
        FROM diw_otc_counter_orders
        WHERE deskId = ${desk.id}
      `.catch(() => []),
        ]);
        const completedDeskTrades = allDeskTrades.filter((t) => t.status === 'COMPLETED');
        const activeDeskTrades = allDeskTrades.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'PAID' || t.status === 'DISPUTED');
        const sumFieldDec = (rows, key) => rows.reduce((sum, r) => sum.plus(new decimal_js_1.default(r[key]?.toString() || '0')), new decimal_js_1.default(0));
        const activeCounterStatuses = new Set([
            'AWAITING_CUSTOMER',
            'AWAITING_ONCHAIN_USDT',
            'AWAITING_ONCHAIN_DEPOSIT',
            'USDT_ESCROWED',
            'FIAT_PAID_AWAITING_RELEASE',
            'USDT_CONFIRMED',
        ]);
        let onChainUsdtReceived = new decimal_js_1.default(0);
        let counterCompletedVolume = new decimal_js_1.default(0);
        let counterPendingVolume = new decimal_js_1.default(0);
        let completedCounterOrders = 0;
        let activeCounterOrders = 0;
        let fiatPendingCount = 0;
        // Also fold standalone on-chain escrow Counter Order commissions (where linkedTradeId IS NULL) into commissionStats
        let standaloneEarnedOpFee = new decimal_js_1.default(0);
        let standalonePendingOpFee = new decimal_js_1.default(0);
        let standaloneEarnedPlatFee = new decimal_js_1.default(0);
        let standalonePendingPlatFee = new decimal_js_1.default(0);
        let standaloneCompletedVol = new decimal_js_1.default(0);
        let standalonePendingVol = new decimal_js_1.default(0);
        for (const c of counterRows) {
            const amt = new decimal_js_1.default(c.cryptoAmount?.toString() || '0');
            const opFee = new decimal_js_1.default(c.operatorFee?.toString() || '0');
            const platFee = new decimal_js_1.default(c.platformFee?.toString() || '0');
            if (c.status === 'COMPLETED') {
                completedCounterOrders++;
                counterCompletedVolume = counterCompletedVolume.plus(amt);
            }
            if (activeCounterStatuses.has(c.status)) {
                activeCounterOrders++;
                counterPendingVolume = counterPendingVolume.plus(amt);
            }
            if (c.status === 'USDT_ESCROWED' || c.status === 'USDT_CONFIRMED') {
                fiatPendingCount++;
            }
            if (c.direction === 'DESK_BUYS_USDT' &&
                (c.blockchainStatus === 'CONFIRMED' || c.status === 'USDT_ESCROWED' || c.status === 'FIAT_PAID_AWAITING_RELEASE' || c.status === 'COMPLETED')) {
                onChainUsdtReceived = onChainUsdtReceived.plus(amt);
            }
            if (!c.linkedTradeId) {
                if (c.status === 'COMPLETED' && Boolean(c.commissionCollected)) {
                    standaloneEarnedOpFee = standaloneEarnedOpFee.plus(opFee);
                    standaloneEarnedPlatFee = standaloneEarnedPlatFee.plus(platFee);
                    standaloneCompletedVol = standaloneCompletedVol.plus(amt);
                }
                else if (c.escrowStatus === 'ESCROWED' || c.status === 'USDT_ESCROWED' || c.status === 'FIAT_PAID_AWAITING_RELEASE') {
                    standalonePendingOpFee = standalonePendingOpFee.plus(opFee);
                    standalonePendingPlatFee = standalonePendingPlatFee.plus(platFee);
                    standalonePendingVol = standalonePendingVol.plus(amt);
                }
            }
        }
        return {
            ...this.formatDesk(desk, true, true),
            trades: desk.trades,
            counterStats: {
                totalCounterOrders: counterRows.filter((c) => c.status !== 'CANCELLED' && c.status !== 'EXPIRED').length,
                completedCounterOrders,
                activeCounterOrders,
                fiatPendingCount,
                onChainUsdtReceived: onChainUsdtReceived.toFixed(2),
                completedVolumeUsdt: counterCompletedVolume.toFixed(2),
                pendingVolumeUsdt: counterPendingVolume.toFixed(2),
            },
            commissionStats: {
                earnedCommissionUsdt: sumFieldDec(completedDeskTrades, 'operatorFee').plus(standaloneEarnedOpFee).toFixed(2),
                pendingCommissionUsdt: sumFieldDec(activeDeskTrades, 'operatorFee').plus(standalonePendingOpFee).toFixed(2),
                platformFeeGeneratedUsdt: sumFieldDec(completedDeskTrades, 'platformFee').plus(standaloneEarnedPlatFee).toFixed(2),
                pendingPlatformFeeUsdt: sumFieldDec(activeDeskTrades, 'platformFee').plus(standalonePendingPlatFee).toFixed(2),
                completedVolumeUsdt: sumFieldDec(completedDeskTrades, 'cryptoAmount').plus(standaloneCompletedVol).toFixed(2),
                inProgressVolumeUsdt: sumFieldDec(activeDeskTrades, 'cryptoAmount').plus(standalonePendingVol).toFixed(2),
            },
        };
    }
    /**
     * Update operator's own desk settings (online toggle, custom rate margins, location & landmark)
     */
    async updateMyDesk(userId, data) {
        const desk = await prisma_1.prisma.otcDesk.findUnique({ where: { userId } });
        if (!desk)
            throw new Error('No active OTC desk found for this user.');
        if (desk.status === 'SUSPENDED' || desk.status === 'CLOSED') {
            throw new Error(`Your OTC Desk is currently ${desk.status} and cannot be edited.`);
        }
        if (desk.status !== 'ACTIVE' && data.isOnline === true) {
            throw Object.assign(new Error(`Your OTC Desk (${desk.deskCode}) is currently under Admin review and cannot go online until approved.`), { statusCode: 403 });
        }
        const updateData = {};
        // Strictly independent OTC Counter Open/Closed status — NEVER alters P2P user.isAvailable
        if (data.isOnline !== undefined) {
            updateData.isOnline = desk.status === 'ACTIVE' ? Boolean(data.isOnline) : false;
        }
        if (data.city !== undefined && String(data.city).trim().length >= 2) {
            updateData.city = String(data.city).trim().slice(0, 60);
        }
        if (data.country !== undefined && String(data.country).trim().length >= 2) {
            updateData.country = String(data.country).trim().slice(0, 60);
        }
        if (data.countryCode !== undefined && String(data.countryCode).trim().length >= 2) {
            updateData.countryCode = String(data.countryCode).trim().toUpperCase().slice(0, 10);
        }
        if (data.buyRateMarginPct !== undefined && Number.isFinite(Number(data.buyRateMarginPct))) {
            updateData.buyRateMarginPct = new decimal_js_1.default(data.buyRateMarginPct).toFixed(4);
        }
        if (data.sellRateMarginPct !== undefined && Number.isFinite(Number(data.sellRateMarginPct))) {
            updateData.sellRateMarginPct = new decimal_js_1.default(data.sellRateMarginPct).toFixed(4);
        }
        if (data.locationAddress !== undefined) {
            const cleanAddr = data.locationAddress.trim();
            if (cleanAddr.length < 5) {
                throw new Error('Office / settlement address must be at least 5 characters.');
            }
            updateData.locationAddress = cleanAddr.slice(0, 255);
        }
        if (data.otcLimits) {
            const sanitized = this.sanitizeOtcLimits(data.otcLimits);
            if (sanitized.minTransactionUsdt &&
                sanitized.maxTransactionUsdt &&
                sanitized.maxTransactionUsdt < sanitized.minTransactionUsdt) {
                throw new Error('OTC maximum transaction limit cannot be lower than the minimum transaction limit.');
            }
        }
        if (data.landmark !== undefined ||
            data.googleMapsUrl !== undefined ||
            data.latitude !== undefined ||
            data.longitude !== undefined ||
            data.customRates !== undefined ||
            data.fiatLiquidity !== undefined ||
            data.liquidityNote !== undefined ||
            data.otcLimits !== undefined) {
            if (data.googleMapsUrl && !/^https?:\/\//i.test(data.googleMapsUrl.trim())) {
                throw new Error('Google Maps link must be a valid https:// URL.');
            }
            updateData.adminNotes = this.encodeDeskLocationMeta({
                landmark: data.landmark,
                googleMapsUrl: data.googleMapsUrl,
                latitude: this.parseCoord(data.latitude),
                longitude: this.parseCoord(data.longitude),
                customRates: data.customRates,
                fiatLiquidity: data.fiatLiquidity,
                liquidityNote: data.liquidityNote,
                otcLimits: data.otcLimits,
            }, desk);
        }
        if (Array.isArray(data.settlementMethods)) {
            updateData.settlementMethods = JSON.stringify(data.settlementMethods.map((m) => String(m).trim()).filter(Boolean));
        }
        if (Array.isArray(data.supportedCurrencies)) {
            updateData.supportedCurrencies = JSON.stringify(data.supportedCurrencies.map((c) => String(c).trim().toUpperCase()).filter(Boolean));
        }
        const updated = await prisma_1.prisma.otcDesk.update({
            where: { id: desk.id },
            data: updateData,
            include: { user: true },
        });
        return this.formatDesk(updated, true);
    }
    // ============================================================================
    // ADMIN OTC OPERATIONS & ESCROW GOVERNANCE
    // ============================================================================
    /**
     * Admin: List all OTC Desks with KPIs, location metadata, and operator details
     */
    async getAllDesksAdmin(filters) {
        await this.ensureDefaultDesks();
        const where = {};
        if (filters?.status && filters.status !== 'ALL') {
            where.status = filters.status;
        }
        const [desks, allTrades] = await Promise.all([
            prisma_1.prisma.otcDesk.findMany({
                where,
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            firstName: true,
                            lastName: true,
                            displayName: true,
                            phone: true,
                            kycStatus: true,
                            isAvailable: true,
                            availabilityUpdatedAt: true,
                            credibilityLevel: true,
                            customCompletedOrders: true,
                            customRating: true,
                            customMemberSince: true,
                            credibilityNote: true,
                            createdAt: true,
                        },
                    },
                    _count: {
                        select: { trades: true, quotes: true },
                    },
                },
                orderBy: [{ createdAt: 'desc' }],
            }),
            prisma_1.prisma.otcTrade.findMany({
                select: {
                    id: true,
                    deskId: true,
                    status: true,
                    cryptoAmount: true,
                    platformFee: true,
                    operatorFee: true,
                },
            }),
        ]);
        const deskStatsMap = new Map();
        for (const tr of allTrades) {
            let cur = deskStatsMap.get(tr.deskId);
            if (!cur) {
                cur = {
                    completedVolumeUsdt: new decimal_js_1.default(0),
                    brokerCommissionEarnedUsdt: new decimal_js_1.default(0),
                    platformCommissionEarnedUsdt: new decimal_js_1.default(0),
                    pendingBrokerCommissionUsdt: new decimal_js_1.default(0),
                    pendingPlatformCommissionUsdt: new decimal_js_1.default(0),
                };
                deskStatsMap.set(tr.deskId, cur);
            }
            if (tr.status === 'COMPLETED') {
                cur.completedVolumeUsdt = cur.completedVolumeUsdt.plus(new decimal_js_1.default(tr.cryptoAmount.toString()));
                cur.brokerCommissionEarnedUsdt = cur.brokerCommissionEarnedUsdt.plus(new decimal_js_1.default(tr.operatorFee.toString()));
                cur.platformCommissionEarnedUsdt = cur.platformCommissionEarnedUsdt.plus(new decimal_js_1.default(tr.platformFee.toString()));
            }
            else if (tr.status === 'IN_PROGRESS' || tr.status === 'DISPUTED') {
                cur.pendingBrokerCommissionUsdt = cur.pendingBrokerCommissionUsdt.plus(new decimal_js_1.default(tr.operatorFee.toString()));
                cur.pendingPlatformCommissionUsdt = cur.pendingPlatformCommissionUsdt.plus(new decimal_js_1.default(tr.platformFee.toString()));
            }
        }
        let formatted = desks.map((d) => {
            const ds = deskStatsMap.get(d.id);
            return {
                ...this.formatDesk(d, true),
                completedVolumeUsdt: (ds?.completedVolumeUsdt || new decimal_js_1.default(0)).toFixed(2),
                brokerCommissionEarnedUsdt: (ds?.brokerCommissionEarnedUsdt || new decimal_js_1.default(0)).toFixed(2),
                platformCommissionEarnedUsdt: (ds?.platformCommissionEarnedUsdt || new decimal_js_1.default(0)).toFixed(2),
                pendingBrokerCommissionUsdt: (ds?.pendingBrokerCommissionUsdt || new decimal_js_1.default(0)).toFixed(2),
                pendingPlatformCommissionUsdt: (ds?.pendingPlatformCommissionUsdt || new decimal_js_1.default(0)).toFixed(2),
            };
        });
        if (filters?.search && filters.search.trim()) {
            const q = filters.search.trim().toLowerCase();
            formatted = formatted.filter((d) => `${d.deskCode} ${d.deskName} ${d.country} ${d.city} ${d.locationAddress || ''} ${d.landmark || ''} ${d.operatorName} ${d.operatorEmail || ''}`
                .toLowerCase()
                .includes(q));
        }
        const totalSecurityDepositsLocked = formatted
            .filter((d) => d.depositStatus === 'ACTIVE')
            .reduce((sum, d) => sum.plus(new decimal_js_1.default(d.securityDeposit)), new decimal_js_1.default(0));
        const completedTradesList = allTrades.filter((t) => t.status === 'COMPLETED');
        const activeTradesList = allTrades.filter((t) => t.status === 'IN_PROGRESS' || t.status === 'DISPUTED');
        const completedVolumeUsdt = completedTradesList.reduce((sum, t) => sum.plus(new decimal_js_1.default(t.cryptoAmount.toString())), new decimal_js_1.default(0));
        const platformRevenueUsdt = completedTradesList.reduce((sum, t) => sum.plus(new decimal_js_1.default(t.platformFee.toString())), new decimal_js_1.default(0));
        const brokerCommissionUsdt = completedTradesList.reduce((sum, t) => sum.plus(new decimal_js_1.default(t.operatorFee.toString())), new decimal_js_1.default(0));
        const pendingPlatformRevenueUsdt = activeTradesList.reduce((sum, t) => sum.plus(new decimal_js_1.default(t.platformFee.toString())), new decimal_js_1.default(0));
        const pendingBrokerCommissionUsdt = activeTradesList.reduce((sum, t) => sum.plus(new decimal_js_1.default(t.operatorFee.toString())), new decimal_js_1.default(0));
        const summary = {
            totalDesks: formatted.length,
            activeDesks: formatted.filter((d) => d.status === 'ACTIVE').length,
            underReviewDesks: formatted.filter((d) => d.status === 'UNDER_REVIEW').length,
            suspendedDesks: formatted.filter((d) => d.status === 'SUSPENDED').length,
            closedDesks: formatted.filter((d) => d.status === 'CLOSED').length,
            onlineDesks: formatted.filter((d) => d.isOnline && d.status === 'ACTIVE').length,
            totalSecurityDepositsLocked: totalSecurityDepositsLocked.toFixed(2),
            totalTrades: allTrades.length,
            activeTrades: allTrades.filter((t) => t.status === 'IN_PROGRESS').length,
            disputedTrades: allTrades.filter((t) => t.status === 'DISPUTED').length,
            completedTrades: completedTradesList.length,
            completedVolumeUsdt: completedVolumeUsdt.toFixed(2),
            platformRevenueUsdt: platformRevenueUsdt.toFixed(2),
            brokerCommissionUsdt: brokerCommissionUsdt.toFixed(2),
            pendingPlatformRevenueUsdt: pendingPlatformRevenueUsdt.toFixed(2),
            pendingBrokerCommissionUsdt: pendingBrokerCommissionUsdt.toFixed(2),
        };
        return { desks: formatted, summary };
    }
    /**
     * Admin: Update OTC Desk status, location/landmark, margins, or refund/forfeit security deposit
     */
    async updateDeskAdmin(adminId, deskId, data) {
        const desk = await prisma_1.prisma.otcDesk.findUnique({
            where: { id: deskId },
            include: { user: true },
        });
        if (!desk)
            throw new Error('OTC Desk not found.');
        if (data.googleMapsUrl && !/^https?:\/\//i.test(data.googleMapsUrl.trim())) {
            throw new Error('Google Maps URL must begin with https:// or http://');
        }
        const meta = this.parseDeskLocationMeta(desk);
        const refundCurrency = meta.depositCurrency;
        const updatedDesk = await prisma_1.prisma.$transaction(async (tx) => {
            const freshDesk = await tx.otcDesk.findUnique({
                where: { id: deskId },
                include: { user: true },
            });
            if (!freshDesk)
                throw new Error('OTC Desk not found.');
            const updateData = {};
            if (data.status && ['ACTIVE', 'UNDER_REVIEW', 'SUSPENDED', 'CLOSED'].includes(data.status)) {
                updateData.status = data.status;
                if (data.status === 'SUSPENDED' || data.status === 'CLOSED' || data.status === 'UNDER_REVIEW') {
                    updateData.isOnline = false;
                }
                else if (freshDesk.status === 'UNDER_REVIEW' && data.status === 'ACTIVE') {
                    updateData.isOnline = data.isOnline ?? true;
                }
            }
            if (data.isOnline !== undefined) {
                const targetStatus = updateData.status || freshDesk.status;
                updateData.isOnline = targetStatus === 'ACTIVE' ? data.isOnline : false;
            }
            if (data.buyRateMarginPct !== undefined && Number.isFinite(Number(data.buyRateMarginPct))) {
                updateData.buyRateMarginPct = new decimal_js_1.default(data.buyRateMarginPct).toFixed(4);
            }
            if (data.sellRateMarginPct !== undefined && Number.isFinite(Number(data.sellRateMarginPct))) {
                updateData.sellRateMarginPct = new decimal_js_1.default(data.sellRateMarginPct).toFixed(4);
            }
            if (data.locationAddress !== undefined) {
                const cleanAddr = data.locationAddress.trim();
                if (cleanAddr.length < 5) {
                    throw new Error('Location address must be at least 5 characters.');
                }
                updateData.locationAddress = cleanAddr.slice(0, 255);
            }
            if (Array.isArray(data.supportedCurrencies) && data.supportedCurrencies.length > 0) {
                const cleanCurs = Array.from(new Set(data.supportedCurrencies.map((c) => String(c || '').trim().toUpperCase()).filter(Boolean)));
                if (cleanCurs.length > 0) {
                    updateData.supportedCurrencies = JSON.stringify(cleanCurs);
                }
            }
            if (Array.isArray(data.settlementMethods) && data.settlementMethods.length > 0) {
                const cleanMethods = Array.from(new Set(data.settlementMethods.map((m) => String(m || '').trim()).filter(Boolean)));
                if (cleanMethods.length > 0) {
                    updateData.settlementMethods = JSON.stringify(cleanMethods);
                }
            }
            if (data.landmark !== undefined ||
                data.googleMapsUrl !== undefined ||
                data.adminNotes !== undefined ||
                data.customRates !== undefined) {
                updateData.adminNotes = this.encodeDeskLocationMeta({
                    landmark: data.landmark,
                    googleMapsUrl: data.googleMapsUrl,
                    adminNotes: data.adminNotes,
                    customRates: data.customRates,
                }, freshDesk);
            }
            // Security deposit governance (auto-refund if closing/rejecting a pending application with active deposit)
            const effectiveDepositAction = data.depositAction ||
                (freshDesk.status === 'UNDER_REVIEW' && data.status === 'CLOSED' && freshDesk.depositStatus === 'ACTIVE'
                    ? 'REFUND'
                    : undefined);
            if (effectiveDepositAction === 'REFUND') {
                if (freshDesk.depositStatus !== 'ACTIVE') {
                    throw new Error(`Security deposit is already ${freshDesk.depositStatus}.`);
                }
                const openTrades = await tx.otcTrade.count({
                    where: {
                        deskId: freshDesk.id,
                        status: { in: ['IN_PROGRESS', 'PAID', 'DISPUTED'] },
                    },
                });
                if (openTrades > 0) {
                    throw new Error(`Cannot refund deposit while ${openTrades} trade(s) are IN_PROGRESS or DISPUTED.`);
                }
                const opWallet = await ledger_service_1.ledgerService.ensureWallet(freshDesk.userId);
                const targetBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, opWallet.id, refundCurrency);
                const depAmt = new decimal_js_1.default(freshDesk.securityDeposit.toString());
                const balBefore = new decimal_js_1.default(targetBal.availableBalance?.toString() || '0');
                const balAfter = balBefore.plus(depAmt);
                await tx.walletBalance.update({
                    where: { id: targetBal.id },
                    data: { availableBalance: balAfter.toFixed(8) },
                });
                await tx.user.update({
                    where: { id: freshDesk.userId },
                    data: { otcDepositLocked: 0 },
                });
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCR-${Date.now().toString().slice(-6)}`,
                        userId: freshDesk.userId,
                        type: client_1.TransactionType.OTC_DEPOSIT_REFUND,
                        amount: depAmt.toFixed(8),
                        currency: refundCurrency,
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: balBefore.toFixed(8),
                        balanceAfter: balAfter.toFixed(8),
                        createdBy: adminId,
                        settlementReference: freshDesk.deskCode,
                        notes: `Admin refunded $${depAmt.toFixed(2)} ${refundCurrency} security deposit and closed desk ${freshDesk.deskCode}`,
                    },
                });
                updateData.depositStatus = 'REFUNDED';
                updateData.status = 'CLOSED';
                updateData.isOnline = false;
            }
            else if (effectiveDepositAction === 'FORFEIT') {
                if (freshDesk.depositStatus !== 'ACTIVE') {
                    throw new Error(`Security deposit is already ${freshDesk.depositStatus}.`);
                }
                const depAmt = new decimal_js_1.default(freshDesk.securityDeposit.toString());
                await tx.user.update({
                    where: { id: freshDesk.userId },
                    data: { otcDepositLocked: 0 },
                });
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCF-${Date.now().toString().slice(-6)}`,
                        userId: freshDesk.userId,
                        type: client_1.TransactionType.ADJUSTMENT,
                        amount: depAmt.toFixed(8),
                        currency: refundCurrency,
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: '0.00000000',
                        balanceAfter: '0.00000000',
                        createdBy: adminId,
                        settlementReference: freshDesk.deskCode,
                        notes: `Admin forfeited $${depAmt.toFixed(2)} ${refundCurrency} OTC security deposit on ${freshDesk.deskCode}. Reason: ${data.adminNotes || 'Policy violation'}`,
                    },
                });
                updateData.depositStatus = 'FORFEITED';
                updateData.status = data.status === 'CLOSED' ? 'CLOSED' : 'SUSPENDED';
                updateData.isOnline = false;
            }
            const saved = await tx.otcDesk.update({
                where: { id: deskId },
                data: updateData,
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            firstName: true,
                            lastName: true,
                            displayName: true,
                            phone: true,
                            kycStatus: true,
                        },
                    },
                    _count: { select: { trades: true, quotes: true } },
                },
            });
            await tx.adminAuditLog.create({
                data: {
                    userId: adminId,
                    action: data.depositAction
                        ? `ADMIN_OTC_DEPOSIT_${data.depositAction}`
                        : 'ADMIN_UPDATE_OTC_DESK',
                    entity: 'OtcDesk',
                    entityId: deskId,
                    details: `Admin updated OTC desk ${saved.deskCode}: status=${saved.status}, depositStatus=${saved.depositStatus}, isOnline=${saved.isOnline}`,
                },
            });
            return saved;
        }, { timeout: 30000, maxWait: 10000 });
        // Notify OTC operator on approval / rejection / suspension transitions
        if (desk.status === 'UNDER_REVIEW' && updatedDesk.status === 'ACTIVE') {
            await prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: updatedDesk.userId,
                    category: 'OTC',
                    type: 'OTC_DESK_APPROVED',
                    severity: 'SUCCESS',
                    title: `OTC Desk Approved & Live (${updatedDesk.deskCode})`,
                    message: `Your OTC Desk "${updatedDesk.deskName}" has been approved by Admin Compliance and is now live on the marketplace.`,
                    referenceCode: updatedDesk.deskCode,
                    status: 'ACTIVE',
                    actionUrl: '/exchange',
                    actionLabel: 'Manage Desk',
                },
            })
                .catch(() => { });
            notification_provider_1.notificationService
                .sendEmail({
                to: updatedDesk.user.email,
                subject: `OTC Desk Approved & Live (${updatedDesk.deskCode})`,
                html: `<p>Congratulations! Your OTC Desk <strong>${updatedDesk.deskName}</strong> (${updatedDesk.deskCode}) has been approved by Admin Compliance and is now live.</p>`,
            })
                .catch(() => { });
        }
        else if (desk.status === 'UNDER_REVIEW' && updatedDesk.status === 'CLOSED') {
            const reasonText = data.adminNotes?.trim() || 'Application declined by Admin Compliance';
            await prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: updatedDesk.userId,
                    category: 'OTC',
                    type: 'OTC_DESK_REJECTED',
                    severity: 'WARNING',
                    title: `OTC Desk Application Declined (${updatedDesk.deskCode})`,
                    message: `${reasonText}. ${updatedDesk.depositStatus === 'REFUNDED' ? 'Your security deposit has been refunded to your wallet.' : ''}`.trim(),
                    referenceCode: updatedDesk.deskCode,
                    status: 'CLOSED',
                    actionUrl: '/exchange',
                    actionLabel: 'View OTC Desks',
                },
            })
                .catch(() => { });
            notification_provider_1.notificationService
                .sendEmail({
                to: updatedDesk.user.email,
                subject: `OTC Desk Application Declined (${updatedDesk.deskCode})`,
                html: `<p>Your OTC Desk application <strong>${updatedDesk.deskName}</strong> (${updatedDesk.deskCode}) was declined. Reason: ${reasonText}. ${updatedDesk.depositStatus === 'REFUNDED' ? 'Your security deposit has been refunded.' : ''}</p>`,
            })
                .catch(() => { });
        }
        return this.formatDesk(updatedDesk, true);
    }
    /**
     * Admin: Assign or Activate OTC Desk directly by User Email
     */
    async adminAssignDesk(adminUserId, payload) {
        await this.ensureOtcSchema();
        if (!payload.email || !payload.email.trim()) {
            throw new Error('User email is required.');
        }
        const cleanEmail = payload.email.trim().toLowerCase();
        const user = await prisma_1.prisma.user.findFirst({
            where: { email: cleanEmail },
        });
        if (!user) {
            throw new Error(`No registered user found with email "${payload.email}". Please verify the email address.`);
        }
        if (!payload.deskName || !payload.deskName.trim()) {
            throw new Error('Desk Name is required.');
        }
        if (!payload.city || !payload.city.trim()) {
            throw new Error('City is required.');
        }
        if (!payload.country || !payload.country.trim()) {
            throw new Error('Country is required.');
        }
        const cleanDeskName = payload.deskName.trim();
        const cleanCity = payload.city.trim();
        const cleanCountry = payload.country.trim();
        const cleanCountryCode = (payload.countryCode || cleanCountry.slice(0, 2)).toUpperCase().slice(0, 5);
        const cleanAddress = (payload.locationAddress || `${cleanCity}, ${cleanCountry}`).trim();
        const cleanLandmark = payload.landmark?.trim() || 'Central Financial District';
        const waiveDeposit = Boolean(payload.waiveDeposit);
        const depositAmt = waiveDeposit ? new decimal_js_1.default(0) : new decimal_js_1.default(500);
        const existingDesk = await prisma_1.prisma.otcDesk.findFirst({
            where: { userId: user.id },
            orderBy: { createdAt: 'desc' },
        });
        const currencies = Array.isArray(payload.supportedCurrencies) && payload.supportedCurrencies.length > 0
            ? payload.supportedCurrencies
            : ['USDT', 'USD', 'EUR', 'INR', 'LKR', 'AED'];
        const methods = Array.isArray(payload.settlementMethods) && payload.settlementMethods.length > 0
            ? payload.settlementMethods
            : ['Bank Transfer', 'Cash Counter', 'Instant Wire'];
        const deskCode = existingDesk?.deskCode || `DSK-${Math.floor(10000 + Math.random() * 90000)}`;
        const encodedMeta = this.encodeDeskLocationMeta({
            landmark: cleanLandmark,
            googleMapsUrl: payload.googleMapsUrl || undefined,
            depositCurrency: 'USD',
        }, existingDesk);
        const deskPayload = {
            deskCode,
            deskName: cleanDeskName,
            country: cleanCountry,
            countryCode: cleanCountryCode,
            city: cleanCity,
            locationAddress: cleanAddress.slice(0, 255),
            adminNotes: encodedMeta,
            supportedCurrencies: JSON.stringify(currencies),
            settlementMethods: JSON.stringify(methods),
            securityDeposit: depositAmt.toFixed(8),
            depositStatus: 'ACTIVE',
            isOnline: true,
            buyRateMarginPct: new decimal_js_1.default(payload.buyRateMarginPct ?? 1.0).toFixed(4),
            sellRateMarginPct: new decimal_js_1.default(payload.sellRateMarginPct ?? 1.0).toFixed(4),
            status: 'ACTIVE',
        };
        let resultDesk;
        if (existingDesk) {
            resultDesk = await prisma_1.prisma.otcDesk.update({
                where: { id: existingDesk.id },
                data: deskPayload,
                include: { user: true },
            });
        }
        else {
            resultDesk = await prisma_1.prisma.otcDesk.create({
                data: {
                    ...deskPayload,
                    userId: user.id,
                },
                include: { user: true },
            });
        }
        // Ensure user has KYC approved and isAvailable
        await prisma_1.prisma.user.update({
            where: { id: user.id },
            data: {
                isAvailable: true,
                availabilityUpdatedAt: new Date(),
                ...(user.kycStatus !== 'APPROVED' ? { kycStatus: 'APPROVED' } : {}),
            },
        });
        // Notify user of active OTC Desk
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId: user.id,
                category: 'OTC',
                type: 'OTC_APPLICATION_APPROVED',
                severity: 'SUCCESS',
                title: `OTC Desk Activated: ${cleanDeskName}`,
                message: `Congratulations! Your Avora OTC Desk "${cleanDeskName}" in ${cleanCity}, ${cleanCountry} has been certified and activated directly by Admin Compliance${waiveDeposit ? ' (Deposit Waived)' : ' ($500 Security Deposit Recorded)'}. You are now live on the global OTC Desk directory.`,
                referenceCode: deskCode,
                status: 'ACTIVE',
                actionUrl: '/otc?tab=desks',
                actionLabel: 'Manage OTC Desk',
            },
        })
            .catch(() => { });
        // Audit log
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'ADMIN_ASSIGN_OTC_DESK',
                entity: 'OtcDesk',
                entityId: resultDesk.id,
                details: JSON.stringify({
                    email: user.email,
                    userId: user.id,
                    deskId: resultDesk.id,
                    deskName: cleanDeskName,
                    city: cleanCity,
                    country: cleanCountry,
                    waiveDeposit,
                    note: payload.note,
                }),
            },
        })
            .catch(() => { });
        return {
            success: true,
            message: `OTC Desk "${cleanDeskName}" activated successfully for ${user.email}.`,
            desk: this.formatDesk(resultDesk, true),
        };
    }
    /**
     * Admin: List all OTC Trades across all desks with chat transcripts
     */
    async getAllTradesAdmin(filters) {
        const where = {};
        if (filters?.status && filters.status !== 'ALL') {
            where.status = filters.status;
        }
        const trades = await prisma_1.prisma.otcTrade.findMany({
            where,
            include: {
                desk: true,
                customer: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } },
                operator: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } },
                messages: { orderBy: { createdAt: 'asc' } },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
        });
        let formatted = trades.map((t) => ({
            ...t,
            desk: t.desk ? this.formatDesk(t.desk, false) : null,
        }));
        if (filters?.search && filters.search.trim()) {
            const q = filters.search.trim().toLowerCase();
            formatted = formatted.filter((t) => `${t.tradeCode} ${t.fiatCurrency} ${t.desk?.deskName || ''} ${t.desk?.city || ''} ${t.customer?.email || ''} ${t.operator?.email || ''}`
                .toLowerCase()
                .includes(q));
        }
        return formatted;
    }
    /**
     * Admin: Resolve or Force-Settle an IN_PROGRESS or DISPUTED OTC Escrow Trade
     */
    async resolveTradeAdmin(adminId, tradeId, resolution, reason) {
        if (!['RELEASE_TO_BUYER', 'REFUND_TO_SELLER'].includes(resolution)) {
            throw new Error('Resolution must be RELEASE_TO_BUYER or REFUND_TO_SELLER');
        }
        const cleanReason = (reason || '').trim();
        if (cleanReason.length < 3) {
            throw new Error('Please provide a clear compliance ruling note.');
        }
        const trade = await prisma_1.prisma.otcTrade.findUnique({
            where: { id: tradeId },
            include: { desk: true, customer: true, operator: true },
        });
        if (!trade)
            throw new Error('OTC Trade not found');
        if (!['IN_PROGRESS', 'PAID', 'DISPUTED'].includes(trade.status)) {
            throw new Error(`Trade ${trade.tradeCode} is already ${trade.status} and cannot be resolved again.`);
        }
        const sellerUserId = trade.tradeType === 'SELL_USDT' ? trade.customerId : trade.operatorId;
        const buyerUserId = trade.tradeType === 'SELL_USDT' ? trade.operatorId : trade.customerId;
        const cryptoAmountDec = new decimal_js_1.default(new decimal_js_1.default(trade.cryptoAmount.toString()).toFixed(8));
        const operatorFeeDec = decimal_js_1.default.min(cryptoAmountDec, new decimal_js_1.default(new decimal_js_1.default(trade.operatorFee.toString()).toFixed(8)));
        const platformFeeDec = decimal_js_1.default.min(decimal_js_1.default.max(0, cryptoAmountDec.minus(operatorFeeDec)), new decimal_js_1.default(new decimal_js_1.default(trade.platformFee.toString()).toFixed(8)));
        const totalFeeDec = operatorFeeDec.plus(platformFeeDec);
        const buyerNetCrypto = decimal_js_1.default.max(new decimal_js_1.default(0), cryptoAmountDec.minus(totalFeeDec));
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(sellerUserId);
        const buyerWallet = await ledger_service_1.ledgerService.ensureWallet(buyerUserId);
        const operatorWallet = await ledger_service_1.ledgerService.ensureWallet(trade.operatorId);
        const distinctWalletIds = Array.from(new Set([sellerWallet.id, buyerWallet.id, operatorWallet.id])).sort();
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const lockedRows = {};
            for (const wid of distinctWalletIds) {
                lockedRows[wid] = await ledger_service_1.ledgerService.lockWalletBalance(tx, wid, 'USDT');
            }
            const freshTrade = await tx.otcTrade.findUnique({ where: { id: tradeId } });
            if (!freshTrade || !['IN_PROGRESS', 'PAID', 'DISPUTED'].includes(freshTrade.status)) {
                throw new Error(`Trade ${trade.tradeCode} was already finalized (${freshTrade?.status || 'NOT_FOUND'}).`);
            }
            const sellerRow = lockedRows[sellerWallet.id];
            const sellerPending = new decimal_js_1.default(sellerRow.pendingSettlement?.toString() || '0');
            if (sellerPending.lessThan(cryptoAmountDec)) {
                throw new Error(`Insufficient escrowed USDT in seller pendingSettlement (${sellerPending.toFixed(2)} USDT vs ${cryptoAmountDec.toFixed(2)} required).`);
            }
            if (resolution === 'RELEASE_TO_BUYER') {
                await tx.walletBalance.update({
                    where: { id: sellerRow.id },
                    data: { pendingSettlement: sellerPending.minus(cryptoAmountDec).toFixed(8) },
                });
                const buyerRow = lockedRows[buyerWallet.id];
                const buyerAvailBefore = new decimal_js_1.default(buyerRow.availableBalance?.toString() || '0');
                const buyerAvailAfter = buyerAvailBefore.plus(buyerNetCrypto);
                await tx.walletBalance.update({
                    where: { id: buyerRow.id },
                    data: { availableBalance: buyerAvailAfter.toFixed(8) },
                });
                const opRow = lockedRows[operatorWallet.id];
                const opAvailBefore = operatorWallet.id === buyerWallet.id
                    ? buyerAvailAfter
                    : new decimal_js_1.default(opRow.availableBalance?.toString() || '0');
                const opAvailAfter = opAvailBefore.plus(operatorFeeDec);
                await tx.walletBalance.update({
                    where: { id: opRow.id },
                    data: { availableBalance: opAvailAfter.toFixed(8) },
                });
                await tx.otcDesk.update({
                    where: { id: trade.deskId },
                    data: {
                        totalTrades: { increment: 1 },
                        completedTrades: { increment: 1 },
                    },
                });
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCAR-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                        userId: buyerUserId,
                        type: client_1.TransactionType.OTC_TRADE,
                        amount: buyerNetCrypto.toFixed(8),
                        currency: 'USDT',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: buyerAvailBefore.toFixed(8),
                        balanceAfter: buyerAvailAfter.toFixed(8),
                        createdBy: adminId,
                        settlementReference: trade.tradeCode,
                        notes: `Admin compliance ruling (RELEASE_TO_BUYER) on ${trade.tradeCode}: ${buyerNetCrypto.toFixed(2)} USDT released. Reason: ${cleanReason}`,
                    },
                });
                if (operatorFeeDec.greaterThan(0)) {
                    const adminOpPctStr = cryptoAmountDec.greaterThan(0)
                        ? operatorFeeDec.div(cryptoAmountDec).times(100).toFixed(2)
                        : '1.50';
                    await tx.transaction.create({
                        data: {
                            transactionCode: `OTCAF-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                            userId: trade.operatorId,
                            type: client_1.TransactionType.OTC_TRADE,
                            amount: operatorFeeDec.toFixed(8),
                            currency: 'USDT',
                            status: client_1.TransactionStatus.COMPLETED,
                            balanceBefore: opAvailBefore.toFixed(8),
                            balanceAfter: opAvailAfter.toFixed(8),
                            createdBy: adminId,
                            settlementReference: trade.tradeCode,
                            notes: `Admin ruling operator ${adminOpPctStr}% commission on ${trade.tradeCode}`,
                        },
                    });
                }
                const adminPlatPctStr = cryptoAmountDec.greaterThan(0)
                    ? platformFeeDec.div(cryptoAmountDec).times(100).toFixed(2)
                    : '0.50';
                const adminSettleEntries = [
                    {
                        accountId: 'PENDING_SETTLEMENT_TRANSIT_USDT',
                        userId: sellerUserId,
                        direction: 'DEBIT',
                        amount: cryptoAmountDec.toFixed(8),
                        currency: 'USDT',
                    },
                ];
                if (buyerNetCrypto.greaterThan(0)) {
                    adminSettleEntries.push({
                        accountId: 'USER_AVAILABLE_USDT',
                        userId: buyerUserId,
                        direction: 'CREDIT',
                        amount: buyerNetCrypto.toFixed(8),
                        currency: 'USDT',
                    });
                }
                if (operatorFeeDec.greaterThan(0)) {
                    adminSettleEntries.push({
                        accountId: 'USER_AVAILABLE_USDT',
                        userId: trade.operatorId,
                        direction: 'CREDIT',
                        amount: operatorFeeDec.toFixed(8),
                        currency: 'USDT',
                    });
                }
                if (platformFeeDec.greaterThan(0)) {
                    adminSettleEntries.push({
                        accountId: 'PLATFORM_FEE_REVENUE_USDT',
                        direction: 'CREDIT',
                        amount: platformFeeDec.toFixed(8),
                        currency: 'USDT',
                    });
                }
                await ledger_service_1.ledgerService.recordJournal(tx, {
                    idempotencyKey: `OTC-DISP-SETTLE-${trade.tradeCode}`,
                    referenceType: client_1.JournalReferenceType.OTC_TRADE_SETTLEMENT,
                    referenceId: trade.tradeCode,
                    notes: `Admin dispute settlement (${trade.tradeCode}): ${buyerNetCrypto.toFixed(2)} buyer, ${operatorFeeDec.toFixed(2)} operator, ${platformFeeDec.toFixed(2)} platform`,
                    createdBy: adminId,
                    entries: adminSettleEntries,
                });
                if (platformFeeDec.greaterThan(0)) {
                    await tx.transaction.create({
                        data: {
                            transactionCode: `OTCAP-${trade.tradeCode}-${Date.now().toString().slice(-4)}`,
                            userId: buyerUserId,
                            type: client_1.TransactionType.FEE,
                            amount: platformFeeDec.toFixed(8),
                            currency: 'USDT',
                            status: client_1.TransactionStatus.COMPLETED,
                            balanceBefore: buyerAvailAfter.toFixed(8),
                            balanceAfter: buyerAvailAfter.toFixed(8),
                            createdBy: adminId,
                            settlementReference: trade.tradeCode,
                            notes: `Admin ruling OTC Platform ${adminPlatPctStr}% fee on ${trade.tradeCode}`,
                        },
                    });
                }
                const updatedTrade = await tx.otcTrade.update({
                    where: { id: tradeId },
                    data: {
                        status: 'COMPLETED',
                        escrowLocked: false,
                        disputeReason: `[Admin RELEASE_TO_BUYER]: ${cleanReason}`,
                        completedAt: new Date(),
                    },
                });
                await tx.otcMessage.create({
                    data: {
                        tradeId,
                        senderId: 'SYSTEM',
                        senderName: 'Avora Security Escrow',
                        message: `[Compliance Ruling] RELEASE_TO_BUYER — ${buyerNetCrypto.toFixed(2)} USDT released from escrow to buyer. Reason: ${cleanReason}`,
                    },
                });
                await tx.adminAuditLog.create({
                    data: {
                        userId: adminId,
                        action: 'RESOLVE_OTC_TRADE',
                        entity: 'OtcTrade',
                        entityId: tradeId,
                        details: `Admin resolved OTC trade ${trade.tradeCode} via RELEASE_TO_BUYER. Reason: ${cleanReason}`,
                    },
                });
                return updatedTrade;
            }
            else {
                const sellerAvailBefore = new decimal_js_1.default(sellerRow.availableBalance?.toString() || '0');
                const sellerAvailAfter = sellerAvailBefore.plus(cryptoAmountDec);
                await tx.walletBalance.update({
                    where: { id: sellerRow.id },
                    data: {
                        pendingSettlement: sellerPending.minus(cryptoAmountDec).toFixed(8),
                        availableBalance: sellerAvailAfter.toFixed(8),
                    },
                });
                await ledger_service_1.ledgerService.recordJournal(tx, {
                    idempotencyKey: `OTC-DISP-REFUND-${trade.tradeCode}`,
                    referenceType: client_1.JournalReferenceType.REVERSAL,
                    referenceId: trade.tradeCode,
                    notes: `Admin dispute refund to seller on ${trade.tradeCode}`,
                    createdBy: adminId,
                    entries: [
                        {
                            accountId: 'PENDING_SETTLEMENT_TRANSIT_USDT',
                            userId: sellerUserId,
                            direction: 'DEBIT',
                            amount: cryptoAmountDec.toFixed(8),
                            currency: 'USDT',
                        },
                        {
                            accountId: 'USER_AVAILABLE_USDT',
                            userId: sellerUserId,
                            direction: 'CREDIT',
                            amount: cryptoAmountDec.toFixed(8),
                            currency: 'USDT',
                        },
                    ],
                });
                try {
                    await tx.transaction.create({
                        data: {
                            transactionCode: `TX-OTCR-${trade.tradeCode}`,
                            userId: sellerUserId,
                            type: client_1.TransactionType.REVERSAL,
                            amount: cryptoAmountDec.toFixed(8),
                            currency: 'USDT',
                            status: client_1.TransactionStatus.COMPLETED,
                            balanceBefore: sellerAvailBefore.toFixed(8),
                            balanceAfter: sellerAvailAfter.toFixed(8),
                            settlementReference: trade.tradeCode,
                            createdBy: adminId,
                            idempotencyKey: `TX-OTC-DISP-REFUND-${trade.tradeCode}`,
                            notes: `OTC trade dispute refund: +${cryptoAmountDec.toFixed(4)} USDT returned to available balance for ${trade.tradeCode}. Reason: ${cleanReason}`,
                        },
                    });
                }
                catch (txErr) {
                    console.warn(`[resolveOtcDispute] Non-fatal duplicate transaction record on ${trade.tradeCode}:`, txErr?.message || txErr);
                }
                await tx.otcDesk.update({
                    where: { id: trade.deskId },
                    data: {
                        totalTrades: { increment: 1 },
                        cancelledTrades: { increment: 1 },
                    },
                });
                const updatedTrade = await tx.otcTrade.update({
                    where: { id: tradeId },
                    data: {
                        status: 'CANCELLED',
                        escrowLocked: false,
                        disputeReason: `[Admin REFUND_TO_SELLER]: ${cleanReason}`,
                    },
                });
                await tx.otcMessage.create({
                    data: {
                        tradeId,
                        senderId: 'SYSTEM',
                        senderName: 'Avora Security Escrow',
                        message: `[Compliance Ruling] REFUND_TO_SELLER — ${cryptoAmountDec.toFixed(2)} USDT unlocked back to seller's available balance. Reason: ${cleanReason}`,
                    },
                });
                await tx.adminAuditLog.create({
                    data: {
                        userId: adminId,
                        action: 'RESOLVE_OTC_TRADE',
                        entity: 'OtcTrade',
                        entityId: tradeId,
                        details: `Admin resolved OTC trade ${trade.tradeCode} via REFUND_TO_SELLER. Reason: ${cleanReason}`,
                    },
                });
                return updatedTrade;
            }
        }, { timeout: 30000, maxWait: 10000 });
        if (resolution === 'RELEASE_TO_BUYER') {
            await prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: trade.operatorId,
                    category: 'OTC',
                    type: 'OTC_COMMISSION_CREDITED',
                    severity: 'SUCCESS',
                    title: `OTC Commission Credited: +${operatorFeeDec.toFixed(2)} USDT [${trade.tradeCode}]`,
                    message: `Admin settled ${trade.tradeCode} and credited ${operatorFeeDec.toFixed(2)} USDT broker commission to your wallet. Platform fee: ${platformFeeDec.toFixed(2)} USDT.`,
                    referenceCode: trade.tradeCode,
                    amount: operatorFeeDec.toFixed(2),
                    currency: 'USDT',
                    status: 'COMPLETED',
                    actionUrl: `/exchange?tradeId=${trade.id}`,
                    actionLabel: 'View Settlement',
                },
            })
                .catch(() => { });
        }
        return result;
    }
    // ============================================================================
    // PRE-TRADE OTC DESK INQUIRIES (ASK AVAILABILITY / CURRENCY BEFORE ESCROW)
    // ============================================================================
    /**
     * Customer sends a pre-trade inquiry message to any active OTC Desk (e.g. "Are you available / have LKR ready?")
     */
    async createOrMessageDeskInquiry(customerId, deskId, data) {
        await this.ensureOtcSchema();
        const cleanMsg = String(data.message || '').trim();
        if (cleanMsg.length < 2) {
            throw new Error('Please enter a message for the OTC desk.');
        }
        this.assertNoOffPlatformContactLeak(cleanMsg);
        const desk = await prisma_1.prisma.otcDesk.findFirst({
            where: { OR: [{ id: deskId }, { deskCode: deskId }] },
            include: { user: { select: { id: true, email: true, firstName: true, lastName: true, displayName: true } } },
        });
        if (!desk || desk.status !== 'ACTIVE') {
            throw new Error('This OTC Desk is not active.');
        }
        if (desk.userId === customerId) {
            throw new Error('You cannot send a customer inquiry to your own OTC desk.');
        }
        const sender = await prisma_1.prisma.user.findUnique({
            where: { id: customerId },
            select: { id: true, firstName: true, lastName: true, displayName: true, email: true },
        });
        const senderName = sender?.displayName
            ? `${`${sender.firstName || ''} ${sender.lastName || ''}`.trim() || 'Trader'} (@${sender.displayName})`
            : `${sender?.firstName || ''} ${sender?.lastName || ''}`.trim() || sender?.email?.split('@')[0] || 'Client';
        // Reuse existing open inquiry for this customer + desk if present, so conversation stays in one thread
        let inquiry = await prisma_1.prisma.otcInquiry.findFirst({
            where: {
                deskId: desk.id,
                customerId,
                status: { in: ['OPEN', 'REPLIED'] },
            },
            orderBy: { updatedAt: 'desc' },
        });
        const subject = String(data.subject || '').trim().slice(0, 175) ||
            `Pre-Trade Availability Check — ${desk.deskName}`;
        if (!inquiry) {
            const inquiryCode = `OINQ-${Date.now().toString().slice(-6)}`;
            inquiry = await prisma_1.prisma.otcInquiry.create({
                data: {
                    inquiryCode,
                    deskId: desk.id,
                    customerId,
                    operatorId: desk.userId,
                    subject,
                    status: 'OPEN',
                },
            });
        }
        else {
            await prisma_1.prisma.otcInquiry.update({
                where: { id: inquiry.id },
                data: { status: 'OPEN', updatedAt: new Date() },
            });
        }
        await prisma_1.prisma.otcInquiryMessage.create({
            data: {
                inquiryId: inquiry.id,
                senderId: customerId,
                senderName,
                senderRole: 'CUSTOMER',
                message: cleanMsg,
            },
        });
        // Notify OTC Desk operator immediately in Notification Bell + email
        const isHouseDesk = Boolean(desk.user?.email?.toLowerCase().endsWith('@avorabank.com'));
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId: desk.userId,
                category: 'OTC',
                type: 'OTC_INQUIRY_MESSAGE',
                severity: 'INFO',
                title: `New Desk Question on ${desk.deskName} [${inquiry.inquiryCode}]`,
                message: `${senderName}: "${cleanMsg.slice(0, 140)}"`,
                referenceCode: inquiry.inquiryCode,
                status: 'OPEN',
                actionUrl: `/exchange?inquiryId=${inquiry.id}`,
                actionLabel: 'Reply to Inquiry',
            },
        })
            .catch(() => { });
        if (desk.user?.email && !isHouseDesk) {
            notification_provider_1.notificationService
                .sendEmail({
                to: desk.user.email,
                subject: `New OTC Desk Inquiry (${inquiry.inquiryCode}) — ${desk.deskName}`,
                html: `
            <div style="font-family: sans-serif; padding: 20px; color: #1e293b;">
              <h2>New Pre-Trade Question for ${desk.deskName}</h2>
              <p><strong>From:</strong> ${senderName}</p>
              <p><strong>Inquiry Code:</strong> ${inquiry.inquiryCode}</p>
              <p><strong>Message:</strong> "${cleanMsg}"</p>
              <p>Log in to the OTC Portal (<code>/exchange</code>) or click your Notification Bell to reply live.</p>
            </div>
          `,
            })
                .catch(() => { });
        }
        if (isHouseDesk) {
            const adminPortalPath = (process.env.ADMIN_PORTAL_PATH || '/ops-vault-9x4k').replace(/\/+$/, '');
            const admins = await prisma_1.prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } }).catch(() => []);
            await Promise.all(admins.map((adm) => prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: adm.id,
                    category: 'OTC',
                    type: 'OTC_INQUIRY_MESSAGE',
                    severity: 'INFO',
                    title: `House Desk Inquiry [${inquiry.inquiryCode}] — ${desk.deskName}`,
                    message: `${senderName}: "${cleanMsg.slice(0, 140)}"`,
                    referenceCode: inquiry.inquiryCode,
                    status: 'OPEN',
                    actionUrl: `${adminPortalPath}?tab=otc`,
                    actionLabel: 'Reply in Admin',
                },
            })
                .catch(() => { })));
            notification_provider_1.notificationService
                .sendAdminAlert(`OTC Desk Pre-Trade Inquiry [${inquiry.inquiryCode}] — ${desk.deskName}`, `Client ${senderName} asked regarding ${desk.deskName} (${desk.city}, ${desk.country}):\n\n"${cleanMsg}"\n\nReply under Admin -> OTC Desks & Trades -> Pre-Trade Inquiries.`)
                .catch(() => { });
        }
        return this.getInquiry(inquiry.id, customerId);
    }
    /**
     * List authenticated user's pre-trade OTC inquiries (sent by them OR addressed to their desk)
     */
    async getMyInquiries(userId) {
        await this.ensureOtcSchema();
        const list = await prisma_1.prisma.otcInquiry.findMany({
            where: { OR: [{ customerId: userId }, { operatorId: userId }] },
            include: {
                desk: { include: { user: { select: { id: true, email: true, displayName: true, firstName: true, lastName: true, isAvailable: true } } } },
                customer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, isAvailable: true } },
                operator: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, isAvailable: true } },
                messages: { orderBy: { createdAt: 'asc' } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 30,
        });
        return list.map((inq) => ({
            ...inq,
            desk: inq.desk ? this.formatDesk(inq.desk, false) : null,
            isHouseDesk: Boolean(inq.desk?.user?.email?.toLowerCase().endsWith('@avorabank.com')),
        }));
    }
    /**
     * Get single OTC Desk inquiry thread (accessible to customer, desk operator, or Admin)
     */
    async getInquiry(inquiryId, userId) {
        await this.ensureOtcSchema();
        const inq = await prisma_1.prisma.otcInquiry.findUnique({
            where: { id: inquiryId },
            include: {
                desk: { include: { user: { select: { id: true, email: true, displayName: true, firstName: true, lastName: true, isAvailable: true } } } },
                customer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, isAvailable: true } },
                operator: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, isAvailable: true } },
                messages: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!inq)
            throw new Error('OTC inquiry not found');
        if (inq.customerId !== userId && inq.operatorId !== userId) {
            const u = await prisma_1.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
            if (u?.role !== 'ADMIN' && u?.role !== 'STAFF') {
                throw new Error('Unauthorized inquiry access');
            }
        }
        return {
            ...inq,
            desk: inq.desk ? this.formatDesk(inq.desk, false) : null,
            isHouseDesk: Boolean(inq.desk?.user?.email?.toLowerCase().endsWith('@avorabank.com')),
        };
    }
    /**
     * Post reply/message to a pre-trade OTC Desk inquiry thread (customer, operator, or Admin)
     */
    async postInquiryMessage(inquiryId, senderId, messageText) {
        await this.ensureOtcSchema();
        const cleanMsg = String(messageText || '').trim();
        if (!cleanMsg)
            throw new Error('Message cannot be empty.');
        const inq = await prisma_1.prisma.otcInquiry.findUnique({
            where: { id: inquiryId },
            include: {
                desk: { include: { user: { select: { id: true, email: true } } } },
            },
        });
        if (!inq)
            throw new Error('OTC inquiry not found');
        const sender = await prisma_1.prisma.user.findUnique({
            where: { id: senderId },
            select: { id: true, role: true, firstName: true, lastName: true, displayName: true, email: true },
        });
        if (!sender)
            throw new Error('Sender not found');
        const isAdminOrStaff = sender.role === 'ADMIN' || sender.role === 'STAFF';
        if (inq.customerId !== senderId && inq.operatorId !== senderId && !isAdminOrStaff) {
            throw new Error('Unauthorized inquiry access');
        }
        if (!isAdminOrStaff) {
            this.assertNoOffPlatformContactLeak(cleanMsg);
        }
        const senderRole = isAdminOrStaff ? 'ADMIN' : senderId === inq.operatorId ? 'OPERATOR' : 'CUSTOMER';
        const senderName = isAdminOrStaff
            ? 'Avora OTC Support Desk'
            : sender.displayName
                ? `${`${sender.firstName || ''} ${sender.lastName || ''}`.trim() || 'Trader'} (@${sender.displayName})`
                : `${sender.firstName || ''} ${sender.lastName || ''}`.trim() || sender.email.split('@')[0];
        const created = await prisma_1.prisma.otcInquiryMessage.create({
            data: {
                inquiryId,
                senderId,
                senderName,
                senderRole,
                message: cleanMsg,
            },
        });
        await prisma_1.prisma.otcInquiry.update({
            where: { id: inquiryId },
            data: {
                status: senderRole === 'CUSTOMER' ? 'OPEN' : 'REPLIED',
                updatedAt: new Date(),
            },
        });
        const isHouseDesk = Boolean(inq.desk?.user?.email?.toLowerCase().endsWith('@avorabank.com'));
        const notifyTargetIds = [];
        if (senderRole === 'CUSTOMER') {
            notifyTargetIds.push(inq.operatorId);
            if (isHouseDesk) {
                const admins = await prisma_1.prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } }).catch(() => []);
                admins.forEach((a) => {
                    if (!notifyTargetIds.includes(a.id))
                        notifyTargetIds.push(a.id);
                });
            }
        }
        else {
            notifyTargetIds.push(inq.customerId);
        }
        const adminPortalPath = (process.env.ADMIN_PORTAL_PATH || '/ops-vault-9x4k').replace(/\/+$/, '');
        await Promise.all(notifyTargetIds.map((uid) => prisma_1.prisma.userNotification
            .create({
            data: {
                userId: uid,
                category: 'OTC',
                type: 'OTC_INQUIRY_MESSAGE',
                severity: 'INFO',
                title: `${senderRole === 'CUSTOMER' ? 'New Question' : 'Desk Replied'}: ${inq.desk?.deskName || 'OTC Desk'} [${inq.inquiryCode}]`,
                message: `${senderName}: "${cleanMsg.slice(0, 140)}"`,
                referenceCode: inq.inquiryCode,
                status: senderRole === 'CUSTOMER' ? 'OPEN' : 'REPLIED',
                actionUrl: uid === inq.customerId || uid === inq.operatorId
                    ? `/exchange?inquiryId=${inq.id}`
                    : `${adminPortalPath}?tab=otc`,
                actionLabel: 'Open OTC Inquiry',
            },
        })
            .catch(() => { })));
        // Email operator / customer on follow-up OTC inquiry messages (excluding duplicate house admin mail)
        const directEmailIds = [senderRole === 'CUSTOMER' ? inq.operatorId : inq.customerId].filter(Boolean);
        if (directEmailIds.length > 0) {
            const emailTargets = await prisma_1.prisma.user
                .findMany({
                where: { id: { in: directEmailIds } },
                select: { id: true, email: true, firstName: true },
            })
                .catch(() => []);
            for (const r of emailTargets) {
                if (!r?.email)
                    continue;
                notification_provider_1.notificationService
                    .sendEmail({
                    to: r.email,
                    subject: `${senderRole === 'CUSTOMER' ? 'New OTC Inquiry Message' : 'OTC Desk Replied'} (${inq.inquiryCode}) — ${inq.desk?.deskName || 'OTC Desk'}`,
                    html: `
              <div style="font-family: sans-serif; padding: 20px; color: #1e293b; max-width: 600px;">
                <h2 style="color: #0284c7;">${senderRole === 'CUSTOMER' ? 'New Question on Your OTC Desk' : 'OTC Desk Replied to Your Inquiry'}</h2>
                <p>Hello ${r.firstName || 'Trader'},</p>
                <p><strong>${senderName}</strong> posted a message on inquiry <strong>${inq.inquiryCode}</strong> (${inq.desk?.deskName || 'OTC Desk'}):</p>
                <blockquote style="background: #f1f5f9; padding: 12px 16px; border-left: 4px solid #0284c7; margin: 12px 0;">
                  ${cleanMsg}
                </blockquote>
                <p>Open the <strong>OTC Exchange</strong> portal (<code>/exchange</code>) or click your Notification Bell to continue chatting.</p>
              </div>
            `,
                })
                    .catch(() => { });
            }
        }
        if (senderRole === 'CUSTOMER' && isHouseDesk) {
            notification_provider_1.notificationService
                .sendAdminAlert(`OTC Desk Inquiry Message [${inq.inquiryCode}]`, `${senderName} sent a follow-up on ${inq.desk?.deskName || 'OTC Desk'}:\n"${cleanMsg}"`)
                .catch(() => { });
        }
        return created;
    }
    /**
     * Admin: list all pre-trade OTC desk inquiries (including Colombo & institutional desks)
     */
    async getAllInquiriesAdmin() {
        await this.ensureOtcSchema();
        const list = await prisma_1.prisma.otcInquiry.findMany({
            include: {
                desk: { include: { user: { select: { id: true, email: true, displayName: true, firstName: true, lastName: true, isAvailable: true } } } },
                customer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                operator: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                messages: { orderBy: { createdAt: 'asc' } },
            },
            orderBy: { updatedAt: 'desc' },
            take: 60,
        });
        return list.map((inq) => ({
            ...inq,
            desk: inq.desk ? this.formatDesk(inq.desk, true) : null,
            isHouseDesk: Boolean(inq.desk?.user?.email?.toLowerCase().endsWith('@avorabank.com')),
        }));
    }
    // ============================================================================
    // INDEPENDENT COUNTER-BASED OTC TERMINAL (DESK OPERATOR ORDERS & QR CODES)
    // ============================================================================
    resolveClientBaseUrl(requestOrigin) {
        const raw = String(requestOrigin || '').trim().replace(/\/+$/, '');
        if (raw &&
            (/^https?:\/\/([a-zA-Z0-9-]+\.)*avorabank\.com$/i.test(raw) ||
                /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw) ||
                /^https:\/\/[a-zA-Z0-9-]+\.vercel\.app$/i.test(raw))) {
            return raw;
        }
        return (process.env.CLIENT_URL || 'https://www.avorabank.com').replace(/\/+$/, '');
    }
    async resolveCustomerByIdentifier(identifier) {
        const clean = String(identifier || '').trim();
        if (!clean)
            return null;
        const cleanHandle = clean.replace(/^@+/, '');
        const user = await prisma_1.prisma.user.findFirst({
            where: {
                status: 'ACTIVE',
                OR: [
                    { email: clean.toLowerCase() },
                    { displayName: cleanHandle },
                ],
            },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                displayName: true,
                phone: true,
            },
        });
        if (!user) {
            throw new Error(`No active Avora Bank account found for "${clean}". Enter the customer's exact Avora email or @handle, or leave blank for a walk-in / open QR counter order.`);
        }
        return user;
    }
    async hydrateCounterOrder(rawRow, requestOrigin) {
        if (!rawRow)
            return null;
        let row = { ...rawRow };
        const [desk, operator, customer, linkedTrade, linkedDeposit] = await Promise.all([
            prisma_1.prisma.otcDesk.findUnique({
                where: { id: row.deskId },
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            firstName: true,
                            lastName: true,
                            displayName: true,
                            isAvailable: true,
                            availabilityUpdatedAt: true,
                        },
                    },
                },
            }),
            prisma_1.prisma.user.findUnique({
                where: { id: row.operatorId },
                select: { id: true, email: true, firstName: true, lastName: true, displayName: true },
            }),
            row.customerId
                ? prisma_1.prisma.user.findUnique({
                    where: { id: row.customerId },
                    select: { id: true, email: true, firstName: true, lastName: true, displayName: true },
                })
                : Promise.resolve(null),
            row.linkedTradeId
                ? prisma_1.prisma.otcTrade.findUnique({
                    where: { id: row.linkedTradeId },
                    include: {
                        messages: { orderBy: { createdAt: 'asc' } },
                        desk: { include: { user: { select: { id: true, email: true, firstName: true, lastName: true, displayName: true, isAvailable: true } } } },
                        customer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                        operator: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                    },
                })
                : Promise.resolve(null),
            row.linkedDepositId
                ? prisma_1.prisma.depositRequest.findUnique({ where: { id: row.linkedDepositId } })
                : Promise.resolve(null),
        ]);
        // Auto-sync status with linked Avora Escrow OtcTrade
        if (linkedTrade) {
            if (linkedTrade.status === 'COMPLETED' && row.status !== 'COMPLETED') {
                await prisma_1.prisma.$executeRaw `
          UPDATE diw_otc_counter_orders
          SET status = 'COMPLETED', completedAt = COALESCE(completedAt, NOW(3)), updatedAt = NOW(3)
          WHERE id = ${row.id}
        `;
                row.status = 'COMPLETED';
                row.completedAt = linkedTrade.completedAt || new Date();
            }
            else if (linkedTrade.status === 'CANCELLED' && row.status !== 'CANCELLED') {
                await prisma_1.prisma.$executeRaw `
          UPDATE diw_otc_counter_orders
          SET status = 'CANCELLED', updatedAt = NOW(3)
          WHERE id = ${row.id}
        `;
                row.status = 'CANCELLED';
            }
        }
        // Auto-sync status with linked BSC BEP-20 DepositRequest
        let depositSession = null;
        if (linkedDeposit) {
            depositSession = bscDepositMonitor_service_1.bscDepositMonitorService.formatSessionPayload(linkedDeposit);
            if (linkedDeposit.status === 'APPROVED' && row.blockchainStatus !== 'CONFIRMED') {
                await this.onLinkedBscDepositConfirmed({
                    depositId: linkedDeposit.id,
                    txHash: depositSession.txHash || linkedDeposit.txHashOrRef || '',
                    amountFormatted: new decimal_js_1.default((linkedDeposit.detectedAmount ?? linkedDeposit.amount).toString()).toFixed(8),
                    confirmations: Number(linkedDeposit.confirmations || 12),
                    explorerUrl: depositSession.explorerUrl || '',
                });
                const refreshedRows = await prisma_1.prisma.$queryRaw `
          SELECT * FROM diw_otc_counter_orders WHERE id = ${row.id} LIMIT 1
        `;
                if (refreshedRows[0])
                    row = { ...refreshedRows[0] };
            }
            else if (depositSession.trackingStatus &&
                depositSession.trackingStatus !== row.blockchainStatus &&
                row.blockchainStatus !== 'CONFIRMED' &&
                row.status !== 'COMPLETED' &&
                row.status !== 'CANCELLED') {
                await prisma_1.prisma.$executeRaw `
          UPDATE diw_otc_counter_orders
          SET blockchainStatus = ${depositSession.trackingStatus},
              blockchainConfirmations = ${Number(depositSession.confirmations || 0)},
              blockchainTxHash = COALESCE(${depositSession.txHash || null}, blockchainTxHash),
              blockchainExplorerUrl = COALESCE(${depositSession.explorerUrl || null}, blockchainExplorerUrl),
              updatedAt = NOW(3)
          WHERE id = ${row.id}
        `.catch(() => { });
                row.blockchainStatus = depositSession.trackingStatus;
                row.blockchainConfirmations = Number(depositSession.confirmations || 0);
                if (depositSession.txHash)
                    row.blockchainTxHash = depositSession.txHash;
                if (depositSession.explorerUrl)
                    row.blockchainExplorerUrl = depositSession.explorerUrl;
            }
        }
        const baseUrl = this.resolveClientBaseUrl(requestOrigin);
        const counterAcceptUrl = `${baseUrl}/exchange?counterCode=${encodeURIComponent(row.orderCode)}`;
        let qrPayload = counterAcceptUrl;
        let qrLabel = 'Customer Scan / Open — Confirm OTC Order Inside Avora Bank';
        if ((row.settlementMode === 'ONCHAIN_BEP20_IN' || row.settlementMode === 'ONCHAIN_CUSTODY_TO_AVORA') &&
            depositSession?.destinationAddress) {
            qrPayload = depositSession.destinationAddress;
            qrLabel =
                row.settlementMode === 'ONCHAIN_BEP20_IN'
                    ? `Order-Specific Avora Custody BEP-20 QR — Send ${depositSession.expectedAmount} USDT (Held in Avora Escrow + Auto Commission)`
                    : `Order-Specific Avora Custody BEP-20 QR — Desk Sends ${depositSession.expectedAmount} USDT (Held in Avora Escrow + Auto Commission)`;
        }
        let qrCodeDataUrl = null;
        try {
            qrCodeDataUrl = await qrcode_1.default.toDataURL(qrPayload, {
                width: 240,
                margin: 2,
                color: { dark: '#0f172a', light: '#ffffff' },
            });
        }
        catch {
            qrCodeDataUrl = null;
        }
        const cryptoDec = new decimal_js_1.default(row.cryptoAmount?.toString() || '0');
        let opFeeDec = new decimal_js_1.default(row.operatorFee?.toString() || '0');
        let platFeeDec = new decimal_js_1.default(row.platformFee?.toString() || '0');
        let netDec = new decimal_js_1.default(row.netCryptoAmount?.toString() || '0');
        if (opFeeDec.isZero() && platFeeDec.isZero() && cryptoDec.greaterThan(0)) {
            const comm = await this.getOtcCommissionConfig();
            opFeeDec = cryptoDec.times(new decimal_js_1.default(comm.operatorFeePct).div(100));
            platFeeDec = cryptoDec.times(new decimal_js_1.default(comm.platformFeePct).div(100));
            netDec = decimal_js_1.default.max(0, cryptoDec.minus(opFeeDec).minus(platFeeDec));
        }
        else if (netDec.isZero() && cryptoDec.greaterThan(0)) {
            netDec = decimal_js_1.default.max(0, cryptoDec.minus(opFeeDec).minus(platFeeDec));
        }
        const isLocationUnlocked = Boolean(row.customerConfirmedAt ||
            row.linkedTradeId ||
            row.linkedDepositId ||
            [
                'ESCROW_ACTIVE',
                'AWAITING_ONCHAIN_USDT',
                'AWAITING_ONCHAIN_DEPOSIT',
                'USDT_ESCROWED',
                'FIAT_PAID_AWAITING_RELEASE',
                'COMPLETED',
            ].includes(row.status));
        return {
            id: row.id,
            orderCode: row.orderCode,
            deskId: row.deskId,
            operatorId: row.operatorId,
            customerId: row.customerId || null,
            customerName: row.customerName ||
                (customer ? `${customer.firstName || ''} ${customer.lastName || ''}`.trim() : null) ||
                'Registered Avora Customer',
            customerContact: row.customerContact || null,
            direction: row.direction,
            settlementMode: row.settlementMode,
            cryptoAmount: cryptoDec.toFixed(2),
            operatorFee: opFeeDec.toFixed(4),
            platformFee: platFeeDec.toFixed(4),
            totalFee: opFeeDec.plus(platFeeDec).toFixed(4),
            netCryptoAmount: netDec.toFixed(2),
            fiatAmount: new decimal_js_1.default(row.fiatAmount.toString()).toFixed(2),
            fiatCurrency: row.fiatCurrency,
            quotedRate: new decimal_js_1.default(row.quotedRate.toString()).toFixed(4),
            fiatPaymentMethod: row.fiatPaymentMethod,
            fiatPaymentRef: row.fiatPaymentRef || null,
            fiatPaidAt: row.fiatPaidAt || null,
            customerWalletAddress: row.customerWalletAddress || null,
            linkedTradeId: row.linkedTradeId || null,
            linkedDepositId: row.linkedDepositId || null,
            blockchainTxHash: row.blockchainTxHash || null,
            blockchainExplorerUrl: row.blockchainExplorerUrl || null,
            blockchainStatus: row.blockchainStatus || null,
            blockchainConfirmations: Number(row.blockchainConfirmations || 0),
            escrowStatus: row.escrowStatus || 'NONE',
            commissionCollected: Boolean(row.commissionCollected),
            commissionCollectedAt: row.commissionCollectedAt || null,
            customerConfirmedAt: row.customerConfirmedAt || null,
            locationUnlocked: isLocationUnlocked,
            status: row.status,
            notes: row.notes || null,
            expiresAt: row.expiresAt || null,
            completedAt: row.completedAt || null,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
            desk: desk ? this.formatDesk(desk, false, isLocationUnlocked) : null,
            operator,
            customer,
            linkedTrade: linkedTrade
                ? {
                    ...linkedTrade,
                    desk: linkedTrade.desk ? this.formatDesk(linkedTrade.desk, false, true) : null,
                }
                : null,
            depositSession,
            counterAcceptUrl,
            qrPayload,
            qrLabel,
            qrCodeDataUrl,
        };
    }
    /**
     * Customer-Initiated Order-Specific On-Chain BEP-20 OTC Order (Rules 1-7):
     * - Originated and confirmed directly by the Customer inside Avora.
     * - Generates an order-specific Avora Custody BEP-20 Deposit QR (never the operator's personal wallet).
     * - Unlocks the verified counter's exact physical address & Google Maps pin immediately upon order registration.
     * - Incoming USDT is verified on BSC and locked in Avora OTC Escrow (never credited directly without commission).
     * - Platform & broker commissions are atomically deducted BEFORE the order can be marked COMPLETED.
     */
    async createCustomerOnChainOrder(customerId, params) {
        await this.ensureOtcSchema();
        const desk = await prisma_1.prisma.otcDesk.findFirst({
            where: { OR: [{ id: params.deskId }, { deskCode: params.deskId }] },
            include: { user: true },
        });
        if (!desk || desk.status !== 'ACTIVE') {
            throw new Error('This OTC Desk is currently inactive or unavailable.');
        }
        if (!desk.isOnline) {
            throw new Error(`OTC Counter "${desk.deskName}" is currently CLOSED by the operator. Send an availability inquiry or try again when the counter reopens.`);
        }
        if (desk.userId === customerId) {
            throw new Error('You cannot initiate a customer OTC order against your own desk.');
        }
        const customer = await prisma_1.prisma.user.findUnique({
            where: { id: customerId },
            select: { id: true, email: true, firstName: true, lastName: true, displayName: true, status: true },
        });
        if (!customer || customer.status !== 'ACTIVE') {
            throw new Error('Active Avora Bank customer account is required.');
        }
        const tradeType = String(params.tradeType || 'SELL_USDT').toUpperCase();
        if (tradeType !== 'SELL_USDT' && tradeType !== 'BUY_USDT') {
            throw new Error('Invalid trade type. Choose SELL_USDT or BUY_USDT.');
        }
        const direction = tradeType === 'SELL_USDT' ? 'DESK_BUYS_USDT' : 'DESK_SELLS_USDT';
        const settlementMode = tradeType === 'SELL_USDT' ? 'ONCHAIN_BEP20_IN' : 'ONCHAIN_CUSTODY_TO_AVORA';
        const cryptoAmtDec = new decimal_js_1.default(params.cryptoAmount?.toString() || '0');
        if (!cryptoAmtDec.isFinite() || cryptoAmtDec.lessThan(10)) {
            throw new Error('Minimum order-specific on-chain BEP-20 OTC amount is 10 USDT.');
        }
        const fiatCur = String(params.fiatCurrency || 'INR').trim().toUpperCase();
        const deskMethods = this.parseStringList(desk.settlementMethods, ['Physical Cash', 'UPI', 'Bank Transfer']);
        const fiatPaymentMethod = String(params.fiatPaymentMethod || deskMethods[0] || 'Physical Cash').trim().slice(0, 80);
        // Enforce strictly independent OTC limits (NEVER P2P limits or P2P inventory!)
        const meta = this.parseDeskLocationMeta(desk);
        const [platformOtcRisk, dailyVolDec, benchmarkRate, commission] = await Promise.all([
            this.getOtcPlatformRiskLimits(),
            this.getOtcDailyVolumeUsdt(desk.id),
            rate_service_1.rateService.getRate(fiatCur),
            this.getOtcCommissionConfig(),
        ]);
        if (platformOtcRisk.enabled) {
            if (platformOtcRisk.requireDeskOnlineForCounterOrders && !desk.isOnline) {
                throw new Error(`OTC Counter "${desk.deskName}" is currently CLOSED.`);
            }
            if (!platformOtcRisk.allowWalkInOnChainBep20) {
                throw new Error('On-chain BEP-20 OTC counter deposits are temporarily disabled by platform compliance.');
            }
            if (cryptoAmtDec.lessThan(platformOtcRisk.minPerTxUsdt)) {
                throw new Error(`OTC amount (${cryptoAmtDec.toFixed(2)} USDT) is below platform OTC minimum (${platformOtcRisk.minPerTxUsdt} USDT).`);
            }
            if (cryptoAmtDec.greaterThan(platformOtcRisk.maxPerTxUsdt)) {
                throw new Error(`OTC amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds platform OTC maximum (${platformOtcRisk.maxPerTxUsdt.toLocaleString()} USDT).`);
            }
            if (dailyVolDec.plus(cryptoAmtDec).greaterThan(platformOtcRisk.maxDailyVolumePerDeskUsdt)) {
                throw new Error(`Desk "${desk.deskName}" has reached the platform daily OTC volume limit.`);
            }
        }
        const deskLimits = meta.otcLimits || {};
        if (deskLimits.minTransactionUsdt && cryptoAmtDec.lessThan(deskLimits.minTransactionUsdt)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) is below ${desk.deskName}'s OTC minimum (${deskLimits.minTransactionUsdt.toLocaleString()} USDT).`);
        }
        if (deskLimits.maxTransactionUsdt && cryptoAmtDec.greaterThan(deskLimits.maxTransactionUsdt)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds ${desk.deskName}'s OTC maximum (${deskLimits.maxTransactionUsdt.toLocaleString()} USDT).`);
        }
        if (direction === 'DESK_BUYS_USDT' &&
            deskLimits.incomingUsdtCapacity &&
            cryptoAmtDec.greaterThan(deskLimits.incomingUsdtCapacity)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds ${desk.deskName}'s incoming OTC USDT capacity (${deskLimits.incomingUsdtCapacity.toLocaleString()} USDT).`);
        }
        if (deskLimits.dailyUsdtLimit && dailyVolDec.plus(cryptoAmtDec).greaterThan(deskLimits.dailyUsdtLimit)) {
            throw new Error(`Amount exceeds ${desk.deskName}'s daily OTC limit (${deskLimits.dailyUsdtLimit.toLocaleString()} USDT).`);
        }
        const customEntry = meta.customRates?.[fiatCur];
        const isCustomerBuying = tradeType === 'BUY_USDT';
        const deskFixed = isCustomerBuying ? customEntry?.buyRate : customEntry?.sellRate;
        let effectiveRate;
        if (deskFixed && Number.isFinite(deskFixed) && deskFixed > 0) {
            effectiveRate = new decimal_js_1.default(deskFixed);
        }
        else {
            const marginPct = isCustomerBuying
                ? new decimal_js_1.default(desk.buyRateMarginPct.toString())
                : new decimal_js_1.default(desk.sellRateMarginPct.toString());
            effectiveRate = isCustomerBuying
                ? new decimal_js_1.default(benchmarkRate).times(new decimal_js_1.default(1).plus(marginPct.div(100)))
                : new decimal_js_1.default(benchmarkRate).times(new decimal_js_1.default(1).minus(marginPct.div(100)));
        }
        const fiatAmtDec = cryptoAmtDec.times(effectiveRate);
        const operatorFeeDec = cryptoAmtDec.times(new decimal_js_1.default(commission.operatorFeePct).div(100));
        const platformFeeDec = cryptoAmtDec.times(new decimal_js_1.default(commission.platformFeePct).div(100));
        const netCryptoDec = decimal_js_1.default.max(0, cryptoAmtDec.minus(operatorFeeDec).minus(platformFeeDec));
        const id = crypto_1.default.randomUUID();
        const orderCode = `CTR-${Date.now().toString().slice(-6)}${crypto_1.default.randomInt(10, 99)}`;
        const custFullName = `${customer.firstName || ''} ${customer.lastName || ''}`.trim() || customer.email;
        const notesText = params.notes ? String(params.notes).trim().slice(0, 1000) : null;
        // Order-specific Avora BSC Custody Deposit QR (routed strictly through Avora custody & escrow!)
        const depositOwnerId = direction === 'DESK_BUYS_USDT' ? customer.id : desk.userId;
        const session = await bscDepositMonitor_service_1.bscDepositMonitorService.createCryptoDepositSession(depositOwnerId, {
            amount: cryptoAmtDec.toFixed(2),
            currency: 'USDT',
            network: 'BSC_BEP20',
            minDepositOverride: 10,
            forceNewSession: true,
            otcCounterOrderCode: orderCode,
            customNote: `OTC Escrow Deposit [${orderCode}] (${direction} • ${desk.deskName} • ${fiatAmtDec.toFixed(2)} ${fiatCur} via ${fiatPaymentMethod})`,
        });
        const initialStatus = direction === 'DESK_BUYS_USDT' ? 'AWAITING_ONCHAIN_USDT' : 'AWAITING_ONCHAIN_DEPOSIT';
        const expiresAt = session.expiresAt
            ? new Date(session.expiresAt)
            : new Date(Date.now() + 15 * 60 * 1000);
        await prisma_1.prisma.$executeRaw `
      INSERT INTO diw_otc_counter_orders (
        id, orderCode, deskId, operatorId, customerId, customerName, customerContact,
        direction, settlementMode, cryptoAmount, operatorFee, platformFee, netCryptoAmount,
        fiatAmount, fiatCurrency, quotedRate, fiatPaymentMethod, linkedDepositId,
        blockchainStatus, escrowStatus, escrowHolderUserId, commissionCollected,
        customerConfirmedAt, status, notes, expiresAt, createdAt, updatedAt
      ) VALUES (
        ${id}, ${orderCode}, ${desk.id}, ${desk.userId}, ${customer.id},
        ${custFullName}, ${customer.email},
        ${direction}, ${settlementMode}, ${cryptoAmtDec.toFixed(8)},
        ${operatorFeeDec.toFixed(8)}, ${platformFeeDec.toFixed(8)}, ${netCryptoDec.toFixed(8)},
        ${fiatAmtDec.toFixed(8)}, ${fiatCur}, ${effectiveRate.toFixed(8)},
        ${fiatPaymentMethod}, ${session.id},
        ${session.trackingStatus || 'AWAITING_PAYMENT'}, 'NONE', ${depositOwnerId}, false,
        NOW(3), ${initialStatus}, ${notesText}, ${expiresAt}, NOW(3), NOW(3)
      )
    `;
        // Notify OTC Desk Operator immediately
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId: desk.userId,
                category: 'OTC',
                type: 'OTC_COUNTER_ORDER_CREATED',
                severity: 'INFO',
                title: `New Customer OTC Order ${orderCode} — ${desk.deskName}`,
                message: `${custFullName} initiated & confirmed ${tradeType.replace('_', ' ')} for ${cryptoAmtDec.toFixed(2)} USDT (${fiatAmtDec.toFixed(2)} ${fiatCur} via ${fiatPaymentMethod}) using Order-Specific Avora BEP-20 Escrow QR.`,
                referenceCode: orderCode,
                amount: cryptoAmtDec.toFixed(2),
                currency: 'USDT',
                status: initialStatus,
                actionUrl: `/exchange?counterCode=${orderCode}`,
                actionLabel: 'Open OTC Order',
            },
        })
            .catch(() => { });
        if (desk.user?.email) {
            notification_provider_1.notificationService
                .sendEmail({
                to: desk.user.email,
                subject: `New Confirmed OTC Order (${orderCode}) — ${desk.deskName}`,
                html: `<p><strong>${custFullName}</strong> registered &amp; confirmed OTC Order <strong>${orderCode}</strong> for <strong>${cryptoAmtDec.toFixed(2)} USDT</strong> (${fiatAmtDec.toFixed(2)} ${fiatCur} via ${fiatPaymentMethod}) via Avora Order-Specific BEP-20 Escrow QR. Open <strong>OTC Exchange</strong> to track BSC escrow lock and confirm fiat settlement.</p>`,
            })
                .catch(() => { });
        }
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: orderCode,
            userId: customer.id,
            userName: custFullName,
            userEmail: customer.email,
            category: 'OTC',
            action: tradeType === 'BUY_USDT' ? 'BUY' : 'SELL',
            asset: 'USDT',
            amount: cryptoAmtDec.toFixed(2),
            counterAsset: fiatCur,
            counterAmount: fiatAmtDec.toFixed(2),
            fiatValueUsd: cryptoAmtDec.toFixed(2),
            feeAmount: operatorFeeDec.plus(platformFeeDec).toFixed(2),
            feeCurrency: 'USDT',
            status: 'PENDING',
            paymentStatus: initialStatus,
            lifecycleStage: '1/4 Customer Registered OTC Order (Avora Custody QR Active)',
            paymentMethod: `OTC_AVORA_QR_${fiatPaymentMethod}`,
            edgeCaseFlag: 'NONE',
            summary: `Customer OTC Order ${orderCode} (${desk.deskName}): ${tradeType} ${cryptoAmtDec.toFixed(2)} USDT ↔ ${fiatAmtDec.toFixed(2)} ${fiatCur} (Platform fee ${platformFeeDec.toFixed(2)} + Broker ${operatorFeeDec.toFixed(2)} USDT)`,
            metadata: { orderId: id, deskId: desk.id, settlementMode },
        })
            .catch(() => { });
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${id} LIMIT 1
    `;
        return this.hydrateCounterOrder(rows[0], params.requestOrigin);
    }
    /**
     * Desk Operator Counter Terminal: Issue an Avora-Controlled OTC Counter Order to a Registered Customer.
     * - Direct off-platform transfers (ONCHAIN_DIRECT_BEP20) and unregistered anonymous walk-ins are strictly disabled.
     * - Every Counter Order starts in AWAITING_CUSTOMER so the customer MUST explicitly confirm it inside Avora
     *   before the exact counter address unlocks and before the Avora Escrow / Order-Specific BEP-20 QR activates.
     * - Commission is always calculated upfront and collected atomically BEFORE completion.
     */
    async createCounterOrder(operatorId, params) {
        await this.ensureOtcSchema();
        const desk = await prisma_1.prisma.otcDesk.findUnique({
            where: { userId: operatorId },
            include: { user: true },
        });
        if (!desk || desk.status !== 'ACTIVE') {
            throw new Error('Only an approved, active OTC Desk Operator can issue Counter Orders from the Counter Terminal.');
        }
        const direction = String(params.direction || '').toUpperCase();
        if (direction !== 'DESK_BUYS_USDT' && direction !== 'DESK_SELLS_USDT') {
            throw new Error('Invalid counter order direction. Choose DESK_BUYS_USDT or DESK_SELLS_USDT.');
        }
        const rawMode = String(params.settlementMode || '').trim().toUpperCase();
        if (rawMode === 'ONCHAIN_DIRECT_BEP20') {
            throw new Error('Direct off-platform wallet-to-wallet settlement is disabled because it bypasses Avora custody and commission controls. Please use Avora Wallet Escrow or Order-Specific Avora BEP-20 Custody QR.');
        }
        const settlementMode = (rawMode || 'AVORA_ESCROW');
        const allowedModes = {
            DESK_BUYS_USDT: ['AVORA_ESCROW', 'ONCHAIN_BEP20_IN'],
            DESK_SELLS_USDT: ['AVORA_ESCROW', 'ONCHAIN_CUSTODY_TO_AVORA'],
        };
        if (!allowedModes[direction].includes(settlementMode)) {
            throw new Error(`Settlement mode ${settlementMode} is not compatible with ${direction}.`);
        }
        const cryptoAmtDec = new decimal_js_1.default(params.cryptoAmount?.toString() || '0');
        if (!cryptoAmtDec.isFinite() || cryptoAmtDec.lessThanOrEqualTo(0)) {
            throw new Error('USDT amount must be greater than 0.');
        }
        if ((settlementMode === 'ONCHAIN_BEP20_IN' || settlementMode === 'ONCHAIN_CUSTODY_TO_AVORA') &&
            cryptoAmtDec.lessThan(10)) {
            throw new Error('Minimum on-chain BEP-20 OTC counter amount is 10 USDT.');
        }
        const fiatCur = String(params.fiatCurrency || 'INR').trim().toUpperCase();
        const fiatPaymentMethod = String(params.fiatPaymentMethod || 'Physical Cash').trim().slice(0, 80);
        // Rule 1 & Rule 2: Every OTC order must belong to a registered Avora customer who confirms inside Avora
        if (!params.customerIdentifier || !String(params.customerIdentifier).trim()) {
            throw new Error('Customer Avora Email or @Handle is required. Every OTC transaction must be registered and confirmed by the customer inside Avora Bank so escrow and commission controls apply.');
        }
        const customer = await this.resolveCustomerByIdentifier(params.customerIdentifier);
        if (!customer) {
            throw new Error('A registered, active Avora Bank customer account is required for every OTC order.');
        }
        if (customer.id === operatorId) {
            throw new Error('You cannot create an OTC counter order with your own account as the customer.');
        }
        // Only check Desk Avora USDT balance when Desk sells its OWN Avora USDT (DESK_SELLS_USDT + AVORA_ESCROW).
        // NEVER check Desk USDT balance for DESK_BUYS_USDT (works at $0.00 Desk USDT!) or On-Chain modes.
        if (direction === 'DESK_SELLS_USDT' && settlementMode === 'AVORA_ESCROW') {
            const deskWallet = await ledger_service_1.ledgerService.ensureWallet(operatorId);
            const deskUsdt = await prisma_1.prisma.walletBalance.findUnique({
                where: { walletId_currency: { walletId: deskWallet.id, currency: 'USDT' } },
            });
            const avail = new decimal_js_1.default(deskUsdt?.availableBalance?.toString() || '0');
            const isHouseDesk = Boolean(desk.user?.email?.toLowerCase().endsWith('@avorabank.com'));
            if (!isHouseDesk && avail.lessThan(cryptoAmtDec)) {
                throw new Error(`Your Avora USDT wallet has ${avail.toFixed(2)} USDT available (Order requires ${cryptoAmtDec.toFixed(2)} USDT). To sell USDT at your counter with $0 Avora USDT, switch fulfillment to "Order-Specific Avora BEP-20 Escrow QR".`);
            }
        }
        // Resolve rate & independent OTC Counter Limits (NEVER coupled to P2P limits or P2P inventory)
        const meta = this.parseDeskLocationMeta(desk);
        const [platformOtcRisk, dailyVolDec] = await Promise.all([
            this.getOtcPlatformRiskLimits(),
            this.getOtcDailyVolumeUsdt(desk.id),
        ]);
        if (platformOtcRisk.enabled) {
            if (platformOtcRisk.requireDeskOnlineForCounterOrders && !desk.isOnline) {
                throw new Error('Your OTC Counter is currently CLOSED. Open your OTC Counter before issuing new Counter Orders.');
            }
            if (settlementMode === 'ONCHAIN_BEP20_IN' && !platformOtcRisk.allowWalkInOnChainBep20) {
                throw new Error('On-chain walk-in BEP-20 counter deposits are temporarily disabled by platform compliance.');
            }
            if (cryptoAmtDec.lessThan(platformOtcRisk.minPerTxUsdt)) {
                throw new Error(`OTC Counter amount (${cryptoAmtDec.toFixed(2)} USDT) is below the platform OTC minimum (${platformOtcRisk.minPerTxUsdt} USDT).`);
            }
            if (cryptoAmtDec.greaterThan(platformOtcRisk.maxPerTxUsdt)) {
                throw new Error(`OTC Counter amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds the platform OTC single-transaction limit (${platformOtcRisk.maxPerTxUsdt.toLocaleString()} USDT).`);
            }
            if (dailyVolDec.plus(cryptoAmtDec).greaterThan(platformOtcRisk.maxDailyVolumePerDeskUsdt)) {
                const rem = decimal_js_1.default.max(0, new decimal_js_1.default(platformOtcRisk.maxDailyVolumePerDeskUsdt).minus(dailyVolDec));
                throw new Error(`Platform daily OTC volume cap (${platformOtcRisk.maxDailyVolumePerDeskUsdt.toLocaleString()} USDT) reached. Remaining today: ${rem.toFixed(2)} USDT.`);
            }
        }
        // Operator's own independent OTC Counter Limits (completely separate from P2P limits!)
        const deskLimits = meta.otcLimits || {};
        if (deskLimits.minTransactionUsdt && cryptoAmtDec.lessThan(deskLimits.minTransactionUsdt)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) is below your OTC Counter minimum limit (${deskLimits.minTransactionUsdt.toLocaleString()} USDT). Update your OTC Counter limits in Desk Settings if needed.`);
        }
        if (deskLimits.maxTransactionUsdt && cryptoAmtDec.greaterThan(deskLimits.maxTransactionUsdt)) {
            throw new Error(`Amount (${cryptoAmtDec.toFixed(2)} USDT) exceeds your OTC Counter maximum per-transaction limit (${deskLimits.maxTransactionUsdt.toLocaleString()} USDT). Update your OTC Counter limits in Desk Settings if needed.`);
        }
        if (direction === 'DESK_BUYS_USDT' &&
            deskLimits.incomingUsdtCapacity &&
            cryptoAmtDec.greaterThan(deskLimits.incomingUsdtCapacity)) {
            throw new Error(`Incoming USDT (${cryptoAmtDec.toFixed(2)} USDT) exceeds your OTC Counter's configured Incoming USDT Capacity (${deskLimits.incomingUsdtCapacity.toLocaleString()} USDT). Update your OTC capacity in Desk Settings.`);
        }
        if (deskLimits.dailyUsdtLimit && dailyVolDec.plus(cryptoAmtDec).greaterThan(deskLimits.dailyUsdtLimit)) {
            const rem = decimal_js_1.default.max(0, new decimal_js_1.default(deskLimits.dailyUsdtLimit).minus(dailyVolDec));
            throw new Error(`Order exceeds your OTC Counter daily USDT limit (${deskLimits.dailyUsdtLimit.toLocaleString()} USDT). Used today: ${dailyVolDec.toFixed(2)} USDT, Remaining: ${rem.toFixed(2)} USDT.`);
        }
        let effectiveRate;
        const overrideNum = Number(params.customRate);
        if (params.customRate !== undefined && params.customRate !== '' && Number.isFinite(overrideNum) && overrideNum > 0) {
            effectiveRate = new decimal_js_1.default(overrideNum);
        }
        else {
            const benchmarkRate = await rate_service_1.rateService.getRate(fiatCur);
            const customEntry = meta.customRates?.[fiatCur];
            // From customer perspective: DESK_SELLS_USDT == customer BUY_USDT; DESK_BUYS_USDT == customer SELL_USDT
            const isCustomerBuying = direction === 'DESK_SELLS_USDT';
            const deskFixed = isCustomerBuying ? customEntry?.buyRate : customEntry?.sellRate;
            if (deskFixed && Number.isFinite(deskFixed) && deskFixed > 0) {
                effectiveRate = new decimal_js_1.default(deskFixed);
            }
            else {
                const marginPct = isCustomerBuying
                    ? new decimal_js_1.default(desk.buyRateMarginPct.toString())
                    : new decimal_js_1.default(desk.sellRateMarginPct.toString());
                effectiveRate = isCustomerBuying
                    ? new decimal_js_1.default(benchmarkRate).times(new decimal_js_1.default(1).plus(marginPct.div(100)))
                    : new decimal_js_1.default(benchmarkRate).times(new decimal_js_1.default(1).minus(marginPct.div(100)));
            }
        }
        const fiatAmtDec = cryptoAmtDec.times(effectiveRate);
        const commission = await this.getOtcCommissionConfig();
        const operatorFeeDec = cryptoAmtDec.times(new decimal_js_1.default(commission.operatorFeePct).div(100));
        const platformFeeDec = cryptoAmtDec.times(new decimal_js_1.default(commission.platformFeePct).div(100));
        const netCryptoDec = decimal_js_1.default.max(0, cryptoAmtDec.minus(operatorFeeDec).minus(platformFeeDec));
        const id = crypto_1.default.randomUUID();
        const orderCode = `CTR-${Date.now().toString().slice(-6)}${crypto_1.default.randomInt(10, 99)}`;
        const resolvedCustomerName = String(params.customerName || '').trim().slice(0, 150) ||
            `${customer.firstName || ''} ${customer.lastName || ''}`.trim() ||
            customer.email;
        const resolvedContact = String(params.customerContact || '').trim().slice(0, 150) || customer.email;
        const notesText = params.notes ? String(params.notes).trim().slice(0, 1000) : null;
        // Rule 2: Operator-issued orders ALWAYS wait for Customer confirmation inside Avora
        // before activating escrow / order-specific BEP-20 QR and before unlocking exact counter location!
        const initialStatus = 'AWAITING_CUSTOMER';
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
        await prisma_1.prisma.$executeRaw `
      INSERT INTO diw_otc_counter_orders (
        id, orderCode, deskId, operatorId, customerId, customerName, customerContact,
        direction, settlementMode, cryptoAmount, operatorFee, platformFee, netCryptoAmount,
        fiatAmount, fiatCurrency, quotedRate, fiatPaymentMethod, customerWalletAddress,
        linkedDepositId, blockchainStatus, escrowStatus, commissionCollected,
        status, notes, expiresAt, createdAt, updatedAt
      ) VALUES (
        ${id}, ${orderCode}, ${desk.id}, ${operatorId}, ${customer.id},
        ${resolvedCustomerName}, ${resolvedContact},
        ${direction}, ${settlementMode}, ${cryptoAmtDec.toFixed(8)},
        ${operatorFeeDec.toFixed(8)}, ${platformFeeDec.toFixed(8)}, ${netCryptoDec.toFixed(8)},
        ${fiatAmtDec.toFixed(8)}, ${fiatCur}, ${effectiveRate.toFixed(8)}, ${fiatPaymentMethod},
        ${null}, ${null}, ${null}, 'NONE', false,
        ${initialStatus}, ${notesText}, ${expiresAt}, NOW(3), NOW(3)
      )
    `;
        // Real-time notification to assigned Avora Customer + auto-post into active Inquiry thread
        const railLabel = settlementMode === 'AVORA_ESCROW' ? 'Avora Escrow (Reserved USDT)' : 'BEP-20 On-Chain';
        if (customer) {
            const actionDesc = direction === 'DESK_BUYS_USDT'
                ? `Sell ${cryptoAmtDec.toFixed(2)} USDT (${railLabel}) → Receive ${fiatAmtDec.toFixed(2)} ${fiatCur} (${fiatPaymentMethod})`
                : `Buy ${cryptoAmtDec.toFixed(2)} USDT (${railLabel}) ← Pay ${fiatAmtDec.toFixed(2)} ${fiatCur} (${fiatPaymentMethod})`;
            await prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: customer.id,
                    category: 'OTC',
                    type: 'OTC_COUNTER_ORDER_CREATED',
                    severity: 'INFO',
                    title: `OTC Counter Order ${orderCode} — ${desk.deskName}`,
                    message: `${desk.deskName} issued Counter Order ${orderCode}: ${actionDesc} @ ${effectiveRate.toFixed(4)} ${fiatCur}/USDT. Open to confirm & settle.`,
                    referenceCode: orderCode,
                    amount: cryptoAmtDec.toFixed(2),
                    currency: 'USDT',
                    status: initialStatus,
                    actionUrl: `/exchange?counterCode=${orderCode}`,
                    actionLabel: 'Open Counter Order',
                },
            })
                .catch(() => { });
        }
        // Automatically post the issued Counter Order into the linked or active Inquiry thread so chat transitions directly into the transaction
        try {
            let targetInquiry = null;
            if (params.inquiryId) {
                targetInquiry = await prisma_1.prisma.otcInquiry.findFirst({
                    where: { id: String(params.inquiryId).trim(), deskId: desk.id, operatorId },
                    select: { id: true },
                });
            }
            else if (customer) {
                targetInquiry = await prisma_1.prisma.otcInquiry.findFirst({
                    where: { deskId: desk.id, customerId: customer.id, status: { in: ['OPEN', 'REPLIED'] } },
                    orderBy: { updatedAt: 'desc' },
                    select: { id: true },
                });
            }
            if (targetInquiry) {
                const summaryLine = direction === 'DESK_BUYS_USDT'
                    ? `[COUNTER ORDER ISSUED: ${orderCode}] Sell ${cryptoAmtDec.toFixed(2)} USDT (${railLabel}) → Receive ${fiatAmtDec.toFixed(2)} ${fiatCur} via ${fiatPaymentMethod} (@ ${effectiveRate.toFixed(4)} ${fiatCur}/USDT). Click "Open Order" above or enter code ${orderCode} in OTC Counter Orders.`
                    : `[COUNTER ORDER ISSUED: ${orderCode}] Buy ${cryptoAmtDec.toFixed(2)} USDT (${railLabel}) ← Pay ${fiatAmtDec.toFixed(2)} ${fiatCur} via ${fiatPaymentMethod} (@ ${effectiveRate.toFixed(4)} ${fiatCur}/USDT). Click "Open Order" above or enter code ${orderCode} in OTC Counter Orders.`;
                await prisma_1.prisma.otcInquiryMessage.create({
                    data: {
                        inquiryId: targetInquiry.id,
                        senderId: operatorId,
                        senderName: `${desk.deskName} (Counter Terminal)`,
                        senderRole: 'OPERATOR',
                        message: summaryLine,
                    },
                });
                await prisma_1.prisma.otcInquiry.update({
                    where: { id: targetInquiry.id },
                    data: { status: 'REPLIED', updatedAt: new Date() },
                });
            }
        }
        catch {
            // Non-fatal: order creation still succeeds cleanly
        }
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: orderCode,
            userId: operatorId,
            userEmail: desk.user?.email || null,
            category: 'OTC',
            action: direction === 'DESK_BUYS_USDT' ? 'SELL' : 'BUY',
            asset: 'USDT',
            amount: cryptoAmtDec.toFixed(2),
            counterAsset: fiatCur,
            counterAmount: fiatAmtDec.toFixed(2),
            fiatValueUsd: cryptoAmtDec.toFixed(2),
            status: 'PENDING',
            paymentStatus: initialStatus,
            lifecycleStage: `OTC Counter Order Created (${settlementMode})`,
            paymentMethod: `OTC_COUNTER_${fiatPaymentMethod}`,
            edgeCaseFlag: 'NONE',
            summary: `Counter Order ${orderCode} (${desk.deskName}): ${direction} ${cryptoAmtDec.toFixed(2)} USDT ↔ ${fiatAmtDec.toFixed(2)} ${fiatCur} via ${settlementMode}`,
            metadata: { orderId: id, deskId: desk.id, settlementMode },
        })
            .catch(() => { });
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${id} LIMIT 1
    `;
        return this.hydrateCounterOrder(rows[0], params.requestOrigin);
    }
    /**
     * List Counter Orders for the authenticated operator or customer
     */
    async listMyCounterOrders(userId, requestOrigin) {
        await this.ensureOtcSchema();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders
      WHERE operatorId = ${userId} OR customerId = ${userId}
      ORDER BY createdAt DESC
      LIMIT 40
    `;
        const hydrated = await Promise.all(rows.map((r) => this.hydrateCounterOrder(r, requestOrigin)));
        return hydrated.filter(Boolean);
    }
    /**
     * Look up a single Counter Order by ID or orderCode (CTR-XXXXXX).
     * Accessible by Operator, assigned Customer, Admin, or any authenticated customer scanning an open QR code.
     */
    async getCounterOrder(userId, idOrCode, requestOrigin) {
        await this.ensureOtcSchema();
        const clean = String(idOrCode || '').trim();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders
      WHERE id = ${clean} OR UPPER(orderCode) = ${clean.toUpperCase()}
      LIMIT 1
    `;
        const row = rows[0];
        if (!row) {
            throw new Error(`Counter Order "${clean}" was not found. Please check the Counter Code or QR.`);
        }
        const isOpenWalkInOrClaim = !row.customerId &&
            ['AWAITING_CUSTOMER', 'AWAITING_ONCHAIN_USDT', 'AWAITING_ONCHAIN_DEPOSIT', 'AWAITING_ONCHAIN_DELIVERY', 'USDT_CONFIRMED'].includes(row.status);
        if (row.operatorId !== userId && row.customerId !== userId && !isOpenWalkInOrClaim) {
            const actor = await prisma_1.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
            if (actor?.role !== 'ADMIN' && actor?.role !== 'STAFF') {
                throw new Error('Unauthorized access to this Counter Order.');
            }
        }
        return this.hydrateCounterOrder(row, requestOrigin);
    }
    /**
     * Customer scans Counter QR / enters Counter Code and confirms the Counter Order.
     * - For AVORA_ESCROW: Creates & starts the live OtcTrade (locking ONLY the seller's USDT —
     *   so on DESK_BUYS_USDT, ONLY the customer's USDT is locked; Desk can have $0.00 USDT!).
     * - For ONCHAIN_CUSTODY_TO_AVORA (open QR): Binds the scanning Avora customer and activates
     *   the live BSC BEP-20 custody deposit QR for the Desk Operator.
     */
    async acceptCounterOrder(customerId, idOrCode, requestOrigin) {
        await this.ensureOtcSchema();
        const clean = String(idOrCode || '').trim();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders
      WHERE id = ${clean} OR UPPER(orderCode) = ${clean.toUpperCase()}
      LIMIT 1
    `;
        const order = rows[0];
        if (!order) {
            throw new Error(`Counter Order "${clean}" not found.`);
        }
        if (order.operatorId === customerId) {
            throw new Error('You are the Desk Operator for this Counter Order. Have the customer scan the QR or accept from their own Avora account.');
        }
        if (order.customerId && order.customerId !== customerId) {
            throw new Error('This Counter Order is assigned to a different Avora Bank customer.');
        }
        if (order.status === 'CANCELLED' || order.status === 'COMPLETED') {
            throw new Error(`Counter Order ${order.orderCode} is already ${order.status.toLowerCase()}.`);
        }
        if (order.linkedTradeId) {
            const hydrated = await this.hydrateCounterOrder(order, requestOrigin);
            return { order: hydrated, trade: hydrated?.linkedTrade || null };
        }
        if (order.expiresAt && new Date() > new Date(order.expiresAt) && order.status === 'AWAITING_CUSTOMER') {
            await prisma_1.prisma.$executeRaw `
        UPDATE diw_otc_counter_orders SET status = 'EXPIRED', updatedAt = NOW(3) WHERE id = ${order.id}
      `;
            throw new Error(`Counter Order ${order.orderCode} has expired. Ask the desk operator to issue a fresh Counter Order.`);
        }
        const customerUser = await prisma_1.prisma.user.findUnique({
            where: { id: customerId },
            select: { id: true, firstName: true, lastName: true, displayName: true, email: true },
        });
        if (!customerUser)
            throw new Error('Customer account not found.');
        const custFullName = `${customerUser.firstName || ''} ${customerUser.lastName || ''}`.trim() || customerUser.email;
        if (order.settlementMode === 'AVORA_ESCROW') {
            const cryptoAmtDec = new decimal_js_1.default(order.cryptoAmount.toString());
            const fiatAmtDec = new decimal_js_1.default(order.fiatAmount.toString());
            const quotedRateDec = new decimal_js_1.default(order.quotedRate.toString());
            const commission = await this.getOtcCommissionConfig();
            const operatorFee = cryptoAmtDec.times(new decimal_js_1.default(commission.operatorFeePct).div(100));
            const platformFee = cryptoAmtDec.times(new decimal_js_1.default(commission.platformFeePct).div(100));
            const totalFee = operatorFee.plus(platformFee);
            // DESK_BUYS_USDT => customer is SELLING USDT to Desk (SELL_USDT -> reserves ONLY customer's USDT, Desk can have $0 USDT!)
            // DESK_SELLS_USDT => customer is BUYING USDT from Desk (BUY_USDT -> reserves Desk's Avora USDT)
            const tradeType = order.direction === 'DESK_BUYS_USDT' ? 'SELL_USDT' : 'BUY_USDT';
            const quote = await prisma_1.prisma.otcQuote.create({
                data: {
                    quoteCode: `QTE-C${Date.now().toString().slice(-6)}${crypto_1.default.randomInt(10, 99)}`,
                    deskId: order.deskId,
                    customerId,
                    tradeType,
                    cryptoAmount: cryptoAmtDec.toFixed(8),
                    fiatAmount: fiatAmtDec.toFixed(8),
                    fiatCurrency: order.fiatCurrency,
                    quotedRate: quotedRateDec.toFixed(8),
                    operatorFee: operatorFee.toFixed(8),
                    platformFee: platformFee.toFixed(8),
                    totalFee: totalFee.toFixed(8),
                    status: 'PENDING',
                    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
                },
            });
            const trade = await this.acceptQuoteAndStartTrade(customerId, quote.id);
            await prisma_1.prisma.$executeRaw `
        UPDATE diw_otc_counter_orders
        SET customerId = ${customerId},
            customerName = ${custFullName},
            customerContact = COALESCE(customerContact, ${customerUser.email}),
            linkedTradeId = ${trade.id},
            customerConfirmedAt = COALESCE(customerConfirmedAt, NOW(3)),
            status = 'ESCROW_ACTIVE',
            updatedAt = NOW(3)
        WHERE id = ${order.id}
      `;
            const updatedRows = await prisma_1.prisma.$queryRaw `
        SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} LIMIT 1
      `;
            const hydrated = await this.hydrateCounterOrder(updatedRows[0], requestOrigin);
            return { order: hydrated, trade: hydrated?.linkedTrade || trade };
        }
        if (order.settlementMode === 'ONCHAIN_BEP20_IN' || order.settlementMode === 'ONCHAIN_CUSTODY_TO_AVORA') {
            if (order.linkedDepositId) {
                const hydrated = await this.hydrateCounterOrder(order, requestOrigin);
                return { order: hydrated, trade: null };
            }
            const desk = await prisma_1.prisma.otcDesk.findUnique({ where: { id: order.deskId } });
            const cryptoAmtDec = new decimal_js_1.default(order.cryptoAmount.toString());
            const depositOwnerId = order.settlementMode === 'ONCHAIN_BEP20_IN' ? customerId : order.operatorId;
            const session = await bscDepositMonitor_service_1.bscDepositMonitorService.createCryptoDepositSession(depositOwnerId, {
                amount: cryptoAmtDec.toFixed(2),
                currency: 'USDT',
                network: 'BSC_BEP20',
                minDepositOverride: 10,
                forceNewSession: true,
                otcCounterOrderCode: order.orderCode,
                customNote: `OTC Escrow Deposit [${order.orderCode}] (${order.direction} • ${desk?.deskName || 'OTC Desk'} • ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} via ${order.fiatPaymentMethod})`,
            });
            const nextStatus = order.settlementMode === 'ONCHAIN_BEP20_IN'
                ? 'AWAITING_ONCHAIN_USDT'
                : 'AWAITING_ONCHAIN_DEPOSIT';
            await prisma_1.prisma.$executeRaw `
        UPDATE diw_otc_counter_orders
        SET customerId = ${customerId},
            customerName = ${custFullName},
            customerContact = COALESCE(customerContact, ${customerUser.email}),
            linkedDepositId = ${session.id},
            escrowHolderUserId = ${depositOwnerId},
            blockchainStatus = ${session.trackingStatus || 'AWAITING_PAYMENT'},
            customerConfirmedAt = COALESCE(customerConfirmedAt, NOW(3)),
            status = ${nextStatus},
            expiresAt = ${session.expiresAt ? new Date(session.expiresAt) : new Date(Date.now() + 15 * 60 * 1000)},
            updatedAt = NOW(3)
        WHERE id = ${order.id}
      `;
            await prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: order.operatorId,
                    category: 'OTC',
                    type: 'OTC_COUNTER_CUSTOMER_CLAIMED',
                    severity: 'INFO',
                    title: `Customer Confirmed OTC Order ${order.orderCode}`,
                    message: order.settlementMode === 'ONCHAIN_BEP20_IN'
                        ? `${custFullName} confirmed Order ${order.orderCode} and activated the order-specific Avora BEP-20 Escrow QR (${session.expectedAmount} USDT). Once confirmed on BSC, USDT locks in Avora Escrow for fiat handover & commission settlement.`
                        : `${custFullName} confirmed Order ${order.orderCode}. Deposit ${session.expectedAmount} USDT (BEP-20) to the order-specific Avora Custody QR to lock in OTC Escrow before completing fiat handover.`,
                    referenceCode: order.orderCode,
                    amount: cryptoAmtDec.toFixed(2),
                    currency: 'USDT',
                    status: nextStatus,
                    actionUrl: `/exchange?counterCode=${order.orderCode}`,
                    actionLabel: 'Open OTC Order',
                },
            })
                .catch(() => { });
            const updatedRows = await prisma_1.prisma.$queryRaw `
        SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} LIMIT 1
      `;
            const hydrated = await this.hydrateCounterOrder(updatedRows[0], requestOrigin);
            return { order: hydrated, trade: null };
        }
        throw new Error(`Counter Order ${order.orderCode} uses unsupported mode ${order.settlementMode}.`);
    }
    /**
     * Submit / Verify a BNB Smart Chain (BEP-20) TX Hash on an On-Chain Counter Order.
     * - ONCHAIN_BEP20_IN & ONCHAIN_CUSTODY_TO_AVORA: Verifies against linked DepositRequest via BSC RPC.
     * - ONCHAIN_DIRECT_BEP20: Cryptographically verifies direct BEP-20 transfer to Customer's external 0x address on BSC.
     */
    async verifyCounterOrderBscTx(actorId, orderId, rawTxHash, requestOrigin) {
        await this.ensureOtcSchema();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${orderId} OR UPPER(orderCode) = ${String(orderId).trim().toUpperCase()} LIMIT 1
    `;
        const order = rows[0];
        if (!order)
            throw new Error('Counter Order not found.');
        if (order.operatorId !== actorId && order.customerId !== actorId) {
            const actor = await prisma_1.prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
            if (actor?.role !== 'ADMIN')
                throw new Error('Unauthorized to verify this Counter Order.');
        }
        if (order.status === 'COMPLETED') {
            return this.hydrateCounterOrder(order, requestOrigin);
        }
        if (order.status === 'CANCELLED') {
            throw new Error('Cannot verify transaction on a cancelled Counter Order.');
        }
        // Custody-backed BEP-20 deposit sessions
        if (order.linkedDepositId) {
            const session = await bscDepositMonitor_service_1.bscDepositMonitorService.verifySpecificTransactionOnBsc(order.linkedDepositId, rawTxHash, undefined, true);
            await prisma_1.prisma.$executeRaw `
        UPDATE diw_otc_counter_orders
        SET blockchainTxHash = ${session.txHash || null},
            blockchainExplorerUrl = ${session.explorerUrl || null},
            blockchainStatus = ${session.trackingStatus || 'PAYMENT_DETECTED'},
            blockchainConfirmations = ${Number(session.confirmations || 0)},
            updatedAt = NOW(3)
        WHERE id = ${order.id}
      `;
            if (session.trackingStatus === 'CONFIRMED' || session.status === 'APPROVED') {
                await this.onLinkedBscDepositConfirmed({
                    depositId: order.linkedDepositId,
                    txHash: session.txHash || '',
                    amountFormatted: session.detectedAmount || session.expectedAmount,
                    confirmations: Number(session.confirmations || 12),
                    explorerUrl: session.explorerUrl || '',
                });
            }
            const updatedRows = await prisma_1.prisma.$queryRaw `
        SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} LIMIT 1
      `;
            return this.hydrateCounterOrder(updatedRows[0], requestOrigin);
        }
        // Direct off-platform BEP-20 delivery is strictly disabled (Rules 4, 5, 6)
        if (order.settlementMode === 'ONCHAIN_DIRECT_BEP20') {
            throw new Error('Direct off-platform wallet-to-wallet transfers cannot be verified or completed as Avora OTC transactions. All external wallet OTC transfers must use an order-specific Avora custody deposit QR so commission and escrow controls are enforced.');
        }
        throw new Error('This Counter Order does not have an active order-specific Avora custody deposit QR yet. Confirm the order first.');
    }
    /**
     * Operator records fiat payment handover (Cash / UPI / Bank Transfer / UTR reference).
     * NEVER completes an order without collecting OTC platform & broker commissions first!
     */
    async markCounterOrderFiatPaid(actorId, orderId, paymentRef, requestOrigin) {
        await this.ensureOtcSchema();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${orderId} OR UPPER(orderCode) = ${String(orderId).trim().toUpperCase()} LIMIT 1
    `;
        const order = rows[0];
        if (!order)
            throw new Error('Counter Order not found.');
        if (order.operatorId !== actorId) {
            const actor = await prisma_1.prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
            if (actor?.role !== 'ADMIN') {
                throw new Error('Only the OTC Desk Operator or an Administrator can confirm counter fiat settlement.');
            }
        }
        if (order.status === 'CANCELLED' || order.status === 'COMPLETED') {
            throw new Error(`Cannot record fiat payment on a ${order.status.toLowerCase()} Counter Order.`);
        }
        const cleanRef = String(paymentRef || '').trim().slice(0, 180) || `${order.fiatPaymentMethod} Settled at Counter`;
        const isEscrowedOnChain = order.blockchainStatus === 'CONFIRMED' &&
            (order.escrowStatus === 'ESCROWED' || order.status === 'USDT_ESCROWED');
        const nextStatus = isEscrowedOnChain && order.direction === 'DESK_BUYS_USDT'
            ? 'FIAT_PAID_AWAITING_RELEASE'
            : order.status;
        await prisma_1.prisma.$executeRaw `
      UPDATE diw_otc_counter_orders
      SET fiatPaymentRef = ${cleanRef},
          fiatPaidAt = COALESCE(fiatPaidAt, NOW(3)),
          status = ${nextStatus},
          updatedAt = NOW(3)
      WHERE id = ${order.id}
    `;
        // If linked to an active Avora Escrow SELL_USDT trade, also advance the trade to PAID
        if (order.linkedTradeId && order.direction === 'DESK_BUYS_USDT') {
            await this.markPaid(order.linkedTradeId, actorId, cleanRef).catch(() => { });
        }
        // On DESK_SELLS_USDT (ONCHAIN_CUSTODY_TO_AVORA), if Desk's on-chain USDT is already escrowed AND Desk now confirms
        // receiving Customer's fiat, atomically collect OTC commissions & release net USDT to Customer!
        if (isEscrowedOnChain && order.direction === 'DESK_SELLS_USDT' && !order.linkedTradeId) {
            return this.completeCounterOrderSettlement(actorId, order.id, requestOrigin);
        }
        if (order.customerId && !order.linkedTradeId) {
            await prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: order.customerId,
                    category: 'OTC',
                    type: 'OTC_COUNTER_FIAT_CONFIRMED',
                    severity: 'INFO',
                    title: isEscrowedOnChain
                        ? `Fiat Paid — Confirm Receipt to Complete [${order.orderCode}]`
                        : `Counter Fiat Settlement Recorded [${order.orderCode}]`,
                    message: order.direction === 'DESK_BUYS_USDT'
                        ? `Desk confirmed ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} payout (${order.fiatPaymentMethod} — ${cleanRef}).${isEscrowedOnChain
                            ? ' Open your OTC Order and click "Confirm Fiat Received & Complete Trade" to release escrowed USDT and finalize commission settlement.'
                            : ' Waiting for your on-chain BEP-20 USDT deposit into Avora Escrow.'}`
                        : `Desk confirmed receipt of ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} (${order.fiatPaymentMethod} — ${cleanRef}). Waiting for Desk's on-chain BEP-20 USDT custody confirmation.`,
                    referenceCode: order.orderCode,
                    amount: new decimal_js_1.default(order.cryptoAmount.toString()).toFixed(2),
                    currency: 'USDT',
                    status: nextStatus,
                    actionUrl: `/exchange?counterCode=${order.orderCode}`,
                    actionLabel: isEscrowedOnChain ? 'Confirm & Release' : 'View OTC Order',
                },
            })
                .catch(() => { });
        }
        const updatedRows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} LIMIT 1
    `;
        return this.hydrateCounterOrder(updatedRows[0], requestOrigin);
    }
    /**
     * Complete an Escrowed On-Chain OTC Counter Order atomically (Rule 4 & Rule 7):
     * - Enforces that on-chain USDT was verified in Avora custody & locked in Avora OTC Escrow.
     * - Enforces that Cash / UPI / Bank fiat settlement was confirmed inside Avora.
     * - Atomically deducts configurable OTC Platform Commission (0.5%) + Broker Commission (1.5%)
     *   and posts balanced double-entry ledger journals BEFORE marking the order COMPLETED.
     */
    async completeCounterOrderSettlement(actorId, orderId, requestOrigin) {
        await this.ensureOtcSchema();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders
      WHERE id = ${orderId} OR UPPER(orderCode) = ${String(orderId).trim().toUpperCase()}
      LIMIT 1
    `;
        const order = rows[0];
        if (!order)
            throw new Error('OTC Counter Order not found.');
        if (order.linkedTradeId) {
            await this.releaseEscrow(order.linkedTradeId, actorId);
            const refreshed = await prisma_1.prisma.$queryRaw `
        SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} LIMIT 1
      `;
            return this.hydrateCounterOrder(refreshed[0], requestOrigin);
        }
        if (order.status === 'COMPLETED' && Boolean(order.commissionCollected)) {
            return this.hydrateCounterOrder(order, requestOrigin);
        }
        if (order.status === 'CANCELLED') {
            throw new Error('Cannot complete a cancelled OTC order.');
        }
        // Authorization: Seller (whose USDT is escrowed) or ADMIN releases escrow & completes settlement
        const expectedReleaserId = order.direction === 'DESK_BUYS_USDT' ? order.customerId : order.operatorId;
        if (actorId !== expectedReleaserId) {
            const actor = await prisma_1.prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
            if (actor?.role !== 'ADMIN') {
                throw new Error(order.direction === 'DESK_BUYS_USDT'
                    ? 'Only the Customer (confirming fiat receipt) or an Administrator can release escrowed USDT and complete this OTC order.'
                    : 'Only the OTC Desk Operator (confirming fiat receipt) or an Administrator can release escrowed USDT and complete this OTC order.');
            }
        }
        if (order.blockchainStatus !== 'CONFIRMED' || order.escrowStatus !== 'ESCROWED') {
            throw new Error('Cannot complete OTC order before the on-chain BEP-20 USDT deposit is verified on BNB Smart Chain and locked in Avora Escrow.');
        }
        if (!order.fiatPaidAt) {
            throw new Error('Operator must confirm Cash / UPI / Bank fiat settlement inside Avora before this OTC order can be completed.');
        }
        if (!order.customerId) {
            throw new Error('A registered Avora Bank customer must be bound to complete this OTC order.');
        }
        const commissionCfg = await this.getOtcCommissionConfig();
        const grossUsdtDec = new decimal_js_1.default(new decimal_js_1.default(order.cryptoAmount.toString()).toFixed(8));
        const storedOpFee = new decimal_js_1.default(order.operatorFee?.toString() || '0');
        const storedPlatFee = new decimal_js_1.default(order.platformFee?.toString() || '0');
        const operatorFeeDec = storedOpFee.greaterThan(0)
            ? decimal_js_1.default.min(grossUsdtDec, storedOpFee)
            : decimal_js_1.default.min(grossUsdtDec, grossUsdtDec.times(new decimal_js_1.default(commissionCfg.operatorFeePct).div(100)));
        const platformFeeDec = storedPlatFee.greaterThan(0)
            ? decimal_js_1.default.min(decimal_js_1.default.max(0, grossUsdtDec.minus(operatorFeeDec)), storedPlatFee)
            : decimal_js_1.default.min(decimal_js_1.default.max(0, grossUsdtDec.minus(operatorFeeDec)), grossUsdtDec.times(new decimal_js_1.default(commissionCfg.platformFeePct).div(100)));
        const totalFeeDec = operatorFeeDec.plus(platformFeeDec);
        const buyerNetDec = decimal_js_1.default.max(new decimal_js_1.default(0), grossUsdtDec.minus(totalFeeDec));
        const escrowHolderId = order.escrowHolderUserId ||
            (order.direction === 'DESK_BUYS_USDT' ? order.customerId : order.operatorId);
        const buyerUserId = order.direction === 'DESK_BUYS_USDT' ? order.operatorId : order.customerId;
        const escrowWallet = await ledger_service_1.ledgerService.ensureWallet(escrowHolderId);
        const buyerWallet = await ledger_service_1.ledgerService.ensureWallet(buyerUserId);
        const operatorWallet = await ledger_service_1.ledgerService.ensureWallet(order.operatorId);
        const distinctWalletIds = Array.from(new Set([escrowWallet.id, buyerWallet.id, operatorWallet.id])).sort();
        await prisma_1.prisma.$transaction(async (tx) => {
            const lockedRows = {};
            for (const wid of distinctWalletIds) {
                lockedRows[wid] = await ledger_service_1.ledgerService.lockWalletBalance(tx, wid, 'USDT');
            }
            const freshRows = await tx.$queryRaw `
          SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} FOR UPDATE
        `;
            const fresh = freshRows[0];
            if (!fresh || fresh.status === 'COMPLETED' || Boolean(fresh.commissionCollected)) {
                return;
            }
            if (fresh.escrowStatus !== 'ESCROWED') {
                throw new Error(`Order ${order.orderCode} is not in ESCROWED state (${fresh.escrowStatus}).`);
            }
            const escrowRow = lockedRows[escrowWallet.id];
            const escrowPending = new decimal_js_1.default(escrowRow.pendingSettlement?.toString() || '0');
            if (escrowPending.lessThan(grossUsdtDec)) {
                throw new Error(`Insufficient escrowed USDT in Avora OTC Escrow (${escrowPending.toFixed(2)} vs ${grossUsdtDec.toFixed(2)} USDT required).`);
            }
            await tx.walletBalance.update({
                where: { id: escrowRow.id },
                data: {
                    pendingSettlement: escrowPending.minus(grossUsdtDec).toFixed(8),
                },
            });
            const buyerRow = lockedRows[buyerWallet.id];
            const buyerAvailBefore = new decimal_js_1.default(buyerRow.availableBalance?.toString() || '0');
            const buyerAvailAfter = buyerAvailBefore.plus(buyerNetDec);
            await tx.walletBalance.update({
                where: { id: buyerRow.id },
                data: { availableBalance: buyerAvailAfter.toFixed(8) },
            });
            const opRow = lockedRows[operatorWallet.id];
            const opAvailBefore = operatorWallet.id === buyerWallet.id
                ? buyerAvailAfter
                : new decimal_js_1.default(opRow.availableBalance?.toString() || '0');
            const opAvailAfter = opAvailBefore.plus(operatorFeeDec);
            if (operatorFeeDec.greaterThan(0)) {
                await tx.walletBalance.update({
                    where: { id: opRow.id },
                    data: { availableBalance: opAvailAfter.toFixed(8) },
                });
            }
            const settleEntries = [
                {
                    accountId: 'PENDING_SETTLEMENT_TRANSIT_USDT',
                    userId: escrowHolderId,
                    direction: 'DEBIT',
                    amount: grossUsdtDec.toFixed(8),
                    currency: 'USDT',
                },
            ];
            if (buyerNetDec.greaterThan(0)) {
                settleEntries.push({
                    accountId: 'USER_AVAILABLE_USDT',
                    userId: buyerUserId,
                    direction: 'CREDIT',
                    amount: buyerNetDec.toFixed(8),
                    currency: 'USDT',
                });
            }
            if (operatorFeeDec.greaterThan(0)) {
                settleEntries.push({
                    accountId: 'USER_AVAILABLE_USDT',
                    userId: order.operatorId,
                    direction: 'CREDIT',
                    amount: operatorFeeDec.toFixed(8),
                    currency: 'USDT',
                });
            }
            if (platformFeeDec.greaterThan(0)) {
                settleEntries.push({
                    accountId: 'PLATFORM_FEE_REVENUE_USDT',
                    direction: 'CREDIT',
                    amount: platformFeeDec.toFixed(8),
                    currency: 'USDT',
                });
            }
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `OTC-CTR-SETTLE-${order.orderCode}`,
                referenceType: client_1.JournalReferenceType.OTC_TRADE_SETTLEMENT,
                referenceId: order.orderCode,
                notes: `OTC on-chain order ${order.orderCode} settled (${buyerNetDec.toFixed(2)} buyer net, ${operatorFeeDec.toFixed(2)} broker, ${platformFeeDec.toFixed(2)} platform fee)`,
                createdBy: actorId,
                entries: settleEntries,
            });
            await tx.transaction.updateMany({
                where: { transactionCode: `OTCD-${order.orderCode}` },
                data: {
                    status: client_1.TransactionStatus.COMPLETED,
                    notes: `OTC order ${order.orderCode} settled — ${grossUsdtDec.toFixed(2)} USDT released (${buyerNetDec.toFixed(2)} net + ${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} platform fee)`,
                },
            });
            await tx.transaction.create({
                data: {
                    transactionCode: `OTCB-${order.orderCode}-${Date.now().toString().slice(-4)}`,
                    userId: buyerUserId,
                    type: client_1.TransactionType.OTC_TRADE,
                    amount: buyerNetDec.toFixed(8),
                    currency: 'USDT',
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: buyerAvailBefore.toFixed(8),
                    balanceAfter: buyerAvailAfter.toFixed(8),
                    settlementReference: order.orderCode,
                    notes: `OTC on-chain order ${order.orderCode} settled: +${buyerNetDec.toFixed(2)} USDT net credited after ${totalFeeDec.toFixed(2)} USDT commission (${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} Avora platform)`,
                },
            });
            if (operatorFeeDec.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCF-${order.orderCode}-${Date.now().toString().slice(-4)}`,
                        userId: order.operatorId,
                        type: client_1.TransactionType.OTC_TRADE,
                        amount: operatorFeeDec.toFixed(8),
                        currency: 'USDT',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: opAvailBefore.toFixed(8),
                        balanceAfter: opAvailAfter.toFixed(8),
                        settlementReference: order.orderCode,
                        notes: `OTC Desk broker commission credited on on-chain order ${order.orderCode}`,
                    },
                });
            }
            if (platformFeeDec.greaterThan(0)) {
                await tx.transaction.create({
                    data: {
                        transactionCode: `OTCP-${order.orderCode}-${Date.now().toString().slice(-4)}`,
                        userId: buyerUserId,
                        type: client_1.TransactionType.FEE,
                        amount: platformFeeDec.toFixed(8),
                        currency: 'USDT',
                        status: client_1.TransactionStatus.COMPLETED,
                        balanceBefore: buyerAvailAfter.toFixed(8),
                        balanceAfter: buyerAvailAfter.toFixed(8),
                        settlementReference: order.orderCode,
                        notes: `Avora Bank OTC platform commission collected on order ${order.orderCode}`,
                    },
                });
            }
            await tx.$executeRaw `
          UPDATE diw_otc_counter_orders
          SET operatorFee = ${operatorFeeDec.toFixed(8)},
              platformFee = ${platformFeeDec.toFixed(8)},
              netCryptoAmount = ${buyerNetDec.toFixed(8)},
              escrowStatus = 'RELEASED',
              commissionCollected = true,
              commissionCollectedAt = NOW(3),
              status = 'COMPLETED',
              completedAt = NOW(3),
              updatedAt = NOW(3)
          WHERE id = ${order.id}
        `;
            await tx.otcDesk.update({
                where: { id: order.deskId },
                data: { totalTrades: { increment: 1 }, completedTrades: { increment: 1 } },
            });
        }, { timeout: 30000, maxWait: 10000 });
        const isDeskBuying = order.direction === 'DESK_BUYS_USDT';
        const operatorTotalCredited = isDeskBuying ? buyerNetDec.plus(operatorFeeDec) : operatorFeeDec;
        await Promise.all([
            prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: order.operatorId,
                    category: 'OTC',
                    type: 'OTC_COUNTER_COMPLETED',
                    severity: 'SUCCESS',
                    title: isDeskBuying
                        ? `OTC Order Settled: +${operatorTotalCredited.toFixed(2)} USDT [${order.orderCode}]`
                        : `OTC Commission Credited: +${operatorFeeDec.toFixed(2)} USDT [${order.orderCode}]`,
                    message: isDeskBuying
                        ? `Order ${order.orderCode} completed! ${buyerNetDec.toFixed(2)} USDT net + ${operatorFeeDec.toFixed(2)} broker commission = +${operatorTotalCredited.toFixed(2)} USDT credited (Avora platform fee: ${platformFeeDec.toFixed(2)} USDT collected).`
                        : `Order ${order.orderCode} completed! ${buyerNetDec.toFixed(2)} USDT delivered to ${order.customerName}; +${operatorFeeDec.toFixed(2)} USDT broker commission credited (Avora platform fee: ${platformFeeDec.toFixed(2)} USDT).`,
                    referenceCode: order.orderCode,
                    amount: operatorTotalCredited.toFixed(2),
                    currency: 'USDT',
                    status: 'COMPLETED',
                    actionUrl: `/exchange?counterCode=${order.orderCode}`,
                    actionLabel: 'View Receipt',
                },
            })
                .catch(() => { }),
            prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: order.customerId,
                    category: 'OTC',
                    type: 'OTC_COUNTER_COMPLETED',
                    severity: 'SUCCESS',
                    title: isDeskBuying
                        ? `OTC Order Completed [${order.orderCode}]`
                        : `OTC Credited: +${buyerNetDec.toFixed(2)} USDT [${order.orderCode}]`,
                    message: isDeskBuying
                        ? `Order ${order.orderCode} completed! Your escrowed ${grossUsdtDec.toFixed(2)} USDT settled (${buyerNetDec.toFixed(2)} net + ${operatorFeeDec.toFixed(2)} broker + ${platformFeeDec.toFixed(2)} Avora fee). Fiat: ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} (${order.fiatPaymentMethod}).`
                        : `Order ${order.orderCode} completed! +${buyerNetDec.toFixed(2)} USDT net credited to your Avora wallet after ${totalFeeDec.toFixed(2)} USDT OTC commission.`,
                    referenceCode: order.orderCode,
                    amount: (isDeskBuying ? grossUsdtDec : buyerNetDec).toFixed(2),
                    currency: 'USDT',
                    status: 'COMPLETED',
                    actionUrl: `/exchange?counterCode=${order.orderCode}`,
                    actionLabel: 'View Receipt',
                },
            })
                .catch(() => { }),
        ]);
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: order.orderCode,
            userId: order.customerId,
            category: 'OTC',
            action: isDeskBuying ? 'SELL' : 'BUY',
            asset: 'USDT',
            amount: buyerNetDec.toFixed(2),
            counterAsset: order.fiatCurrency,
            counterAmount: new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2),
            fiatValueUsd: grossUsdtDec.toFixed(2),
            feeAmount: totalFeeDec.toFixed(2),
            feeCurrency: 'USDT',
            status: 'COMPLETED',
            paymentStatus: 'SETTLED',
            lifecycleStage: '4/4 On-Chain OTC Escrow Released & Commission Collected',
            balanceDelta: `+${buyerNetDec.toFixed(2)} USDT (Buyer) | +${platformFeeDec.toFixed(2)} Platform`,
            txHash: order.blockchainTxHash || undefined,
            paymentMethod: `OTC_AVORA_QR_${order.fiatPaymentMethod}`,
            edgeCaseFlag: 'NONE',
            summary: `OTC Order ${order.orderCode} settled: Gross ${grossUsdtDec.toFixed(2)} USDT | Broker ${operatorFeeDec.toFixed(2)} + Platform ${platformFeeDec.toFixed(2)} USDT collected`,
            metadata: { orderId: order.id, actorId },
        })
            .catch(() => { });
        const updatedRows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} LIMIT 1
    `;
        return this.hydrateCounterOrder(updatedRows[0], requestOrigin);
    }
    /**
     * Cancel an uncompleted Counter Order safely (blocked once on-chain USDT is verified in Avora Escrow).
     */
    async cancelCounterOrder(actorId, orderId, reason, requestOrigin) {
        await this.ensureOtcSchema();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${orderId} OR UPPER(orderCode) = ${String(orderId).trim().toUpperCase()} LIMIT 1
    `;
        const order = rows[0];
        if (!order)
            throw new Error('Counter Order not found.');
        if (order.operatorId !== actorId && order.customerId !== actorId) {
            const actor = await prisma_1.prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
            if (actor?.role !== 'ADMIN')
                throw new Error('Unauthorized to cancel this Counter Order.');
        }
        if (order.status === 'COMPLETED' ||
            order.status === 'USDT_CONFIRMED' ||
            order.status === 'USDT_ESCROWED' ||
            order.status === 'FIAT_PAID_AWAITING_RELEASE' ||
            order.escrowStatus === 'ESCROWED' ||
            order.blockchainStatus === 'CONFIRMED') {
            throw new Error('Cannot cancel an OTC order once on-chain USDT is verified and locked in Avora Escrow. Complete fiat settlement or contact Avora Compliance.');
        }
        if (order.status === 'CANCELLED') {
            return this.hydrateCounterOrder(order, requestOrigin);
        }
        if (order.linkedTradeId) {
            await this.cancelTrade(order.linkedTradeId, actorId, reason || 'Counter order cancelled').catch(() => { });
        }
        if (order.linkedDepositId) {
            await prisma_1.prisma.depositRequest
                .updateMany({
                where: {
                    id: order.linkedDepositId,
                    status: 'PENDING',
                    trackingStatus: 'AWAITING_PAYMENT',
                },
                data: {
                    trackingStatus: 'EXPIRED',
                    expiresAt: new Date(),
                },
            })
                .catch(() => { });
        }
        const cancelNote = reason?.trim() ? `${order.notes ? `${order.notes} | ` : ''}Cancelled: ${reason.trim()}` : order.notes;
        await prisma_1.prisma.$executeRaw `
      UPDATE diw_otc_counter_orders
      SET status = 'CANCELLED',
          notes = ${cancelNote || null},
          updatedAt = NOW(3)
      WHERE id = ${order.id}
    `;
        const updatedRows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} LIMIT 1
    `;
        return this.hydrateCounterOrder(updatedRows[0], requestOrigin);
    }
    /**
     * Automatic atomic hook invoked by BscDepositMonitorService when a Counter Order's linked
     * order-specific Avora BEP-20 deposit reaches required BSC confirmations.
     *
     * CRITICAL COMMISSION & ESCROW CONTROL:
     * Does NOT credit availableBalance directly at $0 fee! Instead, atomically locks the verified
     * USDT inside Avora OTC Escrow (`pendingSettlement` + `USDT_ESCROWED`), so Cash/UPI/Bank fiat
     * handover MUST be confirmed and Avora OTC platform + broker commissions MUST be collected
     * via `completeCounterOrderSettlement` before funds are released and marked COMPLETED.
     */
    async onLinkedBscDepositConfirmed(params) {
        await this.ensureOtcSchema();
        const rows = await prisma_1.prisma.$queryRaw `
      SELECT * FROM diw_otc_counter_orders WHERE linkedDepositId = ${params.depositId} LIMIT 1
    `;
        const order = rows[0];
        if (!order)
            return false;
        if (order.escrowStatus === 'ESCROWED' || order.escrowStatus === 'RELEASED' || order.status === 'COMPLETED') {
            return true;
        }
        const grossUsdtDec = new decimal_js_1.default(new decimal_js_1.default(params.amountFormatted || order.cryptoAmount.toString()).toFixed(8));
        const commissionCfg = await this.getOtcCommissionConfig();
        const operatorFeeDec = decimal_js_1.default.min(grossUsdtDec, grossUsdtDec.times(new decimal_js_1.default(commissionCfg.operatorFeePct).div(100)));
        const platformFeeDec = decimal_js_1.default.min(decimal_js_1.default.max(0, grossUsdtDec.minus(operatorFeeDec)), grossUsdtDec.times(new decimal_js_1.default(commissionCfg.platformFeePct).div(100)));
        const netCryptoDec = decimal_js_1.default.max(0, grossUsdtDec.minus(operatorFeeDec).minus(platformFeeDec));
        const escrowHolderId = order.escrowHolderUserId ||
            (order.direction === 'DESK_BUYS_USDT' ? order.customerId || order.operatorId : order.operatorId);
        const escrowWallet = await ledger_service_1.ledgerService.ensureWallet(escrowHolderId);
        const now = new Date();
        const nextStatus = order.fiatPaidAt ? 'FIAT_PAID_AWAITING_RELEASE' : 'USDT_ESCROWED';
        await prisma_1.prisma.$transaction(async (tx) => {
            const freshRows = await tx.$queryRaw `
          SELECT * FROM diw_otc_counter_orders WHERE id = ${order.id} FOR UPDATE
        `;
            const fresh = freshRows[0];
            if (!fresh || fresh.escrowStatus === 'ESCROWED' || fresh.escrowStatus === 'RELEASED' || fresh.status === 'COMPLETED') {
                return;
            }
            const escrowBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, escrowWallet.id, 'USDT');
            const pendingBefore = new decimal_js_1.default(escrowBal.pendingSettlement?.toString() || '0');
            const availSnapshot = new decimal_js_1.default(escrowBal.availableBalance?.toString() || '0');
            await tx.walletBalance.update({
                where: { id: escrowBal.id },
                data: {
                    pendingSettlement: pendingBefore.plus(grossUsdtDec).toFixed(8),
                },
            });
            await tx.depositRequest.update({
                where: { id: params.depositId },
                data: {
                    status: 'APPROVED',
                    trackingStatus: 'CONFIRMED',
                    amount: grossUsdtDec.toFixed(8),
                    detectedAmount: grossUsdtDec.toFixed(8),
                    txHashOrRef: params.txHash || undefined,
                    explorerUrl: params.explorerUrl || undefined,
                    proofUrl: params.explorerUrl || undefined,
                    senderAddress: params.fromAddress || undefined,
                    blockNumber: params.blockNumber || undefined,
                    confirmations: Number(params.confirmations || 12),
                    confirmedAt: now,
                    reviewedBy: 'BSC_OTC_ESCROW_MONITOR',
                    reviewedAt: now,
                },
            });
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `OTC-ONCHAIN-ESCROW-${order.orderCode}`,
                referenceType: client_1.JournalReferenceType.OTC_TRADE_SETTLEMENT,
                referenceId: order.orderCode,
                notes: `OTC order ${order.orderCode} on-chain BEP-20 deposit (${grossUsdtDec.toFixed(4)} USDT) confirmed on BSC & locked in Avora OTC Escrow`,
                createdBy: 'BSC_OTC_ESCROW_MONITOR',
                entries: [
                    {
                        accountId: 'BANK_CUSTODY_ASSET_USDT',
                        direction: 'DEBIT',
                        amount: grossUsdtDec.toFixed(8),
                        currency: 'USDT',
                    },
                    {
                        accountId: 'PENDING_SETTLEMENT_TRANSIT_USDT',
                        userId: escrowHolderId,
                        direction: 'CREDIT',
                        amount: grossUsdtDec.toFixed(8),
                        currency: 'USDT',
                    },
                ],
            });
            await tx.transaction.create({
                data: {
                    transactionCode: `OTCD-${order.orderCode}`,
                    userId: escrowHolderId,
                    type: client_1.TransactionType.OTC_TRADE,
                    amount: grossUsdtDec.toFixed(8),
                    currency: 'USDT',
                    status: client_1.TransactionStatus.PENDING,
                    balanceBefore: availSnapshot.toFixed(8),
                    balanceAfter: availSnapshot.toFixed(8),
                    settlementReference: order.orderCode,
                    notes: `On-chain BEP-20 deposit (${grossUsdtDec.toFixed(2)} USDT, TX ${params.txHash}) verified on BSC and locked in Avora OTC Escrow awaiting fiat handover & commission settlement`,
                },
            });
            await tx.$executeRaw `
          UPDATE diw_otc_counter_orders
          SET cryptoAmount = ${grossUsdtDec.toFixed(8)},
              operatorFee = ${operatorFeeDec.toFixed(8)},
              platformFee = ${platformFeeDec.toFixed(8)},
              netCryptoAmount = ${netCryptoDec.toFixed(8)},
              blockchainTxHash = ${params.txHash || null},
              blockchainExplorerUrl = ${params.explorerUrl || null},
              blockchainStatus = 'CONFIRMED',
              blockchainConfirmations = ${Number(params.confirmations || 12)},
              escrowStatus = 'ESCROWED',
              escrowHolderUserId = ${escrowHolderId},
              status = ${nextStatus},
              updatedAt = NOW(3)
          WHERE id = ${order.id}
        `;
        }, { timeout: 30000, maxWait: 10000 });
        const amtDisplay = grossUsdtDec.toFixed(2);
        const isDeskBuying = order.direction === 'DESK_BUYS_USDT';
        await Promise.all([
            prisma_1.prisma.userNotification
                .create({
                data: {
                    userId: order.operatorId,
                    category: 'OTC',
                    type: 'OTC_COUNTER_USDT_ESCROWED',
                    severity: 'SUCCESS',
                    title: `On-Chain USDT Locked in Avora Escrow: ${amtDisplay} USDT [${order.orderCode}]`,
                    message: isDeskBuying
                        ? `${order.customerName || 'Customer'}'s ${amtDisplay} USDT (BEP-20) is confirmed on BSC (${params.confirmations} confs) and locked in Avora OTC Escrow. Pay ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} (${order.fiatPaymentMethod}) & confirm fiat handover to release USDT (after ${platformFeeDec.toFixed(2)} USDT Avora fee).`
                        : `Your ${amtDisplay} USDT (BEP-20) deposit is verified on BSC and locked in Avora OTC Escrow. Confirm receipt of ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} (${order.fiatPaymentMethod}) to release net USDT to customer & collect your broker commission.`,
                    referenceCode: order.orderCode,
                    amount: amtDisplay,
                    currency: 'USDT',
                    status: nextStatus,
                    actionUrl: `/exchange?counterCode=${order.orderCode}`,
                    actionLabel: 'Open OTC Order',
                },
            })
                .catch(() => { }),
            order.customerId
                ? prisma_1.prisma.userNotification
                    .create({
                    data: {
                        userId: order.customerId,
                        category: 'OTC',
                        type: 'OTC_COUNTER_USDT_ESCROWED',
                        severity: 'SUCCESS',
                        title: `USDT Verified in Avora OTC Escrow: ${amtDisplay} USDT [${order.orderCode}]`,
                        message: isDeskBuying
                            ? `Your on-chain BEP-20 transfer of ${amtDisplay} USDT is verified on BSC and safely locked in Avora OTC Escrow. Once the operator pays your ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} (${order.fiatPaymentMethod}), click "Confirm Fiat Received & Complete" to release.`
                            : `Desk's ${amtDisplay} USDT (BEP-20) is verified on BSC and locked in Avora OTC Escrow. Complete your ${new decimal_js_1.default(order.fiatAmount.toString()).toFixed(2)} ${order.fiatCurrency} (${order.fiatPaymentMethod}) payment so the Desk can release net USDT to your wallet.`,
                        referenceCode: order.orderCode,
                        amount: amtDisplay,
                        currency: 'USDT',
                        status: nextStatus,
                        actionUrl: `/exchange?counterCode=${order.orderCode}`,
                        actionLabel: 'Open OTC Order',
                    },
                })
                    .catch(() => { })
                : Promise.resolve(),
        ]);
        return true;
    }
    // ============================================================================
    // INDEPENDENT OTC PLATFORM RISK LIMITS & OTC OPERATOR DASHBOARD (SECTION 4A & 5.7)
    // ============================================================================
    async getOtcPlatformRiskLimits() {
        try {
            const setting = await prisma_1.prisma.cmsSetting.findUnique({
                where: { key: exports.OTC_PLATFORM_RISK_LIMITS_KEY },
            });
            if (setting?.value) {
                const parsed = JSON.parse(setting.value);
                return {
                    enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS.enabled,
                    minPerTxUsdt: Number(parsed.minPerTxUsdt) > 0 ? Number(parsed.minPerTxUsdt) : exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS.minPerTxUsdt,
                    maxPerTxUsdt: Number(parsed.maxPerTxUsdt) > 0 ? Number(parsed.maxPerTxUsdt) : exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS.maxPerTxUsdt,
                    maxDailyVolumePerDeskUsdt: Number(parsed.maxDailyVolumePerDeskUsdt) > 0
                        ? Number(parsed.maxDailyVolumePerDeskUsdt)
                        : exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS.maxDailyVolumePerDeskUsdt,
                    allowWalkInOnChainBep20: parsed.allowWalkInOnChainBep20 !== undefined
                        ? Boolean(parsed.allowWalkInOnChainBep20)
                        : exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS.allowWalkInOnChainBep20,
                    requireDeskOnlineForCounterOrders: parsed.requireDeskOnlineForCounterOrders !== undefined
                        ? Boolean(parsed.requireDeskOnlineForCounterOrders)
                        : exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS.requireDeskOnlineForCounterOrders,
                };
            }
        }
        catch {
            // fallback to defaults
        }
        return { ...exports.DEFAULT_OTC_PLATFORM_RISK_LIMITS };
    }
    async saveOtcPlatformRiskLimits(adminUserId, input) {
        const current = await this.getOtcPlatformRiskLimits();
        const minPerTxUsdt = Number(input.minPerTxUsdt ?? current.minPerTxUsdt);
        const maxPerTxUsdt = Number(input.maxPerTxUsdt ?? current.maxPerTxUsdt);
        const maxDailyVolumePerDeskUsdt = Number(input.maxDailyVolumePerDeskUsdt ?? current.maxDailyVolumePerDeskUsdt);
        if (!Number.isFinite(minPerTxUsdt) || minPerTxUsdt <= 0) {
            throw new Error('OTC platform minimum per-transaction USDT must be greater than 0.');
        }
        if (!Number.isFinite(maxPerTxUsdt) || maxPerTxUsdt < minPerTxUsdt) {
            throw new Error('OTC platform maximum per-transaction USDT must be >= minimum.');
        }
        if (!Number.isFinite(maxDailyVolumePerDeskUsdt) || maxDailyVolumePerDeskUsdt < maxPerTxUsdt) {
            throw new Error('OTC platform max daily desk volume must be >= max per-transaction limit.');
        }
        const next = {
            enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
            minPerTxUsdt: Number(minPerTxUsdt.toFixed(2)),
            maxPerTxUsdt: Number(maxPerTxUsdt.toFixed(2)),
            maxDailyVolumePerDeskUsdt: Number(maxDailyVolumePerDeskUsdt.toFixed(2)),
            allowWalkInOnChainBep20: input.allowWalkInOnChainBep20 !== undefined
                ? Boolean(input.allowWalkInOnChainBep20)
                : current.allowWalkInOnChainBep20,
            requireDeskOnlineForCounterOrders: input.requireDeskOnlineForCounterOrders !== undefined
                ? Boolean(input.requireDeskOnlineForCounterOrders)
                : current.requireDeskOnlineForCounterOrders,
        };
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: exports.OTC_PLATFORM_RISK_LIMITS_KEY },
            update: {
                value: JSON.stringify(next),
                group: 'OTC_RISK',
                description: 'Platform-wide OTC Counter Risk Limits (strictly isolated from P2P limits)',
            },
            create: {
                key: exports.OTC_PLATFORM_RISK_LIMITS_KEY,
                value: JSON.stringify(next),
                group: 'OTC_RISK',
                description: 'Platform-wide OTC Counter Risk Limits (strictly isolated from P2P limits)',
            },
        });
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'UPDATE_OTC_PLATFORM_RISK_LIMITS',
                entity: 'CmsSetting',
                entityId: exports.OTC_PLATFORM_RISK_LIMITS_KEY,
                details: `Updated independent OTC platform risk limits: ${JSON.stringify(next)}`,
            },
        })
            .catch(() => { });
        return next;
    }
    async getOtcDailyVolumeUsdt(deskId) {
        await this.ensureOtcSchema();
        const startOfTodayUtc = new Date();
        startOfTodayUtc.setUTCHours(0, 0, 0, 0);
        const [counterRows, trades] = await Promise.all([
            prisma_1.prisma.$queryRaw `
        SELECT cryptoAmount, linkedTradeId
        FROM diw_otc_counter_orders
        WHERE deskId = ${deskId}
          AND status NOT IN ('CANCELLED', 'EXPIRED')
          AND createdAt >= ${startOfTodayUtc}
      `,
            prisma_1.prisma.otcTrade.findMany({
                where: {
                    deskId,
                    status: { not: 'CANCELLED' },
                    createdAt: { gte: startOfTodayUtc },
                },
                select: { id: true, cryptoAmount: true },
            }),
        ]);
        const linkedTradeIds = new Set(counterRows.map((r) => r.linkedTradeId).filter(Boolean));
        let total = new decimal_js_1.default(0);
        for (const r of counterRows) {
            total = total.plus(new decimal_js_1.default(r.cryptoAmount?.toString() || '0'));
        }
        for (const t of trades) {
            if (!linkedTradeIds.has(t.id)) {
                total = total.plus(new decimal_js_1.default(t.cryptoAmount?.toString() || '0'));
            }
        }
        return total;
    }
    /**
     * Section 4A — Dedicated OTC Operator Dashboard (strictly isolated from P2P)
     */
    async getOtcOperatorDashboard(userId, requestOrigin) {
        await this.ensureOtcSchema();
        const [desk, liveRates, platformRiskLimits, wallet] = await Promise.all([
            this.getMyDesk(userId),
            rate_service_1.rateService.getLiveRates().catch(() => ({ rates: {} })),
            this.getOtcPlatformRiskLimits(),
            ledger_service_1.ledgerService.ensureWallet(userId),
        ]);
        const usdtBalRow = await prisma_1.prisma.walletBalance.findUnique({
            where: { walletId_currency: { walletId: wallet.id, currency: 'USDT' } },
        });
        const walletSnapshot = {
            availableUsdt: new decimal_js_1.default(usdtBalRow?.availableBalance?.toString() || '0').toFixed(2),
            pendingOtcEscrowUsdt: new decimal_js_1.default(usdtBalRow?.pendingSettlement?.toString() || '0').toFixed(2),
        };
        if (!desk) {
            return {
                hasDesk: false,
                counterStatus: 'NOT_REGISTERED',
                desk: null,
                pricing: null,
                fiatLiquidity: {},
                liquidityNote: null,
                otcLimits: {},
                dailyStats: {
                    dailyVolumeUsdt: '0.00',
                    dailyVolumeFiat: '0.00',
                    dailyOrderCount: 0,
                    remainingDailyUsdtLimit: null,
                },
                incomingUsdtTransactions: [],
                counterOrders: [],
                otcHistory: [],
                platformRiskLimits,
                walletSnapshot,
            };
        }
        const startOfTodayUtc = new Date();
        startOfTodayUtc.setUTCHours(0, 0, 0, 0);
        const [counterRows, deskTrades, otcLedgerTxs] = await Promise.all([
            prisma_1.prisma.$queryRaw `
        SELECT * FROM diw_otc_counter_orders
        WHERE deskId = ${desk.id}
        ORDER BY createdAt DESC
        LIMIT 60
      `,
            prisma_1.prisma.otcTrade.findMany({
                where: { deskId: desk.id },
                include: {
                    customer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: 60,
            }),
            prisma_1.prisma.transaction.findMany({
                where: {
                    userId,
                    type: { in: [client_1.TransactionType.OTC_TRADE, client_1.TransactionType.OTC_DEPOSIT_LOCK, client_1.TransactionType.OTC_DEPOSIT_REFUND] },
                },
                orderBy: { createdAt: 'desc' },
                take: 60,
            }),
        ]);
        const hydratedOrders = (await Promise.all(counterRows.map((r) => this.hydrateCounterOrder(r, requestOrigin)))).filter(Boolean);
        const linkedTradeIds = new Set(hydratedOrders.map((o) => o.linkedTradeId).filter(Boolean));
        // Compute exact 24h UTC daily volume
        let dailyUsdt = new decimal_js_1.default(0);
        let dailyFiat = new decimal_js_1.default(0);
        let dailyCount = 0;
        for (const o of hydratedOrders) {
            if (o.status !== 'CANCELLED' && o.status !== 'EXPIRED' && new Date(o.createdAt) >= startOfTodayUtc) {
                dailyUsdt = dailyUsdt.plus(new decimal_js_1.default(o.cryptoAmount || '0'));
                dailyFiat = dailyFiat.plus(new decimal_js_1.default(o.fiatAmount || '0'));
                dailyCount++;
            }
        }
        for (const t of deskTrades) {
            if (!linkedTradeIds.has(t.id) && t.status !== 'CANCELLED' && new Date(t.createdAt) >= startOfTodayUtc) {
                dailyUsdt = dailyUsdt.plus(new decimal_js_1.default(t.cryptoAmount.toString()));
                dailyFiat = dailyFiat.plus(new decimal_js_1.default(t.fiatAmount.toString()));
                dailyCount++;
            }
        }
        // Build effective OTC Buying & Selling Price snapshot per supported fiat currency
        const ratesMap = liveRates?.rates || {};
        const fiatCurrencies = (desk.supportedCurrencies || ['INR', 'USD']).filter((c) => c !== 'USDT');
        const primaryFiat = fiatCurrencies.includes('INR') ? 'INR' : fiatCurrencies[0] || 'USD';
        const pricingByCurrency = {};
        for (const cur of fiatCurrencies) {
            const mkt = Number(ratesMap[cur] || (cur === 'INR' ? 93.5 : 1));
            const cr = desk.customRates?.[cur];
            const sellRate = cr?.buyRate ? Number(cr.buyRate) : mkt * (1 + Number(desk.buyRateMarginPct || 0) / 100);
            const buyRate = cr?.sellRate ? Number(cr.sellRate) : mkt * (1 - Number(desk.sellRateMarginPct || 0) / 100);
            pricingByCurrency[cur] = {
                fiatCurrency: cur,
                otcBuyingPrice: buyRate.toFixed(4),
                otcSellingPrice: sellRate.toFixed(4),
                benchmarkRate: mkt.toFixed(4),
                isCustom: Boolean(cr?.buyRate || cr?.sellRate),
            };
        }
        // Incoming USDT Transactions (Counter Buys USDT + Escrow SELL_USDT)
        const incomingUsdtTransactions = [
            ...hydratedOrders
                .filter((o) => o.direction === 'DESK_BUYS_USDT')
                .map((o) => ({
                id: o.id,
                transactionId: o.orderCode,
                source: o.settlementMode === 'ONCHAIN_BEP20_IN' ? 'ONCHAIN_BEP20' : 'AVORA_ESCROW',
                customerName: o.customerName,
                usdtAmount: o.cryptoAmount,
                fiatAmount: o.fiatAmount,
                fiatCurrency: o.fiatCurrency,
                fiatPaymentMethod: o.fiatPaymentMethod,
                fiatPaid: Boolean(o.fiatPaidAt),
                txHash: o.blockchainTxHash,
                explorerUrl: o.blockchainExplorerUrl,
                confirmations: o.blockchainConfirmations,
                blockchainStatus: o.blockchainStatus,
                status: o.status,
                createdAt: o.createdAt,
            })),
            ...deskTrades
                .filter((t) => t.tradeType === 'SELL_USDT' && !linkedTradeIds.has(t.id))
                .map((t) => ({
                id: t.id,
                transactionId: t.tradeCode,
                source: 'AVORA_ESCROW',
                customerName: `${t.customer?.firstName || ''} ${t.customer?.lastName || ''}`.trim() ||
                    t.customer?.email ||
                    'Avora Client',
                usdtAmount: new decimal_js_1.default(t.cryptoAmount.toString()).toFixed(2),
                fiatAmount: new decimal_js_1.default(t.fiatAmount.toString()).toFixed(2),
                fiatCurrency: t.fiatCurrency,
                fiatPaymentMethod: 'OTC Escrow',
                fiatPaid: t.status === 'PAID' || t.status === 'COMPLETED',
                txHash: null,
                explorerUrl: null,
                confirmations: 0,
                blockchainStatus: null,
                status: t.status,
                createdAt: t.createdAt,
            })),
        ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        // Strictly isolated OTC History & Reports (unique OTC IDs only — zero P2P records)
        const otcHistory = [
            ...hydratedOrders.map((o) => ({
                id: o.id,
                transactionId: o.orderCode,
                channel: 'OTC_COUNTER',
                direction: o.direction,
                settlementMode: o.settlementMode,
                customerName: o.customerName,
                cryptoAmount: o.cryptoAmount,
                fiatAmount: o.fiatAmount,
                fiatCurrency: o.fiatCurrency,
                rate: o.quotedRate,
                paymentMethod: o.fiatPaymentMethod,
                txHash: o.blockchainTxHash,
                status: o.status,
                createdAt: o.createdAt,
            })),
            ...deskTrades
                .filter((t) => !linkedTradeIds.has(t.id))
                .map((t) => ({
                id: t.id,
                transactionId: t.tradeCode,
                channel: 'OTC_ESCROW',
                direction: t.tradeType === 'SELL_USDT' ? 'DESK_BUYS_USDT' : 'DESK_SELLS_USDT',
                settlementMode: 'AVORA_ESCROW',
                customerName: `${t.customer?.firstName || ''} ${t.customer?.lastName || ''}`.trim() ||
                    t.customer?.email ||
                    'Avora Client',
                cryptoAmount: new decimal_js_1.default(t.cryptoAmount.toString()).toFixed(2),
                fiatAmount: new decimal_js_1.default(t.fiatAmount.toString()).toFixed(2),
                fiatCurrency: t.fiatCurrency,
                rate: new decimal_js_1.default(t.quotedRate.toString()).toFixed(4),
                paymentMethod: 'OTC Escrow',
                txHash: null,
                status: t.status,
                createdAt: t.createdAt,
            })),
        ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        const otcLimits = desk.otcLimits || {};
        const remainingDaily = otcLimits.dailyUsdtLimit
            ? decimal_js_1.default.max(0, new decimal_js_1.default(otcLimits.dailyUsdtLimit).minus(dailyUsdt)).toFixed(2)
            : null;
        return {
            hasDesk: true,
            counterStatus: desk.status === 'ACTIVE' && desk.isOnline ? 'OPEN' : 'CLOSED',
            desk,
            primaryFiat,
            pricing: pricingByCurrency[primaryFiat] || null,
            pricingByCurrency,
            fiatLiquidity: desk.fiatLiquidity || {},
            liquidityNote: desk.liquidityNote || null,
            otcLimits,
            dailyStats: {
                dailyVolumeUsdt: dailyUsdt.toFixed(2),
                dailyVolumeFiat: dailyFiat.toFixed(2),
                dailyOrderCount: dailyCount,
                remainingDailyUsdtLimit: remainingDaily,
            },
            incomingUsdtTransactions,
            counterOrders: hydratedOrders,
            otcHistory,
            otcLedgerTransactions: otcLedgerTxs.map((tx) => ({
                id: tx.id,
                transactionCode: tx.transactionCode,
                type: tx.type,
                amount: new decimal_js_1.default(tx.amount.toString()).toFixed(2),
                currency: tx.currency,
                status: tx.status,
                reference: tx.settlementReference,
                notes: tx.notes,
                createdAt: tx.createdAt,
            })),
            platformRiskLimits,
            walletSnapshot,
        };
    }
}
exports.OtcService = OtcService;
exports.otcService = new OtcService();
