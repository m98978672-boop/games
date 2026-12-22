import { KIND, KINDS, B, blockColor } from "./blocks";
import { Builder } from "./builder";
import { buildCity } from "./city";
import { buildNature } from "./nature";
import { buildOutskirts } from "./outskirts";
import { buildPlant } from "./plant";
import { buildTerrain } from "./terrain";
import { D, Voxels, W } from "./voxels";

export type Progress = (share: number, label: string) => void;

export interface World {
  voxels: Voxels;
  builder: Builder;
  /** top-down picture of the map, one pixel per block */
  map: HTMLCanvasElement;
}

/** lets the browser paint the loading screen between heavy steps */
export const breathe = () =>
  new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(() => setTimeout(finish, 0));
    setTimeout(finish, 120);
  });

let cached: World | null = null;

/** Builds the whole map once; craters survive a trip to the armoury and back. */
export async function generateWorld(progress: Progress): Promise<World> {
  if (cached) return cached;
  const voxels = new Voxels();
  const builder = new Builder(voxels);
  const stages: [string, () => void][] = [
    ["Насыпаем рельеф и реку", () => buildTerrain(builder)],
    ["Строим город-призрак", () => buildCity(builder)],
    ["Возводим атомную станцию", () => buildPlant(builder)],
    ["Ставим радар, село и КПП", () => buildOutskirts(builder)],
    ["Сажаем лес", () => buildNature(builder)],
    ["Распространяем свет", () => voxels.computeLight()],
  ];
  for (let i = 0; i < stages.length; i++) {
    progress((i / stages.length) * 0.45, stages[i][0]);
    await breathe();
    stages[i][1]();
  }
  cached = { voxels, builder, map: drawMap(voxels) };
  return cached;
}

/** Minecraft-style map: block colour, brighter on slopes facing north, water darkened by depth */
function drawMap(v: Voxels) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = D;
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(W, D);
  const heights = new Int16Array(W * D);
  for (let z = 0; z < D; z++) {
    for (let x = 0; x < W; x++) {
      let y = v.top(x, z);
      while (y > 0 && KIND[v.get(x, y, z)] > KINDS.WATER) y--;
      heights[z * W + x] = y;
      const id = v.get(x, y, z);
      let k = 1;
      if (id === B.water) {
        let depth = 0;
        while (v.get(x, y - depth, z) === B.water) depth++;
        k = 1.12 - depth * 0.06;
      } else {
        const north = z > 0 ? heights[(z - 1) * W + x] : y;
        k = y > north ? 1.14 : y < north ? 0.78 : 0.97;
        k *= 0.92 + Math.min(1, Math.max(0, (y - 20) / 70)) * 0.3;
      }
      const [r, gr, b] = blockColor(id);
      img.data.set([r * k, gr * k, b * k, 255], (z * W + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}
