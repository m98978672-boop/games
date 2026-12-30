"""Каталоги (категории) канала: «Видеообзоры → Игры», «Новости → Игры», «Топы → Игры» и т.д.

Каталог — это готовый рецепт выпуска: тема, стиль картинки, категория YouTube,
подсказка для ИИ и (для игровых каталогов) бесплатный источник фактов — публичный
Steam API (карточки игр, отзывы игроков, новости, скриншоты). Никаких ключей и подписок.
"""
from __future__ import annotations

import random
from typing import Any

from . import templates
from .sources import SteamClient, SteamUnavailable

# Лист каталога: kind → как строить выпуск; steam_mode → что берём из Steam
CATEGORIES: list[dict[str, Any]] = [
    {
        "id": "video_reviews", "label": "Видеообзоры", "icon": "🎬",
        "children": [
            {"id": "video_reviews.games", "label": "Игры", "icon": "🎮", "kind": "review", "steam_mode": "game",
             "niche": "честные видеообзоры игр: сюжет, геймплей, графика, отзывы игроков, стоит ли играть",
             "yt_category": 20, "preset": "neon", "visual_base": "video game screenshot, neon lighting, cinematic"},
            {"id": "video_reviews.games_indie", "label": "Инди-игры", "icon": "🕹️", "kind": "review", "steam_mode": "game",
             "niche": "обзоры инди-игр из Steam: необычные идеи, маленькие студии, неожиданные находки",
             "yt_category": 20, "preset": "calm", "visual_base": "indie game art, pixel art, moody lighting"},
            {"id": "video_reviews.games_any", "label": "Игры: любой год", "icon": "🎮", "kind": "review", "steam_mode": "game",
             "niche": "обзоры игр любых лет: от новинок до классики, что изменилось и стоит ли играть сейчас",
             "yt_category": 20, "preset": "neon", "visual_base": "video game screenshot, neon lighting, cinematic"},
            {"id": "video_reviews.any", "label": "Любые темы, любой год", "icon": "🌈", "kind": "review",
             "niche": "обзоры на любую тему и любого года: ИИ сам выбирает тему, которая заходит зрителям",
             "yt_category": 24, "preset": "calm", "visual_base": "cinematic wide shot, dramatic light, high detail"},
            {"id": "video_reviews.games_2015", "label": "Игры 2015", "icon": "📼", "kind": "review", "steam_mode": "game",
             "steam_year": 2015,
             "niche": "обзоры игр 2015 года: хиты того времени, как они выглядят и играются сейчас, отзывы игроков",
             "yt_category": 20, "preset": "sunset", "visual_base": "video game screenshot, retro 2015, neon glow, cinematic"},
            {"id": "video_reviews.games_retro", "label": "Ретро-игры 90–2000-х", "icon": "🎞️", "kind": "review", "steam_mode": "game",
             "niche": "ретро-обзоры: культовые игры прошлых лет, почему они до сих пор играются, что в них было нового",
             "yt_category": 20, "preset": "calm", "visual_base": "retro game screenshot, 90s arcade, CRT glow"},
            {"id": "video_reviews.tech", "label": "Техника и гаджеты", "icon": "📱",
             "niche": "обзоры техники и гаджетов: смартфоны, ноутбуки, умный дом, что реально нужно",
             "yt_category": 28, "preset": "mono", "visual_base": "product review, studio lighting, dark background"},
            {"id": "video_reviews.movies", "label": "Фильмы и сериалы", "icon": "🍿",
             "niche": "обзоры фильмов и сериалов без спойлеров: сюжет, актёры, стоит ли смотреть",
             "yt_category": 24, "preset": "sunset", "visual_base": "cinema atmosphere, dramatic light, film grain"},
            {"id": "video_reviews.books", "label": "Книги", "icon": "📚",
             "niche": "обзоры книг: о чём, кому подойдёт, что взять из неё полезного",
             "yt_category": 27, "preset": "calm", "visual_base": "cozy reading scene, warm light, books"},
            {"id": "video_reviews.food", "label": "Еда и доставка", "icon": "🍔",
             "niche": "обзоры еды и доставки: что заказывать, что переоценено, честные впечатления",
             "yt_category": 24, "preset": "fire", "visual_base": "food photography, warm tones, close up"},
        ],
    },
    {
        "id": "news", "label": "Новости", "icon": "📰",
        "children": [
            {"id": "news.games", "label": "Игры", "icon": "🎮", "kind": "news", "steam_mode": "news",
             "niche": "новости игр из Steam: обновления, патчи, что случилось и почему это важно",
             "yt_category": 20, "preset": "neon", "visual_base": "game news, futuristic hud, neon glow"},
            {"id": "news.tech", "label": "Технологии", "icon": "🔬",
             "niche": "новости технологий простыми словами: что вышло и как это меняет жизнь",
             "yt_category": 28, "preset": "mono", "visual_base": "technology news, abstract circuits, blue glow"},
            {"id": "news.space", "label": "Космос", "icon": "🚀",
             "niche": "космические новости: запуски, телескопы, миссии, открытия",
             "yt_category": 28, "preset": "cosmos", "visual_base": "deep space, nebula, stars"},
            {"id": "news.science", "label": "Наука", "icon": "🧪",
             "niche": "научные новости без заумных слов: исследования, открытия, эксперименты",
             "yt_category": 27, "preset": "calm", "visual_base": "science laboratory, clean light, macro"},
            {"id": "news.any", "label": "Новости: любые темы", "icon": "📡",
             "niche": "свежие новости на любую тему и любого года: что случилось и почему это важно",
             "yt_category": 24, "preset": "mono", "visual_base": "news broadcast, studio light, abstract world map"},
        ],
    },
    {
        "id": "top_lists", "label": "Топы и подборки", "icon": "🏆",
        "children": [
            {"id": "top.games", "label": "Топ игр по Steam", "icon": "🎮", "kind": "top", "steam_mode": "game",
             "niche": "топы и подборки игр по оценкам Steam: что в лидерах и почему",
             "yt_category": 20, "preset": "neon", "visual_base": "top games ranking, neon scoreboard"},
            {"id": "top.games_any", "label": "Топ игр: любой год", "icon": "🎮", "kind": "top", "steam_mode": "game",
             "niche": "топы игр любых лет по оценкам Steam: что в лидерах сейчас и почему",
             "yt_category": 20, "preset": "neon", "visual_base": "top games ranking, neon scoreboard"},
            {"id": "top.any", "label": "Топы: любые темы", "icon": "🏆",
             "niche": "рейтинги на любую тему и любой год: от рекордов до неожиданных фактов",
             "yt_category": 27, "preset": "calm", "visual_base": "infographic background, soft gradient"},
            {"id": "top.games_2015", "label": "Топ игр 2015", "icon": "📼", "kind": "top", "steam_mode": "game",
             "steam_year": 2015,
             "niche": "топ игр 2015 года по версии Steam: что тогда было хитом и как это выглядит сейчас",
             "yt_category": 20, "preset": "sunset", "visual_base": "top games 2015, retro neon scoreboard"},
            {"id": "top.facts", "label": "Топ фактов", "icon": "🧠",
             "niche": "рейтинги удивительных фактов: космос, океан, история, человек",
             "yt_category": 27, "preset": "calm", "visual_base": "infographic background, soft gradient"},
            {"id": "top.space", "label": "Космос: рекорды", "icon": "🚀",
             "niche": "рекорды и рекордсмены космоса: скорость, расстояния, размеры",
             "yt_category": 28, "preset": "cosmos", "visual_base": "cosmic scale, planets, star field"},
            {"id": "top.ocean", "label": "Океан: рекорды", "icon": "🌊",
             "niche": "рекорды океана: глубины, существа, давления, расстояния",
             "yt_category": 28, "preset": "ocean", "visual_base": "deep ocean, blue light rays, underwater"},
        ],
    },
    {
        "id": "facts", "label": "Познавательное", "icon": "🔭",
        "children": [
            {"id": "facts.space", "label": "Космос", "icon": "🚀",
             "niche": "космос: планеты, звёзды, чёрные дыры, всё самое интересное",
             "yt_category": 28, "preset": "cosmos", "visual_base": "space illustration, nebula, stars"},
            {"id": "facts.ocean", "label": "Океан", "icon": "🌊",
             "niche": "океан: глубины, течения, морские существа",
             "yt_category": 28, "preset": "ocean", "visual_base": "underwater scene, blue gradient, bubbles"},
            {"id": "facts.history", "label": "История", "icon": "🏛️",
             "niche": "история: древние цивилизации, события, люди, которые изменили мир",
             "yt_category": 27, "preset": "sunset", "visual_base": "historical scene, parchment tone, dramatic light"},
            {"id": "facts.animals", "label": "Животные", "icon": "🐾",
             "niche": "животные: необычные способности, повадки, рекорды природы",
             "yt_category": 27, "preset": "forest", "visual_base": "wildlife photography, natural light"},
            {"id": "facts.any", "label": "Факты: любые темы", "icon": "🧠",
             "niche": "удивительные факты на любую тему и любой год: космос, океан, история, техника, природа",
             "yt_category": 27, "preset": "calm", "visual_base": "infographic background, soft gradient"},
            {"id": "facts.tech", "label": "Технологии", "icon": "⚙️",
             "niche": "технологии: как устроены устройства, сети, роботы, будущее",
             "yt_category": 28, "preset": "mono", "visual_base": "technology close up, neon detail"},
        ],
    },
    {
        "id": "stories", "label": "Истории", "icon": "📖",
        "children": [
            {"id": "stories.mystery", "label": "Тайны и загадки", "icon": "🕵️",
             "niche": "неразгаданные тайны и загадки: что известно, что говорят версии",
             "yt_category": 24, "preset": "mono", "visual_base": "mysterious fog, dark silhouette, moody"},
            {"id": "stories.history", "label": "Исторические события", "icon": "⏳",
             "niche": "история глазами очевидцев: как всё было на самом деле",
             "yt_category": 27, "preset": "sunset", "visual_base": "vintage sepia scene, dramatic clouds"},
            {"id": "stories.survival", "label": "Выживание", "icon": "🧭",
             "niche": "истории выживания: как люди выбирались из невозможных ситуаций",
             "yt_category": 24, "preset": "forest", "visual_base": "wilderness, fog, dramatic sky"},
        ],
    },
]

