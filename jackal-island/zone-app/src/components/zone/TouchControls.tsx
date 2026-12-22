import { useRef, useState, type PointerEvent } from "react";
import type { Zone } from "@/zone/zone";

const REACH = 48;

/** Left thumb walks, right thumb looks around, buttons on the right shoot and jump. */
export function TouchControls({ zone }: { zone: Zone }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  const drive = (e: PointerEvent) => {
    if (!origin.current) return;
    let x = (e.clientX - origin.current.x) / REACH;
    let y = (e.clientY - origin.current.y) / REACH;
    const len = Math.max(1, Math.hypot(x, y));
    x /= len;
    y /= len;
    setKnob({ x, y });
    zone.touchMove(x, y);
  };
  const release = () => {
    origin.current = null;
    setKnob({ x: 0, y: 0 });
    zone.touchMove(0, 0);
  };
  const hold = (what: "jump" | "fire") => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      zone.touchPress(what, true);
    },
    onPointerUp: () => zone.touchPress(what, false),
    onPointerCancel: () => zone.touchPress(what, false),
  });

  return (
    <div className="pointer-events-auto absolute inset-0 touch-none">
      <div
        className="absolute inset-0"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!last.current) return;
          zone.touchLook(e.clientX - last.current.x, e.clientY - last.current.y);
          last.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      />
      <div
        className="absolute bottom-20 left-5 h-32 w-32 rounded-full border-2 border-white/50 bg-black/30"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const r = e.currentTarget.getBoundingClientRect();
          origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          drive(e);
        }}
        onPointerMove={drive}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div
          className="absolute top-1/2 left-1/2 h-14 w-14 border-2 border-black bg-white/70"
          style={{ transform: `translate(calc(-50% + ${knob.x * REACH}px), calc(-50% + ${knob.y * REACH}px))` }}
        />
      </div>
      <button type="button" className="mc-btn mc-btn-fire absolute right-5 bottom-24 h-20 w-20 text-[15px]" {...hold("fire")}>
        Огонь
      </button>
      <button type="button" className="mc-btn absolute right-28 bottom-20 h-14 w-14 text-[18px]" aria-label="Прыжок" {...hold("jump")}>
        ▲
      </button>
      <button type="button" className="mc-btn absolute right-28 bottom-36 h-12 w-14 text-[18px]" aria-label="Перезарядить" onClick={() => zone.reload()}>
        ⟳
      </button>
    </div>
  );
}
