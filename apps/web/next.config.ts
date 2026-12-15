import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "@facility360/shared-types",
    "@facility360/permissions",
    "@facility360/tenancy",
    "@facility360/validation",
  ],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(self)",
          },
          // A strict CSP requires nonce-based script handling; tracked in
          // docs/AUTH_TOKEN_STORAGE_RISK.md migration plan.
        ],
      },
    ];
  },
};

export default nextConfig;
