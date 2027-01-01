import type { Client, ResultSet } from "@libsql/client";
import { type DB, type Params, type Queries, prepared } from "./db.ts";

const records = <T>({ columns, rows }: ResultSet) => rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]])) as T);

/** A hosted SQLite database (Turso), reached over the internet. */
export function openHosted(client: Client): Promise<DB> {
  const queries = (on: Pick<Client, "execute">): Queries => {
    const ask = (sql: string, args: Params = []) => on.execute({ sql, args });
    return {
      all: async <T>(sql: string, params?: Params) => records<T>(await ask(sql, params)),
      get: async <T>(sql: string, params?: Params) => records<T>(await ask(sql, params))[0],
      run: async (sql, params) => {
        const { rowsAffected, lastInsertRowid } = await ask(sql, params);
        return { changes: rowsAffected, lastId: Number(lastInsertRowid ?? 0) };
      },
    };
  };
  return prepared({
    ...queries(client),
    script: (sql) => client.executeMultiple(sql),
    async transaction(work) {
      const open = await client.transaction("write");
      try {
        const result = await work(queries(open as unknown as Pick<Client, "execute">));
        await open.commit();
        return result;
      } finally {
        // Undoes everything unless it was committed.
        open.close();
      }
    },
    close: () => client.close(),
  });
}
