#!/usr/bin/env python3
"""Сверка сетевых каналов: имя, количество аргументов, использование. python3 tools/netcheck.py

Каналы объявлены одним списком в src/shared/Net.luau, и спорят через него обе стороны.
Глазом такой договор не проверить: опечатка в имени всплывает только когда игрок нажимает
кнопку, а лишняя или недостающая запятая не падает вовсе — обработчик получает nil и молча
делает не то. Здесь сверяются три вещи: что имя канала существует, что присылают столько
аргументов, сколько ждут в обработчике, и что канал вообще кому-то нужен.

    python3 tools/netcheck.py [src]
"""
import os
import re
import sys

ROOTS = (sys.argv[1] if len(sys.argv) > 1 else 'src').split(',')
SENDS = re.compile(r'\b(?:Net\.(?:send|to|all)|Room\.(?:all|except))\(')
HANDLER = re.compile(r'\bNet\.on\(\s*"([A-Za-z]+)"\s*,\s*function\s*\(([^)]*)\)')
LISTEN = re.compile(r'\b(?:Net\.on|AntiCheat\.bind|(?:Gate\.)?bind)\(')
CHAN = re.compile(r'^\t([A-Za-z]+) = (RELIABLE|FAST),')
HONEYPOTS = ('GiveMoney', 'SetHealth', 'AdminCommand', 'UnlockAll')


def clean(text):
    """Убрать комментарии, не трогая строки: '--' встречается и в тексте подсказок."""
    out, i, n = [], 0, len(text)
    while i < n:
        c = text[i]
        if c in '"\'':
            q = i
            i += 1
            while i < n:
                if text[i] == '\\':
                    i += 2
                    continue
                if text[i] == q:
                    i += 1
                    break
                i += 1
            out.append(text[q:i])
            continue
        if text.startswith('--[[', i):
            j = text.find(']]', i)
            i = n if j < 0 else j + 2
            out.append(' ')
            continue
        if c == '-' and text[i + 1:i + 2] == '-':
            j = text.find('\n', i)
            i = n if j < 0 else j
            out.append(' ')
            continue
        out.append(c)
        i += 1
    return ''.join(out)


def call_args(text):
    """text — сразу после открывающей скобки вызова. Возвращает список аргументов."""
    out, cur, depth, i, q = [], '', 0, 0, None
    n = len(text)
    while i < n:
        c = text[i]
        if q:
            cur += c
            if c == '\\' and q != 'nil':
                cur += text[i + 1:i + 2]
                i += 2
                continue
            if c == q:
                q = None
        elif c in '"\'':
            q = c
            cur += c
        elif c in '({[':
            depth += 1
            cur += c
        elif c in ')}]':
            if depth == 0:
                out.append(cur)
                return [a.strip() for a in out]
            depth -= 1
            cur += c
        elif c == ',' and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += c
        i += 1
    out.append(cur)
    return [a.strip() for a in out]


def arity(params):
    """Число параметров; '...' — принимать можно что угодно, сверять нельзя."""
    params = params.strip()
    if not params or '...' in params:
        return None
    n, depth = 0, 0
    for c in params:
        if c in '([{':
            depth += 1
        elif c in ')]}':
            depth -= 1
        elif c == ',' and depth == 0:
            n += 1
    return n + 1


def line_of(text, pos):
    return text.count('\n', 0, pos) + 1


