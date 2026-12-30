import type { AnimId, RoleId } from "../data";
import { ANIM_MAP } from "../data";
import type { Rig } from "./animals";

/**
 * Procedural pose writer.
 *
 * Conventions in model space (the animal faces −Z, its right side is +X):
 *  - body / head rx > 0 → nose up, tail down; rx < 0 → lean forward / look down
 *  - tail segment rx > 0 → that segment pitches down; rx < 0 → pitches up
 *  - leg rx > 0 → paw swings forward / up; rx < 0 → swings back
 *  - ear rz offset = side * fold (side = −1 left, +1 right) folds an ear inward
 *  - body rz > 0 rolls the back toward the animal's left
 * Each node has 9 channels: px,py,pz, rx,ry,rz, sx,sy,sz (offsets from rest).
 */

const TAU = Math.PI * 2;
const PX = 0;
const PY = 1;
const PZ = 2;
const RX = 3;
const RY = 4;
const RZ = 5;
const SY = 7;
const SZ = 8;

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeInOut = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 2;
const ramp = (t: number, a: number, b: number) => easeInOut((t - a) / (b - a));

/** Smooth circular pulse: 1 at c, 0 outside ±w (wrapped around a 0..1 loop). */
function bump(t: number, c: number, w: number): number {
  let d = t - c;
  d -= Math.floor(d + 0.5);
  d = Math.abs(d);
  if (d >= w) return 0;
  return 0.5 + 0.5 * Math.cos((Math.PI * d) / w);
}

/** Non-periodic smooth pulse for one-shot motions. */
function pulse(t: number, c: number, w: number): number {
  const d = Math.abs(t - c);
  if (d >= w) return 0;
  return 0.5 + 0.5 * Math.cos((Math.PI * d) / w);
}

export function animDuration(anim: AnimId): number {
  return ANIM_MAP[anim].ticks / 20;
}

export function eyesShut(anim: AnimId, tn: number): boolean {
  return anim === "SLEEP" || (anim === "DEATH" && tn > 0.45);
}

/** How much the body must rise so planted hind legs keep contact while pitching. */
function supportDy(rig: Rig, rx: number): number {
  const rearZ = rig.dims.bodyHeight * 0.6;
  return rearZ * Math.sin(rx) - (rig.dims.bodyHeight / 2) * (1 - Math.cos(rx));
}

