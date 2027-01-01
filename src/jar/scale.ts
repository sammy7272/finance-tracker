const WIDTH = 512;
const HEIGHT = 1408;

/** Round steps that leave four to eight labels on the glass. */
export function niceStep(max: number): number {
  const power = 10 ** Math.floor(Math.log10(max / 4));
  for (const step of [1, 2, 2.5, 5, 10]) if (max / (step * power) <= 8) return step * power;
  return 10 * power;
}

/** The scale etched on the glass. Its alpha is the ink; the shader wraps it around the jar. */
export function drawScale(max: number, label: (value: number) => string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.font = "480 50px Geologica, sans-serif";
  g.textBaseline = "middle";
  const step = niceStep(max);
  const minor = step / 5;
  for (let i = 0; i * minor < max * 0.99; i++) {
    const y = HEIGHT - (((i * minor) / max + 0.05) / 1.1) * HEIGHT;
    const major = i % 5 === 0;
    g.fillRect(0, y - (major ? 3 : 2), major ? 96 : 46, major ? 6 : 4);
    if (major && i > 0) g.fillText(label(i * minor), 118, y);
  }
  return canvas;
}
