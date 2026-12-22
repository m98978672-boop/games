import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export function McButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      // keep keyboard shortcuts working: buttons never steal focus on click
      onMouseDown={(e) => e.preventDefault()}
      className={cn("mc-btn h-9 px-3 text-[15px]", className)}
    />
  );
}

const HEART = [".XX...XX.", "XXXX.XXXX", "XXXXXXXXX", "XXXXXXXXX", ".XXXXXXX.", "..XXXXX..", "...XXX...", "....X...."];
const HEART_PATH = HEART.flatMap((row, y) => [...row].map((c, x) => (c === "X" ? `M${x} ${y}h1v1h-1z` : ""))).join("");

export function Hearts({ value, max = 10, size = 12 }: { value: number; max?: number; size?: number }) {
  return (
    <span className="inline-flex gap-[1px]" aria-label={`${value} из ${max}`}>
      {Array.from({ length: max }, (_, i) => {
        const full = value >= i + 1;
        const half = !full && value > i;
        return (
          <svg key={i} width={size} height={(size * 8) / 9} viewBox="-0.5 -0.5 10 9" shapeRendering="crispEdges">
            <path d={HEART_PATH} fill="#3a1414" stroke="#000" strokeWidth={0.9} />
            <path d={HEART_PATH} fill="#3a1414" />
            {(full || half) && <path d={HEART_PATH} fill="#ff2a2a" style={half ? { clipPath: "inset(0 50% 0 0)" } : undefined} />}
            {full && <path d="M1 1h2v1h-1v1h-1z" fill="#ffc4c4" />}
          </svg>
        );
      })}
    </span>
  );
}

export function Segments({ value, color }: { value: number; color: string }) {
  return (
    <span className="inline-flex gap-[2px]">
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className="h-2.5 w-2 border border-black/70"
          style={{ background: i < value ? color : "#2c2233", boxShadow: i < value ? "inset 1px 1px 0 rgb(255 255 255 / .45)" : undefined }}
        />
      ))}
    </span>
  );
}