export function poseRig(
  rig: Rig,
  P: Float32Array,
  anim: AnimId,
  tn: number,
  role: RoleId,
): void {
  const t = clamp01(tn);
  P.fill(0);
  const ix = rig.idx;
  const b = ix.body;
  const h = ix.head;
  const sn = ix.snout;
  const no = ix.nose;
  const eL = ix.ear_left;
  const eR = ix.ear_right;
  const fl = ix.leg_front_left;
  const fr = ix.leg_front_right;
  const bl = ix.leg_back_left;
  const br = ix.leg_back_right;
  const pp = ix.prop;
  const ti = rig.tailIndices;
  const nTail = ti.length;
  const cat = rig.species === "cat";
  const mouse = rig.species === "mouse";
  const king = role === "king" && anim === "IDLE";

  const at = (node: number) => node * 9;
  const R = (node: number, rx: number, ry = 0, rz = 0) => {
    P[at(node) + RX] = rx;
    P[at(node) + RY] = ry;
    P[at(node) + RZ] = rz;
  };
  const Pos = (node: number, x: number, y: number, z: number) => {
    P[at(node) + PX] = x;
    P[at(node) + PY] = y;
    P[at(node) + PZ] = z;
  };
  const SC = (node: number, sx: number, sy: number, sz: number) => {
    P[at(node) + 6] = sx;
    P[at(node) + SY] = sy;
    P[at(node) + SZ] = sz;
  };
  const earsFold = (fold: number, back = 0, out = 0, flickL = 0, flickR = 0) => {
    P[at(eL) + RZ] += -fold - 0.18 * flickL + out;
    P[at(eR) + RZ] += fold + 0.18 * flickR - out;
    P[at(eL) + RX] += back;
    P[at(eR) + RX] += back;
  };
  const legR = (node: number, rx: number, rz = 0, ry = 0) => R(node, rx, ry, rz);
  const tailSine = (amp: number, cycles: number, phase: number, decay = 0.45) => {
    for (let i = 0; i < nTail; i++) {
      const k = 1 - decay * (i / Math.max(1, nTail - 1));
      P[at(ti[i]) + RY] += amp * k * Math.sin(TAU * cycles * t - i * 0.6 + phase);
      P[at(ti[i]) + RX] += amp * 0.22 * k * Math.cos(TAU * cycles * t - i * 0.5 + phase);
    }
  };
  const tailMode = (which: "stretch" | "wrap", w: number) => {
    const src = which === "stretch" ? rig.tailAltStretch : rig.tailAltWrap;
    for (let i = 0; i < nTail; i++) {
      P[at(ti[i]) + RX] += (src[i] - rig.tailBaseRx[i]) * w;
    }
  };

  switch (anim) {
    /* ── IDLE / KING IDLE ─────────────────────────────────────────── */
    case "IDLE": {
      const br = Math.sin(TAU * t);
      const bodyRx = (king ? 0.035 : 0.01) + 0.012 * br;
      R(b, bodyRx, 0, 0.012 * Math.sin(TAU * t + 0.6));
      Pos(b, 0, 0.15 * br + (king ? 0.18 : 0), 0);
      SC(b, -0.004 * br, 0.012 * br, 0);
      R(
        h,
        (king ? 0.2 : 0.012) + 0.03 * Math.sin(TAU * 2 * t + 0.7),
        (king ? 0.55 : 1) *
          (0.26 * Math.sin(TAU * t + 0.3) + 0.07 * Math.sin(TAU * 2 * t + 1.1)),
        (king ? 0.5 : 1) * 0.045 * Math.sin(TAU * t + 1.9),
      );
      R(sn, 0.03 * Math.sin(TAU * 2 * t + 0.2) + (king ? 0.05 : 0));
      Pos(no, 0, 0, 0.1 * Math.sin(TAU * 3 * t + 0.5));
      const flickL = bump(t, 0.2, 0.04) + 0.6 * bump(t, 0.68, 0.035);
      const flickR = bump(t, 0.3, 0.04) + 0.7 * bump(t, 0.8, 0.035);
      earsFold(0, 0, 0.05 * Math.sin(TAU * t + 0.4), flickL, flickR);
      P[at(eL) + RX] += 0.12 * flickL;
      P[at(eR) + RX] += 0.12 * flickR;
      for (const leg of [bl, br]) P[at(leg) + RX] -= bodyRx * 0.7;
      tailSine(cat ? 0.14 : 0.13, 1, 0.4, 0.45);
      P[at(ti[0]) + RY] += 0.07 * Math.sin(TAU * t + 0.2);
      break;
    }

    /* ── SNIFF ─────────────────────────────────────────────────────── */
    case "SNIFF": {
      const flickL = bump(t, 0.16, 0.05) + 0.6 * bump(t, 0.7, 0.04);
      const flickR = bump(t, 0.34, 0.05) + 0.6 * bump(t, 0.82, 0.04);
      if (mouse) {
        // the mouse rears up on its hind legs
        const sway = Math.sin(TAU * t);
        const standRx = 0.52 + 0.02 * Math.sin(TAU * 2 * t);
        R(b, standRx, 0, 0.05 * sway);
        Pos(b, 0, supportDy(rig, standRx) + 0.1 * Math.sin(TAU * 2 * t + 0.5), 0);
        SC(b, 0, 0.012 * Math.sin(TAU * 2 * t), 0);
        R(h, -0.24 + 0.05 * Math.sin(TAU * 2 * t + 0.6), 0.2 * sway + 0.1 * Math.sin(TAU * 2 * t + 0.8), 0.04 * Math.sin(TAU * t + 1));
        R(sn, 0.08 * Math.sin(TAU * 5 * t));
        Pos(no, 0, 0, 0.2 * Math.sin(TAU * 6 * t));
        R(no, 0.06 * Math.sin(TAU * 6 * t + 0.6));
        legR(fl, -0.5 + 0.1 * Math.sin(TAU * 2 * t), 0.05);
        legR(fr, -0.5 + 0.1 * Math.sin(TAU * 2 * t + 0.5), -0.05);
        legR(bl, 0.86 + 0.07 * Math.sin(TAU * 2 * t), 0.05);
        legR(br, 0.86 + 0.07 * Math.sin(TAU * 2 * t + 0.5), -0.05);
        earsFold(0, 0, 0.05 * sway, flickL, flickR);
        P[at(eL) + RX] += 0.2 * flickL;
        P[at(eR) + RX] += 0.2 * flickR;
        tailMode("stretch", 0.3);
        tailSine(0.14, 2, 0.5, 0.5);
      } else {
        const bodyRx = -0.1 - 0.015 * Math.sin(TAU * 2 * t + 0.4);
        R(b, bodyRx, 0, 0.02 * Math.sin(TAU * t));
        Pos(b, 0, supportDy(rig, bodyRx) - 0.1 + 0.08 * Math.sin(TAU * 2 * t), 0);
        SC(b, 0, 0.012 * Math.sin(TAU * 2 * t), 0);
        R(
          h,
          -0.28 + 0.05 * Math.sin(TAU * 2 * t + 0.5),
          0.17 * Math.sin(TAU * t + 0.2) + 0.06 * Math.sin(TAU * 3 * t + 0.9),
          0.03 * Math.sin(TAU * t + 1.4),
        );
        R(sn, 0.075 * Math.sin(TAU * 5 * t));
        Pos(no, 0, 0, 0.16 * Math.sin(TAU * 6 * t));
        R(no, 0.05 * Math.sin(TAU * 6 * t + 0.4));
        for (const leg of [bl, br]) P[at(leg) + RX] -= bodyRx * 0.75;
        legR(fl, -bodyRx * 0.25, 0.02);
        legR(fr, -bodyRx * 0.25, -0.02);
        earsFold(0, 0, 0.04 * Math.sin(TAU * t), flickL, flickR);
        P[at(eL) + RX] += 0.1 * flickL;
        P[at(eR) + RX] += 0.1 * flickR;
        tailSine(cat ? 0.16 : 0.17, 1, 0.6, 0.45);
        if (cat) {
          P[at(ti[0]) + RY] += 0.09 * Math.sin(TAU * t + 0.2);
        }
      }
      break;
    }

    /* ── WALK ─────────────────────────────────────────────────────── */
    case "WALK": {
      const th = TAU * t;
      const s = Math.sin(th);
      const A = cat ? 0.42 : mouse ? 0.52 : 0.5;
      legR(fl, A * s, 0.02);
      legR(br, A * s, -0.02);
      legR(fr, -A * s, -0.02);
      legR(bl, -A * s, 0.02);
      const brRx = 0.02 + 0.02 * Math.sin(2 * th + 0.4);
      R(b, brRx, 0.05 * Math.sin(th + 0.3), 0.035 * Math.sin(th));
      Pos(b, 0, 0.12 * Math.abs(Math.cos(th)), 0);
      R(h, -brRx * 0.7 + 0.02 * Math.sin(2 * th + 1), -0.05 * Math.sin(th + 0.3), -0.025 * Math.sin(th));
      R(sn, 0.02 * Math.sin(2 * th));
      for (const leg of [bl, br]) P[at(leg) + RX] -= brRx * 0.6;
      tailSine(cat ? 0.13 : 0.2, 1, 0.5, 0.45);
      P[at(ti[0]) + RY] += 0.05 * Math.sin(th + 0.4);
      earsFold(0, 0.04 * Math.sin(2 * th), 0.05 * Math.sin(th + 0.2), 0, 0);
      break;
    }

    /* ── RUN ──────────────────────────────────────────────────────── */
    case "RUN": {
      const th = TAU * t;
      const s = Math.sin(th);
      const A = cat ? 0.72 : 0.95;
      legR(fl, A * s - 0.06, 0.03);
      legR(br, A * s + 0.1, -0.03);
      legR(fr, -A * s - 0.06, -0.03);
      legR(bl, -A * s + 0.1, 0.03);
      const brRx = -0.16 + 0.03 * Math.sin(2 * th);
      R(b, brRx, 0.035 * Math.sin(th), 0.05 * Math.sin(th + 0.4));
      Pos(b, 0, supportDy(rig, brRx) + 0.3 + 0.5 * Math.abs(s), 0);
      SC(b, -0.02, -0.035, 0.07);
      R(h, 0.1 + 0.03 * Math.sin(2 * th + 0.6), -0.04 * Math.sin(th), -0.03 * Math.sin(th));
      R(sn, 0.03 * Math.sin(2 * th));
      tailMode("stretch", 1);
      tailSine(cat ? 0.07 : 0.1, 2, 0.4, 0.5);
      earsFold(0, 0.2, 0.26, 0, 0);
      break;
    }

    /* ── DIG ──────────────────────────────────────────────────────── */
    case "DIG": {
      const th = TAU * t;
      const s = Math.sin(th);
      const brRx = cat ? -0.1 : -0.2;
      R(b, brRx + 0.015 * Math.sin(2 * th), 0.025 * Math.sin(th + 0.6), 0.06 * Math.sin(th));
      Pos(b, 0, supportDy(rig, brRx) - 0.25 + 0.1 * Math.abs(Math.cos(th)), 0);
      const A = cat ? 0.5 : 0.55;
      legR(fl, 0.5 + A * s, 0.05);
      legR(fr, 0.5 - A * s, -0.05);
      legR(bl, -brRx * 0.8 + 0.05, 0.02);
      legR(br, -brRx * 0.8 + 0.05, -0.02);
      R(h, (cat ? -0.22 : -0.5) + 0.07 * Math.sin(2 * th + 0.4), 0.05 * Math.sin(th + 0.5), 0.03 * Math.sin(th));
      R(sn, 0.04 + 0.05 * Math.sin(2 * th));
      earsFold(0.05 + 0.04 * Math.sin(2 * th), 0.08, 0, 0, 0.7);
      P[at(ti[0]) + RX] -= 0.18;
      tailSine(0.16, 1, 0.2, 0.45);
      break;
    }

    /* ── BUILD ────────────────────────────────────────────────────── */
    case "BUILD": {
      const up = ramp(t, 0.02, 0.3) * (1 - ramp(t, 0.6, 0.92));
      const nod = bump(t, 0.5, 0.08) + 0.55 * bump(t, 0.94, 0.06);
      const brRx = -0.05 - 0.12 * (1 - up);
      R(b, brRx, 0.035 * Math.sin(TAU * t), 0.02 * Math.sin(TAU * t + 0.5));
      Pos(b, 0, supportDy(rig, brRx) + 0.1 * up - 0.15, 0);
      legR(fl, 0.32 + 1.02 * up, 0.07);
      legR(fr, 0.32 + 1.02 * up, -0.07);
      legR(bl, -brRx * 0.8 + 0.02, 0.03);
      legR(br, -brRx * 0.8 + 0.02, -0.03);
      R(h, -0.08 - 0.16 * (1 - up) - 0.22 * nod, 0.05 * Math.sin(TAU * t), 0.02 * Math.sin(TAU * t));
      R(sn, 0.03 * Math.sin(TAU * 2 * t));
      earsFold(0.04, 0.05, 0, bump(t, 0.36, 0.06), 0);
      // block held between the forepaws
      const g0 = rig.propGround;
      const h0 = rig.propHold;
      Pos(
        pp,
        g0.x + (h0.x - g0.x) * up,
        g0.y + (h0.y - g0.y) * up + 0.55 * Math.sin(Math.PI * up),
        g0.z + (h0.z - g0.z) * up,
      );
      R(pp, 0.12 * up, 0.35 * Math.sin(TAU * t) * up, 0.24 * up);
      P[at(ti[0]) + RX] -= 0.06 * up;
      tailSine(0.13, 1, 0.5, 0.45);
      break;
    }

    /* ── ATTACK ───────────────────────────────────────────────────── */
    case "ATTACK": {
      if (cat) {
        const up = ramp(t, 0.02, 0.26) * (1 - ramp(t, 0.7, 0.98));
        const wind = ramp(t, 0.02, 0.2) * (1 - ramp(t, 0.22, 0.4));
        const cross = ramp(t, 0.3, 0.5) * (1 - ramp(t, 0.68, 0.94));
        // right forepaw: raise, wind outward, then slash across the body
        legR(fr, 0.22 + 1.02 * up, -0.08 - 0.78 * cross + 0.32 * wind);
        R(b, 0.05 * up, 0.09 * cross, 0.11 * up - 0.03 * cross);
        Pos(b, 0, 0.35 * up, -1.6 * cross);
        R(h, 0.05 * up, -0.1 * up + 0.05 * cross, -0.06 * up);
        R(sn, 0.02 * up);
        legR(fl, 0.06 + 0.12 * up, 0.03 * up);
        legR(bl, -0.08 * cross, -0.02);
        legR(br, 0.1 * cross, 0.02);
        earsFold(0.45 * up, 0.12 * up, 0, 0, 0);
        for (let i = 0; i < nTail; i++) {
          P[at(ti[i]) + RY] += 0.26 * up * (0.4 + i / Math.max(1, nTail - 1)) * Math.sin(Math.PI * clamp01(t * 1.1));
        }
        break;
      }
      const a = t < 0.25 ? easeOut(t / 0.25) : 1 - easeInOut((t - 0.25) / 0.75);
      const pop = pulse(t, 0.32, 0.16);
      const brRx = -0.24 * a;
      R(b, brRx, 0.02 * pop, 0.035 * pop);
      Pos(b, 0, supportDy(rig, brRx) * a, -2.4 * a);
      R(h, -0.3 * a + 0.32 * pop, 0.06 * pop, 0);
      R(sn, -0.14 * a);
      R(no, 0.05 * a + 0.06 * pop);
      legR(fl, 0.3 * a, 0.04 * a);
      legR(fr, -0.16 * a, -0.04 * a);
      legR(bl, 0.2 * a, 0.03 * a);
      legR(br, 0.24 * a, -0.03 * a);
      tailMode("stretch", 0.55 * a);
      tailSine(0.2, 1, 0.4, 0.55);
      earsFold(0.55 * a, 0.2 * a, 0, 0, 0);
      break;
    }

    /* ── HURT ─────────────────────────────────────────────────────── */
    case "HURT": {
      const e = t < 0.3 ? easeOut(t / 0.3) : 1 - easeInOut((t - 0.3) / 0.7);
      R(b, 0.14 * e, -0.04 * e, 0.05 * e);
      Pos(b, 0, supportDy(rig, 0.14 * e) + 0.2 * e, 1.8 * e);
      R(h, 0.22 * e, 0.28 * e, 0.08 * e);
      R(sn, 0.1 * e);
      legR(fl, -0.2 * e, 0.06 * e);
      legR(fr, -0.14 * e, -0.06 * e);
      legR(bl, 0.2 * e, 0.03 * e);
      legR(br, 0.24 * e, -0.03 * e);
      earsFold(0.92 * e, 0.35 * e, 0, 0, 0);
      for (let i = 0; i < nTail; i++) {
        P[at(ti[i]) + RX] += 0.14 * e;
        P[at(ti[i]) + RY] -= 0.2 * e * (0.4 + i / Math.max(1, nTail - 1));
      }
      break;
    }

    /* ── EAT ──────────────────────────────────────────────────────── */
    case "EAT": {
      const th = TAU * t;
      const bodyRx = cat ? -0.16 : -0.24;
      R(b, bodyRx + 0.012 * Math.sin(2 * th), 0, 0.02 * Math.sin(th));
      Pos(b, 0, supportDy(rig, bodyRx) - 0.15 + 0.12 * Math.sin(th + 0.3), -0.45 + 0.18 * Math.sin(th + 0.3));
      R(
        h,
        (cat ? -0.46 : -0.52) - 0.1 * Math.sin(3 * th + 0.4) - 0.06 * Math.cos(th),
        (cat ? -0.16 : -0.22) - 0.05 * Math.sin(th + 0.5),
        0.05 * Math.sin(3 * th),
      );
      R(sn, -0.06 * Math.sin(3 * th));
      R(no, 0.05 * Math.sin(4 * th + 0.4));
      Pos(no, 0, 0, 0.1 * Math.sin(4 * th));
      legR(fl, -bodyRx + 0.02 * Math.sin(th), 0.03);
      legR(fr, -bodyRx + 0.02 * Math.sin(th + 0.5), -0.03);
      legR(bl, 0.06, 0.02);
      legR(br, 0.06, -0.02);
      earsFold(0.05 + 0.03 * Math.sin(2 * th), 0.04, 0, 0, 0);
      tailSine(0.12, 1, 0.6, 0.5);
      break;
    }

    /* ── SLEEP ────────────────────────────────────────────────────── */
    case "SLEEP": {
      const brs = Math.sin(TAU * t);
      R(b, 0.05 + 0.008 * brs, 0, 0.1);
      Pos(b, 0, rig.dims.sleepBodyY - rig.dims.bodyBaseY + 0.14 * brs, 0);
      SC(b, -0.006 * brs, 0.015 * brs, 0);
      R(h, -0.38 + 0.03 * brs, 1.02 + 0.03 * Math.sin(TAU * t + 0.5), 0.22);
      Pos(h, 0, -1.2, 0);
      R(sn, 0.04);
      legR(fl, 1.48 + 0.015 * brs, 0.1);
      legR(fr, 1.52 + 0.015 * brs, -0.1);
      legR(bl, -1.48 - 0.015 * brs, -0.08);
      legR(br, -1.52 - 0.015 * brs, 0.08);
      earsFold(-0.06, 0.12, 0, 0, 0);
      tailMode("wrap", 1);
      for (let i = 0; i < nTail; i++) {
        P[at(ti[i]) + RY] += rig.tailWrapYaw[i] + 0.025 * Math.sin(TAU * t - i * 0.4);
        P[at(ti[i]) + RX] += 0.02 * Math.sin(TAU * t - i * 0.3);
      }
      break;
    }

    /* ── DEATH ────────────────────────────────────────────────────── */
    case "DEATH": {
      const fall = easeInOut(clamp01((t - 0.18) / 0.62));
      const rec = pulse(t, 0.1, 0.18);
      R(b, 0.05 * rec - 0.07 * fall, 0.05 * fall, 1.5 * fall + 0.05 * rec);
      Pos(b, 0, 0.7 * rec + (rig.dims.deathBodyY - rig.dims.bodyBaseY) * fall, 0.3 * fall);
      R(h, -0.32 * fall + 0.12 * rec, -0.28 * fall, -0.34 * fall);
      R(sn, -0.05 * fall);
      R(no, -0.04 * rec);
      legR(fl, 0.7 * fall, -0.25 * fall);
      legR(fr, -0.45 * fall, 0.25 * fall);
      legR(bl, -0.6 * fall, -0.2 * fall);
      legR(br, 0.35 * fall, 0.2 * fall);
      earsFold(0.8 * fall, 0.4 * fall, 0, 0, 0);
      tailMode("wrap", 0.65 * fall);
      for (let i = 0; i < nTail; i++) {
        P[at(ti[i]) + RY] += 0.1 * fall * Math.sin(Math.PI * fall + i * 0.4);
      }
      break;
    }
  }
}
