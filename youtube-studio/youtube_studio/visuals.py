"""Визуальная часть: палитры фонов, бесплатные ИИ-иллюстрации (Pollinations, без ключа),
подписи (перенос по ширине через Pillow), затемняющие «шторки» для читаемости текста.
"""
from __future__ import annotations

import io
import math
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from .util import ensure_dir

# Пресеты фонов: три цвета градиента + акцентный цвет текста
PALETTES: dict[str, dict[str, str]] = {
    "cosmos": {"c0": "0x05070f", "c1": "0x1b1f4b", "c2": "0x4b2a7a", "accent": "8ab4ff"},
    "ocean": {"c0": "0x031a2b", "c1": "0x0a4a6b", "c2": "0x1fa3a3", "accent": "7df9ff"},
    "forest": {"c0": "0x06180f", "c1": "0x0f4a2c", "c2": "0x3fa34d", "accent": "a8ff9e"},
    "neon": {"c0": "0x0a0414", "c1": "0x3b0a63", "c2": "0x00b8d9", "accent": "ff4fd8"},
    "sunset": {"c0": "0x1a0b12", "c1": "0x7a1f2b", "c2": "0xf08a24", "accent": "ffd166"},
    "calm": {"c0": "0x0b1220", "c1": "0x1e3a5f", "c2": "0x3d6b8e", "accent": "9fd3ff"},
    "fire": {"c0": "0x180505", "c1": "0x5c1206", "c2": "0xe85d04", "accent": "ffb703"},
    "mono": {"c0": "0x08090c", "c1": "0x2a2e39", "c2": "0x6b7280", "accent": "e5e7eb"},
}
PRESET_NAMES = list(PALETTES.keys())

IMAGE_STYLE_SUFFIX = "cinematic, dramatic lighting, ultra detailed, vibrant colors, 4k, no text, no watermark"

# Размеры сцен
SIZES = {
    "shorts": (1080, 1920),
    "long": (1920, 1080),
}


def preset_palette(name: str) -> dict[str, str]:
    return PALETTES.get(name, PALETTES["calm"])


# ---------------------------------------------------------------- локальные иллюстрации «факт-карточка»
def _rgb(value: Any) -> tuple[int, int, int]:
    raw = str(value or "0x000000").replace("0x", "")
    raw = raw.ljust(6, "0")[:6]
    return (int(raw[0:2], 16), int(raw[2:4], 16), int(raw[4:6], 16))


def _default_font(bold: bool) -> str:
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    for base in ("/usr/share/fonts/truetype/dejavu/", "/usr/share/fonts/dejavu/", "/usr/share/fonts/TTF/"):
        path = Path(base) / name
        if path.is_file():
            return str(path)
    return name


def _sphere(radius: int, base: tuple[int, int, int], alpha: int = 225) -> Any:
    """Объёмный шар с бликом (рисуем в маленьком размере и растягиваем — быстро)."""
    from PIL import Image

    n = 160
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    px = img.load()
    c = (n - 1) / 2.0
    for y in range(n):
        for x in range(n):
            dx, dy = (x - c) / c, (y - c) / c
            d2 = dx * dx + dy * dy
            if d2 > 1.0:
                continue
            light = max(0.0, 1.0 - math.hypot(dx + 0.45, dy + 0.45)) ** 1.35
            k = 0.32 + 0.68 * light
            edge = min(1.0, (1.0 - d2) * 7.0)
            col = tuple(int(min(255, ch * k + 34 * light)) for ch in base)
            px[x, y] = (col[0], col[1], col[2], int(alpha * edge))
    size = max(16, int(radius * 2))
    return img.resize((size, size), Image.BICUBIC)


