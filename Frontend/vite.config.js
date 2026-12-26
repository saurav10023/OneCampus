import process from "node:process";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const preconnectApiPlugin = (apiUrl) => ({
  name: "preconnect-api",
  transformIndexHtml(html) {
    try {
      const origin = new URL(apiUrl).origin;
      return {
        html,
        tags: [
          { tag: "link", attrs: { rel: "dns-prefetch", href: origin }, injectTo: "head" },
          { tag: "link", attrs: { rel: "preconnect", href: origin, crossorigin: "" }, injectTo: "head" },
        ],
      };
    } catch {
      return html;
    }
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiUrl = (env.VITE_API_URL || process.env.VITE_API_URL || "").trim();

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(apiUrl ? [preconnectApiPlugin(apiUrl)] : []),
    ],
    build: {
      target: ["es2019", "safari13"],
      cssTarget: "safari13",
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ["react", "react-dom", "react-router-dom", "axios"],
            icons: ["lucide-react"],
          },
        },
      },
    },
  };
});
