"""Обновить скрипты в готовом плейсе без Rojo и Lune: python3 tools/place.py [путь к .rbxl]
Меняет исходники и добавляет новые модули. Нужен lz4.
Сдвинутые предметы карт: python3 tools/place.py <плейс> <старая копия roblox-tochka> <luau>. Детали старой и новой
карты сравниваются по порядку, в плейсе меняются только их места (не число деталей, не размер и не поворот)."""
import os, struct, subprocess, sys
import lz4.block

P = sys.argv[1] if len(sys.argv) > 1 else "../deliverables/Tochka.rbxl"

def text(d, o):
    k, = struct.unpack_from("<I", d, o)
    return d[o + 4:o + 4 + k], o + 4 + k
def pack(b): return struct.pack("<I", len(b)) + b
def refs(d, n):
    out, s = [], 0
    for i in range(n):
        v = d[i] << 24 | d[i + n] << 16 | d[i + 2 * n] << 8 | d[i + 3 * n]
        s += (v >> 1) ^ -(v & 1); out.append(s)
    return out
def pack_refs(a):
    n, b, p = len(a), bytearray(4 * len(a)), 0
    for i, x in enumerate(a):
        v, p = x - p, x
        v = ((v << 1) ^ (v >> 31)) & 0xffffffff
        b[i], b[i + n], b[i + 2 * n], b[i + 3 * n] = v >> 24, v >> 16 & 255, v >> 8 & 255, v & 255
    return bytes(b)

def load(p):
    d = open(p, "rb").read(); o, out = 32, []
    while True:
        n = d[o:o + 4]; z, u, _ = struct.unpack_from("<III", d, o + 4); o += 16
        body = lz4.block.decompress(d[o:o + z], uncompressed_size=u) if z else d[o:o + u]
        o += z or u; out.append([n, body])
        if n == b"END\0": return bytearray(d[:32]), out

def save(p, head, chunks):
    with open(p, "wb") as f:
        f.write(head)
        for n, body in chunks:
            if n == b"END\0": f.write(n + struct.pack("<III", 0, len(body), 0) + body)
            else:
                z = lz4.block.compress(body, mode="high_compression", compression=12, store_size=False)
                f.write(n + struct.pack("<III", len(z), len(body), 0) + z)

head, chunks = load(P)
cls, names, sources, where = {}, {}, {}, {}
for c in chunks:
    n, r = c
    if n == b"INST":
        i, = struct.unpack_from("<I", r); nm, o = text(r, 4); sv = r[o]; k, = struct.unpack_from("<I", r, o + 1)
        cls[i] = {"name": nm.decode(), "service": sv, "refs": refs(r[o + 5:], k), "chunk": c, "props": {}}
    elif n == b"PROP":
        i, = struct.unpack_from("<I", r); nm, o = text(r, 4); cls[i]["props"][nm.decode()] = c
        if nm in (b"Name", b"Source") and r[o] == 1:
            o += 1
            for ref in cls[i]["refs"]:
                s, o = text(r, o)
                (names if nm == b"Name" else sources)[ref] = s.decode()
    elif n == b"PRNT":
        k, = struct.unpack_from("<I", r, 1); kids, dads = refs(r[5:], k), refs(r[5 + 4 * k:], k); prnt = c
parent = dict(zip(kids, dads))
def path(ref):
    out = []
    while ref != -1: out.append(names[ref]); ref = parent[ref]
    return "/".join(reversed(out))

disk = {}
for base, _, files in os.walk("src"):
    for f in files:
        if f.endswith(".luau"): disk[os.path.join(base, f)] = open(os.path.join(base, f), encoding="utf8").read()
place = {path(r): r for r in sources}
homes = { # как в default.project.json
    "src/client": "StarterPlayer/StarterPlayerScripts/Client", "src/server": "ServerScriptService/Server",
    "src/server/arena": "ServerScriptService/Server/arena", "src/shared": "ReplicatedStorage/Shared",
}
disk["src/client/../RbxCharacterSounds.client.luau"] = disk.pop("src/empty.client.luau")
homes["src/client/.."] = "StarterPlayer/StarterPlayerScripts"
fresh, changed, used = [], 0, set()
for f, src in sorted(disk.items()):
    at = homes[os.path.dirname(f)] + "/" + os.path.basename(f).split(".")[0]
    if at not in place: fresh.append((f, at, src)); continue
    r = place[at]; used.add(at); changed += sources[r] != src; sources[r] = src
