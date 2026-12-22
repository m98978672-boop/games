import { STORY_STEPS, type StorySnapshot } from "@/zone/story";
import { cn } from "@/utils/cn";

/** A compact objective card shared by the map and the first-person HUD. */
export function StoryTracker({ story, className, compact = false }: { story: StorySnapshot; className?: string; compact?: boolean }) {
  const current = story.completed ? null : STORY_STEPS[story.step] ?? null;
  return (
    <section className={cn("mc-panel px-3 py-2 text-white", className)} aria-label="Миссия">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold tracking-[0.12em] text-[#ffb347]">МИССИЯ «ПОЛЕВОЙ МАРШРУТ»</p>
        <span className="text-[11px] text-[#c9c4b4]">{story.completed ? "4/4" : `${Math.min(story.step + 1, STORY_STEPS.length)}/${STORY_STEPS.length}`}</span>
      </div>
      {current ? (
        <>
          <p className="mt-1 text-[15px] leading-5 font-bold text-[#ffff55]">{current.title}</p>
          <p className={cn("mt-0.5 text-[12px] leading-4 text-[#d7d2bd]", compact && "line-clamp-2")}>{current.text}</p>
        </>
      ) : (
        <p className="mt-1 text-[14px] leading-5 text-[#8fd36a]">Маршрут выполнен. Артефакт передан в лагерь «Дубрава».</p>
      )}
    </section>
  );
}
