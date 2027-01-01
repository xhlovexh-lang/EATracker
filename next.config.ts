import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep ISR on disk and bound the in-process copy on the 768 MiB VPS container.
  cacheMaxMemorySize: 24 * 1024 * 1024,
  serverExternalPackages: ["undici", "p-queue", "pg"],
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "shared.akamai.steamstatic.com",
      },
      {
        protocol: "https",
        hostname: "cdn.akamai.steamstatic.com",
      },
      {
        protocol: "https",
        hostname: "steamcdn-a.akamaihd.net",
      },
      {
        protocol: "https",
        hostname: "shared.fastly.steamstatic.com",
      },
    ],
  },
};

export default nextConfig;
