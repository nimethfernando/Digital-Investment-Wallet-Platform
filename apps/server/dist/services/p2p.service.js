"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.p2pService = exports.P2PService = exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS = exports.P2P_PLATFORM_RISK_LIMITS_KEY = exports.P2P_PRIORITY_DESK_CONFIG_KEY = exports.P2P_CORRIDORS_INDIA_ONLY_MIGRATION_KEY = exports.P2P_CORRIDORS_CONFIG_KEY = exports.DEFAULT_P2P_CORRIDORS = void 0;
exports.generateAvoraAccountNumber = generateAvoraAccountNumber;
exports.getPriorityDeskOfferCodes = getPriorityDeskOfferCodes;
const client_1 = require("@prisma/client");
const decimal_js_1 = __importDefault(require("decimal.js"));
const prisma_1 = require("../lib/prisma");
const ledger_service_1 = require("./ledger.service");
const auth_service_1 = require("./auth.service");
const rate_service_1 = require("./rate.service");
const notification_provider_1 = require("../adapters/notification/notification.provider");
const adminActivityStream_service_1 = require("./adminActivityStream.service");
const featureControl_service_1 = require("./featureControl.service");
const p2p_helpers_1 = require("./p2p.helpers");
decimal_js_1.default.set({ precision: 28, rounding: decimal_js_1.default.ROUND_HALF_UP });
function generateAvoraAccountNumber(userId) {
    let hash = 5381;
    for (let i = 0; i < userId.length; i++) {
        hash = ((hash << 5) + hash) + userId.charCodeAt(i);
        hash |= 0;
    }
    const positive = Math.abs(hash).toString().padStart(8, '0');
    return `AVR-${positive.slice(0, 4)}-${positive.slice(4, 8)}`;
}
exports.DEFAULT_P2P_CORRIDORS = [
    {
        id: 'in',
        countryCode: 'IN',
        countryName: 'India',
        flag: '🇮🇳',
        primaryCurrency: 'INR',
        supportedCurrencies: ['INR'],
        allowedPaymentMethods: ['UPI', 'IMPS', 'Bank Transfer', 'Paytm', 'PhonePe', 'Google Pay (GPay)'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        priorityDeskEnabled: true,
        enabled: true,
    },
    {
        id: 'lk',
        countryCode: 'LK',
        countryName: 'Sri Lanka',
        flag: '🇱🇰',
        primaryCurrency: 'LKR',
        supportedCurrencies: ['LKR'],
        allowedPaymentMethods: ['Commercial Bank CEFTS', 'Sampath Bank Vishwa', 'BOC / HNB', 'Bank Transfer'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        priorityDeskEnabled: false,
        enabled: false,
    },
    {
        id: 'ae',
        countryCode: 'AE',
        countryName: 'United Arab Emirates',
        flag: '🇦🇪',
        primaryCurrency: 'AED',
        supportedCurrencies: ['AED'],
        allowedPaymentMethods: ['AED Bank Transfer', 'FAB i-Save', 'ADCB Hayyak'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        priorityDeskEnabled: false,
        enabled: false,
    },
    {
        id: 'ge',
        countryCode: 'GE',
        countryName: 'Georgia',
        flag: '🇬🇪',
        primaryCurrency: 'GEL',
        supportedCurrencies: ['GEL'],
        allowedPaymentMethods: ['Bank of Georgia', 'TBC Bank', 'Liberty Bank'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        priorityDeskEnabled: false,
        enabled: false,
    },
    {
        id: 'eu',
        countryCode: 'EU',
        countryName: 'European Union',
        flag: '🇪🇺',
        primaryCurrency: 'EUR',
        supportedCurrencies: ['EUR'],
        allowedPaymentMethods: ['SEPA Instant', 'Revolut', 'Wise', 'N26 Transfer'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        priorityDeskEnabled: false,
        enabled: false,
    },
    {
        id: 'us',
        countryCode: 'US',
        countryName: 'United States',
        flag: '🇺🇸',
        primaryCurrency: 'USD',
        supportedCurrencies: ['USD'],
        allowedPaymentMethods: ['ACH Transfer', 'Zelle', 'Domestic Wire', 'Cash App'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        priorityDeskEnabled: false,
        enabled: false,
    },
    {
        id: 'gb',
        countryCode: 'GB',
        countryName: 'United Kingdom',
        flag: '🇬🇧',
        primaryCurrency: 'GBP',
        supportedCurrencies: ['GBP'],
        allowedPaymentMethods: ['Faster Payments (UK)', 'Revolut', 'Monzo', 'Bank Transfer'],
        crossBorderAllowed: false,
        crossBorderCurrencies: [],
        priorityDeskEnabled: false,
        enabled: false,
    },
];
exports.P2P_CORRIDORS_CONFIG_KEY = 'p2p_corridors_config';
exports.P2P_CORRIDORS_INDIA_ONLY_MIGRATION_KEY = 'p2p_corridors_india_only_v1';
exports.P2P_PRIORITY_DESK_CONFIG_KEY = 'p2p_priority_desk_config';
exports.P2P_PLATFORM_RISK_LIMITS_KEY = 'p2p_platform_risk_limits';
exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS = {
    enabled: true,
    minOrderUsdt: 10,
    maxOrderUsdt: 50000,
    maxActiveOffersPerMerchant: 20,
    maxDailyVolumePerMerchantUsdt: 200000,
};
function getPriorityDeskOfferCodes(fiatCurrency) {
    const cur = String(fiatCurrency || 'INR').trim().toUpperCase();
    return {
        buyCode: cur === 'LKR' ? 'OFF-LKR-BUY-01' : `OFF-${cur}-01`,
        sellCode: `OFF-${cur}-SELL-01`,
    };
}
function makeP2PValidationError(message, statusCode = 400, code = 'P2P_VALIDATION_ERROR') {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.status = statusCode;
    err.code = code;
    return err;
}
class P2PService {
    schemaAndOffersEnsured = false;
    institutionalPayeesEnsured = false;
    lastDefaultOffersSyncAt = 0;
    DEFAULT_OFFERS_SYNC_TTL_MS = 5 * 60 * 1000;
    /**
     * Retrieves active P2P Market Corridors (Country -> Supported Currencies -> Payment Rails)
     * Defaults to India (IN / INR) enabled with Avora Priority P2P Desk; all other countries disabled unless explicitly enabled by Admin.
     */
    async getCorridorConfigs() {
        try {
            const [setting, migratedFlag] = await Promise.all([
                prisma_1.prisma.cmsSetting.findUnique({ where: { key: exports.P2P_CORRIDORS_CONFIG_KEY } }),
                prisma_1.prisma.cmsSetting.findUnique({ where: { key: exports.P2P_CORRIDORS_INDIA_ONLY_MIGRATION_KEY } }),
            ]);
            if (!migratedFlag || migratedFlag.value !== 'true') {
                await prisma_1.prisma.cmsSetting.upsert({
                    where: { key: exports.P2P_CORRIDORS_CONFIG_KEY },
                    update: {
                        value: JSON.stringify(exports.DEFAULT_P2P_CORRIDORS),
                        description: 'P2P Country, Currencies, and Payment Rails Corridor Configuration',
                        group: 'P2P',
                    },
                    create: {
                        key: exports.P2P_CORRIDORS_CONFIG_KEY,
                        value: JSON.stringify(exports.DEFAULT_P2P_CORRIDORS),
                        description: 'P2P Country, Currencies, and Payment Rails Corridor Configuration',
                        group: 'P2P',
                    },
                });
                await prisma_1.prisma.cmsSetting.upsert({
                    where: { key: exports.P2P_CORRIDORS_INDIA_ONLY_MIGRATION_KEY },
                    update: { value: 'true', group: 'P2P' },
                    create: {
                        key: exports.P2P_CORRIDORS_INDIA_ONLY_MIGRATION_KEY,
                        value: 'true',
                        description: 'Enforces India-only default P2P availability baseline',
                        group: 'P2P',
                    },
                });
                return exports.DEFAULT_P2P_CORRIDORS;
            }
            if (setting?.value) {
                const parsed = JSON.parse(setting.value);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return parsed;
                }
            }
        }
        catch {
            // Fallback to default corridors
        }
        return exports.DEFAULT_P2P_CORRIDORS;
    }
    /**
     * Saves and updates P2P Market Corridors (Admin controlled)
     */
    async saveCorridorConfigs(adminUserId, configs) {
        if (!Array.isArray(configs) || configs.length === 0) {
            throw new Error('Invalid corridors configuration. At least one corridor is required.');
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
                allowedPaymentMethods,
                crossBorderAllowed: Boolean(c.crossBorderAllowed),
                crossBorderCurrencies: Array.isArray(c.crossBorderCurrencies)
                    ? c.crossBorderCurrencies.map((cur) => String(cur).trim().toUpperCase()).filter(Boolean)
                    : [],
                priorityDeskEnabled: Boolean(c.priorityDeskEnabled),
                enabled: c.enabled !== false,
            };
        });
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: exports.P2P_CORRIDORS_CONFIG_KEY },
            update: {
                value: JSON.stringify(validated),
                description: 'P2P Country, Currencies, and Payment Rails Corridor Configuration',
                group: 'P2P',
            },
            create: {
                key: exports.P2P_CORRIDORS_CONFIG_KEY,
                value: JSON.stringify(validated),
                description: 'P2P Country, Currencies, and Payment Rails Corridor Configuration',
                group: 'P2P',
            },
        });
        await prisma_1.prisma.adminAuditLog.create({
            data: {
                userId: adminUserId,
                action: 'UPDATE_P2P_CORRIDORS_CONFIG',
                entity: 'P2P_CORRIDOR_CONFIG',
                entityId: exports.P2P_CORRIDORS_CONFIG_KEY,
                details: `Updated ${validated.length} P2P Country, Currency, and Payment Rail Corridors.`,
            },
        }).catch(() => { });
        // Sync Priority Desk offer OPEN/PAUSED status immediately when corridors or priorityDeskEnabled flags change
        const priorityConfigs = await this.getPriorityDeskConfigs().catch(() => ({}));
        for (const c of validated) {
            const cur = String(c.primaryCurrency || '').toUpperCase();
            if (!cur)
                continue;
            const codes = getPriorityDeskOfferCodes(cur);
            const deskCfg = priorityConfigs[cur];
            const shouldBeOpen = c.enabled && c.priorityDeskEnabled && (deskCfg ? deskCfg.enabled : true);
            await prisma_1.prisma.p2POffer
                .updateMany({
                where: { offerCode: { in: [codes.buyCode, codes.sellCode] }, status: { in: [client_1.P2POfferStatus.OPEN, client_1.P2POfferStatus.PAUSED] } },
                data: { status: shouldBeOpen ? client_1.P2POfferStatus.OPEN : client_1.P2POfferStatus.PAUSED },
            })
                .catch(() => { });
        }
        return validated;
    }
    /**
     * Load persisted Admin manual Priority P2P Desk configurations keyed by fiatCurrency (e.g. INR, AED, LKR).
     */
    async getPriorityDeskConfigs() {
        try {
            const setting = await prisma_1.prisma.cmsSetting.findUnique({
                where: { key: exports.P2P_PRIORITY_DESK_CONFIG_KEY },
            });
            if (setting?.value) {
                const parsed = JSON.parse(setting.value);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    return parsed;
                }
            }
        }
        catch {
            // ignore malformed JSON and fall back to live offer defaults
        }
        return {};
    }
    /**
     * Build the full Admin control view for Avora Priority P2P Desk across corridors:
     * combines saved manual config, live DB offers (remaining available balance), active locked escrow orders, and spot rates.
     */
    async getPriorityDeskAdminView() {
        await this.ensureP2PReady();
        const [corridors, savedConfigs, liveRates, treasuryUser] = await Promise.all([
            this.getCorridorConfigs(),
            this.getPriorityDeskConfigs(),
            rate_service_1.rateService.getLiveRates().catch(() => null),
            prisma_1.prisma.user.findUnique({ where: { email: 'treasury@avorabank.com' }, select: { id: true } }),
        ]);
        const spotMap = {
            INR: 93.96,
            LKR: 332.68,
            AED: 3.6725,
            GEL: 2.593,
            EUR: 0.909,
            USD: 1.0,
            GBP: 0.79,
        };
        if (liveRates?.rates) {
            for (const [k, v] of Object.entries(liveRates.rates)) {
                const n = Number(v);
                if (Number.isFinite(n) && n > 0)
                    spotMap[k.toUpperCase()] = n;
            }
        }
        const offerCodes = [];
        for (const c of corridors) {
            const cur = String(c.primaryCurrency || '').toUpperCase();
            if (!cur)
                continue;
            const codes = getPriorityDeskOfferCodes(cur);
            offerCodes.push(codes.buyCode, codes.sellCode);
        }
        const [offers, activeOrders, treasuryWallet] = await Promise.all([
            prisma_1.prisma.p2POffer.findMany({
                where: { offerCode: { in: offerCodes } },
            }),
            prisma_1.prisma.p2POrder.findMany({
                where: {
                    status: {
                        in: [
                            client_1.P2POrderStatus.PENDING,
                            client_1.P2POrderStatus.ACCEPTED,
                            client_1.P2POrderStatus.PENDING_PAYMENT,
                            client_1.P2POrderStatus.PAYMENT_SENT,
                            client_1.P2POrderStatus.SELLER_CONFIRMING,
                            client_1.P2POrderStatus.DISPUTED,
                        ],
                    },
                    offer: { offerCode: { in: offerCodes } },
                },
                select: {
                    fiatCurrency: true,
                    cryptoAmount: true,
                    offer: { select: { side: true, offerCode: true } },
                },
            }),
            treasuryUser
                ? prisma_1.prisma.walletBalance.findFirst({
                    where: { wallet: { userId: treasuryUser.id }, currency: 'USDT' },
                    select: { availableBalance: true, lockedPrincipal: true },
                })
                : Promise.resolve(null),
        ]);
        const offerByCode = new Map(offers.map((o) => [o.offerCode, o]));
        const lockedByKey = new Map();
        const activeCountByKey = new Map();
        for (const ord of activeOrders) {
            const key = `${String(ord.fiatCurrency || '').toUpperCase()}_${ord.offer?.side || 'BUY'}`;
            lockedByKey.set(key, (lockedByKey.get(key) || 0) + Number(ord.cryptoAmount || 0));
            activeCountByKey.set(key, (activeCountByKey.get(key) || 0) + 1);
        }
        const desks = corridors.map((corridor) => {
            const cur = String(corridor.primaryCurrency || 'INR').toUpperCase();
            const codes = getPriorityDeskOfferCodes(cur);
            const buyOffer = offerByCode.get(codes.buyCode);
            const sellOffer = offerByCode.get(codes.sellCode);
            const saved = savedConfigs[cur];
            const spot = spotMap[cur] || 1;
            const buyPrice = saved?.buyPrice
                ? Number(saved.buyPrice)
                : buyOffer
                    ? Number(buyOffer.price)
                    : Number((spot * 1.004).toFixed(2));
            const sellPrice = saved?.sellPrice
                ? Number(saved.sellPrice)
                : sellOffer
                    ? Number(sellOffer.price)
                    : Number((spot * 0.996).toFixed(2));
            const liveBuyAvailableUsdt = buyOffer ? Number(buyOffer.availableAmount) : Number(saved?.buyAvailableUsdt ?? 1000);
            const liveSellAvailableUsdt = sellOffer ? Number(sellOffer.availableAmount) : Number(saved?.sellAvailableUsdt ?? 1000);
            const buyTotalUsdt = buyOffer ? Number(buyOffer.totalAmount) : Number(saved?.buyAvailableUsdt ?? 1000);
            const sellTotalUsdt = sellOffer ? Number(sellOffer.totalAmount) : Number(saved?.sellAvailableUsdt ?? 1000);
            const defaultMinUsdt = buyOffer && buyPrice > 0
                ? Math.max(1, Number((Number(buyOffer.minLimit) / buyPrice).toFixed(2)))
                : 50;
            const defaultMaxUsdt = buyOffer && buyPrice > 0
                ? Math.min(liveBuyAvailableUsdt || 1000, Number((Number(buyOffer.maxLimit) / buyPrice).toFixed(2)))
                : Math.min(1000, liveBuyAvailableUsdt || 1000);
            const minOrderUsdt = saved?.minOrderUsdt !== undefined ? Number(saved.minOrderUsdt) : defaultMinUsdt;
            const maxOrderUsdt = saved?.maxOrderUsdt !== undefined ? Number(saved.maxOrderUsdt) : Math.max(minOrderUsdt, defaultMaxUsdt);
            const effectiveBuyMaxUsdt = Number(Math.max(0, Math.min(maxOrderUsdt, liveBuyAvailableUsdt)).toFixed(4));
            const effectiveSellMaxUsdt = Number(Math.max(0, Math.min(maxOrderUsdt, liveSellAvailableUsdt)).toFixed(4));
            const buyLockedEscrowUsdt = Number((lockedByKey.get(`${cur}_BUY`) || 0).toFixed(4));
            const sellLockedEscrowUsdt = Number((lockedByKey.get(`${cur}_SELL`) || 0).toFixed(4));
            return {
                fiatCurrency: cur,
                countryCode: corridor.countryCode,
                countryName: corridor.countryName,
                flag: corridor.flag,
                corridorEnabled: corridor.enabled,
                priorityDeskEnabled: corridor.priorityDeskEnabled,
                cryptoCurrency: 'USDT',
                enabled: saved ? Boolean(saved.enabled) : Boolean(corridor.enabled && corridor.priorityDeskEnabled),
                pricingMode: saved?.pricingMode || 'AUTO_SPOT',
                spotRate: Number(spot.toFixed(4)),
                buyPrice: Number(buyPrice.toFixed(2)),
                sellPrice: Number(sellPrice.toFixed(2)),
                spreadFiat: Number((buyPrice - sellPrice).toFixed(2)),
                spreadPct: sellPrice > 0 ? Number((((buyPrice - sellPrice) / sellPrice) * 100).toFixed(2)) : 0,
                buyAvailableUsdt: Number(liveBuyAvailableUsdt.toFixed(4)),
                sellAvailableUsdt: Number(liveSellAvailableUsdt.toFixed(4)),
                buyTotalUsdt: Number(buyTotalUsdt.toFixed(4)),
                sellTotalUsdt: Number(sellTotalUsdt.toFixed(4)),
                buyLockedEscrowUsdt,
                sellLockedEscrowUsdt,
                activeBuyOrderCount: activeCountByKey.get(`${cur}_BUY`) || 0,
                activeSellOrderCount: activeCountByKey.get(`${cur}_SELL`) || 0,
                minOrderUsdt: Number(minOrderUsdt.toFixed(4)),
                maxOrderUsdt: Number(maxOrderUsdt.toFixed(4)),
                effectiveBuyMaxUsdt,
                effectiveSellMaxUsdt,
                buyRangeFiat: {
                    min: Number((minOrderUsdt * buyPrice).toFixed(2)),
                    max: Number((effectiveBuyMaxUsdt * buyPrice).toFixed(2)),
                },
                sellRangeFiat: {
                    min: Number((minOrderUsdt * sellPrice).toFixed(2)),
                    max: Number((effectiveSellMaxUsdt * sellPrice).toFixed(2)),
                },
                buyOfferCode: codes.buyCode,
                sellOfferCode: codes.sellCode,
                buyOfferStatus: buyOffer?.status || 'NOT_CREATED',
                sellOfferStatus: sellOffer?.status || 'NOT_CREATED',
                paymentMethods: saved?.paymentMethods?.length
                    ? saved.paymentMethods
                    : buyOffer
                        ? this.safeParsePaymentMethods(buyOffer.paymentMethods)
                        : corridor.allowedPaymentMethods,
                buyTerms: saved?.buyTerms ||
                    buyOffer?.paymentTerms ||
                    'Avora Priority P2P Desk instant settlement. Pay from your verified account; escrow releases immediately upon confirmation.',
                sellTerms: saved?.sellTerms ||
                    sellOffer?.paymentTerms ||
                    'Avora Priority P2P Desk fast local bank / UPI payout within 10 minutes of USDT escrow lock.',
                hasManualConfig: Boolean(saved),
                updatedAt: saved?.updatedAt || buyOffer?.updatedAt?.toISOString() || null,
                updatedBy: saved?.updatedBy || null,
            };
        });
        return {
            desks,
            treasuryUsdtWallet: {
                availableBalance: Number(treasuryWallet?.availableBalance || 0),
                lockedPrincipal: Number(treasuryWallet?.lockedPrincipal || 0),
            },
            serverTime: new Date().toISOString(),
        };
    }
    /**
     * Save Admin manual USDT Buy/Sell prices, Available Liquidity, Minimum Order, Maximum Order,
     * and Transaction Range for an Avora Priority P2P Desk corridor and sync directly to live P2P offers.
     */
    async savePriorityDeskConfig(adminUserId, input) {
        await this.ensureP2PReady();
        const fiatCurrency = String(input.fiatCurrency || 'INR').trim().toUpperCase();
        if (!/^[A-Z]{3,5}$/.test(fiatCurrency)) {
            throw makeP2PValidationError('Valid fiat currency code (e.g. INR, AED, USD) is required.', 400);
        }
        const corridors = await this.getCorridorConfigs();
        const corridor = corridors.find((c) => String(c.primaryCurrency || '').toUpperCase() === fiatCurrency);
        if (!corridor) {
            throw makeP2PValidationError(`No P2P corridor found for currency ${fiatCurrency}.`, 404);
        }
        const pricingMode = String(input.pricingMode || 'MANUAL').toUpperCase() === 'AUTO_SPOT' ? 'AUTO_SPOT' : 'MANUAL';
        const enabled = input.enabled !== false;
        const liveRates = await rate_service_1.rateService.getLiveRates().catch(() => null);
        const liveSpot = Number(liveRates?.rates?.[fiatCurrency]) || (fiatCurrency === 'INR' ? 93.96 : 1);
        const buyPrice = pricingMode === 'AUTO_SPOT'
            ? Number((liveSpot * 1.004).toFixed(2))
            : Number(input.buyPrice);
        const sellPrice = pricingMode === 'AUTO_SPOT'
            ? Number((liveSpot * 0.996).toFixed(2))
            : Number(input.sellPrice);
        if (!Number.isFinite(buyPrice) || buyPrice <= 0) {
            throw makeP2PValidationError('USDT Buy Price must be a positive number greater than 0.', 400);
        }
        if (!Number.isFinite(sellPrice) || sellPrice <= 0) {
            throw makeP2PValidationError('USDT Sell Price must be a positive number greater than 0.', 400);
        }
        const buyAvailableUsdt = Number(input.buyAvailableUsdt);
        const sellAvailableUsdt = input.sellAvailableUsdt !== undefined && input.sellAvailableUsdt !== ''
            ? Number(input.sellAvailableUsdt)
            : buyAvailableUsdt;
        if (!Number.isFinite(buyAvailableUsdt) || buyAvailableUsdt < 0) {
            throw makeP2PValidationError('Available Buy Liquidity (USDT) must be 0 or greater.', 400);
        }
        if (!Number.isFinite(sellAvailableUsdt) || sellAvailableUsdt < 0) {
            throw makeP2PValidationError('Available Sell Capacity (USDT) must be 0 or greater.', 400);
        }
        const minOrderUsdt = Number(input.minOrderUsdt);
        const maxOrderUsdt = Number(input.maxOrderUsdt);
        if (!Number.isFinite(minOrderUsdt) || minOrderUsdt <= 0) {
            throw makeP2PValidationError('Minimum Order amount (USDT) must be greater than 0.', 400);
        }
        if (!Number.isFinite(maxOrderUsdt) || maxOrderUsdt < minOrderUsdt) {
            throw makeP2PValidationError(`Maximum Order (${Number.isFinite(maxOrderUsdt) ? maxOrderUsdt : 0} USDT) must be greater than or equal to Minimum Order (${minOrderUsdt} USDT).`, 400);
        }
        if (buyAvailableUsdt > 0 && buyAvailableUsdt < minOrderUsdt) {
            throw makeP2PValidationError(`Buy Available Liquidity (${buyAvailableUsdt} USDT) cannot be less than Minimum Order (${minOrderUsdt} USDT). Set liquidity to 0 to pause Buy orders or increase liquidity.`, 400);
        }
        if (sellAvailableUsdt > 0 && sellAvailableUsdt < minOrderUsdt) {
            throw makeP2PValidationError(`Sell Available Capacity (${sellAvailableUsdt} USDT) cannot be less than Minimum Order (${minOrderUsdt} USDT). Set capacity to 0 to pause Sell orders or increase capacity.`, 400);
        }
        const highestConfiguredAvail = Math.max(buyAvailableUsdt, sellAvailableUsdt);
        if (highestConfiguredAvail > 0 && maxOrderUsdt > highestConfiguredAvail + 0.0001) {
            throw makeP2PValidationError(`Maximum Order (${maxOrderUsdt.toFixed(2)} USDT) cannot exceed the available liquidity limit (${highestConfiguredAvail.toFixed(2)} USDT).`, 400);
        }
        const paymentMethods = Array.isArray(input.paymentMethods) && input.paymentMethods.length > 0
            ? Array.from(new Set(input.paymentMethods.map((m) => String(m || '').trim()).filter(Boolean)))
            : corridor.allowedPaymentMethods.length > 0
                ? corridor.allowedPaymentMethods
                : ['UPI', 'IMPS', 'Bank Transfer'];
        const buyTerms = String(input.buyTerms || '').trim() ||
            `Avora Priority P2P Desk (${fiatCurrency}): Min ${minOrderUsdt} USDT – Max ${Math.min(maxOrderUsdt, buyAvailableUsdt)} USDT. Instant 15-min escrow release.`;
        const sellTerms = String(input.sellTerms || '').trim() ||
            `Avora Priority P2P Desk (${fiatCurrency}): Min ${minOrderUsdt} USDT – Max ${Math.min(maxOrderUsdt, sellAvailableUsdt)} USDT. Fast verified payout.`;
        const existingConfigs = await this.getPriorityDeskConfigs();
        const updatedConfig = {
            fiatCurrency,
            countryCode: corridor.countryCode,
            countryName: corridor.countryName,
            cryptoCurrency: 'USDT',
            enabled,
            pricingMode,
            buyPrice: Number(buyPrice.toFixed(2)),
            sellPrice: Number(sellPrice.toFixed(2)),
            buyAvailableUsdt: Number(buyAvailableUsdt.toFixed(4)),
            sellAvailableUsdt: Number(sellAvailableUsdt.toFixed(4)),
            minOrderUsdt: Number(minOrderUsdt.toFixed(4)),
            maxOrderUsdt: Number(maxOrderUsdt.toFixed(4)),
            paymentMethods,
            buyTerms,
            sellTerms,
            updatedAt: new Date().toISOString(),
            updatedBy: adminUserId,
        };
        const nextConfigs = {
            ...existingConfigs,
            [fiatCurrency]: updatedConfig,
        };
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: exports.P2P_PRIORITY_DESK_CONFIG_KEY },
            update: {
                value: JSON.stringify(nextConfigs),
                description: 'Avora Priority P2P Desk Manual Buy/Sell Prices, Liquidity Caps & Order Range Controls',
                group: 'P2P',
            },
            create: {
                key: exports.P2P_PRIORITY_DESK_CONFIG_KEY,
                value: JSON.stringify(nextConfigs),
                description: 'Avora Priority P2P Desk Manual Buy/Sell Prices, Liquidity Caps & Order Range Controls',
                group: 'P2P',
            },
        });
        // Ensure treasury institutional maker exists and holds enough USDT backing for configured buyAvailableUsdt
        let treasuryUser = await prisma_1.prisma.user.findUnique({ where: { email: 'treasury@avorabank.com' } });
        if (!treasuryUser) {
            await this.ensureInstitutionalPayees();
            treasuryUser =
                (await prisma_1.prisma.user.findUnique({ where: { email: 'treasury@avorabank.com' } })) ||
                    (await prisma_1.prisma.user.findFirst());
        }
        if (!treasuryUser) {
            throw makeP2PValidationError('Institutional treasury account could not be resolved.', 500);
        }
        if (buyAvailableUsdt > 0) {
            const treasuryWallet = await ledger_service_1.ledgerService.ensureWallet(treasuryUser.id);
            const usdtBal = await prisma_1.prisma.walletBalance.findUnique({
                where: { walletId_currency: { walletId: treasuryWallet.id, currency: 'USDT' } },
            });
            const currentTreasuryUsdt = Number(usdtBal?.availableBalance || 0);
            if (currentTreasuryUsdt < buyAvailableUsdt) {
                await prisma_1.prisma.walletBalance.upsert({
                    where: { walletId_currency: { walletId: treasuryWallet.id, currency: 'USDT' } },
                    update: { availableBalance: new decimal_js_1.default(buyAvailableUsdt).toFixed(8) },
                    create: {
                        walletId: treasuryWallet.id,
                        currency: 'USDT',
                        availableBalance: new decimal_js_1.default(buyAvailableUsdt).toFixed(8),
                        lockedPrincipal: '0.00000000',
                    },
                });
            }
        }
        const codes = getPriorityDeskOfferCodes(fiatCurrency);
        const effectiveBuyMaxUsdt = Math.min(maxOrderUsdt, buyAvailableUsdt);
        const effectiveSellMaxUsdt = Math.min(maxOrderUsdt, sellAvailableUsdt);
        const buyMinFiat = new decimal_js_1.default(minOrderUsdt).times(updatedConfig.buyPrice).toFixed(2);
        const buyMaxFiat = new decimal_js_1.default(Math.max(effectiveBuyMaxUsdt, 0)).times(updatedConfig.buyPrice).toFixed(2);
        const sellMinFiat = new decimal_js_1.default(minOrderUsdt).times(updatedConfig.sellPrice).toFixed(2);
        const sellMaxFiat = new decimal_js_1.default(Math.max(effectiveSellMaxUsdt, 0)).times(updatedConfig.sellPrice).toFixed(2);
        const buyStatus = enabled && corridor.enabled && corridor.priorityDeskEnabled && buyAvailableUsdt >= minOrderUsdt
            ? client_1.P2POfferStatus.OPEN
            : client_1.P2POfferStatus.PAUSED;
        const sellStatus = enabled && corridor.enabled && corridor.priorityDeskEnabled && sellAvailableUsdt >= minOrderUsdt
            ? client_1.P2POfferStatus.OPEN
            : client_1.P2POfferStatus.PAUSED;
        await Promise.all([
            prisma_1.prisma.p2POffer.upsert({
                where: { offerCode: codes.buyCode },
                update: {
                    userId: treasuryUser.id,
                    price: new decimal_js_1.default(updatedConfig.buyPrice).toFixed(2),
                    totalAmount: new decimal_js_1.default(buyAvailableUsdt).toFixed(8),
                    availableAmount: new decimal_js_1.default(buyAvailableUsdt).toFixed(8),
                    minLimit: buyMinFiat,
                    maxLimit: buyMaxFiat,
                    paymentMethods: JSON.stringify(paymentMethods),
                    paymentTerms: buyTerms,
                    status: buyStatus,
                },
                create: {
                    offerCode: codes.buyCode,
                    userId: treasuryUser.id,
                    side: client_1.P2PSide.BUY,
                    cryptoCurrency: 'USDT',
                    fiatCurrency,
                    price: new decimal_js_1.default(updatedConfig.buyPrice).toFixed(2),
                    totalAmount: new decimal_js_1.default(buyAvailableUsdt).toFixed(8),
                    availableAmount: new decimal_js_1.default(buyAvailableUsdt).toFixed(8),
                    minLimit: buyMinFiat,
                    maxLimit: buyMaxFiat,
                    paymentMethods: JSON.stringify(paymentMethods),
                    paymentTerms: buyTerms,
                    status: buyStatus,
                },
            }),
            prisma_1.prisma.p2POffer.upsert({
                where: { offerCode: codes.sellCode },
                update: {
                    userId: treasuryUser.id,
                    price: new decimal_js_1.default(updatedConfig.sellPrice).toFixed(2),
                    totalAmount: new decimal_js_1.default(sellAvailableUsdt).toFixed(8),
                    availableAmount: new decimal_js_1.default(sellAvailableUsdt).toFixed(8),
                    minLimit: sellMinFiat,
                    maxLimit: sellMaxFiat,
                    paymentMethods: JSON.stringify(paymentMethods),
                    paymentTerms: sellTerms,
                    status: sellStatus,
                },
                create: {
                    offerCode: codes.sellCode,
                    userId: treasuryUser.id,
                    side: client_1.P2PSide.SELL,
                    cryptoCurrency: 'USDT',
                    fiatCurrency,
                    price: new decimal_js_1.default(updatedConfig.sellPrice).toFixed(2),
                    totalAmount: new decimal_js_1.default(sellAvailableUsdt).toFixed(8),
                    availableAmount: new decimal_js_1.default(sellAvailableUsdt).toFixed(8),
                    minLimit: sellMinFiat,
                    maxLimit: sellMaxFiat,
                    paymentMethods: JSON.stringify(paymentMethods),
                    paymentTerms: sellTerms,
                    status: sellStatus,
                },
            }),
        ]);
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'UPDATE_P2P_PRIORITY_DESK_CONFIG',
                entity: 'P2P_PRIORITY_DESK',
                entityId: fiatCurrency,
                details: `Updated Avora Priority P2P Desk (${fiatCurrency}): Mode=${pricingMode}, Enabled=${enabled}, Buy=${updatedConfig.buyPrice}, Sell=${updatedConfig.sellPrice}, BuyAvail=${buyAvailableUsdt} USDT, SellAvail=${sellAvailableUsdt} USDT, Range=${minOrderUsdt}-${maxOrderUsdt} USDT.`,
            },
        })
            .catch(() => { });
        return this.getPriorityDeskAdminView();
    }
    async ensureColumns(tableName, columns) {
        for (const [col, ddl] of columns) {
            const existing = await prisma_1.prisma
                .$queryRawUnsafe(`SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`, tableName, col)
                .catch(() => []);
            const count = Number(existing?.[0]?.cnt || 0);
            if (count === 0) {
                await prisma_1.prisma.$executeRawUnsafe(ddl).catch(() => { });
            }
        }
    }
    /**
     * Non-destructively ensures MySQL ENUMs, P2P columns/tables,
     * and default institutional P2P offers & liquidity balances are synced.
     */
    async ensureP2PReady() {
        if (this.schemaAndOffersEnsured) {
            if (Date.now() - this.lastDefaultOffersSyncAt >= this.DEFAULT_OFFERS_SYNC_TTL_MS) {
                await this.ensureDefaultOffers().catch(() => { });
            }
            return;
        }
        try {
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_transactions\` SET \`type\` = 'ADJUSTMENT' WHERE \`type\` = ''`).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`ALTER TABLE \`diw_transactions\` MODIFY COLUMN \`type\` ENUM('DEPOSIT','PACKAGE_PURCHASE','MONTHLY_RETURN','PRINCIPAL_RELEASE','WITHDRAWAL_REQUEST','WITHDRAWAL_SETTLEMENT','P2P_TRANSFER_OUT','P2P_TRANSFER_IN','EXCHANGE_BUY','EXCHANGE_SELL','CARD_PAYMENT','OTC_DEPOSIT_LOCK','OTC_DEPOSIT_REFUND','P2P_DEPOSIT_LOCK','P2P_DEPOSIT_REFUND','OTC_TRADE','GLOBAL_TRANSFER_OUT','GLOBAL_TRANSFER_FEE','INVESTMENT_ALLOCATION','INVESTMENT_FEE','INVESTMENT_PROFIT_SHARE','INVESTMENT_DISTRIBUTION','FEE','ADJUSTMENT','REVERSAL') NOT NULL`).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`ALTER TABLE \`diw_transactions\` MODIFY COLUMN \`status\` ENUM('PENDING','PROCESSING','COMPLETED','FAILED','CANCELLED','APPROVED','DECLINED','REVERSED') NOT NULL DEFAULT 'PENDING'`).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`ALTER TABLE \`diw_ledger_journals\` MODIFY COLUMN \`referenceType\` ENUM('DEPOSIT','PACKAGE_PURCHASE','MONTHLY_RETURN','PRINCIPAL_RELEASE','WITHDRAWAL_REQUEST','WITHDRAWAL_SETTLEMENT','WITHDRAWAL_REJECTED','P2P_TRANSFER','P2P_ESCROW_LOCK','P2P_ESCROW_RELEASE','EXCHANGE_BUY','EXCHANGE_SELL','OTC_DEPOSIT_LOCK','OTC_DEPOSIT_REFUND','P2P_DEPOSIT_LOCK','P2P_DEPOSIT_REFUND','OTC_TRADE_SETTLEMENT','GLOBAL_TRANSFER','INVESTMENT_ALLOCATION','INVESTMENT_PROFIT_SHARE','INVESTMENT_DISTRIBUTION','FEE','ADJUSTMENT','REVERSAL') NOT NULL`).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`ALTER TABLE \`diw_p2p_orders\` MODIFY COLUMN \`status\` ENUM('PENDING','ACCEPTED','PENDING_PAYMENT','PAYMENT_SENT','SELLER_CONFIRMING','COMPLETED','DISPUTED','CANCELLED','EXPIRED','DECLINED','FROZEN') NOT NULL DEFAULT 'PENDING'`).catch(() => { });
            await this.ensureColumns('diw_users', [
                ['displayName', 'ALTER TABLE `diw_users` ADD COLUMN `displayName` VARCHAR(50) NULL UNIQUE'],
                ['p2pBlocked', 'ALTER TABLE `diw_users` ADD COLUMN `p2pBlocked` BOOLEAN NOT NULL DEFAULT false'],
                ['p2pBlockedReason', 'ALTER TABLE `diw_users` ADD COLUMN `p2pBlockedReason` VARCHAR(500) NULL'],
                ['p2pBlockedAt', 'ALTER TABLE `diw_users` ADD COLUMN `p2pBlockedAt` DATETIME(3) NULL'],
                ['credibilityLevel', "ALTER TABLE `diw_users` ADD COLUMN `credibilityLevel` VARCHAR(20) NOT NULL DEFAULT 'BRONZE'"],
                ['customCompletedOrders', 'ALTER TABLE `diw_users` ADD COLUMN `customCompletedOrders` INT NULL'],
                ['customRating', 'ALTER TABLE `diw_users` ADD COLUMN `customRating` DECIMAL(3, 2) NULL'],
                ['customMemberSince', 'ALTER TABLE `diw_users` ADD COLUMN `customMemberSince` VARCHAR(100) NULL'],
                ['credibilityNote', 'ALTER TABLE `diw_users` ADD COLUMN `credibilityNote` VARCHAR(500) NULL'],
                ['credibilityUpdatedAt', 'ALTER TABLE `diw_users` ADD COLUMN `credibilityUpdatedAt` DATETIME(3) NULL'],
                ['credibilityUpdatedBy', 'ALTER TABLE `diw_users` ADD COLUMN `credibilityUpdatedBy` VARCHAR(191) NULL'],
            ]);
            await this.ensureColumns('diw_p2p_offers', [
                ['paymentDetails', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `paymentDetails` TEXT NULL'],
                ['locationCountry', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `locationCountry` VARCHAR(100) NULL'],
                ['locationCity', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `locationCity` VARCHAR(100) NULL'],
            ]);
            // Repair legacy ads created with the old hardcoded 50..1000 default fiat limits on high-unit-rate currencies (e.g. INR/LKR)
            await prisma_1.prisma.$executeRawUnsafe(`UPDATE \`diw_p2p_offers\`
         SET \`maxLimit\` = ROUND(\`totalAmount\` * \`price\`, 2)
         WHERE \`minLimit\` = 50 AND \`maxLimit\` = 1000 AND (\`totalAmount\` * \`price\`) > 2000`).catch(() => { });
            await this.ensureColumns('diw_p2p_orders', [
                ['cryptoCurrency', "ALTER TABLE `diw_p2p_orders` ADD COLUMN `cryptoCurrency` VARCHAR(10) NOT NULL DEFAULT 'USDT'"],
                ['fiatCurrency', "ALTER TABLE `diw_p2p_orders` ADD COLUMN `fiatCurrency` VARCHAR(10) NOT NULL DEFAULT 'USD'"],
                ['selectedPaymentMethod', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `selectedPaymentMethod` VARCHAR(120) NULL'],
                ['paymentReference', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `paymentReference` VARCHAR(191) NULL'],
                ['acceptedAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `acceptedAt` DATETIME(3) NULL'],
                ['acceptExpiresAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `acceptExpiresAt` DATETIME(3) NULL'],
                ['paymentExpiresAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `paymentExpiresAt` DATETIME(3) NULL'],
                ['paidAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `paidAt` DATETIME(3) NULL'],
                ['sellerConfirmDeadlineAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `sellerConfirmDeadlineAt` DATETIME(3) NULL'],
                ['disputedAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `disputedAt` DATETIME(3) NULL'],
                ['disputeDeadlineAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `disputeDeadlineAt` DATETIME(3) NULL'],
                ['disputedBy', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `disputedBy` VARCHAR(36) NULL'],
                ['cancelledBy', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `cancelledBy` VARCHAR(36) NULL'],
                ['cancelReason', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `cancelReason` TEXT NULL'],
                ['isFrozen', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `isFrozen` BOOLEAN NOT NULL DEFAULT false'],
                ['frozenReason', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `frozenReason` TEXT NULL'],
                ['platformFeePct', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `platformFeePct` DECIMAL(10,4) NOT NULL DEFAULT 0.0000'],
                ['platformFeeAmount', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `platformFeeAmount` DECIMAL(20,8) NOT NULL DEFAULT 0.00000000'],
                ['completedAt', 'ALTER TABLE `diw_p2p_orders` ADD COLUMN `completedAt` DATETIME(3) NULL'],
            ]);
            await this.ensureColumns('diw_p2p_messages', [
                ['attachmentUrl', 'ALTER TABLE `diw_p2p_messages` ADD COLUMN `attachmentUrl` VARCHAR(500) NULL'],
            ]);
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_p2p_reviews\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`orderId\` VARCHAR(191) NOT NULL,
          \`reviewerId\` VARCHAR(191) NOT NULL,
          \`revieweeId\` VARCHAR(191) NOT NULL,
          \`rating\` INT NOT NULL DEFAULT 5,
          \`isPositive\` BOOLEAN NOT NULL DEFAULT true,
          \`comment\` VARCHAR(500) NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          UNIQUE INDEX \`diw_p2p_reviews_orderId_reviewerId_key\` (\`orderId\`, \`reviewerId\`),
          INDEX \`diw_p2p_reviews_revieweeId_createdAt_idx\` (\`revieweeId\`, \`createdAt\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `).catch(() => { });
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_user_notifications\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`userId\` VARCHAR(191) NOT NULL,
          \`category\` VARCHAR(30) NOT NULL DEFAULT 'TRANSACTION',
          \`type\` VARCHAR(60) NOT NULL,
          \`severity\` VARCHAR(20) NOT NULL DEFAULT 'INFO',
          \`title\` VARCHAR(180) NOT NULL,
          \`message\` TEXT NOT NULL,
          \`referenceCode\` VARCHAR(60) NULL,
          \`amount\` VARCHAR(40) NULL,
          \`currency\` VARCHAR(16) NULL,
          \`status\` VARCHAR(40) NULL,
          \`actionUrl\` VARCHAR(255) NOT NULL DEFAULT '/p2p',
          \`actionLabel\` VARCHAR(60) NOT NULL DEFAULT 'Open P2P',
          \`isRead\` BOOLEAN NOT NULL DEFAULT false,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          INDEX \`diw_user_notifications_userId_isRead_createdAt_idx\` (\`userId\`, \`isRead\`, \`createdAt\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `).catch(() => { });
            await this.ensureColumns('diw_users', [
                ['p2pOnboardingStatus', "ALTER TABLE `diw_users` ADD COLUMN `p2pOnboardingStatus` VARCHAR(30) NOT NULL DEFAULT 'NOT_APPLIED'"],
                ['isAvailable', 'ALTER TABLE `diw_users` ADD COLUMN `isAvailable` BOOLEAN NOT NULL DEFAULT true'],
                ['availabilityUpdatedAt', 'ALTER TABLE `diw_users` ADD COLUMN `availabilityUpdatedAt` DATETIME(3) NULL'],
            ]);
            await this.ensureColumns('diw_p2p_offers', [
                ['isSponsored', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `isSponsored` BOOLEAN NOT NULL DEFAULT false'],
                ['promotionTier', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `promotionTier` VARCHAR(30) NULL'],
                ['promotionPriority', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `promotionPriority` INT NOT NULL DEFAULT 0'],
                ['promotionFeePaid', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `promotionFeePaid` DECIMAL(20,8) NOT NULL DEFAULT 0.00000000'],
                ['promotedAt', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `promotedAt` DATETIME(3) NULL'],
                ['promotedUntil', 'ALTER TABLE `diw_p2p_offers` ADD COLUMN `promotedUntil` DATETIME(3) NULL'],
            ]);
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`diw_p2p_applications\` (
          \`id\` VARCHAR(191) NOT NULL,
          \`applicationCode\` VARCHAR(30) NOT NULL,
          \`userId\` VARCHAR(191) NOT NULL,
          \`applicationType\` VARCHAR(30) NOT NULL DEFAULT 'TRADER_AND_MERCHANT',
          \`status\` VARCHAR(30) NOT NULL DEFAULT 'PENDING',
          \`sourceOfFunds\` VARCHAR(120) NOT NULL,
          \`sourceOfFundsDetails\` TEXT NOT NULL,
          \`tradingExperience\` VARCHAR(120) NOT NULL,
          \`expectedMonthlyVolume\` VARCHAR(60) NOT NULL,
          \`paymentMethodsPlanned\` TEXT NOT NULL,
          \`documentUrls\` TEXT NOT NULL,
          \`additionalNotes\` TEXT NULL,
          \`kycStatusSnapshot\` VARCHAR(30) NOT NULL DEFAULT 'NOT_STARTED',
          \`reviewedBy\` VARCHAR(191) NULL,
          \`reviewedByEmail\` VARCHAR(191) NULL,
          \`reviewedAt\` DATETIME(3) NULL,
          \`reviewNotes\` TEXT NULL,
          \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (\`id\`),
          UNIQUE INDEX \`diw_p2p_applications_applicationCode_key\` (\`applicationCode\`),
          INDEX \`diw_p2p_applications_userId_status_createdAt_idx\` (\`userId\`, \`status\`, \`createdAt\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `).catch(() => { });
            // Preserve pre-existing active merchants & institutional house desks on migration
            await prisma_1.prisma.$executeRawUnsafe(`
        UPDATE \`diw_users\`
        SET \`p2pOnboardingStatus\` = 'APPROVED'
        WHERE \`p2pOnboardingStatus\` = 'NOT_APPLIED'
          AND (
            \`isP2pMerchant\` = true
            OR LOWER(\`email\`) IN ('treasury@avorabank.com', 'tbilisi-desk@avorabank.com', 'colombo.otc@avorabank.com')
          )
      `).catch(() => { });
            // Backfill historical order fiatCurrency/cryptoCurrency from offer
            await prisma_1.prisma.$executeRawUnsafe(`
        UPDATE \`diw_p2p_orders\` o
        JOIN \`diw_p2p_offers\` off ON o.\`offerId\` = off.\`id\`
        SET o.\`fiatCurrency\` = off.\`fiatCurrency\`, o.\`cryptoCurrency\` = off.\`cryptoCurrency\`
        WHERE o.\`fiatCurrency\` = 'USD' AND off.\`fiatCurrency\` <> 'USD'
      `).catch(() => { });
            await this.ensureDefaultOffers();
            this.schemaAndOffersEnsured = true;
        }
        catch (err) {
            console.warn('[P2P] ensureP2PReady warning:', err);
        }
    }
    getFiatSymbol(currency) {
        return (0, p2p_helpers_1.getFiatSymbol)(currency);
    }
    getStatusBadge(status, isSeller, isFrozen, canAccept) {
        if (isFrozen || status === client_1.P2POrderStatus.FROZEN) {
            return 'Frozen by Compliance';
        }
        if (status === client_1.P2POrderStatus.PENDING) {
            return canAccept ?? isSeller ? 'Action Needed: Accept or Decline' : 'Waiting for Counterparty to Accept';
        }
        if (status === client_1.P2POrderStatus.ACCEPTED || status === client_1.P2POrderStatus.PENDING_PAYMENT) {
            return isSeller ? 'Accepted • Waiting for Buyer Payment' : 'Accepted • Please Pay Seller';
        }
        if (status === client_1.P2POrderStatus.PAYMENT_SENT) {
            return isSeller ? 'Payment Made • Please Confirm & Release' : 'Payment Made • Waiting for Seller Release';
        }
        if (status === client_1.P2POrderStatus.SELLER_CONFIRMING) {
            return 'Seller Confirming Receipt';
        }
        if (status === client_1.P2POrderStatus.DISPUTED) {
            return 'In Dispute (Admin Reviewing)';
        }
        if (status === client_1.P2POrderStatus.COMPLETED) {
            return 'Completed • Crypto Released';
        }
        if (status === client_1.P2POrderStatus.CANCELLED) {
            return 'Cancelled';
        }
        if (status === client_1.P2POrderStatus.DECLINED) {
            return 'Declined by Seller';
        }
        if (status === client_1.P2POrderStatus.EXPIRED) {
            return 'Expired (Timed Out)';
        }
        return status;
    }
    safeParsePaymentMethods(raw) {
        return (0, p2p_helpers_1.safeParsePaymentMethods)(raw);
    }
    resolveActiveTimer(o) {
        if (o.isFrozen || o.status === client_1.P2POrderStatus.FROZEN) {
            return { timerExpiresAt: null, timerLabel: 'Trade frozen pending compliance check' };
        }
        if (o.status === client_1.P2POrderStatus.PENDING) {
            const exp = o.acceptExpiresAt
                ? new Date(o.acceptExpiresAt)
                : new Date(new Date(o.createdAt).getTime() + p2p_helpers_1.P2P_TIMERS.ACCEPT_MINUTES * 60 * 1000);
            return { timerExpiresAt: exp.toISOString(), timerLabel: 'Seller Accept / Decline Deadline' };
        }
        if (o.status === client_1.P2POrderStatus.ACCEPTED || o.status === client_1.P2POrderStatus.PENDING_PAYMENT) {
            const base = o.acceptedAt ? new Date(o.acceptedAt) : new Date(o.createdAt);
            const exp = o.paymentExpiresAt
                ? new Date(o.paymentExpiresAt)
                : new Date(base.getTime() + p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES * 60 * 1000);
            return { timerExpiresAt: exp.toISOString(), timerLabel: 'Buyer Payment Window' };
        }
        if (o.status === client_1.P2POrderStatus.PAYMENT_SENT || o.status === client_1.P2POrderStatus.SELLER_CONFIRMING) {
            const base = o.paidAt ? new Date(o.paidAt) : new Date(o.updatedAt || o.createdAt);
            const exp = o.sellerConfirmDeadlineAt
                ? new Date(o.sellerConfirmDeadlineAt)
                : new Date(base.getTime() + p2p_helpers_1.P2P_TIMERS.SELLER_CONFIRM_MINUTES * 60 * 1000);
            return { timerExpiresAt: exp.toISOString(), timerLabel: 'Seller Release Window (Escalates to Dispute on timeout)' };
        }
        if (o.status === client_1.P2POrderStatus.DISPUTED) {
            const base = o.disputedAt ? new Date(o.disputedAt) : new Date(o.updatedAt || o.createdAt);
            const exp = o.disputeDeadlineAt
                ? new Date(o.disputeDeadlineAt)
                : new Date(base.getTime() + p2p_helpers_1.P2P_TIMERS.DISPUTE_SLA_MINUTES * 60 * 1000);
            return { timerExpiresAt: exp.toISOString(), timerLabel: '180-Min Dispute Settlement SLA' };
        }
        return { timerExpiresAt: null, timerLabel: null };
    }
    formatOrderForUser(o, userId, statsMap) {
        const isSeller = o.sellerId === userId;
        const acceptorUserId = o.offer?.userId || o.sellerId;
        const isOfferMaker = acceptorUserId === userId;
        const canAcceptDecline = o.status === client_1.P2POrderStatus.PENDING && !o.isFrozen && isOfferMaker;
        const counterparty = isSeller ? o.buyer : o.seller;
        const side = isSeller ? 'Sell' : 'Buy';
        const fiatCurrency = (o.fiatCurrency || o.offer?.fiatCurrency || 'USD').toUpperCase();
        const cryptoCurrency = (o.cryptoCurrency || o.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const fiatSymbol = this.getFiatSymbol(fiatCurrency);
        const statusBadge = this.getStatusBadge(o.status, isSeller, o.isFrozen, isOfferMaker);
        const d = new Date(o.createdAt);
        const formattedDate = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
        const { timerExpiresAt, timerLabel } = this.resolveActiveTimer(o);
        const lastMsg = Array.isArray(o.messages) && o.messages.length > 0 ? o.messages[0]?.message : '[System] Escrow Locked';
        // Stage-gate: reveal seller payment instructions ONLY after seller accepted (not while PENDING)
        const stageUnlockedForPayment = [
            client_1.P2POrderStatus.ACCEPTED,
            client_1.P2POrderStatus.PENDING_PAYMENT,
            client_1.P2POrderStatus.PAYMENT_SENT,
            client_1.P2POrderStatus.SELLER_CONFIRMING,
            client_1.P2POrderStatus.DISPUTED,
            client_1.P2POrderStatus.COMPLETED,
            client_1.P2POrderStatus.FROZEN,
        ].includes(o.status);
        const cpName = counterparty
            ? `${counterparty.firstName || ''} ${counterparty.lastName || ''}`.trim() ||
                counterparty.email?.split('@')[0] ||
                'Trader'
            : 'Avora Counterparty';
        const cpAvatar = (counterparty?.firstName || counterparty?.email || 'T')[0].toUpperCase();
        const cpStats = counterparty?.id && statsMap ? statsMap.get(counterparty.id) : undefined;
        const myReview = Array.isArray(o.reviews) ? o.reviews.find((r) => r.reviewerId === userId) || null : null;
        return {
            id: o.id,
            orderCode: o.orderCode,
            side,
            cryptoCurrency,
            fiatCurrency,
            fiatSymbol,
            fiatAmount: new decimal_js_1.default(o.fiatAmount.toString()).toFixed(2),
            price: new decimal_js_1.default(o.price.toString()).toFixed(2),
            cryptoAmount: (0, p2p_helpers_1.formatCryptoAmount)(o.cryptoAmount, cryptoCurrency),
            selectedPaymentMethod: o.selectedPaymentMethod || this.safeParsePaymentMethods(o.offer?.paymentMethods)[0] || 'Bank Transfer',
            availablePaymentMethods: this.safeParsePaymentMethods(o.offer?.paymentMethods),
            paymentTerms: o.offer?.paymentTerms || null,
            paymentDetails: stageUnlockedForPayment ? (o.offer?.paymentDetails || null) : null,
            paymentDetailsUnlocked: stageUnlockedForPayment,
            status: o.status,
            statusBadge,
            isSeller,
            isOfferMaker,
            canAcceptDecline,
            isFrozen: Boolean(o.isFrozen),
            frozenReason: o.frozenReason || null,
            paymentProofUrl: o.paymentProofUrl || undefined,
            paymentReference: o.paymentReference || null,
            acceptedAt: o.acceptedAt || null,
            acceptExpiresAt: o.acceptExpiresAt || null,
            paymentExpiresAt: o.paymentExpiresAt || null,
            paidAt: o.paidAt || null,
            sellerConfirmDeadlineAt: o.sellerConfirmDeadlineAt || null,
            disputedAt: o.disputedAt || null,
            disputeDeadlineAt: o.disputeDeadlineAt || null,
            disputedBy: o.disputedBy || null,
            disputeReason: o.disputeReason || null,
            cancelledBy: o.cancelledBy || null,
            cancelReason: o.cancelReason || null,
            completedAt: o.completedAt || null,
            hasReviewed: Boolean(myReview),
            myReview,
            counterparty: {
                id: counterparty?.id || '',
                name: cpName,
                avatar: cpAvatar,
                online: counterparty?.isAvailable !== false,
                isOnline: counterparty?.isAvailable !== false,
                isOffline: counterparty?.isAvailable === false,
                isVerified: counterparty?.kycStatus === 'APPROVED',
                isP2pMerchant: Boolean(counterparty?.isP2pMerchant),
                totalOrders: cpStats?.totalOrders ?? 0,
                completedOrders: cpStats?.completedOrders ?? 0,
                completionRate: cpStats?.completionRate ?? 'New Trader',
                avgRating: cpStats?.avgRating ?? null,
                reputationTier: cpStats?.reputationTier ?? 'STANDARD',
            },
            formattedDate,
            createdAt: o.createdAt,
            timerExpiresAt,
            timerLabel,
            lastMessage: lastMsg,
        };
    }
    /**
     * Ensure institutional payee & liquidity accounts exist so saved payees, QR transfers, and P2P offers always resolve
     */
    async ensureInstitutionalPayees(force = false) {
        if (this.institutionalPayeesEnsured && !force)
            return;
        const payees = [
            {
                email: 'treasury@avorabank.com',
                firstName: 'Avora Institutional',
                lastName: 'Treasury',
            },
            {
                email: 'tbilisi-desk@avorabank.com',
                firstName: 'Tbilisi Cash',
                lastName: 'Liquidity Desk',
            },
            {
                email: 'colombo.otc@avorabank.com',
                firstName: 'Colombo Central',
                lastName: 'Liquidity Desk',
            },
        ];
        for (const p of payees) {
            try {
                const upserted = await prisma_1.prisma.user.upsert({
                    where: { email: p.email },
                    update: { status: 'ACTIVE', kycStatus: 'APPROVED', isP2pMerchant: true },
                    create: {
                        email: p.email,
                        passwordHash: '$2a$12$eImiTXuWVxfM37uY4JANjQ==',
                        firstName: p.firstName,
                        lastName: p.lastName,
                        role: 'USER',
                        status: 'ACTIVE',
                        kycStatus: 'APPROVED',
                        emailVerified: true,
                        isP2pMerchant: true,
                        p2pDepositLocked: new decimal_js_1.default('50.00'),
                    },
                });
                const wallet = await ledger_service_1.ledgerService.ensureWallet(upserted.id);
                for (const currency of ['USDT', 'USD', 'USDC', 'BTC', 'ETH']) {
                    const targetAmt = currency === 'BTC' ? '10.00000000' : currency === 'ETH' ? '250.00000000' : '500000.00000000';
                    const bal = await prisma_1.prisma.walletBalance.findUnique({
                        where: { walletId_currency: { walletId: wallet.id, currency } },
                    });
                    if (!bal) {
                        await prisma_1.prisma.walletBalance.create({
                            data: {
                                walletId: wallet.id,
                                currency,
                                availableBalance: targetAmt,
                                lockedPrincipal: '0.00000000',
                                pendingSettlement: '0.00000000',
                            },
                        });
                    }
                    else if (new decimal_js_1.default(bal.availableBalance.toString()).lessThan(targetAmt)) {
                        await prisma_1.prisma.walletBalance.update({
                            where: { id: bal.id },
                            data: { availableBalance: targetAmt },
                        });
                    }
                }
            }
            catch {
                // Ignore race condition
            }
        }
        this.institutionalPayeesEnsured = true;
    }
    /**
     * Recipient preview lookup for transfer confirmation modal
     * Safeguards:
     * 1. Blocks self-transfers
     * 2. Masks recipient email for privacy
     * 3. Confirms recipient exists and is active
     * 4. Supports Account Number (AVR-XXXX-XXXX), Wallet Address (0xAvora...), QR URI, or registered email
     */
    async lookupRecipient(senderUserId, identifier) {
        let cleanId = (identifier || '').trim();
        if (!cleanId) {
            throw new Error('Recipient Account Number, Wallet Address, or email is required');
        }
        // Parse avora:transfer?to=...&address=...&email=... QR URI if pasted
        if (cleanId.toLowerCase().startsWith('avora:transfer')) {
            try {
                const queryPart = cleanId.split('?')[1] || '';
                const params = new URLSearchParams(queryPart);
                cleanId =
                    params.get('email') ||
                        params.get('to') ||
                        params.get('address') ||
                        cleanId;
            }
            catch {
                // Keep original string if parsing fails
            }
        }
        // Map well-known institutional account aliases
        const aliasMap = {
            'AVR-1000-0001': 'treasury@avorabank.com',
            'AVR-2000-0002': 'tbilisi-desk@avorabank.com',
            'AVR-3000-0003': 'colombo.otc@avorabank.com',
        };
        const resolvedEmailOrId = aliasMap[cleanId.toUpperCase()] || cleanId;
        let recipient = await prisma_1.prisma.user.findFirst({
            where: {
                OR: [
                    { email: resolvedEmailOrId.toLowerCase() },
                    { id: resolvedEmailOrId },
                ],
            },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                displayName: true,
                status: true,
                kycStatus: true,
            },
        });
        if (!recipient && (cleanId.toUpperCase().startsWith('AVR-') || cleanId.toLowerCase().startsWith('0xavora'))) {
            const allUsers = await prisma_1.prisma.user.findMany({
                select: { id: true, email: true, firstName: true, lastName: true, displayName: true, status: true, kycStatus: true },
            });
            const upperTarget = cleanId.toUpperCase();
            const lowerTarget = cleanId.toLowerCase();
            recipient =
                allUsers.find((u) => {
                    const accNum = generateAvoraAccountNumber(u.id).toUpperCase();
                    const walletAddr = `0xavora${u.id.replace(/-/g, '').slice(0, 34).toLowerCase()}`;
                    return accNum === upperTarget || walletAddr === lowerTarget;
                }) || null;
        }
        if (!recipient) {
            throw new Error('Recipient not found. Please verify the Avora Account Number or email.');
        }
        if (recipient.id === senderUserId) {
            throw new Error('Self-transfer is prohibited. You cannot transfer funds to your own account.');
        }
        if (recipient.status !== 'ACTIVE') {
            throw new Error('Recipient account is not active or suspended.');
        }
        // Mask email for security/privacy (e.g. j***n@domain.com)
        const emailParts = recipient.email.split('@');
        const userPart = emailParts[0];
        const domainPart = emailParts[1] || '';
        let maskedUser = userPart;
        if (userPart.length > 2) {
            maskedUser = `${userPart[0]}***${userPart[userPart.length - 1]}`;
        }
        else {
            maskedUser = `${userPart[0]}***`;
        }
        const emailMasked = `${maskedUser}@${domainPart}`;
        const fullName = `${recipient.firstName || ''} ${recipient.lastName || ''}`.trim() || 'Verified User';
        return {
            recipientId: recipient.id,
            emailMasked,
            fullName,
            accountNumber: generateAvoraAccountNumber(recipient.id),
            kycStatus: recipient.kycStatus,
        };
    }
    /**
     * Execute instant internal P2P balance transfer
     * Enforces:
     * 1. 24h Security Cooldown after password reset/change
     * 2. 2FA verification if sender has 2FA enabled
     * 3. Self-transfer block
     * 4. Daily velocity limit ($5,000 USD / 24h)
     * 5. Atomic double-entry ledger debit & credit
     */
    async executeTransfer(senderUserId, params) {
        const amountDec = new decimal_js_1.default(params.amount.toString());
        const currency = params.currency || 'USD';
        if (amountDec.lessThanOrEqualTo(0)) {
            throw new Error('Transfer amount must be strictly greater than 0');
        }
        // 1. Enforce 24h credential update cooldown
        await auth_service_1.authService.checkWithdrawalLock(senderUserId);
        // 2. Enforce 2FA verification if sender has 2FA enabled
        await auth_service_1.authService.verify2faForUser(senderUserId, params.twoFactorCode);
        // 3. Lookup & validate recipient
        const recipientLookup = await this.lookupRecipient(senderUserId, params.recipientIdentifier);
        const recipient = await prisma_1.prisma.user.findUnique({
            where: { id: recipientLookup.recipientId },
        });
        if (!recipient)
            throw new Error('Recipient user not found');
        const sender = await prisma_1.prisma.user.findUnique({
            where: { id: senderUserId },
        });
        if (!sender)
            throw new Error('Sender user not found');
        if (sender.status !== 'ACTIVE') {
            throw new Error('Your account is currently suspended or locked.');
        }
        if (sender.p2pBlocked) {
            throw new Error(`Your P2P trading access is restricted${sender.p2pBlockedReason ? `: ${sender.p2pBlockedReason}` : '. Contact compliance support.'}`);
        }
        // 4. Enforce Minimum Transfer Limit (Admin-configurable, Default: $10 USD equiv) & Daily Velocity Limit ($5,000 USD equiv / 24h)
        const [minTransferSetting, dailyLimitSetting, liveRates] = await Promise.all([
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'p2p_min_transfer_usd' } }).catch(() => null),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'p2p_daily_limit_usd' } }).catch(() => null),
            rate_service_1.rateService.getLiveRates().catch(() => ({ rates: { USD: 1, USDT: 1, USDC: 1 } })),
        ]);
        const minTransferUsd = new decimal_js_1.default(minTransferSetting?.value || '10');
        const maxDailyLimit = new decimal_js_1.default(dailyLimitSetting?.value || '5000');
        const toUsdDec = (amt, cur) => {
            const upper = (cur || 'USD').toUpperCase();
            if (upper === 'USD' || upper === 'USDT' || upper === 'USDC')
                return amt;
            const rate = liveRates.rates[upper];
            return rate && rate > 0 ? amt.dividedBy(new decimal_js_1.default(rate)) : amt;
        };
        const amountUsdDec = toUsdDec(amountDec, currency);
        if (minTransferUsd.greaterThan(0) && amountUsdDec.plus('0.0001').lessThan(minTransferUsd)) {
            const err = new Error(`Minimum transfer limit is $${minTransferUsd.toFixed(2)} USD equivalent. Please enter at least $${minTransferUsd.toFixed(2)} USD.`);
            err.statusCode = 400;
            throw err;
        }
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const recentTransfers = await prisma_1.prisma.transaction.findMany({
            where: {
                userId: senderUserId,
                type: client_1.TransactionType.P2P_TRANSFER_OUT,
                status: client_1.TransactionStatus.COMPLETED,
                createdAt: { gte: oneDayAgo },
            },
            select: { amount: true, currency: true },
        });
        const dailyTransferred = recentTransfers.reduce((sum, tx) => sum.plus(toUsdDec(new decimal_js_1.default(tx.amount.toString()), tx.currency)), new decimal_js_1.default(0));
        if (dailyTransferred.plus(amountUsdDec).greaterThan(maxDailyLimit)) {
            const remainingLimit = decimal_js_1.default.max(0, maxDailyLimit.minus(dailyTransferred));
            throw new Error(`Daily P2P transfer velocity limit ($${maxDailyLimit.toFixed(2)} USD) exceeded. You have transferred $${dailyTransferred.toFixed(2)} USD equivalent in the last 24 hours. Remaining limit: $${remainingLimit.toFixed(2)} USD.`);
        }
        const referenceCode = `P2P-${Date.now().toString().slice(-6)}${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
        const idempotencyKey = `P2P-XFER-${senderUserId}-${referenceCode}`;
        // Ensure both wallets before starting interactive transaction
        const senderWallet = await ledger_service_1.ledgerService.ensureWallet(senderUserId);
        const recipientWallet = await ledger_service_1.ledgerService.ensureWallet(recipient.id);
        // 5. Execute Atomic Double-Entry Ledger Transfer
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            // Row-level lock balances in deterministic wallet ID order to prevent deadlocks
            let senderLockedBal;
            let recLockedBal;
            if (senderWallet.id <= recipientWallet.id) {
                senderLockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, senderWallet.id, currency);
                recLockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, recipientWallet.id, currency);
            }
            else {
                recLockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, recipientWallet.id, currency);
                senderLockedBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, senderWallet.id, currency);
            }
            const senderAvail = new decimal_js_1.default(senderLockedBal.availableBalance.toString());
            const recAvail = new decimal_js_1.default(recLockedBal.availableBalance.toString());
            if (senderAvail.lessThan(amountDec)) {
                throw new Error(`Insufficient available balance ($${senderAvail.toFixed(2)} ${currency}). Requested: $${amountDec.toFixed(2)} ${currency}`);
            }
            const newSenderAvail = senderAvail.minus(amountDec);
            const newRecAvail = recAvail.plus(amountDec);
            // Update balances
            await tx.walletBalance.update({
                where: { id: senderLockedBal.id },
                data: { availableBalance: newSenderAvail.toFixed(8) },
            });
            await tx.walletBalance.update({
                where: { id: recLockedBal.id },
                data: { availableBalance: newRecAvail.toFixed(8) },
            });
            // Record balanced double-entry journal: Debit Sender Liability, Credit Recipient Liability
            const upperXferCur = (currency || 'USD').toUpperCase();
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey,
                referenceType: client_1.JournalReferenceType.P2P_TRANSFER,
                referenceId: referenceCode,
                notes: params.notes || `P2P Transfer from ${sender.email} to ${recipient.email}`,
                createdBy: senderUserId,
                entries: [
                    {
                        accountId: `USER_AVAILABLE_${upperXferCur}`,
                        userId: senderUserId,
                        direction: 'DEBIT',
                        amount: amountDec.toFixed(8),
                        currency: upperXferCur,
                    },
                    {
                        accountId: `USER_AVAILABLE_${upperXferCur}`,
                        userId: recipient.id,
                        direction: 'CREDIT',
                        amount: amountDec.toFixed(8),
                        currency: upperXferCur,
                    },
                ],
            });
            // Record sender transaction
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-OUT-${referenceCode}`,
                    userId: senderUserId,
                    type: client_1.TransactionType.P2P_TRANSFER_OUT,
                    amount: amountDec.toFixed(8),
                    currency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: senderAvail.toFixed(8),
                    balanceAfter: newSenderAvail.toFixed(8),
                    settlementReference: referenceCode,
                    createdBy: senderUserId,
                    idempotencyKey: `${idempotencyKey}-OUT`,
                    notes: `Sent to ${recipientLookup.fullName} (${recipientLookup.emailMasked}). Note: ${params.notes || 'None'}`,
                },
            });
            // Record recipient transaction
            await tx.transaction.create({
                data: {
                    transactionCode: `TX-IN-${referenceCode}`,
                    userId: recipient.id,
                    type: client_1.TransactionType.P2P_TRANSFER_IN,
                    amount: amountDec.toFixed(8),
                    currency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: recAvail.toFixed(8),
                    balanceAfter: newRecAvail.toFixed(8),
                    settlementReference: referenceCode,
                    createdBy: senderUserId,
                    idempotencyKey: `${idempotencyKey}-IN`,
                    notes: `Received from ${sender.firstName || 'Investor'} (${sender.email.split('@')[0]}***). Note: ${params.notes || 'None'}`,
                },
            });
            const dp = ['BTC', 'ETH'].includes(currency.toUpperCase()) ? 8 : 2;
            return {
                referenceCode,
                amount: amountDec.toFixed(dp),
                currency,
                recipient: recipientLookup,
                balanceAfter: newSenderAvail.toFixed(dp),
            };
        }, { timeout: 30000, maxWait: 10000 });
        // 6. Asynchronous email notifications (non-blocking)
        const dpFmt = ['BTC', 'ETH'].includes(currency.toUpperCase()) ? 6 : 2;
        notification_provider_1.notificationService.sendEmail({
            to: sender.email,
            subject: `P2P Transfer Sent - ${referenceCode}`,
            html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h3>Transfer Sent</h3>
          <p>You have sent <strong>${amountDec.toFixed(dpFmt)} ${currency}</strong> to <strong>${recipientLookup.fullName}</strong> (${recipientLookup.emailMasked}).</p>
          <p>Reference: <strong>${referenceCode}</strong></p>
        </div>
      `,
        }).catch(() => { });
        notification_provider_1.notificationService.sendEmail({
            to: recipient.email,
            subject: `P2P Funds Received - ${referenceCode}`,
            html: `
        <div style="font-family: sans-serif; padding: 20px;">
          <h3>Funds Received</h3>
          <p>You received <strong>${amountDec.toFixed(dpFmt)} ${currency}</strong> in your platform wallet.</p>
          <p>Reference: <strong>${referenceCode}</strong></p>
        </div>
      `,
        }).catch(() => { });
        notification_provider_1.notificationService.sendAdminAlert(`Avora User P2P Transfer [${referenceCode}]`, `${sender.email} sent ${amountDec.toFixed(dpFmt)} ${currency} to ${recipient.email} (${recipientLookup.fullName}).`, { referenceCode, senderEmail: sender.email, recipientEmail: recipient.email, amount: amountDec.toFixed(dpFmt), currency }).catch(() => { });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode,
            userId: senderUserId,
            userEmail: sender.email,
            userName: `${sender.firstName || ''} ${sender.lastName || ''}`.trim() || sender.email,
            category: 'P2P',
            action: 'TRANSFER',
            asset: currency,
            amount: amountDec.toFixed(dpFmt),
            feeAmount: '0.00',
            feeCurrency: currency,
            status: 'COMPLETED',
            paymentStatus: 'SETTLED',
            lifecycleStage: 'P2P Instant Transfer Completed',
            balanceDelta: `-${amountDec.toFixed(dpFmt)} ${currency} (${sender.email}) → +${amountDec.toFixed(dpFmt)} ${currency} (${recipient.email})`,
            paymentMethod: 'P2P_INTERNAL',
            edgeCaseFlag: 'NONE',
            summary: `P2P Instant Transfer (${referenceCode}): ${sender.email} sent ${amountDec.toFixed(dpFmt)} ${currency} to ${recipient.email}`,
            metadata: { recipientEmail: recipient.email, recipientId: recipient.id },
        })
            .catch(() => { });
        return result;
    }
    // ===========================================================================
    // P2P ORDER BOOK, ESCROW & CHAT ENGINE (RedotPay Parity)
    // ===========================================================================
    /**
     * Seed default institutional liquidity offers across all supported currencies (LKR, INR, AED, GEL, EUR, USD)
     */
    async ensureDefaultOffers() {
        await this.ensureInstitutionalPayees();
        const treasuryUser = await prisma_1.prisma.user.findUnique({ where: { email: 'treasury@avorabank.com' } });
        const colomboUser = await prisma_1.prisma.user.findUnique({ where: { email: 'colombo.otc@avorabank.com' } });
        const tbilisiUser = await prisma_1.prisma.user.findUnique({ where: { email: 'tbilisi-desk@avorabank.com' } });
        const defaultMakerId = treasuryUser?.id || (await prisma_1.prisma.user.findFirst())?.id;
        if (!defaultMakerId)
            return;
        const lkrMakerId = colomboUser?.id || defaultMakerId;
        const gelMakerId = tbilisiUser?.id || defaultMakerId;
        const liveRates = await rate_service_1.rateService.getLiveRates().catch(() => null);
        const spotFor = (cur, fallback) => {
            const n = Number(liveRates?.rates?.[cur]);
            return Number.isFinite(n) && n > 0 ? n : fallback;
        };
        const calcOfferPrice = (spot, mult) => new decimal_js_1.default((spot * mult).toFixed(2));
        const lkrSpot = spotFor('LKR', 332.68);
        const inrSpot = spotFor('INR', 93.96);
        const aedSpot = spotFor('AED', 3.6725);
        const gelSpot = spotFor('GEL', 2.593);
        const eurSpot = spotFor('EUR', 0.909);
        const defaults = [
            {
                offerCode: 'OFF-LKR-BUY-01',
                userId: lkrMakerId,
                side: client_1.P2PSide.BUY,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'LKR',
                price: calcOfferPrice(lkrSpot, 1.004),
                totalAmount: new decimal_js_1.default('50000.00'),
                availableAmount: new decimal_js_1.default('50000.00'),
                minLimit: new decimal_js_1.default('300.00'),
                maxLimit: new decimal_js_1.default('5000000.00'),
                paymentMethods: JSON.stringify(['Commercial Bank SL', 'Sampath Vishwa', 'Hatton National Bank', 'Colombo Cash Counter']),
                paymentTerms: 'Instant LKR CEFTS / SLIPS transfer or Colombo WTC physical counter settlement. 15-min escrow release.',
            },
            {
                offerCode: 'OFF-LKR-SELL-01',
                userId: lkrMakerId,
                side: client_1.P2PSide.SELL,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'LKR',
                price: calcOfferPrice(lkrSpot, 0.996),
                totalAmount: new decimal_js_1.default('50000.00'),
                availableAmount: new decimal_js_1.default('50000.00'),
                minLimit: new decimal_js_1.default('300.00'),
                maxLimit: new decimal_js_1.default('5000000.00'),
                paymentMethods: JSON.stringify(['Commercial Bank SL', 'Sampath Vishwa', 'Hatton National Bank']),
                paymentTerms: 'Fast LKR bank payout within 10 minutes of escrow lock.',
            },
            {
                offerCode: 'OFF-INR-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.BUY,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'INR',
                price: calcOfferPrice(inrSpot, 1.004),
                totalAmount: new decimal_js_1.default('25000.00'),
                availableAmount: new decimal_js_1.default('25000.00'),
                minLimit: new decimal_js_1.default('100.00'),
                maxLimit: new decimal_js_1.default('500000.00'),
                paymentMethods: JSON.stringify(['UPI', 'IMPS', 'NEFT / RTGS', 'PhonePe']),
                paymentTerms: 'Payment via UPI/IMPS only from verified account. 15-minute quick release guaranteed.',
            },
            {
                offerCode: 'OFF-INR-SELL-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.SELL,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'INR',
                price: calcOfferPrice(inrSpot, 0.996),
                totalAmount: new decimal_js_1.default('25000.00'),
                availableAmount: new decimal_js_1.default('25000.00'),
                minLimit: new decimal_js_1.default('100.00'),
                maxLimit: new decimal_js_1.default('500000.00'),
                paymentMethods: JSON.stringify(['UPI', 'IMPS', 'NEFT / RTGS']),
                paymentTerms: 'Instant IMPS/UPI payout to your Indian bank account.',
            },
            {
                offerCode: 'OFF-AED-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.BUY,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'AED',
                price: calcOfferPrice(aedSpot, 1.002),
                totalAmount: new decimal_js_1.default('50000.00'),
                availableAmount: new decimal_js_1.default('50000.00'),
                minLimit: new decimal_js_1.default('10.00'),
                maxLimit: new decimal_js_1.default('250000.00'),
                paymentMethods: JSON.stringify(['AED Bank Transfer', 'Emirates NBD', 'FAB i-Save', 'ADCB']),
                paymentTerms: 'Instant local bank transfer across UAE. Zero fees.',
            },
            {
                offerCode: 'OFF-AED-SELL-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.SELL,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'AED',
                price: calcOfferPrice(aedSpot, 0.998),
                totalAmount: new decimal_js_1.default('50000.00'),
                availableAmount: new decimal_js_1.default('50000.00'),
                minLimit: new decimal_js_1.default('10.00'),
                maxLimit: new decimal_js_1.default('250000.00'),
                paymentMethods: JSON.stringify(['AED Bank Transfer', 'Emirates NBD', 'ADCB']),
                paymentTerms: 'Same-hour AED domestic transfer across UAE banks.',
            },
            {
                offerCode: 'OFF-GEL-01',
                userId: gelMakerId,
                side: client_1.P2PSide.BUY,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'GEL',
                price: calcOfferPrice(gelSpot, 1.004),
                totalAmount: new decimal_js_1.default('35000.00'),
                availableAmount: new decimal_js_1.default('35000.00'),
                minLimit: new decimal_js_1.default('15.00'),
                maxLimit: new decimal_js_1.default('100000.00'),
                paymentMethods: JSON.stringify(['Bank of Georgia', 'TBC Bank']),
                paymentTerms: 'Instant GEL transfer via Bank of Georgia (BoG) or TBC Bank.',
            },
            {
                offerCode: 'OFF-GEL-SELL-01',
                userId: gelMakerId,
                side: client_1.P2PSide.SELL,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'GEL',
                price: calcOfferPrice(gelSpot, 0.996),
                totalAmount: new decimal_js_1.default('35000.00'),
                availableAmount: new decimal_js_1.default('35000.00'),
                minLimit: new decimal_js_1.default('15.00'),
                maxLimit: new decimal_js_1.default('100000.00'),
                paymentMethods: JSON.stringify(['Bank of Georgia', 'TBC Bank']),
                paymentTerms: 'Instant GEL transfer via Bank of Georgia (BoG) or TBC Bank.',
            },
            {
                offerCode: 'OFF-EUR-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.BUY,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'EUR',
                price: calcOfferPrice(eurSpot, 1.005),
                totalAmount: new decimal_js_1.default('40000.00'),
                availableAmount: new decimal_js_1.default('40000.00'),
                minLimit: new decimal_js_1.default('5.00'),
                maxLimit: new decimal_js_1.default('100000.00'),
                paymentMethods: JSON.stringify(['SEPA Instant', 'Revolut', 'Wise', 'N26 Transfer']),
                paymentTerms: 'Instant SEPA transfer. Please include order ID in remarks.',
            },
            {
                offerCode: 'OFF-EUR-SELL-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.SELL,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'EUR',
                price: calcOfferPrice(eurSpot, 0.995),
                totalAmount: new decimal_js_1.default('40000.00'),
                availableAmount: new decimal_js_1.default('40000.00'),
                minLimit: new decimal_js_1.default('5.00'),
                maxLimit: new decimal_js_1.default('100000.00'),
                paymentMethods: JSON.stringify(['SEPA Instant', 'Revolut', 'Wise']),
                paymentTerms: 'SEPA Instant settlement within 10 minutes.',
            },
            {
                offerCode: 'OFF-USD-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.BUY,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'USD',
                price: new decimal_js_1.default('1.00'),
                totalAmount: new decimal_js_1.default('100000.00'),
                availableAmount: new decimal_js_1.default('100000.00'),
                minLimit: new decimal_js_1.default('5.00'),
                maxLimit: new decimal_js_1.default('100000.00'),
                paymentMethods: JSON.stringify(['ACH Transfer', 'Zelle', 'Domestic Wire', 'SWIFT']),
                paymentTerms: 'Same-day US domestic wire or Zelle for verified accounts.',
            },
            {
                offerCode: 'OFF-USD-SELL-01',
                userId: defaultMakerId,
                side: client_1.P2PSide.SELL,
                cryptoCurrency: 'USDT',
                fiatCurrency: 'USD',
                price: new decimal_js_1.default('1.00'),
                totalAmount: new decimal_js_1.default('100000.00'),
                availableAmount: new decimal_js_1.default('100000.00'),
                minLimit: new decimal_js_1.default('5.00'),
                maxLimit: new decimal_js_1.default('100000.00'),
                paymentMethods: JSON.stringify(['ACH Transfer', 'Zelle', 'Domestic Wire']),
                paymentTerms: 'Instant USD wire / ACH release upon confirmation.',
            },
        ];
        const [corridors, priorityConfigs] = await Promise.all([
            this.getCorridorConfigs(),
            this.getPriorityDeskConfigs(),
        ]);
        const corridorByCur = new Map(corridors.map((c) => [String(c.primaryCurrency || '').toUpperCase(), c]));
        for (const d of defaults) {
            const cur = String(d.fiatCurrency || '').toUpperCase();
            const corridor = corridorByCur.get(cur);
            const isCorridorOpen = corridor ? corridor.enabled && corridor.priorityDeskEnabled : cur === 'INR';
            const manualCfg = priorityConfigs[cur];
            if (manualCfg) {
                // Admin has configured Priority Desk settings for this corridor:
                // NEVER overwrite manual price, available liquidity, total liquidity, min/max limits, or pause state!
                const existingOffer = await prisma_1.prisma.p2POffer
                    .findUnique({ where: { offerCode: d.offerCode } })
                    .catch(() => null);
                if (!existingOffer) {
                    const isBuy = d.side === client_1.P2PSide.BUY;
                    const cfgPrice = manualCfg.pricingMode === 'AUTO_SPOT'
                        ? Number(d.price)
                        : isBuy
                            ? manualCfg.buyPrice
                            : manualCfg.sellPrice;
                    const cfgAvail = isBuy ? manualCfg.buyAvailableUsdt : manualCfg.sellAvailableUsdt;
                    const effMax = Math.min(manualCfg.maxOrderUsdt, cfgAvail);
                    await prisma_1.prisma.p2POffer
                        .create({
                        data: {
                            ...d,
                            price: new decimal_js_1.default(cfgPrice).toFixed(2),
                            totalAmount: new decimal_js_1.default(cfgAvail).toFixed(8),
                            availableAmount: new decimal_js_1.default(cfgAvail).toFixed(8),
                            minLimit: new decimal_js_1.default(manualCfg.minOrderUsdt).times(cfgPrice).toFixed(2),
                            maxLimit: new decimal_js_1.default(Math.max(effMax, 0)).times(cfgPrice).toFixed(2),
                            paymentMethods: JSON.stringify(manualCfg.paymentMethods || []),
                            paymentTerms: isBuy ? manualCfg.buyTerms : manualCfg.sellTerms,
                            status: manualCfg.enabled && isCorridorOpen && cfgAvail >= manualCfg.minOrderUsdt
                                ? client_1.P2POfferStatus.OPEN
                                : client_1.P2POfferStatus.PAUSED,
                        },
                    })
                        .catch(() => { });
                }
                else if (manualCfg.pricingMode === 'AUTO_SPOT') {
                    // Only refresh spot-derived price & fiat equivalents; preserve live availableAmount and Admin USDT limits
                    const freshAvail = Number(existingOffer.availableAmount || 0);
                    const effMax = Math.min(manualCfg.maxOrderUsdt, freshAvail);
                    await prisma_1.prisma.p2POffer
                        .update({
                        where: { offerCode: d.offerCode },
                        data: {
                            price: d.price,
                            minLimit: new decimal_js_1.default(manualCfg.minOrderUsdt).times(d.price).toFixed(2),
                            maxLimit: new decimal_js_1.default(Math.max(effMax, 0)).times(d.price).toFixed(2),
                        },
                    })
                        .catch(() => { });
                }
                continue;
            }
            await prisma_1.prisma.p2POffer
                .upsert({
                where: { offerCode: d.offerCode },
                update: {
                    status: isCorridorOpen ? client_1.P2POfferStatus.OPEN : client_1.P2POfferStatus.PAUSED,
                    userId: d.userId,
                    price: d.price,
                    minLimit: d.minLimit,
                },
                create: {
                    ...d,
                    status: isCorridorOpen ? client_1.P2POfferStatus.OPEN : client_1.P2POfferStatus.PAUSED,
                },
            })
                .catch(() => { });
        }
        this.lastDefaultOffersSyncAt = Date.now();
    }
    /**
     * List available P2P trade offers with real trader statistics, full filters, and sorting.
     * NOTE: Never exposes sensitive stage-gated `paymentDetails` in public listings.
     */
    async getOffers(sideOrFilters, fiatCurrencyArg, paymentMethodArg) {
        await this.ensureP2PReady();
        const filters = typeof sideOrFilters === 'object' && sideOrFilters !== null
            ? sideOrFilters
            : {
                side: sideOrFilters,
                fiatCurrency: fiatCurrencyArg,
                paymentMethod: paymentMethodArg,
            };
        const corridors = await this.getCorridorConfigs();
        const enabledCorridors = corridors.filter((c) => c.enabled);
        const enabledPrimaryCurrencies = new Set(enabledCorridors.map((c) => String(c.primaryCurrency || '').toUpperCase()).filter(Boolean));
        const priorityDeskCurrencies = new Set(enabledCorridors
            .filter((c) => c.priorityDeskEnabled)
            .map((c) => String(c.primaryCurrency || '').toUpperCase())
            .filter(Boolean));
        const where = {
            status: client_1.P2POfferStatus.OPEN,
            user: { status: 'ACTIVE', p2pBlocked: false },
        };
        if (filters.side)
            where.side = filters.side;
        if (filters.cryptoCurrency && filters.cryptoCurrency.toUpperCase() !== 'ALL') {
            where.cryptoCurrency = filters.cryptoCurrency.toUpperCase();
        }
        if (filters.fiatCurrency && filters.fiatCurrency.toUpperCase() !== 'ALL') {
            const reqFiat = filters.fiatCurrency.toUpperCase();
            // Strictly enforce country-based corridor availability: return empty if country/corridor is not enabled
            if (!enabledPrimaryCurrencies.has(reqFiat)) {
                return [];
            }
            where.fiatCurrency = reqFiat;
        }
        else {
            where.fiatCurrency = { in: Array.from(enabledPrimaryCurrencies) };
        }
        const offers = await prisma_1.prisma.p2POffer.findMany({
            where,
            include: {
                user: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        displayName: true,
                        email: true,
                        kycStatus: true,
                        isP2pMerchant: true,
                        country: true,
                        isAvailable: true,
                        availabilityUpdatedAt: true,
                        createdAt: true,
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        const makerIds = offers.map((o) => o.userId);
        const [statsMap, priorityConfigs] = await Promise.all([
            (0, p2p_helpers_1.computeUserP2PStatsMap)(makerIds),
            this.getPriorityDeskConfigs(),
        ]);
        const now = new Date();
        let mapped = offers
            .filter((o) => {
            const availNum = Number(o.availableAmount || 0);
            if (!Number.isFinite(availNum) || availNum <= 0)
                return false;
            const offerFiatUpper = (o.fiatCurrency || '').toUpperCase();
            const isDesk = (o.user.email === 'treasury@avorabank.com' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(o.user.email)) &&
                priorityDeskCurrencies.has(offerFiatUpper);
            const deskCfg = isDesk ? priorityConfigs[offerFiatUpper] : undefined;
            if (deskCfg) {
                if (!deskCfg.enabled)
                    return false;
                if (availNum + 0.0001 < deskCfg.minOrderUsdt)
                    return false;
            }
            return true;
        })
            .map((o) => {
            const stats = statsMap.get(o.userId);
            const accountAgeDays = Math.max(1, Math.floor((Date.now() - new Date(o.user.createdAt).getTime()) / (1000 * 60 * 60 * 24)));
            const isActiveSponsored = Boolean(o.isSponsored && o.promotedUntil && new Date(o.promotedUntil) > now);
            const activeTierSpec = isActiveSponsored && o.promotionTier ? p2p_helpers_1.P2P_PROMOTION_TIERS[o.promotionTier] : undefined;
            const offerFiatUpper = (o.fiatCurrency || '').toUpperCase();
            const isPriorityDesk = (o.user.email === 'treasury@avorabank.com' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(o.user.email)) &&
                priorityDeskCurrencies.has(offerFiatUpper);
            const deskCfg = isPriorityDesk ? priorityConfigs[offerFiatUpper] : undefined;
            const traderName = isPriorityDesk
                ? 'Avora Priority P2P Desk'
                : `${o.user.firstName || 'Avora'} ${o.user.lastName || 'Trader'}`.trim();
            const priceNum = Number(o.price);
            const availableNum = Number(o.availableAmount);
            const rawMinFiat = Number(o.minLimit);
            const rawMaxFiat = Number(o.maxLimit);
            const minOrderUsdt = deskCfg
                ? Number(deskCfg.minOrderUsdt)
                : priceNum > 0
                    ? Number((rawMinFiat / priceNum).toFixed(4))
                    : 0;
            const configuredMaxUsdt = deskCfg
                ? Number(deskCfg.maxOrderUsdt)
                : priceNum > 0
                    ? Number((rawMaxFiat / priceNum).toFixed(4))
                    : availableNum;
            const effectiveMaxUsdt = Number(Math.max(0, Math.min(configuredMaxUsdt, availableNum)).toFixed(4));
            const effectiveMinFiat = deskCfg
                ? Number((minOrderUsdt * priceNum).toFixed(2))
                : Number(rawMinFiat.toFixed(2));
            const effectiveMaxFiat = Number(Math.max(0, Math.min(deskCfg ? effectiveMaxUsdt * priceNum : rawMaxFiat, availableNum * priceNum)).toFixed(2));
            return {
                id: o.id,
                offerCode: o.offerCode,
                side: o.side,
                cryptoCurrency: o.cryptoCurrency,
                fiatCurrency: o.fiatCurrency,
                price: new decimal_js_1.default(o.price.toString()).toFixed(2),
                priceNum,
                totalAmount: (0, p2p_helpers_1.formatCryptoAmount)(o.totalAmount, o.cryptoCurrency),
                availableAmount: (0, p2p_helpers_1.formatCryptoAmount)(o.availableAmount, o.cryptoCurrency),
                minLimit: effectiveMinFiat.toFixed(2),
                maxLimit: effectiveMaxFiat.toFixed(2),
                minOrderUsdt,
                maxOrderUsdt: configuredMaxUsdt,
                effectiveMaxUsdt,
                pricingMode: deskCfg?.pricingMode || null,
                paymentMethods: this.safeParsePaymentMethods(o.paymentMethods),
                paymentTerms: o.paymentTerms,
                paymentDetailsLocked: Boolean(o.paymentDetails),
                locationCountry: o.locationCountry || o.user.country || null,
                locationCity: o.locationCity || null,
                isPriorityDesk,
                isSponsored: isActiveSponsored,
                promotionTier: isActiveSponsored ? o.promotionTier : null,
                promotionPriority: isActiveSponsored ? Number(o.promotionPriority || activeTierSpec?.priority || 1) : 0,
                promotionBadgeLabel: isActiveSponsored ? (activeTierSpec?.badgeLabel || 'Sponsored') : null,
                promotedUntil: isActiveSponsored && o.promotedUntil ? new Date(o.promotedUntil).toISOString() : null,
                status: o.status,
                isOnline: isPriorityDesk ? true : o.user.isAvailable !== false,
                isOffline: isPriorityDesk ? false : o.user.isAvailable === false,
                trader: {
                    id: o.user.id,
                    name: traderName,
                    displayName: isPriorityDesk ? 'AvoraPriorityDesk' : o.user.displayName || null,
                    accountNumber: generateAvoraAccountNumber(o.user.id),
                    avatar: isPriorityDesk ? 'A' : (o.user.displayName || o.user.firstName || o.user.email || 'T')[0].toUpperCase(),
                    isVerified: isPriorityDesk ? true : o.user.kycStatus === 'APPROVED',
                    isP2pMerchant: isPriorityDesk ? true : Boolean(o.user.isP2pMerchant),
                    isInstitutional: isPriorityDesk ? true : (0, p2p_helpers_1.isInstitutionalDeskEmail)(o.user.email),
                    isPriorityDesk,
                    isOnline: isPriorityDesk ? true : o.user.isAvailable !== false,
                    isOffline: isPriorityDesk ? false : o.user.isAvailable === false,
                    availabilityUpdatedAt: o.user.availabilityUpdatedAt || null,
                    credibilityLevel: isPriorityDesk ? 'TITANIUM' : (o.user.credibilityLevel || stats?.credibilityLevel || 'BRONZE'),
                    memberSince: isPriorityDesk ? 'Member since 3 years' : (o.user.customMemberSince || stats?.memberSince || (0, p2p_helpers_1.computeHumanTenure)(o.user.createdAt)),
                    credibilityNote: o.user.credibilityNote || stats?.credibilityNote || null,
                    completionRate: isPriorityDesk ? '100% (Instant Priority Desk)' : (stats?.completionRate ?? 'New Trader'),
                    completionRatePct: isPriorityDesk ? 100 : (stats?.completionRatePct ?? null),
                    cancellationRatePct: isPriorityDesk ? 0 : (stats?.cancellationRatePct ?? 0),
                    totalOrders: isPriorityDesk ? 999 : (o.user.customCompletedOrders !== null && o.user.customCompletedOrders !== undefined ? Number(o.user.customCompletedOrders) : (stats?.totalOrders ?? 0)),
                    completedOrders: isPriorityDesk ? 999 : (o.user.customCompletedOrders !== null && o.user.customCompletedOrders !== undefined ? Number(o.user.customCompletedOrders) : (stats?.completedOrders ?? 0)),
                    avgRating: isPriorityDesk ? 5.0 : (o.user.customRating ? Number(o.user.customRating) : (stats?.avgRating ?? null)),
                    reviewCount: isPriorityDesk ? 250 : (stats?.reviewCount ?? 0),
                    reputationScore: isPriorityDesk ? 100 : (stats?.reputationScore ?? 95),
                    reputationTier: isPriorityDesk ? 'ELITE' : (stats?.reputationTier ?? 'STANDARD'),
                    hasDisputeWarning: false,
                    accountAgeDays,
                },
                createdAt: o.createdAt,
            };
        });
        if (filters.paymentMethod && String(filters.paymentMethod).trim() && String(filters.paymentMethod).toUpperCase() !== 'ALL') {
            const target = String(filters.paymentMethod).trim().toLowerCase();
            mapped = mapped.filter((o) => o.paymentMethods.some((m) => m.toLowerCase().includes(target)));
        }
        if (filters.amount !== undefined && filters.amount !== null && String(filters.amount).trim() !== '') {
            const amt = parseFloat(String(filters.amount));
            if (Number.isFinite(amt) && amt > 0) {
                mapped = mapped.filter((o) => {
                    const minL = parseFloat(o.minLimit);
                    const maxL = parseFloat(o.maxLimit);
                    const maxAvailFiat = parseFloat(o.availableAmount) * o.priceNum;
                    return amt >= minL && amt <= Math.min(maxL, maxAvailFiat || maxL);
                });
            }
        }
        if (filters.minCompletion !== undefined && filters.minCompletion !== null && String(filters.minCompletion).trim() !== '') {
            const minC = parseFloat(String(filters.minCompletion));
            if (Number.isFinite(minC) && minC > 0) {
                mapped = mapped.filter((o) => (o.trader.completionRatePct ?? 0) >= minC && o.trader.completedOrders > 0);
            }
        }
        if (filters.location && String(filters.location).trim() && String(filters.location).toUpperCase() !== 'ALL') {
            const loc = String(filters.location).trim().toLowerCase();
            mapped = mapped.filter((o) => `${o.locationCountry || ''} ${o.locationCity || ''} ${o.fiatCurrency}`.toLowerCase().includes(loc));
        }
        const sort = filters.sortBy || 'price_default';
        mapped.sort((a, b) => {
            // Active promoted / sponsored offers ALWAYS rank at the top of the marketplace
            const aSp = a.isSponsored ? 1 : 0;
            const bSp = b.isSponsored ? 1 : 0;
            if (aSp !== bSp)
                return bSp - aSp;
            if (aSp === 1 && bSp === 1) {
                if ((a.promotionPriority || 0) !== (b.promotionPriority || 0)) {
                    return (b.promotionPriority || 0) - (a.promotionPriority || 0);
                }
                const aExp = a.promotedUntil ? new Date(a.promotedUntil).getTime() : 0;
                const bExp = b.promotedUntil ? new Date(b.promotedUntil).getTime() : 0;
                if (aExp !== bExp)
                    return bExp - aExp;
            }
            if (sort === 'price_asc')
                return a.priceNum - b.priceNum;
            if (sort === 'price_desc')
                return b.priceNum - a.priceNum;
            if (sort === 'completion_desc')
                return (b.trader.completionRatePct ?? -1) - (a.trader.completionRatePct ?? -1);
            if (sort === 'orders_desc')
                return b.trader.completedOrders - a.trader.completedOrders;
            if (sort === 'rating_desc')
                return (b.trader.reputationScore ?? 0) - (a.trader.reputationScore ?? 0);
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
        return mapped;
    }
    /**
     * Public P2P Trader Profile with live completion stats, volume, account age, and reviews
     */
    async getTraderProfile(targetUserId) {
        await this.ensureP2PReady();
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: targetUserId },
            select: {
                id: true,
                firstName: true,
                lastName: true,
                displayName: true,
                email: true,
                kycStatus: true,
                isP2pMerchant: true,
                p2pBlocked: true,
                status: true,
                country: true,
                isAvailable: true,
                availabilityUpdatedAt: true,
                credibilityLevel: true,
                customCompletedOrders: true,
                customRating: true,
                customMemberSince: true,
                credibilityNote: true,
                createdAt: true,
            },
        });
        if (!user)
            throw new Error('Trader profile not found.');
        const [statsMap, reviews, openOffers] = await Promise.all([
            (0, p2p_helpers_1.computeUserP2PStatsMap)([targetUserId]),
            prisma_1.prisma.p2PReview.findMany({
                where: { revieweeId: targetUserId },
                include: {
                    reviewer: { select: { id: true, firstName: true, lastName: true, email: true } },
                    order: { select: { orderCode: true, cryptoCurrency: true, fiatCurrency: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: 25,
            }),
            prisma_1.prisma.p2POffer.findMany({
                where: { userId: targetUserId, status: client_1.P2POfferStatus.OPEN },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        const stats = statsMap.get(targetUserId);
        const accountAgeDays = Math.max(1, Math.floor((Date.now() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24)));
        const userCredibilityTier = (user.credibilityLevel || stats?.credibilityLevel || 'BRONZE');
        const userMemberSince = user.customMemberSince || stats?.memberSince || (0, p2p_helpers_1.computeHumanTenure)(user.createdAt);
        const userCredNote = user.credibilityNote || stats?.credibilityNote || null;
        return {
            user: {
                id: user.id,
                name: `${user.firstName || 'Avora'} ${user.lastName || 'Trader'}`.trim(),
                displayName: user.displayName || null,
                accountNumber: generateAvoraAccountNumber(user.id),
                avatar: (user.displayName || user.firstName || user.email || 'T')[0].toUpperCase(),
                isVerified: user.kycStatus === 'APPROVED',
                isP2pMerchant: Boolean(user.isP2pMerchant),
                isInstitutional: (0, p2p_helpers_1.isInstitutionalDeskEmail)(user.email),
                credibilityLevel: userCredibilityTier,
                memberSince: userMemberSince,
                credibilityNote: userCredNote,
                isOnline: user.isAvailable !== false,
                isOffline: user.isAvailable === false,
                availabilityUpdatedAt: user.availabilityUpdatedAt || null,
                p2pBlocked: Boolean(user.p2pBlocked),
                status: user.status,
                country: user.country || 'Global',
                joinedAt: user.createdAt,
                accountAgeDays,
            },
            stats: stats || {
                userId: targetUserId,
                totalOrders: user.customCompletedOrders ?? 0,
                completedOrders: user.customCompletedOrders ?? 0,
                cancelledOrders: 0,
                declinedOrders: 0,
                expiredOrders: 0,
                disputedOrders: 0,
                disputesLost: 0,
                totalVolumeCrypto: '0.00',
                completionRatePct: null,
                completionRate: 'New Trader',
                cancellationRatePct: 0,
                avgRating: user.customRating ? Number(user.customRating) : null,
                reviewCount: 0,
                positiveRatePct: null,
                reputationScore: 95,
                reputationTier: 'STANDARD',
                credibilityLevel: userCredibilityTier,
                memberSince: userMemberSince,
                credibilityNote: userCredNote,
                hasDisputeWarning: false,
            },
            reviews: reviews.map((r) => ({
                id: r.id,
                rating: r.rating,
                isPositive: r.isPositive,
                comment: r.comment,
                orderCode: r.order.orderCode,
                pair: `${r.order.cryptoCurrency}/${r.order.fiatCurrency}`,
                reviewerName: `${r.reviewer.firstName || ''} ${r.reviewer.lastName || ''}`.trim() ||
                    `${(r.reviewer.email || 'user').slice(0, 2)}***`,
                createdAt: r.createdAt,
            })),
            activeOffers: openOffers.map((o) => ({
                id: o.id,
                offerCode: o.offerCode,
                side: o.side,
                cryptoCurrency: o.cryptoCurrency,
                fiatCurrency: o.fiatCurrency,
                price: new decimal_js_1.default(o.price.toString()).toFixed(2),
                availableAmount: (0, p2p_helpers_1.formatCryptoAmount)(o.availableAmount, o.cryptoCurrency),
                minLimit: new decimal_js_1.default(o.minLimit.toString()).toFixed(2),
                maxLimit: new decimal_js_1.default(o.maxLimit.toString()).toFixed(2),
                paymentMethods: this.safeParsePaymentMethods(o.paymentMethods),
            })),
        };
    }
    /**
     * Submit post-trade rating & review for counterparty after a completed P2P order
     */
    async submitOrderReview(orderId, reviewerId, input) {
        const order = await prisma_1.prisma.p2POrder.findUnique({ where: { id: orderId } });
        if (!order)
            throw new Error('Order not found');
        if (order.buyerId !== reviewerId && order.sellerId !== reviewerId) {
            throw new Error('Access denied to review this order.');
        }
        if (order.status !== client_1.P2POrderStatus.COMPLETED) {
            throw new Error('Reviews can only be submitted after the trade is completed and crypto has been released.');
        }
        const ratingNum = Math.max(1, Math.min(5, Math.round(Number(input.rating || 5))));
        const isPositive = input.isPositive !== undefined ? Boolean(input.isPositive) : ratingNum >= 4;
        const revieweeId = order.buyerId === reviewerId ? order.sellerId : order.buyerId;
        const existing = await prisma_1.prisma.p2PReview.findUnique({
            where: { orderId_reviewerId: { orderId, reviewerId } },
        });
        if (existing) {
            throw new Error('You have already submitted a rating for this trade.');
        }
        const review = await prisma_1.prisma.p2PReview.create({
            data: {
                orderId,
                reviewerId,
                revieweeId,
                rating: ratingNum,
                isPositive,
                comment: input.comment?.trim() ? input.comment.trim().slice(0, 500) : null,
            },
        });
        await (0, p2p_helpers_1.createP2PNotification)({
            userId: revieweeId,
            type: 'P2P_REVIEW_RECEIVED',
            severity: isPositive ? 'SUCCESS' : 'WARNING',
            title: `New ${ratingNum}★ P2P Feedback on ${order.orderCode}`,
            message: input.comment?.trim()
                ? `Counterparty left ${ratingNum}/5 rating: "${input.comment.trim().slice(0, 120)}"`
                : `Counterparty rated your trade ${ratingNum}/5 stars.`,
            referenceCode: order.orderCode,
        });
        return review;
    }
    /**
     * List authenticated provider's own P2P Offers (OPEN & PAUSED),
     * strictly filtered by selected fiatCurrency and enabled corridors unless includeDisabled=true.
     */
    async getMyOffers(userId, filters) {
        await this.ensureP2PReady();
        const corridors = await this.getCorridorConfigs();
        const enabledCurrencies = new Set(corridors
            .filter((c) => c.enabled)
            .flatMap((c) => [c.primaryCurrency, ...(c.supportedCurrencies || [])])
            .map((cur) => String(cur || '').trim().toUpperCase())
            .filter(Boolean));
        const where = {
            userId,
            status: { in: [client_1.P2POfferStatus.OPEN, client_1.P2POfferStatus.PAUSED] },
        };
        const reqFiat = filters?.fiatCurrency ? filters.fiatCurrency.trim().toUpperCase() : '';
        if (reqFiat && reqFiat !== 'ALL') {
            if (!filters?.includeDisabled && !enabledCurrencies.has(reqFiat)) {
                return [];
            }
            where.fiatCurrency = reqFiat;
        }
        else if (!filters?.includeDisabled) {
            where.fiatCurrency = { in: Array.from(enabledCurrencies) };
        }
        const offers = await prisma_1.prisma.p2POffer.findMany({
            where,
            include: {
                _count: { select: { orders: true } },
            },
            orderBy: { createdAt: 'desc' },
        });
        const now = new Date();
        return offers.map((o) => {
            const isActiveSponsored = Boolean(o.isSponsored && o.promotedUntil && new Date(o.promotedUntil) > now);
            const activeTierSpec = isActiveSponsored && o.promotionTier ? p2p_helpers_1.P2P_PROMOTION_TIERS[o.promotionTier] : undefined;
            const fiatUpper = String(o.fiatCurrency || '').toUpperCase();
            return {
                id: o.id,
                offerCode: o.offerCode,
                side: o.side,
                cryptoCurrency: o.cryptoCurrency,
                fiatCurrency: o.fiatCurrency,
                corridorEnabled: enabledCurrencies.has(fiatUpper),
                price: new decimal_js_1.default(o.price.toString()).toFixed(2),
                totalAmount: (0, p2p_helpers_1.formatCryptoAmount)(o.totalAmount, o.cryptoCurrency),
                availableAmount: (0, p2p_helpers_1.formatCryptoAmount)(o.availableAmount, o.cryptoCurrency),
                minLimit: new decimal_js_1.default(o.minLimit.toString()).toFixed(2),
                maxLimit: new decimal_js_1.default(o.maxLimit.toString()).toFixed(2),
                paymentMethods: this.safeParsePaymentMethods(o.paymentMethods),
                paymentTerms: o.paymentTerms,
                paymentDetails: o.paymentDetails || '',
                locationCountry: o.locationCountry || '',
                locationCity: o.locationCity || '',
                isSponsored: isActiveSponsored,
                promotionTier: isActiveSponsored ? o.promotionTier : null,
                promotionPriority: isActiveSponsored ? Number(o.promotionPriority || 0) : 0,
                promotionBadgeLabel: isActiveSponsored ? (activeTierSpec?.badgeLabel || 'Sponsored') : null,
                promotionFeePaid: Number(o.promotionFeePaid || 0),
                promotedAt: o.promotedAt ? new Date(o.promotedAt).toISOString() : null,
                promotedUntil: o.promotedUntil ? new Date(o.promotedUntil).toISOString() : null,
                status: o.status,
                orderCount: o._count?.orders ?? 0,
                createdAt: o.createdAt,
                updatedAt: o.updatedAt,
            };
        });
    }
    /**
     * Update a provider's active P2P Offer rate, payment methods, limits, liquidity, location or status in real time
     */
    async updateOffer(userId, offerId, data) {
        const [offer, actor] = await Promise.all([
            prisma_1.prisma.p2POffer.findUnique({ where: { id: offerId } }),
            prisma_1.prisma.user.findUnique({ where: { id: userId }, select: { role: true, p2pBlocked: true, status: true } }),
        ]);
        if (!offer)
            throw new Error('Offer not found.');
        if (offer.userId !== userId && actor?.role !== 'ADMIN') {
            throw new Error('Unauthorized to update this P2P offer.');
        }
        if (actor?.role !== 'ADMIN' && (actor?.p2pBlocked || actor?.status !== 'ACTIVE')) {
            throw new Error('Your P2P trading access is currently restricted.');
        }
        if (data.status === 'CANCELLED') {
            return this.cancelOffer(offer.userId, offerId);
        }
        const updateData = {};
        if (data.price !== undefined && data.price !== null && String(data.price).trim() !== '') {
            const priceDec = new decimal_js_1.default(data.price.toString());
            if (priceDec.lessThanOrEqualTo(0)) {
                throw new Error('Exchange rate price must be greater than zero.');
            }
            updateData.price = priceDec.toFixed(8);
        }
        const effectivePriceDec = updateData.price
            ? new decimal_js_1.default(updateData.price)
            : new decimal_js_1.default(offer.price.toString());
        const nextMinLimit = data.minUsdtLimit !== undefined && data.minUsdtLimit !== null && String(data.minUsdtLimit).trim() !== ''
            ? new decimal_js_1.default(data.minUsdtLimit.toString()).times(effectivePriceDec)
            : data.minLimit !== undefined && data.minLimit !== null && String(data.minLimit).trim() !== ''
                ? new decimal_js_1.default(data.minLimit.toString())
                : new decimal_js_1.default(offer.minLimit.toString());
        const nextMaxLimit = data.maxUsdtLimit !== undefined && data.maxUsdtLimit !== null && String(data.maxUsdtLimit).trim() !== ''
            ? new decimal_js_1.default(data.maxUsdtLimit.toString()).times(effectivePriceDec)
            : data.maxLimit !== undefined && data.maxLimit !== null && String(data.maxLimit).trim() !== ''
                ? new decimal_js_1.default(data.maxLimit.toString())
                : new decimal_js_1.default(offer.maxLimit.toString());
        if (nextMinLimit.lessThanOrEqualTo(0)) {
            throw new Error('Minimum order limit must be greater than zero.');
        }
        if (nextMaxLimit.lessThan(nextMinLimit)) {
            throw new Error('Maximum order limit cannot be lower than minimum order limit.');
        }
        if (data.minLimit !== undefined || data.minUsdtLimit !== undefined)
            updateData.minLimit = nextMinLimit.toFixed(8);
        if (data.maxLimit !== undefined || data.maxUsdtLimit !== undefined)
            updateData.maxLimit = nextMaxLimit.toFixed(8);
        if (data.availableAmount !== undefined && data.availableAmount !== null && String(data.availableAmount).trim() !== '') {
            const availDec = new decimal_js_1.default(data.availableAmount.toString());
            if (availDec.lessThan(0)) {
                throw new Error('Available liquidity cannot be negative.');
            }
            updateData.availableAmount = availDec.toFixed(8);
            if (data.totalAmount === undefined && availDec.greaterThan(new decimal_js_1.default(offer.totalAmount.toString()))) {
                updateData.totalAmount = availDec.toFixed(8);
            }
        }
        if (data.totalAmount !== undefined && data.totalAmount !== null && String(data.totalAmount).trim() !== '') {
            const totalDec = new decimal_js_1.default(data.totalAmount.toString());
            if (totalDec.lessThanOrEqualTo(0)) {
                throw new Error('Total liquidity must be greater than zero.');
            }
            updateData.totalAmount = totalDec.toFixed(8);
        }
        if (data.paymentMethods !== undefined) {
            const cleanMethods = Array.isArray(data.paymentMethods)
                ? data.paymentMethods.map((m) => String(m).trim()).filter(Boolean)
                : [];
            if (cleanMethods.length === 0) {
                throw new Error('At least one payment method must be selected.');
            }
            updateData.paymentMethods = JSON.stringify(Array.from(new Set(cleanMethods)));
        }
        if (data.paymentTerms !== undefined) {
            updateData.paymentTerms = String(data.paymentTerms).trim() || null;
        }
        if (data.paymentDetails !== undefined) {
            updateData.paymentDetails = String(data.paymentDetails).trim() || null;
        }
        if (data.locationCountry !== undefined) {
            updateData.locationCountry = String(data.locationCountry).trim() || null;
        }
        if (data.locationCity !== undefined) {
            updateData.locationCity = String(data.locationCity).trim() || null;
        }
        if (data.status && (data.status === 'OPEN' || data.status === 'PAUSED')) {
            updateData.status = data.status === 'OPEN' ? client_1.P2POfferStatus.OPEN : client_1.P2POfferStatus.PAUSED;
        }
        const updated = await prisma_1.prisma.p2POffer.update({
            where: { id: offerId },
            data: updateData,
        });
        return {
            success: true,
            message: `P2P Ad ${updated.offerCode} updated successfully.`,
            offer: {
                id: updated.id,
                offerCode: updated.offerCode,
                side: updated.side,
                cryptoCurrency: updated.cryptoCurrency,
                fiatCurrency: updated.fiatCurrency,
                price: new decimal_js_1.default(updated.price.toString()).toFixed(2),
                totalAmount: (0, p2p_helpers_1.formatCryptoAmount)(updated.totalAmount, updated.cryptoCurrency),
                availableAmount: (0, p2p_helpers_1.formatCryptoAmount)(updated.availableAmount, updated.cryptoCurrency),
                minLimit: new decimal_js_1.default(updated.minLimit.toString()).toFixed(2),
                maxLimit: new decimal_js_1.default(updated.maxLimit.toString()).toFixed(2),
                paymentMethods: this.safeParsePaymentMethods(updated.paymentMethods),
                paymentTerms: updated.paymentTerms,
                paymentDetails: updated.paymentDetails || '',
                locationCountry: updated.locationCountry || '',
                locationCity: updated.locationCity || '',
                status: updated.status,
            },
        };
    }
    getP2pEligibilityError(p2pOnboardingStatus, kycStatus, context) {
        const actionLabel = context === 'trade'
            ? 'place P2P trades'
            : context === 'merchant'
                ? 'activate P2P Merchant membership'
                : 'publish P2P marketplace listings';
        if (p2pOnboardingStatus === 'PENDING_REVIEW') {
            return `Your P2P verification application is pending Admin Compliance review. Once approved, you can ${actionLabel}.`;
        }
        if (p2pOnboardingStatus === 'REJECTED') {
            return `Your P2P verification application was rejected. Please review Admin compliance notes and resubmit under P2P -> Membership & Verification before attempting to ${actionLabel}.`;
        }
        if (p2pOnboardingStatus !== 'APPROVED' || kycStatus !== 'APPROVED') {
            return `Admin P2P Onboarding & KYC/Source-of-Funds approval is required before you can ${actionLabel}. Please submit your P2P membership application under P2P -> Membership & Verification.`;
        }
        return `Your account is not eligible to ${actionLabel}.`;
    }
    resolvePromotionTier(tierId) {
        const key = String(tierId || 'BOOST_24H').trim().toUpperCase();
        const spec = p2p_helpers_1.P2P_PROMOTION_TIERS[key];
        if (!spec) {
            throw new Error(`Invalid promotion tier "${key}". Supported tiers: ${Object.keys(p2p_helpers_1.P2P_PROMOTION_TIERS).join(', ')}.`);
        }
        return spec;
    }
    async applyPromotionChargeTx(tx, userId, walletId, offer, tier) {
        const feeDec = new decimal_js_1.default(tier.feeUsd.toString());
        const usdBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, walletId, 'USD');
        const usdtBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, walletId, 'USDT');
        const usdAvail = new decimal_js_1.default(usdBal.availableBalance?.toString() || '0');
        const usdtAvail = new decimal_js_1.default(usdtBal.availableBalance?.toString() || '0');
        let feeCurrency = 'USD';
        let targetBalId = usdBal.id;
        let currentAvail = usdAvail;
        if (usdAvail.greaterThanOrEqualTo(feeDec)) {
            feeCurrency = 'USD';
            targetBalId = usdBal.id;
            currentAvail = usdAvail;
        }
        else if (usdtAvail.greaterThanOrEqualTo(feeDec)) {
            feeCurrency = 'USDT';
            targetBalId = usdtBal.id;
            currentAvail = usdtAvail;
        }
        else {
            throw new Error(`Insufficient balance to promote P2P listing (${tier.name}). Required: $${feeDec.toFixed(2)} USD/USDT. Available: $${usdAvail.toFixed(2)} USD / ${usdtAvail.toFixed(2)} USDT.`);
        }
        const newAvail = currentAvail.minus(feeDec);
        await tx.walletBalance.update({
            where: { id: targetBalId },
            data: { availableBalance: newAvail.toFixed(8) },
        });
        const promoTxCode = `TX-P2PPROMO-${Date.now().toString().slice(-6)}-${Math.random()
            .toString(36)
            .slice(2, 6)
            .toUpperCase()}`;
        await ledger_service_1.ledgerService.recordJournal(tx, {
            idempotencyKey: `p2p-promo-${promoTxCode}`,
            referenceType: client_1.JournalReferenceType.FEE,
            referenceId: promoTxCode,
            notes: `P2P Sponsored Listing Fee (${tier.name}, ${tier.durationHours}h) for Offer ${offer.offerCode}`,
            createdBy: userId,
            entries: [
                {
                    accountId: `USER_AVAILABLE_${feeCurrency}`,
                    userId,
                    direction: 'DEBIT',
                    amount: feeDec.toFixed(8),
                    currency: feeCurrency,
                },
                {
                    accountId: `PLATFORM_FEE_REVENUE_${feeCurrency}`,
                    direction: 'CREDIT',
                    amount: feeDec.toFixed(8),
                    currency: feeCurrency,
                },
            ],
        });
        await tx.transaction.create({
            data: {
                transactionCode: promoTxCode,
                userId,
                type: client_1.TransactionType.FEE,
                amount: feeDec.toFixed(8),
                currency: feeCurrency,
                status: client_1.TransactionStatus.COMPLETED,
                balanceBefore: currentAvail.toFixed(8),
                balanceAfter: newAvail.toFixed(8),
                notes: `Sponsored P2P Listing (${tier.name} • ${tier.durationHours}h Top Placement) — Offer ${offer.offerCode}`,
                settlementReference: offer.offerCode,
            },
        });
        const now = new Date();
        const existingUntil = offer.promotedUntil ? new Date(offer.promotedUntil) : null;
        const baseTime = existingUntil && existingUntil > now && Number(offer.promotionPriority || 0) <= tier.priority
            ? existingUntil
            : now;
        const promotedUntil = new Date(baseTime.getTime() + tier.durationHours * 60 * 60 * 1000);
        const prevFee = new decimal_js_1.default(offer.promotionFeePaid?.toString() || '0');
        const updatedOffer = await tx.p2POffer.update({
            where: { id: offer.id },
            data: {
                isSponsored: true,
                promotionTier: tier.id,
                promotionPriority: Math.max(Number(offer.promotionPriority || 0), tier.priority),
                promotionFeePaid: prevFee.plus(feeDec).toFixed(8),
                promotedAt: now,
                promotedUntil,
            },
        });
        return { updatedOffer, promoTxCode, feeCurrency, feePaid: feeDec.toFixed(2), promotedUntil };
    }
    getPromotionTiers() {
        return Object.values(p2p_helpers_1.P2P_PROMOTION_TIERS);
    }
    async promoteOffer(userId, offerId, promotionTier) {
        await this.ensureP2PReady();
        if (!userId)
            throw new Error('Authentication required.');
        const tier = this.resolvePromotionTier(promotionTier);
        const [offer, user] = await Promise.all([
            prisma_1.prisma.p2POffer.findUnique({ where: { id: offerId } }),
            prisma_1.prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    email: true,
                    status: true,
                    kycStatus: true,
                    p2pOnboardingStatus: true,
                    isP2pMerchant: true,
                    p2pBlocked: true,
                },
            }),
        ]);
        if (!offer)
            throw new Error('P2P listing not found.');
        if (offer.userId !== userId)
            throw new Error('You can only promote your own P2P listings.');
        if (offer.status !== client_1.P2POfferStatus.OPEN) {
            throw new Error('Only OPEN P2P advertisements can be promoted to top marketplace placement.');
        }
        if (!user || user.status !== 'ACTIVE' || user.p2pBlocked) {
            throw new Error('Your account is currently restricted from promoting P2P listings.');
        }
        if (!(0, p2p_helpers_1.isInstitutionalDeskEmail)(user.email) &&
            (user.p2pOnboardingStatus !== 'APPROVED' || user.kycStatus !== 'APPROVED' || !user.isP2pMerchant)) {
            throw new Error(this.getP2pEligibilityError(user.p2pOnboardingStatus, user.kycStatus, 'offer'));
        }
        const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
        const result = await prisma_1.prisma.$transaction(async (tx) => {
            const freshOffer = await tx.p2POffer.findUnique({ where: { id: offerId } });
            if (!freshOffer || freshOffer.status !== client_1.P2POfferStatus.OPEN) {
                throw new Error('Only OPEN P2P advertisements can be promoted.');
            }
            return this.applyPromotionChargeTx(tx, userId, wallet.id, freshOffer, tier);
        }, { timeout: 30000, maxWait: 10000 });
        return {
            success: true,
            message: `Listing ${offer.offerCode} is now Sponsored (${tier.name}) until ${result.promotedUntil.toISOString()}! $${result.feePaid} ${result.feeCurrency} charged to your wallet.`,
            offer: result.updatedOffer,
            transactionCode: result.promoTxCode,
            promotedUntil: result.promotedUntil.toISOString(),
            promotionTier: tier.id,
        };
    }
    /**
     * Create a new P2P Trade Offer (Requires Admin P2P Verification & Merchant Security Deposit)
     */
    async createOffer(userId, input) {
        await this.ensureP2PReady();
        if (!userId) {
            throw new Error('Authentication required. Please sign in before creating a P2P advertisement.');
        }
        await featureControl_service_1.featureControlService.assertP2pCurrencyEnabled(input.fiatCurrency);
        if (input.cryptoCurrency) {
            await featureControl_service_1.featureControlService.assertCurrencyEnabled(input.cryptoCurrency);
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                isP2pMerchant: true,
                p2pOnboardingStatus: true,
                p2pDepositLocked: true,
                p2pBlocked: true,
                p2pBlockedReason: true,
                status: true,
                kycStatus: true,
                email: true,
                country: true,
            },
        });
        if (!user) {
            throw new Error('User not found.');
        }
        if (user.status !== 'ACTIVE') {
            throw new Error('Your account is currently suspended or locked.');
        }
        if (user.p2pBlocked) {
            throw new Error(`You are currently restricted from posting P2P offers${user.p2pBlockedReason ? `: ${user.p2pBlockedReason}` : '.'}`);
        }
        if (!(0, p2p_helpers_1.isInstitutionalDeskEmail)(user.email) && (user.p2pOnboardingStatus !== 'APPROVED' || user.kycStatus !== 'APPROVED')) {
            throw new Error(this.getP2pEligibilityError(user.p2pOnboardingStatus, user.kycStatus, 'offer'));
        }
        if (!user.isP2pMerchant) {
            throw new Error('You must become an authorized P2P Member (Merchant) before posting trade advertisements. Please activate your $50 refundable security deposit.');
        }
        const allowedCryptos = ['USDT', 'USDC', 'BTC', 'ETH'];
        const cryptoCur = (input.cryptoCurrency || 'USDT').toUpperCase();
        if (!allowedCryptos.includes(cryptoCur)) {
            throw new Error(`Unsupported crypto asset. Supported assets: ${allowedCryptos.join(', ')}`);
        }
        const priceNum = new decimal_js_1.default(input.price.toString());
        const amountNum = new decimal_js_1.default(input.totalAmount.toString());
        if (priceNum.isZero() || priceNum.isNegative()) {
            throw new Error('Offer price must be greater than zero.');
        }
        if (amountNum.isZero() || amountNum.isNegative()) {
            throw new Error('Total amount must be greater than zero.');
        }
        const minLimitNum = input.minUsdtLimit !== undefined && input.minUsdtLimit !== null && String(input.minUsdtLimit).trim() !== ''
            ? new decimal_js_1.default(input.minUsdtLimit.toString()).times(priceNum)
            : input.minLimit !== undefined && input.minLimit !== null && String(input.minLimit).trim() !== ''
                ? new decimal_js_1.default(input.minLimit.toString())
                : new decimal_js_1.default(1);
        const maxLimitNum = input.maxUsdtLimit !== undefined && input.maxUsdtLimit !== null && String(input.maxUsdtLimit).trim() !== ''
            ? new decimal_js_1.default(input.maxUsdtLimit.toString()).times(priceNum)
            : input.maxLimit !== undefined && input.maxLimit !== null && String(input.maxLimit).trim() !== ''
                ? new decimal_js_1.default(input.maxLimit.toString())
                : amountNum.times(priceNum);
        if (maxLimitNum.lessThan(minLimitNum)) {
            throw new Error('Maximum order limit cannot be lower than minimum order limit.');
        }
        // Independent P2P platform risk guardrail (strictly isolated from OTC limits)
        const p2pPlatformRisk = await this.getP2PPlatformRiskLimits();
        if (p2pPlatformRisk.enabled && !(0, p2p_helpers_1.isInstitutionalDeskEmail)(user.email)) {
            const openCount = await prisma_1.prisma.p2POffer.count({
                where: { userId, status: { in: [client_1.P2POfferStatus.OPEN, client_1.P2POfferStatus.PAUSED] } },
            });
            if (openCount >= p2pPlatformRisk.maxActiveOffersPerMerchant) {
                throw new Error(`P2P offer limit reached (${p2pPlatformRisk.maxActiveOffersPerMerchant} active/paused P2P offers max). Close or update an existing P2P offer.`);
            }
        }
        // P2P Corridor Hierarchy Validation: Country -> Supported Currencies -> Allowed Payment Methods
        const targetFiat = input.fiatCurrency.toUpperCase();
        const reqCountry = (input.locationCountry || '').trim().toUpperCase();
        const corridors = await this.getCorridorConfigs();
        // Match corridor by Country Code, Country Name, or Corridor ID
        let matchedCorridor = corridors.find((c) => c.enabled &&
            (c.countryCode.toUpperCase() === reqCountry ||
                c.countryName.toUpperCase() === reqCountry ||
                c.id.toUpperCase() === reqCountry));
        // If country wasn't explicitly specified or matched, match by primary or supported currency
        if (!matchedCorridor) {
            matchedCorridor = corridors.find((c) => c.enabled && (c.primaryCurrency === targetFiat || c.supportedCurrencies.includes(targetFiat)));
        }
        if (!matchedCorridor) {
            throw new Error(`Corridor Restriction: The market corridor "${input.locationCountry || targetFiat}" is not currently enabled for P2P trading.`);
        }
        if (!matchedCorridor.supportedCurrencies.includes(targetFiat)) {
            throw new Error(`Unsupported Corridor Combination: ${targetFiat} is not an authorized currency for ${matchedCorridor.countryName} (${matchedCorridor.countryCode}). Authorized currencies for this corridor: ${matchedCorridor.supportedCurrencies.join(', ')}.`);
        }
        // Payment methods validation: ensure at least one payment method is selected
        if (!Array.isArray(input.paymentMethods) || input.paymentMethods.length === 0) {
            throw new Error('At least one payment method must be selected for this P2P advertisement.');
        }
        const shouldPromote = Boolean(input.promoteListing);
        const promoTier = shouldPromote ? this.resolvePromotionTier(input.promotionTier) : null;
        const offerCode = `OFF-${Math.floor(100000 + Math.random() * 900000)}`;
        const wallet = shouldPromote ? await ledger_service_1.ledgerService.ensureWallet(userId) : null;
        const created = await prisma_1.prisma.$transaction(async (tx) => {
            const newOffer = await tx.p2POffer.create({
                data: {
                    offerCode,
                    userId,
                    side: input.side === 'BUY' ? client_1.P2PSide.BUY : client_1.P2PSide.SELL,
                    cryptoCurrency: cryptoCur,
                    fiatCurrency: input.fiatCurrency.toUpperCase(),
                    price: priceNum.toString(),
                    totalAmount: amountNum.toString(),
                    availableAmount: amountNum.toString(),
                    minLimit: minLimitNum.toString(),
                    maxLimit: maxLimitNum.toString(),
                    paymentMethods: JSON.stringify(input.paymentMethods?.length ? input.paymentMethods : ['Bank Transfer']),
                    paymentTerms: input.paymentTerms?.trim() || 'Payment via domestic instant transfer. Fast escrow release.',
                    paymentDetails: input.paymentDetails?.trim() || null,
                    locationCountry: input.locationCountry?.trim() || user.country || null,
                    locationCity: input.locationCity?.trim() || null,
                    status: client_1.P2POfferStatus.OPEN,
                },
            });
            let promoMeta = null;
            if (shouldPromote && promoTier && wallet) {
                promoMeta = await this.applyPromotionChargeTx(tx, userId, wallet.id, newOffer, promoTier);
            }
            return {
                offer: promoMeta?.updatedOffer || newOffer,
                promoMeta,
            };
        }, { timeout: 30000, maxWait: 10000 });
        notification_provider_1.notificationService
            .sendAdminAlert(`New P2P Marketplace Offer [${created.offer.offerCode}]`, `${user.email} published a P2P ${input.side} offer (${created.offer.offerCode}) for ${amountNum.toString()} ${cryptoCur} @ ${priceNum.toString()} ${input.fiatCurrency.toUpperCase()}.`, { offerCode: created.offer.offerCode, userId, email: user.email, side: input.side, cryptoCurrency: cryptoCur, fiatCurrency: input.fiatCurrency.toUpperCase() })
            .catch(() => { });
        return {
            success: true,
            offerCode: created.offer.offerCode,
            message: created.promoMeta
                ? `P2P advertisement published & promoted (${promoTier.name}) — $${created.promoMeta.feePaid} ${created.promoMeta.feeCurrency} charged.`
                : 'P2P advertisement published to marketplace successfully.',
            offer: created.offer,
            promotionTransactionCode: created.promoMeta?.promoTxCode || null,
        };
    }
    /**
     * Cancel/Close an active P2P Offer
     */
    async cancelOffer(userId, offerId) {
        const offer = await prisma_1.prisma.p2POffer.findUnique({ where: { id: offerId } });
        if (!offer)
            throw new Error('Offer not found.');
        if (offer.userId !== userId)
            throw new Error('Unauthorized to cancel this offer.');
        await prisma_1.prisma.p2POffer.update({
            where: { id: offerId },
            data: { status: client_1.P2POfferStatus.CANCELLED },
        });
        return {
            success: true,
            message: 'Offer closed successfully.',
        };
    }
    /**
     * Create a P2P Order and lock seller crypto into Escrow
     */
    async createP2POrder(takerUserId, params) {
        await this.ensureP2PReady();
        const taker = await prisma_1.prisma.user.findUnique({
            where: { id: takerUserId },
            select: {
                id: true,
                email: true,
                status: true,
                kycStatus: true,
                p2pOnboardingStatus: true,
                p2pBlocked: true,
                p2pBlockedReason: true,
            },
        });
        if (!taker || taker.status !== 'ACTIVE') {
            throw new Error('Your account is currently suspended or locked.');
        }
        if (taker.p2pBlocked) {
            throw new Error(`Your P2P trading access is restricted${taker.p2pBlockedReason ? `: ${taker.p2pBlockedReason}` : '. Contact support.'}`);
        }
        if (!(0, p2p_helpers_1.isInstitutionalDeskEmail)(taker.email) && (taker.p2pOnboardingStatus !== 'APPROVED' || taker.kycStatus !== 'APPROVED')) {
            throw new Error(this.getP2pEligibilityError(taker.p2pOnboardingStatus, taker.kycStatus, 'trade'));
        }
        const offer = await prisma_1.prisma.p2POffer.findUnique({
            where: { id: params.offerId },
            include: { user: true },
        });
        if (!offer || offer.status !== client_1.P2POfferStatus.OPEN) {
            throw makeP2PValidationError('Trade offer is no longer available or was closed', 400, 'P2P_OFFER_UNAVAILABLE');
        }
        if (offer.user.status !== 'ACTIVE' || offer.user.p2pBlocked) {
            throw makeP2PValidationError('This trader is currently unavailable on the P2P desk', 400, 'P2P_TRADER_UNAVAILABLE');
        }
        if (!(0, p2p_helpers_1.isInstitutionalDeskEmail)(offer.user.email) && offer.user.isAvailable === false) {
            throw makeP2PValidationError('This P2P merchant is currently OFFLINE (closed for new P2P orders). Please choose an online merchant.', 400, 'P2P_TRADER_OFFLINE');
        }
        // Strict Country / Corridor Availability Enforcement
        const [corridorsForOrder, priorityConfigsForOrder] = await Promise.all([
            this.getCorridorConfigs(),
            this.getPriorityDeskConfigs(),
        ]);
        const offerFiatUpper = String(offer.fiatCurrency || '').toUpperCase();
        const activeCorridorForOrder = corridorsForOrder.find((c) => c.enabled && String(c.primaryCurrency || '').toUpperCase() === offerFiatUpper);
        if (!activeCorridorForOrder) {
            const err = new Error(`P2P Not Available: P2P trading is not currently available for the ${offerFiatUpper} market corridor. Only explicitly enabled country corridors (such as India / INR) are open for P2P trading.`);
            err.status = 403;
            err.statusCode = 403;
            err.code = 'P2P_COUNTRY_NOT_AVAILABLE';
            throw err;
        }
        await featureControl_service_1.featureControlService.assertP2pCurrencyEnabled(offer.fiatCurrency);
        await featureControl_service_1.featureControlService.assertCurrencyEnabled(offer.cryptoCurrency);
        const parsedCryptoNum = Number(params.cryptoAmount);
        if (!Number.isFinite(parsedCryptoNum) || parsedCryptoNum <= 0) {
            throw makeP2PValidationError('Trade amount must be a valid number strictly greater than 0.', 400);
        }
        const cryptoAmountDec = new decimal_js_1.default(parsedCryptoNum.toString());
        const offerAvailDec = new decimal_js_1.default(offer.availableAmount.toString());
        if (offerAvailDec.lessThanOrEqualTo(0)) {
            throw makeP2PValidationError(`This offer has no remaining ${offer.cryptoCurrency} liquidity available.`, 400, 'P2P_LIQUIDITY_EXHAUSTED');
        }
        const priceDec = new decimal_js_1.default(offer.price.toString());
        // Authoritative server-side fiat computation (never trust client-supplied fiatAmount overrides)
        const fiatAmountDec = new decimal_js_1.default(cryptoAmountDec.times(priceDec).toFixed(2));
        // Enforce independent Platform-Wide P2P Risk Limits (never mixed with OTC limits)
        const p2pPlatformRisk = await this.getP2PPlatformRiskLimits();
        if (p2pPlatformRisk.enabled && offer.cryptoCurrency.toUpperCase() === 'USDT') {
            if (cryptoAmountDec.plus('0.0001').lessThan(p2pPlatformRisk.minOrderUsdt)) {
                throw makeP2PValidationError(`P2P order (${cryptoAmountDec.toFixed(2)} USDT) is below the platform P2P minimum (${p2pPlatformRisk.minOrderUsdt} USDT).`, 400, 'P2P_PLATFORM_BELOW_MIN');
            }
            if (cryptoAmountDec.minus('0.0001').greaterThan(p2pPlatformRisk.maxOrderUsdt)) {
                throw makeP2PValidationError(`P2P order (${cryptoAmountDec.toFixed(2)} USDT) exceeds the platform P2P single-order maximum (${p2pPlatformRisk.maxOrderUsdt.toLocaleString()} USDT).`, 400, 'P2P_PLATFORM_ABOVE_MAX');
            }
        }
        const isPriorityDeskOffer = (offer.user.email === 'treasury@avorabank.com' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(offer.user.email)) &&
            Boolean(activeCorridorForOrder.priorityDeskEnabled);
        const deskCfgForOrder = isPriorityDeskOffer ? priorityConfigsForOrder[offerFiatUpper] : undefined;
        if (deskCfgForOrder) {
            if (!deskCfgForOrder.enabled) {
                throw makeP2PValidationError(`Avora Priority P2P Desk (${offerFiatUpper}) is currently paused by Administration.`, 400, 'P2P_PRIORITY_DESK_PAUSED');
            }
            const deskMinUsdt = new decimal_js_1.default(deskCfgForOrder.minOrderUsdt);
            const deskMaxUsdt = new decimal_js_1.default(deskCfgForOrder.maxOrderUsdt);
            const effectiveMaxUsdt = decimal_js_1.default.min(deskMaxUsdt, offerAvailDec);
            if (cryptoAmountDec.plus('0.0001').lessThan(deskMinUsdt)) {
                throw makeP2PValidationError(`Order amount (${cryptoAmountDec.toFixed(2)} ${offer.cryptoCurrency}) is below the minimum order limit of ${deskMinUsdt.toFixed(2)} ${offer.cryptoCurrency} (${deskMinUsdt.times(priceDec).toFixed(2)} ${offer.fiatCurrency}).`, 400, 'P2P_BELOW_MIN_LIMIT');
            }
            if (cryptoAmountDec.minus('0.0001').greaterThan(offerAvailDec)) {
                throw makeP2PValidationError(`Requested amount (${cryptoAmountDec.toFixed(2)} ${offer.cryptoCurrency}) exceeds available liquidity (${offerAvailDec.toFixed(2)} ${offer.cryptoCurrency}). Maximum currently available: ${effectiveMaxUsdt.toFixed(2)} ${offer.cryptoCurrency}.`, 400, 'P2P_EXCEEDS_LIQUIDITY');
            }
            if (cryptoAmountDec.minus('0.0001').greaterThan(deskMaxUsdt)) {
                throw makeP2PValidationError(`Order amount (${cryptoAmountDec.toFixed(2)} ${offer.cryptoCurrency}) exceeds the maximum order limit of ${deskMaxUsdt.toFixed(2)} ${offer.cryptoCurrency} (${deskMaxUsdt.times(priceDec).toFixed(2)} ${offer.fiatCurrency}).`, 400, 'P2P_EXCEEDS_MAX_LIMIT');
            }
        }
        else {
            if (cryptoAmountDec.greaterThan(offerAvailDec.plus(new decimal_js_1.default('0.0001')))) {
                throw makeP2PValidationError(`Requested amount (${cryptoAmountDec.toFixed(2)} ${offer.cryptoCurrency}) exceeds offer available liquidity (${offerAvailDec.toFixed(2)} ${offer.cryptoCurrency}).`, 400, 'P2P_EXCEEDS_LIQUIDITY');
            }
            const minLimitDec = new decimal_js_1.default(offer.minLimit.toString());
            const rawMaxLimitDec = new decimal_js_1.default(offer.maxLimit.toString());
            const fullOfferFiatMax = offerAvailDec.times(priceDec);
            const effectiveFiatMax = decimal_js_1.default.min(rawMaxLimitDec, fullOfferFiatMax);
            if (fiatAmountDec.plus('0.05').lessThan(minLimitDec) || fiatAmountDec.minus('0.05').greaterThan(effectiveFiatMax)) {
                const minUsdtHint = priceDec.greaterThan(0) ? minLimitDec.div(priceDec).toFixed(2) : '0.00';
                const maxUsdtHint = priceDec.greaterThan(0) ? effectiveFiatMax.div(priceDec).toFixed(2) : '0.00';
                throw makeP2PValidationError(`Order total (${fiatAmountDec.toFixed(2)} ${offer.fiatCurrency} / ${cryptoAmountDec.toFixed(2)} ${offer.cryptoCurrency}) must be within allowed range (${minLimitDec.toFixed(2)} – ${effectiveFiatMax.toFixed(2)} ${offer.fiatCurrency} | ${minUsdtHint} – ${maxUsdtHint} ${offer.cryptoCurrency}).`, 400, 'P2P_OUT_OF_RANGE');
            }
        }
        const offerMethods = this.safeParsePaymentMethods(offer.paymentMethods);
        let chosenMethod = offerMethods[0] || 'Bank Transfer';
        if (params.selectedPaymentMethod && params.selectedPaymentMethod.trim()) {
            const requested = params.selectedPaymentMethod.trim();
            const matched = offerMethods.find((m) => m.toLowerCase() === requested.toLowerCase());
            if (!matched) {
                throw makeP2PValidationError(`Payment method "${requested}" is not accepted by this offer.`, 400);
            }
            chosenMethod = matched;
        }
        // Determine whether taker is buying or selling crypto:
        const takerIsBuying = (params.takerSide || offer.side) === 'BUY';
        let counterpartyId = offer.userId;
        let counterpartyEmail = offer.user.email;
        if (counterpartyId === takerUserId) {
            const treasuryUser = await prisma_1.prisma.user.findUnique({
                where: { email: 'treasury@avorabank.com' },
                select: { id: true, email: true },
            });
            if (treasuryUser && treasuryUser.id !== takerUserId) {
                counterpartyId = treasuryUser.id;
                counterpartyEmail = treasuryUser.email;
            }
            else {
                throw new Error('Self-trading is prohibited');
            }
        }
        const actualBuyerId = takerIsBuying ? takerUserId : counterpartyId;
        const sellerId = takerIsBuying ? counterpartyId : takerUserId;
        // Anti-spam / suspicious cancel-abuse protection: block buyer with >= 5 failed orders in 24h
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const recentAbuseCancels = await prisma_1.prisma.p2POrder.count({
            where: {
                buyerId: actualBuyerId,
                createdAt: { gte: oneDayAgo },
                OR: [
                    { status: client_1.P2POrderStatus.CANCELLED, cancelledBy: actualBuyerId },
                    { status: client_1.P2POrderStatus.EXPIRED, acceptedAt: { not: null } },
                ],
            },
        });
        if (recentAbuseCancels >= 5) {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: actualBuyerId,
                    action: 'P2P_ABUSE_FLAG',
                    entity: 'P2POrder',
                    details: `Blocked rapid P2P order creation: buyer accumulated ${recentAbuseCancels} cancelled/expired orders in 24h.`,
                },
            })
                .catch(() => { });
            throw new Error('Too many cancelled or expired P2P orders in the last 24 hours. New P2P orders are temporarily paused for account protection.');
        }
        const now = new Date();
        const isInstitutionalCounterparty = (0, p2p_helpers_1.isInstitutionalDeskEmail)(counterpartyEmail);
        const acceptExpiresAt = new Date(now.getTime() + p2p_helpers_1.P2P_TIMERS.ACCEPT_MINUTES * 60 * 1000);
        const paymentExpiresAt = new Date(now.getTime() + p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES * 60 * 1000);
        const cryptoCur = (offer.cryptoCurrency || 'USDT').toUpperCase();
        const fiatCur = (offer.fiatCurrency || 'USD').toUpperCase();
        // Format unique P2P Order ID: P2P + YYYYMMDD + 14 random digits (strictly separated from OTC IDs)
        const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
        const randomDigits = Math.floor(10000000000000 + Math.random() * 90000000000000).toString();
        const orderCode = `P2P${dateStr}${randomDigits}`;
        // 1. Ensure seller wallet outside the interactive transaction & load P2P marketplace fee config
        const [sellerWallet, p2pFeeSetting] = await Promise.all([
            ledger_service_1.ledgerService.ensureWallet(sellerId),
            prisma_1.prisma.cmsSetting.findUnique({ where: { key: 'p2p_fee_percent' } }).catch(() => null),
        ]);
        const rawFeePct = parseFloat(p2pFeeSetting?.value || '0');
        const platformFeePctDec = Number.isFinite(rawFeePct) && rawFeePct > 0 ? new decimal_js_1.default(rawFeePct) : new decimal_js_1.default(0);
        const platformFeeAmtDec = platformFeePctDec.greaterThan(0)
            ? new decimal_js_1.default(cryptoAmountDec.times(platformFeePctDec.div(100)).toFixed(8))
            : new decimal_js_1.default(0);
        // 2. Execute atomic Row-Lock on Offer Liquidity + Escrow Lock on seller's wallet
        const order = await prisma_1.prisma.$transaction(async (tx) => {
            // Atomic row lock on offer prevents concurrent overselling beyond available liquidity
            const lockedOfferRows = await tx.$queryRawUnsafe('SELECT `id`, `availableAmount`, `status` FROM `diw_p2p_offers` WHERE `id` = ? FOR UPDATE', offer.id);
            const lockedOffer = lockedOfferRows?.[0];
            if (!lockedOffer || lockedOffer.status !== client_1.P2POfferStatus.OPEN) {
                throw makeP2PValidationError('Trade offer is no longer open or was just filled by another order.', 400, 'P2P_OFFER_UNAVAILABLE');
            }
            const freshAvail = new decimal_js_1.default(lockedOffer.availableAmount.toString());
            if (cryptoAmountDec.minus('0.0001').greaterThan(freshAvail)) {
                throw makeP2PValidationError(`Requested amount (${cryptoAmountDec.toFixed(2)} ${cryptoCur}) exceeds remaining available liquidity (${freshAvail.toFixed(2)} ${cryptoCur}).`, 400, 'P2P_EXCEEDS_LIQUIDITY');
            }
            const sellerBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, sellerWallet.id, cryptoCur);
            const sellerAvail = new decimal_js_1.default(sellerBal.availableBalance.toString());
            if (sellerAvail.lessThan(cryptoAmountDec)) {
                const isTakerSelling = sellerId === takerUserId;
                throw makeP2PValidationError(isTakerSelling
                    ? `Insufficient ${cryptoCur} in your wallet for escrow lock (${sellerAvail.toFixed(2)} ${cryptoCur} available, ${cryptoAmountDec.toFixed(2)} required). Convert USD to ${cryptoCur} via Instant Swap (/dashboard?tab=swap) or deposit ${cryptoCur} before selling.`
                    : `This merchant currently has insufficient ${cryptoCur} available for escrow lock (${sellerAvail.toFixed(2)} ${cryptoCur} available, ${cryptoAmountDec.toFixed(2)} required). Please try another trader or a smaller amount.`, 400, 'P2P_INSUFFICIENT_ESCROW');
            }
            const newAvail = sellerAvail.minus(cryptoAmountDec);
            const newLocked = new decimal_js_1.default(sellerBal.lockedPrincipal.toString()).plus(cryptoAmountDec);
            await tx.walletBalance.update({
                where: { id: sellerBal.id },
                data: {
                    availableBalance: newAvail.toFixed(8),
                    lockedPrincipal: newLocked.toFixed(8),
                },
            });
            await ledger_service_1.ledgerService.recordJournal(tx, {
                idempotencyKey: `P2P-LOCK-${orderCode}`,
                referenceType: client_1.JournalReferenceType.P2P_ESCROW_LOCK,
                referenceId: orderCode,
                notes: `P2P escrow lock on ${orderCode} (${cryptoAmountDec.toFixed(4)} ${cryptoCur})`,
                createdBy: takerUserId,
                entries: [
                    {
                        accountId: `USER_AVAILABLE_${cryptoCur}`,
                        userId: sellerId,
                        direction: 'DEBIT',
                        amount: cryptoAmountDec.toFixed(8),
                        currency: cryptoCur,
                    },
                    {
                        accountId: `USER_ESCROW_LOCKED_${cryptoCur}`,
                        userId: sellerId,
                        direction: 'CREDIT',
                        amount: cryptoAmountDec.toFixed(8),
                        currency: cryptoCur,
                    },
                ],
            });
            const rem = decimal_js_1.default.max(new decimal_js_1.default(0), freshAvail.minus(cryptoAmountDec));
            const nextStatus = rem.lessThanOrEqualTo(0) ? client_1.P2POfferStatus.FILLED : client_1.P2POfferStatus.OPEN;
            await tx.p2POffer.update({
                where: { id: offer.id },
                data: {
                    availableAmount: rem.toFixed(8),
                    status: nextStatus,
                },
            });
            const initialStatus = isInstitutionalCounterparty
                ? client_1.P2POrderStatus.PENDING_PAYMENT
                : client_1.P2POrderStatus.PENDING;
            const newOrder = await tx.p2POrder.create({
                data: {
                    orderCode,
                    offerId: offer.id,
                    buyerId: actualBuyerId,
                    sellerId,
                    cryptoCurrency: cryptoCur,
                    fiatCurrency: fiatCur,
                    cryptoAmount: cryptoAmountDec.toFixed(8),
                    fiatAmount: fiatAmountDec.toFixed(8),
                    price: priceDec.toFixed(8),
                    platformFeePct: platformFeePctDec.toFixed(4),
                    platformFeeAmount: platformFeeAmtDec.toFixed(8),
                    selectedPaymentMethod: chosenMethod,
                    status: initialStatus,
                    acceptedAt: isInstitutionalCounterparty ? now : null,
                    acceptExpiresAt: isInstitutionalCounterparty ? null : acceptExpiresAt,
                    paymentExpiresAt: isInstitutionalCounterparty ? paymentExpiresAt : null,
                    escrowJournalId: `ESCROW-${orderCode}`,
                },
                include: {
                    buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    offer: true,
                    reviews: true,
                },
            });
            const formattedCrypto = (0, p2p_helpers_1.formatCryptoAmount)(cryptoAmountDec, cryptoCur);
            const initMsg = isInstitutionalCounterparty
                ? `[System] Order ${orderCode} auto-accepted by Avora Institutional Desk. Escrow of ${formattedCrypto} ${cryptoCur} is locked. Buyer has ${p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES} minutes to pay ${(0, p2p_helpers_1.formatFiatWithCurrency)(fiatAmountDec, fiatCur)} via ${chosenMethod}.`
                : `[System] Order ${orderCode} created (${formattedCrypto} ${cryptoCur} safely locked in Avora Escrow). Offer maker has ${p2p_helpers_1.P2P_TIMERS.ACCEPT_MINUTES} minutes to Accept or Decline before payment begins.`;
            await tx.p2PMessage.create({
                data: {
                    orderId: newOrder.id,
                    senderId: 'SYSTEM',
                    message: initMsg,
                },
            });
            return newOrder;
        }, { timeout: 45000, maxWait: 15000 });
        const formattedCrypto = (0, p2p_helpers_1.formatCryptoAmount)(cryptoAmountDec, cryptoCur);
        await Promise.all([
            (0, p2p_helpers_1.createP2PNotification)({
                userId: counterpartyId,
                type: 'P2P_NEW_ORDER',
                severity: 'INFO',
                title: `New P2P Order #${orderCode} (${formattedCrypto} ${cryptoCur})`,
                message: isInstitutionalCounterparty
                    ? `New order for ${(0, p2p_helpers_1.formatFiatWithCurrency)(fiatAmountDec, fiatCur)} via ${chosenMethod}. Escrow locked.`
                    : `Counterparty requested ${formattedCrypto} ${cryptoCur} (${(0, p2p_helpers_1.formatFiatWithCurrency)(fiatAmountDec, fiatCur)}) via ${chosenMethod}. Please Accept or Decline within ${p2p_helpers_1.P2P_TIMERS.ACCEPT_MINUTES} minutes.`,
                referenceCode: orderCode,
                amount: formattedCrypto,
                currency: cryptoCur,
                status: order.status,
            }),
            (0, p2p_helpers_1.createP2PNotification)({
                userId: takerUserId,
                type: 'P2P_ORDER_CREATED',
                severity: 'INFO',
                title: `P2P Order #${orderCode} Opened`,
                message: isInstitutionalCounterparty
                    ? `Order accepted. Settlement stage active for ${(0, p2p_helpers_1.formatFiatWithCurrency)(fiatAmountDec, fiatCur)} via ${chosenMethod} (${p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES}m window).`
                    : `Escrow locked (${formattedCrypto} ${cryptoCur}). Waiting for merchant acceptance before payment stage begins.`,
                referenceCode: orderCode,
                amount: formattedCrypto,
                currency: cryptoCur,
                status: order.status,
            }),
        ]);
        notification_provider_1.notificationService
            .sendAdminAlert(`New P2P Order Created [${orderCode}]`, `Order ${orderCode} (${formattedCrypto} ${cryptoCur} ↔ ${(0, p2p_helpers_1.formatFiatWithCurrency)(fiatAmountDec, fiatCur)} via ${chosenMethod}) created.\nBuyer: ${order.buyer.email} | Seller: ${order.seller.email} | Status: ${order.status}.`, { orderId: order.id, orderCode, buyerEmail: order.buyer.email, sellerEmail: order.seller.email, cryptoAmount: formattedCrypto, cryptoCurrency: cryptoCur, fiatCurrency: fiatCur, status: order.status })
            .catch(() => { });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: orderCode,
            userId: takerUserId,
            userEmail: takerUserId === order.buyerId ? order.buyer.email : order.seller.email,
            category: 'P2P',
            action: takerUserId === order.buyerId ? 'BUY' : 'SELL',
            asset: cryptoCur,
            amount: formattedCrypto,
            counterAsset: fiatCur,
            counterAmount: fiatAmountDec.toFixed(2),
            status: 'PENDING',
            paymentStatus: order.status,
            lifecycleStage: '1/4 P2P Order Created — Escrow Locked',
            balanceDelta: `Escrow Locked: ${formattedCrypto} ${cryptoCur}`,
            paymentMethod: chosenMethod,
            edgeCaseFlag: 'PENDING',
            summary: `P2P ${takerUserId === order.buyerId ? 'Buy' : 'Sell'} Order (${orderCode}): ${formattedCrypto} ${cryptoCur} ↔ ${fiatAmountDec.toFixed(2)} ${fiatCur} via ${chosenMethod}`,
            metadata: { orderId: order.id, buyerEmail: order.buyer.email, sellerEmail: order.seller.email },
        })
            .catch(() => { });
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)([order.buyerId, order.sellerId]);
        return this.formatOrderForUser(order, takerUserId, statsMap);
    }
    /**
     * Get user's P2P orders with filtering
     */
    async getUserOrders(userId, filter) {
        await this.ensureP2PReady();
        let statusCondition = undefined;
        if (filter === 'unpaid') {
            statusCondition = { in: [client_1.P2POrderStatus.PENDING, client_1.P2POrderStatus.ACCEPTED, client_1.P2POrderStatus.PENDING_PAYMENT] };
        }
        else if (filter === 'pending') {
            statusCondition = client_1.P2POrderStatus.PENDING;
        }
        else if (filter === 'paid') {
            statusCondition = { in: [client_1.P2POrderStatus.PAYMENT_SENT, client_1.P2POrderStatus.SELLER_CONFIRMING] };
        }
        else if (filter === 'dispute') {
            statusCondition = { in: [client_1.P2POrderStatus.DISPUTED, client_1.P2POrderStatus.FROZEN] };
        }
        else if (filter === 'fulfilled') {
            statusCondition = {
                in: [client_1.P2POrderStatus.COMPLETED, client_1.P2POrderStatus.CANCELLED, client_1.P2POrderStatus.DECLINED, client_1.P2POrderStatus.EXPIRED],
            };
        }
        else if (filter === 'ongoing') {
            statusCondition = {
                in: [
                    client_1.P2POrderStatus.PENDING,
                    client_1.P2POrderStatus.ACCEPTED,
                    client_1.P2POrderStatus.PENDING_PAYMENT,
                    client_1.P2POrderStatus.PAYMENT_SENT,
                    client_1.P2POrderStatus.SELLER_CONFIRMING,
                    client_1.P2POrderStatus.DISPUTED,
                    client_1.P2POrderStatus.FROZEN,
                ],
            };
        }
        const where = {
            OR: [{ buyerId: userId }, { sellerId: userId }],
        };
        if (statusCondition) {
            where.status = statusCondition;
        }
        const orders = await prisma_1.prisma.p2POrder.findMany({
            where,
            include: {
                buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                offer: true,
                reviews: true,
                messages: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                },
            },
            orderBy: { createdAt: 'desc' },
        });
        const cpIds = orders.map((o) => (o.sellerId === userId ? o.buyerId : o.sellerId));
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)(cpIds);
        return orders.map((o) => this.formatOrderForUser(o, userId, statsMap));
    }
    /**
     * Get single P2P order with full counterparty details & stage-gated payment instructions
     */
    async getOrderById(orderId, userId, callerRole) {
        await this.ensureP2PReady();
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: {
                buyer: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                seller: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                offer: true,
                reviews: true,
                messages: { orderBy: { createdAt: 'asc' } },
            },
        });
        if (!order)
            throw new Error('Order not found');
        const isAdminOrStaff = callerRole === 'ADMIN' || callerRole === 'STAFF' || callerRole === 'SUPER_ADMIN';
        if (!isAdminOrStaff && order.buyerId !== userId && order.sellerId !== userId) {
            throw new Error('Access denied to this order');
        }
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)([order.buyerId, order.sellerId]);
        const formatted = this.formatOrderForUser(order, userId, statsMap);
        const latestMsg = order.messages.length > 0 ? order.messages[order.messages.length - 1].message : formatted.lastMessage;
        return {
            ...formatted,
            lastMessage: latestMsg,
            messages: order.messages,
            paymentMethods: this.safeParsePaymentMethods(order.offer?.paymentMethods),
            paymentTerms: order.offer?.paymentTerms,
        };
    }
    /**
     * Counterparty / offer maker accepts a PENDING order, opening the buyer payment window & revealing payment details
     */
    async acceptOrder(orderId, userId) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: {
                buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, p2pBlocked: true, status: true } },
                seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, p2pBlocked: true, status: true } },
                offer: true,
                reviews: true,
            },
        });
        if (!order)
            throw new Error('Order not found');
        const acceptorUserId = order.offer?.userId || order.sellerId;
        if (acceptorUserId !== userId) {
            throw new Error('Only the counterparty receiving this order can accept it.');
        }
        const actor = order.buyerId === userId ? order.buyer : order.seller;
        if (order.isFrozen) {
            throw new Error('This order is currently frozen by Compliance.');
        }
        if (actor.status !== 'ACTIVE' || actor.p2pBlocked) {
            throw new Error('Your P2P trading access is currently restricted.');
        }
        if (order.status !== client_1.P2POrderStatus.PENDING) {
            throw new Error(`Order is already ${order.status} and cannot be accepted again.`);
        }
        if (order.acceptExpiresAt && new Date() > new Date(order.acceptExpiresAt)) {
            throw new Error('Acceptance deadline has elapsed. This order is pending expiration.');
        }
        const now = new Date();
        const paymentExpiresAt = new Date(now.getTime() + p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES * 60 * 1000);
        const fiatCur = (order.fiatCurrency || order.offer?.fiatCurrency || 'USD').toUpperCase();
        const cryptoCur = (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const methodLabel = order.selectedPaymentMethod || 'Bank Transfer';
        const acceptedOrder = await prisma_1.prisma.$transaction(async (tx) => {
            const fresh = await tx.p2POrder.findUnique({ where: { id: orderId } });
            if (!fresh || fresh.status !== client_1.P2POrderStatus.PENDING || fresh.isFrozen) {
                throw new Error(`Cannot accept order while status is ${fresh?.status || 'NOT_FOUND'}`);
            }
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.PENDING_PAYMENT,
                    acceptedAt: now,
                    paymentExpiresAt,
                },
                include: {
                    buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    offer: true,
                    reviews: true,
                },
            });
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[System] Order #${order.orderCode} accepted. Buyer now has ${p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES} minutes to pay ${(0, p2p_helpers_1.formatFiatWithCurrency)(order.fiatAmount.toString(), fiatCur)} via ${methodLabel} and click "I Have Paid".`,
                },
            });
            return ord;
        }, { timeout: 30000, maxWait: 10000 });
        const counterpartyNotifyId = order.buyerId === userId ? order.sellerId : order.buyerId;
        await (0, p2p_helpers_1.createP2PNotification)({
            userId: counterpartyNotifyId,
            type: 'P2P_ORDER_ACCEPTED',
            severity: 'SUCCESS',
            title: `Order #${order.orderCode} Accepted — ${p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES}m Payment Window Active`,
            message: `Counterparty accepted your order for ${(0, p2p_helpers_1.formatFiatWithCurrency)(order.fiatAmount.toString(), fiatCur)} via ${methodLabel}. Open your Trade Room to proceed.`,
            referenceCode: order.orderCode,
            amount: (0, p2p_helpers_1.formatCryptoAmount)(order.cryptoAmount, cryptoCur),
            currency: cryptoCur,
            status: client_1.P2POrderStatus.PENDING_PAYMENT,
        });
        notification_provider_1.notificationService
            .sendAdminAlert(`P2P Order Accepted [${order.orderCode}]`, `Order ${order.orderCode} accepted by ${acceptedOrder.seller.email}. Payment window (${p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES}m) active for buyer ${acceptedOrder.buyer.email}.`, { orderId: order.id, orderCode: order.orderCode, status: client_1.P2POrderStatus.PENDING_PAYMENT })
            .catch(() => { });
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)([acceptedOrder.buyerId, acceptedOrder.sellerId]);
        return this.formatOrderForUser(acceptedOrder, userId, statsMap);
    }
    /**
     * Counterparty / offer maker declines a PENDING order BEFORE payment starts, returning escrowed crypto to seller
     */
    async declineOrder(orderId, userId, reason) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: {
                buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                offer: true,
                reviews: true,
            },
        });
        if (!order)
            throw new Error('Order not found');
        const acceptorUserId = order.offer?.userId || order.sellerId;
        if (acceptorUserId !== userId) {
            throw new Error('Only the counterparty receiving this order can decline a pending order.');
        }
        if (order.isFrozen) {
            throw new Error('This order is frozen by Compliance and cannot be declined.');
        }
        if (order.status !== client_1.P2POrderStatus.PENDING) {
            throw new Error(`Cannot decline order while status is ${order.status}. Counterparty can only decline before accepting.`);
        }
        const cryptoAmountDec = new decimal_js_1.default(order.cryptoAmount.toString());
        const cryptoCur = (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const formattedCrypto = (0, p2p_helpers_1.formatCryptoAmount)(cryptoAmountDec, cryptoCur);
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(order.sellerId);
        const cleanReason = reason?.trim() || 'Merchant declined deal before payment window opened';
        const declinedOrder = await prisma_1.prisma.$transaction(async (tx) => {
            const freshOrder = await tx.p2POrder.findUnique({ where: { id: orderId } });
            if (!freshOrder || freshOrder.status !== client_1.P2POrderStatus.PENDING || freshOrder.isFrozen) {
                throw new Error(`Cannot decline order while status is ${freshOrder?.status || 'NOT_FOUND'}.`);
            }
            await (0, p2p_helpers_1.unlockEscrowToSellerTx)(tx, {
                sellerWalletId: sellerWallet.id,
                sellerId: order.sellerId,
                cryptoCurrency: cryptoCur,
                cryptoAmountDec,
                offerId: order.offerId,
                orderCode: order.orderCode,
                journalIdempotencyKey: `P2P-DECLINE-UNLOCK-${order.orderCode}`,
                actorUserId: userId,
            });
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.DECLINED,
                    cancelledBy: userId,
                    cancelReason: cleanReason,
                },
                include: {
                    buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    offer: true,
                    reviews: true,
                },
            });
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[System] Order #${order.orderCode} was declined (${cleanReason}). ${formattedCrypto} ${cryptoCur} returned to seller and buyer may trade with another vendor.`,
                },
            });
            return ord;
        }, { timeout: 30000, maxWait: 10000 });
        const counterpartyNotifyId = order.buyerId === userId ? order.sellerId : order.buyerId;
        await (0, p2p_helpers_1.createP2PNotification)({
            userId: counterpartyNotifyId,
            type: 'P2P_ORDER_DECLINED',
            severity: 'WARNING',
            title: `P2P Order #${order.orderCode} Declined`,
            message: `${cleanReason}. You can immediately place an order with another vendor in the marketplace.`,
            referenceCode: order.orderCode,
            status: client_1.P2POrderStatus.DECLINED,
        });
        notification_provider_1.notificationService
            .sendAdminAlert(`P2P Order Declined [${order.orderCode}]`, `Order ${order.orderCode} was declined (${cleanReason}). Escrowed crypto unlocked back to seller.`, { orderId: order.id, orderCode: order.orderCode, status: client_1.P2POrderStatus.DECLINED })
            .catch(() => { });
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)([declinedOrder.buyerId, declinedOrder.sellerId]);
        return this.formatOrderForUser(declinedOrder, userId, statsMap);
    }
    /**
     * Cancel an unpaid P2P order and unlock seller's escrowed crypto.
     * Once seller has accepted (PENDING_PAYMENT/ACCEPTED), only BUYER can cancel so seller cannot back out mid-transfer.
     */
    async cancelOrder(orderId, userId, reason) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: {
                buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true, isAvailable: true } },
                offer: true,
                reviews: true,
            },
        });
        if (!order)
            throw new Error('Order not found');
        if (order.buyerId !== userId && order.sellerId !== userId) {
            throw new Error('Access denied to this order');
        }
        if (order.isFrozen) {
            throw new Error('This order is frozen by Compliance and cannot be cancelled.');
        }
        const cancellableStatuses = [
            client_1.P2POrderStatus.PENDING,
            client_1.P2POrderStatus.ACCEPTED,
            client_1.P2POrderStatus.PENDING_PAYMENT,
            client_1.P2POrderStatus.PAYMENT_SENT,
            client_1.P2POrderStatus.DISPUTED,
        ];
        if (!cancellableStatuses.includes(order.status)) {
            throw new Error(`Cannot cancel order while status is ${order.status}. Only active or open orders can be cancelled.`);
        }
        // Protection rule:
        // If status is PAYMENT_SENT, only the buyer can cancel (since buyer claimed to have sent fiat; buyer cancel safely unlocks crypto back to seller).
        if (order.status === client_1.P2POrderStatus.PAYMENT_SENT && order.sellerId === userId) {
            throw new Error('Buyer has marked payment as sent. If payment was not received, please Open Dispute rather than cancelling.');
        }
        // If status is DISPUTED and payment was marked sent, seller cannot unilaterally cancel; buyer may cancel/withdraw dispute or admin will resolve.
        if (order.status === client_1.P2POrderStatus.DISPUTED && order.sellerId === userId && (order.paidAt || order.paymentProofUrl)) {
            throw new Error('This order is in dispute after payment was submitted. The buyer may withdraw their claim, or Avora Compliance will resolve the escrow.');
        }
        const cryptoAmountDec = new decimal_js_1.default(order.cryptoAmount.toString());
        const cryptoCur = (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(order.sellerId);
        const cleanReason = reason?.trim() ||
            (order.status === client_1.P2POrderStatus.DISPUTED
                ? order.buyerId === userId
                    ? 'Dispute withdrawn and trade cancelled by buyer'
                    : 'Dispute closed and trade cancelled by seller'
                : order.buyerId === userId
                    ? 'Cancelled by buyer before payment'
                    : 'Cancelled by seller before payment confirmation');
        const cancelledOrder = await prisma_1.prisma.$transaction(async (tx) => {
            const freshOrder = await tx.p2POrder.findUnique({ where: { id: orderId } });
            if (!freshOrder || !cancellableStatuses.includes(freshOrder.status) || freshOrder.isFrozen) {
                throw new Error(`Cannot cancel order while status is ${freshOrder?.status || 'NOT_FOUND'}. Only active orders can be cancelled.`);
            }
            if (freshOrder.status === client_1.P2POrderStatus.PAYMENT_SENT && freshOrder.sellerId === userId) {
                throw new Error('Buyer has marked payment as sent. Cannot cancel as seller.');
            }
            if (freshOrder.status === client_1.P2POrderStatus.DISPUTED && freshOrder.sellerId === userId && (freshOrder.paidAt || freshOrder.paymentProofUrl)) {
                throw new Error('Order is in dispute after payment was submitted. Cannot cancel as seller.');
            }
            await (0, p2p_helpers_1.unlockEscrowToSellerTx)(tx, {
                sellerWalletId: sellerWallet.id,
                sellerId: order.sellerId,
                cryptoCurrency: cryptoCur,
                cryptoAmountDec,
                offerId: order.offerId,
                orderCode: order.orderCode,
                journalIdempotencyKey: `P2P-CANCEL-UNLOCK-${order.orderCode}`,
                actorUserId: userId,
            });
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.CANCELLED,
                    cancelledBy: userId,
                    cancelReason: cleanReason,
                },
                include: {
                    buyer: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    seller: { select: { id: true, firstName: true, lastName: true, email: true, kycStatus: true, isP2pMerchant: true } },
                    offer: true,
                    reviews: true,
                },
            });
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[System] Order ${order.orderCode} was cancelled (${cleanReason}). Escrowed ${cryptoAmountDec.toFixed(2)} ${cryptoCur} has been unlocked back to the seller's available balance.`,
                },
            });
            return ord;
        }, { timeout: 30000, maxWait: 10000 });
        const counterpartyId = order.buyerId === userId ? order.sellerId : order.buyerId;
        await (0, p2p_helpers_1.createP2PNotification)({
            userId: counterpartyId,
            type: 'P2P_ORDER_CANCELLED',
            severity: 'WARNING',
            title: `P2P Order #${order.orderCode} Cancelled`,
            message: `${cleanReason}. Escrowed ${cryptoAmountDec.toFixed(2)} ${cryptoCur} has been returned to the seller.`,
            referenceCode: order.orderCode,
            status: client_1.P2POrderStatus.CANCELLED,
        });
        notification_provider_1.notificationService
            .sendAdminAlert(`P2P Order Cancelled [${order.orderCode}]`, `Order ${order.orderCode} was cancelled (${cleanReason}). ${cryptoAmountDec.toFixed(4)} ${cryptoCur} unlocked back to seller.`, { orderId: order.id, orderCode: order.orderCode, status: client_1.P2POrderStatus.CANCELLED })
            .catch(() => { });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: order.orderCode,
            userId,
            userName: userId === cancelledOrder.buyerId
                ? `${cancelledOrder.buyer?.firstName || ''} ${cancelledOrder.buyer?.lastName || ''}`.trim()
                : `${cancelledOrder.seller?.firstName || ''} ${cancelledOrder.seller?.lastName || ''}`.trim(),
            userEmail: userId === cancelledOrder.buyerId ? cancelledOrder.buyer?.email : cancelledOrder.seller?.email,
            category: 'P2P',
            action: userId === cancelledOrder.buyerId ? 'BUY' : 'SELL',
            asset: cryptoCur,
            amount: cryptoAmountDec.toFixed(6),
            counterAsset: order.fiatCurrency,
            counterAmount: order.fiatAmount.toString(),
            status: 'CANCELLED',
            paymentStatus: 'CANCELLED',
            lifecycleStage: 'Cancelled — Escrow Unlocked to Seller',
            balanceDelta: `+${cryptoAmountDec.toFixed(4)} ${cryptoCur} (Unlocked)`,
            paymentMethod: 'P2P_ESCROW',
            edgeCaseFlag: 'CANCELLED',
            summary: `P2P Order ${order.orderCode} cancelled (${cleanReason}). ${cryptoAmountDec.toFixed(4)} ${cryptoCur} returned to seller.`,
            metadata: { orderId: order.id, reason: cleanReason },
        })
            .catch(() => { });
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)([cancelledOrder.buyerId, cancelledOrder.sellerId]);
        return this.formatOrderForUser(cancelledOrder, userId, statsMap);
    }
    /**
     * Buyer confirms fiat payment was sent with optional receipt image & anti-replay paymentReference
     */
    async markPaymentSent(orderId, userId, proofUrl, paymentReference) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: { buyer: true, seller: true, offer: true },
        });
        if (!order)
            throw new Error('Order not found');
        if (order.buyerId !== userId) {
            throw new Error('Only the buyer can confirm payment');
        }
        if (order.isFrozen) {
            throw new Error('This order is currently frozen by Compliance.');
        }
        if (order.buyer.status !== 'ACTIVE' || order.buyer.p2pBlocked) {
            throw new Error('Your P2P trading access is restricted.');
        }
        if (order.status === client_1.P2POrderStatus.PENDING) {
            throw new Error('Wait for the seller to accept this order before marking payment as sent.');
        }
        if (order.status !== client_1.P2POrderStatus.PENDING_PAYMENT && order.status !== client_1.P2POrderStatus.ACCEPTED) {
            throw new Error(`Order is already in status: ${order.status}`);
        }
        const cleanRef = paymentReference?.trim() || '';
        if (cleanRef && cleanRef.length >= 5) {
            const duplicate = await prisma_1.prisma.p2POrder.findFirst({
                where: {
                    id: { not: orderId },
                    paymentReference: cleanRef,
                    status: {
                        in: [
                            client_1.P2POrderStatus.PAYMENT_SENT,
                            client_1.P2POrderStatus.SELLER_CONFIRMING,
                            client_1.P2POrderStatus.COMPLETED,
                            client_1.P2POrderStatus.DISPUTED,
                            client_1.P2POrderStatus.FROZEN,
                        ],
                    },
                },
                select: { orderCode: true },
            });
            if (duplicate) {
                throw new Error(`Duplicate payment reference detected (${cleanRef}). This transaction reference is already recorded on order ${duplicate.orderCode}.`);
            }
        }
        const now = new Date();
        const sellerConfirmDeadlineAt = new Date(now.getTime() + p2p_helpers_1.P2P_TIMERS.SELLER_CONFIRM_MINUTES * 60 * 1000);
        const fiatCur = (order.fiatCurrency || order.offer?.fiatCurrency || 'USD').toUpperCase();
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const fresh = await tx.p2POrder.findUnique({ where: { id: orderId } });
            if (!fresh || (fresh.status !== client_1.P2POrderStatus.PENDING_PAYMENT && fresh.status !== client_1.P2POrderStatus.ACCEPTED)) {
                throw new Error(`Order is already in status: ${fresh?.status || 'NOT_FOUND'}`);
            }
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.PAYMENT_SENT,
                    paymentProofUrl: proofUrl || null,
                    paymentReference: cleanRef || null,
                    paidAt: now,
                    sellerConfirmDeadlineAt,
                },
            });
            const proofParts = [
                cleanRef ? `Ref: ${cleanRef}` : null,
                proofUrl ? `Receipt uploaded` : null,
            ].filter(Boolean);
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[System] Buyer marked fiat payment (${(0, p2p_helpers_1.formatFiatWithCurrency)(order.fiatAmount.toString(), fiatCur)}) as sent${proofParts.length ? ` (${proofParts.join(' • ')})` : ''}. Seller (${order.seller.firstName || 'Seller'}), please verify receipt and release escrow within ${p2p_helpers_1.P2P_TIMERS.SELLER_CONFIRM_MINUTES} minutes.`,
                    attachmentUrl: proofUrl || null,
                },
            });
            return ord;
        }, { timeout: 30000, maxWait: 10000 });
        await Promise.all([
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.sellerId,
                type: 'P2P_PAYMENT_SENT',
                severity: 'WARNING',
                title: `Buyer Paid on Order #${order.orderCode}`,
                message: `Buyer confirmed transfer of ${(0, p2p_helpers_1.formatFiatWithCurrency)(order.fiatAmount.toString(), fiatCur)}${cleanRef ? ` (Ref: ${cleanRef})` : ''}. Verify your account and release ${order.cryptoCurrency || 'USDT'}.`,
                referenceCode: order.orderCode,
                amount: new decimal_js_1.default(order.cryptoAmount.toString()).toFixed(2),
                currency: order.cryptoCurrency || 'USDT',
                status: client_1.P2POrderStatus.PAYMENT_SENT,
            }),
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.buyerId,
                type: 'P2P_PAYMENT_RECORDED',
                severity: 'INFO',
                title: `Payment Marked Sent on #${order.orderCode}`,
                message: `Seller has ${p2p_helpers_1.P2P_TIMERS.SELLER_CONFIRM_MINUTES} minutes to verify & release crypto before automatic dispute escalation.`,
                referenceCode: order.orderCode,
                status: client_1.P2POrderStatus.PAYMENT_SENT,
            }),
        ]);
        notification_provider_1.notificationService
            .sendAdminAlert(`P2P Buyer Marked Payment Sent [${order.orderCode}]`, `Buyer ${order.buyer.email} confirmed fiat payment of ${(0, p2p_helpers_1.formatFiatWithCurrency)(order.fiatAmount.toString(), fiatCur)}${cleanRef ? ` (Ref: ${cleanRef})` : ''} to seller ${order.seller.email}.`, { orderId: order.id, orderCode: order.orderCode, paymentReference: cleanRef || null, status: client_1.P2POrderStatus.PAYMENT_SENT })
            .catch(() => { });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: order.orderCode,
            userId: order.buyerId,
            userEmail: order.buyer.email,
            category: 'P2P',
            action: 'BUY',
            asset: (order.cryptoCurrency || 'USDT').toUpperCase(),
            amount: order.cryptoAmount.toString(),
            counterAsset: fiatCur,
            counterAmount: order.fiatAmount.toString(),
            status: 'PROCESSING',
            paymentStatus: 'PAYMENT_SENT',
            lifecycleStage: '2/4 Buyer Marked Fiat Paid — Awaiting Seller Release',
            txHash: cleanRef || null,
            paymentMethod: 'P2P_ESCROW',
            edgeCaseFlag: 'NONE',
            summary: `P2P Payment Sent (${order.orderCode}): Buyer ${order.buyer.email} paid ${order.fiatAmount.toString()} ${fiatCur} (Ref: ${cleanRef || 'N/A'})`,
            metadata: { orderId: order.id, sellerEmail: order.seller.email, proofUrl },
        })
            .catch(() => { });
        return updated;
    }
    /**
     * Seller releases escrowed crypto directly into buyer's wallet
     */
    async releaseOrderEscrow(orderId, userId, twoFactorCode) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: { buyer: true, seller: true, offer: true },
        });
        if (!order)
            throw new Error('Order not found');
        if (order.sellerId !== userId) {
            throw new Error('Only the seller can release escrowed funds');
        }
        if (order.isFrozen || order.status === client_1.P2POrderStatus.FROZEN) {
            throw new Error('This trade has been frozen by Compliance. Contact admin support.');
        }
        const releasableStatuses = [
            client_1.P2POrderStatus.PAYMENT_SENT,
            client_1.P2POrderStatus.SELLER_CONFIRMING,
            client_1.P2POrderStatus.DISPUTED,
        ];
        if (!releasableStatuses.includes(order.status)) {
            throw new Error(`Cannot release funds while order is in status: ${order.status}`);
        }
        await auth_service_1.authService.verify2faForUser(userId, twoFactorCode);
        const cryptoAmountDec = new decimal_js_1.default(order.cryptoAmount.toString());
        const cryptoCur = (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const now = new Date();
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(order.sellerId);
        const buyerWallet = await ledger_service_1.ledgerService.ensureWallet(order.buyerId);
        const releaseResult = await prisma_1.prisma.$transaction(async (tx) => {
            const freshOrder = await tx.p2POrder.findUnique({ where: { id: orderId } });
            if (!freshOrder || freshOrder.isFrozen || !releasableStatuses.includes(freshOrder.status)) {
                throw new Error(`Cannot release funds while order is in status: ${freshOrder?.status || 'NOT_FOUND'}`);
            }
            const rel = await (0, p2p_helpers_1.releaseEscrowToBuyerTx)(tx, {
                order: { ...freshOrder, cryptoCurrency: cryptoCur },
                sellerWalletId: sellerWallet.id,
                buyerWalletId: buyerWallet.id,
                actorUserId: userId,
                txCodePrefix: 'E',
                idempotencyPrefix: 'P2P-ESCROW-REL',
                notesPrefix: 'P2P escrow released',
            });
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.COMPLETED,
                    completedAt: now,
                },
            });
            const feeNote = rel.platformFee.greaterThan(0)
                ? ` (Net credited: ${rel.buyerNetCrypto.toFixed(4)} ${cryptoCur}; ${rel.feePctStr}% platform fee: ${rel.platformFee.toFixed(4)} ${cryptoCur})`
                : '';
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[System] Seller confirmed payment! ${rel.buyerNetCrypto.toFixed(2)} ${cryptoCur} has been released from escrow into Buyer's available wallet balance${feeNote}.`,
                },
            });
            return { ord, rel };
        }, { timeout: 45000, maxWait: 15000 });
        const { ord: completedOrder, rel } = releaseResult;
        await Promise.all([
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.buyerId,
                type: 'P2P_ESCROW_RELEASED',
                severity: 'SUCCESS',
                title: `Crypto Released on #${order.orderCode}`,
                message: `${rel.buyerNetCrypto.toFixed(2)} ${cryptoCur} has been credited to your wallet${rel.platformFee.greaterThan(0) ? ` (${rel.feePctStr}% platform fee: ${rel.platformFee.toFixed(4)} ${cryptoCur})` : ''}. You can now leave feedback for the seller.`,
                referenceCode: order.orderCode,
                amount: rel.buyerNetCrypto.toFixed(2),
                currency: cryptoCur,
                status: client_1.P2POrderStatus.COMPLETED,
            }),
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.sellerId,
                type: 'P2P_ORDER_COMPLETED',
                severity: 'SUCCESS',
                title: `P2P Order #${order.orderCode} Completed`,
                message: `You released ${cryptoAmountDec.toFixed(2)} ${cryptoCur} from escrow${rel.platformFee.greaterThan(0) ? ` (Platform fee: ${rel.platformFee.toFixed(4)} ${cryptoCur})` : ''}. Leave feedback for the buyer in your Trade Room.`,
                referenceCode: order.orderCode,
                amount: cryptoAmountDec.toFixed(2),
                currency: cryptoCur,
                status: client_1.P2POrderStatus.COMPLETED,
            }),
        ]);
        notification_provider_1.notificationService
            .sendAdminAlert(`P2P Order Completed & Escrow Released [${order.orderCode}]`, `Order ${order.orderCode} completed! Seller ${order.seller.email} released ${rel.buyerNetCrypto.toFixed(4)} ${cryptoCur} to buyer ${order.buyer.email}${rel.platformFee.greaterThan(0) ? ` (${rel.feePctStr}% fee: ${rel.platformFee.toFixed(4)} ${cryptoCur})` : ''}.`, { orderId: order.id, orderCode: order.orderCode, status: client_1.P2POrderStatus.COMPLETED, netCrypto: rel.buyerNetCrypto.toFixed(4), currency: cryptoCur })
            .catch(() => { });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: order.orderCode,
            userId: order.buyerId,
            userEmail: order.buyer.email,
            category: 'P2P',
            action: 'BUY',
            asset: cryptoCur,
            amount: rel.buyerNetCrypto.toFixed(4),
            counterAsset: order.fiatCurrency || 'INR',
            counterAmount: order.fiatAmount.toString(),
            feeAmount: rel.platformFee.toFixed(4),
            feeCurrency: cryptoCur,
            status: 'COMPLETED',
            paymentStatus: 'SETTLED',
            lifecycleStage: '4/4 P2P Escrow Released & Buyer Wallet Credited',
            balanceDelta: `+${rel.buyerNetCrypto.toFixed(4)} ${cryptoCur} → ${order.buyer.email}`,
            paymentMethod: 'P2P_ESCROW',
            edgeCaseFlag: 'NONE',
            summary: `P2P Order Completed (${order.orderCode}): ${rel.buyerNetCrypto.toFixed(4)} ${cryptoCur} released from ${order.seller.email} to ${order.buyer.email}`,
            metadata: { orderId: order.id, sellerEmail: order.seller.email, feePct: rel.feePctStr },
        })
            .catch(() => { });
        return completedOrder;
    }
    /**
     * Admin / Priority Desk: Directly fulfill an INR P2P transaction from admin panel or client view.
     * Confirms payment, settles escrow, and credits buyer wallet.
     */
    async fulfillPriorityOrder(orderId, adminUserId, releaseNote) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: {
                buyer: true,
                seller: true,
                offer: true,
            },
        });
        if (!order)
            throw new Error('P2P Order not found');
        const fiatCur = (order.fiatCurrency || order.offer?.fiatCurrency || 'USD').toUpperCase();
        if (fiatCur !== 'INR') {
            throw new Error(`AVORA Priority P2P direct fulfillment is specifically and only configured for INR transactions (Current order currency: ${fiatCur}).`);
        }
        const finalizedStatuses = [
            client_1.P2POrderStatus.COMPLETED,
            client_1.P2POrderStatus.CANCELLED,
            client_1.P2POrderStatus.DECLINED,
            client_1.P2POrderStatus.EXPIRED,
        ];
        if (finalizedStatuses.includes(order.status)) {
            throw new Error(`Order ${order.orderCode} is already ${order.status} and cannot be fulfilled again.`);
        }
        const cryptoAmountDec = new decimal_js_1.default(order.cryptoAmount.toString());
        const cryptoCur = (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const now = new Date();
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(order.sellerId);
        const buyerWallet = await ledger_service_1.ledgerService.ensureWallet(order.buyerId);
        let releasedSummary = null;
        const fulfilledOrder = await prisma_1.prisma.$transaction(async (tx) => {
            const fresh = await tx.p2POrder.findUnique({ where: { id: orderId } });
            if (!fresh || finalizedStatuses.includes(fresh.status)) {
                throw new Error(`Cannot fulfill order while status is ${fresh?.status || 'NOT_FOUND'}`);
            }
            releasedSummary = await (0, p2p_helpers_1.releaseEscrowToBuyerTx)(tx, {
                order: { ...fresh, cryptoCurrency: cryptoCur },
                sellerWalletId: sellerWallet.id,
                buyerWalletId: buyerWallet.id,
                actorUserId: adminUserId,
                txCodePrefix: 'TX-PRIORITY',
                idempotencyPrefix: 'ADMIN-FULFILL',
                notesPrefix: 'AVORA Priority P2P (INR) Settlement',
            });
            const noteText = releaseNote ? String(releaseNote).trim() : 'Instant domestic INR settlement verified & fulfilled by Avora Priority Settlement Desk.';
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.COMPLETED,
                    isFrozen: false,
                    frozenReason: null,
                    paidAt: fresh.paidAt || now,
                    completedAt: now,
                    disputeResolvedBy: adminUserId,
                    paymentReference: fresh.paymentReference || 'AVORA_PRIORITY_INR_FULFILLED',
                },
                include: {
                    buyer: true,
                    seller: true,
                    offer: true,
                    reviews: true,
                },
            });
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[⚡ Priority Desk Fulfillment] Avora Bank Administrator directly verified INR payment and released ${cryptoAmountDec.toFixed(2)} ${cryptoCur} from escrow to buyer ${order.buyer.firstName || 'Client'}. Note: ${noteText}`,
                },
            });
            return ord;
        }, { timeout: 45000, maxWait: 15000 });
        await prisma_1.prisma.adminAuditLog.create({
            data: {
                userId: adminUserId,
                action: 'ADMIN_FULFILL_PRIORITY_P2P',
                entity: 'P2POrder',
                entityId: orderId,
                details: `Admin directly fulfilled AVORA Priority P2P order ${order.orderCode} (INR transaction). Released ${cryptoAmountDec.toFixed(2)} ${cryptoCur}.`,
            },
        });
        await Promise.all([
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.buyerId,
                type: 'P2P_ORDER_COMPLETED',
                severity: 'SUCCESS',
                title: `AVORA Priority P2P Order #${order.orderCode} Fulfilled`,
                message: `Your INR Priority P2P trade is completed! ${cryptoAmountDec.toFixed(2)} ${cryptoCur} has been released and credited to your available wallet balance.`,
                referenceCode: order.orderCode,
                amount: cryptoAmountDec.toFixed(2),
                currency: cryptoCur,
                status: client_1.P2POrderStatus.COMPLETED,
            }),
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.sellerId,
                type: 'P2P_ORDER_COMPLETED',
                severity: 'INFO',
                title: `AVORA Priority P2P Order #${order.orderCode} Fulfilled`,
                message: `Priority INR trade ${order.orderCode} completed by Settlement Desk.`,
                referenceCode: order.orderCode,
                amount: cryptoAmountDec.toFixed(2),
                currency: cryptoCur,
                status: client_1.P2POrderStatus.COMPLETED,
            }),
        ]);
        notification_provider_1.notificationService
            .sendAdminAlert(`AVORA Priority P2P Fulfilled [${order.orderCode}]`, `Admin fulfilled INR order ${order.orderCode}. ${cryptoAmountDec.toFixed(2)} ${cryptoCur} released to buyer ${order.buyer.email}.`, { orderId: order.id, orderCode: order.orderCode, status: client_1.P2POrderStatus.COMPLETED })
            .catch(() => { });
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)([fulfilledOrder.buyerId, fulfilledOrder.sellerId]);
        return this.formatOrderForUser(fulfilledOrder, adminUserId, statsMap);
    }
    /**
     * Admin: Directly cancel any active/stalled P2P order and automatically refund escrow to seller
     */
    async adminCancelOrder(orderId, adminUserId, reason) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: {
                buyer: true,
                seller: true,
                offer: true,
            },
        });
        if (!order)
            throw new Error('P2P Order not found');
        const closedStatuses = [
            client_1.P2POrderStatus.COMPLETED,
            client_1.P2POrderStatus.CANCELLED,
            client_1.P2POrderStatus.DECLINED,
            client_1.P2POrderStatus.EXPIRED,
        ];
        if (closedStatuses.includes(order.status)) {
            throw new Error(`Order ${order.orderCode} is already ${order.status} and cannot be cancelled.`);
        }
        const cryptoAmountDec = new decimal_js_1.default(order.cryptoAmount.toString());
        const cryptoCur = (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase();
        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(order.sellerId);
        const cleanReason = reason ? String(reason).trim() : 'Cancelled by Avora Compliance Administrator (Escrow Refunded)';
        const cancelledOrder = await prisma_1.prisma.$transaction(async (tx) => {
            const fresh = await tx.p2POrder.findUnique({ where: { id: orderId } });
            if (!fresh || closedStatuses.includes(fresh.status)) {
                throw new Error(`Order ${order.orderCode} has already been finalized.`);
            }
            await (0, p2p_helpers_1.unlockEscrowToSellerTx)(tx, {
                sellerWalletId: sellerWallet.id,
                sellerId: order.sellerId,
                cryptoCurrency: cryptoCur,
                cryptoAmountDec,
                offerId: order.offerId,
                orderCode: order.orderCode,
                journalIdempotencyKey: `P2P-ADMIN-CANCEL-${order.orderCode}`,
                actorUserId: adminUserId,
            });
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.CANCELLED,
                    isFrozen: false,
                    frozenReason: null,
                    cancelledBy: adminUserId,
                    cancelReason: cleanReason,
                    disputeResolvedBy: adminUserId,
                },
                include: {
                    buyer: true,
                    seller: true,
                    offer: true,
                    reviews: true,
                },
            });
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[Admin Action] Order ${order.orderCode} was cancelled by Admin Compliance. Escrow of ${cryptoAmountDec.toFixed(2)} ${cryptoCur} has been automatically refunded to ${order.seller.email}'s available balance. Note: ${cleanReason}`,
                },
            });
            return ord;
        }, { timeout: 35000, maxWait: 12000 });
        await prisma_1.prisma.adminAuditLog.create({
            data: {
                userId: adminUserId,
                action: 'ADMIN_CANCEL_P2P_ORDER',
                entity: 'P2POrder',
                entityId: orderId,
                details: `Admin cancelled order ${order.orderCode} (${cleanReason}). Escrowed ${cryptoAmountDec.toFixed(4)} ${cryptoCur} refunded to seller.`,
            },
        });
        await Promise.all([
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.sellerId,
                type: 'P2P_ORDER_CANCELLED',
                severity: 'INFO',
                title: `P2P Order #${order.orderCode} Cancelled — Escrow Refunded`,
                message: `Order #${order.orderCode} was cancelled by Admin. ${cryptoAmountDec.toFixed(2)} ${cryptoCur} has been returned to your available wallet balance.`,
                referenceCode: order.orderCode,
                amount: cryptoAmountDec.toFixed(2),
                currency: cryptoCur,
                status: client_1.P2POrderStatus.CANCELLED,
            }),
            (0, p2p_helpers_1.createP2PNotification)({
                userId: order.buyerId,
                type: 'P2P_ORDER_CANCELLED',
                severity: 'WARNING',
                title: `P2P Order #${order.orderCode} Cancelled`,
                message: `Order #${order.orderCode} was cancelled by Admin (${cleanReason}). No payment was captured.`,
                referenceCode: order.orderCode,
                status: client_1.P2POrderStatus.CANCELLED,
            }),
        ]);
        notification_provider_1.notificationService
            .sendAdminAlert(`Admin Cancelled P2P Order [${order.orderCode}]`, `Admin cancelled order ${order.orderCode}. ${cryptoAmountDec.toFixed(2)} ${cryptoCur} refunded to seller ${order.seller.email}. Reason: ${cleanReason}`, { orderId: order.id, orderCode: order.orderCode, status: client_1.P2POrderStatus.CANCELLED })
            .catch(() => { });
        const statsMap = await (0, p2p_helpers_1.computeUserP2PStatsMap)([cancelledOrder.buyerId, cancelledOrder.sellerId]);
        return this.formatOrderForUser(cancelledOrder, adminUserId, statsMap);
    }
    /**
     * Get detailed P2P earnings and commission metrics for a user
     */
    async getUserP2PEarnings(userId) {
        const [userOrders, userOffers, spotRates] = await Promise.all([
            prisma_1.prisma.p2POrder.findMany({
                where: {
                    OR: [{ buyerId: userId }, { sellerId: userId }],
                    status: client_1.P2POrderStatus.COMPLETED,
                },
                include: { offer: true },
                orderBy: { completedAt: 'desc' },
            }),
            prisma_1.prisma.p2POffer.findMany({
                where: { userId },
                select: { id: true, offerCode: true, fiatCurrency: true, cryptoCurrency: true, price: true, status: true, availableAmount: true, totalAmount: true },
            }),
            rate_service_1.rateService.getLiveRates(),
        ]);
        let totalTurnoverCrypto = new decimal_js_1.default(0);
        let totalSpreadProfitUsd = new decimal_js_1.default(0);
        let totalPlatformFeeSaved = new decimal_js_1.default(0);
        const tradeBreakdown = userOrders.map((o) => {
            const isSeller = o.sellerId === userId;
            const cryptoAmt = new decimal_js_1.default(o.cryptoAmount.toString());
            const fiatAmt = new decimal_js_1.default(o.fiatAmount.toString());
            const rate = new decimal_js_1.default(o.price.toString());
            const cur = (o.fiatCurrency || 'USD').toUpperCase();
            const crypto = (o.cryptoCurrency || 'USDT').toUpperCase();
            totalTurnoverCrypto = totalTurnoverCrypto.plus(cryptoAmt);
            const benchmarkRate = spotRates.rates[cur] ? new decimal_js_1.default(spotRates.rates[cur]) : rate;
            let spreadProfitUsd = new decimal_js_1.default(0);
            if (isSeller && benchmarkRate.greaterThan(0)) {
                const diff = rate.minus(benchmarkRate);
                if (diff.greaterThan(0)) {
                    spreadProfitUsd = diff.times(cryptoAmt).div(benchmarkRate);
                }
            }
            totalSpreadProfitUsd = totalSpreadProfitUsd.plus(spreadProfitUsd);
            const feeSaved = cryptoAmt.times(0.005);
            totalPlatformFeeSaved = totalPlatformFeeSaved.plus(feeSaved);
            return {
                orderId: o.id,
                orderCode: o.orderCode,
                completedAt: o.completedAt || o.createdAt,
                role: isSeller ? 'Seller (Maker)' : 'Buyer',
                cryptoAmount: cryptoAmt.toFixed(2),
                cryptoCurrency: crypto,
                fiatAmount: fiatAmt.toFixed(2),
                fiatCurrency: cur,
                price: rate.toFixed(2),
                benchmarkRate: benchmarkRate.toFixed(2),
                spreadProfitUsd: spreadProfitUsd.toFixed(2),
                status: o.status,
            };
        });
        const activeListings = userOffers.filter((o) => o.status === client_1.P2POfferStatus.OPEN || o.status === client_1.P2POfferStatus.PAUSED);
        return {
            completedTradesCount: userOrders.length,
            totalVolumeCrypto: totalTurnoverCrypto.toFixed(2),
            totalEstimatedProfitUsd: totalSpreadProfitUsd.toFixed(2),
            totalFeeSavedUsd: totalPlatformFeeSaved.toFixed(2),
            activeListingsCount: activeListings.length,
            registeredCorridor: activeListings[0]?.fiatCurrency || null,
            trades: tradeBreakdown,
        };
    }
    /**
     * Open a dispute on an ongoing order with 180-minute Compliance SLA tracking
     */
    async disputeOrder(orderId, userId, reason) {
        const order = await prisma_1.prisma.p2POrder.findUnique({ where: { id: orderId } });
        if (!order)
            throw new Error('Order not found');
        if (order.buyerId !== userId && order.sellerId !== userId) {
            throw new Error('Access denied');
        }
        const closedStatuses = [
            client_1.P2POrderStatus.COMPLETED,
            client_1.P2POrderStatus.CANCELLED,
            client_1.P2POrderStatus.DECLINED,
            client_1.P2POrderStatus.EXPIRED,
        ];
        if (closedStatuses.includes(order.status)) {
            throw new Error(`Cannot dispute an already finalized order (${order.status})`);
        }
        if (order.status === client_1.P2POrderStatus.DISPUTED) {
            throw new Error('This order is already in dispute.');
        }
        const now = new Date();
        const disputeDeadlineAt = new Date(now.getTime() + p2p_helpers_1.P2P_TIMERS.DISPUTE_SLA_MINUTES * 60 * 1000);
        const updated = await prisma_1.prisma.$transaction(async (tx) => {
            const ord = await tx.p2POrder.update({
                where: { id: orderId },
                data: {
                    status: client_1.P2POrderStatus.DISPUTED,
                    disputedAt: now,
                    disputeDeadlineAt,
                    disputedBy: userId,
                    disputeReason: reason,
                },
            });
            await tx.p2PMessage.create({
                data: {
                    orderId,
                    senderId: 'SYSTEM',
                    message: `[System] Dispute opened (${p2p_helpers_1.P2P_TIMERS.DISPUTE_SLA_MINUTES}-minute compliance SLA): "${reason}". An Avora Compliance Officer will review uploaded receipts and chat logs.`,
                },
            });
            return ord;
        }, { timeout: 30000, maxWait: 10000 });
        const counterpartyId = order.buyerId === userId ? order.sellerId : order.buyerId;
        await (0, p2p_helpers_1.createP2PNotification)({
            userId: counterpartyId,
            type: 'P2P_DISPUTE_OPENED',
            severity: 'CRITICAL',
            title: `Dispute Opened on Order #${order.orderCode}`,
            message: `Counterparty raised a dispute: "${reason}". ${p2p_helpers_1.P2P_TIMERS.DISPUTE_SLA_MINUTES}-minute compliance SLA active — upload any payment proof in Trade Chat.`,
            referenceCode: order.orderCode,
            status: client_1.P2POrderStatus.DISPUTED,
        });
        notification_provider_1.notificationService
            .sendAdminAlert(`⚖️ P2P Dispute Opened [${order.orderCode}]`, `Order ${order.orderCode} (${new decimal_js_1.default(order.cryptoAmount.toString()).toFixed(2)} ${order.cryptoCurrency || 'USDT'}) escalated to DISPUTED.\nReason: ${reason}\n180-min SLA deadline: ${disputeDeadlineAt.toISOString()}`, { orderId: order.id, orderCode: order.orderCode })
            .catch(() => { });
        adminActivityStream_service_1.adminActivityStreamService
            .recordEvent({
            referenceCode: order.orderCode,
            userId,
            category: 'P2P',
            action: 'BUY',
            asset: (order.cryptoCurrency || 'USDT').toUpperCase(),
            amount: order.cryptoAmount.toString(),
            counterAsset: order.fiatCurrency || 'INR',
            counterAmount: order.fiatAmount.toString(),
            status: 'PROCESSING',
            paymentStatus: 'DISPUTED',
            lifecycleStage: 'Dispute Escalated — Compliance Review Required',
            paymentMethod: 'P2P_ESCROW',
            edgeCaseFlag: 'HIGH_RISK',
            summary: `P2P Order ${order.orderCode} disputed: ${reason}`,
            metadata: { orderId: order.id, reason, disputeDeadlineAt },
        })
            .catch(() => { });
        return updated;
    }
    /**
     * In-Order Chat: Retrieve all messages (Accessible to Buyer, Seller, and Admin/Staff)
     */
    async getOrderMessages(orderId, userId, callerRole) {
        const order = await prisma_1.prisma.p2POrder.findUnique({
            where: { id: orderId },
            include: {
                buyer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, phone: true, isAvailable: true } },
                seller: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true, phone: true, isAvailable: true } },
                offer: { select: { userId: true, paymentDetails: true, paymentTerms: true, cryptoCurrency: true, fiatCurrency: true } },
            },
        });
        if (!order)
            throw new Error('Order not found');
        const isAdminOrStaff = callerRole === 'ADMIN' || callerRole === 'STAFF' || callerRole === 'SUPER_ADMIN';
        if (!isAdminOrStaff && order.buyerId !== userId && order.sellerId !== userId) {
            throw new Error('Access denied to order chat');
        }
        const messages = await prisma_1.prisma.p2PMessage.findMany({
            where: { orderId },
            orderBy: { createdAt: 'asc' },
        });
        // Resolve names/roles for any non-buyer/non-seller senders (e.g. Admin / Settlement Desk officers)
        const extraSenderIds = Array.from(new Set(messages
            .map((m) => m.senderId)
            .filter((id) => id && id !== 'SYSTEM' && id !== order.buyerId && id !== order.sellerId)));
        const extraSenders = extraSenderIds.length
            ? await prisma_1.prisma.user.findMany({
                where: { id: { in: extraSenderIds } },
                select: { id: true, role: true, firstName: true, lastName: true, email: true },
            })
            : [];
        const extraSenderMap = new Map(extraSenders.map((u) => [u.id, u]));
        const buyerName = `${order.buyer.firstName || ''} ${order.buyer.lastName || ''}`.trim() ||
            (order.buyer.displayName ? `@${order.buyer.displayName}` : order.buyer.email.split('@')[0]);
        const sellerName = `${order.seller.firstName || ''} ${order.seller.lastName || ''}`.trim() ||
            (order.seller.displayName ? `@${order.seller.displayName}` : order.seller.email.split('@')[0]);
        const buyerIsTreasury = order.buyer.email === 'treasury@avorabank.com' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(order.buyer.email);
        const sellerIsTreasury = order.seller.email === 'treasury@avorabank.com' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(order.seller.email);
        const isSeller = order.sellerId === userId;
        const isOfferMaker = (order.offer?.userId || order.sellerId) === userId;
        const counterparty = isSeller ? order.buyer : order.seller;
        return {
            orderId: order.id,
            orderCode: order.orderCode,
            status: order.status,
            statusBadge: this.getStatusBadge(order.status, isSeller, order.isFrozen, isOfferMaker),
            isSeller,
            isPriorityDesk: buyerIsTreasury || sellerIsTreasury,
            cryptoCurrency: (order.cryptoCurrency || order.offer?.cryptoCurrency || 'USDT').toUpperCase(),
            fiatCurrency: (order.fiatCurrency || order.offer?.fiatCurrency || 'USD').toUpperCase(),
            cryptoAmount: order.cryptoAmount.toString(),
            fiatAmount: order.fiatAmount.toString(),
            price: order.price.toString(),
            selectedPaymentMethod: order.selectedPaymentMethod || 'Bank Transfer',
            paymentReference: order.paymentReference || null,
            paymentProofUrl: order.paymentProofUrl || null,
            offerPaymentDetails: order.offer?.paymentDetails || null,
            buyer: {
                id: order.buyer.id,
                name: buyerName,
                email: order.buyer.email,
                phone: order.buyer.phone || null,
                isTreasury: buyerIsTreasury,
            },
            seller: {
                id: order.seller.id,
                name: sellerName,
                email: order.seller.email,
                phone: order.seller.phone || null,
                isTreasury: sellerIsTreasury,
            },
            counterparty: {
                id: counterparty.id,
                name: `${counterparty.firstName || ''} ${counterparty.lastName || ''}`.trim() || counterparty.email.split('@')[0],
                avatar: (counterparty.firstName || counterparty.email || 'H')[0].toUpperCase(),
                online: counterparty.isAvailable !== false,
            },
            messages: messages.map((m) => {
                const d = new Date(m.createdAt);
                const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                const isSystem = m.senderId === 'SYSTEM';
                const isBuyerSender = m.senderId === order.buyerId;
                const isSellerSender = m.senderId === order.sellerId;
                const extraUser = extraSenderMap.get(m.senderId);
                const isAdminSender = !isSystem &&
                    !isBuyerSender &&
                    !isSellerSender &&
                    (!extraUser || extraUser.role === 'ADMIN' || extraUser.role === 'STAFF');
                const senderRole = isSystem
                    ? 'SYSTEM'
                    : isAdminSender
                        ? 'ADMIN'
                        : isBuyerSender
                            ? 'BUYER'
                            : 'SELLER';
                const senderName = isSystem
                    ? 'Avora Escrow System'
                    : isAdminSender
                        ? 'Avora Settlement Desk (Admin)'
                        : isBuyerSender
                            ? buyerIsTreasury
                                ? 'Avora Institutional Treasury'
                                : buyerName
                            : sellerIsTreasury
                                ? 'Avora Institutional Treasury'
                                : sellerName;
                return {
                    id: m.id,
                    senderId: m.senderId,
                    senderRole,
                    senderName,
                    isMe: isAdminOrStaff && !isBuyerSender && !isSellerSender ? isAdminSender : m.senderId === userId,
                    isSystem,
                    isAdmin: isAdminSender,
                    message: m.message,
                    attachmentUrl: m.attachmentUrl || undefined,
                    time: timeStr,
                    createdAt: m.createdAt,
                };
            }),
        };
    }
    /**
     * In-Order Chat: Send message (with optional uploaded image/proof attachment).
     * Accessible to Buyer, Seller, and Admin/Staff (who can message Buyer, Seller, or Both Parties).
     */
    async sendOrderMessage(orderId, senderId, messageText, attachmentUrl, callerRole, targetParty) {
        const [order, sender] = await Promise.all([
            prisma_1.prisma.p2POrder.findUnique({
                where: { id: orderId },
                include: {
                    buyer: { select: { id: true, email: true, firstName: true, lastName: true } },
                    seller: { select: { id: true, email: true, firstName: true, lastName: true } },
                },
            }),
            prisma_1.prisma.user.findUnique({
                where: { id: senderId },
                select: { role: true, p2pBlocked: true, status: true, firstName: true, lastName: true, displayName: true, email: true },
            }),
        ]);
        if (!order)
            throw new Error('Order not found');
        const effectiveRole = callerRole || sender?.role;
        const isAdminOrStaff = effectiveRole === 'ADMIN' || effectiveRole === 'STAFF' || effectiveRole === 'SUPER_ADMIN';
        const isDirectParticipant = order.buyerId === senderId || order.sellerId === senderId;
        if (!isDirectParticipant && !isAdminOrStaff) {
            throw new Error('Access denied');
        }
        if (!isAdminOrStaff && (sender?.status !== 'ACTIVE' || sender?.p2pBlocked)) {
            throw new Error('Your P2P trading/messaging access is restricted.');
        }
        const rawClean = messageText?.trim() || (attachmentUrl ? '[Uploaded Attachment]' : '');
        const isAdminIntervention = isAdminOrStaff && !isDirectParticipant;
        const normalizedTarget = targetParty === 'BUYER' || targetParty === 'SELLER' ? targetParty : 'ALL';
        const targetPrefix = isAdminIntervention && normalizedTarget === 'BUYER'
            ? '[To Buyer] '
            : isAdminIntervention && normalizedTarget === 'SELLER'
                ? '[To Seller] '
                : '';
        const cleanMessage = `${targetPrefix}${rawClean}`;
        const msg = await prisma_1.prisma.p2PMessage.create({
            data: {
                orderId,
                senderId,
                message: cleanMessage,
                attachmentUrl: attachmentUrl || null,
            },
        });
        const buyerIsTreasury = order.buyer.email === 'treasury@avorabank.com' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(order.buyer.email);
        const sellerIsTreasury = order.seller.email === 'treasury@avorabank.com' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(order.seller.email);
        if (isAdminIntervention) {
            const recipientIds = [];
            if (normalizedTarget === 'BUYER') {
                if (!buyerIsTreasury)
                    recipientIds.push(order.buyerId);
            }
            else if (normalizedTarget === 'SELLER') {
                if (!sellerIsTreasury)
                    recipientIds.push(order.sellerId);
            }
            else {
                if (!buyerIsTreasury)
                    recipientIds.push(order.buyerId);
                if (!sellerIsTreasury && order.sellerId !== order.buyerId)
                    recipientIds.push(order.sellerId);
            }
            await Promise.all(recipientIds.map((uid) => (0, p2p_helpers_1.createP2PNotification)({
                userId: uid,
                type: 'P2P_NEW_MESSAGE',
                severity: 'INFO',
                title: `Avora Admin Desk Message on #${order.orderCode}`,
                message: `Avora Settlement Desk (Admin): "${rawClean.slice(0, 140)}"`,
                referenceCode: order.orderCode,
                status: order.status,
                actionUrl: `/p2p?tab=orders&orderId=${order.id}`,
                actionLabel: 'Reply in Trade Chat',
            }).catch(() => { })));
        }
        else {
            const recipientId = order.buyerId === senderId ? order.sellerId : order.buyerId;
            const senderLabel = sender?.displayName
                ? `@${sender.displayName}`
                : `${sender?.firstName || ''} ${sender?.lastName || ''}`.trim() || sender?.email?.split('@')[0] || 'Counterparty';
            (0, p2p_helpers_1.createP2PNotification)({
                userId: recipientId,
                type: 'P2P_NEW_MESSAGE',
                severity: 'INFO',
                title: `New P2P Message on #${order.orderCode}`,
                message: `${senderLabel}: "${cleanMessage.slice(0, 140)}"`,
                referenceCode: order.orderCode,
                status: order.status,
                actionUrl: `/p2p?tab=orders&orderId=${order.id}`,
                actionLabel: 'Open Trade Chat',
            }).catch(() => { });
            // If this is a Priority Desk order (Treasury is counterparty), notify all active Admins immediately
            // so Admin receives UPI/Bank details or payment proof replies in real time!
            if (buyerIsTreasury || sellerIsTreasury) {
                const adminPortalPath = (process.env.ADMIN_PORTAL_PATH || '/ops-vault-9x4k').replace(/\/+$/, '');
                const admins = await prisma_1.prisma.user
                    .findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } })
                    .catch(() => []);
                await Promise.all(admins
                    .filter((adm) => adm.id !== senderId)
                    .map((adm) => (0, p2p_helpers_1.createP2PNotification)({
                    userId: adm.id,
                    type: 'P2P_NEW_MESSAGE',
                    severity: 'INFO',
                    title: `Priority P2P Reply on #${order.orderCode}`,
                    message: `${senderLabel}: "${cleanMessage.slice(0, 140)}"`,
                    referenceCode: order.orderCode,
                    status: order.status,
                    actionUrl: `${adminPortalPath}?tab=p2p&ref=${encodeURIComponent(order.orderCode)}`,
                    actionLabel: 'Open Admin P2P Chat',
                }).catch(() => { })));
            }
        }
        const d = new Date(msg.createdAt);
        const senderRole = isAdminIntervention
            ? 'ADMIN'
            : order.buyerId === senderId
                ? 'BUYER'
                : 'SELLER';
        const senderName = isAdminIntervention
            ? 'Avora Settlement Desk (Admin)'
            : `${sender?.firstName || ''} ${sender?.lastName || ''}`.trim() || sender?.email?.split('@')[0] || 'Counterparty';
        return {
            id: msg.id,
            senderId: msg.senderId,
            senderRole,
            senderName,
            isMe: true,
            isSystem: false,
            isAdmin: isAdminIntervention,
            message: msg.message,
            attachmentUrl: msg.attachmentUrl || undefined,
            time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
            createdAt: msg.createdAt,
        };
    }
    /**
     * Automated P2P Timer & Timeout Processor (called every 1 minute by scheduler)
     * - Unaccepted PENDING orders past acceptExpiresAt -> EXPIRED (escrow unlocked back to seller)
     * - Unpaid PENDING_PAYMENT / ACCEPTED orders past paymentExpiresAt -> EXPIRED (escrow unlocked back to seller)
     * - Unpaid orders with <= 5 mins remaining -> warning notification to buyer
     * - Paid PAYMENT_SENT orders past sellerConfirmDeadlineAt -> auto-escalated to DISPUTED (NEVER auto-releases crypto!)
     */
    async processOrderTimeouts() {
        try {
            await this.ensureP2PReady();
            const now = new Date();
            const warnHorizon = new Date(now.getTime() + p2p_helpers_1.P2P_TIMERS.EXPIRING_SOON_WARN_MINUTES * 60 * 1000);
            // 1 & 2. Auto-expire unaccepted PENDING or unpaid PENDING_PAYMENT/ACCEPTED orders
            const candidates = await prisma_1.prisma.p2POrder.findMany({
                where: {
                    isFrozen: false,
                    status: { in: [client_1.P2POrderStatus.PENDING, client_1.P2POrderStatus.ACCEPTED, client_1.P2POrderStatus.PENDING_PAYMENT] },
                },
                include: { offer: true },
                take: 100,
            });
            let expiredCount = 0;
            for (const ord of candidates) {
                const deadline = ord.status === client_1.P2POrderStatus.PENDING
                    ? ord.acceptExpiresAt || new Date(new Date(ord.createdAt).getTime() + p2p_helpers_1.P2P_TIMERS.ACCEPT_MINUTES * 60 * 1000)
                    : ord.paymentExpiresAt ||
                        new Date(new Date(ord.acceptedAt || ord.createdAt).getTime() + p2p_helpers_1.P2P_TIMERS.PAYMENT_MINUTES * 60 * 1000);
                if (deadline <= now) {
                    try {
                        const sellerWallet = await ledger_service_1.ledgerService.ensureWallet(ord.sellerId);
                        const cryptoCur = (ord.cryptoCurrency || ord.offer?.cryptoCurrency || 'USDT').toUpperCase();
                        const cryptoAmountDec = new decimal_js_1.default(ord.cryptoAmount.toString());
                        const formattedCrypto = (0, p2p_helpers_1.formatCryptoAmount)(cryptoAmountDec, cryptoCur);
                        const reason = ord.status === client_1.P2POrderStatus.PENDING
                            ? 'Offer maker did not accept within 15 minutes'
                            : 'Buyer payment window (30 minutes) expired without confirmation';
                        await prisma_1.prisma.$transaction(async (tx) => {
                            const fresh = await tx.p2POrder.findUnique({ where: { id: ord.id } });
                            if (!fresh ||
                                fresh.isFrozen ||
                                ![client_1.P2POrderStatus.PENDING, client_1.P2POrderStatus.ACCEPTED, client_1.P2POrderStatus.PENDING_PAYMENT].includes(fresh.status)) {
                                return;
                            }
                            await (0, p2p_helpers_1.unlockEscrowToSellerTx)(tx, {
                                sellerWalletId: sellerWallet.id,
                                sellerId: ord.sellerId,
                                cryptoCurrency: cryptoCur,
                                cryptoAmountDec,
                                offerId: ord.offerId,
                                orderCode: ord.orderCode,
                                journalIdempotencyKey: `P2P-EXPIRE-UNLOCK-${ord.orderCode}`,
                                actorUserId: 'SYSTEM',
                            });
                            await tx.p2POrder.update({
                                where: { id: ord.id },
                                data: {
                                    status: client_1.P2POrderStatus.EXPIRED,
                                    cancelReason: reason,
                                },
                            });
                            await tx.p2PMessage.create({
                                data: {
                                    orderId: ord.id,
                                    senderId: 'SYSTEM',
                                    message: `[System] Order #${ord.orderCode} automatically EXPIRED (${reason}). Locked ${formattedCrypto} ${cryptoCur} returned safely to seller.`,
                                },
                            });
                        }, { timeout: 45000, maxWait: 15000 });
                        await Promise.all([
                            (0, p2p_helpers_1.createP2PNotification)({
                                userId: ord.buyerId,
                                type: 'P2P_ORDER_EXPIRED',
                                severity: 'WARNING',
                                title: `P2P Order #${ord.orderCode} Expired`,
                                message: `${reason}. Escrow returned to seller.`,
                                referenceCode: ord.orderCode,
                                status: client_1.P2POrderStatus.EXPIRED,
                            }),
                            (0, p2p_helpers_1.createP2PNotification)({
                                userId: ord.sellerId,
                                type: 'P2P_ORDER_EXPIRED',
                                severity: 'INFO',
                                title: `P2P Order #${ord.orderCode} Expired — Escrow Returned`,
                                message: `${reason}. Locked ${formattedCrypto} ${cryptoCur} returned to your available wallet.`,
                                referenceCode: ord.orderCode,
                                status: client_1.P2POrderStatus.EXPIRED,
                            }),
                        ]);
                        expiredCount += 1;
                    }
                    catch (e) {
                        console.warn(`[P2P Timeout] Failed expiring ${ord.orderCode}:`, e);
                    }
                }
                else if ((ord.status === client_1.P2POrderStatus.PENDING_PAYMENT || ord.status === client_1.P2POrderStatus.ACCEPTED) &&
                    deadline <= warnHorizon) {
                    const alreadyWarned = await prisma_1.prisma.userNotification
                        .findFirst({
                        where: {
                            userId: ord.buyerId,
                            type: 'P2P_PAYMENT_EXPIRING_SOON',
                            referenceCode: ord.orderCode,
                        },
                    })
                        .catch(() => null);
                    if (!alreadyWarned) {
                        const minsLeft = Math.max(1, Math.ceil((deadline.getTime() - now.getTime()) / 60000));
                        await (0, p2p_helpers_1.createP2PNotification)({
                            userId: ord.buyerId,
                            type: 'P2P_PAYMENT_EXPIRING_SOON',
                            severity: 'WARNING',
                            title: `Payment Window Expiring (${minsLeft}m left) — #${ord.orderCode}`,
                            message: `Complete your payment and click "I Have Paid" within ${minsLeft} minute(s) before order #${ord.orderCode} expires.`,
                            referenceCode: ord.orderCode,
                            status: ord.status,
                        });
                    }
                }
            }
            // 3. Auto-escalate paid orders where seller did not confirm/release in time (NEVER auto-release crypto)
            const paidCandidates = await prisma_1.prisma.p2POrder.findMany({
                where: {
                    isFrozen: false,
                    status: { in: [client_1.P2POrderStatus.PAYMENT_SENT, client_1.P2POrderStatus.SELLER_CONFIRMING] },
                },
                take: 100,
            });
            let escalatedCount = 0;
            for (const ord of paidCandidates) {
                const confirmDeadline = ord.sellerConfirmDeadlineAt ||
                    new Date(new Date(ord.paidAt || ord.updatedAt).getTime() + p2p_helpers_1.P2P_TIMERS.SELLER_CONFIRM_MINUTES * 60 * 1000);
                if (confirmDeadline <= now) {
                    const disputeDeadlineAt = new Date(now.getTime() + p2p_helpers_1.P2P_TIMERS.DISPUTE_SLA_MINUTES * 60 * 1000);
                    const autoReason = `Auto-escalated after seller failed to respond within ${p2p_helpers_1.P2P_TIMERS.SELLER_CONFIRM_MINUTES} minutes of buyer payment confirmation`;
                    await prisma_1.prisma.$transaction(async (tx) => {
                        const fresh = await tx.p2POrder.findUnique({ where: { id: ord.id } });
                        if (!fresh || fresh.isFrozen || ![client_1.P2POrderStatus.PAYMENT_SENT, client_1.P2POrderStatus.SELLER_CONFIRMING].includes(fresh.status)) {
                            return;
                        }
                        await tx.p2POrder.update({
                            where: { id: ord.id },
                            data: {
                                status: client_1.P2POrderStatus.DISPUTED,
                                disputedAt: now,
                                disputeDeadlineAt,
                                disputeReason: autoReason,
                            },
                        });
                        await tx.p2PMessage.create({
                            data: {
                                orderId: ord.id,
                                senderId: 'SYSTEM',
                                message: `[System] Order #${ord.orderCode} auto-escalated to DISPUTED because seller confirmation window expired. Funds stay protected in escrow for Compliance review (180-min SLA).`,
                            },
                        });
                    }, { timeout: 45000, maxWait: 15000 });
                    await Promise.all([
                        (0, p2p_helpers_1.createP2PNotification)({
                            userId: ord.buyerId,
                            type: 'P2P_DISPUTE_ESCALATED',
                            severity: 'WARNING',
                            title: `Order #${ord.orderCode} Escalated to Dispute Review`,
                            message: `Seller did not respond in time. Escrow remains protected — Admin Compliance is reviewing under the 180-minute SLA.`,
                            referenceCode: ord.orderCode,
                            status: client_1.P2POrderStatus.DISPUTED,
                        }),
                        (0, p2p_helpers_1.createP2PNotification)({
                            userId: ord.sellerId,
                            type: 'P2P_DISPUTE_ESCALATED',
                            severity: 'CRITICAL',
                            title: `Action Overdue: #${ord.orderCode} Escalated to Dispute`,
                            message: `Confirmation window expired. Escrow is frozen in Dispute Review.`,
                            referenceCode: ord.orderCode,
                            status: client_1.P2POrderStatus.DISPUTED,
                        }),
                    ]);
                    notification_provider_1.notificationService
                        .sendAdminAlert(`⚖️ P2P Timeout Auto-Dispute [${ord.orderCode}]`, `Order ${ord.orderCode} (${(0, p2p_helpers_1.formatCryptoAmount)(ord.cryptoAmount, ord.cryptoCurrency)} ${ord.cryptoCurrency || 'USDT'}) auto-escalated to DISPUTED after seller confirmation window elapsed.\n180-min SLA deadline: ${disputeDeadlineAt.toISOString()}`, { orderId: ord.id, orderCode: ord.orderCode })
                        .catch(() => { });
                    escalatedCount += 1;
                }
            }
            return { expiredCount, escalatedCount };
        }
        catch (err) {
            console.warn('[P2P Cron] processOrderTimeouts error:', err);
            return { expiredCount: 0, escalatedCount: 0 };
        }
    }
    /**
     * Get all active P2P conversations for Chat Hub
     */
    async getUserChats(userId) {
        const orders = await prisma_1.prisma.p2POrder.findMany({
            where: {
                OR: [{ buyerId: userId }, { sellerId: userId }],
            },
            include: {
                buyer: { select: { id: true, firstName: true, lastName: true, email: true, isAvailable: true } },
                seller: { select: { id: true, firstName: true, lastName: true, email: true, isAvailable: true } },
                messages: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                },
            },
            orderBy: { updatedAt: 'desc' },
        });
        return orders.map((o) => {
            const isSeller = o.sellerId === userId;
            const counterparty = isSeller ? o.buyer : o.seller;
            const lastMsg = o.messages[0];
            const d = lastMsg ? new Date(lastMsg.createdAt) : new Date(o.createdAt);
            const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            return {
                orderId: o.id,
                orderCode: o.orderCode,
                status: o.status,
                counterparty: {
                    id: counterparty.id,
                    name: `${counterparty.firstName || ''} ${counterparty.lastName || ''}`.trim() || counterparty.email.split('@')[0],
                    avatar: (counterparty.firstName || counterparty.email || 'H')[0].toUpperCase(),
                    online: counterparty.isAvailable !== false,
                },
                lastMessage: lastMsg?.message || '[System] Order Created',
                time: timeStr,
                unread: (o.status === client_1.P2POrderStatus.PAYMENT_SENT && isSeller) || (o.status === client_1.P2POrderStatus.PENDING && isSeller),
            };
        });
    }
    /**
     * Get current user's P2P merchant status, restriction flag, real stats, and deposit info
     */
    async getP2pMerchantStatus(userId) {
        const depositSetting = await prisma_1.prisma.cmsSetting
            .findUnique({ where: { key: 'p2p_security_deposit_usd' } })
            .catch(() => null);
        const depositNum = parseFloat(depositSetting?.value || '50.0');
        const DEPOSIT_REQUIRED = Number.isFinite(depositNum) && depositNum >= 0 ? depositNum : 50.0;
        await this.ensureP2PReady();
        if (!userId) {
            return {
                isP2pMerchant: false,
                p2pDepositLocked: 0,
                depositRequired: DEPOSIT_REQUIRED,
                isKycApproved: false,
                kycStatus: 'NOT_STARTED',
                p2pOnboardingStatus: 'NOT_APPLIED',
                isP2pTradingApproved: false,
                latestApplication: null,
                promotionTiers: Object.values(p2p_helpers_1.P2P_PROMOTION_TIERS),
                p2pBlocked: false,
                p2pBlockedReason: null,
                stats: null,
            };
        }
        const [user, statsMap, latestApp] = await Promise.all([
            prisma_1.prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    email: true,
                    status: true,
                    isP2pMerchant: true,
                    p2pDepositLocked: true,
                    kycStatus: true,
                    p2pOnboardingStatus: true,
                    p2pBlocked: true,
                    p2pBlockedReason: true,
                },
            }),
            (0, p2p_helpers_1.computeUserP2PStatsMap)([userId]),
            prisma_1.prisma.p2POnboardingApplication.findFirst({
                where: { userId },
                orderBy: { createdAt: 'desc' },
            }),
        ]);
        if (!user)
            throw new Error('User not found');
        const effectiveOnboarding = (0, p2p_helpers_1.isInstitutionalDeskEmail)(user.email)
            ? 'APPROVED'
            : user.p2pOnboardingStatus || 'NOT_APPLIED';
        const isKycOk = user.kycStatus === 'APPROVED' || (0, p2p_helpers_1.isInstitutionalDeskEmail)(user.email);
        return {
            isP2pMerchant: Boolean(user.isP2pMerchant),
            p2pDepositLocked: Number(user.p2pDepositLocked || 0),
            depositRequired: DEPOSIT_REQUIRED,
            isKycApproved: isKycOk,
            kycStatus: user.kycStatus,
            p2pOnboardingStatus: effectiveOnboarding,
            isP2pTradingApproved: user.status === 'ACTIVE' &&
                !user.p2pBlocked &&
                effectiveOnboarding === 'APPROVED' &&
                isKycOk,
            latestApplication: latestApp
                ? {
                    id: latestApp.id,
                    applicationCode: latestApp.applicationCode,
                    applicationType: latestApp.applicationType,
                    status: latestApp.status,
                    sourceOfFunds: latestApp.sourceOfFunds,
                    sourceOfFundsDetails: latestApp.sourceOfFundsDetails,
                    tradingExperience: latestApp.tradingExperience,
                    expectedMonthlyVolume: latestApp.expectedMonthlyVolume,
                    paymentMethodsPlanned: this.safeParsePaymentMethods(latestApp.paymentMethodsPlanned),
                    documentUrls: (0, p2p_helpers_1.safeParsePaymentMethods)(latestApp.documentUrls),
                    additionalNotes: latestApp.additionalNotes,
                    reviewNotes: latestApp.reviewNotes,
                    reviewedAt: latestApp.reviewedAt,
                    createdAt: latestApp.createdAt,
                }
                : null,
            promotionTiers: Object.values(p2p_helpers_1.P2P_PROMOTION_TIERS),
            p2pBlocked: Boolean(user.p2pBlocked),
            p2pBlockedReason: user.p2pBlockedReason || null,
            stats: statsMap.get(userId) || null,
        };
    }
    /**
     * Submit a P2P Onboarding & Source-of-Funds / KYC Application for Admin Review
     */
    async submitOnboardingApplication(userId, input) {
        await this.ensureP2PReady();
        if (!userId)
            throw new Error('Authentication required.');
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                displayName: true,
                status: true,
                kycStatus: true,
                p2pOnboardingStatus: true,
                p2pBlocked: true,
            },
        });
        if (!user || user.status !== 'ACTIVE') {
            throw new Error('Your account must be ACTIVE to apply for P2P trading.');
        }
        if (user.p2pBlocked) {
            throw new Error('Your account is currently restricted from P2P access.');
        }
        const existingApplication = await prisma_1.prisma.p2POnboardingApplication.findFirst({
            where: { userId },
            orderBy: { createdAt: 'desc' },
        });
        if (existingApplication) {
            if (existingApplication.status === 'PENDING') {
                const err = new Error(`Your P2P verification request (${existingApplication.applicationCode}) is currently pending Admin review.`);
                err.statusCode = 409;
                throw err;
            }
            if (existingApplication.status === 'APPROVED' && user.p2pOnboardingStatus === 'APPROVED') {
                const err = new Error('Your P2P verification request has already been submitted and approved by Admin Compliance.');
                err.statusCode = 409;
                throw err;
            }
            // If previous application was REJECTED, user is permitted to resubmit with fresh supporting documentation.
        }
        if (user.p2pOnboardingStatus === 'APPROVED' && user.kycStatus === 'APPROVED') {
            const err = new Error('Your P2P verification request has already been submitted and approved by Admin Compliance.');
            err.statusCode = 409;
            throw err;
        }
        const sof = String(input.sourceOfFunds || '').trim();
        const sofDetails = String(input.sourceOfFundsDetails || '').trim();
        const exp = String(input.tradingExperience || '').trim();
        const vol = String(input.expectedMonthlyVolume || '').trim();
        const docs = Array.isArray(input.documentUrls)
            ? input.documentUrls.map((u) => String(u || '').trim()).filter((u) => u.length > 0).slice(0, 8)
            : [];
        const plannedRails = Array.isArray(input.paymentMethodsPlanned)
            ? input.paymentMethodsPlanned.map((m) => String(m || '').trim()).filter(Boolean).slice(0, 15)
            : ['Bank Transfer'];
        if (!sof)
            throw new Error('Source of Funds category is required.');
        if (sofDetails.length < 15) {
            throw new Error('Please provide a clear explanation of your Source of Funds (at least 15 characters).');
        }
        if (!exp)
            throw new Error('Please select or describe your P2P trading experience.');
        if (!vol)
            throw new Error('Expected monthly trading volume is required.');
        if (docs.length === 0) {
            throw new Error('At least 1 supporting document or screenshot (ID, bank statement, source of funds, or prior P2P trading history) is required.');
        }
        let validatedDisplayName = null;
        if (input.displayName && String(input.displayName).trim()) {
            validatedDisplayName = await auth_service_1.authService.ensureUniqueDisplayName(String(input.displayName), userId);
        }
        const appCode = `P2PAPP-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 90)}`;
        const createdApp = await prisma_1.prisma.$transaction(async (tx) => {
            // Lock the user row to prevent concurrent duplicate submissions
            await tx.$queryRaw `SELECT id FROM diw_users WHERE id = ${userId} FOR UPDATE`;
            if (validatedDisplayName && validatedDisplayName !== user.displayName) {
                await tx.user.update({
                    where: { id: userId },
                    data: { displayName: validatedDisplayName },
                });
            }
            const existingInTx = await tx.p2POnboardingApplication.findFirst({
                where: { userId },
                orderBy: { createdAt: 'desc' },
            });
            if (existingInTx && existingInTx.status === 'PENDING') {
                const err = new Error(`Your P2P verification request (${existingInTx.applicationCode}) is currently pending Admin review.`);
                err.statusCode = 409;
                throw err;
            }
            const app = await tx.p2POnboardingApplication.create({
                data: {
                    applicationCode: appCode,
                    userId,
                    applicationType: String(input.applicationType || 'TRADER_AND_MERCHANT').slice(0, 30),
                    status: 'PENDING',
                    sourceOfFunds: sof.slice(0, 120),
                    sourceOfFundsDetails: sofDetails.slice(0, 2500),
                    tradingExperience: exp.slice(0, 120),
                    expectedMonthlyVolume: vol.slice(0, 60),
                    paymentMethodsPlanned: JSON.stringify(plannedRails.length ? plannedRails : ['Bank Transfer']),
                    documentUrls: JSON.stringify(docs),
                    additionalNotes: input.additionalNotes?.trim() ? input.additionalNotes.trim().slice(0, 1500) : null,
                    kycStatusSnapshot: user.kycStatus,
                },
            });
            const nextKyc = user.kycStatus === 'NOT_STARTED' || user.kycStatus === 'REJECTED' ? 'PENDING' : user.kycStatus;
            await tx.user.update({
                where: { id: userId },
                data: {
                    p2pOnboardingStatus: 'PENDING_REVIEW',
                    kycStatus: nextKyc,
                },
            });
            return app;
        }, { timeout: 25000, maxWait: 10000 });
        await (0, p2p_helpers_1.createP2PNotification)({
            userId,
            category: 'ACCOUNT',
            type: 'P2P_APPLICATION_SUBMITTED',
            severity: 'SUCCESS',
            title: `Your Request Has Been Submitted (${createdApp.applicationCode})`,
            message: 'Your P2P verification request has been submitted! Our Admin Compliance team is reviewing your Source of Funds and uploaded supporting documents.',
            referenceCode: createdApp.applicationCode,
            status: 'PENDING',
            actionUrl: '/p2p?tab=profile',
            actionLabel: 'View Status',
        });
        notification_provider_1.notificationService
            .sendEmail({
            to: user.email,
            subject: `Your P2P Verification Request Has Been Submitted (${createdApp.applicationCode})`,
            html: `<p>Hello ${user.firstName || 'Trader'},</p><p>Your P2P verification request <strong>${createdApp.applicationCode}</strong> has been submitted for Admin Compliance review.</p><p><strong>Source of Funds:</strong> ${sof}<br/><strong>Status:</strong> PENDING ADMIN REVIEW</p><p>Each P2P member can submit this verification request once. You will receive a notification as soon as Compliance completes your review.</p>`,
        })
            .catch(() => { });
        notification_provider_1.notificationService
            .sendAdminAlert(`New P2P Verification Application (${createdApp.applicationCode})`, `Applicant ${user.email} submitted P2P Onboarding & Source of Funds (${sof}, ${vol}). Review in Admin -> P2P & Disputes.`, { applicationCode: createdApp.applicationCode, email: user.email, sourceOfFunds: sof })
            .catch(() => { });
        return {
            success: true,
            message: `Your request has been submitted (${createdApp.applicationCode}). Admin Compliance is reviewing your Source of Funds and documents.`,
            application: {
                id: createdApp.id,
                applicationCode: createdApp.applicationCode,
                status: createdApp.status,
                sourceOfFunds: createdApp.sourceOfFunds,
                tradingExperience: createdApp.tradingExperience,
                expectedMonthlyVolume: createdApp.expectedMonthlyVolume,
                documentUrls: docs,
                createdAt: createdApp.createdAt,
            },
        };
    }
    /**
     * List authenticated user's P2P onboarding applications
     */
    async getMyOnboardingApplications(userId) {
        await this.ensureP2PReady();
        const list = await prisma_1.prisma.p2POnboardingApplication.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            take: 20,
        });
        return list.map((a) => ({
            ...a,
            paymentMethodsPlanned: (0, p2p_helpers_1.safeParsePaymentMethods)(a.paymentMethodsPlanned),
            documentUrls: (() => {
                try {
                    const parsed = JSON.parse(a.documentUrls || '[]');
                    return Array.isArray(parsed) ? parsed : [];
                }
                catch {
                    return [];
                }
            })(),
        }));
    }
    /**
     * Admin: List P2P Onboarding Applications with user AML/KYC profile & uploaded docs
     */
    async listOnboardingApplicationsForAdmin(statusFilter, searchFilter) {
        await this.ensureP2PReady();
        const where = {};
        if (statusFilter && statusFilter.toUpperCase() !== 'ALL') {
            where.status = statusFilter.toUpperCase();
        }
        // Fetch raw applications first and manually join existing users so orphaned userIds never crash Prisma
        const rawApps = await prisma_1.prisma.p2POnboardingApplication.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 250,
        });
        const userIds = Array.from(new Set(rawApps.map((a) => a.userId).filter(Boolean)));
        const users = userIds.length > 0
            ? await prisma_1.prisma.user.findMany({
                where: { id: { in: userIds } },
                select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    displayName: true,
                    country: true,
                    kycStatus: true,
                    p2pOnboardingStatus: true,
                    isP2pMerchant: true,
                    p2pBlocked: true,
                    createdAt: true,
                    kycDocuments: {
                        orderBy: { createdAt: 'desc' },
                        take: 5,
                    },
                },
            })
            : [];
        const userMap = new Map(users.map((u) => [u.id, u]));
        const q = (searchFilter || '').trim().toLowerCase();
        const apps = rawApps
            .filter((a) => userMap.has(a.userId))
            .map((a) => ({ ...a, user: userMap.get(a.userId) }))
            .filter((a) => {
            if (!q)
                return true;
            const hay = [
                a.applicationCode,
                a.sourceOfFunds,
                a.user.email,
                a.user.firstName,
                a.user.lastName,
                a.user.displayName,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        })
            .slice(0, 100);
        return apps.map((a) => ({
            id: a.id,
            applicationCode: a.applicationCode,
            applicationType: a.applicationType,
            status: a.status,
            sourceOfFunds: a.sourceOfFunds,
            sourceOfFundsDetails: a.sourceOfFundsDetails,
            tradingExperience: a.tradingExperience,
            expectedMonthlyVolume: a.expectedMonthlyVolume,
            paymentMethodsPlanned: (0, p2p_helpers_1.safeParsePaymentMethods)(a.paymentMethodsPlanned),
            documentUrls: (() => {
                try {
                    const parsed = JSON.parse(a.documentUrls || '[]');
                    return Array.isArray(parsed) ? parsed : [];
                }
                catch {
                    return [];
                }
            })(),
            additionalNotes: a.additionalNotes,
            kycStatusSnapshot: a.kycStatusSnapshot,
            reviewedBy: a.reviewedBy,
            reviewedByEmail: a.reviewedByEmail,
            reviewedAt: a.reviewedAt,
            reviewNotes: a.reviewNotes,
            createdAt: a.createdAt,
            user: a.user,
        }));
    }
    /**
     * Admin: Approve or Reject a P2P Membership & Verification Application
     */
    async reviewOnboardingApplication(applicationId, adminUserId, adminEmail, input) {
        await this.ensureP2PReady();
        const decision = String(input.decision || '').trim().toUpperCase();
        const notes = String(input.reviewNotes || '').trim();
        if (decision !== 'APPROVE' && decision !== 'REJECT') {
            throw new Error('Decision must be either APPROVE or REJECT.');
        }
        if (notes.length < 5) {
            throw new Error('Mandatory compliance review notes (min 5 characters) are required.');
        }
        const app = await prisma_1.prisma.p2POnboardingApplication.findUnique({
            where: { id: applicationId },
            include: { user: { select: { id: true, email: true, firstName: true, lastName: true, kycStatus: true } } },
        });
        if (!app)
            throw new Error('P2P onboarding application not found.');
        if (app.status !== 'PENDING') {
            throw new Error(`Application ${app.applicationCode} has already been ${app.status}.`);
        }
        const approveKyc = decision === 'APPROVE' && input.approveKyc !== false;
        const now = new Date();
        await prisma_1.prisma.$transaction(async (tx) => {
            await tx.p2POnboardingApplication.update({
                where: { id: applicationId },
                data: {
                    status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
                    reviewedBy: adminUserId,
                    reviewedByEmail: adminEmail,
                    reviewedAt: now,
                    reviewNotes: notes,
                },
            });
            const userUpdate = {
                p2pOnboardingStatus: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
            };
            if (approveKyc) {
                userUpdate.kycStatus = 'APPROVED';
            }
            else if (decision === 'REJECT' && app.user.kycStatus === 'PENDING') {
                userUpdate.kycStatus = 'REJECTED';
            }
            await tx.user.update({
                where: { id: app.userId },
                data: userUpdate,
            });
            if (approveKyc) {
                await tx.kycDocument.updateMany({
                    where: { userId: app.userId, status: 'PENDING' },
                    data: { status: 'APPROVED', reviewedBy: adminUserId },
                });
            }
            await tx.adminAuditLog.create({
                data: {
                    userId: adminUserId,
                    action: decision === 'APPROVE' ? 'APPROVE_P2P_APPLICATION' : 'REJECT_P2P_APPLICATION',
                    entity: 'P2POnboardingApplication',
                    entityId: app.id,
                    details: `${decision === 'APPROVE' ? 'Approved' : 'Rejected'} P2P onboarding application ${app.applicationCode} for ${app.user.email}. SOF: ${app.sourceOfFunds}. Notes: ${notes}`,
                },
            });
        }, { timeout: 25000, maxWait: 10000 });
        await (0, p2p_helpers_1.createP2PNotification)({
            userId: app.userId,
            category: 'ACCOUNT',
            type: decision === 'APPROVE' ? 'P2P_APPLICATION_APPROVED' : 'P2P_APPLICATION_REJECTED',
            severity: decision === 'APPROVE' ? 'SUCCESS' : 'CRITICAL',
            title: decision === 'APPROVE'
                ? `P2P Verification Approved (${app.applicationCode})`
                : `P2P Verification Rejected (${app.applicationCode})`,
            message: decision === 'APPROVE'
                ? 'Your Source of Funds & KYC documents were approved by Compliance. P2P trading is now enabled, and you may lock your $50 merchant deposit to post ads.'
                : `Compliance rejected your P2P application: ${notes}`,
            referenceCode: app.applicationCode,
            status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
            actionUrl: '/p2p?tab=profile',
            actionLabel: decision === 'APPROVE' ? 'Open P2P Desk' : 'Review Notes',
        });
        notification_provider_1.notificationService
            .sendEmail({
            to: app.user.email,
            subject: decision === 'APPROVE'
                ? `P2P Verification Approved (${app.applicationCode})`
                : `P2P Verification Rejected (${app.applicationCode})`,
            html: `<p>Hello ${app.user.firstName || 'Trader'},</p><p>Your P2P membership application <strong>${app.applicationCode}</strong> has been reviewed by Avora Bank Compliance.</p><p><strong>Status:</strong> ${decision === 'APPROVE' ? 'APPROVED — P2P Trading Enabled' : 'REJECTED'}</p><p><strong>Reviewer Notes:</strong> ${notes}</p>`,
        })
            .catch(() => { });
        return {
            success: true,
            message: `Application ${app.applicationCode} ${decision === 'APPROVE' ? 'approved' : 'rejected'} successfully.`,
            status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        };
    }
    /**
     * Admin: Attach, replace, or update verified supporting documents for an application
     */
    async updateApplicationDocuments(applicationId, adminUserId, input) {
        const app = await prisma_1.prisma.p2POnboardingApplication.findUnique({
            where: { id: applicationId },
            include: { user: { select: { id: true, email: true } } },
        });
        if (!app)
            throw new Error('P2P Onboarding application not found');
        let currentDocs = [];
        try {
            currentDocs = Array.isArray(app.documentUrls)
                ? app.documentUrls
                : JSON.parse(app.documentUrls || '[]');
        }
        catch {
            currentDocs = [];
        }
        let nextDocs = Array.isArray(input.documentUrls)
            ? input.documentUrls.map(String).filter(Boolean)
            : [...currentDocs];
        if (input.addUrl) {
            const u = String(input.addUrl).trim();
            if (u && !nextDocs.includes(u))
                nextDocs.push(u);
        }
        if (input.removeUrl) {
            const r = String(input.removeUrl).trim();
            nextDocs = nextDocs.filter((u) => u !== r);
        }
        const updated = await prisma_1.prisma.p2POnboardingApplication.update({
            where: { id: applicationId },
            data: { documentUrls: JSON.stringify(nextDocs) },
            include: { user: { select: { id: true, email: true, firstName: true, lastName: true, kycStatus: true } } },
        });
        await prisma_1.prisma.adminAuditLog.create({
            data: {
                userId: adminUserId,
                action: 'UPDATE_P2P_APPLICATION_DOCUMENTS',
                entity: 'P2POnboardingApplication',
                entityId: applicationId,
                details: `Updated supporting documents for application ${app.applicationCode} (${app.user.email}). Document count: ${nextDocs.length}`,
            },
        }).catch(() => { });
        return {
            success: true,
            message: 'Application documents updated successfully',
            data: {
                ...updated,
                documentUrls: nextDocs,
            },
        };
    }
    /**
     * Admin: Request user to re-upload documents (sets status to REJECTED with note and notifies user)
     */
    async requestApplicationReupload(applicationId, adminUserId, adminEmail, reason) {
        const app = await prisma_1.prisma.p2POnboardingApplication.findUnique({
            where: { id: applicationId },
            include: { user: { select: { id: true, email: true, firstName: true, lastName: true } } },
        });
        if (!app)
            throw new Error('P2P Onboarding application not found');
        const cleanReason = reason?.trim() || 'Please re-upload clear supporting proof of funds / identification documentation.';
        await prisma_1.prisma.$transaction(async (tx) => {
            await tx.p2POnboardingApplication.update({
                where: { id: applicationId },
                data: {
                    status: 'REJECTED',
                    reviewedBy: adminUserId,
                    reviewedByEmail: adminEmail,
                    reviewedAt: new Date(),
                    reviewNotes: cleanReason,
                },
            });
            await tx.user.update({
                where: { id: app.userId },
                data: {
                    p2pOnboardingStatus: 'REJECTED',
                },
            });
            await tx.adminAuditLog.create({
                data: {
                    userId: adminUserId,
                    action: 'REQUEST_P2P_APPLICATION_REUPLOAD',
                    entity: 'P2POnboardingApplication',
                    entityId: applicationId,
                    details: `Requested re-upload of documents for application ${app.applicationCode} (${app.user.email}). Note: ${cleanReason}`,
                },
            });
        });
        await (0, p2p_helpers_1.createP2PNotification)({
            userId: app.userId,
            category: 'ACCOUNT',
            type: 'P2P_APPLICATION_REJECTED',
            severity: 'WARNING',
            title: `Action Required: P2P Verification Documents (${app.applicationCode})`,
            message: `Admin Compliance requested updated documentation for your P2P verification: "${cleanReason}". Please open your P2P Member dashboard to submit updated files.`,
            referenceCode: app.applicationCode,
            actionUrl: '/p2p?tab=profile',
            actionLabel: 'Upload Documents',
        }).catch(() => { });
        return {
            success: true,
            message: `Requested document re-upload from ${app.user.email}. Application set to allow user resubmission.`,
        };
    }
    /**
     * Apply for P2P Merchant status by locking $50 security deposit (Requires Admin P2P & KYC Approval)
     */
    async applyP2pMerchant(userId) {
        await this.ensureP2PReady();
        if (!userId) {
            throw new Error('Authentication required. Please sign in to apply for P2P Merchant.');
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                kycStatus: true,
                p2pOnboardingStatus: true,
                isP2pMerchant: true,
                p2pDepositLocked: true,
                status: true,
                p2pBlocked: true,
            },
        });
        if (!user || user.status !== 'ACTIVE') {
            throw new Error('User account is not active.');
        }
        if (user.p2pBlocked) {
            throw new Error('Your account is restricted from P2P trading.');
        }
        if (user.isP2pMerchant && Number(user.p2pDepositLocked || 0) >= 50) {
            throw new Error('You are already an authorized P2P Merchant with a locked security deposit.');
        }
        if (!(0, p2p_helpers_1.isInstitutionalDeskEmail)(user.email) && (user.p2pOnboardingStatus !== 'APPROVED' || user.kycStatus !== 'APPROVED')) {
            throw new Error(this.getP2pEligibilityError(user.p2pOnboardingStatus, user.kycStatus, 'merchant'));
        }
        const depositSetting = await prisma_1.prisma.cmsSetting
            .findUnique({ where: { key: 'p2p_security_deposit_usd' } })
            .catch(() => null);
        const depositNum = parseFloat(depositSetting?.value || '50.00');
        const DEPOSIT_REQUIRED = new decimal_js_1.default(Number.isFinite(depositNum) && depositNum >= 0 ? depositNum : 50);
        const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
        const txCode = `P2PD-${Date.now().toString().slice(-6)}`;
        await prisma_1.prisma.$transaction(async (tx) => {
            // Lock wallet rows first to serialize concurrent merchant activations
            const usdBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, 'USD');
            const usdtBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, 'USDT');
            const freshUser = await tx.user.findUnique({
                where: { id: userId },
                select: { id: true, isP2pMerchant: true, p2pDepositLocked: true, status: true },
            });
            if (!freshUser || freshUser.status !== 'ACTIVE') {
                throw new Error('User account is not active.');
            }
            if (freshUser.isP2pMerchant && Number(freshUser.p2pDepositLocked || 0) >= DEPOSIT_REQUIRED.toNumber()) {
                throw new Error('You are already an authorized P2P Merchant with a locked security deposit.');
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
                throw new Error(`Insufficient funds. P2P Marketplace merchant status requires a security deposit of $${DEPOSIT_REQUIRED.toFixed(2)} USD/USDT. Your available balance: $${usdAvail.toFixed(2)} USD / ${usdtAvail.toFixed(2)} USDT.`);
            }
            const newAvail = currentAvail.minus(DEPOSIT_REQUIRED);
            // 1. Deduct available balance and track locked deposit in ledger
            await tx.walletBalance.update({
                where: { id: targetBalId },
                data: {
                    availableBalance: newAvail.toFixed(8),
                    lockedPrincipal: { increment: DEPOSIT_REQUIRED.toFixed(8) },
                },
            });
            // 2. Lock deposit and update User
            await tx.user.update({
                where: { id: userId },
                data: {
                    p2pDepositLocked: DEPOSIT_REQUIRED.toFixed(8),
                    isP2pMerchant: true,
                },
            });
            // 3. Record transaction
            await tx.transaction.create({
                data: {
                    transactionCode: txCode,
                    userId,
                    type: client_1.TransactionType.P2P_DEPOSIT_LOCK,
                    amount: DEPOSIT_REQUIRED.toFixed(8),
                    currency: depositCurrency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: currentAvail.toFixed(8),
                    balanceAfter: newAvail.toFixed(8),
                    notes: `Security deposit of $${DEPOSIT_REQUIRED.toFixed(2)} locked for Avora Bank P2P Marketplace Merchant status`,
                    settlementReference: txCode,
                },
            });
        }, { timeout: 30000, maxWait: 10000 });
        notification_provider_1.notificationService
            .sendAdminAlert(`New P2P Merchant Activated [$50 Security Deposit]`, `User ${userId} locked $50.00 security deposit (${txCode}) and activated P2P Merchant status.`, { userId, transactionCode: txCode })
            .catch(() => { });
        return {
            success: true,
            message: `Successfully activated P2P Merchant status! $${DEPOSIT_REQUIRED.toFixed(2)} security deposit is securely locked by Avora Bank.`,
            isP2pMerchant: true,
            p2pDepositLocked: DEPOSIT_REQUIRED.toNumber(),
        };
    }
    /**
     * Request refund of $50 P2P merchant deposit and revoke merchant status
     */
    async refundP2pMerchant(userId) {
        await this.ensureP2PReady();
        if (!userId) {
            throw new Error('Authentication required. Please sign in.');
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, isP2pMerchant: true, p2pDepositLocked: true },
        });
        if (!user || !user.isP2pMerchant) {
            throw new Error('You do not currently have an active P2P Merchant deposit.');
        }
        const depositAmount = new decimal_js_1.default(user.p2pDepositLocked?.toString() || '0');
        if (depositAmount.lessThanOrEqualTo(0)) {
            throw new Error('No locked P2P security deposit found to refund.');
        }
        // Safety check: Ensure no open or disputed orders
        const activeP2pStatuses = [
            client_1.P2POrderStatus.PENDING,
            client_1.P2POrderStatus.ACCEPTED,
            client_1.P2POrderStatus.PENDING_PAYMENT,
            client_1.P2POrderStatus.PAYMENT_SENT,
            client_1.P2POrderStatus.SELLER_CONFIRMING,
            client_1.P2POrderStatus.DISPUTED,
            client_1.P2POrderStatus.FROZEN,
        ];
        const activeOrders = await prisma_1.prisma.p2POrder.findMany({
            where: {
                OR: [{ buyerId: userId }, { sellerId: userId }],
                status: { in: activeP2pStatuses },
            },
        });
        if (activeOrders.length > 0) {
            throw new Error(`Cannot refund security deposit. You have ${activeOrders.length} active or disputed P2P order(s) pending completion.`);
        }
        const wallet = await ledger_service_1.ledgerService.ensureWallet(userId);
        const txCode = `P2PR-${Date.now().toString().slice(-6)}`;
        // Identify which currency the user originally locked (USDT or USD)
        const lockTx = await prisma_1.prisma.transaction.findFirst({
            where: {
                userId,
                type: client_1.TransactionType.P2P_DEPOSIT_LOCK,
                status: client_1.TransactionStatus.COMPLETED,
            },
            orderBy: { createdAt: 'desc' },
        });
        const refundCurrency = lockTx?.currency?.toUpperCase() === 'USDT' ? 'USDT' : 'USD';
        await prisma_1.prisma.$transaction(async (tx) => {
            // 1. Lock the wallet row in the original deposit currency (USDT or USD)
            const targetBal = await ledger_service_1.ledgerService.lockWalletBalance(tx, wallet.id, refundCurrency);
            const freshUser = await tx.user.findUnique({
                where: { id: userId },
                select: { id: true, isP2pMerchant: true, p2pDepositLocked: true },
            });
            const lockedAmt = new decimal_js_1.default(freshUser?.p2pDepositLocked?.toString() || '0');
            if (!freshUser || !freshUser.isP2pMerchant || lockedAmt.lessThanOrEqualTo(0)) {
                throw new Error('Your P2P Merchant security deposit has already been refunded or is not active.');
            }
            const activeInsideCount = await tx.p2POrder.count({
                where: {
                    OR: [{ buyerId: userId }, { sellerId: userId }],
                    status: { in: activeP2pStatuses },
                },
            });
            if (activeInsideCount > 0) {
                throw new Error(`Cannot refund security deposit. You have ${activeInsideCount} active or disputed P2P order(s) pending completion.`);
            }
            const currentAvail = new decimal_js_1.default(targetBal.availableBalance?.toString() || '0');
            const newAvail = currentAvail.plus(lockedAmt);
            const currentLockedPrincipal = new decimal_js_1.default(targetBal.lockedPrincipal?.toString() || '0');
            const newLockedPrincipal = currentLockedPrincipal.greaterThanOrEqualTo(lockedAmt)
                ? currentLockedPrincipal.minus(lockedAmt)
                : new decimal_js_1.default(0);
            await tx.walletBalance.update({
                where: { id: targetBal.id },
                data: {
                    availableBalance: newAvail.toFixed(8),
                    lockedPrincipal: newLockedPrincipal.toFixed(8),
                },
            });
            // 2. Clear user lock & merchant status
            await tx.user.update({
                where: { id: userId },
                data: {
                    p2pDepositLocked: 0,
                    isP2pMerchant: false,
                },
            });
            // 3. Close open offers
            await tx.p2POffer.updateMany({
                where: { userId, status: client_1.P2POfferStatus.OPEN },
                data: { status: client_1.P2POfferStatus.CANCELLED },
            });
            // 4. Record transaction
            await tx.transaction.create({
                data: {
                    transactionCode: txCode,
                    userId,
                    type: client_1.TransactionType.P2P_DEPOSIT_REFUND,
                    amount: lockedAmt.toFixed(8),
                    currency: refundCurrency,
                    status: client_1.TransactionStatus.COMPLETED,
                    balanceBefore: currentAvail.toFixed(8),
                    balanceAfter: newAvail.toFixed(8),
                    notes: `Security deposit of $${lockedAmt.toFixed(2)} (${refundCurrency}) refunded upon closing P2P Merchant status`,
                    settlementReference: txCode,
                },
            });
            // 5. Send in-app notification to the user
            await tx.userNotification.create({
                data: {
                    userId,
                    type: 'P2P_BOND_REFUND',
                    severity: 'INFO',
                    title: `P2P Merchant Security Deposit Refunded ($${lockedAmt.toFixed(2)} ${refundCurrency})`,
                    message: `Your $${lockedAmt.toFixed(2)} ${refundCurrency} 100% refundable security deposit has been returned to your available wallet balance upon closing P2P Merchant status. Reference: ${txCode}`,
                    referenceCode: txCode,
                    status: 'UNREAD',
                    actionUrl: '/p2p',
                    actionLabel: 'View P2P Market',
                },
            });
        }, { timeout: 30000, maxWait: 10000 });
        notification_provider_1.notificationService
            .sendAdminAlert(`P2P Merchant Bond Refunded [$${depositAmount.toFixed(2)} ${refundCurrency}]`, `User ${userId} closed P2P Merchant status and refunded $${depositAmount.toFixed(2)} ${refundCurrency} (${txCode}).`, { userId, transactionCode: txCode, amount: depositAmount.toFixed(2), currency: refundCurrency })
            .catch(() => { });
        return {
            success: true,
            message: `P2P Merchant status closed and $${depositAmount.toFixed(2)} ${refundCurrency} security deposit refunded to your available balance.`,
            isP2pMerchant: false,
            p2pDepositLocked: 0,
            refundedAmount: depositAmount.toNumber(),
            refundedCurrency: refundCurrency,
            transactionCode: txCode,
        };
    }
    /**
     * Admin: Assign or Activate P2P Merchant Desk directly by User Email
     */
    async adminAssignMerchant(adminUserId, payload) {
        await this.ensureP2PReady();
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
        const waiveDeposit = Boolean(payload.waiveDeposit);
        const depositAmt = waiveDeposit ? new decimal_js_1.default(0) : new decimal_js_1.default('50.00');
        const updatedUser = await prisma_1.prisma.user.update({
            where: { id: user.id },
            data: {
                isP2pMerchant: true,
                p2pOnboardingStatus: 'APPROVED',
                kycStatus: 'APPROVED',
                p2pBlocked: false,
                p2pBlockedReason: null,
                p2pDepositLocked: depositAmt,
                ...(payload.displayName && payload.displayName.trim() ? { displayName: payload.displayName.trim() } : {}),
                ...(payload.corridorCountry && payload.corridorCountry.trim() ? { country: payload.corridorCountry.trim() } : {}),
            },
        });
        // Notify user of active P2P merchant status
        await prisma_1.prisma.userNotification
            .create({
            data: {
                userId: user.id,
                title: 'P2P Merchant Desk Activated',
                message: `Your Avora P2P Merchant account has been officially activated by Admin Compliance${waiveDeposit ? ' (Deposit waived)' : ' ($50 security deposit recorded)'}. You can now create custom Buy/Sell ads and manage escrow trades.`,
                type: 'P2P_ONBOARDING_APPROVED',
                actionUrl: '/p2p?tab=member',
            },
        })
            .catch(() => { });
        // Audit log
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'ADMIN_ASSIGN_P2P_MERCHANT',
                entity: 'USER',
                entityId: user.id,
                details: JSON.stringify({
                    email: user.email,
                    userId: user.id,
                    waiveDeposit,
                    corridorCountry: payload.corridorCountry,
                    fiatCurrency: payload.fiatCurrency,
                    displayName: payload.displayName,
                    note: payload.note,
                }),
            },
        })
            .catch(() => { });
        return {
            success: true,
            message: `P2P Merchant Desk successfully activated for ${user.email}.`,
            user: {
                id: updatedUser.id,
                email: updatedUser.email,
                displayName: updatedUser.displayName,
                country: updatedUser.country,
                isP2pMerchant: updatedUser.isP2pMerchant,
                p2pOnboardingStatus: updatedUser.p2pOnboardingStatus,
                p2pDepositLocked: Number(updatedUser.p2pDepositLocked || 0),
            },
        };
    }
    // ============================================================================
    // INDEPENDENT P2P PLATFORM RISK LIMITS & P2P OPERATOR DASHBOARD (SECTION 4B & 5.7)
    // ============================================================================
    async getP2PPlatformRiskLimits() {
        try {
            const setting = await prisma_1.prisma.cmsSetting.findUnique({
                where: { key: exports.P2P_PLATFORM_RISK_LIMITS_KEY },
            });
            if (setting?.value) {
                const parsed = JSON.parse(setting.value);
                return {
                    enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS.enabled,
                    minOrderUsdt: Number(parsed.minOrderUsdt) > 0 ? Number(parsed.minOrderUsdt) : exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS.minOrderUsdt,
                    maxOrderUsdt: Number(parsed.maxOrderUsdt) > 0 ? Number(parsed.maxOrderUsdt) : exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS.maxOrderUsdt,
                    maxActiveOffersPerMerchant: Number(parsed.maxActiveOffersPerMerchant) > 0
                        ? Math.floor(Number(parsed.maxActiveOffersPerMerchant))
                        : exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS.maxActiveOffersPerMerchant,
                    maxDailyVolumePerMerchantUsdt: Number(parsed.maxDailyVolumePerMerchantUsdt) > 0
                        ? Number(parsed.maxDailyVolumePerMerchantUsdt)
                        : exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS.maxDailyVolumePerMerchantUsdt,
                };
            }
        }
        catch {
            // fallback to defaults
        }
        return { ...exports.DEFAULT_P2P_PLATFORM_RISK_LIMITS };
    }
    async saveP2PPlatformRiskLimits(adminUserId, input) {
        const current = await this.getP2PPlatformRiskLimits();
        const minOrderUsdt = Number(input.minOrderUsdt ?? current.minOrderUsdt);
        const maxOrderUsdt = Number(input.maxOrderUsdt ?? current.maxOrderUsdt);
        const maxActiveOffersPerMerchant = Math.floor(Number(input.maxActiveOffersPerMerchant ?? current.maxActiveOffersPerMerchant));
        const maxDailyVolumePerMerchantUsdt = Number(input.maxDailyVolumePerMerchantUsdt ?? current.maxDailyVolumePerMerchantUsdt);
        if (!Number.isFinite(minOrderUsdt) || minOrderUsdt <= 0) {
            throw new Error('P2P platform minimum order USDT must be greater than 0.');
        }
        if (!Number.isFinite(maxOrderUsdt) || maxOrderUsdt < minOrderUsdt) {
            throw new Error('P2P platform maximum order USDT must be >= minimum.');
        }
        if (!Number.isFinite(maxActiveOffersPerMerchant) || maxActiveOffersPerMerchant < 1) {
            throw new Error('Max active P2P offers per merchant must be at least 1.');
        }
        if (!Number.isFinite(maxDailyVolumePerMerchantUsdt) || maxDailyVolumePerMerchantUsdt < maxOrderUsdt) {
            throw new Error('P2P platform max daily merchant volume must be >= max single order limit.');
        }
        const next = {
            enabled: input.enabled !== undefined ? Boolean(input.enabled) : current.enabled,
            minOrderUsdt: Number(minOrderUsdt.toFixed(2)),
            maxOrderUsdt: Number(maxOrderUsdt.toFixed(2)),
            maxActiveOffersPerMerchant,
            maxDailyVolumePerMerchantUsdt: Number(maxDailyVolumePerMerchantUsdt.toFixed(2)),
        };
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: exports.P2P_PLATFORM_RISK_LIMITS_KEY },
            update: {
                value: JSON.stringify(next),
                group: 'P2P_RISK',
                description: 'Platform-wide P2P Marketplace Risk Limits (strictly isolated from OTC Counter limits)',
            },
            create: {
                key: exports.P2P_PLATFORM_RISK_LIMITS_KEY,
                value: JSON.stringify(next),
                group: 'P2P_RISK',
                description: 'Platform-wide P2P Marketplace Risk Limits (strictly isolated from OTC Counter limits)',
            },
        });
        await prisma_1.prisma.adminAuditLog
            .create({
            data: {
                userId: adminUserId,
                action: 'UPDATE_P2P_PLATFORM_RISK_LIMITS',
                entity: 'CmsSetting',
                entityId: exports.P2P_PLATFORM_RISK_LIMITS_KEY,
                details: `Updated independent P2P platform risk limits: ${JSON.stringify(next)}`,
            },
        })
            .catch(() => { });
        return next;
    }
    /**
     * Section 4B — Dedicated P2P Operator Dashboard (strictly isolated from OTC Counter)
     */
    async getP2POperatorDashboard(userId) {
        await this.ensureP2PReady();
        const startOfTodayUtc = new Date();
        startOfTodayUtc.setUTCHours(0, 0, 0, 0);
        const [user, wallet, myOffers, myOrders, p2pLedgerTxs, platformRiskLimits] = await Promise.all([
            prisma_1.prisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    displayName: true,
                    country: true,
                    isAvailable: true,
                    availabilityUpdatedAt: true,
                    isP2pMerchant: true,
                    p2pOnboardingStatus: true,
                    p2pDepositLocked: true,
                },
            }),
            ledger_service_1.ledgerService.ensureWallet(userId),
            this.getMyOffers(userId, { includeDisabled: true }),
            prisma_1.prisma.p2POrder.findMany({
                where: { OR: [{ buyerId: userId }, { sellerId: userId }] },
                include: {
                    offer: { select: { id: true, offerCode: true, side: true, fiatCurrency: true, cryptoCurrency: true, price: true } },
                    buyer: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                    seller: { select: { id: true, firstName: true, lastName: true, displayName: true, email: true } },
                },
                orderBy: { createdAt: 'desc' },
                take: 60,
            }),
            prisma_1.prisma.transaction.findMany({
                where: {
                    userId,
                    type: {
                        in: [
                            client_1.TransactionType.P2P_TRANSFER_OUT,
                            client_1.TransactionType.P2P_TRANSFER_IN,
                            client_1.TransactionType.P2P_DEPOSIT_LOCK,
                            client_1.TransactionType.P2P_DEPOSIT_REFUND,
                        ],
                    },
                },
                orderBy: { createdAt: 'desc' },
                take: 60,
            }),
            this.getP2PPlatformRiskLimits(),
        ]);
        const usdtBal = await prisma_1.prisma.walletBalance.findUnique({
            where: { walletId_currency: { walletId: wallet.id, currency: 'USDT' } },
        });
        const openOffers = myOffers.filter((o) => o.status === 'OPEN');
        const openSellOffers = openOffers.filter((o) => o.side === 'SELL');
        const openBuyOffers = openOffers.filter((o) => o.side === 'BUY');
        const sumAvail = (list) => list.reduce((acc, o) => acc.plus(new decimal_js_1.default(o.availableAmount || '0')), new decimal_js_1.default(0));
        const activeSellInventoryUsdt = sumAvail(openSellOffers);
        const activeBuyCapacityUsdt = sumAvail(openBuyOffers);
        const paymentMethods = Array.from(new Set(openOffers.flatMap((o) => (Array.isArray(o.paymentMethods) ? o.paymentMethods : []))));
        const primaryFiat = openOffers.find((o) => o.fiatCurrency === 'INR')?.fiatCurrency ||
            openOffers[0]?.fiatCurrency ||
            myOffers[0]?.fiatCurrency ||
            'INR';
        const buyOfferPrimary = openBuyOffers.find((o) => o.fiatCurrency === primaryFiat) || openBuyOffers[0] || null;
        const sellOfferPrimary = openSellOffers.find((o) => o.fiatCurrency === primaryFiat) || openSellOffers[0] || null;
        const offersWithUsdtLimits = myOffers.map((o) => {
            const p = Number(o.price) || 1;
            const minF = Number(o.minLimit) || 0;
            const maxF = Number(o.maxLimit) || 0;
            const avail = Number(o.availableAmount) || 0;
            const minUsdt = p > 0 ? Number((minF / p).toFixed(2)) : 0;
            const rawMaxUsdt = p > 0 ? Number((maxF / p).toFixed(2)) : avail;
            const effectiveMaxUsdt = Math.min(rawMaxUsdt, avail);
            return {
                ...o,
                minUsdt: minUsdt.toFixed(2),
                maxUsdt: rawMaxUsdt.toFixed(2),
                effectiveMaxUsdt: effectiveMaxUsdt.toFixed(2),
            };
        });
        const openWithLimits = offersWithUsdtLimits.filter((o) => o.status === 'OPEN');
        const minUsdtSummary = openWithLimits.length > 0 ? Math.min(...openWithLimits.map((o) => Number(o.minUsdt))).toFixed(2) : null;
        const maxUsdtSummary = openWithLimits.length > 0 ? Math.max(...openWithLimits.map((o) => Number(o.effectiveMaxUsdt))).toFixed(2) : null;
        const formatOrderRow = (ord) => {
            const isSeller = ord.sellerId === userId;
            const counterparty = isSeller ? ord.buyer : ord.seller;
            return {
                id: ord.id,
                transactionId: ord.orderCode,
                role: isSeller ? 'SELLER' : 'BUYER',
                side: isSeller ? 'SELL_USDT' : 'BUY_USDT',
                cryptoAmount: new decimal_js_1.default(ord.cryptoAmount.toString()).toFixed(2),
                cryptoCurrency: ord.cryptoCurrency,
                fiatAmount: new decimal_js_1.default(ord.fiatAmount.toString()).toFixed(2),
                fiatCurrency: ord.fiatCurrency,
                price: new decimal_js_1.default(ord.price.toString()).toFixed(2),
                paymentMethod: ord.paymentMethod,
                counterpartyName: `${counterparty?.firstName || ''} ${counterparty?.lastName || ''}`.trim() ||
                    counterparty?.email ||
                    'Trader',
                status: ord.status,
                createdAt: ord.createdAt,
                completedAt: ord.completedAt || null,
            };
        };
        const formattedOrders = myOrders.map(formatOrderRow);
        const pendingStatuses = new Set([
            'PENDING',
            'ACCEPTED',
            'PENDING_PAYMENT',
            'PAYMENT_SENT',
            'SELLER_CONFIRMING',
            'DISPUTED',
            'FROZEN',
        ]);
        const pendingOrders = formattedOrders.filter((o) => pendingStatuses.has(o.status));
        const completedOrders = formattedOrders.filter((o) => o.status === 'COMPLETED');
        const dailyP2pVol = myOrders
            .filter((o) => o.status !== 'CANCELLED' && o.status !== 'EXPIRED' && new Date(o.createdAt) >= startOfTodayUtc)
            .reduce((acc, o) => acc.plus(new decimal_js_1.default(o.cryptoAmount.toString())), new decimal_js_1.default(0));
        return {
            p2pOnlineStatus: user?.isAvailable !== false ? 'ONLINE' : 'OFFLINE',
            availabilityUpdatedAt: user?.availabilityUpdatedAt || null,
            isP2pMerchant: Boolean(user?.isP2pMerchant),
            p2pOnboardingStatus: user?.p2pOnboardingStatus || 'NOT_STARTED',
            p2pDepositLocked: Number(user?.p2pDepositLocked || 0),
            inventory: {
                walletAvailableUsdt: new decimal_js_1.default(usdtBal?.availableBalance?.toString() || '0').toFixed(2),
                walletEscrowLockedUsdt: new decimal_js_1.default(usdtBal?.lockedPrincipal?.toString() || '0').toFixed(2),
                activeSellOfferInventoryUsdt: activeSellInventoryUsdt.toFixed(2),
                activeBuyOfferCapacityUsdt: activeBuyCapacityUsdt.toFixed(2),
            },
            pricing: {
                fiatCurrency: primaryFiat,
                p2pBuyingPrice: buyOfferPrimary ? buyOfferPrimary.price : null,
                p2pSellingPrice: sellOfferPrimary ? sellOfferPrimary.price : null,
            },
            limitsSummary: {
                minUsdt: minUsdtSummary,
                maxUsdt: maxUsdtSummary,
            },
            paymentMethods,
            dailyVolumeUsdt: dailyP2pVol.toFixed(2),
            activeOffers: offersWithUsdtLimits,
            pendingOrders,
            completedOrders,
            p2pHistory: formattedOrders,
            p2pLedgerTransactions: p2pLedgerTxs.map((tx) => ({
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
        };
    }
}
exports.P2PService = P2PService;
exports.p2pService = new P2PService();
