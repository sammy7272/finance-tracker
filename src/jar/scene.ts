import { pick, project } from "./geometry";
import { JarRenderer, toLinear } from "./renderer";
import { MAX_LAYERS } from "./shader";
import { Spring } from "./spring";

export interface SceneLayer {
  id: number;
  color: string;
  /** Height as a share of the scale. */
  share: number;
}

interface Layer {
  height: Spring;
  lift: Spring;
  color: number[];
  startsAt: number;
}

/** Looking down only a little, so the front of the dust can be read against the scale. */
const REST = { yaw: 0.1, pitch: 0.14 };
const GAP = 0.042;
const RING = toLinear("#1f3fae");

export const prefersStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The big jar. Draws only while something is moving, so a still jar costs nothing. */
export class JarScene {
  private canvas: HTMLCanvasElement;
  private renderer: JarRenderer;
  private observer: ResizeObserver;
  private layers = new Map<number, Layer>();
  private order: number[] = [];
  private settled: SceneLayer[] = [];
  private yaw = new Spring(REST.yaw, 60, 13);
  private pitch = new Spring(REST.pitch, 60, 13);
  private ring = new Spring(0, 90, 18);
  private pour = new Spring(0, 220, 28);
  private pourColor = [0, 0, 0];
  private pourUntil = 0;
  private hasRing = false;
  private frame = 0;
  private last = 0;
  private size = { width: 1, height: 1 };

  static async create(host: HTMLElement, onLost: () => void): Promise<JarScene | null> {
    // A fresh canvas every time: a canvas whose context was released can never draw again.
    const canvas = document.createElement("canvas");
    const renderer = await JarRenderer.create(canvas);
    canvas.addEventListener("webglcontextlost", onLost);
    return renderer && new JarScene(host, canvas, renderer);
  }

  private constructor(host: HTMLElement, canvas: HTMLCanvasElement, renderer: JarRenderer) {
    this.canvas = canvas;
    this.renderer = renderer;
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    this.observer = new ResizeObserver(() => {
      this.size = { width: host.clientWidth || 1, height: host.clientHeight || 1 };
      renderer.resize(this.size.width, this.size.height);
      this.draw(performance.now());
    });
    this.observer.observe(host);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.renderer.dispose();
    this.canvas.remove();
  }

  setScale(canvas: HTMLCanvasElement) {
    this.renderer.setScale(canvas);
    this.wake();
  }

  /** Bottom to top. `enter` fills the jar layer by layer; `poured` is the layer that something was just added to. */
  setLayers(next: SceneLayer[], ring: number | null, { enter = false, poured }: { enter?: boolean; poured?: number } = {}) {
    const now = performance.now();
    const still = prefersStill();
    const shown = next.filter((l) => l.share > 0);
    this.settled = shown;
    // Layers that just emptied stay in place while they sink.
    const leaving = this.order.filter((id) => !shown.some((l) => l.id === id));
    this.order = [...shown.map((l) => l.id), ...leaving].slice(0, MAX_LAYERS);

    for (const [i, { id, color, share }] of shown.entries()) {
      let layer = this.layers.get(id);
      if (!layer) this.layers.set(id, (layer = { height: new Spring(0, 95, 17), lift: new Spring(0, 260, 24), color: [], startsAt: 0 }));
      layer.color = toLinear(color);
      layer.startsAt = enter ? now + i * 75 : id === poured ? now + 480 : 0;
      if (still) layer.height.jump(share);
      else layer.height.target = share;
    }
    for (const id of leaving) {
      const layer = this.layers.get(id)!;
      if (still) layer.height.jump(0);
      else layer.height.target = 0;
      layer.lift.target = 0;
    }

    if (ring !== null) {
      if (still || !this.hasRing) this.ring.jump(ring);
      else this.ring.target = ring;
    }
    this.hasRing = ring !== null;

    const color = poured !== undefined && this.layers.get(poured)?.color;
    if (color && !still) {
      this.pourColor = color;
      this.pourUntil = now + 1250;
      // Give the sheet a moment to get out of the way.
      setTimeout(() => {
        this.pour.target = 1;
        this.wake();
      }, 240);
    }
    this.wake();
  }

  /** Holds one layer apart from its neighbours. */
  lift(id: number | null) {
    for (const [key, layer] of this.layers) {
      layer.lift.target = key === id && layer.height.target > 0 ? 1 : 0;
      if (prefersStill()) layer.lift.jump(layer.lift.target);
    }
    this.wake();
  }

  /** Turns the jar towards the pointer. Both run from -1 to 1. */
  look(x: number, y: number) {
    if (prefersStill()) return;
    this.yaw.target = REST.yaw + x * 0.3;
    this.pitch.target = REST.pitch + y * 0.055;
    this.wake();
  }

  /** The layer under a point given in fractions of the jar's box. */
  layerAt(left: number, top: number): number | null {
    const share = pick(left, top, this.yaw.value, this.pitch.value, this.size.width / this.size.height);
    if (share === null || share < 0) return null;
    let base = 0;
    for (const { id, share: height } of this.settled) {
      base += height;
      if (share <= base) return id;
    }
    return null;
  }

  /** Where a label for this layer belongs, in fractions of the jar's box. */
  anchor(id: number): { left: number; top: number } | null {
    let base = 0;
    for (const layer of this.settled) {
      if (layer.id === id) return project(0.62, base + layer.share / 2 + GAP, 0.72, REST.pitch, this.size.width / this.size.height);
      base += layer.share;
    }
    return null;
  }

  private wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frame = 0;
    const seconds = Math.min(Math.max(now - this.last, 0) / 1000, 1 / 24);
    this.last = now;
    if (this.pour.target === 1 && now > this.pourUntil) this.pour.target = 0;

    let moving = this.pour.target === 1;
    for (const spring of [this.yaw, this.pitch, this.ring, this.pour]) if (spring.step(seconds)) moving = true;
    for (const layer of this.layers.values()) {
      if (now < layer.startsAt) moving = true;
      else if (layer.height.step(seconds)) moving = true;
      if (layer.lift.step(seconds)) moving = true;
    }
    this.draw(now);
    if (moving) this.frame = requestAnimationFrame(this.tick);
  };

  private draw(now: number) {
    let base = 0;
    let offset = 0;
    const layers = [];
    for (const id of this.order) {
      const { height, lift, color } = this.layers.get(id)!;
      const share = Math.max(height.value, 0);
      if (share < 0.0002) continue;
      layers.push({ base, top: base + share, offset: offset + GAP * lift.value, color });
      base += share;
      offset += 2 * GAP * lift.value;
    }
    this.renderer.draw(
      [
        {
          x: 0, y: 0, ...this.size,
          yaw: this.yaw.value, pitch: this.pitch.value,
          layers,
          pour: Math.max(this.pour.value, 0), pourColor: this.pourColor,
          ring: this.hasRing ? this.ring.value : undefined, ringColor: RING,
          showScale: true,
        },
      ],
      (now / 1000) % 100,
    );
  }
}
