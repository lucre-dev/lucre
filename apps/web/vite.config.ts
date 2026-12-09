import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiTarget = process.env.LUCRE_DEV_API ?? "http://127.0.0.1:3030";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": apiTarget,
      "/v1": apiTarget,
    },
  },
});
