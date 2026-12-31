"""Окно установки YouTube Studio (tkinter) — «как в других программах».

Отдельное окно: шаги установки, прогресс-бар, живой лог и отчёт «что · сколько · куда»,
после чего студия запускается сама, а панель открывается в браузере.

Работает на чистом Python (только стандартная библиотека): его можно запустить ещё до
установки пакетов — `python -m youtube_studio gui` или двойной клик по start.bat.

Если tkinter в системе нет (например, на Linux без python3-tk) — тот же сценарий
идёт в консоли: создать .venv → поставить всё → запустить студию.
"""
from __future__ import annotations

import argparse
import json
import os
import queue
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = PROJECT_ROOT / "data"
DEFAULT_PORT = 8780

# Шаги, которые видит пользователь в окне (ключ → подпись, диапазон прогресс-бара, %)
STAGES: list[tuple[str, str, int, int]] = [
    ("python", "Python и окружение", 2, 8),
    ("venv", "Виртуальное окружение .venv", 8, 16),
    ("pip", "Пакеты для работы (pip)", 16, 56),
    ("report", "Проверка ffmpeg, espeak-ng, шрифтов", 56, 62),
    ("piper", "Русские голоса (Piper)", 62, 90),
    ("update", "Обновление с GitHub", 90, 100),
]
STAGE_SPANS = {key: (lo, hi) for key, _title, lo, hi in STAGES}


# ------------------------------------------------------------------ окружение
def _in_venv() -> bool:
    return sys.prefix != getattr(sys, "base_prefix", sys.prefix)


def venv_python(project_root: Path | str = PROJECT_ROOT) -> Path | None:
    """python внутри .venv (если .venv уже есть)."""
    p = Path(project_root) / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    return p if p.is_file() else None


