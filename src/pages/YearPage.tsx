import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { monthOf, today } from "../../shared/dates";
import type { YearView } from "../../shared/types";
import { Amount } from "../components/Amount";
import { Icon } from "../components/Icon";
import { Failed } from "../components/Notice";
import { Shelf } from "../jar/Shelf";
import { KINDS, yearQuery } from "../lib/api";
import { monthShort, monthTitle } from "../lib/dates";
import { entriesPath } from "../lib/filters";
import { useMoney } from "../lib/money";

export function YearPage({ year }: { year: number }) {
  const money = useMoney();
  const { data: view, error, refetch } = useQuery(yearQuery(year));
  if (!view) return error ? <Failed error={error} retry={refetch} /> : null;

  const used = view.months.filter((m) => m.spent > 0);
  return (
    <>
      <title>{`${year} | Silt`}</title>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 tabIndex={-1} className="text-h1 tabular-nums">{year}</h1>
            <Link href={`/year/${year - 1}`} className="btn btn-quiet btn-icon ms-2" aria-label={String(year - 1)}><Icon name="left" /></Link>
            <Link href={`/year/${year + 1}`} className="btn btn-quiet btn-icon" aria-label={String(year + 1)}><Icon name="right" /></Link>
          </div>
          <p className="total mt-4">
            <span className="sr-only">Total spent </span>
            <span className="total-symbol">{money.symbol}</span>
            <Amount value={view.spent} />
          </p>
        </div>
        {used.length > 0 && (
          <p className="max-w-80 pb-3 text-lead leading-snug">
            {money.full(Math.round(view.spent / used.length / 100) * 100)} a month on average
            <span className="block text-soft">Pick a jar to open its month.</span>
          </p>
        )}
      </div>

      <section className="mt-14" aria-label={`Months of ${year}`}>
        <Shelf view={view} />
      </section>

      <section className="mt-24" aria-labelledby="sheet">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <h2 id="sheet" className="text-h2">Every category, month by month</h2>
          <a href={`/api/export/year/${year}`} download className="btn"><Icon name="download" size={20} />Download {year} for Excel</a>
        </div>
        <Sheet view={view} />
      </section>
    </>
  );
}

function Sheet({ view }: { view: YearView }) {
  const money = useMoney();
  const now = monthOf(today());
  const months = view.months.map((m) => ({ ...m, by: new Map(m.parts.map((p) => [p.id, p.amount])) }));
  const range = { from: `${view.year}-01-01`, to: `${view.year}-12-31` };
  const cells = (values: number[]) =>
    [...values, values.reduce((sum, v) => sum + v, 0)].map((value, i) => (
      <td key={i} data-now={months[i]?.month === now || undefined} className={value ? "" : "text-soft"}>{value ? money.plain(value) : "\u2013"}</td>
    ));

  return (
    <div className="glass overflow-hidden">
      <div className="year-scroll" tabIndex={0} role="region" aria-label="Table, scrolls sideways">
        <table className="year-sheet">
          <caption className="sr-only">Spending in {view.year} by category and month, in {money.currency}</caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              {months.map((m) => (
                <th key={m.month} scope="col" data-now={m.month === now || undefined}>
                  <Link href={m.month === now ? "/" : `/month/${m.month}`} className="link" aria-label={monthTitle(m.month)}>{monthShort(m.month)}</Link>
                </th>
              ))}
              <th scope="col">Year</th>
            </tr>
          </thead>
          {KINDS.map(({ kind, label }) => {
            const own = view.categories.filter((c) => c.kind === kind);
            return own.length ? (
              <tbody key={kind}>
                <tr className="year-group">
                  <th scope="row">{label}</th>
                  {cells(months.map((m) => own.reduce((sum, c) => sum + (m.by.get(c.id) ?? 0), 0)))}
                </tr>
                {own.map((c) => (
                  <tr key={c.id}>
                    <th scope="row">
                      <Link href={entriesPath({ categories: [c.id], ...range })} className="flex items-center gap-3">
                        <span className="pan" style={{ "--c": c.color, "--size": "1rem" }} />
                        <span className="leading-snug">{c.name}</span>
                      </Link>
                    </th>
                    {cells(months.map((m) => m.by.get(c.id) ?? 0))}
                  </tr>
                ))}
              </tbody>
            ) : null;
          })}
          <tfoot>
            <tr><th scope="row">Total</th>{cells(months.map((m) => m.spent))}</tr>
            <tr><th scope="row">Budget</th>{cells(months.map((m) => m.planned))}</tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
