#!/usr/bin/env python3
"""Что лежит в плейсе: пути скриптов, размер и хеш исходника.

grep по .rbxl ничего не доказывает — чанки упакованы lz4. Здесь тот же
разборщик, что у tools/place.py, но только чтение: видно, какой модуль в игре
есть, какой отсутствует и совпадает ли его исходник с тем, что на диске.

    python3 tools/peek.py deliverables/Tochka.rbxl Shared/Photometry
    python3 tools/peek.py deliverables/Tochka.rbxl --diff     # сверить с src/
"""
import hashlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.dirname(HERE)


def read(path):
    """Возвращает {путь_в_игре: исходник} и карту имён классов."""
    src = open(os.path.join(HERE, 'place.py'), encoding='utf-8').read()
    cut = src.index('disk = {}')
    ns = {'__name__': 'peek'}
    old = sys.argv
    sys.argv = [sys.argv[0], path]
    try:
        exec(compile(src[:cut], 'place.py', 'exec'), ns)
    finally:
        sys.argv = old
    sources, path_of = ns['sources'], ns['path']
    out = {}
    for ref, text in sources.items():
        out[path_of(ref)] = text
    return out, ns['cls']


def disk():
    """Как place.py: файл src/… соответствует пути в игре."""
    homes = {
        'src/client': 'StarterPlayer/StarterPlayerScripts/Client',
        'src/server': 'ServerScriptService/Server',
        'src/server/arena': 'ServerScriptService/Server/arena',
        'src/shared': 'ReplicatedStorage/Shared',
    }
    out = {}
    for base, _, files in os.walk(os.path.join(BASE, 'src')):
        for f in files:
            if not f.endswith('.luau'):
                continue
            full = os.path.join(base, f)
            rel = os.path.relpath(full, BASE).replace(os.sep, '/')
            at = rel.rsplit('/', 1)[0]
            name = f.split('.')[0]
            if at not in homes:
                continue
            out['%s/%s' % (homes[at], name)] = open(full, encoding='utf-8').read()
    return out


if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    place, _ = read(sys.argv[1])
    rest = sys.argv[2:]
    if rest == ['--diff']:
        bad = 0
        for at, text in sorted(disk().items()):
            if at not in place:
                print('НЕТ В ПЛЕЙСЕ:', at)
                bad += 1
            elif place[at] != text:
                print('РАЗОШЛОСЬ:', at, len(place[at]), 'vs', len(text))
                bad += 1
        mine = set(disk())
        extra = [q for q in place if q.startswith(('ReplicatedStorage/Shared/',
                 'StarterPlayer/StarterPlayerScripts/Client/')) and q not in mine]
        print('совпало', len(mine) - bad, 'из', len(mine), '| в плейсе есть, но не в src:', len(extra))
        for q in extra[:8]:
            print('   ', q)
        sys.exit(1 if bad else 0)
    want = rest or ['']
    for at in sorted(place):
        if any(w in at for w in want):
            print('%-64s %7d %s' % (at, len(place[at]),
                                     hashlib.sha256(place[at].encode()).hexdigest()[:10]))
