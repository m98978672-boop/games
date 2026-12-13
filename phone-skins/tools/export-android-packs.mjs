#!/usr/bin/env node
/* ============================================================
   Phone Skins — экспорт пака модов для Android-лаунчера.

   Источник правды по пресетам — веб packs/catalog.json (export-packs.mjs).
   Этот скрипт конвертирует веб-схему темы в Android-схему
   (phone-skins/packs/android-catalog.json): CSS-градиент -> пара цветов
   и угол, surface->panel, onWall->label. Приложение при входе
   скачивает android-catalog.json с GitHub и подмешивает моды в каталог.

   Запуск: node phone-skins/tools/export-android-packs.mjs
   ============================================================ */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const web = JSON.parse(readFileSync(join(root, 'packs', 'catalog.json'), 'utf8'));

function androidWallpaper(m) {
  const css = String(m.wallpaper || '');
  const hexes = [...css.matchAll(/#[0-9a-fA-F]{6}/g)].map((x) => x[0].toLowerCase());
  const angleMatch = css.match(/(\d+)deg/);
  const angle = angleMatch ? Number(angleMatch[1]) : 135;
  if (hexes.length >= 2) {
    return { type: 'gradient', colors: [hexes[0], hexes[hexes.length - 1]], angle };
  }
  if (hexes.length === 1) {
    return { type: 'solid', color: hexes[0] };
  }
  return { type: 'solid', color: '#2f6fd6' };
}

const SHELL_BY_ID = {
  factory: { shellLock: true, shellKeyboard: true, shellShade: true, shellRecents: true, shellAssistant: true, wallpaperTarget: 'both', lockStyle: 'clock' },
  retro: { shellLock: false, shellKeyboard: true, shellShade: true, shellRecents: false, shellAssistant: false, wallpaperTarget: 'home', lockStyle: 'clock' },
  neon: { shellLock: true, shellKeyboard: true, shellShade: true, shellRecents: true, shellAssistant: true, wallpaperTarget: 'both', lockStyle: 'pin' },
  paper: { shellLock: true, shellKeyboard: true, shellShade: true, shellRecents: true, shellAssistant: true, wallpaperTarget: 'both', lockStyle: 'clock' },
  acid: { shellLock: true, shellKeyboard: true, shellShade: true, shellRecents: true, shellAssistant: true, wallpaperTarget: 'both', lockStyle: 'pin' },
  mono: { shellLock: true, shellKeyboard: true, shellShade: true, shellRecents: true, shellAssistant: true, wallpaperTarget: 'both', lockStyle: 'minimal' }
};

const mods = (web.mods || []).map((m) => ({
  id: m.id,
  name: m.name,
  author: m.author || 'Phone Skins',
  version: String(m.version || '1.0'),
  desc: m.desc || '',
  wallpaper: androidWallpaper(m),
  iconShape: m.iconShape || 'squircle',
  iconStyle: m.iconStyle || 'color',
  folderStyle: m.folderStyle || 'grid',
  windowAnim: m.windowAnim || 'pop',
  dockStyle: m.dockStyle || 'pill',
  gridCols: m.gridCols || 4,
  widget: m.widget !== false,
  accent: m.accent || '#2f7bff',
  label: m.onWall || '#ffffff',
  panel: m.surface || '#ffffff',
  ink: m.ink || '#17202c',
  radius: typeof m.radius === 'number' ? m.radius : 18,
  ...(SHELL_BY_ID[m.id] || SHELL_BY_ID.factory)
}));

const catalog = {
  format: 'phone-skins-android-packs/1',
  updated: new Date().toISOString().slice(0, 10),
  comment: 'Моды для Android-лаунчера Phone Skins. Приложение подмешивает их в каталог при входе.',
  mods
};
writeFileSync(join(root, 'packs', 'android-catalog.json'), JSON.stringify(catalog, null, 2) + '\n');
console.log('packs/android-catalog.json: модов ' + mods.length + ' (' + mods.map((m) => m.id).join(', ') + ')');
