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
GRASS_DEPTHS = {
    1: [4, 5, 4, 3, 5, 4, 4, 3, 5, 4, 3, 4, 5, 4, 4, 3],
    2: [3, 4, 5, 4, 4, 3, 5, 4, 3, 5, 4, 4, 3, 5, 4, 5],
    3: [5, 4, 3, 4, 5, 3, 4, 5, 4, 3, 4, 5, 3, 4, 5, 4],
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
            px[y][7] = rgba(pal["trunk"])
            px[y][8] = rgba(pal["trunk_dark"])
        for x in (5, 6, 9, 10):
            px[15][x] = rgba(pal["trunk_dark"])
    return px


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
