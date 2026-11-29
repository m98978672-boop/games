"""Recover a validated private attempt-memory backup when Actions cache is gone.

Only artifacts from completed runs of the same workflow and exact branch are
considered. Missing or malformed backups are ignored; raw game text is never
executed or added to a model prompt. GitHub token must have actions:read.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_probe.attempt_memory import read_memory

WORKFLOW = 'youtube-experimental-smoke.yml'
BRANCH = 'arena/5da71980-games'


def gh_json(args):
    result = subprocess.run(['gh', *args], capture_output=True, text=True, check=True, timeout=45)
    if len(result.stdout) > 2_000_000:
        raise ValueError('GitHub response too large')
    return json.loads(result.stdout)


def restore(path, *, query=gh_json, execute=subprocess.run):
    path = Path(path)
    if path.exists() or path.is_symlink():
        # Do not silently replace a corrupt cache with older data.
        read_memory(path)
        return 'cache'
    runs = query(['run', 'list', '--workflow', WORKFLOW, '--branch', BRANCH,
                  '--limit', '100', '--json', 'databaseId,event,headBranch,status'])
    for run in runs:
        run_id = run.get('databaseId')
        if (type(run_id) is not int or run_id <= 0 or run.get('headBranch') != BRANCH
                or run.get('event') != 'workflow_dispatch' or run.get('status') != 'completed'):
            continue
        artifacts = query(['api', f'repos/{{owner}}/{{repo}}/actions/runs/{run_id}/artifacts?per_page=100'])
        if not isinstance(artifacts, dict) or not isinstance(artifacts.get('artifacts'), list):
            continue
        names = [a.get('name') for a in artifacts['artifacts'] if isinstance(a, dict)
                 and a.get('expired') is False and isinstance(a.get('name'), str)
                 and re.fullmatch(fr'warzone-attempt-memory-{run_id}-[1-9][0-9]*', a['name'])]
        names.sort(key=lambda name: int(name.rsplit('-', 1)[-1]), reverse=True)
        for name in names:
            with tempfile.TemporaryDirectory(prefix='warzone-restore-') as tmp:
                try:
                    execute(['gh', 'run', 'download', str(run_id), '--name', name, '--dir', tmp],
                            check=True, capture_output=True, timeout=90)
                    source = Path(tmp) / 'attempts.json'
                    records = read_memory(source)
                    if not source.is_file() or not records:
                        continue
                    path.parent.mkdir(parents=True, exist_ok=True)
                    # Re-serialize validated data; never copy a symlink or extraneous files.
                    content = json.dumps(records, ensure_ascii=True)
                    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
                    with os.fdopen(fd, 'w', encoding='utf-8') as out:
                        out.write(content)
                    return f'artifact:{run_id}'
                except (ValueError, OSError, subprocess.SubprocessError, json.JSONDecodeError):
                    continue
    return 'empty'


if __name__ == '__main__':
    print('Private attempt memory:', restore(sys.argv[1]), flush=True)
