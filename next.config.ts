import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  outputFileTracingIncludes: {
    "/api/card/[wallet]/[pos]": ["./src/app/api/card/fonts/**"],
  },
};

export default nextConfig;
