# 🐀 Rat Civilizations — проверка загруженного зипа

**Источник:** ты загрузил `mod-models/incoming/develop-rat-civilizations-mod.zip`
на GitHub (коммит `c818baf` «Add files via upload») 2026-12-30.
Зип оставлен как есть в `incoming/`, исходники оттуда распакованы сюда, в
`mod-models/develop-rat-civilizations-mod/`.

- Размер зипа: 313 КБ, 26 файлов внутри, распаковка чистая (без битых путей).
- SHA-256 зипа: `4afc7bd8fdd45158800718e5bcd289ca4e887bed910ea40f590da184295c35fe`

## ⚠️ Главное: внутри НЕ .glb-модельки, а целый веб-проект

В зипе нет ни одного файла модели (`.glb/.gltf/.fbx/.obj` — ноль).
Это самостоятельное приложение **«Rat Civilizations — Полевой атлас 3D»**
на React 19 + TypeScript + Vite 7 + Three.js + Tailwind 4 (~6 300 строк кода):

- **Бестиарий** — воксельные крыса / мышь / кошка (`src/three/animals.ts`,
  `animations.ts`, `vox.ts`). Модели собираются кодом из кубиков
  (1 пиксель = 1/16 блока — прямо воксельная сетка под Minecraft, в шапке
  интерфейса шильдик «Fabric 1.20.1»).
  - 3 вида, 5 окрасов шерсти, 3 роли: рабочий / солдат (красная перевязь) / король (золотая корона)
  - 12 частей модели: `body, head, snout, nose, ear_left/right, crown, leg_*, tail`
  - 11 анимаций с длительностями в тиках: IDLE, SNIFF, WALK, RUN, DIG, BUILD, ATTACK, HURT, EAT, SLEEP, DEATH
- **Кладовая** — 9 предметов тоже кодом: `cheese_wedge/block`, `golden_cheese`,
  `rat_feed`, `mouse_feed`, `cat_food`, `tuna_can`, `peanut`, `feed_bowl` (`src/three/items.ts`)
- **Карта мира** — процедурная генерация мира по биомам/блокам/территориям кланов
  (`src/lib/realm.ts`, `src/components/RealmView.tsx`)

То есть это **витрина/атлас мода и его дизайн-спецификация**, а не готовые
файлы моделей для вставки в игру.

## ✅ Проверка сборки (сделана здесь, не на словах)

```bash
npm ci            # зависимости встали, 106 пакетов
npm run build     # ✅ vite build — один файл dist/index.html, 1.11 МБ (gzip 410 КБ), vite-plugin-singlefile
npx tsc --noEmit  # ✅ 0 ошибок типов
```

Внешних обращений в рантайме нет (шрифты бандлятся через @fontsource,
картинок и CDN нет) — собранный `dist/index.html` работает офлайн одним файлом.

## Как запустить у себя

```bash
cd mod-models/develop-rat-civilizations-mod
npm ci
npm run dev       # разработка, http://localhost:5173
npm run build     # прод: один dist/index.html, можно открыть просто так
```

`node_modules/` и `dist/` в `.gitignore` этой папки — в git только исходники.

## Что дальше — выбери, что имелось в виду под «модельки для мода»

1. **Этот атлас и есть результат** → могу поставить его на сайт
   (собранный single-file HTML) отдельной карточкой/разделом, рядом с остальными играми.
2. **Нужны настоящие файлы моделей из этого кода** → могу экспортировать
   животных и предметы из `buildRigs()`/`buildItemModels()` в `.glb`
   (Three.js → GLTFExporter), либо расписать/портировать части и анимации
   в формат Minecraft entity-моделей (имена костей и тики уже заданы в `src/data.ts`).
3. **Зип был просто «проектом целиком на проверку»** → он принят, лежит здесь
   исходниками + оригинальным зипом в `incoming/`, ничего больше трогать не буду.

Напиши номер варианта (или свой) — сделаю.
