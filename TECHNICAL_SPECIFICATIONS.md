# Technical Specifications — Avora Bank (Digital Investment & Wallet Platform)

**Project Repository:** `Digital-Investment-Wallet-Platform`  
**Copyright Notice:** © 2027 Avora Bank Platform. All rights reserved.

---

## 1. System Overview & Architectural Method

Avora Bank is an institutional digital wealth, multi-currency wallet, P2P escrow, OTC liquidity, startup equity crowdfunding, and cross-border remittance platform built as a TypeScript monorepo (`apps/web` + `apps/server`) using npm workspaces.

### Core Engineering Methods
- **Client-Server Decoupled Architecture:** The frontend renders static/SSR pages and communicates over HTTPS JSON REST APIs (`axios`) with an isolated Express API backend (`apps/server`). No database credentials, private keys, or payment secrets exist in browser code.
- **Double-Entry Immutable Ledger Accounting:** Every wallet mutation executes inside an ACID database transaction enforcing `Sum(Debits) === Sum(Credits)` across chart-of-accounts entries, utilizing database row locking (`SELECT ... FOR UPDATE`), deterministic idempotency keys, and fixed-precision `Decimal` math (`decimal.js`, 28 significant digits, `ROUND_HALF_UP`).
- **Controller -> Service -> Adapter Layered Backend:** Business domains isolate HTTP parsing (`controllers/`), transactional domain logic (`services/`), and pluggable external integrations (`adapters/`).
- **Dual-Mode Frontend Delivery:** Supports both containerized Next.js Standalone SSR (`BUILD_STANDALONE=true`) and Pure Static Export (`STATIC_EXPORT=true`) with Apache `.htaccess` + PHP SMTPS relay (`hostinger/`) for shared hosting.

---

## 2. Programming Languages Used

| Layer | Language | Version / Spec | Usage |
| :--- | :--- | :--- | :--- |
| Frontend UI & Client Logic | **TypeScript / TSX** | `^5.7.3` | Next.js pages, UI modules, React Context providers, API client |
| Backend API & Workers | **TypeScript** | `^5.7.3` (compiled to CommonJS JS in `apps/server/dist/`) | Express API routes, controllers, services, cron jobs, adapters |
| Styling | **CSS / Tailwind CSS** | Tailwind `^3.4.17`, PostCSS `^8.5.2` | Responsive dark/light utility styling (`globals.css`) |
| Shared-Hosting Edge Relay | **PHP** | PHP 8 (`strict_types=1`) | Signed HMAC-SHA256 Gmail SMTPS (port `465`) relay (`hostinger/mail-dispatch.php`) |
| Web Server Rules | **Apache `.htaccess`** | `mod_rewrite`, `mod_headers`, `mod_deflate` | HTTPS enforcement, clean URLs, `.well-known/` protection, `_live` route fallback |
| Build & Ops Automation | **JavaScript (ESM)** / **Bash** | Node.js `20` | `scripts/build-hostinger.mjs`, `scripts/deploy.sh`, `scripts/backup-db.sh` |
| Database Schema & Querying | **Prisma Schema Language / SQL** | Prisma `^6.4.1` (`mysql` provider) | Data modeling, constraints, indexes, transactional row locking |

---

## 3. Frontend Stack (`apps/web`)

### Frameworks & Libraries
- **Framework:** Next.js (`^15.1.7`, runtime `15.5.26`, App Router)
- **UI Library:** React `19.0.0` & React DOM `19.0.0`
- **Styling:** Tailwind CSS `^3.4.17`, `clsx` `^2.1.1`, `tailwind-merge` `^3.0.1`, `lucide-react` `^0.475.0`
- **Networking:** `axios` `^1.7.9` (JWT Bearer injection, non-obvious admin API prefix rewriting `/admin/*` -> `/ops-console/*` with `X-Admin-Console: 1`, `FormData` upload handling, automatic 401/403 expired-token session cleanup)
- **Utilities:** `qrcode` `^1.5.4` (2FA TOTP & wallet/payment QR generation)

