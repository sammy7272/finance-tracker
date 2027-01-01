import { type Ref, useLayoutEffect, useRef } from "react";
import { useMoney } from "../lib/money";

/** 150050 to "1,500.50", the way someone would type it. */
export const amountText = (amount: number) => group((amount / 100).toFixed(amount % 100 === 0 ? 0 : 2));

/** Adds thousands separators and drops anything that can't be part of an amount. */
function group(text: string): string {
  const [whole, ...parts] = text.replace(/[^\d.]/g, "").split(".");
  const grouped = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.length ? `${grouped || "0"}.${parts.join("").slice(0, 2)}` : grouped;
}

interface Props {
  ref?: Ref<HTMLInputElement>;
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  label?: string;
  placeholder?: string;
  /** Focused when the sheet around it opens. */
  first?: boolean;
  large?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

export function AmountInput({ ref, id, value, onChange, onBlur, label, placeholder = "0", first, large, invalid, describedBy }: Props) {
  const { symbol } = useMoney();
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // Commas come and go while typing. Counting from the end keeps the caret where it was.
  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return;
    const position = Math.max(value.length - caret.current, 0);
    input.current.setSelectionRange(position, position);
    caret.current = null;
  }, [value]);

  return (
    <span className={`field flex items-center gap-3 ${large ? "min-h-20 text-[2.625rem] leading-none" : ""}`} aria-invalid={invalid}>
      <span aria-hidden="true" className={large ? "text-h2 text-soft" : "text-soft"}>{symbol}</span>
      <input
        ref={(element) => {
          input.current = element;
          if (typeof ref === "function") ref(element);
          else if (ref) ref.current = element;
        }}
        id={id}
        inputMode="decimal"
        autoComplete="off"
        data-first={first}
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={value}
        className={`w-full tabular-nums ${large ? "font-[420] tracking-tight" : "text-end"}`}
        onBlur={onBlur}
        onChange={(event) => {
          const { value: typed, selectionStart } = event.target;
          caret.current = typed.length - (selectionStart ?? typed.length);
          onChange(group(typed));
        }}
      />
    </span>
  );
}
