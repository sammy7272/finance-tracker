import { addDays, addMonths, dateIn, daysIn, monthOf, today } from "../shared/dates.ts";
import type { PlanLine } from "../shared/types.ts";
import type { DB } from "./db.ts";
import { addExpense, applyPlan, getBudget } from "./store.ts";

/** Made-up numbers for looking around. The demo lives in memory, so nothing here ever touches real entries. */
const HOUSEHOLD: { name: string; kind: PlanLine["kind"]; planned: number; times: number; notes: string[] }[] = [
  { name: "House rent", kind: "fixed", planned: 65000, times: 1, notes: ["Paid by bank transfer"] },
  { name: "House help", kind: "fixed", planned: 14000, times: 1, notes: ["Monthly salary"] },
  { name: "Internet", kind: "fixed", planned: 3500, times: 1, notes: ["Fibre bill"] },
  { name: "School fees", kind: "fixed", planned: 18000, times: 1, notes: ["Tuition"] },
  { name: "Electricity", kind: "estimated", planned: 24000, times: 1, notes: ["Bill for last month"] },
  { name: "Gas", kind: "estimated", planned: 9000, times: 1, notes: ["Bill for last month"] },
  { name: "Petrol", kind: "estimated", planned: 18000, times: 5, notes: ["Full tank", "Half tank", "Top-up before the trip"] },
  { name: "Groceries", kind: "estimated", planned: 58000, times: 14, notes: ["Vegetables and fruit", "Chicken and eggs", "Flour, rice, lentils", "Milk and yogurt", "Weekly shop", "Tea, sugar, oil"] },
  { name: "Medicine", kind: "estimated", planned: 8000, times: 2, notes: ["Pharmacy", "Doctor visit", "Blood test"] },
  { name: "Eating out", kind: "estimated", planned: 12000, times: 4, notes: ["Dinner with family", "Burgers", "Tea and samosas", "Birthday cake"] },
  { name: "Miscellaneous", kind: "estimated", planned: 9000, times: 4, notes: ["Light bulbs", "Barber", "Shoe repair", "Gift for a cousin", "Stationery"] },
];

export async function fillDemo(db: DB) {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  await applyPlan(db, HOUSEHOLD.map((h) => ({ name: h.name, kind: h.kind, amount: h.planned * 100 })), monthOf(today()));
  const ids = new Map((await getBudget(db, monthOf(today()))).map((c) => [c.name, c.id]));

  for (let back = 13; back >= 0; back--) {
    const month = addMonths(monthOf(today()), -back);
    const mood = 0.82 + random() * 0.32;
    for (const h of HOUSEHOLD) {
      for (let i = 0; i < h.times; i++) {
        const day = h.times === 1 ? 1 + Math.floor(random() * 9) : 1 + Math.floor(((i + random()) / h.times) * daysIn(month));
        const spentOn = dateIn(month, Math.min(day, daysIn(month)));
        const share = h.kind === "fixed" ? 1 : (mood * (0.6 + random() * 0.8)) / h.times;
        if (spentOn >= addDays(today(), 1)) continue;
        await addExpense(db, {
          categoryId: ids.get(h.name)!,
          amount: h.kind === "fixed" ? h.planned * 100 : Math.max(50, Math.round((h.planned * share) / 10) * 10) * 100,
          description: h.notes[Math.floor(random() * h.notes.length)],
          spentOn,
        });
      }
    }
  }
}
