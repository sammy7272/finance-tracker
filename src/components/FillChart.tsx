import { type KeyboardEvent, type PointerEvent, useMemo, useState } from "react";
import { dateIn, dayOf, daysIn, monthOf, today } from "../../shared/dates";
import type { MonthView } from "../../shared/types";
import powder from "../assets/powder.png";
import { niceStep } from "../jar/scale";
import { type Point, terrace } from "../lib/curve";
import { dayTitle, monthName } from "../lib/dates";
import { useMoney } from "../lib/money";
import { rem, useWidth } from "../lib/use-size";

interface Props {
  view: MonthView;
  active: number | null;
  onActive: (id: number | null) => void;
}

/** Totals so far at the end of each day. Index 0 is the start of the month. */
const running = (days: { date: string; total: number }[], until: number) => {
  const spent = new Map(days.map((d) => [dayOf(d.date), d.total]));
  const totals = [0];
  for (let day = 1; day <= until; day++) totals.push(totals[day - 1] + (spent.get(day) ?? 0));
  return totals;
};

function build(view: MonthView) {
  const { month } = view;
  const now = today();
  const lastSpent = view.days.length ? dayOf(view.days.at(-1)!.date) : 0;
  const until = month < monthOf(now) ? daysIn(month) : month > monthOf(now) ? lastSpent : Math.max(dayOf(now), lastSpent);
  const used = view.categories.filter((c) => c.spent > 0);
  const each = used.map((c) => ({
    category: c,
    totals: running(view.days.map((d) => ({ date: d.date, total: d.parts.find((p) => p.id === c.id)?.amount ?? 0 })), until),
  }));
  let below = new Array<number>(until + 1).fill(0);
  const layers = each.map(({ category, totals }) => {
    const base = below;
    below = base.map((v, day) => v + totals[day]);
    return { category, base, top: below };
  });
  return { until, layers, total: below, before: running(view.previous.days, daysIn(view.previous.month)) };
}

