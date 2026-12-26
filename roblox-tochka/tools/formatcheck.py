#!/usr/bin/env python3
"""Проверка строк формата: ловит «bad argument to 'format'» до запуска в Studio.

`Lang.f("... %d ...", x)` и `("..."):format(x)` — это настоящий string.format:
не хватает аргумента — ошибка «no value», лишнего — «too many arguments»,
в `%d` прилетела строка — «number expected, got string». Ошибка внутри
HUD-шага или подсказки рвёт весь шаг, поэтому такие места ищутся заранее:

    python3 tools/formatcheck.py            # все модули
    python3 tools/formatcheck.py src/client/HUD.luau

Спецификатор считается по шаблону, аргументы — по запятым вне скобок и кавычек.
Шаблон в переменной (Lang.f(key, ...)) не проверяется: там формат неизвестен.
"""
import os
import re
import sys

CALLS = re.compile(r'\bLang\.f\(|:format\(|\bstring\.format\(')
SPEC = re.compile(r'%[-+ #0]*[\d*]*(?:\.\d+)?[diuoxXeEfgGsqaAccl%]|%%')
# что ждёт спецификатор: 'n' — число, 's' — что угодно, 'z' — пропускаем
NEED = {'d': 'n', 'i': 'n', 'u': 'n', 'o': 'n', 'x': 'n', 'X': 'n',
        'e': 'n', 'E': 'n', 'f': 'n', 'g': 'n', 'G': 'n', 'a': 'n', 'A': 'n',
        'c': 'n', 's': 's', 'q': 's', 'l': 'z'}


def specs(text):
    out = []
    for m in SPEC.finditer(text):
        tok = m.group(0)
        if tok == '%%':
            continue
        last = tok[-1]
        out.append(NEED.get(last, 'z'))
    return out


def literal(arg):
    """Возвращает 'n' или 's', если аргумент — явная константа, иначе None."""
    a = arg.strip()
    if re.fullmatch(r'[-+]?[\d_.]+([eE][-+]?\d+)?', a) and re.search(r'\d', a):
        return 'n'
    if re.fullmatch(r'"[^"]*"', a) or re.fullmatch(r"'[^']*'", a):
        return 's'
    if a.startswith('`') or a.startswith('"{'):
        return 's'
    if re.match(r'^(if|tonumber|math|string|tostring|table|#)', a):
        return None
    return None


def read_args(s, i):
    """Разбирает список аргументов, начиная со следующего символа после '('."""
    args, depth, buf, q = [], 0, '', None
    while i < len(s):
        ch = s[i]
        if q:
            buf += ch
            if ch == '\\':
                i += 2
                buf += s[i - 1] if i - 1 < len(s) else ''
                continue
            if ch == q:
                q = None
            i += 1
            continue
        if ch in '"\'':
            q = ch
            buf += ch
        elif ch in '([{':
            depth += 1
            buf += ch
        elif ch in ')]}':
            if depth == 0:
                break
            depth -= 1
            buf += ch
        elif ch == ',' and depth == 0:
            if buf.strip():
                args.append(buf)
            buf = ''
        elif ch == '`':
            # шаблонная строка: проглатываем до закрывающей backtick
            j = s.find('`', i + 1)
            if j < 0:
                break
            buf += s[i:j + 1]
            i = j + 1
            continue
        else:
            buf += ch
        i += 1
    if buf.strip():
        args.append(buf)
    return args, i


def first_string(s, i):
    """Шаблон — первая строка после скобки. Возвращает (текст, позиция конца)."""
    while i < len(s) and s[i] in ' \t':
        i += 1
    if i >= len(s) or s[i] not in '"\'':
        return None, i
    q = s[i]
    out, j = '', i + 1
    while j < len(s):
        if s[j] == '\\':
            out += s[j:j + 2]
            j += 2
            continue
        if s[j] == q:
            return out, j + 1
        out += s[j]
        j += 1
    return None, j


def check(path):
    text = open(path, encoding='utf-8').read()
    found = 0
    lines = text.split('\n')
    # вырезаем комментарии, чтобы не считать % в них
    clean = re.sub(r'--\[\[.*?\]\]', lambda m: '\n' * m.group(0).count('\n'), text, flags=re.S)
    clean = re.sub(r'--(?!\[\[)[^\n]*', lambda m: '', clean)
    for m in CALLS.finditer(clean):
        open_paren = m.end() - 1
        start = open_paren + 1
        if m.group(0).endswith(':format('):
            # шаблон стоит ДО :format( — ищем строку назад
            head = clean[:m.start()].rstrip()
            tail = re.search(r'(["\'])((?:\\.|(?!\1).)*)\1\s*$', head)
            if not tail:
                continue
            pattern = tail.group(2)
            args, _ = read_args(clean, open_paren + 1)
        else:
            pattern, after = first_string(clean, start)
            if pattern is None:
                continue
            args, _ = read_args(clean, after)
        want = specs(pattern.replace('\\n', '\n').replace('%%', ''))
        n = len(args)
        line = clean[:m.start()].count('\n') + 1
        src = lines[line - 1].strip() if line - 1 < len(lines) else ''
        if n < len(want):
            # вызов последним аргументом разворачивается в несколько значений — не считаем
            tail = re.match(r'^[A-Za-z_][\w.:]*(\(|$)', args[-1].strip() if args else '')
            expand = n == len(want) - 1 and tail and '(' in (args[-1] if args else '')
            if not expand:
                print(f"  {path}:{line}: не хватает аргументов ({n} вместо {len(want)}): {src[:110]}")
                found += 1
        elif n > len(want):
            print(f"  {path}:{line}: лишний аргумент ({n} вместо {len(want)}): {src[:110]}")
            found += 1
        else:
            for need, arg in zip(want, args):
                kind = literal(arg)
                if need == 'n' and kind == 's':
                    print(f"  {path}:{line}: в %d передана строка {arg.strip()[:40]}: {src[:90]}")
                    found += 1
    return found


def main():
    roots = sys.argv[1:] or []
    files = []
    if roots:
        files = [p for p in roots if os.path.isfile(p)]
    else:
        for folder in ('src', 'tools'):
            for root, _, fs in os.walk(folder):
                files += [os.path.join(root, f) for f in fs if f.endswith('.luau')]
    total = 0
    for p in sorted(files):
        total += check(p)
    print(f'несовпадений формата: {total}')
    return 1 if total else 0


sys.exit(main())
