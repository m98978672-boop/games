# ГТР3 — где брать модели, текстуры, анимации и звук

## 1. Главное правило

Можно брать только контент, у которого явно указана лицензия, разрешающая
изменение, распространение в составе игры и коммерческое использование.
«Бесплатно скачать», «лежит в открытом доступе» и «все так делают» — не лицензия.

Для ГТР3 предпочтительны **CC0**, затем **CC-BY** с обязательной атрибуцией.
**CC-BY-SA** возможен, но производные ассеты нужно распространять на тех же
условиях. **CC-BY-NC** не подходит для коммерческой витрины. **CC-BY-ND**
не подходит, если модель или текстура нужно изменить.

Это практическая инженерная инструкция, не юридическая консультация. Перед
коммерческим релизом лицензии и товарные знаки должен проверить юрист.

## 2. Что уже есть в репозитории

### Kenney Car Kit

- Путь: `polycity/third-party/kenney-car-kit/`.
- Лицензия: CC0.
- Уже адаптированы пять машин: седан в двух раскрасках, такси, полиция,
  купе и внедорожник.
- Дополнительный набор из 20 машин загружается через `model-download.html`
  и хранится в IndexedDB.
- Это стилизованные оригинальные модели Kenney, не модели GTA.

### Kenney City Kit

- Путь: `assets-vault/packs/kenney-polycity/`.
- Исходный архив: `source-assets/polycity-kenney/kenney-city-cc0.zip`.
- Лицензия: CC0.
- В реестре 16 записей assets-vault, включая здания, фонарь, конус,
  барьер, знак, коробку, растение, урну и два дерева.
- Оригинальные PNG-текстуры и анимации GLB в основном городе пока не
  используются; геометрия приближённо перекрашена цветом граней.

### Процедурные ассеты

- Каталог ГТР3 — 17 920 рецептов моделей и 10 240 рецептов материалов.
- Это полезно для прототипирования, но не заменяет внешние качественные
  модели, UV-текстуры и скелетные клипы.

## 3. Лучшие источники по категориям

### 3.1. Универсальные CC0-источники

| Источник | Лицензия | Что брать | Ссылка |
|---|---|---|---|
| Kenney | CC0 | Машины, город, дороги, природа, мебель, еда, лодки, поезда, UI, звук | https://kenney.nl/assets |
| Quaternius | CC0/QAL по набору | Персонажи, анимации, машины, здания, улицы, природа | https://quaternius.com/ |
| Poly Haven | CC0 | PBR-текстуры, HDRI, фотограмметрические модели | https://polyhaven.com/ |
| ambientCG | CC0 1.0 | Бесшовные PBR-материалы | https://ambientcg.com/ |
| OpenGameArt | По файлу; фильтр CC0/CC-BY | Звук, текстуры, отдельные модели, спрайты | https://opengameart.org/ |
| KayKit | CC0 для свободных наборов | Низкополигональные персонажи и наборы | https://kaylousberg.itch.io/ |
| Freesound | По файлу; фильтр CC0 | Звуки окружения, транспорт, оружие, шаги | https://freesound.org/ |

### 3.2. Модели персонажей и анимации

#### Quaternius Universal Base Characters

- Ссылка: https://quaternius.com/packs/universalbasecharacters.html
- Лицензия: CC0.
- 6 базовых персонажей, разные пропорции, 20 причёсок, humanoid rig.
- Средний бюджет около 13k треугольников — для hero/NPC near LOD;
  обязательно делать упрощённые LOD для толпы.

#### Quaternius Universal Animation Library

- Ссылка: https://quaternius.com/packs/universalanimationlibrary.html
- Лицензия: CC0.
- 120+ клипов: locomotion в 8 направлениях, бой, оружие, эмоции,
  плавание, сидение, смерть, parkour.
- Есть версии с root motion и без него.

#### Quaternius Universal Animation Library 2

- Ссылка: https://quaternius.com/packs/universalanimationlibrary2.html
- Лицензия: CC0.
- 130+ клипов в полном наборе: комбо, parkour, farming, fishing, zombie locomotion.
- Бесплатная Standard-версия содержит только часть набора; полный набор и
  `.BLEND`-исходник относятся к платной Source-версии. Состав бесплатного
  архива проверять перед планированием зависимостей.
