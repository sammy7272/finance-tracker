import { useState } from "react";
import { PERIOD, addMonths, dayOf } from "../../shared/dates";
import type { ExpenseFilter, ExpenseSummary } from "../../shared/types";
import { dayTitle, monthShort, monthsTitle } from "../lib/dates";
import { wholeMonth } from "../lib/filters";
import { useMoney } from "../lib/money";
import { Amount } from "./Amount";
import type { CategoryName } from "./Filters";

interface Props {
  summary: ExpenseSummary;
  filter: ExpenseFilter;
  categories: CategoryName[];
  onChange: (change: Partial<ExpenseFilter>) => void;
}

/** What the filtered entries come to: together, over time, and by category. Everything here filters further. */
export function Summary({ summary, filter, categories, onChange }: Props) {
  const money = useMoney();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const chosen = filter.categories ?? [];
  return (
    <aside className="glass grid gap-7 p-7" aria-label="Totals for these entries">
      <div>
        <p className="flex items-baseline gap-2 text-[2.5rem] leading-none font-[420] tracking-tight">
          <span className="text-h2 text-soft">{money.symbol}</span>
          <Amount value={summary.total} />
        </p>
        <p className="mt-2 text-soft" role="status">{summary.count === 1 ? "1 entry" : `${summary.count.toLocaleString("en-PK")} entries`}</p>
      </div>

      {summary.buckets.filter((b) => b.total > 0).length > 1 && <Bars summary={summary} onChange={onChange} />}

      {summary.byCategory.length > 0 && (
        <div>
          <h2 className="mb-2 text-lead">By category</h2>
          <ul className="-mx-3">
            {summary.byCategory.map(({ id, total, count }) => {
              const category = byId.get(id);
              const on = chosen.includes(id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    className="option grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 px-3 py-2"
                    aria-pressed={on}
                    onClick={() => onChange({ categories: on ? chosen.filter((c) => c !== id) : [...chosen, id] })}
                  >
                    <span className="pan" style={{ "--c": category?.color, "--size": "1.375rem" }} />
                    <span className="min-w-0">
                      <span className="block leading-snug">{category?.name}</span>
                      <span className="meter mt-1.5" aria-hidden="true"><i className="pigment" style={{ "--c": category?.color, "--v": total / summary.total }} /></span>
                    </span>
                    <span className="text-end leading-snug tabular-nums">
                      <span className="block font-medium">{money.plain(total)}</span>
                      <span className="block text-fine text-soft">{count === 1 ? "1 entry" : `${count} entries`}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
}

/** Picking a bar narrows the dates to it, so the next chart shows that year, quarter or month in more detail. */
function Bars({ summary: { by, buckets }, onChange }: Pick<Props, "summary" | "onChange">) {
  const money = useMoney();
  const [hot, setHot] = useState<string | null>(null);
  const max = Math.max(...buckets.map((b) => b.total));
  const pointed = buckets.find((b) => b.key === hot);
  const told = pointed ?? buckets.reduce((best, b) => (b.total > best.total ? b : best));
  const roomy = buckets.length <= 10;

  const tick = (key: string, i: number) => {
    if (by === "day") return dayOf(key) % 7 === 1 ? String(dayOf(key)) : "";
    if (by === "month") return buckets.length <= 6 ? monthShort(key) : monthShort(key)[0];
    const year = key.slice(0, 4);
    if (by === "year") return roomy || Number(year) % 5 === 0 ? year : "";
    // Each year is named under its first bar. The chart's first bar is named too, unless the next name needs the room.
    return key.endsWith("-01") || (i === 0 && (roomy || !buckets[1].key.endsWith("-01"))) ? year : "";
  };
  const period = (key: string) => {
    if (by === "day") return { name: dayTitle(key), from: key, to: key };
    const last = addMonths(key, PERIOD[by] - 1);
    return { name: monthsTitle(key, last), from: wholeMonth(key).from, to: wholeMonth(last).to };
  };

  return (
    <div>
      <p className="mb-3 text-sm leading-snug text-soft" aria-hidden="true">
        <span className="block truncate"><span className="font-medium text-ink tabular-nums">{money.full(told.total)}</span>{!pointed && `, the highest ${by}`}</span>
        <span className="block truncate">{period(told.key).name}</span>
      </p>
      <ul className="bars" onPointerLeave={() => setHot(null)}>
        {buckets.map((b, i) => {
          const { name, from, to } = period(b.key);
          return (
            <li key={b.key}>
              <button
                type="button"
                className="bar"
                data-hot={hot === b.key || undefined}
                disabled={!b.total}
                // Up to 31 days would be that many stops on the way to the list, and the date filter does the same job.
                tabIndex={by === "day" ? -1 : undefined}
                aria-label={`${name}, ${money.full(b.total)}. Show only this ${by}`}
                onPointerEnter={() => setHot(b.key)}
                onFocus={() => setHot(b.key)}
                onBlur={() => setHot(null)}
                onClick={() => {
                  setHot(null);
                  onChange({ from, to });
                }}
              >
                <i style={{ "--v": b.total / max }} />
              </button>
              <span className="bar-tick" aria-hidden="true">{tick(b.key, i)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
