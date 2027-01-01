import { useQuery } from "@tanstack/react-query";
import { useId, useMemo, useState } from "react";
import { monthOf, today } from "../../shared/dates";
import { parsePlan } from "../../shared/plan-text";
import type { BudgetCategory } from "../../shared/types";
import { Amount } from "../components/Amount";
import { BudgetGroup } from "../components/BudgetGroup";
import { Icon } from "../components/Icon";
import { MonthPicker } from "../components/MonthPicker";
import { Failed } from "../components/Notice";
import { Sheet } from "../components/Sheet";
import { KINDS, budgetQuery, useApplyPlan, useDeleteCategory } from "../lib/api";
import { monthTitle } from "../lib/dates";
import { useMoney } from "../lib/money";
import { toast } from "../lib/toasts";

const budgetPath = (month: string) => (month === monthOf(today()) ? "/budget" : `/budget/${month}`);

export function BudgetPage({ month }: { month: string }) {
  const { data: categories, error, refetch } = useQuery(budgetQuery(month));
  const [pasting, setPasting] = useState(false);
  const [deleting, setDeleting] = useState<BudgetCategory | null>(null);
  const [asking, setAsking] = useState(false);
  if (!categories) return error ? <Failed error={error} retry={refetch} /> : null;

  const sum = (kind?: string) => categories.reduce((total, c) => total + (!kind || c.kind === kind ? c.planned : 0), 0);
  return (
    <>
      <title>Budget | Silt</title>
      <div className="mb-10 grid gap-x-10 gap-y-6 lg:grid-cols-[1fr_auto]">
        <div>
          <h1 tabIndex={-1} className="text-h1">Budget</h1>
          <div className="mt-2 text-lead"><MonthPicker month={month} href={budgetPath} /></div>
          <p className="mt-1 max-w-lg text-soft">This plan starts in {monthTitle(month)} and carries on until you change it in a later month. Earlier months keep theirs.</p>
          <button type="button" className="btn mt-5" onClick={() => setPasting(true)}><Icon name="paste" size={20} />Paste a list</button>
        </div>
        <section className="flex flex-wrap items-end gap-x-6 gap-y-4 self-end" aria-label="Total planned for the month">
          <Term label="Fixed" value={sum("fixed")} />
          <Sign>+</Sign>
          <Term label="Estimated" value={sum("estimated")} />
          <Sign>=</Sign>
          <Term label="Planned for the month" value={sum()} strong />
        </section>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-2">
        {KINDS.map(({ kind }) => (
          <BudgetGroup key={kind} kind={kind} month={month} all={categories} onDelete={(c) => { setDeleting(c); setAsking(true); }} />
        ))}
      </div>

      <PastePlan open={pasting} onClose={() => setPasting(false)} month={month} categories={categories} />
      <DeleteCategory open={asking} onClose={() => setAsking(false)} category={deleting} others={categories.filter((c) => c.id !== deleting?.id)} />
    </>
  );
}

const Sign = ({ children }: { children: string }) => <span className="pb-9 text-[1.75rem] leading-none text-soft" aria-hidden="true">{children}</span>;

