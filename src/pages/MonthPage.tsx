import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { addMonths, dayOf, daysIn, monthOf, today } from "../../shared/dates";
import type { MonthView } from "../../shared/types";
import { Amount } from "../components/Amount";
import { Calendar } from "../components/Calendar";
import { CategoryGroup, Totals } from "../components/CategoryGroup";
import { EntryRow } from "../components/EntryRow";
import { FillChart } from "../components/FillChart";
import { Icon } from "../components/Icon";
import { MonthPicker } from "../components/MonthPicker";
import { Empty, Failed } from "../components/Notice";
import { Jar } from "../jar/Jar";
import { monthQuery } from "../lib/api";
import { dayAndMonth, monthName, monthTitle } from "../lib/dates";
import { entriesPath, wholeMonth } from "../lib/filters";
import { useMoney } from "../lib/money";

const monthPath = (month: string) => (month === monthOf(today()) ? "/" : `/month/${month}`);

export function MonthPage({ month }: { month: string }) {
  const [, go] = useLocation();
  const client = useQueryClient();
  const money = useMoney();
  const { data: view, error, refetch } = useQuery(monthQuery(month));
  const [active, setActive] = useState<number | null>(null);

  // Neighbours are fetched ahead, so stepping through months is instant.
  useEffect(() => {
    for (const n of [-1, 1]) void client.prefetchQuery(monthQuery(addMonths(month, n)));
  }, [client, month]);

  if (!view) return error ? <Failed error={error} retry={refetch} /> : null;
  const category = new Map(view.categories.map((c) => [c.id, c]));
  const all = entriesPath(wholeMonth(month));

  return (
    <>
      <title>{`${monthTitle(month)} | Silt`}</title>

      <div className="hero">
        <div className="hero-head">
          <MonthPicker month={month} href={monthPath} heading />
          <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-3">
            <p className="total">
              <span className="sr-only">Total spent </span>
              <span className="total-symbol">{money.symbol}</span>
              <Amount value={view.spent} />
            </p>
            <Standing view={view} />
          </div>
        </div>

        <div className="hero-jar">
          <Jar view={view} active={active} onActive={setActive} onOpen={(id) => go(entriesPath({ categories: [id], ...wholeMonth(month) }))} />
        </div>

        <div className="hero-lists">
          <div className="grid content-start gap-6">
            <CategoryGroup kind="fixed" month={month} categories={view.categories.filter((c) => c.kind === "fixed")} active={active} onActive={setActive} />
            <Totals categories={view.categories} />
          </div>
          <CategoryGroup kind="estimated" month={month} categories={view.categories.filter((c) => c.kind === "estimated")} active={active} onActive={setActive} />
        </div>
      </div>

      <div className="mt-28 grid gap-7 lg:grid-cols-[1.55fr_1fr]">
        <section className="glass flex flex-col p-7" aria-labelledby="fill">
          <h2 id="fill" className="mb-4 text-h2">How {monthName(month)} filled up</h2>
          {view.count ? (
            <FillChart view={view} active={active} onActive={setActive} />
          ) : (
            <div className="my-auto"><Empty title={`Nothing added to ${monthName(month)} yet`}>Each day's spending will build up here in the same layers as the jar.</Empty></div>
          )}
        </section>
        <section className="glass p-7" aria-labelledby="days">
          <h2 id="days" className="mb-4 text-h2">Day by day</h2>
          <Calendar view={view} />
          <p className="mt-4 text-fine text-soft">Darker days cost more. Pick a day to see its entries, or an empty one to add to it.</p>
        </section>
      </div>

      {view.recent.length > 0 && (
        <section className="mt-28" aria-labelledby="latest">
          <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <h2 id="latest" className="me-auto text-h2">Latest entries</h2>
            <Link href={all} className="link">{view.count === 1 ? "See the entry" : `See all ${view.count} in ${monthName(month)}`}</Link>
            <a href={`/api/export/month/${month}`} download className="btn"><Icon name="download" size={20} />Download {monthName(month)} for Excel</a>
          </div>
          <ul className="glass grid p-3 lg:grid-cols-2 lg:gap-x-6">
            {view.recent.map((e) => <EntryRow key={e.id} expense={e} category={category.get(e.categoryId)} showDate />)}
          </ul>
        </section>
      )}
    </>
  );
}

/** Where the month stands against the budget, in a sentence. */
function Standing({ view }: { view: MonthView }) {
  const money = useMoney();
  const now = today();
  const left = view.planned - view.spent;
  const isNow = view.month === monthOf(now);
  const daysLeft = daysIn(view.month) - dayOf(now) + 1;

  if (!view.planned) return <p className="pb-3 text-lead text-soft">No budget set. <Link href="/budget" className="link">Add one</Link></p>;

  let sentence = left >= 0 ? `${money.full(left)} left` : `${money.full(-left)} over budget`;
  if (!view.count) sentence = isNow ? "Nothing added yet. Mark a fixed bill as paid, or press Add." : `Nothing added to ${monthName(view.month)}.`;
  if (isNow && left > 0 && view.count) {
    const perDay = Math.floor(left / daysLeft / 100) * 100;
    sentence += daysLeft > 1 ? `, about ${money.full(perDay)} a day until ${dayAndMonth(`${view.month}-${daysIn(view.month)}`)}` : ", with today to go";
  }
  return (
    <p className="max-w-80 pb-3 text-lead leading-snug">
      of {money.full(view.planned)} planned
      <span className="block text-soft">{sentence}</span>
    </p>
  );
}