- Для ГТР3 брать в первую очередь locomotion, combat, gun, parkour, swim.
- Не считать CC0 на странице подтверждением того, что все файлы бесплатны.

#### KayKit Character Pack Adventurers

- Ссылка: https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
- Лицензия: CC0.
- Четыре стилизованных персонажа; подходят как временные заглушки или
  второстепенные жители, но не как полный набор городской одежды.

### 3.3. Автомобили и транспорт

| Набор | Ссылка | Лицензия | Примечание |
|---|---|---|---|
| Kenney Car Kit | https://kenney.nl/assets/car-kit | CC0 | Уже частично используется; 45 машин в актуальной версии |
| Quaternius Cars Pack | https://quaternius.com/packs/cars.html | CC0 | 8 машин, FBX/OBJ/Blend |
| Quaternius Public Transport Pack | https://quaternius.com/packs/publictransport.html | CC0 | Автобусы и общественный транспорт |
| Kenney Watercraft Kit | https://kenney.nl/assets/watercraft-kit | CC0 | 45 объектов воды |
| Quaternius Ships Pack | https://quaternius.com/packs/ships.html | CC0 | Корабли и лодки |
| Kenney Train Kit | https://kenney.nl/assets/train-kit | CC0 | 100 ассетов: поезда, трамваи, вагоны, пути |
| Quaternius Modular Train Pack | https://quaternius.com/packs/modulartrainpack.html | CC0 | Модульный состав |

### 3.4. Город, здания и улицы

| Набор | Ссылка | Лицензия | Примечание |
|---|---|---|---|
| Kenney City Kit Suburban | https://kenney.nl/assets/city-kit-suburban | CC0 | Жилые дома, пригороды |
| Kenney City Kit Commercial | https://kenney.nl/assets/city-kit-commercial | CC0 | Коммерческие здания |
| Kenney City Kit Industrial | https://kenney.nl/assets/city-kit-industrial | CC0 | Склады и промзона |
| Kenney City Kit Roads | https://kenney.nl/assets/city-kit-roads | CC0 | Дороги, знаки, светофоры, мебель |
| Kenney Building Kit | https://kenney.nl/assets/building-kit | CC0 | Модульные здания |
| Quaternius Modular Streets | https://quaternius.com/packs/modularstreets.html | CC0 | Модульные улицы |
| Quaternius Buildings Pack | https://quaternius.com/packs/buildings.html | CC0 | 9 зданий |
| Quaternius Ultimate Buildings | https://quaternius.com/packs/ultimatetexturedbuildings.html | CC0 | Модульные здания с атласами |
| Quaternius Downtown City MegaKit | https://quaternius.com/packs/downtowncitymegakit.html | CC0 | 300+ модулей; бесплатная часть ограничена, проверять состав архива |
| KayKit City Builder Bits | https://github.com/KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0 | CC0 | 32+ низкополигональных объектов |

### 3.5. Мебель, природа и предметы

| Набор | Ссылка | Лицензия |
|---|---|---|
| Kenney Furniture Kit | https://kenney.nl/assets/furniture-kit | CC0 |
| Kenney Nature Kit | https://kenney.nl/assets/nature-kit | CC0 |
| Kenney Food Kit | https://kenney.nl/assets/food-kit | CC0 |
| Kenney Particle Pack | https://kenney.nl/assets/particle-pack | CC0 |
| Quaternius Simple Nature | https://quaternius.com/packs/simplenature.html | CC0 |
| Quaternius Ultimate Nature | https://quaternius.com/packs/ultimatenaturepack.html | CC0 |
| Quaternius Furniture Pack | https://quaternius.com/packs/furniturepack.html | CC0 |
| Quaternius Ultimate Furniture | https://quaternius.com/packs/ultimatefurniturepack.html | CC0 |

### 3.6. PBR-текстуры

#### Poly Haven

- Текстуры: https://polyhaven.com/textures
- Модели: https://polyhaven.com/models
- HDRI: https://polyhaven.com/hdris
- Лицензия: CC0.
- Брать: асфальт, бетон, кирпич, дерево, металл, камень, плитку,
  землю, листву, мокрые поверхности.
- Для ГТР3 достаточно 1K/2K; 4K только для hero-материалов.
- Не скрейпить сайт; использовать публичный API в соответствии с его
  отдельными условиями: https://github.com/Poly-Haven/Public-API

#### ambientCG

