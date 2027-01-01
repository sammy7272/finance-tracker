import { useQuery } from "@tanstack/react-query";
import { type ReactNode, createContext, use, useCallback, useId, useMemo, useRef, useState } from "react";
import { FIRST_DATE, LAST_DATE, addDays, isDate, isLikely, monthOf, today } from "../../shared/dates";
import { parseAmount } from "../../shared/plan-text";
import type { Expense } from "../../shared/types";
import { type ExpenseInput, budgetQuery, useAddExpense, useChangeExpense, useDeleteExpense, useRestoreExpense } from "../lib/api";
import { relativeDay } from "../lib/dates";
import { useMoney } from "../lib/money";
import { toast } from "../lib/toasts";
import { AmountInput, amountText } from "./AmountInput";
import { CategoryPicker } from "./CategoryPicker";
import { Sheet } from "./Sheet";

type Request = { expense: Expense } | { expense?: undefined; categoryId?: number; date?: string };

interface EntrySheetApi {
  add: (defaults?: { categoryId?: number; date?: string }) => void;
  edit: (expense: Expense) => void;
}

const EntrySheetContext = createContext<EntrySheetApi>({ add: () => {}, edit: () => {} });
export const useEntrySheet = () => use(EntrySheetContext);

export function EntrySheetProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request>({});
  const [open, setOpen] = useState(false);
  // A new key gives every opening a clean form, while the old one stays on screen as the sheet closes.
  const [opening, setOpening] = useState(0);
  const show = useCallback((next: Request) => {
    setRequest(next);
    setOpening((n) => n + 1);
    setOpen(true);
  }, []);
  const api = useMemo(() => ({ add: (defaults = {}) => show(defaults), edit: (expense: Expense) => show({ expense }) }), [show]);
  const close = useCallback(() => setOpen(false), []);

  return (
    <EntrySheetContext value={api}>
      {children}
      <Sheet open={open} onClose={close} title={request.expense ? "Edit expense" : "Add expense"} width="43rem">
        {opening > 0 && <EntryForm key={opening} request={request} close={close} />}
      </Sheet>
    </EntrySheetContext>
  );
}

/** Deleting works the same from every list: it happens at once and can be undone. */
export function useDeleteWithUndo() {
  const money = useMoney();
  const remove = useDeleteExpense();
  const restore = useRestoreExpense();
  return (expense: Expense) =>
    remove.mutate(expense.id, {
      onSuccess: () => toast(`${money.full(expense.amount)} deleted.`, { label: "Undo", run: () => restore.mutate(expense.id, { onError: (e) => toast(e.message) }) }),
      onError: (e) => toast(e.message),
    });
}

