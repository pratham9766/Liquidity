import type { NextConfig } from "next";
const config: NextConfig = {
  distDir: process.env.LIQUIDITY_NEXT_VERIFICATION === "1" ? ".next-verification" : ".next",
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
};
export default config;