DEFAULT_CATALOG = "video_reviews.games"


def leaves() -> list[dict[str, Any]]:
    """Все листья каталога (плоский список с parent_id/parent_label)."""
    out: list[dict[str, Any]] = []
    for node in CATEGORIES:
        for child in node.get("children", []):
            item = dict(child)
            item["parent_id"] = node["id"]
            item["parent_label"] = node["label"]
            out.append(item)
    return out


def tree(selected: str = "") -> list[dict[str, Any]]:
    """Дерево для панели: [{id,label,icon,children:[{id,label,icon,selected,steam}]}]."""
    sel = resolve(selected) or {}
    sel_id = str(sel.get("id") or "")
    out: list[dict[str, Any]] = []
    for node in CATEGORIES:
        kids = []
        for child in node.get("children", []):
            kids.append(
                {
                    "id": child["id"],
                    "label": child["label"],
                    "icon": child.get("icon", "•"),
                    "steam": bool(child.get("steam_mode")),
                    "year": child.get("steam_year"),
                    "kind": child.get("kind", "facts"),
                    "hint": child.get("niche", ""),
                    "selected": child["id"] == sel_id,
                }
            )
        out.append({"id": node["id"], "label": node["label"], "icon": node.get("icon", "•"), "children": kids})
    return out


