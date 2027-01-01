import { PERIOD, type Period, addMonths, dateIn, daysIn, monthOf, monthsOf, periodStart } from "../shared/dates.ts";
import { PIGMENTS } from "../shared/pigments.ts";
import type {
  BudgetCategory, Category, Day, Expense, ExpenseFilter, ExpensePage, ExpenseSummary, Kind, MonthView, PlanLine, Settings, YearView,
} from "../shared/types.ts";
import type { DB, Queries, Value } from "./db.ts";

/** Something the person can fix. The message is shown to them as it is. */
export class Problem extends Error {
  status: 400 | 404 | 409;
  constructor(status: 400 | 404 | 409, message: string) {
    super(message);
    this.status = status;
  }
}

/** Plans set before any other apply to every month, including the ones before the app was installed. */
const ALWAYS = "0000-01";

// SQLite compares these as text, so day 31 is a safe upper bound for every month.
const span = (month: string) => ({ from: `${month}-01`, to: `${month}-31` });

const plannedFor = (month: string) => `coalesce((
  SELECT b.amount FROM budgets b WHERE b.category_id = c.id AND b.from_month <= ${month}
  ORDER BY b.from_month DESC LIMIT 1), 0)`;

const IN_ORDER = "ORDER BY c.kind = 'estimated', c.position, c.id";

const EXPENSE = "e.id, e.category_id AS categoryId, e.amount, e.description, e.spent_on AS spentOn";

/* Months */

function categoriesIn(db: Queries, month: string): Promise<Category[]> {
  return db.all<Category>(`
    SELECT c.id, c.name, c.kind, c.color, ${plannedFor(":month")} AS planned, coalesce(e.spent, 0) AS spent, coalesce(e.count, 0) AS count
    FROM categories c
    LEFT JOIN (
      SELECT category_id, sum(amount) AS spent, count(*) AS count FROM expenses
      WHERE deleted_at IS NULL AND spent_on BETWEEN :from AND :to GROUP BY category_id
    ) e ON e.category_id = c.id
    ${IN_ORDER}`, { month, ...span(month) });
}

async function daysOf(db: Queries, month: string): Promise<Day[]> {
  const parts = await db.all<{ date: string; id: number; amount: number }>(`
    SELECT spent_on AS date, category_id AS id, sum(amount) AS amount FROM expenses
    WHERE deleted_at IS NULL AND spent_on BETWEEN :from AND :to
    GROUP BY spent_on, category_id ORDER BY spent_on`, span(month));
  const days: Day[] = [];
  for (const { date, id, amount } of parts) {
    if (days.at(-1)?.date !== date) days.push({ date, total: 0, parts: [] });
    const day = days.at(-1)!;
    day.total += amount;
    day.parts.push({ id, amount });
  }
  return days;
}

export async function getMonth(db: Queries, month: string): Promise<MonthView> {
  const last = addMonths(month, -1);
  const [categories, days, before, recent] = await Promise.all([
    categoriesIn(db, month),
    daysOf(db, month),
    daysOf(db, last),
    db.all<Expense>(`
      SELECT ${EXPENSE} FROM expenses e
      WHERE e.deleted_at IS NULL AND e.spent_on BETWEEN :from AND :to
      ORDER BY e.spent_on DESC, e.id DESC LIMIT 6`, span(month)),
  ]);
  const lastDays = before.map(({ date, total }) => ({ date, total }));
  const sum = (key: "planned" | "spent" | "count") => categories.reduce((total, c) => total + c[key], 0);
  return {
    month,
    categories,
    planned: sum("planned"),
    spent: sum("spent"),
    count: sum("count"),
    days,
    previous: { month: last, spent: lastDays.reduce((total, d) => total + d.total, 0), days: lastDays },
    recent,
  };
}

