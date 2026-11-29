import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Emit a self-contained server so the Docker image stays small and Bun can
  // run `.next/standalone/server.js` directly.
  output: 'standalone',
  // The scanners and SQLite are Node-only; keep them out of the client bundle.
  serverExternalPackages: ['node:sqlite'],
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
