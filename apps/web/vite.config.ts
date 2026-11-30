import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Only this computer can connect. Other devices could use the proxy to reach the API,
    // so don't change this until sign-in is built.
    host: "localhost",
    proxy: {
      "/sync/": "http://127.0.0.1:3000",
      "/coach/": "http://127.0.0.1:3000",
    },
  },
});
