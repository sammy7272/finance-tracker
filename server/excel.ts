import writeExcelFile, { type Cell, type CellObject, type FileContent, type Row, type Sheet } from "write-excel-file/node";
import { monthsOf } from "../shared/dates.ts";
import type { ExpenseFilter, Kind } from "../shared/types.ts";
import type { Queries } from "./db.ts";
import { getMonth, getSettings, getYear, listExpenses } from "./store.ts";

/*
 * Totals are written as real formulas with their value already filled in, so they keep adding up
 * when someone edits the sheet and still show in viewers that don't calculate.
 */

const HEAD = { fontWeight: "bold", backgroundColor: "#e4d9d0", bottomBorderStyle: "thin", bottomBorderColor: "#8a7568" } as const;
const TOTAL = { fontWeight: "bold", topBorderStyle: "thin", topBorderColor: "#8a7568" } as const;
const GRAND = { fontWeight: "bold", topBorderStyle: "medium", topBorderColor: "#1f3fae", backgroundColor: "#e9ebf5" } as const;
const GROUPS: [Kind, string][] = [["fixed", "Fixed"], ["estimated", "Estimated"]];

const letter = (column: number): string => (column > 26 ? letter(Math.floor((column - 1) / 26)) : "") + String.fromCharCode(65 + ((column - 1) % 26));
const text = (value: string, style: object = {}): Cell => ({ value, type: String, ...style }) as CellObject;
const monthName = (month: string, style: "short" | "long") =>
  new Intl.DateTimeFormat("en-GB", { month: style, ...(style === "long" ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`));

/** Whole numbers stay whole, two decimals appear for all as soon as one amount needs them, and zero is a dash. */
function formatFor(amounts: number[]) {
  const number = amounts.some((a) => a % 100 !== 0) ? "#,##0.00" : "#,##0";
  return `${number};-${number};"-"`;
}

const finish = async (sheets: Sheet<FileContent>[]) => new Uint8Array(await writeExcelFile(sheets, { fontFamily: "Calibri", fontSize: 11 }).toArrayBuffer());

interface Line {
  name: string;
  color: string;
  kind: Kind;
  values: number[];
}

/** A block per group, a total under each, and a grand total: the shape of the original budget list. */
function groupedSheet(title: string, columns: string[], lines: Line[], extra: { header: string; formula: (row: number) => string; value: (values: number[]) => number }) {
  const width = columns.length + 1;
  const format = formatFor(lines.flatMap((l) => l.values));
  const money = (value: number, style: object = {}, formula?: string): Cell =>
    ({ value: value / 100, type: Number, format, align: "right", ...(formula ? { formula } : {}), ...style }) as CellObject;
  const add = (values: number[][]) => columns.map((_, i) => values.reduce((sum, v) => sum + v[i], 0));

  const data: Row[] = [
    [null, text(title, { fontWeight: "bold", fontSize: 16, height: 26 })],
    [],
    [text("", HEAD), text("Category", HEAD), ...columns.map((c) => text(c, { ...HEAD, align: "right" })), text(extra.header, { ...HEAD, align: "right" })],
  ];
  const totals: number[] = [];
  for (const [kind, label] of GROUPS) {
    const own = lines.filter((l) => l.kind === kind);
    if (!own.length) continue;
    data.push([null, text(label, { fontWeight: "bold" })]);
    const first = data.length + 1;
    for (const line of own) {
      const at = data.length + 1;
      data.push([
        text("", { backgroundColor: line.color }),
        text(line.name),
        ...line.values.map((v) => money(v)),
        money(extra.value(line.values), {}, extra.formula(at)),
      ]);
    }
    const last = data.length;
    const sums = add(own.map((l) => l.values));
    sums.push(extra.value(sums));
    data.push([null, text(`${label} total`, TOTAL), ...sums.map((v, i) => money(v, TOTAL, `SUM(${letter(i + 3)}${first}:${letter(i + 3)}${last})`))]);
    totals.push(data.length);
    data.push([]);
  }
  const sums = add(lines.map((l) => l.values));
  sums.push(extra.value(sums));
  data.push([text("", GRAND), text("Grand total", GRAND), ...sums.map((v, i) => money(v, GRAND, totals.map((r) => `${letter(i + 3)}${r}`).join("+") || undefined))]);
  return { data, columns: [{ width: 2.5 }, { width: 30 }, ...Array.from({ length: width }, () => ({ width: 13 }))], stickyRowsCount: 3, stickyColumnsCount: 2, showGridLines: false };
}

async function entriesSheet(db: Queries, filter: ExpenseFilter, lines: { id: number; name: string; color: string; kind: Kind }[], currency: string): Promise<Sheet<FileContent>> {
  const { items } = await listExpenses(db, filter, 0, 100_000);
  const category = new Map(lines.map((l) => [l.id, l]));
  const format = formatFor(items.map((e) => e.amount));
  const total = items.reduce((sum, e) => sum + e.amount, 0) / 100;
  const last = Math.max(items.length + 3, 4);
  const data: Row[] = [
    // SUBTOTAL follows the filter buttons, so filtering in Excel changes the total too.
    [null, text("Total of the rows shown", { fontWeight: "bold" }), null, null, { value: total, type: Number, format, fontWeight: "bold", align: "right", formula: `SUBTOTAL(109,E4:E${last})` } as CellObject],
    [],
    [text("Date", HEAD), text("Category", HEAD), text("Group", HEAD), text("Description", HEAD), text(`Amount (${currency})`, { ...HEAD, align: "right" })],
    ...items.map((e): Row => {
      const own = category.get(e.categoryId)!;
      return [
        { value: new Date(`${e.spentOn}T00:00:00Z`), type: Date, format: "dd mmm yyyy", align: "left" } as CellObject,
        text(own.name),
        text(own.kind === "fixed" ? "Fixed" : "Estimated"),
        text(e.description, { wrap: true }),
        { value: e.amount / 100, type: Number, format } as CellObject,
      ];
    }),
  ];
  return {
    sheet: "Entries",
    data,
    columns: [{ width: 14 }, { width: 30 }, { width: 12 }, { width: 46 }, { width: 16 }],
    stickyRowsCount: 3,
    ...(items.length ? { autoFilter: { from: { row: 3, column: 1 }, to: { row: last, column: 5 } } } : {}),
  };
}

export async function monthWorkbook(db: Queries, month: string) {
  const [view, { currency }] = await Promise.all([getMonth(db, month), getSettings(db)]);
  const summary = groupedSheet(
    `${monthName(month, "long")} (${currency})`,
    ["Planned", "Spent"],
    view.categories.map((c) => ({ ...c, values: [c.planned, c.spent] })),
    { header: "Left", formula: (row) => `C${row}-D${row}`, value: ([planned, spent]) => planned - spent },
  );
  return finish([
    { sheet: monthName(month, "long"), ...summary },
    await entriesSheet(db, { from: `${month}-01`, to: `${month}-31`, sort: "oldest" }, view.categories, currency),
  ]);
}

export async function yearWorkbook(db: Queries, year: number) {
  const [view, { currency }] = await Promise.all([getYear(db, year), getSettings(db)]);
  const spent = new Map(view.months.map((m) => [m.month, new Map(m.parts.map((p) => [p.id, p.amount]))]));
  const summary = groupedSheet(
    `${year} (${currency})`,
    monthsOf(year).map((m) => monthName(m, "short")),
    view.categories.map((c) => ({ ...c, values: monthsOf(year).map((m) => spent.get(m)?.get(c.id) ?? 0) })),
    { header: "Year", formula: (row) => `SUM(C${row}:N${row})`, value: (values) => values.slice(0, 12).reduce((sum, v) => sum + v, 0) },
  );
  return finish([
    { sheet: String(year), orientation: "landscape", ...summary },
    await entriesSheet(db, { from: `${year}-01-01`, to: `${year}-12-31`, sort: "oldest" }, view.categories, currency),
  ]);
}

export async function entriesWorkbook(db: Queries, filter: ExpenseFilter) {
  const [{ categories }, { currency }] = await Promise.all([getYear(db, new Date().getFullYear()), getSettings(db)]);
  return finish([await entriesSheet(db, filter, categories, currency)]);
}
