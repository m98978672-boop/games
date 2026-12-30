"""Сборка видео: одна сцена → один MP4-сегмент, затем склейка без перекодирования.

Всё рисуется ffmpeg-фильтрами (lavfi-градиенты или ИИ-картинка с эффектом Кена Бёрнса,
drawtext-субтитры, эмбиент-музыка). Скорость высокая, качество 1080p.
"""
from __future__ import annotations

import os
import shutil
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import visuals
from .util import ensure_dir

KIND_SIZE = {"shorts": (1080, 1920), "long": (1920, 1080)}
KIND_FPS = {"shorts": 30, "long": 24}

# Смещения текста (доля от высоты кадра)
_HEADING_Y = {"shorts": 0.135, "long": 0.125}
_CAPTION_Y = {"shorts": 0.66, "long": 0.70}
_HEADING_SIZE = {"shorts": 66, "long": 54}
_CAPTION_SIZE = {"shorts": 54, "long": 44}
_HEADING_MAX_LINES = {"shorts": 2, "long": 2}
_CAPTION_MAX_LINES = {"shorts": 3, "long": 3}
_CAPTION_WIDTH = {"shorts": 0.86, "long": 0.74}


@dataclass
class CaptionCue:
    file: str          # имя файла внутри workdir (относительное)
    start: float       # сек от начала аудио сцены
    end: float
    size: int = 0      # размер шрифта, подобранный при переносе (0 = по умолчанию)


@dataclass
class SceneSpec:
    kind: str
    audio_wav: Path
    audio_dur: float
    cues: list[CaptionCue] = field(default_factory=list)
    heading: str = ""
    visual_mode: str = "procedural"   # procedural | image
    preset: str = "calm"
    image: Path | None = None
    watermark: str = ""
    music: bool = True
    music_volume: float = 0.12
    crf: int = 23
    fps: int | None = None
    lead: float = 0.35
    tail: float = 0.9
    seed: int = 0
    preset_speed: str = "veryfast"
    fact_no: int = 0            # номер факта для плашки на скриншоте (0 = не показывать)
    source_label: str = ""      # источник факта: подпись «Источник: …» в кадре
    badge: bool = False         # рисовать плашки drawtext (для локальных карточек они уже вшиты в картинку)
    animation_file: Path | None = None  # анимированный клип, сделанный из картинки (если есть)


def ambient_expr(seed: int = 0) -> str:
    """Процедурный эмбиент-аккорд для фоновой музыки (без файлов и лицензий)."""
    base = 98.0 + (seed % 5) * 4.0
    fifth = base * 1.5
    octave = base * 2.0
    trem = "0.55+0.45*sin(2*PI*0.06*t+{ph})"
    left = (
        f"0.055*sin(2*PI*{base:.2f}*t)*{trem.format(ph=0)}"
        f"+0.038*sin(2*PI*{fifth:.2f}*t)*{trem.format(ph=1.3)}"
        f"+0.024*sin(2*PI*{octave:.2f}*t)*{trem.format(ph=2.1)}"
    )
    right = (
        f"0.055*sin(2*PI*{base * 1.003:.2f}*t)*{trem.format(ph=0.6)}"
        f"+0.038*sin(2*PI*{fifth * 0.997:.2f}*t)*{trem.format(ph=1.9)}"
        f"+0.024*sin(2*PI*{octave * 1.002:.2f}*t)*{trem.format(ph=2.7)}"
    )
    return f"{left}|{right}"


