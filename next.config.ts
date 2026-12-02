import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The app is mounted under /links on kind365.app. The base path keeps the
  // assets and API routes inside that prefix, so the Worker route
  // (kind365.app/links*) covers them too — otherwise /_next/* would fall
  // through to the main kind365 site.
  basePath: "/links",
};

export default nextConfig;