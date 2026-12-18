import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const webRoot = fileURLToPath(new URL(".", import.meta.url));
const serverPort = process.env.PORT ?? "8787";
const apiTarget = `http://127.0.0.1:${serverPort}`;
const wsTarget = `ws://127.0.0.1:${serverPort}`;

export default defineConfig({
  root: webRoot,
  plugins: [react()],
  server: {
    // 127.0.0.1 by default; set WEB_HOST=0.0.0.0 (or use `npm run dev:lan`)
    // to make the UI reachable from other devices on the local network.
    host: process.env.WEB_HOST ?? "127.0.0.1",
    port: Number(process.env.WEB_PORT ?? 5173),
    proxy: {
      "/api": { target: apiTarget, changeOrigin: false },
      "/ws": { target: wsTarget, ws: true },
    },
  },
  build: {
    outDir: fileURLToPath(new URL("../dist/web", import.meta.url)),
    emptyOutDir: true,
  },
});
