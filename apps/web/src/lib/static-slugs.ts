import { BLOG_POSTS_DATA } from './blog-data';

export function getHostingerExtraBlogSlugs(): string[] {
  const raw = process.env.HOSTINGER_BLOG_SLUGS;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((s) => String(s).trim()).filter(Boolean);
    }
  } catch {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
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
