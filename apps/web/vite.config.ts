import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Only this computer can connect, because this server is only for development.
    host: "localhost",
    proxy: {
      "/account": "http://127.0.0.1:3000",
      "/sync/": "http://127.0.0.1:3000",
      "/coach/": "http://127.0.0.1:3000",
    },
  },
});
