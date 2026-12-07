import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // DB tests share one database and integration.test.ts truncates it → run files one at a time (no cross-file races)
  test: { environment: "node", include: ["tests/**/*.test.ts"], fileParallelism: false },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
