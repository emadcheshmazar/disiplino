import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The same bundle is served as a static site, an installable PWA and a
  // Capacitor WebView bundle, so no request-time server may be involved.
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
