import BlogPostDetailClient from './BlogPostDetailClient';
import { getStaticBlogParams } from '../../../lib/static-slugs';

export function generateStaticParams() {
  return getStaticBlogParams();
}

export default function BlogPostPage() {
  return <BlogPostDetailClient />;
}
