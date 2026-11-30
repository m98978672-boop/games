"""Private Warzone recording probe; failures are not victories or publishable reviews."""
import hashlib
import io
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from strategy_qwen import StrategyQwen
from warzone_probe.visual_feedback import compare_frames
from warzone_probe.guide_lookup import load_guide
from warzone_probe.experience_log import ExperienceLog

CONTAINER = 'kvenya-warzone-private'


def menu_stalled(trace, campaign_selected):
    # Stop wasting recording time in an unidentified static menu.  This is
    # not an assertion that the game failed or that a campaign was started.
    return (not campaign_selected and len(trace) >= 5 and
            all(not event['ocr_menu'] and event['frame_feedback']['assessment'] == 'little_visible_change'
                for event in trace[-5:]))

def mission_stalled(trace, campaign_selected):
    # A long sequence of similar frames is a diagnostic, not a judgment that
    # inputs failed or the campaign is finished. Stop a private experiment
    # instead of spending many minutes generating static footage.
    return (campaign_selected and len(trace) >= 12 and
            all(not event['ocr_menu'] and event['frame_feedback']['assessment'] == 'little_visible_change'
                for event in trace[-12:]))


def save_action_frame(folder, step, phase, png):
    """Preserve bounded visual evidence; never label it as success or failure."""
    if type(step) is not int or not 1 <= step <= 60 or phase not in ('before', 'after'):
        raise ValueError('Invalid evidence identity')
    if not isinstance(png, bytes) or not 0 < len(png) <= 2_000_000:
        raise ValueError('Invalid evidence frame')
    with Image.open(io.BytesIO(png)) as image:
        if image.format != 'PNG' or image.size != (800, 600):
            raise ValueError('Expected an 800x600 PNG')
        image = image.convert('RGB')
    destination = folder / 'action-frames'
    destination.mkdir(exist_ok=True)
    relative = f'action-frames/{step:02}-{phase}.jpg'
    path = folder / relative
    if path.exists() or path.is_symlink():
        raise ValueError('Evidence frame already exists')
    image.save(path, 'JPEG', quality=85, optimize=True)
    return {'path': relative, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}


def call(*args, timeout=30, capture=False):
    return subprocess.run(['docker', *args], check=True, timeout=timeout, capture_output=capture)

def run(out, *, prior_stall=False, previous_actions=()):
    out.mkdir(parents=True, exist_ok=True)
    trace = []
    stop_reason = 'step_limit'
    start = time.monotonic()
    experience = ExperienceLog(out)
    try:
        call('run', '-d', '--name', CONTAINER, '--network', 'none', '--cap-drop', 'ALL',
             '--security-opt', 'no-new-privileges', '--pids-limit', '256', '--memory', '3g',
             '--cpus', '2', 'kvenya-warzone-private:1', capture=True)
    except BaseException:
        experience.close()
        raise
    try:
        for _ in range(120):
            if subprocess.run(['docker', 'exec', CONTAINER, 'test', '-f', '/out/ready'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0: break
            if subprocess.run(['docker', 'inspect', '-f', '{{.State.Running}}', CONTAINER], capture_output=True, text=True).stdout.strip() != 'true':
                raise RuntimeError('Warzone container stopped before the desktop was ready')
            time.sleep(1)
        else: raise RuntimeError('Warzone desktop did not become ready')
        start = float(call('exec', CONTAINER, 'cat', '/out/record-start-monotonic', capture=True).stdout)
        if start <= 0 or start > time.monotonic():
            raise RuntimeError('Invalid recording clock')
        guide = ''
        if os.environ.get('WARZONE_GUIDE_PATH'):
            guide = load_guide(os.environ['WARZONE_GUIDE_PATH'])
        agent = StrategyQwen(allow_drag=False, semantic_mission=True, fast_mission=True, prior_stall=prior_stall, previous_actions=previous_actions, guide=guide)
        for index in range(60):
            shot = call('exec', CONTAINER, 'python3', '/app/container.py', 'screenshot', capture=True).stdout
            before_at = round(time.monotonic()-start, 2)
            if index in (0, 7, 15, 23, 35, 47, 59):
                (out / f'frame-{index + 1:02}.png').write_bytes(shot)
            action, command = agent.choose(shot)
            at = round(time.monotonic()-start, 2)
            call('exec', CONTAINER, 'python3', '/app/container.py', 'action', json.dumps(command), capture=True)
            time.sleep(2)
            after = call('exec', CONTAINER, 'python3', '/app/container.py', 'screenshot', capture=True).stdout
            after_at = round(time.monotonic()-start, 2)
            if not 0 <= before_at <= at <= after_at:
                raise RuntimeError('Invalid action evidence timestamps')
            feedback = compare_frames(shot, after)
            evidence = {'before': save_action_frame(out, index+1, 'before', shot),
                        'after': save_action_frame(out, index+1, 'after', after)}
            if action == 'DISMISS_MISSING_VIDEOS':
                (out / 'notice-before.png').write_bytes(shot)
                (out / 'notice-after.png').write_bytes(after)
            (out / 'final-frame.png').write_bytes(after)
            agent.frame_feedback = feedback['assessment']
            trace.append({'step': index+1, 'elapsed_seconds': at, 'action': action, 'command': command,
                          'before_elapsed_seconds': before_at, 'after_elapsed_seconds': after_at,
                          'ocr_menu': agent.last_menu, 'model_observation': agent.last_observation,
                          'frame_feedback': feedback, 'visual_evidence': evidence})
            experience.append(trace[-1])
            print(f'Action {index+1}: {action} at {at}s; {feedback["assessment"]}', flush=True)
            if menu_stalled(trace, agent.campaign_selected):
                stop_reason = 'menu_stalled'
                print('Stopping private capture: unidentified menu remained static.', flush=True)
                break
            if mission_stalled(trace, agent.campaign_selected):
                stop_reason = 'mission_stalled'
                print('Stopping private capture: the view remained similar after varied inputs; outcome is unknown.', flush=True)
                break
    finally:
        experience.close()
        (out / 'trace.json').write_text(json.dumps({'private_probe': True, 'victory_verified': False, 'review_ready': False, 'stop_reason': stop_reason, 'actions': trace}, ensure_ascii=False, indent=2))
        subprocess.run(['docker', 'exec', CONTAINER, 'touch', '/out/stop'], timeout=10, capture_output=True)
        try: subprocess.run(['docker', 'wait', CONTAINER], timeout=35, capture_output=True)
        except subprocess.TimeoutExpired: subprocess.run(['docker', 'stop', '-t', '5', CONTAINER], timeout=15, capture_output=True)
        with (out / 'container.log').open('wb') as log:
            subprocess.run(['docker', 'logs', CONTAINER], stdout=log, stderr=subprocess.STDOUT, timeout=15)
        # Container has no credentials or network; surface only a bounded log tail.
        tail = (out / 'container.log').read_text(errors='replace')[-3500:]
        print('Container log tail:', tail, flush=True)
        if not trace:
            print('::error::Warzone startup log: ' + tail.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A'), flush=True)
        subprocess.run(['docker', 'cp', CONTAINER+':/out/capture.mp4', str(out/'capture.mp4')], timeout=60, capture_output=True)
        subprocess.run(['docker', 'rm', '-f', CONTAINER], timeout=15, capture_output=True)

if __name__ == '__main__':
    try:
        run(Path(sys.argv[1]))
    except Exception:
        import traceback
        error = traceback.format_exc()[-3500:]
        print('::error::Private probe failed: ' + error.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A'), flush=True)
        raise

