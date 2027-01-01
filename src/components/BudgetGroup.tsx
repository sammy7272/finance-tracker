import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { PIGMENTS, PIGMENT_NAMES } from "../../shared/pigments";
import { parseAmount } from "../../shared/plan-text";
import type { BudgetCategory, Kind } from "../../shared/types";
import { KINDS, useAddCategory, useChangeCategory, useOrderCategories } from "../lib/api";
import { useMoney } from "../lib/money";
import { toast } from "../lib/toasts";
import { AmountInput, amountText } from "./AmountInput";
import { Amount } from "./Amount";
import { Icon } from "./Icon";

interface Props {
  kind: Kind;
  month: string;
  /** Every category, in order. The group shows its own. */
  all: BudgetCategory[];
  onDelete: (category: BudgetCategory) => void;
}

export function BudgetGroup({ kind, month, all, onDelete }: Props) {
  const label = KINDS.find((k) => k.kind === kind)!.label;
  const own = all.filter((c) => c.kind === kind);
  const order = useOrderCategories();
  const change = useChangeCategory();
  const failed = (e: Error) => toast(e.message);

  const move = (category: BudgetCategory, by: -1 | 1) => {
    const next = [...own];
    const at = next.indexOf(category);
    next.splice(at, 1);
    next.splice(at + by, 0, category);
    const others = all.filter((c) => c.kind !== kind);
    order.mutate((kind === "fixed" ? [...next, ...others] : [...others, ...next]).map((c) => c.id), { onError: failed });
  };
  const switchGroup = (category: BudgetCategory) =>
    change.mutate(
      { id: category.id, kind: kind === "fixed" ? "estimated" : "fixed", month },
      { onSuccess: () => order.mutate([...all.filter((c) => c !== category), category].map((c) => c.id)), onError: failed },
    );

  return (
    <section className="glass p-3" aria-labelledby={`budget-${kind}`}>
      <header className="flex items-baseline justify-between gap-4 px-4 pt-3 pb-3">
        <h2 id={`budget-${kind}`} className="text-h2">{label}</h2>
        <Amount value={own.reduce((sum, c) => sum + c.planned, 0)} className="text-h2 tabular-nums" />
      </header>
      <ul>
        {own.map((c, i) => (
          <Row
            key={c.id}
            category={c}
            month={month}
            onUp={i > 0 ? () => move(c, -1) : undefined}
            onDown={i < own.length - 1 ? () => move(c, 1) : undefined}
            onSwitch={() => switchGroup(c)}
            onDelete={() => onDelete(c)}
          />
        ))}
      </ul>
      <NewRow kind={kind} month={month} />
    </section>
  );
}

interface RowProps {
  category: BudgetCategory;
  month: string;
  onUp?: () => void;
  onDown?: () => void;
  onSwitch: () => void;
  onDelete: () => void;
}