- Ссылка: https://ambientcg.com/
- Лицензия: CC0 1.0.
- Брать: Paving Stones, Asphalt, Concrete, Bricks, Wood, Metal,
  Ground, Roof, Marble.
- Скачивать 1K/2K ZIP с нужными картами: Base Color, Normal GL/DX,
  Roughness, Metalness, AO, Displacement.
- Не тащить 8K PNG в браузер.

### 3.7. Звук и музыка

#### Kenney Audio

- Digital Audio: https://kenney.nl/assets/digital-audio
- Impact Sounds: https://kenney.nl/assets/impact-sounds
- Interface Sounds: https://kenney.nl/assets/interface-sounds
- RPG Audio: https://kenney.nl/assets/rpg-audio
- Sci-Fi Sounds: https://kenney.nl/assets/sci-fi-sounds
- Casino Audio: https://kenney.nl/assets/casino-audio
- Music Jingles: https://kenney.nl/assets/music-jingles
- Лицензия: CC0.

#### OpenGameArt

- Ссылка: https://opengameart.org/
- Фильтр: `License(s): CC0` или `CC-BY`.
- Полезные запросы: car engine, city ambience, gunshot, footstep, rain,
  police siren, radio chatter, ocean, ferry, industrial.

#### Freesound

- Ссылка: https://freesound.org/
- Фильтр: `Creative Commons 0`.
- Проверять каждый файл отдельно: в одной выдаче лицензии отличаются.
- Для коммерческого проекта не брать CC-BY-NC.

### 3.8. Модели оружия

Подробная инструкция по выбору, лицензиям, масштабу, LOD и приёмке находится
в разделе 5.2 файла `01-AUDIT-AND-MASTER-PROMPT.md`. Основные проверенные
источники:

| Набор | Лицензия | Что подходит | Ссылка |
|---|---|---|---|
| Quaternius Ultimate Guns Pack | CC0 | Пистолеты, револьверы, ПП, винтовки, дробовики, снайперские модели, штыки и аксессуары; FBX/OBJ/Blend | https://quaternius.com/packs/ultimategun.html |
| OpenGameArt Low Poly Guns Pack | CC0 | Та же коллекция Quaternius с отдельной страницей лицензии | https://opengameart.org/content/low-poly-guns-pack |
| Kenney Blaster Kit | CC0 | Стилизованные бластеры, гранаты, прицелы, глушители, дым и цели | https://kenney.nl/assets/blaster-kit |
| OpenGameArt Lowpoly Pistol | CC0 | Hero-пистолет 1350 треугольников с раздельными затвором, магазином, курком и спуском | https://opengameart.org/content/lowpoly-pistol |
| Poly Pizza Ultimate Guns Pack | CC0 | 25 моделей Quaternius в FBX и GLB | https://poly.pizza/bundle/Ultimate-Guns-Pack-cpgUfI4t2F |
| OpenGameArt Low Poly Modern Weapons | CC-BY 3.0 | Запасной набор с обязательной атрибуцией Casti_131 | https://opengameart.org/content/low-poly-modern-weapons |

Для ракетницы, огнемёта, «Молотова», биты и детонатора предпочтительнее
создать оригинальные модели или заказать их с передачей прав. Не использовать
рипнутые модели GTA и файлы без явной лицензии.

### 3.9. Шрифты и вывески

- Google Fonts: лицензия OFL, подходит для текста и вывесок; проверять
  конкретный шрифт: https://fonts.google.com/
- Не использовать логотипы GTA, Rockstar, реальных брендов без разрешения.
- Вывески в городе делать оригинальными: клуб «Грань», радио «Смена»,
  «Автосервис 32», «Порт-Маркет», «Книжная лавка», «Кафе 32».

## 4. Рекомендуемый первый набор загрузки

Не скачивать всё подряд. Начать с 10–15 проверенных семейств:

1. Kenney Car Kit — 20–45 машин.
2. Kenney City Kit Roads — дороги, светофоры, знаки, урны, барьеры.
3. Kenney City Kit Suburban — жилые кварталы.
4. Kenney City Kit Industrial — порт и склады.
5. Kenney City Kit Commercial — центр.
6. Kenney Furniture Kit — интерьеры.
7. Kenney Nature Kit — парки.
8. Quaternius Universal Base Characters — 6 персонажей.
9. Quaternius Universal Animation Library — locomotion/combat.
10. Poly Haven — 12 материалов: асфальт, бетон, кирпич, дерево, металл,
    камень, плитка, земля, крыша, мокрая дорога, листва, вода.
