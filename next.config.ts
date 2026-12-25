import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // The homepage is the Daily Challenge, served at the root without changing
    // the URL. The full multiplayer game still lives at /prem, /killer, etc.
    return [{ source: "/", destination: "/daily" }];
  },
};

export default nextConfig;
