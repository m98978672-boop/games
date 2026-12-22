// Общие параметры мира и физики.
export const CHUNK = 16;
export const WORLD_W = 384;
export const WORLD_D = 384;
export const WORLD_H = 64;
export const SEA = 20;               // верхний слой воды
export const TICK = 1 / 60;
export const DAY_SECONDS = 840;      // полные сутки в секундах
export const STORY_SEED = 20261222;

export const PLAYER = {
  width: 0.6,
  height: 1.8,
  eye: 1.62,
  sneakEye: 1.35,
  walk: 4.4,
  sprint: 6.3,
  sneak: 2.0,
  swim: 2.8,
  jump: 8.4,
  gravity: 27,
  reach: 4.8,
};

export const SAVE_KEY = 'jackal-island:save-v1';
export const SETTINGS_KEY = 'jackal-island:settings-v1';
