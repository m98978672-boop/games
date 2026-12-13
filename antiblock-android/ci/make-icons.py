#!/usr/bin/env python3
"""Генерирует иконки приложения из antiblock/icon-512.png.

    python3 ci/make-icons.py        # из каталога antiblock-android

Нужна Pillow: pip install pillow
"""
from pathlib import Path

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]                       # корень репозитория
SRC = ROOT / 'antiblock' / 'icon-512.png'
OUT = HERE.parent / 'app' / 'src' / 'main' / 'res'

# Размер обычной иконки и иконки-подложки (adaptive icon) по плотностям.
LEGACY = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
FOREGROUND = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
SHARE = 0.62  # щит занимает центральные 62 % — так его не обрежет маска системы


def shield_only(img):
    """Убирает чёрный фон: остаётся только щит с кнопкой «play»."""
    img = img.convert('RGBA')
    px = img.load()
    width, height = img.size
    for y in range(height):
        for x in range(width):
            r, g, b, _ = px[x, y]
            if r < 40 and g < 40 and b < 40:
                px[x, y] = (0, 0, 0, 0)
    return img


def round_icon(img):
    mask = Image.new('L', img.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, img.size[0] - 1, img.size[1] - 1), fill=255)
    out = img.convert('RGBA')
    out.putalpha(mask)
    return out


def main():
    icon = Image.open(SRC).convert('RGBA')
    shield = shield_only(icon)

    for name, size in LEGACY.items():
        folder = OUT / f'mipmap-{name}'
        folder.mkdir(parents=True, exist_ok=True)
        small = icon.resize((size, size), Image.LANCZOS)
        small.save(folder / 'ic_launcher.png')
        round_icon(small).save(folder / 'ic_launcher_round.png')

    for name, size in FOREGROUND.items():
        folder = OUT / f'mipmap-{name}'
        folder.mkdir(parents=True, exist_ok=True)
        canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        inner = round(size * SHARE)
        offset = (size - inner) // 2
        canvas.alpha_composite(shield.resize((inner, inner), Image.LANCZOS), (offset, offset))
        canvas.save(folder / 'ic_launcher_foreground.png')

    anydpi = OUT / 'mipmap-anydpi-v26'
    anydpi.mkdir(parents=True, exist_ok=True)
    for name in ('ic_launcher', 'ic_launcher_round'):
        (anydpi / f'{name}.xml').write_text(
            '<?xml version="1.0" encoding="utf-8"?>\n'
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
            '    <background android:drawable="@color/ic_launcher_background" />\n'
            '    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n'
            '</adaptive-icon>\n',
            encoding='utf-8',
        )
    print('иконки готовы:', OUT)


if __name__ == '__main__':
    main()
