import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/** Runs against a real D1 (SQLite) emulated by Wrangler, in memory. Needs no server. */
export default defineConfig({
  resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