function Term({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  const { symbol } = useMoney();
  return (
    <div>
      <p className={`leading-none tracking-tight ${strong ? "text-[2.75rem] font-[400] sm:text-[4.25rem]" : "text-[1.625rem] sm:text-[2.25rem]"}`}>
        {strong && <span className="me-1.5 text-[0.42em]">{symbol}</span>}
        <Amount value={value} />
      </p>
      <p className="mt-2 text-soft">{label}</p>
    </div>
  );
}

const EXAMPLE = "Fixed:\nRent = 50000\nInternet = 3000\n\nEstimated:\nGroceries = 40,000\nPetrol = 15k";

/** Takes a budget as someone would send it in a message, and shows what it understood before changing anything. */
function PastePlan({ open, onClose, month, categories }: { open: boolean; onClose: () => void; month: string; categories: BudgetCategory[] }) {
  const id = useId();
  const money = useMoney();
  const apply = useApplyPlan();
  const [text, setText] = useState("");
  const { lines, unread } = useMemo(() => parsePlan(text), [text]);
  const known = new Map(categories.map((c) => [c.name.toLowerCase(), c]));

  const change = (name: string, kind: string, amount: number) => {
    const now = known.get(name.toLowerCase());
    if (!now) return "new";
    if (now.planned !== amount) return `was ${money.plain(now.planned)}`;
    return now.kind === kind ? "no change" : "changes group";
  };
  const save = () =>
    apply.mutate(
      { month, lines },
      {
        onSuccess: ({ added, updated }) => {
          onClose();
          setText("");
          toast([added && `${added} added`, updated && `${updated} updated`].filter(Boolean).join(", ") + ".");
        },
      },
    );

  return (
    <Sheet open={open} onClose={onClose} title="Paste a list" width="50rem">
      <div className="grid gap-7 sm:grid-cols-2">
        <div>
          <label htmlFor={id} className="mb-2 block text-sm">Your list, one category on each line</label>
          <textarea id={id} data-first className="field h-88 resize-none leading-relaxed" dir="auto" placeholder={EXAMPLE} value={text} onChange={(event) => setText(event.target.value)} />
        </div>
        <div className="flex min-h-0 flex-col">
          <h3 className="mb-2 text-sm font-normal tracking-normal">What will be saved</h3>
          {lines.length === 0 ? (
            <p className="text-soft">Type or paste on the left. Lines under Fixed and Estimated go to those groups. Totals are skipped, because Silt adds them up.</p>
          ) : (
            <div className="max-h-88 overflow-auto pe-2">
              {KINDS.map(({ kind, label }) => {
                const own = lines.filter((l) => l.kind === kind);
                return own.length ? (
                  <table key={kind} className="mb-4 w-full">
                    <thead>
                      <tr className="border-b border-(--hair)">
                        <th scope="col" className="pb-1 text-start font-medium">{label}</th>
                        <th scope="col" className="pb-1 text-end font-medium tabular-nums">{money.plain(own.reduce((sum, l) => sum + l.amount, 0))}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {own.map((l) => (
                        <tr key={l.name}>
                          <td className="py-1.5 leading-snug">{l.name}<span className="block text-fine text-soft">{change(l.name, l.kind, l.amount)}</span></td>
                          <td className="py-1.5 text-end tabular-nums">{money.plain(l.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null;
              })}
            </div>
          )}
          {unread.length > 0 && <p className="mt-2 text-sm" role="status"><span className="font-medium">Not understood, and skipped:</span> {unread.join("; ")}</p>}
        </div>
      </div>
      <p role="status" className="mt-4 text-sm font-medium empty:hidden">{apply.error?.message}</p>
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-blue" disabled={!lines.length || apply.isPending} onClick={save}>
          Save {lines.length === 1 ? "1 category" : `${lines.length || ""} categories`}
        </button>
      </div>
    </Sheet>
  );
}

function DeleteCategory({ open, onClose, category, others }: { open: boolean; onClose: () => void; category: BudgetCategory | null; others: BudgetCategory[] }) {
  const id = useId();
  const remove = useDeleteCategory();
  const [target, setTarget] = useState("");
  if (!category) return null;
  const { allEntries: count, name } = category;
  const moveTo = others.find((c) => String(c.id) === target) ?? others.at(-1);
  const stuck = count > 0 && !moveTo;

  const save = () =>
    remove.mutate(
      { id: category.id, moveTo: count ? moveTo!.id : undefined },
      {
        onSuccess: () => {
          onClose();
          setTarget("");
          toast(count ? `${name} deleted. Its entries are now in ${moveTo!.name}.` : `${name} deleted.`);
        },
      },
    );

  return (
    <Sheet open={open} onClose={onClose} title={`Delete ${name}?`} width="30rem">
      {count === 0 ? (
        <p>Nothing has been added to it, so nothing else changes. This can't be undone.</p>
      ) : stuck ? (
        <p>It has {count === 1 ? "an entry" : `${count} entries`} and there is no other category to move them to. Add one first.</p>
      ) : (
        <>
          <p>Its {count === 1 ? "entry" : `${count} entries`} will move to another category, so your totals stay the same. This can't be undone.</p>
          <label htmlFor={id} className="mt-5 mb-2 block text-sm">Move {count === 1 ? "it" : "them"} to</label>
          <select id={id} className="field" value={String(moveTo!.id)} onChange={(event) => setTarget(event.target.value)}>
            {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </>
      )}
      <p role="status" className="mt-4 text-sm font-medium empty:hidden">{remove.error?.message}</p>
      <div className="mt-7 flex justify-end gap-3">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        {!stuck && <button type="button" className="btn btn-blue" disabled={remove.isPending} onClick={save}>{count ? "Move and delete" : "Delete"}</button>}
      </div>
    </Sheet>
  );
}
