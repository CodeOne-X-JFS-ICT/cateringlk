import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/productimg/:path*",
        destination: "http://localhost:5050/productimg/:path*",
      },
      {
        source: "/uploads/:path*",
        destination: "http://localhost:5050/uploads/:path*",
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/restaurant",
        destination: "/takeaway&delivery",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
