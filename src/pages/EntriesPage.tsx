import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { monthOf, today } from "../../shared/dates";
import type { Expense, ExpenseFilter } from "../../shared/types";
import { useEntrySheet } from "../components/EntrySheet";
import { EntryRow } from "../components/EntryRow";
import { type CategoryName, Filters } from "../components/Filters";
import { Icon } from "../components/Icon";
import { Empty, Failed } from "../components/Notice";
import { Summary } from "../components/Summary";
import { budgetQuery, expensesQuery, summaryQuery } from "../lib/api";
import { relativeDay } from "../lib/dates";
import { entriesPath, filterFromQuery, filterToQuery } from "../lib/filters";
import { useMoney } from "../lib/money";

export function EntriesPage() {
  const [, go] = useLocation();
  const search = useSearch();
  const { add } = useEntrySheet();
  const filter = useMemo(() => filterFromQuery(search), [search]);
  const change = (next: Partial<ExpenseFilter>) => go(entriesPath({ ...filter, ...next }), { replace: true });

  const { data: categories = [] } = useQuery(budgetQuery(monthOf(today())));
  const { data: summary } = useQuery(summaryQuery(filter));
  const list = useInfiniteQuery(expensesQuery(filter));
  const entries = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);

  const filtered = Object.entries(filter).some(([key, value]) => key !== "sort" && value !== undefined);
  const query = filterToQuery(filter);

  return (
    <>
      <title>Entries | Silt</title>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 tabIndex={-1} className="text-h1">Entries</h1>
        {!!summary?.count && (
          <a href={`/api/export/entries${query && `?${query}`}`} download className="btn">
            <Icon name="download" size={20} />
            {filtered ? "Download these for Excel" : "Download all for Excel"}
          </a>
        )}
      </div>

      <Filters filter={filter} categories={categories} onChange={change} />

      {list.error ? (
        <div className="mt-10"><Failed error={list.error} retry={list.refetch} /></div>
      ) : !list.data || !summary ? null : entries.length === 0 ? (
        <div className="glass mt-10 py-8">
          {filtered ? (
            <Empty title="Nothing matches these filters">
              <button type="button" className="link" onClick={() => go("/entries", { replace: true })}>Clear all filters</button>
            </Empty>
          ) : (
            <Empty title="No entries yet">
              <p>Add what you spend and it will be listed here, ready to search.</p>
              <button type="button" className="btn btn-blue mt-6" onClick={() => add()}><Icon name="plus" size={20} />Add expense</button>
            </Empty>
          )}
        </div>
      ) : (
        <div className="mt-10 grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="lg:order-2 lg:sticky lg:top-6">
            <Summary summary={summary} filter={filter} categories={categories} onChange={change} />
          </div>
          <div className="glass p-3" aria-busy={list.isPlaceholderData}>
            <List entries={entries} categories={categories} byDay={!filter.sort || filter.sort === "newest" || filter.sort === "oldest"} more={list.hasNextPage} />
            {list.hasNextPage && <More load={() => void list.fetchNextPage()} busy={list.isFetchingNextPage} />}
          </div>
        </div>
      )}
    </>
  );
}

interface ListProps {
  entries: Expense[];
  categories: CategoryName[];
  byDay: boolean;
  /** More entries will follow, so the last day on screen may not be complete. */
  more: boolean;
}

function List({ entries, categories, byDay, more }: ListProps) {
  const money = useMoney();
  const byId = new Map(categories.map((c) => [c.id, c]));
  const row = (e: Expense, showDate = false) => <EntryRow key={e.id} expense={e} category={byId.get(e.categoryId)} showDate={showDate} />;
  if (!byDay) return <ul>{entries.map((e) => row(e, true))}</ul>;

  const days: { date: string; entries: Expense[] }[] = [];
  for (const e of entries) {
    if (days.at(-1)?.date !== e.spentOn) days.push({ date: e.spentOn, entries: [] });
    days.at(-1)!.entries.push(e);
  }
  return days.map((day, i) => (
    <section key={day.date} className="day-group" aria-labelledby={`d${day.date}`}>
      <header className="flex items-baseline justify-between gap-4 px-4 pt-4 pb-1">
        <h2 id={`d${day.date}`} className="text-sm font-[440] tracking-normal text-soft">{relativeDay(day.date)}</h2>
        {day.entries.length > 1 && !(more && i === days.length - 1) && (
          <span className="pe-13.5 text-sm text-soft tabular-nums"><span className="sr-only">Total </span>{money.plain(day.entries.reduce((sum, e) => sum + e.amount, 0))}</span>
        )}
      </header>
      <ul>{day.entries.map((e) => row(e))}</ul>
    </section>
  ));
}

/** Loads the next entries as the end of the list comes close. The button is there for when it doesn't. */
function More({ load, busy }: { load: () => void; busy: boolean }) {
  const button = useRef<HTMLButtonElement>(null);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && latest.current(), { rootMargin: "800px" });
    observer.observe(button.current!);
    return () => observer.disconnect();
  }, [busy]);
  return (
    <div className="grid place-items-center p-4">
      <button ref={button} type="button" className="btn" disabled={busy} onClick={load}>{busy ? "Loading" : "Show more"}</button>
    </div>
  );
}