gone = set(place) - used
module = next(c for c in cls.values() if c["name"] == "ModuleScript")
assert set(module["props"]) == {"Name", "Source"}
for at in gone: # файл удалили из src: убираем и из плейса. Имя и текст пишутся заново ниже, дыру в номерах закроет перенумерация
    r = place[at]
    assert r in module["refs"] and r not in dads, f"удалить можно только простой модуль: {at}"
    module["refs"].remove(r); i = kids.index(r); del kids[i], dads[i], sources[r]
    print("убран модуль", at)
top = max(kids); byPath = {path(r): r for r in kids}
for f, at, src in fresh:
    assert f.count(".") == 1, f
    top += 1; module["refs"].append(top); names[top] = at.rsplit("/", 1)[1]; sources[top] = src
    kids.append(top); dads.append(byPath[at.rsplit("/", 1)[0]])
    print("новый модуль", at)

for i, c in cls.items():
    if c["name"] in ("ModuleScript", "Script", "LocalScript"):
        c["chunk"][1] = struct.pack("<I", i) + pack(c["name"].encode()) + bytes([c["service"]]) + struct.pack("<I", len(c["refs"])) + pack_refs(c["refs"])
        for prop, src in (("Name", names), ("Source", sources)):
            c["props"][prop][1] = struct.pack("<I", i) + pack(prop.encode()) + b"\1" + b"".join(pack(src[r].encode()) for r in c["refs"])
def floats(d, n): # числа Roblox: байты вперемешку, знак в младшем бите
    out = []
    for i in range(n):
        v = d[i] << 24 | d[i + n] << 16 | d[i + 2 * n] << 8 | d[i + 3 * n]
        out.append(struct.unpack(">f", struct.pack(">I", v >> 1 | (v & 1) << 31))[0])
    return out
def pack_floats(a):
    n, b = len(a), bytearray(4 * len(a))
    for i, x in enumerate(a):
        v, = struct.unpack(">I", struct.pack(">f", x)); v = (v << 1 | v >> 31) & 0xffffffff
        b[i], b[i + n], b[i + 2 * n], b[i + 3 * n] = v >> 24, v >> 16 & 255, v >> 8 & 255, v & 255
    return bytes(b)

if len(sys.argv) > 3 and "--luau" not in sys.argv:
    part = next(c for c in cls.values() if c["name"] == "Part"); n = len(part["refs"])
    chunk = part["props"]["CFrame"]; body = chunk[1]; o = 4 + 4 + len("CFrame") + 1
    for _ in range(n): o += 1 if body[o] else 37
    xyz = [floats(body[o + 4 * n * k:], n) for k in range(3)]
    size = part["props"]["size" if "size" in part["props"] else "Size"][1]; q = len(size) - 12 * n
    dims = [floats(size[q + 4 * n * k:], n) for k in range(3)]
    homeOf = {}
    for i, r in enumerate(part["refs"]):
        at = path(r)
        if "/Maps/" in "/" + at and "/Geometry/" in at: homeOf.setdefault(at.split("Maps/")[1].split("/")[0], []).append(i)
    moved = 0
    for m, ids in homeOf.items():
        old, new = [[[float(v) for v in l.split()[1:7]] for l in subprocess.run([sys.argv[3], "tools/dump.luau", "-a", m], cwd=d, capture_output=True, text=True, check=True).stdout.split("\n") if l] for d in (sys.argv[2], ".")]
        assert len(old) == len(new) == len(ids), (m, len(old), len(new), len(ids))
        for a, b in zip(old, new):
            if a[:3] == b[:3]: continue
            near = [i for i in ids if all(abs(xyz[k][i] - a[k]) < 0.02 and abs(dims[k][i] - a[k + 3]) < 0.02 for k in range(3))]
            assert near, (m, a)
            for k in range(3): xyz[k][near[0]] = b[k]
            moved += 1
    chunk[1] = body[:o] + b"".join(pack_floats(a) for a in xyz)
    assert len(chunk[1]) == len(body)
    print("переставлено деталей", moved)