class Renderer:
    def __init__(self, ffmpeg: Any, font_bold: str, font_regular: str, data_dir: str | os.PathLike):
        self.ffmpeg = ffmpeg
        self.font_bold = font_bold
        self.font_regular = font_regular
        self.data_dir = Path(data_dir)
        self._scrim_dir = ensure_dir(self.data_dir / "work" / ".scrims")

    # ------------------------------------------------------------ вспомогательное
    def _scrim(self, kind: str) -> Path:
        w, h = KIND_SIZE[kind]
        path = self._scrim_dir / f"scrim_{w}x{h}.png"
        if not path.is_file():
            visuals.make_scrim(w, h, path)
        return path

    def _rel(self, path: Path, workdir: Path) -> str:
        """Относительный путь для ffmpeg (запуск с cwd=workdir): без двоеточий и пробелов-проблем."""
        try:
            return os.path.relpath(str(path), str(workdir)).replace("\\", "/")
        except ValueError:
            return str(path)

    def _copy_fonts(self, workdir: Path) -> None:
        ensure_dir(workdir)
        for src, dst in ((self.font_bold, "font_b.ttf"), (self.font_regular, "font.ttf")):
            target = workdir / dst
            if not target.is_file() or target.stat().st_size != Path(src).stat().st_size:
                shutil.copyfile(src, target)

    # ------------------------------------------------------------ одна сцена
    def render_scene(self, workdir: str | os.PathLike, spec: SceneSpec, out_name: str = "seg.mp4", cancel_event: Any = None) -> float:
        """Рендерит сцену в workdir/out_name. Возвращает длительность сцены в секундах."""
        wd = ensure_dir(workdir)
        self._copy_fonts(wd)
        w, h = KIND_SIZE[spec.kind]
        fps = int(spec.fps or KIND_FPS[spec.kind])
        raw_dur = max(1.0, spec.audio_dur + spec.lead + spec.tail)
        frames = max(1, int(round(raw_dur * fps)))
        dur = frames / fps
        palette = visuals.preset_palette(spec.preset)
        accent = palette["accent"]

        inputs: list[str] = []
        filter_parts: list[str] = []
        music_on = bool(spec.music) and spec.music_volume > 0

        # ---- видео-основа
        if spec.visual_mode == "image" and spec.image and Path(spec.image).is_file():
            if spec.animation_file and Path(spec.animation_file).is_file():
                # Картинка уже оживлена (animations.py): берём готовый анимированный клип
                anim_local = wd / "anim.mp4"
                src_anim = Path(spec.animation_file)
                if not anim_local.exists() or anim_local.stat().st_size != src_anim.stat().st_size:
                    shutil.copyfile(src_anim, anim_local)
                inputs += ["-stream_loop", "-1", "-i", "anim.mp4"]
                filter_parts.append(
                    f"[0:v]fps={fps},scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},"
                    f"setsar=1,format=yuv420p[bg]"
                )
            else:
                img_local = wd / "image.jpg"
                if not img_local.exists():
                    shutil.copyfile(spec.image, img_local)
                inputs += ["-i", "image.jpg"]
                zoom_rate = 0.00045 if spec.kind == "shorts" else 0.00035
                zoom_max = 1.16
                pan_dir = spec.seed % 2
                zoompan = (
                    f"zoompan=z='min(1.0+{zoom_rate}*on,{zoom_max})':"
                    f"x='(iw-iw/zoom)*{pan_dir}*on/{frames}':y='(ih-ih/zoom)/2':"
                    f"d={frames}:s={w}x{h}:fps={fps}"
                )
                filter_parts.append(
                    f"[0:v]scale={w * 2}:{h * 2}:force_original_aspect_ratio=increase,crop={w * 2}:{h * 2},"
                    f"{zoompan},format=yuv420p[bg]"
                )
        else:
            # spiral/circular медленные на CPU — используем только быстрые типы градиента
            grad_type = ["linear", "radial", "square"][spec.seed % 3]
            inputs += [
                "-f", "lavfi", "-t", f"{dur:.3f}", "-i",
                f"gradients=s={w}x{h}:c0={palette['c0']}:c1={palette['c1']}:c2={palette['c2']}:"
                f"nb_colors=3:speed=0.022:rate={fps}:d={dur:.3f}:seed={spec.seed % 9973}:type={grad_type}",
            ]
            filter_parts.append(
                f"[0:v]hue=h='t*5':s=1.06,vignette=PI/4.8,noise=alls=3:allf=t+u,format=yuv420p[bg]"
            )

        # ---- аудио-голос (вход 1)
        inputs += ["-i", self._rel(Path(spec.audio_wav), wd)]
        filter_parts.append(
            f"[1:a]aresample=48000,pan=stereo|c0=c0|c1=c0,apad=whole_dur={dur:.3f},atrim=0:{dur:.3f},"
            f"afade=t=in:st=0:d=0.06,afade=t=out:st={max(0.0, dur - 0.3):.3f}:d=0.3[voice]"
        )

        # ---- шторка (вход 2)
        scrim = self._scrim(spec.kind)
        inputs += ["-i", self._rel(scrim, wd)]
        filter_parts.append("[bg][2:v]overlay=0:0[v1]")

        # ---- музыка (вход 3, если включена)
        if music_on:
            inputs += ["-f", "lavfi", "-t", f"{dur:.3f}", "-i", f"aevalsrc='{ambient_expr(spec.seed)}':s=48000:c=stereo"]
            filter_parts.append(
                f"[3:a]lowpass=f=1300,volume={float(spec.music_volume):.3f},"
                f"afade=t=in:st=0:d=0.8,afade=t=out:st={max(0.0, dur - 0.8):.3f}:d=0.8[mus]"
            )
            filter_parts.append("[voice][mus]amix=inputs=2:duration=first:normalize=0[mix]")
        else:
            filter_parts.append("[voice]anull[mix]")

        # ---- текстовые слои поверх [v1]
        chain_in = "v1"
        chain_idx = 0

        def add_drawtext(textfile: str, fontsize: int, color: str, y_expr: str, *, bold: bool = True,
                         border: int = 4, border_color: str = "black@0.55", box: bool = False,
                         enable: str | None = None, alpha: str | None = None, line_spacing: int = 8,
                         max_width: int | None = None, x_expr: str | None = None) -> str:
            nonlocal chain_idx, chain_in
            chain_idx += 1
            out_label = f"t{chain_idx}"
            parts = [
                f"[{chain_in}]drawtext=fontfile={'font_b.ttf' if bold else 'font.ttf'}",
                f"textfile='{textfile}'",
                f"fontsize={fontsize}",
                f"fontcolor={color}",
                f"line_spacing={line_spacing}",
                f"borderw={border}:bordercolor={border_color}",
                f"x={x_expr or '(w-text_w)/2'}",
                f"y={y_expr}",
            ]
            if box:
                parts.append("box=1:boxcolor=black@0.38:boxborderw=16")
            if enable:
                parts.append(f"enable='{enable}'")
            if alpha:
                parts.append(f"alpha='{alpha}'")
            filter_parts.append(":".join(parts) + f"[{out_label}]")
            chain_in = out_label
            return out_label

        # Заголовок сцены (сверху, первые ~2.6 сек)
        if spec.heading.strip():
            hf = wd / "heading.txt"
            lines, hsize = visuals.wrap_text(spec.heading, self.font_bold, int(w * 0.84), max_lines=_HEADING_MAX_LINES[spec.kind],
                                             start_size=_HEADING_SIZE[spec.kind], min_size=34)
            hf.write_text("\n".join(lines), encoding="utf-8")
            h_end = min(dur - 0.3, 2.8)
            hy = int(h * _HEADING_Y[spec.kind])
            add_drawtext(
                "heading.txt", hsize, f"0x{accent}", str(hy),
                border=5, border_color="black@0.6", line_spacing=8,
                enable=f"between(t,0.15,{h_end:.2f})",
                alpha=f"if(lt(t,0.15),0,if(lt(t,0.45),(t-0.15)/0.3,if(lt(t,{h_end - 0.3:.2f}),1,max(0,({h_end:.2f}-t)/0.3))))",
            )

        # Субтитры (по кускам озвучки)
        cy = int(h * _CAPTION_Y[spec.kind])
        for i, cue in enumerate(spec.cues):
            a = spec.lead + max(0.0, cue.start)
            b = spec.lead + min(spec.audio_dur, cue.end)
            if b - a < 0.25 or not (wd / cue.file).is_file():
                continue
            add_drawtext(
                cue.file, int(cue.size or _CAPTION_SIZE[spec.kind]), "white", str(cy),
                bold=False, border=5, border_color="black@0.9", box=True, line_spacing=10,
                enable=f"between(t,{a:.2f},{b:.2f})",
                alpha=f"if(lt(t,{a:.2f}),0,if(lt(t,{a + 0.12:.2f}),(t-{a:.2f})/0.12,if(gt(t,{b - 0.12:.2f}),max(0,({b:.2f}-t)/0.12),1)))",
            )

        # Плашки «ФАКТ N» и «Источник: …» — для кадров-доказательств (Steam-скриншоты)
        if spec.badge:
            m = min(w, h)
            left = str(int(m * 0.022))
            if int(spec.fact_no or 0) > 0:
                ff = wd / "fact.txt"
                ff.write_text(f"ФАКТ {int(spec.fact_no)}", encoding="utf-8")
                add_drawtext(
                    "fact.txt", int(m * 0.046), "white", str(int(h * 0.032)),
                    border=4, border_color="black@0.6", box=True, x_expr=left,
                    enable="gte(t,0.25)",
                )
            src_txt = (spec.source_label or "").strip()[:64]
            if src_txt:
                sf = wd / "source.txt"
                sf.write_text(f"Источник: {src_txt}", encoding="utf-8")
                add_drawtext(
                    "source.txt", int(m * 0.026), "white@0.92", f"h-{int(m * 0.026) + int(m * 0.05)}",
                    bold=False, border=3, border_color="black@0.5", box=True, x_expr=left,
                    enable="gte(t,0.25)",
                )

        # Водяной знак канала
        if spec.watermark.strip():
            wm_file = wd / "watermark.txt"
            wm_file.write_text(spec.watermark.strip()[:40], encoding="utf-8")
            add_drawtext(
                "watermark.txt", 30, "white@0.6", f"h-52", bold=False, border=3, border_color="black@0.4",
                enable="gte(t,0.6)",
            )
            # сдвигаем вправо: заменяем последний drawtext (проще — отдельным фильтром с x)
            filter_parts[-1] = filter_parts[-1].replace("x=(w-text_w)/2", "x=w-text_w-36")

        filter_parts.append(f"[{chain_in}]format=yuv420p[vout]")

        out_path = wd / out_name
        args = inputs + [
            "-filter_complex", ";".join(filter_parts),
            "-map", "[vout]", "-map", "[mix]",
            "-t", f"{dur:.3f}", "-r", str(fps),
            "-c:v", "libx264", "-preset", spec.preset_speed, "-crf", str(int(spec.crf)),
            "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1",
            "-g", str(fps * 2),
            "-c:a", "aac", "-b:a", "128k", "-ar", "48000", "-ac", "2",
            "-movflags", "+faststart",
            out_name,
        ]
        if cancel_event is not None and hasattr(self.ffmpeg, "run_cancellable"):
            proc = self.ffmpeg.run_cancellable(args, cancel_event, cwd=wd, timeout=1800)
        else:
            proc = self.ffmpeg.run(args, timeout=1800, cwd=wd)
        if proc.returncode != 0 or not out_path.is_file() or out_path.stat().st_size < 2000:
            err = (proc.stderr or "")[-800:]
            raise RuntimeError(f"ffmpeg не смог отрендерить сцену: {err}")
        return dur

    # ------------------------------------------------------------ склейка
    def concat(self, segments: list[Path], out_path: str | os.PathLike) -> float:
        """Склеивает сегменты без перекодирования (одинаковые параметры потоков)."""
        out = Path(out_path)
        ensure_dir(out.parent)
        wd = ensure_dir(out.parent / (out.stem + "_concat"))
        lines = []
        for i, seg in enumerate(segments):
            if not Path(seg).is_file() or Path(seg).stat().st_size < 1000:
                raise RuntimeError(f"сегмент отсутствует: {seg}")
            lines.append(f"file '{Path(seg).resolve().as_posix()}'")
        list_file = wd / "list.txt"
        list_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
        tmp_out = out.with_suffix(".tmp.mp4")
        proc = self.ffmpeg.run(
            ["-f", "concat", "-safe", "0", "-i", str(list_file), "-c", "copy", "-movflags", "+faststart", str(tmp_out)],
            timeout=1800,
            cwd=wd,
        )
        if proc.returncode != 0 or not tmp_out.is_file() or tmp_out.stat().st_size < 1000:
            err = (proc.stderr or "")[-800:]
            raise RuntimeError(f"ffmpeg не смог склеить видео: {err}")
        os.replace(tmp_out, out)
        try:
            shutil.rmtree(wd, ignore_errors=True)
        except OSError:
            pass
        return self.ffmpeg.duration(out)

    # ------------------------------------------------------------ обложка
    def make_thumbnail(
        self,
        video: str | os.PathLike,
        out_jpg: str | os.PathLike,
        title: str,
        channel: str = "",
        kind: str = "shorts",
        at: float | None = None,
    ) -> Path:
        """Кадр из видео + крупный заголовок → обложка для YouTube."""
        from PIL import Image, ImageDraw, ImageFont

        out = Path(out_jpg)
        ensure_dir(out.parent)
        w, h = KIND_SIZE[kind]
        dur = self.ffmpeg.duration(video)
        t = at if at is not None else min(0.08, max(0.02, dur * 0.02))
        raw = out.with_suffix(".raw.jpg")
        if not self.ffmpeg.extract_frame(video, t, raw, width=w):
            # Запасной вариант: сплошной фон
            img = Image.new("RGB", (w, h), (16, 22, 34))
        else:
            img = Image.open(raw).convert("RGB")
            if img.size != (w, h):
                img = img.resize((w, h), Image.Resampling.LANCZOS)
        raw.unlink(missing_ok=True)

        # Затемнение снизу
        overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)
        for y in range(int(h * 0.30), h):
            a = int(240 * ((y - h * 0.30) / (h * 0.70)) ** 0.95)
            od.line([(0, y), (w, y)], fill=(0, 0, 0, min(255, a)))
        img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
        draw = ImageDraw.Draw(img)

        # Акцентная полоса
        pad = int(w * 0.06)
        bar_h = max(8, int(h * 0.012))
        draw.rounded_rectangle([pad, int(h * 0.60), pad + int(w * 0.16), int(h * 0.60) + bar_h],
                               radius=bar_h // 2, fill=(255, 214, 102))

        # Заголовок в 2-3 строки
        lines, size = visuals.wrap_text(
            title or "Без названия", self.font_bold, w - pad * 2,
            max_lines=3 if kind == "shorts" else 2,
            start_size=int(w * 0.062), min_size=int(w * 0.034),
        )
        font = ImageFont.truetype(self.font_bold, size)
        line_h = int(size * 1.18)
        y = int(h * 0.63)
        for ln in lines:
            draw.text((pad, y), ln, font=font, fill=(255, 255, 255), stroke_width=max(2, size // 22), stroke_fill=(0, 0, 0))
            y += line_h
        # Канал
        if channel.strip():
            csize = max(18, int(w * 0.028))
            cfont = ImageFont.truetype(self.font_regular, csize)
            draw.text((pad, h - csize - pad), channel.strip()[:48], font=cfont, fill=(255, 255, 255, 220))
        img.save(out, "JPEG", quality=90)
        return out

    # ------------------------------------------------------------ субтитры SRT
    @staticmethod
    def write_srt(path: str | os.PathLike, cues: list[tuple[float, float, str]]) -> Path:
        """cues: [(start_sec, end_sec, text), ...] — общие тайминги ролика."""
        out = Path(path)
        ensure_dir(out.parent)

        def fmt(t: float) -> str:
            ms = int(round(max(0.0, t) * 1000))
            hh, ms = divmod(ms, 3600_000)
            mm, ms = divmod(ms, 60_000)
            ss, ms = divmod(ms, 1000)
            return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"

        lines = []
        for i, (a, b, text) in enumerate(cues, 1):
            lines += [str(i), f"{fmt(a)} --> {fmt(b)}", " ".join(text.split()), ""]
        out.write_text("\n".join(lines), encoding="utf-8")
        return out