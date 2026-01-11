/**
 * Convex client configuration
 *
 * This file configures the Convex client for real-time database access.
 * The backend Convex functions are located in ../convex/ directory.
 */

export const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL || "";

if (!CONVEX_URL && typeof window !== "undefined") {
  console.warn("NEXT_PUBLIC_CONVEX_URL is not set. Convex features will not work.");
}
