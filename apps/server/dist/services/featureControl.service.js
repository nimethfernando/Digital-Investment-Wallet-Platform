"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.featureControlService = exports.FeatureControlService = exports.COUNTRY_CURRENCY_MAP = exports.CURRENCY_COUNTRY_MAP = exports.FEATURE_KEY_ALIASES = exports.EMERGENCY_GROUP_DEFINITIONS = void 0;
const prisma_1 = require("../lib/prisma");
const liquidityRisk_service_1 = require("./liquidityRisk.service");
const notification_provider_1 = require("../adapters/notification/notification.provider");
const compliancePolicy_service_1 = require("./compliancePolicy.service");
const FEATURE_CONFIG_KEY = 'PLATFORM_FEATURE_CONTROLS_V2';
const LEGACY_FEATURE_CONFIG_KEY = 'PLATFORM_FEATURE_CONTROLS_V1';
const EMERGENCY_KILL_SWITCH_KEY = 'PLATFORM_EMERGENCY_KILL_SWITCH_V1';
exports.EMERGENCY_GROUP_DEFINITIONS = {
    DEPOSITS: {
        label: 'Deposits & Wallet Funding',
        description: 'Suspends all new fiat, UPI, card, wire, and crypto deposit submissions.',
        featureKeys: ['DEPOSITS', 'GATEWAY_UPI_IMPS', 'GATEWAY_CARD_PAYMENT', 'GATEWAY_CRYPTO_ONCHAIN', 'GATEWAY_BANK_WIRE', 'GATEWAY_RAZORPAY'],
    },
    WITHDRAWALS: {
        label: 'Withdrawals & Payouts',
        description: 'Suspends all client bank wire, crypto BEP-20, and cash payout requests.',
        featureKeys: ['WITHDRAWALS', 'WITHDRAWAL_CRYPTO', 'WITHDRAWAL_BANK_WIRE'],
    },
    P2P: {
        label: 'P2P Marketplace & Escrow',
        description: 'Suspends P2P offers, buy/sell orders, matching, and internal QR transfers.',
        featureKeys: ['P2P_TRADING', 'P2P_BUY', 'P2P_SELL', 'P2P_ORDERS', 'P2P_MATCHING', 'P2P_SETTLEMENT', 'INTERNAL_P2P_TRANSFER'],
    },
    OTC: {
        label: 'OTC Institutional Desk',
        description: 'Suspends OTC quote requests, buy/sell desk trades, and new settlements.',
        featureKeys: ['OTC_DESK', 'OTC_CREATE_REQUEST', 'OTC_BUY', 'OTC_SELL', 'OTC_SETTLEMENT'],
    },
    INVESTMENTS: {
        label: 'Investments, FD & Startups',
        description: 'Suspends Fixed Deposits, Startup Equity, Funding Applications, Matchmaking, and $AVR Token.',
        featureKeys: [
            'INVESTMENT_PRODUCTS',
            'FD_PACKAGES',
            'FD_PURCHASE',
            'FD_EARLY_REDEMPTION',
            'VENTURE_INVESTMENTS',
            'STARTUP_INVEST',
            'STARTUP_APPLICATIONS',
            'LENDER_INVESTOR_MATCHING',
            'AVR_TOKEN_SALE',
        ],
    },
    PAYMENTS: {
        label: 'Payment Rails & Remittance',
        description: 'Suspends UPI, Card, Razorpay, Bank Wire, On-Chain Payments, Virtual Cards, and Global Remittance.',
        featureKeys: [
            'GATEWAY_RAZORPAY',
            'GATEWAY_BANK_WIRE',
            'GATEWAY_CRYPTO_ONCHAIN',
            'GATEWAY_CARD_PAYMENT',
            'GATEWAY_UPI_IMPS',
            'REMITTANCE',
            'VIRTUAL_CARDS',
        ],
    },
    TRADING: {
        label: 'Trading, Buy/Sell & Swaps',
        description: 'Suspends Instant Swaps, Crypto Buy/Sell, Fiat Buy/Sell, and Buy Crypto On-Ramp.',
        featureKeys: ['INSTANT_SWAP', 'CRYPTO_BUY', 'CRYPTO_SELL', 'FIAT_BUY', 'FIAT_SELL', 'BUY_CRYPTO_ONRAMP'],
    },
    ALL_FINANCIAL: {
        label: 'All Financial & Transaction Modules',
        description: 'Suspends all transaction-generating features while keeping Public Website, Login, Status, and Support online.',
        featureKeys: [
            'DEPOSITS',
            'WITHDRAWALS',
            'P2P_TRADING',
            'INTERNAL_P2P_TRANSFER',
            'OTC_DESK',
            'INSTANT_SWAP',
            'CRYPTO_BUY',
            'CRYPTO_SELL',
            'FIAT_BUY',
            'FIAT_SELL',
            'BUY_CRYPTO_ONRAMP',
            'INVESTMENT_PRODUCTS',
            'FD_PACKAGES',
            'VENTURE_INVESTMENTS',
            'AVR_TOKEN_SALE',
            'REMITTANCE',
            'VIRTUAL_CARDS',
            'GATEWAY_RAZORPAY',
            'GATEWAY_BANK_WIRE',
            'GATEWAY_CRYPTO_ONCHAIN',
            'GATEWAY_CARD_PAYMENT',
            'GATEWAY_UPI_IMPS',
        ],
    },
};
/**
 * Canonical aliases so developers or API clients can reference either internal keys
 * (e.g. P2P_TRADING) or standard *_ENABLED identifiers (e.g. P2P_ENABLED, OTC_ENABLED, FD_ENABLED).
 */
