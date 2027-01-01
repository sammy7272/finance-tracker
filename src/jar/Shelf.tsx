import { useEffect, useMemo, useRef } from "react";
import { Link } from "wouter";
import { monthOf, today } from "../../shared/dates";
import type { YearView } from "../../shared/types";
import { monthShort } from "../lib/dates";
import { useMoney } from "../lib/money";
import { FlatJar } from "./Jar";
import { jarScale, toLayers } from "./layers";
import { JarRenderer, toLinear } from "./renderer";
import { type SceneLayer, prefersStill } from "./scene";
import { Spring } from "./spring";
import { useScene } from "./use-scene";

const RING = toLinear("#1f3fae");

interface SmallJar {
  layers: SceneLayer[];
  ring: number;
}

/** Twelve jars on one canvas. Like the big one, it only draws while something moves. */
class ShelfScene {
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private renderer: JarRenderer;
  private observer: ResizeObserver;
  private jars: SmallJar[] = [];
  private spots: { x: number; y: number; width: number; height: number }[] = [];
  private lifts = Array.from({ length: 12 }, () => new Spring(0, 200, 17));
  private fills = Array.from({ length: 12 }, () => new Spring(0, 80, 16));
  private startedAt = 0;
  private frame = 0;
  private last = 0;

  static async create(host: HTMLElement, onLost: () => void): Promise<ShelfScene | null> {
    const canvas = document.createElement("canvas");
    const renderer = await JarRenderer.create(canvas);
    canvas.addEventListener("webglcontextlost", onLost);
    return renderer && new ShelfScene(host, canvas, renderer);
  }

  private constructor(host: HTMLElement, canvas: HTMLCanvasElement, renderer: JarRenderer) {
    this.host = host;
    this.canvas = canvas;
    this.renderer = renderer;
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(host);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.renderer.dispose();
    this.canvas.remove();
  }

  setJars(jars: SmallJar[]) {
    this.jars = jars;
    this.startedAt = performance.now();
    for (const fill of this.fills) {
      if (prefersStill()) fill.jump(1);
      else fill.target = 1;
    }
    this.wake();
  }

  lift(index: number | null) {
    for (const [i, lift] of this.lifts.entries()) {
      lift.target = i === index ? 1 : 0;
      if (prefersStill()) lift.jump(lift.target);
    }
    this.wake();
  }

  private measure() {
    const box = this.host.getBoundingClientRect();
    this.renderer.resize(this.host.clientWidth, this.host.clientHeight, 2);
    this.spots = [...this.host.querySelectorAll(".shelf-jar")].map((spot) => {
      const { left, top, width, height } = spot.getBoundingClientRect();
      return { x: left - box.left, y: top - box.top, width, height };
    });
    this.draw();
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
    let moving = false;
    for (const lift of this.lifts) if (lift.step(seconds)) moving = true;
    for (const [i, fill] of this.fills.entries()) {
      if (now < this.startedAt + i * 45) moving = true;
      else if (fill.step(seconds)) moving = true;
    }
    this.draw();
    if (moving) this.frame = requestAnimationFrame(this.tick);
  };

  private draw() {
    this.renderer.draw(
      this.spots.flatMap((spot, i) => {
        const jar = this.jars[i];
        if (!jar) return [];
        const [lift, fill] = [this.lifts[i].value, this.fills[i].value];
        let base = 0;
        const layers = jar.layers.map(({ share, color }) => {
          const top = base + share * fill;
          const layer = { base, top, offset: 0, color: toLinear(color) };
          base = top;
          return layer;
        });
        return [
          {
            ...spot, y: spot.y - lift * spot.height * 0.075,
            yaw: i * 1.3 + lift * 0.7, pitch: 0.13,
            layers, pour: 0,
            ring: jar.ring || undefined, ringColor: RING, showScale: false,
          },
        ];
      }),
    );
  }
}

/** A year at a glance. Every jar uses the same scale, so taller really is more. */
export function Shelf({ view }: { view: YearView }) {
  const money = useMoney();
  const host = useRef<HTMLUListElement>(null);
  const { scene, flat } = useScene(host, ShelfScene.create);
  const now = monthOf(today());

  const jars = useMemo(() => {
    const max = Math.max(...view.months.map((m) => jarScale(m.planned, m.spent)));
    return view.months.map((m) => {
      const spent = new Map(m.parts.map((p) => [p.id, p.amount]));
      return { layers: toLayers(view.categories.map((c) => ({ ...c, spent: spent.get(c.id) ?? 0 })), max), ring: m.planned / max };
    });
  }, [view]);

  useEffect(() => scene?.setJars(jars), [scene, jars]);

  return (
    <ul ref={host} className="shelf">
      {view.months.map((m, i) => (
        <li key={m.month} className="contents">
          <Link
            href={m.month === now ? "/" : `/month/${m.month}`}
            className="shelf-spot"
            aria-current={m.month === now ? "date" : undefined}
            onPointerEnter={() => scene?.lift(i)}
            onPointerLeave={() => scene?.lift(null)}
            onFocus={() => scene?.lift(i)}
            onBlur={() => scene?.lift(null)}
          >
            <span className="shelf-jar relative">{flat && <FlatJar layers={jars[i].layers} ring={jars[i].ring} />}</span>
            <span className="shelf-board" />
            <span className="shelf-month">{monthShort(m.month)}</span>
            <span className="text-fine text-soft tabular-nums">{m.spent ? money.short(m.spent) : <span aria-hidden="true">{"\u2013"}</span>}</span>
            <span className="sr-only">{m.spent ? "" : "nothing spent "}{m.planned ? `of ${money.full(m.planned)} planned` : ""}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
