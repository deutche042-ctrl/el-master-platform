import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

// Vercel builds the SPA on its own (see vercel.json + api/[...route].ts); the
// Cloudflare plugin is dropped there because it emits a Worker bundle into
// dist/<worker-name> and expects wrangler. VERCEL=1 is set by the platform.
const onVercel = process.env.VERCEL === "1";

export default defineConfig({
  plugins: [react(), tailwindcss(), ...(onVercel ? [] : [cloudflare()])],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "sentry",
              test: /node_modules[\\/]@sentry[\\/]/,
            },
            {
              name: "supabase",
              test: /node_modules[\\/]@supabase[\\/]/,
            },
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
            },
            {
              name: "query-vendor",
              test: /node_modules[\\/]@tanstack[\\/]/,
            },
            {
              name: "ui-vendor",
              test: /node_modules[\\/](@radix-ui|lucide-react|sonner|motion|canvas-confetti)[\\/]/,
            },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
