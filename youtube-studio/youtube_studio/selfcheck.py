"""Самопроверка студии: «проверь на баги» одной кнопкой (панель → Настройки → «Проверить всё»).

Проверяет окружение, пакеты, ffmpeg, голос, голоса Piper, шрифты, диск, отчёт установки,
каталоги, настройки, нормализацию речи, анимации, базу и панель. Ничего не ломает и не меняет:
только читает и делает короткий пробный синтез.
"""
from __future__ import annotations

import os
import shutil
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

REQUIRED_MODULES = ("fastapi", "uvicorn", "PIL", "qrcode", "imageio_ffmpeg", "googleapiclient",
                    "google_auth_oauthlib", "piper", "edge_tts", "espeakng_loader")


def _check(name: str, fn, *, fatal: bool = True) -> dict[str, Any]:
    """Выполняет одну проверку; исключение = провал с текстом ошибки (панель не падает).

    fatal=False — информационная проверка (YouTube не подключён, нет Piper-моделей,
    нет отчёта установки): на итоговый «всё в порядке» не влияет.
    """
    try:
        ok, detail = fn()
        return {"name": name, "ok": bool(ok), "detail": str(detail), "fatal": bool(fatal)}
    except Exception as exc:  # noqa: BLE001
        return {"name": name, "ok": False, "detail": f"{exc.__class__.__name__}: {exc}", "fatal": bool(fatal)}


