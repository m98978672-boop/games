"""Анимации из картинок: превращают неподвижный кадр (скриншот/факт-карточку) в движущийся фрагмент.

ИИ не «рисует видео», а оживляет картинку: медленный наезд/панорама (Ken Burns), покачивание,
блик, «пылинки», 2.5D-параллакс. Всё считается ffmpeg-фильтрами — быстро, без моделей и без сети.
"""
from __future__ import annotations

import math
import os
from pathlib import Path
from typing import Any

STYLES = ("zoom_pan", "drift", "tilt", "pulse", "wobble", "shimmer", "dust", "parallax")

STYLE_LABELS = {
    "zoom_pan": "наезд с панорамой",
    "drift": "панорама вбок",
    "tilt": "панорама вверх",
    "pulse": "дыхание (пульс)",
    "wobble": "покачивание",
    "shimmer": "блик",
    "dust": "пылинки",
    "parallax": "2.5D-параллакс",
}


def pick(seed: int) -> str:
    """Детерминированный выбор стиля анимации по seed сцены."""
    return STYLES[int(abs(seed)) % len(STYLES)]


# ------------------------------------------------------------------ пылинки
def _dust_png(path: Path, w: int = 480, h: int = 270, seed: int = 0) -> bool:
    """Полупрозрачный слой «пылинок» (Pillow), который потом ползёт поверх кадра."""
    try:
        import random

        from PIL import Image, ImageDraw, ImageFilter

        rng = random.Random(int(seed) * 977 + 5)
        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        for _ in range(int(120 + 60 * rng.random())):
            x, y = rng.uniform(0, w), rng.uniform(0, h)
            r = rng.uniform(1.2, 5.0)
            a = rng.randint(70, 190)
            d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, a))
        img = img.filter(ImageFilter.GaussianBlur(0.8))
        tmp = path.with_suffix(path.suffix + ".tmp")
        img.save(tmp, "PNG")
        os.replace(tmp, path)
        return path.is_file()
    except Exception:  # noqa: BLE001
        return False


def _glare_png(path: Path, w: int = 512, h: int = 128, seed: int = 0) -> bool:
    """Мягкая световая полоса (PNG с плавным затуханием по краям) — «блик» поверх кадра."""
    try:
        from PIL import Image

        img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        px = img.load()
        cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
        for y in range(h):
            dy = abs(y - cy) / cy
            for x in range(w):
                dx = abs(x - cx) / cx
                # плавное «облако»: максимум в центре, ноль по краям
                a = max(0.0, 1.0 - (dx ** 2.2)) * max(0.0, 1.0 - (dy ** 2.0))
                if a > 0.004:
                    px[x, y] = (255, 255, 255, int(255 * a))
        tmp = path.with_suffix(path.suffix + ".tmp")
        img.save(tmp, "PNG")
        os.replace(tmp, path)
        return path.is_file()
    except Exception:  # noqa: BLE001
        return False


