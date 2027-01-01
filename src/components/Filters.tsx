import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { monthOf, today } from "../../shared/dates";
import { parseAmount } from "../../shared/plan-text";
import type { ExpenseFilter, Sort } from "../../shared/types";
import { KINDS } from "../lib/api";
import { monthsTitle, relativeDay, shortDate } from "../lib/dates";
import { periods, wholeMonth } from "../lib/filters";
import { type Money, useMoney } from "../lib/money";
import { useDebounced } from "../lib/use-debounced";
import { AmountInput, amountText } from "./AmountInput";
import { Icon, type IconName } from "./Icon";

export interface CategoryName {
  id: number;
  name: string;
  color: string;
  kind: "fixed" | "estimated";
}

interface Props {
  filter: ExpenseFilter;
  categories: CategoryName[];
  onChange: (change: Partial<ExpenseFilter>) => void;
}

const SORT_NAMES: Record<Sort, string> = { newest: "Newest first", oldest: "Oldest first", highest: "Highest first", lowest: "Lowest first" };

export function periodName(from?: string, to?: string): string {
  const ready = periods(today()).find((p) => p.from === from && p.to === to);
  if (ready) return ready.label;
  if (from && to) {
    if (from === to) return relativeDay(from);
    const [first, last] = [monthOf(from), monthOf(to)];
    if (first <= last && from === wholeMonth(first).from && to === wholeMonth(last).to) return monthsTitle(first, last);
    return `${shortDate(from)} to ${shortDate(to)}`;
  }
  return from ? `From ${shortDate(from)}` : `Until ${shortDate(to!)}`;
}

function amountName(money: Money, min?: number, max?: number): string {
  if (min !== undefined && max !== undefined) return `${money.full(min)} to ${money.full(max)}`;
  return min !== undefined ? `${money.full(min)} or more` : `Up to ${money.full(max!)}`;
}

