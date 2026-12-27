// Исходники этапа 5 для веб-превью. Карта по-прежнему собирается из 0*.lua;
// эти модули показываются отдельно, без дублирования их кода в builder.lua.
import teamService from '../../studio/ServerScriptService/Services/TeamService.luau?raw';
import scareService from '../../studio/ServerScriptService/Services/ScareService.luau?raw';
import endingService from '../../studio/ServerScriptService/Services/EndingService.luau?raw';
import soundManager from '../../studio/StarterPlayer/StarterPlayerScripts/Modules/SoundManager.luau?raw';
import scareFx from '../../studio/StarterPlayer/StarterPlayerScripts/Modules/ScareFx.luau?raw';
import endingScreen from '../../studio/StarterPlayer/StarterPlayerScripts/Modules/EndingScreen.luau?raw';
import playerHud from '../../studio/StarterPlayer/StarterPlayerScripts/Modules/PlayerHud.luau?raw';

export type Stage5Module = {
  id: string;
  label: string;
  group: 'Сервер' | 'Клиент';
  path: string;
  file: string;
  source: string;
};

export const STAGE5_MODULES: Stage5Module[] = [
  {
    id: 'team-service',
    label: 'TeamService',
    group: 'Сервер',
    path: 'ServerScriptService/GameServer/Services/TeamService',
    file: 'TeamService.luau',
    source: teamService,
  },
  {
    id: 'scare-service',
    label: 'ScareService',
    group: 'Сервер',
    path: 'ServerScriptService/GameServer/Services/ScareService',
    file: 'ScareService.luau',
    source: scareService,
  },
  {
    id: 'ending-service',
    label: 'EndingService',
    group: 'Сервер',
    path: 'ServerScriptService/GameServer/Services/EndingService',
    file: 'EndingService.luau',
    source: endingService,
  },
  {
    id: 'sound-manager',
    label: 'SoundManager',
    group: 'Клиент',
    path: 'StarterPlayerScripts/ClientBootstrap/Modules/SoundManager',
    file: 'SoundManager.luau',
    source: soundManager,
  },
  {
    id: 'scare-fx',
    label: 'ScareFx',
    group: 'Клиент',
    path: 'StarterPlayerScripts/ClientBootstrap/Modules/ScareFx',
    file: 'ScareFx.luau',
    source: scareFx,
  },
  {
    id: 'ending-screen',
    label: 'EndingScreen',
    group: 'Клиент',
    path: 'StarterPlayerScripts/ClientBootstrap/Modules/EndingScreen',
    file: 'EndingScreen.luau',
    source: endingScreen,
  },
  {
    id: 'player-hud',
    label: 'PlayerHud (HorrorHUD)',
    group: 'Клиент',
    path: 'StarterPlayerScripts/ClientBootstrap/Modules/PlayerHud',
    file: 'PlayerHud.luau',
    source: playerHud,
  },
];
