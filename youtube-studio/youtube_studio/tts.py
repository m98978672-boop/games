"""Озвучка: Piper (локально, без лимитов) → edge-tts (бесплатно онлайн) → espeak-ng (локально, офлайн) → немой режим.

Никаких платных TTS-сервисов. Piper — бесплатная локальная модель (ONNX),
голоса скачиваются один раз и дальше работают офлайн. Если ни Piper, ни сеть
недоступны, берётся espeak-ng (колесо espeakng-loader из PyPI, голос «ru»):
робот, но русская речь без интернета и без лимитов — видео никогда не выходит немым.
"""
from __future__ import annotations

import ctypes
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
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
from . import textnorm

EDGE_VOICES = {
    "svetlana": "ru-RU-SvetlanaNeural",
    "dmitry": "ru-RU-DmitryNeural",
    "ru-RU-SvetlanaNeural": "ru-RU-SvetlanaNeural",
    "ru-RU-DmitryNeural": "ru-RU-DmitryNeural",
}
ESPEAK_VOICES = {"ru": "ru", "русский": "ru", "russian": "ru", "ru-RU": "ru"}

# ------------------------------------------------------------------ зеркала голосов Piper
# Голоса Piper живут на huggingface.co — в России он без VPN не открывается, поэтому
# качаем по цепочке: официальный HF → зеркало hf-mirror.com → архив на GitHub
# (релиз sherpa-onnx, те же модели, раздаётся с github.com — он доступен без VPN).
PIPER_HF_HOSTS = (
    "https://huggingface.co/rhasspy/piper-voices/resolve/main/",
    "https://hf-mirror.com/rhasspy/piper-voices/resolve/main/",
)
PIPER_GITHUB_ARCHIVE = ("https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/"
                        "vits-piper-{voice}.tar.bz2")
PIPER_TIMEOUT_S = 20.0


def piper_hf_path(voice: str) -> str:
    """Путь голоса внутри репозитория rhasspy/piper-voices: ru_RU-irina-medium → ru/ru_RU/irina/medium/..."""
    bits = voice.split("-")
    if len(bits) < 3:
        return ""
    lang, speaker = bits[0], bits[1]
    quality = "-".join(bits[2:])
    return f"{lang.split('_')[0]}/{lang}/{speaker}/{quality}/{voice}"


def _fetch(url: str, dest: Path, timeout: float = PIPER_TIMEOUT_S, on_progress: Any = None) -> None:
    """Скачать файл в dest (через .part, чтобы недокачанный не остался моделью)."""
    tmp = dest.with_name(dest.name + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "youtube-studio"})
    done = 0
    with urllib.request.urlopen(req, timeout=timeout) as resp, open(tmp, "wb") as fh:
        total = 0
        try:
            total = int(resp.headers.get("Content-Length") or 0)
        except Exception:  # noqa: BLE001
            total = 0
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            fh.write(chunk)
            done += len(chunk)
            if on_progress is not None:
                try:
                    on_progress(done, total)
                except Exception:  # noqa: BLE001 — прогресс не должен ломать скачивание
                    pass
    tmp.replace(dest)


def _extract_from_archive(blob: Path, voice: str, tts_dir: Path) -> bool:
    """Достать <voice>.onnx и <voice>.onnx.json из tar.bz2 (sherpa-onnx) в tts_dir."""
    model = tts_dir / f"{voice}.onnx"
    cfg = tts_dir / f"{voice}.onnx.json"
    got_model = got_cfg = False
    with tarfile.open(blob, "r:bz2") as tf:
        for member in tf.getmembers():
            if not member.isfile():
                continue
            name = Path(member.name).name
            if name == f"{voice}.onnx" and not got_model:
                src = tf.extractfile(member)
                if src is None:
                    continue
                with open(model.with_name(model.name + ".part"), "wb") as fh:
                    shutil.copyfileobj(src, fh, 1 << 20)
                model.with_name(model.name + ".part").replace(model)
                got_model = True
            elif name in (f"{voice}.onnx.json", f"{voice}.json") and not got_cfg:
                src = tf.extractfile(member)
                if src is None:
                    continue
                with open(cfg.with_name(cfg.name + ".part"), "wb") as fh:
                    shutil.copyfileobj(src, fh, 1 << 20)
                cfg.with_name(cfg.name + ".part").replace(cfg)
                got_cfg = True
    return got_model and got_cfg


