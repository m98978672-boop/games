"""Тесты каталогов: дерево, выбор каталога, тема из Steam (офлайн-заглушка), суточная норма длинных видео."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from youtube_studio import categories, sources, templates  # noqa: E402
from youtube_studio.cli import build_context  # noqa: E402
from youtube_studio.sources import SteamClient, SteamUnavailable  # noqa: E402

FEATURED = {
    "top_sellers": {"items": [{"id": "100", "name": "Космический Шутер"}]},
    "new_releases": {"items": []},
    "coming_soon": {"items": []},
}
DETAILS = {
    "100": {
        "success": True,
        "data": {
            "type": "game",
            "name": "Космический Шутер",
            "short_description": "Русское описание игры достаточно длинное, чтобы пройти проверку на локализацию.",
            "genres": [{"description": "Шутер"}, {"description": "Кооператив"}],
            "developers": ["Студия Космос"],
            "release_date": {"date": "12 мая 2025"},
            "platforms": {"windows": True, "mac": False, "linux": True},
            "screenshots": [{"path_full": "https://shared.akamai.steamstatic.com/store_item_assets/shot1.jpg"}],
            "price_overview": {"final_formatted": "€ 9,99"},
        },
    }
}
REVIEWS_SUMMARY = {"query_summary": {"total_reviews": 1200, "total_positive": 1080, "total_negative": 120, "review_score_desc": "very positive"}}
REVIEWS = {
    "reviews": [
        {"review": "Отличная игра, прошёл на одном дыхании, сюжет и картинка радуют.", "voted_up": True,
         "timestamp_created": 1700000000, "author": {"steamid": "1"}},
        {"review": "Слишком короткая для такой цены, хотелось больше контента.", "voted_up": False,
         "timestamp_created": 1700001000, "author": {"steamid": "2"}},
    ]
}
NEWS = {"appnews": {"newsitems": [{"title": "Патч 1.1", "url": "https://store.steampowered.com/news/1", "date": 1700002000, "contents": "Исправлены ошибки и добавлен новый режим."}]}}


def _fake_http(url: str, **_kwargs):
    if "featuredcategories" in url:
        return FEATURED
    if "appdetails" in url:
        return DETAILS
    if "appreviews" in url:
        return REVIEWS if "language=russian" in url else REVIEWS_SUMMARY
    if "GetNewsForApp" in url:
        return NEWS
    raise SteamUnavailable("неизвестный url: " + url)


DETAILS_2015 = {
    "292030": {
        "success": True,
        "data": {
            "type": "game",
            "name": "Ведьмак 3: Дикая Охота",
            "short_description": "Русское описание игры 2015 года, достаточно длинное для проверки локализации.",
            "genres": [{"description": "Ролевая игра"}],
            "developers": ["CD PROJEKT RED"],
            "release_date": {"date": "19 мая 2015"},
            "platforms": {"windows": True},
            "screenshots": [{"path_full": "https://shared.akamai.steamstatic.com/store_item_assets/w3.jpg"}],
        },
    }
}


def _fake_http_2015(url: str, **_kwargs):
    if "appdetails" in url:
        return DETAILS_2015
    if "appreviews" in url:
        return REVIEWS if "language=russian" in url else REVIEWS_SUMMARY
    return _fake_http(url, **_kwargs)


class TestCatalogs(unittest.TestCase):
    def test_tree_and_resolve(self):
        tree = categories.tree("video_reviews.games")
        self.assertEqual(len(tree), 5)
        self.assertEqual(sum(len(g["children"]) for g in tree), len(categories.leaves()))
        self.assertEqual(len(categories.leaves()), 25)
        self.assertEqual(categories.resolve("video_reviews.games")["label"], "Игры")
        self.assertEqual(categories.resolve("Видеообзоры/Игры")["id"], "video_reviews.games")
        self.assertEqual(categories.resolve("Топ игр по Steam")["id"], "top.games")
        self.assertIsNone(categories.resolve("несуществующий каталог"))
        leaf = categories.leaf_for("ерунда")
        self.assertEqual(leaf["id"], categories.DEFAULT_CATALOG)
        self.assertTrue(categories.is_steam(categories.leaf_for("video_reviews.games")))
        self.assertFalse(categories.is_steam(categories.leaf_for("facts.space")))

    def test_steam_client_offline_stub(self):
        with tempfile.TemporaryDirectory() as td, mock.patch.object(sources, "_http_json", _fake_http):
            client = SteamClient(Path(td) / "cache")
            game = client.pick_game(["999"])
            self.assertEqual(game["title"], "Космический Шутер")
            self.assertEqual(game["review_pct"], 90)
            self.assertEqual(game["review_total"], 1200)
            self.assertEqual(len(game["reviews_sample"]), 2)
            self.assertEqual(len(game["screenshots"]), 1)
            news = client.game_news("100", count=2)
            self.assertEqual(news[0]["title"], "Патч 1.1")
            # повторный выбор той же игры не должен происходить (она уже использована)
            client2 = SteamClient(Path(td) / "cache2")
            with self.assertRaises(SteamUnavailable):
                client2.pick_game(["100"])

    def test_steam_unavailable_raises(self):
        with tempfile.TemporaryDirectory() as td:
            client = SteamClient(Path(td) / "cache")

            def boom(url, **_kw):
                raise SteamUnavailable("сеть недоступна")

            with mock.patch.object(sources, "_http_json", boom):
                with self.assertRaises(SteamUnavailable):
                    client.pick_game([])

    def test_title_description_context(self):
        leaf = categories.leaf_for("video_reviews.games")
        rng = templates.rng_for("test")
        game = {
            "app_id": "100", "title": "Космический Шутер", "summary": "Описание игры",
            "genres": ["Шутер", "Кооператив"], "developers": ["Студия Космос"], "release_date": "12 мая 2025",
            "platforms": ["Windows", "Linux"], "price_note": "€ 9,99", "review_pct": 90, "review_total": 1200,
            "store_url": "https://store.steampowered.com/app/100/",
            "reviews_sample": [{"voted_up": True, "text": "Отличная игра, прошёл на одном дыхании."},
                               {"voted_up": False, "text": "Короткая, зато недорогая."}],
        }
        title = categories.title_for(leaf, game["title"], rng)
        self.assertIn("Космический Шутер", title)
        self.assertLessEqual(len(title), 110)
        desc = categories.description_for(leaf, game, rng)
        self.assertIn("Отзывы Steam", desc.replace("отзывы", "Отзывы"))
        self.assertIn("store.steampowered.com/app/100", desc)
        ctx = categories.context_lines(game, leaf)
        self.assertTrue(any("90%" in line for line in ctx))
        self.assertTrue(any("Отзыв игрока" in line for line in ctx))
        news_leaf = categories.leaf_for("news.games")
        self.assertIn("Космический Шутер", categories.title_for(news_leaf, game["title"], rng))

    def test_scenes_review_templates(self):
        plan = {
            "title": "Обзор Космический Шутер", "topic_key": "steam:100", "steam_mode": "review",
            "preset": "neon", "visual_base": "game screenshot",
            "steam": {
                "title": "Космический Шутер", "summary": "Описание игры", "genres": ["Шутер"], "developers": ["Студия"],
                "release_date": "2025", "platforms": ["Windows"], "price_note": "€ 9,99", "review_pct": 90,
                "review_total": 1200, "reviews_sample": [{"voted_up": True, "text": "Отличная игра, прошёл на одном дыхании."}],
                "news": [{"title": "Патч 1.1", "contents": "Исправлены ошибки."}],
            },
        }
        out = templates.scenes_review(plan, 0, 2500, templates.rng_for("x"), "long")
        self.assertGreaterEqual(len(out["scenes"]), 2)
        total = sum(len(s["text"]) for s in out["scenes"])
        self.assertGreater(total, 200)
        for scene in out["scenes"]:
            self.assertTrue(scene["text"].strip())
            self.assertTrue(scene["heading"])
        joined = " ".join(s["text"] for s in out["scenes"]).lower()
        self.assertIn("отзыв", joined)
        self.assertIn("90%", joined)


class TestCatalog2015(unittest.TestCase):
    def test_leaf_and_year(self):
        leaf = categories.resolve("video_reviews.games_2015")
        self.assertEqual(leaf["parent_label"], "Видеообзоры")
        self.assertEqual(leaf["label"], "Игры 2015")
        self.assertEqual(leaf.get("steam_year"), 2015)
        self.assertEqual(categories.resolve("Видеообзоры/Игры 2015")["id"], "video_reviews.games_2015")
        self.assertEqual(categories.resolve("Топ игр 2015")["id"], "top.games_2015")
        rng = templates.rng_for("2015")
        title = categories.title_for(leaf, "Ведьмак 3: Дикая Охота", rng)
        self.assertIn("2015", title)
        self.assertIn("Ведьмак 3", title)
        desc = categories.description_for(
            leaf, {"title": "Ведьмак 3: Дикая Охота", "summary": "Описание", "release_date": "19 мая 2015"}, rng
        )
        self.assertIn("2015 году", desc)

    def test_pick_game_year_2015(self):
        with tempfile.TemporaryDirectory() as td, mock.patch.object(sources, "_http_json", _fake_http_2015):
            client = SteamClient(Path(td) / "cache")
            game = client.pick_game([], year=2015)
            self.assertEqual(game["title"], "Ведьмак 3: Дикая Охота")
            self.assertEqual(game["release_year"], 2015)
            self.assertIn("2015", game["release_date"])
            # уже использованная игра 2015 года не предлагается повторно
            with self.assertRaises(SteamUnavailable):
                client.pick_game(["292030"], year=2015)

    def test_pick_game_year_skips_wrong_release_year(self):
        with tempfile.TemporaryDirectory() as td, mock.patch.object(sources, "_http_json", _fake_http):
            client = SteamClient(Path(td) / "cache")
            with self.assertRaises(SteamUnavailable):
                client.pick_game([], year=2015)  # у заглушки релиз 2025 года


class TestDailyQuota(unittest.TestCase):
    def setUp(self):
        self._td = tempfile.TemporaryDirectory()
        self.ctx = build_context(self._td.name, demo=True)

    def tearDown(self):
        self._td.cleanup()

    def test_choose_kind_respects_daily_hours(self):
        cfg = self.ctx.cfg
        cfg.set("daily_long_hours", 6.0)
        cfg.set("long_duration_min", 60)
        cfg.set("format", "both")
        store = self.ctx.store
        # 6 длинных роликов по 60 минут = ровно суточная норма
        for _ in range(5):
            store.create_video("long")
        self.assertEqual(self.ctx.pipeline._choose_kind(), "long")
        store.create_video("long")  # теперь 6 часов в работе
        self.assertNotEqual(self.ctx.pipeline._choose_kind(), "long")  # норма выбрана → Shorts
        self.assertEqual(self.ctx.pipeline._choose_kind(), "shorts")

    def test_choose_kind_zero_quota(self):
        cfg = self.ctx.cfg
        cfg.set("daily_long_hours", 0.0)
        cfg.set("format", "both")
        kinds = [self.ctx.pipeline._choose_kind() for _ in range(3)]
        self.assertEqual(kinds, ["shorts", "shorts", "long"])

    def test_choose_kind_only_shorts(self):
        cfg = self.ctx.cfg
        cfg.set("daily_long_hours", 6.0)
        cfg.set("format", "shorts")
        self.assertEqual(self.ctx.pipeline._choose_kind(), "shorts")

    def test_long_hours_today_counts_created_today(self):
        cfg = self.ctx.cfg
        cfg.set("long_duration_min", 60)
        vid = self.ctx.store.create_video("long")
        self.ctx.store.update_video(vid, status="rendered", duration_s=3600.0)
        self.assertAlmostEqual(self.ctx.pipeline._long_seconds_today(), 3600.0, delta=1.0)


class TestSteamPlanInPipeline(unittest.TestCase):
    def test_steam_plan_builds_catalog_video(self):
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            ctx.cfg.set("catalog", "video_reviews.games")
            ctx.steam.download_screenshots = lambda *a, **k: []  # type: ignore[method-assign]
            rng = templates.rng_for("steam-test")
            leaf = categories.leaf_for("video_reviews.games")
            work = Path(td) / "work"
            work.mkdir(parents=True, exist_ok=True)
            with mock.patch.object(sources, "_http_json", _fake_http):
                plan = ctx.pipeline._steam_plan(leaf, "long", rng, work)
            self.assertIsNotNone(plan)
            self.assertEqual(plan["topic_key"], "steam:100")
            self.assertEqual(plan["yt_category"], 20)
            self.assertEqual(plan["catalog"], "video_reviews.games")
            self.assertIn("steam", plan["source"])
            self.assertIn("Космический Шутер", plan["title"])
            self.assertTrue(plan["context"])
            self.assertEqual(json.loads(ctx.store.kv_get("used_steam_apps", "[]")), ["100"])

    def test_steam_fallback_when_unavailable(self):
        with tempfile.TemporaryDirectory() as td:
            ctx = build_context(td, demo=True)
            def boom(url, **kw):
                raise SteamUnavailable("нет сети")

            leaf = categories.leaf_for("video_reviews.games")
            with mock.patch.object(sources, "_http_json", boom):
                plan = ctx.pipeline._steam_plan(leaf, "shorts", templates.rng_for("x"), Path(td))
            self.assertIsNone(plan)


if __name__ == "__main__":
    unittest.main()