### State Management & Internationalization
- **React Context Providers (`apps/web/src/context/`):**
  - `AuthContext` (session lifecycle, 2FA login verification, availability status)
  - `WalletBalanceContext` (real-time multi-currency balance sync)
  - `FeatureControlContext` (dynamic server-driven module enable/disable toggles)
  - `ThemeContext` (dark/light UI theming)
  - `LanguageContext` (JSON localization bundles: `en.json`, `hi.json`, `ka.json`)

### Application Routes (`apps/web/src/app/`)
- **Public & Editorial:** `/`, `/about`, `/how-it-works`, `/strategy`, `/security`, `/contact`, `/announcements`, `/announcements/[slug]`, `/blog`, `/blog/[slug]`, `/legal/{terms,privacy,risk,aml}`
- **Authentication:** `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/change-password`
- **Client Banking & Trading Desks:** `/dashboard`, `/packages`, `/investments`, `/exchange` (OTC Desk), `/p2p` (P2P Escrow Marketplace), `/token` (`$AVR` Faucet/Token), `/transfer` & `/transfer/track` (Global Remittance), `/buy-crypto` (Razorpay/On-Ramp)
- **Operations & Security:** `/ops-vault-9x4k` (non-obvious Admin Console, `robots: noindex`), retired honeypot `/admin` & `/administrator` (static 404), `/robots.txt`, `/sitemap.xml`

---

## 4. Backend Stack (`apps/server`)

### Runtime & Core Packages
- **Runtime:** Node.js `>= 20` with Express `^4.21.2`
- **ORM & Precision Arithmetic:** Prisma ORM `^6.4.1`, `decimal.js` `^10.6.0`
- **Authentication & Cryptography:** `jsonwebtoken` `^9.0.2`, `bcryptjs` `^3.0.2`, `otplib` `^12.0.1` (RFC 6238 TOTP 2FA), Node `crypto` (HMAC-SHA256 request signing)
- **Validation & Security Middleware:** `zod` `^3.24.2`, `helmet` `^8.0.0`, `cors` `^2.8.5`, `cookie-parser` `^1.4.7`, `express-rate-limit` `^7.5.0`, `morgan` `^1.10.0`
- **File Handling & Scheduling:** `multer` `^1.4.5-lts.1`, `node-cron` `^3.0.3`, `nodemailer` `^6.10.0`, `qrcode` `^1.5.4`

### Mounted API Modules (`apps/server/src/routes/index.ts`, base `/api/v1`)
- `/auth` — Registration, login, JWT/refresh tokens, email verification, password reset (triggers 24–48h withdrawal cooldown), RFC 6238 TOTP 2FA
- `/wallet` — Multi-currency accounts, deposit requests, virtual cards, QR/internal P2P transfers, notifications
- `/packages` — Fixed-term digital investment packages (`$1,000–$10,000`, 6-month lock-in, 1% monthly yield, early redemption)
- `/investments` — Startup venture listings, equity/SAFE commitments (5%/5% fee model), matchmaking, investor tracking & PDF exports
- `/p2p` — Multi-rail peer-to-peer USDT buy/sell order board, automated escrow lock/release, chat rooms, reviews, merchant bonds (`$50`)
- `/otc` — Regional OTC desks (`$1,000` operator bond), quotes, commission split, Tbilisi cash counter trades & inquiry messaging
- `/gmt` — Cross-border remittance orders across global corridors with milestone tracker
- `/token` — `$AVR` early-access testnet faucet & ledger allocations
- `/withdrawals` — Monthly window payout requests & bank/crypto settlements
- `/tickets` — Client support helpdesk & threaded replies
- `/cms` — Dynamic sections, announcements/AI blog articles, automated news sync, inquiries, newsletter subscriptions
- `/upload` & `/uploads` — Dual filesystem/DB-persisted media storage (`branding`, `brochures`, `ai-covers`, `venture-assets`, `upi-qr`, plus token-protected `kyc` / `receipts`)
- `/ops-console` (configurable via `ADMIN_API_PATH`) — Non-obvious hardened Admin API prefix; legacy `/admin`, `/administrator`, `/wp-admin`, `/cpanel` return HTTP 404 and log `LEGACY_ADMIN_ROUTE_PROBE` into `AdminAuditLog`
- `/health` — Readiness/uptime probe

