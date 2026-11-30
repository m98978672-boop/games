"""Durable private transition evidence, not automatic success labels or training.

Frames are stored separately. Pixel difference is diagnostic, so all outcomes
remain unknown until a trustworthy game-state verifier exists. No free-form
model output is written into this log or promoted to a training target.
"""
import json
import math
import os
import re
from pathlib import Path

TOKEN = re.compile(r'[A-Z0-9_]{1,30}\Z')
SHA256 = re.compile(r'[0-9a-f]{64}\Z')
FEEDBACK = frozenset({'visible_change', 'little_visible_change'})


class ExperienceLog:
    def __init__(self, folder):
        self.path = Path(folder) / 'experience.jsonl'
        self.last_step = 0
        # Never overwrite old experience, follow a symlink or reuse a partial log.
        flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
        if hasattr(os, 'O_NOFOLLOW'):
            flags |= os.O_NOFOLLOW
        self.fd = os.open(self.path, flags, 0o600)

    def append(self, event):
        step = event.get('step')
        action = event.get('action')
        elapsed = event.get('elapsed_seconds')
        feedback = event.get('frame_feedback')
        evidence = event.get('visual_evidence')
        if (type(step) is not int or step != self.last_step + 1 or step > 60
                or not isinstance(action, str) or not TOKEN.fullmatch(action)
                or type(elapsed) not in (int, float) or not math.isfinite(elapsed) or elapsed < 0
                or not isinstance(feedback, dict) or feedback.get('assessment') not in FEEDBACK
                or feedback.get('action_success_verified') is not False
                or not isinstance(evidence, dict)):
            raise ValueError('Invalid experience event')
        frames = {}
        for phase in ('before', 'after'):
            item = evidence.get(phase)
            if (not isinstance(item, dict) or item.get('path') != f'action-frames/{step:02}-{phase}.jpg'
                    or not isinstance(item.get('sha256'), str) or not SHA256.fullmatch(item['sha256'])):
                raise ValueError('Invalid frame evidence')
            frames[phase] = item['sha256']
        record = {'step': step, 'action': action, 'elapsed_seconds': elapsed,
                  'visual_change': feedback['assessment'], 'frame_sha256': frames,
                  'outcome': 'unknown', 'reward': None}
        data = (json.dumps(record, separators=(',', ':'), ensure_ascii=True) + '\n').encode('ascii')
        with os.fdopen(os.dup(self.fd), 'ab') as file:
            file.write(data)
            file.flush()
            os.fsync(file.fileno())
        self.last_step = step

    def close(self):
        if self.fd is not None:
            os.close(self.fd)
            self.fd = None