def _theme_for(text: str, preset: str) -> str:
    low = (text or "").lower()
    pairs = [
        ("space", ("космос", "планет", "звезд", "галактик", "вселен", "астро", "ракет", "спутник", "лун", "марс", "солнц", "невесом", "orbit", "planet", "star")),
        ("ocean", ("океан", "море", "морск", "подвод", "глубин", "волн", "риф", "акула", "кит", "рыб", "водолаз", "коралл", "течени")),
        ("games", ("игр", "игров", "гейм", "steam", "gameplay", "геймпл", "консол", "контрол", "пиксел", "аркад", "кооп", "шутер", "рпг", "квест", "босс", "уровен", "пасхалк")),
        ("tech", ("технолог", "робот", "нейросет", "искусственн", "компьютер", "процессор", "смартфон", "гаджет", "программ", "код", "сервер", "интернет", "сеть", "спутник", "аккумулятор", "чип", "engine", "tech")),
        ("animals", ("животн", "кошк", "пес ", "собак", "птиц", "птиц", "рыб", "медвед", "волк", "тигр", "слон", "дельфин", "природ", "обитател", "видов", "насеком", "паук", "муравей", "пчел")),
        ("history", ("истори", "древн", "цивилиз", "цар", "импери", "войн", "битв", "фараон", "рим", "греци", "средневек", "рыцар", "замок", "музе", "раскопк", "археолог")),
        ("food", ("кухн", "ресторан", "доставк", "блюд", "пицц", "бургер", "суши", "кофе", "чашк", "рецепт", "вкусн", "продукт", "сладост", "шоколад", "food", "кафе", "еда", "еды", "меню", "деликатес", "завтрак", "обед ", "ужин")),
        ("movies", ("фильм", "кино", "сериал", "актер", "режиссер", "премьер", "трейлер", "сиквел", "кинокартин", "кинематограф", "сценар", "movie", "film")),
        ("books", ("книг", "чита", "роман", "автор", "издательств", "сюжет", "герой ", "библиотек", "книжн", "book")),
    ]
    for theme, words in pairs:
        if any(word in low for word in words):
            return theme
    if preset == "cosmos":
        return "space"
    if preset == "ocean":
        return "ocean"
    if preset == "neon":
        return "games"
    return "default"


