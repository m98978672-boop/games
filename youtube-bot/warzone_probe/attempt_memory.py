"""Bounded, untrusted attempt history; visual similarity is not game failure."""
import json
import os
import re
import tempfile
from pathlib import Path

STALLED = frozenset({'menu_stalled', 'mission_stalled'})
REASONS = STALLED | {'step_limit'}


def _valid(record):
    return (isinstance(record, dict) and set(record) == {'stop_reason', 'actions'}
            and isinstance(record['stop_reason'], str) and record['stop_reason'] in REASONS
            and isinstance(record['actions'], list)
            and len(record['actions']) <= 8
            and all(isinstance(a, str) and re.fullmatch(r'[A-Z0-9_]{1,30}', a)
                    for a in record['actions']))


def read_memory(path):
    path = Path(path)
    if path.is_symlink():
        raise ValueError('Memory cannot be a symlink')
    if not path.exists():
        return []
    if not path.is_file() or path.stat().st_size > 65536:
        raise ValueError('Invalid attempt memory file')
    data = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(data, list) or len(data) > 32 or not all(_valid(r) for r in data):
        raise ValueError('Invalid attempt memory')
    return data


def append_memory(path, reason, actions):
    path = Path(path)
    record = {'stop_reason': reason, 'actions': list(actions)}
    if not _valid(record):
        raise ValueError('Invalid attempt memory record')
    records = (read_memory(path) + [record])[-32:]
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix='.attempt-memory-', dir=path.parent)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(records, f)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
