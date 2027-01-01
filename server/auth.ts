import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Queries } from "./db.ts";

const COOKIE = "__Host-silt";
const DAYS = 180;
const TRIES = 8;
const PAUSE = 15 * 60_000;

/** One password for the whole app. The cookie is signed with it, so changing the password signs every device out. */
export function createAuth(db: Queries, password: string) {
  const key = scryptSync(password, "silt session", 32);
  const sign = (text: string) => createHmac("sha256", key).update(text).digest();
  const same = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

  const signedIn = (c: Context) => {
    const [until = "", signature = ""] = (getCookie(c, COOKIE) ?? "").split(".");
    return Number(until) > Date.now() && same(Buffer.from(signature, "base64url"), sign(until));
  };

  const required: MiddlewareHandler = async (c, next) => (signedIn(c) ? next() : c.json({ error: "Sign in to see this." }, 401));

  async function signIn(c: Context, given: string) {
    // Vercel sets this header itself, so a visitor can't pretend to be someone else.
    const who = c.req.header("x-real-ip") ?? "unknown";
    const now = Date.now();
    await db.run("DELETE FROM wrong_passwords WHERE at < ?", [now - PAUSE]);
    const { n } = (await db.get<{ n: number }>("SELECT count(*) AS n FROM wrong_passwords WHERE who = ?", [who]))!;
    if (n >= TRIES) return c.json({ error: "Too many wrong passwords. Try again in 15 minutes." }, 429);
    // Comparing hashes of equal length gives nothing away about the real one.
    if (!same(sign(given), sign(password))) {
      await db.run("INSERT INTO wrong_passwords VALUES (?, ?)", [who, now]);
      return c.json({ error: "That password isn't right." }, 401);
    }
    const until = String(now + DAYS * 86_400_000);
    setCookie(c, COOKIE, `${until}.${sign(until).toString("base64url")}`, { path: "/", secure: true, httpOnly: true, sameSite: "Strict", maxAge: DAYS * 86_400 });
    return c.body(null, 204);
  }

  const signOut = (c: Context) => {
    deleteCookie(c, COOKIE, { path: "/", secure: true });
    return c.body(null, 204);
  };

  return { required, signIn, signOut };
}
