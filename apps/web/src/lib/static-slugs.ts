import fs from 'node:fs';
import path from 'node:path';
import {
  BLOG_POSTS_DATA,
  BlogPostItem,
  ExtendedBlogPost,
  LiveHighlight,
  appendCacheParam,
  DEFAULT_BLOG_FALLBACK_COVER,
  mapApiBlogToPostItem,
} from './blog-data';

function resolveServerBuildMediaUrl(url?: string | null): string {
  if (!url) return '';
  let clean = String(url).trim();
  if (/^(data:|blob:|https?:\/\/)/i.test(clean)) return clean;
  if (!clean.startsWith('/')) clean = `/${clean}`;
  if (
    clean.startsWith('/images/') ||
    clean.startsWith('/downloads/') ||
    clean.startsWith('/logo-') ||
    clean.startsWith('/avora-') ||
    clean.startsWith('/favicon') ||
    clean === '/icon.png' ||
    clean === '/apple-touch-icon.png'
  ) {
    return clean;
  }
  const rawApi = process.env.NEXT_PUBLIC_API_URL || 'https://digital-investment-wallet-platform.onrender.com/api/v1';
  const backendBase = rawApi.includes('localhost') || rawApi.includes('127.0.0.1')
    ? 'https://digital-investment-wallet-platform.onrender.com'
    : rawApi.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
  if (clean.startsWith('/api/v1/uploads/')) {
    clean = clean.slice('/api/v1'.length);
  }
  return `${backendBase}${clean}`;
}

let cachedRawBlogs: any[] | null = null;

function loadCachedRawApiBlogs(): any[] {
  if (cachedRawBlogs !== null) return cachedRawBlogs;
  const candidates = [
    path.join(process.cwd(), 'src', 'lib', '.hostinger-blogs-cache.json'),
    path.join(process.cwd(), 'apps', 'web', 'src', 'lib', '.hostinger-blogs-cache.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
        if (Array.isArray(parsed)) {
          cachedRawBlogs = parsed;
          return cachedRawBlogs;
        }
      }
    } catch {}
  }
  cachedRawBlogs = [];
  return cachedRawBlogs;
}

export function getHostingerExtraBlogSlugs(): string[] {
  const raw = process.env.HOSTINGER_BLOG_SLUGS;
  const slugs: string[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        slugs.push(...parsed.map((s) => String(s).trim()).filter(Boolean));
      }
    } catch {
      slugs.push(
        ...raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );
    }
  }
  for (const b of loadCachedRawApiBlogs()) {
    if (b?.slug) slugs.push(String(b.slug).trim());
  }
  return slugs;
}

export function getAllStaticBlogSlugs(): string[] {
  const set = new Set<string>(['_live']);
  for (const post of BLOG_POSTS_DATA) {
    if (post.slug) set.add(post.slug);
  }
  for (const extra of getHostingerExtraBlogSlugs()) {
    set.add(extra);
  }
  return Array.from(set);
}

export function getStaticBlogParams(): Array<{ slug: string }> {
  return getAllStaticBlogSlugs().map((slug) => ({ slug }));
}

export function getAllPreRenderedBlogPosts(): BlogPostItem[] {
  const cachedRaw = loadCachedRawApiBlogs();
  const bySlug = new Map<string, BlogPostItem>();
  for (const raw of cachedRaw) {
    if (raw?.slug && raw.isPublished !== false) {
      bySlug.set(String(raw.slug), mapApiBlogToPostItem(raw, resolveServerBuildMediaUrl));
    }
  }
  for (const staticPost of BLOG_POSTS_DATA) {
    if (!bySlug.has(staticPost.slug)) {
      bySlug.set(staticPost.slug, staticPost);
    }
  }
  return Array.from(bySlug.values());
}

export function getPreRenderedBlogBySlug(slug: string): ExtendedBlogPost | null {
  if (!slug || slug === '_live') return null;
  const cachedRaw = loadCachedRawApiBlogs();
  const foundApi = cachedRaw.find((b) => String(b?.slug || '') === slug);
  if (foundApi) {
    const base = mapApiBlogToPostItem(foundApi, resolveServerBuildMediaUrl);
    let parsedHighlights: LiveHighlight[] = [];
    try {
      if (typeof foundApi.highlights === 'string') {
        const arr = JSON.parse(foundApi.highlights);
        if (Array.isArray(arr)) parsedHighlights = arr;
      } else if (Array.isArray(foundApi.highlights)) {
        parsedHighlights = foundApi.highlights;
      }
    } catch {}
    let parsedBannerMeta: any = null;
    try {
      if (typeof foundApi.bannerData === 'string') {
        parsedBannerMeta = JSON.parse(foundApi.bannerData);
      }
    } catch {}
    const cacheTag =
      foundApi.lastNewsSync || foundApi.updatedAt
        ? `?t=${new Date(foundApi.lastNewsSync || foundApi.updatedAt).getTime()}`
        : '';
    const rawMeme = resolveServerBuildMediaUrl(foundApi.memeUrl);
    return {
      ...base,
      coverImage: base.coverImage || DEFAULT_BLOG_FALLBACK_COVER,
      ticker: foundApi.ticker || null,
      lastPrice: foundApi.lastPrice || null,
      priceChange: foundApi.priceChange || null,
      lastNewsSync: foundApi.lastNewsSync || null,
      autoTrackNews: Boolean(foundApi.autoTrackNews),
      memeUrl: rawMeme ? (rawMeme.endsWith('.svg') ? appendCacheParam(rawMeme, cacheTag) : rawMeme) : null,
      bannerMeta: parsedBannerMeta,
      highlights: parsedHighlights,
      newsUpdates: Array.isArray(foundApi.newsUpdates) ? foundApi.newsUpdates : [],
    };
  }
  return BLOG_POSTS_DATA.find((b) => b.slug === slug) || null;
}
