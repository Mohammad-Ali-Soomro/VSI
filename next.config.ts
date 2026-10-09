import type { NextConfig } from "next";
import { readEnv } from "./src/lib/env";

readEnv(process.env);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
