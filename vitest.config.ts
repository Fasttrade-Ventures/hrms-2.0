import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  esbuild: {
    jsx: "automatic",
  },
  test: {
    globals: true,
    environment: "node",
    include: ["packages/**/src/**/*.test.ts", "packages/**/src/**/*.spec.ts", "tests/**/*.test.ts"],
    server: {
      deps: {
        inline: ["@supabase/ssr", "web-push"],
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "apps/web/src"),
      react: path.resolve(__dirname, "apps/web/node_modules/react"),
      "react-dom": path.resolve(__dirname, "apps/web/node_modules/react-dom"),
      "react/jsx-runtime": path.resolve(__dirname, "apps/web/node_modules/react/jsx-runtime"),
      "react/jsx-dev-runtime": path.resolve(
        __dirname,
        "apps/web/node_modules/react/jsx-dev-runtime",
      ),
      "@hrms/domain": path.resolve(__dirname, "packages/domain/src/index.ts"),
      "@hrms/platform": path.resolve(__dirname, "packages/platform/src/index.ts"),
      "@hrms/testkit": path.resolve(__dirname, "packages/testkit/src/index.ts"),
      "@hrms/validation": path.resolve(__dirname, "packages/validation/src/index.ts"),
      "web-push": path.resolve(__dirname, "apps/web/node_modules/web-push"),
      "next/cache": path.resolve(__dirname, "tests/mocks/next-cache.ts"),
      "next/headers": path.resolve(__dirname, "tests/mocks/next-headers.ts"),
      "next/navigation": path.resolve(__dirname, "tests/mocks/next-navigation.ts"),
    },
  },
});