function Row({ category: c, month, onUp, onDown, onSwitch, onDelete }: RowProps) {
  const id = useId();
  const change = useChangeCategory();
  const menu = useRef<HTMLDivElement>(null);
  const colors = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(c.name);
  const [planned, setPlanned] = useState(amountText(c.planned));
  useEffect(() => setName(c.name), [c.name]);
  useEffect(() => setPlanned(amountText(c.planned)), [c.planned]);

  const saveName = () => {
    const next = name.trim();
    if (!next || next === c.name) return setName(c.name);
    change.mutate({ id: c.id, name: next, month }, { onError: (e) => { toast(e.message); setName(c.name); } });
  };
  const savePlanned = () => {
    const next = planned.trim() === "" ? 0 : parseAmount(planned);
    if (next === null || next === c.planned) return setPlanned(amountText(c.planned));
    change.mutate({ id: c.id, planned: next, month }, { onError: (e) => { toast(e.message); setPlanned(amountText(c.planned)); } });
  };
  const pick = (run?: () => void) => () => {
    menu.current?.hidePopover();
    run?.();
  };

  return (
    <li
      className="budget-row"
      onKeyDown={(event) => {
        // Enter keeps a change by leaving the field, Escape takes it back.
        if (!(event.target instanceof HTMLInputElement)) return;
        if (event.key === "Enter") event.target.blur();
        if (event.key === "Escape") {
          setName(c.name);
          setPlanned(amountText(c.planned));
        }
      }}
    >
      <button type="button" popoverTarget={`${id}-color`} className="grid size-11 place-items-center rounded-full" aria-label={`Colour of ${c.name}: ${PIGMENT_NAMES[c.color] ?? c.color}`}>
        <span className="pan" style={{ "--c": c.color, "--size": "1.75rem" }} />
      </button>
      <div ref={colors} id={`${id}-color`} popover="auto" className="pop glass glass-solid">
        <div className="grid grid-cols-4 gap-1 p-1">
          {PIGMENTS.map((color) => (
            <button
              key={color}
              type="button"
              className="pan-choice p-2.5"
              aria-label={PIGMENT_NAMES[color]}
              aria-pressed={color === c.color}
              onClick={() => {
                colors.current?.hidePopover();
                if (color !== c.color) change.mutate({ id: c.id, color, month }, { onError: (e) => toast(e.message) });
              }}
            >
              <span className="pan" style={{ "--c": color, "--size": "2.25rem" }} />
            </button>
          ))}
        </div>
      </div>

      <input
        className="field quiet min-w-0"
        dir="auto"
        aria-label={`Name of ${c.name}`}
        maxLength={60}
        autoComplete="off"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={saveName}
      />
      <div className="budget-amount">
        <AmountInput label={`Planned for ${c.name}`} value={planned} onChange={setPlanned} onBlur={savePlanned} />
      </div>
      <button type="button" popoverTarget={`${id}-menu`} className="btn btn-quiet btn-icon w-10" aria-label={`More for ${c.name}`}><Icon name="more" /></button>
      <div ref={menu} id={`${id}-menu`} popover="auto" className="pop pop-end glass glass-solid w-60">
        {onUp && <button type="button" className="option" onClick={pick(onUp)}><Icon name="up" size={19} />Move up</button>}
        {onDown && <button type="button" className="option" onClick={pick(onDown)}><Icon name="down" size={19} />Move down</button>}
        <button type="button" className="option" onClick={pick(onSwitch)}><Icon name="sort" size={19} />Move to {c.kind === "fixed" ? "Estimated" : "Fixed"}</button>
        <button type="button" className="option" onClick={pick(onDelete)}><Icon name="trash" size={19} />Delete</button>
      </div>
    </li>
  );
}

function NewRow({ kind, month }: { kind: Kind; month: string }) {
  const money = useMoney();
  const add = useAddCategory();
  const first = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [planned, setPlanned] = useState("");

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return first.current?.focus();
    const amount = parseAmount(planned) ?? 0;
    add.mutate(
      { name: name.trim(), kind, planned: amount, month },
      {
        onSuccess: (c) => {
          toast(`${c.name} added${amount ? ` with ${money.full(amount)} planned` : ""}.`);
          setName("");
          setPlanned("");
          first.current?.focus();
        },
      },
    );
  };

  return (
    <form className="budget-row budget-new" onSubmit={save} noValidate>
      <span className="grid size-11 place-items-center"><span className="pan-new w-7"><Icon name="plus" size={16} /></span></span>
      <input ref={first} className="field min-w-0" dir="auto" aria-label="Name of a new category" placeholder="New category" maxLength={60} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
      <div className="budget-amount"><AmountInput label="Planned for the new category" value={planned} onChange={setPlanned} /></div>
      <button type="submit" className="btn btn-icon w-10" aria-label="Add category" disabled={add.isPending}><Icon name="check" size={20} /></button>
      <p role="status" className="col-start-2 col-end-[-1] text-sm font-medium empty:hidden">{add.error?.message}</p>
    </form>
  );
}
