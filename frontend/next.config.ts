import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    BUILD_TIME: new Date().toISOString(),
  },
  cacheComponents: true,
  // The API routes read frontend/lib/mocks/*.json at runtime when
  // NEXT_PUBLIC_USE_MOCKS=1, and the recorded real answers of
  // frontend/lib/api/replay/*.json when ECHO_MODE=replay or auto (O06):
  // ship those files with the Vercel functions.
  outputFileTracingIncludes: {
    "/api/**": ["./lib/mocks/**/*.json", "./lib/api/replay/**/*.json"],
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
