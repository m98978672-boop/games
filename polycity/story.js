// Продолжение истории «Запись в эфир». Сохраняется только завершённая стадия;
// посадку после перезагрузки нужно совершить заново.
import { FERRY_STOPS } from './ferry.js';
export const DOCK_REWARD = 35;
export const FERRY_REWARD = 60;
export function restoreStory(saved, wages = 0) {
  const stage = Number.isInteger(saved?.stage) && saved.stage >= 0 && saved.stage <= 3 ? saved.stage : (wages > 0 ? 1 : 0);
  return { stage, boardedSouth: false };
}
export function finishDelivery(story) {
  if (story.stage !== 0) return false;
  story.stage = 1;
  return true;
}
export function talkToDockworker(story, player) {
  const stop = FERRY_STOPS[0];
  if (story.stage !== 1 || Math.hypot(player.x-stop.x, player.y-stop.y) > 3.2) return 0;
  story.stage = 2;
  return DOCK_REWARD;
}
export function storyBoard(story, stopIndex) {
  if (story.stage === 2 && stopIndex === 0) story.boardedSouth = true;
}
export function storyLeave(story, stopIndex) {
  if (story.stage !== 2 || !story.boardedSouth) return 0;
  story.boardedSouth = false;
  if (stopIndex !== 1) return 0;
  story.stage = 3;
  return FERRY_REWARD;
}
export function storyTarget(story) {
  if (story.stage === 1 || (story.stage === 2 && !story.boardedSouth)) return { ...FERRY_STOPS[0], exact: true };
  if (story.stage === 2) return { ...FERRY_STOPS[1], exact: true };
  return null;
}
export function restoreDeliveryPhase(saved, wages = 0) {
  // Старые сохранения не содержали фазу, но сохранённая зарплата
  // однозначно означает, что первый сюжетный рейс уже выполнен.
  if (wages > 0) return 3;
  return Number.isInteger(saved) && saved >= 0 && saved <= 3 ? saved : 0;
}
