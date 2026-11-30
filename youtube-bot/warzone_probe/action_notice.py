"""Emit paired thumbnails and bounded metadata for one recorded action.

Private debugging only: these are not verification of a gameplay outcome.
"""
import hashlib
import json
import sys
from pathlib import Path
from warzone_probe.frame_notice import encode_thumbnail


def emit(folder, step, phase=None):
    folder = Path(folder)
    if type(step) is not int or not 1 <= step <= 60:
        raise ValueError('Invalid action step')
    trace = json.loads((folder / 'trace.json').read_text(encoding='utf-8'))
    matches = [e for e in trace['actions'] if e.get('step') == step]
    if len(matches) != 1:
        raise ValueError('Missing or duplicate action step')
    event = matches[0]
    print('::notice::ACTION ' + json.dumps({k: event.get(k) for k in
          ('step', 'action', 'command', 'frame_feedback')}, ensure_ascii=True))
    if phase not in (None, 'before', 'after'):
        raise ValueError('Invalid evidence phase')
    limit = 16000 if phase else 4000
    for phase in ((phase,) if phase else ('before', 'after')):
        expected = f'action-frames/{step:02}-{phase}.jpg'
        if event.get('visual_evidence', {}).get(phase, {}).get('path') != expected:
            raise ValueError('Unexpected action evidence path')
        path = folder / expected
        if path.is_symlink() or not path.is_file():
            raise ValueError('Missing action evidence')
        if hashlib.sha256(path.read_bytes()).hexdigest() != event['visual_evidence'][phase].get('sha256'):
            raise ValueError('Action evidence digest mismatch')
        data = encode_thumbnail(path, limit=limit)
        for i in range(0, len(data), 2000):
            print(f'::notice::action-{step:02}-{phase}:{i//2000:03d}:{data[i:i+2000]}')


if __name__ == '__main__':
    emit(sys.argv[1], int(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 else None)
