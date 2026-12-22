import type { PropName } from "./rig";
import type { PartName } from "./weapons";
import type { V3 } from "./voxel";

export const PROP_NAMES: PropName[] = ["speedloader", "shell1", "shell2", "clip", "rounds"];

export type Key = [number, number[]];

export type SfxName =
  | "click"
  | "magOut"
  | "magIn"
  | "rack"
  | "slam"
  | "slap"
  | "shell"
  | "pumpBack"
  | "pumpFwd"
  | "boltUp"
  | "boltBack"
  | "boltFwd"
  | "boltDown"
  | "cover"
  | "coverClose"
  | "spin"
  | "rocketIn"
  | "hinge"
  | "snap"
  | "cylOpen"
  | "cylClose";

export interface TEvent {
  t: number;
  sfx?: SfxName;
  /** spawn a falling copy of the magazine */
  dropMag?: boolean;
  /** rounds loaded by this step */
  ammo?: number;
  casings?: { at: V3; vel: V3; count: number; kind: "brass" | "shell" | "big" };
}

export interface Timeline {
  duration: number;
  gun?: Key[];
  lh?: Key[];
  rh?: Key[];
  parts?: Partial<Record<PartName, Key[]>>;
  props?: Partial<Record<PropName, Key[]>>;
  events: TEvent[];
  steps: [number, string][];
}

export interface Pose {
  /** [dx, dy, dz, rx, ry, rz] in world units / radians */
  gun: number[];
  lh?: number[];
  rh?: number[];
  parts: Partial<Record<PartName, number[]>>;
  props: Partial<Record<PropName, number[]>>;
}

const ZERO6 = [0, 0, 0, 0, 0, 0];

export function sample(track: Key[], t: number): number[] {
  if (t <= track[0][0]) return track[0][1].slice();
  const last = track[track.length - 1];
  if (t >= last[0]) return last[1].slice();
  let i = 0;
  while (i < track.length - 2 && track[i + 1][0] <= t) i++;
  const [t0, a] = track[i];
  const [t1, c] = track[i + 1];
  let u = (t - t0) / Math.max(1e-6, t1 - t0);
  u = u * u * (3 - 2 * u);
  return a.map((v, k) => v + (c[k] - v) * u);
}

export function poseAt(tl: Timeline | null, t: number): Pose {
  const pose: Pose = { gun: ZERO6.slice(), parts: {}, props: {} };
  if (!tl) return pose;
  if (tl.gun) pose.gun = sample(tl.gun, t);
  if (tl.lh) pose.lh = sample(tl.lh, t);
  if (tl.rh) pose.rh = sample(tl.rh, t);
  if (tl.parts) {
    for (const k of Object.keys(tl.parts) as PartName[]) pose.parts[k] = sample(tl.parts[k]!, t);
  }
  if (tl.props) {
    for (const k of Object.keys(tl.props) as PropName[]) pose.props[k] = sample(tl.props[k]!, t);
  }
  return pose;
}

export function eventsBetween(tl: Timeline, t0: number, t1: number) {
  return tl.events.filter((e) => e.t > t0 && e.t <= t1);
}

export function stepIndex(tl: Timeline, t: number) {
  let idx = 0;
  for (let i = 0; i < tl.steps.length; i++) if (t >= tl.steps[i][0]) idx = i;
  return idx;
}
