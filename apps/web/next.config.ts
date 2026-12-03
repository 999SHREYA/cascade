import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enables a tiny Node server folder for Docker (`apps/web/.next/standalone`)
  output: "standalone",
  transpilePackages: ["@cascade/shared"],
  async rewrites() {
    const api = process.env.API_PROXY_URL ?? "http://localhost:3001";
    return [
      {
        source: "/api/:path*",
        destination: `${api}/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
