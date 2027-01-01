import { Link } from "wouter";
import { dateIn, monthOf, today } from "../../shared/dates";
import type { Category, Kind } from "../../shared/types";
import { KINDS, useAddExpense, useDeleteExpense } from "../lib/api";
import { entriesPath, wholeMonth } from "../lib/filters";
import { useMoney } from "../lib/money";
import { toast } from "../lib/toasts";
import { Amount } from "./Amount";
import { Meter } from "./Meter";

interface Props {
  kind: Kind;
  month: string;
  categories: Category[];
  active: number | null;
  onActive: (id: number | null) => void;
}

export function CategoryGroup({ kind, month, categories, active, onActive }: Props) {
  const label = KINDS.find((k) => k.kind === kind)!.label;
  const spent = categories.reduce((sum, c) => sum + c.spent, 0);
  return (
    <section className="glass p-3" aria-labelledby={`group-${kind}`}>
      <header className="flex items-baseline justify-between gap-4 px-4 pt-3 pb-2">
        <h2 id={`group-${kind}`} className="text-h2">{label}</h2>
        <Amount value={spent} className="text-h2 tabular-nums" />
      </header>
      {categories.length ? (
        <ul>
          {categories.map((c) => <Row key={c.id} category={c} month={month} active={active === c.id} onActive={onActive} />)}
        </ul>
      ) : (
        <p className="px-4 pb-4 text-soft">No {label.toLowerCase()} categories yet. <Link href="/budget" className="link">Add one in Budget</Link></p>
      )}
    </section>
  );
}

function Row({ category: c, month, active, onActive }: { category: Category; month: string; active: boolean; onActive: Props["onActive"] }) {
  const money = useMoney();
  const add = useAddExpense();
  const undo = useDeleteExpense();
  const payable = c.kind === "fixed" && c.spent === 0 && c.planned > 0;
  const over = c.planned > 0 && c.spent > c.planned;

  const pay = () => {
    const now = today();
    add.mutate(
      { categoryId: c.id, amount: c.planned, description: "", spentOn: monthOf(now) === month ? now : dateIn(month, 1) },
      {
        onSuccess: (added) => toast(`${c.name} marked paid, ${money.full(c.planned)}.`, { label: "Undo", run: () => undo.mutate(added.id) }),
        onError: (e) => toast(e.message),
      },
    );
  };

  return (
    <li
      className="ledger-row"
      data-active={active || undefined}
      onPointerEnter={(event) => event.pointerType !== "touch" && onActive(c.id)}
      onPointerLeave={(event) => event.pointerType !== "touch" && onActive(null)}
      onFocus={() => onActive(c.id)}
      onBlur={() => onActive(null)}
    >
      <span className="pan" style={{ "--c": c.color }} />
      <div className="min-w-0">
        <Link href={entriesPath({ categories: [c.id], ...wholeMonth(month) })} className="stretched block leading-snug">{c.name}</Link>
        {payable ? <span className="block text-fine text-soft tabular-nums">{money.plain(c.planned)}, not paid yet</span> : <Meter spent={c.spent} planned={c.planned} color={c.color} />}
      </div>
      {payable ? (
        <button type="button" className="btn relative z-1 min-h-10 rounded-xl px-3.5" disabled={add.isPending} onClick={pay}>
          Mark paid<span className="sr-only">: {c.name}, {money.full(c.planned)}</span>
        </button>
      ) : (
        <div className="text-end leading-snug tabular-nums">
          <span className="block font-medium"><span className="sr-only">Spent </span>{money.plain(c.spent)}</span>
          <span className={`block text-fine ${over ? "font-medium" : "text-soft"}`}>
            {over ? `${money.plain(c.spent - c.planned)} over` : c.planned ? `of ${money.plain(c.planned)}` : "no plan"}
          </span>
        </div>
      )}
    </li>
  );
}

/** The last line of the budget: fixed plus estimated makes the total. */
export function Totals({ categories }: { categories: Category[] }) {
  const money = useMoney();
  const add = (key: "planned" | "spent", kind?: Kind) => categories.reduce((sum, c) => sum + (!kind || c.kind === kind ? c[key] : 0), 0);
  const line = (label: string, value: (kind?: Kind) => number, strong = false) => (
    <tr className={strong ? "font-medium" : ""}>
      <th scope="row" className="py-1.5 text-start font-normal">{label}</th>
      {KINDS.map((k) => <td key={k.kind} className="py-1.5 text-end">{money.plain(value(k.kind))}</td>)}
      <td className="py-1.5 text-end font-medium">{money.plain(value())}</td>
    </tr>
  );
  return (
    <section className="glass px-7 pt-5 pb-5" aria-label="Totals">
      <table className="w-full tabular-nums">
        <thead>
          <tr className="text-sm text-soft">
            <th scope="col" className="pb-1 text-start font-normal"><span className="sr-only">Amount</span></th>
            {KINDS.map((k) => <th key={k.kind} scope="col" className="pb-1 text-end font-normal">{k.label}</th>)}
            <th scope="col" className="pb-1 text-end font-normal">Total</th>
          </tr>
        </thead>
        <tbody>
          {line("Planned", (kind) => add("planned", kind))}
          {line("Spent", (kind) => add("spent", kind))}
          {line("Left", (kind) => add("planned", kind) - add("spent", kind))}
        </tbody>
      </table>
    </section>
  );
}