/** The jar, unrolled over the month: the same layers in the same order, day by day. */
export function FillChart({ view, active, onActive }: Props) {
  const money = useMoney();
  const [box, width] = useWidth<HTMLDivElement>();
  const [day, setDay] = useState<number | null>(null);
  const { until, layers, total, before } = useMemo(() => build(view), [view]);

  const unit = rem();
  const height = 19 * unit;
  const left = 3 * unit;
  const right = 0.75 * unit;
  const top = 1.75 * unit;
  const bottom = 1.75 * unit;
  const span = Math.max(daysIn(view.month), before.length - 1);
  const hasBefore = view.previous.spent > 0;
  const max = Math.max(view.planned, view.spent, view.previous.spent) * 1.06 || 1;
  const x = (d: number) => left + (d / span) * (width - left - right);
  const y = (v: number) => height - bottom - (v / max) * (height - top - bottom);
  const line = (totals: number[]) => totals.map((v, d): Point => [x(d), y(v)]);
  const step = niceStep((max / 100) * 1.6) * 100;
  const shown = day === null ? null : Math.min(day, until);

  const point = (event: PointerEvent) => {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setDay(Math.min(Math.max(Math.round(((at - left) / (width - left - right)) * span), 1), until));
  };
  const key = (event: KeyboardEvent) => {
    const from = shown ?? until;
    const next = { ArrowLeft: from - 1, ArrowDown: from - 1, ArrowRight: from + 1, ArrowUp: from + 1, Home: 1, End: until }[event.key];
    if (event.key === "Escape") setDay(null);
    if (next === undefined) return;
    event.preventDefault();
    setDay(Math.min(Math.max(next, 1), until));
  };
  const describe = (d: number) => `${dayTitle(dateIn(view.month, d))}: ${money.full(total[d])} so far, ${money.full(total[d] - total[d - 1])} that day`;

  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-sm" aria-hidden="true">
        <li className="key"><i className="key-now" />{monthName(view.month)}</li>
        {hasBefore && <li className="key"><i className="key-before" />{monthName(view.previous.month)}</li>}
        {view.planned > 0 && <li className="key"><i className="key-plan" />Budget</li>}
      </ul>
      <div
        ref={box}
        className="relative touch-pan-y rounded-xl"
        style={{ height }}
        role="slider"
        tabIndex={0}
        aria-label={`Spent so far, by day of ${monthName(view.month)}`}
        aria-valuemin={1}
        aria-valuemax={until}
        aria-valuenow={shown ?? until}
        aria-valuetext={describe(shown ?? until)}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setDay(null)}
        onFocus={(event) => event.currentTarget.matches(":focus-visible") && setDay(until)}
        onBlur={() => setDay(null)}
        onKeyDown={key}
      >
        {width > 0 && (
          <svg width={width} height={height} className="absolute inset-0 overflow-visible" aria-hidden="true">
            <defs>
              <pattern id="powder" width="88" height="88" patternUnits="userSpaceOnUse"><image href={powder} width="88" height="88" /></pattern>
            </defs>
            {Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step).map((v) => (
              <g key={v}>
                <line x1={left} x2={width - right} y1={y(v)} y2={y(v)} className="chart-grid" />
                <text x={left - 0.6 * unit} y={y(v)} dy="0.35em" textAnchor="end" className="chart-text">{money.short(v)}</text>
              </g>
            ))}
            {[1, 5, 10, 15, 20, 25, 30].filter((d) => d <= span).map((d) => (
              <text key={d} x={x(d)} y={height - 0.25 * unit} textAnchor="middle" className="chart-text">{d}</text>
            ))}

            <g className="chart-fill">
              {layers.map(({ category, base, top: upper }) => (
                <path
                  key={category.id}
                  d={`M${terrace(line(upper))}L${terrace(line(base).reverse())}Z`}
                  fill={category.color}
                  className="chart-layer"
                  data-dim={(active !== null && active !== category.id) || undefined}
                  onPointerEnter={() => onActive(category.id)}
                  onPointerLeave={() => onActive(null)}
                />
              ))}
              <path d={`M${terrace(line(total))}L${x(until)},${y(0)}L${x(0)},${y(0)}Z`} fill="url(#powder)" pointerEvents="none" />
              <path d={`M${terrace(line(total))}`} className="chart-now" />
            </g>
            {hasBefore && (
              <>
                <path d={`M${terrace(line(before))}`} className="chart-before-halo" />
                <path d={`M${terrace(line(before))}`} className="chart-before" />
              </>
            )}
            {view.planned > 0 && <line x1={left} x2={width - right} y1={y(view.planned)} y2={y(view.planned)} className="chart-plan" />}

            {shown !== null && (
              <g pointerEvents="none">
                <line x1={x(shown)} x2={x(shown)} y1={top * 0.5} y2={y(0)} className="chart-cross" />
                {hasBefore && shown < before.length && <circle cx={x(shown)} cy={y(before[shown])} r="4" className="chart-dot-before" />}
                <circle cx={x(shown)} cy={y(total[shown])} r="5" className="chart-dot" />
              </g>
            )}
          </svg>
        )}
        {shown !== null && shown > 0 && (
          <div
            className="tip glass glass-solid"
            style={{ left: x(shown), translate: `${x(shown) > width / 2 ? "calc(-100% - 0.9rem)" : "0.9rem"} 0` }}
            aria-hidden="true"
          >
            <span className="text-lead font-medium tabular-nums">{money.full(total[shown])}</span>
            <span className="text-fine text-soft">so far on {dayTitle(dateIn(view.month, shown))}</span>
            <span className="mt-1 text-sm">{money.full(total[shown] - total[shown - 1])} that day</span>
            {hasBefore && shown < before.length && <span className="text-sm">{money.full(before[shown])} by then in {monthName(view.previous.month)}</span>}
          </div>
        )}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-fine" aria-hidden="true">
        {layers.map(({ category: c }) => (
          <li key={c.id} className="key" onPointerEnter={() => onActive(c.id)} onPointerLeave={() => onActive(null)}>
            <span className="pan" style={{ "--c": c.color, "--size": "0.875rem" }} />
            {c.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
