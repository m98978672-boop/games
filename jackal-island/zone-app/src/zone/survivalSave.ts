import { ITEM_NAMES, type Inventory } from "./survival.ts";
import { STORY_STEPS, type StorySnapshot } from "./story.ts";

export const SURVIVAL_SAVE_KEY = "jackal-zone:survival-v1";

export interface SurvivalSave {
  inventory: Inventory;
  /** Coordinates are stable because the supplied map is generated deterministically. */
  openedChests: string[];
  /** Flat [x, y, z, blockId, ...] changes made by the player or explosions. */
  blocks: number[];
  /** Optional so saves from earlier versions of the map remain compatible. */
  story?: StorySnapshot;
}

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const itemIds = new Set<string>(Object.keys(ITEM_NAMES));
const chestKey = /^-?\d+,-?\d+,-?\d+$/;

/** Never trust a hand-edited/localStorage value enough to break the game. */
export function parseSurvivalSave(text: string | null): SurvivalSave | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<SurvivalSave>;
    if (!value || typeof value !== "object" || !value.inventory || typeof value.inventory !== "object") return null;
    const inventory: Inventory = {};
    for (const [item, count] of Object.entries(value.inventory)) {
      if (!itemIds.has(item) || !Number.isFinite(count) || (count as number) < 0) continue;
      inventory[item as keyof Inventory] = Math.min(9999, Math.floor(count as number));
    }
    const openedChests = Array.isArray(value.openedChests)
      ? value.openedChests.filter((key): key is string => typeof key === "string" && chestKey.test(key)).slice(0, 10000)
      : [];
    const rawBlocks = Array.isArray(value.blocks) ? value.blocks : [];
    const blocks = rawBlocks.slice(0, 40000).filter((n) => Number.isInteger(n) && n >= 0 && n <= 255);
    const rawStory = value.story;
    const story: StorySnapshot | undefined = rawStory &&
      Number.isInteger(rawStory.step) && typeof rawStory.completed === "boolean"
      ? { step: Math.max(0, Math.min(STORY_STEPS.length, Math.floor(rawStory.step))), completed: rawStory.completed }
      : undefined;
    return { inventory, openedChests: [...new Set(openedChests)], blocks, ...(story ? { story } : {}) };
  } catch {
    return null;
  }
}

export function readSurvivalSave(storage?: SaveStorage): SurvivalSave | null {
  try {
    const target = storage ?? globalThis.localStorage;
    return parseSurvivalSave(target.getItem(SURVIVAL_SAVE_KEY));
  } catch {
    return null;
  }
}

export function writeSurvivalSave(save: SurvivalSave, storage?: SaveStorage): boolean {
  try {
    const target = storage ?? globalThis.localStorage;
    target.setItem(SURVIVAL_SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    // Private browsing and a full quota must not stop play or crafting.
    return false;
  }
}
