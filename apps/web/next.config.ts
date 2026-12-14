import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "@facility360/shared-types",
    "@facility360/permissions",
    "@facility360/tenancy",
    "@facility360/validation",
  ],
};

export default nextConfig;
