import type { MetadataRoute } from 'next';
import { getAllStaticBlogSlugs } from '../lib/static-slugs';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.avorabank.com').replace(/\/+$/, '');
  const now = new Date();

  const staticPaths = [
    '/',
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
    '/blog/',
    '/announcements/',
    '/legal/terms/',
    '/legal/privacy/',
    '/legal/risk/',
    '/legal/aml/',
  ];

  const entries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: `${siteUrl}${p}`,
    lastModified: now,
    changeFrequency: p === '/' || p === '/blog/' || p === '/announcements/' ? 'daily' : 'weekly',
    priority: p === '/' ? 1.0 : 0.7,
  }));

  const blogSlugs = getAllStaticBlogSlugs().filter((s) => s !== '_live');
  for (const slug of blogSlugs) {
    entries.push({
      url: `${siteUrl}/blog/${slug}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.65,
    });
    entries.push({
      url: `${siteUrl}/announcements/${slug}/`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.65,
    });
  }

  return entries;
}
