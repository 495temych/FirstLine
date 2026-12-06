import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// BoardUI's source, vendored as it ships: see docs/DECISIONS.md.
const BOARDUI = [
  "src/components/**",
  "src/hooks/**",
  "src/styles/**",
  "src/utils/**",
];

// `--mode demo` builds the static demo: its only public files are the API
// snapshots in demo-data/ (backend/export_demo.py), it goes to dist-demo/ and
// it has no API to proxy to. See docs/DECISIONS.md.
export default defineConfig(({ mode }) => ({
  ...(mode === "demo"
    ? {
        publicDir: "demo-data",
        build: { outDir: "dist-demo", emptyOutDir: true },
      }
    : {}),
  plugins: [react(), tailwindcss()],
  resolve: {
    // node_modules can be a link out of iCloud, so paths must stay as they're written.
    preserveSymlinks: true,
    // "@/" is dashboard/src, as BoardUI's components import it.
    alias: {
      "@": fileURLToPath(new URL("src", import.meta.url)),
      "next/link": fileURLToPath(
        new URL("src/shims/next-link.tsx", import.meta.url),
      ),
      "next/image": fileURLToPath(
        new URL("src/shims/next-image.tsx", import.meta.url),
      ),
    },
  },
  server: {
    fs: { allow: [".."] },
    proxy: { "/api": process.env.API_URL ?? "http://127.0.0.1:8000" },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    css: false,
    coverage: {
      include: ["src/**"],
      exclude: [
        "src/main.tsx",
        "src/test-data.ts",
        "src/test-setup.ts",
        ...BOARDUI,
      ],
      thresholds: { statements: 80 },
    },
  },
}));
