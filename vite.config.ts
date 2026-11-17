import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const legacyUrbanPaths: Plugin = {
  name: "legacy-urban-paths",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const oldBase = "/environmental-monitoring";
      const path = (req.url || "").split("?")[0];
      if ((path === oldBase || path.startsWith(oldBase + "/")) && !path.startsWith(oldBase + "/api/")) {
        const suffix = (req.url || "").slice(oldBase.length);
        res.writeHead(308, { Location: "/urban-data-explorer" + (!suffix || suffix.startsWith("?") ? "/" : "") + suffix });
        res.end();
        return;
      }
      next();
    });
  },
};

export default defineConfig({
  base: "/urban-data-explorer/",
  plugins: [legacyUrbanPaths, react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/urban-data-explorer/api": {
        target: "http://127.0.0.1:5174",
        changeOrigin: true,
      },
      "/environmental-monitoring/api": {
        target: "http://127.0.0.1:5174",
        changeOrigin: true,
      },
    },
    watch: {
      usePolling: true,
      interval: 1000,
      awaitWriteFinish: {
        stabilityThreshold: 500,
        pollInterval: 100,
      },
    },
  },
});
