import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pure static export so Tauri v2 can bundle `out/` for desktop & mobile WebViews
  output: "export",
  images: {
    unoptimized: true,
  },
  webpack: (config, { isServer }) => {
    // sql.js optionally imports fs/path/crypto in Node; stub them in client bundles
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };
    }
    return config;
  },
};

export default nextConfig;
