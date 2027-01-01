export type Value = string | number | null;
/** Values for the ? marks in order, or for :names by name. */
export type Params = Value[] | Record<string, Value>;

export interface Queries {
  all<T>(sql: string, params?: Params): Promise<T[]>;
  get<T>(sql: string, params?: Params): Promise<T | undefined>;
  run(sql: string, params?: Params): Promise<{ changes: number; lastId: number }>;
}

/** The same SQL runs on a file on this computer (sqlite.ts) and on a hosted database (hosted.ts). */
export interface DB extends Queries {
  /** Several statements at once, without values. */
  script(sql: string): Promise<void>;
  /** All of it happens or none of it. Inside, use only the queries passed in. */
  transaction<T>(work: (queries: Queries) => Promise<T>): Promise<T>;
  close(): void;
}

// Safe to run on every start: it only adds what is missing.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL COLLATE NOCASE UNIQUE,
  kind       TEXT NOT NULL CHECK (kind IN ('fixed','estimated')),
  color      TEXT NOT NULL,
  position   INTEGER NOT NULL
);

-- A plan holds from its month onward until a later one replaces it, so changing next month's
-- budget never rewrites the months that are already done.
CREATE TABLE IF NOT EXISTS budgets (
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  from_month  TEXT NOT NULL,
  amount      INTEGER NOT NULL CHECK (amount >= 0),
  PRIMARY KEY (category_id, from_month)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS expenses (
  id          INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  amount      INTEGER NOT NULL CHECK (amount > 0),
  description TEXT NOT NULL DEFAULT '',
  spent_on    TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at  TEXT
);
CREATE INDEX IF NOT EXISTS expenses_by_day ON expenses (spent_on, id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS expenses_by_category ON expenses (category_id, spent_on) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
INSERT OR IGNORE INTO settings VALUES ('currency', 'PKR');

-- Wrong passwords, so guessing can be slowed down. Only used where Silt has a password.
CREATE TABLE IF NOT EXISTS wrong_passwords (who TEXT NOT NULL, at INTEGER NOT NULL);

-- Deleted entries stay long enough to undo, then go for good.
DELETE FROM expenses WHERE deleted_at < datetime('now', '-30 days');
`;

export async function prepared(db: DB): Promise<DB> {
  await db.script(SCHEMA);
  return db;
}
