#!/usr/bin/env python3
"""Verify the pinned offline copy, its internal inventory and every asset."""
import hashlib
import json
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ARCHIVE = HERE / 'kenney-city-cc0.zip'
EXPECTED_SHA256 = 'ad000dd1f373b06055af6a46603dc8cc543eb0b417531ffe0b2640d19ba5bc6d'


def check():
    if hashlib.sha256(ARCHIVE.read_bytes()).hexdigest() != EXPECTED_SHA256:
        raise ValueError('Archive SHA-256 mismatch')
    manifest = json.loads((ROOT / 'polycity/asset-library/manifest.json').read_text())
    upstream = {i['id']: i for i in manifest['items']}
    with zipfile.ZipFile(ARCHIVE) as z:
        names = z.namelist()
        if len(names) != len(set(names)) or any(n.startswith('/') or '..' in n.split('/') for n in names):
            raise ValueError('Duplicate or unsafe archive paths')
        index = json.loads(z.read('sources.json'))
        if index['modelsCommit'] != manifest['modelsCommit'] or index['texturesCommit'] != manifest['texturesCommit'] or index['license'] != 'CC0-1.0':
            raise ValueError('Sources mismatch')
        files = index['files']
        if len(files) != 1035 or len(set(f['path'] for f in files)) != len(files):
            raise ValueError('Invalid inventory')
        expected_names = {f['path'] for f in files} | {'sources.json', 'LICENSES/models.txt', 'LICENSES/road-textures.txt'}
        if set(names) != expected_names:
            raise ValueError('Unexpected file list')
        counts = {'models': 0, 'textures': 0}
        for f in files:
            kind = f['source']
            if kind not in counts or not f['path'].startswith(kind + '/'):
                raise ValueError('Invalid path or source')
            id = f['path'][len(kind) + 1:]
            if kind == 'models':
                if not id.endswith('.glb'):
                    raise ValueError('Invalid model extension')
                id = id[:-4]
            original = upstream.get(id)
            if original is None or original['path'] != f['sourcePath'] or original['sha'] != f['gitBlobSha1'] or original['source'] != kind:
                raise ValueError('Source manifest mismatch: ' + id)
            data = z.read(f['path'])
            if len(data) != original['bytes'] or len(data) != f['bytes'] or hashlib.sha256(data).hexdigest() != f['sha256'] or hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest() != original['sha']:
                raise ValueError('Corrupt asset: ' + id)
            if kind == 'models' and (data[:4] != b'glTF' or len(data) != int.from_bytes(data[8:12], 'little')):
                raise ValueError('Invalid GLB: ' + id)
            if kind == 'textures' and data[:8] != b'\x89PNG\r\n\x1a\n':
                raise ValueError('Invalid PNG: ' + id)
            counts[kind] += 1
        if counts != {'models': 939, 'textures': 96}:
            raise ValueError('Incorrect counts')
        print('OK:', counts['models'], 'GLB and', counts['textures'], 'PNG; ZIP SHA-256 and each file verified')


if __name__ == '__main__':
    check()
