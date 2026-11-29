import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from review_workflow_format import choose_format
from schedule_policy import CRON_SLOTS

class ReviewWorkflowFormatTests(unittest.TestCase):
    def test_schedule_uses_event_cron_not_current_time(self):
        # The category comes from the slot the cron serves, never from the clock.
        from schedule_policy import slot_format
        for cron, (_, slot_at) in CRON_SLOTS.items():
            with self.subTest(cron=cron):
                self.assertEqual(choose_format('schedule', cron, ''), slot_format(slot_at))
        # A manual format input never overrides a scheduled lane.
        self.assertEqual(choose_format('schedule', '0 0 * * *', 'short'), 'long')

    def test_every_scheduled_cron_maps_to_the_right_format(self):
        # The old build recognised only two literals, so 7 of 8 scheduled runs
        # died on "Unknown scheduled review event". Every known cron must work.
        self.assertEqual(len(CRON_SLOTS), 4)
        kinds = [choose_format('schedule', cron, '') for cron in CRON_SLOTS]
        self.assertEqual(kinds.count('short'), 2)
        self.assertEqual(kinds.count('long'), 1)
        # One gameplay firing a day, recognised as its own category.
        self.assertEqual(kinds.count('gameplay'), 1)
    def test_review_slots_and_utc_firings_match_owner_cadence(self):
        from datetime import datetime, timezone
        from schedule_policy import CHANNEL_TZ, served_slot
        expected = {
            '0 2 * * *': ('short', '08:00'),
            '0 6 * * *': ('short', '12:00'),
            '0 0 * * *': ('long', '06:00'),
        }
        for cron, (kind, local_time) in expected.items():
            with self.subTest(cron=cron):
                self.assertEqual(choose_format('schedule', cron, ''), kind)
                hour = int(cron.split()[1])
                fired = datetime(2026, 11, 21, hour, tzinfo=timezone.utc)
                slot = served_slot(cron, now=fired).astimezone(CHANNEL_TZ)
                self.assertEqual(slot.strftime('%Y-%m-%d %H:%M'), '2026-11-21 ' + local_time)

    def test_private_preview_cannot_reach_upload(self):
        root = Path(__file__).resolve().parents[2]
        workflow = (root / '.github/workflows/youtube-shorts-autopilot.yml').read_text()
        upload = workflow.split('- name: Start resumable YouTube upload and schedule', 1)[1].split('- name:', 1)[0]
        self.assertIn('!inputs.review_preview', upload)
        preview = workflow.split('- name: Render a private review preview without publication', 1)[1].split('- name:', 1)[0]
        self.assertIn('if: inputs.review_preview', preview)
        self.assertIn('--preview', preview)
        self.assertIn('Save private review preview', workflow)

    def test_manual_gameplay_and_state_check_cannot_start_review_upload(self):
        root = Path(__file__).resolve().parents[2]
        workflow = (root / '.github/workflows/youtube-shorts-autopilot.yml').read_text()
        review = workflow.split('  create-and-schedule:', 1)[1].split('runs-on:', 1)[0]
        self.assertIn('!inputs.gameplay_episode', review)
        self.assertIn('!inputs.check_topics_only', review)
        self.assertIn('  check-review-state:', workflow)
        self.assertIn('  gameplay-not-ready:', workflow)

    def test_scheduled_gameplay_failure_is_reported_not_silently_skipped(self):
        root = Path(__file__).resolve().parents[2]
        workflow = (root / '.github/workflows/youtube-shorts-autopilot.yml').read_text()
        job = workflow.split('  gameplay-not-ready:', 1)[1].split('  check-puzzle-episode:', 1)[0]
        self.assertIn("github.event_name == 'schedule'", job)
        self.assertIn("github.event.schedule == '0 14 * * *'", job)
        self.assertIn('exit 1', job)
        self.assertNotIn('publish_to_supabase.py', job)

    def test_uncertain_queue_never_retries_render(self):
        root = Path(__file__).resolve().parents[2]
        workflow = (root / '.github/workflows/youtube-shorts-autopilot.yml').read_text()
        render = workflow.split('- name: Generate a Steam-sourced Russian game review', 1)[1].split('- name:', 1)[0]
        self.assertIn('status=$?', render)
        self.assertIn('[ "$status" = 3 ] || [ "$status" = 75 ]', render)
        self.assertIn('exit "$status"', render)

    def test_manual_format_and_fail_closed(self):
        for kind in ('short', 'long'):
            self.assertEqual(choose_format('workflow_dispatch', '', kind), kind)
        for args in (('schedule', '0 23 * * *', ''), ('push', '', 'long'), ('workflow_dispatch', '', 'bad')):
            with self.subTest(args=args), self.assertRaises(ValueError): choose_format(*args)
    def test_single_long_schedule_and_auth_path_are_coordinated(self):
        root = Path(__file__).resolve().parents[2]
        authorized = (root / '.github/workflows/youtube-shorts-autopilot.yml').read_text()
        legacy = (root / '.github/workflows/youtube-longform-autopilot.yml').read_text()
        # Every cron in the policy table must actually be in the workflow, and
        # the workflow must not schedule anything the policy does not know.
        import re
        schedule = authorized.split('  schedule:', 1)[1].split('  workflow_dispatch:', 1)[0]
        actual = re.findall(r'cron:\s*["\']([^"\']+)["\']', schedule)
        self.assertEqual(set(actual), set(CRON_SLOTS))
        self.assertEqual(len(actual), len(CRON_SLOTS))

        self.assertIn('review_workflow_format.py', authorized)
        self.assertIn('timeout-minutes: 150', authorized)
        self.assertIn('for attempt in 1 2; do', authorized)
        self.assertLess(authorized.index('for attempt in 1 2; do'), authorized.index('publish_to_supabase.py'))
        self.assertNotIn('schedule:', legacy)
        self.assertNotIn('publish_to_supabase.py', legacy)
        self.assertIn('youtube-shorts-autopilot.yml', legacy)

    def test_gameplay_firing_is_isolated_from_the_review_lane(self):
        # The 18:00 gameplay firing is a third category. If it is not excluded,
        # it renders a tenth review and takes the Shorts lane, so a Short waits
        # behind a gameplay run.
        root = Path(__file__).resolve().parents[2]
        workflow = (root / '.github/workflows/youtube-shorts-autopilot.yml').read_text(encoding='utf-8')
        self.assertIn("github.event.schedule == '0 14 * * *'", workflow)
        # A single serial publisher lane prevents interleaved uploads.
        self.assertIn('group: youtube-shorts-autopilot', workflow)
        self.assertIn('cancel-in-progress: false', workflow)
        # And the review render is explicitly skipped for it.
        start = workflow.index('  create-and-schedule:')
        condition = workflow[start:workflow.index('runs-on', start)]
        self.assertIn('0 14 * * *', condition)

    def test_monitor_reports_but_does_not_retry_upload(self):
        root = Path(__file__).resolve().parents[2]
        monitor = (root / '.github/workflows/youtube-autopilot-monitor.yml').read_text()
        self.assertIn('YouTube reviews autopilot (Shorts and long)', monitor)
        self.assertIn("github.event.workflow_run.conclusion)", monitor)
        self.assertIn('"timed_out"', monitor)
        self.assertIn('"startup_failure"', monitor)
        self.assertIn('gh issue create', monitor)
        self.assertNotIn('publish_to_supabase.py', monitor)
        self.assertNotIn('gh run rerun', monitor)
        self.assertNotIn('gh workflow run', monitor)
        # The monitor reports the run link, without copying potentially sensitive logs.
        self.assertIn('RUN_URL', monitor)
        self.assertIn('секреты и полные логи', monitor)

if __name__ == '__main__': unittest.main()
