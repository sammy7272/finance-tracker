// Lays the built app out the way Vercel expects it: https://vercel.com/docs/build-output-api
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";

const out = ".vercel/output";
const api = `${out}/functions/api.func`;
const json = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2));

rmSync(out, { recursive: true, force: true });
mkdirSync(api, { recursive: true });
cpSync("dist/client", `${out}/static`, { recursive: true });
cpSync("dist/vercel", api, { recursive: true });
json(`${api}/package.json`, { type: "module" });
// Mumbai, the closest place to Pakistan. The database should be there too.
json(`${api}/.vc-config.json`, { runtime: "nodejs24.x", handler: "vercel.js", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 30, regions: ["bom1"] });
json(`${out}/config.json`, {
  version: 3,
  routes: [
    {
      src: "/.*",
      headers: {
        "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
        "X-Robots-Tag": "noindex",
      },
      continue: true,
    },
    { src: "/assets/.*", headers: { "Cache-Control": "public, max-age=31536000, immutable" }, continue: true },
    { src: "/api(?:/.*)?", dest: "/api" },
    { handle: "filesystem" },
    { src: "/[^.]*", dest: "/index.html" },
  ],
});
