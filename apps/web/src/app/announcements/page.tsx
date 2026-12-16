import type { Metadata } from 'next';
import BlogListingClient from '../blog/BlogListingClient';
import { getAllPreRenderedBlogPosts } from '../../lib/static-slugs';

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.avorabank.com').replace(/\/+$/, '');

export const metadata: Metadata = {
  title: 'Official Announcements & Platform Updates | Avora Bank',
  description:
    'Platform releases, liquidity desk notices, product updates, and official treasury announcements from Avora Bank.',
  alternates: {
    canonical: `${siteUrl}/blog/`,
  },
};

export default function AnnouncementsPage() {
  const initialPosts = getAllPreRenderedBlogPosts();
  return <BlogListingClient initialPosts={initialPosts} basePath="/announcements" />;
}
