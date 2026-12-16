import type { Metadata } from 'next';
import BlogPostDetailClient from '../../blog/[slug]/BlogPostDetailClient';
import {
  getAllPreRenderedBlogPosts,
  getPreRenderedBlogBySlug,
  getStaticBlogParams,
} from '../../../lib/static-slugs';

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.avorabank.com').replace(/\/+$/, '');

export function generateStaticParams() {
  return getStaticBlogParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (slug === '_live') {
    return {
      title: 'Official Announcement | Avora Bank',
      robots: { index: false, follow: true },
    };
  }
  const post = getPreRenderedBlogBySlug(slug);
  if (!post) {
    return {
      title: 'Official Announcement | Avora Bank',
      alternates: { canonical: `${siteUrl}/blog/${slug}/` },
    };
  }
  return {
    title: `${post.title} | Avora Bank`,
    description: post.excerpt,
    keywords: post.tags,
    alternates: { canonical: `${siteUrl}/blog/${post.slug}/` },
  };
}

export default async function AnnouncementDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const initialPost = getPreRenderedBlogBySlug(slug);
  const initialAllPosts = getAllPreRenderedBlogPosts();

  return (
    <BlogPostDetailClient
      initialPost={initialPost}
      initialAllPosts={initialAllPosts}
      basePath="/announcements"
    />
  );
}
