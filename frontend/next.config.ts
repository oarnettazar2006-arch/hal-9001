import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    BUILD_TIME: new Date().toISOString(),
  },
  cacheComponents: true,
  // The API routes read frontend/lib/mocks/*.json at runtime when
  // NEXT_PUBLIC_USE_MOCKS=1: ship those files with the Vercel functions.
  outputFileTracingIncludes: {
    "/api/**": ["./lib/mocks/**/*.json"],
  },
  partialPrefetching: true,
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
