import type { NextConfig } from 'next';
import path from 'path';

const isStaticExport = process.env.STATIC_EXPORT === 'true';
const internalApiUrl =
  process.env.SERVER_URL ||
  process.env.INTERNAL_API_URL ||
  'https://digital-investment-wallet-platform.onrender.com';

const nextConfig: NextConfig = {
  ...(isStaticExport
    ? {
        output: 'export' as const,
        trailingSlash: true,
        images: {
          unoptimized: true,
        },
        experimental: {
          cpus: 2,
          workerThreads: false,
        },
      }
    : process.env.BUILD_STANDALONE
    ? {
        output: 'standalone' as const,
        outputFileTracingRoot: path.join(__dirname, '../../'),
      }
    : {}),
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  ...(!isStaticExport
    ? {
        async rewrites() {
          return [
            {
              source: '/api/v1/:path*',
              destination: `${internalApiUrl}/api/v1/:path*`,
            },
            {
              source: '/uploads/:path*',
              destination: `${internalApiUrl}/uploads/:path*`,
            },
          ];
        },
      }
    : {}),
};

export default nextConfig;
