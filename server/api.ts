import { type Context, Hono } from "hono";
import { z } from "zod";
import { isDate, isLikely, isMonth } from "../shared/dates.ts";
import { SORTS } from "../shared/types.ts";
import { createAuth } from "./auth.ts";
import type { DB } from "./db.ts";
import { entriesWorkbook, monthWorkbook, yearWorkbook } from "./excel.ts";
import * as store from "./store.ts";

const LARGEST = 99_999_999_999;
const amount = z.int("Enter an amount.").min(1, "Enter an amount above zero.").max(LARGEST, "That amount is too large.");
const planned = z.int("Enter an amount.").min(0, "A plan can't be below zero.").max(LARGEST, "That amount is too large.");
const month = z.string().refine(isMonth, "Pick a month.");
const date = z.string().refine(isDate, "Pick a date that exists.");
const id = z.coerce.number().int().positive();
const name = z.string().trim().min(1, "Give the category a name.").max(60, "Keep the name under 60 characters.");
const kind = z.enum(["fixed", "estimated"]);

const expense = z.object({
  categoryId: z.int("Pick a category."),
  amount,
  description: z.string().trim().max(300, "Keep the description under 300 characters.").default(""),
  spentOn: date.refine(isLikely, "Check the year."),
});
const category = z.object({ name, kind, color: z.string().regex(/^#[0-9a-f]{6}$/).optional(), planned: planned.optional(), month });
const planLines = z.object({ month, lines: z.array(z.object({ name, kind, amount: planned })).min(1, "There is nothing to add yet.").max(200) });
const settings = z.object({ currency: z.enum(Intl.supportedValuesOf("currency") as [string, ...string[]]) });

const filter = z.object({
  q: z.string().trim().max(200).optional(),
  from: date.optional(),
  to: date.optional(),
  categories: z.string().transform((list) => list.split(",").map(Number)).pipe(z.array(z.int()).max(200)).optional(),
  min: z.coerce.number().int().min(0).optional(),
  max: z.coerce.number().int().min(0).optional(),
  sort: z.enum(SORTS).optional(),
});

const body = async <T extends z.ZodType>(c: Context, shape: T): Promise<z.output<T>> => shape.parse(await c.req.json().catch(() => null));
const given = <T extends object>(values: T) => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) as Partial<T>;

/** Requests made by other websites are turned away. */
function isOwnPage(c: Context): boolean {
  const site = c.req.header("sec-fetch-site");
  return !site || site === "same-origin" || site === "none";
}

const isThisComputer = (c: Context) => /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(c.req.header("host") ?? "");

/** Without a password, only this computer gets an answer. With one, anyone who signs in does. */
export function createApi(db: DB, password?: string) {
  const api = new Hono().basePath("/api");

  api.use(async (c, next) => {
    if (!isOwnPage(c) || (!password && !isThisComputer(c))) return c.json({ error: "Only Silt itself can read this." }, 403);
    const writes = !["GET", "HEAD", "DELETE"].includes(c.req.method);
    if (writes && !c.req.header("content-type")?.startsWith("application/json")) return c.json({ error: "Send JSON." }, 415);
    await next();
    c.header("Cache-Control", "no-store");
  });

  api.onError((error, c) => {
    if (error instanceof z.ZodError) return c.json({ error: error.issues[0].message, field: error.issues[0].path.join(".") }, 400);
    if (error instanceof store.Problem) return c.json({ error: error.message }, error.status);
    console.error(error);
    return c.json({ error: "Something went wrong while saving. Try again, and check the window Silt is running in if it keeps happening." }, 500);
  });

  if (password) {
    const { required, signIn, signOut } = createAuth(db, password);
    api.post("/session", async (c) => signIn(c, (await body(c, z.object({ password: z.string().max(200) }))).password));
    api.delete("/session", signOut);
    api.use(required);
  }

  api.get("/settings", async (c) => c.json(await store.getSettings(db)));
  api.patch("/settings", async (c) => c.json(await store.changeSettings(db, await body(c, settings))));

  api.get("/months/:month", async (c) => c.json(await store.getMonth(db, month.parse(c.req.param("month")))));
  api.get("/years/:year", async (c) => c.json(await store.getYear(db, z.coerce.number().int().min(1900).max(9999).parse(c.req.param("year")))));

  api.get("/expenses", async (c) => {
    const { offset } = z.object({ offset: z.coerce.number().int().min(0).default(0) }).parse(c.req.query());
    return c.json(await store.listExpenses(db, filter.parse(c.req.query()), offset));
  });
  api.get("/expenses/summary", async (c) => c.json(await store.summarise(db, filter.parse(c.req.query()))));
  api.post("/expenses", async (c) => c.json(await store.addExpense(db, await body(c, expense)), 201));
  api.patch("/expenses/:id", async (c) => {
    const change = given(await body(c, expense.extend({ description: expense.shape.description.unwrap() }).partial()));
    return c.json(await store.changeExpense(db, id.parse(c.req.param("id")), change));
  });
  api.delete("/expenses/:id", async (c) => {
    await store.deleteExpense(db, id.parse(c.req.param("id")));
    return c.body(null, 204);
  });
  api.post("/expenses/:id/restore", async (c) => c.json(await store.restoreExpense(db, id.parse(c.req.param("id")))));

  api.get("/budgets/:month", async (c) => c.json(await store.getBudget(db, month.parse(c.req.param("month")))));
  api.post("/categories", async (c) => {
    const { month: from, ...input } = await body(c, category);
    return c.json(await store.addCategory(db, input, from), 201);
  });
  api.put("/categories/order", async (c) => {
    await store.orderCategories(db, (await body(c, z.object({ ids: z.array(z.int()).max(500) }))).ids);
    return c.body(null, 204);
  });
  api.patch("/categories/:id", async (c) => {
    const { month: from, ...change } = await body(c, category.partial().required({ month: true }));
    return c.json(await store.changeCategory(db, id.parse(c.req.param("id")), given(change), from));
  });
  api.delete("/categories/:id", async (c) => {
    const moveTo = c.req.query("moveTo");
    await store.deleteCategory(db, id.parse(c.req.param("id")), moveTo === undefined ? undefined : id.parse(moveTo));
    return c.body(null, 204);
  });
  api.post("/plan", async (c) => {
    const { month: from, lines } = await body(c, planLines);
    return c.json(await store.applyPlan(db, lines, from));
  });

  const spreadsheet = (c: Context, file: Uint8Array<ArrayBuffer>, called: string) =>
    c.body(file, 200, {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${called}.xlsx"`,
    });
  api.get("/export/month/:month", async (c) => {
    const of = month.parse(c.req.param("month"));
    return spreadsheet(c, await monthWorkbook(db, of), `expenses-${of}`);
  });
  api.get("/export/year/:year", async (c) => {
    const of = z.coerce.number().int().min(1900).max(9999).parse(c.req.param("year"));
    return spreadsheet(c, await yearWorkbook(db, of), `expenses-${of}`);
  });
  api.get("/export/entries", async (c) => spreadsheet(c, await entriesWorkbook(db, filter.parse(c.req.query())), "expenses"));

  // Last, so an address nothing above answers gets an error rather than the app's page.
  api.all("*", (c) => c.json({ error: "Nothing here." }, 404));

  return api;
}
