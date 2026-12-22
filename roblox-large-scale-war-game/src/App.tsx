import { useEffect, useRef, useState } from 'react';
import { Engine } from './game/engine';
import { ArsenalView } from './ui/ArsenalView';
import { Deploy } from './ui/Deploy';
import { Hud } from './ui/Hud';
import { Menu } from './ui/Menu';
import { RobloxFile } from './ui/RobloxFile';
import { Btn, useSnap } from './ui/bits';

function Stage({ e }: { e: Engine }) {
  const s = useSnap(e), [arsenal, setArsenal] = useState(false), [file, setFile] = useState(false), [order, setOrder] = useState(false);
  const joined = s.team !== null, st = s.me?.state;

  // после гибели выбор открывается сам, после высадки закрывается
  useEffect(() => { if (st === 'choose') setOrder(true); if (st === 'alive' || !st) setOrder(false); }, [st]);
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (!joined || arsenal || file) { if (ev.code === 'Escape' && arsenal) setArsenal(false); return; }
      if (ev.code === 'KeyM' && st !== 'alive') setOrder((o) => !o);
      if (ev.code === 'KeyB') { setOrder(false); e.selectBuild(e.snap.build ? null : 'taa'); }
      if (ev.code === 'Escape') { setOrder(false); if (e.snap.build) e.selectBuild(null); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [e, joined, arsenal, file, st]);

  const ordering = order && st !== 'alive' && s.phase === 'war' && s.mode !== 'build';
  return (
    <>
      {arsenal ? <ArsenalView e={e} onClose={() => setArsenal(false)} />
        : !joined ? <Menu e={e} onArsenal={() => setArsenal(true)} onFile={() => setFile(true)} />
        : <>
            <Hud e={e} ordering={ordering} onOrder={() => setOrder(true)} onExit={() => e.leave()} />
            {ordering && <Deploy e={e} onClose={() => setOrder(false)} />}
          </>}
      {file && <RobloxFile onClose={() => setFile(false)} />}
    </>
  );
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null), [e, setE] = useState<Engine | null>(null), [fail, setFail] = useState(false), [file, setFile] = useState(false);
  useEffect(() => {
    let eng: Engine | undefined;
    // даём браузеру показать экран загрузки, потом строим карту
    const id = setTimeout(() => {
      try { eng = new Engine(canvas.current!); eng.start(); setE(eng); Object.assign(window, { __game: eng }); } catch (err) { console.error(err); setFail(true); }
    }, 60);
    return () => { clearTimeout(id); eng?.dispose(); setE(null); };
  }, []);
  return (
    <main className="relative h-dvh w-screen overflow-hidden select-none">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full outline-none" aria-label="Поле боя в трёх измерениях" />
      {e ? <Stage e={e} /> : (
        <div className="absolute inset-0 grid place-items-center bg-[#b9beb0] p-6 text-center">
          {fail ? (
            <div className="max-w-[44ch] text-[22px] leading-tight">
              <h1 className="title text-[56px] leading-[0.85]">Два штаба</h1>
              <p className="my-4">Браузер не дал доступ к WebGL, поэтому поле боя здесь не запустится. Файл для Roblox всё равно можно скачать.</p>
              <Btn icon="crate" onClick={() => setFile(true)}>Файл для Roblox</Btn>
              {file && <RobloxFile onClose={() => setFile(false)} />}
            </div>
          ) : <p className="title text-[40px] sm:text-[56px]" role="status">Строим карту</p>}
        </div>
      )}
    </main>
  );
}