# Новые карты: их нет в плейсе, но есть в tools/maps.luau. Нужен luau: python3 tools/place.py <плейс> --luau <путь к luau>
import math
MATERIAL = dict(Sandstone=912, Limestone=820, Basalt=788, CrackedLava=804, Salt=1392, Glacier=1552, ForceField=1584, Plastic=256, SmoothPlastic=272, Neon=288, Wood=512, WoodPlanks=528, Marble=784, Slate=800, Concrete=816, Granite=832, Brick=848, Pebble=864,
    Cobblestone=880, CorrodedMetal=1040, DiamondPlate=1056, Foil=1072, Metal=1088, Grass=1280, Sand=1296, Fabric=1312, Asphalt=1376, Snow=1328, Mud=1344, Ground=1360, Rock=896, LeafyGrass=1284, Pavement=836, Cardboard=2304, Carpet=2305, CeramicTiles=2306, ClayRoofTiles=2307, RoofShingles=2308, Leather=2309, Plaster=2310, Rubber=2311, Ice=1536, Glass=1568)
SHAPE = dict(Ball=0, Block=1, Cylinder=2, Wedge=3)
FACES = dict(Top=[1], Front=[5, 2], Both=[5, 2], Back=[2])
def columns(d, n, w): return [bytes(d[i + n * k] for k in range(w)) for i in range(n)]
def rows(d, n, w): return b"".join(bytes(r[k] for r in d) for k in range(w))
def flt(x): return pack_floats([x])
def num(x): return struct.pack(">I", x)
def turn(rx, ry, rz): # CFrame.Angles(rx) * (ry) * (rz), как в сборке
    a, b, c = (math.radians(v) for v in (rx, ry, rz))
    sa, ca, sb, cb, sc, cc = math.sin(a), math.cos(a), math.sin(b), math.cos(b), math.sin(c), math.cos(c)
    return [cb * cc, -cb * sc, sb, ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb, sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb]
def spin(yaw, pitch):
    p, q = turn(0, yaw, 0), turn(pitch, 0, 0)
    return [sum(p[i * 3 + k] * q[k * 3 + j] for k in range(3)) for i in range(3) for j in range(3)]
def cframe(r, x, y, z): return (b"\0" + struct.pack("<9f", *[v + 0.0 for v in r]), flt(x) + flt(y) + flt(z))
def attrs(**kv): return pack(b"") if not kv else pack(struct.pack("<I", len(kv)) + b"".join(pack(k.encode()) + b"\2" + pack(v.encode()) for k, v in kv.items()))
def decode(t, d, n): # значения свойства по одному на объект; байты не разбираем, только раскладываем
    out, o = [], 0
    if t == 1:
        for _ in range(n): s, o = text(d, o); out.append(pack(s))
    elif t == 0x20:
        for _ in range(n):
            a = o; _, o = text(d, o); o += 3; _, o = text(d, o); out.append(d[a:o])
    elif t == 0x10:
        rot = []
        for _ in range(n): k = 1 if d[o] else 37; rot.append(d[o:o + k]); o += k
        pos = [columns(d[o + 4 * n * k:], n, 4) for k in range(3)]
        out = [(rot[i], pos[0][i] + pos[1][i] + pos[2][i]) for i in range(n)]
    elif t in (2, 0x1a): w = len(d) // n; out = [bytes(d[i + n * k] for k in range(w)) for i in range(n)]
    else:
        w = len(d) // n // 4; col = [columns(d[4 * n * k:], n, 4) for k in range(w)]
        out = [b"".join(col[k][i] for k in range(w)) for i in range(n)]
    return out
