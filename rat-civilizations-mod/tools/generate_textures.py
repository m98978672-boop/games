#!/usr/bin/env python3
"""Генератор текстур Rat Civilizations на чистом stdlib (без Pillow).

Пишет PNG в src/main/resources/assets/ratcivilization/...:
- текстуры сущностей 64x64 под UV-развёртку RatLikeModel (включая зоны короны и перевязи);
- текстура блока норы 16x16;
- иконки предметов 16x16 с прозрачным фоном;
- иконка мода 128x128.
Запуск: python3 tools/generate_textures.py
"""
import math
import random
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src" / "main" / "resources" / "assets" / "ratcivilization"


def hex_rgb(value):
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), 255)


def write_png(path, pixels):
    h = len(pixels)
    w = len(pixels[0])
    raw = bytearray()
    for row in pixels:
        raw.append(0)
        for px in row:
            raw.extend(px)

    def chunk(kind, data):
        crc = zlib.crc32(kind + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", crc)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


class Canvas:
    def __init__(self, w, h, fill=(0, 0, 0, 0)):
        self.w = w
        self.h = h
        fill_px = hex_rgb(fill) if isinstance(fill, str) else fill
        self.px = [[fill_px for _ in range(w)] for _ in range(h)]

    def set(self, x, y, color):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[y][x] = hex_rgb(color) if isinstance(color, str) else color

    def rect(self, x, y, w, h, color):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                self.set(xx, yy, color)

    def noise_fill(self, rng, shades):
        for y in range(self.h):
            for x in range(self.w):
                self.set(x, y, rng.choice(shades))

    def ellipse(self, cx, cy, rx, ry, color):
        for y in range(int(cy - ry), int(cy + ry) + 1):
            for x in range(int(cx - rx), int(cx + rx) + 1):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0:
                    self.set(x, y, color)


def entity_texture(path, base_shades, belly, accent, pink, stripe=None, seed=7):
    rng = random.Random(seed)
    c = Canvas(64, 64)
    c.noise_fill(rng, base_shades)
    # Тело (uv 0,0): брюшко — нижняя грань бокса примерно в (9..15, 0..9)
    c.rect(9, 0, 6, 9, belly)
    # Морда головы (uv 32,0)
    c.rect(36, 3, 9, 5, belly)
    # Пятачок (uv 32,12)
    c.rect(32, 12, 8, 4, accent)
    c.rect(35, 13, 2, 2, pink)
    # Уши (uv 32,18): розовая середина
    c.rect(32, 18, 10, 4, base_shades[0])
    c.rect(34, 19, 6, 2, pink)
    # Хвост (uv 0,27): поперечные полоски
    for x in range(0, 18):
        if x % 4 == 0:
            c.rect(x, 27, 2, 9, pink if x % 8 == 0 else accent)
    if stripe:
        for x in range(0, 30, 6):
            c.rect(x, 0, 2, 14, stripe)
        for x in range(32, 52, 5):
            c.rect(x, 0, 2, 9, stripe)
    # Корона (uv 32,27) — золотая во всех текстурах
    c.rect(32, 27, 24, 8, "#d6a23a")
    c.rect(33, 28, 22, 3, "#f2ca62")
    for x in (34, 40, 46, 52):
        c.rect(x, 27, 3, 5, "#ffe27a")
    # Перевязь солдата (uv 0,38) — красная во всех текстурах
    c.rect(0, 38, 16, 4, "#b8432f")
    c.rect(0, 39, 16, 1, "#d95f47")
    write_png(path, c.px)


def den_block_texture(path):
    rng = random.Random(11)
    c = Canvas(16, 16)
    c.noise_fill(rng, ["#8a6a45", "#77572f", "#9b7b57", "#6b4d2c"])
    # Тёмная дыра норы в центре
    c.ellipse(8, 8, 4.2, 3.4, "#17100a")
    c.ellipse(8, 8, 2.6, 2.0, "#000000")
    # Клин сыра у входа
    for y in range(11, 15):
        for x in range(11, 11 + (y - 10)):
            c.set(x, y, "#f2c14e")
    c.rect(11, 14, 4, 1, "#e08a2c")
    # Хворост по краям
    for i in range(16):
        if i % 3 == 0:
            c.set(i, 1, "#c9a86a")
            c.set(15 - i, 14, "#c9a86a")
    write_png(path, c.px)


def cheese_wedge(c, main="#f2c14e", rind="#e08a2c", hole="#d19a2e"):
    # Треугольный клин: широкий низ, точка сверху-слева
    for y in range(3, 14):
        width = int((y - 2) * 1.1)
        for x in range(3, 3 + width):
            c.set(x, y, main)
    for x in range(3, 15):
        c.set(x, 13, rind)
    for (x, y) in [(8, 8), (11, 10), (6, 11), (10, 6)]:
        c.set(x, y, hole)
        c.set(x + 1, y, hole)


def item_textures():
    base = ASSETS / "textures" / "item"

    c = Canvas(16, 16); cheese_wedge(c); write_png(base / "cheese_wedge.png", c.px)

    c = Canvas(16, 16); cheese_wedge(c, "#ffe27a", "#d6a23a", "#f2ca62")
    for (x, y) in [(4, 4), (12, 5), (9, 3)]:
        c.set(x, y, "#ffffff"); c.set(x + 1, y + 1, "#ffffff")
    write_png(base / "golden_cheese.png", c.px)

    c = Canvas(16, 16)
    c.rect(2, 2, 12, 12, "#e08a2c")
    c.rect(3, 3, 10, 10, "#f2c14e")
    for (x, y) in [(5, 6), (10, 5), (7, 10), (11, 11)]:
        c.set(x, y, "#d19a2e"); c.set(x + 1, y, "#d19a2e")
    write_png(base / "cheese_block.png", c.px)

    for name, sack, tie, pellet in [
        ("rat_feed", "#8c8880", "#6e6a64", "#5d594f"),
        ("mouse_feed", "#d8bd95", "#b89a6c", "#a97f4f"),
    ]:
        c = Canvas(16, 16)
        c.rect(4, 5, 8, 9, sack)
        c.rect(3, 4, 10, 2, sack)
        c.rect(6, 2, 4, 3, tie)
        c.rect(5, 5, 6, 1, tie)
        for (x, y) in [(6, 8), (9, 9), (7, 11), (10, 7)]:
            c.set(x, y, pellet)
        write_png(base / f"{name}.png", c.px)

    c = Canvas(16, 16)
    c.rect(4, 4, 8, 10, "#9aa3ab")
    c.rect(4, 4, 8, 2, "#cfd6dc")
    c.rect(4, 13, 8, 1, "#7c858e")
    # Рыбка на этикетке
    c.rect(6, 8, 4, 2, "#5da7c7")
    c.set(10, 7, "#5da7c7"); c.set(10, 10, "#5da7c7"); c.set(11, 9, "#5da7c7")
    write_png(base / "cat_food.png", c.px)


def mod_icon(path):
    c = Canvas(128, 128, fill="#241a12")
    # Уши
    c.ellipse(36, 34, 20, 20, "#8c8880"); c.ellipse(36, 34, 11, 11, "#e3a59d")
    c.ellipse(92, 34, 20, 20, "#8c8880"); c.ellipse(92, 34, 11, 11, "#e3a59d")
    # Морда
    c.ellipse(64, 70, 44, 38, "#9a958c")
    c.ellipse(64, 88, 26, 18, "#ddd2bd")
    # Глаза
    c.ellipse(46, 62, 6, 8, "#14100c"); c.ellipse(82, 62, 6, 8, "#14100c")
    c.set(48, 59, "#ffffff"); c.set(84, 59, "#ffffff")
    # Нос
    c.ellipse(64, 84, 7, 5, "#e79a9c")
    for (x0, y0, x1, y1) in [(52, 86, 18, 80), (52, 90, 20, 94), (76, 86, 110, 80), (76, 90, 108, 94)]:
        steps = 34
        for i in range(steps + 1):
            t = i / steps
            x = int(x0 + (x1 - x0) * t); y = int(y0 + (y1 - y0) * t)
            c.set(x, y, "#e8e2d4")
    # Кусочек сыра в углу
    for y in range(98, 120):
        width = int((y - 97) * 1.2)
        for x in range(96, min(126, 96 + width)):
            c.set(x, y, "#f2c14e")
    write_png(path, c.px)


def main():
    entity_dir = ASSETS / "textures" / "entity"
    entity_texture(entity_dir / "rat.png",
                   ["#8c8880", "#7d7972", "#9a958c"], "#ddd2bd", "#b8a88e", "#e3a59d", seed=1)
    entity_texture(entity_dir / "mouse.png",
                   ["#d8bd95", "#c9a97a", "#e6d3ae"], "#fff3da", "#e6c9a8", "#f0b8ae", seed=2)
    entity_texture(entity_dir / "cat.png",
                   ["#d78a4d", "#c97a3e", "#e39a5c"], "#f2ddc4", "#b4652f", "#e8a09a", stripe="#9c5a2c", seed=3)
    den_block_texture(ASSETS / "textures" / "block" / "rat_den.png")
    item_textures()
    mod_icon(ASSETS / "icon.png")
    print("Текстуры готовы:", ASSETS)


if __name__ == "__main__":
    main()
