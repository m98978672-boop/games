#!/usr/bin/env python3
"""Атрибуты Instance: что пишут и что читают.

Атрибут — договор между сервером и клиентом по строковому имени. Опечатка в нём
не компилируется и не падает: `GetAttribute` отвечает nil, nil уходит в `or 0`, и
подсказка просто никогда не появляется — ровно так жила без подсказки «U —
сдаться». Симулятор ловит это только там, где ветку проходят; здесь сравнивается
всё, что объявлено, со всем, что востребовано, по всему дереву сразу.

Имена пишутся не только литералом: сервер зовёт `mark(ent, "Stable", true)`, а
`Trauma` строит `"Lost_" .. часть`. Поэтому писателями считаются и строки
аргументов таких вызовов, и префиксы конкатенаций; дерева, где имена собираются
на ходу, это не касается — там проверка молчит, а не выдумывает.

    python3 tools/attrcheck.py [src,tools]
"""
import os
import re
import sys

ROOTS = (sys.argv[1] if len(sys.argv) > 1 else 'src,tools').split(',')
WRITE = re.compile(r'SetAttribute\(\s*"([^"]+)"')
READ = re.compile(r'GetAttribute\(\s*"([^"]+)"')
HELPER = re.compile(r'\b(?:mark|attr|set|put|note|give|show|chance|wound|roll)\(\s*[^,()]+,\s*"([^"]+)"')
ANY = re.compile(r'"([A-Z][A-Za-z_]{1,18})"')  # вообще любое упоминание имени в дереве
SIGNAL = re.compile(r'GetAttributeChangedSignal\(\s*"([^"]+)"')  # свойства — другой договор
# прогон читает атрибуты персонажа через помощник attrib(боец, "Имя"): без этого
# слова проверки перестали бы считываться, а два года назад именно так и ловили опечатки
HARNESS = re.compile(r'\battrib\(\s*[^,()]+,\s*"([^"]+)"')
CONCAT = re.compile(r'(?:SetAttribute|mark|attr|set|put)\(\s*[^,()]*?,?\s*"([^"]*)"\s*\.\.')
DYNAMIC = re.compile(r'SetAttribute\(\s*[A-Za-z_]')


def main():
    wrote, read, sig, prefixes, dyn, said = {}, {}, {}, set(), False, {}
    for root in ROOTS:
        for base, _, files in os.walk(root):
            for fn in sorted(files):
                if not fn.endswith('.luau'):
                    continue
                path = os.path.join(base, fn)
                for i, line in enumerate(open(path, encoding='utf-8'), 1):
                    if line.strip().startswith('--'):
                        continue
                    for m in WRITE.finditer(line):
                        wrote.setdefault(m.group(1), []).append('%s:%d' % (path, i))
                    for m in HELPER.finditer(line):
                        wrote.setdefault(m.group(1), []).append('%s:%d' % (path, i))
                    for m in CONCAT.finditer(line):
                        prefixes.add(m.group(1))
                    if DYNAMIC.search(line):
                        dyn = True
                    for m in READ.finditer(line):
                        read.setdefault(m.group(1), []).append('%s:%d' % (path, i))
                    for m in HARNESS.finditer(line):
                        read.setdefault(m.group(1), []).append('%s:%d' % (path, i))
                    for m in ANY.finditer(line):
                        before = line[:m.start()][-18:]
                        if re.search(r'(?:GetAttribute|attr|read|have|Get)\(\s*$', before):
                            continue  # это тоже чтение: своего края оно не видно
                        said.setdefault(m.group(1), []).append('%s:%d' % (path, i))
                    for m in SIGNAL.finditer(line):
                        sig.setdefault(m.group(1), []).append('%s:%d' % (path, i))
    bad = 0
    for name in sorted(read):
        if name in wrote:
            continue
        # «H» .. at, «Break» .. zone: имя собрано из куска и перебора. Но кусок
        # должен быть именно началом, а хвост — числом или тем же словом из дерева,
        # иначе любая однобуквенная склейка («S» .. at) прикрывает Stable, Stress
        # и всё остальное, что на «S» начинается, — проверка на этом слепа
        def stitched(n):
            for p in prefixes:
                if not n.startswith(p):
                    continue
                tail = n[len(p):]
                if tail == '' or tail.isdigit() or tail in said:
                    return True
            return False

        if stitched(name):
            continue
        # имя встречается в дереве и вне этих чтений: значит его кто-то заводит
        # динамически — SetAttribute(name, ...) из цикла по списку зон или травм.
        # Выдумывать там, где проверка не видит правого края, хуже молчания
        where = [w for w in said.get(name, []) if w not in read[name]]
        if where:
            continue
        near = [k for k in wrote if k.lower() == name.lower()] + [
            k for k in wrote if abs(len(k) - len(name)) <= 2 and sum(a != b for a, b in zip(k, name)) <= 2]
        print('ЧИТАЮТ БЕЗ ЗАПИСИ "%s" — %s%s' % (name, ', '.join(read[name][:3]),
              (' ; похоже на ' + ', '.join(near[:6])) if near else ''))
        bad += 1
    for name in sorted(sig):
        if name not in read and name not in wrote:
            print('СИГНАЛ ПО АТРИБУТУ "%s": никто его не заводит и не читает — %s' % (name, ', '.join(sig[name][:3])))
            bad += 1
    low = {}
    for name in list(wrote) + list(read):
        low.setdefault(name.lower(), set()).add(name)
    for name, forms in sorted(low.items()):
        if len(forms) > 1:
            print('ОДНА МЕРА НАПИСАНА ПО-РАЗНОМУ:', ', '.join(sorted(forms)))
            bad += 1
    print('attrcheck: атрибутов %d, пишется %d (dyn %s), читается %d, несоответствий %d'
          % (len(set(wrote) | set(read)), len(wrote), dyn, len(read), bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
