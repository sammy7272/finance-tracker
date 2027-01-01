export type Point = [x: number, y: number];

const f = (v: number) => v.toFixed(1);

/**
 * Joins points with soft steps. Every interval uses the same easing, so stacked layers drawn this way
 * can never cross, and a day without spending stays level instead of being smoothed into a slope.
 */
export function terrace(points: Point[]): string {
  let path = "";
  for (const [i, [x, y]] of points.entries()) {
    if (i === 0) {
      path += `${f(x)},${f(y)}`;
      continue;
    }
    const [x0, y0] = points[i - 1];
    const reach = (x - x0) * 0.45;
    path += y === y0 ? `L${f(x)},${f(y)}` : `C${f(x0 + reach)},${f(y0)} ${f(x - reach)},${f(y)} ${f(x)},${f(y)}`;
  }
  return path;
}