export async function getYear(db: Queries, year: number): Promise<YearView> {
  const [parts, plans, used, categories] = await Promise.all([
    db.all<{ month: string; id: number; amount: number }>(`
      SELECT substr(spent_on, 1, 7) AS month, category_id AS id, sum(amount) AS amount FROM expenses
      WHERE deleted_at IS NULL AND spent_on BETWEEN :from AND :to
      GROUP BY 1, 2`, { from: `${year}-01-01`, to: `${year}-12-31` }),
    db.all<{ month: string; planned: number }>(`
      SELECT m.value AS month, (SELECT coalesce(sum(${plannedFor("m.value")}), 0) FROM categories c) AS planned
      FROM json_each(:months) m`, { months: JSON.stringify(monthsOf(year)) }),
    db.all<{ year: number }>("SELECT DISTINCT CAST(substr(spent_on, 1, 4) AS INTEGER) AS year FROM expenses WHERE deleted_at IS NULL"),
    db.all<YearView["categories"][number]>(`SELECT c.id, c.name, c.kind, c.color FROM categories c ${IN_ORDER}`),
  ]);
  const planned = new Map(plans.map((p) => [p.month, p.planned]));
  const months = monthsOf(year).map((month) => {
    const own = parts.filter((p) => p.month === month).map(({ id, amount }) => ({ id, amount }));
    return {
      month,
      planned: planned.get(month)!,
      spent: own.reduce((total, p) => total + p.amount, 0),
      parts: own,
    };
  });
  return {
    year,
    years: [...new Set([...used.map((u) => u.year), year])].sort((a, b) => a - b),
    categories,
    months,
    spent: months.reduce((total, m) => total + m.spent, 0),
  };
}

/* Entries */

const word = /^\d[\d,]*(\.\d{1,2})?$/;

function matching(filter: ExpenseFilter) {
  const tests = ["e.deleted_at IS NULL"];
  const params: Record<string, Value> = {};
  const add = (test: string, name: string, value: Value) => {
    tests.push(test);
    params[name] = value;
  };
  // Every word has to match somewhere: the description, the category, or the exact amount.
  for (const [i, term] of (filter.q ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 8).entries()) {
    const like = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
    if (word.test(term)) {
      params[`n${i}`] = Math.round(Number(term.replaceAll(",", "")) * 100);
      add(`(e.description LIKE :q${i} ESCAPE '\\' OR c.name LIKE :q${i} ESCAPE '\\' OR e.amount = :n${i})`, `q${i}`, like);
    } else {
      add(`(e.description LIKE :q${i} ESCAPE '\\' OR c.name LIKE :q${i} ESCAPE '\\')`, `q${i}`, like);
    }
  }
  if (filter.from) add("e.spent_on >= :from", "from", filter.from);
  if (filter.to) add("e.spent_on <= :to", "to", filter.to);
  if (filter.min !== undefined) add("e.amount >= :min", "min", filter.min);
  if (filter.max !== undefined) add("e.amount <= :max", "max", filter.max);
  if (filter.categories?.length) add("e.category_id IN (SELECT value FROM json_each(:categories))", "categories", JSON.stringify(filter.categories));
  return { sql: `FROM expenses e JOIN categories c ON c.id = e.category_id WHERE ${tests.join(" AND ")}`, params };
}

const ORDER = {
  newest: "e.spent_on DESC, e.id DESC",
  oldest: "e.spent_on, e.id",
  highest: "e.amount DESC, e.spent_on DESC, e.id DESC",
  lowest: "e.amount, e.spent_on DESC, e.id DESC",
};

export async function listExpenses(db: Queries, filter: ExpenseFilter, offset = 0, limit = 60): Promise<ExpensePage> {
  const { sql, params } = matching(filter);
  const items = await db.all<Expense>(`SELECT ${EXPENSE} ${sql} ORDER BY ${ORDER[filter.sort ?? "newest"]} LIMIT :limit OFFSET :offset`, {
    ...params, limit: limit + 1, offset,
  });
  const more = items.length > limit;
  return { items: more ? items.slice(0, limit) : items, nextOffset: more ? offset + limit : null };
}

/** More bars than this would be too thin to click. */
const MOST_BUCKETS = 12;

