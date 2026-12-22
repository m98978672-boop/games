import { hash3 } from '../core/noise.js';
import { B } from './blocks.js';

// Жила: случайное блуждание, заменяющее только подходящую породу.
export function vein(world, x, y, z, id, size, seed, replace = [B.stone, B.red_rock]) {
  let cx = x;
  let cy = y;
  let cz = z;
  let left = size;
  for (let n = 0; n < size * 3 && left > 0; n++) {
    if (replace.includes(world.get(cx, cy, cz))) {
      world.place(cx, cy, cz, id);
      left--;
    }
    const r = hash3(cx + n, cy, cz, seed);
    if (r < 0.17) cx++;
    else if (r < 0.34) cx--;
    else if (r < 0.5) cz++;
    else if (r < 0.66) cz--;
    else if (r < 0.83) cy++;
    else cy--;
  }
}
