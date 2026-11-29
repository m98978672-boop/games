"""Regression tests for the restored coherent expedition story map."""
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('expedition', Path(__file__).resolve().parents[1] / 'tools' / 'expedition.py')
expedition = importlib.util.module_from_spec(spec)
spec.loader.exec_module(expedition)


class StoryMapRegressionTests(unittest.TestCase):
    def test_see_choices_and_cache_roundtrip(self):
        story = expedition.StoryMap()
        node = story.see('A little room with a window', options=['Door', 'Window'])
        self.assertEqual(node['visits'], 1)
        self.assertEqual(node['options'], ['Door', 'Window'])
        story.variant_key = {'room': 'version'}
        story.pressed_old.add(('room', 'Door'))
        clone = expedition.StoryMap()
        self.assertEqual(clone.load_cache(story.to_cache()), 1)
        self.assertEqual(clone.variant_key, {'room': 'version'})
        self.assertEqual(clone.pressed_old, {('room', 'Door')})
        self.assertEqual(clone.see('A little room with a window', options=['Door', 'Window'])['visits'], 2)

    def test_new_choice_is_selected_without_missing_names(self):
        story = expedition.StoryMap()
        node = story.see('A little room with a window', options=['Door', 'Window'])
        choice, fresh = expedition.pick_choice([{'label': 'Door'}, {'label': 'Window'}], set(),
                                                passage=node['key'], story_map=story)
        self.assertIn(choice['label'], ('Door', 'Window'))
        self.assertTrue(fresh)

    def test_schema_less_cache_is_not_misinterpreted(self):
        self.assertEqual(expedition.StoryMap().load_cache({'places': {'invalid': {'text': 'x'}}}), 0)


if __name__ == '__main__':
    unittest.main()
