/* Полная локализация RU / EN для Яндекс Игр, itch.io, CrazyGames, VK Play и Y8 */
(function (global) {
  'use strict';

  var DICT = {
    ru: {
      brandTitle: 'ГЛАДИАТОРЫ: ЖЕЛЕЗО И РАЗУМ 3D',
      brandSub: 'Конструктор роботов · Таблички на верёвочках · Обучаемый ИИ',
      tabGarage: '🔧 1. Сборка робота',
      tabRopes: '🧵 2. Таблички и верёвочки',
      tabAi: '🧠 3. Тренировка ИИ',
      tabArena: '⚔️ 4. В БОЙ (3D Арена)',
      modeManual: '🕹️ Руками',
      modeRopes: '🧵 Верёвочки',
      modeNeural: '🧠 Нейросеть',
      recDemo: '🔴 Учить ИИ с моих рук',
      btnFightNow: '⚔️ ВЫЙТИ НА АРЕНУ!',
      btnQuickTrain: '⚡ Прокачать ИИ (×200)',
      btnLiveTrain: '🔥 Авто-эволюция',
      btnTrainDemos: '🎯 Выучить мои приёмы',
      btnResetAi: '↺ Сброс мозга',
      btnAddRule: '+ Добавить связку',
      btnDnaExport: '🧬 Код ДНК робота',
      btnPublishHub: '🚀 Пульт публикации',
      leagueLabel: 'Лига',
      boutLabel: 'Бой',
      creditsLabel: 'Детали',
      genLabel: 'Поколение ИИ',
      winrateLabel: 'Сила мозга',
      victoryTitle: '🏆 АБСОЛЮТНЫЙ ЧЕМПИОН КОЛИЗЕЯ!',
      defeatTitle: '💥 РОБОТ РАЗБИТ — ПЕРЕСОБЕРИ ИЛИ ДООБУЧИ!',
      roundWinTitle: '⚡ ПОБЕДА В СХВАТКЕ!',
      btnNextBout: '▶ Следующий соперник',
      btnBackGarage: '🔧 В ангар / Дообучить',
      btnEndless: '♾️ Бесконечный Колизей',
      btnCardPng: '📸 Скачать карточку чемпиона (.png)',
      btnExportHtml: '📦 Сохранить 3D-бой в 1 .html'
    },
    en: {
      brandTitle: 'BOT GLADIATORS: IRON & MIND 3D',
      brandSub: 'Robot Builder · Rope Logic Board · Self-Learning Neural AI',
      tabGarage: '🔧 1. Robot Garage',
      tabRopes: '🧵 2. Rope Logic',
      tabAi: '🧠 3. Train Neural AI',
      tabArena: '⚔️ 4. FIGHT (3D Arena)',
      modeManual: '🕹️ Manual Pilot',
      modeRopes: '🧵 Rope Logic',
      modeNeural: '🧠 Neural AI',
      recDemo: '🔴 Learn From My Hands',
      btnFightNow: '⚔️ ENTER 3D ARENA!',
      btnQuickTrain: '⚡ Turbo Train AI (×200)',
      btnLiveTrain: '🔥 Auto-Evolve',
      btnTrainDemos: '🎯 Learn My Moves',
      btnResetAi: '↺ Reset Brain',
      btnAddRule: '+ Add Logic Card',
      btnDnaExport: '🧬 Bot DNA Code',
      btnPublishHub: '🚀 Publish Hub',
      leagueLabel: 'League',
      boutLabel: 'Bout',
      creditsLabel: 'Scrap',
      genLabel: 'AI Gen',
      winrateLabel: 'Brain Power',
      victoryTitle: '🏆 GRAND COLOSSEUM CHAMPION!',
      defeatTitle: '💥 BOT WRECKED — UPGRADE OR RETRAIN!',
      roundWinTitle: '⚡ BOUT VICTORY!',
      btnNextBout: '▶ Next Opponent',
      btnBackGarage: '🔧 Garage / Retrain AI',
      btnEndless: '♾️ Endless Colosseum',
      btnCardPng: '📸 Download Champion Card (.png)',
      btnExportHtml: '📦 Export 3D Arena (.html)'
    }
  };

  function detectLang() {
    try {
      var params = new URLSearchParams(global.location && global.location.search ? global.location.search : '');
      var q = params.get('lang');
      if (q === 'en' || q === 'ru') return q;
      if (global.__BG_SDK_LANG__) {
        return String(global.__BG_SDK_LANG__).toLowerCase().indexOf('ru') === 0 ? 'ru' : 'en';
      }
      var nav = (global.navigator && (global.navigator.language || global.navigator.userLanguage)) || 'ru';
      var low = String(nav).toLowerCase();
      if (low.indexOf('ru') === 0 || low.indexOf('be') === 0 || low.indexOf('kk') === 0 || low.indexOf('uk') === 0) {
        return 'ru';
      }
      return 'en';
    } catch (err) {
      void err;
      return 'ru';
    }
  }

  var current = detectLang();

  global.BG_I18N = {
    getLang: function () { return current; },
    setLang: function (lang) {
      current = lang === 'en' ? 'en' : 'ru';
      return current;
    },
    t: function (key) {
      var pack = DICT[current] || DICT.ru;
      return pack[key] !== undefined ? pack[key] : (DICT.ru[key] || key);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
