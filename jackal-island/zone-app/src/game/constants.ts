/** World size of one "weapon pixel" (guns are modelled on a pixel grid, like Minecraft item models). */
export const PX = 0.09;
/** World size of one "character pixel" (Steve-like skins are 32 px tall). */
export const SPX = 0.165;
/** World size of one environment block. */
export const BLOCK = 2.5;

export const COLS = 4;
export const ROWS = 5;
export const COL_SPACING = 28;
export const ROW_SPACING = 11;
/** Terrace height between rows — exactly one block. */
export const ROW_STEP = BLOCK;
export const GROUND_Y = -BLOCK;

export const STATION_W = 25;
export const STATION_D = 8;

/** Station-local X positions of the three exhibits. */
export const DISPLAY_X = -9;
export const RELOAD_X = -3.4;
export const SHOOTER_X = 3.6;
export const MOB_X = 11.3;

export function stationOrigin(index: number): [number, number, number] {
  const row = Math.floor(index / COLS);
  const col = index % COLS;
  return [(col - (COLS - 1) / 2) * COL_SPACING, row * ROW_STEP, -row * ROW_SPACING];
}
