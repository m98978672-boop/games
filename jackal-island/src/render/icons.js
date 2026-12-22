// Пиксельные значки предметов 16×16 (рисуются кодом). '.' — прозрачный.
import { paintTexture, TILE } from './textures.js';

const PAL = {
  k: '#1c1c20', K: '#34353b', m: '#5f626b', M: '#9a9ea8', w: '#e8e8ee', W: '#ffffff',
  b: '#5a3b1f', B: '#8a5c30', t: '#b98a4f', s: '#caa26a', y: '#f2c230', Y: '#fff08a', o: '#ff8a1e',
  r: '#b72d24', R: '#e2483b', g: '#3f7a2c', G: '#6cb04a', u: '#2f64b8', c: '#6fd8ff', C: '#d8f7ff',
  p: '#b0234a', P: '#e8628a', n: '#c79a73', N: '#efd0b0', e: '#e6dcc8', f: '#cbb98a',
};

const ART = {
  stick: ['............tt..', '...........tBt..', '..........tBt...', '.........tBt....', '........tBt.....', '.......tBt......', '......tBt.......', '.....tBt........', '....tBt.........', '...tBt..........', '..tBt...........', '..tt............'],
  coal: ['................', '................', '.....kkkk.......', '...kkKKKkkk.....', '..kKKmKKKKkk....', '..kKmMKKKKKk....', '.kKKKKKKkKKKk...', '.kKKKKkkKKKKk...', '.kkKKKkKKKkkk...', '..kkKKKKKkkk....', '...kkkkkkkk.....'],
  iron_ore: ['................', '................', '.....mmmm.......', '...mmnNNmmm.....', '..mnNnnmMMMm....', '..mnnmMMnnMm....', '.mMMMMMnNNnMm...', '.mMnNnMnnnMMm...', '.mmnnMMMMMMmm...', '..mmMMnnMmmm....', '...mmmmmmmm.....'],
  iron_ingot: ['................', '................', '................', '......wwwwww....', '.....wWWWWwMm...', '....wWwwwwwMm...', '...wwwwwwwMMm...', '..MMMMMMMMMm....', '..mMMMMMMMm.....', '..mmmmmmmm......'],
  sulfur: ['................', '................', '.......yy.......', '......yYYy......', '.....yYYyyy.....', '....yyYyyyy.....', '...yYyyyyyyy....', '..yYYyyoyyyyy...', '..yyyyyyyooyy...', '..oyyooyyyyyo...', '...oooooooooo...'],
  gunpowder: ['................', '................', '................', '.......k........', '......kKk.......', '.....kKmKk......', '....kKKKKKk.....', '...kKmKKmKKk....', '..kKKKKkKKKKk...', '.kkKkKKKKkKkkk..', '..kkkkkkkkkkk...'],
  gold: ['................', '................', '................', '......YYYYYY....', '.....YWWYYYyo...', '....YYYYYYyyo...', '...yyyyyyyyoo...', '..ooooooooooo...', '..ooyyyyyyyo....', '..oooooooo......'],
  leather: ['................', '...bBb....bBb...', '...BttBBBBttB...', '....BttttttB....', '....BttsttB.....', '...BBtttttBB....', '...BtttttttB....', '...BttsttttB....', '....BtttttB.....', '...BtBBBBBtB....', '...bBb...bBb....'],
  meat_raw: ['................', '................', '......rrr.......', '....rrRRRrr.....', '...rRRwRRRRr....', '..rRwwwRRRRRr...', '..rRRwRRRRRRr...', '..rrRRRRRwRr....', '...rrRRRwwr.....', '.....rrrrr......'],
  meat_cooked: ['................', '................', '......bbb.......', '....bbBBBbb.....', '...bBBtBBBBb....', '..bBtttBBBBBb...', '..bBBtBBBBBBb...', '..bbBBBBBtBb....', '...bbBBBttb.....', '.....bbbbb......'],
  bread: ['................', '................', '................', '.....BBBBBBB....', '...BBtttttttBB..', '..BttsttsttttB..', '..BtttstttsttB..', '..BBttttttttBB..', '...BBBBBBBBBB...'],
  apple: ['................', '........b.......', '.......b.gg.....', '.......bgGg.....', '...rrr.b.rrr....', '..rRRRrrrRRRr...', '..rRWRRRRRRRr...', '..rRRRRRRRRRr...', '..rrRRRRRRRrr...', '...rrRRRRRrr....', '....rrr.rrr.....'],
  berries: ['................', '.......g........', '......g.g.......', '.....g...g......', '...pp.....pp....', '..pPPp...pPPp...', '..pPpp...pPpp...', '...pp..pp.pp....', '......pPPp......', '......pppp......', '.......pp.......'],
  canned: ['................', '....MMMMMMMM....', '...MwwwwwwwwM...', '...mMMMMMMMMm...', '...mrrrrrrrrm...', '...mrYYrrrrrm...', '...mrYyYrrrrm...', '...mrrYYrrrrm...', '...mrrrrrrrrm...', '...mMMMMMMMMm...', '....mmmmmmmm....'],
  bandage: ['................', '................', '.....eeeeee.....', '....eWWWWWWe....', '...eWffffffWe...', '...eWfWWWWfWe...', '...eWfWfffWWe...', '...eWfWWWfWWe...', '...eWffffffWee..', '....eWWWWWWe.ee.', '.....eeeeee...e.'],
  medkit: ['................', '......kkkk......', '......k..k......', '..wwwwwwwwwwww..', '..wWWWWrrWWWWw..', '..wWWWWrrWWWWw..', '..wWWrrrrrrWWw..', '..wWWrrrrrrWWw..', '..wWWWWrrWWWWw..', '..wWWWWrrWWWWw..', '..wwwwwwwwwwww..', '..MMMMMMMMMMMM..'],
  knife: ['................', '.............ww.', '............wMw.', '...........wMw..', '..........wMw...', '.........wMw....', '........wMw.....', '.......wMw......', '......kMw.......', '.....kKk........', '....bBk.k.......', '...bBb..........', '..bBb...........', '..bb............'],
  machete: ['..............ww', '............wwMw', '...........wMMMw', '..........wMMMw.', '.........wMMMw..', '........wMMMw...', '.......wMMMw....', '......wMMMw.....', '.....kMMMw......', '....kKMw........', '...bBkk.........', '..bBb...........', '.bBb............', '.bb.............'],
  pick_wood: ['................', '.....tttttt.....', '...ttBBBBBBtt...', '..ttB....BbBtt..', '.......bb...Bt..', '......bBb....t..', '.....bBb........', '....bBb.........', '...bBb..........', '..bBb...........', '.bBb............', '.bb.............'],
  pick_stone: ['................', '.....MMMMMM.....', '...MMmmmmmmMM...', '..MMm....mbmMM..', '.......bb...mM..', '......bBb....M..', '.....bBb........', '....bBb.........', '...bBb..........', '..bBb...........', '.bBb............', '.bb.............'],
  pick_iron: ['................', '.....WWWWWW.....', '...WWwwwwwwWW...', '..WWw....wbwWW..', '.......bb...wW..', '......bBb....W..', '.....bBb........', '....bBb.........', '...bBb..........', '..bBb...........', '.bBb............', '.bb.............'],
  axe: ['................', '........mm......', '.......mMMm.....', '......mMwMMm....', '.....mMwMMbmm...', '......mMMbBm....', '.......mbBb.....', '......bBb.......', '.....bBb........', '....bBb.........', '...bBb..........', '..bBb...........', '..bb............'],
  shovel: ['................', '..........mmm...', '.........mMMMm..', '........mMwMMm..', '........mMMMMm..', '.........mMMm...', '........bbmm....', '.......bBb......', '......bBb.......', '.....bBb........', '....bBb.........', '..tbBb..........', '.tttb...........', '..tt............'],
  pistol: ['................', '................', '................', '..kkkkkkkkkkkk..', '..kmMMMMMMMMmk..', '..kKKKKKKKKKKk..', '..kkkkkkkKKkk...', '........kmmk....', '.........bBk....', '.........bBBk...', '.........bBBk...', '.........bbbk...'],
  shotgun: ['................', '................', '................', '..............bb', 'kkkkkkkkkkkkkbBb', 'mMMMMMMMMmmmmBBb', '...tBBBt.mKKbBb.', '...bbbbb.kkbbb..', '...........bb...'],
  rifle: ['................', '................', '.......k........', '......kKk....bbb', 'kkkkkkkkkkkkkBBb', '..tBBBtKKKKKmbb.', '..bbbbbKKKKKkb..', '.......kKk.kbk..', '.......kKk..b...', '......kKk.......', '......kk........'],
  sniper: ['................', '................', '.....kkkkkk.....', '....cKKKKKKc....', '.....kk..kk..bbb', 'kkkkkkkkkkkkkBBb', 'mmmmmmmKKKKKKBb.', '......tBBBbkkb..', '.......bbb.bk...', '...........k....'],
  grenade: ['................', '................', '.......mm.......', '......mMMm.mm...', '.......kkmmm....', '.....gggggg.....', '....gGgGgGgg....', '....gggggggg....', '....gGgGgGgg....', '....gggggggg....', '.....gGgGgg.....', '......gggg......'],
  ammo_9mm: ['................', '................', '................', '...y....y....y..', '..yYy..yYy..yYy.', '..yYy..yYy..yYy.', '..ooo..ooo..ooo.', '..tyt..tyt..tyt.', '..tyt..tyt..tyt.', '..ttt..ttt..ttt.'],
  ammo_shell: ['................', '................', '................', '...rr....rr.....', '..rRRr..rRRr....', '..rRRr..rRRr....', '..rRRr..rRRr....', '..rRRr..rRRr....', '..yyyy..yyyy....', '..oooo..oooo....'],
  ammo_rifle: ['................', '....o......o....', '...oOo....oOo...', '...ooo....ooo...', '..yYyy...yYyy...', '..yYyy...yYyy...', '..yYyy...yYyy...', '..yYyy...yYyy...', '..yYyy...yYyy...', '..oooo...oooo...', '..yyyy...yyyy...'],
  key: ['................', '................', '.....yyy........', '....yYyyy.......', '...yY...yy......', '...yy...yy......', '....yy.yyy......', '.....yyyyyy.....', '.........yyy....', '..........yyyy..', '..........yy.y..', '...........y.y..'],
  crystal: ['................', '.......CC.......', '......CccC......', '.....CccccC.....', '.....CcCccu.....', '....CccCcccu....', '....Ccccccuu....', '....cCcccccu....', '.....cccccu.....', '......uccu......', '.......uu.......'],
  vest: ['................', '...KKk....kKK...', '...KmKkkkkKmK...', '....KmmmmmmK....', '....KmKKKKmK....', '....KKKkkKKK....', '....KmKkkKmK....', '....KmKkkKmK....', '....KKKkkKKK....', '....kkkkkkkk....'],
  steel_armor: ['................', '...WWw....wWW...', '...wMMwwwwMMw...', '....wMMMMMMw....', '....wMWWMMMw....', '....wMWMMMmw....', '....wMMMMMmw....', '.....wMMMmw.....', '.....wMMMmw.....', '......wwww......'],
  coin: ['................', '................', '......yyyy......', '....yyYYYYyy....', '....yYyyyyoy....', '...yYyyooyyoy...', '...yYyoyyyyoy...', '...yYyyooyyoy...', '...yYyyyyoyoy...', '...yYyooyyyoy...', '....yyyyyyoy....', '......oooo......'],
};

