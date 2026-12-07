# Avora Bank — Frontend Migration from Vercel to Hostinger Shared Hosting (Non-Admin FTP/SFTP)

This guide covers building the static Next.js frontend export (`apps/web/out/`), connecting GitHub Actions CI/CD to a non-admin Hostinger FTP/SFTP account scoped to `public_html`, and cutting over DNS from Vercel without downtime.

---

## Architecture Overview

- **Frontend (`apps/web`)**: Exported as static HTML, CSS, JS, images, `sitemap.xml`, `robots.txt`, and Apache `.htaccess` rules via `npm run build:hostinger`.
- **Backend API (`apps/server`)**: Remains hosted on Render (`https://digital-investment-wallet-platform.onrender.com/api/v1`) and continues powering authentication, double-entry wallets, deposits/withdrawals, P2P escrow, OTC desks, global remittance, startup equity investments, contact inquiries (`/cms/inquiry`), newsletter (`/cms/newsletter`), and `/ops-vault-9x4k`.
- **Dynamic Blog & Announcement Slugs**: Existing CMS articles are pre-rendered into `blog/<slug>/index.html` and `announcements/<slug>/index.html` at build time. Newly published CMS articles created afterward resolve transparently via Apache fallback rewrite (`/blog/_live/index.html` and `/announcements/_live/index.html`) without requiring a redeploy.
- **Self-Hosted Mail Relay (`/mail-dispatch`)**: Converted from Vercel's Node runtime (`apps/web/src/app/mail-dispatch/route.ts`) to Hostinger's built-in PHP runtime (`hostinger/mail-dispatch.php`), routed cleanly via `.htaccess` without 301 POST redirects.

---

## 1. Local Verification Command

From the repository root:

```bash
npm run build:hostinger
```

What this script (`scripts/build-hostinger.mjs`) does:
1. Fetches published CMS blog slugs from your backend API (`NEXT_PUBLIC_API_URL`, falling back to local static posts + `_live` shell if unreachable).
2. Temporarily moves the Node-only `apps/web/src/app/mail-dispatch/route.ts` route aside so Next.js `output: 'export'` succeeds, then automatically restores it inside a `finally` block (even on errors or interrupts).
3. Runs `npx next build` inside `apps/web` with `STATIC_EXPORT=true`, `trailingSlash: true`, `images.unoptimized: true`, and `experimental.cpus: 2`.
4. Extracts any oversized inline `data:image/...` base64 images from generated HTML into `apps/web/out/images/exported-blogs/`.
5. Copies `hostinger/.htaccess` and `hostinger/mail-dispatch.php` into `apps/web/out/`.
6. Verifies all critical pages and outputs bundle stats.

Normal development and Node builds (`npm run dev:web`, `npm run build:web`) remain completely unchanged.

---

## 2. Credentials Needed from the Hostinger Account Owner

Because your GitHub/hosting setup is **non-admin**, ask the Hostinger account owner to create or share an FTP (or SFTP) account scoped to the website's `public_html` folder:

- **`FTP_SERVER`**: Hostinger FTP hostname or server IP (found in Hostinger *Files -> FTP Accounts*, e.g. `ftp.avorabank.com` or `185.x.x.x`).
- **`FTP_USERNAME`**: FTP username (e.g. `u123456789` for main account, or `u123456789.deploy` for a sub-FTP account).
- **`FTP_PASSWORD`**: FTP password for that account.
- **Confirm home directory**:
  - If the sub-FTP account is jailed directly to `public_html`, set `FTP_SERVER_DIR` to `/`.
  - If it logs into the account root above `public_html`, set `FTP_SERVER_DIR` to `/public_html/`.

---

## 3. GitHub Repository Setup (Required Secrets)

Open your GitHub repository:

**GitHub Repo -> `Settings` -> `Secrets and variables` -> `Actions` -> `New repository secret`**

### Required Secrets
| Secret Name | Example / Description |
| --- | --- |
| `FTP_SERVER` | Hostinger FTP hostname or IP (e.g. `185.x.x.x` or `ftp.avorabank.com`) |
| `FTP_USERNAME` | Hostinger FTP/SFTP username |
| `FTP_PASSWORD` | Hostinger FTP/SFTP password |

### Optional Deployment & Build Secrets
| Secret Name | Default / When to Set |
| --- | --- |
| `FTP_SERVER_DIR` | Defaults to `/`. Set `/public_html/` if using a main FTP account whose home directory is above `public_html`. |
| `FTP_PROTOCOL` | Defaults to `ftps`. Allowed values: `ftps`, `ftp`, `sftp`. |
| `FTP_PORT` | Defaults to `21` (`ftps`/`ftp`) or `65002` (`sftp`). |
| `NEXT_PUBLIC_API_URL` | Defaults to `https://digital-investment-wallet-platform.onrender.com/api/v1`. Override if backend URL changes. |
| `NEXT_PUBLIC_SITE_URL` | Defaults to `https://www.avorabank.com`. Used for `robots.txt` and `sitemap.xml`. |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Optional Razorpay public checkout key if overridden from default. |
| `EMAIL_USER` / `EMAIL_PASS` / `EMAIL_RELAY_SECRET` | Optional. If set, CI writes `mail-dispatch.env.php` (HTTP-blocked by `.htaccess`) so Hostinger PHP can relay `/mail-dispatch` emails for Render. *(Alternatively, configure Brevo or Resend HTTPS keys on Render.)* |

---

## 4. Activating the GitHub Actions CI/CD Pipeline

1. Every push to `main` triggers **`.github/workflows/deploy-hostinger.yml`** (`Deploy Static Frontend to Hostinger`).
2. Before secrets are added, pushes still run TypeScript checks and `npm run build:hostinger` verification cleanly, while skipping upload with a setup reminder in the job summary.
3. Once you add `FTP_SERVER`, `FTP_USERNAME`, and `FTP_PASSWORD`:
   - Open GitHub **Actions** -> **Deploy Static Frontend to Hostinger**.
   - Click **Run workflow** (or **Re-run all jobs**).
4. Wait for the green checkmark and ask the Hostinger owner to verify that `index.html`, `.htaccess`, `_next/`, `dashboard/`, etc. appeared in `public_html/`.

---

## 5. Backend Check & DNS Cutover (Ask Account/Domain Owner)

Before switching DNS away from Vercel:
1. **Verify Render Backend Env Vars** (`render.yaml` / Render Dashboard):
   - Ensure `CORS_ORIGIN` includes `https://www.avorabank.com,https://avorabank.com`
   - Ensure `CLIENT_URL` is `https://www.avorabank.com`
   - If using `/mail-dispatch` relay from Hostinger PHP, verify `EMAIL_PASS` / `EMAIL_RELAY_SECRET` match between Render and GitHub Secrets (or ensure Resend/Brevo HTTPS email API keys are active on Render).
2. **Switch DNS Records from Vercel to Hostinger**:
   - Wait until the first CI/CD deploy succeeds on Hostinger.
   - Update DNS `A` records for `@` (`avorabank.com`) and `www` (or `CNAME` `www` -> `avorabank.com`) to the **Hostinger Hosting IP** shown in Hostinger hPanel.
   - Ensure SSL (**Free SSL / Let's Encrypt**) is enabled for both `avorabank.com` and `www.avorabank.com` in Hostinger (`.htaccess` explicitly protects `.well-known/` so AutoSSL renews cleanly).
3. Once DNS propagates and Hostinger SSL is active, test login, dashboard, blog articles, `/contact`, and `/ops-vault-9x4k`, then you can pause/remove the Vercel frontend project.
