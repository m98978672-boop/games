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
import shutil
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


def make_map_icon():
    pixels = blank()
    for y in range(2, 14):
        for x in range(2, 14):
            color = (88, 63, 36, 255) if x in (2, 13) or y in (2, 13) else (225, 207, 154, 255)
            if 4 <= x <= 11 and 4 <= y <= 11:
                color = (87, 145, 91, 255) if x < 8 + (y // 4) % 2 else (87, 142, 166, 255)
            if (x, y) in ((7, 6), (8, 6), (7, 7), (8, 7)):
                color = (185, 50, 42, 255)
            pixels[y][x] = color
    return pixels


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
GRASS_SHADES = ["#6d8c48", "#648342", "#799651", "#597b3b"]
GRASS_DEEP = ["#526f38", "#496532"]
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


def make_water():
    rng = random.Random(6001)
    return [[rgba(rng.choice(["#347e9f", "#3889a7", "#4291aa", "#4e9bb0"])) for _ in range(SIZE)] for _ in range(SIZE)]


def make_bucket(full=False):
    px = blank()
    edge, metal, light = rgba("#39424b"), rgba("#9aa5aa"), rgba("#d1d9d9")
    blue = rgba("#3990b7")
    for x in range(5, 11): px[2][x] = edge
    for y in range(3, 7): px[y][4] = edge; px[y][11] = edge
    for x in range(3, 13): px[6][x] = edge
    for y in range(7, 14):
        for x in range(4, 12): px[y][x] = edge if x in (4,11) or y == 13 else light if x == 5 else metal
    if full:
        for y in range(7, 10):
            for x in range(5, 11): px[y][x] = blue
        for x in (6, 9): px[7][x] = rgba("#8ed5e1")
    return px


def make_ice():
    rng = random.Random(6003)
    return [[rgba(rng.choice(["#a4d2df", "#b9e0e9", "#92c6d7", "#cce9ee", "#9acbd9"])) for _ in range(SIZE)] for _ in range(SIZE)]


def make_snow():
    rng = random.Random(6004)
    return [[rgba(rng.choice(["#edf6f8", "#e4f0f4", "#f7fbfc", "#dcebf1"])) for _ in range(SIZE)] for _ in range(SIZE)]


def make_wet_soil():
    rng = random.Random(6002)
    return [[rgba(rng.choice(["#45392e", "#514235", "#5c4b3a", "#39362f", "#596052"])) for _ in range(SIZE)] for _ in range(SIZE)]


def make_dirt_block(variant):
    rng = random.Random(4000 + variant * 131)
    return [[dirt_pixel(rng, x, y, variant) for x in range(SIZE)] for y in range(SIZE)]


def make_grass_block(variant):
    """Uneven grassy turf with a dark root fringe and the original soil below."""
    rng = random.Random(2000 + variant * 131)
    depths = GRASS_DEPTHS[variant][:]
    # Neighbouring variants share the same fringe height at each join.
    depths[0] = depths[-1] = 4
    px = [[dirt_pixel(rng, x, y, variant) for x in range(SIZE)] for y in range(SIZE)]
    for x, depth in enumerate(depths):
        for y in range(depth):
            # A shallow tufted edge rather than thick flat stripes.
            color = rng.choice(GRASS_DEEP) if y == depth - 1 else GRASS_SHADES[(x // 3 + y // 2 + variant) % len(GRASS_SHADES)]
            if y < depth - 1 and rng.random() < .07:
                color = "#8ca55e"
            px[y][x] = rgba(color)
        if depth < SIZE and rng.random() < .22:
            px[depth][x] = rgba(rng.choice(GRASS_DEEP))
    return px


def make_grass_top(variant):
    """16px turf with small overlapping irregular blades instead of flat noise."""
    rng = random.Random(3000 + variant * 131)
    px = [[rgba(GRASS_SHADES[(x // 4 + y // 3 + variant) % 4]) for x in range(SIZE)] for y in range(SIZE)]
    for _ in range(95):
        x, y = rng.randrange(SIZE), rng.randrange(SIZE)
        shade = rng.choice(GRASS_SHADES + GRASS_DEEP + ["#8ca55e"])
        px[y][x] = rgba(shade)
        if y > 0 and rng.random() < .45:
            px[y-1][x] = rgba(shade)
    # All variants share a matching periodic edge, so adjacent blocks and
    # rotations meet without the hard contrasting tile boundaries.
    edge = [GRASS_SHADES[i] for i in (0, 1, 0, 2, 0, 3, 0, 1, 1, 0, 3, 0, 2, 0, 1, 0)]
    for i, color in enumerate(edge):
        px[0][i] = px[15][i] = px[i][0] = px[i][15] = rgba(color)
    return px


def make_wolf_texture(face=False):
    """Original 16x16 grey wolf texture for the simple block model."""
    rng = random.Random(771 if face else 772)
    palette = ["#aaa9a1", "#b6b5ac", "#989991", "#c1c0b7"]
    px = [[rgba(palette[rng.randrange(len(palette))]) for x in range(16)] for y in range(16)]
    if face:
        for y in (6,7):
            for x in (4,5,10,11): px[y][x] = rgba("#242722")
        for y in range(9,14):
            for x in range(4,12): px[y][x] = rgba("#d1cec1")
        for x in (7,8): px[10][x] = rgba("#292b28")
    return px


def make_sand(variant):
    """Fine low-contrast grains, three deterministic 16x16 patterns."""
    rng = random.Random(4100 + variant * 197)
    palette = ["#d8c99e", "#d5c69b", "#ddcfa8", "#d1c197", "#e2d5af"]
    px = [[rgba(palette[0]) for _ in range(SIZE)] for _ in range(SIZE)]
    for y in range(SIZE):
        for x in range(SIZE):
            chance = rng.random()
            if chance < .32: px[y][x] = rgba(palette[1])
            elif chance < .51: px[y][x] = rgba(palette[2])
            elif chance < .57: px[y][x] = rgba(palette[3])
            elif chance < .62: px[y][x] = rgba(palette[4])
    return px


def make_biome_grass(variant, zone, side=False):
    # Recolour only grass pixels; the soil of the side texture is unchanged.
    original = GRASS_SHADES + GRASS_DEEP + ["#8ca55e"]
    palettes = {
        "cold": ["#d9e9e9", "#d0e0e2", "#e6f2ef", "#c6d9dd", "#adc7ce", "#9db8c2", "#f2f8f4"],
        "warm": ["#9b9a4a", "#8a8e42", "#b0a95a", "#7e863d", "#747a35", "#686e32", "#c0b769"],
    }
    source = make_grass_block(variant) if side else make_grass_top(variant)
    replacement = {rgba(a): rgba(b) for a, b in zip(original, palettes[zone])}
    return [[replacement.get(p, p) for p in row] for row in source]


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


# Selected by the player from generated artwork, adapted to the 16×16 block grid.
SELECTED_OAK_BARK_ROWS = [
    '0123445640766843',
    '115424541671696A',
    '12A6202412426966',
    '121615A532424344',
    '97A6741242492670',
    '80A6749262456410',
    '86A1842662444426',
    '2209842672466226',
    '2217778678444626',
    '8714268658694656',
    '2631268702694656',
    '6669262642482656',
    '6269262568625626',
    '6469272287526626',
    '4927812666728526',
    '2263718266466522',
]
SELECTED_OAK_BARK_PALETTE = {'0': rgba('#80654b'), '1': rgba('#654f39'), '2': rgba('#1d140d'), '3': rgba('#3a2e24'), '4': rgba('#735a44'), '5': rgba('#4b3929'), '6': rgba('#7c6149'), '7': rgba('#594533'), '8': rgba('#21170e'), '9': rgba('#352619'), 'A': rgba('#44301e')}

SELECTED_OAK_LEAVES_ROWS = [
    '0012324555560500',
    '010789955A55AA50',
    '014739918B5A5555',
    '377A5A70B8555AA5',
    '3C77555BBB75AAA5',
    '74735777C745DA55',
    '1A55547BC35AAA55',
    '199555B7E7002295',
    '37C555BB111245AA',
    'B3755550B0DE9877',
    'E445551110544477',
    '005555B019A9479C',
    '30AA5A91A9A4A777',
    '3BAAAAAD499557B7',
    'AFA00FG992955479',
    '4GG0GBG99425556A',
]
SELECTED_OAK_LEAVES_PALETTE = {'0': rgba('#91b545'), '1': rgba('#88af3c'), '2': rgba('#4b7a44'), '3': rgba('#669644'), '4': rgba('#588a3a'), '5': rgba('#2f4f36'), '6': rgba('#2e5310'), '7': rgba('#679a3c'), '8': rgba('#78a741'), '9': rgba('#497739'), 'A': rgba('#3a6338'), 'B': rgba('#74a43c'), 'C': rgba('#568a46'), 'D': rgba('#3a5b44'), 'E': rgba('#a2b437'), 'F': rgba('#a0c464'), 'G': rgba('#a3bd4a')}

SELECTED_BIRCH_BARK_ROWS = [
    '0111000111222110',
    '1110000000100101',
    '2233311130111111',
    '1111100200111100',
    '1101245632443330',
    '0020577740001111',
    '1065004475822001',
    '0222122000142111',
    '0200020111222011',
    '1102200022111111',
    '1111021111122211',
    '0111112111045775',
    '7011005200024557',
    '0002057775000002',
    '1111022052100201',
    '0332200202011111',
]
SELECTED_BIRCH_BARK_PALETTE = {'0': rgba('#efe5d0'), '1': rgba('#f9f3e5'), '2': rgba('#e8ddc8'), '3': rgba('#d2d0cd'), '4': rgba('#c5c2bc'), '5': rgba('#4a4037'), '6': rgba('#4a3e36'), '7': rgba('#262729'), '8': rgba('#655b54')}

SELECTED_BIRCH_LEAVES_ROWS = [
    '0011211344421125',
    '0154637300011124',
    '1111343340447245',
    '7776444345241402',
    '4334554441124451',
    '0300561411515441',
    '5004111114404114',
    '1054617000441211',
    '1100063044141111',
    '6644000041110777',
    '1322200011160364',
    '0021140244360000',
    '4011442150070005',
    '6124422111000055',
    '1144040165004011',
    '3642104460021412',
]
SELECTED_BIRCH_LEAVES_PALETTE = {'0': rgba('#21580f'), '1': rgba('#4d8d13'), '2': rgba('#3e8112'), '3': rgba('#6caa13'), '4': rgba('#1c570a'), '5': rgba('#30700e'), '6': rgba('#5da011'), '7': rgba('#629e14')}

SELECTED_PINE_BARK_ROWS = [
    '0012341544026401',
    '0053371134816008',
    '0580661174113008',
    '4154355600519A41',
    '21041513A2816600',
    '1144110002881BC0',
    '12441150441810A4',
    '4410185600581040',
    '06107A17BA08144A',
    '4406738343451B45',
    '060138116BA11BA5',
    '0A51385144054B41',
    '0881331816014B01',
    '0081143884A14802',
    '7440163516714462',
    '1670735513451080',
]
SELECTED_PINE_BARK_PALETTE = {'0': rgba('#78472e'), '1': rgba('#362215'), '2': rgba('#2b170a'), '3': rgba('#a76847'), '4': rgba('#895235'), '5': rgba('#482b1b'), '6': rgba('#9c5e40'), '7': rgba('#9d6342'), '8': rgba('#573421'), '9': rgba('#a0623f'), 'A': rgba('#663b25'), 'B': rgba('#9f613f'), 'C': rgba('#62351b')}

SELECTED_PINE_LEAVES_ROWS = [
    '0121111034546788',
    '9A34B04634C744B6',
    'DD1079614E45DDAD',
    'FBCCE5156G457ED4',
    '14599D47EBE56641',
    '41GD616478E1A661',
    'FE1B444E487DDD4A',
    'D14B57E47DE40B4F',
    '4641E7364DDD1E43',
    '0C6BH34BDIBE0166',
    'E51A1JJ9D6845645',
    'BGA1DDADEB6DG659',
    '8BG4BDK4A95JDG57',
    '8ED1D9E1GC51DC67',
    '3D6LFFBE4615GB4B',
    '7HH4DEE1BG54CEB0',
]
SELECTED_PINE_LEAVES_PALETTE = {'0': rgba('#457847'), '1': rgba('#172c18'), '2': rgba('#2c3f20'), '3': rgba('#645a30'), '4': rgba('#274f2c'), '5': rgba('#65a769'), '6': rgba('#1d3b21'), '7': rgba('#3c7646'), '8': rgba('#706634'), '9': rgba('#5ea062'), 'A': rgba('#5b9e61'), 'B': rgba('#346939'), 'C': rgba('#5aa15e'), 'D': rgba('#0e1b0e'), 'E': rgba('#4f9054'), 'F': rgba('#2a351a'), 'G': rgba('#1f4320'), 'H': rgba('#4d4b24'), 'I': rgba('#5e632c'), 'J': rgba('#639c6a'), 'K': rgba('#413f21'), 'L': rgba('#676640')}

SELECTED_SPRUCE_BARK_ROWS = [
    '0012322114323041',
    '2014300414230241',
    '0010320411433041',
    '0013322411433041',
    '0013220041430041',
    '0423220021432414',
    '0143020021430414',
    '0143220021430114',
    '0120300041432214',
    '0144300011332214',
    '0412330211300211',
    '0014230411020211',
    '0011230214330211',
    '0241432111430211',
    '0201132124132241',
    '0201134124132221',
]
SELECTED_SPRUCE_BARK_PALETTE = {'0': rgba('#392721'), '1': rgba('#19100d'), '2': rgba('#33231c'), '3': rgba('#49372e'), '4': rgba('#271b16')}

SELECTED_SPRUCE_LEAVES_ROWS = [
    '0000011112000334',
    '5225511125200554',
    '2525511152200224',
    '2222155505500222',
    '5222255500200222',
    '1000005500212222',
    '0000304400111122',
    '0003004400211222',
    '2550043300555222',
    '5550543300555222',
    '5004400311500002',
    '5445502521000000',
    '5440505512000000',
    '0110501111200440',
    '0110002121500443',
    '0111101112500004',
]
SELECTED_SPRUCE_LEAVES_PALETTE = {'0': rgba('#194629'), '1': rgba('#0b1e13'), '2': rgba('#0e2718'), '3': rgba('#22543a'), '4': rgba('#2e6752'), '5': rgba('#143921')}

def make_log():
    """Дубовая кора: пиксельные ломаные вертикальные борозды."""
    return from_map(SELECTED_OAK_BARK_ROWS, SELECTED_OAK_BARK_PALETTE)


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
    if kind == "birch":
        return from_map(SELECTED_BIRCH_BARK_ROWS, SELECTED_BIRCH_BARK_PALETTE)
    if kind == "pine":
        return from_map(SELECTED_PINE_BARK_ROWS, SELECTED_PINE_BARK_PALETTE)
    if kind == "spruce":
        return from_map(SELECTED_SPRUCE_BARK_ROWS, SELECTED_SPRUCE_BARK_PALETTE)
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
    if kind == "oak":
        return from_map(SELECTED_OAK_LEAVES_ROWS, SELECTED_OAK_LEAVES_PALETTE)
    if kind == "birch":
        return from_map(SELECTED_BIRCH_LEAVES_ROWS, SELECTED_BIRCH_LEAVES_PALETTE)
    if kind == "pine":
        return from_map(SELECTED_PINE_LEAVES_ROWS, SELECTED_PINE_LEAVES_PALETTE)
    if kind == "spruce":
        return from_map(SELECTED_SPRUCE_LEAVES_ROWS, SELECTED_SPRUCE_LEAVES_PALETTE)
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
TUFT_SHADES = {"dark": "#496532", "mid": "#6d8c48", "tip": "#91a968"}
# Травинки строго ВЕРТИКАЛЬНЫЕ и зеркально симметричные (пары x и 15-x одной высоты):
# без наклонов и без утолщения только в одну сторону — иначе пучок «смотрит» влево/вправо.
TUFT_BLADES = {
    # вариант: [(центр x, высота в пикселях), ...] — пары (x, 15-x) одинаковой высоты
    1: [(2, 8), (13, 8), (4, 12), (11, 12), (6, 10), (9, 10), (7, 13), (8, 13)],
    2: [(3, 10), (12, 10), (5, 13), (10, 13), (7, 9), (8, 9)],
    3: [(2, 12), (13, 12), (5, 9), (10, 9), (6, 14), (9, 14), (7, 7), (8, 7)],
}


def make_tuft(variant):
    """Thin upright mirrored blades with transparent gaps and varied heights."""
    px = blank()
    for root, height in TUFT_BLADES[variant]:
        for i in range(height):
            y = 15 - i
            color = TUFT_SHADES['tip'] if i >= height-2 else TUFT_SHADES['dark'] if i < 2 else TUFT_SHADES['mid']
            px[y][root] = rgba(color)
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
    "oak": {"dark": "#2f6b2f", "mid": "#3f8f3a", "light": "#57a84b", "hi": "#8ca55e",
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


def make_sapling(kind):
    """Отдельный маленький саженец, а не нижняя часть взрослого дерева."""
    colors = {
        "oak": ("#507b34", "#6f9a48", "#8bb65e", "#725137"),
        "birch": ("#6f994a", "#93b965", "#bad48b", "#d4cdb8"),
        "pine": ("#315d48", "#47805d", "#6c9b73", "#70503c"),
        "spruce": ("#2f5838", "#407747", "#62945b", "#604532"),
    }
    dark, leaf, light, trunk = map(rgba, colors[kind])
    px = blank()
    for y in range(7, 16):
        px[y][7] = trunk; px[y][8] = trunk
    for y in range(3, 11):
        radius = (1 if y < 5 else 2 if y < 8 else 3) if kind in ("pine", "spruce") else (2 if y < 5 or y > 8 else 3)
        for x in range(8 - radius, 8 + radius):
            px[y][x] = dark if x in (8-radius, 7+radius) or y == 10 else light if (x + 2*y) % 7 == 0 else leaf
    return px


def tree_texture_variant(pixels, variant, foliage=False):
    """Сдвиг и отражение выбранного рисунка без изменения размера или палитры."""
    if variant == 1:
        return [row[:] for row in pixels]
    # У коры вертикальная ориентация сохраняется; листву можно отражать по обеим осям.
    return [[pixels[((15 - y if foliage and variant == 3 else y) + (3 if variant == 2 else 7)) % 16]
                   [((15 - x if variant == 3 else x) + (5 if variant == 2 else 9)) % 16]
             for x in range(16)] for y in range(16)]


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    tiles = {}
    for v in (1, 2, 3):
        tiles[f"grass-block-{v}"] = make_grass_block(v)
        tiles[f"grass-top-{v}"] = make_grass_top(v)
        for zone in ("cold", "warm"):
            tiles[f"{zone}-grass-top-{v}"] = make_biome_grass(v, zone)
            tiles[f"{zone}-grass-block-{v}"] = make_biome_grass(v, zone, True)
        tiles[f"dirt-block-{v}"] = make_dirt_block(v)
        tiles[f"stone-block-{v}"] = make_stone_block(v)
        tiles[f"tuft-{v}"] = make_tuft(v)
        tiles[f"flower-{v}"] = make_flower(v)
        tiles[f"spruce-{v}-top"] = spruce_layer(v, SPRUCE_TOP_W, 0)
        tiles[f"spruce-{v}-mid"] = spruce_layer(v, SPRUCE_MID_W, 1)
        tiles[f"spruce-{v}-bottom"] = spruce_layer(v, SPRUCE_BOTTOM_W, 2)
    for kind in ("oak", "birch", "pine", "spruce"):
        tiles[f"{kind}-sapling"] = make_sapling(kind)
    tiles["bucket"] = make_bucket()
    tiles["water-bucket"] = make_bucket(True)
    tiles["ice"] = make_ice()
    tiles["snow"] = make_snow()
    tiles["water"] = make_water()
    tiles["wet-soil"] = make_wet_soil()
    tiles["log"] = make_log()
    for kind in ("birch", "pine", "spruce"):
        tiles[f"{kind}-log"] = make_tree_bark(kind)
        tiles[f"{kind}-log-top"] = make_tree_end(kind)
    for kind in ("oak", "birch", "pine", "spruce"):
        tiles[f"{kind}-leaves"] = make_tree_leaves(kind)
    for name in ("log", "birch-log", "pine-log", "spruce-log", "oak-leaves", "birch-leaves", "pine-leaves", "spruce-leaves"):
        for variant in (2, 3):
            tiles[f"{name}-{variant}"] = tree_texture_variant(tiles[name], variant, foliage=name.endswith("-leaves"))
    for v in (1, 2, 3):
        tiles[f"coal-block-{v}"] = make_coal(v)
        tiles[f"iron-block-{v}"] = make_iron(v)
    tiles["chest"] = make_chest()
    tiles["sword-wood"] = make_sword("#c9c2b0", "#8a5a2b", "#6d4a2a")
    tiles["sword-iron"] = make_sword("#d8dde2", "#8d8d8d", "#5f5f5f")
    tiles["sword-stone"] = make_sword("#999993", "#696963", "#6d4a2a")
    tiles["log-top"] = make_log_top()
    tiles["planks"] = make_planks()
    tiles["stonebrick"] = make_stonebrick()
    tiles["workbench"] = make_workbench()
    tiles["mob-wolf-face"] = make_wolf_texture(True)
    tiles["mob-wolf-side"] = make_wolf_texture()
    tiles["sand"] = make_sand(1)
    for v in (2, 3): tiles[f"sand-{v}"] = make_sand(v)
    tiles["clay"] = make_surface_block("#a1a9b3", ["#8e99a5", "#bbc0c5", "#7f8d9a"], 402)
    tiles["map"] = make_map_icon()
    tiles["stick"] = make_stick()
    tiles["wood-pick"] = make_pickaxe("#9a6b3f", "#6d4c2f")
    tiles["stone-pick"] = make_pickaxe("#8d8d8d", "#5f5f5f")
    tiles["iron-pick"] = make_pickaxe("#d8dde2", "#8d8d8d")
    tiles["oak-trunk"] = make_oak_trunk()
    for material, colors in (("wood", ("#9a6b3f", "#6d4c2f")), ("stone", ("#8d8d8d", "#5f5f5f")), ("iron", ("#d8dde2", "#8d8d8d"))):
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
    # Unmodified Bedrock texture files are copied after generated assets.
    # Their greyscale leaves are tinted at runtime, as in Minecraft.
    original_textures = {
        "log": "log_oak", "log-top": "log_oak_top", "oak-leaves": "leaves_oak_opaque",
        "birch-log": "log_birch", "birch-log-top": "log_birch_top", "birch-leaves": "leaves_birch_opaque",
        "spruce-log": "log_spruce", "spruce-log-top": "log_spruce_top", "spruce-leaves": "leaves_spruce_opaque",
        "pine-log": "log_spruce", "pine-log-top": "log_spruce_top", "pine-leaves": "leaves_spruce_opaque",
    }
    for target, source in original_textures.items():
        shutil.copyfile(HERE / "minecraft-textures" / f"{source}.png", ASSETS / f"{target}.png")
    write_png(HERE / "cover.png", make_cover(tiles))
    print("cover.png  512x288")


if __name__ == "__main__":
    main()