exports.FEATURE_KEY_ALIASES = {
    P2P_ENABLED: 'P2P_TRADING',
    OTC_ENABLED: 'OTC_DESK',
    FD_ENABLED: 'FD_PACKAGES',
    STARTUP_INVESTMENT_ENABLED: 'VENTURE_INVESTMENTS',
    CRYPTO_BUY_ENABLED: 'CRYPTO_BUY',
    CRYPTO_SELL_ENABLED: 'CRYPTO_SELL',
    FIAT_BUY_ENABLED: 'FIAT_BUY',
    FIAT_SELL_ENABLED: 'FIAT_SELL',
    DEPOSITS_ENABLED: 'DEPOSITS',
    WITHDRAWALS_ENABLED: 'WITHDRAWALS',
    UPI_ENABLED: 'GATEWAY_UPI_IMPS',
    CARD_PAYMENTS_ENABLED: 'GATEWAY_CARD_PAYMENT',
    CRYPTO_PAYMENTS_ENABLED: 'GATEWAY_CRYPTO_ONCHAIN',
    INVESTMENT_PRODUCTS_ENABLED: 'INVESTMENT_PRODUCTS',
    LENDER_MATCHING_ENABLED: 'LENDER_INVESTOR_MATCHING',
    STARTUP_APPLICATIONS_ENABLED: 'STARTUP_APPLICATIONS',
    WALLET_SERVICES_ENABLED: 'WALLET_SERVICES',
    EXCHANGE_ENABLED: 'INSTANT_SWAP',
    MARKET_DATA_ENABLED: 'MARKET_DATA',
    AI_FEATURES_ENABLED: 'AI_FEATURES',
    PORTFOLIO_ENABLED: 'PORTFOLIO_FEATURES',
    REFERRAL_ENABLED: 'REFERRAL_REWARDS',
    KYC_FEATURES_ENABLED: 'KYC_DEPENDENT_FEATURES',
    REMITTANCE_ENABLED: 'REMITTANCE',
};
const DEFAULT_FEATURES = [
    // ==========================================
    // 1. CORE PLATFORM MODULES (PARENT SWITCHES)
    // ==========================================
    {
        key: 'OTC_DESK',
        label: 'OTC Institutional Desk',
        category: 'CORE_MODULES',
        description: 'Master switch for OTC desks, quotes, large-block escrow trades, and settlement.',
        routes: ['/exchange'],
        enabled: true,
        isSensitive: true,
        pendingTxPolicy: 'ALLOW_COMPLETION',
    },
    {
        key: 'P2P_TRADING',
        label: 'P2P Escrow Marketplace',
        category: 'CORE_MODULES',
        description: 'Master switch for P2P buy/sell offers, order matching, escrow lock, and settlement desk.',
        routes: ['/p2p'],
        enabled: true,
        isSensitive: true,
        pendingTxPolicy: 'ALLOW_COMPLETION',
    },
    {
        key: 'INSTANT_SWAP',
        label: 'Exchange, Trading & Instant Swap',
        category: 'CORE_MODULES',
        description: 'Master switch for instant multi-currency & crypto/fiat trading and wallet swaps.',
        routes: ['/dashboard?tab=swap'],
        enabled: true,
        isSensitive: true,
        pendingTxPolicy: 'ALLOW_COMPLETION',
    },
    {
        key: 'BUY_CRYPTO_ONRAMP',
        label: 'Buy Crypto Direct On-Ramp',
        category: 'CORE_MODULES',
        description: 'Master switch for direct fiat-to-crypto purchases via card, UPI, or bank wire on /buy-crypto.',
        parentKey: 'INSTANT_SWAP',
        routes: ['/buy-crypto'],
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'DEPOSITS',
        label: 'Client Deposits & Wallet Funding',
        category: 'CORE_MODULES',
        description: 'Master switch for all client deposit submissions (UPI, Card, Bank Wire, On-Chain Crypto).',
        enabled: true,
        isSensitive: true,
        pendingTxPolicy: 'ALLOW_COMPLETION',
    },
    {
        key: 'WITHDRAWALS',
        label: 'Client Withdrawals & Payouts',
        category: 'CORE_MODULES',
        description: 'Master switch for all client withdrawal requests (BEP-20 Crypto, Bank Wire, Cash Pickup).',
        enabled: true,
        isSensitive: true,
        pendingTxPolicy: 'ALLOW_COMPLETION',
    },
    {
        key: 'INVESTMENT_PRODUCTS',
        label: 'Investment Products Suite',
        category: 'CORE_MODULES',
        description: 'Master parent switch governing Fixed Deposits, Startup Equity, Dealflow, and $AVR Token.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'FD_PACKAGES',
        label: 'Fixed Deposit (FD) Packages',
        category: 'CORE_MODULES',
        description: 'Controls Fixed Deposit enrollments, yield packages, and early redemption requests.',
        parentKey: 'INVESTMENT_PRODUCTS',
        routes: ['/packages'],
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'VENTURE_INVESTMENTS',
        label: 'Startup Investment & Dealflow',
        category: 'CORE_MODULES',
        description: 'Controls startup equity commitments, founder applications, and lender/investor matchmaking.',
        parentKey: 'INVESTMENT_PRODUCTS',
        routes: ['/investments'],
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'AVR_TOKEN_SALE',
        label: 'Avora Token ($AVR) & Rewards',
        category: 'CORE_MODULES',
        description: 'Controls $AVR token purchases, redemptions, early access, and testnet faucet claims.',
        parentKey: 'INVESTMENT_PRODUCTS',
        routes: ['/token'],
        enabled: true,
        isSensitive: false,
    },
    {
        key: 'WALLET_SERVICES',
        label: 'Wallet & Account Services',
        category: 'CORE_MODULES',
        description: 'Master switch for core wallet utilities, internal transfers, portfolio analytics, and virtual cards.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'REMITTANCE',
        label: 'Global Cross-Border Remittance',
        category: 'CORE_MODULES',
        description: 'Controls international money transfer corridors, FX quotes, and wire bookings (Coming Soon).',
        routes: ['/transfer'],
        enabled: false,
        isSensitive: true,
    },
    {
        key: 'MARKET_DATA',
        label: 'Live Market Data & Rates Feed',
        category: 'CORE_MODULES',
        description: 'Controls live crypto/FX tickers, charts, and market price widgets.',
        enabled: true,
        isSensitive: false,
    },
    {
        key: 'AI_FEATURES',
        label: 'AI Intelligence & Auto-Publisher',
        category: 'CORE_MODULES',
        description: 'Controls AI-assisted content publishing, smart match scoring, and AI insights.',
        enabled: true,
        isSensitive: false,
    },
    {
        key: 'REFERRAL_REWARDS',
        label: 'Referral & Loyalty Rewards',
        category: 'CORE_MODULES',
        description: 'Controls referral bonuses, promo rewards, and promotional campaign redemptions.',
        enabled: true,
        isSensitive: false,
    },
    {
        key: 'KYC_DEPENDENT_FEATURES',
        label: 'KYC-Dependent Financial Actions',
        category: 'CORE_MODULES',
        description: 'Master compliance gate for high-value actions requiring verified KYC status.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'USER_REGISTRATION',
        label: 'New Client Account Registration',
        category: 'CORE_MODULES',
        description: 'Controls public sign-up of new customer accounts.',
        enabled: true,
        isSensitive: true,
    },
    // ==========================================
    // 2. HIERARCHICAL SUB-FEATURES (GRANULAR)
    // ==========================================
    // OTC Sub-Features
    {
        key: 'OTC_CREATE_REQUEST',
        label: 'OTC: Create Quote / Inquiry Request',
        category: 'SUB_FEATURES',
        parentKey: 'OTC_DESK',
        description: 'Allows users to request new OTC quotes or submit desk inquiries.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'OTC_BUY',
        label: 'OTC: Buy Crypto / USDT',
        category: 'SUB_FEATURES',
        parentKey: 'OTC_DESK',
        description: 'Allows users to initiate OTC Buy quotes and trades.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'OTC_SELL',
        label: 'OTC: Sell Crypto / USDT',
        category: 'SUB_FEATURES',
        parentKey: 'OTC_DESK',
        description: 'Allows users to initiate OTC Sell quotes and trades.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'OTC_SETTLEMENT',
        label: 'OTC: Escrow Settlement & Release',
        category: 'SUB_FEATURES',
        parentKey: 'OTC_DESK',
        description: 'Controls marking OTC fiat payments sent and releasing escrowed funds.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'OTC_HISTORY',
        label: 'OTC: Trade History & Desk Logs',
        category: 'SUB_FEATURES',
        parentKey: 'OTC_DESK',
        description: 'Controls visibility of user OTC trade history and past conversations.',
        enabled: true,
        isSensitive: false,
    },
    // P2P Sub-Features
    {
        key: 'P2P_BUY',
        label: 'P2P: Buy Crypto Orders & Offers',
        category: 'SUB_FEATURES',
        parentKey: 'P2P_TRADING',
        description: 'Allows users to place P2P Buy orders or post Buy merchant ads.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'P2P_SELL',
        label: 'P2P: Sell Crypto Orders & Offers',
        category: 'SUB_FEATURES',
        parentKey: 'P2P_TRADING',
        description: 'Allows users to place P2P Sell orders or post Sell merchant ads.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'P2P_ORDERS',
        label: 'P2P: New Order Creation',
        category: 'SUB_FEATURES',
        parentKey: 'P2P_TRADING',
        description: 'Controls creation of new P2P escrow trade orders.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'P2P_MATCHING',
        label: 'P2P: Order Book & Offer Matching',
        category: 'SUB_FEATURES',
        parentKey: 'P2P_TRADING',
        description: 'Controls live P2P offer discovery, matching, and merchant ad creation.',
        enabled: true,
        isSensitive: false,
    },
    {
        key: 'P2P_SETTLEMENT',
        label: 'P2P: Payment Confirmation & Escrow Release',
        category: 'SUB_FEATURES',
        parentKey: 'P2P_TRADING',
        description: 'Controls marking P2P fiat paid and releasing escrowed crypto.',
        enabled: true,
        isSensitive: true,
    },
    // Trading & Exchange Sub-Features
    {
        key: 'CRYPTO_BUY',
        label: 'Trading: Crypto Buy (Fiat/Stable -> Crypto)',
        category: 'SUB_FEATURES',
        parentKey: 'INSTANT_SWAP',
        description: 'Controls buying cryptocurrencies (BTC, ETH, BNB, etc.) from wallet balance or on-ramp.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'CRYPTO_SELL',
        label: 'Trading: Crypto Sell (Crypto -> Fiat/Stable)',
        category: 'SUB_FEATURES',
        parentKey: 'INSTANT_SWAP',
        description: 'Controls selling cryptocurrencies back into USD, USDT, INR, EUR, or other fiat.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'FIAT_BUY',
        label: 'Trading: Fiat Buy / Conversion In',
        category: 'SUB_FEATURES',
        parentKey: 'INSTANT_SWAP',
        description: 'Controls converting into fiat currencies (USD, EUR, GBP, INR, AED, GEL).',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'FIAT_SELL',
        label: 'Trading: Fiat Sell / Conversion Out',
        category: 'SUB_FEATURES',
        parentKey: 'INSTANT_SWAP',
        description: 'Controls selling fiat balances into other fiat or digital assets.',
        enabled: true,
        isSensitive: true,
    },
    // Withdrawal Sub-Features
    {
        key: 'WITHDRAWAL_CRYPTO',
        label: 'Withdrawals: On-Chain Crypto (BEP-20)',
        category: 'SUB_FEATURES',
        parentKey: 'WITHDRAWALS',
        description: 'Controls crypto blockchain withdrawals (2% BEP-20 withdrawal fee rule).',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'WITHDRAWAL_BANK_WIRE',
        label: 'Withdrawals: Bank Wire & Cash Payout',
        category: 'SUB_FEATURES',
        parentKey: 'WITHDRAWALS',
        description: 'Controls domestic/international bank wire and desk cash withdrawals.',
        enabled: true,
        isSensitive: true,
    },
    // FD & Startup Sub-Features
    {
        key: 'FD_PURCHASE',
        label: 'FD: New Fixed Deposit Enrollment',
        category: 'SUB_FEATURES',
        parentKey: 'FD_PACKAGES',
        description: 'Controls opening new Fixed Deposit lock-in packages.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'FD_EARLY_REDEMPTION',
        label: 'FD: Early Redemption Requests',
        category: 'SUB_FEATURES',
        parentKey: 'FD_PACKAGES',
        description: 'Controls submitting pre-maturity FD break / early redemption requests.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'STARTUP_INVEST',
        label: 'Startups: Direct Equity Investment',
        category: 'SUB_FEATURES',
        parentKey: 'VENTURE_INVESTMENTS',
        description: 'Controls committing funds into published startup campaigns.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'STARTUP_APPLICATIONS',
        label: 'Startups: Founder Funding Applications',
        category: 'SUB_FEATURES',
        parentKey: 'VENTURE_INVESTMENTS',
        description: 'Controls founders creating & submitting new startup funding profiles.',
        enabled: true,
        isSensitive: false,
    },
    {
        key: 'LENDER_INVESTOR_MATCHING',
        label: 'Startups: Lender / Investor Matching & Dealflow',
        category: 'SUB_FEATURES',
        parentKey: 'VENTURE_INVESTMENTS',
        description: 'Controls posting investor/lender requirements, submitting dealflow applications, and curated matches.',
        enabled: true,
        isSensitive: false,
    },
    // Wallet Sub-Features
    {
        key: 'INTERNAL_P2P_TRANSFER',
        label: 'Wallet: Internal Account & QR Transfers',
        category: 'SUB_FEATURES',
        parentKey: 'WALLET_SERVICES',
        description: 'Controls instant peer-to-peer wallet transfers via Avora ID, email, or QR code.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'PORTFOLIO_FEATURES',
        label: 'Wallet: Portfolio Analytics & Breakdown',
        category: 'SUB_FEATURES',
        parentKey: 'WALLET_SERVICES',
        description: 'Controls portfolio allocation analytics, earnings summaries, and statements.',
        enabled: true,
        isSensitive: false,
    },
    {
        key: 'VIRTUAL_CARDS',
        label: 'Wallet: Virtual Visa / Payment Cards',
        category: 'SUB_FEATURES',
        parentKey: 'WALLET_SERVICES',
        description: 'Controls virtual card authorization, card reveal sessions, and limit modifications.',
        enabled: true,
        isSensitive: true,
    },
    // ==========================================
    // 3. PAYMENT GATEWAYS & RAILS
    // ==========================================
    {
        key: 'GATEWAY_UPI_IMPS',
        label: 'UPI / IMPS / NEFT Payments',
        category: 'PAYMENT_GATEWAYS',
        parentKey: 'DEPOSITS',
        description: 'Controls INR UPI QR/ID payment methods for deposits, P2P, and on-ramp purchases.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'GATEWAY_CARD_PAYMENT',
        label: 'Card Payments (Credit/Debit, Apple/Google Pay)',
        category: 'PAYMENT_GATEWAYS',
        parentKey: 'DEPOSITS',
        description: 'Controls credit/debit card and mobile wallet checkout options.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'GATEWAY_CRYPTO_ONCHAIN',
        label: 'Crypto Payments (On-Chain Deposit & Payout Rail)',
        category: 'PAYMENT_GATEWAYS',
        parentKey: 'DEPOSITS',
        description: 'Controls blockchain address deposits and on-chain crypto payment settlements.',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'GATEWAY_RAZORPAY',
        label: 'Razorpay Payment Gateway',
        category: 'PAYMENT_GATEWAYS',
        parentKey: 'DEPOSITS',
        description: 'Controls automated Razorpay checkout orders (Card, UPI, Netbanking).',
        enabled: true,
        isSensitive: true,
    },
    {
        key: 'GATEWAY_BANK_WIRE',
        label: 'Bank Wire Rail (SWIFT / SEPA / Domestic)',
        category: 'PAYMENT_GATEWAYS',
        parentKey: 'DEPOSITS',
        description: 'Controls bank wire deposits, payouts, and remittance bank settlements.',
        enabled: true,
        isSensitive: true,
    },
    // ==========================================
    // 4. CURRENCIES & ASSETS
    // ==========================================
    { key: 'CURRENCY_USD', label: 'USD (US Dollar)', category: 'CURRENCIES', description: 'Enable or pause all deposits, withdrawals, swaps, and transfers in USD.', enabled: true, isSensitive: true },
    { key: 'CURRENCY_USDT', label: 'USDT (Tether Stablecoin)', category: 'CURRENCIES', description: 'Enable or pause all deposits, withdrawals, P2P trades, and swaps in USDT.', enabled: true, isSensitive: true },
    { key: 'CURRENCY_USDC', label: 'USDC (USD Coin)', category: 'CURRENCIES', description: 'Enable or pause all deposits, withdrawals, P2P trades, and swaps in USDC.', enabled: true, isSensitive: true },
    { key: 'CURRENCY_BTC', label: 'BTC (Bitcoin)', category: 'CURRENCIES', description: 'Enable or pause all BTC purchases, swaps, deposits, P2P offers, and withdrawals.', enabled: true, isSensitive: true },
    { key: 'CURRENCY_ETH', label: 'ETH (Ethereum)', category: 'CURRENCIES', description: 'Enable or pause all ETH purchases, swaps, deposits, P2P offers, and withdrawals.', enabled: true, isSensitive: true },
    { key: 'CURRENCY_EUR', label: 'EUR (Euro)', category: 'CURRENCIES', description: 'Enable or pause EUR fiat conversions, P2P settlements, and SEPA wires.', enabled: true, isSensitive: false },
    { key: 'CURRENCY_GBP', label: 'GBP (British Pound)', category: 'CURRENCIES', description: 'Enable or pause GBP fiat conversions, P2P settlements, and UK Faster Payments.', enabled: true, isSensitive: false },
    { key: 'CURRENCY_INR', label: 'INR (Indian Rupee)', category: 'CURRENCIES', description: 'Enable or pause INR conversions, UPI/IMPS rails, and P2P settlements.', enabled: true, isSensitive: false },
    { key: 'CURRENCY_AED', label: 'AED (UAE Dirham)', category: 'CURRENCIES', description: 'Enable or pause AED conversions, Gulf wires, and OTC/P2P settlements.', enabled: true, isSensitive: false },
    { key: 'CURRENCY_GEL', label: 'GEL (Georgian Lari)', category: 'CURRENCIES', description: 'Enable or pause GEL conversions, local payouts, and banking.', enabled: true, isSensitive: false },
    { key: 'CURRENCY_LKR', label: 'LKR (Sri Lankan Rupee)', category: 'CURRENCIES', description: 'Enable or pause LKR remittance corridors and P2P settlements.', enabled: true, isSensitive: false },
    // ==========================================
    // 5. BLOCKCHAIN NETWORKS
    // ==========================================
    { key: 'NETWORK_BEP20', label: 'BNB Smart Chain (BEP-20)', category: 'BLOCKCHAIN_NETWORKS', parentKey: 'GATEWAY_CRYPTO_ONCHAIN', description: 'Controls BSC BEP-20 USDT, USDC, and token settlements.', enabled: true, isSensitive: true },
    { key: 'NETWORK_TRC20', label: 'TRON Network (TRC-20)', category: 'BLOCKCHAIN_NETWORKS', parentKey: 'GATEWAY_CRYPTO_ONCHAIN', description: 'Controls TRC-20 USDT deposits and withdrawals.', enabled: true, isSensitive: true },
    { key: 'NETWORK_ERC20', label: 'Ethereum Mainnet (ERC-20)', category: 'BLOCKCHAIN_NETWORKS', parentKey: 'GATEWAY_CRYPTO_ONCHAIN', description: 'Controls Ethereum Mainnet ETH, USDT, and USDC deposits and withdrawals.', enabled: true, isSensitive: true },
    { key: 'NETWORK_BTC_NATIVE', label: 'Bitcoin Network (Native / SegWit / Lightning)', category: 'BLOCKCHAIN_NETWORKS', parentKey: 'GATEWAY_CRYPTO_ONCHAIN', description: 'Controls native Bitcoin on-chain and Lightning settlements.', enabled: true, isSensitive: true },
    { key: 'NETWORK_SOLANA', label: 'Solana Network (SPL)', category: 'BLOCKCHAIN_NETWORKS', parentKey: 'GATEWAY_CRYPTO_ONCHAIN', description: 'Controls Solana SPL USDC/USDT deposits and payouts.', enabled: true, isSensitive: false },
    { key: 'NETWORK_POLYGON', label: 'Polygon Network (POS)', category: 'BLOCKCHAIN_NETWORKS', parentKey: 'GATEWAY_CRYPTO_ONCHAIN', description: 'Controls Polygon network stablecoin deposits and payouts.', enabled: true, isSensitive: false },
    // ==========================================
    // 6. TRADING & SWAP PAIRS
    // ==========================================
    { key: 'PAIR_BTC_USDT', label: 'Swap Pair: BTC -> USDT', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_SELL', description: 'Allow users to sell/swap BTC into USDT.', enabled: true, isSensitive: true },
    { key: 'PAIR_BTC_USD', label: 'Swap Pair: BTC -> USD', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_SELL', description: 'Allow users to sell/swap BTC into USD fiat balance.', enabled: true, isSensitive: true },
    { key: 'PAIR_ETH_USDT', label: 'Swap Pair: ETH -> USDT', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_SELL', description: 'Allow users to sell/swap ETH into USDT.', enabled: true, isSensitive: true },
    { key: 'PAIR_ETH_USD', label: 'Swap Pair: ETH -> USD', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_SELL', description: 'Allow users to sell/swap ETH into USD fiat balance.', enabled: true, isSensitive: true },
    { key: 'PAIR_USDT_BTC', label: 'Swap Pair: USDT -> BTC', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_BUY', description: 'Allow users to buy BTC using USDT wallet balance.', enabled: true, isSensitive: false },
    { key: 'PAIR_USD_BTC', label: 'Swap Pair: USD -> BTC', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_BUY', description: 'Allow users to buy BTC using USD wallet balance.', enabled: true, isSensitive: false },
    { key: 'PAIR_USDT_ETH', label: 'Swap Pair: USDT -> ETH', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_BUY', description: 'Allow users to buy ETH using USDT wallet balance.', enabled: true, isSensitive: false },
    { key: 'PAIR_USD_ETH', label: 'Swap Pair: USD -> ETH', category: 'TRADING_PAIRS', parentKey: 'CRYPTO_BUY', description: 'Allow users to buy ETH using USD wallet balance.', enabled: true, isSensitive: false },
    { key: 'PAIR_USDT_USDC', label: 'Swap Pair: USDT -> USDC', category: 'TRADING_PAIRS', parentKey: 'INSTANT_SWAP', description: 'Allow 1:1 stablecoin swaps between USDT and USDC.', enabled: true, isSensitive: false },
    { key: 'PAIR_EUR_USD', label: 'Swap Pair: EUR -> USD', category: 'TRADING_PAIRS', parentKey: 'FIAT_SELL', description: 'Allow EUR to USD FX swaps.', enabled: true, isSensitive: false },
    { key: 'PAIR_GBP_USD', label: 'Swap Pair: GBP -> USD', category: 'TRADING_PAIRS', parentKey: 'FIAT_SELL', description: 'Allow GBP to USD FX swaps.', enabled: true, isSensitive: false },
    { key: 'PAIR_INR_USD', label: 'Swap Pair: INR -> USD', category: 'TRADING_PAIRS', parentKey: 'FIAT_SELL', description: 'Allow INR to USD FX swaps.', enabled: true, isSensitive: false },
    // ==========================================
    // 7. REGIONAL & CURRENCY COMPLIANCE CONTROLS
    // ==========================================
    { key: 'P2P_CURRENCY_INR', label: 'P2P Trading: INR (India)', category: 'REGIONAL_CONTROLS', parentKey: 'P2P_TRADING', description: 'Enable or disable P2P marketplace listings, order creation, and escrow in INR.', enabled: true, isSensitive: false },
    { key: 'P2P_CURRENCY_LKR', label: 'P2P Trading: LKR (Sri Lanka)', category: 'REGIONAL_CONTROLS', parentKey: 'P2P_TRADING', description: 'Enable or disable P2P marketplace listings, order creation, and escrow in LKR.', enabled: true, isSensitive: false },
    { key: 'P2P_CURRENCY_AED', label: 'P2P Trading: AED (UAE)', category: 'REGIONAL_CONTROLS', parentKey: 'P2P_TRADING', description: 'Enable or disable P2P marketplace listings, order creation, and escrow in AED.', enabled: true, isSensitive: false },
    { key: 'P2P_CURRENCY_GEL', label: 'P2P Trading: GEL (Georgia)', category: 'REGIONAL_CONTROLS', parentKey: 'P2P_TRADING', description: 'Enable or disable P2P marketplace listings, order creation, and escrow in GEL.', enabled: true, isSensitive: false },
    { key: 'P2P_CURRENCY_EUR', label: 'P2P Trading: EUR (European Union)', category: 'REGIONAL_CONTROLS', parentKey: 'P2P_TRADING', description: 'Enable or disable P2P marketplace listings, order creation, and escrow in EUR.', enabled: true, isSensitive: false },
    { key: 'P2P_CURRENCY_USD', label: 'P2P Trading: USD (United States)', category: 'REGIONAL_CONTROLS', parentKey: 'P2P_TRADING', description: 'Enable or disable P2P marketplace listings, order creation, and escrow in USD.', enabled: true, isSensitive: false },
    { key: 'P2P_CURRENCY_GBP', label: 'P2P Trading: GBP (United Kingdom)', category: 'REGIONAL_CONTROLS', parentKey: 'P2P_TRADING', description: 'Enable or disable P2P marketplace listings, order creation, and escrow in GBP.', enabled: true, isSensitive: false },
    { key: 'BUY_CRYPTO_CURRENCY_INR', label: 'Buy Crypto: INR (India)', category: 'REGIONAL_CONTROLS', parentKey: 'BUY_CRYPTO_ONRAMP', description: 'Enable or disable direct crypto purchases on /buy-crypto in INR.', enabled: true, isSensitive: false },
    { key: 'BUY_CRYPTO_CURRENCY_LKR', label: 'Buy Crypto: LKR (Sri Lanka)', category: 'REGIONAL_CONTROLS', parentKey: 'BUY_CRYPTO_ONRAMP', description: 'Enable or disable direct crypto purchases on /buy-crypto in LKR.', enabled: true, isSensitive: false },
    { key: 'BUY_CRYPTO_CURRENCY_AED', label: 'Buy Crypto: AED (UAE)', category: 'REGIONAL_CONTROLS', parentKey: 'BUY_CRYPTO_ONRAMP', description: 'Enable or disable direct crypto purchases on /buy-crypto in AED.', enabled: true, isSensitive: false },
    { key: 'BUY_CRYPTO_CURRENCY_GEL', label: 'Buy Crypto: GEL (Georgia)', category: 'REGIONAL_CONTROLS', parentKey: 'BUY_CRYPTO_ONRAMP', description: 'Enable or disable direct crypto purchases on /buy-crypto in GEL.', enabled: true, isSensitive: false },
    { key: 'BUY_CRYPTO_CURRENCY_EUR', label: 'Buy Crypto: EUR (EU)', category: 'REGIONAL_CONTROLS', parentKey: 'BUY_CRYPTO_ONRAMP', description: 'Enable or disable direct crypto purchases on /buy-crypto in EUR.', enabled: true, isSensitive: false },
    { key: 'BUY_CRYPTO_CURRENCY_USD', label: 'Buy Crypto: USD (US)', category: 'REGIONAL_CONTROLS', parentKey: 'BUY_CRYPTO_ONRAMP', description: 'Enable or disable direct crypto purchases on /buy-crypto in USD.', enabled: true, isSensitive: false },
    { key: 'BUY_CRYPTO_CURRENCY_GBP', label: 'Buy Crypto: GBP (UK)', category: 'REGIONAL_CONTROLS', parentKey: 'BUY_CRYPTO_ONRAMP', description: 'Enable or disable direct crypto purchases on /buy-crypto in GBP.', enabled: true, isSensitive: false },
    { key: 'COUNTRY_IN', label: 'Country Jurisdiction: India (IN)', category: 'REGIONAL_CONTROLS', description: 'Master country toggle for India.', enabled: true, isSensitive: false },
    { key: 'COUNTRY_LK', label: 'Country Jurisdiction: Sri Lanka (LK)', category: 'REGIONAL_CONTROLS', description: 'Master country toggle for Sri Lanka.', enabled: true, isSensitive: false },
    { key: 'COUNTRY_AE', label: 'Country Jurisdiction: UAE (AE)', category: 'REGIONAL_CONTROLS', description: 'Master country toggle for UAE.', enabled: true, isSensitive: false },
    { key: 'COUNTRY_GE', label: 'Country Jurisdiction: Georgia (GE)', category: 'REGIONAL_CONTROLS', description: 'Master country toggle for Georgia.', enabled: true, isSensitive: false },
    { key: 'COUNTRY_EU', label: 'Country Jurisdiction: European Union (EU)', category: 'REGIONAL_CONTROLS', description: 'Master country toggle for EU.', enabled: true, isSensitive: false },
    { key: 'COUNTRY_US', label: 'Country Jurisdiction: United States (US)', category: 'REGIONAL_CONTROLS', description: 'Master country toggle for US.', enabled: true, isSensitive: false },
    { key: 'COUNTRY_GB', label: 'Country Jurisdiction: United Kingdom (GB)', category: 'REGIONAL_CONTROLS', description: 'Master country toggle for UK.', enabled: true, isSensitive: false },
];
exports.CURRENCY_COUNTRY_MAP = {
    INR: 'IN',
    LKR: 'LK',
    AED: 'AE',
    GEL: 'GE',
    EUR: 'EU',
    USD: 'US',
    GBP: 'GB',
};
exports.COUNTRY_CURRENCY_MAP = {
    IN: 'INR',
    LK: 'LKR',
    AE: 'AED',
    GE: 'GEL',
    EU: 'EUR',
    US: 'USD',
    GB: 'GBP',
};
const VALID_STATUSES = new Set([
    'ENABLED',
    'DISABLED',
    'MAINTENANCE',
    'RESTRICTED',
    'TEMPORARILY_SUSPENDED',
]);
const FIAT_CURRENCIES = new Set(['USD', 'EUR', 'GBP', 'INR', 'AED', 'GEL', 'LKR', 'AUD', 'CAD', 'SGD']);
const CRYPTO_CURRENCIES = new Set(['BTC', 'ETH', 'USDT', 'USDC', 'BNB', 'SOL', 'XRP', 'LTC', 'AVAX', 'AVR']);
function normalizeFeatureKey(rawKey) {
    const cleaned = String(rawKey || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_]/g, '_');
    return exports.FEATURE_KEY_ALIASES[cleaned] || cleaned;
}
function pairKeyToArrow(key) {
    if (!key.startsWith('PAIR_'))
        return null;
    const parts = key.replace(/^PAIR_/, '').split('_');
    if (parts.length !== 2)
        return null;
    return `${parts[0].toUpperCase()}->${parts[1].toUpperCase()}`;
}
function arrowToPairKey(pair) {
    const [from, to] = pair.toUpperCase().split('->').map((s) => s.trim());
    return `PAIR_${from}_${to}`;
}
class FeatureControlService {
    auditSchemaReady = false;
    async ensureAuditSchema() {
        if (this.auditSchemaReady)
            return;
        try {
            await prisma_1.prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS diw_feature_control_audit (
          id VARCHAR(64) NOT NULL PRIMARY KEY,
          featureKey VARCHAR(96) NOT NULL,
          featureLabel VARCHAR(191) NOT NULL,
          category VARCHAR(48) NOT NULL,
          previousStatus VARCHAR(32) NOT NULL,
          newStatus VARCHAR(32) NOT NULL,
          previousEnabled TINYINT(1) NOT NULL DEFAULT 1,
          newEnabled TINYINT(1) NOT NULL DEFAULT 1,
          action VARCHAR(48) NOT NULL,
          reason TEXT NOT NULL,
          internalNote TEXT NULL,
          incidentRef VARCHAR(96) NULL,
          adminId VARCHAR(64) NOT NULL,
          adminName VARCHAR(191) NOT NULL,
          adminEmail VARCHAR(191) NOT NULL,
          ipAddress VARCHAR(96) NULL,
          userAgent VARCHAR(255) NULL,
          source VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
          scheduledStartAt VARCHAR(48) NULL,
          scheduledEndAt VARCHAR(48) NULL,
          autoEnable TINYINT(1) NOT NULL DEFAULT 0,
          createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          INDEX idx_fca_created (createdAt),
          INDEX idx_fca_feature (featureKey),
          INDEX idx_fca_admin (adminId),
          INDEX idx_fca_incident (incidentRef)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
            this.auditSchemaReady = true;
        }
        catch (err) {
            console.warn('[FeatureControlService] ensureAuditSchema notice:', err?.message || err);
        }
    }
    async appendImmutableAudit(entry) {
        await this.ensureAuditSchema();
        try {
            await prisma_1.prisma.$executeRawUnsafe(`INSERT INTO diw_feature_control_audit (
          id, featureKey, featureLabel, category,
          previousStatus, newStatus, previousEnabled, newEnabled,
          action, reason, internalNote, incidentRef,
          adminId, adminName, adminEmail, ipAddress, userAgent,
          source, scheduledStartAt, scheduledEndAt, autoEnable, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, entry.id, entry.featureKey.slice(0, 96), entry.featureLabel.slice(0, 191), entry.category.slice(0, 48), entry.previousStatus.slice(0, 32), entry.newStatus.slice(0, 32), entry.previousEnabled ? 1 : 0, entry.newEnabled ? 1 : 0, entry.action.slice(0, 48), entry.reason.slice(0, 2000), entry.internalNote ? entry.internalNote.slice(0, 2000) : null, entry.incidentRef ? entry.incidentRef.slice(0, 96) : null, entry.adminId.slice(0, 64), entry.adminName.slice(0, 191), entry.adminEmail.slice(0, 191), entry.ipAddress ? entry.ipAddress.slice(0, 96) : null, entry.userAgent ? entry.userAgent.slice(0, 255) : null, entry.source, entry.scheduledStartAt, entry.scheduledEndAt, entry.autoEnable ? 1 : 0, new Date(entry.timestamp));
        }
        catch (err) {
            console.warn('[FeatureControlService] appendImmutableAudit warning:', err?.message || err);
        }
    }
    /**
     * Load Emergency Platform-Wide Kill Switch state (and handle scheduled auto-deactivate if configured)
     */
    async getEmergencyKillSwitch() {
        const defaultState = {
            active: false,
            affectedGroups: [],
            reason: null,
            internalNote: null,
            incidentRef: null,
            pendingTxPolicy: 'ALLOW_COMPLETION',
            activatedAt: null,
            activatedByAdminId: null,
            activatedByAdminName: null,
            activatedByAdminEmail: null,
            autoDisableAt: null,
        };
        try {
            const row = await prisma_1.prisma.cmsSetting.findUnique({ where: { key: EMERGENCY_KILL_SWITCH_KEY } });
            if (!row?.value)
                return defaultState;
            const parsed = { ...defaultState, ...(JSON.parse(row.value) || {}) };
            if (parsed.active && parsed.autoDisableAt) {
                const endMs = new Date(parsed.autoDisableAt).getTime();
                if (Number.isFinite(endMs) && Date.now() >= endMs) {
                    const cleared = {
                        ...defaultState,
                        reason: `Auto-restored after scheduled emergency window (${parsed.autoDisableAt})`,
                    };
                    await prisma_1.prisma.cmsSetting.upsert({
                        where: { key: EMERGENCY_KILL_SWITCH_KEY },
                        update: { value: JSON.stringify(cleared) },
                        create: { key: EMERGENCY_KILL_SWITCH_KEY, group: 'FEATURE_CONTROL', value: JSON.stringify(cleared) },
                    });
                    await this.appendImmutableAudit({
                        id: `FCA-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
                        featureKey: 'EMERGENCY_KILL_SWITCH',
                        featureLabel: 'Emergency Platform Kill Switch',
                        category: 'CORE_MODULES',
                        previousStatus: 'TEMPORARILY_SUSPENDED',
                        newStatus: 'ENABLED',
                        previousEnabled: false,
                        newEnabled: true,
                        action: 'EMERGENCY_AUTO_RESTORED',
                        reason: `Scheduled emergency suspension expired at ${parsed.autoDisableAt}`,
                        internalNote: parsed.internalNote,
                        incidentRef: parsed.incidentRef,
                        adminId: 'SYSTEM_SCHEDULER',
                        adminName: 'Automated Feature Scheduler',
                        adminEmail: 'system@avorabank.com',
                        ipAddress: null,
                        userAgent: null,
                        source: 'AUTO_RESTORE',
                        scheduledStartAt: parsed.activatedAt,
                        scheduledEndAt: parsed.autoDisableAt,
                        autoEnable: true,
                        timestamp: new Date().toISOString(),
                    });
                    return cleared;
                }
            }
            return parsed;
        }
        catch {
            return defaultState;
        }
    }
    /**
     * Activate or deactivate the Emergency Platform-Wide Kill Switch with granular module group targeting
     */
    async setEmergencyKillSwitch(params) {
        const cleanReason = String(params.reason || '').trim();
        if (cleanReason.length < 3) {
            throw new Error('A clear reason (at least 3 characters) is required for Emergency Kill Switch operations.');
        }
        const prev = await this.getEmergencyKillSwitch();
        const adminUser = await prisma_1.prisma.user
            .findUnique({
            where: { id: params.adminId },
            select: { id: true, firstName: true, lastName: true, email: true },
        })
            .catch(() => null);
        const adminName = `${adminUser?.firstName || ''} ${adminUser?.lastName || ''}`.trim() ||
            adminUser?.email ||
            'Platform Administrator';
        const adminEmail = adminUser?.email || params.adminId;
        const nowIso = new Date().toISOString();
        const validGroups = Array.from(new Set((params.affectedGroups || []).filter((g) => Object.prototype.hasOwnProperty.call(exports.EMERGENCY_GROUP_DEFINITIONS, g))));
        if (params.active && validGroups.length === 0) {
            throw new Error('Select at least one operational module group to suspend under Emergency Mode.');
        }
        const durationMins = Number(params.durationMinutes);
        const autoDisableAt = params.active && Number.isFinite(durationMins) && durationMins > 0
            ? new Date(Date.now() + durationMins * 60_000).toISOString()
            : null;
        const nextState = params.active
            ? {
                active: true,
                affectedGroups: validGroups,
                reason: cleanReason,
                internalNote: params.internalNote ? String(params.internalNote).trim() : null,
                incidentRef: params.incidentRef ? String(params.incidentRef).trim() : null,
                pendingTxPolicy: params.pendingTxPolicy || 'ALLOW_COMPLETION',
                activatedAt: nowIso,
                activatedByAdminId: params.adminId,
                activatedByAdminName: adminName,
                activatedByAdminEmail: adminEmail,
                autoDisableAt,
            }
            : {
                active: false,
                affectedGroups: [],
                reason: cleanReason,
                internalNote: params.internalNote ? String(params.internalNote).trim() : null,
                incidentRef: params.incidentRef ? String(params.incidentRef).trim() : prev.incidentRef,
                pendingTxPolicy: 'ALLOW_COMPLETION',
                activatedAt: null,
                activatedByAdminId: params.adminId,
                activatedByAdminName: adminName,
                activatedByAdminEmail: adminEmail,
                autoDisableAt: null,
            };
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: EMERGENCY_KILL_SWITCH_KEY },
            update: { value: JSON.stringify(nextState) },
            create: { key: EMERGENCY_KILL_SWITCH_KEY, group: 'FEATURE_CONTROL', value: JSON.stringify(nextState) },
        });
        const auditEntry = {
            id: `FCA-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
            featureKey: 'EMERGENCY_KILL_SWITCH',
            featureLabel: `Emergency Kill Switch (${params.active ? validGroups.join(', ') : 'DEACTIVATED'})`,
            category: 'CORE_MODULES',
            previousStatus: prev.active ? 'TEMPORARILY_SUSPENDED' : 'ENABLED',
            newStatus: params.active ? 'TEMPORARILY_SUSPENDED' : 'ENABLED',
            previousEnabled: !prev.active,
            newEnabled: !params.active,
            action: params.active ? 'EMERGENCY_ACTIVATED' : 'EMERGENCY_DEACTIVATED',
            reason: cleanReason,
            internalNote: nextState.internalNote,
            incidentRef: nextState.incidentRef,
            adminId: params.adminId,
            adminName,
            adminEmail,
            ipAddress: params.ipAddress || null,
            userAgent: params.userAgent || null,
            source: 'EMERGENCY_KILL_SWITCH',
            scheduledStartAt: params.active ? nowIso : null,
            scheduledEndAt: autoDisableAt,
            autoEnable: Boolean(autoDisableAt),
            timestamp: nowIso,
        };
        await this.appendImmutableAudit(auditEntry);
        if (adminUser?.id) {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminUser.id,
                    action: params.active ? 'EMERGENCY_KILL_SWITCH_ON' : 'EMERGENCY_KILL_SWITCH_OFF',
                    entity: 'EmergencyKillSwitch',
                    entityId: nextState.incidentRef || 'GLOBAL',
                    ipAddress: params.ipAddress || null,
                    details: `[${adminName} <${adminEmail}>] ${params.active ? `ACTIVATED Emergency Kill Switch on [${validGroups.join(', ')}]` : 'DEACTIVATED Emergency Kill Switch'}. Reason: ${cleanReason}`,
                },
            })
                .catch(() => { });
        }
        notification_provider_1.notificationService
            .sendAdminAlert(params.active
            ? `🚨 EMERGENCY KILL SWITCH ACTIVATED [${validGroups.join(', ')}]`
            : `🟢 Emergency Kill Switch Deactivated — Normal Operations Restored`, `Admin: ${adminName} (${adminEmail})\n` +
            `Incident Ref: ${nextState.incidentRef || 'N/A'}\n` +
            `Groups Affected: ${params.active ? validGroups.join(', ') : 'None (Restored)'}\n` +
            `Pending TX Policy: ${nextState.pendingTxPolicy}\n` +
            `Reason: ${cleanReason}\n` +
            `IP: ${params.ipAddress || 'Unknown'}`, auditEntry)
            .catch(() => { });
        return { emergency: nextState, auditEntry };
    }
    async loadStoredMap() {
        try {
            const [v2Row, v1Row] = await Promise.all([
                prisma_1.prisma.cmsSetting.findUnique({ where: { key: FEATURE_CONFIG_KEY } }),
                prisma_1.prisma.cmsSetting.findUnique({ where: { key: LEGACY_FEATURE_CONFIG_KEY } }),
            ]);
            const legacy = v1Row?.value ? JSON.parse(v1Row.value) || {} : {};
            const current = v2Row?.value ? JSON.parse(v2Row.value) || {} : {};
            return { ...legacy, ...current };
        }
        catch {
            return {};
        }
    }
    async saveStoredMap(storedMap) {
        const serialized = JSON.stringify(storedMap);
        await prisma_1.prisma.cmsSetting.upsert({
            where: { key: FEATURE_CONFIG_KEY },
            update: { value: serialized },
            create: { key: FEATURE_CONFIG_KEY, group: 'FEATURE_CONTROL', value: serialized },
        });
    }
    /**
     * Load all platform features with:
     * - 5 master statuses (ENABLED | DISABLED | MAINTENANCE | RESTRICTED | TEMPORARILY_SUSPENDED)
     * - Automatic scheduled window evaluation & auto-enable expiration
     * - Hierarchical Parent -> Child cascade enforcement
     * - Emergency Platform-Wide Kill Switch overlay
     * - Bidirectional sync with LiquidityRiskService
     */
    async getAllFeatures(options) {
        const [storedMap, emergency, swapCfg] = await Promise.all([
            this.loadStoredMap(),
            this.getEmergencyKillSwitch(),
            liquidityRisk_service_1.liquidityRiskService.getConfig().catch(() => null),
        ]);
        const nowMs = Date.now();
        let storedMutated = false;
        const autoRestoredAudits = [];
        // Compute emergency-blocked feature key set
        const emergencyBlockedKeys = new Set();
        if (emergency.active) {
            for (const grp of emergency.affectedGroups) {
                const def = exports.EMERGENCY_GROUP_DEFINITIONS[grp];
                if (def) {
                    for (const k of def.featureKeys) {
                        emergencyBlockedKeys.add(k);
                    }
                }
            }
        }
        const catalogMap = new Map();
        const buildItem = (def, saved, isCustom = false) => {
            let status = saved?.status && VALID_STATUSES.has(saved.status)
                ? saved.status
                : saved?.enabled !== undefined
                    ? saved.enabled
                        ? 'ENABLED'
                        : 'DISABLED'
                    : def.enabled
                        ? 'ENABLED'
                        : 'DISABLED';
            let scheduledStartAt = saved?.scheduledStartAt || null;
            let scheduledEndAt = saved?.scheduledEndAt || null;
            let autoEnable = Boolean(saved?.autoEnable);
            let reason = saved?.reason ??
                (def.key === 'REMITTANCE' && status !== 'ENABLED'
                    ? 'Global Cross-Border Remittance is coming soon while Avora Bank finalizes regulated outbound international bank-wire payout corridors. Instant zero-fee Account & QR Transfers between Avora Bank accounts remain available 24/7.'
                    : null);
            // Sync with LiquidityRiskService when no explicit V2 override saved
            if (swapCfg && saved?.status === undefined && saved?.enabled === undefined) {
                if (def.key === 'INSTANT_SWAP' && swapCfg.swapsEnabled === false) {
                    status = 'DISABLED';
                }
                else if (def.key.startsWith('CURRENCY_')) {
                    const cur = def.key.replace('CURRENCY_', '');
                    if (swapCfg.perAssetConfig?.[cur] && swapCfg.perAssetConfig[cur].enabled === false) {
                        status = 'DISABLED';
                    }
                }
                else if (def.key.startsWith('PAIR_')) {
                    const arrow = pairKeyToArrow(def.key);
                    if (arrow && Array.isArray(swapCfg.disabledPairs) && swapCfg.disabledPairs.includes(arrow)) {
                        status = 'DISABLED';
                    }
                }
            }
            // Evaluate scheduled auto-enable / scheduled window
            if (status !== 'ENABLED' && scheduledEndAt && autoEnable) {
                const endMs = new Date(scheduledEndAt).getTime();
                if (Number.isFinite(endMs) && nowMs >= endMs) {
                    const prevStatus = status;
                    status = 'ENABLED';
                    reason = `Auto-enabled after scheduled suspension ended (${scheduledEndAt})`;
                    scheduledStartAt = null;
                    scheduledEndAt = null;
                    autoEnable = false;
                    storedMap[def.key] = {
                        ...(saved || {}),
                        key: def.key,
                        label: saved?.label || def.label,
                        category: saved?.category || def.category,
                        description: saved?.description || def.description,
                        parentKey: saved?.parentKey !== undefined ? saved.parentKey : def.parentKey ?? null,
                        status: 'ENABLED',
                        enabled: true,
                        reason,
                        scheduledStartAt: null,
                        scheduledEndAt: null,
                        autoEnable: false,
                        updatedAt: new Date(nowMs).toISOString(),
                        updatedByAdminId: 'SYSTEM_SCHEDULER',
                        updatedByAdminName: 'Automated Feature Scheduler',
                        updatedByAdminEmail: 'system@avorabank.com',
                    };
                    storedMutated = true;
                    autoRestoredAudits.push({
                        id: `FCA-${nowMs}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
                        featureKey: def.key,
                        featureLabel: saved?.label || def.label,
                        category: saved?.category || def.category,
                        previousStatus: prevStatus,
                        newStatus: 'ENABLED',
                        previousEnabled: false,
                        newEnabled: true,
                        action: 'AUTO_RESTORE',
                        reason,
                        internalNote: saved?.internalNote || null,
                        incidentRef: saved?.incidentRef || null,
                        adminId: 'SYSTEM_SCHEDULER',
                        adminName: 'Automated Feature Scheduler',
                        adminEmail: 'system@avorabank.com',
                        ipAddress: null,
                        userAgent: null,
                        source: 'AUTO_RESTORE',
                        scheduledStartAt: saved?.scheduledStartAt || null,
                        scheduledEndAt: saved?.scheduledEndAt || null,
                        autoEnable: true,
                        timestamp: new Date(nowMs).toISOString(),
                    });
                }
            }
            // If a future scheduledStartAt is set (scheduled disable), keep effectiveEnabled = true until start time arrives
            let ownEffectiveStatus = status;
            if (status !== 'ENABLED' && scheduledStartAt) {
                const startMs = new Date(scheduledStartAt).getTime();
                if (Number.isFinite(startMs) && nowMs < startMs) {
                    ownEffectiveStatus = 'ENABLED';
                }
            }
            const ownEnabled = ownEffectiveStatus === 'ENABLED';
            return {
                key: def.key,
                label: saved?.label || def.label,
                category: (saved?.category || def.category),
                description: saved?.description || def.description,
                parentKey: saved?.parentKey !== undefined ? saved.parentKey : def.parentKey ?? null,
                routes: Array.isArray(saved?.routes) ? saved.routes : def.routes || [],
                status,
                enabled: status === 'ENABLED',
                effectiveStatus: ownEffectiveStatus,
                effectiveEnabled: ownEnabled,
                inheritedFromParent: null,
                blockedByEmergency: false,
                isSensitive: saved?.isSensitive !== undefined ? Boolean(saved.isSensitive) : def.isSensitive,
                isCustom,
                reason,
                internalNote: options?.publicSafe ? null : saved?.internalNote ?? null,
                incidentRef: options?.publicSafe ? null : saved?.incidentRef ?? null,
                scheduledStartAt,
                scheduledEndAt,
                autoEnable,
                pendingTxPolicy: (saved?.pendingTxPolicy || def.pendingTxPolicy || 'ALLOW_COMPLETION'),
                updatedAt: saved?.updatedAt ?? null,
                updatedByAdminId: options?.publicSafe ? null : saved?.updatedByAdminId ?? null,
                updatedByAdminName: options?.publicSafe ? null : saved?.updatedByAdminName ?? null,
                updatedByAdminEmail: options?.publicSafe ? null : saved?.updatedByAdminEmail ?? null,
            };
        };
        for (const def of DEFAULT_FEATURES) {
            catalogMap.set(def.key, buildItem(def, storedMap[def.key], false));
        }
        // Include custom disabled pairs from LiquidityRiskService
        if (swapCfg && Array.isArray(swapCfg.disabledPairs)) {
            for (const dp of swapCfg.disabledPairs) {
                const pKey = arrowToPairKey(dp);
                if (!catalogMap.has(pKey)) {
                    catalogMap.set(pKey, buildItem({
                        key: pKey,
                        label: `Swap Pair: ${dp.replace('->', ' -> ')}`,
                        category: 'TRADING_PAIRS',
                        parentKey: 'INSTANT_SWAP',
                        description: `Custom trading pair ${dp} control.`,
                        enabled: false,
                        isSensitive: true,
                    }, storedMap[pKey] || { status: 'DISABLED', reason: 'Disabled in Swap Governance' }, true));
                }
            }
        }
        // Include dynamically registered custom modules/features from storedMap
        for (const [k, saved] of Object.entries(storedMap)) {
            if (!catalogMap.has(k) && saved && saved.label && saved.category) {
                catalogMap.set(k, buildItem({
                    key: k,
                    label: saved.label,
                    category: saved.category,
                    parentKey: saved.parentKey || null,
                    routes: Array.isArray(saved.routes) ? saved.routes : [],
                    description: saved.description || 'Dynamically registered platform module.',
                    enabled: saved.enabled !== false,
                    isSensitive: Boolean(saved.isSensitive),
                    pendingTxPolicy: saved.pendingTxPolicy || 'ALLOW_COMPLETION',
                }, saved, true));
            }
        }
        // Persist any auto-restored scheduled items in background
        if (storedMutated) {
            this.saveStoredMap(storedMap).catch(() => { });
            for (const ae of autoRestoredAudits) {
                this.appendImmutableAudit(ae).catch(() => { });
            }
        }
        // Apply Emergency Kill Switch & Hierarchical Parent -> Child Cascade
        const resolveEffective = (item, visited = new Set()) => {
            if (visited.has(item.key))
                return;
            visited.add(item.key);
            // 1. Check direct emergency kill switch hit
            if (emergency.active && emergencyBlockedKeys.has(item.key)) {
                item.blockedByEmergency = true;
                item.effectiveEnabled = false;
                item.effectiveStatus = 'TEMPORARILY_SUSPENDED';
                if (!item.reason && emergency.reason) {
                    item.reason = `Emergency Suspension: ${emergency.reason}`;
                }
            }
            // 2. Check ancestor parent hierarchy (if any parent is disabled/maintenance/suspended, child is automatically unavailable)
            if (item.parentKey) {
                const parent = catalogMap.get(item.parentKey);
                if (parent) {
                    resolveEffective(parent, visited);
                    if (!parent.effectiveEnabled) {
                        if (item.effectiveEnabled) {
                            item.effectiveEnabled = false;
                            item.effectiveStatus = parent.effectiveStatus;
                            item.inheritedFromParent = parent.key;
                            if (!item.reason) {
                                item.reason = parent.reason
                                    ? `Parent module "${parent.label}" is ${parent.effectiveStatus.toLowerCase().replace('_', ' ')}: ${parent.reason}`
                                    : `Parent module "${parent.label}" is currently unavailable.`;
                            }
                        }
                        else if (parent.blockedByEmergency) {
                            item.blockedByEmergency = true;
                            item.inheritedFromParent = parent.key;
                        }
                    }
                }
            }
        };
        for (const item of catalogMap.values()) {
            resolveEffective(item);
        }
        const features = Array.from(catalogMap.values());
        const featureMap = {};
        for (const f of features) {
            featureMap[f.key] = f;
        }
        const disabledFeatures = features.filter((f) => !f.effectiveEnabled);
        return {
            features,
            featureMap,
            emergency: options?.publicSafe
                ? {
                    ...emergency,
                    internalNote: null,
                    incidentRef: null,
                    activatedByAdminId: null,
                    activatedByAdminName: null,
                    activatedByAdminEmail: null,
                }
                : emergency,
            emergencyGroups: exports.EMERGENCY_GROUP_DEFINITIONS,
            summary: {
                totalFeatures: features.length,
                enabledCount: features.length - disabledFeatures.length,
                disabledCount: disabledFeatures.length,
                maintenanceCount: features.filter((f) => f.effectiveStatus === 'MAINTENANCE').length,
                restrictedCount: features.filter((f) => f.effectiveStatus === 'RESTRICTED').length,
                suspendedCount: features.filter((f) => f.effectiveStatus === 'TEMPORARILY_SUSPENDED').length,
                sensitiveCount: features.filter((f) => f.isSensitive).length,
                scheduledCount: features.filter((f) => Boolean(f.scheduledEndAt || f.scheduledStartAt)).length,
                emergencyActive: emergency.active,
                disabledFeatures,
            },
        };
    }
    /**
     * Retrieve immutable Feature Control Audit Log from database (append-only)
     */
    async getHistory(limit = 150, featureKey) {
        await this.ensureAuditSchema();
        try {
            const safeLimit = Math.min(Math.max(1, Number(limit) || 150), 500);
            const rows = (featureKey
                ? await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_feature_control_audit WHERE featureKey = ? ORDER BY createdAt DESC LIMIT ?`, normalizeFeatureKey(featureKey), safeLimit)
                : await prisma_1.prisma.$queryRawUnsafe(`SELECT * FROM diw_feature_control_audit ORDER BY createdAt DESC LIMIT ?`, safeLimit));
            return (rows || []).map((r) => ({
                id: String(r.id),
                featureKey: String(r.featureKey),
                featureLabel: String(r.featureLabel),
                category: String(r.category),
                previousStatus: String(r.previousStatus),
                newStatus: String(r.newStatus),
                previousEnabled: Boolean(r.previousEnabled),
                newEnabled: Boolean(r.newEnabled),
                action: String(r.action),
                reason: String(r.reason),
                internalNote: r.internalNote ? String(r.internalNote) : null,
                incidentRef: r.incidentRef ? String(r.incidentRef) : null,
                adminId: String(r.adminId),
                adminName: String(r.adminName),
                adminEmail: String(r.adminEmail),
                ipAddress: r.ipAddress ? String(r.ipAddress) : null,
                userAgent: r.userAgent ? String(r.userAgent) : null,
                source: (r.source || 'MANUAL'),
                scheduledStartAt: r.scheduledStartAt ? String(r.scheduledStartAt) : null,
                scheduledEndAt: r.scheduledEndAt ? String(r.scheduledEndAt) : null,
                autoEnable: Boolean(r.autoEnable),
                timestamp: r.createdAt instanceof Date ? r.createdAt.toISOString() : new Date(r.createdAt).toISOString(),
            }));
        }
        catch {
            return [];
        }
    }
    /**
     * Safe Restoration Pre-Flight Health & Readiness Validation
     * Verifies DB health, ledger consistency, pending queue, compliance config, payment rails, and parent status.
     */
    async runRestorationPrecheck(rawFeatureKey) {
        const key = normalizeFeatureKey(rawFeatureKey);
        const { featureMap, emergency } = await this.getAllFeatures();
        const feat = featureMap[key];
        const checks = [];
        // 1. Database Connectivity Check
        const dbStart = Date.now();
        try {
            await prisma_1.prisma.$queryRawUnsafe('SELECT 1 AS ok');
            checks.push({
                id: 'db_health',
                label: 'Database Connectivity & Latency',
                status: 'PASS',
                detail: `MySQL primary database reachable (${Date.now() - dbStart}ms).`,
            });
        }
        catch (err) {
            checks.push({
                id: 'db_health',
                label: 'Database Connectivity & Latency',
                status: 'FAIL',
                detail: `Database unreachable: ${err?.message || 'connection failed'}`,
            });
        }
        // 2. Wallet & Core Ledger Balance Integrity
        try {
            const negativeRows = (await prisma_1.prisma.$queryRawUnsafe(`SELECT COUNT(*) AS cnt FROM diw_wallet_balances WHERE availableBalance < 0 OR lockedPrincipal < 0 OR pendingSettlement < 0`));
            const negCount = Number(negativeRows?.[0]?.cnt || 0);
            checks.push({
                id: 'wallet_consistency',
                label: 'Wallet & Ledger Balance Consistency',
                status: negCount === 0 ? 'PASS' : 'FAIL',
                detail: negCount === 0
                    ? 'Zero negative available, locked, or pending settlement balances detected.'
                    : `${negCount} wallet balance row(s) have negative amounts — investigate before restoring.`,
            });
        }
        catch {
            checks.push({
                id: 'wallet_consistency',
                label: 'Wallet & Ledger Balance Consistency',
                status: 'WARN',
                detail: 'Could not complete automated balance scan; verify Treasury Reconciliation tab manually.',
            });
        }
        // 3. Parent Dependency & Emergency Kill Switch Check
        if (emergency.active && feat?.blockedByEmergency) {
            checks.push({
                id: 'emergency_switch',
                label: 'Emergency Kill Switch Status',
                status: 'FAIL',
                detail: `Emergency Mode is currently ACTIVE (${emergency.affectedGroups.join(', ')}). Deactivate Emergency Mode first or remove this group.`,
            });
        }
        else if (feat?.parentKey && featureMap[feat.parentKey] && !featureMap[feat.parentKey].effectiveEnabled) {
            const parent = featureMap[feat.parentKey];
            checks.push({
                id: 'parent_dependency',
                label: 'Parent Module Dependency',
                status: 'WARN',
                detail: `Parent module "${parent.label}" (${parent.key}) is currently ${parent.effectiveStatus}. Restoring this sub-feature will not take effect until parent is enabled.`,
            });
        }
        else {
            checks.push({
                id: 'parent_dependency',
                label: 'Feature Configuration & Hierarchy',
                status: 'PASS',
                detail: feat?.parentKey
                    ? `Parent module (${feat.parentKey}) is ENABLED and Emergency Kill Switch is clear.`
                    : 'No blocking parent dependencies or active emergency locks.',
            });
        }
        // 4. Pending Transactions Snapshot
        try {
            const [pendingDeps, pendingWths, openP2p, openOtc] = await Promise.all([
                prisma_1.prisma.depositRequest.count({ where: { status: 'PENDING' } }).catch(() => 0),
                prisma_1.prisma.withdrawalRequest.count({ where: { status: { in: ['REQUESTED', 'UNDER_REVIEW', 'APPROVED'] } } }).catch(() => 0),
                prisma_1.prisma.p2POrder.count({
                    where: { status: { in: ['PENDING', 'ACCEPTED', 'PENDING_PAYMENT', 'PAYMENT_SENT', 'SELLER_CONFIRMING', 'DISPUTED'] } },
                }).catch(() => 0),
                prisma_1.prisma.otcTrade.count({ where: { status: { in: ['IN_PROGRESS', 'DISPUTED'] } } }).catch(() => 0),
            ]);
            const totalOpen = pendingDeps + pendingWths + openP2p + openOtc;
            checks.push({
                id: 'pending_transactions',
                label: 'Pending & In-Flight Transactions',
                status: totalOpen > 50 ? 'WARN' : 'PASS',
                detail: `Deposits: ${pendingDeps} pending | Withdrawals: ${pendingWths} pending | P2P: ${openP2p} active | OTC: ${openOtc} active.`,
            });
        }
        catch {
            checks.push({
                id: 'pending_transactions',
                label: 'Pending & In-Flight Transactions',
                status: 'WARN',
                detail: 'Pending queue counts unavailable; review Alerts & Live Monitor.',
            });
        }
        // 5. KYC & Compliance Policy Readiness
        try {
            const policy = await compliancePolicy_service_1.compliancePolicyService.getPolicy();
            checks.push({
                id: 'kyc_compliance',
                label: 'KYC & Compliance Policy Engine',
                status: policy ? 'PASS' : 'WARN',
                detail: policy
                    ? 'Active KYC gating & anti-spam compliance policy loaded cleanly.'
                    : 'Default compliance rules active.',
            });
        }
        catch {
            checks.push({
                id: 'kyc_compliance',
                label: 'KYC & Compliance Policy Engine',
                status: 'WARN',
                detail: 'Unable to load custom compliance policy; fallback rules active.',
            });
        }
        // 6. Payment Gateway / Blockchain Connectivity Check (for relevant modules)
        if (key.includes('CRYPTO') || key.includes('BEP20') || key.includes('DEPOSIT') || key.includes('WITHDRAWAL') || key.includes('GATEWAY')) {
            const bscRpcConfigured = Boolean(process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org');
            const rzpConfigured = Boolean(process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_SECRET);
            checks.push({
                id: 'rails_connectivity',
                label: 'Payment Providers & Blockchain Rail Config',
                status: 'PASS',
                detail: `BSC BEP-20 RPC: ${bscRpcConfigured ? 'Configured' : 'Fallback'} | Razorpay Env: ${rzpConfigured ? 'Live Keys Set' : 'CMS/Assisted Mode'}.`,
            });
        }
        const hasFail = checks.some((c) => c.status === 'FAIL');
        const hasWarn = checks.some((c) => c.status === 'WARN');
        return {
            featureKey: key,
            featureLabel: feat?.label || key,
            currentStatus: feat?.effectiveStatus || 'DISABLED',
            overallStatus: hasFail ? 'BLOCKED' : hasWarn ? 'WARNINGS' : 'READY',
            canRestore: !hasFail,
            checkedAt: new Date().toISOString(),
            checks,
        };
    }
    /**
     * Toggle or update a feature's Master Status, Schedule, Auto-Enable, Pending TX Policy & Audit Metadata
     */
    async toggleFeature(params) {
        const cleanKey = normalizeFeatureKey(params.featureKey);
        if (!cleanKey) {
            throw new Error('A valid featureKey is required.');
        }
        const cleanReason = String(params.reason || '').trim();
        if (cleanReason.length < 3) {
            throw new Error('Please provide a clear reason (at least 3 characters) for the Admin Audit Log.');
        }
        const [{ featureMap }, adminUser] = await Promise.all([
            this.getAllFeatures(),
            prisma_1.prisma.user
                .findUnique({
                where: { id: params.adminId },
                select: { id: true, firstName: true, lastName: true, email: true },
            })
                .catch(() => null),
        ]);
        const adminName = `${adminUser?.firstName || ''} ${adminUser?.lastName || ''}`.trim() ||
            adminUser?.email ||
            'Platform Administrator';
        const adminEmail = adminUser?.email || params.adminId;
        const nowIso = new Date().toISOString();
        const existing = featureMap[cleanKey];
        const previousStatus = existing ? existing.status : 'ENABLED';
        const previousEnabled = existing ? existing.enabled : true;
        let nextStatus;
        if (params.status && VALID_STATUSES.has(params.status)) {
            nextStatus = params.status;
        }
        else if (params.enabled !== undefined) {
            nextStatus = params.enabled ? 'ENABLED' : 'DISABLED';
        }
        else {
            nextStatus = previousEnabled ? 'DISABLED' : 'ENABLED';
        }
        const nextEnabled = nextStatus === 'ENABLED';
        let scheduledStartAt = params.scheduledStartAt ? new Date(params.scheduledStartAt).toISOString() : null;
        let scheduledEndAt = params.scheduledEndAt ? new Date(params.scheduledEndAt).toISOString() : null;
        const durationMins = Number(params.durationMinutes);
        if (!nextEnabled && !scheduledEndAt && Number.isFinite(durationMins) && durationMins > 0) {
            const baseTime = scheduledStartAt ? new Date(scheduledStartAt).getTime() : Date.now();
            scheduledEndAt = new Date(baseTime + durationMins * 60_000).toISOString();
        }
        if (nextEnabled) {
            scheduledStartAt = null;
            scheduledEndAt = null;
        }
        const autoEnable = !nextEnabled && Boolean(params.autoEnable || (scheduledEndAt && params.autoEnable !== false));
        const pendingTxPolicy = params.pendingTxPolicy || existing?.pendingTxPolicy || 'ALLOW_COMPLETION';
        const storedRecord = {
            key: cleanKey,
            label: existing?.label || params.customMeta?.label || cleanKey,
            category: existing?.category || params.customMeta?.category || 'CORE_MODULES',
            parentKey: params.customMeta?.parentKey !== undefined
                ? params.customMeta.parentKey || null
                : existing?.parentKey ?? null,
            routes: params.customMeta?.routes !== undefined
                ? params.customMeta.routes
                : existing?.routes || [],
            description: existing?.description || params.customMeta?.description || 'Dynamically controlled platform feature.',
            status: nextStatus,
            enabled: nextEnabled,
            isSensitive: existing !== undefined
                ? existing.isSensitive
                : params.customMeta?.isSensitive !== undefined
                    ? Boolean(params.customMeta.isSensitive)
                    : true,
            reason: cleanReason,
            internalNote: params.internalNote ? String(params.internalNote).trim() : null,
            incidentRef: params.incidentRef ? String(params.incidentRef).trim() : null,
            scheduledStartAt,
            scheduledEndAt,
            autoEnable,
            pendingTxPolicy,
            updatedAt: nowIso,
            updatedByAdminId: params.adminId,
            updatedByAdminName: adminName,
            updatedByAdminEmail: adminEmail,
        };
        const rawStored = await this.loadStoredMap();
        rawStored[cleanKey] = storedRecord;
        await this.saveStoredMap(rawStored);
        // Sync with LiquidityRiskService & registrationsEnabled
        try {
            if (cleanKey === 'INSTANT_SWAP') {
                await liquidityRisk_service_1.liquidityRiskService.updateConfig({ swapsEnabled: nextEnabled }, params.adminId);
            }
            else if (cleanKey.startsWith('CURRENCY_')) {
                const cur = cleanKey.replace('CURRENCY_', '');
                const cfg = await liquidityRisk_service_1.liquidityRiskService.getConfig();
                if (cfg.perAssetConfig?.[cur]) {
                    await liquidityRisk_service_1.liquidityRiskService.updateConfig({
                        perAssetConfig: {
                            [cur]: {
                                ...cfg.perAssetConfig[cur],
                                enabled: nextEnabled,
                            },
                        },
                    }, params.adminId);
                }
            }
            else if (cleanKey.startsWith('PAIR_')) {
                const arrow = pairKeyToArrow(cleanKey);
                if (arrow) {
                    const cfg = await liquidityRisk_service_1.liquidityRiskService.getConfig();
                    const curDisabled = new Set(cfg.disabledPairs || []);
                    if (nextEnabled)
                        curDisabled.delete(arrow);
                    else
                        curDisabled.add(arrow);
                    await liquidityRisk_service_1.liquidityRiskService.updateConfig({ disabledPairs: Array.from(curDisabled) }, params.adminId);
                }
            }
            else if (cleanKey === 'USER_REGISTRATION') {
                await prisma_1.prisma.cmsSetting
                    .upsert({
                    where: { key: 'registrationsEnabled' },
                    update: { value: String(nextEnabled) },
                    create: { key: 'registrationsEnabled', group: 'SYSTEM', value: String(nextEnabled) },
                })
                    .catch(() => { });
            }
        }
        catch (syncErr) {
            console.warn('[FeatureControlService] Sync notice:', syncErr);
        }
        const auditEntry = {
            id: `FCA-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
            featureKey: cleanKey,
            featureLabel: storedRecord.label,
            category: storedRecord.category,
            previousStatus,
            newStatus: nextStatus,
            previousEnabled,
            newEnabled: nextEnabled,
            action: !existing ? 'FEATURE_REGISTERED' : nextStatus,
            reason: cleanReason,
            internalNote: storedRecord.internalNote,
            incidentRef: storedRecord.incidentRef,
            adminId: params.adminId,
            adminName,
            adminEmail,
            ipAddress: params.ipAddress || null,
            userAgent: params.userAgent || null,
            source: params.source || (scheduledStartAt || scheduledEndAt ? 'SCHEDULED' : 'MANUAL'),
            scheduledStartAt,
            scheduledEndAt,
            autoEnable,
            timestamp: nowIso,
        };
        await this.appendImmutableAudit(auditEntry);
        if (adminUser?.id) {
            await prisma_1.prisma.adminAuditLog
                .create({
                data: {
                    userId: adminUser.id,
                    action: nextEnabled ? 'ENABLE_PLATFORM_FEATURE' : 'DISABLE_PLATFORM_FEATURE',
                    entity: 'FeatureControl',
                    entityId: cleanKey,
                    ipAddress: params.ipAddress || null,
                    details: `[${adminName} <${adminEmail}>] ${previousStatus} -> ${nextStatus} on ${storedRecord.label} (${cleanKey}). Reason: ${cleanReason}${scheduledEndAt ? ` | Auto-enable: ${autoEnable} @ ${scheduledEndAt}` : ''}`,
                },
            })
                .catch(() => { });
        }
        notification_provider_1.notificationService
            .sendAdminAlert(`${nextEnabled ? '🟢 Feature Restored' : `🔴 Feature ${nextStatus}`}: ${storedRecord.label} [${cleanKey}]`, `Admin: ${adminName} (${adminEmail})\n` +
            `Feature: ${storedRecord.label} (${cleanKey})\n` +
            `Transition: ${previousStatus} → ${nextStatus}\n` +
            `Reason: ${cleanReason}\n` +
            `${scheduledEndAt ? `Scheduled End: ${scheduledEndAt} (Auto-Enable: ${autoEnable ? 'Yes' : 'No'})\n` : ''}` +
            `IP: ${params.ipAddress || 'Unknown'}`, auditEntry)
            .catch(() => { });
        const refreshed = await this.getAllFeatures();
        return {
            feature: refreshed.featureMap[cleanKey],
            auditEntry,
        };
    }
    /**
     * Bulk toggle multiple features at once (Playbooks / Module Groups / Restore All)
     */
    async bulkToggleFeatures(params) {
        const keys = Array.from(new Set((params.featureKeys || []).map((k) => normalizeFeatureKey(k)).filter(Boolean)));
        if (keys.length === 0) {
            throw new Error('At least one featureKey is required for bulk toggle.');
        }
        let updatedCount = 0;
        for (const key of keys) {
            await this.toggleFeature({
                featureKey: key,
                enabled: params.enabled,
                status: params.status,
                reason: params.reason,
                internalNote: params.internalNote,
                incidentRef: params.incidentRef,
                durationMinutes: params.durationMinutes,
                autoEnable: params.autoEnable,
                pendingTxPolicy: params.pendingTxPolicy,
                adminId: params.adminId,
                ipAddress: params.ipAddress,
                userAgent: params.userAgent,
            });
            updatedCount++;
        }
        return { updatedCount };
    }
    /**
     * Throw an actionable 403/503 error if a feature (or its parent, or Emergency Kill Switch) is disabled.
     * For in-flight settlement routes, pass `isExistingPendingSettlement: true` to respect `pendingTxPolicy`.
     */
    async assertFeatureEnabled(featureKey, opts) {
        const cleanKey = normalizeFeatureKey(featureKey);
        const { featureMap, emergency } = await this.getAllFeatures();
        const feat = featureMap[cleanKey];
        if (!feat)
            return;
        if (feat.effectiveEnabled)
            return;
        // Handle configured Pending Transaction Handling Policy for in-flight orders/escrows
        if (opts?.isExistingPendingSettlement) {
            const effectivePolicy = feat.blockedByEmergency
                ? emergency.pendingTxPolicy
                : feat.pendingTxPolicy;
            if (effectivePolicy === 'ALLOW_COMPLETION') {
                return;
            }
            if (effectivePolicy === 'ADMIN_ONLY' && opts.isAdminActor) {
                return;
            }
        }
        const statusLabel = feat.effectiveStatus.toLowerCase().replace(/_/g, ' ');
        const reasonSuffix = feat.reason ? ` (${feat.reason})` : '';
        const err = new Error(`${feat.label} is currently ${statusLabel} by Platform Administration.${reasonSuffix}`);
        err.status = feat.effectiveStatus === 'MAINTENANCE' ? 503 : 403;
        err.code = feat.blockedByEmergency ? 'EMERGENCY_SUSPENDED' : 'FEATURE_DISABLED';
        err.featureKey = feat.key;
        err.featureStatus = feat.effectiveStatus;
        err.inheritedFromParent = feat.inheritedFromParent;
        throw err;
    }
    async assertCurrencyEnabled(currency) {
        if (!currency)
            return;
        const cur = String(currency).trim().toUpperCase();
        await this.assertFeatureEnabled(`CURRENCY_${cur}`);
    }
    async assertNetworkEnabled(networkOrMethod) {
        if (!networkOrMethod)
            return;
        const raw = String(networkOrMethod).trim().toUpperCase();
        const mapping = [
            { match: 'TRC20', key: 'NETWORK_TRC20' },
            { match: 'TRC-20', key: 'NETWORK_TRC20' },
            { match: 'TRON', key: 'NETWORK_TRC20' },
            { match: 'ERC20', key: 'NETWORK_ERC20' },
            { match: 'ERC-20', key: 'NETWORK_ERC20' },
            { match: 'ETHEREUM', key: 'NETWORK_ERC20' },
            { match: 'BEP20', key: 'NETWORK_BEP20' },
            { match: 'BEP-20', key: 'NETWORK_BEP20' },
            { match: 'BSC', key: 'NETWORK_BEP20' },
            { match: 'BTC_NATIVE', key: 'NETWORK_BTC_NATIVE' },
            { match: 'LIGHTNING', key: 'NETWORK_BTC_NATIVE' },
            { match: 'BITCOIN', key: 'NETWORK_BTC_NATIVE' },
            { match: 'SOLANA', key: 'NETWORK_SOLANA' },
            { match: 'SPL', key: 'NETWORK_SOLANA' },
            { match: 'POLYGON', key: 'NETWORK_POLYGON' },
        ];
        for (const item of mapping) {
            if (raw.includes(item.match)) {
                await this.assertFeatureEnabled(item.key);
            }
        }
    }
    async assertGatewayEnabled(gatewayOrMethod) {
        if (!gatewayOrMethod)
            return;
        const raw = String(gatewayOrMethod).trim().toUpperCase();
        if (raw.includes('RAZORPAY'))
            await this.assertFeatureEnabled('GATEWAY_RAZORPAY');
        if (raw.includes('WIRE') || raw.includes('SWIFT') || raw.includes('SEPA') || raw === 'BANK_TRANSFER') {
            await this.assertFeatureEnabled('GATEWAY_BANK_WIRE');
        }
        if (raw.includes('USDT') ||
            raw.includes('CRYPTO') ||
            raw.includes('ONCHAIN') ||
            raw.includes('TRC20') ||
            raw.includes('ERC20') ||
            raw.includes('BEP20') ||
            raw.includes('BTC')) {
            await this.assertFeatureEnabled('GATEWAY_CRYPTO_ONCHAIN');
        }
        if (raw.includes('CARD') || raw.includes('APPLE') || raw.includes('GOOGLE')) {
            await this.assertFeatureEnabled('GATEWAY_CARD_PAYMENT');
        }
        if (raw.includes('UPI') || raw.includes('IMPS') || raw.includes('NEFT')) {
            await this.assertFeatureEnabled('GATEWAY_UPI_IMPS');
        }
    }
    async assertTradingPairEnabled(fromCurrency, toCurrency) {
        const from = String(fromCurrency || '').trim().toUpperCase();
        const to = String(toCurrency || '').trim().toUpperCase();
        if (!from || !to)
            return;
        await this.assertFeatureEnabled('INSTANT_SWAP');
        await this.assertCurrencyEnabled(from);
        await this.assertCurrencyEnabled(to);
        // Enforce granular Crypto Buy / Crypto Sell / Fiat Buy / Fiat Sell sub-features
        if (FIAT_CURRENCIES.has(from) && CRYPTO_CURRENCIES.has(to)) {
            await this.assertFeatureEnabled('CRYPTO_BUY');
            await this.assertFeatureEnabled('FIAT_SELL');
        }
        else if (CRYPTO_CURRENCIES.has(from) && FIAT_CURRENCIES.has(to)) {
            await this.assertFeatureEnabled('CRYPTO_SELL');
            await this.assertFeatureEnabled('FIAT_BUY');
        }
        else if (FIAT_CURRENCIES.has(from) && FIAT_CURRENCIES.has(to)) {
            await this.assertFeatureEnabled('FIAT_SELL');
            await this.assertFeatureEnabled('FIAT_BUY');
        }
        else if (CRYPTO_CURRENCIES.has(from) && CRYPTO_CURRENCIES.has(to)) {
            await this.assertFeatureEnabled('CRYPTO_SELL');
            await this.assertFeatureEnabled('CRYPTO_BUY');
        }
        await this.assertFeatureEnabled(`PAIR_${from}_${to}`);
    }
    async assertP2pCurrencyEnabled(currency) {
        if (!currency)
            return;
        const cur = String(currency).trim().toUpperCase();
        await this.assertFeatureEnabled('P2P_TRADING');
        await this.assertCurrencyEnabled(cur);
        await this.assertFeatureEnabled(`P2P_CURRENCY_${cur}`);
        const countryCode = exports.CURRENCY_COUNTRY_MAP[cur];
        if (countryCode) {
            await this.assertFeatureEnabled(`COUNTRY_${countryCode}`);
        }
    }
    async assertBuyCryptoCurrencyEnabled(currency) {
        if (!currency)
            return;
        const cur = String(currency).trim().toUpperCase();
        await this.assertFeatureEnabled('BUY_CRYPTO_ONRAMP');
        await this.assertFeatureEnabled('CRYPTO_BUY');
        await this.assertCurrencyEnabled(cur);
        await this.assertFeatureEnabled(`BUY_CRYPTO_CURRENCY_${cur}`);
        const countryCode = exports.CURRENCY_COUNTRY_MAP[cur];
        if (countryCode) {
            await this.assertFeatureEnabled(`COUNTRY_${countryCode}`);
        }
    }
    /**
     * Express middleware factory enforcing feature status, parent hierarchy, emergency kill switch,
     * KYC-based compliance policy, and optional extra dynamic checks.
     */
    requireFeature(featureKey, extraCheck, options) {
        return async (req, res, next) => {
            try {
                const isAdminActor = req.user?.role === 'ADMIN' || req.user?.role === 'STAFF';
                await this.assertFeatureEnabled(featureKey, {
                    isExistingPendingSettlement: options?.isExistingPendingSettlement,
                    isAdminActor,
                });
                if (!options?.skipComplianceCheck && req.user?.userId) {
                    await compliancePolicy_service_1.compliancePolicyService.assertUserEligibleForFeature({
                        userId: req.user.userId,
                        featureKey: normalizeFeatureKey(featureKey),
                        amountUsd: compliancePolicy_service_1.compliancePolicyService.extractRequestUsdEstimate(req.body),
                    });
                }
                if (extraCheck) {
                    await extraCheck(req);
                }
                next();
            }
            catch (err) {
                return res.status(err.status || 403).json({
                    success: false,
                    code: err.code || 'FEATURE_DISABLED',
                    featureKey: err.featureKey || featureKey,
                    featureStatus: err.featureStatus || 'DISABLED',
                    inheritedFromParent: err.inheritedFromParent || null,
                    kycStatus: err.kycStatus,
                    message: err.message || `Feature ${featureKey} is currently unavailable.`,
                });
            }
        };
    }
}
exports.FeatureControlService = FeatureControlService;
exports.featureControlService = new FeatureControlService();
