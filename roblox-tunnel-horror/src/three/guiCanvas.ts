import type { RNode } from './sceneData';

// Tiny canvas renderer for the Roblox GUI trees produced by the builder
// (ScreenGui / SurfaceGui → Frame, TextLabel, TextButton, ImageLabel + UI modifiers).

interface Rect { x: number; y: number; w: number; h: number }
export interface GuiOpts { show?: Set<string>; hide?: Set<string> }

const FONTS: Record<string, string> = {
  SpecialElite: '"Special Elite", "Courier New", monospace',
  PermanentMarker: '"Permanent Marker", "Comic Sans MS", "Segoe Print", cursive',
  Oswald: 'Oswald, "Arial Narrow", Impact, sans-serif',
  RobotoMono: '"Roboto Mono", Consolas, "Courier New", monospace',
  Creepster: 'Creepster, "Permanent Marker", fantasy',
};
const GUI_OBJECTS = new Set(['Frame', 'TextLabel', 'TextButton', 'ImageLabel', 'ImageButton']);
const rgba = (c: number[] | undefined, a: number, d: number[]) => {
  const k = c ?? d;
  return `rgba(${k[0] | 0},${k[1] | 0},${k[2] | 0},${Math.max(0, Math.min(1, a))})`;
};
const child = (n: RNode, cls: string) => n.ch?.find((c) => c.c === cls);

function roundRectPath(ctx: CanvasRenderingContext2D, r: Rect, radius: number) {
  const rad = Math.min(radius, r.w / 2, r.h / 2);
  ctx.beginPath();
  ctx.moveTo(r.x + rad, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rad);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rad);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, rad);
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, rad);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, wrap: boolean) {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    if (!wrap) { out.push(para); continue; }
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (line && ctx.measureText(test).width > maxW) { out.push(line); line = word; } else line = test;
    }
    out.push(line);
  }
  return out;
}

function drawText(ctx: CanvasRenderingContext2D, n: RNode, r: Rect) {
  const p = n.p ?? {};
  const text: string = p.Text ?? '';
  if (!text) return;
  const family = FONTS[p.Font as string] ?? 'Tahoma, Verdana, sans-serif';
  const padL = child(n, 'UIPadding')?.p?.PaddingLeft?.[1] ?? 0;
  const box = { x: r.x + padL, y: r.y, w: r.w - padL, h: r.h };
  let size: number = p.TextSize ?? 14;
  let lines: string[];
  if (p.TextScaled) {
    const raw = text.split('\n');
    size = Math.max(4, (box.h / raw.length) * 0.78);
    ctx.font = `${size}px ${family}`;
    const widest = Math.max(...raw.map((l) => ctx.measureText(l).width));
    if (widest > box.w * 0.96) size *= (box.w * 0.96) / widest;
    lines = raw;
  } else {
    ctx.font = `${size}px ${family}`;
    lines = wrapLines(ctx, text, box.w, p.TextWrapped === true);
  }
  ctx.font = `${size}px ${family}`;
  const lh = size * 1.18;
  const xa = p.TextXAlignment ?? 'Center';
  const ya = p.TextYAlignment ?? 'Center';
  const total = lines.length * lh;
  let y = ya === 'Top' ? box.y : ya === 'Bottom' ? box.y + box.h - total : box.y + (box.h - total) / 2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = xa === 'Left' ? 'left' : xa === 'Right' ? 'right' : 'center';
  const x = xa === 'Left' ? box.x : xa === 'Right' ? box.x + box.w : box.x + box.w / 2;
  const stroke = child(n, 'UIStroke');
  ctx.fillStyle = rgba(p.TextColor3, 1 - (p.TextTransparency ?? 0), [27, 42, 53]);
  for (const line of lines) {
    if (stroke && stroke.p?.ApplyStrokeMode === 'Contextual') {
      ctx.lineWidth = (stroke.p?.Thickness ?? 1) * 2;
      ctx.strokeStyle = rgba(stroke.p?.Color, 1, [0, 0, 0]);
      ctx.strokeText(line, x, y + lh / 2);
    }
    ctx.fillText(line, x, y + lh / 2);
    y += lh;
  }
}

