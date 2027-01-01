import { memo } from "react";
import { Link } from "wouter";
import { addDays, dateIn, dayOf, daysIn, today, weekday } from "../../shared/dates";
import type { MonthView } from "../../shared/types";
import { dayTitle, firstWeekday } from "../lib/dates";
import { entriesPath } from "../lib/filters";
import { useMoney } from "../lib/money";
import { useEntrySheet } from "./EntrySheet";

const STEPS = 5;
const SUNDAY = "2026-01-04";
const narrow = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });

/**
 * Shades days by rank, not by amount: rent day is so much bigger than the rest
 * that a plain scale would leave every other day looking empty.
 */
function shades(view: MonthView) {
  const sorted = view.days.map((d) => d.total).sort((a, b) => a - b);
  return new Map(view.days.map((d) => [dayOf(d.date), Math.ceil(((sorted.lastIndexOf(d.total) + 1) / sorted.length) * STEPS)]));
}

export const Calendar = memo(function Calendar({ view }: { view: MonthView }) {
  const money = useMoney();
  const { add } = useEntrySheet();
  const now = today();
  const shade = shades(view);
  const days = new Map(view.days.map((d) => [dayOf(d.date), d]));
  const lead = (weekday(dateIn(view.month, 1)) - firstWeekday + 7) % 7;

  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-fine text-soft" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{narrow.format(new Date(`${addDays(SUNDAY, firstWeekday + i)}T00:00:00Z`))}</span>)}
      </div>
      <ul className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: daysIn(view.month) }, (_, i) => {
          const number = i + 1;
          const date = dateIn(view.month, number);
          const day = days.get(number);
          const inside = (
            <>
              <span className="text-fine leading-none">{number}</span>
              {day && <span className="text-sm leading-none font-medium tabular-nums">{money.short(day.total)}</span>}
              <span className="sr-only">{dayTitle(date)}{day ? "" : ", nothing spent. Add an expense"}</span>
            </>
          );
          const shared = { className: "day", "data-shade": shade.get(number), "aria-current": date === now ? ("date" as const) : undefined };
          return (
            <li key={date} style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}>
              {day ? (
                <Link {...shared} href={entriesPath({ from: date, to: date })}>{inside}</Link>
              ) : (
                <button {...shared} type="button" onClick={() => add({ date })}>{inside}</button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
});