export function Filters({ filter, categories, onChange }: Props) {
  const money = useMoney();
  const { q, from, to, min, max, sort = "newest" } = filter;
  const chosen = filter.categories ?? [];
  const toggle = (id: number) => onChange({ categories: chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id] });
  const hasAmount = min !== undefined || max !== undefined;

  const chips = [
    q && { key: "q", label: `"${q}"`, clear: () => onChange({ q: undefined }) },
    (from || to) && { key: "period", label: periodName(from, to), clear: () => onChange({ from: undefined, to: undefined }) },
    ...categories.filter((c) => chosen.includes(c.id)).map((c) => ({ key: `c${c.id}`, label: c.name, color: c.color, clear: () => toggle(c.id) })),
    hasAmount && { key: "amount", label: amountName(money, min, max), clear: () => onChange({ min: undefined, max: undefined }) },
  ].filter((chip) => !!chip) as { key: string; label: string; color?: string; clear: () => void }[];

  return (
    <search className="filters">
      <div className="filter-bar glass">
        <SearchField value={q ?? ""} onChange={(next) => onChange({ q: next || undefined })} />

        <Menu icon="calendar" label={from || to ? periodName(from, to) : "Any date"} on={!!(from || to)}>
          <div className="w-72">
            {periods(today()).map((p) => (
              <button key={p.label} type="button" className="option" aria-pressed={p.from === from && p.to === to} onClick={() => onChange({ from: p.from, to: p.to })}>
                {p.label}
              </button>
            ))}
            <div className="mt-2 grid gap-3 border-t border-(--hair) p-3 pt-4">
              <DateField label="From" value={from} max={to} onChange={(date) => onChange({ from: date })} />
              <DateField label="To" value={to} min={from} onChange={(date) => onChange({ to: date })} />
            </div>
          </div>
        </Menu>

        <Menu icon="dish" label={chosen.length === 0 ? "Any category" : chosen.length === 1 ? (categories.find((c) => c.id === chosen[0])?.name ?? "1 category") : `${chosen.length} categories`} on={chosen.length > 0}>
          <div className="w-72">
            {KINDS.map(({ kind, label }) => {
              const own = categories.filter((c) => c.kind === kind);
              return own.length ? (
                <fieldset key={kind}>
                  <legend className="px-3.5 pt-3 pb-1 text-sm text-soft">{label}</legend>
                  {own.map((c) => (
                    <label key={c.id} className="option">
                      <input type="checkbox" className="sr-only" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} />
                      <span className="pan" style={{ "--c": c.color, "--size": "1.375rem" }} />
                      <span className="flex-1 leading-snug">{c.name}</span>
                      {chosen.includes(c.id) && <Icon name="check" size={20} />}
                    </label>
                  ))}
                </fieldset>
              ) : null;
            })}
          </div>
        </Menu>

        <Menu icon="note" label={hasAmount ? amountName(money, min, max) : "Any amount"} on={hasAmount}>
          <AmountRange min={min} max={max} onChange={onChange} />
        </Menu>

        <Menu icon="sort" label={SORT_NAMES[sort]} on={sort !== "newest"} end>
          <div className="w-52">
            {(Object.keys(SORT_NAMES) as Sort[]).map((key) => (
              <button key={key} type="button" className="option" aria-pressed={key === sort} onClick={() => onChange({ sort: key })}>{SORT_NAMES[key]}</button>
            ))}
          </div>
        </Menu>
      </div>

      {chips.length > 0 && (
        <ul className="mt-3 flex flex-wrap items-center gap-2" aria-label="Filters in use">
          {chips.map((chip) => (
            <li key={chip.key}>
              <button type="button" className="chip" onClick={chip.clear}>
                {chip.color && <span className="pan" style={{ "--c": chip.color, "--size": "0.875rem" }} />}
                <span><span className="sr-only">Remove filter </span><bdi>{chip.label}</bdi></span>
                <Icon name="close" size={17} />
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="link min-h-9 px-2 text-sm"
              onClick={() => onChange({ q: undefined, from: undefined, to: undefined, categories: undefined, min: undefined, max: undefined })}
            >
              Clear all
            </button>
          </li>
        </ul>
      )}
    </search>
  );
}

function Menu({ icon, label, on, end, children }: { icon: IconName; label: string; on: boolean; end?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <>
      <button type="button" popoverTarget={id} className="btn filter" data-on={on || undefined}>
        <Icon name={icon} size={20} />
        <span className="max-w-56 truncate">{label}</span>
        <span className="ms-auto"><Icon name="open" size={18} /></span>
      </button>
      <div id={id} popover="auto" className={`pop glass glass-solid ${end ? "pop-end" : ""}`}>{children}</div>
    </>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const send = useDebounced((next: string) => onChange(next.trim()), 180);

  // Follow changes made elsewhere (a chip, the back button) without disturbing what is being typed.
  useEffect(() => setText((now) => (now.trim() === value ? now : value)), [value]);

  return (
    <label className="field filter-search flex items-center gap-3">
      <Icon name="search" />
      <span className="sr-only">Search entries</span>
      <input
        ref={input}
        id="search"
        type="search"
        dir="auto"
        autoComplete="off"
        aria-keyshortcuts="/"
        placeholder="Search words or an exact amount"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          send(event.target.value);
        }}
      />
      {text && (
        <button
          type="button"
          className="-me-2 grid size-9 place-items-center rounded-full hover:bg-black/6"
          aria-label="Clear search"
          onClick={() => {
            setText("");
            send("");
            input.current?.focus();
          }}
        >
          <Icon name="close" size={18} />
        </button>
      )}
    </label>
  );
}

function DateField({ label, value, min, max, onChange }: { label: string; value?: string; min?: string; max?: string; onChange: (date?: string) => void }) {
  return (
    <label className="flex items-center gap-3 text-sm">
      <span className="w-11">{label}</span>
      <input type="date" className="field flex-1" value={value ?? ""} min={min} max={max} onChange={(event) => onChange(event.target.value || undefined)} />
    </label>
  );
}

function AmountRange({ min, max, onChange }: { min?: number; max?: number; onChange: Props["onChange"] }) {
  const text = (value?: number) => (value === undefined ? "" : amountText(value));
  const [low, setLow] = useState(text(min));
  const [high, setHigh] = useState(text(max));
  const send = useDebounced((next: { low: string; high: string }) => onChange({ min: parseAmount(next.low) ?? undefined, max: parseAmount(next.high) ?? undefined }), 300);
  useEffect(() => setLow((now) => ((parseAmount(now) ?? undefined) === min ? now : text(min))), [min]);
  useEffect(() => setHigh((now) => ((parseAmount(now) ?? undefined) === max ? now : text(max))), [max]);
  const backwards = min !== undefined && max !== undefined && min > max;

  return (
    <div className="grid w-64 gap-3 p-3">
      <label className="flex items-center gap-3 text-sm">
        <span className="w-14">At least</span>
        <AmountInput value={low} placeholder="Any" onChange={(value) => { setLow(value); send({ low: value, high }); }} />
      </label>
      <label className="flex items-center gap-3 text-sm">
        <span className="w-14">At most</span>
        <AmountInput value={high} placeholder="Any" onChange={(value) => { setHigh(value); send({ low, high: value }); }} />
      </label>
      {backwards && <p role="status" className="text-sm font-medium">The lowest amount is above the highest one.</p>}
    </div>
  );
}
