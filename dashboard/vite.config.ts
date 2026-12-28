import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import { unwrapEval } from "./src/lib/unwrap-eval";
import { notFoundHtml } from "./src/lib/not-found-html";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    {
      name: "unwrap-map-eval",
      apply: "build",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("@react-jvectormap/core/dist/index.js")) {
          return { code: unwrapEval(code), map: null };
        }
      },
    },
    react(),
    tailwindcss(),
    {
      name: "emit-404-html",
      apply: "build",
      enforce: "post",
      generateBundle(_options, bundle) {
        const index = bundle["index.html"];
        if (index?.type !== "asset") this.error("index.html is missing from the build");
        this.emitFile({ type: "asset", fileName: "404.html", source: notFoundHtml(String(index.source)) });
      },
    },
  ],
  server: {
    proxy: {
      // Match the dashboard routes in vercel.json. Ingestion goes directly to the API.
      "^/backend/(?:me|logout|login/github(?:/callback)?|api/client-errors|api/(?:tenants|stats|share-links|shared|export)(?:/[^?]*)?)(?:\\?|$)": {
        target: process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3000",
        changeOrigin: true,
        rewrite: (url) => url.slice("/backend".length),
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
