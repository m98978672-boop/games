import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import run_game_review as review


class ScheduledReviewContract(unittest.TestCase):
    def test_wrong_format_fails_before_render(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch.dict(os.environ, {'GITHUB_EVENT_NAME': 'schedule', 'REVIEW_SCHEDULE': '0 2 * * *'}, clear=True), \
             patch.object(review, 'load_steam_games') as load:
            with self.assertRaisesRegex(ValueError, 'does not match'):
                review.run(Path(tmp) / 'review.mp4', video_format='long')
            load.assert_not_called()

    def test_unverified_late_slot_fails_before_render(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch.dict(os.environ, {'GITHUB_EVENT_NAME': 'schedule', 'REVIEW_SCHEDULE': '0 2 * * *'}, clear=True), \
             patch.object(review, 'served_slot', return_value=datetime.now(timezone.utc) - timedelta(minutes=1)), \
             patch('review_batch.scheduled_plan', side_effect=RuntimeError('queue unavailable')), \
             patch.object(review, 'load_steam_games') as load:
            with self.assertRaisesRegex(RuntimeError, 'queue unavailable'):
                review.run(Path(tmp) / 'review.mp4')
            load.assert_not_called()

    def test_scheduled_fallback_must_match_fresh_plan(self):
        with tempfile.TemporaryDirectory() as tmp, \
             patch.dict(os.environ, {'GITHUB_EVENT_NAME': 'schedule', 'REVIEW_SCHEDULE': '0 2 * * *',
                                     'MANUAL_PUBLISH_AT': '2026-12-02 12:00'}, clear=True), \
             patch.object(review, 'served_slot', return_value=datetime.now(timezone.utc)), \
             patch('review_batch.scheduled_plan', return_value=['2026-12-03 08:00']), \
             patch.object(review, 'load_steam_games') as load:
            with self.assertRaisesRegex(ValueError, 'does not match'):
                review.run(Path(tmp) / 'review.mp4')
            load.assert_not_called()

    def test_late_slot_uses_checked_plan_before_render(self):
        desired = datetime.now(timezone.utc) + timedelta(hours=4)
        wall = desired.astimezone(review.CHANNEL_TZ).strftime('%Y-%m-%d %H:%M')
        with tempfile.TemporaryDirectory() as tmp, \
             patch.dict(os.environ, {'GITHUB_EVENT_NAME': 'schedule', 'REVIEW_SCHEDULE': '0 2 * * *',
                                     'MANUAL_PUBLISH_AT': wall}, clear=True), \
             patch.object(review, 'served_slot', return_value=datetime.now(timezone.utc) - timedelta(hours=1)), \
             patch('review_batch.scheduled_plan', return_value=[wall]) as planner, \
             patch('publish_to_supabase.read_queue', return_value=[]), \
             patch.object(review, 'load_steam_games', side_effect=RuntimeError('render reached')):
            with self.assertRaisesRegex(RuntimeError, 'render reached'):
                review.run(Path(tmp) / 'review.mp4', video_format='short')
            planner.assert_called_once_with(video_format='short')

    def test_late_render_never_shifts_to_another_slot(self):
        selected = datetime.now(timezone.utc) + timedelta(hours=3)
        game = {'game_id': '1', 'game_title': 'Game', 'title': 'Review', 'screenshots': [], 'idea_score': 7}
        with tempfile.TemporaryDirectory() as tmp, \
             patch.dict(os.environ, {'GITHUB_EVENT_NAME': 'schedule', 'REVIEW_SCHEDULE': '0 2 * * *'}, clear=True), \
             patch.object(review, 'served_slot', return_value=selected), \
             patch('publish_to_supabase.read_queue', return_value=[]), \
             patch.object(review, 'load_steam_games', return_value=[{}]), \
             patch.object(review, 'generate_game_review', return_value=game), \
             patch.object(review, 'download_screenshots', return_value=[]), \
             patch.object(review, 'render_short', return_value={}), \
             patch.object(review, 'resolve_manual_after_render', return_value=(selected + timedelta(days=1), True)):
            with self.assertRaisesRegex(ValueError, 'refusing to shift or upload'):
                review.run(Path(tmp) / 'review.mp4')
            self.assertFalse((Path(tmp) / 'review.result.json').exists())


if __name__ == '__main__': unittest.main()
