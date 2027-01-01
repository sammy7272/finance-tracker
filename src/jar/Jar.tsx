import { type PointerEvent, useEffect, useMemo, useRef } from "react";
import type { MonthView } from "../../shared/types";
import { monthName } from "../lib/dates";
import { useMoney } from "../lib/money";
import { OTHERS, jarScale, toLayers } from "./layers";
import { drawScale } from "./scale";
import { JarScene, type SceneLayer } from "./scene";
import { useScene } from "./use-scene";

interface Props {
  view: MonthView;
  active: number | null;
  onActive: (id: number | null) => void;
  onOpen: (id: number) => void;
}

export function Jar({ view, active, onActive, onOpen }: Props) {
  const money = useMoney();
  const host = useRef<HTMLDivElement>(null);
  const shown = useRef<MonthView | null>(null);
  const { scene, flat } = useScene(host, JarScene.create);
  const max = jarScale(view.planned, view.spent);
  const layers = useMemo(() => toLayers(view.categories, max), [view, max]);

  useEffect(() => {
    if (!scene) return;
    let current = true;
    const put = () => current && scene.setScale(drawScale(max / 100, (value) => money.short(value * 100)));
    put();
    // Draw it again in the right typeface once that has arrived.
    if (!document.fonts.check("480 50px Geologica")) void document.fonts.load("480 50px Geologica").then(put);
    return () => {
      current = false;
    };
  }, [scene, max, money]);

  useEffect(() => {
    const before = shown.current;
    shown.current = scene && view;
    if (!scene) return;
    // More in the same month than a moment ago means something was just added: pour it in.
    const grew = before?.month === view.month && view.count > before.count
      ? view.categories.find((c) => c.spent > (before.categories.find((b) => b.id === c.id)?.spent ?? 0))
      : undefined;
    scene.setLayers(layers, view.planned ? view.planned / max : null, { enter: !before, poured: grew?.id });
  }, [scene, view, layers, max]);

  useEffect(() => scene?.lift(active), [scene, active, layers]);

  const at = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return { left: (event.clientX - box.left) / box.width, top: (event.clientY - box.top) / box.height };
  };
  const layerAt = (event: PointerEvent) => {
    const { left, top } = at(event);
    const id = scene?.layerAt(left, top) ?? null;
    return id === OTHERS ? null : id;
  };

  const chosen = view.categories.find((c) => c.id === active && c.spent > 0);
  const spot = chosen && scene?.anchor(chosen.id);
  const summary = `A jar holding what was spent in ${monthName(view.month)}: ${money.full(view.spent)}${view.planned ? ` against a budget of ${money.full(view.planned)}, marked by a blue ring` : ""}. The table beside it has every amount.`;

  return (
    <div className="jar">
      <div className="jar-float">
        <div
          ref={host}
          role="img"
          aria-label={summary}
          className="jar-box"
          data-over={active !== null || undefined}
          onPointerMove={(event) => {
            const { left, top } = at(event);
            scene?.look(left * 2 - 1, top * 2 - 1);
            if (event.pointerType !== "touch") onActive(layerAt(event));
          }}
          onPointerLeave={(event) => {
            scene?.look(0, 0);
            if (event.pointerType !== "touch") onActive(null);
          }}
          onPointerUp={(event) => {
            const id = layerAt(event);
            // A first tap shows what the layer is. The second one opens it.
            if (event.pointerType === "touch" && id !== active) onActive(id);
            else if (id !== null) onOpen(id);
          }}
        >
          {flat && <FlatJar layers={layers} ring={view.planned / max} />}
        </div>
        {chosen && spot && (
          <div className="jar-tag glass glass-solid" style={{ left: `${spot.left * 100}%`, top: `${spot.top * 100}%` }} aria-hidden="true">
            <span className="block leading-snug">{chosen.name}</span>
            <span className="block text-lead font-medium leading-tight tabular-nums">{money.full(chosen.spent)}</span>
          </div>
        )}
      </div>
      <div className="jar-shadow" />
    </div>
  );
}

/** For browsers without WebGL 2: the same layers, without the glass. */
export function FlatJar({ layers, ring }: { layers: SceneLayer[]; ring: number }) {
  return (
    <div className="jar-flat">
      {layers.map((l) => (
        <div key={l.id} className="pigment" style={{ height: `${l.share * 100}%`, "--c": l.color }} />
      ))}
      {ring > 0 && <div className="jar-flat-ring" style={{ bottom: `${ring * 100}%` }} />}
    </div>
  );
}
