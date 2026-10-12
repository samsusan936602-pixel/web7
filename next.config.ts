import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Keep external editorial images compatible with the Node-hosted storefront.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com"
      },
      {
        protocol: "https",
        hostname: "plus.unsplash.com"
      }
    ]
  }
};

export default nextConfig;
