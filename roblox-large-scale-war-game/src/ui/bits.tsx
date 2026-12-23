import { useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { Team } from '../data/factions';
import type { Engine, Snap } from '../game/engine';
import { cn } from '../utils/cn';

export const useSnap = (e: Engine): Snap => useSyncExternalStore(e.subscribe, e.getSnap);

export const money = (n: number) => `$${Math.floor(n).toLocaleString('ru-RU')}`;
export const clock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** Миниатюра настоящей модели: рисуется тем же движком в 64 пикселя */
export function Thumb({ e, k, t, size = 64, className }: { e: Engine; k: string; t: Team; size?: number; className?: string }) {
  const url = useSyncExternalStore(e.arsenal.subscribe, () => e.arsenal.thumb(k, t, size));
  return url ? <img src={url} alt="" draggable={false} className={cn('px h-full w-full object-contain', className)} /> : <span className="block h-full w-full" />;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'plain' | 'team0' | 'team1' | 'dark'; icon?: string; children?: ReactNode };
export function Btn({ tone = 'plain', icon, className, children, ...p }: BtnProps) {
  return (
    <button type="button" className={cn('btn', tone !== 'plain' && `btn-${tone}`, className)} {...p}>
      {icon && <Icon n={icon} />}
      {children}
    </button>
  );
}

/* иконки 9 × 9, рисуются прямоугольниками */
const ART: Record<string, string> = {
  tank: '....##... ..#####.. ..######. ######### ######### .#######. ##.#.#.## #.#.#.#.# .#######.',
  hammer: '.#####... #######.. .#####... ...##.... ...##.... ...##.... ...##.... ...##.... ...##....',
  eye: '......... ..#####.. .#.....#. #..###..# #..###..# #..###..# .#.....#. ..#####.. .........',
  file: '######... #....##.. #....###. #.......# #..#.#..# #..###..# #...#...# #.......# #########',
  crate: '######### #.#.#.#.# ######### #..#.#..# #...#...# #..#.#..# ######### #.#.#.#.# #########',
  sound: '...#..... ..##...#. ####.#..# ####..#.# ####..#.# ####..#.# ####.#..# ..##...#. ...#.....',
  mute: '...#..... ..##..... ####.#.#. ####..#.. ####.#.#. ####..... ####..... ..##..... ...#.....',
  close: '......... .##...##. .###.###. ..#####.. ...###... ..#####.. .###.###. .##...##. .........',
  exit: '#####.... #...#.... #...#.#.. #......#. #.######. #......#. #...#.#.. #...#.... #####....',
  help: '..#####.. .##...##. .....##.. ....##... ...##.... ...##.... ......... ...##.... ...##....',
  chat: '.#######. ######### ##.....## ##.....## ##.....## ##.....## .#######. ...##.... ...#.....',
  car: '....##.... ...####... ..######.. .##.##.##. .########. .########. .########. .##.##.##. .##....##.',
  pix: '###...### ###...### ###...### ...###... ...###... ...###... ###...### ###...### ###...###',
  lock: '..####... .##..##.. .#....#.. .#....#.. ########. ###..###. ###..###. ########. ########.',
};
export function Icon({ n, className }: { n: string; className?: string }) {
  const rows = ART[n].split(' ');
  return (
    <svg viewBox="0 0 9 9" className={cn('h-[18px] w-[18px] shrink-0', className)} shapeRendering="crispEdges" fill="currentColor" aria-hidden="true">
      {rows.flatMap((r, y) => [...r].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" /> : null)))}
    </svg>
  );
}

export function Bar({ v, className, color }: { v: number; className?: string; color: string }) {
  return (
    <span className={cn('meter', className)}>
      <span style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: color }} />
    </span>
  );
}
