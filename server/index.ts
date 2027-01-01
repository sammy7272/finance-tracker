import { exec } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { createApi } from "./api.ts";
import { projectRoot, setUp } from "./setup.ts";

const demo = process.argv.includes("--demo");
const open = process.argv.includes("--open");
const port = Number(process.env.PORT) || (demo ? 4601 : 4600);
const url = `http://localhost:${port}`;

const root = projectRoot(import.meta.dirname);
const client = join(root, "dist", "client");
const db = await setUp(root, demo);
const app = new Hono();

app.use(async (c, next) => {
  await next();
  c.header("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "same-origin");
});
app.route("/", createApi(db));
app.use("/assets/*", async (c, next) => {
  await next();
  if (c.res.ok) c.header("Cache-Control", "public, max-age=31536000, immutable");
});
app.use(serveStatic({ root: client }));
// Every page is the same document. An address that ends like a file name is a missing file, not a page.
app.get("*", async (c) => (/\.\w+$/.test(c.req.path) ? c.notFound() : c.html(await readFile(join(client, "index.html"), "utf8"))));

const openBrowser = () => {
  if (process.platform === "win32") exec(`start "" "${url}"`);
  else exec(`${process.platform === "darwin" ? "open" : "xdg-open"} "${url}"`);
};

// Listening on 127.0.0.1 keeps other devices on the network out.
const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port }, () => {
  console.log(`\n  Silt is running at ${url}${demo ? " with made-up entries. Nothing here is saved." : ""}`);
  console.log("  Keep this window open while you use it. Close it to stop.\n");
  if (open) openBrowser();
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") throw error;
  console.log(`\n  Port ${port} is already in use, so Silt is probably open in another window: ${url}\n`);
  if (open) openBrowser();
  process.exitCode = 1;
  db.close();
});

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => {
    server.close();
    db.close();
    process.exit(0);
  });
}
