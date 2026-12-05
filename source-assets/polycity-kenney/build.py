#!/usr/bin/env python3
"""Create an offline, reproducible copy from the two pinned upstream tarballs.
Usage: python3 source-assets/polycity-kenney/build.py TGE.tar.gz KENNEY.tar.gz
Input archives are data, never executed. Each selected file is checked against
its pinned Git blob SHA-1 and size before the archive is written.
"""
import hashlib
import json
import sys
import tarfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
MANIFEST = ROOT / 'polycity/asset-library/manifest.json'
TGE = 'tge-assets-e5bd31ec8b339b25d66dd5816a21dd517bd1ae87/'
KENNEY = 'kenney.nl-45df48c4d45f8716216b1a9e22df0b69cd9f5932/'
OUTPUT = HERE / 'kenney-city-cc0.zip'


def entry(zipfile_obj, name, content):
    info = zipfile.ZipInfo(name, (2020, 1, 1, 0, 0, 0))
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o100644 << 16
    zipfile_obj.writestr(info, content, compresslevel=9)


def read_file(tar, name):
    member = tar.getmember(name)
    if not member.isfile() or member.size > 2_000_000:
        raise ValueError('Unexpected tar member: ' + name)
    return tar.extractfile(member).read()


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    manifest = json.loads(MANIFEST.read_text())
    items = manifest['items']
    if len(items) != 1035 or len({item['id'] for item in items}) != 1035:
        raise ValueError('Unexpected manifest')
    index = []
    with tarfile.open(sys.argv[1], 'r:gz') as tge, tarfile.open(sys.argv[2], 'r:gz') as kenney:
        with zipfile.ZipFile(OUTPUT, 'w') as archive:
            for item in sorted(items, key=lambda x: x['id']):
                if item['source'] == 'models':
                    if item['path'] != 'packs/' + item['id'] + '.glb':
                        raise ValueError('Invalid model path')
                    tar, path, out = tge, TGE + item['path'], 'models/' + item['id'] + '.glb'
                elif item['source'] == 'textures':
                    if item['path'] != 'kenney_roadtextures_2/PNG/Default/' + item['id'].split('/')[-1] or not item['id'].startswith('road-textures/'):
                        raise ValueError('Invalid texture path')
                    tar, path, out = kenney, KENNEY + item['path'], 'textures/' + item['id']
                else:
                    raise ValueError('Unknown source')
                data = read_file(tar, path)
                gitsha = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
                if len(data) != item['bytes'] or gitsha != item['sha']:
                    raise ValueError('Size or upstream Git blob hash mismatch: ' + item['id'])
                entry(archive, out, data)
                index.append({'path': out, 'sourcePath': item['path'], 'source': item['source'], 'bytes': len(data), 'gitBlobSha1': gitsha, 'sha256': hashlib.sha256(data).hexdigest()})
            entry(archive, 'LICENSES/models.txt', read_file(tge, TGE + 'LICENSE'))
            entry(archive, 'LICENSES/road-textures.txt', read_file(kenney, KENNEY + 'kenney_roadtextures_2/License.txt'))
            entry(archive, 'sources.json', json.dumps({'modelsCommit': manifest['modelsCommit'], 'texturesCommit': manifest['texturesCommit'], 'license': 'CC0-1.0', 'author': 'Kenney', 'packs': manifest['packs'], 'files': index}, ensure_ascii=False, indent=2).encode() + b'\n')
    print('Created', OUTPUT, 'files:', len(index), 'bytes:', OUTPUT.stat().st_size)
    print('sha256:', hashlib.sha256(OUTPUT.read_bytes()).hexdigest())


if __name__ == '__main__':
    main()