def make_illustration(
    out_path: str | os.PathLike,
    *,
    seed: int = 0,
    preset: str = "calm",
    kind: str = "shorts",
    heading: str = "",
    text: str = "",
    source_label: str = "",
    fact_no: int = 0,
    font_bold: str | os.PathLike | None = None,
    font_regular: str | os.PathLike | None = None,
) -> bool:
    """Рисует локальную иллюстрацию-«факт-карточку» (Pillow, без сети): фон, тема, номер факта, источник."""
    try:
        import random

        from PIL import Image, ImageDraw, ImageFilter, ImageFont

        w, h = SIZES.get(kind, (1920, 1080))
        pal = preset_palette(preset)
        c0, c1, c2, accent = _rgb(pal["c0"]), _rgb(pal["c1"]), _rgb(pal["c2"]), _rgb(pal["accent"])
        theme = _theme_for(f"{heading} {text} {source_label}", preset)
        rng = random.Random(int(seed) * 7919 + 13)

        # ---- фон: вертикальный градиент в 3 цвета (быстро: маленькая картинка + ресайз)
        grad = Image.new("RGB", (8, 96))
        gd = ImageDraw.Draw(grad)
        for y in range(96):
            t = y / 95.0
            if t < 0.5:
                k = t / 0.5
                col = tuple(int(c0[i] + (c1[i] - c0[i]) * k) for i in range(3))
            else:
                k = (t - 0.5) / 0.5
                col = tuple(int(c1[i] + (c2[i] - c1[i]) * k) for i in range(3))
            gd.line([(0, y), (8, y)], fill=col)
        base = grad.resize((w, h), Image.BICUBIC).convert("RGBA")

        # ---- декоративный слой (тема)
        deco = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(deco)
        light = (255, 255, 255, 46)
        soft = (255, 255, 255, 28)
        acc = (accent[0], accent[1], accent[2], 70)

        def star(x: float, y: float, r: float, a: int = 70) -> None:
            d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, a))

        if theme == "space":
            for _ in range(int(90 + 60 * rng.random())):
                star(rng.uniform(0, w), rng.uniform(0, h * 0.85), rng.uniform(1.2, 3.6), rng.randint(40, 130))
            planets = []
            for _ in range(2):
                cx, cy, r = rng.uniform(w * 0.2, w * 0.8), rng.uniform(h * 0.24, h * 0.62), rng.uniform(w * 0.05, w * 0.1)
                planets.append((cx, cy, r))
            for cx, cy, r in planets:
                # кольцо позади планеты
                ring = Image.new("RGBA", (w, h), (0, 0, 0, 0))
                rd = ImageDraw.Draw(ring)
                rd.ellipse([cx - r * 1.75, cy - r * 0.42, cx + r * 1.75, cy + r * 0.42], outline=(255, 255, 255, 70), width=max(2, int(w * 0.004)))
                deco = Image.alpha_composite(deco, ring)
                d = ImageDraw.Draw(deco)
                tint = tuple(int(accent[i] * 0.55 + c1[i] * 0.45) for i in range(3))
                ball = _sphere(int(r), tint, alpha=235)
                deco.alpha_composite(ball, (int(cx - r), int(cy - r)))
                # тонкая светлая дуга-блик
                d.arc([cx - r * 0.92, cy - r * 0.92, cx + r * 0.92, cy + r * 0.92], 200, 320, fill=(255, 255, 255, 70), width=max(2, int(w * 0.003)))
                d = ImageDraw.Draw(deco)
        elif theme == "ocean":
            for layer in range(4):
                y0 = h * (0.55 + layer * 0.1)
                pts = [(x, y0 + math.sin(x / (w * 0.11) + layer * 1.3 + rng.random()) * h * 0.035) for x in range(0, w + int(w * 0.02), int(w * 0.02))]
                d.line(pts, fill=(120, 220, 255, 34 + layer * 12), width=max(3, int(w * 0.006)))
            for _ in range(14):
                r = rng.uniform(w * 0.006, w * 0.03)
                cx, cy = rng.uniform(0, w), rng.uniform(h * 0.1, h * 0.75)
                d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 70), width=max(2, int(w * 0.003)))
            fx, fy, fr = w * 0.62, h * 0.32, w * 0.07
            d.ellipse([fx - fr, fy - fr * 0.55, fx + fr, fy + fr * 0.55], fill=(255, 255, 255, 50))
            d.polygon([(fx + fr, fy), (fx + fr * 1.8, fy - fr * 0.6), (fx + fr * 1.8, fy + fr * 0.6)], fill=(255, 255, 255, 50))
        elif theme == "games":
            bw, bh = w * 0.44, h * 0.17
            bx, by = w * 0.5 - bw / 2, h * 0.16
            d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=bh * 0.45, fill=(255, 255, 255, 44), outline=(255, 255, 255, 90), width=max(3, int(w * 0.004)))
            cx, cy = bx + bw * 0.24, by + bh * 0.5
            d.rectangle([cx - bw * 0.055, cy - bh * 0.07, cx + bw * 0.055, cy + bh * 0.07], fill=(255, 255, 255, 90))
            d.rectangle([cx - bw * 0.018, cy - bh * 0.22, cx + bw * 0.018, cy + bh * 0.22], fill=(255, 255, 255, 90))
            for dx, dy in ((0.32, -0.16), (0.42, 0.0), (0.32, 0.16), (0.22, 0.0)):
                px, py = bx + bw * dx, by + bh * (0.5 + dy * 1.6)
                pr = bh * 0.085
                d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=(255, 255, 255, 80))
            for _ in range(26):  # «пиксели»
                px, py = rng.uniform(0, w), rng.uniform(h * 0.45, h * 0.9)
                sz = rng.uniform(w * 0.012, w * 0.04)
                d.rectangle([px, py, px + sz, py + sz], fill=(255, 255, 255, rng.randint(12, 34)))
            for i in range(4):  # полосы «счёта»
                y = h * (0.62 + i * 0.055)
                d.rectangle([w * 0.14, y, w * (0.34 + 0.12 * rng.random()), y + h * 0.012], fill=(255, 255, 255, 40))
        elif theme == "tech":
            for gx in range(1, 7):
                for gy in range(1, 5):
                    star(w * gx / 7, h * gy / 5, 2.4, 50)
            for _ in range(9):  # дорожки
                x0, y0 = rng.uniform(w * 0.05, w * 0.95), rng.uniform(h * 0.08, h * 0.9)
                pts = [(x0, y0)]
                for _ in range(3):
                    x0 += rng.choice([-1, 1]) * rng.uniform(w * 0.06, w * 0.16)
                    y0 += rng.choice([-1, 1]) * rng.uniform(h * 0.05, h * 0.12)
                    pts.append((x0, y0))
                d.line(pts, fill=(255, 255, 255, 46), width=max(2, int(w * 0.003)))
                for (px, py) in (pts[0], pts[-1]):
                    d.ellipse([px - w * 0.008, py - w * 0.008, px + w * 0.008, py + w * 0.008], fill=(255, 255, 255, 70))
            sx, sy, ss = w * 0.72, h * 0.2, w * 0.09
            d.rounded_rectangle([sx, sy, sx + ss, sy + ss], radius=ss * 0.12, outline=(255, 255, 255, 80), width=max(3, int(w * 0.004)))
            for k in range(4):
                d.line([sx + ss * (0.2 + k * 0.2), sy, sx + ss * (0.2 + k * 0.2), sy - ss * 0.22], fill=(255, 255, 255, 60), width=max(2, int(w * 0.003)))
        elif theme == "animals":
            for _ in range(3):  # следы-лапы
                cx, cy = rng.uniform(w * 0.15, w * 0.85), rng.uniform(h * 0.15, h * 0.7)
                s = rng.uniform(w * 0.02, w * 0.035)
                d.ellipse([cx - s, cy - s * 0.8, cx + s, cy + s * 0.9], fill=(255, 255, 255, 46))
                for ang in (-0.9, -0.35, 0.35, 0.9):
                    tx, ty = cx + math.sin(ang) * s * 1.35, cy - math.cos(ang) * s * 1.5
                    d.ellipse([tx - s * 0.32, ty - s * 0.32, tx + s * 0.32, ty + s * 0.32], fill=(255, 255, 255, 46))
            for _ in range(8):  # листья
                lx, ly = rng.uniform(w * 0.05, w * 0.95), rng.uniform(h * 0.05, h * 0.9)
                ls = rng.uniform(w * 0.02, w * 0.05)
                d.ellipse([lx, ly, lx + ls, ly + ls * 0.45], fill=(255, 255, 255, 24))
        elif theme == "history":
            col_w = w * 0.055
            for i in range(4):
                x = w * (0.16 + i * 0.12)
                d.rectangle([x, h * 0.2, x + col_w, h * 0.72], fill=(255, 255, 255, 34))
                d.rectangle([x - col_w * 0.18, h * 0.16, x + col_w * 1.18, h * 0.2], fill=(255, 255, 255, 50))
                d.rectangle([x - col_w * 0.18, h * 0.72, x + col_w * 1.18, h * 0.76], fill=(255, 255, 255, 50))
            d.polygon([(w * 0.1, h * 0.16), (w * 0.5, h * 0.06), (w * 0.9, h * 0.16)], fill=(255, 255, 255, 40))
            for _ in range(5):
                y = h * (0.8 + rng.random() * 0.05)
                d.line([(w * 0.12, y), (w * 0.88, y)], fill=(255, 255, 255, 22), width=max(2, int(w * 0.002)))
        elif theme == "food":
            cx, cy, r = w * 0.5, h * 0.42, w * 0.16
            d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 60), width=max(4, int(w * 0.008)))
            d.ellipse([cx - r * 0.55, cy - r * 0.55, cx + r * 0.55, cy + r * 0.55], fill=(255, 255, 255, 30))
            for sx in (-1, 1):  # вилка/нож
                x = cx + sx * r * 1.7
                d.rectangle([x - w * 0.006, cy - r * 0.9, x + w * 0.006, cy + r * 0.9], fill=(255, 255, 255, 40))
                for k in range(3):
                    d.rectangle([x - w * 0.012 + k * w * 0.012, cy - r * 1.25, x - w * 0.008 + k * w * 0.012, cy - r * 0.85], fill=(255, 255, 255, 40))
            for _ in range(4):  # пар
                x = cx + rng.uniform(-r * 0.5, r * 0.5)
                d.arc([x - w * 0.02, cy - r * 1.9, x + w * 0.02, cy - r * 1.2], 200, 340, fill=(255, 255, 255, 40), width=max(2, int(w * 0.003)))
        elif theme == "movies":
            sy, sh = h * 0.14, h * 0.1
            d.rectangle([w * 0.08, sy, w * 0.92, sy + sh], fill=(255, 255, 255, 26))
            for i in range(7):  # кадры плёнки
                x0 = w * (0.1 + i * 0.118)
                d.rectangle([x0, sy + sh * 0.2, x0 + w * 0.09, sy + sh * 0.8], fill=(255, 255, 255, 44))
                for k in range(4):
                    hx = x0 + k * w * 0.025
                    d.rectangle([hx, sy + sh * 0.02, hx + w * 0.014, sy + sh * 0.1], fill=(255, 255, 255, 60))
            cx, cy, r = w * 0.5, h * 0.55, w * 0.1
            d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, 70), width=max(4, int(w * 0.007)))
            d.polygon([(cx - r * 0.3, cy - r * 0.45), (cx + r * 0.55, cy), (cx - r * 0.3, cy + r * 0.45)], fill=(255, 255, 255, 70))
        elif theme == "books":
            cx, cy, bw, bh = w * 0.5, h * 0.45, w * 0.34, h * 0.26
            d.polygon([(cx, cy - bh * 0.2), (cx - bw, cy - bh), (cx - bw, cy + bh), (cx, cy + bh * 0.8)], fill=(255, 255, 255, 40))
            d.polygon([(cx, cy - bh * 0.2), (cx + bw, cy - bh), (cx + bw, cy + bh), (cx, cy + bh * 0.8)], fill=(255, 255, 255, 56))
            for i in range(6):
                y = cy - bh * 0.6 + i * bh * 0.26
                d.line([(cx - bw * 0.9, y), (cx - w * 0.02, y)], fill=(0, 0, 0, 40), width=max(2, int(w * 0.003)))
                d.line([(cx + w * 0.02, y), (cx + bw * 0.9, y)], fill=(0, 0, 0, 40), width=max(2, int(w * 0.003)))
        else:
            for _ in range(5):  # абстрактные окружности
                cx, cy, r = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(w * 0.08, w * 0.28)
                d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=(255, 255, 255, rng.randint(18, 46)), width=max(3, int(w * 0.004)))
            for _ in range(6):  # диагонали
                x = rng.uniform(0, w)
                d.line([(x, h), (x + w * 0.25, 0)], fill=(255, 255, 255, 16), width=max(2, int(w * 0.003)))
            for gx in range(0, 12):
                for gy in range(0, 8):
                    star(w * gx / 11, h * gy / 7, 2.2, 40)

        base = Image.alpha_composite(base, deco)

        # ---- затемнение снизу под субтитры и лёгкая виньетка
        shade = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shade)
        for i in range(60):
            y = int(h * (0.6 + 0.4 * i / 60))
            sd.rectangle([0, y, w, h], fill=(0, 0, 0, int(2 + 5 * i / 60)))
        base = Image.alpha_composite(base, shade)

        # ---- рамка «фото-карточки»
        frame = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        fd = ImageDraw.Draw(frame)
        m = int(w * 0.022)
        fd.rounded_rectangle([m, m, w - m, h - m], radius=int(w * 0.02), outline=(255, 255, 255, 40), width=max(3, int(w * 0.004)))
        base = Image.alpha_composite(base, frame)

        # ---- плашка «ФАКТ N» + источник
        bold_font = ImageFont.truetype(str(font_bold or _default_font(True)), int(h * 0.052))
        reg_font = ImageFont.truetype(str(font_regular or _default_font(False)), int(h * 0.03))
        badge_text = f"ФАКТ {int(fact_no)}" if fact_no else (heading or "ФАКТ")[:28].upper()
        bd = ImageDraw.Draw(base)
        tb = bd.textbbox((0, 0), badge_text, font=bold_font)
        bw_, bh_ = tb[2] - tb[0], tb[3] - tb[1]
        pad_x, pad_y = int(w * 0.022), int(h * 0.014)
        bx, by = int(w * 0.045), int(h * 0.045)
        bd.rounded_rectangle([bx, by, bx + bw_ + pad_x * 2, by + bh_ + pad_y * 2], radius=int(h * 0.012), fill=(accent[0], accent[1], accent[2], 235))
        bd.text((bx + pad_x - tb[0], by + pad_y - tb[1]), badge_text, font=bold_font, fill=(255, 255, 255, 255))
        if source_label:
            label = f"Источник: {source_label}"
            tb2 = bd.textbbox((0, 0), label, font=reg_font)
            lw, lh = tb2[2] - tb2[0], tb2[3] - tb2[1]
            lx, ly = int(w * 0.045), int(h * 0.885)
            bd.rounded_rectangle([lx, ly, lx + lw + pad_x * 2, ly + lh + pad_y * 2], radius=int(h * 0.012), fill=(0, 0, 0, 150))
            bd.text((lx + pad_x - tb2[0], ly + pad_y - tb2[1]), label, font=reg_font, fill=(255, 255, 255, 225))

        out = Path(out_path)
        ensure_dir(out.parent)
        tmp = out.with_suffix(out.suffix + ".tmp")
        base.convert("RGB").save(tmp, "JPEG", quality=88)
        os.replace(tmp, out)
        return out.is_file() and out.stat().st_size > 2000
    except Exception:  # noqa: BLE001 — картинка не критична, останется градиент
        return False


