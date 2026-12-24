"""Строгая проверка .rbxl: то, на чём Studio отказывается открыть файл. python3 tools/check_place.py [путь]"""
import struct, sys
import lz4.block

WIDTH = {2: 1, 3: 4, 4: 4, 5: 8, 6: 8, 7: 16, 0xb: 4, 0xc: 12, 0xd: 8, 0xe: 12, 0x12: 4, 0x13: 4, 0x1a: 3, 0x1b: 8, 0x1c: 4, 0x1f: 16, 0x21: 8, 0x22: 16}

def check(p):
    d = open(p, "rb").read()
    assert d[:16] == b"<roblox!\x89\xff\r\n\x1a\n\0\0", "заголовок"
    classes, count = struct.unpack_from("<II", d, 16); o, cls, seen, parents, last = 32, {}, {}, None, None
    def text(b, o):
        k, = struct.unpack_from("<I", b, o); assert o + 4 + k <= len(b), "строка длиннее куска"
        return b[o + 4:o + 4 + k], o + 4 + k
    def refs(b, n):
        assert len(b) >= 4 * n, "мало номеров"
        out, s = [], 0
        for i in range(n):
            v = b[i] << 24 | b[i + n] << 16 | b[i + 2 * n] << 8 | b[i + 3 * n]; s += (v >> 1) ^ -(v & 1); out.append(s)
        return out
    while last != b"END\0":
        last = d[o:o + 4]; z, u, _ = struct.unpack_from("<III", d, o + 4); o += 16
        b = lz4.block.decompress(d[o:o + z], uncompressed_size=u) if z else d[o:o + u]; o += z or u; assert len(b) == u
        if last == b"INST":
            i, = struct.unpack_from("<I", b); name, q = text(b, 4); sv = b[q]; n, = struct.unpack_from("<I", b, q + 1); r = refs(b[q + 5:], n)
            assert i < classes and i not in cls, ("номер класса", i)
            assert len(b) == q + 5 + 4 * n + (n if sv else 0), ("длина INST", name)
            for x in r:
                assert 0 <= x < count, ("номер вне счёта", name, x, count); assert x not in seen, ("номер дважды", x); seen[x] = name
            cls[i] = (name, n, set())
        elif last == b"PROP":
            i, = struct.unpack_from("<I", b); prop, q = text(b, 4); t = b[q]; v = b[q + 1:]; name, n, had = cls[i]
            assert prop not in had, ("свойство дважды", name, prop); had.add(prop); where = (name, prop, hex(t), len(v), n)
            if t == 1:
                e = 0
                for _ in range(n): _, e = text(v, e)
            elif t == 0x20:
                e = 0
                for _ in range(n): _, e = text(v, e); e += 3; _, e = text(v, e)
            elif t == 0x10:
                e = 0
                for _ in range(n): e += 1 if v[e] else 37
                e += 12 * n
            else: assert t in WIDTH, ("неизвестный тип", where); e = WIDTH[t] * n
            assert e == len(v), ("длина свойства", where, e)
            if t == 0x13: assert all(-1 <= x < count for x in refs(v, n)), ("ссылка в никуда", where)
            if t == 0x1f:
                ids = [x for x in (bytes(v[j + n * k] for k in range(16)) for j in range(n)) if any(x)]; assert len(ids) == len(set(ids)), ("UniqueId дважды", name)
        elif last == b"PRNT":
            n, = struct.unpack_from("<I", b, 1); assert n == count and len(b) == 5 + 8 * n, "PRNT"
            kids, dads = refs(b[5:], n), refs(b[5 + 4 * n:], n); parents = dict(zip(kids, dads))
    assert o == len(d) and len(cls) == classes and set(seen) == set(range(count)) == set(parents), "число объектов"
    good = {-1}
    for k in parents:
        way = []
        while k not in good: assert k not in way and k in parents, ("родитель", k); way.append(k); k = parents[k]
        good.update(way)
    print("файл цел: классов", classes, "объектов", count)

if __name__ == "__main__": check(sys.argv[1] if len(sys.argv) > 1 else "../deliverables/Tochka.rbxl")
