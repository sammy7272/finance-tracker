import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { type DB, type Params, type Queries, prepared } from "./db.ts";

/** A database file on this computer, or ":memory:". */
export function openFile(file: string): Promise<DB> {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const connection = new DatabaseSync(file);
  connection.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;");

  const ask = (sql: string, params: Params = []) => {
    const statement = connection.prepare(sql);
    return Array.isArray(params)
      ? { all: () => statement.all(...params), run: () => statement.run(...params) }
      : { all: () => statement.all(params), run: () => statement.run(params) };
  };
  const direct: Queries = {
    all: async <T>(sql: string, params?: Params) => ask(sql, params).all() as T[],
    get: async <T>(sql: string, params?: Params) => ask(sql, params).all()[0] as T | undefined,
    run: async (sql, params) => {
      const { changes, lastInsertRowid } = ask(sql, params).run();
      return { changes: Number(changes), lastId: Number(lastInsertRowid) };
    },
  };

  // There is one connection, so everything else waits while a transaction is open. Otherwise it would end up inside it.
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = last.then(work);
    last = mine.catch(() => {});
    return mine;
  };

  return prepared({
    all: (sql, params) => inTurn(() => direct.all(sql, params)),
    get: (sql, params) => inTurn(() => direct.get(sql, params)),
    run: (sql, params) => inTurn(() => direct.run(sql, params)),
    script: (sql) => inTurn(async () => connection.exec(sql)),
    transaction: (work) =>
      inTurn(async () => {
        connection.exec("BEGIN IMMEDIATE");
        try {
          const result = await work(direct);
          connection.exec("COMMIT");
          return result;
        } catch (error) {
          connection.exec("ROLLBACK");
          throw error;
        }
      }),
    close: () => connection.close(),
  });
}

/** One copy a day, the last two weeks kept. */
export async function backUp(db: DB, folder: string, today: string) {
  mkdirSync(folder, { recursive: true });
  const target = join(folder, `silt-${today}.db`);
  if (existsSync(target)) return;
  await db.run("VACUUM INTO ?", [target]);
  const old = readdirSync(folder)
    .filter((file) => /^silt-\d{4}-\d{2}-\d{2}\.db$/.test(file))
    .sort()
    .slice(0, -14);
  for (const file of old) rmSync(join(folder, file));
}
