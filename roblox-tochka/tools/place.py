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
assert not gone, f"в плейсе есть, на диске нет: {gone}"

module = next(c for c in cls.values() if c["name"] == "ModuleScript")
assert set(module["props"]) == {"Name", "Source"}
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

if len(sys.argv) > 3:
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

prnt[1] = b"\0" + struct.pack("<I", len(kids)) + pack_refs(kids) + pack_refs(dads)
struct.pack_into("<I", head, 20, struct.unpack_from("<I", head, 20)[0] + len(fresh))
save(P, head, chunks)
print("изменено", changed, "добавлено", len(fresh), "всего скриптов", len(sources), "размер", os.path.getsize(P))
