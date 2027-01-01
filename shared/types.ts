import type { Period } from "./dates.ts";

/** What the server and the browser agree on. Every amount is a whole number of hundredths (paisa). */

export type Kind = "fixed" | "estimated";

export interface Category {
  id: number;
  name: string;
  kind: Kind;
  color: string;
  /** Planned for the month that was asked about. */
  planned: number;
  /** Entries in that month. */
  count: number;
  spent: number;
}

export interface BudgetCategory extends Category {
  /** Entries in every month. Deleting a category has to find them a new home. */
  allEntries: number;
}

export interface Expense {
  id: number;
  categoryId: number;
  amount: number;
  description: string;
  /** YYYY-MM-DD */
  spentOn: string;
}

export interface Day {
  date: string;
  total: number;
  parts: { id: number; amount: number }[];
}

export interface MonthView {
  /** YYYY-MM */
  month: string;
  categories: Category[];
  planned: number;
  spent: number;
  count: number;
  /** Only days that have entries. */
  days: Day[];
  previous: { month: string; spent: number; days: { date: string; total: number }[] };
  recent: Expense[];
}

export const SORTS = ["newest", "oldest", "highest", "lowest"] as const;
export type Sort = (typeof SORTS)[number];

export interface ExpenseFilter {
  q?: string;
  from?: string;
  to?: string;
  categories?: number[];
  min?: number;
  max?: number;
  sort?: Sort;
}

export interface ExpensePage {
  items: Expense[];
  nextOffset: number | null;
}

/** Totals for everything that matches a filter, not only the entries loaded so far. */
export interface ExpenseSummary {
  count: number;
  total: number;
  byCategory: { id: number; total: number; count: number }[];
  /**
   * One bucket per day when every result falls in one month, otherwise one per month, quarter or year: the shortest
   * that needs no more than 12. The key is the day, or the period's first month. Gaps are filled with zero.
   */
  by: "day" | Period;
  buckets: { key: string; total: number }[];
}

export interface YearView {
  year: number;
  /** Every year that has entries, and the one asked for. */
  years: number[];
  categories: { id: number; name: string; kind: Kind; color: string }[];
  months: { month: string; planned: number; spent: number; parts: { id: number; amount: number }[] }[];
  spent: number;
}

export interface PlanLine {
  name: string;
  kind: Kind;
  /** Hundredths, like every other amount. */
  amount: number;
}

export interface Settings {
  /** ISO 4217 code. Changes the symbol only. */
  currency: string;
}
