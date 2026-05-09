import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

const enablePWA = process.env.DISABLE_PWA !== "true";

export default defineConfig({
  plugins: [
    react(),
    ...(enablePWA
      ? [
          VitePWA({
            registerType: "autoUpdate",
            includeAssets: ["favicon.ico", "AP_police.png"],
            manifest: {
              name: "Smart Bandobust",
              short_name: "Bandobust",
              description: "Ananthapur District Police Duty Monitoring",
              theme_color: "#003087",
              background_color: "#003087",
              display: "standalone",
              orientation: "portrait",
              scope: "/",
              start_url: "/",
              icons: [
                { src: "AP_police.png", sizes: "192x192", type: "image/png" },
                { src: "AP_police.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
              ],
            },
            workbox: {
              globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
              runtimeCaching: [
                {
                  // OSM tile cache
                  urlPattern: /^https:\/\/[abc]\.tile\.openstreetmap\.org\/.*/i,
                  handler: "CacheFirst",
                  options: {
                    cacheName: "osm-tile-cache",
                    expiration: {
                      maxEntries: 500,
                      maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
                    },
                    cacheableResponse: { statuses: [0, 200] },
                  },
                },
                {
                  // API responses (network first, cache fallback)
                  urlPattern: /^https:\/\/backend-production-206f\.up\.railway\.app\/api\/.*/i,
                  handler: "NetworkFirst",
                  options: {
                    cacheName: "api-cache",
                    expiration: {
                      maxEntries: 100,
                      maxAgeSeconds: 5 * 60, // 5 min
                    },
                    cacheableResponse: { statuses: [0, 200] },
                  },
                },
              ],
            },
          }),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    extensions: [".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"],
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
      "/ws": {
        target: "ws://localhost:8000",
        ws: true,
        changeOrigin: true,
      },
    },
  },
  optimizeDeps: {
    include: ["leaflet", "leaflet.heat"],
    exclude: [],
  },
  define: {
    global: "globalThis",
  },
});
