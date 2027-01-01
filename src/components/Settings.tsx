import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { today } from "../../shared/dates";
import { online, settingsQuery, signOut, useChangeSettings } from "../lib/api";
import { setFloating, useFloating } from "../lib/prefs";
import { toast } from "../lib/toasts";
import { Icon } from "./Icon";

const COMMON = ["PKR", "USD", "EUR", "GBP", "AED", "SAR", "INR", "CAD", "AUD"];

export function Settings() {
  const id = useId();
  const floating = useFloating();
  const currency = useQuery(settingsQuery).data?.currency ?? "PKR";
  const change = useChangeSettings();
  const names = new Intl.DisplayNames("en", { type: "currency" });
  const year = today().slice(0, 4);

  return (
    <>
      <button type="button" popoverTarget={id} className="btn btn-quiet btn-icon" aria-label="Settings"><Icon name="settings" /></button>
      <div id={id} popover="auto" className="pop pop-end glass glass-solid w-88">
        <div className="grid gap-5 p-3.5">
          <h2 className="text-lead">Settings</h2>
          <div>
            <label htmlFor={`${id}-currency`} className="mb-2 block text-sm">Currency</label>
            <select
              id={`${id}-currency`}
              className="field"
              value={currency}
              onChange={(event) => change.mutate({ currency: event.target.value }, { onError: (e) => toast(e.message) })}
            >
              {[...new Set([...COMMON, currency])].map((code) => <option key={code} value={code}>{names.of(code)} ({code})</option>)}
            </select>
            <p className="mt-2 text-fine text-soft">Changes the symbol only. Amounts are not converted.</p>
          </div>
          <label className="flex min-h-12 items-center justify-between gap-4">
            <span>
              Floating jar
              <span className="block text-fine text-soft">Turn off to keep everything still.</span>
            </span>
            <input type="checkbox" role="switch" className="switch" checked={floating} onChange={(event) => setFloating(event.target.checked)} />
          </label>
          <a href={`/api/export/year/${year}`} download className="btn"><Icon name="download" size={20} />Download {year} for Excel</a>
          <p className="text-fine text-soft">Press N anywhere to add an expense, and / to search. {online ? "Everything is stored in your own online database." : "Everything is stored on this computer, with a copy saved each day."}</p>
          {online && <button type="button" className="btn" onClick={() => void signOut().catch((e: Error) => toast(e.message))}>Sign out</button>}
        </div>
      </div>
    </>
  );
}