function EntryForm({ request, close }: { request: Request; close: () => void }) {
  const { expense } = request;
  const id = useId();
  const money = useMoney();
  const now = today();
  const categories = useQuery(budgetQuery(monthOf(now))).data ?? [];
  const add = useAddExpense();
  const change = useChangeExpense();
  const undo = useDeleteExpense();
  const remove = useDeleteWithUndo();

  const amountInput = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState(expense ? amountText(expense.amount) : "");
  const [categoryId, setCategoryId] = useState<number | undefined>(expense?.categoryId ?? (request as { categoryId?: number }).categoryId);
  const [description, setDescription] = useState(expense?.description ?? "");
  const [date, setDate] = useState(expense?.spentOn ?? (request as { date?: string }).date ?? now);
  const [another, setAnother] = useState(false);
  const [tried, setTried] = useState(false);
  const [note, setNote] = useState("");

  const parsed = parseAmount(amount);
  const problems = {
    amount: !parsed && "Enter an amount, like 1,500.",
    category: categoryId === undefined && "Pick a category.",
    date: !isDate(date) ? "Pick a date." : !isLikely(date) && "Check the year.",
  };
  const busy = add.isPending || change.isPending;
  const failure = add.error ?? change.error;

  function save() {
    setTried(true);
    setNote("");
    if (problems.amount) return amountInput.current?.focus();
    if (problems.category) return document.querySelector<HTMLInputElement>(`[name="${id}-category"]`)?.focus();
    if (problems.date) return document.getElementById(`${id}-date`)?.focus();

    const input: ExpenseInput = { amount: parsed!, categoryId: categoryId!, description: description.trim(), spentOn: date };
    if (expense) {
      change.mutate({ id: expense.id, ...input }, { onSuccess: () => { close(); toast("Changes saved."); } });
      return;
    }
    const name = categories.find((c) => c.id === categoryId)?.name ?? "";
    const when = date === now ? "" : ` for ${relativeDay(date).replace("Yesterday", "yesterday")}`;
    add.mutate(input, {
      onSuccess: (added) => {
        const message = `${money.full(added.amount)} added to ${name}${when}.`;
        if (!another) {
          close();
          toast(message, { label: "Undo", run: () => undo.mutate(added.id, { onError: (e) => toast(e.message) }) });
          return;
        }
        setNote(message);
        setAmount("");
        setDescription("");
        setTried(false);
        amountInput.current?.focus();
      },
    });
  }

  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div>
        <label htmlFor={`${id}-amount`} className="mb-2 block text-sm">Amount</label>
        <AmountInput
          ref={amountInput}
          id={`${id}-amount`}
          value={amount}
          onChange={setAmount}
          first
          large
          invalid={tried && !!problems.amount}
          describedBy={tried && problems.amount ? `${id}-amount-problem` : undefined}
        />
        {tried && problems.amount && <Problem id={`${id}-amount-problem`}>{problems.amount}</Problem>}
      </div>

      <CategoryPicker
        name={`${id}-category`}
        categories={categories}
        month={monthOf(isDate(date) ? date : now)}
        value={categoryId}
        onChange={setCategoryId}
        problem={tried && problems.category ? problems.category : undefined}
      />

      <div className="grid gap-6 sm:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor={`${id}-description`} className="mb-2 block text-sm">
            Description <span className="text-soft">(optional)</span>
          </label>
          <input
            id={`${id}-description`}
            className="field"
            dir="auto"
            maxLength={300}
            autoComplete="off"
            placeholder="What was it for?"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`${id}-date`} className="mb-2 block text-sm">Date</label>
          <div className="flex flex-wrap gap-2">
            <div className="choice">
              {[["Today", now], ["Yesterday", addDays(now, -1)]].map(([label, value]) => (
                <button key={label} type="button" aria-pressed={date === value} onClick={() => setDate(value)}>{label}</button>
              ))}
            </div>
            <input
              id={`${id}-date`}
              type="date"
              className="field w-auto flex-1"
              value={date}
              min={FIRST_DATE}
              max={LAST_DATE}
              onChange={(event) => setDate(event.target.value)}
              aria-invalid={tried && !!problems.date}
              aria-describedby={tried && problems.date ? `${id}-date-problem` : undefined}
            />
          </div>
          {tried && problems.date && <Problem id={`${id}-date-problem`}>{problems.date}</Problem>}
        </div>
      </div>

      <p role="status" className="text-sm empty:hidden">{failure ? failure.message : note}</p>

      <div className="flex flex-wrap items-center gap-3">
        {expense ? (
          <button type="button" className="btn btn-quiet -ms-3" onClick={() => { close(); remove(expense); }}>
            Delete
          </button>
        ) : (
          <label className="flex min-h-12 items-center gap-3 text-sm">
            <input type="checkbox" role="switch" className="switch" checked={another} onChange={(event) => setAnother(event.target.checked)} />
            Stay open to add more
          </label>
        )}
        <div className="ms-auto flex gap-3">
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button type="submit" className="btn btn-blue min-w-36" disabled={busy}>{expense ? "Save changes" : "Add expense"}</button>
        </div>
      </div>
    </form>
  );
}

export function Problem({ id, children }: { id: string; children: ReactNode }) {
  return <p id={id} className="mt-2 text-sm font-medium">{children}</p>;
}
