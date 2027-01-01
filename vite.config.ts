import { getRequestListener } from "@hono/node-server";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { type Plugin, defineConfig } from "vite";
import type { DB } from "./server/db.ts";

/** While developing, the API runs inside Vite. One command starts everything and server edits reload too. */
function api(): Plugin {
  let db: Promise<DB> | undefined;
  return {
    name: "silt-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        if (!request.url?.startsWith("/api/")) return next();
        try {
          const { setUp } = await server.ssrLoadModule("/server/setup.ts");
          const { createApi } = await server.ssrLoadModule("/server/api.ts");
          db ??= setUp(import.meta.dirname, server.config.mode === "demo") as Promise<DB>;
          await getRequestListener(createApi(await db).fetch)(request, response);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

/** "vite build --ssr server/vercel.ts --mode vercel" puts the hosted API in one file, with everything it needs. */
export default defineConfig(({ isSsrBuild, mode }) => ({
  plugins: [react(), tailwindcss(), api()],
  server: { host: "127.0.0.1", port: 4600, strictPort: true },
  build: {
    outDir: !isSsrBuild ? "dist/client" : mode === "vercel" ? "dist/vercel" : "dist/server",
    emptyOutDir: true,
    target: isSsrBuild ? "node22" : "es2024",
    copyPublicDir: !isSsrBuild,
  },
  ssr: { noExternal: mode === "vercel" || undefined },
}));
