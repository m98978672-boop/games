import type { Action, GameState } from "@/game/rules";
import type { PublicPlayer } from "@/server/rooms";

export const rub = (n: number) => Math.round(n).toLocaleString("ru-RU") + "\u00a0₽";
export const short = (n: number) =>
  Math.abs(n) >= 1e6 ? (n / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 2 }) + "\u00a0млн\u00a0₽" : rub(n);
export const tons = (n: number) => n.toLocaleString("ru-RU") + "\u00a0т";
export const plural = (n: number, a: string, b: string, c: string) => {
  const m = Math.abs(n) % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c;
};
export interface PanelProps {
  s: GameState;
  act: (a: Action) => Promise<boolean>;
  busy: boolean;
  pos: { x: number; z: number };
}
export type { PublicPlayer };
