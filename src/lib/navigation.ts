import { flushSync } from "react-dom";
import type { AroundNavHandler } from "wouter";
import { isMonth, monthOf, today } from "../../shared/dates";
import { prefersStill } from "../jar/scene";
import { budgetQuery, expensesQuery, monthQuery, queryClient, summaryQuery, yearQuery } from "./api";
import { filterFromQuery } from "./filters";

/** Reads an address: which page it is, and which month or year that page shows. */
export function routeOf(address: string) {
  const [path, search = ""] = address.split("?");
  const [, page = "", parameter = ""] = path.split("/");
  const now = monthOf(today());
  return {
    page: page || "month",
    month: isMonth(parameter) ? parameter : now,
    year: Number(/^\d{4}$/.test(parameter) ? parameter : now.slice(0, 4)),
    search,
  };
}

/** Fetches what a page shows first. */
export function prepare(address: string): Promise<unknown> {
  const { page, month, year, search } = routeOf(address);
  const client = queryClient;
  if (page === "year") return client.prefetchQuery(yearQuery(year));
  if (page === "budget") return client.prefetchQuery(budgetQuery(month));
  if (page === "month") return client.prefetchQuery(monthQuery(month));
  if (page !== "entries") return Promise.resolve();
  const filter = filterFromQuery(search);
  return Promise.all([
    client.prefetchQuery(budgetQuery(monthOf(today()))),
    client.prefetchQuery(summaryQuery(filter)),
    client.prefetchInfiniteQuery(expensesQuery(filter)),
  ]);
}

let latest = 0;

/**
 * Moving to another page fades it in and starts at the top, with focus on its title or on `state.focus`.
 * Moving within one (another month, a filter) stays put.
 */
export const aroundNav: AroundNavHandler = async (navigate, to, options) => {
  const target = String(to);
  const turn = ++latest;
  if (routeOf(target).page === routeOf(location.pathname).page) return navigate(to, options);

  // Its data usually takes a few milliseconds, so the page opens complete. If not, it opens anyway.
  await Promise.race([prepare(target), new Promise((done) => setTimeout(done, 250))]);
  if (turn !== latest) return;

  const { focus = "h1" } = (options?.state ?? {}) as { focus?: string };
  const go = () => {
    flushSync(() => navigate(to, options));
    scrollTo(0, 0);
    document.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  };
  if (!document.startViewTransition || prefersStill()) go();
  else document.startViewTransition(go);
};