def download_piper_voice(voice: str, tts_dir: Path, on_progress: Any = None) -> str:
    """Скачать русский голос Piper и вернуть имя сработавшего источника.

    Порядок: huggingface.co → hf-mirror.com → архив GitHub (sherpa-onnx).
    Бросает RuntimeError с перечнем причин, если не вышло нигде.
    """
    tts_dir = Path(tts_dir)
    ensure_dir(tts_dir)
    model = tts_dir / f"{voice}.onnx"
    cfg = tts_dir / f"{voice}.onnx.json"
    if model.is_file() and cfg.is_file():
        return "уже скачан"
    errors: list[str] = []
    rel = piper_hf_path(voice)
    if rel:
        for host in PIPER_HF_HOSTS:
            try:
                _fetch(f"{host}{rel}.onnx", model, on_progress=on_progress)
                _fetch(f"{host}{rel}.onnx.json", cfg)
                return host.split("/")[2]
            except Exception as exc:  # noqa: BLE001 — пробуем следующее зеркало
                errors.append(f"{host.split('/')[2]}: {exc}")
                for tmp in (model, cfg, model.with_name(model.name + ".part"),
                            cfg.with_name(cfg.name + ".part")):
                    try:
                        tmp.unlink()
                    except OSError:
                        pass
    url = PIPER_GITHUB_ARCHIVE.format(voice=voice)
    blob = tts_dir / f"vits-piper-{voice}.tar.bz2"
    try:
        _fetch(url, blob, timeout=30.0, on_progress=on_progress)
        if _extract_from_archive(blob, voice, tts_dir):
            return "github.com (sherpa-onnx)"
        errors.append("github.com: в архиве не нашлось файлов голоса")
    except Exception as exc:  # noqa: BLE001
        errors.append(f"github.com: {exc}")
    finally:
        try:
            blob.unlink()
        except OSError:
            pass
    raise RuntimeError("; ".join(errors) or "нет доступа к зеркалам голосов")
CHARS_PER_SECOND = 14.5  # средняя скорость русской речи для оценки длительности


def _ascii_data_dir(data_dir: str) -> str:
    """Путь к данным espeak-ng, пригодный для C-библиотеки.

    espeak-ng читает файлы через fopen() в ANSI-кодировке Windows, поэтому кириллица
    в пути (например, C:\\Users\\пк\\...) ломает загрузку: «Error processing file
    ...\\espeak-ng-data\\phontab: Illegal byte sequence», и голос становится немым.
    Если в пути есть не-ASCII символы — копируем данные в C:\\Users\\Public\\YouTubeStudio.
    """
    try:
        str(data_dir).encode("ascii")
        return str(data_dir)
    except UnicodeEncodeError:
        pass
    src = Path(data_dir)
    if os.name == "nt":
        base = Path(os.environ.get("PUBLIC") or (Path(os.environ.get("SystemDrive", "C:")) / "Users" / "Public"))
    else:
        base = Path(tempfile.gettempdir()) / "youtube-studio"
    dst = base / "YouTubeStudio" / "espeak-ng-data"
    try:
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not dst.is_dir():
            shutil.copytree(src, dst)
        else:
            # обновляем, если исходные данные новее
            try:
                if (dst / "phontab").stat().st_mtime < (src / "phontab").stat().st_mtime:
                    shutil.rmtree(dst, ignore_errors=True)
                    shutil.copytree(src, dst)
            except OSError:
                shutil.rmtree(dst, ignore_errors=True)
                shutil.copytree(src, dst)
        str(dst).encode("ascii")  # если и тут не ASCII — не рискуем
        return str(dst)
    except Exception:  # noqa: BLE001 — не вышло, пробуем как есть
        return str(data_dir)


