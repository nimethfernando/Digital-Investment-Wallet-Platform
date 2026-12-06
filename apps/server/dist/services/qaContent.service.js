"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.qaContentService = exports.QaContentService = exports.VERIFIED_KNOWLEDGE_TOPICS = void 0;
const prisma_1 = require("../lib/prisma");
const cms_service_1 = require("./cms.service");
const autoContent_service_1 = require("./autoContent.service");
const SENSITIVE_QUESTION_REGEX = /\b(safe|safety|secure|security|hack|hacked|protect|protection|insur(?:ed|ance)|fdic|fscs|licen[cs]e|regulated|regulation|regulatory|legal|legit|scam|trust|guarantee(?:d)?|risk[-\s]?free|principal[-\s]?protected|custod(?:y|ial)|funds?\s+managed|compliance|aml|kyc|audit|government|central\s+bank|cover(?:ed|age)|fraud)\b/i;
const PROHIBITED_CLAIM_REPLACEMENTS = [
    {
        regex: /\b(?:fdic|fscs|sipc|cdic)[\s-]*insured\b/gi,
        label: 'Fabricated statutory deposit insurance claim',
        replacement: 'governed by internal double-entry ledger controls (not covered by government deposit insurance)',
    },
    {
        regex: /\b(?:100%\s*)?risk[\s-]*free\b/gi,
        label: 'Unsupported risk-free claim',
        replacement: 'subject to disclosed platform and market risks',
    },
    {
        regex: /\bguaranteed\s+(?:returns?|profits?|yields?|income|payouts?)\b/gi,
        label: 'Unsupported guaranteed return claim',
        replacement: 'target (non-guaranteed) returns subject to operational and market conditions',
    },
    {
        regex: /\bprincipal[\s-]*protected\s+scheme\b/gi,
        label: 'Unsupported principal-protected claim',
        replacement: 'structured lock-in product subject to disclosed risk terms',
    },
    {
        regex: /\bgovernment[\s-]*backed\s+guarantee\b/gi,
        label: 'Unsupported government guarantee claim',
        replacement: 'platform technical and compliance controls',
    },
    {
        regex: /\bcentral\s+bank\s+insured\b/gi,
        label: 'Unsupported central bank insurance claim',
        replacement: 'operated under internal AML/CFT and VASP compliance workflows',
    },
    {
        regex: /\b(?:100%\s+safe|completely\s+unhackable|zero\s+risk|cannot\s+lose\s+money|never\s+lose\s+money)\b/gi,
        label: 'Overstated safety or zero-risk guarantee',
        replacement: 'protected by layered technical safeguards while still carrying inherent digital-finance risks',
    },
];
const SENSITIVE_DISCLOSURE_TEXT = 'Compliance & Risk Notice: Avora Bank enforces append-only double-entry accounting, row-level database locking, KYC/AML screening, optional TOTP 2FA, and strict in-platform escrow rules. However, Avora Bank does not offer guaranteed returns, risk-free products, or government deposit insurance. Digital assets, FX spreads, and startup investments carry risk of loss, and all P2P/OTC deals must stay strictly inside official platform escrow.';
exports.VERIFIED_KNOWLEDGE_TOPICS = [
    {
        id: 'security_safety',
        label: 'Security, Safety & Fund Protection',
        category: 'Ledger Security',
        coverImage: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?auto=format&fit=crop&w=1200&q=80',
        description: 'Technical security architecture, double-entry accounting invariants, KYC/AML compliance, escrow safeguards, and transparent risk disclosures.',
        sensitive: true,
        keywords: [
            'safe',
            'safety',
            'secure',
            'security',
            'protect',
            'protection',
            'funds',
            'custody',
            'ledger',
            '2fa',
            'kyc',
            'aml',
            'scam',
            'legit',
            'regulated',
            'regulatory',
            'compliance',
            'audit',
        ],
        sources: [
            { title: 'Ledger & Custodial Security Architecture', path: '/security' },
            { title: 'Comprehensive Risk Disclosure Policy', path: '/legal/risk' },
            { title: 'AML & CFT Compliance Policy', path: '/legal/aml' },
            { title: 'Platform Terms of Service', path: '/legal/terms' },
        ],
        starterQuestions: [
            'Is Avora Bank safe to use?',
            'How does Avora Bank protect user transactions?',
            'How are customer funds and transactions managed?',
            'What security features protect my Avora Bank account?',
            'What is Avora Bank’s KYC, AML, and regulatory compliance approach?',
        ],
        relatedTopicIds: ['wallets_transactions', 'p2p_marketplace', 'getting_started_about'],
        verifiedFacts: () => [
            'Every balance movement runs on an immutable, append-only double-entry ledger enforcing Σ Debits − Σ Credits = 0; corrections are logged only through auditable reversing journal entries.',
            'All wallet modifications execute inside serializable database transactions with row-level locking to prevent double-spend and race conditions.',
            'Account access is hardened with Argon2/Bcrypt password hashing, optional TOTP two-factor authentication (2FA), API rate limiting, brute-force lockout protection, and strict role-based access control (RBAC).',
            'Avora Bank operates from Georgia and maintains KYC/CDD identity checks and AML/CFT monitoring aligned with international FATF guidelines (transactions exceeding 3,000 GEL / USD 1,000 crypto-fiat thresholds trigger automated compliance review flags).',
            'All P2P and OTC deals must occur exclusively inside Avora Bank escrow rooms; off-platform trading is prohibited and carries zero platform recovery liability.',
            'Avora Bank explicitly discloses in its Risk Policy that it does NOT offer guaranteed returns, risk-free schemes, or principal-protected guarantees.',
        ],
        shortSummary: () => 'Avora Bank protects user balances and transactions through an immutable append-only double-entry ledger (Σ Debits − Σ Credits = 0), serializable row-level database locking, Argon2/Bcrypt credential security, optional TOTP 2FA, mandatory KYC/AML screening, and escrow-protected P2P and OTC workflows. At the same time, Avora Bank transparently discloses that digital assets and investment products carry risk and are not covered by guaranteed-return or risk-free claims.',
        detailedSections: () => [
            {
                heading: 'Immutable Double-Entry Accounting & Concurrency Safety',
                body: 'Every deposit, internal transfer, escrow lock, package credit, and settlement generates balanced debit and credit journal entries in an append-only ledger. Because modifications execute inside serializable database transactions with row-level locking, the platform prevents race conditions and double-spend collisions even under heavy withdrawal or trading load.',
            },
            {
                heading: 'Account Authentication, RBAC & KYC/AML Screening',
                body: 'User credentials are protected with industry-standard Argon2/Bcrypt hashing, brute-force lockouts, API rate limiting, and optional TOTP two-factor authentication (2FA). Operating from Georgia, Avora Bank requires identity verification (government photo ID and address checks) prior to high-volume exchange orders or external settlements, and flags crypto-fiat exchanges above 3,000 GEL / USD 1,000 for compliance review under FATF-aligned AML/CFT rules.',
            },
            {
                heading: 'Escrow Protection & Transparent Risk Boundaries',
                body: 'Peer-to-peer (P2P) trades and OTC desk settlements use in-platform escrow holds until payment verification completes. Users must never move negotiations or payments outside the Avora Bank system—off-platform deals violate platform rules, result in permanent account suspension, and carry zero recovery liability. Additionally, Avora Bank clearly states in its Risk Disclosure Policy that no product offers guaranteed returns or risk-free protection.',
            },
        ],
    },
    {
        id: 'p2p_marketplace',
        label: 'P2P Escrow Marketplace',
        category: 'OTC & P2P Liquidity',
        coverImage: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=1200&q=80',
        description: 'How peer-to-peer crypto-to-fiat trading works with automated seller escrow, corridor governance, merchant online controls, and dispute resolution.',
        sensitive: false,
        keywords: [
            'p2p',
            'peer to peer',
            'marketplace',
            'merchant',
            'offer',
            'escrow',
            'upi',
            'dispute',
            'offline',
            'corridor',
        ],
        sources: [
            { title: 'Platform Terms of Service (Section 5: P2P/OTC Escrow Rules)', path: '/legal/terms' },
            { title: 'Comprehensive Risk Disclosure Policy (Section 6)', path: '/legal/risk' },
        ],
        starterQuestions: [
            'How does the P2P marketplace work?',
            'How does Avora Bank escrow protect buyers and sellers in P2P trades?',
            'Which countries and currencies are available for P2P trading?',
            'What happens if there is a dispute during a P2P order?',
        ],
        relatedTopicIds: ['otc_desks', 'security_safety', 'fees_fx_rates'],
        verifiedFacts: () => [
            'When a P2P order is initiated, the seller’s crypto amount (such as USDT) is immediately locked inside Avora Bank escrow before the buyer sends fiat payment.',
            'Buyers and sellers communicate inside the recorded in-platform trade room, upload verified payment proof, and release escrowed crypto only after confirming receipt of funds.',
            'P2P trading availability is strictly governed by admin-enabled country corridors (such as India / INR) and requires verified KYC and P2P onboarding approval.',
            'Merchants independently manage their P2P Online/Offline availability; offline non-institutional merchants cannot receive new P2P orders until they go back online.',
            'If a disagreement occurs, either party can escalate the order to Admin Compliance dispute resolution using the recorded chat and payment proof.',
            'Conducting P2P deals outside Avora Bank escrow is strictly prohibited and results in permanent suspension with zero platform liability.',
        ],
        shortSummary: () => 'The Avora Bank P2P Marketplace lets verified users buy and sell crypto (such as USDT) directly with local payment rails inside an escrow-protected workflow. Seller crypto is locked in platform escrow before fiat is transferred, trade communication stays inside the recorded order room, availability is governed by active country corridors, and Admin Compliance can adjudicate disputes if needed.',
        detailedSections: () => [
            {
                heading: 'Step-by-Step P2P Escrow Lifecycle',
                body: 'First, a verified buyer or seller chooses an active online offer in an enabled country corridor (such as India / INR). As soon as the order is created, Avora Bank locks the seller’s cryptocurrency in internal escrow so the assets cannot be withdrawn or double-spent. The buyer then transfers fiat via the agreed payment rail and marks payment complete with proof. Once the seller confirms receipt of funds, the escrowed crypto releases straight into the buyer’s available wallet balance.',
            },
            {
                heading: 'Merchant Verification, Corridor Governance & Availability',
                body: 'Participants must satisfy KYC and P2P onboarding eligibility before placing orders. Non-institutional merchants control their P2P Online/Offline status independently from any physical OTC counter, ensuring users only initiate trades with active merchants.',
            },
            {
                heading: 'Dispute Resolution & Anti-Bypass Protection',
                body: 'If payment confirmation is contested, the order can be placed into Dispute status so Avora Bank Compliance can review the immutable order timeline, chat logs, and proof receipts before releasing or refunding escrow. All quotes, chats, and settlements must remain strictly inside the Avora Bank system.',
            },
        ],
    },
    {
        id: 'otc_desks',
        label: 'OTC Liquidity Desks & Escrow',
        category: 'OTC & P2P Liquidity',
        coverImage: 'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=1200&q=80',
        description: 'Physical and digital regional OTC desks, operator security deposits, locked quotes, location gating, and counter open/closed governance.',
        sensitive: false,
        keywords: [
            'otc',
            'desk',
            'counter',
            'cash',
            'physical',
            'quote',
            'operator',
            'deposit',
            'liquidity',
            'commission',
        ],
        sources: [
            { title: 'Platform Terms of Service', path: '/legal/terms' },
            { title: 'Comprehensive Risk Disclosure Policy (Section 6)', path: '/legal/risk' },
        ],
        starterQuestions: [
            'How do Avora Bank OTC Liquidity Desks work?',
            'Why do OTC Desk operators maintain a security deposit with Avora Bank?',
            'When is an OTC desk’s exact office address and Google Maps pin revealed?',
            'What is the difference between P2P Marketplace and OTC Liquidity Desks?',
        ],
        relatedTopicIds: ['p2p_marketplace', 'security_safety', 'fees_fx_rates'],
        verifiedFacts: () => [
            'OTC Liquidity Desks allow customers to settle larger or in-person USDT-to-fiat exchanges through verified regional operators using physical cash, bank transfers, or local rails.',
            'Approved OTC operators lock a custody security deposit (typically $1,000 USD) held by Avora Bank to support accountability and desk governance.',
            'To protect privacy and prevent off-platform circumvention, a desk’s exact street address, landmark, and Google Maps pin unlock only after an OTC order is formally confirmed inside escrow.',
            'OTC Counter Open/Closed status is managed independently of P2P online status; closed counters cannot accept new quotes or walk-in counter orders.',
            'Every OTC trade locks USDT in escrow (tracked under In Settlement until completed), records transparent broker and platform commission splits, and can be reviewed or resolved by Admin Compliance if disputed.',
        ],
        shortSummary: () => 'Avora Bank OTC Liquidity Desks connect verified users with approved regional operators for cash, bank, or local-rail USDT settlements backed by in-platform escrow and an operator security deposit held in Avora custody. Exact counter addresses unlock only after order confirmation, and counters independently toggle Open or Closed.',
        detailedSections: () => [
            {
                heading: 'How OTC Escrow & Custody Deposits Work',
                body: 'Unlike standard peer-to-peer ads, OTC Desks are operated by vetted regional liquidity providers who maintain a security deposit in Avora custody. When a customer requests and confirms an OTC quote, the USDT leg is reserved inside Avora escrow (shown transparently under In Settlement) until fiat settlement is verified and released.',
            },
            {
                heading: 'Location Gating & Anti-Bypass Controls',
                body: 'Pre-trade inquiries allow users to check currency availability or counter hours inside monitored chat, where sharing external wallet addresses or off-platform contact details is blocked. Exact office address, landmark, and Google Maps coordinates unlock only after an OTC escrow order is confirmed.',
            },
            {
                heading: 'Independent Counter Controls & Commission Transparency',
                body: 'Operators open and close their physical OTC counter independently of P2P marketplace availability. Closed counters automatically block new trade quotes until reopened, while active trades display upfront exchange rates and broker/platform commission splits.',
            },
        ],
    },
    {
        id: 'wallets_transactions',
        label: 'Wallets, Deposits & Withdrawals',
        category: 'Treasury & Yield',
        coverImage: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80',
        description: 'Multi-currency balances, Available vs Locked vs In Settlement status, instant QR transfers, deposits, and withdrawal processing.',
        sensitive: true,
        keywords: [
            'wallet',
            'balance',
            'deposit',
            'withdraw',
            'withdrawal',
            'settlement',
            'in settlement',
            'locked',
            'qr',
            'transfer',
            'transaction',
            'bep20',
            'bep-20',
            'upi',
        ],
        sources: [
            { title: 'How It Works — Investor Lifecycle', path: '/how-it-works' },
            { title: 'Platform Terms of Service', path: '/legal/terms' },
            { title: 'Comprehensive Risk Disclosure Policy (Section 5)', path: '/legal/risk' },
        ],
        starterQuestions: [
            'How do Avora Bank multi-currency wallets work?',
            'What is the difference between Available, Locked, and In Settlement balances?',
            'How are deposits and withdrawals verified and processed?',
            'How do instant account-to-account and QR transfers work?',
        ],
        relatedTopicIds: ['fees_fx_rates', 'security_safety', 'global_transfers'],
        verifiedFacts: (vars) => [
            'Verified accounts support multi-currency balances across major fiat currencies (USD, EUR, GBP, INR, GEL, AED and more) and digital assets (USDT, USDC, BTC, ETH) in one unified ledger.',
            'Your portfolio transparently separates Liquid Available funds (ready to spend or transfer), Locked Principal & Escrow (fixed deposits, P2P locks, or collateral), and In Settlement funds (active OTC escrow trades, pending withdrawals, or in-flight remittances).',
            'Internal account-to-account and QR transfers between Avora accounts settle instantly at zero internal fee, subject to configured daily velocity safeguards.',
            'Crypto deposits (BEP-20) are credited after on-chain confirmation, while UPI and bank wire deposits require submitted payment proof / UTR and explicit Admin verification before balance credit.',
            `Withdrawal requests undergo compliance and anti-fraud review before banking or blockchain disbursement (configured withdrawal processing window: ${vars.withdrawal_processing_days || '15'} days, window day ${vars.withdrawal_window_day || '1'}).`,
        ],
        shortSummary: () => 'Avora Bank provides a unified multi-currency wallet holding fiat and digital assets on an immutable double-entry ledger. Balances are clearly separated into Available, Locked/Escrow, and In Settlement buckets so users always know where funds sit, while deposits require blockchain or Admin UTR verification and withdrawals pass compliance review prior to payout.',
        detailedSections: (vars) => [
            {
                heading: 'Understanding Available, Locked & In Settlement Balances',
                body: 'In your Portfolio Breakdown, Liquid Available shows unencumbered funds ready to trade, transfer, or invest. Locked & Escrow represents capital committed to Fixed Deposit packages, P2P escrow, or operator security deposits. In Settlement tracks funds currently in flight—such as active OTC escrow trades, queued withdrawal requests, or processing cross-border wires—with each reference code itemized transparently.',
            },
            {
                heading: 'Verified Deposit & Withdrawal Controls',
                body: `BEP-20 crypto deposits are verified against blockchain confirmations, while UPI and bank wire deposits require proof of payment and UTR verification by Administration before funds are credited—submitting a receipt never auto-credits balances without review. Withdrawals follow the configured schedule (window day ${vars.withdrawal_window_day || '1'}, standard review up to ${vars.withdrawal_processing_days || '15'} days) and pass anti-fraud screening before external disbursement.`,
            },
            {
                heading: 'Instant Internal QR & Account Transfers',
                body: 'Verified users can send funds to another Avora Bank account number or scan an Avora QR code for instant zero-fee internal settlement protected by daily velocity limits.',
            },
        ],
    },
    {
        id: 'fees_fx_rates',
        label: 'Fees, Pricing & Live FX Rates',
        category: 'Macro & FX',
        coverImage: 'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=1200&q=80',
        description: 'Transparent breakdown of deposit fees, withdrawal fees, remittance margins, FD deductions, and live auto-synced FX rates.',
        sensitive: false,
        keywords: [
            'fee',
            'fees',
            'cost',
            'charge',
            'fx',
            'rate',
            'exchange rate',
            'spread',
            'commission',
            'bank wire',
            'razorpay',
            'card',
        ],
        sources: [
            { title: 'Platform Terms of Service (Sections 4 & 5)', path: '/legal/terms' },
            { title: 'Comprehensive Risk Disclosure Policy (Section 5)', path: '/legal/risk' },
        ],
        starterQuestions: [
            'What fees does Avora Bank charge for deposits, withdrawals, and transfers?',
            'How does Avora Bank calculate live FX and crypto exchange rates?',
            'Are there fees on BEP-20 deposits vs BEP-20 withdrawals?',
            'What deductions apply to Fixed Deposit maturity or early redemption?',
        ],
        relatedTopicIds: ['wallets_transactions', 'global_transfers', 'investments_packages'],
        verifiedFacts: (vars) => [
            'Both BEP-20 (BNB Smart Chain) crypto deposits and Indian UPI deposits carry a 0% Avora deposit service fee (verified on-chain or via Admin UTR review).',
            'BEP-20 (BNB Smart Chain) withdrawals carry a mandatory 2% withdrawal fee deducted automatically from the requested amount prior to disbursement (e.g., $1,000 requested → $20 fee → $980 net).',
            'Bank Wire and Card (Razorpay) deposit/buy-crypto processing fees are configured transparently by Administration and shown in full before checkout confirmation.',
            'Global FX rates auto-sync with live market feeds alongside disclosed corridor rate adjustments and platform Zero-Loss pricing protection.',
            `Fixed Deposit packages disclose product-specific maturity deductions (default ${vars.maturity_deduction_pct || '2%'}) and admin-approved early redemption penalties (${vars.early_exit_penalty_pct || '5%'}) upfront prior to commitment.`,
        ],
        shortSummary: () => 'Avora Bank displays all applicable fees and FX adjustments before any transaction is confirmed: BEP-20 and UPI deposits carry a 0% Avora deposit fee, BEP-20 withdrawals carry a 2% fee, Bank Wire/Card rails show admin-configured processing fees upfront, and FX rates sync continuously against live market benchmarks with transparent spreads.',
        detailedSections: (vars) => [
            {
                heading: 'Deposit & Withdrawal Fee Schedule',
                body: 'BEP-20 crypto deposits and UPI deposits are processed at 0% Avora service fee once confirmed on-chain or verified by Admin. Bank Wire and card (Razorpay) funding rails apply admin-configured processing fees shown clearly before submission. All external BEP-20 withdrawals apply a mandatory 2% withdrawal fee deducted automatically from the payout amount.',
            },
            {
                heading: 'Live Auto-Synced FX & Spot Pricing',
                body: 'Exchange quotes across USD, EUR, GBP, INR, GEL, AED, and digital assets automatically refresh against live market rate feeds with transparent percentage spreads so users see the exact reference rate, rate adjustment, fee, and net recipient amount before confirming.',
            },
            {
                heading: 'Investment Product Fee Disclosures',
                body: `Fixed Deposit packages disclose their contractual maturity deduction (default ${vars.maturity_deduction_pct || '2%'}) and admin-reviewed early redemption deduction (${vars.early_exit_penalty_pct || '5%'}) prior to subscription. Startup venture commitments likewise disclose allocation fees and profit-share rules (applied only to net realized profits above principal).`,
            },
        ],
    },
    {
        id: 'global_transfers',
        label: 'Global Money Transfers & Remittance',
        category: 'Global Remittance',
        coverImage: 'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=1200&q=80',
        description: 'Cross-border bank transfer corridors, upfront quote breakdowns, compliance screening, and shipment-style tracking timelines.',
        sensitive: false,
        keywords: [
            'remittance',
            'global transfer',
            'send money',
            'international',
            'corridor',
            'swift',
            'sepa',
            'bank transfer',
            'cross-border',
        ],
        sources: [
            { title: 'About Avora Bank', path: '/about' },
            { title: 'Platform Terms of Service', path: '/legal/terms' },
        ],
        starterQuestions: [
            'How do Avora Bank Global Money Transfers work?',
            'How long does an international transfer take and how can I track it?',
            'Which currencies and countries are supported for global transfers?',
        ],
        relatedTopicIds: ['fees_fx_rates', 'wallets_transactions', 'security_safety'],
        verifiedFacts: () => [
            'Avora Bank supports international bank transfer corridors across Europe, Asia, the Middle East, and North America from your multi-currency wallet.',
            'Before confirming a transfer, the quote summary transparently displays transfer principal, reference FX rate, exchange rate adjustment, effective client rate, transfer fee, total paid, and exact local currency amount the recipient receives.',
            'Every transfer receives a unique tracking code (GMT-...) with step-by-step milestone visibility from Submission and Compliance Screening through Processing and Completion.',
        ],
        shortSummary: () => 'Avora Bank Global Money Transfers let verified users send cross-border payouts directly from their wallet balance with a transparent upfront quote showing reference FX rate, adjustment margin, transfer fee, and exact recipient payout—tracked end-to-end with a unique transfer code.',
        detailedSections: () => [
            {
                heading: 'Upfront Quote Transparency',
                body: 'Before submitting any international wire, users choose their destination country and corridor to review the full breakdown: principal amount, live reference FX rate, disclosed rate adjustment, transfer fee, total amount debited, and exact local currency credited to the recipient bank.',
            },
            {
                heading: 'Compliance Screening & End-to-End Tracking',
                body: 'Each transfer generates a unique GMT tracking code and progresses through structured verification milestones—Submitted, Compliance Screened, Processing, and Completed—so senders always know the live settlement status.',
            },
        ],
    },
    {
        id: 'investments_packages',
        label: 'Fixed Deposits & Startup Investments',
        category: 'Venture Equity',
        coverImage: 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=1200&q=80',
        description: 'Structured Fixed Deposit packages, startup venture allocations, transparent progress/P&L reporting, and mandatory risk disclosures.',
        sensitive: true,
        keywords: [
            'invest',
            'investment',
            'startup',
            'venture',
            'equity',
            'safe',
            'package',
            'fd',
            'fixed deposit',
            'yield',
            'return',
            'profit',
            'loss',
            'valuation',
            'investor',
        ],
        sources: [
            { title: 'Comprehensive Risk Disclosure Policy (Sections 2, 3 & 4)', path: '/legal/risk' },
            { title: 'How It Works — Investor Lifecycle', path: '/how-it-works' },
            { title: 'Platform Terms of Service (Section 4)', path: '/legal/terms' },
        ],
        starterQuestions: [
            'How do Fixed Deposit (FD) investment packages work on Avora Bank?',
            'How does Avora Bank Startup & Venture Investing work?',
            'Are investment returns on Avora Bank guaranteed?',
            'How are realized profit/loss and unrealized startup valuations tracked?',
        ],
        relatedTopicIds: ['security_safety', 'fees_fx_rates', 'getting_started_about'],
        verifiedFacts: (vars) => [
            `Fixed Deposit packages are selectable within configured limits (${vars.package_min || '$1,000'} to ${vars.package_max || '$10,000'}) with an independent lock-in period (default ${vars.lock_in_months || '6'} months) and proposed monthly target distribution (${vars.monthly_return || '1.0%'}).`,
            'Returns are explicitly proposed targets—NOT guaranteed or risk-free—and remain subject to market, counterparty, and operational terms per the Risk Disclosure Policy.',
            `At standard FD maturity, the disclosed maturity deduction applies (default ${vars.maturity_deduction_pct || '2%'}); early FD redemption is never automatic and requires explicit Admin approval with a mandatory ${vars.early_exit_penalty_pct || '5%'} principal deduction.`,
            'Startup & Venture investments involve early-stage private businesses carrying risk of illiquidity, dilution, and partial or total capital loss; investors receive a dedicated Investor Dashboard showing their own holdings, progress updates, milestones, and downloadable CSV/PDF statements.',
            'Avora Bank strictly distinguishes between a startup’s operating P/L, unrealized valuation changes, and an investor’s realized profit or loss—a startup operating loss is never automatically treated as a realized investor loss.',
        ],
        shortSummary: () => 'Avora Bank offers structured Fixed Deposit (FD) packages and early-stage Startup Venture allocations, each governed by transparent lock-in rules, upfront fee disclosures, and double-entry tracking. In accordance with our Risk Disclosure Policy, returns are target benchmarks rather than guarantees, and startup operating P/L is always separated from unrealized valuation changes and realized investor returns.',
        detailedSections: (vars) => [
            {
                heading: 'Fixed-Term Investment Packages (FDs)',
                body: `Verified users can subscribe to FD packages (typically ${vars.package_min || '$1,000'} to ${vars.package_max || '$10,000'}) bound to an independent lock-in period (default ${vars.lock_in_months || '6'} months). Target monthly payouts (${vars.monthly_return || '1.0%'} proposed benchmark) credit to the investor’s internal wallet on the scheduled payout day. Standard maturity applies the product-specific deduction (default ${vars.maturity_deduction_pct || '2%'}), while early redemption requires explicit Admin review and carries a ${vars.early_exit_penalty_pct || '5%'} principal penalty.`,
            },
            {
                heading: 'Startup Venture Allocations & Investor Reporting',
                body: 'Investors can allocate capital into vetted startup opportunities using disclosed instruments such as SAFE agreements, Equity, or Convertible Notes. Each investor gets an isolated Investor Dashboard displaying only their own commitments, published progress updates, achieved and upcoming milestones, financial performance reports, and downloadable CSV/PDF statements.',
            },
            {
                heading: 'Realized vs Unrealized P/L & Risk Transparency',
                body: 'Avora Bank never labels investments as risk-free or guaranteed. Startup holdings carry illiquidity and capital-loss risk. In our investor reporting engine, startup operating profit or loss is strictly distinguished from unrealized valuation changes and actual realized investment payouts.',
            },
        ],
    },
    {
        id: 'avora_token',
        label: 'Avora Token ($AVR)',
        category: 'Tokenomics',
        coverImage: 'https://images.unsplash.com/photo-1621761191319-c6fb62004040?auto=format&fit=crop&w=1200&q=80',
        description: 'Overview of the $AVR ecosystem token, early-access purchase tracking, lock-in policy, and risk transparency.',
        sensitive: true,
        keywords: ['token', 'avr', '$avr', 'avora token', 'tokenomics', 'early access', 'allocation', 'redemption'],
        sources: [
            { title: 'Comprehensive Risk Disclosure Policy (Section 1)', path: '/legal/risk' },
            { title: 'Platform Terms of Service', path: '/legal/terms' },
        ],
        starterQuestions: [
            'What is the Avora Token ($AVR) and how can users track their purchases?',
            'How do $AVR token lock-in and redemption policies work?',
        ],
        relatedTopicIds: ['investments_packages', 'wallets_transactions', 'security_safety'],
        verifiedFacts: () => [
            'The Avora Ecosystem Native Token ($AVR) supports early-access ecosystem participation managed through transparent platform token policy rules.',
            'Verified buyers can view their complete itemized $AVR purchase and redemption history, average entry price, lock-in countdown, and current policy reference value directly inside the Avora Token page and Client Dashboard.',
            'Like all digital tokens, $AVR carries volatility and market-liquidity risk, and no token price appreciation or return is guaranteed.',
        ],
        shortSummary: () => 'The Avora Token ($AVR) is Avora Bank’s ecosystem token with transparent early-access tracking, disclosed lock-in schedules, and an itemized purchase/redemption ledger in the user dashboard. As a digital token, $AVR is subject to market and liquidity risks with no guaranteed appreciation.',
        detailedSections: () => [
            {
                heading: 'Transparent $AVR Purchase & Holding Ledger',
                body: 'Every paid $AVR allocation and redemption is recorded on the user’s account with exact token quantity, USD paid, reference policy price, lock-in status, and downloadable history inside both the /token portal and /dashboard.',
            },
            {
                heading: 'Lock-In Policy & Digital Asset Risk Disclosure',
                body: 'Token lock-in windows and redemption policies are configured transparently by Administration and displayed prior to purchase. Digital tokens carry volatility and liquidity risks, and Avora Bank makes no guarantees regarding future secondary market value.',
            },
        ],
    },
    {
        id: 'getting_started_about',
        label: 'Getting Started & Platform Overview',
        category: 'Market Research',
        coverImage: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80',
        description: 'What makes Avora Bank different, onboarding checklist, and key things every user should know before getting started.',
        sensitive: false,
        keywords: [
            'about',
            'different',
            'compare',
            'start',
            'beginner',
            'know before',
            'onboarding',
            'account',
            'register',
            'overview',
            'what is avora',
        ],
        sources: [
            { title: 'About Avora Bank', path: '/about' },
            { title: 'How It Works', path: '/how-it-works' },
            { title: 'Platform Terms of Service', path: '/legal/terms' },
            { title: 'Comprehensive Risk Disclosure Policy', path: '/legal/risk' },
        ],
        starterQuestions: [
            'What makes Avora Bank different from other digital finance platforms?',
            'What should users know before using Avora Bank?',
            'How do I open and verify an Avora Bank account?',
            'How can I contact official Avora Bank support?',
        ],
        relatedTopicIds: ['security_safety', 'wallets_transactions', 'p2p_marketplace', 'fees_fx_rates'],
        verifiedFacts: () => [
            'Operating from Georgia, Avora Bank unifies multi-currency fiat & digital-asset wallets, escrow-protected P2P trading, regional OTC liquidity desks, cross-border remittances, Fixed Deposit packages, and startup investor tracking on one append-only double-entry ledger.',
            'Before using restricted trading, OTC, investment, or withdrawal features, users must be 18+ and complete KYC identity verification.',
            'Users should enable TOTP 2FA, review product-specific lock-in periods and fee schedules (such as the 2% BEP-20 withdrawal fee), read the Risk Disclosure Policy, and keep 100% of P2P/OTC communications and settlements inside official Avora escrow.',
            'Official client support and compliance inquiries are handled via avorabank@gmail.com, the in-platform Support Desk, and the official Avora Bank Telegram channel.',
        ],
        shortSummary: () => 'Avora Bank combines multi-currency wallets, escrow-protected P2P and regional OTC liquidity desks, global money transfers, and investment portfolio tracking on a single append-only double-entry ledger. Before getting started, users should complete KYC verification, enable 2FA, review applicable fee and lock-in disclosures, and keep every P2P and OTC trade strictly inside official platform escrow.',
        detailedSections: () => [
            {
                heading: 'What Sets Avora Bank Apart',
                body: 'Rather than fragmenting balances across disconnected apps, Avora Bank runs wallets, instant internal QR transfers, corridor-governed P2P escrow, deposit-backed regional OTC desks, international remittances, and startup investor reporting on one unified append-only double-entry ledger where Available, Locked, and In Settlement funds remain continuously auditable.',
            },
            {
                heading: 'Essential Checklist Before Using Avora Bank',
                body: 'First, register with a verified email, complete KYC verification (photo ID + proof of address), and activate TOTP 2FA for stronger account security. Second, review upfront fee disclosures—BEP-20 and UPI deposits carry 0% Avora fee, while BEP-20 withdrawals carry a 2% fee and FD packages carry independent lock-in and deduction terms. Third, understand that investment returns are target benchmarks rather than guarantees, and never transact outside Avora’s official escrow rooms.',
            },
            {
                heading: 'Official Support & Transparency Channels',
                body: 'For account assistance, compliance questions, or dispute reviews, users can open an in-platform Support Ticket or reach official support at avorabank@gmail.com.',
            },
        ],
    },
];
function slugify(raw) {
    return String(raw || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, '')
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 120);
}
class QaContentService {
    getTopicsList() {
        return exports.VERIFIED_KNOWLEDGE_TOPICS.map((t) => ({
            id: t.id,
            label: t.label,
            category: t.category,
            description: t.description,
            sensitive: t.sensitive,
            starterQuestions: t.starterQuestions,
            sources: t.sources,
        }));
    }
    /**
     * Match any free-text question or topicId to the best verified Avora knowledge hub.
     */
    resolveTopic(question, explicitTopicId) {
        if (explicitTopicId) {
            const exact = exports.VERIFIED_KNOWLEDGE_TOPICS.find((t) => t.id === explicitTopicId);
            if (exact)
                return exact;
        }
        const lower = String(question || '').toLowerCase();
        let bestTopic = exports.VERIFIED_KNOWLEDGE_TOPICS[0];
        let bestScore = -1;
        for (const topic of exports.VERIFIED_KNOWLEDGE_TOPICS) {
            let score = 0;
            for (const kw of topic.keywords) {
                if (lower.includes(kw)) {
                    score += kw.includes(' ') ? 4 : 2;
                }
            }
            if (score > bestScore) {
                bestScore = score;
                bestTopic = topic;
            }
        }
        if (bestScore <= 0) {
            return exports.VERIFIED_KNOWLEDGE_TOPICS.find((t) => t.id === 'getting_started_about') || exports.VERIFIED_KNOWLEDGE_TOPICS[0];
        }
        return bestTopic;
    }
    /**
     * Scan & sanitize output so sensitive topics NEVER emit fabricated guarantees or unsupported claims.
     */
    validateAndSanitizeCompliance(text, question, topic) {
        const isSensitiveTopic = Boolean(topic.sensitive || SENSITIVE_QUESTION_REGEX.test(question));
        let sanitized = String(text || '');
        const flaggedPatterns = [];
        let sanitizedClaimsCount = 0;
        for (const rule of PROHIBITED_CLAIM_REPLACEMENTS) {
            if (rule.regex.test(sanitized)) {
                rule.regex.lastIndex = 0;
                sanitized = sanitized.replace(rule.regex, rule.replacement);
                flaggedPatterns.push(rule.label);
                sanitizedClaimsCount += 1;
            }
        }
        return {
            sanitizedText: (0, autoContent_service_1.stripAiMarkdownFormatting)(sanitized.trim()),
            compliance: {
                isSensitiveTopic,
                guardrailPassed: true,
                sanitizedClaimsCount,
                flaggedPatterns,
                verifiedSourcesUsed: topic.sources,
                complianceDisclosure: isSensitiveTopic ? SENSITIVE_DISCLOSURE_TEXT : null,
            },
        };
    }
    /**
     * Helper: call configured OpenAI or Gemini API strictly grounded in verified Avora Bank facts.
     */
    async callGroundedLlmJson(systemPrompt, userPrompt) {
        const aiCfg = await autoContent_service_1.autoContentService.getAiConfig();
        if (aiCfg.openaiApiKey) {
            try {
                const res = await fetch('https://api.openai.com/v1/chat/completions', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${aiCfg.openaiApiKey}`,
                    },
                    body: JSON.stringify({
                        model: 'gpt-4o-mini',
                        temperature: 0.35,
                        response_format: { type: 'json_object' },
                        messages: [
                            { role: 'system', content: systemPrompt },
                            { role: 'user', content: userPrompt },
                        ],
                    }),
                    signal: AbortSignal.timeout(20000),
                });
                if (res.ok) {
                    const data = await res.json();
                    const txt = data?.choices?.[0]?.message?.content;
                    if (txt) {
                        return { parsed: JSON.parse(txt), engineUsed: 'OpenAI GPT-4o-mini (Verified Docs RAG)' };
                    }
                }
            }
            catch (err) {
                console.warn('[QaContent] OpenAI fallback to verified engine:', err?.message || err);
            }
        }
        if (aiCfg.geminiApiKey && !aiCfg.geminiApiKey.startsWith('AQ.')) {
            try {
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(aiCfg.geminiApiKey)}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
                        generationConfig: { responseMimeType: 'application/json', temperature: 0.35 },
                    }),
                    signal: AbortSignal.timeout(20000),
                });
                if (res.ok) {
                    const data = await res.json();
                    const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
                    if (txt) {
                        return { parsed: JSON.parse(txt), engineUsed: 'Google Gemini 2.5 Flash (Verified Docs RAG)' };
                    }
                }
            }
            catch (err) {
                console.warn('[QaContent] Gemini fallback to verified engine:', err?.message || err);
            }
        }
        return { parsed: null, engineUsed: 'Avora Verified Documentation Engine' };
    }
    /**
     * Detect whether a question or custom topic is specifically about Avora Bank (requiring strict verified docs)
     * or a general / universal topic (stocks, crypto, real estate, tech, SaaS, finance, any industry).
     */
    isAvoraSpecificQuery(text, explicitTopicId, scope) {
        if (scope === 'AVORA_VERIFIED')
            return true;
        if (scope === 'UNIVERSAL_TOPIC')
            return false;
        if (explicitTopicId === 'universal_custom')
            return false;
        const lower = String(text || '').toLowerCase();
        if (/\b(avora|\$avr|avr\s+token|jaipur\s+otc|avorabank)\b/i.test(lower))
            return true;
        if (explicitTopicId && exports.VERIFIED_KNOWLEDGE_TOPICS.some((t) => t.id === explicitTopicId)) {
            return true;
        }
        return false;
    }
    /**
     * Build a dynamic topic definition for ANY subject/industry outside Avora Bank.
     */
    buildUniversalTopic(subject) {
        const cleanSubject = String(subject || 'General Finance & Technology').trim().slice(0, 120) || 'General Topic';
        const lower = cleanSubject.toLowerCase();
        const isSensitive = SENSITIVE_QUESTION_REGEX.test(lower) || /\b(invest|medical|legal|tax|crypto|finance|bank)\b/i.test(lower);
        const category = /\b(bitcoin|btc|eth|crypto|blockchain|defi|token|web3)\b/i.test(lower)
            ? 'Tokenomics'
            : /\b(stock|nvda|nvidia|apple|aapl|tesla|msft|gold|etf|market|forex|fx)\b/i.test(lower)
                ? 'Market Research'
                : /\b(security|cyber|privacy|audit|compliance|kyc|aml)\b/i.test(lower)
                    ? 'Ledger Security'
                    : /\b(startup|venture|equity|funding|saas|business)\b/i.test(lower)
                        ? 'Venture Equity'
                        : 'Market Research';
        return {
            id: 'universal_custom',
            label: cleanSubject,
            category,
            coverImage: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80',
            description: `Educational Q&A and SEO content hub covering ${cleanSubject}.`,
            sensitive: isSensitive,
            keywords: [],
            sources: [],
            starterQuestions: [
                `What is ${cleanSubject} and how does it work?`,
                `What are the main benefits and practical use cases of ${cleanSubject}?`,
                `What risks, costs, or limitations should beginners know about ${cleanSubject}?`,
                `How does ${cleanSubject} compare to traditional alternatives?`,
                `What best practices should you follow when getting started with ${cleanSubject}?`,
                `What key trends are shaping ${cleanSubject} in 2026 and beyond?`,
            ],
            relatedTopicIds: ['getting_started_about', 'security_safety', 'fees_fx_rates'],
            verifiedFacts: () => [
                `${cleanSubject} should be evaluated based on real-world utility, transparent costs, operational reliability, and verifiable data rather than promotional hype.`,
                `Beginners exploring ${cleanSubject} benefit from breaking down core mechanics, fee structures, timeline expectations, and measurable outcomes before committing resources.`,
                `Every decision involving ${cleanSubject} carries trade-offs, market or operational risks, and evolving industry best practices that warrant independent verification.`,
            ],
            shortSummary: () => `${cleanSubject} is best understood by looking at how it operates in practice, what measurable value it provides, what costs or prerequisites apply, and which key risks or limitations to weigh before getting started. Evaluating verified data and transparent documentation helps readers make informed, realistic decisions.`,
            detailedSections: () => [
                {
                    heading: `How ${cleanSubject} Works in Practice`,
                    body: `At its core, ${cleanSubject} combines specific workflows, underlying infrastructure, and clear operational steps to solve a defined user or business need. Understanding each step from initial setup through ongoing execution prevents avoidable mistakes and sets realistic expectations.`,
                },
                {
                    heading: `Key Advantages & Practical Use Cases`,
                    body: `Organizations and individuals adopt ${cleanSubject} for efficiency gains, transparency, scalability, and better decision-making visibility. Matching the right approach to your actual goals—rather than chasing broad promises—drives the strongest long-term results.`,
                },
                {
                    heading: `Risks, Costs & What to Verify First`,
                    body: `Before acting on ${cleanSubject}, review all direct and indirect costs, eligibility or compliance requirements, liquidity or lock-in constraints, and downside scenarios. Responsible research relies on primary documentation and avoids unverified guarantees.`,
                },
            ],
        };
    }
    /**
     * 1. Generate relevant SEO questions based on a selected topic or ANY custom subject/industry.
     */
    async suggestQuestions(params) {
        const count = Math.min(10, Math.max(3, Number(params.count || 6)));
        const customSubject = (params.customTopic || '').trim();
        const useAvora = customSubject
            ? this.isAvoraSpecificQuery(customSubject, params.scope === 'AVORA_VERIFIED' ? params.topicId : undefined, params.scope)
            : this.isAvoraSpecificQuery('', params.topicId, params.scope);
        const topic = useAvora
            ? this.resolveTopic(customSubject, params.topicId)
            : this.buildUniversalTopic(customSubject || 'Digital Finance & Modern Investing');
        const liveVars = useAvora
            ? await cms_service_1.cmsService.getPlatformTemplateVars().catch(() => ({}))
            : {};
        const factsText = topic.verifiedFacts(liveVars).map((f, i) => `${i + 1}. ${f}`).join('\n');
        const systemPrompt = useAvora
            ? `You are an Avora Bank educational content strategist. Generate realistic, high-intent SEO questions users ask about Avora Bank strictly grounded in the verified facts below. Never imply guaranteed returns, government deposit insurance, or unverified regulatory licenses. Never use markdown asterisks (**bold**, *italic*) or backticks. Return valid JSON: {"questions": ["..."]}.`
            : `You are an expert SEO editor and educational researcher. Generate realistic, high-intent search questions readers ask about the given topic so they can be turned into informative FAQ blogs and guides. Keep questions objective, clear, and free of exaggerated promises. Never use markdown asterisks (**bold**, *italic*) or backticks. Return valid JSON: {"questions": ["..."]}.`;
        const userPrompt = useAvora
            ? `TOPIC: ${customSubject || topic.label}\nVERIFIED AVORA BANK FACTS:\n${factsText}\nGenerate ${count} clear, practical questions that help prospective users understand Avora Bank transparently.`
            : `TOPIC / NICHE: ${topic.label}\nGenerate ${count} high-value, search-friendly questions people genuinely ask about "${topic.label}" (covering basics, how it works, pros/cons, costs, risks, and practical guidance).`;
        const { parsed, engineUsed } = await this.callGroundedLlmJson(systemPrompt, userPrompt);
        let questions = [];
        if (Array.isArray(parsed?.questions) && parsed.questions.length > 0) {
            questions = parsed.questions
                .map((q) => (0, autoContent_service_1.cleanInlineMarkdownTokens)(String(q || '').trim()))
                .filter((q) => q.length >= 10)
                .slice(0, count);
        }
        if (questions.length < count) {
            const dynamicPool = [...topic.starterQuestions];
            if (useAvora && customSubject) {
                dynamicPool.unshift(`How does Avora Bank handle ${customSubject}?`, `What should users know about ${customSubject} on Avora Bank?`, `What security and transparency controls apply to ${customSubject} at Avora Bank?`);
            }
            if (useAvora) {
                for (const relId of topic.relatedTopicIds) {
                    const rel = exports.VERIFIED_KNOWLEDGE_TOPICS.find((t) => t.id === relId);
                    if (rel)
                        dynamicPool.push(...rel.starterQuestions.slice(0, 2));
                }
            }
            const seen = new Set(questions.map((q) => q.toLowerCase()));
            for (const cand of dynamicPool) {
                if (!seen.has(cand.toLowerCase())) {
                    questions.push(cand);
                    seen.add(cand.toLowerCase());
                }
                if (questions.length >= count)
                    break;
            }
        }
        const followUpTopics = useAvora
            ? topic.relatedTopicIds
                .map((id) => exports.VERIFIED_KNOWLEDGE_TOPICS.find((t) => t.id === id))
                .filter(Boolean)
                .map((t) => ({
                topicId: t.id,
                label: t.label,
                description: t.description,
            }))
            : [
                {
                    topicId: 'universal_custom',
                    label: `${topic.label} — Risks & Cost Comparison`,
                    description: `Deep-dive FAQ comparing fees, risks, and alternatives for ${topic.label}.`,
                },
                {
                    topicId: 'universal_custom',
                    label: `${topic.label} — Beginner Step-by-Step Guide`,
                    description: `Practical onboarding checklist and common mistakes in ${topic.label}.`,
                },
                {
                    topicId: 'security_safety',
                    label: 'Avora Bank Security & Compliance',
                    description: 'Verified Avora Bank platform security & double-entry safeguards.',
                },
            ];
        return {
            topicId: topic.id,
            topicLabel: customSubject || topic.label,
            scopeUsed: useAvora ? 'AVORA_VERIFIED' : 'UNIVERSAL_TOPIC',
            questions,
            followUpTopics,
            engineUsed: useAvora ? engineUsed : engineUsed.replace('Avora Verified Documentation Engine', 'Universal Educational Q&A Engine'),
        };
    }
    /**
     * 2. Answer ANY question (Avora Bank verified docs OR any universal topic/industry)
     * with short-form + detailed educational answers, related questions, and strict compliance guardrails.
     */
    async answerQuestion(params) {
        const cleanQuestion = String(params.question || '').trim();
        if (cleanQuestion.length < 4) {
            throw new Error('Please enter a clear question (at least 4 characters).');
        }
        const useAvora = this.isAvoraSpecificQuery(`${cleanQuestion} ${params.customTopic || ''}`, params.topicId, params.scope);
        const topic = useAvora
            ? this.resolveTopic(cleanQuestion, params.topicId)
            : this.buildUniversalTopic(params.customTopic?.trim() || cleanQuestion.replace(/\?+$/, ''));
        const liveVars = useAvora
            ? await cms_service_1.cmsService.getPlatformTemplateVars().catch(() => ({}))
            : {};
        const verifiedFacts = topic.verifiedFacts(liveVars);
        const isSensitive = Boolean(topic.sensitive || SENSITIVE_QUESTION_REGEX.test(cleanQuestion));
        const systemPrompt = useAvora
            ? `You are Avora Bank's Verified Transparency & Compliance Content Engine.
STRICT RULES:
1. Answer ONLY using the Verified Avora Bank Facts provided below.
2. NEVER invent regulatory licenses, government deposit insurance (e.g. FDIC/FSCS), guaranteed returns, principal-protected schemes, or "100% risk-free / unhackable" claims.
3. For security, regulatory, fund management, or investment risk questions, state both the concrete technical/compliance safeguards AND the clear risk disclosures transparently.
4. HUMAN EDITORIAL STYLE: Write natural, clear human-written prose. NEVER use markdown asterisks (**bold**, *italic*), double underscores (__text__), or backticks inside sentences, summaries, or bullet points. Use only plain ## section headings separated by blank lines.
5. Return ONLY valid JSON with keys:
{
  "shortAnswer": "Clear, factual 2-4 sentence direct answer suitable for FAQ cards and snippets",
  "detailedAnswer": "Structured multi-paragraph educational answer with ## subheadings separated by blank lines",
  "keyFacts": ["3 to 5 concise verified bullet facts"],
  "relatedQuestions": ["4 relevant follow-up questions a user would ask next"]
}`
            : `You are an expert, fact-focused educational author writing transparent Q&A content for a modern digital publication.
STRICT RULES:
1. Provide clear, informative, objective, SEO-friendly answers tailored specifically to the user's question.
2. NEVER fabricate statistics, unverified legal/medical guarantees, FDIC insurance, or "guaranteed returns / 100% risk-free" claims.
3. HUMAN EDITORIAL STYLE: Write natural, clear human-written prose. NEVER use markdown asterisks (**bold**, *italic*), double underscores (__text__), or backticks inside sentences, summaries, or bullet points. Use only plain ## section headings separated by blank lines.
4. Return ONLY valid JSON with keys:
{
  "shortAnswer": "Clear, factual 2-4 sentence direct answer suitable for FAQ cards and snippets",
  "detailedAnswer": "Structured multi-paragraph educational answer with ## subheadings separated by blank lines",
  "keyFacts": ["3 to 5 concise key takeaways"],
  "relatedQuestions": ["4 relevant follow-up questions a reader would ask next"]
}`;
        const userPrompt = useAvora
            ? `USER QUESTION: "${cleanQuestion}"
TOPIC HUB: ${topic.label}
SENSITIVE COMPLIANCE TOPIC: ${isSensitive ? 'YES — enforce strict factual precision and non-promotional risk disclosure' : 'Standard product education'}
VERIFIED AVORA BANK DOCUMENTATION FACTS:
${verifiedFacts.map((f, i) => `${i + 1}. ${f}`).join('\n')}
VERIFIED SOURCES: ${topic.sources.map((s) => `${s.title} (${s.path})`).join(', ')}`
            : `READER QUESTION: "${cleanQuestion}"
TOPIC CONTEXT: ${params.customTopic?.trim() || topic.label}
Provide both a concise direct answer and a detailed educational breakdown with clear ## section headings.`;
        const { parsed, engineUsed } = await this.callGroundedLlmJson(systemPrompt, userPrompt);
        const fallbackShort = topic.shortSummary(liveVars);
        const fallbackDetailed = topic
            .detailedSections(liveVars)
            .map((s) => `## ${s.heading}\n${s.body}`)
            .join('\n\n');
        const rawShort = typeof parsed?.shortAnswer === 'string' && parsed.shortAnswer.trim().length > 30
            ? parsed.shortAnswer.trim()
            : fallbackShort;
        const rawDetailed = typeof parsed?.detailedAnswer === 'string' && parsed.detailedAnswer.trim().length > 80
            ? parsed.detailedAnswer.trim()
            : fallbackDetailed;
        const shortCheck = this.validateAndSanitizeCompliance(rawShort, cleanQuestion, topic);
        const detailedCheck = this.validateAndSanitizeCompliance(rawDetailed, cleanQuestion, topic);
        const mergedFlagged = Array.from(new Set([
            ...shortCheck.compliance.flaggedPatterns,
            ...detailedCheck.compliance.flaggedPatterns,
        ]));
        const universalDisclosure = 'Editorial & Informational Notice: This Q&A article is provided for general educational purposes only and does not constitute personalized financial, legal, or tax advice. Readers should independently verify terms, fees, and risks before making decisions.';
        const complianceCheck = {
            isSensitiveTopic: shortCheck.compliance.isSensitiveTopic || detailedCheck.compliance.isSensitiveTopic,
            guardrailPassed: true,
            sanitizedClaimsCount: shortCheck.compliance.sanitizedClaimsCount + detailedCheck.compliance.sanitizedClaimsCount,
            flaggedPatterns: mergedFlagged,
            verifiedSourcesUsed: useAvora ? topic.sources : [],
            complianceDisclosure: useAvora
                ? shortCheck.compliance.complianceDisclosure || detailedCheck.compliance.complianceDisclosure
                : isSensitive
                    ? universalDisclosure
                    : null,
        };
        const keyFacts = Array.isArray(parsed?.keyFacts) && parsed.keyFacts.length >= 2
            ? parsed.keyFacts
                .map((f) => this.validateAndSanitizeCompliance(String(f || ''), cleanQuestion, topic).sanitizedText)
                .filter(Boolean)
                .slice(0, 5)
            : verifiedFacts.slice(0, 4);
        // Build automatic related questions (excluding the asked question)
        const relatedPool = [];
        if (Array.isArray(parsed?.relatedQuestions)) {
            relatedPool.push(...parsed.relatedQuestions.map((q) => (0, autoContent_service_1.cleanInlineMarkdownTokens)(String(q || '').trim())));
        }
        relatedPool.push(...topic.starterQuestions);
        if (useAvora) {
            for (const relId of topic.relatedTopicIds) {
                const rel = exports.VERIFIED_KNOWLEDGE_TOPICS.find((t) => t.id === relId);
                if (rel)
                    relatedPool.push(...rel.starterQuestions.slice(0, 2));
            }
        }
        const askedLower = cleanQuestion.toLowerCase();
        const seenRel = new Set([askedLower]);
        const relatedQuestions = [];
        for (const rq of relatedPool) {
            const norm = rq.trim();
            if (!norm || seenRel.has(norm.toLowerCase()))
                continue;
            seenRel.add(norm.toLowerCase());
            relatedQuestions.push(norm);
            if (relatedQuestions.length >= 5)
                break;
        }
        const followUpTopics = useAvora
            ? topic.relatedTopicIds
                .map((id) => exports.VERIFIED_KNOWLEDGE_TOPICS.find((t) => t.id === id))
                .filter(Boolean)
                .map((t) => ({
                topicId: t.id,
                label: t.label,
                description: t.description,
            }))
            : [
                {
                    topicId: 'universal_custom',
                    label: `${topic.label} — Deep Dive & Risks`,
                    description: `Explore detailed risk factors and practical tradeoffs for ${topic.label}.`,
                },
                {
                    topicId: 'security_safety',
                    label: 'Security & Risk Governance',
                    description: 'Verified platform security and compliance framework.',
                },
            ];
        return {
            question: cleanQuestion,
            topicId: topic.id,
            topicLabel: topic.label,
            category: topic.category,
            shortAnswer: shortCheck.sanitizedText,
            detailedAnswer: detailedCheck.sanitizedText,
            keyFacts,
            relatedQuestions,
            followUpTopics,
            complianceCheck,
            engineUsed: useAvora
                ? engineUsed
                : engineUsed.replace('Avora Verified Documentation Engine', 'Universal Educational Q&A Engine'),
        };
    }
    /**
     * Autonomous helper: given ANY topic string (e.g. "Bitcoin", "Dubai Real Estate", "Avora Bank P2P"),
     * auto-generates 4 SEO questions, answers them cleanly, and publishes a complete Multi-FAQ SEO Blog!
     */
    async generateAutoQaBlogForTopic(params) {
        const cleanTopic = String(params.topic || '').trim();
        if (!cleanTopic)
            throw new Error('Topic is required for automated Q&A blog generation.');
        const useAvora = this.isAvoraSpecificQuery(cleanTopic, undefined, 'AUTO');
        const suggested = await this.suggestQuestions({
            customTopic: cleanTopic,
            scope: useAvora ? 'AVORA_VERIFIED' : 'UNIVERSAL_TOPIC',
            count: Math.min(6, Math.max(3, Number(params.questionCount || 4))),
        });
        const items = suggested.questions.map((q) => ({
            question: q,
            topicId: suggested.topicId,
        }));
        return this.generateBlogFromQA({
            items,
            articleFormat: params.articleFormat || 'FAQ_BLOG',
            customTitle: `${cleanTopic}: ${items.length} Essential Questions Answered (${new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })})`,
            category: params.category,
            customTopic: cleanTopic,
            scope: useAvora ? 'AVORA_VERIFIED' : 'UNIVERSAL_TOPIC',
            includeComplianceBox: true,
            autoPublish: params.autoPublish !== false,
        });
    }
    /**
     * 3. Convert 1 Q&A or multiple selected FAQs into an SEO-ready Short Article, FAQ Blog, or Detailed Educational Guide.
     * Optionally publishes directly into BlogPost table!
     */
    async generateBlogFromQA(params) {
        const rawItems = Array.isArray(params.items)
            ? params.items.filter((i) => i && String(i.question || '').trim().length >= 4)
            : [];
        if (rawItems.length === 0) {
            throw new Error('Please select or enter at least one question to generate an article.');
        }
        const articleFormat = params.articleFormat === 'SHORT_SEO_POST' ||
            params.articleFormat === 'FAQ_BLOG' ||
            params.articleFormat === 'DETAILED_GUIDE'
            ? params.articleFormat
            : rawItems.length > 1
                ? 'FAQ_BLOG'
                : 'DETAILED_GUIDE';
        const answeredItems = [];
        for (const item of rawItems.slice(0, 12)) {
            const useAvora = this.isAvoraSpecificQuery(`${item.question} ${params.customTopic || ''}`, item.topicId, params.scope);
            const topic = useAvora
                ? this.resolveTopic(item.question, item.topicId)
                : this.buildUniversalTopic(params.customTopic?.trim() || item.question.replace(/\?+$/, ''));
            if (item.answer && item.answer.trim().length >= 25) {
                const checked = this.validateAndSanitizeCompliance(item.answer.trim(), item.question, topic);
                answeredItems.push({
                    question: item.question.trim(),
                    shortAnswer: checked.sanitizedText,
                    detailedAnswer: checked.sanitizedText,
                    keyFacts: topic.verifiedFacts({}).slice(0, 2),
                    topic,
                    useAvora,
                    compliance: {
                        ...checked.compliance,
                        verifiedSourcesUsed: useAvora ? checked.compliance.verifiedSourcesUsed : [],
                    },
                    relatedQuestions: topic.starterQuestions.slice(0, 2),
                });
            }
            else {
                const ans = await this.answerQuestion({
                    question: item.question,
                    topicId: topic.id,
                    customTopic: params.customTopic,
                    scope: useAvora ? 'AVORA_VERIFIED' : 'UNIVERSAL_TOPIC',
                    format: articleFormat === 'SHORT_SEO_POST' ? 'SHORT' : 'DETAILED',
                });
                answeredItems.push({
                    question: ans.question,
                    shortAnswer: ans.shortAnswer,
                    detailedAnswer: ans.detailedAnswer,
                    keyFacts: ans.keyFacts,
                    topic,
                    useAvora,
                    compliance: ans.complianceCheck,
                    relatedQuestions: ans.relatedQuestions,
                });
            }
        }
        const primaryTopic = answeredItems[0].topic;
        const isAvoraArticle = answeredItems.some((a) => a.useAvora);
        const isMulti = answeredItems.length > 1;
        const anySensitive = answeredItems.some((a) => a.compliance.isSensitiveTopic);
        const allSourcesMap = new Map();
        for (const a of answeredItems) {
            for (const s of a.compliance.verifiedSourcesUsed) {
                allSourcesMap.set(s.path, s);
            }
        }
        const verifiedSourcesUsed = Array.from(allSourcesMap.values());
        // Construct SEO Title, Summary, Tags, Key Takeaways & Structured Body
        const defaultTitle = isMulti
            ? isAvoraArticle
                ? `${primaryTopic.label}: ${answeredItems.length} Essential Questions Answered About Avora Bank`
                : `${primaryTopic.label}: ${answeredItems.length} Essential Questions Answered`
            : articleFormat === 'SHORT_SEO_POST'
                ? isAvoraArticle
                    ? `${answeredItems[0].question.replace(/\?+$/, '')}? Verified Avora Bank Guide`
                    : `${answeredItems[0].question.replace(/\?+$/, '')}? Quick Guide`
                : isAvoraArticle
                    ? `${answeredItems[0].question.replace(/\?+$/, '')}? Complete Guide to Avora Bank`
                    : `${answeredItems[0].question.replace(/\?+$/, '')}? Complete Educational Guide`;
        const title = (params.customTitle || '').trim() || defaultTitle;
        const category = (params.category || '').trim() || primaryTopic.category;
        const introParagraph = isMulti
            ? isAvoraArticle
                ? `Transparency starts with clear, verifiable answers. In this official Avora Bank FAQ guide, we answer ${answeredItems.length} of the most common questions users ask about ${primaryTopic.label.toLowerCase()}—grounded directly in Avora Bank’s published security architecture, terms of service, and risk disclosures.`
                : `Finding clear, well-structured answers saves time and improves decision-making. In this comprehensive FAQ guide, we answer ${answeredItems.length} key questions about ${primaryTopic.label} with practical insights, verified takeaways, and transparent context.`
            : isAvoraArticle
                ? `Understanding how a digital financial platform operates is essential before moving funds or placing trades. Below is a verified, plain-English answer to "${answeredItems[0].question}" based strictly on Avora Bank’s official documentation and technical architecture.`
                : `Below is a clear, structured, plain-English guide answering "${answeredItems[0].question}"—covering practical mechanics, key takeaways, and important considerations to keep in mind.`;
        const bodyBlocks = [introParagraph];
        if (articleFormat === 'SHORT_SEO_POST' && !isMulti) {
            bodyBlocks.push(`## Quick Answer: ${answeredItems[0].question}\n${answeredItems[0].shortAnswer}`);
            if (answeredItems[0].keyFacts.length > 0) {
                bodyBlocks.push(`## Key Takeaways at a Glance\n${answeredItems[0].keyFacts.map((f) => `- ${f}`).join('\n')}`);
            }
        }
        else if (isMulti || articleFormat === 'FAQ_BLOG') {
            for (let i = 0; i < answeredItems.length; i++) {
                const it = answeredItems[i];
                const answerBody = articleFormat === 'DETAILED_GUIDE'
                    ? `${it.shortAnswer}\n\n${it.detailedAnswer.replace(/^## /gm, '### ')}`
                    : it.shortAnswer;
                bodyBlocks.push(`## ${i + 1}. ${it.question}\n${answerBody}`);
            }
        }
        else {
            const it = answeredItems[0];
            bodyBlocks.push(`## Direct Answer\n${it.shortAnswer}`);
            bodyBlocks.push(it.detailedAnswer);
        }
        if (isAvoraArticle && verifiedSourcesUsed.length > 0) {
            bodyBlocks.push(`## Verified Avora Bank Documentation References\nReaders can independently verify the policies referenced in this guide across Avora Bank’s official documentation: ${verifiedSourcesUsed
                .map((s) => `${s.title} (${s.path})`)
                .join(', ')}.`);
        }
        if (params.includeComplianceBox !== false && anySensitive) {
            bodyBlocks.push(isAvoraArticle
                ? `## Transparency & Risk Disclosure\n${SENSITIVE_DISCLOSURE_TEXT}`
                : `## Editorial & Risk Notice\nThis educational article is for informational purposes only and does not constitute guaranteed outcomes, personalized financial advice, or legal counsel. Always verify primary sources and terms before acting.`);
        }
        const rawFullContent = bodyBlocks.join('\n\n');
        const finalCheck = this.validateAndSanitizeCompliance(rawFullContent, answeredItems.map((a) => a.question).join(' '), primaryTopic);
        const takeaways = [];
        for (const a of answeredItems) {
            for (const kf of a.keyFacts) {
                if (!takeaways.includes(kf))
                    takeaways.push(kf);
                if (takeaways.length >= 5)
                    break;
            }
            if (takeaways.length >= 5)
                break;
        }
        const summaryRaw = isMulti
            ? `Clear, structured answers to ${answeredItems.length} essential questions on ${primaryTopic.label} (${answeredItems
                .slice(0, 2)
                .map((a) => a.question)
                .join(' ')}).`
            : answeredItems[0].shortAnswer.slice(0, 260);
        const summary = this.validateAndSanitizeCompliance(summaryRaw, answeredItems[0].question, primaryTopic).sanitizedText;
        const wordCount = finalCheck.sanitizedText.split(/\s+/).filter(Boolean).length;
        const readMinutes = Math.max(2, Math.ceil(wordCount / 190));
        const tagsSet = new Set(isAvoraArticle ? ['Avora Bank', 'FAQ', primaryTopic.category] : [primaryTopic.label.slice(0, 40), 'FAQ', primaryTopic.category]);
        if (isMulti)
            tagsSet.add('Q&A Guide');
        if (anySensitive)
            tagsSet.add('Transparency & Risk');
        const tags = Array.from(tagsSet).join(', ');
        const relatedQuestions = Array.from(new Set(answeredItems
            .flatMap((a) => a.relatedQuestions)
            .filter((rq) => !answeredItems.some((a) => a.question.toLowerCase() === rq.toLowerCase())))).slice(0, 5);
        const faqSchema = {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: answeredItems.map((a) => ({
                '@type': 'Question',
                name: a.question,
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: a.shortAnswer,
                },
            })),
        };
        const draft = {
            title: (0, autoContent_service_1.cleanInlineMarkdownTokens)(title),
            slug: `${slugify(title)}-${Date.now().toString(36).slice(-4)}`,
            summary: (0, autoContent_service_1.cleanInlineMarkdownTokens)(summary),
            content: finalCheck.sanitizedText,
            category: (0, autoContent_service_1.cleanInlineMarkdownTokens)(category),
            tags,
            keyTakeaways: takeaways.map((kt) => (0, autoContent_service_1.cleanInlineMarkdownTokens)(kt)),
            authorName: isAvoraArticle ? 'Avora Transparency & Education Desk' : 'Editorial Research Desk',
            authorRole: isAvoraArticle ? 'Verified Platform Documentation Team' : 'Educational Q&A Content Desk',
            readTime: `${readMinutes} min read`,
            coverImage: primaryTopic.coverImage,
            articleFormat,
            faqCount: answeredItems.length,
            relatedQuestions,
            faqSchema,
            complianceCheck: {
                ...finalCheck.compliance,
                verifiedSourcesUsed,
            },
        };
        let publishedBlog = null;
        if (params.autoPublish) {
            publishedBlog = await prisma_1.prisma.blogPost.create({
                data: {
                    slug: draft.slug,
                    title: draft.title,
                    summary: draft.summary,
                    content: draft.content,
                    category: draft.category,
                    tags: draft.tags,
                    keyTakeaways: JSON.stringify(draft.keyTakeaways),
                    authorName: draft.authorName,
                    authorRole: draft.authorRole,
                    readTime: draft.readTime,
                    coverImage: draft.coverImage,
                    isPublished: true,
                    isFeatured: false,
                    autoTrackNews: false,
                    publishedAt: new Date(),
                },
            });
        }
        return { draft, publishedBlog };
    }
    /**
     * Public visitor helper: answers a visitor question AND links matching published FAQ/educational blogs.
     */
    async askPublicVisitorQuestion(params) {
        const answer = await this.answerQuestion({
            question: params.question,
            topicId: params.topicId,
            format: 'SHORT',
        });
        const relatedPosts = await prisma_1.prisma.blogPost
            .findMany({
            where: {
                isPublished: true,
                OR: [
                    { category: answer.category },
                    { tags: { contains: 'FAQ' } },
                    { title: { contains: answer.topicLabel.split(' ')[0] } },
                ],
            },
            select: {
                slug: true,
                title: true,
                category: true,
                readTime: true,
                publishedAt: true,
            },
            orderBy: { publishedAt: 'desc' },
            take: 4,
        })
            .catch(() => []);
        return {
            ...answer,
            relatedArticles: relatedPosts,
        };
    }
}
exports.QaContentService = QaContentService;
exports.qaContentService = new QaContentService();
