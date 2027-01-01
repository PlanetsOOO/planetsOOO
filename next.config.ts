import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js 16 blocks /_next/* from non-localhost origins in dev. Required for phone testing.
  allowedDevOrigins: ["192.168.0.219"],
  async headers() {
    return [
      {
        source: "/embed",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'self' https://x.com https://*.x.com https://twitter.com https://*.twitter.com",
          },
        ],
      },
      {
        source: "/embed/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'self' https://x.com https://*.x.com https://twitter.com https://*.twitter.com",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
