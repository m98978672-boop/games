import { useState } from 'react';
import SceneTab from './components/SceneTab';
import { CodeTab, UiTab, ManifestTab } from './components/Tabs';
import { stats, scene, remotes } from './three/sceneData';

const TABS = [
  { id: 'scene', label: '3D-сцена' },
  { id: 'code', label: 'Luau-скрипт' },
  { id: 'ui', label: 'Макет UI' },
  { id: 'manifest', label: 'Манифест' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function App() {
  const [tab, setTab] = useState<TabId>('scene');
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            <i /><i /><i />
          </span>
          <div className="brand-text">
            <h1 className="title">Tunnel Rats <span>’67</span></h1>
            <div className="brand-sub">Кути · кооп-хоррор до 4 игроков · заготовка для Roblox Studio</div>
          </div>
        </div>
        <nav className="tabs" role="tablist" aria-label="Разделы">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="main">
        <div className="tab-page" hidden={tab !== 'scene'}>
          <SceneTab />
        </div>
        {tab === 'code' && <CodeTab />}
        {tab === 'ui' && <UiTab />}
        {tab === 'manifest' && <ManifestTab />}
      </main>

      <footer className="statusbar">
        <span className="led" aria-hidden />
        <span>Luau VM: сборка без ошибок</span>
        <span>{stats.instances} instances</span>
        <span>{stats.parts} parts</span>
        <span>{stats.tags} tags</span>
        <span>{remotes.length} remotes</span>
        <span>{stats.sounds} sounds</span>
        <span>{stats.prompts} prompts</span>
        <span className="grow" />
        <span>waypoint: {scene.log.waypoint}</span>
      </footer>
    </div>
  );
}
