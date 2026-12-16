import type { MetadataRoute } from 'next';
import { getAllPreRenderedBlogPosts, getAllStaticBlogSlugs } from '../lib/static-slugs';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.avorabank.com').replace(/\/+$/, '');
  const now = new Date();

  const staticPaths = [
    '/',
    '/blog/',
    '/announcements/',
    '/about/',
    '/how-it-works/',
    '/strategy/',
    '/security/',
    '/contact/',
    '/packages/',
    '/investments/',
    '/exchange/',
    '/p2p/',
    '/token/',
    '/transfer/',
    '/transfer/track/',
    '/buy-crypto/',
    '/legal/terms/',
    '/legal/privacy/',
    '/legal/risk/',
    '/legal/aml/',
  ];

  const entries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: `${siteUrl}${p}`,
    lastModified: now,
    changeFrequency: p === '/' || p === '/blog/' || p === '/announcements/' ? 'daily' : 'weekly',
    priority: p === '/' ? 1.0 : p === '/blog/' ? 0.9 : 0.7,
  }));

  const preRenderedPosts = getAllPreRenderedBlogPosts();
  const dateBySlug = new Map<string, Date>();
  for (const post of preRenderedPosts) {
    const parsed = post.publishedAt ? new Date(post.publishedAt) : null;
    if (parsed && !isNaN(parsed.getTime())) {
      dateBySlug.set(post.slug, parsed);
    }
  }

  const blogSlugs = getAllStaticBlogSlugs().filter((s) => s !== '_live');
  for (const slug of blogSlugs) {
    const postDate = dateBySlug.get(slug) || now;
    entries.push({
      url: `${siteUrl}/blog/${slug}/`,
      lastModified: postDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  return entries;
}
