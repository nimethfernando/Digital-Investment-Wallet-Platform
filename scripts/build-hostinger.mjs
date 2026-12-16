import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const REPO_ROOT = path.resolve(__dirname, '..');
const WEB_DIR = path.join(REPO_ROOT, 'apps', 'web');
const OUT_DIR = path.join(WEB_DIR, 'out');
const NEXT_DIR = path.join(WEB_DIR, '.next');
const HOSTINGER_DIR = path.join(REPO_ROOT, 'hostinger');
const MAIL_DISPATCH_ROUTE = path.join(WEB_DIR, 'src', 'app', 'mail-dispatch', 'route.ts');
const BACKUP_DIR = path.join(WEB_DIR, '.hostinger-build-backup');
const BACKUP_MAIL_DISPATCH = path.join(BACKUP_DIR, 'mail-dispatch.route.ts');
const BLOGS_CACHE_FILE = path.join(WEB_DIR, 'src', 'lib', '.hostinger-blogs-cache.json');

const DEFAULT_API_URL = 'https://digital-investment-wallet-platform.onrender.com/api/v1';

async function fetchPublishedBlogs(apiBaseUrl) {
  const endpoint = `${apiBaseUrl.replace(/\/+$/, '')}/cms/blogs?limit=500`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const list = Array.isArray(data?.blogs) ? data.blogs : [];
    const slugs = list.map((b) => String(b?.slug || '').trim()).filter(Boolean);
    console.log(`[build:hostinger] Fetched ${slugs.length} live CMS blogs for SEO static pre-rendering from ${endpoint}`);
    return { slugs, blogs: list };
  } catch (err) {
    console.warn(
      `[build:hostinger] Live CMS blog fetch skipped (${err?.message || err}); falling back to local static posts + _live fallback.`
    );
    return { slugs: [], blogs: [] };
  } finally {
    clearTimeout(timer);
  }
}

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function extractInlineBase64Images(outDir) {
  const exportImagesDir = path.join(outDir, 'images', 'exported-blogs');
  const htmlFiles = walkFiles(outDir).filter((f) => f.endsWith('.html'));
  const dataUriRegex = /data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,([A-Za-z0-9+/=\s]{10240,})/gi;

  let extractedCount = 0;
  let savedBytes = 0;

  for (const htmlFile of htmlFiles) {
    let html = fs.readFileSync(htmlFile, 'utf8');
    let modified = false;

    html = html.replace(dataUriRegex, (_match, rawMime, rawB64) => {
      const cleanB64 = String(rawB64).replace(/\s+/g, '');
      const buf = Buffer.from(cleanB64, 'base64');
      if (buf.length < 8192) return _match;

      fs.mkdirSync(exportImagesDir, { recursive: true });
      const extMap = {
        png: 'png',
        jpeg: 'jpg',
        jpg: 'jpg',
        webp: 'webp',
        'svg+xml': 'svg',
      };
      const ext = extMap[String(rawMime).toLowerCase()] || 'png';
      const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
      const fileName = `cover-${hash}.${ext}`;
      const targetPath = path.join(exportImagesDir, fileName);

      if (!fs.existsSync(targetPath)) {
        fs.writeFileSync(targetPath, buf);
      }

      extractedCount += 1;
      savedBytes += _match.length;
      modified = true;
      return `/images/exported-blogs/${fileName}`;
    });

    if (modified) {
      fs.writeFileSync(htmlFile, html, 'utf8');
    }
  }

  if (extractedCount > 0) {
    console.log(
      `[build:hostinger] Extracted ${extractedCount} inline base64 images into /images/exported-blogs/ (saved ${(savedBytes / (1024 * 1024)).toFixed(2)} MB across static HTML).`
    );
  }
}

function removeIfExists(targetPath) {
  if (fs.existsSync(targetPath)) {
    fs.rmSync(targetPath, { recursive: true, force: true });
  }
}

function restoreBuildState() {
  removeIfExists(BLOGS_CACHE_FILE);
  if (fs.existsSync(BACKUP_MAIL_DISPATCH)) {
    fs.mkdirSync(path.dirname(MAIL_DISPATCH_ROUTE), { recursive: true });
    fs.copyFileSync(BACKUP_MAIL_DISPATCH, MAIL_DISPATCH_ROUTE);
    removeIfExists(BACKUP_DIR);
    console.log('[build:hostinger] Restored server-only route: apps/web/src/app/mail-dispatch/route.ts');
  } else {
    removeIfExists(BACKUP_DIR);
  }
}

process.on('SIGINT', () => {
  restoreBuildState();
  process.exit(130);
});
process.on('SIGTERM', () => {
  restoreBuildState();
  process.exit(143);
});

