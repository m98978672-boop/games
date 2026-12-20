#!/usr/bin/env python3
"""Генератор пиксельной графики «Пиксельного мира» (только стандартная библиотека).

Все картинки — настоящие файлы PNG размером 16x16 пикселей (RGBA):
  * блоки:  grass-block-1..3.png (трава сверху, земля снизу), dirt-block-1..3.png
  * декор:  tuft-1..3.png (пучки травы), flower-1..3.png (цветы)
  * ёлочка: собирается из ТРЁХ картинок 16x16, поставленных одна под другой:
        spruce-N-top.png    — верхушка (картинка 1 из 3)
        spruce-N-mid.png    — середина кроны (картинка 2 из 3)
        spruce-N-bottom.png — низ кроны и ствол (картинка 3 из 3)
    N = 1..3 — три варианта окраски ёлочки.
  * дерево (брёвна) и крафт: log.png, log-top.png, planks.png, stonebrick.png,
        stick.png, wood-pick.png, stone-pick.png
  * деревья: дуб, берёза и сосна — у каждого свои ТРИ картинки (top/mid/bottom)
  * мобы: mob-pig/cow/sheep/chicken-face и бока (16x16)
  * игрок:  player.png / player-step.png (16x16, два кадра ходьбы)

Запуск:  python3 pixel-world/generate-assets.py
"""
import random
import struct
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
ASSETS = HERE / "assets"
SIZE = 16
TRANSPARENT = (0, 0, 0, 0)


def rgba(hex_color):
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def blank():
    return [[TRANSPARENT] * SIZE for _ in range(SIZE)]


def from_map(rows, palette):
    assert len(rows) == SIZE, f"нужно {SIZE} строк, получено {len(rows)}"
    out = []
    for row in rows:
        assert len(row) == SIZE, f"строка должна быть {SIZE} символов: {row!r}"
        out.append([palette.get(ch, TRANSPARENT) for ch in row])
    return out


def write_png(path, pixels):
    h = len(pixels)
    w = len(pixels[0])
    raw = bytearray()
    for row in pixels:
        raw.append(0)  # фильтр None на каждую строку
        for p in row:
            raw.extend(p)
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)
    return path


# ------------------------------------------------------------------ блоки
DIRT_SHADES = ["#8a5a33", "#7a4e2b", "#96683c", "#6e4525", "#845631"]
GRASS_SHADES = ["#5da244", "#4c8f36", "#6db355", "#3f7d2c"]
GRASS_DEEP = ["#437f31", "#386c29"]
PEBBLES = {
    1: [(2, 9), (3, 9), (11, 12), (12, 12), (6, 14), (13, 7), (4, 13)],
    2: [(5, 8), (6, 8), (12, 10), (3, 12), (9, 14), (10, 14), (14, 13)],
    3: [(8, 9), (9, 9), (2, 12), (3, 12), (7, 13), (13, 14), (5, 10)],
}
# Глубина зелёной кромки по столбцам сбоку у блока травы — как в Minecraft:
# сверху ровная зелень, ниже рваные «зубцы» разной длины (от 2 до 6 пикселей).
GRASS_DEPTHS = {
    1: [4, 5, 3, 6, 4, 3, 5, 4, 2, 5, 4, 3, 6, 4, 5, 3],
    2: [3, 6, 4, 5, 3, 4, 6, 4, 3, 5, 4, 6, 3, 4, 5, 4],
    3: [5, 3, 6, 4, 3, 5, 4, 2, 5, 3, 6, 4, 3, 5, 4, 6],
}


def dirt_pixel(rng, x, y, variant):
    if (x, y) in PEBBLES[variant]:
        return rgba("#5b3a20")
    r = rng.random()
    if r < 0.08:
        return rgba("#a97a48")   # светлая песчинка
    if r < 0.14:
        return rgba("#63401f")   # тёмная комочка
    return rgba(rng.choice(DIRT_SHADES))


def make_dirt_block(variant):
    rng = random.Random(4000 + variant * 131)
    return [[dirt_pixel(rng, x, y, variant) for x in range(SIZE)] for y in range(SIZE)]


def make_grass_block(variant):
    rng = random.Random(2000 + variant * 131)
    depths = GRASS_DEPTHS[variant]
    px = blank()
    for y in range(SIZE):
        for x in range(SIZE):
            d = depths[x]
            if y < d:
                # зелень: светлее к поверхности, темнее вглубь
                if y == d - 1:
                    px[y][x] = rgba(rng.choice(GRASS_DEEP))
                elif rng.random() < 0.12:
                    px[y][x] = rgba("#7cc264")  # блик травинки
                else:
                    px[y][x] = rgba(rng.choice(GRASS_SHADES))
            elif y == d and rng.random() < 0.45:
                px[y][x] = rgba(rng.choice(GRASS_DEEP))  # корешок-зубчик травы
            else:
                px[y][x] = dirt_pixel(rng, x, y, variant)
    return px


def make_grass_top(variant):
    """Верхняя грань блока травы в 3D: картинка полностью зелёная, без земли."""
    rng = random.Random(3000 + variant * 131)
    px = blank()
    for y in range(SIZE):
        for x in range(SIZE):
            r = rng.random()
            if r < 0.10:
                px[y][x] = rgba("#7cc264")   # светлая травинка
            elif r < 0.18:
                px[y][x] = rgba(rng.choice(GRASS_DEEP))
            else:
                px[y][x] = rgba(rng.choice(GRASS_SHADES))
    return px


