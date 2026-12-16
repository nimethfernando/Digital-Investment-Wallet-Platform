import type { Metadata } from 'next';
import BlogPostDetailClient from './BlogPostDetailClient';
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
      title: 'Blog & Market Briefing | Avora Bank',
      robots: { index: false, follow: true },
    };
  }
  const post = getPreRenderedBlogBySlug(slug);
  if (!post) {
    return {
      title: 'Blogs & Announcements | Avora Bank',
      alternates: { canonical: `${siteUrl}/blog/${slug}/` },
    };
  }
  const canonicalUrl = `${siteUrl}/blog/${post.slug}/`;
  const ogImage = post.coverImage?.startsWith('http')
    ? post.coverImage
    : post.coverImage
    ? `${siteUrl}${post.coverImage.startsWith('/') ? '' : '/'}${post.coverImage}`
    : undefined;

  return {
    title: `${post.title} | Avora Bank`,
    description: post.excerpt,
    keywords: post.tags,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.excerpt,
      url: canonicalUrl,
      publishedTime: post.publishedAt,
      authors: [post.authorName],
      ...(ogImage ? { images: [{ url: ogImage, alt: post.title }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.excerpt,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const initialPost = getPreRenderedBlogBySlug(slug);
  const initialAllPosts = getAllPreRenderedBlogPosts();

  const jsonLd =
    initialPost && slug !== '_live'
      ? {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: initialPost.title,
          description: initialPost.excerpt,
          datePublished: initialPost.publishedAt,
          author: { '@type': 'Person', name: initialPost.authorName },
          publisher: { '@type': 'Organization', name: 'Avora Bank' },
          mainEntityOfPage: `${siteUrl}/blog/${initialPost.slug}/`,
          ...(initialPost.coverImage ? { image: initialPost.coverImage } : {}),
        }
      : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <BlogPostDetailClient
        initialPost={initialPost}
        initialAllPosts={initialAllPosts}
        basePath="/blog"
      />
    </>
  );
}
