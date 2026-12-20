// Damage multiplier and optional zone-specific armour reduction. Armour values
// are fractions from 0 to .8; absent or invalid equipment offers no protection.
export function damageForHit(base, zone='body', armor={}) {
  const multipliers={head:1.5,body:1,arm:.75,leg:.75};
  const part=Object.hasOwn(multipliers,zone)?zone:'body';
  const slot={head:'head',body:'body',arm:'body',leg:'legs'}[part];
  const protection=Number(armor?.[slot]);
  const reduction=Number.isFinite(protection)?Math.max(0,Math.min(.8,protection)):0;
  const damage=Number.isFinite(base)?Math.max(0,base):0;
  return damage*multipliers[part]*(1-reduction);
}
