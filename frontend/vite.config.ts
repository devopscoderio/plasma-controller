// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";

// The proxy reads PLASMA_DEVICES, PLASMA_ALLOWED_HOSTS and PLASMA_ACCESS_KEY from process.env.
// Vite only exposes VITE_* variables, so load the PLASMA_* ones from .env for `npm run dev` and
// `npm run preview`. Variables already set in the environment (Docker, Kubernetes) win.
for (const [key, value] of Object.entries(loadEnv(process.env["NODE_ENV"] ?? "development", process.cwd(), "PLASMA_"))) {
  process.env[key] ??= value;
}

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
