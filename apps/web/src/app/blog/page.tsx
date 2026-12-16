import type { Metadata } from 'next';
import BlogListingClient from './BlogListingClient';
import { getAllPreRenderedBlogPosts } from '../../lib/static-slugs';

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.avorabank.com').replace(/\/+$/, '');

export const metadata: Metadata = {
  title: 'Blogs & Institutional Announcements | Avora Bank',
  description:
    'Read institutional research papers, market insights, treasury governance updates, and official product announcements from Avora Bank.',
  alternates: {
    canonical: `${siteUrl}/blog/`,
  },
  openGraph: {
    type: 'website',
    title: 'Blogs & Institutional Announcements | Avora Bank',
    description:
      'Institutional research papers, market insights, and official announcements from Avora Bank.',
    url: `${siteUrl}/blog/`,
  },
};

export default function BlogListingPage() {
  const initialPosts = getAllPreRenderedBlogPosts();
  return <BlogListingClient initialPosts={initialPosts} basePath="/blog" />;
}
