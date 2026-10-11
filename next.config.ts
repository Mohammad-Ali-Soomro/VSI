import type { NextConfig } from "next";
import { readEnv } from "./src/lib/env";

readEnv(process.env);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["pdfjs-dist", "mammoth", "fflate"],
  outputFileTracingIncludes: {
    "/api/businesses/*/sops": [
      "./scripts/sop-worker.mjs",
      "./node_modules/pdfjs-dist/**/*",
      "./node_modules/mammoth/**/*",
      "./node_modules/fflate/**/*",
    ],
  },
};

export default nextConfig;