export async function summarise(db: Queries, filter: ExpenseFilter): Promise<ExpenseSummary> {
  const { sql, params } = matching(filter);
  const [found, byCategory] = await Promise.all([
    db.get<{ count: number; total: number; first: string | null; last: string | null }>(`
      SELECT count(*) AS count, coalesce(sum(e.amount), 0) AS total, min(e.spent_on) AS first, max(e.spent_on) AS last ${sql}`, params),
    db.all<ExpenseSummary["byCategory"][number]>(`
      SELECT e.category_id AS id, sum(e.amount) AS total, count(*) AS count ${sql} GROUP BY e.category_id ORDER BY total DESC`, params),
  ]);
  const all = found!;

  if (!all.first || !all.last) return { count: 0, total: 0, byCategory, by: "month", buckets: [] };
  const [first, last] = [monthOf(all.first), monthOf(all.last)];
  const starts = (period: Period) => {
    const months: string[] = [];
    for (let month = periodStart(first, period); month <= last; month = addMonths(month, PERIOD[period])) months.push(month);
    return months;
  };
  const by = first === last ? "day" : ((["month", "quarter"] as const).find((period) => starts(period).length <= MOST_BUCKETS) ?? "year");
  const keys = by === "day" ? Array.from({ length: daysIn(first) }, (_, i) => dateIn(first, i + 1)) : starts(by);

  const totals = new Map(keys.map((key) => [key, 0]));
  for (const part of await db.all<{ key: string; total: number }>(`
    SELECT substr(e.spent_on, 1, ${by === "day" ? 10 : 7}) AS key, sum(e.amount) AS total ${sql} GROUP BY 1`, params)) {
    const key = by === "day" ? part.key : periodStart(part.key, by);
    totals.set(key, totals.get(key)! + part.total);
  }
  return { count: all.count, total: all.total, byCategory, by, buckets: Array.from(totals, ([key, total]) => ({ key, total })) };
}

export interface NewExpense {
  categoryId: number;
  amount: number;
  description: string;
  spentOn: string;
}

async function mustExist(db: Queries, categoryId: number) {
  if (!(await db.get("SELECT 1 FROM categories WHERE id = :id", { id: categoryId }))) throw new Problem(400, "That category no longer exists. Pick another one.");
}

async function getExpense(db: Queries, id: number): Promise<Expense> {
  const found = await db.get<Expense>(`SELECT ${EXPENSE} FROM expenses e WHERE e.id = :id AND e.deleted_at IS NULL`, { id });
  if (!found) throw new Problem(404, "That entry no longer exists.");
  return found;
}

export async function addExpense(db: Queries, expense: NewExpense): Promise<Expense> {
  await mustExist(db, expense.categoryId);
  const { lastId } = await db.run("INSERT INTO expenses (category_id, amount, description, spent_on) VALUES (?, ?, ?, ?)", [
    expense.categoryId, expense.amount, expense.description, expense.spentOn,
  ]);
  return getExpense(db, lastId);
}

export async function changeExpense(db: Queries, id: number, change: Partial<NewExpense>): Promise<Expense> {
  const next = { ...(await getExpense(db, id)), ...change };
  await mustExist(db, next.categoryId);
  await db.run("UPDATE expenses SET category_id = ?, amount = ?, description = ?, spent_on = ?, updated_at = datetime('now') WHERE id = ?", [
    next.categoryId, next.amount, next.description, next.spentOn, id,
  ]);
  return getExpense(db, id);
}

export async function deleteExpense(db: Queries, id: number) {
  await getExpense(db, id);
  await db.run("UPDATE expenses SET deleted_at = datetime('now') WHERE id = ?", [id]);
}

export async function restoreExpense(db: Queries, id: number): Promise<Expense> {
  const { changes } = await db.run("UPDATE expenses SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL", [id]);
  if (!changes) throw new Problem(404, "That entry can no longer be brought back.");
  return getExpense(db, id);
}

/* Budget */

export async function getBudget(db: Queries, month: string): Promise<BudgetCategory[]> {
  const [categories, counts] = await Promise.all([
    categoriesIn(db, month),
    db.all<{ id: number; n: number }>("SELECT category_id AS id, count(*) AS n FROM expenses WHERE deleted_at IS NULL GROUP BY category_id"),
  ]);
  const all = new Map(counts.map((r) => [r.id, r.n]));
  return categories.map((c) => ({ ...c, allEntries: all.get(c.id) ?? 0 }));
}

async function plan(db: Queries, categoryId: number, month: string, amount: number) {
  await db.run("INSERT INTO budgets VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET amount = excluded.amount", [categoryId, month, amount]);
}

async function nextPigment(db: Queries): Promise<string> {
  const used = (await db.all<{ color: string }>("SELECT color FROM categories")).map((c) => c.color);
  const uses = (color: string) => used.filter((u) => u === color).length;
  return PIGMENTS.reduce((best, color) => (uses(color) < uses(best) ? color : best));
}

async function named<T>(name: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed: categories.name")) {
      throw new Problem(409, `You already have a category called ${name}.`);
    }
    throw error;
  }
}