class TTS:
    def __init__(self, cfg: Config, data_dir: str | os.PathLike | None = None, ffmpeg: Any = None,
                 allow_download: bool = True):
        self.cfg = cfg
        self.data_dir = Path(data_dir) if data_dir else cfg.data_dir
        self.ffmpeg = ffmpeg
        self.engine = "none"        # piper | edge | none
        self.voice = ""
        self.detail = ""
        self.speed = 1.0
        self._allow_download = bool(allow_download)
        self._piper_voice = None
        self._piper_error = ""
        self._download_attempted = False
        self._voice_note = ""
        self._espeak: dict[str, Any] | None = None
        self.last_spoken = ""
        self.detect()

    # ------------------------------------------------------------ выбор движка
    def detect(self) -> dict[str, Any]:
        self.speed = float(self.cfg.get("tts_speed") or 1.0)
        pref = str(self.cfg.get("tts_engine") or "auto").strip().lower()
        self.engine = "none"
        self.voice = ""
        self.detail = ""
        # _piper_error намеренно не сбрасываем: причина отказа Piper должна быть видна
        # и после повторного detect() (иначе статус «озвучка» теряет объяснение).

        auto_order = ["piper", "edge", "espeak"]
        if pref == "auto":
            order = auto_order
        elif pref in auto_order:
            # явно выбранный движок недоступен (нет сети/модели) — берём следующий, а не тишину
            order = [pref] + [e for e in auto_order if e != pref]
        else:
            order = []
        for engine in order:
            if engine == "piper":
                ok = self._detect_piper()
            elif engine == "edge":
                ok = self._detect_edge()
            else:
                ok = self._detect_espeak()
            if ok:
                self.engine = engine
                if self._piper_error and engine != "piper":
                    self.detail = f"{self.detail}; {self._piper_error}"
                return self.info()
        if pref == "none":
            self.detail = "немой режим: видео со субтитрами, без голоса"
        elif not order:
            self.detail = f"неизвестный движок «{pref}» — включён немой режим"
        else:
            self.detail = "ни один движок озвучки недоступен — включён немой режим (субтитры на месте)"
        if self._piper_error and self.engine != "piper":
            self.detail = f"{self.detail}; {self._piper_error}"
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
            # allow_download=False — запуск студии: панель должна подняться сразу,
            # а голос (~60 МБ) докачивается в фоне уже после старта
            if (self._download_attempted or not self._allow_download
                    or str(os.getenv("STUDIO_TTS_DOWNLOAD", "1")).lower() in ("0", "false", "no")):
                return False
            self._download_attempted = True
            try:
                source = download_piper_voice(voice, tts_dir)
                self._voice_note = f"скачан с {source}"
            except Exception as exc:  # нет интернета/голоса — не беда
                self._piper_error = f"Piper: голос {voice} не скачан ({str(exc)[:160]})"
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
        # Быстрая проверка, что сервис edge-tts реально отвечает (иначе в демо/офлайне был бы немой ролик)
        if not self._edge_reachable(voice):
            return False
        self.voice = voice
        self.detail = f"edge-tts (бесплатно онлайн), голос {voice}" + (f" ({self._voice_note})" if self._voice_note else "")
        return True

    @staticmethod
    def _edge_reachable(voice: str, timeout: float = 6.0) -> bool:
        """Короткая проверка связи с сервисом edge-tts (список голосов).

        Запускается в отдельном потоке: detect() может вызываться из FastAPI-обработчика,
        где asyncio.run() запрещён (RuntimeError: asyncio.run() cannot be called from a running event loop).
        """
        import concurrent.futures
        import threading

        def _probe() -> bool:
            try:
                import asyncio

                import edge_tts  # type: ignore

                async def _inner() -> bool:
                    voices = await asyncio.wait_for(edge_tts.list_voices(), timeout)
                    return any(v.get("ShortName") == voice for v in voices) or bool(voices)

                return bool(asyncio.run(_inner()))
            except Exception:  # noqa: BLE001 — нет сети/таймаут → движок недоступен
                return False

        # Поток-демон и shutdown(wait=False): контекстный менеджер ThreadPoolExecutor
        # ждёт завершения потока на выходе, и «таймаут» не спасал бы от зависшей сети.
        ex = concurrent.futures.ThreadPoolExecutor(max_workers=1, thread_name_prefix="edge-probe")
        fut = ex.submit(_probe)
        try:
            return bool(fut.result(timeout=timeout + 2.0))
        except Exception:  # noqa: BLE001
            return False
        finally:
            ex.shutdown(wait=False)

    # ------------------------------------------------------------ espeak-ng (офлайн, робот, русский)
    def _detect_espeak(self) -> bool:
        """Локальный синтез espeak-ng из колеса espeakng-loader (PyPI): голос «ru», без сети."""
        # Повторный detect() (например, смена настроек в панели) не должен заново инициализировать
        # espeak-ng: повторный espeak_Initialize портит состояние библиотеки (сегфолт на синтезе).
        if self._espeak and self._espeak.get("lib") is not None:
            lib0 = self._espeak["lib"]
            try:
                lib0.espeak_SetParameter.restype = ctypes.c_int
                lib0.espeak_SetParameter.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
                lib0.espeak_SetParameter(1, int(round(170 * max(0.5, self.speed))), 0)
            except Exception:  # noqa: BLE001
                pass
            self.voice = "ru"
            self.detail = "espeak-ng офлайн, голос ru (робот, но без сети и лимитов)"
            return True
        try:
            import espeakng_loader  # type: ignore
        except Exception:
            return False
        try:
            data_dir = _ascii_data_dir(espeakng_loader.get_data_path())
            os.environ["ESPEAK_DATA_PATH"] = data_dir
            lib = ctypes.CDLL(str(espeakng_loader.get_library_path()))
            lib.espeak_Initialize.restype = ctypes.c_int
            lib.espeak_Initialize.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_char_p]
            # AUDIO_OUTPUT_SYNCHRONOUS = 2: колбэк вызывается прямо из espeak_Synth — без
            # внутреннего потока (RETRIEVAL на повторном синтезе зависает).
            rate = int(lib.espeak_Initialize(2, 0, 0, data_dir.encode()))
            if rate <= 0:
                self.detail = "espeak-ng: не удалось инициализировать"
                return False
            lib.espeak_SetVoiceByName.restype = ctypes.c_int
            lib.espeak_SetVoiceByName.argtypes = [ctypes.c_char_p]
            if lib.espeak_SetVoiceByName(b"ru") != 0:
                return False
            lib.espeak_SetParameter.restype = ctypes.c_int
            lib.espeak_SetParameter.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
            lib.espeak_SetParameter(1, int(round(170 * max(0.5, self.speed))), 0)  # espeakRATE
            # интонация: диапазон высоты «живой», паузы между словами чуть больше
            lib.espeak_SetParameter(4, 3, 0)    # espeakRANGE — выразительность (1..5)
            lib.espeak_SetParameter(3, 46, 0)   # espeakPITCH — чуть выше среднего
            lib.espeak_SetParameter(2, 160, 0)  # espeakVOLUME — громче (по умолчанию 100)
            lib.espeak_SetParameter(7, 1, 0)    # espeakWORDGAP — небольшой зазор между словами
            # Колбэк регистрируется один раз (espeak-ng не любит повторную регистрацию) и
            # складывает сэмплы в общий буфер; синтез у espeak последовательный.
            samples: list[bytes] = []
            CALLBACK = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p)

            def _on_audio(wav, numsamples, _events):  # noqa: ANN001
                if numsamples > 0:
                    samples.append(ctypes.string_at(wav, numsamples * 2))
                return 0

            cb_ref = CALLBACK(_on_audio)
            lib.espeak_SetSynthCallback.restype = None
            lib.espeak_SetSynthCallback.argtypes = [ctypes.c_void_p]
            lib.espeak_SetSynthCallback(ctypes.cast(cb_ref, ctypes.c_void_p))
            self._espeak = {"lib": lib, "rate": rate, "samples": samples, "callback": cb_ref}
            self.voice = "ru"
            self.detail = "espeak-ng офлайн, голос ru (робот, но без сети и лимитов)"
            return True
        except Exception as exc:  # noqa: BLE001
            self.detail = f"espeak-ng недоступен ({exc.__class__.__name__})"
            return False

    def _synth_espeak(self, text: str, out: Path) -> None:
        st = self._espeak or {}
        lib = st.get("lib")
        rate = int(st.get("rate") or 22050)
        if lib is None:
            self._write_silence(out, self.estimate(text))
            return
        samples: list[bytes] = st["samples"]
        samples.clear()
        lib.espeak_Synth.restype = ctypes.c_int
        lib.espeak_Synth.argtypes = [
            ctypes.c_void_p, ctypes.c_size_t, ctypes.c_uint, ctypes.c_int,
            ctypes.c_uint, ctypes.c_uint, ctypes.c_void_p, ctypes.c_void_p,
        ]
        rate_gap = int(rate * 0.26)
        parts = textnorm.split_sentences(text) or [text]
        chunks: list[bytes] = []
        for i, part in enumerate(parts):
            if i:
                chunks.append(b"\x00\x00" * rate_gap)  # пауза между предложениями
            samples.clear()
            payload = part.encode("utf-8")
            lib.espeak_Synth(ctypes.c_char_p(payload), len(payload) + 1, 0, 1, 0, 1, None, None)
            lib.espeak_Synchronize()  # в SYNCHRONOUS-режиме возвращается сразу
            chunks.append(b"".join(samples))
        raw = b"".join(chunks)
        if len(raw) < 200:
            self._write_silence(out, self.estimate(text))
            return
        with wave.open(str(out), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(rate)
            wf.writeframes(raw)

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
        # «Без ошибок в речи»: числа, сокращения и единицы — словами, тире — паузами
        raw_text = text
        try:
            text = textnorm.normalize(text) or raw_text
        except Exception:  # noqa: BLE001 — нормализация не должна ломать озвучку
            text = raw_text
        self.last_spoken = text
        if self.engine == "piper" and self._piper_voice is not None:
            self._synth_piper(text, out)
            return self._wav_duration(out)
        if self.engine == "edge":
            return self._synth_edge(text, out)
        if self.engine == "espeak":
            self._synth_espeak(text, out)
            return self._wav_duration(out)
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