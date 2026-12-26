"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { Engine } from "@/game/engine";
import { BASE_X, BASE_Z, EDGES, NODES, RAIL_Z, SEAT_COLOR, SEA_X, SITES, STOPS, CITIES, HALF } from "@/game/world";
import { t, type Lang } from "@/game/i18n";

const S = 800; // полуширина карты в метрах

export default function Minimap({ engine, onClick, lang }: { engine: RefObject<Engine | null>; onClick: () => void; lang: Lang }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!, R = 440;
    c.width = c.height = R;
    const bg = document.createElement("canvas");
    bg.width = bg.height = R;
    const b = bg.getContext("2d")!, p = (v: number) => ((v + S) / (2 * S)) * R;
    b.fillStyle = "#c9d6b4"; b.fillRect(0, 0, R, R);
    b.fillStyle = "#8fbccb"; b.fillRect(0, 0, p(SEA_X), R);
    b.fillStyle = "#dedbd0";
    for (const q of CITIES) b.fillRect(p(q.x - HALF), p(q.z - HALF), p(HALF * 2) - p(0), p(HALF * 2) - p(0));
    b.strokeStyle = "#8d8f86"; b.lineWidth = 2; b.setLineDash([5, 4]); b.beginPath(); b.moveTo(0, p(RAIL_Z)); b.lineTo(R, p(RAIL_Z)); b.stroke(); b.setLineDash([]);
    for (const [w, col] of [[6, "#8a8f8c"], [3.5, "#ffffff"]] as const) {
      b.strokeStyle = col; b.lineWidth = w; b.lineCap = "round"; b.beginPath();
      for (const [i, j] of EDGES) { b.moveTo(p(NODES[i][0]), p(NODES[i][1])); b.lineTo(p(NODES[j][0]), p(NODES[j][1])); }
      b.stroke();
    }
    b.fillStyle = "#1f5f9c";
    for (const s of SITES) b.fillRect(p(STOPS[s.id].x) - 5, p(STOPS[s.id].z) - 9, 10, 10);
    BASE_X.forEach((x, i) => { b.fillStyle = "#" + SEAT_COLOR[i].toString(16).padStart(6, "0"); b.fillRect(p(x) - 8, p(BASE_Z) - 5, 16, 10); });
    const draw = () => {
      const e = engine.current;
      g.drawImage(bg, 0, 0);
      if (!e) return;
      const pts = e.guidePts(), to = e.targetStop();
      if (pts) { g.strokeStyle = "#d18a00"; g.lineWidth = 6; g.lineJoin = "round"; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(p(q[0]), p(q[1])) : g.moveTo(p(q[0]), p(q[1])))); g.stroke(); }
      if (to) { const s = STOPS[to]; g.fillStyle = "#ffcc1f"; g.strokeStyle = "#1d2224"; g.lineWidth = 3; g.beginPath(); g.rect(p(s.x) - 9, p(s.z) - 9, 18, 18); g.fill(); g.stroke(); }
      for (const d of e.dots()) {
        g.fillStyle = "#" + d.color.toString(16).padStart(6, "0"); g.strokeStyle = "#fff"; g.lineWidth = 2.5;
        if (d.me) {
          g.save(); g.translate(p(d.x), p(d.z)); g.rotate(Math.PI - e.drive.h); g.strokeStyle = "#1d2224";
          g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.fill(); g.stroke(); g.restore();
        } else { g.beginPath(); g.arc(p(d.x), p(d.z), d.big ? 8 : 5, 0, 7); g.fill(); g.stroke(); }
      }
    };
    draw();
    const t = setInterval(draw, 150);
    return () => clearInterval(t);
  }, [engine]);
  return (
    <button onClick={onClick} aria-label={t(lang, "mapAria")} className="block overflow-hidden rounded-lg border-[3px] border-white shadow-[0_2px_8px_rgba(0,0,0,.25)]">
      <canvas ref={ref} className="block size-24 sm:size-44" />
    </button>
  );
}