async function main() {
  const startedAt = Date.now();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL;

  console.log('[build:hostinger] Preparing clean static export build for Hostinger Shared Hosting...');

  const { slugs: extraSlugs, blogs: liveBlogs } = await fetchPublishedBlogs(apiUrl);
  if (liveBlogs.length > 0) {
    fs.writeFileSync(BLOGS_CACHE_FILE, JSON.stringify(liveBlogs), 'utf8');
  } else {
    removeIfExists(BLOGS_CACHE_FILE);
  }

  // Move Next.js API route handlers aside temporarily because `output: 'export'` rejects route handlers
  if (fs.existsSync(MAIL_DISPATCH_ROUTE)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    fs.copyFileSync(MAIL_DISPATCH_ROUTE, BACKUP_MAIL_DISPATCH);
    fs.rmSync(MAIL_DISPATCH_ROUTE, { force: true });
    console.log('[build:hostinger] Temporarily excluded Node-only mail-dispatch/route.ts for static export.');
  }

  try {
    removeIfExists(OUT_DIR);
    removeIfExists(NEXT_DIR);

    const buildEnv = {
      ...process.env,
      STATIC_EXPORT: 'true',
      NEXT_PUBLIC_API_URL: apiUrl,
      HOSTINGER_BLOG_SLUGS: JSON.stringify(extraSlugs),
    };

    execSync('npx next build', {
      cwd: WEB_DIR,
      env: buildEnv,
      stdio: 'inherit',
    });

    if (!fs.existsSync(OUT_DIR)) {
      throw new Error(`Expected static export directory not found at ${OUT_DIR}`);
    }

    extractInlineBase64Images(OUT_DIR);

    // Bundle Hostinger Apache config and PHP email relay handler into apps/web/out/
    const htaccessSrc = path.join(HOSTINGER_DIR, '.htaccess');
    const phpRelaySrc = path.join(HOSTINGER_DIR, 'mail-dispatch.php');

    if (fs.existsSync(htaccessSrc)) {
      fs.copyFileSync(htaccessSrc, path.join(OUT_DIR, '.htaccess'));
    } else {
      throw new Error(`Missing ${htaccessSrc}`);
    }

    if (fs.existsSync(phpRelaySrc)) {
      fs.copyFileSync(phpRelaySrc, path.join(OUT_DIR, 'mail-dispatch.php'));
    }

    // Verify essential exported pages exist
    const requiredFiles = [
      'index.html',
      '404.html',
      '.htaccess',
      'mail-dispatch.php',
      'robots.txt',
      'sitemap.xml',
      path.join('dashboard', 'index.html'),
      path.join('login', 'index.html'),
      path.join('register', 'index.html'),
      path.join('p2p', 'index.html'),
      path.join('exchange', 'index.html'),
      path.join('packages', 'index.html'),
      path.join('investments', 'index.html'),
      path.join('transfer', 'index.html'),
      path.join('contact', 'index.html'),
      path.join('ops-vault-9x4k', 'index.html'),
      path.join('blog', 'index.html'),
      path.join('blog', '_live', 'index.html'),
      path.join('announcements', 'index.html'),
      path.join('announcements', '_live', 'index.html'),
    ];

    const missing = requiredFiles.filter((rel) => !fs.existsSync(path.join(OUT_DIR, rel)));
    if (missing.length > 0) {
      throw new Error(`Static export verification failed. Missing files in out/: ${missing.join(', ')}`);
    }

    const allFiles = walkFiles(OUT_DIR);
    let totalBytes = 0;
    let largestHtml = { name: '', bytes: 0 };
    for (const f of allFiles) {
      const st = fs.statSync(f);
      totalBytes += st.size;
      if (f.endsWith('.html') && st.size > largestHtml.bytes) {
        largestHtml = { name: path.relative(OUT_DIR, f), bytes: st.size };
      }
    }

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log('');
    console.log('[build:hostinger] Static export completed cleanly!');
    console.log(`  Output folder : ${path.relative(REPO_ROOT, OUT_DIR)}`);
    console.log(`  Total files   : ${allFiles.length}`);
    console.log(`  Bundle size   : ${(totalBytes / (1024 * 1024)).toFixed(2)} MB`);
    console.log(`  Largest HTML  : ${largestHtml.name} (${(largestHtml.bytes / 1024).toFixed(1)} KB)`);
    console.log(`  Build time    : ${elapsedSec}s`);
  } finally {
    restoreBuildState();
  }
}

main().catch((err) => {
  console.error('[build:hostinger] FAILED:', err?.message || err);
  process.exit(1);
});
