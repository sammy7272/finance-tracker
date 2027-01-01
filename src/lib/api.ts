import { QueryClient, infiniteQueryOptions, keepPreviousData, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  BudgetCategory, Category, Expense, ExpenseFilter, ExpensePage, ExpenseSummary, Kind, MonthView, PlanLine, Settings, YearView,
} from "../../shared/types";
import { filterToQuery } from "./filters";
import { setSignedOut } from "./session";

export class ApiError extends Error {}

/** Whether this is the copy on the internet, rather than the one on this computer. */
export const online = !["localhost", "127.0.0.1"].includes(location.hostname);

async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(online ? "Silt can't be reached. Check your internet connection and try again." : "Silt has stopped. Start it again and retry.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (response.status === 401 && path !== "/session") setSignedOut(true);
  if (!response.ok) throw new ApiError(data?.error ?? "Silt gave an answer this page didn't understand. Reload and try again.");
  return data as T;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    // The server can be on this computer, so requests must go out even with no internet.
    queries: { networkMode: "always", staleTime: 5_000, retry: 1 },
    mutations: { networkMode: "always" },
  },
});

/* Signing in, where Silt has a password */

export async function signIn(password: string) {
  await request<void>("/session", "POST", { password });
  queryClient.clear();
  setSignedOut(false);
}

export async function signOut() {
  await request<void>("/session", "DELETE");
  queryClient.clear();
  setSignedOut(true);
}

/* Reading */

export const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: () => request<Settings>("/settings"), staleTime: Infinity });

export const monthQuery = (month: string) =>
  queryOptions({ queryKey: ["month", month], queryFn: () => request<MonthView>(`/months/${month}`), placeholderData: keepPreviousData });

export const yearQuery = (year: number) =>
  queryOptions({ queryKey: ["year", year], queryFn: () => request<YearView>(`/years/${year}`), placeholderData: keepPreviousData });

export const budgetQuery = (month: string) =>
  queryOptions({ queryKey: ["budget", month], queryFn: () => request<BudgetCategory[]>(`/budgets/${month}`), placeholderData: keepPreviousData });

export const expensesQuery = (filter: ExpenseFilter) =>
  infiniteQueryOptions({
    queryKey: ["expenses", filter],
    queryFn: ({ pageParam }) => request<ExpensePage>(`/expenses?${filterToQuery(filter, { offset: String(pageParam) })}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset,
    placeholderData: keepPreviousData,
  });

export const summaryQuery = (filter: ExpenseFilter) => {
  const { sort: _, ...rest } = filter;
  return queryOptions({
    queryKey: ["summary", rest],
    queryFn: () => request<ExpenseSummary>(`/expenses/summary?${filterToQuery(rest)}`),
    placeholderData: keepPreviousData,
  });
};

/* Writing. Any change can move a total somewhere else, so everything on screen is read again. */

function useSave<Input, Result>(save: (input: Input) => Promise<Result>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: save, onSuccess: () => void client.invalidateQueries() });
}

export type ExpenseInput = Omit<Expense, "id">;
export type CategoryInput = Pick<Category, "name" | "kind"> & Partial<Pick<Category, "color" | "planned">>;

export const useAddExpense = () => useSave((input: ExpenseInput) => request<Expense>("/expenses", "POST", input));
export const useChangeExpense = () => useSave(({ id, ...change }: Partial<ExpenseInput> & { id: number }) => request<Expense>(`/expenses/${id}`, "PATCH", change));
export const useDeleteExpense = () => useSave((id: number) => request<void>(`/expenses/${id}`, "DELETE"));
export const useRestoreExpense = () => useSave((id: number) => request<Expense>(`/expenses/${id}/restore`, "POST", {}));

export const useAddCategory = () => useSave((input: CategoryInput & { month: string }) => request<BudgetCategory>("/categories", "POST", input));
export const useChangeCategory = () =>
  useSave(({ id, ...change }: Partial<CategoryInput> & { id: number; month: string }) => request<BudgetCategory>(`/categories/${id}`, "PATCH", change));
export const useDeleteCategory = () =>
  useSave(({ id, moveTo }: { id: number; moveTo?: number }) => request<void>(`/categories/${id}${moveTo === undefined ? "" : `?moveTo=${moveTo}`}`, "DELETE"));
export const useOrderCategories = () => useSave((ids: number[]) => request<void>("/categories/order", "PUT", { ids }));
export const useApplyPlan = () => useSave((input: { month: string; lines: PlanLine[] }) => request<{ added: number; updated: number }>("/plan", "POST", input));
export const useChangeSettings = () => useSave((settings: Settings) => request<Settings>("/settings", "PATCH", settings));

export const KINDS: { kind: Kind; label: string }[] = [
  { kind: "fixed", label: "Fixed" },
  { kind: "estimated", label: "Estimated" },
];