STONE_SHADES = ["#7d7d7d", "#6f6f6f", "#8a8a8a", "#757575", "#666666"]


def make_stone_block(variant):
    """Камень (подземный слой): серая зернистая картинка, как земля, но серая."""
    rng = random.Random(5000 + variant * 131)
    px = blank()
    pebbles = PEBBLES[variant]
    for y in range(SIZE):
        for x in range(SIZE):
            if (x, y) in pebbles:
                px[y][x] = rgba("#555555")
            elif rng.random() < 0.08:
                px[y][x] = rgba("#9a9a9a")
            elif rng.random() < 0.12:
                px[y][x] = rgba("#5c5c5c")
            else:
                px[y][x] = rgba(rng.choice(STONE_SHADES))
    return px


def make_bedrock():
    """Бедрок (самое дно): тёмные пятна 2x2, неразрушаемый слой."""
    rng = random.Random(6000)
    cells = [[rng.choice(["#2b2b2b", "#3d3d3d", "#565656", "#1f1f1f"]) for _ in range(8)] for _ in range(8)]
    px = blank()
    for y in range(SIZE):
        for x in range(SIZE):
            base = cells[y // 2][x // 2]
            if rng.random() < 0.10:
                px[y][x] = rgba("#6e6e6e")
            elif rng.random() < 0.08:
                px[y][x] = rgba("#141414")
            else:
                px[y][x] = rgba(base)
    return px


def make_crack(stage):
    """Трещины на блоке во время добычи: stage 1..3 — чем дольше копаешь, тем больше трещин."""
    rng = random.Random(8000 + stage * 17)
    px = blank()
    dark = (24, 18, 12, 225)
    lines = 2 + stage * 2
    for _ in range(lines):
        x = rng.randint(4, 11); y = rng.randint(4, 11)
        steps = 3 + stage * 3 + rng.randint(0, 2)
        for _ in range(steps):
            if 0 <= x < SIZE and 0 <= y < SIZE:
                px[y][x] = dark
            x += rng.choice([-1, 0, 1]); y += rng.choice([-1, 0, 1])
    return px


def make_log():
    """Дубовая кора: пиксельные ломаные вертикальные борозды."""
    return make_tree_bark("oak")


def make_log_top():
    """Дубовый торец с корой и квадратными годовыми кольцами."""
    return make_tree_end("oak")


def make_planks():
    """Доски: тёплое дерево рядами по 4 пикселя со стыками и швами."""
    rng = random.Random(9200)
    row_shades = [["#b58a52", "#a87c46"], ["#bd9258", "#ac814a"], ["#b0864e", "#a37a42"], ["#ba8e56", "#ab7f49"]]
    px = blank()
    for y in range(SIZE):
        plank = y // 4
        joint = (plank * 5 + 3) % 16
        for x in range(SIZE):
            if y % 4 == 3 or x == joint:
                px[y][x] = rgba("#7a5a30")
            elif rng.random() < 0.03:
                px[y][x] = rgba("#8a683c")   # сучок
            else:
                px[y][x] = rgba(rng.choice(row_shades[plank]))
    return px


def make_tree_bark(kind):
    """Авторская кора: вертикальные полосы и отдельные пиксельные детали."""
    colors = {
        "oak": ("#806138", "#6e502e", "#50391f", "#967347"),
        "birch": ("#dddcd3", "#c6c6bc", "#4d4a44", "#f3f0e5"),
        "pine": ("#76513a", "#60402d", "#422b20", "#8b6346"),
        "spruce": ("#624631", "#503724", "#382718", "#78543a"),
    }
    base, shade, deep, light = colors[kind]
    rng = random.Random({"oak": 3100, "birch": 3101, "pine": 3102, "spruce": 3103}[kind])
    px = blank()
    if kind == "birch":
        for y in range(16):
            for x in range(16):
                px[y][x] = rgba(shade if (x + y // 5) % 7 == 0 else (light if (x * 3 + y) % 11 == 0 else base))
        # Короткие горизонтальные чечевички, а не вертикальная тёмная сетка.
        for x, y, length in [(1,2,4), (10,4,5), (5,6,3), (13,8,3), (0,10,3), (7,12,5), (3,15,4)]:
            for k in range(length):
                px[y][(x+k) % 16] = rgba(deep)
            if y + 1 < 16: px[y+1][(x+1) % 16] = rgba(shade)
        return px
    # Вертикальные борозды с неровным сдвигом, перемежающиеся светлыми волокнами.
    for y in range(16):
        for x in range(16):
            column = (x + (y // 5 if kind == "oak" else y // 8)) % 6
            color = deep if column == 0 else shade if column in (1, 5) else base
            if column in (2, 3, 4) and rng.random() < .16: color = light
            if column == 0 and y % 7 == 3: color = shade
            px[y][x] = rgba(color)
    return px


def make_tree_end(kind):
    colors = {
        "oak": ("#b99660", "#977241", "#6e502e"),
        "birch": ("#e4d9bd", "#c4b597", "#dddcd3"),
        "pine": ("#bb946d", "#96704d", "#60402d"),
        "spruce": ("#b1885e", "#86613e", "#503724"),
    }
    base, rings, bark = colors[kind]
    px = blank()
    for y in range(16):
        for x in range(16):
            d = max(abs(x - 7.5), abs(y - 7.5))
            px[y][x] = rgba(bark if d >= 7.5 else rings if d in (2.5, 5.5) else base)
    return px


def make_tree_leaves(kind):
    """Сплошной лиственный пиксельный узор: мелкие перекрывающиеся группы."""
    palettes = {
        "oak": ("#46863b", "#326a2e", "#5a9947", "#254f25", "#78ae5b"),
        "birch": ("#7fae52", "#618c3e", "#98c368", "#4c7134", "#b0d580"),
        "pine": ("#376b54", "#285743", "#4b8065", "#204738", "#619676"),
        "spruce": ("#395e3a", "#2b4c2f", "#4b7547", "#233c28", "#638958"),
    }
    base, shadow, light, deep, highlight = palettes[kind]
    rng = random.Random({"oak": 7201, "birch": 7202, "pine": 7203, "spruce": 7204}[kind])
    px = [[rgba(base) for _ in range(16)] for _ in range(16)]
    for _ in range(55):
        x, y = rng.randrange(16), rng.randrange(16)
        color = rng.choices((shadow, light, deep, highlight), (5, 5, 2, 1))[0]
        for dx, dy in ((0,0), (1,0), (0,1), (1,1), (2,1)):
            if rng.random() < .8: px[(y+dy) % 16][(x+dx) % 16] = rgba(color)
    return px


def make_surface_block(base, specks, seed):
    rng = random.Random(seed)
    return [[rgba(rng.choice(specks) if rng.random() < 0.32 else base) for x in range(SIZE)] for y in range(SIZE)]


def make_workbench():
    """Деревянный верстак с сеткой на гранях."""
    px = [[rgba("#a36e3e") for x in range(SIZE)] for y in range(SIZE)]
    for y in range(SIZE):
        for x in range(SIZE):
            if y in (0, 3, 14, 15): color = "#50351f"
            elif y in (1, 2): color = "#c68c51"
            elif x in (0, 7, 8, 15) or y in (4, 13): color = "#704526"
            elif x in (3, 11) or y == 9: color = "#875533"
            else: color = "#d49a5a"
            px[y][x] = rgba(color)
    return px


def make_stonebrick():
    """Каменные кирпичи: ряды кладки с тёмными швами (крафт из камня)."""
    rng = random.Random(9300)
    px = blank()
    for y in range(SIZE):
        row = y // 4
        offset = (row % 2) * 4
        for x in range(SIZE):
            if y % 4 == 3 or (x + offset) % 8 == 0:
                px[y][x] = rgba("#4f4f4f")
            elif rng.random() < 0.06:
                px[y][x] = rgba("#9a9a9a")
            elif rng.random() < 0.08:
                px[y][x] = rgba("#5c5c5c")
            else:
                px[y][x] = rgba(rng.choice(STONE_SHADES))
    return px


def make_ore(v, ore_colors):
    px = make_stone_block(v)
    rng = random.Random(9500 + v * 131)
    for _ in range(26):
        x = rng.randint(2, 13); y = rng.randint(2, 13)
        c = rng.choice(ore_colors)
        px[y][x] = rgba(c)
        if rng.random() < 0.5 and x + 1 < SIZE:
            px[y][x + 1] = rgba(c)
    return px

def make_coal(v):
    return make_ore(v, ["#161616", "#262626", "#0d0d0d", "#333333"])

def make_iron(v):
    return make_ore(v, ["#d9c08a", "#c9a86a", "#e8d6a8", "#b89a5a"])

def make_stick():
    """Палка: диагональный коричневый черенок на прозрачном фоне."""
    px = blank()
    for i in range(10):
        x, y = 3 + i, 12 - i
        px[y][x] = rgba("#8a5f36")
        if y + 1 < SIZE:
            px[y + 1][x] = rgba("#6d4a2a")
    return px


def make_sword(blade, guard, handle):
    px = blank()
    for y in range(1, 11):
        px[y][7] = rgba(blade); px[y][8] = rgba(blade)
    px[0][7] = rgba(blade); px[0][8] = rgba(blade)
    for x in range(4, 12):
        px[11][x] = rgba(guard); px[12][x] = rgba(guard)
    for y in range(13, 16):
        px[y][7] = rgba(handle); px[y][8] = rgba(handle)
    px[13][6] = rgba(handle); px[13][9] = rgba(handle)
    return px

def make_chest():
    px = blank()
    base, dark, lock = "#8a5a2b", "#5e3c18", "#e0b84a"
    for y in range(3, 14):
        for x in range(2, 14):
            px[y][x] = rgba(base)
    for x in range(2, 14):
        px[3][x] = rgba(dark); px[13][x] = rgba(dark)
    for y in range(3, 14):
        px[2][y] = rgba(dark); px[13][y] = rgba(dark)
    for x in range(2, 14):
        px[8][x] = rgba(dark)
    for y in range(9, 12):
        for x in range(7, 9):
            px[y][x] = rgba(lock)
    px[10][7] = rgba("#7a5c20"); px[10][8] = rgba("#7a5c20")
    return px

def make_pickaxe(head, head_dark):
    """Кирка: черенок по диагонали и дуга головы сверху."""
    px = blank()
    for i in range(9):
        x, y = 3 + i, 13 - i
        px[y][x] = rgba("#8a5f36")
        if y - 1 >= 0:
            px[y - 1][x] = rgba("#6d4a2a")
    for (x, y) in [(4, 2), (5, 2), (6, 1), (7, 1), (8, 1), (9, 2), (10, 2), (11, 3), (12, 4), (13, 5)]:
        px[y][x] = rgba(head)
        px[y + 1][x] = rgba(head_dark)
    px[3][4] = rgba(head_dark)
    px[6][13] = rgba(head_dark)
    return px



def make_oak_trunk():
    px = blank()
    for y in range(16):
        for x in range(6, 10):
            px[y][x] = rgba("#6d4c2f" if x < 8 else "#4e3520")
    return px


def make_hand_tool(kind, head, dark):
    px = blank()
    for i in range(10):
        x, y = 2 + i, 14 - i
        px[y][x] = rgba("#8a5f36")
        if y > 0: px[y - 1][x] = rgba("#6d4a2a")
    if kind == "axe":
        for y in range(2, 8):
            for x in range(8, 14):
                if x < 12 or y in (2, 3, 6, 7): px[y][x] = rgba(head if y < 6 else dark)
    else:
        for y in range(1, 7):
            for x in range(9, 14):
                if not (y == 1 and x in (9, 13)):
                    px[y][x] = rgba(head if x < 12 else dark)
    return px


# ------------------------------------------------------------------ декор: пучки травы (3 картинки)
TUFT_SHADES = {"dark": "#2e7d32", "mid": "#43a047", "tip": "#a5d6a7"}
# Травинки строго ВЕРТИКАЛЬНЫЕ и зеркально симметричные (пары x и 15-x одной высоты):
# без наклонов и без утолщения только в одну сторону — иначе пучок «смотрит» влево/вправо.
TUFT_BLADES = {
    # вариант: [(центр x, высота в пикселях), ...] — пары (x, 15-x) одинаковой высоты
    1: [(2, 8), (13, 8), (4, 12), (11, 12), (6, 10), (9, 10), (7, 13), (8, 13)],
    2: [(3, 10), (12, 10), (5, 13), (10, 13), (7, 9), (8, 9)],
    3: [(2, 12), (13, 12), (5, 9), (10, 9), (6, 14), (9, 14), (7, 7), (8, 7)],
}


def make_tuft(variant):
    px = blank()
    for (cx, height) in TUFT_BLADES[variant]:
        wide_rows = max(2, height // 3)   # нижняя часть травинки шире, но симметрично вокруг центра
        for i in range(height):
            y = SIZE - 1 - i
            if y < 0:
                continue
            half = 1 if i < wide_rows else 0
            for dx in range(-half, half + 1):
                xx = cx + dx
                if not (0 <= xx < SIZE):
                    continue
                if i >= height - 2:
                    color = TUFT_SHADES["tip"]
                elif dx != 0:
                    color = TUFT_SHADES["mid"] if i >= 3 else TUFT_SHADES["dark"]
                elif i < 3:
                    color = TUFT_SHADES["dark"]
                else:
                    color = TUFT_SHADES["mid"]
                px[y][xx] = rgba(color)
    # тёмная основа пучка — после всех травинок, чтобы картинка оставалась симметричной
    for (cx, _height) in TUFT_BLADES[variant]:
        px[SIZE - 1][cx] = rgba("#1b5e20")
    return px


# ------------------------------------------------------------------ декор: цветы (3 картинки)
FLOWERS = {
    1: {"petal": "#e53935", "shade": "#b71c1c", "core": "#ffeb3b"},   # мак
    2: {"petal": "#fdd835", "shade": "#f9a825", "core": "#fb8c00"},   # лютик
    3: {"petal": "#f5f5f5", "shade": "#cfd8dc", "core": "#ffca28"},   # ромашка
}


def make_flower(variant):
    c = FLOWERS[variant]
    px = blank()
    cx, cy = 8, 5
    # бутон: лепестки кольцом вокруг центра
    offsets = [(0, -2), (-1, -1), (1, -1), (-2, 0), (2, 0), (-1, 1), (1, 1), (0, 2),
               (-2, -1), (2, -1), (-2, 1), (2, 1)]
    for dx, dy in offsets:
        px[cy + dy][cx + dx] = rgba(c["shade"])
    for dx, dy in [(0, -2), (-1, -1), (1, -1), (-2, 0), (2, 0), (-1, 1), (1, 1), (0, 2)]:
        px[cy + dy][cx + dx] = rgba(c["petal"])
    px[cy][cx] = rgba(c["core"])
    px[cy][cx - 1] = rgba(c["core"])
    px[cy - 1][cx] = rgba(c["core"])
    # стебель и лист
    for y in range(cy + 2, SIZE):
        px[y][cx] = rgba("#2e7d32")
    px[11][cx - 1] = rgba("#43a047")
    px[11][cx - 2] = rgba("#43a047")
    px[13][cx + 1] = rgba("#43a047")
    px[13][cx + 2] = rgba("#388e3c")
    return px


# ------------------------------------------------------------------ ёлочка: ТРИ картинки 16x16
SPRUCE_PALETTES = {
    1: {"dark": "#17512a", "mid": "#2e7d32", "light": "#43a047", "hi": "#81c784",
        "trunk": "#6d4c41", "trunk_dark": "#4e342e"},   # классическая зелёная
    2: {"dark": "#0f2f26", "mid": "#1b4332", "light": "#2d6a4f", "hi": "#40916c",
        "trunk": "#5d4037", "trunk_dark": "#3e2723"},   # тёмная ель
    3: {"dark": "#2b6a2f", "mid": "#388e3c", "light": "#4caf50", "hi": "#a5d6a7",
        "trunk": "#795548", "trunk_dark": "#5d4037"},   # молодая ёлочка
}
# Профили полуширины кроны по строкам каждой из трёх картинок.
SPRUCE_TOP_W = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 7]
SPRUCE_MID_W = [7, 7, 8, 8, 8, 7, 8, 8, 8, 7, 8, 8, 8, 7, 8, 8]
SPRUCE_BOTTOM_W = [8, 8, 8, 7, 8, 8, 8, 7, 8, 8, 7, 5, 0, 0, 0, 0]


def spruce_layer(variant, widths, layer):
    pal = SPRUCE_PALETTES[variant]
    rng = random.Random(7000 + variant * 1000 + layer * 17)
    px = blank()
    for y, w in enumerate(widths):
        if w == 0:
            continue
        x0, x1 = 8 - w, 7 + w
        last_rows = y >= len(widths) - 3
        for x in range(x0, x1 + 1):
            edge = x in (x0, x1)
            if edge:
                color = pal["dark"]
            elif last_rows and (x + y) % 3 == 0:
                color = pal["dark"]  # нижняя тень веток-«зубчиков»
            elif x == x0 + 1 and y < 10:
                color = pal["light"]  # левый блик
            elif rng.random() < 0.10:
                color = pal["hi"]
            elif rng.random() < 0.07:
                color = pal["dark"]
            else:
                color = pal["mid"]
            px[y][x] = rgba(color)
    if layer == 2:  # третья картинка: ствол и корни
        for y in range(10, 16):
            px[y][6] = rgba(pal["trunk"])
            px[y][7] = rgba(pal["trunk"])
            px[y][8] = rgba(pal["trunk_dark"])
            px[y][9] = rgba(pal["trunk_dark"])
        for x in (4, 5, 10, 11):
            px[15][x] = rgba(pal["trunk_dark"])
    return px


# ------------------------------------------------------------------ другие деревья: по ТРИ картинки 16x16
TREE_PALETTES = {
    "oak": {"dark": "#2f6b2f", "mid": "#3f8f3a", "light": "#57a84b", "hi": "#7cc264",
            "trunk": "#6d4c2f", "trunk_dark": "#4e3520"},
    "birch": {"dark": "#3d7d2e", "mid": "#548f3c", "light": "#6db355", "hi": "#a5d6a7",
              "trunk": "#f0ede4", "trunk_dark": "#d9d4c5"},
    "pine": {"dark": "#1e4d3f", "mid": "#2e6b57", "light": "#3f8a6d", "hi": "#5da88a",
             "trunk": "#5d4037", "trunk_dark": "#3e2723"},
}
# Профили полуширины кроны по строкам: [верхняя картинка, средняя, нижняя]
TREE_PROFILES = {
    # дуб: широкая округлая крона-«облако»
    "oak": [
        [2, 4, 6, 7, 8, 8, 8, 7, 7, 7, 7, 6, 6, 6, 6, 6],
        [8, 8, 7, 8, 8, 7, 8, 8, 7, 8, 8, 7, 8, 7, 7, 6],
        [6, 8, 8, 8, 7, 8, 7, 6, 5, 4, 3, 2, 0, 0, 0, 0],
    ],
    # берёза: узкая светлая крона на белом стволе
    "birch": [
        [1, 2, 3, 4, 5, 5, 6, 6, 6, 5, 5, 4, 4, 4, 4, 4],
        [6, 6, 7, 7, 6, 7, 7, 6, 6, 7, 6, 6, 5, 5, 4, 4],
        [5, 6, 6, 6, 5, 6, 5, 4, 3, 0, 0, 0, 0, 0, 0, 0],
    ],
    # сосна: высокая стройная, ветки «ёлочкой» реже и длиннее
    "pine": [
        [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 7],
        [7, 7, 8, 8, 7, 8, 8, 7, 8, 8, 7, 8, 8, 7, 7, 6],
        [8, 8, 7, 8, 8, 7, 6, 5, 4, 3, 2, 0, 0, 0, 0, 0],
    ],
}
TREE_TRUNK_FROM = {"oak": 9, "birch": 5, "pine": 9}   # строка, с которой виден ствол в нижней картинке


def tree_layer(kind, widths, layer):
    """Один слой дерева (0 — верх, 1 — середина, 2 — низ со стволом)."""
    pal = TREE_PALETTES[kind]
    seed_base = {"oak": 11000, "birch": 12000, "pine": 13000}[kind]
    rng = random.Random(seed_base + layer * 17)
    px = blank()
    for y, w in enumerate(widths):
        if w == 0:
            continue
        x0, x1 = 8 - w, 7 + w
        for x in range(x0, x1 + 1):
            lx = min(x - x0, x1 - x)   # расстояние до ближайшего края — симметрия слева/справа
            edge = lx == 0
            if edge:
                color = pal["dark"]
            elif lx == 1 and y < 9:
                color = pal["light"]   # светлый блик по центру кроны сверху
            elif (lx + y) % 5 == 0 and y > 2:
                color = pal["hi"]      # детерминированные светлые блики
            elif (lx * 2 + y) % 7 == 0:
                color = pal["dark"]    # детерминированные тёмные крапинки
            else:
                color = pal["mid"]
            px[y][x] = rgba(color)
    if layer == 2:   # нижняя картинка: ствол и корни
        for y in range(TREE_TRUNK_FROM[kind], 16):
            if kind == "birch":
                px[y][7] = rgba(pal["trunk"] if rng.random() > 0.2 else pal["trunk_dark"])
                px[y][8] = rgba(pal["trunk"] if rng.random() > 0.3 else pal["trunk_dark"])
            else:
                px[y][7] = rgba(pal["trunk"])
                px[y][8] = rgba(pal["trunk_dark"])
        if kind == "birch":
            for (x, y) in [(7, 8), (8, 11), (7, 14)]:
                px[y][x] = rgba("#333333")   # чёрные черточки на берёзе
        else:
            for y in range(TREE_TRUNK_FROM[kind], 16):   # ствол в 4 пикселя — виден издалека
                px[y][6] = rgba(pal["trunk"])
                px[y][9] = rgba(pal["trunk_dark"])
            for x in (4, 5, 10, 11):
                px[15][x] = rgba(pal["trunk_dark"])   # корни
            if kind == "pine":   # веточки-ступеньки к кроне
                for (x, y) in [(5, 8), (10, 8), (6, 7), (9, 7)]:
                    px[y][x] = rgba(pal["trunk"])
    return px


# ------------------------------------------------------------------ мобы: мордочки и бока 16x16
def _fill(px, colors, rng):
    for y in range(SIZE):
        for x in range(SIZE):
            px[y][x] = rgba(rng.choice(colors))
    return px


def _rect(px, x0, y0, x1, y1, color):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            px[y][y] = px[y][y]  # noop-защита от случайных правок строк ниже
            px[y][x] = rgba(color) if isinstance(color, str) else color


def _eye(px, x, y):
    for dy in (0, 1):
        for dx in (0, 1):
            px[y + dy][x + dx] = rgba("#ffffff")
    px[y][x] = rgba("#26221f")
    px[y + 1][x] = rgba("#26221f")


def make_mob_pig_face():
    rng = random.Random(21000)
    px = _fill(blank(), ["#f2a0b5", "#efa0b0", "#f5aebf"], rng)
    _rect(px, 0, 0, 2, 2, "#d97b93"); _rect(px, 13, 0, 15, 2, "#d97b93")   # уши
    _eye(px, 3, 5); _eye(px, 11, 5)
    _rect(px, 5, 8, 10, 12, "#f08ba4")                                     # пятачок
    _rect(px, 5, 8, 10, 8, "#d96b88"); _rect(px, 5, 12, 10, 12, "#d96b88")
    px[10][6] = rgba("#a44a63"); px[10][9] = rgba("#a44a63")               # ноздри
    return px


def make_mob_pig_side():
    rng = random.Random(21100)
    px = _fill(blank(), ["#f0a2b6", "#eda0b2", "#f3abb9"], rng)
    _rect(px, 2, 4, 4, 6, "#e78aa2"); _rect(px, 10, 7, 13, 9, "#e78aa2")   # пятна
    _rect(px, 0, 13, 15, 15, "#f8c8d4")                                    # светлое брюхо
    return px


def make_mob_cow_face():
    rng = random.Random(21200)
    px = _fill(blank(), ["#9c6b46", "#94643f", "#a5744e"], rng)
    _rect(px, 6, 0, 9, 2, "#6f4a2f")                                       # чёлка
    _rect(px, 0, 0, 2, 1, "#e8e0c8"); _rect(px, 13, 0, 15, 1, "#e8e0c8")   # рога
    _rect(px, 0, 3, 2, 5, "#c98d6b"); _rect(px, 13, 3, 15, 5, "#c98d6b")   # уши
    _eye(px, 3, 4); _eye(px, 11, 4)
    _rect(px, 2, 9, 13, 15, "#e6d7bd")                                     # морда
    _rect(px, 4, 12, 11, 12, "#b99b78")
    px[13][5] = rgba("#7a5c40"); px[13][10] = rgba("#7a5c40")              # ноздри
    return px


def make_mob_cow_side():
    rng = random.Random(21300)
    px = _fill(blank(), ["#8a5a38", "#85552f", "#91633d"], rng)
    _rect(px, 1, 3, 5, 7, "#efe6d4"); _rect(px, 9, 8, 13, 12, "#efe6d4")   # белые пятна
    _rect(px, 4, 10, 7, 13, "#e8dcc4")
    return px


def make_mob_sheep_face():
    rng = random.Random(21400)
    px = _fill(blank(), ["#6b6259", "#655c53", "#71685f"], rng)
    _rect(px, 0, 0, 15, 3, "#f4f4f4")                                      # шерстяная шапка
    for x in range(SIZE):
        if rng.random() < 0.4:
            px[3][x] = rgba(rng.choice(["#e2e2e2", "#ffffff"]))
    _rect(px, 0, 5, 2, 7, "#57504a"); _rect(px, 13, 5, 15, 7, "#57504a")   # уши
    _eye(px, 4, 6); _eye(px, 10, 6)
    _rect(px, 7, 12, 8, 13, "#3d3833")                                     # нос
    return px


def make_mob_sheep_wool():
    rng = random.Random(21500)
    px = blank()
    for y in range(SIZE):
        for x in range(SIZE):
            r = rng.random()
            px[y][x] = rgba("#cfcfcf" if r < 0.12 else rng.choice(["#f4f4f4", "#ececec", "#ffffff"]))
    return px


def make_mob_chicken_face():
    rng = random.Random(21600)
    px = _fill(blank(), ["#ffffff", "#f2f2f2", "#ececec"], rng)
    _rect(px, 6, 1, 9, 2, "#e53935"); px[0][6] = rgba("#e53935"); px[0][8] = rgba("#e53935")  # гребешок
    for (x, y) in [(3, 6), (11, 6)]:
        _rect(px, x, y, x + 1, y + 1, "#26221f")
        px[y][x + 1] = rgba("#ffffff")
    _rect(px, 6, 8, 9, 8, "#fb8c00"); _rect(px, 7, 9, 8, 9, "#ef6c00")     # клюв
    _rect(px, 7, 11, 8, 12, "#e53935")                                     # серёжки
    return px


def make_mob_chicken_side():
    rng = random.Random(21700)
    px = _fill(blank(), ["#ffffff", "#f4f4f4", "#eaeaea"], rng)
    _rect(px, 3, 7, 10, 11, "#e0e0e0")                                     # крыло
    _rect(px, 12, 2, 15, 5, "#dcdcdc")                                     # хвост
    return px


def make_mob_monster_face():
    rng = random.Random(21800)
    px = _fill(blank(), ["#6f9e2b", "#5f8d22", "#7aab33"], rng)
    _rect(px, 0, 0, 2, 2, "#3f5a16"); _rect(px, 13, 0, 15, 2, "#3f5a16")
    _eye(px, 3, 5); _eye(px, 11, 5)
    for (ex, ey) in [(3, 5), (11, 5)]:
        for dy in (0, 1):
            for dx in (0, 1):
                px[ey + dy][ex + dx] = rgba("#ff2b2b")
    _rect(px, 5, 9, 10, 12, "#3f5a16")
    for x in (6, 9):
        px[10][x] = rgba("#1c1c1c")
    return px

def make_mob_monster_side():
    rng = random.Random(21900)
    px = _fill(blank(), ["#6f9e2b", "#5f8d22", "#7aab33"], rng)
    _rect(px, 2, 4, 4, 6, "#4f7020"); _rect(px, 10, 7, 13, 9, "#4f7020")
    _rect(px, 0, 13, 15, 15, "#86b03f")
    return px

MOB_TEXTURE_BUILDERS = {
    "mob-pig-face": make_mob_pig_face, "mob-pig-side": make_mob_pig_side,
    "mob-cow-face": make_mob_cow_face, "mob-cow-side": make_mob_cow_side,
    "mob-sheep-face": make_mob_sheep_face, "mob-sheep-wool": make_mob_sheep_wool,
    "mob-chicken-face": make_mob_chicken_face, "mob-chicken-side": make_mob_chicken_side,
    "mob-monster-face": make_mob_monster_face, "mob-monster-side": make_mob_monster_side,
}


# ------------------------------------------------------------------ игрок (16x16, два кадра)
PLAYER_PALETTE = {
    "s": rgba("#ffd54f"),   # соломенная шляпа
    "S": rgba("#e8b33a"),
    "h": rgba("#6d4c41"),   # волосы
    "f": rgba("#ffcc99"),   # лицо
    "e": rgba("#212121"),   # глаза
    "m": rgba("#c96f5a"),   # рот
    "t": rgba("#26a69a"),   # рубашка
    "T": rgba("#00897b"),
    "a": rgba("#ffcc99"),   # руки
    "p": rgba("#5c6bc0"),   # штаны
    "P": rgba("#3f51b5"),
    "b": rgba("#5d4037"),   # ботинки
}
PLAYER_BODY = [
    "......ssss......",
    ".....ssssss.....",
    "....ssssssss....",
    "..ssssssssssss..",
    "....hhhhhhhh....",
    "....ffffffff....",
    "....ffeffeff....",
    "....fffmmfff....",
    "...tttttttttt...",
    "..atttttttttta..",
    "..atTttttttTta..",
    "..aattttttttaa..",
    ".....pppppp.....",
]
PLAYER_LEGS_IDLE = [
    ".....pp..pp.....",
    "....ppp..ppp....",
    "....bbb..bbb....",
]
PLAYER_LEGS_STEP = [
    "....pp....pp....",
    "...ppp.....ppp..",
    "..bbb.......bbb.",
]


def make_player(step):
    rows = PLAYER_BODY + (PLAYER_LEGS_STEP if step else PLAYER_LEGS_IDLE)
    return from_map(rows, PLAYER_PALETTE)


# ------------------------------------------------------------------ обложка (сцена из тех же картинок x4)
def draw_scaled(buf, src, dx, dy, scale):
    for y in range(SIZE):
        for x in range(SIZE):
            p = src[y][x]
            if p[3] == 0:
                continue
            for sy in range(scale):
                for sx in range(scale):
                    buf[dy + y * scale + sy][dx + x * scale + sx] = p


def make_cover(tiles):
    W, H = 512, 288
    top, bottom = rgba("#7ec8f7"), rgba("#c8ecff")
    buf = []
    for y in range(H):
        t = y / H
        mix = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,)
        buf.append([mix] * W)
    # солнце
    for y in range(H):
        for x in range(W):
            if (x - 432) ** 2 + (y - 44) ** 2 <= 24 ** 2:
                buf[y][x] = rgba("#ffd54f")
    # облака из пиксельных прямоугольников
    for (cx, cy, cw) in [(70, 36, 90), (250, 22, 60), (330, 66, 76)]:
        for y in range(cy, cy + 16):
            for x in range(cx, cx + cw):
                buf[y][x] = rgba("#ffffff")
        for y in range(cy - 10, cy):
            for x in range(cx + 14, cx + cw - 20):
                buf[y][x] = rgba("#ffffff")
    ground_y = 192
    # большая ёлочка слева: три картинки друг под другом (top, mid, bottom)
    draw_scaled(buf, tiles["spruce-1-top"], 16, ground_y - 192, 4)
    draw_scaled(buf, tiles["spruce-1-mid"], 16, ground_y - 128, 4)
    draw_scaled(buf, tiles["spruce-1-bottom"], 16, ground_y - 64, 4)
    # земля: ряд травы и ниже — земля, плитки 32px (16x16 x2)
    for ty in range(3):
        for tx in range(16):
            name = (f"grass-block-{(tx % 3) + 1}" if ty == 0 else f"dirt-block-{((tx + ty) % 3) + 1}")
            draw_scaled(buf, tiles[name], tx * 32, ground_y + ty * 32, 2)
    # вторая ёлочка справа поменьше — те же три картинки, вариант 2, масштаб x2 на земле
    base = ground_y
    draw_scaled(buf, tiles["spruce-2-top"], 416, base - 96, 2)
    draw_scaled(buf, tiles["spruce-2-mid"], 416, base - 64, 2)
    draw_scaled(buf, tiles["spruce-2-bottom"], 416, base - 32, 2)
    # пучки травы, цветы и игрок на траве
    draw_scaled(buf, tiles["tuft-1"], 128, ground_y - 64, 4)
    draw_scaled(buf, tiles["tuft-2"], 224, ground_y - 64, 4)
    draw_scaled(buf, tiles["flower-1"], 320, ground_y - 64, 4)
    draw_scaled(buf, tiles["player"], 272, ground_y - 64, 4)
    return buf


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    tiles = {}
    for v in (1, 2, 3):
        tiles[f"grass-block-{v}"] = make_grass_block(v)
        tiles[f"grass-top-{v}"] = make_grass_top(v)
        tiles[f"dirt-block-{v}"] = make_dirt_block(v)
        tiles[f"stone-block-{v}"] = make_stone_block(v)
        tiles[f"tuft-{v}"] = make_tuft(v)
        tiles[f"flower-{v}"] = make_flower(v)
        tiles[f"spruce-{v}-top"] = spruce_layer(v, SPRUCE_TOP_W, 0)
        tiles[f"spruce-{v}-mid"] = spruce_layer(v, SPRUCE_MID_W, 1)
        tiles[f"spruce-{v}-bottom"] = spruce_layer(v, SPRUCE_BOTTOM_W, 2)
    tiles["log"] = make_log()
    for kind in ("birch", "pine", "spruce"):
        tiles[f"{kind}-log"] = make_tree_bark(kind)
        tiles[f"{kind}-log-top"] = make_tree_end(kind)
    for kind in ("oak", "birch", "pine", "spruce"):
        tiles[f"{kind}-leaves"] = make_tree_leaves(kind)
    for v in (1, 2, 3):
        tiles[f"coal-block-{v}"] = make_coal(v)
        tiles[f"iron-block-{v}"] = make_iron(v)
    tiles["chest"] = make_chest()
    tiles["sword-wood"] = make_sword("#c9c2b0", "#8a5a2b", "#6d4a2a")
    tiles["sword-iron"] = make_sword("#d8dde2", "#8d8d8d", "#5f5f5f")
    tiles["log-top"] = make_log_top()
    tiles["planks"] = make_planks()
    tiles["stonebrick"] = make_stonebrick()
    tiles["workbench"] = make_workbench()
    tiles["sand"] = make_surface_block("#dbc984", ["#cfbd78", "#eadba0", "#c4b173"], 401)
    tiles["clay"] = make_surface_block("#a1a9b3", ["#8e99a5", "#bbc0c5", "#7f8d9a"], 402)
    tiles["stick"] = make_stick()
    tiles["wood-pick"] = make_pickaxe("#9a6b3f", "#6d4c2f")
    tiles["stone-pick"] = make_pickaxe("#8d8d8d", "#5f5f5f")
    tiles["iron-pick"] = make_pickaxe("#d8dde2", "#8d8d8d")
    tiles["oak-trunk"] = make_oak_trunk()
    for material, colors in (("wood", ("#9a6b3f", "#6d4c2f")), ("stone", ("#8d8d8d", "#5f5f5f"))):
        for kind in ("axe", "shovel"):
            tiles[f"{material}-{kind}"] = make_hand_tool(kind, *colors)
    for kind in ("oak", "birch", "pine"):
        for layer, part in enumerate(("top", "mid", "bottom")):
            tiles[f"{kind}-1-{part}"] = tree_layer(kind, TREE_PROFILES[kind][layer], layer)
    for mob_name, builder in MOB_TEXTURE_BUILDERS.items():
        tiles[mob_name] = builder()
    tiles["bedrock"] = make_bedrock()
    for stage in (1, 2, 3):
        tiles[f"crack-{stage}"] = make_crack(stage)
    tiles["player"] = make_player(False)
    tiles["player-step"] = make_player(True)

    for name, px in tiles.items():
        write_png(ASSETS / f"{name}.png", px)
        print(f"assets/{name}.png  16x16")
    write_png(HERE / "cover.png", make_cover(tiles))
    print("cover.png  512x288")


if __name__ == "__main__":
    main()