def resolve(value: str) -> dict[str, Any] | None:
    """Находит лист каталога по id, пути «Видеообзоры/Игры», «Игры» или части id."""
    raw = str(value or "").strip().lower()
    if not raw:
        return None
    candidates = leaves()
    for leaf in candidates:
        if leaf["id"].lower() == raw:
            return leaf
    parts = [p.strip() for p in raw.replace(">", "/").replace("\\", "/").replace("—", "/").split("/") if p.strip()]
    if parts:
        for leaf in candidates:
            path = f"{leaf['parent_label']}/{leaf['label']}".lower()
            if path == "/".join(parts):
                return leaf
        last = parts[-1]
        for leaf in candidates:
            if leaf["label"].lower() == last:
                return leaf
    for leaf in candidates:
        if raw in leaf["id"].lower() or raw in leaf["label"].lower():
            return leaf
    return None


def leaf_for(cfg_value: str) -> dict[str, Any]:
    leaf = resolve(cfg_value)
    if leaf is None:
        leaf = resolve(DEFAULT_CATALOG)
    assert leaf is not None
    return leaf


def is_steam(leaf: dict[str, Any]) -> bool:
    return bool(leaf.get("steam_mode"))


def title_for(leaf: dict[str, Any], game_title: str, rng: random.Random) -> str:
    """Заголовок выпуска по каталогу и игре (до 90 символов)."""
    kind = leaf.get("kind") or "facts"
    steam_mode = leaf.get("steam_mode")
    year = leaf.get("steam_year")
    game = game_title.strip()[:60]
    if steam_mode == "news":
        options = [f"{game}: что нового в игре", f"{game}: свежие новости и обновления"]
    elif year:
        options = [
            f"Обзор {game} ({year}): хит своего времени",
            f"{game} ({year}): стоит ли играть сейчас?",
            f"Топ игр {year}: {game} и не только" if kind == "top" else f"{game} ({year}): честный разбор",
        ]
    elif steam_mode == "top" or kind == "top":
        options = [f"Топ игр по Steam: {game} в лидерах", f"{game} и другие игры месяца по Steam"]
    else:
        options = [
            f"Обзор {game}: честный разбор",
            f"{game}: стоит ли играть?",
            f"Обзор {game} — что внутри и для кого",
            f"{game}: разбор по фактам",
        ]
    title = rng.choice(options)
    return title[:110]


