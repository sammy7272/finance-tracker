import type { IncomingMessage, ServerResponse } from "node:http";
import { getRequestListener } from "@hono/node-server";
import { createClient } from "@libsql/client/web";
import { Hono } from "hono";
import { createApi } from "./api.ts";
import { openHosted } from "./hosted.ts";

/** Silt's API as a Vercel function. The pages themselves are plain files that Vercel serves. */
async function start() {
  const { SILT_PASSWORD: password = "", TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
  // Without these the site stays shut, rather than open to everyone.
  if (!url) throw new Error("No database is connected. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.");
  if (password.length < 12) throw new Error("Set SILT_PASSWORD to at least 12 characters.");
  return createApi(await openHosted(createClient({ url, authToken })), password);
}

let app: Promise<Hono> | undefined;

const listener = getRequestListener(async (request) => {
  app ??= start();
  try {
    return await (await app).fetch(request);
  } catch (error) {
    app = undefined;
    console.error(error);
    return Response.json({ error: "Silt isn't set up yet, or its database can't be reached. The reason is in the Vercel logs." }, { status: 503 });
  }
});

export default (request: IncomingMessage, response: ServerResponse) => listener(request, response);
