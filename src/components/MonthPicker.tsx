import { useId, useRef, useState } from "react";
import { Link } from "wouter";
import { addMonths, monthOf, monthsOf, today } from "../../shared/dates";
import { monthShort, monthTitle } from "../lib/dates";
import { Icon } from "./Icon";

interface Props {
  month: string;
  href: (month: string) => string;
  /** Set when this month is the title of the page. */
  heading?: boolean;
}

/** Step one month at a time, or open the name to jump further. */
export function MonthPicker({ month, href, heading }: Props) {
  const id = useId();
  const pop = useRef<HTMLDivElement>(null);
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const now = monthOf(today());
  const [before, after] = [addMonths(month, -1), addMonths(month, 1)];

  const name = (
    <button
      type="button"
      popoverTarget={id}
      className={`-mx-2 flex items-center gap-1 rounded-2xl px-2 text-start whitespace-nowrap transition-colors hover:bg-white/35 ${heading ? "min-h-14" : "min-h-12"}`}
    >
      {monthTitle(month)}
      <Icon name="open" size={heading ? 26 : 20} />
    </button>
  );

  return (
    <div className="flex items-center gap-2">
      {heading ? <h1 tabIndex={-1} className="text-h1">{name}</h1> : name}
      <div className="flex">
        <Link href={href(before)} className="btn btn-quiet btn-icon" aria-label={monthTitle(before)}><Icon name="left" /></Link>
        <Link href={href(after)} className="btn btn-quiet btn-icon" aria-label={monthTitle(after)}><Icon name="right" /></Link>
      </div>
      <div
        ref={pop}
        id={id}
        popover="auto"
        className="pop glass glass-solid"
        onToggle={(event) => event.newState === "open" && setYear(Number(month.slice(0, 4)))}
      >
        <div className="mb-1 flex items-center justify-between">
          <button type="button" className="btn btn-quiet btn-icon" aria-label={`Year ${year - 1}`} onClick={() => setYear(year - 1)}><Icon name="left" /></button>
          <span className="font-medium tabular-nums" aria-live="polite">{year}</span>
          <button type="button" className="btn btn-quiet btn-icon" aria-label={`Year ${year + 1}`} onClick={() => setYear(year + 1)}><Icon name="right" /></button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {monthsOf(year).map((m) => (
            <Link
              key={m}
              href={href(m)}
              className="option min-w-20 justify-center"
              aria-label={monthTitle(m)}
              aria-current={m === month ? "date" : undefined}
              onClick={() => pop.current?.hidePopover()}
            >
              {monthShort(m)}
            </Link>
          ))}
        </div>
        {month !== now && (
          <Link href={href(now)} className="option mt-1 justify-center" onClick={() => pop.current?.hidePopover()}>Back to this month</Link>
        )}
      </div>
    </div>
  );
}
