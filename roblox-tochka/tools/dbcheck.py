#!/usr/bin/env python3
"""Сверка имён Roblox с настоящей базой классов: ловит опечатки в Enum и свойствах.

`Enum.HumanoidStateType.Rgdoll` или `motor.Intensaty` компилируются молча: Luau
не знает схемы движка, а чтение несуществующего поля Instance отвечает ошибкой
ровно в тот кадр, когда до ветки доходит дело — то есть в Studio у игрока.
Симулятор проверяет только пройденные пути, а редкие ветки (ragdoll, ночной
свет, телефон) проходятся не в каждом прогоне. Здесь сверяется всё, что написано.

База классов — /tmp/build/simout/db.luau, та же, на которой работает сим.

Свойства проверяются по переменным внутри ОДНОЙ функции: в файле спокойно живут
два разных `weld` (Weld и WeldConstraint), и файловая таблица имён их путает.
Имя, которое в пределах функции привязано к двум разным классам, не проверяется
вовсе — инструмент не должен придумывать находки.

    python3 tools/dbcheck.py [db.luau]
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = sys.argv[1] if len(sys.argv) > 1 else '/tmp/build/simout/db.luau'

# Свойства, которые движок отбирает у скрипта уже во время исполнения: в базе
# классов они значатся ReadWrite, но запись отвечает «The current thread cannot
# write 'X' (lacking capability PluginOrOpenCloud)». Список ведётся по настоящим
# отказам Studio — такие записями рвутся целые шаги скрипта, если ошибка не упакована.
CAPABILITY = {
    'Lighting': {'LightAttenuationMode'},
}

ENUM = re.compile(r'\bEnum\.(\w+)\.(\w+)')
NEW = re.compile(r'Instance\.new\("(\w+)"\)')
# сервисы: именно на них чаще всего и натыкаешься на «скрипту это не принадлежит»
SERVICE = re.compile(r'\blocal\s+(\w+)\s*(?::[^=\n]+)?=\s*[\w.:]*GetService\(\s*"(\w+)"\s*\)')
BIND = re.compile(r'\blocal\s+(\w+)(?:\s*<[^>]*>)?(?:\s*:[^=]+)?\s*=\s*Instance\.new\("(\w+)"\)')
# аннотация типа: имя, двоеточие, класс. Вызов метода (`Menu:Fire(on)`) под
# тот же шаблон попадает — его отсекает проверка на '.' слева и '(' справа
TYPED = re.compile(r'(?<![.\w])(\w+)\s*:\s*([A-Z]\w*)\??(?!\s*\()')
USE = re.compile(r'\b(\w+)\.([A-Za-z]\w*)')
# члены значений, а не Instance: у Vector3, CFrame и Color3 свои имена
VALUE = set("""
X Y Z W Magnitude Unit Position Direction Normal Length Velocity LookVector RightVector UpVector
R G B Hue Saturation Value Time M E Vector Matrix Angle Axis ToOrientation EulerAngles
""".split())
# Luau-типы, чьи свойства к схеме классов отношения не имеют
NOT_A_CLASS = set("""
String Number Boolean Integer Buffer Function Thread Vector3 CFrame Color3 UDim UDim2 URect
NumberRange NumberSequence ColorSequence Rect DateTime TweenInfo Ray Faces Axes BrickColor
PathWaypoint NormalId Instance Any nil typeof
""".split())
# методы и поля любого Instance, которых нет в списке свойств
FREE = set("""
Parent Name Archivable Destroy Clone FindFirstChild FindFirstChildOfClass FindFirstChildWhichIsA
WaitForChild WaitForPrimaryPart FindFirstDescendant FindFirstAncestor FindFirstAncestorOfClass
GetChildren GetDescendants GetFullName IsA IsDescendantOf
GetAttribute SetAttribute GetAttributes GetAttributeChangedSignal AttributeChanged
GetPropertyChangedSignal PropertyChanged ChildAdded ChildRemoved DescendantAdded DescendantRemoved
AncestryChanged Destroying Removing Dropped IsSurfaceJoinVisible SetNetworkOwner
SetNetworkOwnerShouldWait CollectGarbage GetDebugId P
""".split())


def load(path):
    text = open(path, encoding='utf-8', errors='replace').read()
    enums = {}
    noscript = {}
    for m in re.finditer(r'^E\["(\w+)"\] = \{(.*)\}$', text, re.M):
        enums[m.group(1)] = set(re.findall(r'\["(\w+)"\]', m.group(2)))
    cls = {}
    for m in re.finditer(r'^C\["(\w+)"\] = \(function\(\) return \{(.*)$', text, re.M):
        body = m.group(2)
        sup = re.search(r'\bS="(\w+)"', body)
        props = set()
        for block in ('P=', 'D='):
            at = body.find(block)
            if at < 0:
                continue
            depth, i, start = 0, at + len(block) - 1, 0
            while i < len(body):
                if body[i] == '{':
                    depth += 1
                    if depth == 1:
                        start = i + 1
                elif body[i] == '}':
                    depth -= 1
                    if depth == 0:
                        props |= set(re.findall(r'\["(\w+)"\]', body[start:i]))
                        break
                i += 1
        cls[m.group(1)] = (sup.group(1) if sup else None, props)
        for block in ('P=',):
            at = body.find(block)
            if at >= 0:
                noscript[m.group(1)] = set(re.findall(r'\["(\w+)"\]="[^"]*!"', body[at:]))
    return enums, cls, noscript


def known(cls, name, prop):
    seen = set()
    while name and name not in seen:
        seen.add(name)
        entry = cls.get(name)
        if not entry:
            return None  # класса в базе нет — не выдумываем
        if prop in entry[1]:
            return True
        name = entry[0]
    return False


def subclass(cls, name, base):
    seen = set()
    while name and name not in seen:
        if name == base:
            return True
        seen.add(name)
        entry = cls.get(name)
        name = entry[0] if entry else None
    return False


def scopes(lines):
    """Диапазоны тел функций верхнего уровня: [(начало, конец)] в номерах строк."""
    out, i, n = [], 0, len(lines)
    while i < n:
        m = re.match(r'^(\s*)(?:local\s+)?function\s+[\w.:]+\s*[\(<]', lines[i])
        if not m:
            i += 1
            continue
        pad = len(m.group(1))
        j = i + 1
        while j < n:
            mm = re.match(r'^(\s*)end\b', lines[j])
            if mm and len(mm.group(1)) <= pad:
                break
            j += 1
        out.append((i, min(j, n - 1)))
        i += 1
    return out


def bindings(lines, lo, hi, cls):
    """Классы переменных внутри диапазона. Два разных класса у одного имени — не проверяем.
    Вторым списком идут имена из GetService: у сервиса скрипт вправе спросить и дочерний
    объект по имени (`ReplicatedStorage.Shared`), поэтому отсутствия поля в базе ему мало,
    а право на запись проверяется как обычно."""
    types, loose = {}, set()
    body = '\n'.join(lines[lo:hi + 1])
    for m in BIND.finditer(body):
        name, kind = m.group(1), m.group(2)
        if types.get(name, kind) != kind:
            types[name] = None
        else:
            types[name] = kind
    for m in SERVICE.finditer(body):
        name, kind = m.group(1), m.group(2)
        if kind not in cls or not subclass(cls, kind, 'Instance'):
            continue
        loose.add(name)
        if types.get(name, kind) != kind:
            types[name] = None
        else:
            types[name] = kind
    for m in TYPED.finditer(body):
        name, kind = m.group(1), m.group(2)
        if name in types or kind in NOT_A_CLASS or kind not in cls:
            continue
        if not subclass(cls, kind, 'Instance'):
            continue
        if types.get(name, kind) != kind:
            types[name] = None
        else:
            types[name] = kind
    return {k: v for k, v in types.items() if v}, loose


def closed(cls, noscript, name, prop):
    """Пишется ли свойство скрипту: по базе («!») и по отказам во время исполнения."""
    seen = set()
    while name and name not in seen:
        seen.add(name)
        if prop in noscript.get(name, ()):
            return 'в базе оно помечено как не пишущееся скриптом'
        if prop in CAPABILITY.get(name, ()):
            return 'Studio отказывает в записи (lacking capability PluginOrOpenCloud)'
        entry = cls.get(name)
        name = entry[0] if entry else None
    return None


def main():
    if not os.path.exists(DB):
        print('базы классов нет:', DB)
        return 2
    enums, cls, noscript = load(DB)
    bad = []
    for base, _, files in os.walk(os.path.join(ROOT, 'src')):
        for fn in sorted(files):
            if not fn.endswith('.luau'):
                continue
            path = os.path.join(base, fn)
            text = open(path, encoding='utf-8').read()
            lines = text.split('\n')
            for i, line in enumerate(lines, 1):
                if line.strip().startswith('--'):
                    continue
                for m in ENUM.finditer(line):
                    en, item = m.group(1), m.group(2)
                    if en not in enums:
                        bad.append('%s:%d: Enum.%s — такого перечисления нет' % (path, i, en))
                    elif item not in enums[en]:
                        bad.append('%s:%d: Enum.%s.%s — такого значения нет' % (path, i, en, item))
                for m in NEW.finditer(line):
                    if m.group(1) not in cls:
                        bad.append('%s:%d: Instance.new("%s") — такого класса нет' % (path, i, m.group(1)))
            ranges = scopes(lines)
            # код вне функций тоже проверяем: модуль уровня файла собирается именно там
            free, at = [], 0
            for lo, hi in ranges:
                if lo > at:
                    free.append((at, lo - 1))
                at = max(at, hi + 1)
            if at < len(lines) - 1:
                free.append((at, len(lines) - 1))
            for lo, hi in ranges + free:
                types, loose = bindings(lines, lo, hi, cls)
                if not types:
                    continue
                for i in range(lo, hi + 1):
                    line = lines[i]
                    if line.strip().startswith('--') or 'IsA(' in line:
                        continue  # проверка класса на месте: свойство законно у подкласса
                    for m in USE.finditer(line):
                        var, prop = m.group(1), m.group(2)
                        kind = types.get(var)
                        if not kind or prop in FREE or prop in VALUE:
                            continue
                        if line[m.end():m.end() + 9].startswith(':Connect') or line[m.end():m.end() + 7].startswith(':Wait') \
                                or line[m.end():m.end() + 6].startswith(':Once'):
                            continue  # это событие, а не свойство: его в списке свойств нет
                        if known(cls, kind, prop) is False:
                            if var not in loose:  # у сервиса может быть дочерний объект с таким именем
                                bad.append('%s:%d: %s.%s — у %s такого свойства нет' % (path, i + 1, var, prop, kind))
                        elif re.match(r'\s*=(?!=)', line[m.end():]):
                            why = closed(cls, noscript, kind, prop)
                            if why:
                                bad.append('%s:%d: %s.%s — скрипту не пишется: %s' % (path, i + 1, var, prop, why))
    for item in bad:
        print('НЕТ В БАЗЕ', item)
    print('dbcheck: расхождений', len(bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