def encode(t, v):
    if t in (1, 0x20): return b"".join(v)
    if t == 0x10: return b"".join(r for r, _ in v) + b"".join(rows([p[4 * k:4 * k + 4] for _, p in v], len(v), 4) for k in range(3))
    if t in (2, 0x1a): return b"".join(bytes(x[k] for x in v) for k in range(len(v[0])))
    return b"".join(rows([x[4 * k:4 * k + 4] for x in v], len(v), 4) for k in range(len(v[0]) // 4))
def export(luau, m, cwd="."): return [l.split("\t") for l in subprocess.run([luau, "tools/export.luau", "-a", m], cwd=cwd, capture_output=True, text=True, check=True).stdout.split("\n") if l]
def part_of(r):
    v = [float(x) for x in r[2:14]]
    return dict(Name=pack(r[1].encode()), size=b"".join(map(flt, v[:3])), CFrame=cframe(turn(*v[6:9]), *v[3:6]), Color3uint8=bytes(int(x) for x in v[9:12]),
        Material=num(MATERIAL[r[14]]), Transparency=flt(float(r[15])), shape=num(SHAPE[r[16]]), CanCollide=bytes([int(r[17])]), CanQuery=bytes([int(r[18])]),
        CastShadow=bytes([int(r[19])]), Reflectance=flt(float(r[20])), AttributesSerialize=attrs(**({"Liquid": r[21]} if r[21] else {})),
        Anchored=b"\1", CanTouch=b"\0", TopSurface=num(0), BottomSurface=num(0))
class Store:
    """Все свойства одного класса, разложенные по объектам."""
    def __init__(self, name):
        self.c = next(c for c in cls.values() if c["name"] == name); self.i = next(i for i, c in cls.items() if c is self.c)
        n = len(self.c["refs"]); self.p = {}
        for prop, ch in self.c["props"].items():
            _, o = text(ch[1], 4); self.p[prop] = (ch[1][o], decode(ch[1][o], ch[1][o + 1:], n))
    def add(self, dad, **kv):
        global top, born
        top += 1; born += 1; self.c["refs"].append(top); kids.append(top); dads.append(dad)
        names[top] = kv["Name"][4:].decode()
        for prop, (t, v) in self.p.items(): v.append(kv[prop] if prop in kv else v[0])
        assert set(kv) <= set(self.p), set(kv) - set(self.p)
        return top
    def flush(self):
        c = self.c
        c["chunk"][1] = struct.pack("<I", self.i) + pack(c["name"].encode()) + bytes([c["service"]]) + struct.pack("<I", len(c["refs"])) + pack_refs(c["refs"])
        for prop, (t, v) in self.p.items(): c["props"][prop][1] = struct.pack("<I", self.i) + pack(prop.encode()) + bytes([t]) + encode(t, v)
born = 0
if "--luau" in sys.argv:
    luau = sys.argv[sys.argv.index("--luau") + 1]
    st = {k: Store(k) for k in ("Part", "Folder", "Model", "PointLight", "SurfaceGui", "TextLabel")}
    for k in st.values(): # раскладка туда и обратно не должна ничего менять
        for prop, (t, v) in k.p.items():
            _, o = text(k.c["props"][prop][1], 4); assert encode(t, v) == bytes(k.c["props"][prop][1][o + 1:]), (k.c["name"], prop)
    listed = [x.strip().strip(chr(34)) for x in open("tools/build.luau", encoding="utf8").read().split("for _, id in {")[1].split("}")[0].split(",")]
    # сверка: карта, которую не меняли, собранная этим кодом, обязана совпасть с той, что уже лежит в плейсе
    # если менялись все карты сразу, --was <папка прежней roblox-tochka> сверяет с прежними исходниками
    was = sys.argv[sys.argv.index("--was") + 1] if "--was" in sys.argv else "."
    home = lambda m: ("Workspace/" if m == "Lobby" else "ServerStorage/Maps/") + m
    same = {r: i for i, r in enumerate(st["Part"].c["refs"])}
    for known in listed:
        have = [r for r in st["Part"].c["refs"] if "/Maps/" + known + "/Geometry/" in "/" + path(r)]
        want = [part_of(r) for r in export(luau, known, was) if r[0] == "P"]
        if have and len(have) == len(want) and all(st["Part"].p["Name"][1][same[r]] == w["Name"] and st["Part"].p["Material"][1][same[r]] == w["Material"] for r, w in zip(have, want)): break
    else: sys.exit("все карты изменились: сверить не с чем")
    print("сверка по карте", known)
    def near(a, b): return a == b or len(a) == len(b) and all(abs(x - y) < 1e-3 for x, y in zip(a, b))
    AXIS = [(1, 0, 0), (0, 1, 0), (0, 0, 1), (-1, 0, 0), (0, -1, 0), (0, 0, -1)]
    def basis(rot): # короткая запись поворота — номер из таблицы Roblox
        if rot[0] == 0: return struct.unpack("<9f", rot[1:])
        x, y = AXIS[(rot[0] - 1) // 6], AXIS[(rot[0] - 1) % 6]; z = (x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0])
        return [v for i in range(3) for v in (x[i], y[i], z[i])]
    for r, w in zip(have, want):
        for prop, v in w.items():
            is_ = st["Part"].p[prop][1][same[r]]
            if prop == "CFrame": ok = near(basis(is_[0]), basis(v[0])) and near(floats(is_[1], 1) + floats(is_[1][4:], 1) + floats(is_[1][8:], 1), floats(v[1], 1) + floats(v[1][4:], 1) + floats(v[1][8:], 1))
            elif prop == "size": ok = near([floats(is_[4 * k:], 1)[0] for k in range(3)], [floats(v[4 * k:], 1)[0] for k in range(3)])
            elif prop in ("Transparency", "Reflectance"): ok = near(floats(is_, 1), floats(v, 1))
            else: ok = is_ == v or prop == "AttributesSerialize" and is_[4:] in (b"", b"\0\0\0\0") and v[4:] == b""
            assert ok, (path(r), prop, is_, v)
    # --renew Карта,Карта — старая карта убирается из плейса целиком и собирается заново
    renew = sys.argv[sys.argv.index("--renew") + 1].split(",") if "--renew" in sys.argv else []
    dead = set()
    for m in renew:
        dead.add(byPath.pop(home(m)))
        grow = True
        while grow:
            more = {k for k, d in zip(kids, dads) if d in dead and k not in dead}; dead |= more; grow = bool(more)
    if dead:
        left = set(dead)
        for k in st.values():
            keep = [i for i, r in enumerate(k.c["refs"]) if r not in dead]; left -= set(k.c["refs"])
            k.c["refs"][:] = [k.c["refs"][i] for i in keep]
            for prop, (t, v) in k.p.items(): v[:] = [v[i] for i in keep]
        assert not left, "в карте есть объекты других классов"
        pairs = [(k, d) for k, d in zip(kids, dads) if k not in dead]
        kids[:], dads[:] = [k for k, _ in pairs], [d for _, d in pairs]; born -= len(dead)
        print("убраны карты", renew, "объектов", len(dead))
    maps = byPath["ServerStorage/Maps"]
    for m in listed + ["Lobby"]:
        if home(m) in byPath: continue
        model = st["Model"].add(byPath["Workspace"] if m == "Lobby" else maps, Name=pack(m.encode()))
        geo, marks = (st["Folder"].add(model, Name=pack(x)) for x in (b"Geometry", b"Markers")); n = 0
        for r in export(luau, m):
            if r[0] == "P": last = st["Part"].add(geo, **part_of(r)); n += 1
            elif r[0] == "L":
                v = [float(x) for x in r[1:]]
                st["PointLight"].add(last, Name=pack(b"PointLight"), Range=flt(v[0]), Brightness=flt(v[1]), Color=b"".join(flt(x / 255) for x in v[2:]), Shadows=b"\0")
            elif r[0] == "T":
                for face in FACES[r[2]]:
                    gui = st["SurfaceGui"].add(last, Name=pack(b"SurfaceGui"), Face=num(face))
                    st["TextLabel"].add(gui, Name=pack(b"TextLabel"), Text=pack(r[1].replace("\\n", "\n").encode()), TextColor3=b"".join(flt(float(x) / 255) for x in r[3:6]))
            else:
                v = [float(x) for x in r[3:]]
                st["Part"].add(marks, Name=pack(r[1].encode()), size=b"".join(map(flt, v[:3])), CFrame=cframe(spin(v[7], v[6]), *v[3:6]), Color3uint8=bytes((80, 200, 120)), Material=num(256),
                    Transparency=flt(1), shape=num(1), CanCollide=b"\0", CanQuery=b"\0", CastShadow=b"\0", Reflectance=flt(0), AttributesSerialize=attrs(Kind=r[2]), Anchored=b"\1", CanTouch=b"\0", TopSurface=num(0), BottomSurface=num(0))
        print("новая карта", m, "деталей", n)
    for k in st.values(): k.flush()

# Studio требует номера подряд от нуля: после удалённых карт остаются дыры, поэтому нумеруем заново
order = {r: i for i, r in enumerate(kids)}; order[-1] = -1
for i, c in cls.items():
    c["refs"][:] = [order[r] for r in c["refs"]]
    tail = c["chunk"][1][-len(c["refs"]):] if c["service"] else b"" # у служб в конце отметки
    c["chunk"][1] = struct.pack("<I", i) + pack(c["name"].encode()) + bytes([c["service"]]) + struct.pack("<I", len(c["refs"])) + pack_refs(c["refs"]) + tail
    for ch in c["props"].values():
        _, o = text(ch[1], 4)
        if ch[1][o] == 0x13: # ссылка на объект
            ch[1] = bytes(ch[1][:o + 1]) + pack_refs([order.get(r, -1) for r in refs(ch[1][o + 1:], len(c["refs"]))])
kids, dads = [order[r] for r in kids], [order[d] for d in dads]
prnt[1] = b"\0" + struct.pack("<I", len(kids)) + pack_refs(kids) + pack_refs(dads)
struct.pack_into("<II", head, 16, len(cls), len(kids))
save(P, head, chunks)
import check_place
check_place.check(P)
print("изменено", changed, "добавлено", len(fresh), "всего скриптов", len(sources), "размер", os.path.getsize(P))