def ensure_venv(project_root: Path | str = PROJECT_ROOT, log=None) -> Path | None:
    """Создаёт .venv (если его ещё нет) и возвращает путь к python внутри."""
    project_root = Path(project_root)
    py = venv_python(project_root)
    if py:
        return py
    if _in_venv():
        return None  # уже работаем внутри виртуального окружения
    venv_dir = project_root / ".venv"
    try:
        if log:
            log(f"создаю виртуальное окружение {venv_dir} …")
        subprocess.run([sys.executable, "-m", "venv", str(venv_dir)], check=False, timeout=900,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception as exc:  # noqa: BLE001
        if log:
            log(f"! не получилось создать .venv ({exc.__class__.__name__}: {exc})")
        return None
    return venv_python(project_root)


def _install_env() -> dict[str, str]:
    env = dict(os.environ)
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    env["STUDIO_NO_REEXEC"] = "1"
    return env


def _no_window_flag() -> int:
    """CREATE_NO_WINDOW для Windows (чтобы не мелькали чёрные окна консоли)."""
    return 0x08000000 if os.name == "nt" else 0


def install_command(project_root: Path, data_dir: Path, *, force: bool = False, events: bool = True) -> list[str]:
    py = venv_python(project_root) or Path(sys.executable)
    cmd = [str(py), "-m", "youtube_studio", "install", "--data-dir", str(data_dir)]
    if events:
        cmd.append("--events")
    if force:
        cmd.append("--force")
    return cmd


def studio_command(project_root: Path, data_dir: Path, *, port: int = DEFAULT_PORT, demo: bool = False) -> list[str]:
    """Команда запуска студии (панель + автономный конвейер)."""
    py = venv_python(project_root) or Path(sys.executable)
    cmd = [str(py), "-m", "youtube_studio", "run", "--data-dir", str(data_dir), "--port", str(int(port)), "--no-install"]
    if demo:
        cmd.append("--demo")
    return cmd


def launch_studio(project_root: Path, data_dir: Path, *, port: int = DEFAULT_PORT,
                  demo: bool = False, log_path: Path | None = None) -> subprocess.Popen:
    """Запускает студию отдельным процессом (без консольного окна на Windows)."""
    cmd = studio_command(project_root, data_dir, port=port, demo=demo)
    data_dir = Path(data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    log_path = Path(log_path or (data_dir / "studio.log"))
    logf = open(log_path, "a", encoding="utf-8")  # noqa: SIM115 — файл живёт до конца процесса
    kwargs: dict[str, Any] = dict(cwd=str(project_root), stdout=logf, stderr=subprocess.STDOUT,
                                  stdin=subprocess.DEVNULL, env=_install_env())
    if os.name == "nt":
        kwargs["creationflags"] = _no_window_flag() | 0x00000200  # CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
        kwargs["close_fds"] = True
    else:
        kwargs["start_new_session"] = True
    return subprocess.Popen(cmd, **kwargs)


def read_token(data_dir: Path | str) -> str:
    try:
        return (Path(data_dir) / "panel_token.txt").read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def wait_panel(port: int, token: str = "", timeout: float = 45.0) -> bool:
    """Ждём, пока панель начнёт отвечать по http://127.0.0.1:port."""
    url = f"http://127.0.0.1:{int(port)}/api/state?since=0" + (f"&k={token}" if token else "")
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(url, timeout=2.5) as resp:
                if resp.status == 200:
                    return True
        except Exception:  # noqa: BLE001 — порт ещё не поднялся
            pass
        time.sleep(0.5)
    return False


def wait_token(data_dir: Path | str, timeout: float = 20.0) -> str:
    t0 = time.time()
    while time.time() - t0 < timeout:
        token = read_token(data_dir)
        if token:
            return token
        time.sleep(0.3)
    return ""


# ------------------------------------------------------------------ лёгкий install (JSON-события)
def cmd_install_light(argv: list[str] | None = None) -> int:
    """`python -m youtube_studio install [--events]` — работает на чистом Python (до установки пакетов)."""
    ap = argparse.ArgumentParser(prog="youtube_studio install", description="поставить всё нужное")
    ap.add_argument("--data-dir", default=str(DEFAULT_DATA_DIR))
    ap.add_argument("--force", action="store_true", help="пересобрать отчёт (заново проверить установку)")
    ap.add_argument("--events", action="store_true", help="печатать события JSON (для окна установки)")
    ap.add_argument("--no-network", action="store_true", help="не пробовать скачивать голоса Piper")
    ap.add_argument("--no-piper", action="store_true", help="пропустить голоса Piper")
    a = ap.parse_args(argv)

    from . import bootstrap

    events = bool(a.events)

    def emit(ev: dict[str, Any]) -> None:
        print(json.dumps(ev, ensure_ascii=False), flush=True)

    report = bootstrap.ensure_ready(
        PROJECT_ROOT, Path(a.data_dir).resolve(), quiet=events, force=bool(a.force),
        network=not a.no_network, piper=not a.no_piper, piper_want=None, piper_timeout=600.0,
        on_event=emit if events else None,
    )
    ok = bool(report.get("ok"))
    if events:
        print(json.dumps({"kind": "done", "ok": ok}, ensure_ascii=False), flush=True)
        return 0 if ok else 1
    bootstrap.print_report(report)
    print(f"  Отчёт сохранён: {Path(a.data_dir) / 'install_report.json'}")
    return 0 if ok else 1


# ------------------------------------------------------------------ консольный запасной путь
def console_fallback(data_dir: Path | str | None = None, *, port: int = DEFAULT_PORT, demo: bool = False,
                     no_launch: bool = False) -> int:
    """Без tkinter: .venv → установка → запуск студии (процесс заменяется на студию)."""
    data_dir = Path(data_dir or DEFAULT_DATA_DIR).resolve()

    def clog(text: str) -> None:
        print(f"  {text}", flush=True)

    py = ensure_venv(PROJECT_ROOT, log=clog)
    target = py or Path(sys.executable)
    if not py:
        print("  .venv не создан — пробую поставить пакеты в системный Python", flush=True)
    print("Ставлю всё нужное (пакеты, ffmpeg, espeak-ng, голоса) — это один раз, 1–3 минуты…", flush=True)
    rc = subprocess.run([str(target), "-m", "youtube_studio", "install", "--data-dir", str(data_dir)],
                        cwd=str(PROJECT_ROOT), env=_install_env()).returncode
    if rc != 0:
        print("  Установка сообщила об ошибке (см. выше) — пробую запустить студию как есть.", flush=True)
    if no_launch:
        return rc
    cmd = studio_command(PROJECT_ROOT, data_dir, port=port, demo=demo)
    os.chdir(PROJECT_ROOT)
    try:
        os.execve(str(target), cmd, _install_env())
    except Exception as exc:  # noqa: BLE001
        print(f"Не удалось запустить студию: {exc}", flush=True)
        return 1
    return 0


# ------------------------------------------------------------------ окно (tkinter)
def run_gui(*, data_dir: Path | str | None = None, port: int = DEFAULT_PORT, demo: bool = False,
            force: bool = False, no_launch: bool = False) -> int:
    """Открывает окно установки и запуска. Без tkinter — уходит в консольный сценарий."""
    try:
        import tkinter as tk
        from tkinter import ttk
    except Exception as exc:  # noqa: BLE001
        print(f"Окно установки недоступно (нет tkinter: {exc}).")
        print("Запускаю установку в консоли — ничего нажимать не нужно.")
        return console_fallback(data_dir, port=port, demo=demo, no_launch=no_launch)

    data_dir = Path(data_dir or DEFAULT_DATA_DIR).resolve()
    _enable_dpi()
    root = tk.Tk()
    app = _App(root, data_dir=data_dir, port=int(port), demo=bool(demo), force=bool(force), no_launch=bool(no_launch))
    try:
        root.mainloop()
    except KeyboardInterrupt:
        pass
    return 0


def _enable_dpi() -> None:
    """Чёткий текст на HiDPI-экранах Windows (на других ОС — тихо пропускаем)."""
    if os.name != "nt":
        return
    try:
        import ctypes

        ctypes.windll.shcore.SetProcessDpiAwareness(1)  # type: ignore[attr-defined]
    except Exception:  # noqa: BLE001
        try:
            import ctypes

            ctypes.windll.user32.SetProcessDPIAware()  # type: ignore[attr-defined]
        except Exception:  # noqa: BLE001
            pass


# Палитра — та же чёрная тема, что у панели («стиль ~2015», тёмный фон)
BG = "#000000"
CARD = "#101010"
LINE = "#2e2e2e"
TXT = "#f1f1f1"
MUTED = "#9aa0a6"
ACC = "#cc0000"
OK = "#5ddc7a"
WARN = "#f2c14e"
ERR = "#ff8a80"
LINK = "#8ab4f8"
FIELD = "#0b0b0b"

MARK = {"wait": "○", "run": "◐", "ok": "✓", "fail": "!"}
MARK_COLOR = {"wait": MUTED, "run": WARN, "ok": OK, "fail": ERR}


class _App:
    def __init__(self, root: Any, *, data_dir: Path, port: int, demo: bool, force: bool, no_launch: bool) -> None:
        import tkinter as tk
        from tkinter import ttk

        self.tk = tk
        self.ttk = ttk
        self.root = root
        self.data_dir = Path(data_dir)
        self.port = int(port)
        self.demo = bool(demo)
        self.force = bool(force)
        self.no_launch = bool(no_launch)
        self.q: "queue.Queue[dict[str, Any]]" = queue.Queue()
        self.busy = False
        self.url = ""
        self.studio: subprocess.Popen | None = None
        self.report: dict[str, Any] | None = None
        self.stage_state: dict[str, str] = {key: "wait" for key, _t, _l, _h in STAGES}
        self.stage_detail: dict[str, str] = {key: "" for key, _t, _l, _h in STAGES}

        self.family = "Segoe UI"
        try:
            from tkinter import font as tkfont

            self.family = tkfont.nametofont("TkDefaultFont").actual("family") or "Segoe UI"
        except Exception:  # noqa: BLE001
            self.family = "Segoe UI"

        root.title("YouTube Studio — установка и запуск")
        root.configure(bg=BG)
        root.geometry("800x680")
        root.minsize(700, 560)
        self._center(root)

        self._style(ttk)
        self._build()
        root.protocol("WM_DELETE_WINDOW", self._on_close)
        root.after(120, self._poll)

    # ---------- построение окна
    def _center(self, root: Any) -> None:
        try:
            root.update_idletasks()
            w, h = 800, 680
            sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
            x, y = max(0, (sw - w) // 2), max(0, (sh - h) // 3)
            root.geometry(f"{w}x{h}+{x}+{y}")
        except Exception:  # noqa: BLE001
            pass

    def _style(self, ttk: Any) -> None:
        style = ttk.Style(self.root)
        try:
            style.theme_use("clam")
        except Exception:  # noqa: BLE001
            pass
        style.configure("TProgressbar", troughcolor="#1a1a1a", background=ACC, bordercolor="#1a1a1a",
                        lightcolor=ACC, darkcolor=ACC, thickness=12)
        style.configure("TButton", background=CARD, foreground=TXT, bordercolor=LINE, lightcolor=LINE,
                        darkcolor=LINE, focuscolor=ACC, padding=(12, 6), font=(self.family, 10))
        style.map("TButton", background=[("disabled", FIELD), ("pressed", "#1c1c1c"), ("active", "#1c1c1c")],
                  foreground=[("disabled", "#555555")])
        style.configure("Acc.TButton", background=ACC, foreground="#ffffff", bordercolor=ACC,
                        lightcolor=ACC, darkcolor=ACC, focuscolor=ACC, padding=(14, 8), font=(self.family, 11, "bold"))
        style.map("Acc.TButton", background=[("disabled", "#5a1010"), ("pressed", "#a30000"), ("active", "#e00000")],
                  foreground=[("disabled", "#c9a0a0")])
        style.configure("Link.TButton", background=FIELD, foreground=LINK, bordercolor=LINE, lightcolor=LINE,
                        darkcolor=LINE, padding=(12, 6), font=(self.family, 10, "bold"))
        style.map("Link.TButton", background=[("disabled", FIELD), ("active", "#111111")],
                  foreground=[("disabled", "#3a4a5a")])
        style.configure("TCheckbutton", background=BG, foreground=MUTED, focuscolor=BG, font=(self.family, 9))
        style.map("TCheckbutton", background=[("active", BG)], foreground=[("disabled", "#444444")])

    def _build(self) -> None:
        tk, ttk = self.tk, self.ttk
        fam = self.family
        outer = tk.Frame(self.root, bg=BG)
        outer.pack(fill="both", expand=True, padx=18, pady=14)

        head = tk.Frame(outer, bg=BG)
        head.pack(fill="x")
        tk.Label(head, text="YouTube Studio", bg=BG, fg=TXT, font=(fam, 17, "bold")).pack(anchor="w")
        tk.Label(head, text="Установка и запуск — всё само: пакеты, ffmpeg, espeak-ng, русские голоса. "
                            "Ничего искать вручную не нужно.",
                 bg=BG, fg=MUTED, font=(fam, 9), justify="left", wraplength=740).pack(anchor="w", pady=(2, 8))
        tk.Frame(outer, bg=LINE, height=2).pack(fill="x", pady=(0, 10))

        # шаги
        steps = tk.Frame(outer, bg=CARD, highlightbackground=LINE, highlightthickness=1)
        steps.pack(fill="x", pady=(0, 10))
        self.step_labels: dict[str, Any] = {}
        for i, (key, title, _lo, _hi) in enumerate(STAGES):
            row = tk.Frame(steps, bg=CARD)
            row.pack(fill="x", padx=12, pady=(8 if i == 0 else 2, 8 if i == len(STAGES) - 1 else 2))
            lbl = tk.Label(row, text=f"{MARK['wait']}  {title}", bg=CARD, fg=MUTED, font=(fam, 10),
                           anchor="w", justify="left")
            lbl.pack(side="left", fill="x", expand=True)
            self.step_labels[key] = lbl

        # прогресс
        prog = tk.Frame(outer, bg=BG)
        prog.pack(fill="x", pady=(0, 10))
        self.bar = ttk.Progressbar(prog, mode="determinate", maximum=100, value=0, length=560)
        self.bar.pack(side="left", fill="x", expand=True)
        self.pct = tk.Label(prog, text="0%", bg=BG, fg=MUTED, font=(fam, 10, "bold"), width=6)
        self.pct.pack(side="right", padx=(8, 0))

        # лог
        self.log = self._make_log(outer, fam)
        self.log.pack(fill="both", expand=True)

        # кнопки
        btns = tk.Frame(outer, bg=BG)
        btns.pack(fill="x", pady=(10, 0))
        self.btn_install = ttk.Button(btns, text="Установить и запустить", style="Acc.TButton",
                                      command=self._start, state="disabled")
        self.btn_install.pack(side="left")
        self.btn_open = ttk.Button(btns, text="Открыть панель", style="Link.TButton",
                                   command=self._open_url, state="disabled")
        self.btn_open.pack(side="left", padx=(8, 0))
        self.btn_stop = ttk.Button(btns, text="Остановить студию", command=self._stop_studio, state="disabled")
        self.btn_stop.pack(side="left", padx=(8, 0))
        self.btn_log = ttk.Button(btns, text="Скопировать лог", style="Link.TButton", command=self._copy_log)
        self.btn_log.pack(side="left", padx=(8, 0))
        self.btn_desktop = ttk.Button(btns, text="Настольная панель", style="Link.TButton",
                                      command=self._open_desktop, state="disabled")
        self.btn_desktop.pack(side="left", padx=(8, 0))
        self.btn_close = ttk.Button(btns, text="Закрыть", command=self._on_close, state="disabled")
        self.btn_close.pack(side="right")

        self.demo_var = tk.BooleanVar(value=self.demo)
        self.chk_demo = ttk.Checkbutton(outer, text="Демо-режим (офлайн-шаблоны, голос espeak-ng, без публикации)",
                                        variable=self.demo_var, command=self._on_demo)
        self.chk_demo.pack(anchor="w", pady=(8, 0))
        self.status = tk.Label(outer, text="Готово к установке", bg=BG, fg=MUTED, font=(fam, 9), anchor="w")
        self.status.pack(fill="x", pady=(6, 0))

        # первый экран: жмём «Установить и запустить» (кнопка активна сразу)
        self._log("YouTube Studio · установка и запуск", "head")
        self._log(f"папка данных: {self.data_dir}", "dim")
        self._log("нажмите «Установить и запустить» — дальше всё произойдёт само.", "dim")
        self._set_busy(False)

    def _make_log(self, parent: Any, fam: str) -> Any:
        from tkinter import scrolledtext

        box = scrolledtext.ScrolledText(parent, height=13, bg=FIELD, fg=TXT, insertbackground=TXT,
                                        relief="flat", bd=0, highlightthickness=1, highlightbackground=LINE,
                                        font=(fam, 9), wrap="word", padx=8, pady=6, state="disabled")
        box.tag_configure("head", foreground=TXT, font=(fam, 10, "bold"))
        box.tag_configure("dim", foreground=MUTED)
        box.tag_configure("ok", foreground=OK)
        box.tag_configure("warn", foreground=WARN)
        box.tag_configure("err", foreground=ERR)
        box.tag_configure("acc", foreground=ACC, font=(fam, 9, "bold"))
        return box

    # ---------- очередь событий из рабочего потока
    def _emit(self, ev: dict[str, Any]) -> None:
        self.q.put(ev)

    def _poll(self) -> None:
        try:
            while True:
                ev = self.q.get_nowait()
                self._apply(ev)
        except queue.Empty:
            pass
        self.root.after(120, self._poll)

    def _apply(self, ev: dict[str, Any]) -> None:
        kind = str(ev.get("kind") or "")
        if kind == "stage":
            self._on_stage(str(ev.get("key") or ""), str(ev.get("status") or ""), str(ev.get("detail") or ""))
        elif kind == "progress":
            self._on_progress(str(ev.get("key") or ""), int(ev.get("done") or 0), ev.get("total"), str(ev.get("label") or ""))
        elif kind == "log":
            text = str(ev.get("text") or "")
            self._log(text, self._log_tag(text))
        elif kind == "report":
            self.report = ev.get("report") if isinstance(ev.get("report"), dict) else None
            self._show_report(self.report or {})
        elif kind == "url":
            url = str(ev.get("url") or "")
            if url:
                self.url = url
                self.btn_open.configure(state="normal")
                self._log(f"панель открыта в браузере: {url}", "ok")
                if ev.get("ok", True):
                    try:
                        webbrowser.open(url)
                    except Exception:  # noqa: BLE001
                        pass
        elif kind == "launched":
            self.btn_stop.configure(state="normal")
            try:
                self.btn_desktop.configure(state="normal")
            except Exception:  # noqa: BLE001
                pass
            self._log("студия запущена. Управлять ею можно в панели или отсюда: «Остановить студию».", "ok")
        elif kind == "error":
            self._log(str(ev.get("text") or "ошибка"), "err")
        elif kind == "worker_done":
            self._set_busy(False)
            if self.url:
                self.status.configure(text="Студия запущена — панель открыта в браузере")
            elif self.report is not None:
                self.status.configure(text="Установка завершена")

    # ---------- обработчики
    def _on_stage(self, key: str, status: str, detail: str) -> None:
        if key not in self.stage_state:
            # незнакомый шаг — просто пишем в лог
            self._log(f"[{status}] {detail}", self._log_tag(detail))
            return
        self.stage_state[key] = status
        if detail:
            self.stage_detail[key] = detail
        title = next(t for k, t, _l, _h in STAGES if k == key)
        mark = MARK.get(status, "○")
        text = f"{mark}  {title}"
        if detail:
            text += f" — {detail}"
        self.step_labels[key].configure(text=text, fg=MARK_COLOR.get(status, MUTED))
        lo, hi = STAGE_SPANS[key]
        if status == "run":
            self._set_bar(lo, text=f"выполняю: {title}")
            self._indeterminate(True)
        else:
            self._indeterminate(False)
            self._set_bar(hi)

    def _on_progress(self, key: str, done: int, total: Any, label: str) -> None:
        lo, hi = STAGE_SPANS.get(key, STAGE_SPANS["pip"])
        if total:
            frac = max(0.0, min(1.0, float(done) / float(total)))
            self._indeterminate(False)
            self._set_bar(lo + (hi - lo) * frac, text=f"{label}: {int(frac * 100)}%")
        else:
            self._indeterminate(True)

    def _set_bar(self, value: float, text: str = "") -> None:
        try:
            v = max(0.0, min(100.0, float(value)))
            if str(self.bar.cget("mode")) == "determinate":
                self.bar.configure(value=v)
                self.pct.configure(text=f"{int(v)}%")
            if text:
                self.status.configure(text=text)
        except Exception:  # noqa: BLE001
            pass

    def _indeterminate(self, on: bool) -> None:
        try:
            if on:
                if str(self.bar.cget("mode")) != "indeterminate":
                    self.bar.stop()
                    self.bar.configure(mode="indeterminate")
                    self.bar.start(12)
                self.pct.configure(text="…")
            else:
                if str(self.bar.cget("mode")) == "indeterminate":
                    self.bar.stop()
                    self.bar.configure(mode="determinate")
        except Exception:  # noqa: BLE001
            pass

    def _open_desktop(self) -> None:
        """Открывает настольную панель (tkinter-окно) вместо браузера."""
        py = venv_python(PROJECT_ROOT) or Path(sys.executable)
        cmd = [str(py), "-m", "youtube_studio", "desktop", "--data-dir", str(self.data_dir),
               "--port", str(self.port)]
        kwargs: dict[str, Any] = {"cwd": str(PROJECT_ROOT), "env": _install_env(),
                                  "stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL,
                                  "stderr": subprocess.DEVNULL}
        if os.name == "nt":
            kwargs["creationflags"] = _no_window_flag() | 0x00000200  # без консоли, своя группа
        else:
            kwargs["start_new_session"] = True
        try:
            subprocess.Popen(cmd, **kwargs)
            self._log("открыл настольную панель (окно без браузера)", "ok")
        except Exception as exc:  # noqa: BLE001
            self._log(f"не удалось открыть настольную панель: {exc}", "err")

    def _copy_log(self) -> None:
        """Кладёт в буфер обмена хвост лога студии и текст из окна — чтобы ошибку можно было прислать."""
        parts: list[str] = []
        try:
            txt = self.log.get("1.0", "end").strip()
            if txt:
                parts.append("=== окно установки ===\n" + txt)
        except Exception:  # noqa: BLE001
            pass
        try:
            lp = Path(self.data_dir) / "studio.log"
            if lp.is_file():
                lines = lp.read_text(encoding="utf-8", errors="replace").splitlines()
                parts.append(f"=== {lp} (последние {min(80, len(lines))} строк) ===\n" + "\n".join(lines[-80:]))
            else:
                parts.append(f"=== {lp} — файла ещё нет ===")
        except Exception as exc:  # noqa: BLE001
            parts.append(f"=== лог студии не прочитан: {exc} ===")
        text = "\n\n".join(parts)
        try:
            self.root.clipboard_clear()
            self.root.clipboard_append(text)
            self.root.update()
            self._log("лог скопирован в буфер обмена — вставьте его в чат (Ctrl+V)", "ok")
            try:
                self.status.configure(text="лог скопирован в буфер обмена")
            except Exception:  # noqa: BLE001
                pass
        except Exception as exc:  # noqa: BLE001
            self._log(f"не удалось скопировать в буфер: {exc}", "err")

    def _log(self, text: str, tag: str = "dim") -> None:
        try:
            self.log.configure(state="normal")
            self.log.insert("end", time.strftime("[%H:%M:%S] ") + text + "\n", (tag,))
            # ограничиваем лог, чтобы окно не тормозило
            lines = int(self.log.index("end-1c").split(".")[0])
            if lines > 800:
                self.log.delete("1.0", "100.0")
            self.log.see("end")
            self.log.configure(state="disabled")
        except Exception:  # noqa: BLE001
            pass

    @staticmethod
    def _log_tag(text: str) -> str:
        low = text.lower()
        if low.startswith("error") or "ошибк" in low or "не удалось" in low or "не скачан" in low:
            return "err"
        if low.startswith("warning") or "предупр" in low or "пропущен" in low or "!" == low[:1]:
            return "warn"
        return "dim"

    def _show_report(self, report: dict[str, Any]) -> None:
        comps = report.get("components") or []
        self._log("— что установлено · сколько · куда —", "head")
        for c in comps:
            name = str(c.get("name") or "")
            ver = str(c.get("version") or "")
            size = str(c.get("size_h") or "—")
            where = str(c.get("where") or "")
            if len(where) > 44:
                where = "…" + where[-43:]
            status = str(c.get("status") or "")
            ok = any(w in status for w in ("готово", "установлен", "найден", "используется", "уже установлен", "скачан"))
            self._log(f"{name} · {ver} · {size} · {where} · {status}", "ok" if ok else "warn")
        self._log(f"итого места под компоненты: {report.get('total_h', '—')} · свободно на диске: {report.get('disk_free_h', '?')}", "acc")
        self._log(f"данные: {report.get('data_dir', '')}", "dim")
        self._set_bar(94)

    # ---------- кнопки
    def _on_demo(self) -> None:
        self.demo = bool(self.demo_var.get())

    def _start(self) -> None:
        if self.busy:
            return
        self.demo = bool(self.demo_var.get())
        self._set_busy(True)
        self._log("начинаю установку: сначала .venv, потом пакеты, ffmpeg, espeak-ng, голоса…", "head")
        t = threading.Thread(target=self._worker, daemon=True)
        t.start()

    def _open_url(self) -> None:
        if self.url:
            try:
                webbrowser.open(self.url)
            except Exception:  # noqa: BLE001
                self._log(f"не удалось открыть браузер — откройте ссылку вручную: {self.url}", "warn")

    def _stop_studio(self) -> None:
        def run() -> None:
            py = venv_python(PROJECT_ROOT) or Path(sys.executable)
            cmd = [str(py), "-m", "youtube_studio", "stop", "--data-dir", str(self.data_dir)]
            try:
                out = subprocess.run(cmd, cwd=str(PROJECT_ROOT), capture_output=True, text=True, timeout=30,
                                     env=_install_env())
                self._emit({"kind": "log", "text": (out.stdout or out.stderr or "стоп").strip()[:200]})
            except Exception as exc:  # noqa: BLE001
                self._emit({"kind": "error", "text": f"не удалось остановить: {exc}"})
        self._log("останавливаю студию…", "dim")
        threading.Thread(target=run, daemon=True).start()

    def _set_busy(self, busy: bool) -> None:
        self.busy = busy
        try:
            self.btn_install.configure(state="disabled" if busy else "normal")
            self.btn_close.configure(state="disabled" if busy else "normal")
            self.chk_demo.configure(state="disabled" if busy else "normal")
        except Exception:  # noqa: BLE001
            pass

    def _on_close(self) -> None:
        if self.busy:
            self._log("установка ещё идёт — дождитесь окончания (обычно 1–3 минуты).", "warn")
            return
        self.root.destroy()

    # ---------- рабочий поток: venv → установка → запуск студии
    def _worker(self) -> None:
        try:
            # 1) .venv
            py = venv_python(PROJECT_ROOT)
            if py:
                self._emit({"kind": "stage", "key": "venv", "status": "ok", "detail": str(py)})
            elif _in_venv():
                self._emit({"kind": "stage", "key": "venv", "status": "ok", "detail": "уже в виртуальном окружении"})
            else:
                self._emit({"kind": "stage", "key": "venv", "status": "run", "detail": str(PROJECT_ROOT / ".venv")})
                py = ensure_venv(PROJECT_ROOT, log=lambda t: self._emit({"kind": "log", "text": t}))
                if py:
                    self._emit({"kind": "stage", "key": "venv", "status": "ok", "detail": str(py)})
                else:
                    self._emit({"kind": "stage", "key": "venv", "status": "fail", "detail": ".venv не создан — ставлю в системный Python"})
            # 2) установка (пакеты, ffmpeg, espeak-ng, голоса) — отдельный процесс, события читаем построчно
            self._run_install()
            # 2.5) автообновление с GitHub: если вышла новая версия — скачать и установить до запуска
            self._update_step()
            # 3) запуск студии
            if not self.no_launch:
                self._launch_studio()
        except Exception as exc:  # noqa: BLE001
            self._emit({"kind": "error", "text": f"{exc.__class__.__name__}: {exc}"})
        finally:
            self._emit({"kind": "worker_done"})

    def _run_install(self) -> None:
        cmd = install_command(PROJECT_ROOT, self.data_dir, force=self.force, events=True)
        self._emit({"kind": "log", "text": "устанавливаю (пакеты, ffmpeg, espeak-ng, русские голоса)…", "dim": True})
        try:
            proc = subprocess.Popen(cmd, cwd=str(PROJECT_ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                    text=True, encoding="utf-8", errors="replace", bufsize=1, env=_install_env(),
                                    creationflags=_no_window_flag())
        except Exception as exc:  # noqa: BLE001
            self._emit({"kind": "error", "text": f"не удалось запустить установку: {exc}"})
            return
        for raw in proc.stdout or []:
            line = raw.strip()
            if not line:
                continue
            if line.startswith("{"):
                try:
                    ev = json.loads(line)
                except Exception:  # noqa: BLE001
                    ev = None
                if isinstance(ev, dict) and ev.get("kind"):
                    self._emit(ev)
                    continue
            self._emit({"kind": "log", "text": line})
        try:
            rc = proc.wait(timeout=60)
        except Exception:  # noqa: BLE001
            rc = -1
        self._emit({"kind": "log", "text": f"установка завершилась (код {rc})", "dim": True})

    def _update_step(self) -> None:
        """Автообновление: проверяем GitHub, скачиваем новый архив и ставим его (перезапуск — уже студии)."""
        from . import updater

        self._emit({"kind": "stage", "key": "update", "status": "run", "detail": "проверяю GitHub…"})
        try:
            st = updater.run_once(PROJECT_ROOT, self.data_dir, apply=True, restart=False, timeout=10.0)
        except Exception as exc:  # noqa: BLE001
            self._emit({"kind": "stage", "key": "update", "status": "fail",
                        "detail": f"не проверить ({exc.__class__.__name__})"})
            return
        if st.get("applied"):
            self._emit({"kind": "stage", "key": "update", "status": "ok",
                        "detail": f"установлена версия {st['applied']}"})
            self._emit({"kind": "log", "text": f"обновление: установлена версия {st['applied']} — запускаю её", "dim": True})
        elif st.get("available"):
            self._emit({"kind": "stage", "key": "update", "status": "fail",
                        "detail": str(st.get("last_error") or "не скачалось")[:60]})
        else:
            self._emit({"kind": "stage", "key": "update", "status": "ok",
                        "detail": f"уже последняя ({st.get('current')})"})

    def _launch_studio(self) -> None:
        self._emit({"kind": "log", "text": "запускаю студию и панель…", "dim": True})
        try:
            self.studio = launch_studio(PROJECT_ROOT, self.data_dir, port=self.port, demo=self.demo)
        except Exception as exc:  # noqa: BLE001
            self._emit({"kind": "error", "text": f"не удалось запустить студию: {exc}"})
            return
        # Студия могла занять соседний порт (если 8780 держал старый экземпляр) —
        # фактический порт она пишет в data/run_args.json.
        port = self.port
        for _ in range(60):  # до 30 с: студия пишет фактический порт в run_args.json
            try:
                ra = json.loads((self.data_dir / "run_args.json").read_text(encoding="utf-8"))
                if int(ra.get("port") or 0):
                    port = int(ra["port"])
                    break
            except Exception:  # noqa: BLE001
                pass
            time.sleep(0.5)
        token = wait_token(self.data_dir, timeout=30.0)
        url = f"http://127.0.0.1:{port}/?k={token}"
        ok = wait_panel(port, token, timeout=60.0)
        self._emit({"kind": "url", "url": url, "ok": ok})
        if ok:
            self._emit({"kind": "launched"})
        else:
            self._emit({"kind": "error", "text": "панель не ответила за 60 с — нажмите «Скопировать лог» и пришлите текст, "
                                               "либо откройте data/studio.log. Ключ панели: data/panel_token.txt. "
                                               "Другой порт: start.bat --port 8781"})


# ------------------------------------------------------------------ точка входа для `python -m youtube_studio gui`
def cmd_gui_light(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="youtube_studio gui", description="окно установки и запуска YouTube Studio")
    ap.add_argument("--data-dir", default=str(DEFAULT_DATA_DIR))
    ap.add_argument("--demo", action="store_true", help="демо-режим: офлайн, без публикации")
    ap.add_argument("--port", type=int, default=DEFAULT_PORT)
    ap.add_argument("--no-launch", action="store_true", help="только установить, не запускать студию")
    ap.add_argument("--force", action="store_true", help="пересобрать отчёт установки заново")
    a = ap.parse_args(argv)
    return run_gui(data_dir=a.data_dir, port=int(a.port or DEFAULT_PORT), demo=bool(a.demo),
                   force=bool(a.force), no_launch=bool(a.no_launch))


def main(argv: list[str] | None = None) -> int:
    """Лёгкий вход для __main__: gui / install работают на чистом Python до установки пакетов."""
    argv = list(sys.argv[1:] if argv is None else argv)
    cmd = argv[0] if argv else "gui"
    rest = argv[1:]
    if cmd == "gui":
        return cmd_gui_light(rest)
    if cmd == "install":
        return cmd_install_light(rest)
    print(f"Неизвестная команда лёгкого запуска: {cmd}. Доступно: gui, install.")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())