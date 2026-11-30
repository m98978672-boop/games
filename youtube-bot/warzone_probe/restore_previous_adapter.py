"""Recover the pre-regression adapter for a private game probe only.

The two files are independently pinned to the preserved output of the last
successful learning run before the updated release. This does not change the
release or prove that the model has retained every skill.
"""
import hashlib
import os
from pathlib import Path
import tempfile
import sys

PINNED = {
    'adapter_config.json': 'be50a1beb76d6904ff0cd1f735fbf6b0af87a26262f78eba766e4687018b9207',
    'adapter_model.safetensors': '1ec279244d80704f9b240d6605359c13ed655ad7e5a18672e57c76870ce1a3b1',
}


def restore(source, destination):
    source, destination = Path(source), Path(destination)
    if source.is_symlink() or not source.is_dir() or destination.exists() or destination.is_symlink():
        raise ValueError('Invalid recovery paths')
    files = {}
    for name, digest in PINNED.items():
        candidates = [p for p in source.rglob(name) if p.parent.name == 'adapter']
        if len(candidates) != 1:
            raise ValueError('Missing or ambiguous previous adapter file')
        path = candidates[0]
        parts = path.relative_to(source).parts
        if any((source.joinpath(*parts[:i])).is_symlink() for i in range(1, len(parts) + 1)):
            raise ValueError('Adapter path cannot contain symlinks')
        if not path.is_file() or not 0 < path.stat().st_size <= 60_000_000:
            raise ValueError('Invalid previous adapter file')
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError('Previous adapter digest mismatch')
        files[name] = data
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.old-adapter-', dir=destination.parent) as temp:
        folder = Path(temp)
        for name, data in files.items():
            (folder / name).write_bytes(data)
        if destination.exists() or destination.is_symlink():
            raise FileExistsError('Destination appeared during recovery')
        os.rename(folder, destination)
    print('::notice::Using pinned pre-regression adapter for a private probe; the release was not modified.')


if __name__ == '__main__':
    restore(sys.argv[1], sys.argv[2])