const ICON_ALIAS = { wood_pickaxe: 'pick_wood', stone_pickaxe: 'pick_stone', iron_pickaxe: 'pick_iron' };

// Эти блоки показываются плоским значком, а не кубиком.
const FLAT_BLOCKS = {
  torch: 'torch', lantern: 'lantern', flower_red: 'flower_red', flower_yellow: 'flower_yellow',
  mushroom: 'mushroom', ladder: 'ladder', bed: 'bed_top', campfire: 'campfire_top',
};

function hexToRgb(c) {
  const v = parseInt(c.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function flatIcon(key) {
  if (FLAT_BLOCKS[key]) return paintTexture(FLAT_BLOCKS[key]);
  const rows = ART[ICON_ALIAS[key] || key];
  if (!rows) return null;
  const data = new Uint8ClampedArray(TILE * TILE * 4);
  rows.forEach((row, y) => {
    for (let x = 0; x < Math.min(TILE, row.length); x++) {
      const color = PAL[row[x]] || (row[x] === 'O' ? '#ffb347' : null);
      if (!color) continue;
      const [r, g, b] = hexToRgb(color);
      data.set([r, g, b, 255], (y * TILE + x) * 4);
    }
  });
  return data;
}

export const hasFlatIcon = (key) => !!(FLAT_BLOCKS[key] || ART[ICON_ALIAS[key] || key]);
