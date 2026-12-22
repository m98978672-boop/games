import { useEffect, useRef, useState } from 'react';
import { STRUCTS } from '../data/structures';
import { VEHICLES } from '../data/vehicles';
import { WEAPONS } from '../data/weapons';
import { Btn } from './bits';

const NAME = 'dva-shtaba.rbxlx';

/** Собирает файл места Roblox прямо в браузере и отдаёт на скачивание */
export function RobloxFile({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [st, setSt] = useState<'idle' | 'work' | 'done' | 'fail'>('idle');
  const [info, setInfo] = useState('');
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);

  const make = () => {
    setSt('work');
    setTimeout(async () => {
      try {
        const { buildPlace } = await import('../roblox/build');
        const { xml, parts, scripts } = buildPlace();
        const blob = new Blob([xml], { type: 'application/octet-stream' }), a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = NAME;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        setInfo(`${(blob.size / 1048576).toFixed(1).replace('.', ',')} МБ, ${parts.toLocaleString('ru-RU')} блоков, ${scripts} скриптов`);
        setSt('done');
      } catch (err) {
        console.error(err);
        setSt('fail');
      }
    }, 40);
  };

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }} aria-labelledby="rbx" className="pane fixed inset-0 m-auto max-h-[calc(100dvh-24px)] w-[min(680px,calc(100vw-20px))] overflow-y-auto p-5 text-[21px] leading-[1.2] text-ink backdrop:bg-ink/45 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <h2 id="rbx" className="title text-[34px] leading-[0.95] sm:text-[44px]">Игра для Roblox Studio</h2>
        <Btn icon="close" className="btn-sm" aria-label="Закрыть" onClick={() => ref.current?.close()} />
      </div>
      <p className="mt-3 max-w-[56ch]">Готовое место: та же карта с двумя базами, {VEHICLES.length} машин, {WEAPONS.length} видов оружия, {STRUCTS.length} построек, боты, казна с траншами, лимиты, музыка и эффекты. Модели лежат блоками, их можно править в Studio.</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Btn tone="team0" icon="crate" disabled={st === 'work'} onClick={make}>{st === 'work' ? 'Собираем файл' : `Скачать ${NAME}`}</Btn>
        <p role="status">{st === 'done' ? `Готово: ${info}` : st === 'fail' ? 'Не получилось собрать файл. Обновите страницу и попробуйте ещё раз.' : ''}</p>
      </div>
      <ol className="mt-5 grid gap-2">
        {[
          ['Откройте файл', 'двойным щелчком или в Studio через File, Open from File.'],
          ['Нажмите Play', 'выберите сторону и закажите бойца или машину.'],
          ['Опубликуйте', 'через File, Publish to Roblox. В настройках места на сайте поставьте размер сервера 50.'],
        ].map(([a, b], i) => (
          <li key={a} className="flex gap-3"><span className="slot num grid h-9 w-9 shrink-0 place-items-center p-0 text-[22px]">{i + 1}</span><span><b>{a}</b> {b}</span></li>
        ))}
      </ol>
      <p className="mt-5 border-t-[3px] border-ink/25 pt-3">Формат .rbxlx и есть файл места Roblox в текстовом виде. Чтобы получить .rbxl, сохраните его в Studio через Save to File As.</p>
    </dialog>
  );
}
