import { useEffect, useRef, useState, type ReactNode } from "react";
import { Diorama, type StageMode } from "@/three/engine";
import type { AnimId, CoatId, ItemId, RoleId, SpeciesId } from "@/data";

interface StageProps {
  mode: StageMode;
  species: SpeciesId;
  role: RoleId;
  coat: CoatId;
  anim: AnimId;
  runId: number;
  playing: boolean;
  itemId: ItemId;
  itemVariant: number;
  resetKey: number;
  onShotEnd: () => void;
  children?: ReactNode;
}

/**
 * React wrapper around the imperative Three.js diorama.
 * The engine is created once per mount and driven through small effects.
 */
export function Stage({
  mode,
  species,
  role,
  coat,
  anim,
  runId,
  playing,
  itemId,
  itemVariant,
  resetKey,
  onShotEnd,
  children,
}: StageProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Diorama | null>(null);
  const shotRef = useRef(onShotEnd);
  shotRef.current = onShotEnd;
  const [failed, setFailed] = useState(false);

  // create / dispose
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    let engine: Diorama | null = null;
    try {
      engine = new Diorama(el, { onShotEnd: () => shotRef.current() });
    } catch (error) {
      console.error("Не удалось запустить WebGL-сцену", error);
      setFailed(true);
      return;
    }
    engineRef.current = engine;
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setScene(mode);
  }, [mode]);

  useEffect(() => {
    engineRef.current?.setSpecimen(species, role, coat);
  }, [species, role, coat]);

  useEffect(() => {
    engineRef.current?.play(anim);
  }, [anim, runId]);

  useEffect(() => {
    engineRef.current?.setItem(itemId, itemVariant);
  }, [itemId, itemVariant]);

  useEffect(() => {
    engineRef.current?.setPaused(!playing);
  }, [playing]);

  useEffect(() => {
    if (resetKey > 0) engineRef.current?.resetView();
  }, [resetKey]);

  return (
    <div className="absolute inset-0">
      <div ref={mountRef} className="absolute inset-0" />
      {failed ? (
        <div className="absolute inset-0 grid place-items-center p-8 text-center">
          <div className="max-w-sm rounded-2xl border border-ink/10 bg-cream/90 px-6 py-5">
            <p className="font-display text-xl">Сцена не запустилась</p>
            <p className="mt-2 text-sm text-ink-soft">
              Для объёмного просмотра нужен браузер с поддержкой WebGL. Попробуйте открыть страницу в
              другом браузере или включить аппаратное ускорение.
            </p>
          </div>
        </div>
      ) : null}
      {children}
    </div>
  );
}