def run_checks(ctx: Any) -> dict[str, Any]:
    """Возвращает {'ok': bool, 'checks': [{name, ok, detail}], 'at': время}."""
    checks: list[dict[str, Any]] = []

    # 1) Python
    def _py():
        ver = sys.version_info
        ok = ver >= (3, 10)
        venv = sys.prefix != getattr(sys, "base_prefix", sys.prefix)
        return ok, f"Python {ver.major}.{ver.minor}.{ver.micro} · venv: {'да' if venv else 'нет'}"

    checks.append(_check("Python и окружение", _py))

    # 2) пакеты
    def _pkgs():
        import importlib.util

        missing = [m for m in REQUIRED_MODULES if importlib.util.find_spec(m) is None]
        return (not missing), ("все 10 на месте" if not missing else "не хватает: " + ", ".join(missing))

    checks.append(_check("Пакеты (pip)", _pkgs))

    # 3) ffmpeg
    def _ffmpeg():
        proc = ctx.ffmpeg.run(["-version"], timeout=60)
        ver = ""
        for line in (proc.stdout or "").splitlines():
            if line.startswith("ffmpeg version"):
                ver = line.split(" Copyright")[0].strip()
                break
        return proc.returncode == 0, f"{ctx.ffmpeg.binary} · {ver or 'ffmpeg на месте'}"

    checks.append(_check("ffmpeg", _ffmpeg))

    # 4) голос (espeak-ng офлайн)
    def _voice():
        info = ctx.tts.info()
        if ctx.tts.engine == "none":
            return False, "движок «none» — видео выйдут без голоса (проверьте настройку «Озвучка»)"
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "probe.wav"
            dur = ctx.tts.synth("Проверка связи. Раз, два, три.", wav)
            if dur < 0.4 or wav.stat().st_size < 2000:
                return False, f"{ctx.tts.engine}: синтез дал {dur:.2f} с — похоже на тишину"
        return True, f"{info['engine']} · {info['voice']} · пробный синтез {dur:.1f} с"

    checks.append(_check("Голос (озвучка)", _voice))

    # 5) голоса Piper
    def _piper():
        from .bootstrap import PIPER_VOICES

        tts_dir = Path(ctx.cfg.data_dir) / "tts"
        have = [v for v in PIPER_VOICES if (tts_dir / f"{v}.onnx").is_file()]
        return bool(have), (f"установлено {len(have)} из {len(PIPER_VOICES)}" if have
                            else "нет Piper-моделей — работает espeak-ng (робот); голоса скачаются при наличии интернета")

    checks.append(_check("Голоса Piper", _piper, fatal=False))

    # 6) шрифты
    def _fonts():
        b, r = Path(ctx.renderer.font_bold), Path(ctx.renderer.font_regular)
        ok = b.is_file() and r.is_file()
        return ok, f"{b.name}, {r.name}"

    checks.append(_check("Шрифты", _fonts))

    # 7) диск
    def _disk():
        free = shutil.disk_usage(str(ctx.cfg.data_dir)).free
        need_gb = float(ctx.cfg.get("max_disk_gb") or 10)
        ok = free >= need_gb * 1024 ** 3
        return ok, f"свободно {free / 1024 ** 3:.1f} ГБ (порог {need_gb:g} ГБ)"

    checks.append(_check("Свободное место", _disk))

    # 8) отчёт установки
    def _report():
        from .bootstrap import load_report

        rep = load_report(ctx.cfg.data_dir)
        comps = rep.get("components") or []
        return bool(comps), f"{len(comps)} компонентов · итого {rep.get('total_h', '—')} · {rep.get('generated_at', '—')}"

    checks.append(_check("Отчёт установки", _report, fatal=False))

    # 9) каталоги
    def _cats():
        from . import categories

        leaves = categories.leaves()
        cur = categories.leaf_for(str(ctx.cfg.get("catalog") or ""))
        return len(leaves) >= 25, f"{len(leaves)} листьев · выбран «{cur.get('label')}»"

    checks.append(_check("Каталоги", _cats))

    # 10) настройки
    def _cfg():
        bad = []
        for key in ("tts_engine", "visual_mode", "animation", "publish_mode", "shorts_duration_s", "long_duration_min"):
            if key not in ctx.cfg.data:
                bad.append(key)
        return (not bad), "ключи на месте" if not bad else "нет ключей: " + ", ".join(bad)

    checks.append(_check("Настройки", _cfg))

    # 11) нормализация речи
    def _norm():
        from . import textnorm

        out = textnorm.normalize("В 2015 году вышло 2 млн копий, 100% игроков — 3,5 км/ч.")
        digits = any(ch.isdigit() for ch in out)
        return (not digits) and "две тысячи пятнадцатый" in out, out[:90]

    checks.append(_check("Текст для озвучки", _norm))

    # 12) анимации
    def _anim():
        from . import animations

        styles = {animations.pick(i) for i in range(len(animations.STYLES))}
        return styles == set(animations.STYLES), f"{len(animations.STYLES)} стилей: {', '.join(animations.STYLES)}"

    checks.append(_check("Анимации из картинок", _anim))

    # 13) база, панель, YouTube
    def _store():
        n = ctx.store.count_videos()
        token = Path(ctx.cfg.data_dir) / "panel_token.txt"
        return True, f"база читается, роликов: {n} · токен панели: {'есть' if token.is_file() else 'появится при запуске'}"

    checks.append(_check("База и панель", _store))

    def _yt():
        st = ctx.yt.status()
        return bool(st.get("connected")), ("подключен" if st.get("connected") else "не подключен (подключается в панели)")

    checks.append(_check("YouTube", _yt, fatal=False))

    # 14) рендер: последний ролик декодируется
    def _last_video():
        vs = [v for v in ctx.store.list_videos(limit=5) if v.get("path") and Path(v["path"]).is_file()]
        if not vs:
            return True, "роликов ещё нет — проверю после первого рендера"
        v = vs[0]
        ok = ctx.ffmpeg.decode_check(v["path"])
        return ok, f"{Path(v['path']).name}: декодирование {'ок' if ok else 'с ошибкой'}"

    checks.append(_check("Последний ролик", _last_video))

    ok_all = all(c["ok"] for c in checks if c.get("fatal", True))
    return {"ok": ok_all, "checks": checks, "at": time.strftime("%Y-%m-%d %H:%M:%S")}


def format_text(report: dict[str, Any]) -> str:
    """Текстовый отчёт для консоли (`doctor`)."""
    lines = ["Самопроверка YouTube Studio:", ""]
    for c in report.get("checks") or []:
        if c["ok"]:
            mark = "OK "
        else:
            mark = "!! " if c.get("fatal", True) else "-- "  # информационная проверка
        lines.append(f"  {mark} {c['name']:<24} {c['detail']}")
    lines.append("")
    lines.append("Итог: " + ("всё в порядке" if report.get("ok") else "есть замечания (см. строки с «!!»)"))
    return "\n".join(lines)