def main():
    files = []
    for root in ROOTS:
        for base, _, names in os.walk(root):
            for fn in sorted(names):
                if fn.endswith('.luau'):
                    p = os.path.join(base, fn)
                    files.append((p, clean(open(p, encoding='utf-8').read())))
    channels, kinds = {}, {}
    for path, text in files:
        if path.replace(os.sep, '/').endswith('shared/Net.luau'):
            for ln in text.split('\n'):
                m = CHAN.match(ln)
                if m:
                    channels[m.group(1)] = m.group(2)
    if not channels:
        print('netcheck: список каналов не найден — проверьте путь')
        return 2

    sends, handlers, binds, listened, bad = {}, {}, {}, set(), 0
    for path, text in files:
        client = '/client/' in path.replace(os.sep, '/')
        gate_file = 'Gate.bind(' in text
        for m in SENDS.finditer(text):
            args = call_args(text[m.end():m.end() + 400])
            if not args:
                continue
            shift = 1 if m.group(0) in ('Net.to(', 'Room.except(') else 0
            if len(args) <= shift or not args[shift].startswith('"'):
                continue  # имя приходит переменной: динамическая рассылка
            name = args[shift].strip('"')
            at = line_of(text, m.start())
            if name not in channels:
                print('НЕТ КАНАЛА "%s" — %s:%d' % (name, path, at))
                bad += 1
                continue
            rest = args[shift + 1:]
            if any('...' in a for a in rest):
                rest = None  # пересылка чужих аргументов: числа не знаем
            if rest is not None:
                if client and name in HONEYPOTS:
                    print('КЛИЕНТ ТРОГАЕТ ПРИМАНКУ "%s" — %s:%d' % (name, path, at))
                    bad += 1
                sends.setdefault((name, client), set()).add((len(rest), '%s:%d' % (path, at)))
        for m in LISTEN.finditer(text):
            head = m.group(0).rstrip('(')
            if head.endswith('bind') and not head.startswith('AntiCheat') and not head.startswith('Gate'):
                if not gate_file:
                    continue  # местная функция с тем же именем, не сетевой канал
            args = call_args(text[m.end():m.end() + 3000])
            at = line_of(text, m.start())
            idx = 1 if (args and not args[0].startswith('"') and len(args) > 1 and args[1].startswith('"')) else 0
            if len(args) <= idx or not args[idx].startswith('"'):
                continue  # имя приходит переменной: динамическая привязка
            name = args[idx].strip('"')
            if name not in channels:
                if client:
                    print('КЛИЕНТ СЛУШАЕТ КАНАЛ %s — его создаёт сервер, проверьте имя — %s:%d' % (name, path, at))
                else:
                    print('ОБРАБОТЧИК НЕСУЩЕСТВУЮЩЕГО КАНАЛА "%s" — %s:%d' % (name, path, at))
                bad += 1
                continue
            spec = next((a for a in args[idx + 1:] if a.startswith('{')), None)
            fn = next((a for a in args[idx + 1:] if a.startswith('function')), None)
            params = None
            if fn is not None:
                mm = re.match(r'function\s*\(([^)]*)\)', fn, re.S)
                params = mm.group(1) if mm else None
            listened.add((name, client))
            if params is not None:
                handlers.setdefault((name, client), []).append((arity(params), '%s:%d' % (path, at)))
            if spec is not None and params is not None:
                want = len(re.findall(r'"[^"]+"', re.search(r'args\s*=\s*\{(.*)\}', spec, re.S).group(1))) if 'args' in spec else 0
                got = (arity(params) or 1) - 1
                if got != want:
                    print('ПРОВЕРКА "%s": ждёт %d аргументов, обработчик принимает %d — %s:%d'
                          % (name, want, got, path, at))
                    bad += 1
                binds[name] = want

    # слушатель не должен ждать больше, чем ему присылают: внутри окажется nil
    for (name, onClient), got in sorted(handlers.items()):
        # клиент слушает то, что шлёт сервер, и наоборот
        fromServer = {s0[0] for (n0, cl), v in sends.items() if n0 == name and not cl for s0 in v}
        fromClient = {s0[0] for (n0, cl), v in sends.items() if n0 == name and cl for s0 in v}
        sent = fromServer if onClient else fromClient
        if not sent:
            continue
        for n, where in got:
            if n is None:
                continue
            if not onClient:
                n -= 1  # первый параметр серверного обработчика — сам игрок
            # необязательные аргументы приходят не всегда: страшно только когда
            # параметр не заполняет ни один отправитель — внутри него всегда nil
            if n > max(sent):
                print('ЖДУТ БОЛЬШЕ, ЧЕМ ПРИСЫЛАЮТ "%s": обработчик ждёт %d, максимум приходит %d — %s'
                      % (name, n, max(sent), where))
                bad += 1
    heard = {n for (n, _cl) in listened} | {n for (n, _cl) in handlers} | set(binds)
    for name in sorted({n for (n, _cl) in sends}):
        if name not in heard:
            where = sorted({s[1] for (n, _cl), v in sends.items() if n == name for s in v})[0]
            print('НИКТО НЕ СЛУШАЕТ "%s" — первый встречный вызов %s' % (name, where))
            bad += 1
    quiet = [c for c in channels
             if (c, False) not in sends and (c, True) not in sends
             and c not in handlers and c not in binds
             and c not in ('Fire', 'Train') and c not in HONEYPOTS]
    for c in sorted(quiet):
        print('КАНАЛ НИКТО НЕ ТРОГАЕТ: %s (%s)' % (c, channels[c]))
    print('netcheck: каналов %d, говорят в %d, слушают %d, привязано %d, находок %d'
          % (len(channels), len({n for (n, _c) in sends}), len({n for (n, _c) in handlers}), len(binds), bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
