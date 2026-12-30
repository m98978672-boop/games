"""Самоустановка YouTube Studio: «я ничего не скачиваю — ставь и запускай».

Одна команда (`python -m youtube_studio install` или `run`) сама:
  1) проверит Python и при необходимости создаст `.venv` и поставит туда requirements.txt;
  2) покажет отчёт: что поставлено, сколько заняло (и сколько скачано, если видно), куда легло;
  3) положит ffmpeg (imageio-ffmpeg), espeak-ng (espeakng-loader) и попробует скачать русские голоса Piper;
  4) сохранит отчёт в data/install_report.json (его видно в панели: вкладка «Настройки» → «Установка»);
  5) запустит студию (это делает вызывающий код: cli.run / start.sh / start.bat).

Ничего платного и никаких ключей. Всё, что не удалось скачать (например, нет сети),
отмечается в отчёте как «пропущено» — студия продолжает работать на том, что есть.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any

MIN_PYTHON = (3, 10)
PIPER_VOICES = ("ru_RU-irina-medium", "ru_RU-denis-medium", "ru_RU-dmitri-medium", "ru_RU-ruslan-medium")
PIPER_BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU"


def _emit(on_event: Any, event: dict[str, Any]) -> None:
    """Сообщить наружу о шаге/прогрессе (окно установки, JSON-режим `install --events`)."""
    if on_event:
        try:
            on_event(event)
        except Exception:  # noqa: BLE001 — прогресс не должен ломать установку
            pass


# ------------------------------------------------------------------ утилиты
def human_size(num: float | int | None) -> str:
    n = float(num or 0)
    for unit in ("Б", "КБ", "МБ", "ГБ"):
        if n < 1024 or unit == "ГБ":
            return f"{n:.0f} {unit}" if unit == "Б" else f"{n:.1f} {unit}"
        n /= 1024.0
    return f"{n:.1f} ГБ"


def dir_size(path: str | os.PathLike) -> int:
    total = 0
    p = Path(path)
    if p.is_file():
        return p.stat().st_size
    for root, _dirs, files in os.walk(p):
        for name in files:
            try:
                total += (Path(root) / name).stat().st_size
            except OSError:
                continue
    return total


def _pip_install(project_root: Path, requirements: Path, python: str | None = None,
                 on_event: Any = None) -> tuple[bool, str, list[dict[str, Any]]]:
    """Ставит requirements.txt в текущий интерпретатор. Возвращает (ok, вывод, установленные пакеты).

    Если передан on_event — pip идёт без -q и каждая строка его вывода уходит в окно/лог сразу.
    """
    py = python or sys.executable
    before = _installed_packages()
    base = [py, "-m", "pip", "install", "--disable-pip-version-check", "--no-input", "-r", str(requirements)]
    if on_event is not None:
        ok = False
        out_lines: list[str] = []
        try:
            proc = subprocess.Popen(base, cwd=str(project_root), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                    text=True, encoding="utf-8", errors="replace", bufsize=1)
            for raw in proc.stdout or []:
                line = raw.rstrip()
                if not line:
                    continue
                out_lines.append(line)
                _emit(on_event, {"kind": "log", "text": line[:240]})
            ok = proc.wait(timeout=120) == 0
            out = "\n".join(out_lines).strip()[-2000:]
        except Exception as exc:  # noqa: BLE001
            return False, f"{exc.__class__.__name__}: {exc}", []
    else:
        cmd = base + ["-q"]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=1800, cwd=str(project_root))
            out = (proc.stdout or "") + (proc.stderr or "")
            ok = proc.returncode == 0
        except Exception as exc:  # noqa: BLE001
            return False, f"{exc.__class__.__name__}: {exc}", []
    after = _installed_packages()
    fresh = [p for p in after if p["name"] not in before]
    return ok, out.strip()[-2000:], fresh or after


def _installed_packages() -> dict[str, dict[str, Any]]:
    """Установленные пакеты: имя → {version, size, location}."""
    out: dict[str, dict[str, Any]] = {}
    try:
        from importlib import metadata as md
    except Exception:
        return out
    try:
        dists = list(md.distributions())
    except Exception:
        return out
    for dist in dists:
        try:
            name = (dist.metadata["Name"] or "").strip().lower()
            if not name:
                continue
            loc = str(dist._path) if hasattr(dist, "_path") else ""
            size = 0
            try:
                for f in (dist.files or []):
                    try:
                        size += (Path(dist.locate_file(f))).stat().st_size
                    except OSError:
                        continue
            except Exception:
                pass
            out[name] = {"name": name, "version": dist.version or "", "size": int(size), "location": loc}
        except Exception:
            continue
    return out


def _py_pypi_size(name: str, version: str) -> int:
    """Размер дистрибутива на PyPI (для строки «сколько скачано»); при ошибке — 0."""
    try:
        url = f"https://pypi.org/pypi/{name}/{version}/json"
        req = urllib.request.Request(url, headers={"User-Agent": "youtube-studio/bootstrap"})
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8", "ignore"))
        best = 0
        for f in data.get("urls") or []:
            fn = str(f.get("filename") or "")
            if fn.endswith(".whl") or fn.endswith(".tar.gz"):
                best = max(best, int(f.get("size") or 0))
        return best
    except Exception:  # noqa: BLE001
        return 0


# ------------------------------------------------------------------ venv
def _in_venv() -> bool:
    return sys.prefix != getattr(sys, "base_prefix", sys.prefix)


def ensure_venv(project_root: Path, on_event: Any = None) -> Path | None:
    """Если мы не в venv — создаём `.venv` и возвращаем путь к python внутри (или None, если уже в venv/не вышло)."""
    if _in_venv():
        return None
    venv_dir = project_root / ".venv"
    py = venv_dir / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not py.is_file():
        _emit(on_event, {"kind": "stage", "key": "venv", "status": "run", "detail": str(venv_dir)})
        print(f"→ создаю виртуальное окружение {venv_dir} …", flush=True)
        try:
            subprocess.run([sys.executable, "-m", "venv", str(venv_dir)], check=False, timeout=600,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except Exception as exc:  # noqa: BLE001
            _emit(on_event, {"kind": "stage", "key": "venv", "status": "fail", "detail": str(exc)})
            print(f"  ! не получилось создать venv ({exc}) — ставлю пакеты в системный Python", flush=True)
            return None
    if py.is_file():
        _emit(on_event, {"kind": "stage", "key": "venv", "status": "ok", "detail": str(py)})
        return py
    _emit(on_event, {"kind": "stage", "key": "venv", "status": "fail", "detail": "python внутри .venv не найден"})
    return None


def reexec_in_venv(project_root: Path) -> None:
    """Перезапускает текущий процесс внутри `.venv` (если он ещё не используется)."""
    if os.getenv("STUDIO_NO_REEXEC"):
        return
    py = ensure_venv(project_root)
    if not py:
        return
    env = dict(os.environ)
    env["STUDIO_NO_REEXEC"] = "1"
    try:
        os.execve(str(py), [str(py), "-m", "youtube_studio", *sys.argv[1:]], env)
    except Exception:  # noqa: BLE001
        pass


# ------------------------------------------------------------------ голоса Piper
def _download(url: str, dest: Path, timeout: float = 600.0, on_progress: Any = None) -> int:
    req = urllib.request.Request(url, headers={"User-Agent": "youtube-studio/bootstrap"})
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        try:
            total = int(resp.headers.get("Content-Length") or 0) or None
        except Exception:  # noqa: BLE001
            total = None
        done = 0
        with open(tmp, "wb") as fh:
            while True:
                chunk = resp.read(1024 * 256)
                if not chunk:
                    break
                fh.write(chunk)
                done += len(chunk)
                if on_progress:
                    try:
                        on_progress(done, total)
                    except Exception:  # noqa: BLE001
                        pass
    if tmp.stat().st_size < 1000:
        tmp.unlink(missing_ok=True)
        raise RuntimeError("файл слишком маленький")
    os.replace(tmp, dest)
    return dest.stat().st_size


def piper_voices(data_dir: Path, want: tuple[str, ...] | None = None, network: bool = True,
                 timeout: float = 600.0, on_event: Any = None) -> list[dict[str, Any]]:
    """Скачивает русские голоса Piper (если есть сеть) или отмечает уже готовые. Возвращает отчёт по каждому."""
    tts_dir = Path(data_dir) / "tts"
    tts_dir.mkdir(parents=True, exist_ok=True)
    report: list[dict[str, Any]] = []
    for voice in (want or PIPER_VOICES):
        parts = voice.split("-")  # ru_RU-irina-medium → ru_RU / irina / medium
        lang_code = parts[0] if parts else "ru_RU"
        speaker = parts[1] if len(parts) > 1 else "irina"
        model = tts_dir / f"{voice}.onnx"
        conf = tts_dir / f"{voice}.onnx.json"
        item: dict[str, Any] = {"voice": voice, "model": str(model), "config": str(conf), "size": 0, "status": ""}
        if model.is_file() and conf.is_file():
            item["size"] = model.stat().st_size + conf.stat().st_size
            item["status"] = "уже установлен"
            _emit(on_event, {"kind": "stage", "key": "piper", "status": "ok",
                             "detail": f"{voice} — уже установлен ({human_size(item['size'])})"})
            report.append(item)
            continue
        if not network:
            item["status"] = "пропущен (офлайн)"
            _emit(on_event, {"kind": "stage", "key": "piper", "status": "fail",
                             "detail": f"{voice} — пропущен (офлайн)"})
            report.append(item)
            continue
        size_part = parts[2] if len(parts) > 2 else "medium"
        base = f"{PIPER_BASE}/{lang_code}/{speaker}/{size_part}/{voice}"
        _emit(on_event, {"kind": "stage", "key": "piper", "status": "run", "detail": f"качаю {voice} …"})

        def _prog(done: int, total: int | None, _voice: str = voice) -> None:
            _emit(on_event, {"kind": "progress", "key": "piper", "label": _voice, "done": int(done), "total": total})

        try:
            t0 = time.time()
            _download(f"{base}.onnx", model, timeout=timeout, on_progress=_prog)
            _download(f"{base}.onnx.json", conf, timeout=timeout, on_progress=_prog)
            item["size"] = model.stat().st_size + conf.stat().st_size
            item["status"] = f"скачан за {time.time() - t0:.0f} с"
            _emit(on_event, {"kind": "stage", "key": "piper", "status": "ok",
                             "detail": f"{voice} — {item['status']} ({human_size(item['size'])})"})
        except Exception as exc:  # noqa: BLE001
            item["status"] = f"не скачан ({exc.__class__.__name__})"
            _emit(on_event, {"kind": "stage", "key": "piper", "status": "fail",
                             "detail": f"{voice} — {item['status']}"})
        report.append(item)
    return report


# ------------------------------------------------------------------ отчёт
def _component(name: str, version: str, size: int, where: str, status: str = "готово") -> dict[str, Any]:
    return {"name": name, "version": version, "size": int(size), "size_h": human_size(size), "where": str(where), "status": status}


def build_report(project_root: Path, data_dir: Path, *, network: bool = True, piper: bool = True,
                 piper_timeout: float = 600.0, piper_want: tuple[str, ...] | None = None,
                 on_event: Any = None) -> dict[str, Any]:
    """Собирает отчёт «что установлено, сколько места, куда»."""
    report: dict[str, Any] = {"ok": True, "generated_at": time.strftime("%Y-%m-%d %H:%M:%S"), "python": sys.version.split()[0],
                              "python_exe": sys.executable, "venv": _in_venv(), "project": str(project_root),
                              "data_dir": str(data_dir), "components": []}

    comps: list[dict[str, Any]] = []
    # 1) Python + пакеты
    pkgs = _installed_packages()
    need = ("fastapi", "uvicorn", "pillow", "qrcode", "imageio-ffmpeg", "google-api-python-client",
            "google-auth-oauthlib", "piper-tts", "edge-tts", "espeakng-loader")
    pip_total = 0
    missing = []
    for name in need:
        item = pkgs.get(name)
        if not item:
            missing.append(name)
            continue
        comps.append(_component(name, item["version"], item["size"], item["location"], "установлен"))
        pip_total += item["size"]
    comps.append(_component("python", report["python"], 0, report["python_exe"], "используется"))
    n_pkgs = len([c for c in comps if c["name"] not in ("python",)])
    comps.append(_component("pip-пакеты", f"{n_pkgs} шт.", pip_total, str(Path(sys.prefix)),
                            "установлены" if not missing else "не хватает: " + ", ".join(missing)))
    if missing:
        report["ok"] = False

    # 2) ffmpeg
    try:
        import imageio_ffmpeg  # type: ignore

        ff_bin = Path(imageio_ffmpeg.get_ffmpeg_exe())
        comps.append(_component("ffmpeg", "imageio-ffmpeg", dir_size(ff_bin), ff_bin, "готово"))
    except Exception as exc:  # noqa: BLE001
        comps.append(_component("ffmpeg", "", 0, "", f"не найден ({exc.__class__.__name__})"))
        report["ok"] = False

    # 3) espeak-ng
    try:
        import espeakng_loader  # type: ignore

        lib = Path(espeakng_loader.get_library_path())
        data = Path(espeakng_loader.get_data_path())
        size = dir_size(lib.parent)
        comps.append(_component("espeak-ng", "1.52", size, lib.parent, "готово (офлайн-голос ru)"))
        comps.append(_component("espeak-ng данные", "ru_dict", dir_size(data), data, "готово"))
    except Exception as exc:  # noqa: BLE001
        comps.append(_component("espeak-ng", "", 0, "", f"не найден ({exc.__class__.__name__})"))

    # 4) голоса Piper
    if piper:
        voices = piper_voices(data_dir, want=piper_want, network=network, timeout=piper_timeout, on_event=on_event)
        for v in voices:
            comps.append(_component(f"голос Piper {v['voice']}", "", v["size"], v["model"], v["status"]))

    # 5) шрифты
    for cand in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"):
        f = Path(cand)
        if f.is_file():
            comps.append(_component("шрифт " + f.name, "", f.stat().st_size, f, "найден"))

    # 6) диск
    try:
        free = shutil.disk_usage(str(project_root)).free
        report["disk_free"] = int(free)
        report["disk_free_h"] = human_size(free)
    except Exception:  # noqa: BLE001
        report["disk_free"] = 0
        report["disk_free_h"] = "?"

    report["components"] = comps
    report["total_size"] = int(sum(int(c.get("size") or 0) for c in comps))
    report["total_h"] = human_size(report["total_size"])
    report["voices_ready"] = [v["voice"] for v in (piper_voices(data_dir, network=False) if piper else [])
                              if v["status"] == "уже установлен"]
    return report


def print_report(report: dict[str, Any]) -> None:
    print("\n  ЧТО УСТАНОВЛЕНО · СКОЛЬКО · КУДА")
    print("  " + "-" * 78)
    for c in report.get("components") or []:
        name = str(c.get("name") or "")
        ver = str(c.get("version") or "")
        size = str(c.get("size_h") or "—")
        where = str(c.get("where") or "")
        if len(where) > 34:
            where = "…" + where[-33:]
        status = str(c.get("status") or "")
        line = f"  {name[:26]:<26} {ver[:12]:<12} {size[:9]:>9}  {where:<34} {status[:30]}"
        print(line[:132])
    print("  " + "-" * 78)
    print(f"  Итого места под компоненты: {report.get('total_h', '—')} · свободно на диске: {report.get('disk_free_h', '?')}")
    print(f"  Данные: {report.get('data_dir')}")


def save_report(report: dict[str, Any], data_dir: str | os.PathLike) -> Path:
    out = Path(data_dir) / "install_report.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return out


def load_report(data_dir: str | os.PathLike) -> dict[str, Any]:
    p = Path(data_dir) / "install_report.json"
    if p.is_file():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            pass
    return {}


def _voices_missing(data_dir: Path, want: tuple[str, ...] | None = None) -> list[str]:
    """Какие русские голоса Piper ещё не установлены (проверка по файлам, без сети)."""
    tts_dir = Path(data_dir) / "tts"
    return [v for v in (want or PIPER_VOICES)
            if not ((tts_dir / f"{v}.onnx").is_file() and (tts_dir / f"{v}.onnx.json").is_file())]


def ensure_ready(project_root: str | os.PathLike, data_dir: str | os.PathLike, *, network: bool = True,
                 piper: bool = True, quiet: bool = False, force: bool = False,
                 piper_timeout: float = 60.0, piper_want: tuple[str, ...] | None = None,
                 on_event: Any = None) -> dict[str, Any]:
    """Главная функция: всё проверить/поставить и вернуть отчёт. Вызывается из cli.run, start.sh, окна gui."""
    project_root = Path(project_root).resolve()
    data_dir = Path(data_dir).resolve()
    data_dir.mkdir(parents=True, exist_ok=True)
    saved = load_report(data_dir)
    same_env = bool(saved) and saved.get("python_exe") == sys.executable and saved.get("venv") == _in_venv()
    # если голоса Piper ещё не скачаны и есть сеть — пробуем снова (а не отдаём старый отчёт навсегда)
    want = piper_want or PIPER_VOICES
    need_retry = piper and network and bool(_voices_missing(data_dir, want)) and bool(saved)
    if saved and not force and same_env and not need_retry:
        if not quiet:
            print(f"  Установка уже проверена ({saved.get('generated_at', '?')}) — отчёт: data/install_report.json")
        _emit(on_event, {"kind": "stage", "key": "python", "status": "ok",
                         "detail": f"Python {sys.version.split()[0]} · venv: {'да' if _in_venv() else 'нет'}"})
        _emit(on_event, {"kind": "stage", "key": "pip", "status": "ok", "detail": "всё уже установлено"})
        _emit(on_event, {"kind": "stage", "key": "report", "status": "ok",
                         "detail": f"отчёт от {saved.get('generated_at', '?')}"})
        _emit(on_event, {"kind": "report", "report": saved})
        return saved

    _emit(on_event, {"kind": "stage", "key": "python", "status": "ok",
                     "detail": f"Python {sys.version.split()[0]} · venv: {'да' if _in_venv() else 'нет'} · {sys.executable}"})

    # 1) requirements (если чего-то не хватает или нет .venv)
    pkgs = _installed_packages()
    need = ("fastapi", "uvicorn", "pillow", "qrcode", "imageio-ffmpeg", "google-api-python-client",
            "google-auth-oauthlib", "piper-tts", "edge-tts", "espeakng-loader")
    missing = [n for n in need if n not in pkgs]
    req = project_root / "requirements.txt"
    if missing and req.is_file():
        print(f"→ ставлю недостающие пакеты ({', '.join(missing)}) — {len(missing)} шт. из {len(need)} …", flush=True)
        _emit(on_event, {"kind": "stage", "key": "pip", "status": "run",
                         "detail": f"ставлю {len(missing)} пакетов: {', '.join(missing)}"})
        ok, out, fresh = _pip_install(project_root, req, on_event=on_event)
        if ok:
            size = sum(int(x.get("size") or 0) for x in fresh)
            _emit(on_event, {"kind": "stage", "key": "pip", "status": "ok",
                             "detail": f"поставлено пакетов: {len(fresh)} · {human_size(size)}"})
        else:
            _emit(on_event, {"kind": "stage", "key": "pip", "status": "fail", "detail": out[-200:]})
            print(f"  ! pip завершился с ошибкой: {out[-300:]}")
    else:
        _emit(on_event, {"kind": "stage", "key": "pip", "status": "ok", "detail": "все пакеты уже на месте"})

    # 2) отчёт
    _emit(on_event, {"kind": "stage", "key": "report", "status": "run",
                     "detail": "проверяю ffmpeg, espeak-ng, шрифты, место на диске"})
    report = build_report(project_root, data_dir, network=network, piper=piper, piper_timeout=piper_timeout,
                          piper_want=piper_want, on_event=on_event)
    save_report(report, data_dir)
    _emit(on_event, {"kind": "stage", "key": "report", "status": "ok" if report.get("ok") else "fail",
                     "detail": f"компонентов: {len(report.get('components') or [])} · итого {report.get('total_h', '—')}"})
    _emit(on_event, {"kind": "report", "report": report})
    if not quiet:
        print_report(report)
    return report