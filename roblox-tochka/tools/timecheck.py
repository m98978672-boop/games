#!/usr/bin/env python3
"""Часы, которыми помечено время. python3 tools/timecheck.py [src]

В проекте три часов: os.clock() (время жизни процесса), workspace:GetServerTimeNow()
(серверное время для обоих концов) и os.time() (сутки, для магазина и аукциона).
Каждые из них хороши для своего, но значение, записанное одними часами, другими
часами прочитать нельзя: разница между uptime процесса и эпохой — полтора миллиарда
секунд, и проверка «ещё не истекло» превращается в вечное «истекло» или вечное
«живо». Симyлятор клиента не запускает, так что такие ошибки здесь молчат.

Инструмент собирает для каждого поля и атрибута: какими часами его записывают и
какими сравнивают при чтении. Находит смешение.

    python3 tools/timecheck.py [src]
"""
import os
import re
import sys

ROOTS = (sys.argv[1] if len(sys.argv) > 1 else 'src').split(',')
CLOCKS = (
    ('uptime', re.compile(r'\bos\.clock\(\)')),
    ('серверное', re.compile(r'GetServerTimeNow\(\)|\bState\.now\(\)')),
    ('сутки', re.compile(r'\bos\.time\(\)|UnixTimestamp\b')),
)
# запись атрибута: SetAttribute("X", <часы>) или помощник mark(ent, "X", <часы>)
WRITE_ATTR = re.compile(r'(?:SetAttribute\(|,\s*)"([A-Za-z]+)"\s*,\s*(.+)$')
# чтение атрибута: GetAttribute("X") / attr("X") / State.attr("X")
READ_ATTR = re.compile(r'(?:GetAttribute|attr)\(\s*"([A-Za-z]+)"\s*\)')
WRITE_FIELD = re.compile(r'\b([A-Za-z_][A-Za-z_0-9]*)\.([A-Za-z_][A-Za-z_0-9]*)\s*=\s*(.+)')
# значение обязано быть меткой времени, а не просто числом рядом
NEEDS_CLOCK = re.compile(r'(clock\(\)|TimeNow\(\)|now\(\)|os\.time\(\))\s*[-+]|[-+]?\s*(clock\(\)|TimeNow\(\)|now\(\)|os\.time\(\))')


# часы считаются относящимися к значению, только если стоят вплотную: между ними
# может быть лишь оператор сравнения или +/-
ADJ = re.compile(r'^\s*(?:[-+<>]=?|[=<>~+]|and|or|\)|\()?\s*$')


def nearby(line, span, _src):
    lo, hi = span[0] - 40, span[1] + 40
    out = []
    for name, pat in CLOCKS:
        for m in pat.finditer(line, max(0, lo), min(len(line), hi)):
            left = line[max(0, m.end()):span[0]] if m.start() < span[0] else ''
            right = line[span[1]:m.start()] if m.start() >= span[1] else ''
            gap = left if m.start() < span[0] else right
            if ADJ.match(gap):
                out.append(name)
    return out


def clocks_in(text):
    return [name for name, pat in CLOCKS if pat.search(text)]


def strip_comment(line):
    out, q = [], None
    i = 0
    while i < len(line):
        c = line[i]
        if q:
            out.append(c)
            if c == q and line[i - 1:i] != '\\':
                q = None
        elif c in '"\'':
            q = c
            out.append(c)
        elif line[i:i + 2] == '--':
            break
        else:
            out.append(c)
        i += 1
    return ''.join(out)


def main():
    written, read = {}, {}
    for root in ROOTS:
        for base, _, names in os.walk(root):
            for fn in sorted(names):
                if not fn.endswith('.luau'):
                    continue
                path = os.path.join(base, fn)
                client = '/client/' in path.replace(os.sep, '/')
                for i, raw in enumerate(open(path, encoding='utf-8').read().split('\n'), 1):
                    ln = strip_comment(raw)
                    if not ln.strip():
                        continue
                    hits = clocks_in(ln)
                    mark = '%s:%d' % (path, i)
                    m = WRITE_ATTR.search(ln)
                    if m and NEEDS_CLOCK.search(m.group(2)):
                        written.setdefault('атрибут ' + m.group(1), []).append((clocks_in(m.group(2)), mark, raw.strip()[:90]))
                    for mm in READ_ATTR.finditer(ln):
                        key = 'атрибут ' + mm.group(1)
                        got = nearby(ln, mm.span(), ln)
                        if got:
                            read.setdefault(key, {}).setdefault(tuple(got), []).append((mark, client, raw.strip()[:90]))
                    m = WRITE_FIELD.search(ln)
                    if m and NEEDS_CLOCK.search(m.group(3)):
                        written.setdefault('поле ' + m.group(1) + '.' + m.group(2), []).append((clocks_in(m.group(3)), mark, raw.strip()[:90]))
                    for mm in re.finditer(r'\b([A-Za-z_][A-Za-z_0-9]*)\.([A-Za-z_][A-Za-z_0-9]*)\b', ln):
                        key = 'поле ' + mm.group(1) + '.' + mm.group(2)
                        if key in written and not re.search(r'\.' + re.escape(mm.group(2)) + r'\s*=(?!=)', ln):
                            got = nearby(ln, mm.span(), ln)
                            if got:
                                read.setdefault(key, {}).setdefault(tuple(got), []).append((mark, client, raw.strip()[:90]))

    bad = 0
    for key in sorted(set(written) & set(read)):
        kinds = {tuple(h) for h, _m, _t in written[key] if h}
        if len(kinds) != 1:
            if kinds:
                print('%s: записан разными часами %s' % (key, sorted('+'.join(k) for k in kinds)))
                for h, m, t in written[key]:
                    print('    пишет %s: %s' % (m, t))
                bad += 1
            continue
        wrote = kinds.pop()
        for got, where in read[key].items():
            if not got or got == wrote:
                continue
            # сутки отдельно: осознанно сравнивать их не с чем
            net = any(cl for _m, cl, _t in where)
            print('%s: пишут %s, читают %s%s' % (key, '+'.join(wrote), '+'.join(got),
                                                 '  ← через сеть' if net else ''))
            for h, m, t in written[key][:2]:
                print('    пишет %s: %s' % (m, t))
            for m, _cl, t in where[:2]:
                print('    читает %s: %s' % (m, t))
            bad += 1
    print('timecheck: полей с часами %d, смешений %d' % (len(set(written) & set(read)), bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
