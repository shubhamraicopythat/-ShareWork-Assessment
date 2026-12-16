import type { NextConfig } from "next";

const configuredApiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/$/, "") ?? "";
const backendBase = configuredApiBase || (process.env.NODE_ENV === "development" ? "http://localhost:5000" : "");

if (!backendBase) {
  throw new Error("NEXT_PUBLIC_API_BASE_URL is required for a production build.");
}

const nextConfig: NextConfig = {
  /* Canonical API is sharework-backend (NEXT_PUBLIC_API_BASE_URL). src/app/api is frozen. */
  reactCompiler: true,
  allowedDevOrigins: ['192.168.0.109', 'localhost:3000', '127.0.0.1:3000'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
