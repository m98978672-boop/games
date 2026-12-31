"""Настольное приложение YouTube Studio (tkinter) — панель без браузера.

Запуск:
    python -m youtube_studio desktop
    python -m youtube_studio desktop --port 8780 --data-dir data

Окно общается с локальной панелью студии (http://127.0.0.1:<port>) по тому же
HTTP API, что и браузерная версия, но выглядит как обычное окно Windows: без
адресной строки, вкладок и панели браузера. Если студия ещё не запущена, окно
запустит её само (кнопка «Запустить студию»).

Вкладки: Обзор, Каталоги, Видео, Комментарии, Деньги, YouTube, Обновление, О программе.

Работает на чистом Python (tkinter + urllib из стандартной библиотеки) — пакеты
студии для самого окна не нужны.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATA_DIR = PROJECT_ROOT / "data"
DEFAULT_PORT = 8780

BG = "#000000"
CARD = "#101010"
FIELD = "#0b0b0b"
TXT = "#e5e7eb"
MUTED = "#9ca3af"
LINE = "#262626"
ACC = "#cc0000"
OK = "#22c55e"
ERR = "#ef4444"
WARN = "#f59e0b"
LINK = "#8ab4f8"


# ------------------------------------------------------------------ связь с панелью
class PanelError(RuntimeError):
    pass


def read_token(data_dir: Path | str) -> str:
    """Ключ доступа к панели (data/panel_token.txt)."""
    try:
        return (Path(data_dir) / "panel_token.txt").read_text(encoding="utf-8").strip()
    except OSError:
        return ""


class Panel:
    """Минимальный HTTP-клиент локальной панели студии."""

    def __init__(self, port: int = DEFAULT_PORT, token: str = "") -> None:
        self.port = int(port)
        self.token = str(token or "")
        self.base = f"http://127.0.0.1:{self.port}"

    def _url(self, path: str) -> str:
        if not self.token:
            return f"{self.base}{path}"
        sep = "&" if "?" in path else "?"
        return f"{self.base}{path}{sep}k={self.token}"

    def _request(self, path: str, data: bytes | None = None, timeout: float = 6.0) -> Any:
        headers = {"Accept": "application/json"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(self._url(path), data=data, headers=headers,
                                     method="POST" if data is not None else "GET")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode("utf-8", "replace")
            return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as exc:
            body = ""
            try:
                body = exc.read().decode("utf-8", "replace")[:300]
            except Exception:  # noqa: BLE001
                pass
            raise PanelError(f"HTTP {exc.code}: {body or exc.reason}") from exc
        except Exception as exc:  # noqa: BLE001
            raise PanelError(f"{exc.__class__.__name__}: {exc}") from exc

    def get(self, path: str, timeout: float = 6.0) -> Any:
        return self._request(path, None, timeout)

    def post(self, path: str, payload: dict[str, Any] | None = None, timeout: float = 10.0) -> Any:
        return self._request(path, json.dumps(payload or {}, ensure_ascii=False).encode("utf-8"), timeout)

    def alive(self, timeout: float = 1.5) -> bool:
        try:
            return bool(self.get("/health", timeout=timeout).get("ok"))
        except Exception:  # noqa: BLE001
            return False


def _ascii_qr(url: str) -> str:
    """QR-код полублоками ▀▄█ (квадратные «пиксели» в Consolas — сканируется камерой)."""
    try:
        import qrcode  # type: ignore

        qr = qrcode.QRCode(border=2, box_size=1)
        qr.add_data(url)
        qr.make(fit=True)
        m = qr.get_matrix()
        size = len(m)
        rows = []
        for y in range(0, size, 2):
            top = m[y]
            bottom = m[y + 1] if y + 1 < size else [False] * size
            line = []
            for x in range(size):
                t, b = bool(top[x]), bool(bottom[x])
                line.append("█" if t and b else "▀" if t else "▄" if b else " ")
            rows.append("".join(line))
        return "\n".join(rows)
    except Exception:  # noqa: BLE001
        return ""


def _dir_size(path: Path) -> str:
    """Размер папки в человеческом виде."""
    total = 0
    try:
        for root, _dirs, files in os.walk(path):
            for name in files:
                try:
                    total += os.path.getsize(os.path.join(root, name))
                except OSError:
                    pass
    except Exception:  # noqa: BLE001
        pass
    if total <= 0:
        return "—"
    for unit in ("Б", "КБ", "МБ", "ГБ"):
        if total < 1024 or unit == "ГБ":
            return f"{total:.1f} {unit}" if unit != "Б" else f"{int(total)} Б"
        total /= 1024.0
    return f"{total:.1f} ГБ"


VOICE_LABELS = ("Ирина (жен.)", "Денис (муж.)", "Дмитрий (муж.)", "Руслан (муж.)")
VOICE_KEYS = {"Ирина (жен.)": "irina", "Денис (муж.)": "denis", "Дмитрий (муж.)": "dmitri", "Руслан (муж.)": "ruslan"}


# ------------------------------------------------------------------ приложение
class App:
    def __init__(self, root: Any, panel: Panel, data_dir: Path, port: int) -> None:
        self.root = root
        self.panel = panel
        self.data_dir = Path(data_dir)
        self.port = int(port)
        self.last_event_id = -1
        self.videos: list[dict[str, Any]] = []
        self.comments: list[dict[str, Any]] = []
        self.catalogs: list[tuple[str, str]] = []
        self._polling = False
        self._refreshing: set[str] = set()
        self._build()
        self._poll()

    # ---------- построение окна
    def _build(self) -> None:
        import tkinter as tk
        from tkinter import ttk

        self.tk = tk
        self.ttk = ttk
        root = self.root
        root.title("YouTube Studio — настольная панель")
        root.configure(bg=BG)
        root.geometry("1020x720")
        root.minsize(880, 580)

        style = ttk.Style(root)
        try:
            style.theme_use("clam")
        except Exception:  # noqa: BLE001
            pass
        style.configure(".", background=BG, foreground=TXT, fieldbackground=FIELD)
        style.configure("TFrame", background=BG)
        style.configure("Card.TFrame", background=CARD)
        style.configure("TLabel", background=BG, foreground=TXT)
        style.configure("Muted.TLabel", background=BG, foreground=MUTED)
        style.configure("Card.TLabel", background=CARD, foreground=TXT)
        style.configure("CardMuted.TLabel", background=CARD, foreground=MUTED)
        style.configure("Head.TLabel", background=BG, foreground=TXT, font=("Segoe UI", 15, "bold"))
        style.configure("TButton", background=CARD, foreground=TXT, bordercolor=LINE,
                        lightcolor=LINE, darkcolor=LINE, padding=(12, 6))
        style.map("TButton", background=[("disabled", FIELD), ("pressed", "#1c1c1c"), ("active", "#1c1c1c")],
                  foreground=[("disabled", "#555555")])
        style.configure("Acc.TButton", background=ACC, foreground="#ffffff", bordercolor=ACC,
                        lightcolor=ACC, darkcolor=ACC, padding=(12, 6))
        style.map("Acc.TButton", background=[("disabled", "#5a1010"), ("pressed", "#a30000"), ("active", "#e00000")],
                  foreground=[("disabled", "#c9a0a0")])
        style.configure("Link.TButton", background=FIELD, foreground=LINK, bordercolor=LINE,
                        lightcolor=LINE, darkcolor=LINE, padding=(12, 6))
        style.map("Link.TButton", background=[("disabled", FIELD), ("active", "#111111")],
                  foreground=[("disabled", "#3a4a5a")])
        style.configure("TNotebook", background=BG, bordercolor=LINE, tabmargins=(0, 6, 0, 0))
        style.configure("TNotebook.Tab", background=CARD, foreground=MUTED, padding=(16, 8))
        style.map("TNotebook.Tab", background=[("selected", ACC)], foreground=[("selected", "#ffffff")])

        outer = tk.Frame(root, bg=BG)
        outer.pack(fill="both", expand=True, padx=16, pady=12)

        head = tk.Frame(outer, bg=BG)
        head.pack(fill="x")
        tk.Label(head, text="YouTube Studio", bg=BG, fg=TXT, font=("Segoe UI", 16, "bold")).pack(side="left")
        self.lbl_ver = tk.Label(head, text="", bg=BG, fg=MUTED, font=("Segoe UI", 9))
        self.lbl_ver.pack(side="left", padx=(10, 0))
        self.lbl_dot = tk.Label(head, text="●", bg=BG, fg=MUTED, font=("Segoe UI", 12))
        self.lbl_dot.pack(side="right")
        self.lbl_state = tk.Label(head, text="проверяю панель…", bg=BG, fg=MUTED, font=("Segoe UI", 10))
        self.lbl_state.pack(side="right", padx=(0, 8))
        tk.Frame(outer, bg=LINE, height=2).pack(fill="x", pady=(8, 10))

        self.nb = ttk.Notebook(outer)
        self.nb.pack(fill="both", expand=True)
        self.tab_overview = ttk.Frame(self.nb, style="TFrame")
        self.tab_catalogs = ttk.Frame(self.nb, style="TFrame")
        self.tab_videos = ttk.Frame(self.nb, style="TFrame")
        self.tab_comments = ttk.Frame(self.nb, style="TFrame")
        self.tab_money = ttk.Frame(self.nb, style="TFrame")
        self.tab_youtube = ttk.Frame(self.nb, style="TFrame")
        self.tab_update = ttk.Frame(self.nb, style="TFrame")
        self.tab_about = ttk.Frame(self.nb, style="TFrame")
        for name, tab in (("Обзор", self.tab_overview), ("Каталоги", self.tab_catalogs),
                          ("Видео", self.tab_videos), ("Комментарии", self.tab_comments),
                          ("Деньги", self.tab_money), ("YouTube", self.tab_youtube),
                          ("Обновление", self.tab_update), ("О программе", self.tab_about)):
            self.nb.add(tab, text=name)
        self.nb.bind("<<NotebookTabChanged>>", self._on_tab)

        self._build_overview()
        self._build_catalogs()
        self._build_videos()
        self._build_comments()
        self._build_money()
        self._build_youtube()
        self._build_update()
        self._build_about()

    def _build_overview(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_overview
        card = tk.Frame(tab, bg=CARD, highlightbackground=LINE, highlightthickness=1)
        card.pack(fill="x", padx=12, pady=(12, 8))
        self.lbl_stats = tk.Label(card, text="—", bg=CARD, fg=TXT, font=("Segoe UI", 10), justify="left", anchor="w")
        self.lbl_stats.pack(fill="x", padx=12, pady=(10, 2))
        self.lbl_catalog = tk.Label(card, text="—", bg=CARD, fg=MUTED, font=("Segoe UI", 9), justify="left", anchor="w")
        self.lbl_catalog.pack(fill="x", padx=12, pady=(0, 2))
        self.lbl_engines = tk.Label(card, text="—", bg=CARD, fg=MUTED, font=("Segoe UI", 9), justify="left", anchor="w")
        self.lbl_engines.pack(fill="x", padx=12, pady=(0, 10))

        btns = tk.Frame(tab, bg=BG)
        btns.pack(fill="x", padx=12, pady=(0, 8))
        self.btn_start = ttk.Button(btns, text="Старт", style="Acc.TButton",
                                    command=lambda: self._control("start"))
        self.btn_start.pack(side="left")
        self.btn_stop = ttk.Button(btns, text="Стоп", command=lambda: self._control("stop"))
        self.btn_stop.pack(side="left", padx=(8, 0))
        self.btn_make = ttk.Button(btns, text="Сделать видео", command=lambda: self._control("produce"))
        self.btn_make.pack(side="left", padx=(8, 0))
        self.btn_launch = ttk.Button(btns, text="Запустить студию", style="Link.TButton",
                                     command=self.start_studio, state="disabled")
        self.btn_launch.pack(side="left", padx=(8, 0))
        self.btn_browser = ttk.Button(btns, text="Открыть в браузере", style="Link.TButton",
                                      command=self._open_browser, state="disabled")
        self.btn_browser.pack(side="left", padx=(8, 0))
        self.btn_quit = ttk.Button(btns, text="Выйти", command=self._on_close)
        self.btn_quit.pack(side="right")

        self.log = tk.Text(tab, bg=FIELD, fg=TXT, insertbackground=TXT, relief="flat", bd=0,
                           highlightthickness=1, highlightbackground=LINE, font=("Consolas", 9),
                           wrap="word", padx=8, pady=6, state="disabled")
        self.log.pack(fill="both", expand=True, padx=12, pady=(0, 12))
        self.log.tag_configure("ok", foreground=OK)
        self.log.tag_configure("err", foreground=ERR)
        self.log.tag_configure("warn", foreground=WARN)
        self.log.tag_configure("dim", foreground=MUTED)

    def _build_catalogs(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_catalogs
        self.lbl_cat_cur = tk.Label(tab, text="текущая тема: —", bg=BG, fg=MUTED, font=("Segoe UI", 9), anchor="w")
        self.lbl_cat_cur.pack(fill="x", padx=12, pady=(12, 6))
        box = tk.Frame(tab, bg=BG)
        box.pack(fill="both", expand=True, padx=12)
        self.lb_cat = tk.Listbox(box, bg=FIELD, fg=TXT, selectbackground=ACC, selectforeground="#ffffff",
                                 relief="flat", highlightthickness=1, highlightbackground=LINE,
                                 font=("Segoe UI", 10), exportselection=False, activestyle="none")
        sb = tk.Scrollbar(box, orient="vertical", command=self.lb_cat.yview)
        self.lb_cat.configure(yscrollcommand=sb.set)
        self.lb_cat.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        btns = tk.Frame(tab, bg=BG)
        btns.pack(fill="x", padx=12, pady=10)
        ttk.Button(btns, text="Выбрать тему", style="Acc.TButton", command=self._catalog_select).pack(side="left")
        ttk.Button(btns, text="Сделать видео по теме", command=self._catalog_make).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Обновить список", style="Link.TButton", command=self.refresh_catalogs).pack(side="left", padx=(8, 0))

    def _build_videos(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_videos
        self.lbl_videos = tk.Label(tab, text="роликов: —", bg=BG, fg=MUTED, font=("Segoe UI", 9), anchor="w")
        self.lbl_videos.pack(fill="x", padx=12, pady=(12, 6))
        box = tk.Frame(tab, bg=BG)
        box.pack(fill="both", expand=True, padx=12)
        self.lb_videos = tk.Listbox(box, bg=FIELD, fg=TXT, selectbackground=ACC, selectforeground="#ffffff",
                                    relief="flat", highlightthickness=1, highlightbackground=LINE,
                                    font=("Segoe UI", 10), exportselection=False, activestyle="none")
        sb = tk.Scrollbar(box, orient="vertical", command=self.lb_videos.yview)
        self.lb_videos.configure(yscrollcommand=sb.set)
        self.lb_videos.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        btns = tk.Frame(tab, bg=BG)
        btns.pack(fill="x", padx=12, pady=10)
        ttk.Button(btns, text="Обновить", style="Acc.TButton", command=self.refresh_videos).pack(side="left")
        ttk.Button(btns, text="Открыть файл", command=self._video_open).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Перезалить", command=self._video_reupload).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Удалить", command=self._video_delete).pack(side="left", padx=(8, 0))

    def _build_comments(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_comments
        self.lbl_comments = tk.Label(tab, text="комментариев: —", bg=BG, fg=MUTED, font=("Segoe UI", 9), anchor="w")
        self.lbl_comments.pack(fill="x", padx=12, pady=(12, 6))
        box = tk.Frame(tab, bg=BG)
        box.pack(fill="both", expand=True, padx=12)
        self.lb_comments = tk.Listbox(box, bg=FIELD, fg=TXT, selectbackground=ACC, selectforeground="#ffffff",
                                      relief="flat", highlightthickness=1, highlightbackground=LINE,
                                      font=("Segoe UI", 10), exportselection=False, activestyle="none")
        sb = tk.Scrollbar(box, orient="vertical", command=self.lb_comments.yview)
        self.lb_comments.configure(yscrollcommand=sb.set)
        self.lb_comments.pack(side="left", fill="both", expand=True)
        sb.pack(side="right", fill="y")
        btns = tk.Frame(tab, bg=BG)
        btns.pack(fill="x", padx=12, pady=10)
        ttk.Button(btns, text="Обновить", style="Acc.TButton", command=self.refresh_comments).pack(side="left")
        ttk.Button(btns, text="Проверить новые", command=lambda: self._comments_action("comments/check")).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Ответить всем", command=lambda: self._comments_action("comments/reply_all")).pack(side="left", padx=(8, 0))

    def _build_money(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_money
        self.lbl_money = tk.Label(tab, text="всего: —", bg=BG, fg=TXT, font=("Segoe UI", 13, "bold"), anchor="w")
        self.lbl_money.pack(fill="x", padx=12, pady=(12, 2))
        self.lbl_payout = tk.Label(tab, text="", bg=BG, fg=MUTED, font=("Segoe UI", 9), justify="left", anchor="w")
        self.lbl_payout.pack(fill="x", padx=12, pady=(0, 8))
        row = tk.Frame(tab, bg=BG)
        row.pack(fill="x", padx=12, pady=(0, 8))
        self.en_amount = ttk.Entry(row, width=12)
        self.en_amount.pack(side="left")
        self.en_note = ttk.Entry(row, width=40)
        self.en_note.pack(side="left", padx=(8, 0))
        self.en_note.insert(0, "выплата AdSense")
        ttk.Button(row, text="Добавить", style="Acc.TButton", command=self._money_add).pack(side="left", padx=(8, 0))
        ttk.Button(row, text="Обновить", style="Link.TButton", command=self.refresh_money).pack(side="left", padx=(8, 0))
        self.txt_money = tk.Text(tab, bg=FIELD, fg=TXT, relief="flat", bd=0, highlightthickness=1,
                                 highlightbackground=LINE, font=("Consolas", 9), wrap="word",
                                 padx=8, pady=6, state="disabled")
        self.txt_money.pack(fill="both", expand=True, padx=12, pady=(0, 12))

    def _build_youtube(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_youtube
        self.lbl_yt = tk.Label(tab, text="YouTube: проверяю…", bg=BG, fg=TXT, font=("Segoe UI", 10),
                               justify="left", anchor="w")
        self.lbl_yt.pack(fill="x", padx=12, pady=(12, 4))
        self.lbl_yt_hint = tk.Label(tab, text="", bg=BG, fg=MUTED, font=("Segoe UI", 9),
                                    justify="left", anchor="w", wraplength=940)
        self.lbl_yt_hint.pack(fill="x", padx=12, pady=(0, 8))
        btns = tk.Frame(tab, bg=BG)
        btns.pack(fill="x", padx=12)
        ttk.Button(btns, text="Мастер: подключить по шагам", style="Acc.TButton",
                   command=self._yt_wizard).pack(side="left")
        ttk.Button(btns, text="Подключить на компьютере", style="Acc.TButton",
                   command=lambda: self._yt_connect("localhost")).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Подключить с телефона (код)", style="Acc.TButton",
                   command=self._yt_device).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Подключить с телефона (QR)", command=lambda: self._yt_connect("lan")).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Открыть ссылку", style="Link.TButton", command=self._yt_open).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Скопировать ссылку", style="Link.TButton", command=self._yt_copy).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Отключить", command=self._yt_disconnect).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Проверить статус", style="Link.TButton", command=self.refresh_youtube).pack(side="left", padx=(8, 0))
        btns2 = tk.Frame(tab, bg=BG)
        btns2.pack(fill="x", padx=12, pady=(8, 0))
        ttk.Button(btns2, text="Google Cloud Console", style="Link.TButton",
                   command=self._yt_console).pack(side="left")
        ttk.Button(btns2, text="Папка программы", style="Link.TButton",
                   command=lambda: self._open_path(PROJECT_ROOT)).pack(side="left", padx=(8, 0))
        ttk.Button(btns2, text="Взять JSON из «Загрузок»", style="Link.TButton",
                   command=self._yt_take_downloads).pack(side="left", padx=(8, 0))
        ttk.Button(btns2, text="Выбрать файл…", style="Link.TButton",
                   command=self._yt_pick_file).pack(side="left", padx=(8, 0))
        ttk.Button(btns2, text="Вставить JSON из буфера", style="Link.TButton",
                   command=self._yt_paste_json).pack(side="left", padx=(8, 0))
        ttk.Button(btns2, text="Проверить client_secret.json", style="Link.TButton",
                   command=self.refresh_youtube).pack(side="left", padx=(8, 0))
        self.txt_yt = tk.Text(tab, bg=FIELD, fg=TXT, relief="flat", bd=0, highlightthickness=1,
                              highlightbackground=LINE, font=("Consolas", 9), wrap="word",
                              padx=8, pady=6, state="disabled")
        self.txt_yt.pack(fill="both", expand=True, padx=12, pady=(10, 8))
        paste = tk.Frame(tab, bg=BG)
        paste.pack(fill="x", padx=12, pady=(0, 10))
        tk.Label(paste, text="Адрес от Google:", bg=BG, fg=MUTED,
                 font=("Segoe UI", 9)).pack(side="left")
        self.ent_yt_url = ttk.Entry(paste)
        self.ent_yt_url.pack(side="left", fill="x", expand=True, padx=(8, 8))
        ttk.Button(paste, text="Завершить вход по коду", style="Acc.TButton",
                   command=self._yt_finish_text).pack(side="left")
        self.yt_url = ""
        self._yt_host = "localhost"
        self._yt_poll_deadline = 0.0
        self._yt_polling = False
        self._yt_guide: dict[str, Any] = {}

    def _build_about(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_about
        self.lbl_about = tk.Label(tab, text="считаю, что где лежит…", bg=BG, fg=TXT, font=("Segoe UI", 9),
                                  justify="left", anchor="w", wraplength=940)
        self.lbl_about.pack(fill="x", padx=12, pady=(12, 8))
        btns = tk.Frame(tab, bg=BG)
        btns.pack(fill="x", padx=12)
        ttk.Button(btns, text="Обновить", style="Acc.TButton", command=self.refresh_about).pack(side="left")
        ttk.Button(btns, text="Открыть папку программы", style="Link.TButton",
                   command=lambda: self._open_path(PROJECT_ROOT)).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Открыть папку данных", style="Link.TButton",
                   command=lambda: self._open_path(self.data_dir)).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Проверить голос", style="Link.TButton", command=self._voice_test).pack(side="left", padx=(8, 0))
        ttk.Button(btns, text="Удалить всё…", style="Link.TButton", command=self._uninstall_all).pack(side="left", padx=(8, 0))
        row = tk.Frame(tab, bg=BG)
        row.pack(fill="x", padx=12, pady=(8, 0))
        tk.Label(row, text="Русский голос Piper:", bg=BG, fg=MUTED, font=("Segoe UI", 9)).pack(side="left")
        self.cmb_voice = ttk.Combobox(row, values=list(VOICE_LABELS), state="readonly", width=18)
        self.cmb_voice.current(0)
        self.cmb_voice.pack(side="left", padx=(8, 0))
        ttk.Button(row, text="Скачать голос", style="Link.TButton", command=self._voice_download).pack(side="left", padx=(8, 0))
        tk.Label(row, text="(качается с зеркал: huggingface → hf-mirror → github)", bg=BG, fg=MUTED,
                 font=("Segoe UI", 8)).pack(side="left", padx=(8, 0))
        self.txt_about = tk.Text(tab, bg=FIELD, fg=TXT, relief="flat", bd=0, highlightthickness=1,
                                 highlightbackground=LINE, font=("Consolas", 9), wrap="word",
                                 padx=8, pady=6, state="disabled")
        self.txt_about.pack(fill="both", expand=True, padx=12, pady=(10, 12))

    def _build_update(self) -> None:
        tk, ttk = self.tk, self.ttk
        tab = self.tab_update
        self.lbl_update = tk.Label(tab, text="—", bg=BG, fg=TXT, font=("Segoe UI", 10), justify="left", anchor="w")
        self.lbl_update.pack(fill="x", padx=12, pady=(12, 8))
        btns = tk.Frame(tab, bg=BG)
        btns.pack(fill="x", padx=12)
        ttk.Button(btns, text="Проверить и обновить", style="Acc.TButton", command=self._update_now).pack(side="left")
        ttk.Button(btns, text="Обновить", style="Link.TButton", command=self.refresh_update).pack(side="left", padx=(8, 0))

    # ---------- опрос панели
    def _poll(self) -> None:
        if self._polling:
            return
        self._polling = True

        def work() -> None:
            data = None
            err = ""
            try:
                data = self.panel.get(f"/api/state?since={self.last_event_id}", timeout=4.0)
            except Exception as exc:  # noqa: BLE001
                err = str(exc)
            self.root.after(0, self._on_state, data, err)

        threading.Thread(target=work, daemon=True).start()
        self.root.after(3000, self._poll)

    def _on_state(self, data: Any, err: str) -> None:
        self._polling = False
        if not isinstance(data, dict):
            self.lbl_dot.configure(fg=ERR)
            self.lbl_state.configure(text="студия не запущена")
            self.lbl_ver.configure(text="")
            self.btn_start.configure(state="disabled")
            self.btn_stop.configure(state="disabled")
            self.btn_make.configure(state="disabled")
            self.btn_browser.configure(state="disabled")
            self.btn_launch.configure(state="normal")
            self._set_text(self.lbl_stats, "Панель недоступна" + (f": {err}" if err else ""))
            return

        self.lbl_dot.configure(fg=OK)
        self.lbl_state.configure(text="студия работает")
        srv = data.get("server") if isinstance(data.get("server"), dict) else {}
        ver = str(srv.get("version") or "")
        if not ver:
            try:
                from . import __version__ as _ver

                ver = str(_ver)
            except Exception:  # noqa: BLE001
                ver = ""
        self.lbl_ver.configure(text=f"v{ver}" if ver else "")
        self.btn_start.configure(state="normal")
        self.btn_stop.configure(state="normal")
        self.btn_make.configure(state="normal")
        self.btn_browser.configure(state="normal")
        self.btn_launch.configure(state="disabled")

        stats = data.get("stats") if isinstance(data.get("stats"), dict) else {}
        cat = data.get("catalog") if isinstance(data.get("catalog"), dict) else {}
        engines = data.get("engines") if isinstance(data.get("engines"), dict) else {}
        state = data.get("state") if isinstance(data.get("state"), dict) else {}

        cm = data.get("comments") if isinstance(data.get("comments"), dict) else {}
        line1 = (f"роликов: {stats.get('total', 0)} (shorts {stats.get('shorts', 0)}, длинные {stats.get('longs', 0)}) · "
                 f"опубликовано {stats.get('published', 0)} · ошибок {stats.get('error', 0)} · "
                 f"комментарии: новых {cm.get('new', 0)} · диск свободно {stats.get('disk_free_gb', '?')} ГБ")
        self._set_text(self.lbl_stats, line1)
        self._set_text(self.lbl_catalog, f"тема: {cat.get('label', '—')}")
        eng_bits = []
        for key in ("llm", "tts", "images", "youtube"):
            e = engines.get(key)
            if isinstance(e, dict):
                mark = "✓" if e.get("ready") else "…"
                eng_bits.append(f"{e.get('name', key)}: {mark} {str(e.get('detail') or '')[:60]}")
        self._set_text(self.lbl_engines, " · ".join(eng_bits) or "движки: —")

        for ev in data.get("new_events") or []:
            if isinstance(ev, dict):
                self._append_event(ev)
        lid = data.get("last_event_id")
        if isinstance(lid, int):
            self.last_event_id = lid

        if isinstance(state, dict) and state:
            st = str(state.get("status") or "")
            label = str(state.get("stage_label") or state.get("detail") or "")
            bits = " · ".join(x for x in (st, label) if x)
            self.lbl_state.configure(text=("студия работает · " + bits) if bits else "студия работает")

    def _append_event(self, ev: dict[str, Any]) -> None:
        level = str(ev.get("level") or "info")
        tag = {"ok": "ok", "success": "ok", "error": "err", "err": "err", "warn": "warn"}.get(level, "dim")
        ts = str(ev.get("ts") or "")[11:19]
        text = f"[{ts}] {ev.get('stage', '')}: {ev.get('message', '')}"
        self._log(text, tag)

    def _set_text(self, widget: Any, text: str) -> None:
        try:
            widget.configure(text=text)
        except Exception:  # noqa: BLE001
            pass

    def _log(self, text: str, tag: str = "dim") -> None:
        try:
            self.log.configure(state="normal")
            self.log.insert("end", time.strftime("[%H:%M:%S] ") + text + "\n", (tag,))
            lines = int(self.log.index("end-1c").split(".")[0])
            if lines > 900:
                self.log.delete("1.0", "100.0")
            self.log.see("end")
            self.log.configure(state="disabled")
        except Exception:  # noqa: BLE001
            pass

    # ---------- действия
    def _bg(self, fn: Any, *args: Any) -> None:
        def run() -> None:
            try:
                fn(*args)
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"ошибка: {exc}", "err")
        threading.Thread(target=run, daemon=True).start()

    def _control(self, action: str) -> None:
        self._log(f"действие: {action}", "dim")

        def work() -> None:
            try:
                self.panel.post("/api/control", {"action": action})
                self.root.after(0, self._log, f"{action}: ок", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"{action}: {exc}", "err")
            self.root.after(0, self._poll)

        self._bg(work)

    def start_studio(self) -> None:
        """Запускает студию (если панель ещё не поднята) — как это делает окно установки."""
        from . import gui as gui_mod

        self.btn_launch.configure(state="disabled")
        self._log("запускаю студию…", "dim")

        def work() -> None:
            try:
                gui_mod.launch_studio(PROJECT_ROOT, self.data_dir, port=self.port)
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"не удалось запустить студию: {exc}", "err")
                self.root.after(0, self.btn_launch.configure, state="normal")
                return
            for _ in range(120):
                if self.panel.alive():
                    self.root.after(0, self._log, "студия запущена", "ok")
                    self.root.after(0, self._poll)
                    return
                time.sleep(0.5)
            self.root.after(0, self._log, "студия не ответила за 60 с — смотрите data/studio.log", "err")
            self.root.after(0, self.btn_launch.configure, state="normal")

        self._bg(work)

    def _open_browser(self) -> None:
        import webbrowser
        try:
            webbrowser.open(self.panel._url("/"))
        except Exception as exc:  # noqa: BLE001
            self._log(f"не удалось открыть браузер: {exc}", "err")

    def _on_close(self) -> None:
        try:
            self.root.destroy()
        except Exception:  # noqa: BLE001
            pass

    # ---------- вкладки
    def _on_tab(self, _event: Any = None) -> None:
        try:
            idx = self.nb.index(self.nb.select())
        except Exception:  # noqa: BLE001
            return
        name = self.nb.tab(idx, "text")
        if name == "Каталоги":
            self.refresh_catalogs()
        elif name == "Видео":
            self.refresh_videos()
        elif name == "Комментарии":
            self.refresh_comments()
        elif name == "Деньги":
            self.refresh_money()
        elif name == "YouTube":
            self.refresh_youtube()
        elif name == "Обновление":
            self.refresh_update()
        elif name == "О программе":
            self.refresh_about()

    def _once(self, key: str, fn: Any) -> None:
        """Не запускать одну и ту же загрузку параллельно."""
        if key in self._refreshing:
            return
        self._refreshing.add(key)
        try:
            fn()
        finally:
            self._refreshing.discard(key)

    def refresh_catalogs(self) -> None:
        self._once("catalogs", self._load_catalogs)

    def _load_catalogs(self) -> None:
        def work() -> None:
            try:
                data = self.panel.get("/api/catalogs")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"каталоги: {exc}", "err")
                return
            tree = data.get("tree") if isinstance(data, dict) else []
            items: list[tuple[str, str]] = []
            for node in tree or []:
                for kid in (node.get("children") or []):
                    items.append((str(kid.get("id") or ""), f"{node.get('label', '')} → {kid.get('label', '')}"))
            cur = data.get("current") if isinstance(data, dict) else {}
            self.root.after(0, self._show_catalogs, items, cur)

        self._bg(work)

    def _show_catalogs(self, items: list[tuple[str, str]], cur: dict[str, Any]) -> None:
        self.catalogs = items
        self.lb_cat.delete(0, "end")
        for _cid, label in items:
            self.lb_cat.insert("end", label)
        self._set_text(self.lbl_cat_cur, f"текущая тема: {cur.get('label', '—')}")

    def _catalog_sel(self) -> str:
        sel = self.lb_cat.curselection()
        if not sel:
            self._log("сначала выберите тему в списке", "warn")
            return ""
        return self.catalogs[sel[0]][0]

    def _catalog_select(self) -> None:
        cid = self._catalog_sel()
        if not cid:
            return

        def work() -> None:
            try:
                res = self.panel.post("/api/catalog/select", {"id": cid})
                self.root.after(0, self._log, f"тема выбрана: {res.get('label', cid)}", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"тема: {exc}", "err")
            self.root.after(0, self._load_catalogs)

        self._bg(work)

    def _catalog_make(self) -> None:
        cid = self._catalog_sel()
        if not cid:
            return

        def work() -> None:
            try:
                res = self.panel.post("/api/catalog/make", {"id": cid})
                self.root.after(0, self._log, f"запрошен ролик: {res.get('kind', '')}", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"ролик: {exc}", "err")

        self._bg(work)

    def refresh_videos(self) -> None:
        self._once("videos", self._load_videos)

    def _load_videos(self) -> None:
        def work() -> None:
            try:
                data = self.panel.get("/api/videos?limit=80")
                items = data.get("videos") if isinstance(data, dict) else []
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"видео: {exc}", "err")
                return
            self.root.after(0, self._show_videos, items or [])

        self._bg(work)

    def _show_videos(self, items: list[dict[str, Any]]) -> None:
        self.videos = items
        self.lb_videos.delete(0, "end")
        for v in items:
            self.lb_videos.insert("end", f"#{v.get('id')} · {v.get('status')} · {str(v.get('title') or '')[:70]}")
        self._set_text(self.lbl_videos, f"роликов: {len(items)}")

    def _video_sel(self) -> dict[str, Any] | None:
        sel = self.lb_videos.curselection()
        if not sel or sel[0] >= len(self.videos):
            self._log("сначала выберите ролик в списке", "warn")
            return None
        return self.videos[sel[0]]

    def _video_open(self) -> None:
        v = self._video_sel()
        if not v:
            return
        path = str(v.get("path") or "")
        if not path or not Path(path).is_file():
            self._log("файла ролика нет на диске", "warn")
            return
        try:
            if os.name == "nt":
                os.startfile(path)  # type: ignore[attr-defined]
            else:
                subprocess.Popen(["xdg-open", path])
        except Exception as exc:  # noqa: BLE001
            self._log(f"не открыть файл: {exc}", "err")

    def _video_reupload(self) -> None:
        v = self._video_sel()
        if not v:
            return
        vid = int(v.get("id") or 0)

        def work() -> None:
            try:
                res = self.panel.post(f"/api/videos/{vid}/reupload", {})
                self.root.after(0, self._log, f"перезалить #{vid}: {res.get('ok')}", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"перезалить: {exc}", "err")
            self.root.after(0, self._load_videos)

        self._bg(work)

    def _video_delete(self) -> None:
        v = self._video_sel()
        if not v:
            return
        vid = int(v.get("id") or 0)
        from tkinter import messagebox
        if not messagebox.askyesno("YouTube Studio", f"Удалить ролик #{vid}?"):
            return

        def work() -> None:
            try:
                self.panel.post(f"/api/videos/{vid}/delete", {})
                self.root.after(0, self._log, f"ролик #{vid} удалён", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"удалить: {exc}", "err")
            self.root.after(0, self._load_videos)

        self._bg(work)

    def refresh_comments(self) -> None:
        self._once("comments", self._load_comments)

    def _load_comments(self) -> None:
        def work() -> None:
            try:
                data = self.panel.get("/api/comments?limit=80")
                items = data.get("items") if isinstance(data, dict) else None
                if items is None and isinstance(data, dict):
                    items = data.get("comments") or []
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"комментарии: {exc}", "err")
                return
            self.root.after(0, self._show_comments, items or [])

        self._bg(work)

    def _show_comments(self, items: list[dict[str, Any]]) -> None:
        self.comments = items
        self.lb_comments.delete(0, "end")
        for c in items:
            self.lb_comments.insert("end", f"#{c.get('id')} · {c.get('status')} · {str(c.get('text') or c.get('author') or '')[:80]}")
        self._set_text(self.lbl_comments, f"комментариев: {len(items)}")

    def _comments_action(self, path: str) -> None:
        def work() -> None:
            try:
                res = self.panel.post(f"/api/{path}", {})
                self.root.after(0, self._log, f"{path}: {res}", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"{path}: {exc}", "err")
            self.root.after(0, self._load_comments)

        self._bg(work)

    def refresh_money(self) -> None:
        self._once("money", self._load_money)

    def _load_money(self) -> None:
        def work() -> None:
            try:
                data = self.panel.get("/api/money")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"деньги: {exc}", "err")
                return
            self.root.after(0, self._show_money, data if isinstance(data, dict) else {})

        self._bg(work)

    def _show_money(self, data: dict[str, Any]) -> None:
        money = data.get("money") if isinstance(data.get("money"), dict) else {}
        payout = data.get("payout") if isinstance(data.get("payout"), dict) else {}
        total = money.get("total", 0)
        self._set_text(self.lbl_money, f"всего: {total} ({money.get('count', 0)} записей)")
        self._set_text(self.lbl_payout, str(payout.get("where") or ""))
        lines = []
        for e in money.get("entries") or []:
            lines.append(f"{str(e.get('at') or e.get('ts') or '')[:16]}  +{e.get('amount')}  {e.get('note') or ''}")
        self._set_readonly(self.txt_money, "\n".join(lines) or "пока нет записей")

    def _append_readonly(self, widget: Any, text: str) -> None:
        """Дописать текст в read-only поле, не теряя то, что там уже было."""
        try:
            current = widget.get("1.0", "end-1c")
        except Exception:  # noqa: BLE001
            current = ""
        self._set_readonly(widget, (str(current).rstrip() + "\n\n" + str(text)).strip())

    def _set_readonly(self, widget: Any, text: str) -> None:
        try:
            widget.configure(state="normal")
            widget.delete("1.0", "end")
            widget.insert("end", text)
            widget.configure(state="disabled")
        except Exception:  # noqa: BLE001
            pass

    def _money_add(self) -> None:
        try:
            amount = float(str(self.en_amount.get()).replace(",", ".").strip())
        except ValueError:
            self._log("сумма должна быть числом", "warn")
            return
        note = str(self.en_note.get()).strip()

        def work() -> None:
            try:
                res = self.panel.post("/api/money", {"amount": amount, "note": note})
                if isinstance(res, dict) and res.get("ok") is False:
                    self.root.after(0, self._log, f"деньги: {res.get('error')}", "err")
                else:
                    self.root.after(0, self._log, f"добавлено {amount} ({note})", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"деньги: {exc}", "err")
            self.root.after(0, self._load_money)

        self._bg(work)

    def refresh_update(self) -> None:
        self._once("update", self._load_update)

    def _load_update(self) -> None:
        def work() -> None:
            try:
                data = self.panel.get("/api/update")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"обновление: {exc}", "err")
                return
            self.root.after(0, self._show_update, data if isinstance(data, dict) else {})

        self._bg(work)

    def _show_update(self, data: dict[str, Any]) -> None:
        bits = [
            f"установлено: {data.get('current')}",
            f"на GitHub: {data.get('latest') or '—'}",
            f"проверяли: {data.get('checked_at') or '—'}",
            f"доступно обновление: {'да' if data.get('available') else 'нет'}",
        ]
        if data.get("last_error"):
            bits.append(f"ошибка: {data['last_error']}")
        self._set_text(self.lbl_update, "\n".join(bits))

    def _update_now(self) -> None:
        def work() -> None:
            try:
                res = self.panel.post("/api/update", {})
                self.root.after(0, self._log, f"обновление запущено: {res}", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"обновление: {exc}", "err")
            self.root.after(0, self._load_update)

        self._bg(work)


    # ---------- YouTube: подключение (в том числе с телефона)
    def refresh_youtube(self) -> None:
        self._once("yt", self._load_youtube)

    def _load_youtube(self) -> None:
        def work() -> None:
            try:
                data = self.panel.get("/api/youtube/status")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._set_text, self.lbl_yt, f"YouTube: {exc}")
                return
            self.root.after(0, self._show_youtube, data if isinstance(data, dict) else {})

        self._bg(work)

    def _show_youtube(self, data: dict[str, Any]) -> None:
        st = data.get("status") if isinstance(data.get("status"), dict) else {}
        connected = bool(st.get("connected"))
        head = ("YouTube подключён" if connected else "YouTube не подключён")
        if st.get("detail"):
            head += f" — {st['detail']}"
        self._set_text(self.lbl_yt, head)
        self._set_text(self.lbl_yt_hint,
                       "Google пускает к YouTube только программы со своим «ключом клиента» — это его "
                       "правило, а не наше; ключ бесплатный и делается один раз. Проще всего так: "
                       "ключ типа «ТВ и устройства с ограниченным вводом» → «Подключить с телефона (код)» "
                       "→ вводишь код на телефоне на google.com/device. Общая Wi-Fi и брандмауэр не нужны.")
        self._yt_guide: dict[str, Any] = {}
        recent = data.get("recent") or []
        lines = [f"статус: {'подключено' if connected else 'не подключено'}"]
        for item in recent[:6]:
            if isinstance(item, dict):
                lines.append(f"• {item.get('title') or item.get('url') or ''}")
        if self.yt_url:
            lines += ["", "ссылка для входа:", self.yt_url]
        self._set_readonly(self.txt_yt, "\n".join(lines))
        self._load_guide()

    # ---------- гайд: что проверить перед подключением
    def _load_guide(self) -> None:
        def work() -> None:
            try:
                guide = self.panel.get("/api/youtube/guide")
            except Exception:  # noqa: BLE001
                guide = {}
            self.root.after(0, self._render_guide, guide if isinstance(guide, dict) else {})

        self._bg(work)

    def _render_guide(self, guide: dict[str, Any]) -> None:
        secrets = guide.get("secrets") or {}
        uris = guide.get("redirect_uris") or []
        lines: list[str] = ["ЧТО НУЖНО ДЛЯ ПОДКЛЮЧЕНИЯ (проверяется автоматически)", ""]
        if secrets.get("found"):
            lines.append(f"1) файл client_secret.json: НАЙДЕН — {secrets.get('path')}")
        else:
            lines.append("1) файл client_secret.json: НЕТ. Это одноразовая настройка Google, 2 минуты:")
            lines.append("   а) кнопка «Google Cloud Console» → «Создать учётные данные» →")
            lines.append("      «Идентификатор клиента OAuth» → тип «ТВ и устройства с ограниченным вводом»")
            lines.append("      (TVs and Limited Input devices) → «Создать». Адреса вписывать НЕ надо.")
            lines.append("   б) Google покажет JSON и предложит скачать — скачай в «Загрузки».")
            lines.append("      Студия подхватит его сама (или нажми «Взять JSON из «Загрузок»»).")
            lines.append("   в) дальше вход по коду: «Подключить с телефона (код)» → google.com/device.")
            lines.append("   Если создавал тип «Веб-приложение» — нужны адреса из пункта 2 и вход по QR.")
            lines.append(f"   Папка программы: {guide.get('project_dir')}")
        if uris:
            lines += ["", "2) эти адреса должны быть в «Авторизованные URI перенаправления» "
                          "у клиента в Google Cloud Console:"]
            lines += [f"     {u}" for u in uris]
        fw = str(guide.get("firewall") or "")
        if fw and fw not in ("ok", "n/a"):
            lines += ["", "3) брандмаутер Windows: " + ("правило добавлено" if fw == "ok"
                       else "не удалось добавить правило автоматически — если телефон не открывает "
                            "ссылку, нажми «Разрешить доступ» в окне брандмауэра или добавь "
                            f"входящее правило для TCP-порта {guide.get('port')}")]
        lines += ["", "4) нажми «Подключить с телефона (QR)» и отсканируй QR камерой телефона "
                      "(телефон и компьютер в одной Wi-Fi).", ""]
        lines += ["Если Google пишет «redirect_uri_mismatch» — не добавлен адрес из пункта 2.",
                  "Если телефон не открывает адрес компьютера — вставь адрес из адресной строки",
                  "телефона в поле «Адрес от Google» и нажми «Завершить вход по коду»."]
        if self.yt_url:
            lines += ["", "ССЫЛКА ДЛЯ ВХОДА:", self.yt_url]
            if self._yt_host != "localhost":
                lines += ["", "QR ДЛЯ ТЕЛЕФОНА:", _ascii_qr(self.yt_url)]
        self._set_readonly(self.txt_yt, "\n".join(lines))

    # ---------- мастер подключения YouTube: 4 шага, крупно, с живым статусом
    def _yt_wizard(self) -> None:
        """Открывает окно-мастер: что делать прямо сейчас, по шагам."""
        tk, ttk = self.tk, self.ttk
        win = getattr(self, "_yt_wizard_win", None)
        if win is not None:
            try:
                win.deiconify()
                win.lift()
                return
            except Exception:  # noqa: BLE001
                pass
        win = tk.Toplevel(self.root)
        self._yt_wizard_win = win
        self._yt_wizard_ui: dict[str, Any] = {}
        try:
            win.title("YouTube: подключение за 4 шага")
            win.geometry("860x700")
            win.configure(bg=BG)
        except Exception:  # noqa: BLE001
            pass

        tk.Label(win, text="Подключение YouTube — 4 шага", bg=BG, fg=TXT,
                 font=("Segoe UI", 16, "bold"), anchor="w").pack(fill="x", padx=18, pady=(14, 2))
        tk.Label(win, text="Google пускает к YouTube только программы со своим ключом клиента. "
                           "Ключ бесплатный, делается один раз, без карты и без VPN.",
                 bg=BG, fg=MUTED, font=("Segoe UI", 10), anchor="w", justify="left",
                 wraplength=800).pack(fill="x", padx=18, pady=(0, 10))

        def step(num: str, title: str, desc: str, buttons: list[tuple[str, Any, str]]) -> tk.Label:
            box = tk.Frame(win, bg=BG)
            box.pack(fill="x", padx=18, pady=(0, 10))
            tk.Label(box, text=num, bg=BG, fg=ACC, font=("Segoe UI", 22, "bold"),
                     width=2).pack(side="left", anchor="n")
            col = tk.Frame(box, bg=BG)
            col.pack(side="left", fill="x", expand=True)
            head = tk.Frame(col, bg=BG)
            head.pack(fill="x")
            tk.Label(head, text=title, bg=BG, fg=TXT, font=("Segoe UI", 12, "bold"),
                     anchor="w").pack(side="left")
            status = tk.Label(head, text="…", bg=BG, fg=MUTED, font=("Segoe UI", 10, "bold"),
                              anchor="e")
            status.pack(side="right")
            tk.Label(col, text=desc, bg=BG, fg=MUTED, font=("Segoe UI", 9), anchor="w",
                     justify="left", wraplength=700).pack(fill="x", pady=(2, 6))
            row = tk.Frame(col, bg=BG)
            row.pack(fill="x")
            for text, cmd, style in buttons:
                ttk.Button(row, text=text, style=style, command=cmd).pack(side="left", padx=(0, 6))
            return status

        self._yt_wizard_ui["s1"] = step("1", "Запустите студию",
                                     "Она уже работает, если в окне написано «студия запущена». "
                                     "Нужна, чтобы появились адрес для входа и QR-код.",
                                     [("Открыть панель в браузере", self._open_browser, "Link.TButton"),
                                      ("Запустить студию", self.start_studio, "TButton")])
        self._yt_wizard_ui["s2"] = step("2", "Создайте бесплатный ключ Google (один раз)",
                                     "Кнопка откроет Google Cloud Console. Там: «Создать учётные данные» → "
                                     "«Идентификатор клиента OAuth» → тип «ТВ и устройства с ограниченным "
                                     "вводом» (TVs and Limited Input devices) → «Создать». Адреса вписывать "
                                     "не нужно — вход будет по коду с телефона.",
                                     [("Открыть Google Cloud Console", self._yt_console, "Acc.TButton"),
                                      ("Адреса (если тип «Веб-приложение»)", self._yt_copy_redirects, "TButton")])
        self._yt_wizard_ui["s3"] = step("3", "Скачайте JSON и отдайте его студии",
                                     "Google покажет JSON и предложит скачать — скачай в «Загрузки». "
                                     "Потом нажми первую кнопку: студия сама найдёт файл и положит куда надо.",
                                     [("Взять JSON из «Загрузок»", self._yt_take_downloads, "Acc.TButton"),
                                      ("Выбрать файл…", self._yt_pick_file, "TButton"),
                                      ("Вставить JSON из буфера", self._yt_paste_json, "TButton")])
        self._yt_wizard_ui["s4"] = step("4", "Подключите канал с телефона",
                                     "Нажми «Подключить с телефона (код)»: студия покажет код из 8 символов. "
                                     "Открой на телефоне google.com/device, введи код, войди под владельцем "
                                     "канала и нажми «Разрешить». Телефон может быть в любой сети — общая "
                                     "Wi-Fi и брандмауэр не нужны.",
                                     [("Подключить с телефона (код)", self._yt_device, "Acc.TButton"),
                                      ("Подключить на компьютере", lambda: self._yt_connect("localhost"), "TButton"),
                                      ("Подключить с телефона (QR)", lambda: self._yt_connect("lan"), "TButton")])

        self._yt_wizard_ui["hint"] = tk.Label(win, text="", bg=BG, fg=TXT, font=("Segoe UI", 11, "bold"),
                                           anchor="w", justify="left", wraplength=800)
        self._yt_wizard_ui["hint"].pack(fill="x", padx=18, pady=(4, 6))
        tk.Label(win, text="Если телефон не достучался до компьютера — вставь адрес из его адресной "
                           "строки во вкладке YouTube, поле «Адрес от Google», и нажми «Завершить вход по коду».",
                 bg=BG, fg=MUTED, font=("Segoe UI", 9), anchor="w", justify="left",
                 wraplength=800).pack(fill="x", padx=18, pady=(0, 6))
        bottom = tk.Frame(win, bg=BG)
        bottom.pack(fill="x", padx=18, pady=(0, 12))
        ttk.Button(bottom, text="Проверить ещё раз", style="Link.TButton",
                   command=self._yt_wizard_tick).pack(side="left")
        ttk.Button(bottom, text="Закрыть", command=self._yt_wizard_close).pack(side="right")
        self._yt_wizard_tick()

    def _yt_wizard_close(self) -> None:
        win = getattr(self, "_yt_wizard_win", None)
        self._yt_wizard_win = None
        self._yt_wizard_ui = {}
        try:
            if win is not None:
                win.destroy()
        except Exception:  # noqa: BLE001
            pass

    def _yt_wizard_tick(self) -> None:
        """Раз в 1.5 с обновляет статусы шагов (в фоне, чтобы окно не подвисало)."""
        win = getattr(self, "_yt_wizard_win", None)
        if win is None or not getattr(self, "_yt_wizard_ui", None):
            return
        try:
            if win.winfo_exists() is False:  # окно закрыли
                self._yt_wizard_win = None
                self._yt_wizard_ui = {}
                return
        except Exception:  # noqa: BLE001
            self._yt_wizard_win = None
            self._yt_wizard_ui = {}
            return

        def work() -> None:
            try:
                alive = bool(self.panel.alive())
            except Exception:  # noqa: BLE001
                alive = False
            try:
                guide = self.panel.get("/api/youtube/guide")
            except Exception:  # noqa: BLE001
                guide = {}
            try:
                st = self.panel.get("/api/youtube/status")
            except Exception:  # noqa: BLE001
                st = {}
            st = (st or {}).get("status") if isinstance(st, dict) else {}
            self.root.after(0, self._yt_wizard_show, alive,
                            guide if isinstance(guide, dict) else {}, st if isinstance(st, dict) else {})

        self._bg(work)
        try:
            self.root.after(1500, self._yt_wizard_tick)
        except Exception:  # noqa: BLE001
            pass

    def _yt_wizard_show(self, alive: bool, guide: dict[str, Any], st: dict[str, Any]) -> None:
        w = getattr(self, "_yt_wizard_ui", None) or {}
        if not w:
            return
        secrets = guide.get("secrets") or {}
        has_secret = bool(secrets.get("found"))
        connected = bool(st.get("connected"))
        rows = [
            ("s1", "готово" if alive else "студия не запущена", OK if alive else WARN),
            ("s2", "ключ уже есть" if has_secret else "нужно один раз", OK if has_secret else WARN),
            ("s3", "файл на месте" if has_secret else "жду файл", OK if has_secret else WARN),
            ("s4", "подключено" if connected else "не подключено", OK if connected else WARN),
        ]
        for key, text, color in rows:
            lbl = w.get(key)
            if lbl is None:
                continue
            try:
                lbl.configure(text=text, fg=color)
            except Exception:  # noqa: BLE001
                pass
        if connected:
            hint = "Готово: канал подключён. Можно публиковать."
        elif has_secret:
            hint = "Шаг 4: нажми «Подключить с телефона (код)» и введи код на телефоне."
        elif alive:
            hint = "Шаг 2–3: создай ключ в Google, скачай JSON и нажми «Взять JSON из «Загрузок»»."
        else:
            hint = "Шаг 1: нажми «Запустить студию»."
        lbl = w.get("hint")
        if lbl is not None:
            try:
                lbl.configure(text="Сейчас: " + hint)
            except Exception:  # noqa: BLE001
                pass

    def _yt_copy_redirects(self) -> None:
        """Копирует в буфер адреса, которые надо вписать в Google («URI перенаправления»)."""
        guide = self._yt_guide or {}
        uris = guide.get("redirect_uris") or []
        if not uris:
            def work() -> None:
                try:
                    g = self.panel.get("/api/youtube/guide") or {}
                except Exception as exc:  # noqa: BLE001
                    self.root.after(0, self._log, f"адреса для Google: {exc}", "err")
                    return
                self._yt_guide = g if isinstance(g, dict) else {}
                self.root.after(0, self._yt_copy_redirects)

            self._bg(work)
            return
        try:
            self.root.clipboard_clear()
            self.root.clipboard_append("\n".join(uris))
            self._log("адреса для Google скопированы: " + " | ".join(uris), "ok")
        except Exception as exc:  # noqa: BLE001
            self._log(f"не скопировать адреса: {exc}", "err")

    # ---------- client_secret.json: из «Загрузок», из файла или из буфера
    def _yt_take_downloads(self) -> None:
        def work() -> None:
            try:
                res = self.panel.get("/api/youtube/secrets/find")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"поиск в «Загрузках»: {exc}", "err")
                return
            found = (res or {}).get("found") or []
            if not found:
                self.root.after(0, self._yt_no_downloads)
                return
            best = found[0]

            def save() -> None:
                try:
                    out = self.panel.post("/api/youtube/secrets", {"path": best["path"]})
                except Exception as exc:  # noqa: BLE001
                    self.root.after(0, self._log, f"не принять файл: {exc}", "err")
                    return
                self.root.after(0, self._show_secrets, out if isinstance(out, dict) else {}, best["name"])

            self._bg(save)

        self._bg(work)

    def _yt_no_downloads(self) -> None:
        self._log("в «Загрузках» нет файла с client_id — скачай JSON из Google и нажми ещё раз", "warn")
        self._set_text(self.lbl_yt_hint, "Скачай JSON из Google Cloud Console в «Загрузки» и нажми "
                                        "«Взять JSON из «Загрузок»» — студия подхватит его сама.")

    def _yt_pick_file(self) -> None:
        from tkinter import filedialog

        path = filedialog.askopenfilename(title="Файл client_secret.json из Google",
                                          filetypes=[("JSON", "*.json"), ("Все файлы", "*.*")])
        if not path:
            return

        def work() -> None:
            try:
                out = self.panel.post("/api/youtube/secrets", {"path": path})
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"не принять файл: {exc}", "err")
                return
            self.root.after(0, self._show_secrets, out if isinstance(out, dict) else {}, Path(path).name)

        self._bg(work)

    def _yt_paste_json(self) -> None:
        try:
            self.root.update()
            raw = str(self.root.clipboard_get() or "").strip()
        except Exception:  # noqa: BLE001
            raw = ""
        if not raw:
            self._log("в буфере пусто — скопируй JSON из Google", "warn")
            return

        def work() -> None:
            try:
                out = self.panel.post("/api/youtube/secrets", {"json": raw})
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"не принять JSON: {exc}", "err")
                return
            self.root.after(0, self._show_secrets, out if isinstance(out, dict) else {}, "из буфера")

        self._bg(work)

    def _show_secrets(self, res: dict[str, Any], name: str) -> None:
        if res.get("ok"):
            self._log(f"client_secret.json принят ({name}) — можно подключать", "ok")
            self._set_text(self.lbl_yt_hint, "Файл принят. Теперь нажми «Подключить с телефона (QR)» "
                                               "или «Подключить на компьютере».")
            self._yt_poll_deadline = 0.0
            self._load_guide()
            self._load_youtube()
        else:
            self._log(f"не получилось: {res.get('error')}", "err")
            self._set_text(self.lbl_yt_hint, f"не получилось: {res.get('error')}")

    def _yt_console(self) -> None:
        import webbrowser
        try:
            webbrowser.open("https://console.cloud.google.com/apis/credentials")
        except Exception as exc:  # noqa: BLE001
            self._log(f"не открыть консоль: {exc}", "err")

    def _yt_finish_text(self) -> None:
        raw = str(self.ent_yt_url.get() or "").strip()
        if not raw:
            self._log("вставь адрес, на который Google отправил телефон", "warn")
            return

        def work() -> None:
            try:
                res = self.panel.post("/api/youtube/finish_text", {"url": raw}, timeout=30)
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"вход по коду: {exc}", "err")
                return
            self.root.after(0, self._show_finish, res if isinstance(res, dict) else {})

        self._bg(work)

    def _show_finish(self, res: dict[str, Any]) -> None:
        if res.get("ok"):
            self._log("YouTube подключён по коду из телефона", "ok")
            self.yt_url = ""
            self.ent_yt_url.delete(0, "end")
            self._load_youtube()
        else:
            self._log(f"не получилось: {res.get('error')}", "err")

    # ---------- опрос: ждём подтверждение входа и обновляем статус
    def _start_yt_poll(self, seconds: float = 180.0) -> None:
        self._yt_poll_deadline = time.time() + seconds
        if self._yt_polling:
            return
        self._yt_polling = True
        self.root.after(3000, self._yt_poll_tick)

    def _yt_poll_tick(self) -> None:
        if not self._yt_polling:
            return
        if time.time() > self._yt_poll_deadline:
            self._yt_polling = False
            return

        def work() -> None:
            try:
                data = self.panel.get("/api/youtube/status")
            except Exception:  # noqa: BLE001
                data = {}
            self.root.after(0, self._yt_poll_done, data if isinstance(data, dict) else {})

        self._bg(work)

    def _yt_poll_done(self, data: dict[str, Any]) -> None:
        st = data.get("status") if isinstance(data.get("status"), dict) else {}
        connected = bool(st.get("connected"))
        if connected:
            self._yt_polling = False
            self.yt_url = ""
            self._log("YouTube подключён — можно публиковать", "ok")
            self._show_youtube(data)
            return
        self.root.after(3000, self._yt_poll_tick)

    # ---------- вход по коду: телефон сам по себе, сеть между телефоном и ПК не нужна
    def _yt_device(self) -> None:
        """Просит у Google код; пользователь вводит его на телефоне, студия ждёт подтверждения."""
        def work() -> None:
            try:
                res = self.panel.post("/api/youtube/device/start")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._yt_device_fail, f"не удалось получить код: {exc}")
                return
            if not isinstance(res, dict) or not res.get("user_code"):
                self.root.after(0, self._yt_device_fail,
                                str((res or {}).get("error") or "Google не дал код для входа"))
                return
            self.root.after(0, self._show_yt_device, res)

        self._bg(work)

    def _yt_device_fail(self, msg: str) -> None:
        self._log(f"вход по коду: {msg}", "err")
        self._set_text(self.lbl_yt_hint, f"Не получилось: {msg}")
        try:
            from tkinter import messagebox

            messagebox.showwarning("YouTube", msg, parent=self.root)
        except Exception:  # noqa: BLE001
            pass

    def _show_yt_device(self, res: dict[str, Any]) -> None:
        tk, ttk = self.tk, self.ttk
        self._yt_device_close()
        win = tk.Toplevel(self.root)
        self._yt_device_win = win
        self._yt_device_ui: dict[str, Any] = {
            "device_code": str(res.get("device_code") or ""),
            "code": str(res.get("user_code") or ""),
            "deadline": time.time() + int(res.get("expires_in") or 600),
        }
        try:
            win.title("YouTube: вход с телефона по коду")
            win.geometry("660x560")
            win.configure(bg=BG)
        except Exception:  # noqa: BLE001
            pass
        tk.Label(win, text="Вход с телефона — по коду", bg=BG, fg=TXT,
                 font=("Segoe UI", 15, "bold")).pack(pady=(14, 4))
        tk.Label(win, text="1. Возьми телефон.  2. Открой в браузере google.com/device.  "
                           "3. Введи этот код:", bg=BG, fg=TXT, font=("Segoe UI", 11)).pack()
        tk.Label(win, text=str(res.get("user_code") or ""), bg=BG, fg="#22c55e",
                 font=("Consolas", 36, "bold")).pack(pady=10)
        tk.Label(win, text="или наведи камеру телефона на этот QR — он откроет google.com/device "
                           "с уже подставленным кодом:", bg=BG, fg=MUTED,
                 font=("Segoe UI", 9)).pack()
        qr = _ascii_qr(str(res.get("qr") or res.get("verification_url") or ""))
        if qr:
            tk.Label(win, text=qr, bg="#ffffff", fg="#000000", font=("Consolas", 7),
                     justify="left").pack(pady=6)
        self._yt_device_ui["status"] = tk.Label(win, text="жду подтверждения на телефоне…",
                                                bg=BG, fg=WARN, font=("Segoe UI", 11, "bold"))
        self._yt_device_ui["status"].pack(pady=(6, 2))
        tk.Label(win, text="Телефон может быть в любой сети: интернет ему нужен только до Google. "
                           "В компьютер ничего вводить не надо — студия сама дождётся.",
                 bg=BG, fg=MUTED, font=("Segoe UI", 9), wraplength=580,
                 justify="center").pack(padx=16)
        btns = tk.Frame(win, bg=BG)
        btns.pack(pady=10)
        ttk.Button(btns, text="Скопировать код", command=self._yt_device_copy).pack(side="left", padx=(0, 6))
        ttk.Button(btns, text="Открыть google.com/device", style="Link.TButton",
                   command=self._yt_device_open).pack(side="left", padx=(0, 6))
        ttk.Button(btns, text="Закрыть", command=self._yt_device_close).pack(side="left")
        self._yt_device_tick()

    def _yt_device_set(self, text: str, color: str = WARN) -> None:
        ui = getattr(self, "_yt_device_ui", None) or {}
        lbl = ui.get("status")
        if lbl is None:
            return
        try:
            lbl.configure(text=text, fg=color)
        except Exception:  # noqa: BLE001
            pass

    def _yt_device_done(self) -> None:
        ui = getattr(self, "_yt_device_ui", None)
        if isinstance(ui, dict):
            ui["done"] = True

    def _yt_device_copy(self) -> None:
        ui = getattr(self, "_yt_device_ui", None) or {}
        code = str(ui.get("code") or "")
        if not code:
            return
        try:
            self.root.clipboard_clear()
            self.root.clipboard_append(code)
            self._log(f"код {code} скопирован", "ok")
        except Exception as exc:  # noqa: BLE001
            self._log(f"не скопировать код: {exc}", "err")

    def _yt_device_open(self) -> None:
        import webbrowser

        try:
            webbrowser.open("https://www.google.com/device")
        except Exception as exc:  # noqa: BLE001
            self._log(f"не открыть google.com/device: {exc}", "err")

    def _yt_device_close(self) -> None:
        win = getattr(self, "_yt_device_win", None)
        self._yt_device_win = None
        self._yt_device_ui = {}
        try:
            if win is not None:
                win.destroy()
        except Exception:  # noqa: BLE001
            pass

    def _yt_device_tick(self) -> None:
        ui = getattr(self, "_yt_device_ui", None) or {}
        win = getattr(self, "_yt_device_win", None)
        if not ui or win is None or not ui.get("device_code") or ui.get("done"):
            return
        if time.time() > float(ui.get("deadline") or 0):
            self._yt_device_set("код истёк — нажми кнопку ещё раз", WARN)
            self._yt_device_done()
            return

        def work() -> None:
            try:
                res = self.panel.post("/api/youtube/device/poll", {"device_code": ui["device_code"]})
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._yt_device_set, f"нет связи с панелью: {exc}", ERR)
                return
            self.root.after(0, self._yt_device_result, res if isinstance(res, dict) else {})

        self._bg(work)
        try:
            self.root.after(3000, self._yt_device_tick)
        except Exception:  # noqa: BLE001
            pass

    def _yt_device_result(self, res: dict[str, Any]) -> None:
        status = str(res.get("status") or "")
        if status == "ok":
            self._yt_device_set("готово — YouTube подключён", OK)
            self._yt_device_done()
            self._log("YouTube подключён по коду с телефона", "ok")
            self._yt_guide = {}
            self._load_youtube()
            self._yt_wizard_tick()
        elif status == "pending":
            self._yt_device_set("жду подтверждения на телефоне…", WARN)
        elif status == "expired":
            self._yt_device_set("код истёк — нажми кнопку ещё раз", WARN)
            self._yt_device_done()
        else:
            self._yt_device_set(f"не получилось: {res.get('error') or status}", ERR)
            self._yt_device_done()

    def _yt_connect(self, host: str) -> None:
        def work() -> None:
            try:
                res = self.panel.post("/api/youtube/connect", {"host": host})
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"YouTube: {exc}", "err")
                return
            if not isinstance(res, dict) or not res.get("url"):
                self.root.after(0, self._log, f"не удалось получить ссылку: {res}", "err")
                return
            self.root.after(0, self._show_yt_link, str(res["url"]), str(res.get("host") or host))
            self.root.after(0, self._start_yt_poll)

        self._bg(work)

    def _show_yt_link(self, url: str, host: str) -> None:
        self.yt_url = url
        self._yt_host = host
        self._log("ссылка для входа в Google готова — подтверди вход", "ok")
        self._load_guide()
        self._set_text(self.lbl_yt_hint,
                       ("Ссылка готова. Наведи камеру телефона на QR ниже (телефон и компьютер "
                        "в одной Wi-Fi) и подтверди вход в Google." if host != "localhost" else
                        "Ссылка готова. Нажми «Открыть ссылку» — откроется браузер на этом "
                        "компьютере, подтверди вход в Google."))

    def _yt_open(self) -> None:
        if not self.yt_url:
            self._log("сначала нажмите «Подключить…»", "warn")
            return
        import webbrowser
        try:
            webbrowser.open(self.yt_url)
        except Exception as exc:  # noqa: BLE001
            self._log(f"не открыть ссылку: {exc}", "err")

    def _yt_copy(self) -> None:
        if not self.yt_url:
            self._log("сначала нажмите «Подключить…»", "warn")
            return
        try:
            self.root.clipboard_clear()
            self.root.clipboard_append(self.yt_url)
            self.root.update()
            self._log("ссылка скопирована", "ok")
        except Exception as exc:  # noqa: BLE001
            self._log(f"не скопировать: {exc}", "err")

    def _yt_disconnect(self) -> None:
        def work() -> None:
            try:
                self.panel.post("/api/youtube/disconnect", {})
                self.root.after(0, self._log, "YouTube отключён", "ok")
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"отключить: {exc}", "err")
            self.root.after(0, self._load_youtube)

        self._bg(work)

    # ---------- «О программе»: где всё лежит и как удалить
    def refresh_about(self) -> None:
        self._once("about", self._load_about)

    def _load_about(self) -> None:
        def work() -> None:
            rows: list[str] = []
            for label, path in (("программа", PROJECT_ROOT),
                                ("данные (ролики, настройки, токен)", self.data_dir),
                                (".venv (пакеты, ffmpeg, espeak-ng)", PROJECT_ROOT / ".venv")):
                rows.append(f"{label}:\n    {path}\n    размер: {_dir_size(path)}")
            public = Path(os.environ.get("PUBLIC") or (Path(os.environ.get("SystemDrive", "C:")) / "Users" / "Public"))
            rows.append(f"espeak-ng (копия для пути с кириллицей):\n    {public / 'YouTubeStudio'}")
            rows.append(f"лог установщика:\n    {Path(os.environ.get('TEMP') or '/tmp') / 'youtube-studio-setup.log'}")
            rows.append(f"панель:\n    {self.panel.base}/?k={self.panel.token[:6]}…")
            rows.append(
                "\nУдалить всё: кнопка «Удалить всё…» или uninstall.bat в папке программы.\n"
                "Удаляются: папка программы вместе с .venv и данными, копия espeak-ng в C:\\Users\\Public,\n"
                "временные файлы, ярлыки, запись в «Программах и компонентах» и Python,\n"
                "который студия поставила сама."
            )
            self.root.after(0, self._show_about, rows)

        self._bg(work)

    def _show_about(self, rows: list[str]) -> None:
        self._set_text(self.lbl_about, "куда всё скачивается")
        self._set_readonly(self.txt_about, "\n".join(rows))

    def _voice_download(self) -> None:
        """Скачать выбранный русский голос Piper (зеркала) и проверить его."""
        label = str(self.cmb_voice.get() or "")
        key = VOICE_KEYS.get(label, "irina")

        def work() -> None:
            try:
                res = self.panel.post("/api/tts/voice", {"voice": key}, timeout=300)
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"скачать голос: {exc}", "err")
                return
            self.root.after(0, self._show_voice_dl, key, res if isinstance(res, dict) else {})

        self._bg(work)

    def _show_voice_dl(self, key: str, res: dict[str, Any]) -> None:
        if res.get("ok"):
            self._log(f"голос «{key}» готов: {res.get('detail')}", "ok")
            self._set_text(self.lbl_about, f"голос «{key}» скачан и работает")
            self._append_readonly(self.txt_about,
                                  f"ГОЛОС «{key}»\n{res.get('detail')}\n"
                                  f"движок: {res.get('engine')}, голос: {res.get('voice')}")
            return
        self._log(f"голос «{key}» не скачан: {res.get('error') or res.get('detail')}", "err")
        self._set_text(self.lbl_about, f"голос «{key}» не скачан")
        self._append_readonly(self.txt_about,
                              f"ГОЛОС «{key}» НЕ СКАЧАН\n{res.get('error') or res.get('detail')}\n"
                              "Проверь интернет (без VPN пробуются три зеркала) и нажми «Скачать голос» ещё раз.")

    def _voice_test(self) -> None:
        """Проверка озвучки: панель синтезирует фразу и сообщает, есть ли звук."""
        def work() -> None:
            try:
                res = self.panel.post("/api/tts/selftest", {})
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"проверка голоса: {exc}", "err")
                return
            self.root.after(0, self._show_voice, res if isinstance(res, dict) else {})

        self._bg(work)

    def _show_voice(self, res: dict[str, Any]) -> None:
        if res.get("ok"):
            text = (f"Озвучка работает: движок «{res.get('engine')}», голос «{res.get('voice')}», "
                    f"фраза {res.get('seconds')} с, {res.get('bytes')} Б.\n"
                    f"Подробности: {res.get('detail')}")
            self._log("проверка голоса: звук есть", "ok")
        else:
            text = ("Озвучка НЕ работает: " + str(res.get("error") or
                    f"движок «{res.get('engine')}», звук тихий ({res.get('detail')})"))
            self._log("проверка голоса: звука нет", "err")
        self._append_readonly(self.txt_about, "ПРОВЕРКА ОЗВУЧКИ\n" + text)
        self._set_text(self.lbl_about, "проверка озвучки")

    def _open_path(self, path: Path) -> None:
        try:
            if os.name == "nt":
                os.startfile(str(path))  # type: ignore[attr-defined]
            else:
                subprocess.Popen(["xdg-open", str(path)])
        except Exception as exc:  # noqa: BLE001
            self._log(f"не открыть папку: {exc}", "err")

    def _uninstall_all(self) -> None:
        from tkinter import messagebox

        if not messagebox.askyesno(
            "YouTube Studio",
            "Удалить YouTube Studio и всё, что он скачал?\n\n"
            "Удалятся: программа, .venv с пакетами, ffmpeg, espeak-ng, голоса, данные и ролики,\n"
            "копия espeak-ng в C:\\Users\\Public, временные файлы, ярлыки и запись\n"
            "в «Программах и компонентах». Если Python ставила студия — он тоже будет удалён.\n\n"
            "Остановить студию и удалить?",
        ):
            return

        def work() -> None:
            try:
                self.panel.post("/api/control", {"action": "shutdown"})
            except Exception:  # noqa: BLE001
                pass
            self.root.after(0, self._log, "студия остановлена, запускаю удаление…", "ok")
            time.sleep(2.5)
            bat = PROJECT_ROOT / "uninstall.bat"
            try:
                if not bat.is_file():
                    raise FileNotFoundError(str(bat))
                subprocess.Popen(["cmd", "/c", "start", "", str(bat)], cwd=str(PROJECT_ROOT))
            except Exception as exc:  # noqa: BLE001
                self.root.after(0, self._log, f"не запустить удаление: {exc}", "err")
                return
            self.root.after(0, self._on_close)

        self._bg(work)


# ------------------------------------------------------------------ запуск
def run_desktop(data_dir: Path | str = DEFAULT_DATA_DIR, port: int = DEFAULT_PORT) -> int:
    """Открывает окно настольной панели. Возвращает код выхода."""
    try:
        import tkinter as tk
    except Exception as exc:  # noqa: BLE001
        print(f"tkinter недоступен ({exc}). Откройте панель в браузере: "
              f"http://127.0.0.1:{int(port)}/?k={read_token(Path(data_dir))}")
        return 2
    token = read_token(Path(data_dir))
    panel = Panel(int(port), token)
    if not panel.alive():
        # Студия могла занять соседний порт (старый экземпляр держал 8780) —
        # фактический порт лежит в data/run_args.json.
        try:
            ra = json.loads((Path(data_dir) / "run_args.json").read_text(encoding="utf-8"))
            alt = int(ra.get("port") or 0)
            if alt and alt != int(port):
                candidate = Panel(alt, token)
                if candidate.alive():
                    port, panel = alt, candidate
        except Exception:  # noqa: BLE001
            pass
    root = tk.Tk()
    App(root, panel, Path(data_dir), int(port))
    root.mainloop()
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="youtube_studio desktop",
                                 description="настольная панель YouTube Studio (окно, без браузера)")
    ap.add_argument("--data-dir", default=str(DEFAULT_DATA_DIR))
    ap.add_argument("--port", type=int, default=DEFAULT_PORT)
    a = ap.parse_args(argv)
    return run_desktop(a.data_dir, int(a.port))


if __name__ == "__main__":
    raise SystemExit(main())