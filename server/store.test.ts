import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, describe, test } from "node:test";
import { createClient } from "@libsql/client";
import type { DB } from "./db.ts";
import { openHosted } from "./hosted.ts";
import { openFile } from "./sqlite.ts";
import * as store from "./store.ts";

const folder = mkdtempSync(join(tmpdir(), "silt-test-"));
let files = 0;
after(() => {
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    // Windows can hold on to a closed database for a moment. The system clears its temporary folder anyway.
  }
});

/** Everything has to work the same on this computer and online. */
const PLACES: Record<string, () => Promise<DB>> = {
  "on this computer": () => openFile(":memory:"),
  hosted: () => openHosted(createClient({ url: `file:${join(folder, `${++files}.db`)}` })),
};

for (const [place, open] of Object.entries(PLACES)) describe(place, () => {
  let db: DB;
  let rent: number;
  let food: number;

  beforeEach(async () => {
    db = await open();
    await store.applyPlan(db, [{ name: "Rent", kind: "fixed", amount: 5000 }, { name: "Food", kind: "estimated", amount: 3000 }], "2026-12");
    [rent, food] = (await store.getBudget(db, "2026-12")).map((c) => c.id);
  });

  afterEach(() => db.close());

  const add = async (categoryId: number, amount: number, spentOn: string, description = "") => await store.addExpense(db, { categoryId, amount, spentOn, description });

  test("a month adds up by category, by day and overall", async () => {
    await add(rent, 5000, "2026-12-01");
    await add(food, 700, "2026-12-01");
    await add(food, 300, "2026-12-31");
    await add(food, 999, "2026-11-30");
    await add(food, 111, "2027-01-01");
    const month = await store.getMonth(db, "2026-12");
    assert.deepEqual(month.categories.map((c) => [c.name, c.spent, c.count]), [["Rent", 5000, 1], ["Food", 1000, 2]]);
    assert.equal(month.spent, 6000);
    assert.equal(month.planned, 8000);
    assert.deepEqual(month.days.map((d) => [d.date, d.total]), [["2026-12-01", 5700], ["2026-12-31", 300]]);
    assert.deepEqual([month.previous.month, month.previous.spent], ["2026-11", 999]);
  });

  test("a new plan starts in its month and leaves earlier months alone", async () => {
    await store.changeCategory(db, food, { planned: 4000 }, "2027-02");
    const plannedIn = async (month: string) => (await store.getMonth(db, month)).categories.find((c) => c.id === food)!.planned;
    assert.deepEqual(await Promise.all(["2020-01", "2026-12", "2027-01", "2027-02", "2028-01"].map(plannedIn)), [3000, 3000, 3000, 4000, 4000]);
    const gym = await store.addCategory(db, { name: "Gym", kind: "fixed", planned: 250 }, "2027-02");
    assert.equal((await store.getMonth(db, "2027-01")).categories.find((c) => c.id === gym.id)!.planned, 0);
    assert.equal((await store.getYear(db, 2027)).months[1].planned, 9250);
  });

  test("search matches words in any order, categories, exact amounts and literal symbols", async () => {
    await add(food, 1500, "2026-12-02", "Milk and bread");
    await add(food, 250000, "2026-12-03", "Big shop 50% off");
    await add(rent, 5000, "2026-12-04", "December");
    const found = async (q: string) => (await store.listExpenses(db, { q })).items.map((e) => e.description);
    assert.deepEqual(await found("bread MILK"), ["Milk and bread"]);
    assert.deepEqual(await found("rent"), ["December"]);
    assert.deepEqual(await found("2,500"), ["Big shop 50% off"]);
    assert.deepEqual(await found("%"), ["Big shop 50% off"]);
    assert.deepEqual(await found("_"), []);
    assert.deepEqual(await found("milk rent"), []);
  });

  test("filters combine, sort and page, and the summary covers every match", async () => {
    for (let day = 1; day <= 9; day++) await add(food, day * 100, `2026-12-0${day}`);
    await add(rent, 5000, "2026-10-01");
    const filter = { from: "2026-12-02", to: "2026-12-08", min: 300, categories: [food] };
    const first = await store.listExpenses(db, { ...filter, sort: "highest" }, 0, 4);
    assert.deepEqual(first.items.map((e) => e.amount), [800, 700, 600, 500]);
    assert.equal(first.nextOffset, 4);
    const second = await store.listExpenses(db, { ...filter, sort: "highest" }, 4, 4);
    assert.deepEqual([second.items.map((e) => e.amount), second.nextOffset], [[400, 300], null]);
    const summary = await store.summarise(db, filter);
    assert.deepEqual([summary.count, summary.total, summary.by, summary.buckets.length], [6, 3300, "day", 31]);
    assert.deepEqual((await store.summarise(db, {})).buckets.map((b) => [b.key, b.total]), [["2026-10", 5000], ["2026-11", 0], ["2026-12", 4500]]);
    assert.deepEqual(await store.summarise(db, { q: "nothing" }), { count: 0, total: 0, byCategory: [], by: "month", buckets: [] });
  });

  test("a longer history is grouped into longer periods", async () => {
    const chart = async () => {
      const { by, buckets } = await store.summarise(db, {});
      return [by, ...buckets.map((b) => `${b.key} ${b.total}`)];
    };
    await add(food, 100, "2026-01-31");
    await add(food, 200, "2026-12-01");
    assert.equal((await chart()).length, 1 + 12);
    await add(food, 400, "2025-12-31");
    await add(food, 30, "2026-02-01");
    assert.deepEqual(await chart(), ["quarter", "2025-10 400", "2026-01 130", "2026-04 0", "2026-07 0", "2026-10 200"]);
    await add(food, 800, "2023-12-31");
    assert.deepEqual(await chart(), ["year", "2023-01 800", "2024-01 0", "2025-01 400", "2026-01 330"]);
  });

  test("editing keeps what was not changed, and a deleted entry can come back", async () => {
    const { id } = await add(food, 100, "2026-12-05", "Eggs");
    assert.deepEqual({ ...await store.changeExpense(db, id, { amount: 120 }) }, { id, categoryId: food, amount: 120, description: "Eggs", spentOn: "2026-12-05" });
    await store.deleteExpense(db, id);
    assert.equal((await store.getMonth(db, "2026-12")).spent, 0);
    await assert.rejects(store.changeExpense(db, id, { amount: 1 }), /no longer exists/);
    await store.restoreExpense(db, id);
    assert.equal((await store.getMonth(db, "2026-12")).spent, 120);
  });

  test("categories: no doubles, new colours, and entries never get lost", async () => {
    await assert.rejects(store.addCategory(db, { name: "rent", kind: "fixed" }, "2026-12"), /already have a category called rent/);
    const gym = await store.addCategory(db, { name: "Gym", kind: "fixed" }, "2026-12");
    assert.equal(new Set((await store.getBudget(db, "2026-12")).map((c) => c.color)).size, 3);
    await add(food, 100, "2026-12-05");
    await assert.rejects(store.deleteCategory(db, food), /where its entry should go/);
    await store.deleteCategory(db, food, gym.id);
    assert.deepEqual((await store.getMonth(db, "2026-12")).categories.map((c) => [c.name, c.spent]), [["Rent", 0], ["Gym", 100]]);
    await store.deleteCategory(db, rent);
    await assert.rejects(add(rent, 1, "2026-12-01"), /no longer exists/);
  });

  test("applying a list updates categories by name and adds the rest", async () => {
    const result = await store.applyPlan(db, [{ name: "FOOD", kind: "fixed", amount: 1 }, { name: "Fuel", kind: "estimated", amount: 2 }], "2027-01");
    assert.deepEqual(result, { added: 1, updated: 1 });
    assert.deepEqual((await store.getMonth(db, "2027-01")).categories.map((c) => [c.name, c.kind, c.planned]), [["Rent", "fixed", 5000], ["Food", "fixed", 1], ["Fuel", "estimated", 2]]);
    assert.equal((await store.getMonth(db, "2026-12")).categories.find((c) => c.id === food)!.planned, 3000);
  });

  test("categories can be put in order", async () => {
    const gym = await store.addCategory(db, { name: "Gym", kind: "estimated" }, "2026-12");
    await store.orderCategories(db, [gym.id, food]);
    assert.deepEqual((await store.getBudget(db, "2026-12")).map((c) => c.name), ["Rent", "Gym", "Food"]);
  });
});

test("changes that arrive at the same moment stay apart", async () => {
  const db = await openFile(":memory:");
  await store.applyPlan(db, [{ name: "Rent", kind: "fixed", amount: 5000 }], "2026-12");
  const [rent] = await store.getBudget(db, "2026-12");
  const results = await Promise.allSettled([
    store.addCategory(db, { name: "Taxi", kind: "fixed" }, "2026-12"),
    store.addCategory(db, { name: "rent", kind: "fixed" }, "2026-12"),
    store.addExpense(db, { categoryId: rent.id, amount: 100, spentOn: "2026-12-09", description: "" }),
  ]);
  assert.deepEqual(results.map((r) => r.status), ["fulfilled", "rejected", "fulfilled"]);
  const month = await store.getMonth(db, "2026-12");
  assert.deepEqual([month.categories.length, month.spent], [2, 100]);
});
