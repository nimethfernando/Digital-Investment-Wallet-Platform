import { notFound } from 'next/navigation';

/**
 * Predictable legacy /admin route is permanently retired.
 * Returns a generic 404 Not Found without redirecting to the secure admin entry point.
 */
export default function RetiredAdminRoute() {
  notFound();
}
