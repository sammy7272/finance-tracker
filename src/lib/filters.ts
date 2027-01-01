import { addMonths, dateIn, daysIn, monthOf } from "../../shared/dates";
import { type ExpenseFilter, SORTS, type Sort } from "../../shared/types";

/** Filters live in the address bar, so going back, reloading and bookmarking all keep them. */
export function filterToQuery(filter: ExpenseFilter, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filter, ...extra })) {
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) continue;
    if (key === "sort" && value === "newest") continue;
    query.set(key, String(value));
  }
  return query.toString().replaceAll("%2C", ",");
}

export function filterFromQuery(search: string): ExpenseFilter {
  const query = new URLSearchParams(search);
  const text = (key: string) => query.get(key) || undefined;
  const number = (key: string) => {
    const value = Number(query.get(key) ?? Number.NaN);
    return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
  };
  const date = (key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(query.get(key) ?? "") ? query.get(key)! : undefined);
  const categories = (query.get("categories") ?? "").split(",").map(Number).filter((id) => Number.isSafeInteger(id) && id > 0);
  const sort = query.get("sort") as Sort;
  return {
    q: text("q"),
    from: date("from"),
    to: date("to"),
    categories: categories.length ? categories : undefined,
    min: number("min"),
    max: number("max"),
    sort: SORTS.includes(sort) ? sort : undefined,
  };
}

export const entriesPath = (filter: ExpenseFilter) => {
  const query = filterToQuery(filter);
  return query ? `/entries?${query}` : "/entries";
};

export const wholeMonth = (month: string) => ({ from: dateIn(month, 1), to: dateIn(month, daysIn(month)) });

/** Ready-made periods, worked out from today. */
export function periods(today: string): { label: string; from?: string; to?: string }[] {
  const month = monthOf(today);
  const year = today.slice(0, 4);
  return [
    { label: "All time" },
    { label: "This month", ...wholeMonth(month) },
    { label: "Last month", ...wholeMonth(addMonths(month, -1)) },
    { label: "Last 3 months", from: `${addMonths(month, -2)}-01`, to: wholeMonth(month).to },
    { label: "This year", from: `${year}-01-01`, to: `${year}-12-31` },
  ];
}