export interface CategoryInput {
  name: string;
  kind: Kind;
  color?: string;
  planned?: number;
}

export async function addCategory(db: DB, input: CategoryInput, month: string): Promise<BudgetCategory> {
  const id = await db.transaction((tx) => named(input.name, async () => {
    const { lastId } = await tx.run(`
      INSERT INTO categories (name, kind, color, position)
      VALUES (?, ?, ?, (SELECT coalesce(max(position), -1) + 1 FROM categories))`, [input.name, input.kind, input.color ?? (await nextPigment(tx))]);
    if (input.planned) await plan(tx, lastId, month, input.planned);
    return lastId;
  }));
  return (await getBudget(db, month)).find((c) => c.id === id)!;
}

export async function changeCategory(db: DB, id: number, change: Partial<CategoryInput>, month: string): Promise<BudgetCategory> {
  const now = await db.get<{ name: string; kind: Kind; color: string }>("SELECT name, kind, color FROM categories WHERE id = :id", { id });
  if (!now) throw new Problem(404, "That category no longer exists.");
  const next = { ...now, ...change };
  await db.transaction((tx) => named(next.name, async () => {
    await tx.run("UPDATE categories SET name = ?, kind = ?, color = ? WHERE id = ?", [next.name, next.kind, next.color, id]);
    if (change.planned !== undefined) await plan(tx, id, month, change.planned);
  }));
  return (await getBudget(db, month)).find((c) => c.id === id)!;
}

export async function deleteCategory(db: DB, id: number, moveTo?: number) {
  await db.transaction(async (tx) => {
    const live = (await tx.get<{ n: number }>("SELECT count(*) AS n FROM expenses WHERE category_id = :id AND deleted_at IS NULL", { id }))!.n;
    if (moveTo !== undefined) {
      if (moveTo === id) throw new Problem(400, "Pick a different category for its entries.");
      await mustExist(tx, moveTo);
      await tx.run("UPDATE expenses SET category_id = ? WHERE category_id = ?", [moveTo, id]);
    } else if (live > 0) {
      throw new Problem(409, `Choose where its ${live === 1 ? "entry" : `${live} entries`} should go first.`);
    } else {
      await tx.run("DELETE FROM expenses WHERE category_id = ?", [id]);
    }
    await tx.run("DELETE FROM budgets WHERE category_id = ?", [id]);
    const { changes } = await tx.run("DELETE FROM categories WHERE id = ?", [id]);
    if (!changes) throw new Problem(404, "That category no longer exists.");
  });
}

export async function orderCategories(db: DB, ids: number[]) {
  await db.run("UPDATE categories SET position = (SELECT key FROM json_each(:ids) WHERE value = categories.id) WHERE id IN (SELECT value FROM json_each(:ids))", { ids: JSON.stringify(ids) });
}

/** Adds what is new and updates what is there, matching categories by name. */
export function applyPlan(db: DB, lines: PlanLine[], month: string): Promise<{ added: number; updated: number }> {
  return db.transaction(async (tx) => {
    const from = (await tx.get("SELECT 1 FROM budgets LIMIT 1")) ? month : ALWAYS;
    const result = { added: 0, updated: 0 };
    let position = (await tx.get<{ next: number }>("SELECT coalesce(max(position), -1) + 1 AS next FROM categories"))!.next;
    for (const line of lines) {
      const known = await tx.get<{ id: number }>("SELECT id FROM categories WHERE name = :name", { name: line.name });
      if (known) {
        await tx.run("UPDATE categories SET kind = ? WHERE id = ?", [line.kind, known.id]);
        await plan(tx, known.id, from, line.amount);
        result.updated++;
      } else {
        const { lastId } = await tx.run("INSERT INTO categories (name, kind, color, position) VALUES (?, ?, ?, ?)", [
          line.name, line.kind, await nextPigment(tx), position++,
        ]);
        await plan(tx, lastId, from, line.amount);
        result.added++;
      }
    }
    return result;
  });
}

/* Settings */

export async function getSettings(db: Queries): Promise<Settings> {
  return { currency: (await db.get<{ value: string }>("SELECT value FROM settings WHERE key = 'currency'"))!.value };
}

export async function changeSettings(db: Queries, { currency }: Settings): Promise<Settings> {
  await db.run("INSERT INTO settings VALUES ('currency', ?) ON CONFLICT DO UPDATE SET value = excluded.value", [currency]);
  return getSettings(db);
}
