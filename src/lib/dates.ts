import { addDays, today } from "../../shared/dates";

const at = (date: string) => new Date(`${date.length === 7 ? `${date}-01` : date}T00:00:00Z`);
const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });

const longMonth = format({ month: "long", year: "numeric" });
const justMonth = format({ month: "long" });
const shortMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const day = format({ weekday: "long", day: "numeric", month: "long" });
const dayWithYear = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const compact = format({ day: "numeric", month: "short", year: "numeric" });
const dayMonth = format({ day: "numeric", month: "long" });

/** "December 2026" */
export const monthTitle = (month: string) => longMonth.format(at(month));
/** "December" */
export const monthName = (month: string) => justMonth.format(at(month));
/** "Dec" */
export const monthShort = (month: string) => shortMonth.format(at(month));
/** "27 December" */
export const dayAndMonth = (date: string) => dayMonth.format(at(date));
/** "27 Dec 2026" */
export const shortDate = (date: string) => compact.format(at(date));
/** "Sunday 27 December", with the year once it is not this one */
export const dayTitle = (date: string) => (date.slice(0, 4) === today().slice(0, 4) ? day : dayWithYear).format(at(date)).replace(",", "");
/** "Today", "Yesterday", or the date in full */
export function relativeDay(date: string): string {
  const now = today();
  if (date === now) return "Today";
  if (date === addDays(now, -1)) return "Yesterday";
  return dayTitle(date);
}

/** Whole months in a row: "December 2026", "October to December 2026", "2026", or "November 2025 to January 2026" */
export function monthsTitle(first: string, last: string): string {
  if (first === last) return monthTitle(first);
  if (first.slice(0, 4) !== last.slice(0, 4)) return `${monthTitle(first)} to ${monthTitle(last)}`;
  return first.endsWith("-01") && last.endsWith("-12") ? first.slice(0, 4) : `${monthName(first)} to ${monthTitle(last)}`;
}

/** 0 is Sunday. Follows the region this computer is set to. */
export const firstWeekday = ((): number => {
  try {
    const locale = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7) % 7;
  } catch {
    return 0;
  }
})();