# ---------------------------------------------------------------- локальные кадры (скриншоты Steam)
def local_image(src: str | os.PathLike, out_path: str | os.PathLike, width: int, height: int, quality: int = 88) -> bool:
    """Готовит кадр из локальной картинки под размер видео: cover-crop + JPEG (Pillow)."""
    try:
        from PIL import Image, ImageOps

        out = Path(out_path)
        ensure_dir(out.parent)
        with Image.open(src) as im:
            fitted = ImageOps.fit(im.convert("RGB"), (int(width), int(height)), method=Image.LANCZOS)
            tmp = out.with_suffix(out.suffix + ".tmp")
            fitted.save(tmp, "JPEG", quality=int(quality))
            os.replace(tmp, out)
        return out.is_file() and out.stat().st_size > 2000
    except Exception:  # noqa: BLE001
        return False


# ---------------------------------------------------------------- картинки
class ImageFetcher:
    """Бесплатные ИИ-иллюстрации Pollinations (без ключа и регистрации)."""

    def __init__(self, cache_dir: str | os.PathLike, timeout: float = 60.0):
        self.cache_dir = ensure_dir(cache_dir)
        self.timeout = timeout
        self.enabled = False
        self.detail = ""
        self._failures = 0
        self._max_failures = 4
        self._checked = False

    def detect(self) -> dict[str, Any]:
        """Проверяет доступность сервиса маленькой картинкой (один раз)."""
        import hashlib

        probe_prompt = "abstract gradient"
        url = self._url(probe_prompt, 64, 64, seed=1)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "youtube-studio/1.0"})
            with urllib.request.urlopen(req, timeout=min(20, self.timeout)) as resp:
                blob = resp.read(200_000)
            if blob[:3] == b"\xff\xd8\xff" or blob[:8] == b"\x89PNG\r\n\x1a\n" or blob[:4] == b"RIFF":
                self.enabled = True
                self.detail = "ИИ-иллюстрации Pollinations (бесплатно, без ключа)"
            else:
                self.detail = "Pollinations ответил не картинкой — вместо ИИ рисуются локальные факт-карточки"
        except Exception as exc:  # noqa: BLE001
            self.detail = f"ИИ-иллюстрации недоступны ({exc.__class__.__name__}) — рисуются локальные факт-карточки"
        self._failures = 0
        self._checked = True
        return self.info()

    def info(self) -> dict[str, Any]:
        return {"ready": self.enabled, "detail": self.detail or "не проверялось"}

    def _url(self, prompt: str, width: int, height: int, seed: int) -> str:
        full = f"{prompt}, {IMAGE_STYLE_SUFFIX}" if IMAGE_STYLE_SUFFIX.lower() not in prompt.lower() else prompt
        return (
            "https://image.pollinations.ai/prompt/"
            + urllib.parse.quote_plus(full)
            + f"?width={width}&height={height}&seed={seed}&nologo=true&model=flux"
        )

    def get(self, prompt: str, out_path: str | os.PathLike, width: int, height: int, seed: int = 0) -> bool:
        """Скачивает картинку в out_path. Возвращает False при неудаче (вызывающий код рисует процедурный фон)."""
        if not self.enabled or self._failures >= self._max_failures:
            return False
        out = Path(out_path)
        if out.is_file() and out.stat().st_size > 2000:
            return True
        url = self._url(prompt, width, height, seed)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "youtube-studio/1.0"})
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                blob = resp.read(30 * 1024 * 1024)
            head = blob[:12]
            if not (head[:3] == b"\xff\xd8\xff" or head[:8] == b"\x89PNG\r\n\x1a\n" or head[:4] == b"RIFF" or head[:4] == b"\x89PNG"):
                raise ValueError("ответ не картинка")
            ensure_dir(out.parent)
            tmp = out.with_suffix(out.suffix + ".tmp")
            tmp.write_bytes(blob)
            os.replace(tmp, out)
            return True
        except Exception:  # noqa: BLE001
            self._failures += 1
            if self._failures >= self._max_failures:
                self.enabled = False
                self.detail = "ИИ-иллюстрации перестали отвечать — используются процедурные фоны"
            return False


