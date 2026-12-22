import { useEffect, useRef } from "react";
import { POIS } from "@/zone/pois";
import type { ZoneHud } from "@/zone/zone";
import { W, D } from "@/zone/voxels";
import { cn } from "@/utils/cn";

interface Props {
  map: HTMLCanvasElement;
  hud: ZoneHud | null;
  size: number;
  /** blocks shown across; the whole map when omitted */
  span?: number;
  selected?: number | null;
  onPick?: (i: number) => void;
}

/** The world as a Minecraft map item; north is up. */
export function MiniMap({ map, hud, size, span = W, selected = null, onPick }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const half = span / 2;
  const clamp = (v: number, max: number) => Math.max(half, Math.min(max - half, v));
  const cx = clamp(hud?.x ?? W / 2, W);
  const cz = clamp(hud?.z ?? D / 2, D);

  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, span, span);
    g.drawImage(map, -(cx - half), -(cz - half));
  }, [map, cx, cz, half, span]);

  const place = (x: number, z: number) => ({ left: `${((x - cx + half) / span) * 100}%`, top: `${((z - cz + half) / span) * 100}%` });

  return (
    <div className="map-frame">
      <div className="relative overflow-hidden" style={{ width: size, height: size }}>
        <canvas ref={canvas} width={span} height={span} className="pixelated block h-full w-full" />
        {onPick &&
          POIS.map((p, i) => (
            <button
              key={p.id}
              type="button"
              title={p.name}
              aria-label={p.name}
              onClick={() => onPick(i)}
              className={cn(
                "pointer-events-auto absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-pointer border-2 border-black hover:bg-white",
                selected === i ? "z-10 h-4 w-4 bg-[#ffff55]" : "bg-[#d8372a]",
              )}
              style={place(p.target[0], p.target[2])}
            />
          ))}
        {hud && (
          <svg
            viewBox="0 0 10 10"
            className="absolute z-10 h-4 w-4 drop-shadow-[0_0_1px_#000]"
            style={{ ...place(hud.x, hud.z), transform: `translate(-50%, -50%) rotate(${hud.heading}deg)` }}
          >
            <path d="M5 0L9 9L5 7L1 9Z" fill="#fff" stroke="#000" strokeWidth={0.9} />
          </svg>
        )}
      </div>
    </div>
  );
}
