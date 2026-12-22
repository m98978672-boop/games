/** Background above this level is dangerous; the normal map is safe. */
export const RADIATION_SAFE = 2;
/** HP lost per second at one unit above the safe dose rate. */
export const RADIATION_DAMAGE_RATE = 0.035;

export function radiationDamage(dose: number, dt: number) {
  return Math.max(0, dose - RADIATION_SAFE) * RADIATION_DAMAGE_RATE * Math.max(0, dt);
}