def description_for(leaf: dict[str, Any], game: dict[str, Any], rng: random.Random) -> str:
    title = str(game.get("title") or "")
    summary = str(game.get("summary") or "")
    lines: list[str] = [f"{title} — {str(leaf.get('label') or '').lower()}."]
    year = leaf.get("steam_year")
    if year and game.get("release_date"):
        lines += ["", f"Игра вышла в {year} году ({game.get('release_date')})."]
    if summary:
        lines += ["", summary[:500]]
    facts: list[str] = []
    if game.get("genres"):
        facts.append("жанры: " + ", ".join(game["genres"][:4]))
    if game.get("developers"):
        facts.append("разработчик: " + ", ".join(game["developers"][:2]))
    if game.get("release_date"):
        facts.append("релиз: " + str(game["release_date"]))
    if game.get("platforms"):
        facts.append("платформы: " + ", ".join(game["platforms"]))
    if game.get("price_note"):
        facts.append("цена: " + str(game["price_note"]))
    if game.get("review_pct") is not None:
        facts.append(f"отзывы Steam: {game['review_pct']}% положительных" + (f" из {game.get('review_total')}" if game.get("review_total") else ""))
    if facts:
        lines += ["", "Факты из Steam: " + "; ".join(facts)]
    if game.get("store_url"):
        lines += ["", f"Страница игры в Steam: {game['store_url']}"]
    lines += ["", "Сценарий подготовлен ИИ, кадры — из открытой карточки игры в Steam."]
    lines += ["", "Темы: " + ", ".join((game.get("tags") or ["обзор", "игра", "steam"])[:8])]
    return "\n".join(lines)[:4800]


def context_lines(game: dict[str, Any], leaf: dict[str, Any]) -> list[str]:
    """Факты для ИИ (чтобы сценарий не выдумывал то, чего нет в Steam)."""
    lines: list[str] = []
    if game.get("title"):
        lines.append(f"Название: {game['title']}")
    if game.get("summary"):
        lines.append(f"Описание из Steam: {game['summary'][:600]}")
    if game.get("genres"):
        lines.append("Жанры: " + ", ".join(game["genres"][:5]))
    if game.get("developers"):
        lines.append("Разработчик: " + ", ".join(game["developers"][:3]))
    if game.get("release_date"):
        lines.append(f"Дата релиза: {game['release_date']}")
    if game.get("platforms"):
        lines.append("Платформы: " + ", ".join(game["platforms"]))
    if game.get("price_note"):
        lines.append(f"Цена: {game['price_note']}")
    if game.get("review_pct") is not None:
        lines.append(f"Отзывы Steam: {game['review_pct']}% положительных из {game.get('review_total') or '?'} отзывов")
    if game.get("store_url"):
        lines.append(f"Ссылка: {game['store_url']}")
    reviews = game.get("reviews_sample") or []
    for i, review in enumerate(reviews[:3], start=1):
        mark = "положительный" if review.get("voted_up") else "отрицательный"
        lines.append(f"Отзыв игрока ({mark}): {str(review.get('text') or '')[:220]}")
    news = game.get("news") or []
    for item in news[:3]:
        lines.append(f"Новость: {item.get('title', '')} — {str(item.get('contents') or '')[:200]}")
    return lines