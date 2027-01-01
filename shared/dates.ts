/** Dates stay plain text (YYYY-MM-DD and YYYY-MM), so no time zone can move an entry to another day. */

const two = (n: number) => String(n).padStart(2, "0");

export const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export const monthOf = (date: string) => date.slice(0, 7);

export const dayOf = (date: string) => Number(date.slice(8, 10));

export const dateIn = (month: string, day: number) => `${month}-${two(day)}`;

export function daysIn(month: string): number {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

export function isDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && isMonth(monthOf(value)) && dayOf(value) >= 1 && dayOf(value) <= daysIn(monthOf(value));
}

export function addMonths(month: string, n: number): string {
  const [year, m] = month.split("-").map(Number);
  const total = year * 12 + (m - 1) + n;
  return `${String(Math.floor(total / 12)).padStart(4, "0")}-${two((total % 12) + 1)}`;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 is Sunday. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Today on this computer's clock. */
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** The dates an expense can have. Typing "26" for the year gives 0026, which would file it where nobody looks. */
export const FIRST_DATE = "2000-01-01";
export const LAST_DATE = "2099-12-31";
export const isLikely = (date: string) => date >= FIRST_DATE && date <= LAST_DATE;

/** Periods longer than a day, in months. */
export const PERIOD = { month: 1, quarter: 3, year: 12 } as const;
export type Period = keyof typeof PERIOD;

/** The first month of the period a month is in: 2026-11 belongs to the quarter that starts with 2026-10. */
export const periodStart = (month: string, period: Period) => addMonths(month, -((Number(month.slice(5)) - 1) % PERIOD[period]));

export const monthsOf = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${two(i + 1)}`);
