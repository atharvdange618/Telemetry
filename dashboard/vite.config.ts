import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Match the dashboard routes in vercel.json. Ingestion goes directly to the API.
      "^/backend/(?:me|logout|login/github(?:/callback)?|api/(?:tenants|stats|share-links|shared|export)(?:/[^?]*)?)(?:\\?|$)": {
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