function drawObject(ctx: CanvasRenderingContext2D, n: RNode, parent: Rect, opts: GuiOpts, forced?: { x: number; y: number }) {
  const p = n.p ?? {};
  if (opts.hide?.has(n.n)) return;
  if (p.Visible === false && !opts.show?.has(n.n)) return;
  const S = p.Size ?? [0, 0, 0, 0];
  const P = p.Position ?? [0, 0, 0, 0];
  const A = p.AnchorPoint ?? [0, 0];
  let w = parent.w * S[0] + S[1];
  let h = parent.h * S[2] + S[3];
  const ratio = child(n, 'UIAspectRatioConstraint')?.p?.AspectRatio;
  if (ratio) { if (w / h > ratio) w = h * ratio; else h = w / ratio; }
  const r: Rect = forced
    ? { x: forced.x, y: forced.y, w, h }
    : { x: parent.x + parent.w * P[0] + P[1] - A[0] * w, y: parent.y + parent.h * P[2] + P[3] - A[1] * h, w, h };

  ctx.save();
  if (p.Rotation) {
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate((p.Rotation * Math.PI) / 180);
    ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
  }
  const bt = p.BackgroundTransparency ?? 0;
  const cornerNode = child(n, 'UICorner');
  const cr = cornerNode?.p?.CornerRadius;
  const radius = cr ? cr[0] * Math.min(r.w, r.h) + cr[1] : 0;
  const stroke = child(n, 'UIStroke');
  if (bt < 1) {
    const grad = child(n, 'UIGradient');
    const base = p.BackgroundColor3 ?? [163, 162, 165];
    if (grad) {
      const ang = (((grad.p?.Rotation ?? 0) as number) * Math.PI) / 180;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      const dx = (Math.cos(ang) * r.w) / 2, dy = (Math.sin(ang) * r.h) / 2;
      const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      const ts: [number, number][] = grad.p?.Transparency ?? [[0, 0], [1, 0]];
      const cs: [number, number[]][] | undefined = grad.p?.Color;
      for (let i = 0; i < 2; i++) {
        const t = ts[Math.min(i, ts.length - 1)];
        const tint = cs ? cs[Math.min(i, cs.length - 1)][1] : [255, 255, 255];
        g.addColorStop(i, rgba([base[0] * tint[0] / 255, base[1] * tint[1] / 255, base[2] * tint[2] / 255], (1 - t[1]) * (1 - bt), base));
      }
      ctx.fillStyle = g;
    } else ctx.fillStyle = rgba(base, 1 - bt, base);
    if (radius > 0) { roundRectPath(ctx, r, radius); ctx.fill(); } else ctx.fillRect(r.x, r.y, r.w, r.h);
  }
  if ((n.c === 'ImageLabel' || n.c === 'ImageButton') && opts.show?.has('__images')) {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8);
    ctx.setLineDash([]);
  }
  if (stroke && stroke.p?.ApplyStrokeMode !== 'Contextual') {
    ctx.lineWidth = stroke.p?.Thickness ?? 1;
    ctx.strokeStyle = rgba(stroke.p?.Color, 1 - (stroke.p?.Transparency ?? 0), [0, 0, 0]);
    if (radius > 0) { roundRectPath(ctx, r, radius); ctx.stroke(); } else ctx.strokeRect(r.x, r.y, r.w, r.h);
  }
  if (n.c === 'TextLabel' || n.c === 'TextButton') drawText(ctx, n, r);
  drawChildren(ctx, n, r, opts);
  ctx.restore();
}

function drawChildren(ctx: CanvasRenderingContext2D, n: RNode, r: Rect, opts: GuiOpts) {
  const kids = (n.ch ?? []).filter((c) => GUI_OBJECTS.has(c.c));
  const layout = child(n, 'UIListLayout');
  if (layout) {
    const horizontal = layout.p?.FillDirection === 'Horizontal';
    const pad = layout.p?.Padding?.[1] ?? 0;
    const sorted = [...kids].sort((a, b) => (a.p?.LayoutOrder ?? 0) - (b.p?.LayoutOrder ?? 0));
    const sizes = sorted.map((k) => {
      const S = k.p?.Size ?? [0, 0, 0, 0];
      return { w: r.w * S[0] + S[1], h: r.h * S[2] + S[3] };
    });
    const total = sizes.reduce((a, s) => a + (horizontal ? s.w : s.h), 0) + pad * Math.max(0, sorted.length - 1);
    let cursor = 0;
    if (layout.p?.HorizontalAlignment === 'Center' && horizontal) cursor = (r.w - total) / 2;
    sorted.forEach((k, i) => {
      drawObject(ctx, k, r, opts, horizontal ? { x: r.x + cursor, y: r.y } : { x: r.x, y: r.y + cursor });
      cursor += (horizontal ? sizes[i].w : sizes[i].h) + pad;
    });
    return;
  }
  const sorted = kids.map((k, i) => ({ k, i })).sort((a, b) => (a.k.p?.ZIndex ?? 1) - (b.k.p?.ZIndex ?? 1) || a.i - b.i);
  for (const { k } of sorted) drawObject(ctx, k, r, opts);
}

/** Draws a ScreenGui / SurfaceGui root into the given canvas rectangle. */
export function drawGui(ctx: CanvasRenderingContext2D, root: RNode, w: number, h: number, opts: GuiOpts = {}) {
  drawChildren(ctx, root, { x: 0, y: 0, w, h }, opts);
}

export function hasGuiContent(root: RNode) {
  return (root.ch ?? []).some((c) => GUI_OBJECTS.has(c.c));
}
