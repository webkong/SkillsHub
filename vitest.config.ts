import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
  test: {
    globals: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      reportsDirectory: "./coverage",
      include: ["lib/**/*.ts", "app/api/**/*.ts", "cli/**/*.ts"],
      exclude: [
        "**/*.test.ts",
        "**/*.e2e.ts",
        "**/node_modules/**",
        "cli/dist/**",
      ],
    },
  },
});
