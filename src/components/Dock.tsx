import type { PointerEvent } from "react";
import { Link, useLocation } from "wouter";
import { dateIn, daysIn, isMonth, monthOf, today } from "../../shared/dates";
import { prepare, routeOf } from "../lib/navigation";
import { useEntrySheet } from "./EntrySheet";
import { Icon, type IconName } from "./Icon";

const REACH = 120;

/** Items rise as the pointer comes near. Only transforms change, so nothing is laid out again. */
function pull(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  for (const item of event.currentTarget.querySelectorAll<HTMLElement>(".dock-item")) {
    const middle = item.offsetLeft + item.offsetWidth / 2 + event.currentTarget.offsetLeft;
    const near = Math.max(0, 1 - Math.abs(event.clientX - middle) / REACH);
    item.style.setProperty("--near", (near * near).toFixed(3));
  }
}

function letGo(event: PointerEvent<HTMLElement>) {
  for (const item of event.currentTarget.querySelectorAll<HTMLElement>(".dock-item")) item.style.removeProperty("--near");
}

/** Adding while looking at another month starts in that month. */
export function defaultDate(path: string): string | undefined {
  const [, section, month] = path.split("/");
  return section === "month" && isMonth(month ?? "") && month !== monthOf(today()) ? dateIn(month, daysIn(month)) : undefined;
}

export function Dock() {
  const [path] = useLocation();
  const { add } = useEntrySheet();
  const { page } = routeOf(path);

  // Pointing at a page is enough to start fetching it.
  const item = (href: string, label: string, icon: IconName) => (
    <Link
      href={href}
      className="dock-item"
      aria-current={routeOf(href).page === page ? "page" : undefined}
      onPointerEnter={() => void prepare(href)}
      onFocus={() => void prepare(href)}
    >
      <Icon name={icon} size={23} />
      {label}
    </Link>
  );

  return (
    <nav className="dock glass glass-solid" aria-label="Main" onPointerMove={pull} onPointerLeave={letGo}>
      {item("/", "Month", "jar")}
      {item("/entries", "Entries", "entries")}
      <button type="button" className="dock-item dock-add btn-blue" aria-keyshortcuts="N" onClick={() => add({ date: defaultDate(path) })}>
        <Icon name="plus" size={24} />
        Add
      </button>
      {item("/year", "Year", "shelf")}
      {item("/budget", "Budget", "budget")}
    </nav>
  );
}
