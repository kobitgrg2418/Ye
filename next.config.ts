import type { NextConfig } from "next";

const DJANGO_URL = (process.env.DJANGO_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  env: {
    // Single source of truth for the timezone; exposed to client bundles so date helpers match the backend.
    NEXT_PUBLIC_APP_TIMEZONE: process.env.APP_TIMEZONE ?? "Asia/Kathmandu",
  },
  // The browser only ever talks to Next.js; /api/* is proxied to the Django backend.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${DJANGO_URL}/api/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
