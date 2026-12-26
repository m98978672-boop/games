#!/usr/bin/env python3
"""Сверка вложенных полей модулей: Config.Care.Ragdol, Maps.Shop.Dark и т.п.

`tools/apicheck.py` смотрит только первый уровень таблицы. Между тем код пишет
`Config.Care.Ragdoll` — и опечатка на втором-третьем уровне даёт nil, а nil в
арифметике роняет скрипт ровно на том ходу, где ветку раньше не видели. Здесь
цепочка разбирается целиком: для каждого require-модуля строится дерево
литеральных ключей (вместе с полями, дописанными через `Mod.Поле = ...` и
`function Mod.Поле()`), и каждое чтение сверяется по нему.

    python3 tools/pathcheck.py [src]
"""
import os
import re
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else 'src'
KEY = re.compile(r'^[A-Za-z_]\w*$')
PAIR = re.compile(r'^\[?["\']?([\w.]+)["\']?\]?\s*=')


def strip(text):
    """Убирает строки и комментарии, сохраняя переводы строк (номера строк важны)."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if text[i:i + 2] == '--':
            close = text.find(']]', i)
            if text[i:i + 4] == '--[[' and close > 0:
                out.append('\n' * text.count('\n', i, close))
                i = close + 2
                continue
            nl = text.find('\n', i)
            i = n if nl < 0 else nl
            continue
        if c == '[' and text[i:i + 2] == '[[':
            close = text.find(']]', i + 2)
            close = n if close < 0 else close
            out.append('\n' * text.count('\n', i, close))
            i = close + 2
            continue
        if c in '"\'':
            j = i + 1
            while j < n and text[j] != c:
                j += 2 if text[j] == '\\' else 1
            out.append('""')
            i = j + 1
            continue
        out.append(c)
        i += 1
    return ''.join(out)


def literal(text, at):
    """Ключи таблицы, начинающейся с '{' на позиции at. Значение-таблица — поддерево."""
    keys, i, n = {}, at + 1, len(text)
    depth, start = 1, at + 1

    def add(chunk, cstart):
        chunk = chunk.strip()
        if not chunk:
            return
        m = PAIR.match(chunk)
        if m:
            rest = chunk[m.end():].lstrip()
            if rest.startswith('{'):
                keys[m.group(1)] = literal(text, text.find('{', cstart + m.end() + (len(chunk[m.end():]) - len(rest))))
            else:
                keys.setdefault(m.group(1), None)
        elif KEY.match(chunk):
            keys.setdefault(chunk, None)

    while i < n:
        c = text[i]
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                add(text[start:i], start)
                return keys
        elif c == ',' and depth == 1:
            add(text[start:i], start)
            start = i + 1
        elif c == '[' and depth == 1:  # [Computable] = ... — ключ известен, читаем как строку
            close = text.find(']', i)
            if close > 0 and re.fullmatch(r'["\'][\w.]+["\']', text[i + 1:close]):
                pass
        i += 1
    return keys


def tree(path):
    """Дерево ключей главного модуля файла: первая local X = { ... } верхнего уровня."""
    text = strip(open(path, encoding='utf-8').read())
    m = re.search(r'^local\s+(\w+)\s*=\s*\{', text, re.M)
    if not m:
        return None, None, None
    root = m.group(1)
    keys = literal(text, text.find('{', m.end() - 1))
    # поля, дописанные из тела файла: Mod.Поле = { ... }, Mod.Поле = значение,
    # function Mod.Поле(...). Литерал таблицы разбирается так же, как корневой.
    multi = re.compile(r'^\s*(?:function\s+)?' + re.escape(root) + r'\.([\w.]+)\s*(?:=|\()', re.M)
    for mm in multi.finditer(text):
        node = keys
        for part in mm.group(1).split('.'):
            if not isinstance(node, dict):
                break
            if not isinstance(node.get(part), dict):
                node[part] = {}
            node = node[part]
        head = mm.group(0).lstrip()
        if not isinstance(node, dict):
            continue
        if head.startswith('function') or '(' in head.split('=')[0]:
            node['*'] = {}  # это функция: что она вернёт — не наша схема
            continue
        at = text.find('{', mm.end() - 1)
        nl = text.find('\n', mm.end())
        if at >= 0 and (nl < 0 or at <= nl):
            node.update(literal(text, at))
        else:
            parts = mm.group(1).split('.')  # число или инстанс: под ним ключей нет
            up = keys
            for part in parts[:-1]:
                up = up.get(part) or {}
            if isinstance(up, dict):
                up[parts[-1]] = None
    # левая часть присваивания целиком: Mines.wires, Mines.charges = wires, charges
    for line in text.split('\n'):
        st = line.strip()
        lhs = st.split('=', 1)[0]
        # только множественная левая часть: Mod.a, Mod.b = x, y. Одинарная запись
        # разобрана выше как литерал, и помечать её «неизвестной» — значит ослепить
        # проверку на всех модулях, которые пишут поля построчно
        if not st.startswith(root + '.') or '=' not in st or ',' not in lhs:
            continue
        for mm in re.finditer(re.escape(root) + r'\.([\w.]+)', lhs):
            node = keys.setdefault(mm.group(1).split('.')[0], {})
            if isinstance(node, dict):
                node['*'] = {}
    # множественная запись в строке: Mines.wires, Mines.charges = wires, charges
    for mm in re.finditer(r'^\s*' + re.escape(root) + r'\.([\w.]+)\s*,', text, re.M):
        node = keys.setdefault(mm.group(1).split('.')[0], {})
        if isinstance(node, dict):
            node['*'] = {}
    # запись с вычисляемым ключом (Mod[k] = ...) — состав полейUnknown, не сверять
    if re.search(r'\b' + re.escape(root) + r'\[', text):
        keys['*'] = {}
    # то же для вложенных: World.zones[mark.Name] = ... заполняется на ходу
    for mm in re.finditer(r'\b' + re.escape(root) + r'\.([\w.]+)\[', text):
        node = keys
        for part in mm.group(1).split('.')[:-1]:
            if not isinstance(node, dict):
                break
            node = node.setdefault(part, {})
        if isinstance(node, dict):
            node['*'] = {}
    return root, keys, text


def main():
    mods, files = {}, []
    for base, _, names in os.walk(ROOT):
        for fn in names:
            if fn.endswith('.luau'):
                files.append(os.path.join(base, fn))
    clash = set()
    pending = {}
    for path in files:
        stem = os.path.splitext(os.path.basename(path))[0]
        _, keys, _ = tree(path)
        if keys is None:
            continue
        if stem in mods:
            clash.add(stem)  # одно имя в двух папках: какое именно имеется в виду,
            continue  # по require без обхода script.Parent не понять — не проверяем
        mods[stem] = keys
    for stem in clash:
        mods.pop(stem, None)
    # поля, которые модулю дописывает чужой файл: Match.luau пишет Bots.length и т.п.
    own = {os.path.splitext(os.path.basename(f))[0]: f for f in files}
    for path in files:
        text = strip(open(path, encoding='utf-8').read())
        for m in list(re.finditer(r'^\s*(\w+)\.([\w.]+)\s*=[^=]', text, re.M)) + list(
                re.finditer(r'^\s*(\w+)\.([\w.]+)\s*,', text, re.M)):
            name, chain = m.group(1), m.group(2)
            if name not in mods or own.get(name) == path:
                continue
            node = mods[name]
            for part in chain.split('.'):
                if not isinstance(node, dict):
                    node = None
                    break
                node = node.setdefault(part, {})
            if isinstance(node, dict):
                node['*'] = {}  # значение приходит из чужого файла: состава не знаем
    found, generic = 0, set()
    for path in files:
        text = strip(open(path, encoding='utf-8').read())
        local = {}
        for m in re.finditer(r'\blocal\s+(\w+)\s*=\s*require\(\s*([\w.]+)\s*\)', text):
            chain = m.group(2).split('.')
            stem = chain[-2] if chain[-1] == 'Parent' else chain[-1]
            if stem in mods:
                local[m.group(1)] = stem
        for m in re.finditer(r'\b(\w+)((?:\.\w+)+)', text):
            before = text[m.start() - 1] if m.start() else ''
            if before in ')]":.':  # часть более длинной цепочки или вызов: не наш модуль
                continue
            var, tail = m.group(1), m.group(2)[1:]
            stem = local.get(var) or (var if var in mods and var[0].isupper() else None)
            if not stem or stem in generic:
                continue
            if '*' in mods[stem]:
                continue
            if re.search(r'\b' + re.escape(var) + r'\.(' + re.escape(tail.split('.')[0]) + r')\[', text):
                continue  # поля дописываются на ходу
            node, chain = mods[stem], tail.split('.')
            for d, key in enumerate(chain):
                if node is None or not isinstance(node, dict):
                    break
                if key not in node:
                    line = text[:m.start()].count('\n') + 1
                    print('НЕТ ПОЛЯ %s:%d: %s.%s — в модуле %s нет %s (ближайшие: %s)' % (
                        path, line, var, tail, stem, '.'.join(chain[:d + 1]),
                        ', '.join(sorted(node)[:8])))
                    found += 1
                    break
                node = node[key]
    print('pathcheck: цепочек без поля', found)
    return 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
