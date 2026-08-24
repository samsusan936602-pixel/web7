import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // next/image optimization requires a running server; disable for static export.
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
