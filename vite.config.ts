import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

/* On Vercel the build renames index.html to shell.html so every page goes
   through the API function (live crawler text, see server/services/pages.ts). */
const SHELL = process.env.VERCEL ? "shell.html" : "index.html";
const DEV_API_TARGET = process.env.API_TARGET || "http://localhost:3001";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    /* Offline-first PWA. Caching policy:
       - PRECACHE the public portfolio shell + code (code is secret-free by
         design - Phase 1 keeps all credentials server-side).
       - NEVER cache /api/* (auth responses, IoT state), except the five public
         content reads below (network first, cache only offline); never serve the
         SPA shell for /terminal offline - the deck stays network-only.
       - Images are served directly by the browser/CDN - no SW caching to
         avoid stale cross-origin fetch failures. */
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["images/favicon.svg", "images/apple-touch-icon.png", "robots.txt"],
      manifest: {
        id: "/",
        name: "Ronit Baniya Gupta",
        short_name: "RowKneetLabs",
        description:
          "Computer engineering student in Pokhara, Nepal. Embedded systems, IoT and the software that controls them.",
        lang: "en",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: "#18181b",
        background_color: "#18181b",
        categories: ["portfolio", "productivity"],
        icons: [
          { src: "/images/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/images/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/images/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html}", "**/*.{woff2,svg}"],
        globIgnores: ["**/resume.pdf"],
        navigateFallback: `/${SHELL}`,
        manifestTransforms: [async (entries) => ({ manifest: entries.map((e) => (e.url === "index.html" ? { ...e, url: SHELL } : e)) })],
        navigateFallbackDenylist: [/^\/api\//, /^\/terminal$/, /^\/resume\.pdf$/],
        runtimeCaching: [
          {
            // public portfolio content only, so the installed app still opens offline;
            // admin, auth and device endpoints never match this
            urlPattern: ({ url }) => /^\/api\/(profile|projects|skills|experience|stats)$/.test(url.pathname),
            handler: "NetworkFirst",
            options: {
              cacheName: "portfolio-content",
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /\/resume\.pdf$/,
            handler: "CacheFirst",
            options: {
              cacheName: "resume",
              expiration: { maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: DEV_API_TARGET,
        changeOrigin: true,
      },
      // built live by the API from the CMS content
      "/resume.pdf": {
        target: DEV_API_TARGET,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
