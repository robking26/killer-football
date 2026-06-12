import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // Serve the Prem homepage at the root without changing the URL.
    return [{ source: "/", destination: "/prem" }];
  },
};

export default nextConfig;
