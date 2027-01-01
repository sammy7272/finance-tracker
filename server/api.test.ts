import assert from "node:assert/strict";
import { before, test } from "node:test";
import { createApi } from "./api.ts";
import { fillDemo } from "./demo.ts";
import { openFile } from "./sqlite.ts";
import { applyPlan, getMonth } from "./store.ts";

const db = await openFile(":memory:");
const api = createApi(db);
const own = { host: "localhost:4600", "content-type": "application/json" };
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = own) =>
  api.request(`/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });

let food: number;
before(async () => {
  await applyPlan(db, [{ name: "Food", kind: "estimated", amount: 3000 }], "2026-12");
  food = (await getMonth(db, "2026-12")).categories[0].id;
});

test("only pages served by this app get an answer", async () => {
  assert.equal((await call("GET", "/months/2026-12")).status, 200);
  assert.equal((await call("GET", "/months/2026-12", undefined, { host: "evil.example" })).status, 403);
  assert.equal((await call("GET", "/months/2026-12", undefined, { ...own, "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await call("GET", "/months/2026-12", undefined, { ...own, "sec-fetch-site": "same-site" })).status, 403);
  assert.equal((await call("POST", "/expenses", {}, { host: "localhost:4600", "content-type": "text/plain" })).status, 415);
});

test("bad input is explained", async () => {
  const good = { categoryId: food, amount: 100, spentOn: "2026-12-01" };
  for (const [change, message] of [
    [{ amount: 0 }, "Enter an amount above zero."],
    [{ spentOn: "2026-02-30" }, "Pick a date that exists."],
    [{ spentOn: "0026-12-27" }, "Check the year."],
    [{ categoryId: 999 }, "That category no longer exists. Pick another one."],
  ] as const) {
    const answer = await call("POST", "/expenses", { ...good, ...change });
    assert.equal(answer.status, 400);
    assert.equal(((await answer.json()) as { error: string }).error, message);
  }
  assert.equal((await call("GET", "/months/2026-13")).status, 400);
  assert.equal((await call("PATCH", "/settings", { currency: "RUPEES" })).status, 400);
  assert.equal((await call("GET", "/nothing")).status, 404);
});

test("an entry can be added, changed, found, deleted and brought back", async () => {
  const added = (await (await call("POST", "/expenses", { categoryId: food, amount: 2500, spentOn: "2026-12-10", description: "  Eggs  " })).json()) as { id: number; description: string };
  assert.equal(added.description, "Eggs");
  const changed = (await (await call("PATCH", `/expenses/${added.id}`, { amount: 2600 })).json()) as { amount: number; description: string };
  assert.deepEqual([changed.amount, changed.description], [2600, "Eggs"]);
  const found = async () => ((await (await call("GET", `/expenses?q=eggs&min=2600&categories=${food}&from=2026-12-01`)).json()) as { items: unknown[] }).items.length;
  assert.equal(await found(), 1);
  assert.equal((await call("DELETE", `/expenses/${added.id}`)).status, 204);
  assert.equal(await found(), 0);
  assert.equal((await call("POST", `/expenses/${added.id}/restore`, {})).status, 200);
  assert.equal(await found(), 1);
});

test("spreadsheets download", async () => {
  for (const path of ["/export/month/2026-12", "/export/year/2026", "/export/entries?q=eggs", "/export/entries?q=nothing-like-this"]) {
    const file = await call("GET", path);
    assert.equal(file.status, 200, path);
    assert.match(file.headers.get("content-disposition") ?? "", /\.xlsx"$/);
    assert.equal(Buffer.from(await file.arrayBuffer()).subarray(0, 2).toString(), "PK", path);
  }
});

test("the demo fills itself and never reaches into the future", async () => {
  const demo = await openFile(":memory:");
  await fillDemo(demo);
  const { n, latest } = (await demo.get<{ n: number; latest: string }>("SELECT count(*) AS n, max(spent_on) AS latest FROM expenses"))!;
  const now = new Date();
  assert.ok(n > 300);
  assert.ok(latest <= `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
});

test("with a password, nothing is readable until you sign in", async () => {
  const online = createApi(await openFile(":memory:"), "a long enough password");
  const ask = (method: string, path: string, headers: Record<string, string> = {}, body?: object) =>
    online.request(`/api${path}`, { method, headers: { host: "silt.example", "content-type": "application/json", "x-real-ip": "1.1.1.1", ...headers }, body: body && JSON.stringify(body) });
  const signIn = (password: string, ip = "1.1.1.1") => ask("POST", "/session", { "x-real-ip": ip }, { password });

  for (const path of ["/settings", "/months/2026-12", "/expenses", "/export/entries", "/nothing"]) assert.equal((await ask("GET", path)).status, 401, path);
  assert.equal((await ask("POST", "/plan", {}, {})).status, 401);

  const welcome = await signIn("a long enough password");
  assert.equal(welcome.status, 204);
  const set = welcome.headers.get("set-cookie")!;
  for (const part of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) assert.ok(set.includes(part), part);
  const cookie = set.split(";")[0];
  assert.equal((await ask("GET", "/settings", { cookie })).status, 200);
  assert.equal((await ask("GET", "/settings", { cookie, "sec-fetch-site": "cross-site" })).status, 403);

  const [until, signature] = cookie.split("=")[1].split(".");
  for (const forged of [`${Number(until) + 1}.${signature}`, `${until}.`, `${until}.AAAA`, "1.1"]) {
    assert.equal((await ask("GET", "/settings", { cookie: `__Host-silt=${forged}` })).status, 401, forged);
  }
  const other = createApi(await openFile(":memory:"), "a different password");
  assert.equal((await other.request("/api/settings", { headers: { cookie } })).status, 401);

  for (let i = 0; i < 8; i++) assert.equal((await signIn("guess")).status, 401);
  assert.equal((await signIn("a long enough password")).status, 429);
  assert.equal((await signIn("a long enough password", "2.2.2.2")).status, 204);
});
