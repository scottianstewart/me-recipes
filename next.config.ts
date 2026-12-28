import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets an open tab notice that a newer version is out.
  env: { BUILD: process.env.VERCEL_GIT_COMMIT_SHA || "local" },
};

export default nextConfig;
