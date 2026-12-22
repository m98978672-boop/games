import * as THREE from "three";
import { Gunner, type Skin } from "@/game/characters";
import { poseAt } from "@/game/timeline";
import { WEAPONS } from "@/game/weapons";
import type { Materials } from "@/game/voxel";
import type { CollisionBody, ModelCollision } from "./collision";
import { G } from "./builder";
import type { Voxels } from "./voxels";

export interface QuestGiverDef {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  skin: Skin;
  weapon: number;
  dialogue: string;
}

/** Two story characters, placed in clearings rather than inside props. */
export const QUEST_GIVERS: readonly QuestGiverDef[] = [
  {
    id: "dubrava",
    name: "Сталкер «Дубрава»",
    x: 196,
    z: 366,
    yaw: Math.PI,
    skin: "soldier",
    weapon: 7,
    dialogue: "Ты снова здесь. Зона не прощает спешки, но без плана мы не сдвинемся.",
  },
  {
    id: "sosna",
    name: "Рейнджер «Сосна»",
    x: 158,
    z: 214,
    yaw: 0,
    skin: "alex",
    weapon: 10,
    dialogue: "Я вижу твою метку. Артефакт светится у старых сосен, но не ходи прямо по фонящим лужам.",
  },
] as const;

export interface QuestGiver extends CollisionBody {
  readonly id: string;
  readonly name: string;
  readonly dialogue: string;
  readonly gunner: Gunner;
}

export class QuestGivers {
  readonly group = new THREE.Group();
  readonly list: QuestGiver[] = [];

  constructor(world: Voxels, mats: Materials, models: ModelCollision) {
    for (const def of QUEST_GIVERS) {
      const y = world.floor(def.x, def.z, G + 1);
      const gunner = new Gunner(def.skin, WEAPONS[def.weapon], mats);
      // Gunner is authored for the armoury; scale it to the Zone's human size.
      gunner.root.scale.setScalar(0.36);
      gunner.root.position.set(def.x + 0.5, y, def.z + 0.5);
      gunner.root.rotation.y = def.yaw;
      gunner.apply(poseAt(null, 0), 0, 0);
      const giver: QuestGiver = {
        id: def.id,
        name: def.name,
        dialogue: def.dialogue,
        gunner,
        pos: new THREE.Vector3(def.x + 0.5, y, def.z + 0.5),
        radius: 0.42,
        height: 2,
      };
      this.list.push(giver);
      this.group.add(gunner.root);
      models.addBody(giver);
    }
  }

  nearest(position: THREE.Vector3, maxDistance = 4.5): QuestGiver | null {
    let best: QuestGiver | null = null;
    let bestDistance = maxDistance;
    for (const giver of this.list) {
      const distance = Math.hypot(position.x - giver.pos.x, position.z - giver.pos.z);
      if (distance <= bestDistance && Math.abs(position.y - giver.pos.y) < 4) {
        best = giver;
        bestDistance = distance;
      }
    }
    return best;
  }

  update(time: number) {
    for (const giver of this.list) giver.gunner.apply(poseAt(null, 0), 0, time);
  }
}
