import type { NextConfig } from 'next';

const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

const nextConfig: NextConfig = {
  distDir: isVercel ? '.next' : 'dist',
  allowedDevOrigins: [
    '**.run.app',
    '**.google.com',
    '**.googleusercontent.com',
    'localhost',
    '**.localhost',
    '127.0.0.1',
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
