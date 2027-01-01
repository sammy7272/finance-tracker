import type { Expense } from "../../shared/types";
import { relativeDay } from "../lib/dates";
import { useMoney } from "../lib/money";
import { useDeleteWithUndo, useEntrySheet } from "./EntrySheet";
import { Icon } from "./Icon";

interface Props {
  expense: Expense;
  category?: { name: string; color: string };
  showDate?: boolean;
}

export function EntryRow({ expense, category, showDate }: Props) {
  const money = useMoney();
  const { edit } = useEntrySheet();
  const remove = useDeleteWithUndo();
  const name = category?.name ?? "";
  const title = expense.description || name;
  const under = [expense.description && name, showDate && relativeDay(expense.spentOn)].filter(Boolean).join(", ");

  return (
    <li className="entry-row">
      <span className="pan" style={{ "--c": category?.color ?? "#9a8a7d" }} />
      <div className="min-w-0">
        <button type="button" className="stretched block w-full text-start leading-snug wrap-anywhere" onClick={() => edit(expense)}>
          <span className="sr-only">Edit </span>
          <bdi>{title}</bdi>
        </button>
        {under && <span className="block text-fine text-soft">{under}</span>}
      </div>
      <span className="font-medium tabular-nums">{money.plain(expense.amount)}</span>
      <button type="button" className="btn btn-quiet btn-icon entry-delete relative z-1" aria-label={`Delete ${title}, ${money.full(expense.amount)}`} onClick={() => remove(expense)}>
        <Icon name="trash" size={19} />
      </button>
    </li>
  );
}
