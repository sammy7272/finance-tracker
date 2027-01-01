import { useEffect, useId, useRef, useState } from "react";
import type { Category, Kind } from "../../shared/types";
import { KINDS, useAddCategory } from "../lib/api";
import { Icon } from "./Icon";

interface Props {
  name: string;
  categories: Category[];
  /** A category made here starts in this month. */
  month: string;
  value?: number;
  onChange: (id: number) => void;
  problem?: string;
}

/** A palette of pigment dishes. Radio buttons underneath, so arrow keys and screen readers just work. */
export function CategoryPicker({ name, categories, month, value, onChange, problem }: Props) {
  const [making, setMaking] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);
  const problemId = useId();

  return (
    <fieldset aria-describedby={problem ? problemId : undefined}>
      <legend className="mb-3 text-sm">Category</legend>
      <div className="pans">
        {categories.map((c) => (
          <label key={c.id} className="pan-choice">
            <input type="radio" name={name} value={c.id} checked={value === c.id} onChange={() => onChange(c.id)} className="sr-only" />
            <span className="pan" style={{ "--c": c.color, "--size": "2.875rem" }} />
            <span className="leading-snug">{c.name}</span>
          </label>
        ))}
        <button ref={newButton} type="button" className="pan-choice" aria-expanded={making} onClick={() => setMaking((m) => !m)}>
          <span className="pan-new"><Icon name="plus" /></span>
          <span className="leading-snug">New category</span>
        </button>
      </div>
      {making && (
        <NewCategory
          month={month}
          onDone={(id) => {
            setMaking(false);
            if (id !== undefined) onChange(id);
            newButton.current?.focus();
          }}
        />
      )}
      {problem && <p id={problemId} className="mt-3 text-sm font-medium">{problem}</p>}
    </fieldset>
  );
}

function NewCategory({ month, onDone }: { month: string; onDone: (id?: number) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>("estimated");
  const add = useAddCategory();
  useEffect(() => input.current?.focus(), []);

  const save = () => {
    if (!name.trim()) return input.current?.focus();
    add.mutate({ name: name.trim(), kind, month }, { onSuccess: (category) => onDone(category.id) });
  };

  return (
    <div className="mt-4 rounded-3xl bg-white/40 p-4 shadow-[inset_0_0_0_1px_rgb(var(--shade)/0.12)]">
      <label htmlFor={id} className="mb-2 block text-sm">Name of the new category</label>
      <div className="flex flex-wrap gap-3">
        <input
          ref={input}
          id={id}
          className="field w-auto min-w-48 flex-1"
          dir="auto"
          maxLength={60}
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Enter makes the category. It must not send the expense form around it.
            event.preventDefault();
            save();
          }}
        />
        <div className="choice" role="group" aria-label="Group">
          {KINDS.map((k) => (
            <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)}>{k.label}</button>
          ))}
        </div>
        <button type="button" className="btn" onClick={save} disabled={add.isPending}>Create</button>
      </div>
      <p role="status" className="mt-2 text-sm empty:hidden">{add.error?.message}</p>
    </div>
  );
}
