import assert from "node:assert/strict";
import { test } from "node:test";
import { addMonths, daysIn, isDate } from "./dates.ts";
import { parseAmount, parsePlan } from "./plan-text.ts";

test("reads a budget typed as a chat message", () => {
  const { lines, unread } = parsePlan(`
Monthly Budget

Fixed:

House rent = 60000
Cook = 12000

Total : 72000

Estimated:

-- Power Bill = 21,000
-- Petrol     = 18000
-- school van  = 9.5k
-- Medicine + Doctor fee = Rs. 8000/-

Total : 56500

Grand Total : 72000 + 56500 = 128500`);
  assert.deepEqual(lines, [
    { name: "House rent", kind: "fixed", amount: 6000000 },
    { name: "Cook", kind: "fixed", amount: 1200000 },
    { name: "Power Bill", kind: "estimated", amount: 2100000 },
    { name: "Petrol", kind: "estimated", amount: 1800000 },
    { name: "School van", kind: "estimated", amount: 950000 },
    { name: "Medicine + Doctor fee", kind: "estimated", amount: 800000 },
  ]);
  assert.deepEqual(unread, []);
});

test("copes with other ways of writing a list", () => {
  assert.deepEqual(parsePlan("*Fixed*\n1. Rent: 500.50\n2) Wi-Fi - 40\nGym 25").lines, [
    { name: "Rent", kind: "fixed", amount: 50050 },
    { name: "Wi-Fi", kind: "fixed", amount: 4000 },
    { name: "Gym", kind: "fixed", amount: 2500 },
  ]);
  assert.deepEqual(parsePlan("Fixed costs:\nRent = 5\nEstimated costs:\nFood = 7").lines.map((l) => l.kind), ["fixed", "estimated"]);
});

test("hands back lines it cannot read, and keeps the last amount when a name repeats", () => {
  assert.deepEqual(parsePlan("Fixed:\nRent = lots\ncook = 10\nCook = 12"), {
    lines: [{ name: "Cook", kind: "fixed", amount: 1200 }],
    unread: ["Rent = lots"],
  });
});

test("amounts", () => {
  assert.equal(parseAmount("1,500.5"), 150050);
  assert.equal(parseAmount("Rs 70000"), 7000000);
  assert.equal(parseAmount("0.1"), 10);
  for (const bad of ["", "-5", "1.234", "abc", "1e5"]) assert.equal(parseAmount(bad), null, bad);
});

test("dates", () => {
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(daysIn("2028-02"), 29);
  assert.equal(isDate("2026-02-30"), false);
  assert.equal(isDate("2026-02-28"), true);
});
