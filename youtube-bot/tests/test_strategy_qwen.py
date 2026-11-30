import io
import sys
import unittest
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from strategy_qwen import StrategyQwen, center, marked_image


def screenshot(size=(800,600)):
    data=io.BytesIO(); Image.new('RGB',size).save(data,format='PNG'); return data.getvalue()

class StrategyQwenTests(unittest.TestCase):
    def test_known_missing_videos_notice_is_dismissed_without_a_game_action(self):
        def no_model(*args, **kwargs):
            raise AssertionError('UI notice should not invoke a model decision')
        agent = StrategyQwen(menu_scanner=lambda image:[{'label':'dismiss missing videos', 'at':(450,80)}],
                             observer=no_model, generator=no_model, semantic_mission=True)
        agent.campaign_selected = True
        self.assertEqual(agent.choose(screenshot()), ('DISMISS_MISSING_VIDEOS', {'type':'click','at':(450,80),'button':'left'}))

    def test_grid_click_is_model_choice(self):
        agent=StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'test screen', generator=lambda image,prompt,allowed:'LAA')
        self.assertEqual(agent.choose(screenshot()),('LAA', {'type':'click','at':(80,50),'button':'left'}))
        self.assertEqual(center('FE'),(720,550))
    def test_drag_has_two_model_decisions_no_scripted_target(self):
        seq=iter(['SAA','DCD'])
        agent=StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'test screen', generator=lambda image,prompt,allowed:next(seq))
        agent.menu_actions = 4
        self.assertEqual(agent.choose(screenshot())[1],{'type':'wait'})
        self.assertEqual(agent.choose(screenshot())[1],{'type':'drag','start':(80,50),'end':(560,250)})
    def test_menu_cannot_start_by_dragging(self):
        agent=StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'test screen', generator=lambda image,prompt,allowed:'SAD')
        with self.assertRaises(ValueError): agent.choose(screenshot())
        self.assertEqual(agent.menu_actions, 0)
        agent.generator = lambda image,prompt,allowed:'LAA'
        agent.choose(screenshot())
        self.assertEqual(agent.menu_actions, 1)

    def test_model_must_choose_detected_menu_token(self):
        choices = [{'label':'single player', 'at':(402, 275)}, {'label':'tutorial', 'at':(398,350)}]
        agent = StrategyQwen(menu_scanner=lambda image:choices, observer=lambda image:'menu',
                             generator=lambda image,prompt,allowed:'MAB')
        self.assertEqual(agent.choose(screenshot()), ('MAB', {'type':'click', 'at':(398,350), 'button':'left'}))
        agent.generator = lambda image,prompt,allowed:'LAA'
        with self.assertRaises(ValueError): agent.choose(screenshot())

    def test_repeated_drag_anchor_is_not_reused(self):
        selected = []
        agent=StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'test screen',
                           generator=lambda image,prompt,allowed:(selected.extend(allowed) or 'LAA'))
        agent.menu_actions = 4
        agent.history = ['SAA', 'DAA', 'SAA', 'DAA']
        agent.choose(screenshot())
        self.assertNotIn('SAA', selected)
        self.assertIn('SAB', selected)

    def test_probe_disables_drag_and_filters_recent_inputs_after_static_frame(self):
        selected = []
        agent = StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'map', allow_drag=False,
                             generator=lambda image,prompt,allowed:(selected.extend(allowed) or 'LAB'))
        agent.menu_actions = 10
        agent.history = ['LAA','RAB']
        agent.frame_feedback = 'little_visible_change'
        self.assertEqual(agent.choose(screenshot())[0], 'LAB')
        self.assertNotIn('SAA', selected)
        self.assertNotIn('LAA', selected)
        self.assertNotIn('RAB', selected)
        self.assertIn('RAC', selected)

    def test_previous_stall_is_a_hint_not_a_success_claim(self):
        prompts = []
        def choose(image, prompt, allowed):
            prompts.append(prompt)
            return 'MOVEBC'
        agent = StrategyQwen(menu_scanner=lambda image: [], generator=choose,
                             semantic_mission=True, fast_mission=True, prior_stall=True, previous_actions=('BUILD', 'SELECTALL'))
        agent.campaign_selected = True
        agent.choose(screenshot())
        self.assertIn('previous attempt ended with a static view', prompts[0])
        self.assertIn('not proof any action failed', prompts[0])
        self.assertIn("('BUILD', 'SELECTALL')", prompts[0])

    def test_fast_mission_uses_one_model_choice_and_left_click(self):
        calls = []
        def choose(image, prompt, allowed):
            calls.append(allowed)
            return 'MOVEBC'
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=choose, semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        self.assertEqual(agent.choose(screenshot()), ('MOVE_BC', {'type': 'click', 'at': (400, 150), 'button': 'left'}))
        self.assertEqual(len(calls), 1)
        self.assertNotIn('MOVEAA', calls[0])

    def test_fast_mission_avoids_selection_loop(self):
        choices = []
        def choose(image, prompt, allowed):
            choices.extend(allowed)
            return 'MOVEBC'
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=choose, semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['SELECT_ED', 'SELECT_ED']
        agent.frame_feedback = 'little_visible_change'
        self.assertEqual(agent.choose(screenshot())[0], 'MOVE_BC')
        self.assertFalse(any(option.startswith('SELECT') for option in choices))
        self.assertIn('UP', choices)

    def test_fast_mission_avoids_alternating_selection_loop(self):
        seen = []
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=lambda image, prompt, allowed: (seen.extend(allowed) or 'MOVEBC'),
                             semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['SELECT_ED', 'SELECTALL', 'SELECT_ED']
        agent.frame_feedback = 'little_visible_change'
        self.assertEqual(agent.choose(screenshot())[0], 'MOVE_BC')
        self.assertFalse(any(item.startswith('SELECT') for item in seen))
        self.assertIn('MOVEBC', seen)

    def test_fast_mission_does_not_keep_panning_same_direction(self):
        seen = []
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=lambda image, prompt, allowed: (seen.extend(allowed) or 'MOVEBC'),
                             semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['RIGHT', 'SELECT_ED', 'SELECT_ED', 'RIGHT']
        self.assertEqual(agent.choose(screenshot())[0], 'MOVE_BC')
        self.assertNotIn('RIGHT', seen)

    def test_fast_mission_breaks_observed_four_action_static_cycle(self):
        seen = []
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=lambda image, prompt, allowed: (seen.extend(allowed) or 'MOVEBC'),
                             semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['MOVE_ED', 'MOVE_EA', 'SELECT_ED', 'SELECTALL'] * 2
        agent.frame_feedback = 'little_visible_change'
        self.assertEqual(agent.choose(screenshot())[0], 'MOVE_BC')
        for repeated in ('MOVEED', 'MOVEEA', 'SELECTED', 'SELECTALL'):
            self.assertNotIn(repeated, seen)
        self.assertIn('SPACE', seen)

    def test_stagnation_offers_untried_actions_and_resets_on_change(self):
        prompts, offered = [], []
        def choose(image, prompt, allowed):
            prompts.append(prompt)
            offered.append(allowed)
            return 'MOVEBC'
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=choose, semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['MOVE_ED', 'SELECT_ED', 'MOVE_EA', 'SELECTALL']
        agent.frame_feedback = 'little_visible_change'
        agent.stagnant_steps = 3
        agent.choose(screenshot())
        for action in ('MOVEED', 'SELECTED', 'MOVEEA', 'SELECTALL'):
            self.assertNotIn(action, offered[0])
        self.assertIn('consecutive similar comparisons: 4', prompts[0])
        agent.frame_feedback = 'visible_change'
        agent.choose(screenshot())
        self.assertEqual(agent.stagnant_steps, 0)
        self.assertIn('does not prove success', prompts[1])

    def test_build_followup_focuses_fast_find_without_assuming_success(self):
        offered, prompts = [], []
        def choose(image, prompt, allowed):
            offered.append(allowed)
            prompts.append(prompt)
            return 'WAIT'
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=choose, semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['BUILD']
        self.assertEqual(agent.choose(screenshot()), ('WAIT', {'type': 'wait'}))
        self.assertEqual(set(offered[0]), {f'UI{r}{c}' for r in 'EF' for c in 'BCDE'} | {'WAIT'})
        self.assertIn('Do not assume the panel opened', prompts[0])

    def test_build_structure_and_placement_remain_vision_choices(self):
        offered, prompts = [], []
        def choose(image, prompt, allowed):
            offered.append(allowed)
            prompts.append(prompt)
            return 'WAIT'
        agent = StrategyQwen(menu_scanner=lambda image: [], generator=choose,
                             semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['BUILD', 'UI_ED']
        self.assertEqual(agent.choose(screenshot())[0], 'WAIT')
        self.assertEqual(set(offered[-1]), {'UIAA', 'UIBA', 'UICA', 'UIDA', 'WAIT'})
        self.assertIn('otherwise WAIT', prompts[-1])
        agent.history = ['BUILD', 'UI_ED', 'UI_CA']
        self.assertEqual(agent.choose(screenshot())[0], 'WAIT')
        self.assertTrue(all(x.startswith('HOVER') or x == 'WAIT' for x in offered[-1]))
        self.assertNotIn('HOVERED', offered[-1])  # The bottom HUD is not terrain.
        self.assertIn('HOVERBC', offered[-1])
        self.assertIn('Do not assume construction succeeded', prompts[-1])
        agent.history = ['BUILD', 'UI_ED', 'UI_CA', 'HOVER_BC']
        self.assertEqual(agent.choose(screenshot())[0], 'WAIT')
        self.assertEqual(set(offered[-1]), {'MOVEBC', 'WAIT'})
        self.assertIn('red or absent', prompts[-1])

    def test_build_hover_moves_pointer_without_clicking(self):
        agent = StrategyQwen(menu_scanner=lambda image: [], generator=lambda image, prompt, allowed: 'HOVERBC',
                             semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['BUILD', 'UI_ED', 'UI_CA']
        self.assertEqual(agent.choose(screenshot()), ('HOVER_BC', {'type': 'hover', 'at': (400, 150)}))

    def test_build_hover_can_be_confirmed_at_exact_same_cell(self):
        answers = iter(['HOVERBC', 'MOVEBC'])
        agent = StrategyQwen(menu_scanner=lambda image: [], generator=lambda image, prompt, allowed: next(answers),
                             semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        agent.history = ['BUILD', 'UI_ED', 'UI_CA']
        hover = agent.choose(screenshot())
        place = agent.choose(screenshot())
        self.assertEqual(hover[1], {'type': 'hover', 'at': (400, 150)})
        self.assertEqual(place[1], {'type': 'click', 'at': (400, 150), 'button': 'left'})

    def test_fast_mission_model_can_move_camera(self):
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=lambda image, prompt, allowed: 'UP', semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        self.assertEqual(agent.choose(screenshot()), ('UP', {'type': 'key', 'key': 'up'}))

    def test_fast_mission_can_follow_selected_units_on_dark_map(self):
        prompts = []
        def choose(image, prompt, allowed):
            prompts.append(prompt)
            self.assertIn('SPACE', allowed)
            return 'SPACE'
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=choose, semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        self.assertEqual(agent.choose(screenshot()), ('SPACE', {'type': 'key', 'key': 'space'}))
        self.assertIn('mostly dark', prompts[0])

    def test_fast_mission_can_choose_build_and_interface_click(self):
        answers = iter(['TRUCKS', 'BUILD', 'UIFB', 'CD'])
        seen = []
        def choose(image, prompt, allowed):
            seen.append((prompt, allowed))
            return next(answers)
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: self.fail('extra inference'),
                             generator=choose, semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        self.assertEqual(agent.choose(screenshot()), ('TRUCKS', {'type': 'key', 'key': 'select_trucks'}))
        self.assertEqual(agent.choose(screenshot()), ('BUILD', {'type': 'key', 'key': 'build'}))
        self.assertEqual(agent.choose(screenshot()), ('UI_FB', {'type': 'click', 'at': (300, 562), 'button': 'left'}))
        self.assertIn('RESEARCH', seen[0][1])
        self.assertIn('FACTORY', seen[0][1])
        self.assertIn('UIEA', seen[0][1])
        self.assertIn('UIFA', seen[0][1])
        self.assertNotIn('UICD', seen[0][1])
        self.assertNotIn('UICB', seen[0][1])
        self.assertIn('do not assume a menu click worked', seen[0][0])
        self.assertIn('Later objectives may differ', seen[0][0])
        self.assertIn('menus are normally along the left or bottom edge', seen[0][0])

    def test_interface_subcell_stays_within_original_cell(self):
        from strategy_qwen import ui_subcell_center, marked_ui_cell
        self.assertEqual(ui_subcell_center('FA', 'AA'), (20, 512))
        self.assertEqual(ui_subcell_center('FA', 'DD'), (140, 587))
        self.assertEqual(marked_ui_cell(screenshot(), 'FA').size, (800, 500))
        with self.assertRaises(ValueError):
            ui_subcell_center('FA', 'ZX')

    def test_fast_mission_refuses_invalid_choice(self):
        agent = StrategyQwen(menu_scanner=lambda image: [], observer=lambda image: 'map',
                             generator=lambda image, prompt, allowed: 'MOVEAA', semantic_mission=True, fast_mission=True)
        agent.campaign_selected = True
        with self.assertRaises(ValueError):
            agent.choose(screenshot())
        self.assertEqual(agent.history, [])

    def test_select_all_is_an_explicit_model_choice(self):
        agent = StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'map',
                             generator=lambda image,prompt,allowed:'SELECTALL', semantic_mission=True)
        agent.campaign_selected = True
        self.assertEqual(agent.choose(screenshot()), ('SELECTALL', {'type':'key','key':'select_all'}))

    def test_semantic_mission_actions_are_two_model_choices(self):
        replies = iter(['SELECT', 'CC', 'MOVE', 'CD'])
        agent = StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'map',
                             generator=lambda image,prompt,allowed:next(replies),
                             allow_drag=False, semantic_mission=True)
        agent.campaign_selected = True
        self.assertEqual(agent.choose(screenshot()), ('SELECT_CC', {'type':'click','at':(400,250),'button':'left'}))
        self.assertEqual(agent.choose(screenshot()), ('MOVE_CD', {'type':'click','at':(560,250),'button':'left'}))
    def test_repeated_semantic_intent_is_temporarily_removed(self):
        seen = []
        def choose(image, prompt, allowed):
            seen.append(allowed)
            return 'MOVE' if 'MOVE' in allowed else 'CC'
        agent = StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'map',
                             generator=choose, allow_drag=False, semantic_mission=True)
        agent.campaign_selected = True
        agent.history = ['SELECT_BB', 'SELECT_CC']
        self.assertEqual(agent.choose(screenshot())[0], 'MOVE_CC')
        self.assertNotIn('SELECT', seen[0])
        self.assertIn('MOVE', seen[0])

    def test_static_screen_restricts_recent_mission_intents(self):
        calls = []
        def choose(image, prompt, allowed):
            calls.append(allowed)
            return 'MOVE' if 'MOVE' in allowed else 'CC'
        agent = StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'map',
                             generator=choose, allow_drag=False, semantic_mission=True)
        agent.campaign_selected = True
        agent.frame_feedback = 'little_visible_change'
        agent.history = ['SELECT_BB', 'SELECT_CC', 'PANDOWN']
        self.assertEqual(agent.choose(screenshot())[0], 'MOVE_CC')
        self.assertNotIn('SELECT', calls[0])
        self.assertNotIn('PANDOWN', calls[0])
        self.assertIn('MOVE', calls[0])

    def test_semantic_selection_rejects_unpermitted_target(self):
        replies = iter(['SELECT', 'AA'])  # The top margin is outside the map area.
        agent = StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'map',
                             generator=lambda image,prompt,allowed:next(replies),
                             allow_drag=False, semantic_mission=True)
        agent.campaign_selected = True
        with self.assertRaises(ValueError): agent.choose(screenshot())
        self.assertEqual(agent.history, [])

    def test_invalid_or_unallowed_answer_never_executes(self):
        agent=StrategyQwen(menu_scanner=lambda image:[], observer=lambda image:'test screen', generator=lambda image,prompt,allowed:'DELETE /')
        with self.assertRaises(ValueError): agent.choose(screenshot())
        self.assertEqual(agent.history,[])
        with self.assertRaises(ValueError): marked_image(screenshot((80,60)))
