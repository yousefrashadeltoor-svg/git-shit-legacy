import type { NextConfig } from "next";

/**
 * Git Shit is a 100% client-side application: every GitHub call is made
 * directly from the browser with the token the user provides.
 *
 * The only reason a tiny /api/health route exists is the hosting platform
 * health probe. When STATIC_EXPORT=1 the app is exported as a static bundle
 * (that's what gets published to GitHub Pages).
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
const isStatic = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
  images: { unoptimized: true },
  trailingSlash: isStatic,
  ...(isStatic ? { output: "export" as const } : {}),
};

export default nextConfig;
