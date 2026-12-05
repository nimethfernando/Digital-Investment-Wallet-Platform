"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rateService = exports.RateService = void 0;
const prisma_1 = require("../lib/prisma");
const ADMIN_RATES_SETTING_KEY = 'admin_exchange_rate_overrides';
const ADMIN_RATE_ADJUSTMENTS_KEY = 'admin_exchange_rate_adjustments';
const FX_ZERO_LOSS_GUARD_KEY = 'fx_zero_loss_guard_enabled';
class RateService {
    cachedRates = {
        USD: 1.0,
        USDT: 1.0,
        USDC: 1.0,
        BTC: 1 / 65000,
        ETH: 1 / 1850,
        EUR: 0.909,
        GBP: 0.785,
        INR: 93.96,
        AED: 3.6725,
        GEL: 2.593,
        LKR: 332.68,
        CAD: 1.38,
        AUD: 1.54,
        JPY: 152.3,
        CHF: 0.885,
        SGD: 1.32,
        HKD: 7.78,
        NZD: 1.68,
        CNY: 7.24,
        SAR: 3.75,
        QAR: 3.64,
        KWD: 0.308,
        BHD: 0.376,
        OMR: 0.385,
        TRY: 35.8,
        ZAR: 18.2,
        BRL: 5.75,
        MXN: 20.3,
        SEK: 10.6,
        NOK: 10.9,
        DKK: 6.95,
        PLN: 3.98,
        THB: 34.2,
        MYR: 4.45,
        IDR: 15950.0,
        PHP: 58.2,
        VND: 25400.0,
        PKR: 279.0,
        BDT: 121.5,
        EGP: 49.8,
        NGN: 1530.0,
        KES: 129.5,
        ILS: 3.62,
        CZK: 23.4,
        HUF: 382.0,
        RON: 4.65,
        BGN: 1.82,
        CLP: 975.0,
        COP: 4350.0,
        PEN: 3.72,
        MAD: 9.95,
    };
    lastFetched = 0;
    lastUpdatedString = new Date().toISOString();
    CACHE_TTL_MS = 60 * 1000; // 60-second live market auto-sync
    OVERRIDES_TTL_MS = 10 * 1000; // 10 seconds admin control cache
    SOURCE_NAME = 'Open Exchange Rates + Coinbase/CoinGecko (60s Live Auto-Sync)';
    isFetching = false;
    cachedOverrides = {};
    cachedAdjustments = {};
    cachedZeroLossGuard = true;
    lastOverridesFetchTime = 0;
    /**
     * Invalidate cached admin exchange rate controls immediately after admin edits
     */
    invalidateOverridesCache() {
        this.lastOverridesFetchTime = 0;
    }
    /**
     * Load admin-configured fixed overrides, per-currency % adjustments (auto-synced to live market),
     * and Zero-Loss Guard flag from CmsSetting in one query.
     */
    async getAdminRateControls() {
        const now = Date.now();
        if (this.lastOverridesFetchTime > 0 && now - this.lastOverridesFetchTime < this.OVERRIDES_TTL_MS) {
            return {
                overrides: { ...this.cachedOverrides },
                adjustments: { ...this.cachedAdjustments },
                zeroLossGuardEnabled: this.cachedZeroLossGuard,
            };
        }
        try {
            const rows = await prisma_1.prisma.cmsSetting.findMany({
                where: {
                    key: {
                        in: [ADMIN_RATES_SETTING_KEY, ADMIN_RATE_ADJUSTMENTS_KEY, FX_ZERO_LOSS_GUARD_KEY],
                    },
                },
            });
            const byKey = new Map();
            rows.forEach((r) => byKey.set(r.key, r.value));
            const parsedOverrides = {};
            const rawOverridesStr = byKey.get(ADMIN_RATES_SETTING_KEY);
            if (rawOverridesStr) {
                const raw = JSON.parse(rawOverridesStr);
                if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                    for (const [key, val] of Object.entries(raw)) {
                        const upper = String(key).trim().toUpperCase();
                        const num = Number(val);
                        if (upper && upper !== 'USD' && Number.isFinite(num) && num > 0) {
                            parsedOverrides[upper] = num;
                        }
                    }
                }
            }
            const parsedAdjustments = {};
            const rawAdjStr = byKey.get(ADMIN_RATE_ADJUSTMENTS_KEY);
            if (rawAdjStr) {
                const raw = JSON.parse(rawAdjStr);
                if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                    for (const [key, val] of Object.entries(raw)) {
                        const upper = String(key).trim().toUpperCase();
                        const num = Number(val);
                        if (upper && upper !== 'USD' && Number.isFinite(num) && num >= -25 && num <= 25 && num !== 0) {
                            parsedAdjustments[upper] = Number(num.toFixed(4));
                        }
                    }
                }
            }
            const rawGuard = byKey.get(FX_ZERO_LOSS_GUARD_KEY);
            const zeroLossGuardEnabled = rawGuard !== undefined ? String(rawGuard).toLowerCase() !== 'false' : true;
            this.cachedOverrides = parsedOverrides;
            this.cachedAdjustments = parsedAdjustments;
            this.cachedZeroLossGuard = zeroLossGuardEnabled;
            this.lastOverridesFetchTime = now;
            return {
                overrides: { ...this.cachedOverrides },
                adjustments: { ...this.cachedAdjustments },
                zeroLossGuardEnabled: this.cachedZeroLossGuard,
            };
        }
        catch (err) {
            console.warn(`[RateService] Failed to load admin rate controls: ${err.message}`);
            return {
                overrides: { ...this.cachedOverrides },
                adjustments: { ...this.cachedAdjustments },
                zeroLossGuardEnabled: this.cachedZeroLossGuard,
            };
        }
    }
    /**
     * Load admin-configured currency exchange rate overrides from CmsSetting
     */
    async getAdminOverrides() {
        const controls = await this.getAdminRateControls();
        return controls.overrides;
    }
    /**
     * Fetch live forex & crypto rates against USD with 60s auto-sync, per-currency Admin % adjustments,
     * fixed Admin overrides, and Zero-Loss Guard protection.
     *
     * Zero-Loss Guard invariant:
     * Rates are denominated in units of target currency per 1 USD (e.g. INR = 93.07, BTC = 1/65000).
     * A higher number means paying out MORE fiat or crypto per 1 USD.
     * When Zero-Loss Guard is enabled, if an Admin fixed override or positive % adjustment exceeds
     * the live upstream market rate, the effective platform rate is clamped to <= live market rate
     * so the bank never takes an unintended forex/spot loss if markets move.
     */
    async getLiveRates() {
        const now = Date.now();
        if (!(now - this.lastFetched < this.CACHE_TTL_MS && this.lastFetched > 0)) {
            await this.refreshRates();
        }
        const { overrides, adjustments, zeroLossGuardEnabled } = await this.getAdminRateControls();
        const effectiveRates = { ...this.cachedRates };
        const zeroLossClamped = {};
        const allControlledCodes = Array.from(new Set([...Object.keys(adjustments), ...Object.keys(overrides)])).filter((c) => c !== 'USD');
        for (const code of allControlledCodes) {
            const marketRate = this.cachedRates[code];
            const fixedOverride = overrides[code];
            const pctAdj = adjustments[code];
            let candidate;
            if (fixedOverride && fixedOverride > 0) {
                candidate = fixedOverride;
            }
            else if (pctAdj !== undefined && Number.isFinite(pctAdj) && marketRate && marketRate > 0) {
                candidate = marketRate * (1 + pctAdj / 100);
            }
            else {
                continue;
            }
            if (zeroLossGuardEnabled &&
                code !== 'USDT' &&
                code !== 'USDC' &&
                marketRate &&
                marketRate > 0 &&
                candidate > marketRate) {
                effectiveRates[code] = marketRate;
                zeroLossClamped[code] = {
                    requestedRate: Number(candidate.toFixed(code === 'BTC' || code === 'ETH' ? 8 : 6)),
                    marketRate: Number(marketRate.toFixed(code === 'BTC' || code === 'ETH' ? 8 : 6)),
                    effectiveRate: Number(marketRate.toFixed(code === 'BTC' || code === 'ETH' ? 8 : 6)),
                    reason: fixedOverride && fixedOverride > 0
                        ? 'Fixed override exceeded live market rate — clamped to live market to prevent FX/spot loss'
                        : 'Positive % adjustment exceeded live market rate — clamped to live market by Zero-Loss Guard',
                };
            }
            else {
                effectiveRates[code] = candidate;
            }
        }
        effectiveRates.USD = 1.0;
        const hasControls = Object.keys(overrides).length > 0 || Object.keys(adjustments).length > 0;
        const guardTag = zeroLossGuardEnabled ? ' • Zero-Loss Guard ON' : '';
        return {
            base: 'USD',
            source: hasControls
                ? `${this.SOURCE_NAME} + Admin Rate Controls${guardTag}`
                : `${this.SOURCE_NAME}${guardTag}`,
            lastUpdated: this.lastUpdatedString,
            timestamp: this.lastFetched || Date.now(),
            autoSyncIntervalSeconds: Math.round(this.CACHE_TTL_MS / 1000),
            zeroLossGuardEnabled,
            rates: effectiveRates,
            marketRates: { ...this.cachedRates },
            overrides,
            adjustments,
            zeroLossClamped,
        };
    }
    /**
     * Get Admin FX rates overview (live market vs overrides vs % adjustments vs Zero-Loss Guard clamps)
     */
    async getAdminRatesOverview() {
        this.invalidateOverridesCache();
        return this.getLiveRates();
    }
    /**
     * Persist Admin custom currency rate overrides, per-currency % adjustments, and Zero-Loss Guard setting
     */
    async updateAdminRateControls(params) {
        const current = await this.getAdminRateControls();
        const replaceAll = Boolean(params.replaceAll);
        if (params.overrides !== undefined) {
            const nextOverrides = replaceAll ? {} : { ...current.overrides };
            if (params.overrides && typeof params.overrides === 'object') {
                for (const [key, val] of Object.entries(params.overrides)) {
                    const upper = String(key).trim().toUpperCase();
                    if (!upper || upper === 'USD')
                        continue;
                    if (val === null || val === undefined || val === '') {
                        delete nextOverrides[upper];
                        continue;
                    }
                    const num = Number(val);
                    if (!Number.isFinite(num) || num <= 0) {
                        delete nextOverrides[upper];
                    }
                    else {
                        nextOverrides[upper] = num;
                    }
                }
            }
            await prisma_1.prisma.cmsSetting.upsert({
                where: { key: ADMIN_RATES_SETTING_KEY },
                update: { value: JSON.stringify(nextOverrides) },
                create: {
                    group: 'COMMISSION',
                    key: ADMIN_RATES_SETTING_KEY,
                    value: JSON.stringify(nextOverrides),
                    description: 'Real-time Admin currency exchange rate overrides (units per 1 USD)',
                },
            });
        }
        if (params.adjustments !== undefined) {
            const nextAdj = replaceAll ? {} : { ...current.adjustments };
            if (params.adjustments && typeof params.adjustments === 'object') {
                for (const [key, val] of Object.entries(params.adjustments)) {
                    const upper = String(key).trim().toUpperCase();
                    if (!upper || upper === 'USD')
                        continue;
                    if (val === null || val === undefined || val === '') {
                        delete nextAdj[upper];
                        continue;
                    }
                    const num = Number(val);
                    if (!Number.isFinite(num) || num === 0 || num < -25 || num > 25) {
                        delete nextAdj[upper];
                    }
                    else {
                        nextAdj[upper] = Number(num.toFixed(4));
                    }
                }
            }
            await prisma_1.prisma.cmsSetting.upsert({
                where: { key: ADMIN_RATE_ADJUSTMENTS_KEY },
                update: { value: JSON.stringify(nextAdj) },
                create: {
                    group: 'COMMISSION',
                    key: ADMIN_RATE_ADJUSTMENTS_KEY,
                    value: JSON.stringify(nextAdj),
                    description: 'Real-time Admin per-currency % spread adjustment auto-synced with live market rates',
                },
            });
        }
        if (typeof params.zeroLossGuardEnabled === 'boolean') {
            await prisma_1.prisma.cmsSetting.upsert({
                where: { key: FX_ZERO_LOSS_GUARD_KEY },
                update: { value: params.zeroLossGuardEnabled ? 'true' : 'false' },
                create: {
                    group: 'COMMISSION',
                    key: FX_ZERO_LOSS_GUARD_KEY,
                    value: params.zeroLossGuardEnabled ? 'true' : 'false',
                    description: 'Zero-Loss FX Guard clamping stale fixed overrides to <= live market rate',
                },
            });
        }
        this.invalidateOverridesCache();
        return this.getLiveRates();
    }
    /**
     * Backwards-compatible wrapper for fixed overrides only
     */
    async updateAdminRateOverrides(updates, replaceAll = false) {
        return this.updateAdminRateControls({ overrides: updates, replaceAll });
    }
    /**
     * Force refresh live market feed from upstream API while retaining admin overrides
     */
    async forceRefreshMarketRates() {
        this.lastFetched = 0;
        this.invalidateOverridesCache();
        return this.getLiveRates();
    }
    /**
     * Get single currency rate against USD/USDT
     */
    async getRate(currency) {
        const upper = currency.toUpperCase();
        if (upper === 'USD')
            return 1.0;
        const live = await this.getLiveRates();
        return live.rates[upper] || this.cachedRates[upper] || (upper === 'USDT' || upper === 'USDC' ? 1.0 : 1.0);
    }
    /**
     * Internal refresh method fetching live fiat FX rates (Open Exchange Rates)
     * AND live crypto spot prices (Coinbase primary, CoinGecko secondary fallback).
     */
    async refreshRates() {
        if (this.isFetching)
            return;
        this.isFetching = true;
        try {
            const mergedRates = {
                ...this.cachedRates,
            };
            let updatedAnyFeed = false;
            const [fiatSettled, cryptoCbSettled] = await Promise.allSettled([
                fetch('https://open.er-api.com/v6/latest/USD', {
                    signal: AbortSignal.timeout(5000),
                }),
                fetch('https://api.coinbase.com/v2/exchange-rates?currency=USD', {
                    signal: AbortSignal.timeout(5000),
                }),
            ]);
            if (fiatSettled.status === 'fulfilled' && fiatSettled.value.ok) {
                const data = await fiatSettled.value.json().catch(() => null);
                if (data && data.result === 'success' && data.rates) {
                    for (const [cur, rate] of Object.entries(data.rates)) {
                        if (typeof rate === 'number' && !Number.isNaN(rate) && rate > 0) {
                            mergedRates[cur.toUpperCase()] = rate;
                        }
                    }
                    this.lastUpdatedString = data.time_last_update_utc || new Date().toISOString();
                    updatedAnyFeed = true;
                }
            }
            let cryptoUpdated = false;
            if (cryptoCbSettled.status === 'fulfilled' && cryptoCbSettled.value.ok) {
                const cbData = await cryptoCbSettled.value.json().catch(() => null);
                const cbRates = cbData?.data?.rates;
                if (cbRates) {
                    const btcRate = parseFloat(String(cbRates.BTC || ''));
                    const ethRate = parseFloat(String(cbRates.ETH || ''));
                    if (Number.isFinite(btcRate) && btcRate > 0) {
                        mergedRates.BTC = btcRate;
                        cryptoUpdated = true;
                    }
                    if (Number.isFinite(ethRate) && ethRate > 0) {
                        mergedRates.ETH = ethRate;
                        cryptoUpdated = true;
                    }
                }
            }
            // Secondary fallback via CoinGecko if Coinbase crypto feed failed or omitted BTC/ETH
            if (!cryptoUpdated) {
                try {
                    const cgRes = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd', { signal: AbortSignal.timeout(5000) });
                    if (cgRes.ok) {
                        const cgData = await cgRes.json().catch(() => null);
                        const btcUsd = Number(cgData?.bitcoin?.usd || 0);
                        const ethUsd = Number(cgData?.ethereum?.usd || 0);
                        if (Number.isFinite(btcUsd) && btcUsd > 0) {
                            mergedRates.BTC = 1 / btcUsd;
                            cryptoUpdated = true;
                        }
                        if (Number.isFinite(ethUsd) && ethUsd > 0) {
                            mergedRates.ETH = 1 / ethUsd;
                            cryptoUpdated = true;
                        }
                    }
                }
                catch {
                    // Retain cached/fallback crypto prices cleanly if all upstream feeds are unreachable
                }
            }
            mergedRates.USD = 1.0;
            mergedRates.USDT = 1.0;
            mergedRates.USDC = 1.0;
            if (!mergedRates.BTC || mergedRates.BTC <= 0)
                mergedRates.BTC = 1 / 65000;
            if (!mergedRates.ETH || mergedRates.ETH <= 0)
                mergedRates.ETH = 1 / 1850;
            if (updatedAnyFeed || cryptoUpdated) {
                this.cachedRates = mergedRates;
                this.lastFetched = Date.now();
                if (!updatedAnyFeed) {
                    this.lastUpdatedString = new Date().toISOString();
                }
            }
        }
        catch (err) {
            console.warn(`[RateService] Failed to fetch live exchange rates: ${err.message}. Using cached/fallback rates.`);
        }
        finally {
            this.isFetching = false;
        }
    }
}
exports.RateService = RateService;
exports.rateService = new RateService();
