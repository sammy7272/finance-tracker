import type { Kind, PlanLine } from "./types.ts";

/** "1,500.50" to 150050. Null when it is not an amount. */
export function parseAmount(text: string): number | null {
  const clean = text.trim().replace(/^(rs\.?|pkr)\s*/i, "").replaceAll(",", "");
  if (!/^\d{1,11}(\.\d{0,2})?$/.test(clean)) return null;
  const [whole, part = ""] = clean.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}

const AMOUNT = /^(?<name>.*?[^\s=:–—-])[\s=:–—-]+(?:rs\.?|pkr)?\s*(?<amount>\d[\d,]*(?:\.\d{1,2})?)\s*(?<thousands>k\b)?\s*(?:\/-|\/=|rs\.?|pkr)?$/i;

/**
 * Reads a budget the way people type one in a chat message:
 *
 *   Fixed:
 *   Rent = 50000
 *   Total : 50000
 *   Estimated:
 *   -- Groceries = 30,000
 *
 * Totals are skipped because the app adds them up itself. Lines it cannot read are handed back.
 */
export function parsePlan(text: string): { lines: PlanLine[]; unread: string[] } {
  const lines = new Map<string, PlanLine>();
  const unread: string[] = [];
  let kind: Kind = "fixed";
  let headed = false;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[*_~`]/g, "").replace(/^[\s\-–—•·>]+/, "").replace(/^\d{1,2}[.)]\s+/, "").replace(/\s+/g, " ").trim();
    if (!line) continue;

    const heading = /^(fixed|estimated?|variable|flexible)\b[^\d=]*$/i.exec(line);
    if (heading) {
      kind = heading[1].toLowerCase() === "fixed" ? "fixed" : "estimated";
      headed = true;
      continue;
    }
    if (/^(grand|sub)?\s*-?\s*total\b/i.test(line)) continue;

    const match = AMOUNT.exec(line)?.groups;
    const amount = match && parseAmount(match.amount);
    if (!match || amount === null || amount === undefined) {
      // The first line is usually a title such as "Monthly budget".
      if (headed || lines.size > 0 || /\d/.test(line)) unread.push(line);
      continue;
    }
    const name = match.name.trim();
    const typed = name.charAt(0).toUpperCase() + name.slice(1);
    lines.set(name.toLowerCase(), { name: typed, kind, amount: match.thousands ? amount * 1000 : amount });
  }
  return { lines: [...lines.values()], unread };
}
