import type { PropPlacement } from "./builder";
import { propBounds } from "./props";

export interface VectorLike {
  x: number;
  y: number;
  z: number;
}

/** A moving cylinder which can take part in the same collision queries as the player. */
export interface CollisionBody {
  readonly pos: VectorLike;
  readonly radius: number;
  readonly height: number;
  readonly dead?: number;
}

interface ModelBox {
  x: number;
  y: number;
  z: number;
  yaw: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const EPSILON = 0.002;

/**
 * Collision for the non-voxel models (vehicles, benches and trains) and for
 * moving creatures. Voxel blocks remain in Voxels; this class only supplements
 * them. Boxes are oriented, rather than replaced by a large square, so narrow
 * streets and the spaces between vehicles stay walkable.
 */
export class ModelCollision {
  private readonly boxes: ModelBox[] = [];
  private readonly bodies = new Set<CollisionBody>();

  constructor(props: PropPlacement[] = []) {
    for (const p of props) {
      const b = propBounds(p.type);
      const lx = (b.minX + b.maxX) / 2;
      const lz = (b.minZ + b.maxZ) / 2;
      const c = Math.cos(p.yaw);
      const s = Math.sin(p.yaw);
      this.boxes.push({
        x: p.x + c * lx + s * lz,
        y: p.y + (b.minY + b.maxY) / 2,
        z: p.z - s * lx + c * lz,
        yaw: p.yaw,
        minX: b.minX - lx,
        maxX: b.maxX - lx,
        minY: p.y + b.minY,
        maxY: p.y + b.maxY,
        minZ: b.minZ - lz,
        maxZ: b.maxZ - lz,
      });
    }
  }

  addBody(body: CollisionBody) {
    this.bodies.add(body);
  }

  /** Circle versus oriented model boxes and moving creature cylinders. */
  hitsCylinder(x: number, y: number, z: number, radius: number, height: number, ignore?: CollisionBody) {
    const top = y + height;
    for (const b of this.boxes) {
      if (y >= b.maxY - EPSILON || top <= b.minY + EPSILON) continue;
      const c = Math.cos(b.yaw);
      const s = Math.sin(b.yaw);
      const dx = x - b.x;
      const dz = z - b.z;
      // Inverse of Three.js' Y rotation.
      const lx = c * dx - s * dz;
      const lz = s * dx + c * dz;
      const qx = Math.max(b.minX, Math.min(b.maxX, lx));
      const qz = Math.max(b.minZ, Math.min(b.maxZ, lz));
      const ddx = lx - qx;
      const ddz = lz - qz;
      if (ddx * ddx + ddz * ddz < radius * radius) return true;
    }
    for (const body of this.bodies) {
      if (body === ignore || (body.dead ?? 0) > 0) continue;
      if (y >= body.pos.y + body.height - EPSILON || top <= body.pos.y + EPSILON) continue;
      const dx = x - body.pos.x;
      const dz = z - body.pos.z;
      const r = radius + body.radius;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  /**
   * Highest model surface crossed by a falling body. This lets the walker land
   * on a vehicle instead of treating its side as an invisible floor.
   */
  surfaceBelow(x: number, z: number, radius: number, fromY: number, toY: number): number | null {
    let best: number | null = null;
    for (const b of this.boxes) {
      if (b.maxY > fromY + EPSILON || b.maxY < toY - EPSILON) continue;
      const c = Math.cos(b.yaw);
      const s = Math.sin(b.yaw);
      const dx = x - b.x;
      const dz = z - b.z;
      const lx = c * dx - s * dz;
      const lz = s * dx + c * dz;
      const qx = Math.max(b.minX, Math.min(b.maxX, lx));
      const qz = Math.max(b.minZ, Math.min(b.maxZ, lz));
      const ddx = lx - qx;
      const ddz = lz - qz;
      if (ddx * ddx + ddz * ddz >= radius * radius) continue;
      if (best === null || b.maxY > best) best = b.maxY;
    }
    return best;
  }
}