# ------------------------------------------------------------------ рендер
def render(
    image: str | os.PathLike,
    out: str | os.PathLike,
    *,
    ff: Any,
    style: str = "zoom_pan",
    dur: float = 8.0,
    w: int = 1920,
    h: int = 1080,
    fps: int = 24,
    seed: int = 0,
    dust_png: str | os.PathLike | None = None,
    fill_color: str = "0x0b1220",
) -> bool:
    """Анимирует картинку в короткий mp4 (без звука). Возвращает True при успехе."""
    img = Path(image)
    out_p = Path(out)
    if not img.is_file() or ff is None:
        return False
    style = style if style in STYLES else "zoom_pan"
    frames = max(1, int(round(dur * fps)))
    dur = frames / float(fps)
    big_w, big_h = w * 2, h * 2
    base = f"scale={big_w}:{big_h}:force_original_aspect_ratio=increase,crop={big_w}:{big_h}"
    zoompan = (
        f"zoompan=z='{{z}}':x='{{x}}':y='{{y}}':d={frames}:s={w}x{h}:fps={fps}"
    )
    inputs: list[str] = ["-i", str(img)]
    graph: list[str] = []
    labels: list[str] = []

    def _zoom(z: str, x: str, y: str) -> str:
        return zoompan.format(z=z, x=x, y=y)

    if style == "zoom_pan":
        graph.append(f"[0:v]{base}," + _zoom(
            f"min(1.0+{0.00045}*on,1.16)", f"(iw-iw/zoom)*{int(seed) % 2}*on/{frames}", "(ih-ih/zoom)/2"
        ) + ",format=yuv420p[bg]")
    elif style == "drift":
        graph.append(f"[0:v]{base}," + _zoom(
            "1.08", f"(iw-iw/zoom)*on/{frames}", "(ih-ih/zoom)/2"
        ) + ",format=yuv420p[bg]")
    elif style == "tilt":
        graph.append(f"[0:v]{base}," + _zoom(
            "1.10", "(iw-iw/zoom)/2", f"(ih-ih/zoom)*(1-on/{frames})"
        ) + ",format=yuv420p[bg]")
    elif style == "pulse":
        graph.append(f"[0:v]{base}," + _zoom(
            f"1.03+0.05*sin(2*PI*on/{frames})", "(iw-iw/zoom)/2", "(ih-ih/zoom)/2"
        ) + ",format=yuv420p[bg]")
    elif style == "wobble":
        # покачивание с заливкой углов цветом фона палитры (как карточка, которую слегка наклонили)
        fill = str(fill_color or "0x0b1220")
        if not fill.startswith("0x"):
            fill = "0x" + fill
        graph.append(f"[0:v]{base}," + _zoom("1.12", "(iw-iw/zoom)/2", "(ih-ih/zoom)/2")
                     + f",rotate='0.010*sin(2*PI*t/9)':fillcolor={fill}:ow=iw:oh=ih,format=yuv420p[bg]")
    elif style == "shimmer":
        # мягкий световой блик: «облако» света плавно проходит по кадру (PNG с затуханием альфы)
        gpath = out_p.parent / "glare.png"
        if not gpath.is_file() and not _glare_png(gpath, seed=seed):
            style = "zoom_pan"
        if style == "shimmer":
            gw, gh = int(w * 1.25), int(h * 0.40)
            inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(gpath)]
            graph.append(f"[0:v]{base}," + _zoom("1.07", "(iw-iw/zoom)/2", "(ih-ih/zoom)/2") + "[bg0]")
            graph.append(f"[1:v]scale={gw}:{gh},format=rgba,colorchannelmixer=aa=0.5[glow]")
            graph.append(f"[bg0][glow]overlay=x='-{gw}+t*{gw + w:.0f}/{dur:.3f}':y='H*0.02':shortest=1,format=yuv420p[bg]")
        else:
            graph.append(f"[0:v]{base}," + _zoom(
                f"min(1.0+{0.00045}*on,1.16)", f"(iw-iw/zoom)*{int(seed) % 2}*on/{frames}", "(ih-ih/zoom)/2"
            ) + ",format=yuv420p[bg]")
    elif style == "dust":
        dpath = Path(dust_png) if dust_png else out_p.parent / "dust.png"
        if not dpath.is_file():
            if not _dust_png(dpath, seed=seed):
                style = "zoom_pan"
        if style == "dust":
            inputs += ["-loop", "1", "-t", f"{dur:.3f}", "-i", str(dpath)]
            graph.append(f"[0:v]{base}," + _zoom(
                "min(1.0+0.00040*on,1.14)", f"(iw-iw/zoom)*{int(seed) % 2}*on/{frames}", "(ih-ih/zoom)/2"
            ) + "[bg0]")
            graph.append(f"[1:v]scale={w}:{h},format=rgba,colorchannelmixer=aa=0.7[dust]")
            graph.append(f"[bg0][dust]overlay=x=0:y='H-H*t/{dur:.3f}':shortest=1,format=yuv420p[bg]")
        else:
            graph.append(f"[0:v]{base}," + _zoom(
                f"min(1.0+{0.00045}*on,1.16)", f"(iw-iw/zoom)*{int(seed) % 2}*on/{frames}", "(ih-ih/zoom)/2"
            ) + ",format=yuv420p[bg]")
    elif style == "parallax":
        # два слоя: фон едет вправо, «передний» — влево, смешиваются в мягкий 2.5D
        graph.append(f"[0:v]{base}," + _zoom("min(1.0+0.00035*on,1.12)", f"(iw-iw/zoom)*on/{frames}", "(ih-ih/zoom)/2") + "[a]")
        graph.append(f"[0:v]{base}," + _zoom("min(1.10+0.00030*on,1.24)", f"(iw-iw/zoom)*(1-on/{frames})", "(ih-ih/zoom)/2") + "[b]")
        graph.append("[a][b]blend=all_mode=normal:all_opacity=0.35,format=yuv420p[bg]")
    else:
        graph.append(f"[0:v]{base}," + _zoom(
            f"min(1.0+{0.00045}*on,1.16)", f"(iw-iw/zoom)*{int(seed) % 2}*on/{frames}", "(ih-ih/zoom)/2"
        ) + ",format=yuv420p[bg]")

    args = inputs + [
        "-filter_complex", ";".join(graph),
        "-map", "[bg]", "-t", f"{dur:.3f}", "-r", str(fps),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p",
        "-an", "-movflags", "+faststart", str(out_p.name),
    ]
    try:
        proc = ff.run(args, cwd=str(out_p.parent), timeout=900)
    except Exception:  # noqa: BLE001
        return False
    return proc.returncode == 0 and out_p.is_file() and out_p.stat().st_size > 2000


def label(style: str) -> str:
    return STYLE_LABELS.get(style, style)