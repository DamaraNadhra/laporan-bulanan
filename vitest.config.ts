import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/server-only.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "tests/database.ts",
    // Vitest leaves one processor free, which is half of the machine GitHub gives us.
    maxWorkers: "100%",
    testTimeout: 30_000,
    env: { STORAGE_DIR: path.join(os.tmpdir(), "laporan-bulanan-tests") },
  },
});
