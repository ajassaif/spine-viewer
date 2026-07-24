import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Pin the workspace root; a stray lockfile in the parent directory would
  // otherwise be picked up for file tracing.
  outputFileTracingRoot: __dirname,
  async headers() {
    return [
      {
        // Vendored Spine runtimes are immutable, version-pinned assets.
        source: "/vendor/spine/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
