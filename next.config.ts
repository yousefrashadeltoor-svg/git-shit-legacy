import type { NextConfig } from "next";

/**
 * Normal builds (server runtime) keep the stateless OAuth proxy at /api/auth/*.
 * Setting NEXT_EXPORT=1 produces a fully static bundle for GitHub Pages: every page
 * is client-rendered, and PAT sign-in (plus a custom auth proxy) keeps working without a server.
 */
const isExport = process.env.NEXT_EXPORT === "1";
const basePath = process.env.NEXT_PAGES_BASE ?? "";

const nextConfig: NextConfig = isExport
  ? {
      output: "export",
      trailingSlash: true,
      basePath: basePath || undefined,
      assetPrefix: basePath || undefined,
      images: { unoptimized: true },
    }
  : {};

export default nextConfig;
