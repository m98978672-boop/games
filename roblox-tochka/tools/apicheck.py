#!/usr/bin/env python3
"""Проверка обращений к модулям: ловит «attempt to call a nil value» до Studio.

luau-compile знает только синтаксис. Два класса ошибок он пропускает, и оба
реально роняли игру на ходу:

1. `Foo.Bar` там, где модуль Foo такого поля не объявляет. Опечатка в имени
   функции видна только в тот момент, когда код до неё доходит, — а доходит он
   до редкой ветки (смерть в ров, ночная карта, телефон) через полчаса игры.
   Проверка собирает экспорты каждого модуля, разбирает `require` (в том числе
   через `script.Parent` и через переменную папки) и сверяет каждое поле.

2. Одна и та же константа модуля, записанная дважды на верхнем уровне. Вторая
   строка молча стирает первую: так `Photometry.Spill` (200 люменов раструба
   фонаря) превратился в 0.14 (долю потока вне конуса), и фонарь потерял
   боковой свет.

Поля, приходящие через метатаблицу, и динамические имена (`m[name]`) не
выдумываются: модули с `setmetatable` помечаются как открытые.

    python3 tools/apicheck.py            # все модули
    python3 tools/apicheck.py src/client # только папку
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# то, что есть у любого объекта Roblox: сверять не нужно
GENERIC = set("""
Parent Name Archivable Destroy Clone FindFirstChild WaitForChild GetChildren GetDescendants
IsA GetAttribute SetAttribute IsDescendantOf PrimaryPart ClassName RootPart CFrame Position Size
""".split())

COMMENT = re.compile(r'--.*$')
REQ = re.compile(r'\blocal\s+(\w+)\s*(?::[^=\n]+)?=\s*require\(\s*([^)\n]+?)\s*\)')


def strip(text):
    """Убирает комментарии (в том числе --[[ ]]), оставляя нумерацию строк."""
    out = []
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c == '-' and text[i + 1:i + 2] == '-':
            if text[i + 2:i + 8].startswith('[['):
                j = text.find(']]', i)
                i = (j + 2) if j >= 0 else n
            else:
                j = text.find('\n', i)
                i = (j if j >= 0 else n)
            continue
        if c == '[' and text[i + 1:i + 2] == '[':
            j = text.find(']]', i)
            j = j if j >= 0 else n
            out.append('\n' * text.count('\n', i, j))
            i = j + 2
            continue
        if c in '"\'':
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == '\\' else 1
            i = j + 1
            continue
        out.append(c)
        i += 1
    return ''.join(out)


def keys(code, brace, out):
    """Ключи таблицного литерала, начинающегося в позиции brace. Только первый уровень."""
    depth, i, n = 0, brace, len(code)
    buf = ''
    while i < n:
        c = code[i]
        if c in '({[':
            depth += 1
            if depth == 1:
                buf = ''
                i += 1
                continue
        elif c in ')}]':
            depth -= 1
            if depth == 0:
                f = re.match(r'\s*(\w+)\s*(?::[^=]+)?=', buf)
                if f:
                    out.add(f.group(1))
                return
            i += 1
            continue
        elif depth == 1 and c == ',':
            f = re.match(r'\s*(\w+)\s*(?::[^=]+)?=', buf)
            if f:
                out.add(f.group(1))
            buf = ''
            i += 1
            continue
        elif depth == 1 and c == '\n':
            f = re.match(r'\s*(\w+)\s*(?::[^=]+)?=', buf)
            if f:
                out.add(f.group(1))
            buf = ''
            i += 1
            continue
        if depth >= 1:
            buf += c if c not in '\n' else ' '
        i += 1


def read_all():
    """{ 'shared/Config': {'exports': set, 'dyn': bool, 'lines': [...], 'file': rel} }"""
    mods = {}
    for side in ('shared', 'server', 'client'):
        base = os.path.join(ROOT, 'src', side)
        if not os.path.isdir(base):
            continue
        for dirpath, _, files in os.walk(base):
            for fn in files:
                if not fn.endswith('.luau'):
                    continue
                path = os.path.join(dirpath, fn)
                raw = open(path, encoding='utf-8').read()
                code = strip(raw)
                name = fn[:-5]
                exports = set()
                # function T.name( ) | T.name = ... | T.name = function
                for m in re.finditer(r'function\s+([\w.]+)[.:](\w+)\s*\(', code):
                    exports.add(m.group(2))
                for m in re.finditer(r'\b\w+\.(\w+)\s*=[^=]', code):
                    exports.add(m.group(1))
                # local T = { ... } / return { ... } — ключи литерала на первом уровне
                for m in re.finditer(r'(?:local\s+\w+|return)\s*=\s*{', code):
                    keys(code, m.end() - 1, exports)
                mods['%s/%s' % (side, os.path.relpath(path, base).replace(os.sep, '/')[:-5])] = {
                    'exports': exports,
                    'dyn': 'setmetatable' in code,
                    'lines': raw.split('\n'),
                    'file': 'src/%s/%s' % (side, os.path.relpath(path, base)),
                    'code': code,
                }
    return mods


def short_index(mods):
    idx = {}
    for stem in mods:
        idx.setdefault(stem.split('/')[-1].lower(), []).append(stem)
    return idx


def pick(idx, leaf, prefer=None):
    hits = idx.get(leaf.lower()) or []
    if not hits:
        return None
    if prefer:
        for h in hits:
            if h.startswith(prefer):
                return h
    return hits[0] if len(hits) == 1 else None


FOLDER = re.compile(r'\blocal\s+(\w+)\s*=\s*(?:game:GetService\("(\w+)"\)(?::WaitForChild\("(\w+)"\)|\.(\w+))|(\w+)(?::WaitForChild\("(\w+)"\)|\.(\w+)))')


def requires(code):
    """{ имяПеременнойМодуля: путь } для одного файла + карта папок."""
    folders = {}
    out = {}
    for m in FOLDER.finditer(code):
        var, svc, svcChild, svcAttr, other, oChild, oAttr = m.groups()
        if svc:
            folders[var] = (svcChild or svcAttr or '').lower()
        elif other:
            folders[var] = (oChild or oAttr or '').lower()
    for m in REQ.finditer(code):
        var, expr = m.group(1), m.group(2).strip()
        out[var] = expr
    return folders, out


def resolve(expr, side, folders, mods, idx):
    """Выражение внутри require() -> путь модуля или None."""
    parts = [p for p in expr.split('.') if p]
    if not parts:
        return None
    head = parts[0]
    if head == 'script':
        # script.Parent[.Parent...] -> каталог относительно текущего бока
        at = side
        i = 1
        while i < len(parts) and parts[i] == 'Parent':
            at = at.rsplit('/', 1)[0] if '/' in at else at
            i += 1
        if i < len(parts):
            leaf = parts[i]
            for cand in (('%s/%s' % (at, leaf)), ):
                if cand in mods:
                    return cand
            return pick(idx, leaf, prefer=at)
        return None
    if head in folders:
        folder = folders[head]
        leaf = parts[-1]
        if folder in ('shared', 'server', 'client', 'serverscriptservice', ''):
            cand = '%s/%s' % (folder or 'shared', leaf)
            if cand in mods:
                return cand
        return pick(idx, leaf, prefer=folder or None) or pick(idx, leaf)
    if head == 'ReplicatedStorage' or head == 'ServerStorage':
        return pick(idx, parts[-1])
    return None


def check(only):
    mods = read_all()
    idx = short_index(mods)
    bound = {}
    # проход 1: чем является каждая переменная require в каждом файле
    for stem, info in mods.items():
        side = stem.split('/')[0]
        folders, reqs = requires(info['code'])
        here = {}
        for var, expr in reqs.items():
            path = resolve(expr, side, folders, mods, idx)
            if path:
                here[var] = path
        bound[stem] = here
    # проход 2: поля, которые модулю дописывают извне (State.kit = ... в чужом файле)
    for stem, info in mods.items():
        here = bound[stem]
        me = stem.split('/')[-1]
        for m in re.finditer(r'\b(\w+)\.(\w+)\s*=(?!=)', info['code']):
            path = here.get(m.group(1))
            if path and m.group(1) != me:
                mods[path]['exports'].add(m.group(2))
    problems = []
    # проход 3: чтение того, что нигде не записано
    for stem, info in mods.items():
        rel = info['file']
        if not rel.startswith(only):
            continue
        here = bound[stem]
        for m in re.finditer(r'\b(\w+)\.(\w+)', info['code']):
            var, field = m.group(1), m.group(2)
            path = here.get(var)
            if not path:
                continue
            target = mods[path]
            if field in GENERIC or field in target['exports'] or target['dyn']:
                continue
            line = info['code'][:m.start()].count('\n') + 1
            problems.append('%s:%d: %s.%s — модуль %s такого поля ни не объявляет, ни не получает'
                            % (rel, line, var, field, target['file']))
    return sorted(set(problems)), mods


def duplicates(mods, only):
    out = []
    for stem, info in sorted(mods.items()):
        rel = info['file']
        if not rel.startswith(only):
            continue
        name = stem.split('/')[-1]
        code = strip('\n'.join(info['lines']))
        seen = {}
        for i, line in enumerate(code.split('\n'), 1):
            # только верхний уровень: без ведущего пробела
            if not line or line[0] in ' \t':
                continue
            m = re.match(r'(' + re.escape(name) + r')\.(\w+)\s*=\s*(.+)$', line)
            if not m:
                continue
            key, val = m.group(2), m.group(3).strip()
            if key.startswith('_'):
                continue
            if key in seen:
                out.append('%s:%d: %s.%s уже задан на %d (%s), ниже — %s: первая запись стёрта'
                           % (rel, i, name, key, seen[key][0], seen[key][1][:36], val[:36]))
            else:
                seen[key] = (i, val)
    return out


if __name__ == '__main__':
    only = sys.argv[1] if len(sys.argv) > 1 else 'src'
    problems, mods = check(only)
    bad = duplicates(mods, only)
    for text in bad:
        print('ДВОЙНОЕ ПОЛЕ', text)
    for text in problems:
        print('НЕТ ПОЛЯ  ', text)
    print('apicheck: двойных полей %d, несуществующих %d' % (len(bad), len(problems)))
    sys.exit(1 if (bad or problems) else 0)
