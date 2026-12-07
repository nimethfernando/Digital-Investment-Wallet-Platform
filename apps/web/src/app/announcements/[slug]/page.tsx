import BlogPostDetailClient from '../../blog/[slug]/BlogPostDetailClient';
import { getStaticBlogParams } from '../../../lib/static-slugs';

export function generateStaticParams() {
  return getStaticBlogParams();
}

export default function AnnouncementDetailPage() {
  return <BlogPostDetailClient />;
}
