"""Retry an explicitly stalled private campaign from a fresh isolated container.

A restart is not a victory, not weight training, and does not publish anything.
Prior attempt files are retained; an ambiguous end or infrastructure failure is
not converted to a game defeat. Consecutive attempts are bounded by the runner.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.run import run

STALLED = frozenset({'menu_stalled', 'mission_stalled'})


def run_attempts(output, *, runner=run, max_attempts=2):
    output = Path(output)
    if type(max_attempts) is not int or not 1 <= max_attempts <= 2:
        raise ValueError('A private run can contain one or two attempts')
    if output.exists() or output.is_symlink():
        raise ValueError('Capture destination must be new')
    summaries = []
    previous_actions = ()
    for attempt in range(1, max_attempts + 1):
        # run() creates and removes a disposable networkless container each time.
        # An exception stops the entire experiment; never reinterpret it as defeat.
        runner(output, prior_stall=attempt > 1, previous_actions=previous_actions)
        trace_file, video = output / 'trace.json', output / 'capture.mp4'
        if (trace_file.is_symlink() or not trace_file.is_file()
                or video.is_symlink() or not video.is_file() or video.stat().st_size == 0):
            raise ValueError('Private attempt evidence is incomplete')
        trace = json.loads(trace_file.read_text(encoding='utf-8'))
        if (not isinstance(trace, dict) or trace.get('private_probe') is not True or trace.get('review_ready') is not False
                or trace.get('victory_verified') is not False or not isinstance(trace.get('actions'), list)
                or not trace['actions'] or trace.get('stop_reason') not in STALLED | {'step_limit'}):
            raise ValueError('Incomplete or unsafe private attempt trace')
        recent = [entry.get('action') for entry in trace['actions'][-8:] if isinstance(entry, dict)]
        if any(not isinstance(action, str) or not re.fullmatch(r'[A-Z0-9_]{1,30}', action) for action in recent):
            raise ValueError('Invalid action memory in private trace')
        previous_actions = tuple(recent)
        summaries.append({'attempt': attempt, 'stop_reason': trace['stop_reason'],
                          'victory_verified': False})
        if trace['stop_reason'] not in STALLED or attempt == max_attempts:
            break  # No verified failure: keep the recording; do not assume a loss.
        previous = output.with_name(f'{output.name}-attempt-{attempt:02d}')
        if previous.exists() or previous.is_symlink():
            raise FileExistsError('Previous attempt destination already exists')
        output.rename(previous)
    summary = {'private_probe': True, 'model_weights_trained': False,
               'victory_verified': False, 'attempts': summaries}
    (output / 'attempts.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
    return summary


if __name__ == '__main__':
    run_attempts(sys.argv[1])
