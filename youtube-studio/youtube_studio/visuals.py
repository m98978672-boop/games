"""Визуальная часть: палитры фонов, бесплатные ИИ-иллюстрации (Pollinations, без ключа),
подписи (перенос по ширине через Pillow), затемняющие «шторки» для читаемости текста.
"""
from __future__ import annotations

import io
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
                self.detail = "Pollinations ответил не картинкой — используются процедурные фоны"
        except Exception as exc:  # noqa: BLE001
            self.detail = f"ИИ-иллюстрации недоступны ({exc.__class__.__name__}) — используются процедурные фоны"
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