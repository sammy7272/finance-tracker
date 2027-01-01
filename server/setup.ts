import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { monthOf, today } from "../shared/dates.ts";
import type { PlanLine } from "../shared/types.ts";
import type { DB } from "./db.ts";
import { fillDemo } from "./demo.ts";
import { backUp, openFile } from "./sqlite.ts";
import { applyPlan } from "./store.ts";

/** The project folder, wherever this file ends up after building. */
export function projectRoot(from: string): string {
  return existsSync(join(from, "package.json")) ? from : projectRoot(dirname(from));
}

/** On the very first run, takes the budget from data/starting-plan.json if it is there. Amounts in it are whole rupees. */
async function startWithPlan(db: DB, file: string) {
  const { changes } = await db.run("INSERT OR IGNORE INTO settings VALUES ('started', datetime('now'))");
  if (!changes || !existsSync(file)) return;
  const lines = JSON.parse(readFileSync(file, "utf8")) as PlanLine[];
  await applyPlan(db, lines.map((l) => ({ ...l, amount: Math.round(l.amount * 100) })), monthOf(today()));
}

export async function setUp(root: string, demo: boolean): Promise<DB> {
  if (demo) {
    const db = await openFile(":memory:");
    await fillDemo(db);
    return db;
  }
  const folder = process.env.SILT_DATA ?? join(root, "data");
  const db = await openFile(join(folder, "silt.db"));
  await startWithPlan(db, join(folder, "starting-plan.json"));
  const save = () => backUp(db, join(folder, "backups"), today());
  await save();
  setInterval(() => void save().catch(console.error), 6 * 60 * 60 * 1000).unref();
  return db;
}
