/* ============================================================
   Консоли Games — каталог открытых эмуляторов и бесплатных игр
   ------------------------------------------------------------
   Данные проверены через GitHub API (звёзды/лицензия/язык)
   2026-12-15. Это справочник, а не раздача игр: эмуляторы не
   содержат образов дисков, а ссылки на пиратские ROM/ISO здесь
   не появляются по правилу владельца репозитория.

   Обновление: node consoles/tests.mjs (сверяет форму данных и
   отсутствие запрещённых ссылок), либо вручную по GitHub API.
   ============================================================ */
(function (global) {
  'use strict';

  global.CONSOLES_DATA = {
    updated: '2026-12-15',
    source: 'https://api.github.com/repos/',

    platforms: [
      { id: 'all', label: { ru: 'Все', en: 'All' } },
      { id: 'playstation', label: { ru: 'PlayStation', en: 'PlayStation' } },
      { id: 'xbox', label: { ru: 'Xbox', en: 'Xbox' } },
      { id: 'other', label: { ru: 'Другие консоли', en: 'Other consoles' } },
      { id: 'browser', label: { ru: 'В браузере', en: 'In browser' } }
    ],

    emulators: [
      {
        id: 'shadps4',
        name: 'shadPS4',
        system: 'PS4',
        group: 'playstation',
        repo: 'shadps4-emu/shadPS4',
        url: 'https://github.com/shadps4-emu/shadPS4',
        stars: 34502,
        language: 'C++',
        license: 'GPL-2.0',
        bios: 'firmware',
        systems: ['Windows', 'Linux', 'macOS', 'FreeBSD'],
        desc: {
          ru: 'Самый живой эмулятор PlayStation 4: запускает десятки коммерческих игр и почти всю homebrew-сцену. Требует системные модули из прошивки — их снимают со своей консоли.',
          en: 'The most active PlayStation 4 emulator: runs dozens of commercial titles and most of the homebrew scene. Needs system modules from firmware dumped from your own console.'
        }
      },
      {
        id: 'rpcs3',
        name: 'RPCS3',
        system: 'PS3',
        group: 'playstation',
        repo: 'RPCS3/rpcs3',
        url: 'https://github.com/RPCS3/rpcs3',
        stars: 20642,
        language: 'C++',
        license: 'GPL-2.0',
        bios: 'firmware',
        systems: ['Windows', 'Linux', 'macOS', 'FreeBSD'],
        desc: {
          ru: 'Самый зрелый эмулятор PS3 с отладчиком: тысячи игр идут в играбельном состоянии. Прошивку PS3 скачивают бесплатно с сайта Sony — это официальное обновление, а не пиратский файл.',
          en: 'The most mature PS3 emulator, with a debugger: thousands of games are playable. The PS3 firmware is a free official Sony update, not a pirated file.'
        }
      },
      {
        id: 'pcsx2',
        name: 'PCSX2',
        system: 'PS2',
        group: 'playstation',
        repo: 'PCSX2/pcsx2',
        url: 'https://github.com/PCSX2/pcsx2',
        stars: 16279,
        language: 'C++',
        license: 'GPL-3.0',
        bios: 'bios',
        systems: ['Windows', 'Linux', 'macOS'],
        desc: {
          ru: 'Эмулятор PlayStation 2, на котором держится вся сцена: высокая совместимость, апскейл до 4K, патчи widescreen. BIOS снимается только со своей приставки.',
          en: 'The PlayStation 2 emulator the whole scene is built on: high compatibility, upscaling to 4K, widescreen patches. BIOS must be dumped from your own console.'
        }
      },
      {
        id: 'ppsspp',
        name: 'PPSSPP',
        system: 'PSP',
        group: 'playstation',
        repo: 'hrydgard/ppsspp',
        url: 'https://github.com/hrydgard/ppsspp',
        stars: 15285,
        language: 'C++',
        license: 'GPL-2.0',
        bios: 'none',
        systems: ['Windows', 'Linux', 'macOS', 'Android', 'iOS'],
        desc: {
          ru: 'Эмулятор PSP, который работает даже на слабых телефонах: запускается без BIOS, есть Android- и iOS-сборки. Хороший вход в тему консольных игр на ходу.',
          en: 'A PSP emulator that runs even on weak phones: no BIOS required, native Android and iOS builds. An easy way into handheld console games.'
        }
      },
      {
        id: 'duckstation',
        name: 'DuckStation',
        system: 'PS1',
        group: 'playstation',
        repo: 'stenzek/duckstation',
        url: 'https://github.com/stenzek/duckstation',
        stars: 11156,
        language: 'C++',
        license: 'GPL-3.0',
        bios: 'optional',
        systems: ['Windows', 'Linux', 'macOS', 'Android'],
        desc: {
          ru: 'Точный и быстрый эмулятор первой PlayStation: PGXP против дрожания полигонов, текстуры высокого разрешения, честные тайминги CD. Часть игр идёт и без BIOS.',
          en: 'An accurate, fast original PlayStation emulator: PGXP anti-wobble, high-resolution textures, accurate CD timings. Some games run without a BIOS.'
        }
      },
      {
        id: 'vita3k',
        name: 'Vita3K',
        system: 'PS Vita',
        group: 'playstation',
        repo: 'Vita3K/Vita3K',
        url: 'https://github.com/Vita3K/Vita3K',
        stars: 6081,
        language: 'C++',
        license: 'GPL-2.0',
        bios: 'firmware',
        systems: ['Windows', 'Linux', 'macOS', 'Android'],
        desc: {
          ru: 'Эмулятор PS Vita: совместимость растёт медленно, но homebrew и часть коммерческих игр уже работают. Нужны файлы прошивки из своей консоли.',
          en: 'A PS Vita emulator: compatibility grows slowly, but homebrew and some commercial games already work. Firmware files from your own device are required.'
        }
      },
      {
        id: 'fpps4',
        name: 'fpPS4',
        system: 'PS4',
        group: 'playstation',
        repo: 'red-prig/fpPS4',
        url: 'https://github.com/red-prig/fpPS4',
        stars: 2125,
        language: 'Pascal',
        license: 'LGPL-2.1',
        bios: 'firmware',
        systems: ['Windows'],
        desc: {
          ru: 'Альтернатива shadPS4 на Free Pascal: слой совместимости для PS4-игр. Совместимость ниже, зато другой подход к трансляции вызовов и своя команда.',
          en: 'A Free Pascal alternative to shadPS4: a PS4 compatibility layer. Lower compatibility, but a different approach to call translation and its own team.'
        }
      },
      {
        id: 'xemu',
        name: 'xemu',
        system: 'Xbox',
        group: 'xbox',
        repo: 'xemu-project/xemu',
        url: 'https://github.com/xemu-project/xemu',
        stars: 4369,
        language: 'C',
        license: 'GPL-2.0',
        bios: 'bios',
        systems: ['Windows', 'Linux', 'macOS'],
        desc: {
          ru: 'Эмулятор оригинального Xbox: игры с диска и жёсткого диска консоли, поддержка HDD-образов. BIOS и EEPROM снимаются со своей приставки.',
          en: 'An original Xbox emulator: disc and HDD games, HDD image support. BIOS and EEPROM are dumped from your own console.'
        }
      },
      {
        id: 'xenia-canary',
        name: 'Xenia Canary',
        system: 'Xbox 360',
        group: 'xbox',
        repo: 'xenia-canary/xenia-canary',
        url: 'https://github.com/xenia-canary/xenia-canary',
        stars: 2887,
        language: 'C++',
        license: 'BSD-3-Clause',
        bios: 'none',
        systems: ['Windows', 'Linux'],
        desc: {
          ru: 'Экспериментальная ветка эмулятора Xbox 360: сюда раньше попадают фиксы игр. Запускает образы God/JTAG и часть дисковых образов без модов консоли.',
          en: 'The experimental Xbox 360 emulator branch where game fixes land first. Runs God/JTAG packages and some disc images without a modded console.'
        }
      },
      {
        id: 'cxbx-reloaded',
        name: 'Cxbx-Reloaded',
        system: 'Xbox',
        group: 'xbox',
        repo: 'Cxbx-Reloaded/Cxbx-Reloaded',
        url: 'https://github.com/Cxbx-Reloaded/Cxbx-Reloaded',
        stars: 83,
        language: 'C++',
        license: 'GPL-2.0',
        bios: 'bios',
        systems: ['Windows'],
        desc: {
          ru: 'Второй путь для оригинального Xbox — высокоуровневая эмуляция вместо точной: часть игр идёт быстрее, часть не запускается вовсе. Проект живёт усилиями нескольких человек.',
          en: 'A second path for the original Xbox — high-level emulation instead of accuracy: some games run faster, others not at all. The project survives on a few volunteers.'
        }
      },
      {
        id: 'dolphin',
        name: 'Dolphin',
        system: 'GameCube / Wii',
        group: 'other',
        repo: 'dolphin-emu/dolphin',
        url: 'https://github.com/dolphin-emu/dolphin',
        stars: 15980,
        language: 'C++',
        license: 'GPL-2.0+',
        bios: 'none',
        systems: ['Windows', 'Linux', 'macOS', 'Android'],
        desc: {
          ru: 'Эталон долгоживущего эмулятора: GameCube и Wii с апскейлом, поддержкой GameCube-контроллера и Netplay. В репозитории есть тестовые сборки для проверки графики.',
          en: 'The benchmark long-lived emulator: GameCube and Wii with upscaling, GameCube controller support and Netplay. The repo ships test builds for graphics verification.'
        }
      },
      {
        id: 'retroarch',
        name: 'RetroArch',
        system: 'Мультисистема',
        group: 'other',
        repo: 'libretro/RetroArch',
        url: 'https://github.com/libretro/RetroArch',
        stars: 14850,
        language: 'C',
        license: 'GPL-3.0',
        bios: 'none',
        systems: ['Windows', 'Linux', 'macOS', 'Android', 'iOS', 'Консоли'],
        desc: {
          ru: 'Одна оболочка для десятков ядер libretro: от Atari 2600 до PSP и PS1. Удобно, если нужен один интерфейс, общие сохранения, перемотка и сетевые достижения.',
          en: 'One shell for dozens of libretro cores: from Atari 2600 to PSP and PS1. Handy for a single interface, shared saves, rewind and online achievements.'
        }
      },
      {
        id: 'emulatorjs',
        name: 'EmulatorJS',
        system: 'Мультисистема (браузер)',
        group: 'browser',
        repo: 'EmulatorJS/EmulatorJS',
        url: 'https://github.com/EmulatorJS/EmulatorJS',
        stars: 4406,
        language: 'JavaScript',
        license: 'GPL-3.0',
        bios: 'none',
        systems: ['Браузер', 'Telegram Mini App'],
        desc: {
          ru: 'Веб-фронтенд RetroArch: консольная игра запускается прямо на странице, без установки. Единственный вариант, который реально встроить в браузерный сайт — образ игры игрок загружает сам.',
          en: 'A web frontend for RetroArch: a console game runs right on the page, no install. The only realistic option for a browser site — the player supplies their own game image.'
        }
      },
      {
        id: 'melonds',
        name: 'melonDS',
        system: 'Nintendo DS',
        group: 'other',
        repo: 'melonDS-emu/melonDS',
        url: 'https://github.com/melonDS-emu/melonDS',
        stars: 5299,
        language: 'C++',
        license: 'GPL-3.0',
        bios: 'optional',
        systems: ['Windows', 'Linux', 'macOS', 'Android'],
        desc: {
          ru: 'Эмулятор Nintendo DS с честным вторым экраном, тач-вводом и сетевым мультиплеером. Часть homebrew идёт без BIOS и прошивки.',
          en: 'A Nintendo DS emulator with a real second screen, touch input and networked multiplayer. Some homebrew runs without BIOS or firmware.'
        }
      },
      {
        id: 'mgba',
        name: 'mGBA',
        system: 'Game Boy / GBA',
        group: 'other',
        repo: 'mgba-emu/mgba',
        url: 'https://github.com/mgba-emu/mgba',
        stars: 7694,
        language: 'C',
        license: 'MPL-2.0',
        bios: 'optional',
        systems: ['Windows', 'Linux', 'macOS', 'Android', '3DS', 'Vita'],
        desc: {
          ru: 'Точный эмулятор Game Boy, Color и Advance, который сам портирован на 3DS и Vita. Отличная точка входа: homebrew-игр для этих платформ больше всего.',
          en: 'An accurate Game Boy, Color and Advance emulator that is itself ported to 3DS and Vita. A great entry point: these platforms have the most homebrew games.'
        }
      }
    ],

    /* Бесплатные игры и архивы, где игры уже лежат внутри и их
       можно скачать/запустить легально (автор или правообладатель
       разрешил распространение). */
    freeGames: [
      {
        id: 'tic80',
        name: 'TIC-80',
        kind: 'console',
        url: 'https://github.com/nesbox/TIC-80',
        play: 'https://tic80.com/play',
        stars: 6245,
        license: 'MIT',
        desc: {
          ru: 'Фэнтези-консоль с тысячами готовых игр: картриджи встроены в каталог и запускаются в браузере одним кликом. Самый простой способ «поиграть в консольное» без ROM.',
          en: 'A fantasy console with thousands of ready games: carts live in the catalog and launch in the browser with one click. The easiest way to play something console-like without ROMs.'
        }
      },
      {
        id: 'homebrew-hub',
        name: 'Homebrew Hub',
        kind: 'archive',
        url: 'https://hh.gbdev.io/',
        play: 'https://hh.gbdev.io/',
        stars: 0,
        license: 'каталог',
        desc: {
          ru: 'Архив homebrew для Game Boy, GBC, GBA и NES: у каждой игры указан автор и лицензия, многие запускаются прямо на странице в эмуляторе.',
          en: 'A homebrew archive for Game Boy, GBC, GBA and NES: every game lists its author and license, and many run right on the page in an emulator.'
        }
      },
      {
        id: 'pdroms',
        name: 'PDRoms',
        kind: 'archive',
        url: 'https://www.pdroms.de/',
        play: 'https://www.pdroms.de/',
        stars: 0,
        license: 'каталог',
        desc: {
          ru: 'Крупнейший архив homebrew и freeware: около 2,5 тыс. файлов для 46 платформ, включая PlayStation, Dreamcast и ретро-консоли. Репозиторий держит связь с авторами и убирает файлы по их просьбе.',
          en: 'The largest homebrew and freeware archive: around 2,500 files across 46 platforms, including PlayStation and Dreamcast. The team keeps in touch with authors and removes files on request.'
        }
      },
      {
        id: 'itch-homebrew',
        name: 'itch.io · Homebrew',
        kind: 'store',
        url: 'https://itch.io/games/tag-homebrew',
        play: 'https://itch.io/games/tag-homebrew',
        stars: 0,
        license: 'условия автора',
        desc: {
          ru: 'Новые игры для старых консолей прямо от авторов: NES, Game Boy, Mega Drive, PS3. Многие релизы отдают ROM-файл после покупки или бесплатно — это легальная покупка у создателя.',
          en: 'New games for old consoles straight from their authors: NES, Game Boy, Mega Drive, PS3. Many releases include the ROM after purchase or for free — a legal buy from the creator.'
        }
      },
      {
        id: 'freedoom',
        name: 'Freedoom',
        kind: 'game',
        url: 'https://github.com/freedoom/freedoom',
        play: 'https://freedoom.github.io/',
        stars: 1402,
        license: 'BSD-3-Clause / GPL',
        desc: {
          ru: 'Полностью свободная замена doom.wad: два эпизода, всё оружие и монстры. Работает с любым портом Doom, в том числе с PS2- и PSP-портами — единственная «большая» игра, которую можно легально положить в эмулятор консоли.',
          en: 'A completely free replacement for doom.wad: two episodes, all weapons and monsters. Works with any Doom port, including PS2 and PSP ports — the one “big” game you can legally put into a console emulator.'
        }
      },
      {
        id: 'openbor',
        name: 'OpenBOR',
        kind: 'engine',
        url: 'https://github.com/DCurrent/openbor',
        play: 'https://github.com/DCurrent/openbor/releases',
        stars: 1307,
        license: 'BSD-3-Clause',
        desc: {
          ru: 'Движок beat’em up, вокруг которого собраны сотни бесплатных игр-модов (многие — фанатские). Сборки есть под Windows, Android, PSP и Dreamcast.',
          en: 'A beat’em up engine with hundreds of free game mods around it (many fan-made). Builds exist for Windows, Android, PSP and Dreamcast.'
        }
      },
      {
        id: 'sgdk',
        name: 'SGDK',
        kind: 'engine',
        url: 'https://github.com/Stephane-D/SGDK',
        play: 'https://github.com/Stephane-D/SGDK/wiki',
        stars: 2238,
        license: 'MIT',
        desc: {
          ru: 'Открытый SDK для Sega Mega Drive: в комплекте примеры и демо, которые сразу собираются в рабочий ROM. Отсюда выросла большая часть современной homebrew для Mega Drive.',
          en: 'An open SDK for the Sega Mega Drive: bundled samples and demos build straight into a working ROM. Most modern Mega Drive homebrew grew out of it.'
        }
      },
      {
        id: 'mame-free',
        name: 'MAME · Free ROMs',
        kind: 'archive',
        url: 'https://www.mamedev.org/roms/',
        play: 'https://www.mamedev.org/roms/',
        stars: 0,
        license: 'разрешение правообладателя',
        desc: {
          ru: 'Небольшой набор аркадных ROM, которые сами правообладатели разрешили раздавать бесплатно (например, игры Exidy). Единственный официальный «бесплатный» уголок MAME.',
          en: 'A small set of arcade ROMs that the rights holders themselves allow to be shared for free (Exidy titles, for example). The only official free corner of MAME.'
        }
      }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