# ---------------------------------------------------------------- шторка для текста
def make_scrim(width: int, height: int, out_png: str | os.PathLike) -> Path:
    """PNG с затемнением снизу (для подписей) и сверху (для заголовка)."""
    from PIL import Image

    out = Path(out_png)
    ensure_dir(out.parent)
    # Строим колонку 1xH и растягиваем на всю ширину — быстро и без numpy.
    column = Image.new("RGBA", (1, height), (0, 0, 0, 0))
    col_px = column.load()
    bottom_start = int(height * 0.42)
    top_end = int(height * 0.20)
    for y in range(height):
        a = 0
        if y >= bottom_start:
            t = (y - bottom_start) / max(1, height - bottom_start)
            a = int(185 * (t ** 1.2))
        elif y < top_end:
            t = 1.0 - y / max(1, top_end)
            a = int(130 * (t ** 1.4))
        col_px[0, y] = (0, 0, 0, a)
    img = column.resize((width, height), Image.Resampling.NEAREST)
    img.save(out, "PNG")
    return out


# ---------------------------------------------------------------- подписи
def _font(font_path: str, size: int):
    from PIL import ImageFont

    return ImageFont.truetype(font_path, size)


def wrap_text(text: str, font_path: str, max_width_px: int, max_lines: int = 3, start_size: int = 56, min_size: int = 26) -> tuple[list[str], int]:
    """Переносит текст по словам так, чтобы он влез в max_lines строк.

    Возвращает (строки, размер_шрифта).
    """
    from PIL import Image, ImageDraw

    words = (text or "").split()
    if not words:
        return [], start_size
    draw = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    size = start_size
    while size >= min_size:
        font = _font(font_path, size)
        lines: list[str] = []
        cur = ""
        for w in words:
            trial = f"{cur} {w}".strip()
            try:
                width = draw.textlength(trial, font=font)
            except Exception:
                width = len(trial) * size * 0.55
            if width <= max_width_px or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = w
                if len(lines) == max_lines:
                    break
        if cur and len(lines) < max_lines:
            lines.append(cur)
        if len(lines) <= max_lines and all(
            (draw.textlength(ln, font=font) <= max_width_px * 1.02) for ln in lines
        ):
            # Проверяем, что все слова поместились
            joined = " ".join(lines)
            if len(joined) >= len(" ".join(words)) - 2:
                return lines, size
        size -= 2
    # Аварийный вариант: режем по словам до max_lines
    font = _font(font_path, min_size)
    lines = []
    cur = ""
    for w in words:
        trial = f"{cur} {w}".strip()
        if draw.textlength(trial, font=font) <= max_width_px:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
            if len(lines) == max_lines - 1:
                break
    if cur:
        if len(lines) == max_lines - 1:
            last = cur
            while draw.textlength(last + "…", font=font) > max_width_px and len(last) > 4:
                last = last[:-1]
            lines.append(last.rstrip() + "…")
        else:
            lines.append(cur)
    return lines[:max_lines], min_size


