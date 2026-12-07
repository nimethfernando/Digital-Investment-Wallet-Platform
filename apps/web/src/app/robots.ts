import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.avorabank.com').replace(/\/+$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/ops-vault-9x4k',
          '/admin',
          '/administrator',
          '/dashboard',
          '/login',
          '/register',
          '/forgot-password',
          '/reset-password',
          '/change-password',
          '/verify-email',
          '/mail-dispatch',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
