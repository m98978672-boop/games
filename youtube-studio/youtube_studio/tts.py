"""Озвучка: Piper (локально, без лимитов) → edge-tts (бесплатно онлайн) → немой режим.

Никаких платных TTS-сервисов. Piper — бесплатная локальная модель (ONNX),
голоса скачиваются с Hugging Face один раз и дальше работают офлайн.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path
from typing import Any

from .config import Config
from .util import ensure_dir

PIPER_VOICES = {
    "irina": "ru_RU-irina-medium",
    "denis": "ru_RU-denis-medium",
    "dmitri": "ru_RU-dmitri-medium",
    "ruslan": "ru_RU-ruslan-medium",
    "ru_RU-irina-medium": "ru_RU-irina-medium",
    "ru_RU-denis-medium": "ru_RU-denis-medium",
    "ru_RU-dmitri-medium": "ru_RU-dmitri-medium",
    "ru_RU-ruslan-medium": "ru_RU-ruslan-medium",
}
EDGE_VOICES = {
    "svetlana": "ru-RU-SvetlanaNeural",
    "dmitry": "ru-RU-DmitryNeural",
    "ru-RU-SvetlanaNeural": "ru-RU-SvetlanaNeural",
    "ru-RU-DmitryNeural": "ru-RU-DmitryNeural",
}
CHARS_PER_SECOND = 14.5  # средняя скорость русской речи для оценки длительности


class TTS:
    def __init__(self, cfg: Config, data_dir: str | os.PathLike | None = None, ffmpeg: Any = None):
        self.cfg = cfg
        self.data_dir = Path(data_dir) if data_dir else cfg.data_dir
        self.ffmpeg = ffmpeg
        self.engine = "none"        # piper | edge | none
        self.voice = ""
        self.detail = ""
        self.speed = 1.0
        self._piper_voice = None
        self._download_attempted = False
        self._voice_note = ""
        self.detect()

    # ------------------------------------------------------------ выбор движка
    def detect(self) -> dict[str, Any]:
        self.speed = float(self.cfg.get("tts_speed") or 1.0)
        pref = str(self.cfg.get("tts_engine") or "auto").strip().lower()
        self.engine = "none"
        self.voice = ""
        self.detail = ""

        order = ["piper", "edge"] if pref == "auto" else [pref] if pref in ("piper", "edge") else []
        for engine in order:
            ok = self._detect_piper() if engine == "piper" else self._detect_edge()
            if ok:
                self.engine = engine
                return self.info()
        if pref == "none":
            self.detail = "немой режим: видео со субтитрами, без голоса"
        elif not order:
            self.detail = f"неизвестный движок «{pref}» — включён немой режим"
        else:
            self.detail = "Piper и edge-tts недоступны — включён немой режим (субтитры на месте)"
        return self.info()

    def _voice_name(self, table: dict[str, str], default_key: str) -> str:
        """Имя голоса. По умолчанию — русский; иностранный голос заменяется на русский."""
        raw = str(self.cfg.get("tts_voice") or "").strip()
        default = table[default_key]
        if not raw:
            return default
        if raw in table:
            return table[raw]
        if bool(self.cfg.get("tts_russian_only")):
            if "ru" not in raw.lower():
                self._voice_note = f"голос «{raw}» не русский — беру русский {default}"
                return default
        return raw  # пользователь мог указать точное имя голоса

    def _detect_piper(self) -> bool:
        try:
            from piper_tts import PiperVoice  # type: ignore
            from piper_tts.config import SynthesisConfig  # type: ignore
        except Exception:
            try:
                from piper import PiperVoice  # type: ignore
                from piper.config import SynthesisConfig  # type: ignore
            except Exception:
                return False
        voice = self._voice_name(PIPER_VOICES, "irina")
        tts_dir = ensure_dir(self.data_dir / "tts")
        model_path = Path(voice).expanduser()
        if not (model_path.is_file() and str(model_path).endswith(".onnx")):
            model_path = tts_dir / f"{voice}.onnx"
        if not model_path.is_file():
            if self._download_attempted or str(os.getenv("STUDIO_TTS_DOWNLOAD", "1")).lower() in ("0", "false", "no"):
                return False
            self._download_attempted = True
            try:
                from piper_tts.download_voices import download_voice  # type: ignore

                download_voice(voice, tts_dir)
            except Exception as exc:  # нет интернета/голоса — не беда
                self.detail = f"Piper: голос {voice} не скачан ({exc})"
                return False
            if not model_path.is_file():
                return False
        try:
            self._piper_voice = PiperVoice.load(str(model_path))
        except Exception as exc:
            self.detail = f"Piper: ошибка загрузки голоса ({exc})"
            return False
        self._piper_cfg_cls = SynthesisConfig
        self.voice = voice
        self.detail = f"Piper локально, голос {voice}" + (f" ({self._voice_note})" if self._voice_note else "")
        return True

    def _detect_edge(self) -> bool:
        voice = self._voice_name(EDGE_VOICES, "svetlana")
        # Проверяем наличие пакета edge-tts
        try:
            import edge_tts  # type: ignore  # noqa: F401
        except Exception:
            return False
        self.voice = voice
        self.detail = f"edge-tts (бесплатно онлайн), голос {voice}" + (f" ({self._voice_note})" if self._voice_note else "")
        return True

    def info(self) -> dict[str, Any]:
        return {
            "engine": self.engine,
            "ready": self.engine != "none",
            "voice": self.voice,
            "detail": self.detail,
        }

    # ------------------------------------------------------------ синтез
    def synth(self, text: str, out_wav: str | os.PathLike) -> float:
        """Синтезирует фразу в WAV. Возвращает длительность в секундах."""
        out = Path(out_wav)
        ensure_dir(out.parent)
        text = (text or "").strip()
        if not text:
            self._write_silence(out, 0.5)
            return 0.5
        if self.engine == "piper" and self._piper_voice is not None:
            self._synth_piper(text, out)
            return self._wav_duration(out)
        if self.engine == "edge":
            return self._synth_edge(text, out)
        # Немой режим: тишина расчётной длительности
        self._write_silence(out, self.estimate(text))
        return self._wav_duration(out)

    def estimate(self, text: str) -> float:
        return max(0.6, len(text or "") / (CHARS_PER_SECOND * max(0.5, self.speed)))

    def _synth_piper(self, text: str, out: Path) -> None:
        with wave.open(str(out), "wb") as wf:
            try:
                cfg_obj = self._piper_cfg_cls(length_scale=1.0 / max(0.5, self.speed))
            except Exception:
                cfg_obj = None
            self._piper_voice.synthesize_wav(text, wf, cfg_obj)

    def _synth_edge(self, text: str, out: Path) -> float:
        with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as tf:
            tf.write(text)
            txt_path = tf.name
        tmp_media = str(out.with_suffix(".edge.mp3"))
        rate = f"+{int(round((self.speed - 1.0) * 100))}%"
        cmd = [
            sys.executable, "-m", "edge_tts",
            "--voice", self.voice,
            "--file", txt_path,
            "--write-media", tmp_media,
            "--rate", rate,
            "--no-progress",
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
            if proc.returncode != 0 or not Path(tmp_media).is_file():
                raise RuntimeError(f"edge-tts: {(proc.stderr or proc.stdout or 'ошибка')[-200:]}")
            # Конвертируем в WAV 22.05 кГц моно (как у Piper) — единый формат для сборки
            if self.ffmpeg is not None:
                res = self.ffmpeg.run(["-i", tmp_media, "-ar", "22050", "-ac", "1", "-c:a", "pcm_s16le", out], timeout=120)
                if res.returncode != 0:
                    raise RuntimeError("ffmpeg не смог сконвертировать edge-tts")
            else:
                shutil.copyfile(tmp_media, out)
            Path(tmp_media).unlink(missing_ok=True)
        except Exception:
            # Откат на немой режим для этой фразы
            self._write_silence(out, self.estimate(text))
        finally:
            Path(txt_path).unlink(missing_ok=True)
        return self._wav_duration(out)

    @staticmethod
    def _write_silence(out: Path, seconds: float) -> None:
        rate = 22050
        frames = max(1, int(rate * max(0.2, seconds)))
        with wave.open(str(out), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(rate)
            wf.writeframes(b"\x00\x00" * frames)

    @staticmethod
    def _wav_duration(path: Path) -> float:
        try:
            with wave.open(str(path), "rb") as wf:
                return wf.getnframes() / float(wf.getframerate() or 1)
        except Exception:
            return 0.0