def split_caption_chunks(text: str, max_chars: int = 110) -> list[str]:
    """Делит текст сцены на куски для субтитров (по границам предложений)."""
    text = " ".join((text or "").split())
    if not text:
        return []
    sentences: list[str] = []
    buf = ""
    for ch in text:
        buf += ch
        if ch in ".!?…" and (len(buf) >= 20):
            sentences.append(buf.strip())
            buf = ""
        elif len(buf) >= max_chars and ch in ",;:—-":
            sentences.append(buf.strip())
            buf = ""
    if buf.strip():
        sentences.append(buf.strip())
    # Склеиваем короткие предложения в куски <= max_chars
    chunks: list[str] = []
    cur = ""
    for s in sentences:
        if not cur:
            cur = s
        elif len(cur) + 1 + len(s) <= max_chars:
            cur += " " + s
        else:
            chunks.append(cur)
            cur = s
    if cur:
        chunks.append(cur)
    # Слишком длинные куски режем по словам
    out: list[str] = []
    for c in chunks:
        if len(c) <= max_chars * 1.6:
            out.append(c)
            continue
        words = c.split()
        part = ""
        for w in words:
            if len(part) + len(w) + 1 > max_chars and part:
                out.append(part.strip())
                part = w
            else:
                part = f"{part} {w}".strip()
        if part.strip():
            out.append(part.strip())
    return out


def write_caption_file(path: str | os.PathLike, lines: list[str]) -> Path:
    out = Path(path)
    ensure_dir(out.parent)
    out.write_text("\n".join(lines), encoding="utf-8")
    return out


def probe_image_kind(blob: bytes) -> str:
    if blob[:3] == b"\xff\xd8\xff":
        return "jpeg"
    if blob[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if blob[:4] == b"RIFF":
        return "webp"
    return "unknown"