### Background Workers & External Integrations
- **Monthly Returns Scheduler (`returns.job.ts`):** `node-cron` automated yield calculation on the 1st of each calendar month.
- **On-Chain Deposit Monitor (`bscDepositMonitor.service.ts`):** Monitors BNB Smart Chain (`Chain ID 56`, BEP-20 USDT contract `0x55d398326f99059fF775485246999027B3197955`) across multiple Binance/PublicNode RPC endpoints with 12-confirmation verification.
- **Hybrid Email Delivery (`notification.provider.ts`):** Resend HTTPS API, Brevo HTTPS API, SendGrid HTTPS API, Custom HTTPS Webhook, Avora Self-Hosted HMAC-SHA256 Relay (`/mail-dispatch`), and SMTP (`587`/`465` fallback).
- **Automated Content & Market Sync:** `rate.service.ts` (FX/crypto feed + Zero-Loss Guard), `autoContent.service.ts`, `qaContent.service.ts`.

---

## 5. Database Architecture (`apps/server/prisma/schema.prisma`)

- **Database Engine:** **MySQL / MariaDB (InnoDB)** (`datasource db { provider = "mysql" }`)
- **ORM:** Prisma ORM `^6.4.1` (`prisma-client-js`)
- **Transactional Method:** Row-level pessimistic locking (`SELECT ... FOR UPDATE`), `decimal.js` financial precision, and append-only double-entry `LedgerJournal` / `LedgerEntry` records.

### Schema Models (43 Total)
- **Identity, Security & Compliance:** `User`, `RefreshToken`, `KycDocument`, `AdminAuditLog`, `UserNotification`
- **Wallets & Double-Entry Ledger:** `Wallet`, `WalletBalance`, `LedgerAccount`, `LedgerJournal`, `LedgerEntry`, `Transaction`, `DepositRequest`, `WithdrawalRequest`, `VirtualCard`
- **Fixed-Term Packages:** `InvestmentPackage`, `PackageReturn`
- **Exchange, P2P, OTC & Remittance:** `ExchangePair`, `ExchangeOrder`, `SwapRequest`, `P2POffer`, `P2POrder`, `P2PMessage`, `P2POnboardingApplication`, `P2PReview`, `OtcDesk`, `OtcQuote`, `OtcTrade`, `OtcMessage`, `OtcInquiry`, `OtcInquiryMessage`, `GlobalTransfer`
- **Venture Equity & Token:** `StartupListing`, `InvestmentCommitment`, `InvestmentWatchlist`, `InvestmentInquiry`, `TokenEarlyAccess`
- **CMS, Content & Support:** `CmsSetting`, `CmsSection`, `BlogPost`, `BlogNewsUpdate`, `Inquiry`, `SupportTicket`, `TicketReply`

---

## 6. Hosting, Containerization & CI/CD Pipeline

- **Frontend Production Hosting (Hostinger Shared Hosting):**
  - Build Script: `npm run build:hostinger` -> `scripts/build-hostinger.mjs` outputs `apps/web/out/` (`STATIC_EXPORT=true`).
  - GitHub Actions CI/CD: `.github/workflows/deploy-hostinger.yml` triggers on `push` to `main` and `workflow_dispatch`, runs `tsc --noEmit` + `npm run build:hostinger`, and uploads via **FTPS / FTP** (`SamKirkland/FTP-Deploy-Action@v4.3.5` with `security: loose`) or **SFTP** (`lftp` port `65002`), preserving `.well-known/` SSL renewal folders.
  - Web Server Layer: `hostinger/.htaccess` + `hostinger/mail-dispatch.php`.
- **Backend API Hosting (Render):**
  - `render.yaml`: Node service (`apps/server`), Singapore region, `npm install && npx prisma generate && npm run build`, health check `/api/v1/health`.
- **Containerized / VPS Deployment Option:**
  - `docker-compose.yml`: `nginx:1.27-alpine` reverse proxy, Express API container (`5000`), Next.js Standalone SSR container (`3000`), and persistent `uploads_data` volume.
  - `ecosystem.config.js`: PM2 cluster runtime option.
