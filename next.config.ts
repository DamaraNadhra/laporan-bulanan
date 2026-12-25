import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  serverExternalPackages: ["postgres"],
  outputFileTracingIncludes: {
    "/*": [
      "./drizzle/**/*",
      // The photo worker runs without being built, so nothing else tells Next which files it needs.
      "./workers/**/*",
      "./node_modules/onnxruntime-web/package.json",
      "./node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm}",
      "./node_modules/libheif-js/{package.json,wasm-bundle.js}",
      "./node_modules/libheif-js/libheif-wasm/libheif-bundle.js",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default config;
