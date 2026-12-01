import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  define: {
    // Vercel sets this for each build. It's empty for local builds.
    "import.meta.env.VERCEL_ENV": JSON.stringify(
      loadEnv(mode, ".", "VERCEL_ENV").VERCEL_ENV ?? "",
    ),
  },
  server: {
    // Only this computer can connect. Other devices could use the proxy to reach the API,
    // so don't change this until the API is ready to go online.
    host: "localhost",
    proxy: {
      "/account": "http://127.0.0.1:3000",
      "/sync/": "http://127.0.0.1:3000",
      "/coach/": "http://127.0.0.1:3000",
    },
  },
}));
