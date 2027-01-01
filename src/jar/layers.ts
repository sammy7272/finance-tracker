import type { SceneLayer } from "./scene";
import { MAX_LAYERS } from "./shader";

/** Stands for several small categories sharing one layer. */
export const OTHERS = -1;

/** How much the full height of the jar stands for: a little more than the budget, or than what was spent. */
export const jarScale = (planned: number, spent: number) => Math.max(planned * 1.15, spent * 1.05) || 10_000_00;

/** Bottom to top, in the order of the budget. The renderer has a fixed number of layers; past that, the smallest share one. */
export function toLayers(categories: { id: number; color: string; spent: number }[], max: number): SceneLayer[] {
  const used = categories.filter((c) => c.spent > 0);
  const kept = used.length <= MAX_LAYERS ? used : used.toSorted((a, b) => b.spent - a.spent).slice(0, MAX_LAYERS - 1);
  const layers = used.filter((c) => kept.includes(c)).map((c) => ({ id: c.id, color: c.color, share: c.spent / max }));
  const rest = used.filter((c) => !kept.includes(c)).reduce((sum, c) => sum + c.spent, 0);
  return rest ? [...layers, { id: OTHERS, color: "#9a8a7d", share: rest / max }] : layers;
}
