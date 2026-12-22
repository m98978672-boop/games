/** The small, fictional Stalker campaign used by the supplied Polyn map. */
export interface StorySnapshot {
  step: number;
  completed: boolean;
}

export interface QuestDialogue {
  name: string;
  text: string;
}

export interface StoryStep {
  id: string;
  title: string;
  text: string;
  /** POI id for visits/artifact, or quest-giver id for dialogue objectives. */
  target: string;
  kind: "visit" | "artifact" | "talk";
}

/** Coordinates of the glowing artifact in the Red Forest. */
export const ARTIFACT = { x: 137, z: 214 } as const;

/** The campaign always begins at the checkpoint, never at a chosen POI. */
export const STORY_START = { x: 196, z: 376, heading: 0 } as const;

export const STORY_STEPS: readonly StoryStep[] = [
  {
    id: "briefing",
    title: "Знакомство на КПП",
    text: "Поговори со сталкером «Дубрава» на КПП. Подойди к нему и нажми F.",
    target: "dubrava",
    kind: "talk",
  },
  {
    id: "fields",
    title: "Полевой маршрут",
    text: "Пройди по северным полям за городом. Следы сталкеров ведут к Рыжему лесу.",
    target: "northfields",
    kind: "visit",
  },
  {
    id: "ranger",
    title: "Рейнджер Рыжего леса",
    text: "Найди рейнджера «Сосну» на поляне в Рыжем лесу и поговори с ним.",
    target: "sosna",
    kind: "talk",
  },
  {
    id: "artifact",
    title: "Артефакт в Рыжем лесу",
    text: "Найди светящийся артефакт рядом с поляной «Сосны». Не подходи без противогаза: фон опасный.",
    target: "redforest",
    kind: "artifact",
  },
  {
    id: "reactor",
    title: "Сигнал с АЭС",
    text: "Дойди до блока №4. По радиосвязи оттуда передают координаты клада.",
    target: "unit4",
    kind: "visit",
  },
  {
    id: "return",
    title: "Возвращение к «Дубраве»",
    text: "Вернись на КПП «Дубрава» с артефактом и поговори со сталкером.",
    target: "dubrava",
    kind: "talk",
  },
] as const;

export const INITIAL_STORY: StorySnapshot = { step: 0, completed: false };

/** Quest progression is deliberately independent from rendering and saving. */
export class Story {
  private step = 0;
  private completed = false;

  get current(): StoryStep | null {
    return this.completed ? null : STORY_STEPS[this.step] ?? null;
  }

  snapshot(): StorySnapshot {
    return { step: this.step, completed: this.completed };
  }

  restore(save: StorySnapshot) {
    if (!Number.isInteger(save.step)) return;
    this.step = Math.max(0, Math.min(STORY_STEPS.length, save.step));
    this.completed = save.completed === true || this.step >= STORY_STEPS.length;
  }

  /** Returns true only when this visit completes the current objective. */
  visit(placeId: string): boolean {
    const step = this.current;
    if (!step || step.kind !== "visit" || step.target !== placeId) return false;
    this.advance();
    return true;
  }

  /** Dialogue objectives are completed only by talking to the matching NPC. */
  talk(giverId: string): boolean {
    const step = this.current;
    if (!step || step.kind !== "talk" || step.target !== giverId) return false;
    this.advance();
    return true;
  }

  /** The artifact can be collected only during its own objective. */
  collectArtifact(): boolean {
    const step = this.current;
    if (!step || step.kind !== "artifact") return false;
    this.advance();
    return true;
  }

  private advance() {
    this.step = Math.min(STORY_STEPS.length, this.step + 1);
    if (this.step >= STORY_STEPS.length) this.completed = true;
  }
}
