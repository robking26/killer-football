import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // Serve the homepage at the root without changing the URL (no redirect),
    // so a custom domain like footballkiller.com stays clean.
    return [{ source: "/", destination: "/killer/test" }];
  },
};

export default nextConfig;
