import type { Action, GameState } from "@/game/rules";
import type { PublicPlayer } from "@/server/rooms";
import { fmtMoney, fmtNum, localeOf, t, type Lang } from "@/game/i18n";

export const rub = (n: number, lang: Lang = "ru") => fmtMoney(lang, n);
export const short = (n: number, lang: Lang = "ru") =>
  Math.abs(n) >= 1e6
    ? new Intl.NumberFormat(localeOf(lang), { notation: "compact", maximumFractionDigits: 2 }).format(n) + " ₽"
    : rub(n, lang);
export const tons = (n: number, lang: Lang = "ru") => fmtNum(lang, n, n % 1 ? 1 : 0) + " " + t(lang, "unitT");
export const plural = (n: number, a: string, b: string, c: string) => {
  const m = Math.abs(n) % 100, d = m % 10;
  return m > 10 && m < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c;
};
export interface PanelProps {
  s: GameState;
  act: (a: Action) => Promise<boolean>;
  busy: boolean;
  pos: { x: number; z: number };
  lang: Lang;
}
export type { PublicPlayer };