11. ambientCG — 8 дополнительных PBR-материалов.
12. Quaternius Ultimate Guns Pack — базовые пистолеты, ПП, винтовки и дробовики.
13. Kenney Blaster Kit — гранаты, прицелы, глушители и стилизованные варианты.
14. Kenney Impact/Interface/Digital Audio — базовый звук.
15. Freesound CC0 — 30–50 звуков окружения и транспорта.

Дальше добавлять наборы только под конкретную незакрытую механику.

## 5. Лицензионный конвейер репозитория

### Шаг 1. Проверить лицензию

На странице конкретного файла/набора найти SPDX или текст лицензии.
Для набора проверить, что лицензия распространяется на все файлы, а не
только на превью.

```bash
node assets-vault/tools/license-decision.mjs \
  --license CC0-1.0 \
  --commercial yes \
  --distributed yes \
  --modified yes \
  --attribution no
```

Если вердикт не `МОЖНО` — не использовать.

### Шаг 2. Карантин

Положить файлы в `assets-vault/incoming/<id>/`. Для хостов из белого списка
использовать `assets-vault/tools/fetch.mjs`. Для официального сайта вне
белого списка не обходить правила: либо использовать проверенное GitHub-
зеркало с лицензией, либо отдельно согласовать расширение белого списка.

### Шаг 3. Реестр и хеши

Добавить запись в `assets-vault/registry.json`:

```json
{
  "id": "kenney-city-kit-roads",
  "title": "Kenney City Kit Roads",
  "source": { "url": "https://kenney.nl/assets/city-kit-roads", "publisher": "Kenney" },
  "author": "Kenney",
  "license": "CC0-1.0",
  "attribution": "Kenney, City Kit Roads — CC0 1.0",
  "path": "packs/kenney-city-kit-roads",
  "sha256": "<hash>",
  "fetchedAt": "2026-12-05",
  "usage": "модели городских улиц для ГТР3"
}
```

Для архива и отдельных файлов хранить отдельные хеши, если файлы используются
по одному.

### Шаг 4. Проверка

```bash
node assets-vault/tools/check.mjs
node assets-vault/tools/check.mjs --write-notice
```

Только после зелёного вердикта переносить в `packs/`.

### Шаг 5. Атрибуция

Добавить `assets-vault/NOTICE.md` или эквивалент в титры/credits игры.
Для CC0 атрибуция желательна, для CC-BY обязательна.

### Шаг 6. Техническая приёмка

- Проверить масштаб и ось.
- Удалить скрытые грани и вырожденную геометрию.
- Построить LOD0/LOD1/LOD2.
- Сделать simplified collision.
- Проверить UV, нормали, материалы, текстуры.
- Проверить модель в RatCore и в браузере.
- Сделать скриншоты спереди, сбоку, сзади, сверху и в игровой сцене.

## 6. Чего не брать

- Модели, текстуры, звук и музыка из GTA III, Vice City, San Andreas.
- GTA Stuff, GTA-Modding, торренты, Steam Workshop и Nexus без явной лицензии.
- Модели с сайтов, где написано только «free download».
- CC-BY-NC для проекта с рекламой, продажей, донатами или платным доступом.
- CC-BY-ND, если нужно менять модель, текстуру или цвет.
- Sketchfab-модели без опции Download и без лицензии на конкретный файл.
- «Фан-арт» как замену разрешения.
- Чужие логотипы, названия и товарные знаки в витрине игры.
- Файлы без автора, источника и лицензии.

## 7. Юридические ссылки

- Kenney License/Support: https://kenney.nl/support
- Quaternius FAQ: https://quaternius.com/faq.html
- Quaternius License: https://quaternius.com/license.html
- Poly Haven License: https://polyhaven.com/license
- ambientCG License: https://docs.ambientcg.com/license/
- Creative Commons CC0: https://creativecommons.org/publicdomain/zero/1.0/
- Creative Commons CC-BY 4.0: https://creativecommons.org/licenses/by/4.0/
- Репозиторный протокол: `assets-vault/README.md` и
  `assets-vault/LICENSE-PLAYBOOK.md`.
