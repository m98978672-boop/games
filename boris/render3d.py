#!/usr/bin/env python3
# Мини-3D-движок для «Бориса»: software-рендер с ригом кота и настоящей
# анимацией (ходьба, прыжок, поза, хвост, блинки, орбита камеры).
# Пишет boris/build/seg{k}.mp4; сборка озвучки/склейки — build.py.
import math, os, subprocess, sys
from PIL import Image, ImageDraw
import build as B

W, H, FPS = B.W, B.H, B.FPS
FF = B.FF
TMP = B.TMP
F = 1500.0
MODE = "wide"

def set_fps(f):
    global FPS
    FPS = f

def set_mode(m):
    global MODE, W, H, F
    MODE = m
    if m == "shorts":
        W, H, F = 1080, 1920, 1350.0
    else:
        W, H, F = 1920, 1080, 1500.0
    SKY.clear()

CLAY = (212, 206, 198); ORANGE = (232, 138, 58); PINK = (238, 150, 170)
GREEN = (70, 200, 70); BLACK = (15, 15, 15); PURP = (150, 40, 190)
GREY = (178, 178, 180); GREY_D = (150, 150, 152); WHITE = (235, 235, 230)
BROWN = (186, 148, 100); RED = (190, 60, 55); KIB = (150, 105, 60)
MUZZ = (228, 223, 217)
LIGHT = (0.45, 0.8, -0.4)
LN = math.sqrt(sum(c * c for c in LIGHT)); LIGHT = tuple(c / LN for c in LIGHT)

# ---------- вектора ----------
def sub(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def dot(a, b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def rx(p, a, pv=(0,0,0)):
    q = sub(p, pv); c, s = math.cos(a), math.sin(a)
    return (q[0]+pv[0], q[1]*c-q[2]*s+pv[1], q[1]*s+q[2]*c+pv[2])
def ry(p, a, pv=(0,0,0)):
    q = sub(p, pv); c, s = math.cos(a), math.sin(a)
    return (q[0]*c+q[2]*s+pv[0], q[1]+pv[1], -q[0]*s+q[2]*c+pv[2])
def rz(p, a, pv=(0,0,0)):
    q = sub(p, pv); c, s = math.cos(a), math.sin(a)
    return (q[0]*c-q[1]*s+pv[0], q[0]*s+q[1]*c+pv[1], q[2]+pv[2])

def box(c, s, col):
    x, y, z = s[0]/2, s[1]/2, s[2]/2
    p = [(c[0]-x,c[1]-y,c[2]-z),(c[0]+x,c[1]-y,c[2]-z),(c[0]+x,c[1]+y,c[2]-z),(c[0]-x,c[1]+y,c[2]-z),
         (c[0]-x,c[1]-y,c[2]+z),(c[0]+x,c[1]-y,c[2]+z),(c[0]+x,c[1]+y,c[2]+z),(c[0]-x,c[1]+y,c[2]+z)]
    f = [(p[0],p[1],p[2],p[3]),(p[4],p[5],p[6],p[7]),(p[0],p[1],p[5],p[4]),
         (p[2],p[3],p[7],p[6]),(p[1],p[2],p[6],p[5]),(p[0],p[3],p[7],p[4])]
    return [(list(q), col, False) for q in f]

def quad(a, b, c, d, col, emis=False, bias=0.0):
    return [([a, b, c, d], col, emis, False, bias)]

def tiled_quad(a, b, c, d, col, nx=4, ny=4, emis=False, bias=0.0):
    """Большой квад, разбитый на nx*ny плиток: у художника по глубине сортировка
    по средней глубине грани, поэтому огромные пол/стены перекрывали ближние
    объекты. Мелкие плитки сортируются локально и правильно."""
    def lp(p, q, u): return (p[0]+(q[0]-p[0])*u, p[1]+(q[1]-p[1])*u, p[2]+(q[2]-p[2])*u)
    out = []
    for i in range(nx):
        for j in range(ny):
            u0, u1 = i/float(nx), (i+1)/float(nx)
            v0, v1 = j/float(ny), (j+1)/float(ny)
            p00, p10 = lp(a, b, u0), lp(a, b, u1)
            p01, p11 = lp(d, c, u0), lp(d, c, u1)
            out.append(([lp(p00, p01, v0), lp(p10, p11, v0), lp(p10, p11, v1), lp(p00, p01, v1)], col, emis, False, bias))
    return out

def scale_pts(pts, c, s):
    return [(c[0]+(p[0]-c[0])*s, c[1]+p[1]*s, c[2]+(p[2]-c[2])*s) for p in pts]

def clamp01(x): return max(0.0, min(1.0, x))
def smooth(a, b, t):
    x = clamp01((t-a)/(b-a)); return x*x*(3-2*x)
def eob(x):  # easeOutBack
    c1 = 1.70158; c3 = c1+1
    return 1 + c3*(x-1)**3 + c1*(x-1)**2
def blink(t): return 0.15 if (t % 3.7) < 0.14 else 1.0

# ---------- кот ----------
def octa(z, yc, r, squash=0.92):
    pts = []
    for k in range(8):
        a = math.radians(22.5 + 45*k)
        pts.append((r*math.cos(a), yc + r*math.sin(a)*squash, z))
    return pts

def dodeca(z, yc, r, squash=0.92):
    pts = []
    for k in range(12):
        a = math.radians(15 + 30*k)
        pts.append((r*math.cos(a), yc + r*math.sin(a)*squash, z))
    return pts

def loft(rings, col, ol=True, caps=True):
    faces = []
    for i in range(len(rings)-1):
        A, Bn = rings[i], rings[i+1]
        for k in range(len(A)):
            k2 = (k+1) % len(A)
            faces.append(([A[k], A[k2], Bn[k2], Bn[k]], col, False, ol))
    if caps:
        faces.append((list(rings[0]), col, False, ol))
        faces.append((list(reversed(rings[-1])), col, False, ol))
    return faces

def puff_ball(px, py, pz, r, col=(240, 240, 236)):
    rings = [octa(pz - r*0.55, py, r*0.62), octa(pz, py, r), octa(pz + r*0.55, py, r*0.62)]
    rings = [[(q[0]+px, q[1], q[2]) for q in ring] for ring in rings]
    return [(q, col, True, False) for q, c, e, ol in loft(rings, col, False, True)]

def disc(cx, cy, cz, r, squash=1.0):
    pts = []
    for k in range(8):
        a = math.radians(22.5 + 45*k)
        pts.append((cx + r*math.cos(a), cy + r*math.sin(a)*squash, cz))
    return pts

def B4(c, s, col):
    return [(q, col, False, False) for q, _c, _e in box(c, s, col)]

AUDIT = False
CAT_BOXES = []

def cat_faces(P):
    """P: x,z,yaw,lift,pitch,walk,head_yaw,head_pitch,sit,rear,tp,tail_t,blink,detach,paper,crouch,grey,ear_tw"""
    faces, lines = [], []
    lift = P.get("lift", 0.0) + (0.015*abs(math.sin(P["walk"]*math.pi*2)) if P.get("walk") else 0.0)
    if P.get("crouch"): lift -= 0.13
    sitv = P.get("sit", 0.0) or 0.0
    liftb = lift + 0.010*math.sin(P.get("breath", P.get("tail_t", 0.0))*2.3)   # дыхание: тело дышит, лапы стоят
    bp = P.get("pitch", 0.0) + 0.10*sitv   # посадка: грудь чуть вверх
    def body(p):
        p = rx(p, bp, (0, 0.30, 0))
        p = ry(p, P.get("yaw", 0.0))
        return (p[0]+P.get("x", 0), p[1]+liftb, p[2]+P.get("z", 0))
    def ground(p):
        p = ry(p, P.get("yaw", 0.0))
        return (p[0]+P.get("x", 0), p[1]+lift, p[2]+P.get("z", 0))
    # тело — округлый лофт из восьмигранных сечений
    BS = [(-0.22, 0.295, 0.068), (-0.12, 0.310, 0.090), (0.04, 0.317, 0.088),
          (0.15, 0.327, 0.074), (0.22, 0.337, 0.056)]
    rings = [dodeca(z, yc, r) for z, yc, r in BS]
    faces += [([body(p) for p in q], c, e, ol) for q, c, e, ol in loft(rings, CLAY, False)]
    pr = [dodeca(z, yc, r*1.06) for z, yc, r in BS]
    for i in (1, 2):
        faces += [([body(p) for p in [pr[i][1], pr[i][2], pr[i+1][2], pr[i+1][1]]], ORANGE, False, False)]
    faces += [([body(p) for p in q], c, e, ol) for q, c, e, ol in B4((0, 0.385, 0.14), (0.10, 0.12, 0.14), CLAY)]
    # ноги: бедро тоньше к низу + подушечка-лапка
    legs = {"FL": (0.070, 0.26, 0.14), "FR": (-0.070, 0.26, 0.14), "HL": (0.070, 0.26, -0.14), "HR": (-0.070, 0.26, -0.14)}
    if P.get("walk"):
        s = math.sin(P["walk"]*math.pi*2)
        sw1 = s if s > 0 else 0.10*s
        sw2 = -s if s < 0 else -0.10*s
        ang = {"FL": -0.45*sw1, "HR": -0.45*sw1, "FR": -0.45*sw2, "HL": -0.45*sw2}
    else:
        ang = {"FL": 0.0, "FR": 0.0, "HL": 0.0, "HR": 0.0}
    if sitv: ang.update({"HL": 1.05*sitv, "HR": 1.05*sitv, "FL": 0.0, "FR": 0.0})
    if P.get("rear"): r = P["rear"]; ang.update({"FL": -1.15*r, "FR": -1.15*r, "HL": 0.5*r, "HR": 0.5*r})
    if P.get("crouch"): ang = {"FL": 0.7, "FR": 0.7, "HL": 0.9, "HR": 0.9}
    if P.get("knead") is not None:
        kn = P["knead"]
        ang["FL"] = -0.10 + 0.20*math.sin(kn*6.0)
        ang["FR"] = -0.10 + 0.20*math.sin(kn*6.0 + 3.14)
    for name, pv in legs.items():
        parts = B4((pv[0], pv[1]-0.075, pv[2]), (0.062, 0.14, 0.066), CLAY)
        parts += B4((pv[0], pv[1]-0.185, pv[2]), (0.048, 0.13, 0.052), CLAY)
        parts += B4((pv[0], pv[1]-0.235, pv[2]+0.02), (0.055, 0.05, 0.08), CLAY)
        for q, col, e, ol in parts:
            qq = [rx(p, ang[name], pv) for p in q]
            if P.get("tp"):
                sgn = 1.0 if name.endswith("L") else -1.0
                qq = [rz(p, sgn*1.5708, pv) for p in qq]
                qq = [(p[0], pv[1], p[2]) for p in qq]
            faces.append(([ground(p) for p in qq], col, e, ol))
    # голова — округлый лофт, чуть крупнее тела (чиби)
    HP = (0, 0.40, 0.20)
    tb0 = P.get("tail_t", 0.0)
    hy = P.get("head_yaw", 0.0) + 0.05*math.sin(tb0*0.8)
    hp = P.get("head_pitch", 0.0) + 0.03*math.sin(tb0*0.6 + 1.3) - 0.08*sitv
    def head(p):
        p = ry(p, hy, HP); p = rx(p, hp, HP)
        return body(p)
    HS = [(0.155, 0.465, 0.070), (0.225, 0.475, 0.096), (0.315, 0.480, 0.090), (0.375, 0.472, 0.062)]
    hr = [dodeca(z, yc, r, 0.95) for z, yc, r in HS]
    faces += [([head(p) for p in q], c, e, ol) for q, c, e, ol in loft(hr, CLAY, False)]
    ph = [dodeca(z, yc, r*1.05, 0.95) for z, yc, r in HS]
    for i in (1, 2):
        faces += [([head(p) for p in [ph[i][1], ph[i][2], ph[i+1][2], ph[i+1][1]]], ORANGE, False, False)]
    faces += [([head(p) for p in q], c, e, ol) for q, c, e, ol in B4((0, 0.442, 0.390), (0.062, 0.048, 0.055), MUZZ)]
    faces += [([head(p) for p in [(-0.012, 0.456, 0.420), (0.012, 0.456, 0.420), (0, 0.442, 0.420)]], PINK, True, False)]
    # ушки-конусы
    tw = P.get("ear_tw", 0.0)
    for sgn, ext in ((1, tw), (-1, 0.0)):
        base = [(sgn*0.052-0.034, 0.545, 0.22), (sgn*0.052+0.034, 0.545, 0.22), (sgn*0.052, 0.545, 0.285)]
        tip = [(sgn*0.052-0.009, 0.620, 0.225), (sgn*0.052+0.009, 0.620, 0.225), (sgn*0.052, 0.620, 0.250)]
        pv = (sgn*0.052, 0.545, 0.20)
        ear = loft([base, tip], ORANGE if (sgn > 0 or P.get("painted")) else CLAY, False)
        faces += [([head(rz(p, sgn*0.16+ext, pv)) for p in q], c, e, ol) for q, c, e, ol in ear]
    # глаза-круги с зрачком и бликом
    bl = P.get("blink", 1.0)
    for sgn in (1, -1):
        ex = sgn*0.046
        faces += [( [head(p) for p in disc(ex, 0.492, 0.378, 0.034, bl)], GREEN, True, False)]
        faces += [( [head(p) for p in disc(ex, 0.492, 0.382, 0.018, bl)], (25, 25, 25), True, False)]
        faces += [( [head(p) for p in disc(ex-0.010, 0.492+0.012*bl, 0.386, 0.0075, bl)], (250, 250, 250), True, False)]
    if P.get("paper"):
        faces += [([head(p) for p in [(-0.09, 0.40, 0.42), (0.09, 0.40, 0.42), (0.11, 0.52, 0.48), (-0.11, 0.52, 0.48)]], WHITE, False, False)]
    # усы
    for sgn in (1, -1):
        for dy, dz in ((0.014, 0.30), (0.0, 0.345), (-0.014, 0.39)):
            lines.append((head((sgn*0.030, 0.442, 0.40)), head((sgn*0.13, 0.442+dy, dz))))
    # хвост-«missing texture», сужающийся и плавный
    tb = (0, 0.36, -0.14)
    if P.get("detach"):
        w = P["tail_t"]
        tb = (0.12+0.03*math.sin(w*5), 0.46+0.04*math.sin(w*3.1), -0.30)
    pos = tb
    w = P["tail_t"]
    for i in range(10):
        eb = -0.35 if P.get("tail_down") else 0.75
        elev = eb + (0.10 + 0.16*(i/9.0))*math.sin(w*2.0 + i*0.42)
        azim = (0.28 + 0.30*(i/9.0))*math.sin(w*2.6 + i*0.31)
        d = (math.sin(azim)*0.038, math.sin(elev)*0.038, -math.cos(azim)*0.038)
        pos = (pos[0]+d[0], pos[1]+d[1], pos[2]+d[2])
        s = 0.054 - 0.028*(i/9.0)
        col = (200, 110, 45) if (P.get("painted") and i % 3 == 1) else CLAY
        faces += [([body(p) for p in q], col, False, False) for q, c2, e in box(pos, (s, s, s*1.5), col)]
    if P.get("noface"):
        faces = [f for f in faces if f[1] not in (MUZZ, PINK, GREEN, (25, 25, 25), (250, 250, 250))]
    if P.get("painted"):
        # нормальные текстуры: белая шерсть + рыжие полоски табби
        for i in (0, 3):
            faces += [([body(p) for p in [pr[i][1], pr[i][2], pr[i+1][2], pr[i+1][1]]], (200, 110, 45), False, False)]
        for i in (1, 2):
            faces += [([head(p) for p in [ph[i][1], ph[i][2], ph[i+1][2], ph[i+1][1]]], (200, 110, 45), False, False)]
        pm = {CLAY: (244, 240, 233)}
        faces = [(q, pm.get(c, c), e, ol) for q, c, e, ol in faces]
    if P.get("grey"):
        gm = {CLAY: (172, 172, 174), ORANGE: (172, 172, 174), MUZZ: (182, 182, 184),
              GREEN: (95, 95, 97), BLACK: (120, 120, 122), PINK: (150, 150, 152), PURP: (150, 150, 152)}
        faces = [(q, gm.get(c, c), e, ol) for q, c, e, ol in faces]
    if P.get("black"):
        bm = {CLAY: (56, 54, 60), ORANGE: (66, 62, 70), MUZZ: (84, 80, 88),
              GREEN: (242, 202, 74), BLACK: (34, 32, 38), PINK: (140, 100, 110),
              PURP: (46, 44, 52), WHITE: (84, 80, 88)}
        faces = [(q, bm.get(c, c), e, ol) for q, c, e, ol in faces]
    sc = P.get("scale", 1.0)
    if sc != 1.0:
        c0 = (P["x"], 0.0, P["z"])
        def _sc(p):
            return (c0[0]+(p[0]-c0[0])*sc, p[1]*sc + lift*(1-sc), c0[2]+(p[2]-c0[2])*sc)
        faces = [([_sc(p) for p in q], c, e, ol) for q, c, e, ol in faces]
        lines = [(_sc(a), _sc(b)) for a, b in lines]
    if AUDIT:
        xs = [p[0] for q, c, e, o in faces for p in q]
        ys = [p[1] for q, c, e, o in faces for p in q]
        zs = [p[2] for q, c, e, o in faces for p in q]
        CAT_BOXES.append((min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)))
    return faces, lines


# ---------- дом человека (эп4 ч3): новая рука, интерьер и экстерьер ----------
CREAM = (228, 216, 192); ROOF = (172, 88, 66); ROOF_D = (140, 68, 52); DOORW = (96, 64, 44)
WINW = (250, 214, 140); LAWN = (92, 98, 78); PATHS = (152, 144, 130); HEDGE = (70, 88, 64)
TRUNK = (96, 74, 54); LEAF = (100, 114, 66); LAMPW = (252, 232, 170); SIL = (44, 40, 44)
BLANK = (214, 168, 84); SOFA = (104, 132, 128); RUG = (152, 98, 90); FLOOR = (170, 134, 98)
FLOOR_D = (152, 118, 86); WALL_IN = (216, 198, 174); CURT = (178, 98, 94); SHADEW = (246, 226, 170)


def hand2_faces(hx, hy, hz, yaw=0.0, s=1.0, curl=0.5, beckon=0.0, t=0.0, side=1, pitch=0.0):
    """Нормальная рука: рукав с манжетой, округлая ладонь, четыре пальца из
    сужающихся сегментов с суставами-сферами, большой палец сбоку."""
    f = []
    b = math.sin(t * 5.2) * beckon

    def T_(p):
        q = (p[0] * side, p[1], p[2])
        q = rx(q, pitch, (0, 0, 0))
        q = rx(q, b, (0, 0, 0))
        q = ry(q, yaw)
        return (q[0] * s + hx, q[1] * s + hy, q[2] * s + hz)

    def put(rings, col):
        return [([T_(p) for p in q], c, e, ol) for q, c, e, ol in loft(rings, col)]

    f += put([octa(-0.40, 0, 0.120), octa(-0.18, 0, 0.108)], SLEEVE)
    f += put([octa(-0.19, 0, 0.112), octa(-0.14, 0, 0.100)], (78, 92, 128))
    f += put([octa(-0.13, 0, 0.082), octa(-0.03, 0.004, 0.098), octa(0.06, 0.006, 0.092), octa(0.12, 0.004, 0.068)], SKIN)
    for i, fx in enumerate((-0.064, -0.021, 0.021, 0.064)):
        ln = (0.15, 0.17, 0.16, 0.13)[i]
        a1 = curl * 0.85 + 0.10 * math.sin(t * 3.0 + i)
        a2 = curl * 1.05
        p1 = (fx, 0.004, 0.10)
        seg1 = [octa(0.0, 0.0, 0.030), octa(ln * 0.55, 0.0, 0.026)]
        seg2 = [octa(ln * 0.55, 0.0, 0.025), octa(ln, 0.0, 0.019)]
        tip = [octa(ln, 0.0, 0.019), octa(ln + 0.03, 0.0, 0.010)]
        r1 = [[rx(pt, a1, p1) for pt in ring] for ring in seg1]
        j2 = rx((fx, 0.004, 0.10 + ln * 0.55), a1, p1)
        r2 = [[rx(pt, a2, j2) for pt in [rx(pt, a1, p1) for pt in ring]] for ring in seg2]
        r3 = [[rx(pt, a2, j2) for pt in [rx(pt, a1, p1) for pt in ring]] for ring in tip]
        f += put(r1, SKIN) + put(r2, SKIN) + put(r3, (232, 198, 168))
    th = [octa(0.0, 0.0, 0.034), octa(0.09, 0.0, 0.026)]
    thr = [[rz(rx(pt, 0.5, (0, 0, 0)), -0.9 * side, (0, 0, 0.06)) for pt in ring] for ring in th]
    thr = [[(pt[0] + 0.085 * side, pt[1] - 0.01, pt[2] + 0.02) for pt in ring] for ring in thr]
    f += put(thr, SKIN)
    return f


def human_house(x, z, yaw=0.0, s=1.0, night=False, glow=1.0, t=0.0, door_open=False, fence=True):
    """Геометричный двухэтажный дом человека: симметрия, белые наличники,
    ставни, крыльцо с колоннами, ступени, забор, кубы-кусты, деревья."""
    def T_(q):
        r = ry(q, yaw)
        return (r[0] * s + x, r[1] * s, r[2] * s + z)
    PL = (236, 226, 206) if not night else (204, 194, 176)
    PL2 = (242, 234, 216) if not night else (212, 202, 184)
    TR = (246, 244, 238) if not night else (216, 214, 206)
    RF = (176, 92, 70) if not night else (140, 72, 56)
    RD = (150, 74, 56) if not night else (118, 60, 46)
    f = _xform(box((0, 0.15, 0), (6.0, 0.30, 4.4), (152, 148, 142)), T_)          # цоколь
    f += _xform(box((0, 1.50, 0), (5.6, 2.40, 4.0), PL), T_)                    # 1 этаж
    f += _xform(box((0, 2.74, 0), (5.8, 0.14, 4.2), TR), T_)                   # тяга
    f += _xform(box((0, 3.62, 0), (5.4, 1.62, 3.8), PL2), T_)                  # 2 этаж
    f += _xform(box((0, 4.46, 0), (5.6, 0.12, 4.0), TR), T_)                   # карниз
    f += _xform([([(-3.1, 4.52, -2.3), (0, 6.0, -2.3), (0, 6.0, 2.3), (-3.1, 4.52, 2.3)], RF, False)], T_)
    f += _xform([([(3.1, 4.52, -2.3), (0, 6.0, -2.3), (0, 6.0, 2.3), (3.1, 4.52, 2.3)], RF, False)], T_)
    f += _xform([([(-2.7, 4.52, -1.92), (2.7, 4.52, -1.92), (0, 5.9, -1.92)], PL2, False)], T_)   # фронтон
    f += _xform([([(-2.7, 4.52, 1.92), (2.7, 4.52, 1.92), (0, 5.9, 1.92)], PL2, False)], T_)
    f += _xform(box((0, 5.2, -1.94), (0.5, 0.5, 0.1), TR), T_)                 # чердачное окошко
    f += _xform([([(0.24, 5.06, -1.98), (-0.24, 5.06, -1.98), (-0.24, 5.34, -1.98), (0.24, 5.34, -1.98)], (250, 214, 140) if night else (150, 190, 220), True)], T_)
    f += _xform(box((0, 6.04, 0), (0.16, 0.12, 4.7), RD), T_)                  # конёк
    f += _xform(box((1.7, 5.3, 0.9), (0.5, 1.3, 0.5), (168, 138, 120)), T_)    # труба
    f += _xform(box((1.7, 5.98, 0.9), (0.62, 0.14, 0.62), (140, 112, 96)), T_)
    for i in range(3):
        yy = 6.2 + (t * 0.5 + i * 0.6) % 1.8
        rr = 0.14 + 0.10 * ((yy - 6.2) / 1.8)
        f += _xform(loft([octa(yy, 0, rr), octa(yy + 0.2, 0, rr * 0.7)], (206, 204, 202)),
                    lambda q: (q[0] + 1.7 + 0.12 * math.sin(yy * 2.0), q[1], q[2] + 0.9))
    g = tuple(int(min(255, 205 + 50 * glow)) if i == 0 else int(min(255, 165 + 45 * glow)) if i == 1 else int(95 + 35 * glow) for i in range(3))

    def win(wx, wy, ww, wh):
        ff = _xform(box((wx, wy, -2.06), (ww + 0.2, wh + 0.2, 0.10), TR), T_)
        ff += _xform([([(wx - ww / 2, wy - wh / 2, -2.12), (wx + ww / 2, wy - wh / 2, -2.12),
                       (wx + ww / 2, wy + wh / 2, -2.12), (wx - ww / 2, wy + wh / 2, -2.12)], g, True)], T_)
        ff += _xform(box((wx, wy, -2.15), (0.07, wh, 0.05), TR), T_)
        ff += _xform(box((wx, wy, -2.15), (ww, 0.07, 0.05), TR), T_)
        ff += _xform(box((wx, wy - wh / 2 - 0.09, -2.10), (ww + 0.36, 0.12, 0.18), TR), T_)
        for sgn in (-1, 1):
            ff += _xform(box((wx + sgn * (ww / 2 + 0.17), wy, -2.02), (0.24, wh, 0.07),
                             (64, 98, 78) if not night else (48, 74, 60)), T_)
        return ff

    f += win(-1.7, 1.62, 1.0, 1.2)
    f += win(1.7, 1.62, 1.0, 1.2)
    f += win(-1.6, 3.66, 0.8, 0.95)
    f += win(0.0, 3.66, 0.8, 0.95)
    f += win(1.6, 3.66, 0.8, 0.95)
    f += _xform(box((0, 1.35, -2.02), (1.5, 2.7, 0.10), TR), T_)              # портал двери
    f += _xform(box((0, 1.30, -1.97), (1.1, 2.3, 0.12), (36, 30, 26)), T_)
    for sgn2 in (-1, 1):                                                    # наличники
        f += _xform(box((sgn2 * 0.66, 1.30, -2.11), (0.14, 2.5, 0.08), TR), T_)
    f += _xform([([(-0.55, 2.47, -2.14), (0.55, 2.47, -2.14), (0.55, 2.60, -2.14), (-0.55, 2.60, -2.14)], g, True)], T_)
    for mx in (-0.28, 0.0, 0.28):                                           # расстекловка транца
        f += _xform(box((mx, 2.535, -2.15), (0.03, 0.13, 0.02), TR), T_)
    f += _xform(box((0, 2.62, -2.12), (1.62, 0.14, 0.12), TR), T_)           # сандрик
    f += _xform(box((0, 2.74, -2.12), (1.74, 0.16, 0.14), TR), T_)
    f += _xform(box((0, 0.09, -2.28), (1.34, 0.12, 0.34), (150, 148, 142)), T_)  # порог
    f += _xform(quad((-0.7, 0.014, -2.42), (0.7, 0.014, -2.42), (0.7, 0.014, -2.86), (-0.7, 0.014, -2.86), (150, 70, 60)), T_)
    f += _xform(quad((-0.55, 0.016, -2.50), (0.55, 0.016, -2.50), (0.55, 0.016, -2.78), (-0.55, 0.016, -2.78), (170, 90, 78)), T_)
    f += _xform([([(-0.50, 0.20, -2.025), (0.50, 0.20, -2.025), (0.50, 2.40, -2.025), (-0.50, 2.40, -2.025)], (216, 168, 96), True)], T_)
    D = list(box((0, 1.30, -2.08), (1.1, 2.3, 0.12), (172, 124, 68)))          # полотно
    for cx, cy, w, h in ((-0.27, 1.88, 0.40, 0.62), (0.27, 1.88, 0.40, 0.62),
                         (-0.27, 0.85, 0.40, 0.72), (0.27, 0.85, 0.40, 0.72)):
        D += quad((cx - w / 2, cy - h / 2, -2.146), (cx + w / 2, cy - h / 2, -2.146),
                  (cx + w / 2, cy + h / 2, -2.146), (cx - w / 2, cy + h / 2, -2.146), (146, 100, 52))
        D += list(box((cx, cy + h / 2 + 0.03, -2.16), (w + 0.10, 0.06, 0.04), (206, 160, 98)))
        D += list(box((cx, cy - h / 2 - 0.03, -2.16), (w + 0.10, 0.06, 0.04), (206, 160, 98)))
        D += list(box((cx - w / 2 - 0.03, cy, -2.16), (0.06, h + 0.12, 0.04), (206, 160, 98)))
        D += list(box((cx + w / 2 + 0.03, cy, -2.16), (0.06, h + 0.12, 0.04), (206, 160, 98)))
        D += quad((cx - w / 2 + 0.03, cy + h / 2 - 0.06, -2.150), (cx + w / 2 - 0.03, cy + h / 2 - 0.06, -2.150),
                  (cx + w / 2 - 0.03, cy + h / 2 - 0.03, -2.150), (cx - w / 2 + 0.03, cy + h / 2 - 0.03, -2.150), (120, 82, 44))
        D += quad((cx - w / 2 + 0.03, cy - h / 2 + 0.03, -2.150), (cx - w / 2 + 0.06, cy - h / 2 + 0.03, -2.150),
                  (cx - w / 2 + 0.06, cy + h / 2 - 0.03, -2.150), (cx - w / 2 + 0.03, cy + h / 2 - 0.03, -2.150), (120, 82, 44))
        D += quad((cx - w / 2 + 0.03, cy - h / 2 + 0.03, -2.150), (cx + w / 2 - 0.03, cy - h / 2 + 0.03, -2.150),
                  (cx + w / 2 - 0.03, cy - h / 2 + 0.06, -2.150), (cx - w / 2 + 0.03, cy - h / 2 + 0.06, -2.150), (222, 178, 116))
        D += quad((cx + w / 2 - 0.06, cy - h / 2 + 0.03, -2.150), (cx + w / 2 - 0.03, cy - h / 2 + 0.03, -2.150),
                  (cx + w / 2 - 0.03, cy + h / 2 - 0.03, -2.150), (cx + w / 2 - 0.06, cy + h / 2 - 0.03, -2.150), (222, 178, 116))
    for bx2, by2, bw2, bh2 in ((0, 2.42, 1.02, 0.07), (0, 0.20, 1.02, 0.07), (-0.51, 1.30, 0.07, 2.3), (0.51, 1.30, 0.07, 2.3)):
        D += list(box((bx2, by2, -2.155), (bw2, bh2, 0.03), TR))                # белый кант полотна
    for wa in range(8):                                                        # венок
        wx, wy = 0.16 * math.cos(wa * math.pi / 4), 1.37 + 0.16 * math.sin(wa * math.pi / 4)
        D += list(box((wx, wy, -2.17), (0.085, 0.085, 0.045), (74, 128, 64)))
    D += list(box((0, 1.225, -2.18), (0.13, 0.10, 0.04), (196, 62, 52)))        # бант
    D += list(box((0.42, 1.30, -2.155), (0.06, 0.30, 0.03), (200, 170, 80)))  # планка ручки
    D += list(box((0.33, 1.32, -2.17), (0.16, 0.05, 0.05), (226, 190, 90)))   # рукоятка
    D += list(box((0.42, 1.16, -2.16), (0.035, 0.06, 0.02), (90, 74, 40)))    # замочная скважина
    for hy2 in (0.55, 2.05):
        D += list(box((0.50, hy2, -2.155), (0.12, 0.10, 0.03), (170, 140, 60)))  # петли
    if not door_open:
        f += _xform(D, T_)
    else:
        hx, hz, a = 0.55, -2.08, -1.35
        def _rot(pt):
            dx, dz = pt[0] - hx, pt[2] - hz
            return (hx + dx * math.cos(a) + dz * math.sin(a), pt[1], hz - dx * math.sin(a) + dz * math.cos(a))
        f += _xform([([_rot(q) for q in it[0]], it[1], it[2]) for it in D], T_)
    for sgn in (-1, 1):                                                       # колонны крыльца
        f += _xform(box((sgn * 0.95, 1.30, -2.62), (0.18, 2.6, 0.18), TR), T_)
        f += _xform(box((sgn * 0.95, 2.66, -2.62), (0.30, 0.14, 0.30), TR), T_)
        f += _xform(box((sgn * 0.95, 2.22, -2.74), (0.16, 0.26, 0.16), (44, 44, 48)), T_)
        f += _xform([([(sgn * 0.95 - 0.06, 2.16, -2.83), (sgn * 0.95 + 0.06, 2.16, -2.83),
                       (sgn * 0.95 + 0.06, 2.28, -2.83), (sgn * 0.95 - 0.06, 2.28, -2.83)], (252, 232, 170), True)], T_)
    f += _xform([([(-1.35, 2.92, -2.0), (1.35, 2.92, -2.0), (1.35, 2.66, -2.95), (-1.35, 2.66, -2.95)], RD, False)], T_)
    f += _xform(box((0, 2.62, -2.95), (2.7, 0.14, 0.10), TR), T_)             # фасция крыльца
    f += _xform(box((0, 0.24, -2.30), (2.0, 0.48, 0.45), (170, 166, 158)), T_)  # ступени
    f += _xform(box((0, 0.16, -2.70), (2.4, 0.32, 0.45), (162, 158, 150)), T_)
    f += _xform(box((0, 0.08, -3.10), (2.8, 0.16, 0.45), (154, 150, 142)), T_)
    if fence:
        for fx in (-5.4, -4.5, -3.6, -2.7, 2.7, 3.6, 4.5, 5.4):               # забор
            f += _xform(box((fx, 0.55, -4.4), (0.12, 1.1, 0.12), (238, 236, 228)), T_)
        for cx, ln in ((-4.05, 2.7), (4.05, 2.7)):
            f += _xform(box((cx, 0.78, -4.4), (ln, 0.09, 0.07), (238, 236, 228)), T_)
            f += _xform(box((cx, 0.36, -4.4), (ln, 0.09, 0.07), (238, 236, 228)), T_)
    for sgn in (-1, 1):                                                       # кусты ярусами
        f += _xform(loft([octa(0.22, 0, 0.55), octa(0.58, 0, 0.72), octa(0.94, 0, 0.46)],
                         (64, 96, 60) if not night else (44, 66, 44)),
                    lambda q: (q[0] + sgn * 4.4, q[1], q[2] - 1.2))
        f += _xform(loft([octa(0.75, 0, 0.34), octa(1.02, 0, 0.22)],
                         (82, 116, 72) if not night else (56, 80, 52)),
                    lambda q: (q[0] + sgn * 4.4, q[1], q[2] - 1.2))
    for sgn in (-1, 1):                                                       # деревья ярусами
        f += _xform(box((sgn * 5.9, 0.9, 1.8), (0.26, 1.8, 0.26), (104, 80, 58)), T_)
        f += _xform(loft([octa(1.5, 0, 0.95), octa(2.2, 0, 1.30), octa(2.9, 0, 0.95), octa(3.5, 0, 0.5)],
                         (74, 102, 56) if not night else (48, 66, 40)),
                    lambda q: (q[0] + sgn * 5.9, q[1], q[2] + 1.8))
        f += _xform(loft([octa(2.3, 0, 0.85), octa(2.9, 0, 0.62), octa(3.4, 0, 0.34)],
                         (92, 124, 68) if not night else (60, 82, 50)),
                    lambda q: (q[0] + sgn * 5.9, q[1], q[2] + 1.8))
    for i in range(5):                                                        # дорожка
        f += _xform(box((0, 0.03, -3.5 - i * 0.75), (1.5, 0.06, 0.6), (168, 160, 146) if not night else (120, 116, 108)), T_)
    return f


# ---------- камера/рендер ----------
def make_cam(pos, target):
    d = sub(target, pos)
    yaw = math.atan2(d[0], d[2])
    pitch = math.atan2(d[1], math.hypot(d[0], d[2]))
    return pos, yaw, pitch

def cam_space(p, cam):
    pos, yaw, pitch = cam
    v = sub(p, pos)
    c, s = math.cos(yaw), math.sin(yaw)
    x1 = v[0]*c - v[2]*s; z1 = v[0]*s + v[2]*c; y1 = v[1]
    c2, s2 = math.cos(pitch), math.sin(pitch)
    y2 = y1*c2 - z1*s2; z2 = y1*s2 + z1*c2
    return (x1, y2, z2)

def project_cs(c):
    return (W / 2 + F * c[0] / c[2], H / 2 - F * c[1] / c[2], c[2])

def project(p, cam):
    pos, yaw, pitch = cam
    v = sub(p, pos)
    c, s = math.cos(yaw), math.sin(yaw)
    x1 = v[0]*c - v[2]*s; z1 = v[0]*s + v[2]*c; y1 = v[1]
    c2, s2 = math.cos(pitch), math.sin(pitch)
    y2 = y1*c2 - z1*s2; z2 = y1*s2 + z1*c2
    if z2 < 0.15: return None
    return (W/2 + F*x1/z2, H/2 - F*y2/z2, z2)

def shade(face):
    pts, col, emis = face
    if emis: return col
    a, b, c = pts[0], pts[1], pts[2]
    n = cross(sub(b, a), sub(c, a))
    ln = math.sqrt(dot(n, n)) or 1.0
    k = abs(dot(n, LIGHT)) / ln
    f = 0.42 + 0.58*k
    return tuple(min(255, int(ch*f)) for ch in col)

SKY = {}
def sky_img(key, top, bot):
    if key in SKY: return SKY[key]
    im = Image.new("RGB", (1, H))
    px = im.load()
    for y in range(H):
        t = y/H
        px[0, y] = tuple(int(top[i]+(bot[i]-top[i])*t) for i in range(3))
    im = im.resize((W, H))
    SKY[key] = im
    return im

def draw_grid(dr, cam, n=7, step=1.0, zmax=16):
    for i in range(-n, n+1):
        a, b = project((i*step, 0, 0), cam), project((i*step, 0, zmax), cam)
        if a and b: dr.line([a[0], a[1], b[0], b[1]], fill=(105, 105, 107), width=2)
    for z in range(0, zmax+1, 2):
        a, b = project((-n*step, 0, z), cam), project((n*step, 0, z), cam)
        if a and b: dr.line([a[0], a[1], b[0], b[1]], fill=(105, 105, 107), width=2)

def draw_shadow(dr, cam, x, z, r=0.35, col=(95, 95, 97)):
    """Контактная тень: полигон по плоскости пола (корректный перспективный скос)
    с мягким двухслойным краем вместо экранного эллипса."""
    outer, inner = [], []
    for k in range(16):
        a = math.radians(360.0*k/16.0)
        ca, sa = math.cos(a), math.sin(a)
        po = project((x + r*ca, 0.010, z + r*0.78*sa), cam)
        pi = project((x + r*0.66*ca, 0.010, z + r*0.52*sa), cam)
        if not po or not pi:
            return
        outer.append((po[0], po[1])); inner.append((pi[0], pi[1]))
    dr.polygon(outer, fill=tuple(min(255, c+22) for c in col))
    dr.polygon(inner, fill=col)

# ---------- пролог: голуби, рука, лавка, сердечки, краска ----------
PGREY = (152, 158, 170); PGREY_D = (110, 116, 130); PBEAK = (228, 178, 92)
SKIN = (226, 190, 160); SLEEVE = (96, 110, 148); PAINT = (240, 242, 246)
WET = (58, 64, 78)

def _xform(items, fn):
    return [tuple([[fn(p) for p in it[0]]] + list(it[1:])) for it in items]

def pigeon_faces(x, z, yaw, t, fly=0.0, peck=0.0, scale=1.0, y=None):
    """Низкополигональный голубь: тело, голова, клюв, хвост, лапки, машущие крылья."""
    s = scale
    y0 = (0.14*s if y is None else y) + fly*1.45
    def T_(p):
        q = ry(p, yaw)
        return (q[0]+x, q[1]+y0, q[2]+z)
    hp = 0.10*peck
    f = _xform(B4((0, 0, 0), (0.16*s, 0.13*s, 0.24*s), PGREY), T_)
    f += _xform(B4((0, 0.075*s, 0.150*s - hp*0.09*s), (0.085*s, 0.085*s, 0.085*s), PGREY), T_)
    f += _xform(B4((0, 0.062*s - hp*0.02*s, 0.205*s - hp*0.15*s), (0.035*s, 0.032*s, 0.062*s), PBEAK), T_)
    f += _xform(B4((0, 0.020*s, -0.16*s), (0.07*s, 0.022*s, 0.13*s), PGREY_D), T_)
    for sgn in (1, -1):
        f += _xform(B4((sgn*0.040*s, -0.075*s, 0.0), (0.018*s, 0.08*s, 0.018*s), (196, 126, 112)), T_)
        piv = (sgn*0.055*s, 0.03*s, -0.02*s)
        if fly > 0.02:
            wa = 0.95*math.sin(t*21.0 + sgn*0.2)
            wbox = B4((sgn*0.140*s, 0.030*s, -0.02*s), (0.20*s, 0.022*s, 0.22*s), PGREY_D)
        else:
            wa = 0.06*math.sin(t*1.7 + sgn)
            wbox = B4((sgn*0.082*s, 0.020*s, -0.03*s), (0.035*s, 0.09*s, 0.17*s), PGREY_D)
        wing = [([rz(p, sgn*wa, piv) for p in q], c, e, ol) for q, c, e, ol in wbox]
        f += _xform(wing, T_)
    return f

def hand_faces(hx, hy, hz, s=1.0, ang=0.0, side=1, can=False, bowl=False):
    """Рука из-за кадра: рукав, кулак, большой палец + баллончик или миска."""
    def T_(p):
        q = (hx + side*(p[0]-hx), p[1], p[2])
        return rz(q, side*ang, (hx, hy, hz))
    f = _xform(B4((hx + side*0.55*s, hy - 0.02*s, hz), (1.20*s, 0.16*s, 0.16*s), SLEEVE), T_)
    f += _xform(B4((hx + side*0.05*s, hy, hz), (0.21*s, 0.19*s, 0.18*s), SKIN), T_)
    f += _xform(B4((hx + side*0.01*s, hy + 0.075*s, hz + 0.055*s), (0.10*s, 0.075*s, 0.06*s), SKIN), T_)
    if can:
        f += _xform(B4((hx - side*0.03*s, hy + 0.03*s, hz), (0.115*s, 0.30*s, 0.115*s), (70, 96, 150)), T_)
        f += _xform(B4((hx - side*0.03*s, hy + 0.20*s, hz), (0.075*s, 0.05*s, 0.075*s), (212, 214, 218)), T_)
        f += _xform(B4((hx - side*0.03*s, hy - 0.05*s, hz), (0.10*s, 0.09*s, 0.10*s), PAINT), T_)
    if bowl:
        f += _xform(box((hx - side*0.02*s, hy - 0.16*s, hz), (0.30*s, 0.13*s, 0.30*s), RED), T_)
        f += _xform(box((hx - side*0.02*s, hy - 0.095*s, hz), (0.22*s, 0.05*s, 0.22*s), KIB), T_)
    return f

def bench_faces(x, z, yaw=0.0, s=1.0):
    def T_(p):
        q = ry(p, yaw)
        return (q[0]+x, q[1], q[2]+z)
    f = _xform(box((0, 0.54*s, 0), (1.75*s, 0.07*s, 0.54*s), BROWN), T_)
    f += _xform(box((0, 0.82*s, -0.25*s), (1.75*s, 0.44*s, 0.06*s), BROWN), T_)
    for sx in (-0.74, 0.74):
        f += _xform(box((sx*s, 0.26*s, 0.17*s), (0.08*s, 0.52*s, 0.08*s), (72, 74, 80)), T_)
        f += _xform(box((sx*s, 0.26*s, -0.17*s), (0.08*s, 0.52*s, 0.08*s), (72, 74, 80)), T_)
    return f

def spray_puff(nx, ny, nz, d, t, t0, n=26, spread=0.30, col=PAINT):
    """Струя краски из баллончика: разлетающиеся квадратики."""
    f = []
    if t < t0: return f
    for i in range(n):
        u = ((t - t0)*1.55 + i*0.137) % 1.0
        sp = 0.45 + 1.05*(i % 7)/7.0
        px = nx + d[0]*u*sp + spread*math.sin(i*2.3 + t*3.0)*u
        py = ny + d[1]*u*sp + spread*math.cos(i*1.7 + t*2.6)*u - 0.16*u*u
        pz = nz + d[2]*u*sp + spread*math.sin(i*3.1)*u
        sz = (0.030 + 0.085*u)*(1.0 - 0.35*u)
        f += box((px, py, pz), (sz, sz, sz*0.6), col if i % 3 else ORANGE)
    return f

def paint_cloud(t, on, k=14):
    """Облако краски, которое прячет кота в момент превращения."""
    f = []
    if on <= 0.02: return f
    for i in range(k):
        a2 = i*0.45 + t*0.7
        rr = (0.28 + 0.40*((i*37 % 10)/10.0))*on
        yy = 0.16 + 0.52*((i*53 % 10)/10.0)
        sz = (0.20 + 0.18*math.sin(i*2.1))*on
        f += box((rr*math.cos(a2), yy, rr*math.sin(a2)), (sz, sz, sz*0.7),
                 PAINT if i % 3 else (250, 214, 170))
    return f

def heart_faces(cx, cy, cz, s):
    f = box((cx - 0.15*s, cy + 0.10*s, cz), (0.22*s, 0.22*s, 0.07*s), PINK)
    f += box((cx + 0.15*s, cy + 0.10*s, cz), (0.22*s, 0.22*s, 0.07*s), PINK)
    f += box((cx, cy - 0.11*s, cz), (0.30*s, 0.24*s, 0.07*s), PINK)
    return f

def car_faces(x, z, yaw=0.0, s=1.0, col=(72, 92, 122), y=0.0, shake=0.0):
    def T_(q):
        r = ry(q, yaw)
        j = shake*math.sin(r[0]*31.0 + r[2]*17.0)
        return (r[0]+x, r[1]+y+j, r[2]+z)
    f = _xform(box((0, 0.52*s, 0), (2.1*s, 0.40*s, 1.0*s), col), T_)
    f += _xform(box((0, 0.70*s, 0), (2.14*s, 0.06*s, 1.02*s), (64, 82, 110)), T_)          # молдинг
    f += _xform(box((-0.25*s, 0.92*s, 0), (1.05*s, 0.38*s, 0.90*s), (58, 74, 100)), T_)
    f += _xform(box((-0.25*s, 1.12*s, 0), (1.0*s, 0.04*s, 0.86*s), (52, 66, 90)), T_)       # крыша
    for wz in (-0.46, 0.46):                                                               # стёкла боков
        f += _xform([([(-0.68*s, 0.80*s, wz*s), (0.16*s, 0.80*s, wz*s), (0.10*s, 1.06*s, wz*s), (-0.60*s, 1.06*s, wz*s)], (168, 196, 214), False)], T_)
    f += _xform([([(0.24*s, 0.80*s, -0.44*s), (0.24*s, 0.80*s, 0.44*s), (0.30*s, 1.06*s, 0.40*s), (0.30*s, 1.06*s, -0.40*s)], (178, 204, 220), False)], T_)  # лобовое
    f += _xform([([(-0.74*s, 0.80*s, -0.44*s), (-0.74*s, 0.80*s, 0.44*s), (-0.80*s, 1.06*s, 0.40*s), (-0.80*s, 1.06*s, -0.40*s)], (178, 204, 220), False)], T_)  # заднее
    f += _xform(box((0.10*s, 0.62*s, -0.50*s), (0.02*s, 0.26*s, 0.02*s), (40, 52, 70)), T_)  # шов двери
    f += _xform(box((0.28*s, 0.66*s, -0.51*s), (0.10*s, 0.03*s, 0.02*s), (200, 204, 210)), T_)  # ручка
    f += _xform(box((1.08*s, 0.50*s, 0), (0.10*s, 0.16*s, 1.02*s), (190, 194, 200)), T_)    # бампер пер.
    f += _xform(box((-1.08*s, 0.50*s, 0), (0.10*s, 0.16*s, 1.02*s), (190, 194, 200)), T_)   # бампер зад.
    f += _xform(box((1.06*s, 0.62*s, 0), (0.05*s, 0.10*s, 0.72*s), (244, 236, 190)), T_)    # фары
    f += _xform(box((-1.06*s, 0.62*s, 0), (0.05*s, 0.10*s, 0.72*s), (190, 60, 55)), T_)     # фонари
    f += _xform(box((0.30*s, 1.02*s, -0.52*s), (0.10*s, 0.06*s, 0.10*s), (58, 74, 100)), T_)  # зеркало
    for wx in (-0.72, 0.72):
        for wz in (-0.54, 0.54):
            f += _xform(box((wx*s, 0.26*s, wz*s), (0.36*s, 0.36*s, 0.14*s), (28, 28, 30)), T_)
            f += _xform(box((wx*s, 0.26*s, wz*s + (0.08*s if wz > 0 else -0.08*s)), (0.16*s, 0.16*s, 0.04*s), (176, 178, 182)), T_)  # hub
    return f

def cat_house(x, z, yaw=0.0, s=1.0, glow=1.0, night=False, snow_roof=0.0):
    def T_(q):
        r = ry(q, yaw)
        return (r[0]+x, r[1], r[2]+z)
    col = (150, 96, 56) if not night else (118, 78, 50)
    f = _xform(box((0, 0.02*s, 0), (0.84*s, 0.04*s, 0.84*s), (90, 66, 44)), T_)
    f += _xform(box((-0.36*s, 0.30*s, 0), (0.12*s, 0.56*s, 0.80*s), col), T_)
    f += _xform(box((0.36*s, 0.30*s, 0), (0.12*s, 0.56*s, 0.80*s), col), T_)
    f += _xform(box((0, 0.30*s, 0.36*s), (0.60*s, 0.56*s, 0.12*s), col), T_)
    f += _xform(box((-0.27*s, 0.30*s, -0.36*s), (0.14*s, 0.56*s, 0.12*s), col), T_)
    f += _xform(box((0.27*s, 0.30*s, -0.36*s), (0.14*s, 0.56*s, 0.12*s), col), T_)
    f += _xform(box((0, 0.52*s, -0.36*s), (0.40*s, 0.12*s, 0.12*s), col), T_)
    f += _xform(box((0, 0.30*s, 0.06*s), (0.58*s, 0.50*s, 0.54*s), (34, 30, 28)), T_)
    f += _xform([([(-0.52*s, 0.56*s, -0.52*s), (0, 0.94*s, -0.52*s), (0, 0.94*s, 0.52*s), (-0.52*s, 0.56*s, 0.52*s)], (122, 62, 48), False)], T_)
    f += _xform([([(0.52*s, 0.56*s, -0.52*s), (0, 0.94*s, -0.52*s), (0, 0.94*s, 0.52*s), (0.52*s, 0.56*s, 0.52*s)], (122, 62, 48), False)], T_)
    f += _xform(box((0, 0.95*s, 0), (0.10*s, 0.06*s, 1.06*s), (96, 48, 38)), T_)          # конёк
    # фронтоны: треугольные торцы между половинами крыши (иначе сквозит)
    for zz in (-0.36, 0.36):
        f += _xform([([(-0.52*s, 0.56*s, zz*s), (0.52*s, 0.56*s, zz*s), (0, 0.94*s, zz*s)], col, False)], T_)
    for i in (-1, 0, 1):                                                                  # доски стен
        f += _xform(box((i*0.14*s, 0.30*s, -0.425*s), (0.02*s, 0.54*s, 0.02*s), (120, 76, 44)), T_)
        f += _xform(box((i*0.14*s, 0.30*s, 0.425*s), (0.02*s, 0.54*s, 0.02*s), (120, 76, 44)), T_)
    f += _xform(box((-0.425*s, 0.30*s, 0), (0.02*s, 0.54*s, 0.5*s), (120, 76, 44)), T_)
    f += _xform(box((0.425*s, 0.30*s, 0), (0.02*s, 0.54*s, 0.5*s), (120, 76, 44)), T_)
    f += _xform([([(-0.21*s, 0.04*s, -0.44*s), (0.21*s, 0.04*s, -0.44*s), (0.21*s, 0.48*s, -0.44*s), (-0.21*s, 0.48*s, -0.44*s)], (176, 128, 84), False)], T_)  # наличник
    f += _xform([([(-0.13*s, 0.08*s, -0.445*s), (0.13*s, 0.08*s, -0.445*s), (0.13*s, 0.44*s, -0.445*s), (-0.13*s, 0.44*s, -0.445*s)], (26, 22, 20), False)], T_)   # проём
    f += _xform([([(0.30*s, 0.34*s, -0.43*s), (0.40*s, 0.34*s, -0.43*s), (0.40*s, 0.44*s, -0.43*s), (0.30*s, 0.44*s, -0.43*s)], (250, 200, 120), True)], T_)      # окошко-сердечко
    if snow_roof > 0.02:
        sn = snow_roof
        ex, ey = (0.02 + 0.48*sn)*s, (0.99 - 0.37*sn)*s
        f += _xform([([(-0.02*s, 0.99*s, -0.50*s), (-0.02*s, 0.99*s, 0.50*s), (-ex, ey, 0.50*s), (-ex, ey, -0.50*s)], (242, 246, 252), False)], T_)
        f += _xform([([(0.02*s, 0.99*s, -0.50*s), (0.02*s, 0.99*s, 0.50*s), (ex, ey, 0.50*s), (ex, ey, -0.50*s)], (236, 240, 248), False)], T_)
        f += _xform(box((0, 0.995*s, 0), (0.055*s, 0.03*s, 1.02*s), (246, 249, 254)), T_)  # снежная шапка конька
    gcol = tuple(int(200 + 50*glow) if i == 0 else int(150 + 45*glow) if i == 1 else int(80 + 30*glow) for i in range(3))
    f += _xform([([(-0.17*s, 0.06*s, -0.435*s), (0.17*s, 0.06*s, -0.435*s), (0.17*s, 0.46*s, -0.435*s), (-0.17*s, 0.46*s, -0.435*s)], gcol, True)], T_)
    return f


CARD = (202, 158, 100)
CARD_L = (186, 142, 90)
CARD_R = (172, 128, 80)
CARD_D = (150, 110, 70)
CARD_I = (116, 84, 54)

def room_faces(night=False, lamp=0.0, door_ang=0.0):
    """Комната человека: пол, стены, окно со снегом, коврик, растение, миска, лампа."""
    f = []
    wall = (206, 188, 168) if not night else (132, 116, 112)
    wall_d = (188, 170, 150) if not night else (104, 92, 90)
    f += tiled_quad((-2.6, 0, -1.2), (2.6, 0, -1.2), (2.6, 0, 3.8), (-2.6, 0, 3.8), (128, 100, 74), 8, 10)
    for i2 in range(-2, 3):
        f += tiled_quad((i2*0.9-0.02, 0.004, -1.2), (i2*0.9+0.02, 0.004, -1.2),
                        (i2*0.9+0.02, 0.004, 3.8), (i2*0.9-0.02, 0.004, 3.8), (106, 80, 58), 1, 10, False, 0.08)
    for zz in (0.4, 1.3, 2.2, 3.1):
        f += tiled_quad((-2.6, 0.004, zz-0.02), (2.6, 0.004, zz-0.02), (2.6, 0.004, zz+0.02), (-2.6, 0.004, zz+0.02), (106, 80, 58), 8, 1, False, 0.08)
    f += tiled_quad((-2.6, 0.008, 3.70), (2.6, 0.008, 3.70), (2.6, 0.008, 3.80), (-2.6, 0.008, 3.80), (88, 66, 48), 8, 1, False, 0.06)
    f += quad((-2.60, 0.0, 1.70), (-2.60, 0.0, 2.70), (-2.60, 1.90, 2.70), (-2.60, 1.90, 1.70),
              (16, 14, 22) if night else (58, 46, 38), False, 0.28)
    da = door_ang
    def dp(dz, y):
        return (-2.58 + math.sin(da)*dz, y, 1.70 + math.cos(da)*dz)
    f += [([dp(0.0, 0.0), dp(1.0, 0.0), dp(1.0, 1.90), dp(0.0, 1.90)], (104, 76, 52), False, False, 0.30)]
    hx, hz = -2.58 + math.sin(da)*0.86 + 0.02*math.cos(da), 1.70 + math.cos(da)*0.86 - 0.02*math.sin(da)
    f += quad((hx, 0.92, hz), (hx, 0.92, hz+0.08), (hx, 1.00, hz+0.08), (hx, 1.00, hz), (214, 186, 120), False, 0.34)
    f += quad((-2.57, 0.0, 1.66), (-2.57, 0.0, 1.74), (-2.57, 1.94, 1.74), (-2.57, 1.94, 1.66), (86, 62, 42), False, 0.32)
    f += quad((-2.57, 1.90, 1.66), (-2.57, 1.90, 2.74), (-2.57, 1.94, 2.74), (-2.57, 1.94, 1.66), (86, 62, 42), False, 0.32)
    f += tiled_quad((-2.6, 0, 3.8), (2.6, 0, 3.8), (2.6, 2.7, 3.8), (-2.6, 2.7, 3.8), wall, 8, 4)
    for sx in (-1, 1):
        f += tiled_quad((sx*2.6, 0, 1.6), (sx*2.6, 0, 3.8), (sx*2.6, 2.7, 3.8), (sx*2.6, 2.7, 1.6), wall_d, 4, 4)
        f += tiled_quad((sx*2.6, 0, -0.6), (sx*2.6, 0, 1.6), (sx*2.6, 2.7, 1.6), (sx*2.6, 2.7, -0.6), wall_d, 4, 4)
    f += tiled_quad((-2.6, 2.7, -1.2), (2.6, 2.7, -1.2), (2.6, 2.7, 3.8), (-2.6, 2.7, 3.8), (176, 156, 138), 4, 4)
    f += quad((-2.6, 0.0, 3.78), (2.6, 0.0, 3.78), (2.6, 0.30, 3.78), (-2.6, 0.30, 3.78), (226, 214, 196))
    wz = 3.76
    f += tiled_quad((-1.10, 1.00, wz), (1.10, 1.00, wz), (1.10, 2.20, wz), (-1.10, 2.20, wz), (86, 60, 48), 4, 2, False, 0.35)
    f += tiled_quad((-0.98, 1.12, wz-0.010), (0.98, 1.12, wz-0.010), (0.98, 2.08, wz-0.010), (-0.98, 2.08, wz-0.010),
                    (188, 210, 226) if not night else (66, 70, 104), 4, 2, False, 0.42)
    f += tiled_quad((-0.98, 1.12, wz-0.020), (0.98, 1.12, wz-0.020), (0.98, 1.40, wz-0.020), (-0.98, 1.40, wz-0.020), (240, 244, 250), 4, 1, False, 0.47)
    for dx in (-0.7, -0.15, 0.45, 0.8):
        f += quad((dx, 1.62, wz-0.020), (dx+0.06, 1.62, wz-0.020), (dx+0.06, 1.68, wz-0.020), (dx, 1.68, wz-0.020), (246, 248, 252), False, 0.45)
    f += quad((-0.025, 1.12, wz-0.015), (0.025, 1.12, wz-0.015), (0.025, 2.08, wz-0.015), (-0.025, 2.08, wz-0.015), (86, 60, 48), False, 0.45)
    f += tiled_quad((-1.16, 2.20, wz-0.03), (1.16, 2.20, wz-0.03), (1.16, 2.28, wz-0.03), (-1.16, 2.28, wz-0.03), (120, 90, 62), 4, 1, False, 0.49)
    f += tiled_quad((-1.30, 0.010, 0.7), (1.30, 0.010, 0.7), (1.45, 0.010, 2.9), (-1.45, 0.010, 2.9), (158, 84, 80), 6, 6, False, 0.10)
    f += tiled_quad((-1.10, 0.014, 0.92), (1.10, 0.014, 0.92), (1.22, 0.014, 2.68), (-1.22, 0.014, 2.68), (182, 116, 108), 6, 6, False, 0.14)
    f += tiled_quad((-1.75, 0.006, 2.86), (-0.75, 0.006, 2.86), (-0.75, 0.006, 3.58), (-1.75, 0.006, 3.58), (84, 62, 44), 2, 2, False, 0.16)
    for lx, lz in ((-1.63, 2.96), (-0.87, 2.96), (-1.63, 3.44), (-0.87, 3.44)):
        f += box((lx, 0.25, lz), (0.06, 0.50, 0.06), (96, 70, 48))
    f += box((-1.25, 0.50, 3.20), (0.46, 0.05, 0.32), (110, 78, 52))
    f += box((-1.25, 0.555, 3.20), (0.16, 0.06, 0.16), (196, 120, 96))
    f += quad((-2.00, 1.50, 3.77), (-1.40, 1.50, 3.77), (-1.40, 2.05, 3.77), (-2.00, 2.05, 3.77), (120, 90, 62), False, 0.35)
    f += quad((-1.93, 1.57, 3.765), (-1.47, 1.57, 3.765), (-1.47, 1.98, 3.765), (-1.93, 1.98, 3.765), (214, 190, 150), False, 0.37)
    if lamp > 0:
        f += box((2.25, 0.85, 3.30), (0.045, 0.85, 0.045), (90, 70, 60))
        f += quad((1.99, 1.70, 3.30), (2.51, 1.70, 3.30), (2.51, 2.04, 3.30), (1.99, 2.04, 3.30), (255, 214, 140), True)
        f += quad((2.25, 1.70, 3.04), (2.25, 1.70, 3.56), (2.25, 2.04, 3.56), (2.25, 2.04, 3.04), (255, 214, 140), True)
        f += tiled_quad((1.30, 0.016, 2.30), (2.55, 0.016, 2.30), (2.55, 0.016, 3.70), (1.30, 0.016, 3.70), (196, 150, 110), 2, 2, False, 0.18)
    return f

def cardboard_box(cx, cz, yaw=0.0, w=1.10, h=0.80, d=1.00, flap=1.0, cut=0, tilt=0.0, y=0.0):
    """Картонная коробка: 4 стенки, клапаны (flap 0 — закрыта крышей, 1 — раскрыты),
    cut: 0 — целая, 1 — окно спереди, 2 — плюс боковые окна."""
    f = []
    hw, hd = w/2.0, d/2.0
    def T(p):
        p = rx(p, tilt, (0, 0, 0))
        p = ry(p, yaw)
        return (p[0]+cx, p[1]+y, p[2]+cz)
    f += [([T(p) for p in [(-hw-0.13, 0.006, -hd-0.13), (hw+0.13, 0.006, -hd-0.13),
                           (hw+0.13, 0.006, hd+0.13), (-hw-0.13, 0.006, hd+0.13)]], (60, 42, 30), False, False, 0.26)]
    f += [([T(p) for p in q], c, False, True) for q, c in (
        ([(-hw, 0, hd), (hw, 0, hd), (hw, h, hd), (-hw, h, hd)], CARD_D),
        ([(-hw, 0, -hd), (-hw, 0, hd), (-hw, h, hd), (-hw, h, -hd)], CARD_L),
        ([(hw, 0, -hd), (hw, 0, hd), (hw, h, hd), (hw, h, -hd)], CARD_R))]
    if cut < 1:
        f += [([T(p) for p in [(-hw, 0, -hd), (hw, 0, -hd), (hw, h, -hd), (-hw, h, -hd)]], CARD, False, True)]
    else:
        ow, oh, oy = w*0.30, h*0.30, h*0.52
        f += [([T(p) for p in q], CARD, False, True) for q in (
            [(-hw, 0, -hd), (hw, 0, -hd), (hw, oy-oh, -hd), (-hw, oy-oh, -hd)],
            [(-hw, oy+oh, -hd), (hw, oy+oh, -hd), (hw, h, -hd), (-hw, h, -hd)],
            [(-hw, oy-oh, -hd), (-ow, oy-oh, -hd), (-ow, oy+oh, -hd), (-hw, oy+oh, -hd)],
            [(ow, oy-oh, -hd), (hw, oy-oh, -hd), (hw, oy+oh, -hd), (ow, oy+oh, -hd)])]
    if cut >= 2:
        ow2, oh2, oy2 = d*0.26, h*0.26, h*0.62
        for sx in (-1, 1):
            f += [([T(p) for p in q], CARD, False, True) for q in (
                [(sx*hw, 0, -hd), (sx*hw, 0, hd), (sx*hw, oy2-oh2, hd), (sx*hw, oy2-oh2, -hd)],
                [(sx*hw, oy2+oh2, -hd), (sx*hw, oy2+oh2, hd), (sx*hw, h, hd), (sx*hw, h, -hd)],
                [(sx*hw, oy2-oh2, -hd), (sx*hw, oy2-oh2, -ow2), (sx*hw, oy2+oh2, -ow2), (sx*hw, oy2+oh2, -hd)],
                [(sx*hw, oy2-oh2, ow2), (sx*hw, oy2-oh2, hd), (sx*hw, oy2+oh2, hd), (sx*hw, oy2+oh2, ow2)])]
    f += [([T(p) for p in [(-hw+0.03, 0.045, -hd+0.03), (hw-0.03, 0.045, -hd+0.03),
                           (hw-0.03, 0.045, hd-0.03), (-hw+0.03, 0.045, hd-0.03)]], CARD_I, False, False)]
    fl = 0.42*h + 0.10
    for sz in (-1, 1):
        oz = sz*(hd - fl + 2*fl*flap)
        oy = h + 0.012*(1-flap) - 0.45*fl*flap
        f += [([T(p) for p in [(-hw, h, sz*hd), (hw, h, sz*hd), (hw, oy, oz), (-hw, oy, oz)]],
               CARD_D if sz > 0 else CARD, False, True)]
    for sx in (-1, 1):
        ox = sx*(hw - fl + 2*fl*flap)
        oy = h + 0.014*(1-flap) - 0.45*fl*flap
        f += [([T(p) for p in [(sx*hw, h, -hd), (sx*hw, h, hd), (ox, oy, hd), (ox, oy, -hd)]], CARD, False, True)]
    f += [([T(p) for p in [(-0.16, 0.16, -hd-0.006), (0.16, 0.16, -hd-0.006),
                           (0.16, 0.40, -hd-0.006), (-0.16, 0.40, -hd-0.006)]], (226, 214, 190), False, False)]
    return f

def ripple(x, z, u, col):
    """Кольцо ряби на луже: 10 сегментов, земляной проход."""
    r = 0.07 + 0.30*u
    f = []
    for i in range(10):
        a0 = math.radians(36*i); a1 = math.radians(36*(i+1))
        f.append(([(x+r*math.cos(a0), 0.012, z+r*0.8*math.sin(a0)),
                   (x+r*math.cos(a1), 0.012, z+r*0.8*math.sin(a1)),
                   (x+(r-0.04)*math.cos(a1), 0.012, z+(r-0.04)*0.8*math.sin(a1)),
                   (x+(r-0.04)*math.cos(a0), 0.012, z+(r-0.04)*0.8*math.sin(a0))], col, False, False))
    return f

PUDDLES = ((-2.3, 2.1, 0.55), (0.9, 0.35, 0.75), (2.4, 2.7, 0.60))

def spring_yard(night, t):
    """Весенний двор: трава, дорожка, лужи с рябью, забор, скамейка, зелень."""
    g = (96, 138, 84) if not night else (50, 66, 46)
    f = tiled_quad((-4, 0, -1.5), (4, 0, -1.5), (4, 0, 4.0), (-4, 0, 4.0), g, 8, 8)
    f += tiled_quad((-4, 0.004, 0.55), (4, 0.004, 0.55), (4, 0.004, 1.75), (-4, 0.004, 1.75),
                    (146, 142, 136) if not night else (72, 70, 68), 8, 2)
    rim = (110, 120, 124) if not night else (38, 44, 54)
    wat = (148, 172, 190) if not night else (56, 66, 84)
    for px, pz, pr in PUDDLES:
        f += [([ (px+pr*1.12*math.cos(math.radians(45*i)), 0.006, pz+pr*0.9*math.sin(math.radians(45*i))) for i in range(8)], rim, False, False)]
        f += [([ (px+pr*math.cos(math.radians(45*i)), 0.008, pz+pr*0.78*math.sin(math.radians(45*i))) for i in range(8)], wat, False, False)]
        f += ripple(px, pz, ((t*0.8 + px) % 1.4)/1.4, (196, 214, 226) if not night else (96, 110, 128))
    for i in range(-9, 10):
        f += box((i*0.36, 0.42, 3.5), (0.24, 0.84, 0.05), (122, 98, 72) if not night else (56, 46, 38))
    f += box((0, 0.62, 3.52), (7.2, 0.07, 0.04), (104, 82, 60) if not night else (48, 40, 34))
    f += box((0, 0.26, 3.52), (7.2, 0.06, 0.04), (104, 82, 60) if not night else (48, 40, 34))
    f += bench_faces(1.7, 2.45, yaw=0.0)
    for gx, gz in ((-3.1, 2.9), (-1.4, 3.1), (0.2, 3.0), (1.2, 3.2), (2.9, 3.0), (-0.6, 2.6)):
        f += quad((gx, 0.010, gz), (gx+0.10, 0.010, gz), (gx+0.10, 0.010, gz+0.10), (gx, 0.010, gz+0.10),
                  (86, 168, 74) if not night else (40, 70, 38))
    return f

def sausage_faces(x, y, z, yaw):
    """Сосиска: маленький трофей Бориса."""
    f = []
    def T(p):
        r = ry(p, yaw)
        return (r[0]+x, r[1]+y, r[2]+z)
    f += [([T(p) for p in q], c, e, False) for q, c, e in box((0, 0, 0), (0.045, 0.045, 0.115), (166, 86, 60))]
    for sz in (-1, 1):
        f += [([T(p) for p in q], c, e, False) for q, c, e in box((0, 0, sz*0.125), (0.032, 0.032, 0.018), (146, 70, 50))]
    return f

def bowl_prop(x, z, col, food=False):
    """Миска у забора: корпус + еда внутри."""
    f = loft([octa(0.17, 0.0, 0.13), octa(0.135, 0.13, 0.11)], col, False)
    f = [([(p[0]+x, p[1], p[2]+z) for p in q], c, e, False) for q, c, e, ol in f]
    f += [([(x-0.15, 0.002, z-0.15), (x+0.15, 0.002, z-0.15), (x+0.15, 0.002, z+0.15), (x-0.15, 0.002, z+0.15)],
           (col[0]-18, col[1]-18, col[2]-16), False, False)]
    if food:
        f += [([(x-0.09, 0.115, z-0.09), (x+0.09, 0.115, z-0.09), (x+0.09, 0.115, z+0.09), (x-0.09, 0.115, z+0.09)],
               (150, 96, 62), False, False)]
    return f

def dog_faces(x, z, yaw, t, sit=0.0, lie=0.0, wag=0.0, headp=0.0, eat=0.0):
    """Тень: большой дворовый пёс-силуэт с янтарными глазами.
    sit/lie — позы, wag — виляние, headp — наклон головы, eat — ест из миски."""
    D = (26, 24, 30)
    dy = -0.30*lie - 0.12*sit
    hy = 0.08*math.sin(t*0.9) + headp + (-0.42*eat) + (0.05*math.sin(t*9.0) if eat > 0.5 else 0.0)
    sway = math.sin(t*(2.0+5.0*wag)) * 0.38 * wag
    def T(p):
        q = ry(p, hy, (0, 0.62+dy*0.6, 0.42)) if p[1] > 0.45 and p[2] > 0.28 else p
        r = ry(q, yaw)
        return (r[0]+x, r[1], r[2]+z)
    def Tt(p):
        q = ry(p, sway, (0, 0.66+dy, -0.42))
        r = ry(q, yaw)
        return (r[0]+x, r[1], r[2]+z)
    f = [([T(p) for p in q], c, e, False) for q, c, e in box((0, 0.52+dy, 0.0), (0.34, 0.30, 0.62), D)]
    f += [([T(p) for p in q], c, e, False) for q, c, e in box((0, 0.62+dy*0.6, 0.42), (0.24, 0.24, 0.24), D)]
    f += [([T(p) for p in q], c, e, False) for q, c, e in box((0, 0.56+dy*0.6, 0.58), (0.12, 0.12, 0.14), (34, 30, 36))]
    ll = 0.44*(1.0-0.45*sit-0.75*lie)
    lc = 0.22*(1.0-0.45*sit-0.75*lie)
    for sx in (-1, 1):
        f += [([T(p) for p in q], c, e, False) for q, c, e in box((sx*0.09, 0.78+dy*0.4, 0.40), (0.05, 0.14, 0.04), D)]
        f += [([T(p) for p in q], c, e, False) for q, c, e in box((sx*0.12, lc, 0.22), (0.07, ll, 0.07), D)]
        f += [([T(p) for p in q], c, e, False) for q, c, e in box((sx*0.12, lc, -0.22), (0.07, ll, 0.07), D)]
    f += [([Tt(p) for p in q], c, e, False) for q, c, e in box((0, 0.66+dy, -0.42), (0.06, 0.06, 0.34), D)]
    for sx in (-1, 1):
        f += [([T(p) for p in [(sx*0.055-0.022, 0.64+dy*0.6, 0.545), (sx*0.055+0.022, 0.64+dy*0.6, 0.545),
                               (sx*0.055+0.022, 0.685+dy*0.6, 0.545), (sx*0.055-0.022, 0.685+dy*0.6, 0.545)]],
               (255, 190, 90), True, False)]
    if AUDIT:
        vs = []
        for q, c, e, ol in f:
            if c == (255, 190, 90):
                continue
            vs += q
        xs = [v[0] for v in vs]; ys = [v[1] for v in vs]; zs = [v[2] for v in vs]
        CAT_BOXES.append((min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)))
    return f

def render_frame(k, t, ovl_imgs, ot=None):
    S = B.scenes[k] if k < len(B.scenes) else {}
    faces, grid, shadow, lines = [], True, None, []
    rain = False
    snow = False
    if k == 0:
        sky = sky_img("dawn", (72, 76, 84), (152, 154, 157))
        wz = 4.6 - 2.4*smooth(0, 7, t)
        walking = t < 7
        P = dict(x=0, z=wz, yaw=math.pi, walk=t*1.8 if walking else None,
                 head_yaw=0.0 if walking else 0.35*math.sin(t*0.8),
                 head_pitch=0.0, tail_t=t, blink=blink(t))
        shadow = (0, wz)
        faces += box((3.6, 1.2, 6), (2.2, 2.4, 3), GREY) + box((-3.8, 1.5, 8), (2.6, 3.0, 3), GREY_D)
        faces += box((-3.4, 1.0, 4), (2.0, 2.0, 2.4), GREY) + box((3.9, 0.9, 2.5), (1.6, 1.8, 2), GREY_D)
        faces += box((2.6, 0.35, 3.4), (0.6, 0.7, 0.5), GREY_D)
        faces += box((2.9, 1.4, 5.0), (0.08, 2.8, 0.08), GREY) + box((2.9, 2.85, 5.0), (0.5, 0.14, 0.3), (230, 225, 190))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cam = make_cam((0.15*math.sin(t*0.3), 0.75, -0.4), (0, 0.45, wz-0.2))
    elif k == 1:
        sky = sky_img("dawn", (72, 76, 84), (152, 154, 157))
        P = dict(x=0, z=0, yaw=0.6, walk=None, head_yaw=0.5*math.sin(t*0.9),
                 head_pitch=0.12*math.sin(t*1.3), tail_t=t, blink=blink(t),
                 ear_tw=0.5 if 3.0 < t < 3.4 else 0.0)
        shadow = (0, 0)
        faces += box((3.6, 1.2, 6), (2.2, 2.4, 3), GREY) + box((-3.8, 1.5, 8), (2.6, 3.0, 3), GREY_D)
        faces += box((-3.4, 1.0, 4), (2.0, 2.0, 2.4), GREY)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        hx = 0.9*math.sin(0.5+0.12*math.sin(t*0.5)); hz = 1.05*math.cos(0.5+0.12*math.sin(t*0.5))
        cam = make_cam((hx, 0.62, hz), (0, 0.50, 0.24))
    elif k == 2:
        sky = sky_img("day", (96, 99, 105), (168, 170, 172))
        rear = smooth(6, 8, t) - smooth(15, 16.5, t)
        dip = smooth(8, 10, t) - smooth(12, 13, t)
        up = smooth(12.5, 14, t) - smooth(16.5, 18, t)
        sit = smooth(15.5, 17, t)
        wx = -2.6 + 2.65*smooth(0, 6, t)
        walking = t < 6
        chew = 0.10*math.sin(t*11) if 15 < t < 17.5 else 0.0
        P = dict(x=wx, z=0.0, yaw=math.pi/2, walk=t*1.8 if walking else None,
                 rear=rear*(1-sit), sit=sit, pitch=-0.30*rear*(1-sit),
                 lift=0.05*rear + 0.25*up*(1-sit),
                 head_pitch=0.9*dip - 0.35*up + 0.15*rear + chew,
                 head_yaw=0.4*sit*math.sin(t*0.9),
                 tail_t=t, blink=blink(t), paper=12.5 < t < 16.5)
        shadow = (wx, 0.0)
        faces += box((0.6, 0.35, 0), (0.55, 0.7, 0.45), GREY_D)
        faces += box((-3.5, 1.4, 3), (2.4, 2.8, 3), GREY) + box((3.8, 1.2, 5), (2.2, 2.4, 3), GREY_D)
        faces += [ ( [ (p[0], p[1], p[2]+3.5) for p in q ], c, e) for q, c, e in box((-3.0, 0.35, 0), (0.6, 0.7, 0.5), GREY_D) ]
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cam = make_cam((2.3, 0.95, 3.2-0.5*smooth(0, 18, t)), (0.2, 0.5, 0.4))
    elif k == 3:
        sky = sky_img("dusk", (92, 72, 84), (205, 145, 95))
        jump = smooth(4.5, 5.6, t)
        inb = t > 5.6
        arc = 0.55*math.sin(clamp01((t-4.5)/1.1)*math.pi) if 4.5 < t < 5.6 else 0.0
        wx = -2.8 + 2.8*smooth(0, 5.6, t)
        walking = t < 4.5
        P = dict(x=wx, z=0, yaw=math.pi/2 if not inb else math.pi*0.93,
                 walk=t*1.8 if walking else None, lift=arc - 0.02*jump,
                 crouch=inb, head_yaw=0.55*math.sin(t*0.7) if inb else 0.0,
                 head_pitch=0.1*math.sin(t*1.1), tail_t=t*1.6, blink=blink(t))
        shadow = (wx, 0)
        bs = box((0, 0.17, 0), (0.62, 0.34, 0.5), BROWN)
        faces += [bs[i] for i in (0, 1, 4, 5)]
        faces += box((0, 0.02, 0), (0.6, 0.04, 0.48), BROWN)
        faces += box((-3.6, 1.3, 4), (2.4, 2.6, 3), GREY_D) + box((3.7, 1.4, 6), (2.2, 2.8, 3), GREY)
        faces += box((3.0, 1.5, 2.0), (0.08, 3.0, 0.08), GREY) + box((3.0, 3.05, 2.0), (0.5, 0.14, 0.3), (240, 220, 170))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cam = make_cam((0.0, 0.9, -2.4+0.3*smooth(0, 14, t)), (0, 0.35, 0))
    elif k == 4:
        sky = sky_img("night", (22, 26, 40), (64, 70, 92))
        P = dict(x=0, z=-0.5, yaw=0.0, walk=None, sit=1.0, head_pitch=0.22+0.05*math.sin(t*0.7),
                 head_yaw=0.12*math.sin(t*0.5), tail_t=t*0.8, blink=blink(t))
        shadow = (0, -0.5)
        grid = True
        faces += box((0.4, 1.6, 7.05), (3.4, 3.2, 0.3), GREY_D)
        faces += quad((-0.15,1.15,6.88),(0.95,1.15,6.88),(0.95,2.05,6.88),(-0.15,2.05,6.88), (250, 210, 120), True)
        sw = 0.06*math.sin(t*0.8)
        faces += box((0.4+sw, 1.42, 6.82), (0.3, 0.5, 0.08), (60, 55, 50))
        faces += box((0.4+sw, 1.78, 6.82), (0.16, 0.16, 0.08), (70, 62, 55))
        faces += box((0.62+sw, 1.55, 6.80), (0.1, 0.05, 0.05), PINK)
        faces += box((-3.2, 1.5, 5), (2.4, 3.0, 3), (52, 55, 66)) + box((3.6, 1.2, 4), (2.2, 2.4, 3), (46, 49, 60))
        faces += box((2.6, 1.5, 2.2), (0.08, 3.0, 0.08), (60, 62, 70)) + box((2.6, 3.05, 2.2), (0.5, 0.14, 0.3), (250, 235, 180))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.0, 0.62, -1.9), (0.4, 1.05, 6.0))
        else:
            cam = make_cam((-1.05, 0.55, -2.1), (0.25, 1.05, 6.0))
    elif k == 5:
        sky = sky_img("studio", (118, 118, 121), (162, 162, 164))
        seq = [(1.5, -0.55), (5.5, 0.0), (9.5, 0.55)]
        hy = 0.0
        for t0, ang in seq:
            if t > t0: hy = ang
        P = dict(x=0, z=0, yaw=math.pi, walk=None, sit=1.0, head_yaw=hy*0.9,
                 head_pitch=0.30, tail_t=t*0.9, blink=blink(t))
        shadow = (0, 0)
        objs = [(-1.3, 1.5, "bowl"), (0.0, 5.5, "house"), (1.3, 9.5, "cat")]
        for ox0, t0, kind in objs:
            ox = ox0 * (0.72 if MODE == "shorts" else 1.0)
            s = 0.85*eob(clamp01((t-t0)/0.6)) if t > t0 else 0.0
            if s <= 0.01: continue
            oz = -0.8
            if kind == "bowl":
                fs = box((ox, 0.09, oz), (0.30, 0.14, 0.30), RED) + box((ox, 0.17, oz), (0.22, 0.06, 0.22), KIB)
            elif kind == "house":
                fs = box((ox, 0.13, oz), (0.42, 0.26, 0.4), BROWN)
                fs += quad((ox-0.26,0.26,oz-0.24),(ox+0.26,0.26,oz-0.24),(ox+0.26,0.44,oz),(ox-0.26,0.44,oz), BROWN)
                fs += quad((ox-0.26,0.26,oz+0.24),(ox+0.26,0.26,oz+0.24),(ox+0.26,0.44,oz),(ox-0.26,0.44,oz), BROWN)
            else:
                fs, lsr = cat_faces(dict(x=ox, z=oz, yaw=-0.5+math.pi, walk=None, head_yaw=0.3*math.sin(t),
                                         head_pitch=0, tail_t=t*1.3, blink=blink(t+1), grey=True))
                lines += [(tuple(scale_pts([q], (ox, 0, oz), s))[0], tuple(scale_pts([q2], (ox, 0, oz), s))[0]) for q, q2 in lsr]
            faces += [tuple([scale_pts(it[0], (ox, 0, oz), s)] + list(it[1:])) for it in fs]
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cam = make_cam((0, 1.15, -3.6), (0, 0.30, 0.1))
    elif k == 6:
        sky = sky_img("studio", (118, 118, 121), (162, 162, 164))
        P = dict(x=0, z=0, yaw=0.0, walk=None, tp=1.0, detach=1.0, tail_t=t,
                 blink=blink(t), head_yaw=0.0, head_pitch=0.0)
        shadow = (0, 0)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        a = 0.3 + (t/B.scenes[6]["D"])*math.pi*1.7
        cam = make_cam((2.3*math.sin(a), 0.68, 2.3*math.cos(a)), (0, 0.45, 0))
    elif k == 7:
        # ПРОЛОГ · утро: потягушки на люке и голубь-сосед
        sky = sky_img("dawn2", (78, 82, 94), (162, 162, 164))
        lying = 1.0 - smooth(1.3, 2.1, t)
        stretch = smooth(1.9, 2.7, t) * (1.0 - smooth(3.5, 4.2, t))
        sit = smooth(3.9, 4.9, t)
        px = 1.55 - 0.72*smooth(3.2, 8.0, t)
        pz = 0.95
        peck = (0.5 + 0.5*math.sin(t*6.2)) * (1.0 if 5.2 < t < 10.4 else 0.0)
        flyoff = smooth(10.8, 11.8, t)
        track = clamp01((px - 0.10)/1.5)
        P = dict(x=0, z=0, yaw=math.pi, walk=None, crouch=lying, stretch=stretch*(1-sit), sit=sit,
                 pitch=0.20*stretch*(1-sit),
                 head_yaw=(0.50*track*sit + 0.25*math.sin(t*0.7)*(1-sit)),
                 head_pitch=(-0.28*stretch + 0.30*lying + 0.08*sit*math.sin(t*1.3)),
                 tail_t=t*(0.45 + 0.85*sit), blink=blink(t),
                 ear_tw=0.45 if (5.4 < t < 5.8 or 8.3 < t < 8.7) else 0.0)
        shadow = (0, 0)
        faces += box((0, 0.006, 0), (1.20, 0.020, 1.20), GREY_D)
        faces += box((0, 0.014, 0), (0.88, 0.014, 0.88), (126, 126, 130))
        faces += box((-3.6, 1.3, 4.2), (2.4, 2.6, 3), GREY) + box((3.7, 1.4, 6.2), (2.2, 2.8, 3), GREY_D)
        faces += box((2.85, 1.5, 2.2), (0.08, 3.0, 0.08), GREY) + box((2.85, 3.05, 2.2), (0.5, 0.14, 0.3), (240, 222, 172))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        faces += pigeon_faces(px + 1.1*flyoff, pz - 0.6*flyoff, math.pi*0.82, t, fly=flyoff, peck=peck)
        if MODE == "shorts":
            cam = make_cam((0.10*math.sin(t*0.25), 0.80, -2.10), (0.05, 0.50, 0.40))
        else:
            cam = make_cam((1.45 - 0.95*smooth(0, 12, t), 0.72, -2.40), (0.25, 0.44, 0.32))
    elif k == 8:
        # ПРОЛОГ · охота на голубей: три секунды славы
        sky = sky_img("day2", (100, 103, 110), (174, 176, 178))
        stalk = smooth(0.8, 4.6, t)
        wig = 0.11*math.sin(t*7.5)*smooth(3.2, 4.2, t)*(1 - smooth(4.6, 5.0, t))
        pounce = smooth(4.6, 5.2, t)
        arc = 0.66*math.sin(clamp01((t-4.6)/1.0)*math.pi) if 4.6 < t < 5.6 else 0.0
        sitb = smooth(6.6, 7.6, t)
        lick = 1.0 if 8.2 < t < 12.0 else 0.0
        SX = 0.55 if MODE == "shorts" else 1.0
        cx = (-1.75 + 1.35*stalk + 0.80*pounce)*SX
        flyoff = smooth(4.8, 6.0, t)
        P = dict(x=cx, z=0, yaw=math.pi/2 + wig, walk=(t*1.05 if t < 4.6 else None),
                 crouch=(1.0 if 3.2 < t < 5.6 else 0.0), lift=arc - 0.02*pounce, sit=sitb,
                 head_pitch=(0.42*lick + 0.10*math.sin(t*1.5)*(1-lick)),
                 head_yaw=(-0.60*lick + 0.30*math.sin(t*0.85)*(1-sitb)*(1-lick)),
                 tail_t=t*(1.6 if t < 5.6 else 0.75), blink=blink(t),
                 ear_tw=0.5 if 1.8 < t < 2.2 else 0.0)
        shadow = (cx, 0)
        faces += box((1.6, 0.006, -0.9), (1.1, 0.02, 1.1), GREY_D)
        faces += box((-3.5, 1.4, 3.2), (2.4, 2.8, 3), GREY) + box((3.8, 1.2, 5.2), (2.2, 2.4, 3), GREY_D)
        faces += box((-2.9, 1.5, 1.6), (0.08, 3.0, 0.08), GREY) + box((-2.9, 3.05, 1.6), (0.5, 0.14, 0.3), (240, 222, 172))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        for i, (bx, bz) in enumerate(((0.95, 0.45), (1.55, -0.30), (1.25, 1.05))):
            bx, bz = bx*SX, bz*SX
            fx = bx + (2.4 + 0.8*i)*flyoff
            faces += pigeon_faces(fx, bz - 0.6*flyoff, math.pi*0.55, t + i*0.8,
                                  fly=flyoff*(1.0 + 0.30*i),
                                  peck=(0.5+0.5*math.sin(t*5.0+i))*(1-flyoff), scale=0.95)
        if MODE == "shorts":
            tx = (cx + 0.70)/2
            cam = make_cam((tx + 0.10, 0.82, -2.40), (tx, 0.38, 0.10))
        else:
            cam = make_cam((-0.9 + 1.5*smooth(0, 14, t), 0.78, -2.80), (0.10 + 0.55*smooth(0, 9, t), 0.42, 0.15))
    elif k == 11:
        # ПРОЛОГ · автор сжалился: нормальные текстуры
        sky = sky_img("studio2", (128, 128, 132), (178, 178, 182))
        hand_in = smooth(1.6, 2.8, t)
        spraying = 1.0 if 3.0 < t < 4.5 else 0.0
        hand_out = smooth(4.6, 5.8, t)
        cloud = smooth(3.0, 3.7, t) * (1.0 - smooth(4.5, 5.3, t))
        painted = t > 4.4
        turn = smooth(5.4, 9.6, t)
        tada = math.sin(clamp01((t-9.8)/1.0)*math.pi) if 9.8 < t < 10.8 else 0.0
        P = dict(x=0, z=0, yaw=math.pi + 2*math.pi*turn, walk=None, sit=1.0,
                 head_pitch=0.10 + 0.05*math.sin(t*1.2), head_yaw=0.14*math.sin(t*0.75),
                 tail_t=t*(0.9 + (1.6 if painted else 0.0)), blink=blink(t), painted=painted,
                 lift=0.07*tada, pitch=-0.10*tada)
        shadow = (0, 0)
        if MODE == "shorts":
            hx = 1.15 - 0.35*hand_in + 0.55*hand_out; hy = 1.38; hs, ha = 0.85, 0.55
        else:
            hx = 1.95 - 0.60*hand_in + 0.85*hand_out; hy = 1.06; hs, ha = 1.0, 0.30
        hz = 0.30
        faces += hand_faces(hx, hy, hz, hs, ang=ha, side=1, can=True)
        nz = (hx - 0.10*hs, hy - 0.12*hs, hz)
        d = sub((0, 0.42, 0.05), nz)
        dl = math.sqrt(dot(d, d)) or 1.0
        d = (d[0]/dl, d[1]/dl, d[2]/dl)
        if spraying:
            faces += spray_puff(nz[0], nz[1], nz[2], d, t, 3.0, n=30, spread=0.26)
        faces += paint_cloud(t, cloud)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if painted:
            ymax = 1.85 if MODE == "shorts" else 1.02
            for i in range(5):
                u = clamp01((t - 5.0 - i*0.34)/2.9)
                if u <= 0.0 or u >= 1.0: continue
                hxx = -0.62 + 0.31*i + 0.10*math.sin(t*1.6 + i)
                faces += heart_faces(hxx, 0.50 + (ymax-0.5)*u, 0.40 + 0.12*math.cos(t*1.3 + i),
                                     (0.52 - 0.14*u)*(0.85 if MODE == "shorts" else 1.0))
        a = 0.25 + (t/16.0)*math.pi*1.45
        cam = make_cam((2.45*math.sin(a), 0.72, 2.45*math.cos(a)), (0, 0.42, 0))
    elif k == 9:
        # ПРОЛОГ · дождь: переждал под лавкой, будто так и планировал
        rain = t < 11.0
        sky = sky_img("rain", (56, 60, 70), (104, 110, 122)) if rain else sky_img("clear", (96, 100, 108), (158, 160, 164))
        come = smooth(0.4, 3.2, t)
        hide = smooth(3.2, 4.2, t)
        shake = 1.0 if 11.0 < t < 12.2 else 0.0
        out = smooth(12.4, 14.6, t)
        cx = -2.5 + 2.5*come + 1.95*out
        P = dict(x=cx, z=0.05, yaw=math.pi/2, walk=(t*1.9 if (t < 3.2 or t > 12.4) else None),
                 crouch=hide*(1-out), tail_down=(1 if (hide > .5 and out < .5) else 0),
                 head_yaw=(0.55*math.sin(t*26.0)*shake + 0.15*math.sin(t*0.8)*(1-shake)),
                 head_pitch=(0.14*hide + 0.10*math.sin(t*1.6) - 0.12*shake),
                 lift=0.05*math.sin(t*22.0)*shake - 0.05*hide*(1-out),
                 tail_t=t*(0.5 if hide > .5 else 1.3), blink=blink(t))
        shadow = (cx, 0.05)
        faces += bench_faces(0.0, -0.05)
        faces += box((1.40, 0.008, 0.80), (0.90, 0.016, 0.62), WET)
        faces += box((-3.4, 1.4, 3.6), (2.4, 2.8, 3), (74, 78, 88)) + box((3.7, 1.3, 5.4), (2.2, 2.6, 3), (64, 68, 80))
        faces += box((2.7, 1.5, 1.8), (0.08, 3.0, 0.08), (70, 74, 84)) + box((2.7, 3.05, 1.8), (0.5, 0.14, 0.3), (226, 214, 176))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((cx*0.35, 0.55, -2.00), (cx*0.55, 0.28, 0.05))
        else:
            cam = make_cam((-1.55 + 1.0*smooth(0, 15, t), 0.52, -2.40), (0.10, 0.30, 0.05))
    elif k == 10:
        # ПРОЛОГ · вечер: человек вынес миску
        sky = sky_img("night2", (20, 24, 38), (58, 64, 88))
        hin = smooth(1.4, 3.0, t)
        hlow = smooth(3.0, 4.3, t)
        hout = smooth(5.4, 7.0, t)
        bx = -0.55 if MODE == "shorts" else -1.05
        bz = 0.55
        hx = (bx - 1.30) + 1.30*hin - 1.45*hout
        hy = 0.62 - 0.39*hlow*(1.0 - 0.55*hout)
        placed = t > 4.35
        go = smooth(7.4, 9.2, t)
        eat = smooth(9.4, 10.0, t) * (1.0 - smooth(13.4, 14.0, t))
        back = smooth(14.0, 15.2, t)
        cx0, cz0 = 0.35, -0.45
        cx1, cz1 = bx + 0.45, bz - 0.20
        cx = cx0 + (cx1 - cx0)*go + (cx0 - cx1)*back
        cz = cz0 + (cz1 - cz0)*go + (cz0 - cz1)*back
        yaw = 0.10*(1-go) + (-0.95 if bx < 0 else 0.95)*go*(1-back) + math.pi*back
        chew = 0.09*math.sin(t*12.0)*eat
        look = smooth(4.6, 5.4, t)*(1 - go)
        P = dict(x=cx, z=cz, yaw=yaw, walk=(t*1.5 if (7.4 < t < 9.2 or t > 14.0) else None),
                 sit=(1.0 - go) if back < 0.5 else back,
                 head_pitch=(0.20*(1-go) + 0.78*eat + chew + 0.10*math.sin(t*0.9)*(1-eat)),
                 head_yaw=(0.30*math.sin(t*0.6)*(1-eat)*(1-look) - 0.70*look*(1-eat) - 0.25*eat),
                 tail_t=t*(0.7 + 1.1*eat + 0.6*back), blink=blink(t),
                 ear_tw=0.4 if 2.0 < t < 2.4 else 0.0)
        shadow = (cx, cz)
        grid = True
        faces += box((0.4, 1.6, 7.05), (3.4, 3.2, 0.3), GREY_D)
        faces += quad((-0.15,1.15,6.88),(0.95,1.15,6.88),(0.95,2.05,6.88),(-0.15,2.05,6.88), (250, 210, 120), True)
        sw = 0.06*math.sin(t*0.8)
        faces += box((0.4+sw, 1.42, 6.82), (0.3, 0.5, 0.08), (60, 55, 50))
        faces += box((-3.2, 1.5, 5), (2.4, 3.0, 3), (52, 55, 66)) + box((3.6, 1.2, 4), (2.2, 2.4, 3), (46, 49, 60))
        faces += box((2.6, 1.5, 2.2), (0.08, 3.0, 0.08), (60, 62, 70)) + box((2.6, 3.05, 2.2), (0.5, 0.14, 0.3), (250, 235, 180))
        if not placed:
            faces += hand_faces(hx, hy, bz, 0.95, ang=0.10, side=1, bowl=True)
        else:
            faces += box((bx, 0.07, bz), (0.32, 0.14, 0.32), RED) + box((bx, 0.145, bz), (0.24, 0.05, 0.24), KIB)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((cx*0.30, 0.62, -1.95), (cx*0.45, 0.40, 0.25))
        else:
            cam = make_cam((-1.15, 0.58, -2.30), (0.05, 0.40, 0.30))
    elif k == 12:
        # ЭП2 · итоги голосования: Борис делает вид, что не обрадовался
        sky = sky_img("dawn3", (80, 84, 96), (164, 164, 166))
        joy = math.sin(clamp01((t-6.4)/0.9)*math.pi) if 6.4 < t < 7.3 else 0.0
        away = smooth(7.4, 8.4, t)
        P = dict(x=0, z=0, yaw=math.pi, walk=None, sit=1.0, lift=0.22*joy, pitch=-0.12*joy,
                 head_yaw=0.55*away + 0.10*math.sin(t*0.8)*(1-away),
                 head_pitch=-0.18*joy + 0.06*math.sin(t*1.1),
                 tail_t=t*(1.2 + 1.6*joy), blink=blink(t), painted=True,
                 ear_tw=0.5 if (2.2 < t < 2.6 or 5.1 < t < 5.5) else 0.0)
        shadow = (0, 0)
        faces += box((0, 0.006, 0), (1.2, 0.02, 1.2), GREY_D)
        faces += box((-2.6, 1.5, 2.0), (0.08, 3.0, 0.08), GREY) + box((-2.6, 3.05, 2.0), (0.5, 0.14, 0.3), (240, 222, 172))
        faces += box((3.4, 1.4, 5.0), (2.4, 2.8, 3), GREY) + box((-3.8, 1.2, 6.0), (2.2, 2.4, 3), GREY_D)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        faces += pigeon_faces(1.5, 1.2, math.pi*0.8, t, peck=(0.5+0.5*math.sin(t*5.5))*(1 if t > 3 else 0), scale=0.9)
        if MODE == "shorts":
            cam = make_cam((0.05, 0.74, -2.05), (0.0, 0.50, 0.30))
        else:
            cam = make_cam((1.25 - 0.5*smooth(0, 12, t), 0.66, -2.35), (0.1, 0.46, 0.25))
    elif k == 13:
        # ЭП2 · смотр жилья: коробка (проходили) и машина (сигналят)
        sky = sky_img("day3", (102, 105, 112), (176, 178, 180))
        inbox = smooth(2.4, 3.2, t)
        outbox = smooth(4.6, 5.4, t)
        shake = 1.0 if 3.6 < t < 4.5 else 0.0
        tocar = smooth(5.4, 7.2, t)
        under = smooth(7.4, 8.0, t)
        outcar = smooth(9.6, 10.4, t)
        arc = 0.5*math.sin(clamp01((t-4.6)/0.8)*math.pi) if 4.6 < t < 5.4 else (0.6*math.sin(clamp01((t-9.6)/0.8)*math.pi) if 9.6 < t < 10.4 else 0.0)
        x0 = -3.0 + 1.4*smooth(0, 2.4, t)
        x1 = x0*(1-inbox) + (-1.6)*inbox
        x2 = x1*(1-outbox) + 0.2*outbox
        x3 = x2*(1-tocar) + 1.9*tocar
        cx = x3*(1-outcar) + 1.2*outcar
        P = dict(x=cx, z=0.0, yaw=math.pi/2, walk=(t*1.6 if (t < 2.4 or 5.4 < t < 7.4 or t > 9.6) else None),
                 crouch=inbox*(1-outbox)*0.6 + under*(1-outcar),
                 head_yaw=(0.7*math.sin(t*16.0)*shake),
                 head_pitch=(0.25*inbox*(1-outbox) + 0.15*under*(1-outcar) - 0.20*outcar),
                 tail_t=t*(1.4 if outcar > .5 else 0.8), blink=blink(t), painted=True,
                 lift=arc - 0.06*under*(1-outcar) - 0.05*under*(1-outcar),
                 ear_tw=0.6 if 9.8 < t < 10.2 else 0.0)
        shadow = (cx, 0)
        bs = box((-1.6, 0.17, 0), (0.62, 0.34, 0.5), BROWN)
        faces += [bs[i] for i in (0, 1, 4, 5)] + box((-1.6, 0.02, 0), (0.6, 0.04, 0.48), BROWN)
        faces += car_faces(1.9, 0.0, 0.0, 1.0, shake=0.010 if 8.0 < t < 9.6 else 0.0)
        faces += box((-3.6, 1.4, 3.4), (2.4, 2.8, 3), GREY) + box((3.9, 1.2, 5.4), (2.2, 2.4, 3), GREY_D)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((cx*0.45 + 0.15, 0.74, -2.35), (cx*0.6, 0.36, 0.2))
        else:
            cam = make_cam((-1.2 + 2.2*smooth(0, 12, t), 0.72, -2.75), (cx*0.5, 0.40, 0.2))
    elif k == 14:
        # ЭП2 · дом у двери: осмотр и новоселье
        sky = sky_img("dusk3", (94, 74, 86), (206, 146, 96))
        walk1 = smooth(0.0, 4.0, t)
        sniff = smooth(4.0, 4.8, t)*(1 - smooth(6.4, 7.0, t))
        circle = smooth(6.6, 8.6, t)
        enter = smooth(8.6, 10.6, t)
        peek = smooth(10.6, 11.4, t)
        cx = -2.6 + 2.9*walk1 - 0.5*circle
        cz = 0.2 + 1.0*circle
        cx = cx*(1-enter) + 0.6*enter
        cz = cz*(1-enter) + 2.0*enter
        yaw = math.pi/2*(1-circle) + 0.68*circle*(1-enter) + 0.20*enter*(1-peek) + math.pi*peek
        P = dict(x=cx, z=cz, yaw=yaw, walk=(t*1.5 if (t < 4.0 or 8.6 < t < 10.6) else None),
                 crouch=peek, head_pitch=(0.32*sniff + 0.08*math.sin(t*1.2)*(1-sniff)),
                 head_yaw=(0.5*math.sin(t*1.5)*sniff + 0.2*math.sin(t*0.7)*(1-peek)),
                 tail_t=t*(1.3 + 0.8*peek), blink=blink(t), painted=True,
                 ear_tw=0.4 if 5.0 < t < 5.4 else 0.0)
        shadow = None if peek > .5 else (cx, cz)
        faces += box((0, 1.5, 3.35), (6.4, 3.0, 0.3), (128, 112, 100))
        faces += box((-1.3, 1.0, 3.16), (0.95, 2.0, 0.1), (92, 70, 54))
        faces += box((-1.3, 0.06, 2.95), (1.1, 0.12, 0.5), (110, 96, 84))
        faces += cat_house(0.6, 2.2, 0.0, 1.0, glow=0.5 + 0.5*smooth(9.5, 11.0, t))
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (112, 98, 88))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.35, 0.60, -1.35), (0.5, 0.42, 1.9))
        else:
            cam = make_cam((-0.85, 0.62, -1.55), (0.45, 0.40, 1.95))
    elif k == 15:
        # ЭП2 · внутри тепло: плед, батарея, снег за окном
        sky = sky_img("room", (96, 84, 76), (128, 112, 100))
        grid = False
        knead = t if 2.0 < t < 6.5 else None
        lie = smooth(6.5, 8.0, t)
        bl = 0.4 if (t % 4.3) < 0.5 else 1.0
        P = dict(x=0.2, z=2.6, yaw=math.pi*0.85, walk=None, sit=1.0 - 0.7*lie, crouch=0.5*lie,
                 knead=knead, pitch=0.10*lie,
                 head_pitch=0.30*(1 if knead else 0)*math.sin(t*6.0)*0.3 + 0.12*lie,
                 head_yaw=0.15*math.sin(t*0.6),
                 tail_t=t*0.5, blink=bl, painted=True, lift=0.03 - 0.02*lie,
                 ear_tw=0.35 if 9.2 < t < 9.6 else 0.0)
        shadow = (0.2, 2.6)
        faces += quad((-3.2, 0, 4.2), (3.2, 0, 4.2), (3.2, 3.2, 4.2), (-3.2, 3.2, 4.2), (134, 118, 104))
        faces += quad((-3.2, 0, 0.4), (-3.2, 3.2, 0.4), (-3.2, 3.2, 4.2), (-3.2, 0, 4.2), (120, 104, 92))
        faces += quad((-3.2, 0.0, 0.4), (3.2, 0.0, 0.4), (3.2, 0.0, 4.2), (-3.2, 0.0, 4.2), (106, 94, 86))
        faces += quad((-0.75, 1.15, 4.15), (0.75, 1.15, 4.15), (0.75, 2.25, 4.15), (-0.75, 2.25, 4.15), (206, 217, 233), True)
        faces += box((0, 1.7, 4.10), (1.66, 0.10, 0.08), (230, 226, 218)) + box((0, 1.15, 4.10), (1.66, 0.10, 0.08), (230, 226, 218))
        faces += box((0, 1.70, 4.10), (0.08, 1.2, 0.08), (230, 226, 218))
        for sgn in (-1, 1):
            swy = 0.05*math.sin(t*1.4 + sgn)
            faces += [([ (sgn*0.72, 1.18, 4.12), (sgn*0.72, 2.22, 4.12), (sgn*0.72 - 0.16 + swy, 2.22, 4.12), (sgn*0.72 - 0.20 + swy, 1.18, 4.12) ], (176, 96, 92), False)]
        for i in range(9):
            fx = -0.66 + i*0.165
            fy = 2.2 - ((t*0.35 + i*0.23) % 1.0)
            faces += [([ (fx-0.015, fy, 4.14), (fx+0.015, fy, 4.14), (fx+0.015, fy+0.03, 4.14), (fx-0.015, fy+0.03, 4.14) ], (250, 252, 255), True)]
        faces += box((0, 0.38, 3.80), (1.35, 0.72, 0.14), (216, 216, 210))
        for i in range(5):
            faces += box((-0.52 + i*0.26, 0.38, 3.70), (0.07, 0.66, 0.06), (204, 204, 198))
        faces += box((0.2, 0.05, 2.6), (1.15, 0.10, 0.85), (152, 72, 70))
        faces += box((0.52, 0.11, 2.38), (0.45, 0.05, 0.35), (168, 86, 82))
        faces += box((-1.7, 0.8, 3.5), (0.05, 1.6, 0.05), (70, 66, 62))
        faces += [(q, (250, 220, 160), True) for q, c, e in box((-1.7, 1.72, 3.5), (0.36, 0.30, 0.36), (250, 220, 160))]
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.55, 0.52, 0.85), (0.2, 0.36, 2.6))
        else:
            cam = make_cam((1.05, 0.50, 0.75), (0.2, 0.34, 2.6))
    elif k == 16:
        # ЭП2 · финал: из домика торчит довольный хвост
        sky = sky_img("night3", (18, 22, 36), (54, 60, 84))
        snow = True
        glow = 0.75 + 0.25*math.sin(t*1.3)
        wag = t*2.2
        P = dict(x=0.6, z=2.12, yaw=0.0, walk=None, crouch=1.0, tail_t=wag, painted=True,
                 blink=blink(t), head_yaw=0.0, head_pitch=0.0)
        shadow = None
        faces += box((0, 1.5, 3.35), (6.4, 3.0, 0.3), (74, 66, 62))
        faces += box((-1.3, 1.0, 3.16), (0.95, 2.0, 0.1), (58, 46, 38))
        faces += box((-1.3, 0.06, 2.95), (1.1, 0.12, 0.5), (66, 58, 52))
        faces += cat_house(0.6, 2.2, 0.0, 1.0, glow=glow, night=True, snow_roof=smooth(0, 9, t))
        faces += pigeon_faces(0.6 + 0.30*math.sin(t*0.22), 2.35, math.pi*0.9 + 0.3*math.sin(t*0.3),
                              t, fly=0.0, peck=(0.5+0.5*math.sin(t*4.0))*(1 if 4.0 < t < 7.0 else 0), scale=0.8, y=0.98)
        faces += pigeon_faces(-0.05, 2.35, math.pi*0.6, t+1.3, fly=smooth(8.0, 9.0, t), peck=0.0, scale=0.75)
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (60, 54, 50))
        faces += box((2.9, 1.5, 1.4), (0.08, 3.0, 0.08), (64, 62, 66)) + box((2.9, 3.05, 1.4), (0.5, 0.14, 0.3), (250, 232, 178), )
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.5, 0.52, -1.55), (0.6, 0.40, 2.0))
        else:
            cam = make_cam((0.15 + 0.25*smooth(0, 12, t), 0.55, -1.85), (0.6, 0.42, 2.0))
    elif k == 17:
        # ЭП3 · утро: Борис сделал вид, что не рад; умывается дважды
        sky = sky_img("dawn4", (72, 76, 84), (152, 154, 157))
        groom = 1.0 if 3.0 < t < 6.5 else 0.0
        P = dict(x=0.6, z=1.55, yaw=0.10, walk=None, sit=1.0,
                 head_pitch=0.34*groom*abs(math.sin(t*3.2)) + 0.06*math.sin(t*1.1)*(1-groom),
                 head_yaw=0.25*math.sin(t*0.7), tail_t=t*1.4, blink=blink(t), painted=True,
                 ear_tw=0.4 if 7.5 < t < 7.9 else 0.0)
        shadow = (0.6, 1.55)
        faces += box((0, 1.5, 3.35), (6.4, 3.0, 0.3), (128, 112, 100))
        faces += box((-1.3, 1.0, 3.16), (0.95, 2.0, 0.1), (92, 70, 54))
        faces += box((-1.3, 0.06, 2.95), (1.1, 0.12, 0.5), (110, 96, 84))
        faces += cat_house(0.6, 2.2, 0.0, 1.0, glow=0.35)
        faces += pigeon_faces(-1.7, 2.5, 0.6, t, fly=0.0, peck=0.4 + 0.4*math.sin(t*3.0), scale=0.8)
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (112, 98, 88))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.6, 0.60, -1.25), (0.6, 0.42, 1.8))
        else:
            cam = make_cam((0.1, 0.62, -1.5), (0.6, 0.44, 1.8))
    elif k == 18:
        # ЭП3 · переговоры с голубями: крошки как аргумент
        sky = sky_img("dawn4", (72, 76, 84), (152, 154, 157))
        P = dict(x=0.55, z=1.35, yaw=0.0, walk=None, crouch=0.4*smooth(1.0, 2.0, t),
                 head_pitch=0.10 + 0.10*math.sin(t*1.4), head_yaw=0.35*math.sin(t*0.9),
                 tail_t=t*2.0, blink=blink(t), painted=True,
                 ear_tw=0.4 if 4.4 < t < 4.8 else 0.0)
        shadow = (0.55, 1.35)
        for i, px in enumerate((-0.35, 0.05, 0.45)):
            faces += pigeon_faces(px, 2.15 + 0.12*(i % 2), math.pi + 0.3*math.sin(t*0.5 + i),
                                  t + i*0.7, fly=1.0 if (i == 2 and t > 7.5) else 0.0,
                                  peck=0.5 + 0.5*math.sin(t*3.4 + i*2.0), scale=0.85)
        cr = smooth(6.0, 6.8, t)
        if 6.0 < t < 9.0:
            faces += box((0.05, 0.9*(1 - cr) + 0.03, 2.0), (0.03, 0.03, 0.03), (214, 186, 140))
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (112, 98, 88))
        faces += box((3.2, 1.4, 2.0), (1.8, 2.8, 2.2), (120, 106, 96))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.5, 0.62, -0.85), (0.1, 0.34, 2.0))
        else:
            cam = make_cam((1.7, 0.72, -0.7), (0.1, 0.34, 2.0))
    elif k == 19:
        # ЭП3 · друг приходит: чёрный кот, бодание головами
        sky = sky_img("day4", (88, 102, 120), (170, 178, 188))
        ap = smooth(0, 5, t)
        fx, fz = 1.7 - 0.55*ap, 6.4 - 4.95*ap
        bump = smooth(9.5, 10.0, t)*(1 - smooth(10.6, 11.3, t))
        F = dict(x=fx - 0.10*bump, z=fz, yaw=math.pi + 1.45*smooth(5, 6.5, t), walk=(t*1.6 if t < 5.2 else None),
                 sit=smooth(6.0, 6.8, t), head_yaw=0.0,
                 head_pitch=0.15*bump, tail_t=t*1.2, blink=blink(t + 0.7), black=True,
                 lift=0.02*bump)
        bx = 0.55 + 0.05*smooth(6.5, 8.5, t)
        bz = 1.35 + 0.10*smooth(6.5, 8.5, t)
        P = dict(x=bx + 0.10*bump, z=bz, yaw=1.35*smooth(6.5, 8.5, t), walk=(t*1.5 if 6.5 < t < 8.5 else None),
                 sit=1.0 - 0.5*smooth(6.5, 8.5, t), head_yaw=0.0,
                 head_pitch=0.15*bump + 0.15*smooth(7.0, 8.0, t)*(1 - bump),
                 tail_t=t*1.5, blink=blink(t), painted=True, lift=0.02*bump,
                 ear_tw=0.4 if 9.6 < t < 10.0 else 0.0)
        shadow = (bx, bz)
        faces += box((0, 1.5, 3.35), (6.4, 3.0, 0.3), (132, 116, 104))
        faces += box((-1.3, 1.0, 3.16), (0.95, 2.0, 0.1), (92, 70, 54))
        faces += box((-1.3, 0.06, 2.95), (1.1, 0.12, 0.5), (110, 96, 84))
        faces += cat_house(0.6, 2.2, 0.0, 1.0, glow=0.3)
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (112, 98, 88))
        faces += box((3.4, 1.4, 2.4), (1.6, 2.8, 2.0), (120, 106, 96))
        cf, cl = cat_faces(F); faces += cf; lines += cl
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.85, 0.60, -1.35), (0.85, 0.42, 1.5))
        else:
            cam = make_cam((2.2, 0.72, -1.15), (0.85, 0.40, 1.5))
    elif k == 20:
        # ЭП3 · двое на пледе: дуэт вымешивания
        sky = sky_img("room", (96, 84, 76), (128, 112, 100))
        grid = False
        kn1 = t if 2.0 < t < 6.5 else None
        kn2 = t + 1.1 if 3.0 < t < 7.5 else None
        lie = smooth(7.5, 9.0, t)
        bl = 0.4 if (t % 4.3) < 0.5 else 1.0
        P = dict(x=0.0, z=2.55, yaw=math.pi*0.80, walk=None, sit=1.0 - 0.6*lie, crouch=0.5*lie,
                 knead=kn1, pitch=0.10*lie,
                 head_pitch=0.10*(1 if kn1 else 0)*math.sin(t*6.0) + 0.12*lie,
                 head_yaw=0.15*math.sin(t*0.6), tail_t=t*0.5, blink=bl, painted=True,
                 lift=0.03 - 0.02*lie, ear_tw=0.35 if 9.2 < t < 9.6 else 0.0)
        F = dict(x=0.62, z=2.72, yaw=math.pi*1.15, walk=None, sit=1.0 - 0.6*lie, crouch=0.5*lie,
                 knead=kn2, pitch=0.10*lie,
                 head_pitch=0.10*(1 if kn2 else 0)*math.sin(t*6.0 + 1.1) + 0.12*lie,
                 head_yaw=0.15*math.sin(t*0.5 + 2.0), tail_t=t*0.5 + 1.3, blink=bl, black=True,
                 lift=0.03 - 0.02*lie)
        shadow = (0.3, 2.6)
        faces += quad((-3.2, 0, 4.2), (3.2, 0, 4.2), (3.2, 3.2, 4.2), (-3.2, 3.2, 4.2), (134, 118, 104))
        faces += quad((-3.2, 0, 0.4), (-3.2, 3.2, 0.4), (-3.2, 3.2, 4.2), (-3.2, 0, 4.2), (120, 104, 92))
        faces += quad((-3.2, 0.0, 0.4), (3.2, 0.0, 0.4), (3.2, 0.0, 4.2), (-3.2, 0.0, 4.2), (106, 94, 86))
        faces += quad((-0.75, 1.15, 4.15), (0.75, 1.15, 4.15), (0.75, 2.25, 4.15), (-0.75, 2.25, 4.15), (206, 217, 233), True)
        faces += box((0, 1.7, 4.10), (1.66, 0.10, 0.08), (230, 226, 218)) + box((0, 1.15, 4.10), (1.66, 0.10, 0.08), (230, 226, 218))
        faces += box((0, 1.70, 4.10), (0.08, 1.2, 0.08), (230, 226, 218))
        for sgn in (-1, 1):
            swy = 0.05*math.sin(t*1.4 + sgn)
            faces += [([( sgn*0.72, 1.18, 4.12), (sgn*0.72, 2.22, 4.12), (sgn*0.72 - 0.16 + swy, 2.22, 4.12), (sgn*0.72 - 0.20 + swy, 1.18, 4.12)], (176, 96, 92), False)]
        for i in range(9):
            fx2 = -0.66 + i*0.165
            fy2 = 2.2 - ((t*0.35 + i*0.23) % 1.0)
            faces += [([(fx2-0.015, fy2, 4.14), (fx2+0.015, fy2, 4.14), (fx2+0.015, fy2+0.03, 4.14), (fx2-0.015, fy2+0.03, 4.14)], (250, 252, 255), True)]
        faces += box((0, 0.38, 3.80), (1.35, 0.72, 0.14), (216, 216, 210))
        for i in range(5):
            faces += box((-0.52 + i*0.26, 0.38, 3.70), (0.07, 0.66, 0.06), (204, 204, 198))
        faces += box((0.3, 0.05, 2.6), (1.35, 0.10, 0.95), (152, 72, 70))
        faces += box((0.72, 0.11, 2.32), (0.45, 0.05, 0.35), (168, 86, 82))
        faces += box((-1.7, 0.8, 3.5), (0.05, 1.6, 0.05), (70, 66, 62))
        faces += [(q, (250, 220, 160), True) for q, c, e in box((-1.7, 1.72, 3.5), (0.36, 0.30, 0.36), (250, 220, 160))]
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.68, 0.52, 0.8), (0.3, 0.36, 2.6))
        else:
            cam = make_cam((1.25, 0.52, 0.7), (0.3, 0.34, 2.6))
    elif k == 21:
        # ЭП3 · финал: из домика торчит два довольных хвоста
        sky = sky_img("night4", (18, 22, 36), (54, 60, 84))
        snow = True
        glow = 0.75 + 0.25*math.sin(t*1.3)
        P = dict(x=0.52, z=2.12, yaw=0.0, walk=None, crouch=1.0, tail_t=t*2.2, painted=True,
                 blink=blink(t), head_yaw=0.0, head_pitch=0.0)
        F = dict(x=0.70, z=2.16, yaw=0.0, walk=None, crouch=1.0, tail_t=t*2.2 + 1.3, black=True,
                 blink=blink(t + 1.1), head_yaw=0.0, head_pitch=0.0)
        shadow = None
        faces += box((0, 1.5, 3.35), (6.4, 3.0, 0.3), (74, 66, 62))
        faces += box((-1.3, 1.0, 3.16), (0.95, 2.0, 0.1), (58, 46, 38))
        faces += box((-1.3, 0.06, 2.95), (1.1, 0.12, 0.5), (66, 58, 52))
        faces += cat_house(0.6, 2.2, 0.0, 1.0, glow=glow, night=True, snow_roof=smooth(0, 9, t))
        faces += pigeon_faces(0.6 + 0.30*math.sin(t*0.22), 2.35, math.pi*0.9 + 0.3*math.sin(t*0.3),
                              t, fly=0.0, peck=(0.5+0.5*math.sin(t*4.0))*(1 if 4.0 < t < 7.0 else 0), scale=0.8, y=0.98)
        faces += pigeon_faces(-0.05, 2.35, math.pi*0.6, t+1.3, fly=smooth(8.0, 9.0, t), peck=0.0, scale=0.75)
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (60, 54, 50))
        faces += box((2.9, 1.5, 1.4), (0.08, 3.0, 0.08), (64, 62, 66)) + box((2.9, 3.05, 1.4), (0.5, 0.14, 0.3), (250, 232, 178))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.5, 0.52, -1.55), (0.6, 0.40, 2.0))
        else:
            cam = make_cam((0.15 + 0.25*smooth(0, 12, t), 0.55, -1.85), (0.6, 0.42, 2.0))
    elif k == 22:
        # ЭП3Ч2 · утро: друг лежит на месте Бориса
        sky = sky_img("room", (96, 84, 76), (128, 112, 100))
        grid = False
        bl = 0.4 if (t % 4.7) < 0.5 else 1.0
        F = dict(x=0.3, z=2.6, yaw=math.pi*0.9, walk=None, crouch=1.0, pitch=0.15,
                 head_pitch=0.10 + 0.06*math.sin(t*0.9), head_yaw=0.2*math.sin(t*0.5),
                 tail_t=t*0.4, blink=bl, black=True, lift=0.05)
        P = dict(x=-0.55, z=2.35, yaw=0.9, walk=None,
                 head_yaw=0.3*math.sin(t*0.8), head_pitch=0.10,
                 tail_t=t*1.2, blink=blink(t), painted=True,
                 ear_tw=0.4 if 5.2 < t < 5.6 else 0.0)
        shadow = (-0.55, 2.35)
        faces += quad((-3.2, 0, 4.2), (3.2, 0, 4.2), (3.2, 3.2, 4.2), (-3.2, 3.2, 4.2), (134, 118, 104))
        faces += quad((-3.2, 0, 0.4), (-3.2, 3.2, 0.4), (-3.2, 3.2, 4.2), (-3.2, 0, 4.2), (120, 104, 92))
        faces += quad((-3.2, 0.0, 0.4), (3.2, 0.0, 0.4), (3.2, 0.0, 4.2), (-3.2, 0.0, 4.2), (106, 94, 86))
        faces += quad((-0.75, 1.15, 4.15), (0.75, 1.15, 4.15), (0.75, 2.25, 4.15), (-0.75, 2.25, 4.15), (206, 217, 233), True)
        faces += box((0, 1.7, 4.10), (1.66, 0.10, 0.08), (230, 226, 218)) + box((0, 1.15, 4.10), (1.66, 0.10, 0.08), (230, 226, 218))
        faces += box((0, 1.70, 4.10), (0.08, 1.2, 0.08), (230, 226, 218))
        for sgn in (-1, 1):
            swy = 0.05*math.sin(t*1.4 + sgn)
            faces += [([( sgn*0.72, 1.18, 4.12), (sgn*0.72, 2.22, 4.12), (sgn*0.72 - 0.16 + swy, 2.22, 4.12), (sgn*0.72 - 0.20 + swy, 1.18, 4.12)], (176, 96, 92), False)]
        faces += box((0, 0.38, 3.80), (1.35, 0.72, 0.14), (216, 216, 210))
        for i in range(5):
            faces += box((-0.52 + i*0.26, 0.38, 3.70), (0.07, 0.66, 0.06), (204, 204, 198))
        faces += box((0.2, 0.05, 2.6), (1.35, 0.10, 0.95), (152, 72, 70))
        faces += box((0.62, 0.11, 2.32), (0.45, 0.05, 0.35), (168, 86, 82))
        faces += box((-1.7, 0.8, 3.5), (0.05, 1.6, 0.05), (70, 66, 62))
        faces += [(q, (250, 220, 160), True) for q, c, e in box((-1.7, 1.72, 3.5), (0.36, 0.30, 0.36), (250, 220, 160))]
        cf, cl = cat_faces(F); faces += cf; lines += cl
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.6, 0.55, 0.75), (0.0, 0.34, 2.6))
        else:
            cam = make_cam((1.25, 0.55, 0.65), (0.0, 0.32, 2.6))
    elif k == 23:
        # ЭП3Ч2 · завтрак: миска Бориса — половина, миска друга — полная и чужая
        sky = sky_img("dawn4", (72, 76, 84), (152, 154, 157))
        eat = 1.0 if 2.0 < t < 8.0 else 0.0
        glance = 1.0 if 8.5 < t < 10.5 else 0.0
        F = dict(x=0.75, z=1.55, yaw=math.pi*1.15, walk=None, sit=1.0,
                 head_pitch=0.38*eat*abs(math.sin(t*4.0)) - 0.10*glance,
                 head_yaw=-0.5*glance, tail_t=t*1.6, blink=blink(t + 0.9), black=True)
        P = dict(x=-0.35, z=1.6, yaw=0.8, walk=None,
                 head_pitch=0.35 - 0.10*math.sin(t*0.7), head_yaw=0.2*math.sin(t*0.6),
                 tail_t=t*1.1, blink=blink(t), painted=True,
                 ear_tw=0.4 if 6.5 < t < 6.9 else 0.0)
        shadow = (-0.35, 1.6)
        faces += box((0, 1.5, 3.35), (6.4, 3.0, 0.3), (128, 112, 100))
        faces += box((-1.3, 1.0, 3.16), (0.95, 2.0, 0.1), (92, 70, 54))
        faces += box((-1.3, 0.06, 2.95), (1.1, 0.12, 0.5), (110, 96, 84))
        faces += cat_house(0.6, 2.2, 0.0, 1.0, glow=0.35)
        faces += box((-0.15, 0.05, 1.35), (0.16, 0.06, 0.16), (168, 60, 58))
        faces += box((-0.15, 0.085, 1.35), (0.11, 0.02, 0.11), (60, 48, 44))
        faces += box((0.55, 0.08, 1.30), (0.16, 0.10, 0.16), (168, 60, 58))
        faces += box((0.55, 0.14, 1.30), (0.12, 0.04, 0.12), (150, 104, 60))
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (112, 98, 88))
        cf, cl = cat_faces(F); faces += cf; lines += cl
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.2, 0.6, -0.9), (0.2, 0.35, 1.4))
        else:
            cam = make_cam((1.9, 0.75, -0.9), (0.2, 0.3, 1.5))
    elif k == 24:
        # ЭП3Ч2 · командная охота: друг чихает, голуби уходят с достоинством
        sky = sky_img("day4", (88, 102, 120), (170, 178, 188))
        snz = math.sin((t - 6.0)*10.0) if 6.0 < t < 6.7 else 0.0
        P = dict(x=0.3, z=1.2, yaw=0.0, walk=None, crouch=1.0,
                 head_pitch=0.20 + 0.10*math.sin(t*2.2), head_yaw=0.25*math.sin(t*1.3),
                 tail_t=t*2.4, blink=blink(t), painted=True,
                 ear_tw=0.5 if 3.5 < t < 3.9 else 0.0)
        F = dict(x=1.1, z=1.5, yaw=0.2, walk=None, crouch=0.6,
                 head_pitch=0.18 + 0.55*snz, head_yaw=0.15*math.sin(t*1.1),
                 tail_t=t*1.4 + 0.8, blink=blink(t + 0.5), black=True,
                 lift=0.05*abs(snz))
        shadow = (0.3, 1.2)
        fly = smooth(6.6, 7.4, t)
        for i, px in enumerate((-0.3, 0.15, 0.6)):
            faces += pigeon_faces(px, 2.6 + 0.1*(i % 2), math.pi + 0.2*math.sin(t*0.4 + i),
                                  t + i*0.6, fly=fly, peck=(0.5 + 0.5*math.sin(t*3.2 + i*2.0))*(1 - fly), scale=0.85)
        if t > 7.5:
            faces += box((0.30, 0.62, 1.02), (0.025, 0.025, 0.025), (214, 186, 140))
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (112, 98, 88))
        faces += box((3.2, 1.4, 2.0), (1.8, 2.8, 2.2), (120, 106, 96))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.6, 0.65, -0.8), (0.6, 0.35, 2.0))
        else:
            cam = make_cam((2.0, 0.8, -0.6), (0.6, 0.3, 2.0))
    elif k == 25:
        # ЭП3Ч2 · вечер: плед один, котов двое, хвост по лицу
        sky = sky_img("room", (96, 84, 76), (128, 112, 100))
        grid = False
        sweep = math.sin(t*1.1)
        bl = 0.3 if sweep > 0.85 else (0.5 if (t % 5.1) < 0.5 else 1.0)
        P = dict(x=0.1, z=2.55, yaw=math.pi*0.85, walk=None, crouch=1.0, pitch=0.05,
                 head_yaw=0.35*sweep, head_pitch=0.10,
                 tail_t=t*0.3, blink=bl, painted=True, lift=0.03)
        F = dict(x=0.55, z=2.75, yaw=math.pi*1.25, walk=None, crouch=1.0, pitch=0.05,
                 head_pitch=0.12, head_yaw=0.15*math.sin(t*0.6),
                 tail_t=t*1.1, blink=blink(t + 1.4), black=True, lift=0.03)
        shadow = (0.3, 2.65)
        faces += quad((-3.2, 0, 4.2), (3.2, 0, 4.2), (3.2, 3.2, 4.2), (-3.2, 3.2, 4.2), (124, 108, 96))
        faces += quad((-3.2, 0, 0.4), (-3.2, 3.2, 0.4), (-3.2, 3.2, 4.2), (-3.2, 0, 4.2), (110, 94, 84))
        faces += quad((-3.2, 0.0, 0.4), (3.2, 0.0, 0.4), (3.2, 0.0, 4.2), (-3.2, 0.0, 4.2), (96, 84, 78))
        faces += quad((-0.75, 1.15, 4.15), (0.75, 1.15, 4.15), (0.75, 2.25, 4.15), (-0.75, 2.25, 4.15), (186, 197, 213), True)
        faces += box((0, 1.7, 4.10), (1.66, 0.10, 0.08), (230, 226, 218)) + box((0, 1.15, 4.10), (1.66, 0.10, 0.08), (230, 226, 218))
        faces += box((0, 1.70, 4.10), (0.08, 1.2, 0.08), (230, 226, 218))
        for sgn in (-1, 1):
            swy = 0.05*math.sin(t*1.4 + sgn)
            faces += [([( sgn*0.72, 1.18, 4.12), (sgn*0.72, 2.22, 4.12), (sgn*0.72 - 0.16 + swy, 2.22, 4.12), (sgn*0.72 - 0.20 + swy, 1.18, 4.12)], (176, 96, 92), False)]
        faces += box((0, 0.38, 3.80), (1.35, 0.72, 0.14), (216, 216, 210))
        for i in range(5):
            faces += box((-0.52 + i*0.26, 0.38, 3.70), (0.07, 0.66, 0.06), (204, 204, 198))
        faces += box((0.3, 0.05, 2.6), (1.45, 0.10, 1.0), (152, 72, 70))
        faces += box((-1.7, 0.8, 3.5), (0.05, 1.6, 0.05), (70, 66, 62))
        faces += [(q, (250, 220, 160), True) for q, c, e in box((-1.7, 1.72, 3.5), (0.36, 0.30, 0.36), (250, 220, 160))]
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.6, 0.5, 0.8), (0.3, 0.32, 2.6))
        else:
            cam = make_cam((1.2, 0.5, 0.7), (0.3, 0.3, 2.6))
    elif k == 26:
        # ЭП3Ч2 · финал: двое на коньке смотрят на город
        sky = sky_img("night4", (18, 22, 36), (54, 60, 84))
        snow = True
        glow = 0.6 + 0.2*math.sin(t*1.1)
        P = dict(x=0.6, z=1.95, yaw=math.pi*0.5, walk=None, sit=1.0, lift=0.99,
                 head_yaw=0.25*math.sin(t*0.5), head_pitch=0.05,
                 tail_t=t*0.9, blink=blink(t), painted=True)
        F = dict(x=0.6, z=2.45, yaw=math.pi*0.5, walk=None, sit=1.0, lift=0.99,
                 head_yaw=-0.25*math.sin(t*0.4 + 1.0), head_pitch=0.05,
                 tail_t=t*0.9 + 1.2, blink=blink(t + 0.8), black=True)
        shadow = None
        faces += box((0, 1.5, 3.35), (6.4, 3.0, 0.3), (74, 66, 62))
        faces += box((-1.3, 1.0, 3.16), (0.95, 2.0, 0.1), (58, 46, 38))
        faces += box((-1.3, 0.06, 2.95), (1.1, 0.12, 0.5), (66, 58, 52))
        faces += cat_house(0.6, 2.2, 0.0, 1.0, glow=glow, night=True, snow_roof=0.6)
        faces += pigeon_faces(0.0, 1.2, 0.4, t, fly=0.0, peck=0.0, scale=0.8)
        faces += pigeon_faces(1.3, 1.3, -0.3, t + 1.1, fly=0.0, peck=0.0, scale=0.75)
        faces += box((-3.4, 1.3, 1.0), (2.2, 2.6, 2.6), (60, 54, 50))
        faces += box((2.9, 1.5, 1.4), (0.08, 3.0, 0.08), (64, 62, 66)) + box((2.9, 3.05, 1.4), (0.5, 0.14, 0.3), (250, 232, 178))
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((2.4, 1.15, 0.4), (0.6, 1.0, 2.2))
        else:
            cam = make_cam((2.9, 1.15, 0.1), (0.6, 1.0, 2.2))
    elif k == 27:
        # ЭП4Ч3 · сумерки: коты идут по дорожке к дому человека
        sky = sky_img("dusk_h", (54, 46, 78), (226, 138, 92))
        grid = False
        zp = -2.6 + 0.22 * min(t, 6.0); zf = -3.3 + 0.22 * min(t, 6.0)
        P = dict(x=-0.55, z=zp, yaw=0.12, walk=t * 0.5 if t < 6.5 else None, sit=None if t < 6.5 else 1.0,
                 head_yaw=0.12 * math.sin(t * 0.8) + 0.5 * smooth(2, 4, t) * (1 - smooth(4.5, 6, t)),
                 tail_t=t * 0.9, blink=blink(t), painted=True)
        F = dict(x=-1.05, z=zf, yaw=0.12, walk=t * 0.5 + 0.5 if t < 6.5 else None, sit=None if t < 6.5 else 1.0,
                 head_yaw=-0.08, tail_t=t * 0.9 + 1.4, blink=blink(t + 1.1), black=True)
        shadow = None
        if 2.0 < t < 5.0:
            lx, ly = -1.5 + 0.6 * (t - 2.0), 2.6 - 0.85 * (t - 2.0)
            sq = 0.25 + 0.75 * abs(math.sin(t * 5.0))
            faces += quad((lx - 0.09, ly - 0.12 * sq, 0.9), (lx + 0.09, ly - 0.12 * sq, 0.9),
                          (lx + 0.09, ly + 0.12 * sq, 0.9), (lx - 0.09, ly + 0.12 * sq, 0.9), (238, 232, 214))
        elif t >= 5.0:
            faces += quad((0.06, 0.014, -2.0), (0.34, 0.014, -2.0), (0.34, 0.014, -1.8), (0.06, 0.014, -1.8), (238, 232, 214))
            faces += quad((0.10, 0.016, -1.96), (0.30, 0.016, -1.96), (0.30, 0.016, -1.93), (0.10, 0.016, -1.93), (190, 90, 80))
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (96, 102, 80))
        faces += quad((-40, 0.003, -30), (40, 0.003, -30), (40, 0.003, -12), (-40, 0.003, -12), (90, 100, 76))
        faces += quad((-20, 0.005, -14), (20, 0.005, -14), (20, 0.005, -8), (-20, 0.005, -8), (88, 100, 72))
        faces += quad((-16, 0.004, -9), (-5, 0.004, -9), (-5, 0.004, -1), (-16, 0.004, -1), (86, 98, 70))
        faces += quad((4, 0.004, -8), (15, 0.004, -8), (15, 0.004, -1), (4, 0.004, -1), (106, 114, 88))
        faces += quad((-18, 0.004, 1), (-6, 0.004, 1), (-6, 0.004, 12), (-18, 0.004, 12), (106, 114, 88))
        faces += quad((5, 0.004, 2), (17, 0.004, 2), (17, 0.004, 13), (5, 0.004, 13), (86, 98, 70))
        faces += quad((-0.55 - 0.35, 0.010, zp - 0.25), (-0.55 + 0.35, 0.010, zp - 0.25),
                      (-0.55 + 0.35, 0.010, zp + 0.25), (-0.55 - 0.35, 0.010, zp + 0.25), (58, 62, 48))
        faces += quad((-1.05 - 0.35, 0.010, zf - 0.25), (-1.05 + 0.35, 0.010, zf - 0.25),
                      (-1.05 + 0.35, 0.010, zf + 0.25), (-1.05 - 0.35, 0.010, zf + 0.25), (58, 62, 48))
        faces += human_house(0, 6.0, 0.0, 1.0, night=False, glow=0.9, t=t)
        faces += pigeon_faces(2.7, 1.12, 1.6, t, fly=0.0, peck=0.0, scale=0.8)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((-1.5, 0.85, -5.6), (0.1, 2.3, 4.6))
        else:
            cam = make_cam((-2.3, 0.9, -5.8), (0.1, 2.3, 4.6))
    elif k == 28:
        # ЭП4Ч3 · дверь открыта: тёплый проём, коробка, рука зовёт
        sky = sky_img("dusk_h2", (44, 38, 66), (196, 116, 84))
        grid = False
        P = dict(x=0.1, z=-1.5, yaw=math.pi, walk=None, sit=1.0,
                 head_yaw=0.1 * math.sin(t * 0.9), head_pitch=-0.10,
                 tail_t=t * 0.8, blink=blink(t), painted=True)
        snz = 1.0 if 6.0 < t < 6.5 else 0.0
        F = dict(x=0.85, z=-2.2, yaw=math.pi * 0.9, walk=None, sit=1.0,
                 head_yaw=-0.12, head_pitch=-0.08 + 0.55 * snz, tail_t=t * 0.8 + 1.1, blink=blink(t + 0.7), black=True)
        if 6.05 < t < 6.8:
            pr = 0.05 + 0.16 * (t - 6.05)
            for pj, (px, py) in enumerate(((0.52, 1.05), (0.40, 1.15), (0.30, 0.95))):
                if t > 6.05 + pj * 0.12:
                    faces += puff_ball(px, py, -2.45, pr)
        shadow = (0.3, -1.7)
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (168, 132, 108))
        faces += quad((-20, 0.005, -16), (20, 0.005, -16), (20, 0.005, -9), (-20, 0.005, -9), (112, 116, 84))
        faces += quad((-16, 0.004, -8), (-4, 0.004, -8), (-4, 0.004, 2), (-16, 0.004, 2), (104, 108, 78))
        faces += quad((4, 0.004, -8), (16, 0.004, -8), (16, 0.004, 2), (4, 0.004, 2), (92, 98, 70))
        for i in range(4):
            z0 = -2.75 - i * 0.85
            faces += quad((-0.95, 0.012, z0), (0.95, 0.012, z0), (0.95, 0.012, z0 - 0.62), (-0.95, 0.012, z0 - 0.62), (186, 180, 170))
        faces += human_house(0, 2.6, 0.0, 1.0, night=False, glow=1.0, t=t, door_open=True)
        faces += quad((-0.55, 0.012, 0.5), (0.55, 0.012, 0.5), (1.5, 0.012, -2.4), (-1.5, 0.012, -2.4), (250, 208, 130), True)
        faces += quad((0.1 - 0.35, 0.016, -1.5 - 0.25), (0.1 + 0.35, 0.016, -1.5 - 0.25),
                      (0.1 + 0.35, 0.016, -1.5 + 0.25), (0.1 - 0.35, 0.016, -1.5 + 0.25), (150, 120, 60))
        faces += quad((0.85 - 0.35, 0.016, -2.2 - 0.25), (0.85 + 0.35, 0.016, -2.2 - 0.25),
                      (0.85 + 0.35, 0.016, -2.2 + 0.25), (0.85 - 0.35, 0.016, -2.2 + 0.25), (150, 120, 60))
        faces += box((0 + 0.05 * smooth(6, 6.6, t), 0.35, 1.05), (1.0, 0.5, 0.8), (176, 132, 92))
        faces += quad((-0.4, 0.61, 0.7), (0.4, 0.61, 0.7), (0.4, 0.61, 1.4), (-0.4, 0.61, 1.4), (226, 150, 160))
        faces += hand2_faces(0.42, 1.32, 0.80, yaw=math.pi, s=1.1, curl=0.32, beckon=0.18, t=t, side=1)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.9, 1.0, -4.4), (0.0, 1.5, 0.8))
        else:
            cam = make_cam((1.7, 1.05, -4.6), (0.0, 1.5, 0.8))
    elif k == 29:
        # ЭП4Ч3 · гостиная: ковёр, диван, миски, рука гладит
        sky = sky_img("room_h", (96, 82, 70), (130, 112, 98))
        grid = False
        pet = 0.05 * math.sin(t * 4.2) * (0.0 if 8.0 < t < 8.6 else 1.0)
        P = dict(x=-0.2, z=2.3, yaw=math.pi * 0.3, walk=None, sit=1.0,
                 head_yaw=0.15 * math.sin(t * 0.7), head_pitch=0.20,
                 tail_t=t * 0.7, blink=blink(t), painted=True)
        F = dict(x=-1.5, z=3.45, yaw=math.pi * 0.95, walk=None, sit=1.0,
                 head_yaw=-0.25 * math.sin(t * 0.5), tail_t=t * 1.0 + 0.8, blink=blink(t + 1.3), black=True, lift=1.10)
        shadow = (1.4, 2.4)
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (172, 136, 100))
        for i in range(7):
            faces += quad((-3.4 + i * 0.97, 0.006, 0.2), (-3.4 + i * 0.97 + 0.48, 0.006, 0.2),
                          (-3.4 + i * 0.97 + 0.48, 0.006, 4.4), (-3.4 + i * 0.97, 0.006, 4.4), (154, 120, 88))
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 3.2, 4.4), (-3.4, 3.2, 4.4), (218, 200, 176))
        faces += quad((-3.4, 0, 0.2), (-3.4, 3.2, 0.2), (-3.4, 3.2, 4.4), (-3.4, 0, 4.4), (206, 188, 164))
        faces += box((-3.36, 0.12, 2.3), (0.08, 0.24, 4.2), (238, 232, 222))
        faces += box((0, 0.12, 4.36), (6.8, 0.24, 0.08), (238, 232, 222))
        faces += quad((-1.3, 0.012, 1.4), (1.3, 0.012, 1.4), (1.3, 0.012, 3.2), (-1.3, 0.012, 3.2), (152, 98, 90))
        faces += quad((-1.0, 0.016, 1.7), (1.0, 0.016, 1.7), (1.0, 0.016, 2.9), (-1.0, 0.016, 2.9), (176, 120, 110))
        faces += quad((-0.6, 0.020, 2.0), (0.6, 0.020, 2.0), (0.6, 0.020, 2.6), (-0.6, 0.020, 2.6), (198, 148, 134))
        faces += box((1.2, 1.75, 4.34), (1.7, 1.5, 0.12), (246, 244, 238))
        faces += quad((0.45, 1.1, 4.27), (1.95, 1.1, 4.27), (1.95, 2.4, 4.27), (0.45, 2.4, 4.27), (168, 200, 228), True)
        faces += box((1.2, 1.75, 4.24), (0.07, 1.5, 0.06), (246, 244, 238))
        faces += box((1.2, 1.75, 4.24), (1.7, 0.07, 0.06), (246, 244, 238))
        for sgn in (-1, 1):
            faces += box((1.2 + sgn * 1.15, 1.75, 4.18), (0.36, 2.0, 0.28), (178, 98, 94))
        faces += box((1.2, 0.5, 4.16), (1.5, 0.8, 0.14), (216, 216, 210))
        for i in range(5):
            faces += box((0.66 + i * 0.27, 0.5, 4.06), (0.1, 0.7, 0.1), (200, 200, 194))
        faces += box((-1.6, 0.55, 3.5), (2.4, 0.7, 1.1), (104, 132, 128))
        faces += box((-1.6, 1.15, 3.98), (2.4, 0.9, 0.26), (104, 132, 128))
        for sgn in (-1, 1):
            faces += box((-1.6 + sgn * 1.32, 0.85, 3.5), (0.26, 0.5, 1.1), (92, 118, 114))
        faces += box((-2.15, 1.01, 3.42), (1.0, 0.22, 0.9), (122, 150, 146))
        faces += box((-1.05, 1.01, 3.42), (1.0, 0.22, 0.9), (122, 150, 146))
        faces += box((-1.6, 0.35, 2.25), (1.2, 0.1, 0.7), (140, 108, 78))
        for lx, lz in ((-2.1, 1.95), (-1.1, 1.95), (-2.1, 2.55), (-1.1, 2.55)):
            faces += box((lx, 0.15, lz), (0.08, 0.3, 0.08), (120, 88, 62))
        fall = smooth(8, 8.5, t)
        if t < 8.5:
            faces += box((-1.6 - 0.12 * fall, 0.46 - 0.36 * fall, 2.25), (0.16, 0.12, 0.16), (190, 60, 55))
        else:
            faces += box((-1.74, 0.10, 2.25), (0.12, 0.16, 0.16), (190, 60, 55))
            for kx, kz in ((-1.62, 2.14), (-1.84, 2.32), (-1.70, 2.40)):
                faces += box((kx, 0.04, kz), (0.04, 0.04, 0.04), (150, 105, 60))
        faces += box((2.6, 0.6, 2.6), (0.7, 1.0, 1.6), (140, 108, 78))
        faces += box((2.6, 1.14, 2.6), (0.78, 0.08, 1.7), (120, 88, 62))
        faces += box((2.6, 1.29, 2.15), (0.5, 0.22, 0.5), (190, 60, 55))
        faces += box((2.6, 1.37, 2.15), (0.36, 0.1, 0.36), (150, 105, 60))
        faces += box((2.6, 1.29, 3.05), (0.5, 0.22, 0.5), (70, 110, 150))
        faces += box((2.6, 1.37, 3.05), (0.36, 0.1, 0.36), (150, 105, 60))
        faces += box((-1.8, 2.2, 4.28), (2.0, 0.08, 0.3), (140, 108, 78))
        for i, bc in enumerate(((200, 90, 80), (90, 120, 160), (220, 170, 80), (110, 150, 110), (170, 110, 160))):
            bx = -2.5 + i * 0.35
            faces += box((bx, 2.42, 4.28), (0.22, 0.36, 0.24), bc)
            faces += quad((bx - 0.07, 2.46, 4.155), (bx + 0.07, 2.46, 4.155), (bx + 0.07, 2.50, 4.155), (bx - 0.07, 2.50, 4.155), (238, 232, 214))
            faces += quad((bx - 0.05, 2.34, 4.155), (bx + 0.05, 2.34, 4.155), (bx + 0.05, 2.365, 4.155), (bx - 0.05, 2.365, 4.155), (238, 232, 214))
        faces += box((-3.1, 1.0, 1.0), (0.08, 2.0, 0.08), (70, 66, 62))
        faces += [(q, (246, 226, 170), True) for q, c, e in loft([octa(2.05, 0, 0.42), octa(2.35, 0, 0.22)], (246, 226, 170))] if False else []
        faces += [([(-3.1 - 0.34, 2.0, 1.0 - 0.34), (-3.1 + 0.34, 2.0, 1.0 - 0.34), (-3.1 + 0.34, 2.0, 1.0 + 0.34), (-3.1 - 0.34, 2.0, 1.0 + 0.34)], (246, 226, 170), True)]
        faces += [([(-3.1 - 0.22, 2.42, 1.0 - 0.22), (-3.1 + 0.22, 2.42, 1.0 - 0.22), (-3.1 + 0.22, 2.42, 1.0 + 0.22), (-3.1 - 0.22, 2.42, 1.0 + 0.22)], (246, 226, 170), True)]
        faces += hand2_faces(-0.1, 1.10 + pet, 2.3, yaw=math.pi * 0.1, s=0.85, curl=0.95, t=t, side=1, pitch=-1.0)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.15, 1.05, 0.5), (-0.45, 0.8, 3.1))
        else:
            cam = make_cam((0.95, 1.1, 0.4), (-0.45, 0.8, 3.1))
    elif k == 30:
        # ЭП4Ч3 · вечер на диване: плед, человек с книгой
        sky = sky_img("room_h2", (74, 62, 56), (104, 88, 78))
        grid = False
        sweep = math.sin(t * 1.0)
        P = dict(x=-2.15, z=3.45, yaw=math.pi * 0.8, walk=None, crouch=1.0, pitch=0.04,
                 head_yaw=0.3 * sweep, head_pitch=0.08, tail_t=t * 0.3, blink=blink(t), painted=True, lift=0.99)
        F = dict(x=-0.28, z=3.5, yaw=math.pi * 1.15, walk=None, knead=t, crouch=1.0, pitch=0.06,
                 head_pitch=0.14, head_yaw=0.1 * math.sin(t * 0.6), tail_t=t * 1.1,
                 blink=blink(t + 1.4), black=True, lift=1.19)
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (150, 118, 88))
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 3.2, 4.4), (-3.4, 3.2, 4.4), (196, 178, 156))
        faces += quad((-3.4, 0, 0.2), (-3.4, 3.2, 0.2), (-3.4, 3.2, 4.4), (-3.4, 0, 4.4), (186, 168, 148))
        faces += box((-3.36, 0.12, 2.3), (0.08, 0.24, 4.2), (226, 220, 210))
        faces += box((1.2, 1.75, 4.34), (1.7, 1.5, 0.12), (236, 232, 224))
        faces += quad((0.45, 1.1, 4.27), (1.95, 1.1, 4.27), (1.95, 2.4, 4.27), (0.45, 2.4, 4.27), (30, 34, 58), True)
        faces += [([(1.05, 1.7, 4.25), (1.25, 1.7, 4.25), (1.15, 1.9, 4.25)], (238, 234, 220), True)]
        for sgn in (-1, 1):
            faces += box((1.2 + sgn * 1.15, 1.75, 4.18), (0.36, 2.0, 0.28), (150, 82, 78))
        faces += box((-1.6, 0.55, 3.5), (2.4, 0.7, 1.1), (96, 122, 118))
        faces += box((-1.6, 1.15, 3.98), (2.4, 0.9, 0.26), (96, 122, 118))
        for sgn in (-1, 1):
            faces += box((-1.6 + sgn * 1.32, 0.85, 3.5), (0.26, 0.5, 1.1), (84, 110, 106))
        faces += quad((-2.7, 0.905, 2.98), (-0.5, 0.905, 2.98), (-0.5, 0.905, 4.0), (-2.7, 0.905, 4.0), (214, 168, 84))
        faces += quad((-2.7, 0.905, 2.98), (-0.5, 0.905, 2.98), (-0.5, 0.6, 3.1), (-2.7, 0.6, 3.1), (198, 152, 74))
        SW, SWD, PN, SK, HR = (128, 86, 74), (112, 74, 64), (70, 74, 96), (216, 180, 150), (52, 44, 40)
        faces += box((-0.95, 0.99, 3.5), (0.5, 0.18, 0.42), SW)          # таз на подушке
        faces += box((-0.95, 1.32, 3.52), (0.52, 0.55, 0.34), SW)        # торс
        faces += box((-0.95, 1.73, 3.5), (0.34, 0.34, 0.32), SK)         # голова (наклон к книге)
        faces += box((-0.95, 1.92, 3.52), (0.36, 0.1, 0.34), HR)         # волосы сверху
        faces += box((-0.95, 1.77, 3.66), (0.34, 0.22, 0.06), HR)         # волосы сзади
        for sgn in (-1, 1):
            faces += box((-0.95 + sgn * 0.075, 1.77, 3.335), (0.06, 0.05, 0.02), (240, 240, 235))  # белки
            faces += box((-0.95 + sgn * 0.075, 1.755, 3.325), (0.028, 0.032, 0.02), (46, 56, 66))   # зрачки (в книгу)
            faces += box((-0.95 + sgn * 0.075, 1.835, 3.335), (0.075, 0.02, 0.02), (70, 55, 45))   # брови
            faces += box((-0.95 + sgn * 0.17, 1.73, 3.5), (0.02, 0.07, 0.07), SK)                  # уши
        faces += box((-0.95, 1.71, 3.325), (0.035, 0.06, 0.03), (198, 158, 128))  # нос
        faces += box((-0.95, 1.635, 3.335), (0.09, 0.022, 0.02), (150, 88, 78))   # рот
        for sgn in (-1, 1):
            faces += box((-0.95 + sgn * 0.14, 0.98, 3.15), (0.16, 0.16, 0.55), PN)   # бёдра
            faces += box((-0.95 + sgn * 0.14, 0.62, 2.86), (0.14, 0.85, 0.14), PN)    # голени
            faces += box((-0.95 + sgn * 0.14, 0.06, 2.86), (0.14, 0.12, 0.3), (60, 50, 45))
            faces += box((-0.95 + sgn * 0.31, 1.38, 3.42), (0.12, 0.38, 0.14), SWD)  # плечи/руки
            faces += box((-0.95 + sgn * 0.24, 1.22, 3.1), (0.12, 0.12, 0.42), SW)    # предплечья
        dip = -0.05 * smooth(9, 9.4, t) * (1 - smooth(10.2, 10.8, t))
        faces += quad((-1.19, 1.26 + dip, 2.78), (-0.71, 1.26 + dip, 2.78), (-0.71, 1.58 + dip, 2.90), (-1.19, 1.58 + dip, 2.90), (150, 60, 48))
        faces += quad((-1.09, 1.44 + dip, 2.865), (-0.81, 1.44 + dip, 2.865), (-0.81, 1.48 + dip, 2.88), (-1.09, 1.48 + dip, 2.88), (238, 230, 210))
        faces += quad((-1.05, 1.36 + dip, 2.855), (-0.85, 1.36 + dip, 2.855), (-0.85, 1.385 + dip, 2.865), (-1.05, 1.385 + dip, 2.865), (238, 230, 210))
        faces += box((-0.95, 1.60 + dip, 2.90), (0.46, 0.03, 0.10), (238, 234, 222))
        faces += box((-1.21, 1.40 + dip, 2.84), (0.08, 0.14, 0.10), SK)
        faces += box((-0.69, 1.40 + dip, 2.84), (0.08, 0.14, 0.10), SK)
        tt = t % 4.0
        if tt < 0.5:
            kk = tt / 0.5
            faces += quad((-1.15, 1.60, 2.90), (-0.75, 1.60, 2.90),
                          (-0.75, 1.60 + 0.30 * math.sin(math.pi * kk), 2.90 - 0.14 * kk),
                          (-1.15, 1.60 + 0.30 * math.sin(math.pi * kk), 2.90 - 0.14 * kk), (246, 242, 230))
        if 9.0 < t < 10.2:
            faces += box((-0.55, 1.02, 3.28), (0.42, 0.1, 0.1), (40, 36, 40))
        faces += box((-3.1, 1.0, 1.0), (0.08, 2.0, 0.08), (70, 66, 62))
        faces += [([(-3.1 - 0.34, 2.0, 1.0 - 0.34), (-3.1 + 0.34, 2.0, 1.0 - 0.34), (-3.1 + 0.34, 2.0, 1.0 + 0.34), (-3.1 - 0.34, 2.0, 1.0 + 0.34)], (250, 230, 176), True)]
        faces += [([(-3.1 - 0.22, 2.42, 1.0 - 0.22), (-3.1 + 0.22, 2.42, 1.0 - 0.22), (-3.1 + 0.22, 2.42, 1.0 + 0.22), (-3.1 - 0.22, 2.42, 1.0 + 0.22)], (250, 230, 176), True)]
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((-0.85, 1.9, -1.2), (-0.9, 1.15, 3.5))
        else:
            cam = make_cam((-0.05, 1.95, -1.3), (-0.9, 1.15, 3.5))
    elif k == 31:
        # ЭП4Ч3 · ночь: дом светится, коты в окне, голубь на крыльце
        sky = sky_img("night_h", (14, 18, 32), (44, 50, 74))
        grid = False
        glow = 0.7 + 0.2 * math.sin(t * 1.2)
        shadow = None
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (40, 46, 40), True)
        faces += quad((-16, 0.004, -9), (-5, 0.004, -9), (-5, 0.004, 0), (-16, 0.004, 0), (34, 40, 34), True)
        faces += quad((4, 0.004, -8), (15, 0.004, -8), (15, 0.004, 0), (4, 0.004, 0), (46, 52, 44), True)
        faces += quad((-18, 0.004, 1), (-6, 0.004, 1), (-6, 0.004, 12), (-18, 0.004, 12), (46, 52, 44), True)
        faces += quad((5, 0.004, 2), (17, 0.004, 2), (17, 0.004, 13), (5, 0.004, 13), (34, 40, 34), True)
        faces += human_house(0, 6.0, 0.0, 1.0, night=True, glow=glow, t=t)
        wz = 6.0 - 2.26
        faces += box((-1.7, 1.42, wz), (0.42, 0.36, 0.1), (40, 36, 40))
        faces += [([(-1.86, 1.6, wz - 0.02), (-1.74, 1.6, wz - 0.02), (-1.8, 1.78, wz - 0.02)], (40, 36, 40), False)]
        faces += [([(-1.66, 1.6, wz - 0.02), (-1.54, 1.6, wz - 0.02), (-1.6, 1.78, wz - 0.02)], (40, 36, 40), False)]
        faces += box((1.7, 1.36, wz), (0.46, 0.28, 0.1), (40, 36, 40))
        faces += [([(1.5, 1.5, wz - 0.02), (1.62, 1.5, wz - 0.02), (1.56, 1.66, wz - 0.02)], (40, 36, 40), False)]
        faces += [([(1.78, 1.5, wz - 0.02), (1.9, 1.5, wz - 0.02), (1.84, 1.66, wz - 0.02)], (40, 36, 40), False)]
        if t < 7.5:
            faces += pigeon_faces(1.2, 3.30, math.pi, t, fly=smooth(6, 7.5, t) * 1.6, peck=0.0, scale=0.95, y=2.74)
        if t > 6.0:
            faces += box((1.2, 2.76, 3.30), (0.12, 0.03, 0.18), (238, 238, 232))
        Pb = dict(x=-2.2, z=-1.8, yaw=0.5, walk=None, sit=1.0,
                  head_yaw=0.2 * math.sin(t * 0.6) + 0.6 * smooth(6, 7.5, t), tail_t=t * 0.7,
                  blink=blink(t), painted=True)
        cfb, clb = cat_faces(Pb); faces += cfb; lines += clb
        faces += quad((-2.55, 0.010, -2.05), (-1.85, 0.010, -2.05), (-1.85, 0.010, -1.55), (-2.55, 0.010, -1.55), (26, 30, 24), True)
        faces += [([(-3.4, 5.2, 9.2), (-2.8, 5.2, 9.2), (-2.8, 5.8, 9.2), (-3.4, 5.8, 9.2)], (238, 236, 224), True)]
        for sx, sy in ((-4.2, 6.4), (-1.6, 7.2), (2.4, 6.8), (4.2, 7.6), (0.6, 8.2), (-0.8, 5.6)):
            faces += [([(sx, sy, 9.4), (sx + 0.09, sy, 9.4), (sx + 0.09, sy + 0.09, 9.4), (sx, sy + 0.09, 9.4)], (230, 230, 224), True)]
        if MODE == "shorts":
            cam = make_cam((-1.6, 1.0, -4.6), (0.1, 2.4, 4.8))
        else:
            cam = make_cam((-2.4, 1.1, -4.8), (0.1, 2.4, 4.8))
    elif k == 32:
        # ЭП4Ч4 · подоконник: охота теперь зрительский спорт
        sky = sky_img("room_h3", (96, 82, 70), (130, 112, 98))
        grid = False
        P = dict(x=-0.45, z=4.28, yaw=math.pi * 0.06, walk=None, sit=1.0,
                 head_yaw=0.25 * math.sin(t * 0.6), head_pitch=0.05,
                 tail_t=t * 0.8, blink=blink(t), painted=True, lift=0.86)
        shadow = None
        faces += quad((-3.0, 0, 1.6), (3.0, 0, 1.6), (3.0, 0, 4.4), (-3.0, 0, 4.4), (172, 136, 100))
        for i in range(6):
            faces += quad((-3.0 + i * 1.0, 0.006, 1.6), (-3.0 + i * 1.0 + 0.5, 0.006, 1.6),
                          (-3.0 + i * 1.0 + 0.5, 0.006, 4.4), (-3.0 + i * 1.0, 0.006, 4.4), (154, 120, 88))
        faces += quad((-3.0, 0, 4.4), (-1.25, 0, 4.4), (-1.25, 3.2, 4.4), (-3.0, 3.2, 4.4), (218, 200, 176))
        faces += quad((1.25, 0, 4.4), (3.0, 0, 4.4), (3.0, 3.2, 4.4), (1.25, 3.2, 4.4), (218, 200, 176))
        faces += quad((-1.25, 2.65, 4.4), (1.25, 2.65, 4.4), (1.25, 3.2, 4.4), (-1.25, 3.2, 4.4), (218, 200, 176))
        faces += quad((-1.25, 0, 4.4), (1.25, 0, 4.4), (1.25, 0.75, 4.4), (-1.25, 0.75, 4.4), (218, 200, 176))
        faces += quad((-3.0, 0, 1.6), (-3.0, 3.2, 1.6), (-3.0, 3.2, 4.4), (-3.0, 0, 4.4), (206, 188, 164))
        faces += quad((3.0, 0, 1.6), (3.0, 3.2, 1.6), (3.0, 3.2, 4.4), (3.0, 0, 4.4), (206, 188, 164))
        faces += box((-2.96, 0.12, 3.0), (0.08, 0.24, 2.8), (238, 232, 222))
        faces += box((2.96, 0.12, 3.0), (0.08, 0.24, 2.8), (238, 232, 222))
        faces += box((0, 0.8, 4.34), (2.5, 0.1, 0.12), (246, 244, 238))
        faces += box((0, 2.6, 4.34), (2.5, 0.1, 0.12), (246, 244, 238))
        faces += box((-1.2, 1.7, 4.34), (0.1, 1.9, 0.12), (246, 244, 238))
        faces += box((1.2, 1.7, 4.34), (0.1, 1.9, 0.12), (246, 244, 238))
        faces += quad((-2.3, 0.3, 5.3), (2.3, 0.3, 5.3), (2.3, 3.2, 5.3), (-2.3, 3.2, 5.3), (70, 150, 220), True)
        faces += quad((-2.3, 0.85, 4.46), (2.3, 0.85, 4.46), (2.3, 0.85, 5.3), (-2.3, 0.85, 5.3), (170, 140, 100), True)
        faces += box((0, 1.7, 4.24), (0.08, 1.9, 0.06), (246, 244, 238))
        faces += box((0, 1.7, 4.24), (2.5, 0.08, 0.06), (246, 244, 238))
        faces += box((0, 0.78, 4.30), (2.7, 0.14, 0.5), (246, 244, 238))
        faces += box((0, 0.72, 4.62), (2.5, 0.1, 0.26), (236, 232, 224))
        for sgn in (-1, 1):
            faces += box((sgn * 1.55, 1.7, 4.16), (0.42, 2.3, 0.3), (178, 98, 94))
        faces += box((0, 0.36, 4.14), (1.9, 0.6, 0.14), (216, 216, 210))
        for i in range(6):
            faces += box((-0.75 + i * 0.3, 0.36, 4.04), (0.09, 0.52, 0.1), (200, 200, 194))
        bp = 1.4 if 5.0 < t < 5.5 else (0.5 + 0.5 * math.sin(t * 2.2))
        faces += pigeon_faces(0.62, 4.72 + (0.15 if 5.5 < t < 6.1 else 0.0), math.pi, t, fly=0.0, peck=bp, scale=1.15, y=0.85)
        if 5.0 < t < 5.5:
            faces += puff_ball(0.62, 1.32, 4.40, 0.075, (250, 240, 190))
            faces += puff_ball(0.46, 1.18, 4.40, 0.055, (250, 240, 190))
            faces += puff_ball(0.78, 1.16, 4.40, 0.055, (250, 240, 190))
        faces += pigeon_faces(-0.98, 4.78, math.pi * 0.85 if t < 5.6 else math.pi * 0.35, t + 1.3, fly=0.0, peck=0.0, scale=1.1, y=0.85)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        if MODE == "shorts":
            cam = make_cam((0.0, 1.25, 1.7), (0.0, 1.35, 4.3))
        else:
            cam = make_cam((0.8, 1.3, 1.6), (0.0, 1.35, 4.3))
    elif k == 33:
        # ЭП5Ч1 · голубь-курьер приносит диск ИИ-игры
        sky = sky_img("day2", (100, 103, 110), (174, 176, 178))
        grid = False
        shadow = None
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (96, 102, 80))
        faces += quad((-16, 0.004, -9), (-5, 0.004, -9), (-5, 0.004, -1), (-16, 0.004, -1), (86, 98, 70))
        faces += quad((4, 0.004, -8), (15, 0.004, -8), (15, 0.004, -1), (4, 0.004, -1), (106, 114, 88))
        faces += quad((-0.55, 0.010, -3.5), (0.15, 0.010, -3.5), (0.15, 0.010, -3.0), (-0.55, 0.010, -3.0), (58, 62, 48))
        faces += quad((-1.15, 0.010, -3.7), (-0.45, 0.010, -3.7), (-0.45, 0.010, -3.2), (-1.15, 0.010, -3.2), (58, 62, 48))
        faces += human_house(0, 6.0, 0.0, 1.0, night=False, glow=0.9, t=t)
        land = smooth(0.0, 2.2, t)
        py = 2.3 * (1 - land) + 0.52 * land
        px = 0.6 + 0.25 * math.sin(t * 2.0) * (1 - land)
        if t < 2.2:
            faces += pigeon_faces(px, 3.0, math.pi, t, fly=py - 0.14, peck=0.0, scale=1.0)
            faces += box((px, py + 0.02, 2.84), (0.30, 0.03, 0.30), (214, 216, 222))
        else:
            spin = 1.6 * (1 - smooth(2.2, 3.6, t))
            faces += [([ry(q, spin, (0.6, 0.335, -2.70)) for q in ring], c, e, False)
                      for ring, c, e in box((0.6, 0.335, -2.70), (0.30, 0.03, 0.30), (214, 216, 222))]
            faces += [([ry(q, spin, (0.6, 0.365, -2.70)) for q in ring], c, e, False)
                      for ring, c, e in box((0.6, 0.365, -2.70), (0.16, 0.03, 0.16), (120, 190, 235))]
            bow = 0.5 * math.sin(smooth(3.4, 4.2, t) * math.pi)
            faces += pigeon_faces(1.2, 3.30, math.pi * 0.9, t, fly=0.0, peck=bow, scale=1.0, y=2.74)
        up = 1 - land
        P = dict(x=-0.2, z=-3.25, yaw=math.pi, walk=None, sit=1.0, head_pitch=-0.25 * up,
                 tail_t=t * 0.8, blink=blink(t))
        F = dict(x=-0.8, z=-3.45, yaw=math.pi * 1.1, walk=None, sit=1.0, head_pitch=-0.20 * up,
                 tail_t=t * 0.8 + 1.1, blink=blink(t + 0.7), black=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        cam = make_cam((0.2, 1.30, -6.4), (0, 0.85, 2.0))
    elif k == 34:
        # ЭП5Ч1 · кухня: ноутбук вспыхивает сам
        sky = sky_img("room_h", (96, 82, 70), (130, 112, 98))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (172, 136, 100))
        for i in range(7):
            faces += quad((-3.4 + i * 0.97, 0.006, 0.2), (-3.4 + i * 0.97 + 0.48, 0.006, 0.2),
                          (-3.4 + i * 0.97 + 0.48, 0.006, 4.4), (-3.4 + i * 0.97, 0.006, 4.4), (154, 120, 88))
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 3.2, 4.4), (-3.4, 3.2, 4.4), (218, 200, 176))
        faces += quad((-3.4, 0, 0.2), (-3.4, 3.2, 0.2), (-3.4, 3.2, 4.4), (-3.4, 0, 4.4), (206, 188, 164))
        faces += quad((3.4, 0, 0.2), (3.4, 3.2, 0.2), (3.4, 3.2, 4.4), (3.4, 0, 4.4), (206, 188, 164))
        faces += box((0, 0.72, 3.2), (1.8, 0.08, 1.0), (140, 108, 78))
        for lx, lz in ((-0.8, 2.78), (0.8, 2.78), (-0.8, 3.62), (0.8, 3.62)):
            faces += box((lx, 0.36, lz), (0.09, 0.72, 0.09), (120, 88, 62))
        faces += box((0, 0.78, 3.30), (0.64, 0.04, 0.44), (70, 74, 80))
        oa = 0.35 + 0.65 * smooth(0.8, 1.8, t)
        faces += [([(-0.31, 0.80, 3.50), (0.31, 0.80, 3.50), (0.31, 0.80 + 0.46 * oa, 3.46 - 0.10 * oa),
                    (-0.31, 0.80 + 0.46 * oa, 3.46 - 0.10 * oa)], (52, 56, 62), False)]
        gp = 0.75 + 0.25 * math.sin(t * 5.0)
        faces += [([(-0.27, 0.84, 3.485), (0.27, 0.84, 3.485),
                    (0.27, 0.84 + 0.40 * oa, 3.45 - 0.09 * oa), (-0.27, 0.84 + 0.40 * oa, 3.45 - 0.09 * oa)],
                   (int(90 * gp), int(170 * gp), int(220 * gp)), True)]
        for i in range(3):
            xx = -0.22 + 0.44 * ((t * 0.31 + i * 0.37) % 1.0)
            yy = 0.90 + 0.26 * oa * (0.4 + 0.3 * math.sin(t * 2.6 + i * 2.1))
            zz = 3.47 - 0.095 * oa
            faces += quad((xx - 0.035, yy, zz), (xx + 0.035, yy, zz), (xx + 0.035, yy + 0.05, zz),
                          (xx - 0.035, yy + 0.05, zz), (240, 220, 120), True)
        wob = 0.14 * math.sin(t * 9.0) * smooth(6.0, 6.2, t) * (1 - smooth(7.0, 8.0, t))
        faces += [([rz(q, wob, (0.72, 0.76, 3.0)) for q in ring], c, e, False)
                  for ring, c, e in box((0.72, 0.84, 3.0), (0.12, 0.16, 0.12), (190, 60, 55))]
        faces += box((-1.45, 0.44, 2.55), (0.52, 0.06, 0.52), (120, 88, 62))
        for lx, lz in ((-1.67, 2.33), (-1.23, 2.33), (-1.67, 2.77), (-1.23, 2.77)):
            faces += box((lx, 0.22, lz), (0.06, 0.44, 0.06), (120, 88, 62))
        faces += box((-1.45, 0.75, 2.31), (0.52, 0.60, 0.06), (120, 88, 62))
        P = dict(x=0.50, z=1.55, yaw=math.pi, walk=None, sit=1.0, head_pitch=-0.35,
                 tail_t=t * 0.9, blink=blink(t), painted=True)
        F = dict(x=-0.55, z=1.50, yaw=math.pi * 0.9, walk=None, sit=1.0, head_pitch=-0.30,
                 tail_t=t * 1.1, blink=blink(t + 1.2), black=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        cam = make_cam((0.0, 1.30, -0.5), (0, 0.95, 3.3))
    elif k == 35:
        # ЭП5Ч1 · студия: фон, тренога, кольцевой свет, хлопушка
        sky = sky_img("studio2", (128, 128, 132), (178, 178, 182))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.6), (-3.4, 0, 4.6), (150, 150, 154))
        faces += quad((-3.4, 0, 4.6), (3.4, 0, 4.6), (3.4, 3.2, 4.6), (-3.4, 3.2, 4.6), (246, 246, 244))
        faces += box((0, 3.10, 4.50), (2.6, 0.16, 0.16), (238, 238, 236))
        slip = 0.10 * math.sin(smooth(5.0, 5.8, t) * math.pi)
        for lx, rr in ((1.05, 0.14), (1.25, -0.14)):
            faces += [([rz(q, rr, (1.15, 0.0, 1.3)) for q in ring], c, e, False)
                      for ring, c, e in box((lx, 0.55, 2.60), (0.05, 1.10, 0.05), (60, 60, 66))]
        faces += [([rx(q, 0.16, (1.15, 0.0, 2.6)) for q in ring], c, e, False)
                  for ring, c, e in box((1.15, 0.55, 2.44), (0.05, 1.10, 0.05), (60, 60, 66))]
        faces += [([rz(q, slip, (1.15, 1.10, 2.60)) for q in ring], c, e, False)
                  for ring, c, e in box((1.15, 1.16, 2.60), (0.18, 0.14, 0.22), (46, 46, 52))]
        faces += [([rz(q, slip, (1.15, 1.10, 2.60)) for q in ring], c, e, False)
                  for ring, c, e in box((1.15, 1.16, 2.76), (0.10, 0.10, 0.12), (30, 30, 34))]
        rings = [[(q[0] - 1.05, q[1], q[2]) for q in octa(2.66, 1.45, 0.40)],
                 [(q[0] - 1.05, q[1], q[2]) for q in octa(2.74, 1.45, 0.40)]]
        faces += [(q, (252, 246, 224), True, False) for q, c, e, ol in loft(rings, (252, 246, 224), False, True)]
        faces += box((-1.05, 0.70, 2.70), (0.06, 1.40, 0.06), (60, 60, 66))
        faces += box((-1.05, 0.03, 2.70), (0.44, 0.06, 0.44), (60, 60, 66))
        bp = 0.15 if 3.0 < t < 3.4 else 1.0
        P = dict(x=0, z=3.10, yaw=0.0, walk=None, sit=1.0, head_yaw=0.06 * math.sin(t * 0.8),
                 tail_t=t * 0.7, blink=bp, black=True)
        F = dict(x=-0.85, z=2.85, yaw=0.30, walk=None, sit=1.0, tail_t=t * 0.9,
                 blink=blink(t + 0.5), painted=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        clp = -0.55 * (1 - smooth(2.0, 2.25, t))
        faces += box((-0.95, 0.66, 2.55), (0.34, 0.16, 0.04), (40, 40, 46))
        faces += [([rz(q, clp, (-1.12, 0.72, 2.55)) for q in ring], c, e, False)
                  for ring, c, e in box((-0.95, 0.79, 2.55), (0.34, 0.10, 0.04), (230, 230, 226))]
        cam = make_cam((0.0, 1.35, -0.8), (0.0, 0.80, 3.1))
    elif k == 36:
        # ЭП5Ч2 · крупный экран: пиксель-кот и мета-баг с полом
        sky = sky_img("studio", (18, 20, 24), (30, 32, 38))
        grid = False
        shadow = None
        faces += box((0, 0.32, 3.30), (2.9, 0.08, 0.5), (120, 88, 62))
        faces += box((0, 1.30, 4.00), (2.7, 1.7, 0.12), (40, 42, 46))
        faces += quad((-1.25, 0.55, 3.93), (1.25, 0.55, 3.93), (1.25, 2.05, 3.93), (-1.25, 2.05, 3.93), (28, 36, 48), True)
        ss = -0.9 + 1.8 * ((t * 0.23) % 1.0)
        pc = ss - 0.28
        fy = 1.15 if t < 8.0 else max(0.55, 1.15 - 1.1 * (t - 8.0))
        for i in range(6):
            fx = -1.2 + i * 0.4
            gap = t > 8.0 and abs(fx + 0.2 - pc) < 0.25
            if not gap:
                faces += quad((fx, 0.95, 3.92), (fx + 0.36, 0.95, 3.92), (fx + 0.36, 1.03, 3.92), (fx, 1.03, 3.92), (64, 76, 92), True)
        faces += quad((pc - 0.09, fy, 3.92), (pc + 0.09, fy, 3.92), (pc + 0.09, fy + 0.12, 3.92), (pc - 0.09, fy + 0.12, 3.92), (235, 238, 242), True)
        faces += quad((pc - 0.06, fy + 0.12, 3.92), (pc + 0.06, fy + 0.12, 3.92), (pc + 0.06, fy + 0.22, 3.92), (pc - 0.06, fy + 0.22, 3.92), (235, 238, 242), True)
        faces += quad((pc - 0.16, fy + 0.02, 3.92), (pc - 0.09, fy + 0.02, 3.92), (pc - 0.09, fy + 0.10, 3.92), (pc - 0.16, fy + 0.10, 3.92), (235, 238, 242), True)
        faces += quad((ss - 0.08, 1.25, 3.92), (ss + 0.08, 1.25, 3.92), (ss + 0.08, 1.31, 3.92), (ss - 0.08, 1.31, 3.92), (230, 120, 90), True)
        if 8.0 < t < 9.6 and (t * 6 % 1.0) < 0.6:
            for bx in range(3):
                for by in range(3):
                    if (bx + by) % 2 == 0:
                        faces += quad((0.72 + bx * 0.10, 1.62 + by * 0.10, 3.92), (0.80 + bx * 0.10, 1.62 + by * 0.10, 3.92),
                                      (0.80 + bx * 0.10, 1.70 + by * 0.10, 3.92), (0.72 + bx * 0.10, 1.70 + by * 0.10, 3.92), (250, 80, 60), True)
        for sgn in (-1, 1):
            faces += box((sgn * 0.35, 0.41, 3.18), (0.14, 0.10, 0.22), (56, 54, 60))
        cam = make_cam((0, 1.30, 1.2), (0, 1.30, 3.9))
    elif k == 37:
        # ЭП5Ч2 · гостиная: трейлер на ТВ, голубь на макушке ТВ
        sky = sky_img("room_h2", (74, 62, 56), (104, 88, 78))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (150, 118, 88))
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 3.2, 4.4), (-3.4, 3.2, 4.4), (196, 178, 156))
        faces += quad((-3.4, 0, 0.2), (-3.4, 3.2, 0.2), (-3.4, 3.2, 4.4), (-3.4, 0, 4.4), (186, 168, 148))
        faces += box((-1.5, 0.55, 3.5), (2.4, 0.7, 1.1), (104, 132, 128))
        faces += box((-1.5, 1.15, 3.98), (2.4, 0.9, 0.26), (104, 132, 128))
        for sgn in (-1, 1):
            faces += box((-1.5 + sgn * 1.32, 0.85, 3.5), (0.26, 0.5, 1.1), (92, 118, 114))
        faces += box((1.15, 0.35, 4.10), (1.3, 0.7, 0.6), (120, 88, 62))
        faces += box((1.15, 1.10, 4.10), (1.15, 0.85, 0.14), (36, 36, 40))
        gl = 0.35 if (6.2 < t < 6.4 or 6.7 < t < 6.8) else 1.0
        faces += quad((0.63, 0.72, 4.02), (1.67, 0.72, 4.02), (1.67, 1.48, 4.02), (0.63, 1.48, 4.02), (30, 44, 60), True)
        hx = 0.65 + 1.0 * ((t * 0.12) % 1.0)
        faces += quad((hx - 0.30, 0.74, 4.01), (hx + 0.30, 0.74, 4.01), (hx + 0.10, 1.10, 4.01), (hx - 0.10, 1.10, 4.01), (90, 190, 110), True)
        faces += quad((1.65 - hx + 0.62, 1.24, 4.01), (1.65 - hx + 0.78, 1.24, 4.01), (1.65 - hx + 0.78, 1.40, 4.01), (1.65 - hx + 0.62, 1.40, 4.01), (int(252 * gl), int(212 * gl), int(110 * gl)), True)
        if gl < 1.0:
            faces += quad((0.85, 1.0, 4.005), (1.45, 1.0, 4.005), (1.45, 1.06, 4.005), (0.85, 1.06, 4.005), (200, 220, 250), True)
        faces += [([rz(q, 0.30, (1.00, 1.52, 4.10)) for q in ring], c, e, False) for ring, c, e in box((1.00, 1.66, 4.10), (0.03, 0.30, 0.03), (60, 60, 66))]
        faces += [([rz(q, -0.30, (1.30, 1.52, 4.10)) for q in ring], c, e, False) for ring, c, e in box((1.30, 1.66, 4.10), (0.03, 0.30, 0.03), (60, 60, 66))]
        bp = 0.8 if 6.0 < t < 6.9 else 0.1
        faces += pigeon_faces(1.45, 4.10, math.pi, t, fly=0.0, peck=bp, scale=1.0, y=1.525)
        P = dict(x=-1.5, z=3.40, yaw=math.pi * 0.8, walk=None, sit=1.0, lift=0.90,
                 head_yaw=0.30, tail_t=t * 3.0, blink=blink(t), painted=True)
        F = dict(x=0.2, z=2.50, yaw=math.pi * 0.9, walk=None, sit=1.0,
                 head_pitch=-0.15, tail_t=t * 3.0 + 1.0, blink=blink(t + 1.1), black=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        cam = make_cam((0.1, 1.20, 0.3), (0.1, 0.95, 3.9))
    elif k == 38:
        # ЭП5Ч2 · отзыв лапами: клавиши, съезд, синий экран
        sky = sky_img("room_h3", (96, 82, 70), (130, 112, 98))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (172, 136, 100))
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 3.2, 4.4), (-3.4, 3.2, 4.4), (218, 200, 176))
        faces += quad((-3.4, 0, 0.2), (-3.4, 3.2, 0.2), (-3.4, 3.2, 4.4), (-3.4, 0, 4.4), (206, 188, 164))
        faces += box((0, 0.72, 3.60), (2.0, 0.08, 0.9), (140, 108, 78))
        for lx, lz in ((-0.9, 3.2), (0.9, 3.2), (-0.9, 4.0), (0.9, 4.0)):
            faces += box((lx, 0.36, lz), (0.09, 0.72, 0.09), (120, 88, 62))
        faces += box((0, 0.785, 3.30), (0.94, 0.05, 0.32), (70, 72, 78))
        pop = 0.10 * math.sin(smooth(4.0, 4.6, t) * math.pi)
        for i in range(6):
            ky = 0.815 + (pop if i == 2 else 0.0)
            faces += box((-0.35 + i * 0.14, ky, 3.30), (0.10, 0.02, 0.24), (96, 98, 104))
        faces += box((0, 0.80, 3.95), (0.12, 0.10, 0.10), (60, 60, 66))
        faces += box((0, 1.20, 3.95), (1.10, 0.66, 0.06), (36, 36, 40))
        blue = 9.0 < t < 9.6
        faces += quad((-0.50, 0.92, 3.91), (0.50, 0.92, 3.91), (0.50, 1.48, 3.91), (-0.50, 1.48, 3.91), (70, 110, 230) if blue else (40, 48, 58), True)
        if not blue:
            for i in range(4):
                lw = 0.20 + 0.60 * ((t * 0.25 + i * 0.27) % 1.0)
                faces += quad((-0.42, 1.36 - i * 0.12, 3.90), (-0.42 + lw, 1.36 - i * 0.12, 3.90),
                              (-0.42 + lw, 1.40 - i * 0.12, 3.90), (-0.42, 1.40 - i * 0.12, 3.90), (210, 214, 220), True)
        faces += box((0, 0.30, 2.90), (0.08, 0.50, 0.08), (60, 60, 66))
        faces += box((0, 0.04, 2.90), (0.5, 0.06, 0.5), (60, 60, 66))
        faces += box((0, 0.50, 2.90), (0.56, 0.08, 0.56), (60, 64, 70))
        faces += box((0, 0.85, 2.64), (0.56, 0.60, 0.08), (60, 64, 70))
        sl = 0.22 * smooth(6.0, 7.5, t)
        P = dict(x=sl, z=2.95, yaw=math.pi, walk=None, crouch=1.0, pitch=0.05, lift=0.63,
                 head_pitch=0.10 + 0.06 * math.sin(t * 8.0), tail_t=t * 0.9, blink=blink(t), black=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cam = make_cam((1.7, 1.05, 1.5), (0, 0.85, 3.4))
    elif k == 39:
        # ЭП5Ч3 · перетягивание геймпада
        sky = sky_img("room_h", (96, 82, 70), (130, 112, 98))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (172, 136, 100))
        faces += quad((-1.3, 0.012, 1.4), (1.3, 0.012, 1.4), (1.3, 0.012, 3.2), (-1.3, 0.012, 3.2), (152, 98, 90))
        faces += quad((-1.0, 0.016, 1.7), (1.0, 0.016, 1.7), (1.0, 0.016, 2.9), (-1.0, 0.016, 2.9), (176, 120, 110))
        snapped = t > 8.0
        cx = 0.0 if snapped else 0.30 * math.sin(t * 5.0)
        cy = 0.06 if snapped else 0.30
        cz = 1.70 if snapped else 2.50
        spin = 6.0 * (1 - smooth(8.0, 9.2, t)) if snapped else 0.0
        cb = [([ry(q, spin, (cx, cy, cz)) for q in ring], c, e, False)
              for ring, c, e in box((cx, cy, cz), (0.36, 0.12, 0.20), (60, 60, 66))]
        cb += [([ry(q, spin, (cx, cy, cz)) for q in ring], c, e, False)
               for ring, c, e in box((cx - 0.20, cy - 0.02, cz), (0.10, 0.16, 0.16), (46, 46, 52))]
        cb += [([ry(q, spin, (cx, cy, cz)) for q in ring], c, e, False)
               for ring, c, e in box((cx + 0.20, cy - 0.02, cz), (0.10, 0.16, 0.16), (46, 46, 52))]
        faces += cb
        hop = 0.25 * math.sin(smooth(8.2, 8.9, t) * math.pi)
        faces += pigeon_faces(1.60, 1.60, math.pi * 0.7, t, fly=hop, peck=0.0, scale=0.9)
        P = dict(x=-0.75, z=2.50, yaw=math.pi * 0.75, walk=None, sit=1.0, pitch=-0.12,
                 head_yaw=0.20, tail_t=t * 1.2, blink=blink(t), painted=True)
        F = dict(x=0.75, z=2.50, yaw=math.pi * 1.25, walk=None, sit=1.0, pitch=-0.12,
                 head_yaw=-0.20, tail_t=t * 1.2 + 1.0, blink=blink(t + 0.9), black=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        cam = make_cam((0, 1.45, -0.9), (0, 0.50, 2.5))
    elif k == 40:
        # ЭП5Ч3 · ночь: тайком играют, тень человека под дверью
        sky = sky_img("night_h", (14, 18, 32), (44, 50, 74))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (46, 42, 38), True)
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 3.2, 4.4), (-3.4, 3.2, 4.4), (58, 54, 50), True)
        faces += quad((-3.4, 0, 0.2), (-3.4, 3.2, 0.2), (-3.4, 3.2, 4.4), (-3.4, 0, 4.4), (52, 48, 44), True)
        faces += quad((-3.38, 0.0, 2.2), (-3.38, 2.0, 2.2), (-3.38, 2.0, 2.9), (-3.38, 0.0, 2.9), (60, 56, 52), True)
        faces += quad((-3.37, 0.0, 2.52), (-3.37, 2.0, 2.52), (-3.37, 2.0, 2.58), (-3.37, 0.0, 2.58), (250, 220, 160), True)
        faces += box((-1.4, 0.55, 3.5), (2.4, 0.7, 1.1), (40, 46, 44))
        faces += box((-1.4, 1.15, 3.98), (2.4, 0.9, 0.26), (40, 46, 44))
        gp = 0.8 + 0.2 * math.sin(t * 4.0)
        faces += box((0.4, 0.06, 3.60), (0.60, 0.04, 0.40), (50, 52, 58))
        faces += quad((0.10, 0.08, 3.78), (0.70, 0.08, 3.78), (0.70, 0.08 + 0.46, 3.72), (0.10, 0.08 + 0.46, 3.72), (int(140 * gp), int(195 * gp), int(250 * gp)), True)
        faces += quad((-0.4, 0.014, 2.2), (1.2, 0.014, 2.2), (1.2, 0.014, 3.4), (-0.4, 0.014, 3.4), (60, 74, 92), True)
        sx = -2.6 + 2.2 * smooth(5.5, 8.0, t) - 2.2 * smooth(9.5, 11.5, t)
        if 5.5 < t < 11.5:
            faces += quad((sx - 0.28, 0.012, 2.4), (sx + 0.28, 0.012, 2.4), (sx + 0.28, 0.012, 3.6), (sx - 0.28, 0.012, 3.6), (26, 24, 22), True)
        fr = 6.0 < t < 9.0
        tt = 6.0 if fr else t
        P = dict(x=-0.3, z=2.60, yaw=math.pi * 0.9, walk=None, sit=1.0, head_pitch=-0.10,
                 tail_t=tt * 0.9, blink=1.0 if fr else blink(t), black=True)
        F = dict(x=0.6, z=2.30, yaw=math.pi * 1.1, walk=None, sit=1.0, head_pitch=-0.10,
                 tail_t=tt * 1.1 + 1.0, blink=1.0 if fr else blink(t + 0.6), painted=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        faces += pigeon_faces(-1.2, 3.98, math.pi * 0.5, t, fly=0.0, peck=1.0, scale=0.9, y=1.60)
        cam = make_cam((0.1, 1.00, -0.4), (-0.1, 0.60, 3.4))
    elif k == 41:
        # ЭП5Ч3 · вердикт: карточки оценок сосисками, конфетти
        sky = sky_img("studio2", (128, 128, 132), (178, 178, 182))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.6), (-3.4, 0, 4.6), (150, 150, 154))
        faces += quad((-3.4, 0, 4.6), (3.4, 0, 4.6), (3.4, 3.2, 4.6), (-3.4, 3.2, 4.6), (246, 246, 244))
        faces += box((0, 3.10, 4.50), (2.6, 0.16, 0.16), (238, 238, 236))
        faces += box((0, 0.70, 3.30), (1.7, 0.06, 0.8), (140, 108, 78))
        for lx, lz in ((-0.75, 2.95), (0.75, 2.95), (-0.75, 3.65), (0.75, 3.65)):
            faces += box((lx, 0.35, lz), (0.08, 0.70, 0.08), (120, 88, 62))
        eaten = t > 12.0
        for ci, (cxx, cnt) in enumerate(((-0.5, 4), (0.0, 2), (0.5, 5))):
            faces += box((cxx, 0.95, 3.30), (0.36, 0.44, 0.03), (240, 236, 220))
            nn = cnt - (1 if (ci == 0 and eaten) else 0)
            for j in range(nn):
                faces += box((cxx, 0.80 + j * 0.075, 3.275), (0.10, 0.045, 0.03), (200, 110, 60))
        faces += box((0, 0.25, 3.90), (0.5, 0.5, 0.5), (120, 88, 62))
        bp = 0.15 if 11.0 < t < 11.5 else 1.0
        P = dict(x=0, z=3.90, yaw=0.0, walk=None, sit=1.0, lift=0.50, head_yaw=0.05 * math.sin(t * 0.9),
                 tail_t=t * 0.7, blink=bp, black=True)
        F = dict(x=1.05, z=3.60, yaw=0.30, walk=None, sit=1.0, tail_t=t * 0.9,
                 blink=blink(t + 0.5), painted=True)
        cf, cl = cat_faces(P); faces += cf; lines += cl
        cf, cl = cat_faces(F); faces += cf; lines += cl
        if t > 10.0:
            for i in range(6):
                u = (t * 0.5 + i * 0.17) % 1.0
                cfx = -1.2 + i * 0.48 + 0.1 * math.sin(t * 3 + i)
                cfy = 2.4 - 1.7 * u
                col = ((250, 200, 90), (230, 120, 90), (120, 200, 120))[i % 3]
                faces += puff_ball(cfx, cfy, 3.10, 0.05, col)
        faces += pigeon_faces(0.9, 4.50, math.pi * 0.8, t, fly=0.0, peck=0.0, scale=0.9, y=3.18)
        cam = make_cam((0.1, 1.25, 0.1), (0.1, 0.95, 3.4))
    elif k == 42:
        # ЭП6 · утро на кухне: будильник-рыба, миска, Мурка на подоконнике
        sky = sky_img("morning6", (196, 150, 116), (240, 210, 172))
        grid = False
        shadow = None
        faces += quad((-3.4, 0, 0.2), (3.4, 0, 0.2), (3.4, 0, 4.4), (-3.4, 0, 4.4), (178, 142, 106))
        for i in range(7):
            faces += quad((-3.4 + i * 0.97, 0.006, 0.2), (-3.4 + i * 0.97 + 0.48, 0.006, 0.2),
                          (-3.4 + i * 0.97 + 0.48, 0.006, 4.4), (-3.4 + i * 0.97, 0.006, 4.4), (158, 124, 92))
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 4.6, 4.4), (-3.4, 4.6, 4.4), (228, 208, 182))
        faces += quad((-3.4, 0, 0.2), (-3.4, 4.6, 0.2), (-3.4, 4.6, 4.4), (-3.4, 0, 4.4), (214, 194, 168))
        faces += quad((3.4, 0, 0.2), (3.4, 4.6, 0.2), (3.4, 4.6, 4.4), (3.4, 0, 4.4), (214, 194, 168))
        # окно с тёплым утренним светом
        faces += quad((-2.15, 1.05, 4.34), (-0.45, 1.05, 4.34), (-0.45, 2.45, 4.34), (-2.15, 2.45, 4.34), (122, 90, 62))
        faces += quad((-2.05, 1.15, 4.33), (-0.55, 1.15, 4.33), (-0.55, 2.35, 4.33), (-2.05, 2.35, 4.33), (255, 226, 170), True)
        faces += quad((-1.34, 1.15, 4.32), (-1.26, 1.15, 4.32), (-1.26, 2.35, 4.32), (-1.34, 2.35, 4.32), (122, 90, 62))
        faces += quad((-2.05, 1.71, 4.32), (-0.55, 1.71, 4.32), (-0.55, 1.79, 4.32), (-2.05, 1.79, 4.32), (122, 90, 62))
        faces += box((-1.30, 1.03, 4.16), (1.95, 0.06, 0.40), (142, 108, 78))
        faces += box((-1.30, 0.99, 4.34), (1.95, 0.10, 0.08), (122, 90, 62))
        # пятна солнца на полу
        gp = 0.86 + 0.14 * math.sin(t * 1.1)
        for i, (px0, px1) in enumerate(((-2.00, -1.40), (-1.20, -0.60))):
            for j, (pz0, pz1) in enumerate(((1.50, 2.30), (2.60, 3.40))):
                faces += quad((px0, 0.012, pz0), (px1, 0.012, pz0), (px1, 0.012, pz1), (px0, 0.012, pz1),
                              (int(250 * gp), int(208 * gp), int(150 * gp)), True)
        # коврик + две миски (корм и вода)
        faces += quad((-1.52, 0.014, 1.62), (-0.68, 0.014, 1.62), (-0.68, 0.014, 2.48), (-1.52, 0.014, 2.48), (176, 104, 88))
        faces += quad((-1.46, 0.016, 1.68), (-0.74, 0.016, 1.68), (-0.74, 0.016, 2.42), (-1.46, 0.016, 2.42), (196, 122, 100))
        faces += box((-1.22, 0.055, 2.05), (0.34, 0.11, 0.34), (126, 130, 138))
        faces += box((-1.22, 0.105, 2.05), (0.28, 0.03, 0.28), (150, 105, 60))
        for kx, kz in ((-1.30, 1.99), (-1.14, 1.99), (-1.22, 2.12), (-1.32, 2.11), (-1.12, 2.12)):
            faces += box((kx, 0.132, kz), (0.06, 0.03, 0.06), (150, 105, 60))
        faces += box((-0.82, 0.05, 2.05), (0.30, 0.10, 0.30), (126, 130, 138))
        wp = 0.82 + 0.18 * math.sin(t * 2.3)
        faces += quad((-0.92, 0.102, 1.95), (-0.72, 0.102, 1.95), (-0.72, 0.102, 2.15), (-0.92, 0.102, 2.15),
                      (int(150 * wp), int(205 * wp), int(240 * wp)), True)
        # календарь на стене
        faces += quad((0.10, 1.70, 4.36), (0.80, 1.70, 4.36), (0.80, 2.35, 4.36), (0.10, 2.35, 4.36), (244, 240, 232))
        faces += quad((0.10, 1.70, 4.35), (0.80, 1.70, 4.35), (0.80, 1.85, 4.35), (0.10, 1.85, 4.35), (190, 70, 60))
        faces += quad((0.35, 1.98, 4.35), (0.41, 1.98, 4.35), (0.41, 2.22, 4.35), (0.35, 2.22, 4.35), (70, 70, 74))
        faces += quad((0.47, 1.98, 4.35), (0.53, 1.98, 4.35), (0.53, 2.22, 4.35), (0.47, 2.22, 4.35), (70, 70, 74))
        # будильник-рыба
        ring = 0.20 * math.sin(t * 26.0) if t < 3.3 else 0.0
        fx0, fz0 = 0.60, 2.20
        if t < 3.05:
            fpos, frot = (fx0 + ring * 0.10, 0.105, fz0), ring
        elif t < 5.6:
            u = (t - 3.05) / 2.55
            fpos = (fx0 + (-0.82 - fx0) * u, 0.105 + 0.95 * math.sin(math.pi * u) - (0.40 if t > 5.15 else 0.0), fz0 + (2.05 - fz0) * u)
            frot = ring + u * 7.0
        else:
            fpos, frot = (-0.82, 0.155, 2.05), 9.0 + 0.10 * math.sin(t * 2.0)
        fc = (232, 138, 58)
        faces += [([rz(ry(q, 1.5708, fpos), frot, fpos) for q in ring_], c, e, False)
                  for ring_, c, e in box(fpos, (0.30, 0.21, 0.10), fc)]
        faces += [([rz(ry(q, 1.5708, fpos), frot, fpos) for q in ring_], c, e, False)
                  for ring_, c, e in box((fpos[0] + 0.10 * math.cos(frot), fpos[1] + 0.10 * math.sin(frot), fpos[2]),
                                         (0.05, 0.16, 0.03), (200, 110, 45))]
        faces += [([rz(ry(q, 1.5708, fpos), frot, fpos) for q in ring_], c, e, False)
                  for ring_, c, e in box((fpos[0] - 0.06 * math.cos(frot), fpos[1] + 0.135, fpos[2] - 0.06 * math.sin(frot)),
                                         (0.08, 0.08, 0.03), (240, 220, 120))]
        faces += [([rz(ry(q, 1.5708, fpos), frot, fpos) for q in ring_], c, e, False)
                  for ring_, c, e in box((fpos[0] + 0.06 * math.cos(frot), fpos[1] + 0.135, fpos[2] + 0.06 * math.sin(frot)),
                                         (0.08, 0.08, 0.03), (240, 220, 120))]
        faces += [([rz(ry(q, 1.5708, fpos), frot, fpos) for q in ring_], c, e, False)
                  for ring_, c, e in box((fpos[0], fpos[1] + 0.02, fpos[2] - 0.056), (0.17, 0.17, 0.012), (250, 248, 240))]
        faces += [([rz(ry(q, 1.5708, fpos), frot, fpos) for q in ring_], c, e, False)
                  for ring_, c, e in box((fpos[0] + 0.02, fpos[1] + 0.02, fpos[2] - 0.064), (0.02, 0.07, 0.006), (40, 40, 44))]
        faces += [([rz(ry(q, 1.5708, fpos), frot, fpos) for q in ring_], c, e, False)
                  for ring_, c, e in box((fpos[0] + 0.01, fpos[1] + 0.03, fpos[2] - 0.064), (0.06, 0.02, 0.006), (40, 40, 44))]
        if t > 5.6:
            faces += quad((-0.90, 0.104, 1.97), (-0.74, 0.104, 1.97), (-0.74, 0.104, 2.13), (-0.90, 0.104, 2.13), (232, 138, 58))
        # Мурка на подоконнике: потягивается и зевает
        st = smooth(4.8, 6.2, t) * (1 - smooth(7.2, 8.4, t))
        M = dict(x=-1.30, z=4.02, yaw=math.pi, walk=None, sit=1.0 - 0.85 * st, pitch=0.30 * st,
                 lift=1.06 + 0.10 * st, head_pitch=-0.22 * st, head_yaw=0.10 * math.sin(t * 0.7),
                 tail_t=t * 0.8, blink=0.35 if 5.6 < t < 6.0 else blink(t + 0.4), grey=True,
                 ear_tw=0.35 if 5.0 < t < 5.4 else 0.0)
        faces += quad((-1.62, 1.062, 3.86), (-0.98, 1.062, 3.86), (-0.98, 1.062, 4.28), (-1.62, 1.062, 4.28), (150, 148, 150))
        # Борис: просыпается, бьёт по будильнику, идёт к миске и падает мордой в корм
        swat = 1.0 if 2.85 < t < 3.35 else 0.0
        getup = smooth(7.0, 8.2, t)
        wx = -0.20 - 0.90 * smooth(8.2, 11.2, t)
        trip = smooth(11.2, 11.8, t)
        fall = smooth(11.8, 12.4, t)
        BB = dict(x=wx, z=1.90 - 0.05 * trip, yaw=math.pi * 1.5 + 0.35 * math.sin(t * 0.6),
                 walk=(t * 1.5) if 8.2 < t < 11.2 else None,
                 sit=(1.0 - getup) + 0.9 * fall, crouch=0.85 * (1 - getup) + 0.35 * fall,
                 pitch=0.22 * swat + 0.55 * fall, lift=0.02 * swat - 0.045 * fall,
                 head_pitch=0.50 * swat + 0.42 * fall - 0.10 * (1 - getup),
                 head_yaw=-0.35 * swat, tail_t=t * (0.7 + 0.9 * getup),
                 blink=0.10 if (t < 7.0 or 12.0 < t < 13.2) else blink(t),
                 ear_tw=0.4 if 1.0 < t < 1.4 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        if t > 12.3:
            kx, ky = BB["x"] + 0.34, BB["lift"] + 0.30
            if t > 13.4:
                kk = min(1.0, (t - 13.4) / 0.5)
                ky -= 0.24 * kk
            faces += box((kx, ky, BB["z"] + 0.10), (0.06, 0.03, 0.06), (150, 105, 60))
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(wx, 1.88, 0.34)]
        cam = make_cam((-0.45, 1.12, -0.85), (-0.40, 0.82, 2.30))
    elif k == 43:
        # ЭП6 · день во дворе: горка с картонкой, бельевая верёвка, полотенце-привидение
        sky = sky_img("day6", (104, 158, 208), (188, 222, 240))
        grid = False
        shadow = None
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (104, 148, 78))
        faces += quad((-6, 0.004, -2), (6, 0.004, -2), (6, 0.004, 5), (-6, 0.004, 5), (114, 158, 86))
        faces += quad((-3.0, 0.008, 0.6), (-0.4, 0.008, 0.6), (0.4, 0.008, 4.2), (-2.4, 0.008, 4.2), (176, 162, 132))
        for i in range(14):
            bx = -3.4 + i * 0.52
            faces += box((bx, 0.50, 4.85), (0.44, 1.00, 0.10), (186, 148, 100))
        faces += box((0.0, 0.98, 4.85), (7.2, 0.10, 0.12), (160, 124, 84))
        faces += box((-3.4, 0.02, 4.78), (7.4, 0.04, 0.14), (140, 108, 74))
        # горка-скат
        faces += box((-1.10, 0.30, 2.30), (0.10, 0.60, 0.10), (150, 116, 80))
        faces += box((-0.40, 0.30, 2.30), (0.10, 0.60, 0.10), (150, 116, 80))
        for i, sy in enumerate((0.20, 0.40, 0.60)):
            faces += box((-0.75, sy, 2.30), (0.80, 0.06, 0.28), (176, 140, 98))
        faces += box((-0.75, 0.84, 2.30), (0.90, 0.08, 0.60), (150, 116, 80))
        faces += [([rx(q, 0.6109, (-0.75, 0.90, 2.30)) for q in ring_], c, e, False)
                  for ring_, c, e in box((-0.75, 0.92, 1.60), (0.60, 0.05, 1.50), (196, 158, 110))]
        # куст
        faces += box((0.85, 0.25, 3.00), (0.16, 0.50, 0.16), (110, 84, 58))
        faces += puff_ball(0.65, 0.62, 3.00, 0.40, (76, 132, 66))
        faces += puff_ball(1.05, 0.66, 3.05, 0.38, (86, 146, 72))
        faces += puff_ball(0.85, 1.02, 3.00, 0.36, (96, 158, 80))
        faces += quad((1.30, 0.012, 2.70), (1.80, 0.012, 2.70), (1.80, 0.012, 3.20), (1.30, 0.012, 3.20), (92, 122, 70))
        # верёвка, простыни, полотенце
        faces += box((-0.30, 0.90, 1.50), (0.12, 1.80, 0.12), (150, 116, 80))
        faces += box((0.95, 0.90, 1.50), (0.12, 1.80, 0.12), (150, 116, 80))
        faces += box((0.25, 1.755, 1.50), (0.52, 0.03, 0.03), (226, 220, 208))
        faces += box((0.45, 1.730, 1.50), (0.52, 0.03, 0.03), (226, 220, 208))
        faces += box((0.825, 1.755, 1.50), (0.27, 0.03, 0.03), (226, 220, 208))
        sway = 0.02 * math.sin(t * 1.6)
        faces += box((0.10 + sway, 1.45, 1.50), (0.34, 0.58, 0.02), (244, 242, 236))
        faces += box((0.55 - sway, 1.40, 1.50), (0.30, 0.66, 0.02), (240, 238, 232))
        # Барсик катается с горки и плюхается в куст
        if t < 1.4:
            bx_, by_, bz_, bsit, bpit = -0.75, 0.98, 2.20, 1.0, 0.0
        elif t < 3.6:
            u = (t - 1.4) / 2.2
            bx_, by_, bz_ = -0.75, 0.98 - 0.78 * u, 2.20 - 1.20 * u
            bsit, bpit = 1.0, 0.30 * math.sin(u * math.pi)
        elif t < 5.6:
            u = (t - 3.6) / 2.0
            bx_ = -0.75 + 1.50 * u
            bz_ = 1.00 + 1.95 * u
            by_ = 0.20 + 1.05 * u - 1.45 * u * u
            bsit, bpit = 0.0, 0.5 * math.sin(u * math.pi * 2)
        else:
            bx_, by_, bz_, bsit, bpit = 0.75, 0.0, 2.45, 1.0, 0.0
        if t < 3.6:
            faces += box((bx_, by_ + 0.015, bz_ - 0.02), (0.44, 0.03, 0.40), (178, 132, 86))
        BK = dict(x=bx_, z=bz_, yaw=math.pi * (0.95 if t < 3.6 else (1.0 if t < 5.6 else 0.8)),
                  lift=by_, walk=None, sit=bsit, crouch=1.0 if 5.6 < t < 6.2 else 0.0,
                  pitch=bpit, rear=0.5 * math.sin(t * 3) if 3.6 < t < 5.6 else 0.0,
                  head_pitch=-0.2 if t < 5.6 else 0.05, tail_t=t * (1.6 if t < 5.6 else 0.7),
                  blink=0.15 if 4.2 < t < 4.6 else blink(t + 0.9), black=True)
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        if t >= 6.2:
            faces += quad((0.70, 0.600, 2.24), (0.80, 0.600, 2.24), (0.78, 0.665, 2.28), (0.68, 0.665, 2.28), (110, 168, 78))
        # Борис: вешает полотенце, оно падает ему на голову
        stand = smooth(6.8, 7.6, t)
        px_ = -0.30 + 0.35 * smooth(7.6, 9.2, t)
        pz_ = 1.20 + 0.30 * smooth(7.6, 9.2, t)
        ghost = t >= 10.45
        towel_on = t >= 10.3
        BB = dict(x=px_, z=pz_, yaw=math.pi * (1.0 + 0.02 * math.sin(t * 0.8)),
                 walk=(t * 1.4) if 7.6 < t < 9.2 else None, sit=1.0 - stand,
                 head_pitch=-0.30 * smooth(9.4, 10.0, t) * (0.0 if ghost else 1.0) + (0.25 if ghost else 0.0),
                 head_yaw=0.08 * math.sin(t * 0.9), tail_t=t * (0.8 + 0.8 * stand),
                 blink=blink(t), painted=True, noface=ghost)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        if ghost:
            ts_ = min(1.0, (t - 10.3) / 0.25)
            ty = 0.62 - 0.06 * ts_
            faces += box((px_, 0.50, pz_ - 0.20), (0.42 * (0.6 + 0.4 * ts_), 0.34, 0.44 * (0.6 + 0.4 * ts_)), (246, 244, 238))
            for sx_ in (-0.075, 0.075):
                faces += quad((px_ + sx_ - 0.032, 0.500, pz_ - 0.425), (px_ + sx_ + 0.032, 0.500, pz_ - 0.425),
                              (px_ + sx_ + 0.032, 0.430, pz_ - 0.425), (px_ + sx_ - 0.032, 0.430, pz_ - 0.425),
                              (52, 48, 52), True)
        else:
            if not towel_on:
                for i in range(4):
                    col = (246, 244, 238) if i % 2 == 0 else (150, 190, 220)
                    faces += box((0.80, 1.47 - i * 0.075, 1.50), (0.26, 0.07, 0.02), col)
            if t < 10.3:
                cx_, cy_, cz_ = px_ + 0.18, 0.44 + 0.16 * smooth(9.4, 10.0, t), pz_ + 0.10
                faces += box((cx_, cy_, cz_), (0.05, 0.10, 0.02), (196, 150, 96))
                faces += box((cx_, cy_ + 0.055, cz_), (0.05, 0.02, 0.02), (176, 132, 84))
            else:
                faces += box((0.20, 0.03, 1.10), (0.05, 0.06, 0.02), (196, 150, 96))
                faces += box((0.20, 0.075, 1.10), (0.05, 0.02, 0.02), (176, 132, 84))
        # птица на верёвке
        pgx = 0.40 + 0.9 * smooth(12.6, 14.0, t)
        pgy = 1.80 + 1.3 * smooth(12.6, 14.0, t)
        faces += pigeon_faces(pgx, 1.50, math.pi * 0.9, t, fly=pgy if t > 12.6 else 0.0,
                              peck=0.6 * math.sin(t * 3.0) if 10.8 < t < 12.4 else 0.0, scale=0.72,
                              y=None if t > 12.6 else 1.77)
        shadow = [(px_, pz_, 0.34), (bx_, bz_, 0.30), (pgx, 1.50, 0.16), (-0.30, 1.50, 0.20), (0.95, 1.50, 0.20)]
        cam = make_cam((0.0, 1.10, -1.10), (0.05, 0.72, 1.90))
    elif k == 44:
        # ЭП6 · вечер на крыше: закат, светлячок на носу, чих, лист на антенне
        sky = sky_img("sunset6", (84, 70, 124), (244, 152, 104))
        grid = False
        shadow = None
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (58, 46, 62))
        for i, (cx_, cw, ch, cz_) in enumerate(((-3.0, 1.3, 1.9, 9.0), (-1.3, 1.1, 2.9, 10.5), (0.2, 1.5, 1.4, 9.5),
                                                (1.9, 1.2, 2.4, 10.0), (3.3, 1.4, 1.7, 9.2))):
            faces += box((cx_, ch / 2, cz_), (cw, ch, 1.2), (62, 56, 78))
        for wx_, wy_, wz_ in ((-1.3, 2.2, 9.89), (1.9, 1.6, 9.39)):
            faces += quad((wx_ - 0.09, wy_, wz_), (wx_ + 0.09, wy_, wz_), (wx_ + 0.09, wy_ + 0.16, wz_),
                          (wx_ - 0.09, wy_ + 0.16, wz_), (250, 214, 140), True)
        faces += [(disc(0.0, 2.30, 13.0, 0.90, 1.0), (250, 168, 96), True, False)]
        faces += [(disc(0.0, 2.30, 13.02, 0.66, 1.0), (255, 236, 190), True, False)]
        for i, (sx_, sy_) in enumerate(((-1.9, 4.3), (1.5, 4.6), (2.6, 3.9))):
            tw = 0.6 + 0.4 * math.sin(t * 2.2 + i * 1.7)
            faces += quad((sx_ - 0.035, sy_, 8.6), (sx_ + 0.035, sy_, 8.6), (sx_ + 0.035, sy_ + 0.07, 8.6),
                          (sx_ - 0.035, sy_ + 0.07, 8.6), (int(255 * tw), int(250 * tw), int(225 * tw)), True)
        faces += box((0, 0.35, 2.50), (6.4, 0.10, 4.6), (116, 104, 100))
        faces += quad((-3.2, 0.402, 0.3), (3.2, 0.402, 0.3), (3.2, 0.402, 4.7), (-3.2, 0.402, 4.7), (136, 124, 118))
        faces += box((0, 0.50, 0.30), (6.4, 0.22, 0.18), (96, 86, 84))
        faces += box((1.30, 0.85, 2.70), (0.50, 0.90, 0.50), (152, 88, 74))
        faces += box((1.30, 1.33, 2.70), (0.58, 0.08, 0.58), (122, 68, 56))
        for i in range(2):
            su = (t * 0.35 + i * 0.5) % 1.0
            faces += puff_ball(1.30 + 0.10 * math.sin(su * 6.0), 1.55 + su * 0.85, 2.70, 0.08 + 0.07 * su, (236, 232, 232))
        faces += box((-1.30, 1.00, 2.40), (0.06, 1.20, 0.06), (122, 122, 128))
        faces += box((-1.30, 1.40, 2.40), (0.44, 0.04, 0.04), (122, 122, 128))
        faces += box((-1.30, 1.20, 2.40), (0.30, 0.04, 0.04), (122, 122, 128))
        for mx_, mz_, mc in ((-0.70, 2.05, (176, 104, 88)), (0.0, 1.95, (148, 148, 152)), (0.70, 2.05, (196, 150, 96))):
            faces += box((mx_, 0.415, mz_), (0.62, 0.03, 0.50), mc)
        # светлячок: дуга, посадка на нос, отскок
        fl = 0.85 + 0.15 * math.sin(t * 9.0)
        if t < 5.0:
            u = t / 5.0
            fx_, fy_, fz_ = -2.6 + 2.6 * u, 1.30 + 0.55 * math.sin(math.pi * u * 1.3), 1.20 + 0.45 * u
        elif t < 7.5:
            a = (t - 5.0) * 2.6
            fx_, fy_, fz_ = 0.10 * math.cos(a), 1.15 + 0.10 * math.sin(a * 1.4), 1.55 + 0.10 * math.sin(a)
        elif t < 8.8:
            fx_, fy_, fz_ = 0.0, 0.88, 1.46
        elif t < 9.6:
            u = (t - 8.8) / 0.8
            fx_, fy_, fz_ = 0.35 * u, 0.88 + 0.7 * u, 1.46 - 0.2 * u
        else:
            a = (t - 9.6) * 2.0
            fx_, fy_, fz_ = 0.35 + 0.30 * math.sin(a), 1.58 + 0.10 * math.cos(a * 1.3), 1.26 + 0.25 * math.sin(a * 0.7)
        faces += puff_ball(fx_, fy_, fz_, 0.045, (int(255 * fl), int(232 * fl), int(130 * fl)))
        faces += puff_ball(fx_, fy_, fz_, 0.085, (int(150 * fl), int(140 * fl), int(60 * fl)))
        # коты
        sneeze = 1.0 if 9.6 < t < 10.2 else 0.0
        BB = dict(x=0.0, z=1.95, yaw=math.pi, walk=None, sit=1.0, lift=0.42,
                 head_pitch=-0.06 + 0.55 * sneeze, head_yaw=0.06 * math.sin(t * 0.7),
                 tail_t=t * 0.7, blink=blink(t), painted=True)
        yawn = smooth(11.5, 12.0, t) * (1 - smooth(12.6, 13.2, t))
        M = dict(x=-0.70, z=2.05, yaw=math.pi - 0.5, walk=None, sit=1.0, lift=0.42,
                 head_pitch=-0.30 * yawn, head_yaw=-0.10 * yawn,
                 tail_t=t * 0.6 + 1.0, blink=0.3 if 11.7 < t < 12.4 else blink(t + 0.5), grey=True,
                 ear_tw=0.45 if 11.5 < t < 12.5 else 0.0)
        BK = dict(x=0.70, z=2.05, yaw=math.pi + 0.5, walk=None, sit=1.0, lift=0.42,
                  head_pitch=0.05 * math.sin(t * 0.9), head_yaw=0.12 * math.sin(t * 0.5),
                  tail_t=t * 0.8 + 2.0, blink=blink(t + 1.1), black=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        cf, cl = cat_faces(M); faces += cf; lines += cl
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        if 9.8 < t < 10.6:
            for i in range(3):
                faces += puff_ball(0.06 * i, 0.82 - i * 0.05, 1.34 - i * 0.20, 0.045 + 0.022 * i)
        if t < 12.2:
            faces += quad((0.65, 1.045, 2.22), (0.75, 1.045, 2.22), (0.73, 1.110, 2.26), (0.63, 1.110, 2.26), (110, 168, 78))
        else:
            u = min(1.0, (t - 12.2) / 0.8)
            lx_ = 0.70 + (-0.45 - 0.70) * u
            lz_ = 2.24 + (2.30 - 2.24) * u
            ly_ = 1.08 + 0.45 * math.sin(math.pi * u) + (0.43 - 1.08) * u * u
            faces += [([rz(q, u * 9.0, (lx_, ly_, lz_)) for q in ring_], c, e, False)
                      for ring_, c, e in box((lx_, ly_, lz_), (0.10, 0.015, 0.07), (110, 168, 78))]
        shadow = None
        for sx_, sz_, sr_ in ((0.0, 1.95, 0.34), (-0.70, 2.05, 0.32), (0.70, 2.05, 0.32), (1.30, 2.70, 0.34), (-1.30, 2.40, 0.20)):
            faces += quad((sx_ - sr_, 0.404, sz_ - sr_ * 0.7), (sx_ + sr_, 0.404, sz_ - sr_ * 0.7),
                          (sx_ + sr_, 0.404, sz_ + sr_ * 0.7), (sx_ - sr_, 0.404, sz_ + sr_ * 0.7), (104, 94, 90))
        cam = make_cam((0.0, 1.32, -0.62), (0.0, 0.86, 2.35))
    elif k == 45:
        # ЭП7 · утро: первый снег, скрип, чих и сугроб-трон
        sky = sky_img("win_m", (148, 158, 174), (212, 220, 230))
        grid = False
        shadow = None
        snow = True
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (238, 242, 248))
        faces += quad((-0.9, 0.004, 0.6), (0.9, 0.004, 0.6), (1.2, 0.004, 4.6), (-1.2, 0.004, 4.6), (224, 230, 238))
        for i in range(14):
            bx = -3.4 + i * 0.52
            faces += box((bx, 0.50, 4.85), (0.44, 1.00, 0.10), (150, 118, 84))
        faces += box((0.0, 0.98, 4.85), (7.2, 0.10, 0.12), (132, 102, 72))
        faces += puff_ball(-2.30, 0.50, 4.20, 0.50, (66, 96, 62))
        faces += quad((-2.60, 0.97, 3.90), (-2.00, 0.97, 3.90), (-2.00, 0.97, 4.50), (-2.60, 0.97, 4.50), (246, 248, 252))
        faces += puff_ball(2.60, 0.42, 4.30, 0.42, (66, 96, 62))
        faces += quad((2.38, 0.82, 4.02), (2.98, 0.82, 4.02), (2.98, 0.82, 4.58), (2.38, 0.82, 4.58), (246, 248, 252))
        faces += box((1.75, 0.28, 2.60), (0.10, 0.56, 0.10), (146, 116, 84))
        faces += box((1.75, 0.28, 3.10), (0.10, 0.56, 0.10), (146, 116, 84))
        faces += box((1.75, 0.54, 2.85), (0.55, 0.08, 1.10), (166, 134, 98))
        faces += box((1.98, 0.86, 2.85), (0.08, 0.60, 1.10), (166, 134, 98))
        faces += puff_ball(1.35, 0.42, 1.95, 0.45, (246, 248, 252))
        faces += puff_ball(1.02, 0.24, 2.20, 0.26, (240, 244, 250))
        # следы Бориса по целине
        for i, (fx, fz) in enumerate(((0.75, 3.10), (0.55, 2.80), (0.35, 2.50), (0.20, 2.20), (0.10, 1.95))):
            if t > 1.0 + i * 0.9:
                faces += quad((fx - 0.09, 0.010, fz - 0.07), (fx - 0.02, 0.010, fz - 0.07),
                              (fx - 0.02, 0.010, fz + 0.07), (fx - 0.09, 0.010, fz + 0.07), (198, 206, 216))
                faces += quad((fx + 0.02, 0.010, fz - 0.07), (fx + 0.09, 0.010, fz - 0.07),
                              (fx + 0.09, 0.010, fz + 0.07), (fx + 0.02, 0.010, fz + 0.07), (198, 206, 216))
        # Борис: идёт, чихает, садится на сугроб троном
        wx = 0.90 - 0.80 * smooth(1.0, 5.5, t)
        wz = 3.30 - 1.50 * smooth(1.0, 5.5, t)
        throne = smooth(9.5, 10.2, t) * (1 - smooth(12.6, 13.2, t))
        sneeze = 1.0 if 6.0 < t < 6.8 else 0.0
        tx = wx + (1.35 - wx) * throne
        tz = wz + (1.95 - wz) * throne
        tlift = 0.84 * throne
        BB = dict(x=tx, z=tz, yaw=math.pi * (1.0 + 0.10 * math.sin(t * 0.7)),
                  walk=(t * 1.5) if 1.0 < t < 5.5 else None, sit=throne,
                  lift=tlift, head_pitch=0.45 * sneeze, head_yaw=0.0,
                  tail_t=t * (0.8 + 0.8 * throne), blink=0.12 if 6.0 < t < 6.6 else blink(t),
                  ear_tw=0.4 if 9.6 < t < 10.0 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        if 5.6 < t < 6.2:
            faces += quad((tx - 0.02, tlift + 0.47, tz - 0.45), (tx + 0.02, tlift + 0.47, tz - 0.45),
                          (tx + 0.02, tlift + 0.51, tz - 0.45), (tx - 0.02, tlift + 0.51, tz - 0.45), (252, 252, 255), True)
        if sneeze:
            for i in range(3):
                faces += puff_ball(tx + 0.05 * i, tlift + 0.42 - i * 0.04, tz - 0.46 - i * 0.16, 0.04 + 0.02 * i)
        if throne > 0.5:
            faces += puff_ball(tx, tlift + 0.60, tz - 0.02, 0.10, (246, 248, 252))
        # Мурка на перилах
        M = dict(x=1.75, z=2.85, yaw=math.pi * 0.8, walk=None, sit=1.0, lift=0.58,
                 head_pitch=-0.10, head_yaw=0.30 * math.sin(t * 0.5), tail_t=t * 1.1,
                 blink=blink(t + 0.8), grey=True)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        faces += quad((1.55, 0.584, 2.65), (1.95, 0.584, 2.65), (1.95, 0.584, 3.05), (1.55, 0.584, 3.05), (180, 188, 200))
        faces += quad((tx - 0.30, 0.012, tz - 0.22), (tx + 0.30, 0.012, tz - 0.22),
                      (tx + 0.30, 0.012, tz + 0.22), (tx - 0.30, 0.012, tz + 0.22), (196, 204, 216))
        cam = make_cam((0.10, 1.05, -1.60), (0.20, 0.66, 1.90))
    elif k == 46:
        # ЭП7 · день: снеговик с сосиской, три куса и откатившаяся голова
        sky = sky_img("win_d", (168, 182, 200), (226, 232, 240))
        grid = False
        shadow = None
        snow = True
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (238, 242, 248))
        faces += quad((-3.0, 0.004, 0.4), (3.0, 0.004, 0.4), (3.0, 0.004, 4.6), (-3.0, 0.004, 4.6), (228, 234, 242))
        sx, sz = -0.55, 2.20
        faces += puff_ball(sx, 0.51, sz, 0.55, (248, 250, 254))
        faces += puff_ball(sx, 1.40, sz, 0.42, (244, 247, 252))
        roll = smooth(11.2, 12.6, t)
        hx = sx + 1.30 * roll
        hz = sz + 0.35 * roll
        hy = 2.06 - 1.76 * roll
        faces += puff_ball(hx, hy, hz, 0.30, (250, 252, 255))
        faces += box((hx - 0.08, hy + 0.10, hz - 0.276), (0.05, 0.05, 0.04), (40, 40, 44))
        faces += box((hx + 0.08, hy + 0.10, hz - 0.276), (0.05, 0.05, 0.04), (40, 40, 44))
        nose_l = 0.22 - 0.05 * (1 if t > 5.4 else 0) - 0.05 * (1 if t > 6.8 else 0) - 0.04 * (1 if t > 8.2 else 0)
        faces += box((hx, hy + 0.02, hz - 0.28 - nose_l / 2), (0.06, 0.06, nose_l), (196, 116, 66))
        faces += box((hx, hy + 0.30 + 0.02, hz), (0.34, 0.22, 0.34), (150, 152, 158))
        faces += box((sx - 0.62, 1.30, sz), (0.45, 0.05, 0.05), (110, 84, 58))
        faces += box((sx + 0.62, 1.30, sz), (0.45, 0.05, 0.05), (110, 84, 58))
        for i, (cx, cz) in enumerate(((-0.62, 1.86), (-0.48, 1.80), (-0.60, 1.72))):
            if t > 5.6 + i * 1.4:
                faces += box((cx, 0.03, cz), (0.05, 0.04, 0.05), (186, 106, 60))
        if t > 12.4:
            faces += pigeon_faces(sx, sz, math.pi * 0.9, t, fly=0.0, peck=0.3 * math.sin(t * 3), scale=0.85, y=1.80)
        # Барсик крадётся по дуге и кусает сосиску
        au = smooth(2.0, 5.0, t)
        ax = 1.60 - 1.35 * au
        az = 1.60 + 0.30 * math.sin(au * math.pi)
        bite = (5.2 < t < 5.6) or (6.6 < t < 7.0) or (8.0 < t < 8.4)
        BK = dict(x=ax, z=az, yaw=math.pi * (0.7 + 0.5 * (1 - au)), walk=(t * 1.3) if 2.0 < t < 5.0 else None,
                  sit=1.0 if t > 5.0 else 0.0, head_pitch=-0.30 * (1 if t < 9.0 else 0.0) * (0.4 + 0.6 * (1 if bite else 0)),
                  head_yaw=0.5 * math.sin(t * 1.1) * (1 if t < 9.0 else 0.0) + (0.9 if t > 9.0 else 0.0),
                  tail_t=t * 1.2, blink=0.15 if bite else blink(t + 0.4), black=True)
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        slap = 1.0 if 10.8 < t < 11.4 else 0.0
        BB = dict(x=0.55, z=2.30, yaw=math.pi - 0.5 * smooth(8.4, 9.0, t) * (1 - smooth(11.6, 12.2, t)),
                  walk=None, sit=1.0, head_yaw=-0.4 * smooth(8.4, 9.0, t) * (1 - smooth(11.6, 12.2, t)),
                  tail_t=t * 0.9 + 3.0 * slap, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        faces += quad((0.25, 0.012, 2.08), (0.85, 0.012, 2.08), (0.85, 0.012, 2.52), (0.25, 0.012, 2.52), (196, 204, 216))
        faces += quad((ax - 0.28, 0.012, az - 0.20), (ax + 0.28, 0.012, az - 0.20),
                      (ax + 0.28, 0.012, az + 0.20), (ax - 0.28, 0.012, az + 0.20), (196, 204, 216))
        faces += quad((sx - 0.60, 0.012, sz - 0.45), (sx + 0.60, 0.012, sz - 0.45),
                      (sx + 0.60, 0.012, sz + 0.45), (sx - 0.60, 0.012, sz + 0.45), (204, 212, 222))
        cam = make_cam((0.10, 1.10, -2.30), (0.0, 1.00, 2.20))
    elif k == 47:
        # ЭП7 · вечер: тёплое окно, пар изо рта, рыба на инее и отпечаток-шедевр
        sky = sky_img("win_e", (74, 62, 108), (214, 138, 118))
        grid = False
        shadow = None
        snow = True
        faces += quad((-40, 0, -30), (40, 0, -30), (40, 0, 40), (-40, 0, 40), (226, 230, 240))
        faces += quad((-3.4, 0, 4.4), (3.4, 0, 4.4), (3.4, 3.4, 4.4), (-3.4, 3.4, 4.4), (92, 80, 96))
        faces += quad((-3.4, 3.30, 4.30), (3.4, 3.30, 4.30), (3.4, 3.44, 4.30), (-3.4, 3.44, 4.30), (240, 244, 250))
        faces += quad((-1.15, 1.05, 4.38), (1.15, 1.05, 4.38), (1.15, 2.45, 4.38), (-1.15, 2.45, 4.38), (86, 60, 48))
        faces += quad((-1.05, 1.15, 4.36), (1.05, 1.15, 4.36), (1.05, 2.35, 4.36), (-1.05, 2.35, 4.36), (250, 206, 128), True)
        sil_x = -0.70 + 1.40 * smooth(2.0, 6.0, t) - 1.40 * smooth(12.0, 14.5, t)
        if 1.5 < t < 14.8:
            faces += quad((sil_x - 0.22, 1.15, 4.26), (sil_x + 0.22, 1.15, 4.26), (sil_x + 0.22, 2.10, 4.26), (sil_x - 0.22, 2.10, 4.26), (96, 66, 74))
            faces += quad((sil_x - 0.10, 2.10, 4.26), (sil_x + 0.10, 2.10, 4.26), (sil_x + 0.10, 2.32, 4.26), (sil_x - 0.10, 2.32, 4.26), (96, 66, 74))
            if t < 12.0:
                faces += quad((sil_x + 0.24, 1.62, 4.26), (sil_x + 0.36, 1.62, 4.26), (sil_x + 0.36, 1.78, 4.26), (sil_x + 0.24, 1.78, 4.26), (240, 236, 230))
        faces += quad((-1.05, 1.15, 4.24), (1.05, 1.15, 4.24), (1.05, 1.50, 4.24), (-1.05, 1.50, 4.24), (234, 240, 248))
        faces += quad((-0.04, 1.05, 4.31), (0.04, 1.05, 4.31), (0.04, 2.45, 4.31), (-0.04, 2.45, 4.20), (122, 90, 62))
        faces += quad((-1.05, 1.71, 4.31), (1.05, 1.71, 4.31), (1.05, 1.79, 4.31), (-1.05, 1.79, 4.20), (122, 90, 62))
        faces += quad((-1.15, 1.05, 4.31), (-1.05, 1.05, 4.31), (-1.05, 2.45, 4.31), (-1.15, 2.45, 4.20), (122, 90, 62))
        faces += quad((1.05, 1.05, 4.31), (1.15, 1.05, 4.31), (1.15, 2.45, 4.31), (1.05, 2.45, 4.20), (122, 90, 62))
        faces += quad((-1.15, 2.35, 4.31), (1.15, 2.35, 4.31), (1.15, 2.45, 4.31), (-1.15, 2.45, 4.20), (122, 90, 62))
        faces += quad((-1.15, 1.05, 4.31), (1.15, 1.05, 4.31), (1.15, 1.15, 4.31), (-1.15, 1.15, 4.20), (122, 90, 62))
        # рыба на инее
        fish_q = [((-0.55, 1.90), (-0.15, 1.90), (-0.15, 2.10), (-0.55, 2.10)),
                  ((-0.15, 1.94), (0.00, 1.88), (0.00, 2.12), (-0.15, 2.06)),
                  ((-0.48, 1.96), (-0.44, 1.96), (-0.44, 2.00), (-0.48, 2.00))]
        for i, q in enumerate(fish_q):
            if t > 6.2 + i * 0.7:
                faces += quad((q[0][0], q[0][1], 4.22), (q[1][0], q[1][1], 4.22), (q[2][0], q[2][1], 4.22), (q[3][0], q[3][1], 4.22), (180, 200, 216), True)
        # снежный валик под окном и коты на нём
        faces += puff_ball(0.0, 0.30, 3.30, 0.45, (246, 248, 252))
        faces += puff_ball(-0.85, 0.24, 3.34, 0.30, (240, 244, 250))
        faces += puff_ball(0.85, 0.24, 3.34, 0.30, (240, 244, 250))
        turnB = 0.7 * smooth(3.0, 3.8, t) * (1 - smooth(9.0, 9.8, t)) + 0.7 * smooth(13.0, 13.8, t)
        BB = dict(x=0.0, z=3.30, yaw=0.0, walk=None, sit=1.0, lift=0.73,
                  head_yaw=math.pi * 0.0 + turnB, head_pitch=-0.05,
                  tail_t=t * 0.7, blink=blink(t), painted=True)
        M = dict(x=-0.85, z=3.34, yaw=0.15, walk=None, sit=1.0, lift=0.53,
                 head_yaw=0.5 * math.sin(t * 0.4) + turnB * 0.8, tail_t=t * 0.6 + 1.0,
                 blink=0.25 if 6.5 < t < 7.5 else blink(t + 0.5), grey=True)
        stretch = smooth(10.6, 11.2, t) * (1 - smooth(12.0, 12.6, t))
        BK = dict(x=0.85, z=3.34, yaw=-0.15, walk=None, sit=1.0 - 0.8 * stretch, pitch=0.25 * stretch,
                  head_yaw=-turnB * 0.8, tail_t=t * 2.4 * stretch + t * 0.8,
                  blink=blink(t + 1.1), black=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        cf, cl = cat_faces(M); faces += cf; lines += cl
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        for px_, py_ in ((0.0, 1.30), (-0.85, 1.10), (0.85, 1.10)):
            su = (t * 0.5 + px_) % 1.0
            faces += puff_ball(px_ + 0.05, py_ + 0.25 * su, 3.10 - 0.10 * su, 0.035 + 0.02 * su, (238, 240, 246))
        if t > 11.0:
            faces += quad((1.30, 0.012, 2.30), (1.80, 0.012, 2.30), (1.80, 0.012, 2.75), (1.30, 0.012, 2.75), (168, 178, 194))
            faces += quad((1.42, 0.014, 2.75), (1.68, 0.014, 2.75), (1.68, 0.014, 2.95), (1.42, 0.014, 2.95), (168, 178, 194))
            faces += [([(1.44, 0.014, 2.95), (1.50, 0.014, 3.05), (1.52, 0.014, 2.95)], (168, 178, 194), False, False)]
            faces += [([(1.58, 0.014, 2.95), (1.62, 0.014, 3.05), (1.66, 0.014, 2.95)], (168, 178, 194), False, False)]
        faces += quad((-0.30, 0.755, 3.08), (0.30, 0.755, 3.08), (0.30, 0.755, 3.52), (-0.30, 0.755, 3.52), (204, 212, 224))
        faces += quad((-1.10, 0.555, 3.12), (-0.60, 0.555, 3.12), (-0.60, 0.555, 3.56), (-1.10, 0.555, 3.56), (204, 212, 224))
        faces += quad((0.60, 0.555, 3.12), (1.10, 0.555, 3.12), (1.10, 0.555, 3.56), (0.60, 0.555, 3.56), (204, 212, 224))
        cam = make_cam((0.0, 1.05, -0.20), (0.0, 0.90, 3.30))
    elif k == 48:
        # ЭП8 ч1 · утро: коробка приехала, Борис обходит и нюхает
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        bx = -1.85 + 2.15 * smooth(0.6, 3.2, t)
        bz = 2.10
        faces += cardboard_box(bx, bz, yaw=0.10*math.sin(t*0.9), flap=0.85, y=0.016)
        if t < 3.2:
            px, pz = bx - 0.95, bz
            walkv = t*1.6
            yawv = math.pi/2
            hpush = 0.15
        elif t < 3.6:
            u = (t-3.2)/0.4
            px = (bx-0.95)*(1-u) + (-1.05)*u
            pz = bz*(1-u) + 2.10*u
            walkv = t*1.6
            yawv = math.atan2(0.30-px, bz-pz)
            hpush = 0.0
        else:
            ang = -1.57 + 1.62 * smooth(3.6, 8.2, t)
            px = 0.30 + 1.35*math.sin(ang)
            pz = bz - 1.25*math.cos(ang)
            walkv = t*1.6 if t < 8.6 else None
            yawv = math.atan2(0.30-px, bz-pz)
            hpush = 0.0
        sniff = 1.0 if 8.6 < t < 10.4 else 0.0
        BB = dict(x=px, z=pz, yaw=yawv, walk=walkv, head_pitch=0.35*sniff + hpush,
                  tail_t=t*(1.0+0.6*sniff), blink=blink(t), ear_tw=0.4 if 9.0 < t < 9.4 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=1.45, z=2.60, yaw=math.atan2(0.30-1.45, bz-2.60), sit=1.0,
                 head_yaw=0.25*math.sin(t*0.5), tail_t=t*0.6+1.0, blink=blink(t+0.7), grey=True)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(px, pz, 0.30, (70, 50, 36)), (1.45, 2.60, 0.30, (70, 50, 36))]
        cam = make_cam((0.10, 0.98, -0.80), (0.10, 0.64, 1.95))
    elif k == 49:
        # ЭП8 ч1 · примерка: Борис запрыгивает и садится, Мурка привстаёт заглянуть
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.85, y=0.016)
        if t < 1.4:
            blift, bzp, bsit = 0.0, 1.00, 0.0
        elif t < 2.0:
            blift, bzp, bsit = -0.07*math.sin(math.pi*(t-1.4)/0.6), 1.00, 0.0
        elif t < 2.8:
            u = (t-2.0)/0.8
            blift = 1.05*math.sin(math.pi*u)
            bzp = 1.00 + 1.10*u
            bsit = 0.0
        else:
            blift, bzp, bsit = 0.50, 2.10, 1.0
        BB = dict(x=0.30, z=bzp, yaw=0.0, lift=blift, sit=bsit,
                  head_pitch=0.10 if t > 2.8 else -0.10, tail_t=t*1.1,
                  blink=blink(t), ear_tw=0.4 if 3.2 < t < 3.6 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        mv = smooth(4.0, 6.5, t)
        mx = -1.10 + 0.35*mv
        mz = 1.40 + 0.10*mv
        rearv = 0.55*smooth(6.8, 7.5, t)*(1-smooth(10.5, 11.2, t))
        M = dict(x=mx, z=mz, yaw=math.atan2(0.30-mx, 2.10-mz), walk=t*1.5 if 4.0 < t < 6.5 else None,
                 rear=rearv, pitch=-0.45*rearv, lift=0.10*rearv, head_pitch=-0.15*rearv,
                 tail_t=t*0.7+2.0, blink=blink(t+1.3), grey=True)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(0.30, 1.00, 0.30/(1+blift*1.3)*(1-smooth(2.6, 3.2, t)), (70, 50, 36)), (mx, mz, 0.30, (70, 50, 36))]
        cam = make_cam((0.15, 0.92, -0.35), (0.30, 0.66, 2.00))
    elif k == 50:
        # ЭП8 ч1 · вечер: Борис спит в коробке, Мурка клубком, лампа горит
        sky = sky_img("room_n", (52, 46, 78), (122, 92, 96))
        grid = False
        faces += room_faces(night=True, lamp=1.0)
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.85, y=0.016)
        BB = dict(x=0.30, z=2.10, yaw=0.10*math.sin(t*0.3), sit=1.0, lift=0.50,
                  head_pitch=0.38, tail_t=t*0.5, blink=0.12, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=-0.75, z=1.35, yaw=0.7, sit=1.0, head_pitch=0.42,
                 tail_t=t*0.4+2.0, blink=0.12, grey=True)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        for i in range(3):
            su = (t*0.35 + i*0.33) % 1.0
            faces += puff_ball(0.62+0.06*i, 1.10+0.55*su, 1.95-0.12*su, 0.030+0.026*su, (226, 228, 238))
        shadow = [(0.30, 2.10, 0.32, (40, 28, 20)), (-0.75, 1.35, 0.30, (40, 28, 20))]
        cam = make_cam((0.0, 0.88, -0.30), (0.20, 0.64, 2.00))
    elif k == 51:
        # ЭП8 ч2 · утро: место занято Муркой, Борис возмущается
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.85, y=0.016)
        M = dict(x=0.30, z=2.10, yaw=0.0, sit=1.0, lift=0.50, grey=True,
                 head_yaw=0.30*math.sin(t*0.5), tail_t=t*0.8+1.0, blink=blink(t+0.4))
        cf, cl = cat_faces(M); faces += cf; lines += cl
        wv = smooth(1.0, 3.8, t)
        bxp = -1.60 + 1.05*wv
        bzp = 1.15 + 0.20*wv
        hop = 0.14*math.sin(math.pi*(t-6.4)/0.6) if 6.4 < t < 7.0 else 0.0
        BB = dict(x=bxp, z=bzp, yaw=math.atan2(0.30-bxp, 2.10-bzp), walk=t*1.5 if 1.0 < t < 3.8 else None,
                  lift=hop, head_pitch=-0.10*hop, tail_t=t*2.4, blink=blink(t),
                  ear_tw=0.5 if 5.2 < t < 5.6 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        shadow = [(0.30, 2.10, 0.32, (70, 50, 36)), (bxp, bzp, 0.30/(1+hop*2.0), (70, 50, 36))]
        cam = make_cam((0.05, 0.95, -0.50), (0.0, 0.66, 2.00))
    elif k == 52:
        # ЭП8 ч2 · музыкальные стулья: круги вокруг коробки, Барсик садится молча
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.85, y=0.016)
        wstop = min(t, 8.0)
        wa = wstop*1.05
        bpx = 0.30 + 1.35*math.sin(wa)
        bpz = 2.10 - 1.25*math.cos(wa)
        mpx = 0.30 + 1.35*math.sin(wa+math.pi+0.9)
        mpz = 2.10 - 1.25*math.cos(wa+math.pi+0.9)
        BB = dict(x=bpx, z=bpz, yaw=math.atan2(-math.cos(wa), math.sin(wa))+math.pi/2, walk=t*1.7 if t < 8.0 else None,
                  head_yaw=0.5*smooth(8.0, 8.8, t)*math.atan2(0.30-bpx, 2.10-bpz), tail_t=t*1.4, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=mpx, z=mpz, yaw=math.atan2(math.cos(wa+0.9), -math.sin(wa+0.9))+math.pi/2, walk=t*1.7 if t < 8.0 else None,
                 head_yaw=0.5*smooth(8.0, 8.8, t)*math.atan2(0.30-mpx, 2.10-mpz), tail_t=t*1.2+2.0, blink=blink(t+0.9), grey=True)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        if t < 6.2:
            kv = smooth(3.5, 6.2, t)
            kx = 2.90 - 1.75*kv
            kz = 3.00 - 0.50*kv
            klift, ksit = 0.0, 0.0
        elif t < 6.9:
            u = (t-6.2)/0.7
            kx = 1.15 - 0.85*u
            kz = 2.50 - 0.40*u
            klift, ksit = 0.95*math.sin(math.pi*u), 0.0
        else:
            kx, kz, klift, ksit = 0.30, 2.10, 0.50, 1.0
        BK = dict(x=kx, z=kz, yaw=math.atan2(0.30-kx, 2.10-kz), walk=t*1.4 if 3.5 < t < 6.2 else None,
                  lift=klift, sit=ksit, tail_t=t*0.9+4.0, blink=blink(t+1.7), black=True)
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        shadow = [(bpx, bpz, 0.30, (70, 50, 36)), (mpx, mpz, 0.30, (70, 50, 36)), (1.15, 2.50, 0.30/(1+klift*1.3), (70, 50, 36))]
        cam = make_cam((0.10, 1.10, -0.85), (0.0, 0.72, 2.00))
    elif k == 53:
        # ЭП8 ч2 · коробка с Барсиком уезжает по полу и возвращается победителем
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        u = smooth(1.2, 4.0, t)
        b = smooth(4.0, 4.8, t)*(1-smooth(4.8, 5.6, t))
        sx = 0.30 + 1.30*u - 0.30*b
        syaw = 0.12*math.sin(t*10)*smooth(1.2, 4.4, t)*(1-smooth(4.4, 5.2, t))
        faces += cardboard_box(sx, 2.10, yaw=syaw, flap=0.85, y=0.016)
        startl = smooth(4.0, 4.5, t)*(1-smooth(5.5, 6.2, t))
        BK = dict(x=sx, z=2.10, yaw=syaw, sit=1.0, lift=0.50, black=True,
                  head_pitch=-0.25*startl, ear_tw=0.5 if 4.0 < t < 4.6 else 0.0,
                  tail_t=t*1.6*startl + t*0.6, blink=blink(t+0.3))
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        h1 = 0.30*math.sin(math.pi*(t-1.2)/0.8) if 1.2 < t < 2.0 else 0.0
        w1 = smooth(6.5, 9.0, t)
        bxp = -0.60 - 0.30*(1-w1) + (sx-1.05-(-0.90))*w1
        bzp = 1.10 + 0.20*w1
        BB = dict(x=bxp, z=bzp, yaw=math.atan2(sx-bxp, 2.10-bzp), lift=h1, walk=t*1.6 if 6.5 < t < 9.0 else None,
                  head_pitch=0.20*w1, tail_t=t*1.3, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        h2 = 0.30*math.sin(math.pi*(t-1.4)/0.8) if 1.4 < t < 2.2 else 0.0
        mxp = -0.35 - 0.35*(1-w1) + (sx-0.45-(-0.70))*w1
        mpz = 2.95 + 0.30*(1-w1)
        M = dict(x=mxp, z=mpz, yaw=math.atan2(sx-mxp, 2.10-mpz), lift=h2, walk=t*1.6 if 6.5 < t < 9.0 else None,
                 head_pitch=0.20*w1, tail_t=t*1.1+3.0, blink=blink(t+1.1), grey=True)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(sx, 2.10, 0.34, (70, 50, 36)), (bxp, bzp, 0.30/(1+h1*2.0), (70, 50, 36)), (mxp, mpz, 0.30/(1+h2*2.0), (70, 50, 36))]
        cam = make_cam((0.15, 1.00, -0.70), (0.45, 0.68, 2.10))
    elif k == 54:
        # ЭП8 ч3 · человек вырезает окно: клапаны в крышу, проём спереди, обрезки
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        flapv = 0.85 - 0.80*smooth(1.0, 2.4, t)
        cutv = 1 if smooth(3.4, 3.9, t) > 0.5 else 0
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=flapv, cut=cutv, y=0.016)
        for i in range(4):
            if 3.4 < t < 4.8 + 0.2*i:
                cu = clamp01((t-3.4)/1.3)
                cxx = 0.30 + (i-1.5)*0.24
                cyy = 0.766 - 0.62*cu*cu
                faces += quad((cxx-0.06, cyy, 1.52-0.10*cu), (cxx+0.06, cyy, 1.52-0.10*cu),
                              (cxx+0.06, cyy+0.09, 1.52-0.10*cu), (cxx-0.06, cyy+0.09, 1.52-0.10*cu), CARD_D)
        wv = smooth(5.0, 7.0, t)
        bxp = -1.00 + 1.30*wv
        bzp = 1.25 - 0.20*wv
        BB = dict(x=bxp, z=bzp, yaw=math.atan2(0.30-bxp, 2.10-bzp), walk=t*1.5 if 5.0 < t < 7.0 else None,
                  head_pitch=0.30*smooth(7.2, 7.8, t), tail_t=t*1.0, blink=blink(t),
                  ear_tw=0.4 if 3.5 < t < 3.9 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=-1.60, z=1.60, yaw=math.atan2(0.30+1.60, 2.10-1.60), sit=1.0,
                 head_yaw=0.3*math.sin(t*0.6), tail_t=t*0.6+1.0, blink=blink(t+0.5), grey=True)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(bxp, bzp, 0.30, (70, 50, 36)), (-1.60, 1.60, 0.30, (70, 50, 36))]
        cam = make_cam((0.05, 0.92, -0.45), (0.20, 0.66, 2.00))
    elif k == 55:
        # ЭП8 ч3 · заселение: Мурка головой в окно, Борис на крыше, Барсик в очереди
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        M = dict(x=0.30, z=1.16, yaw=0.0, sit=1.0, lift=0.05, grey=True,
                 head_pitch=0.05, head_yaw=0.15*math.sin(t*0.7), tail_t=t*0.9+1.0, blink=blink(t+0.2))
        cf, cl = cat_faces(M); faces += cf; lines += cl
        BB = dict(x=0.30, z=2.10, yaw=0.15*math.sin(t*0.4), sit=1.0, lift=0.816, painted=True,
                  head_yaw=0.35*math.sin(t*0.5), tail_t=t*0.8, blink=blink(t))
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        BK = dict(x=1.15, z=1.28, yaw=math.atan2(0.30-1.15, 2.10-1.28), sit=1.0, black=True,
                  head_yaw=0.2*math.sin(t*0.6+2.0), tail_t=t*0.7+4.0, blink=blink(t+1.4))
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        shadow = [(0.30, 1.16, 0.30, (70, 50, 36)), (1.15, 1.28, 0.30, (70, 50, 36))]
        cam = make_cam((0.05, 0.98, -0.50), (0.20, 0.70, 2.00))
    elif k == 56:
        # ЭП8 ч3 · вечер: окна дома светятся, все мурчат, финал
        sky = sky_img("room_n", (52, 46, 78), (122, 92, 96))
        grid = False
        faces += room_faces(night=True, lamp=1.0)
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        faces += quad((-0.03, 0.196, 1.66), (0.63, 0.196, 1.66), (0.63, 0.636, 1.66), (-0.03, 0.636, 1.66), (255, 206, 128), True)
        for sxx in (-0.25, 0.85):
            faces += quad((sxx, 0.30, 2.05), (sxx, 0.30, 2.55), (sxx, 0.68, 2.55), (sxx, 0.68, 2.05), (255, 206, 128), True)
        M = dict(x=0.30, z=1.16, yaw=0.0, sit=1.0, lift=0.05, grey=True,
                 head_pitch=0.05, head_yaw=0.12*math.sin(t*0.5), tail_t=t*0.5+1.0, blink=0.25)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        BB = dict(x=0.30, z=2.10, yaw=0.0, sit=1.0, lift=0.816, painted=True,
                  head_pitch=0.35, tail_t=t*0.4, blink=0.12)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        BK = dict(x=1.20, z=2.35, yaw=0.7, sit=1.0, black=True,
                  head_pitch=0.45, tail_t=t*0.4+4.0, blink=0.12)
        cf, cl = cat_faces(BK); faces += cf; lines += cl
        for i in range(2):
            su = (t*0.4 + i*0.5) % 1.0
            faces += puff_ball(0.75+0.10*i, 1.00+0.45*su, 1.80-0.10*su, 0.028+0.022*su, (232, 226, 220))
        shadow = [(0.30, 1.16, 0.30, (40, 28, 20)), (1.20, 2.35, 0.30, (40, 28, 20))]
        cam = make_cam((0.0, 0.88, -0.35), (0.20, 0.66, 2.00))
    elif k == 57:
        # ЭП9 ч1 · весна: капель, лужи, Борис на обходе слышит писк
        sky = sky_img("dawn", (86, 96, 104), (170, 176, 182))
        grid = False
        faces += spring_yard(False, t)
        faces += human_house(-4.4, 4.3, yaw=0.45, s=0.75, night=False)
        wx = -2.0 + 2.4*smooth(0.5, 9.5, t)
        walking = t < 9.5
        BB = dict(x=wx, z=1.10, yaw=math.pi/2 if walking else math.atan2(1.7-wx, 2.45-1.10),
                  walk=t*1.7 if walking else None, head_pitch=0.0,
                  head_yaw=0.25*math.sin(t*1.1) if walking else 0.0,
                  tail_t=t*1.2, blink=blink(t), ear_tw=0.6 if 10.2 < t < 10.8 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        for i in range(2):
            u = (t*1.1 + i*0.5) % 1.0
            yy = 0.06 + 2.0*(1-u*u)
            faces += quad((-2.62+0.10*i, yy, 1.62+0.06*i), (-2.60+0.10*i, yy, 1.62+0.06*i),
                          (-2.60+0.10*i, yy+0.10, 1.62+0.06*i), (-2.62+0.10*i, yy+0.10, 1.62+0.06*i), (214, 228, 238))
        shadow = [(wx, 1.10, 0.30, (70, 50, 36))]
        cam = make_cam((0.1, 0.92, -1.5), (0.2, 0.55, 1.7))
    elif k == 58:
        # ЭП9 ч1 · под скамейкой: комочек шипит, Борис знакомится
        sky = sky_img("dawn", (86, 96, 104), (170, 176, 182))
        grid = False
        faces += spring_yard(False, t)
        calm = smooth(9.0, 10.2, t)
        K = dict(x=1.78, z=2.52, yaw=math.atan2(0.95-1.78, 1.62-2.52), scale=0.55, grey=True,
                 pitch=-0.18*(1-calm), rear=0.30*(1-calm), lift=0.0,
                 head_pitch=-0.12+0.55*calm, ear_tw=0.6 if (t % 1.7) < 0.5 and t < 9.5 else 0.0,
                 tail_t=t*(2.0-1.4*calm), blink=blink(t+0.4))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        BB = dict(x=0.95, z=1.62, yaw=math.atan2(1.78-0.95, 2.52-1.62), sit=1.0,
                  head_pitch=0.30+0.40*smooth(9.5, 10.8, t), tail_t=t*0.8,
                  blink=blink(t), ear_tw=0.4 if 11.0 < t < 11.4 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        shadow = [(1.78, 2.52, 0.18, (70, 50, 36)), (0.95, 1.62, 0.30, (70, 50, 36))]
        cam = make_cam((2.6, 0.75, 1.2), (1.2, 0.35, 2.3))
    elif k == 59:
        # ЭП9 ч1 · проводы домой: комочек скачет, дверь приоткрыта
        sky = sky_img("day", (96, 99, 105), (168, 170, 172))
        grid = False
        faces += spring_yard(False, t)
        faces += human_house(2.9, 4.3, yaw=-0.25, s=0.85, night=False, door_open=True, fence=False)
        def path59(tt):
            u1 = smooth(0.4, 8.0, tt); u2 = smooth(8.0, 11.0, tt)
            ax, az = -1.7 + 3.1*u1, 0.9 + 0.9*u1
            bx2, bz2 = ax + (2.3-ax)*u2, az + (1.75-az)*u2
            return bx2, bz2
        px, pz = path59(t)
        pp = path59(max(0.0, t-0.15))
        yawB = math.atan2(px-pp[0], pz-pp[1]) if t < 11.0 else math.atan2(3.1-px, 3.2-pz)
        BB = dict(x=px, z=pz, yaw=yawB, walk=t*1.6 if t < 11.0 else None,
                  head_yaw=0.5*math.sin(t*1.4) if 2.0 < t < 8.0 else 0.0,
                  tail_t=t*1.1, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        kt = max(0.0, t-0.55)
        kx, kz = path59(kt)
        kx, kz = kx-0.32, kz-0.32
        hop = 0.20*abs(math.sin(kt*math.pi/0.45)) if kt < 10.5 else 0.0
        kp = path59(max(0.0, kt-0.12))
        K = dict(x=kx, z=kz, yaw=math.atan2(kx-kp[0], kz-kp[1]), scale=0.55, grey=True,
                 lift=hop, tail_t=kt*2.2, blink=blink(kt+1.0),
                 head_pitch=0.2 if kt > 3.0 else 0.0)
        cf, cl = cat_faces(K); faces += cf; lines += cl
        shadow = [(px, pz, 0.30, (70, 50, 36)), (kx, kz, 0.18/(1+hop*2.0), (70, 50, 36))]
        cam = make_cam((-0.6, 1.0, -0.7), (2.2, 0.5, 2.2))
    elif k == 60:
        # ЭП9 ч2 · коробка-дом принимает комочка: круг почёта и прыжок внутрь
        sky = sky_img("room_d", (168, 178, 190), (206, 206, 202))
        grid = False
        faces += room_faces()
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        a6 = 6.0*1.15
        tx, tz = 0.30+0.95*math.sin(a6), 2.10-0.85*math.cos(a6)
        if t < 6.0:
            ang = t*1.15
            kx, kz = 0.45+0.85*math.sin(ang), 1.15-0.25*math.cos(ang)
            kl, ksit = 0.0, 0.0
            kyaw = ang + math.pi/2
        elif t < 6.5:
            kx, kz = tx, tz
            kl, ksit = -0.06*math.sin(math.pi*(t-6.0)/0.5), 0.0
            kyaw = math.atan2(0.30-kx, 2.10-kz)
        elif t < 7.3:
            u = (t-6.5)/0.8
            kl = 0.10+0.55*math.sin(math.pi*u)
            kx, kz = tx+(0.30-tx)*u, tz+(2.10-tz)*u
            ksit = 0.0
            kyaw = math.atan2(0.30-kx, 2.10-kz)
        else:
            kx, kz, kl, ksit = 0.30, 2.10, 0.62, 1.0
            kyaw = math.atan2(-0.6, -1.0)
        K = dict(x=kx, z=kz, yaw=kyaw, scale=0.55, grey=True, lift=kl, sit=ksit,
                 head_yaw=0.3*math.sin(t*1.2) if t > 7.3 else 0.0,
                 ear_tw=0.5 if 8.5 < t < 8.9 else 0.0, tail_t=t*1.4, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        M = dict(x=-1.25, z=3.20, yaw=math.atan2(0.30+1.25, 2.10-3.20), sit=1.0, lift=0.525, grey=True,
                 head_yaw=0.2*math.sin(t*0.6), tail_t=t*0.6, blink=blink(t+1.1))
        cf, cl = cat_faces(M); faces += cf; lines += cl
        BB = dict(x=-0.70, z=0.90, yaw=math.atan2(0.30+0.70, 2.10-0.90), sit=1.0,
                  head_pitch=0.15*math.sin(t*0.8), tail_t=t*0.9, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        sh = [(-0.70, 0.90, 0.30, (70, 50, 36)), (-1.25, 3.20, 0.30, (70, 50, 36))]
        if t < 7.3:
            sh.append((tx if t > 6.0 else kx, tz if t > 6.0 else kz, 0.18/(1+max(kl, 0.0)*1.6), (70, 50, 36)))
        shadow = sh
        cam = make_cam((0.15, 1.05, -0.85), (0.10, 0.55, 2.15))
    elif k == 61:
        # ЭП9 ч2 · ночь, первый гром: комочек молнией под стол, Борис-охрана рядом
        sky = sky_img("room_n", (52, 46, 78), (122, 92, 96))
        grid = False
        faces += room_faces(night=True, lamp=1.0)
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        if t < 3.7:
            kx, kz, kl, ksit = 0.30, 2.10, 0.62, 1.0
        elif t < 4.1:
            kx, kz, kl, ksit = 0.30, 2.10, 0.62-0.06*math.sin(math.pi*(t-3.7)/0.4), 1.0
        elif t < 4.8:
            u = (t-4.1)/0.7
            kl = 0.30+0.35*math.sin(math.pi*u)
            kx, kz = 0.30+(1.05-0.30)*u, 2.10+(3.30-2.10)*u
            ksit = 0.0
        else:
            kx, kz, kl, ksit = 1.05, 3.30, 0.0, 1.0
        K = dict(x=kx, z=kz, yaw=math.atan2(0.6-kx, 1.8-kz), scale=0.55, grey=True, lift=kl, sit=ksit,
                 pitch=0.12*smooth(4.8, 5.4, t), ear_tw=0.6 if 4.0 < t < 6.5 and (t % 0.9) < 0.4 else 0.0,
                 head_pitch=0.3*smooth(6.5, 7.5, t), tail_t=t*1.6, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        WP = ((1.20, 1.35), (1.25, 2.60), (0.30, 3.40), (0.35, 3.15))
        WT = (5.5, 6.2, 6.9, 7.5)
        if t < 5.5:
            bx2, bz2, bsit = 1.20, 1.35, 1.0
        elif t < 7.5:
            bsit = 0.0
            i = 0 if t < 6.2 else (1 if t < 6.9 else 2)
            u = smooth(WT[i], WT[i+1], t)
            bx2, bz2 = WP[i][0]+(WP[i+1][0]-WP[i][0])*u, WP[i][1]+(WP[i+1][1]-WP[i][1])*u
        else:
            bx2, bz2, bsit = 0.35, 3.15, 1.0
        BB = dict(x=bx2, z=bz2, yaw=math.atan2(-1.25-bx2, 3.05-bz2), sit=bsit,
                  walk=t*1.5 if 5.5 < t < 7.5 else None,
                  head_pitch=0.45*smooth(7.5, 8.5, t), tail_t=t*0.7, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=1.85, z=2.60, yaw=math.atan2(-1.0, 0.4), sit=1.0, grey=True,
                 head_pitch=0.3, tail_t=t*0.5+2.0, blink=blink(t+1.7))
        cf, cl = cat_faces(M); faces += cf; lines += cl
        sh = [(bx2, bz2, 0.30, (40, 28, 20)), (1.70, 2.95, 0.30, (40, 28, 20))]
        if t < 4.8:
            sh.append((0.30 if t > 3.7 else kx, 2.10 if t > 3.7 else kz, 0.18/(1+max(kl-0.62, 0.0)*1.6), (40, 28, 20)))
        else:
            sh.append((kx, kz, 0.18, (40, 28, 20)))
        shadow = sh
        cam = make_cam((2.1, 0.95, 0.3), (0.1, 0.55, 2.6))
    elif k == 62:
        # ЭП9 ч2 · ветер распахивает дверь: комочек уносит в ночь, Борис — за ним
        sky = sky_img("room_n", (52, 46, 78), (122, 92, 96))
        grid = False
        da = 1.05*smooth(2.0, 3.4, t)
        faces += room_faces(night=True, lamp=1.0, door_ang=da)
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        def run62u(u):
            if u <= 0.30:
                v = u/0.30
                return 1.05+(0.10-1.05)*v, 3.30+(3.55-3.30)*v
            if u <= 0.85:
                v = (u-0.30)/0.55
                return 0.10+(-3.35-0.10)*v, 3.55+(2.20-3.55)*v
            v = (u-0.85)/0.15
            return -3.35+(-4.60+3.35)*v, 2.20+(2.10-2.20)*v
        ku = smooth(5.0, 7.6, t)
        if t < 5.0:
            kx, kz = 1.05, 3.30
            kwalk = None
        else:
            kx, kz = run62u(ku)
            kwalk = t*3.0
        kp = run62u(max(0.0, ku-0.04))
        K = dict(x=kx, z=kz, yaw=math.atan2(kx-kp[0], kz-kp[1]), scale=0.55, grey=True,
                 walk=kwalk, pitch=0.10 if t < 5.0 else 0.0,
                 ear_tw=0.6 if 4.6 < t < 6.0 else 0.0, tail_t=t*2.4, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        bu = 0.41+0.50*smooth(6.6, 10.6, t)
        if t < 5.6:
            bx2, bz2, bsit, bwalk = 0.35, 3.15, 1.0, None
        elif t < 6.0:
            bx2, bz2, bsit, bwalk = 0.35, 3.15, 0.0, None
        elif t < 6.6:
            u = (t-6.0)/0.6
            bx2, bz2 = 0.35+(-0.60-0.35)*u, 3.15+(3.05-3.15)*u
            bsit, bwalk = 0.0, t*2.8
        else:
            bx2, bz2 = run62u(bu)
            bsit, bwalk = 0.0, (t*2.8 if t < 10.6 else None)
        bp = run62u(max(0.0, bu-0.04)) if t > 6.6 else (bx2, bz2)
        cr = -0.06*math.sin(math.pi*(t-5.8)/0.4) if 5.8 < t < 6.2 else 0.0
        BB = dict(x=bx2, z=bz2, yaw=math.atan2(bx2-bp[0], bz2-bp[1]) if t > 6.2 else math.atan2(-2.6-bx2, 2.2-bz2),
                  sit=bsit, walk=bwalk, lift=cr,
                  ear_tw=0.6 if 5.2 < t < 5.7 else 0.0, tail_t=t*1.8, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=-1.25, z=3.20, yaw=math.atan2(-2.0, -1.0), sit=1.0-smooth(5.4, 6.0, t), lift=0.525, grey=True,
                 tail_t=t*(1.0+1.5*smooth(5.4, 6.0, t)), blink=blink(t+1.1))
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(-1.25, 3.20, 0.30, (40, 28, 20))]
        if bx2 > -2.5:
            shadow.append((bx2, bz2, 0.30, (40, 28, 20)))
        if kx > -2.5:
            shadow.append((kx, kz, 0.18, (40, 28, 20)))
        cam = make_cam((0.9, 0.95, 0.1), (-1.6, 0.55, 2.6))
    elif k == 63:
        # ЭП9 ч3 · ночная улица под дождём: Борис читает след к сараю
        sky = sky_img("night", (22, 26, 40), (64, 70, 92))
        grid = False
        rain = True
        faces += spring_yard(True, t)
        faces += human_house(-3.4, 4.0, yaw=0.45, s=0.85, night=True, glow=1.0)
        wx = -1.8 + 3.2*smooth(0.4, 10.5, t)
        walking = t < 10.5
        BB = dict(x=wx, z=0.90, yaw=math.pi/2 if walking else math.atan2(2.3-wx, 2.75-0.90),
                  walk=t*2.0 if walking else None,
                  head_yaw=0.35*math.sin(t*1.3) if walking else 0.0,
                  head_pitch=-0.45*smooth(11.0, 11.8, t), tail_t=t*1.4,
                  blink=blink(t), ear_tw=0.5 if 12.0 < t < 12.5 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        shadow = [(wx, 0.90, 0.30, (40, 28, 20))]
        cam = make_cam((0.0, 0.95, -1.4), (0.3, 0.6, 1.8))
    elif k == 64:
        # ЭП9 ч3 · комочек на сарае: бочка, приступок, тянется — и комочек на груди
        sky = sky_img("night", (22, 26, 40), (64, 70, 92))
        grid = False
        rain = True
        faces += spring_yard(True, t)
        faces += box((2.3, 0.30, 2.75), (0.95, 0.60, 0.85), (92, 68, 46))
        faces += box((2.3, 0.66, 2.75), (1.15, 0.08, 1.05), (118, 88, 60))
        faces += box((1.45, 0.35, 2.05), (0.52, 0.70, 0.52), (108, 82, 58))
        st = smooth(4.0, 4.8, t)
        if t < 2.0:
            bx2, bz2 = -0.4+1.55*smooth(0.2, 1.8, t), 1.35+0.30*smooth(0.2, 1.8, t)
            blift, bw = 0.0, t*1.8
        elif t < 2.7:
            u = (t-2.0)/0.7
            bx2, bz2 = 1.15, 1.65
            blift, bw = 0.75*math.sin(math.pi*u), None
        elif t < 6.2:
            bx2, bz2 = 1.45, 2.05
            blift, bw = 0.70+0.30*st, None
        elif t < 7.0:
            u = (t-6.2)/0.8
            bx2, bz2 = 1.45+(1.05-1.45)*u, 2.05+(1.55-2.05)*u
            blift, bw = 0.70*(1-u), t*1.6
        else:
            bx2, bz2, blift, bw = 1.05, 1.55, 0.0, None
        yawB = math.atan2(2.3-bx2, 2.75-bz2) if t < 6.2 else math.atan2(0.4-bx2, 0.9-bz2)
        rearv = 0.9*st*(1-smooth(6.2, 6.6, t))
        BB = dict(x=bx2, z=bz2, yaw=yawB, walk=bw, lift=blift, rear=rearv,
                  pitch=-0.5*st*(1-smooth(6.2, 6.6, t)), sit=0.0,
                  head_pitch=-0.3*st+0.5*smooth(7.0, 7.8, t), tail_t=t*1.6,
                  blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        if t < 5.4:
            kx, kz, kl = 2.3, 2.75, 0.74
            ksit, kyaw = 0.0, math.atan2(bx2-2.3, bz2-2.75)
        elif t < 6.2:
            u = (t-5.4)/0.8
            kl = 0.74+0.35*math.sin(math.pi*u)
            kx, kz = 2.3+(bx2+0.30*math.sin(yawB)-2.3)*u, 2.75+(bz2+0.30*math.cos(yawB)-2.75)*u
            ksit, kyaw = 0.0, yawB+math.pi
        else:
            kx, kz = bx2+0.30*math.sin(yawB), bz2+0.30*math.cos(yawB)
            kl, ksit, kyaw = 0.38, 0.0, yawB+math.pi
        K = dict(x=kx, z=kz, yaw=kyaw, scale=0.55, grey=True, lift=kl, sit=ksit,
                 pitch=0.15 if t < 5.4 else 0.25, ear_tw=0.6 if t < 5.4 and (t % 1.1) < 0.4 else 0.0,
                 head_pitch=0.4*smooth(6.4, 7.2, t), tail_t=t*1.2, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        sh = [(bx2 if t < 2.0 or t > 6.2 else 1.45, bz2 if t < 2.0 or t > 6.2 else 2.05,
               0.30/(1+max(blift, 0.0)*1.3), (40, 28, 20))]
        if t < 5.4:
            sh.append((2.3, 2.75, 0.16, (40, 28, 20)))
        shadow = sh
        cam = make_cam((2.6, 1.0, 0.2), (1.3, 0.65, 1.9))
    elif k == 65:
        # ЭП9 ч3 · финал-крюк: несёт комочка к горящему окну, из ворот выходит Тень
        sky = sky_img("night", (22, 26, 40), (64, 70, 92))
        grid = False
        rain = True
        faces += spring_yard(True, t)
        faces += human_house(-3.4, 4.0, yaw=0.45, s=0.85, night=True, glow=1.0)
        u = smooth(0.5, 8.0, t)
        bx2, bz2 = 1.05+(-0.55-1.05)*u, 1.55+(1.25-1.55)*u
        yawB = math.atan2(-1.6, -0.3)
        if t < 9.2:
            yawB = math.atan2(-1.6, -0.3)
        else:
            yawB = math.atan2(1.5-bx2, 1.9-bz2)
        arch = smooth(9.4, 10.2, t)
        BB = dict(x=bx2, z=bz2, yaw=yawB, walk=t*1.6 if t < 8.0 else None,
                  pitch=-0.30*arch, rear=0.5*arch, sit=0.0,
                  head_pitch=0.3*(1-arch), ear_tw=0.6 if t > 9.4 and (t % 0.8) < 0.3 else 0.0,
                  tail_t=t*(1.4+1.6*arch), blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        if t < 9.2:
            kx, kz = bx2+0.28*math.sin(math.atan2(-1.6, -0.3)), bz2+0.28*math.cos(math.atan2(-1.6, -0.3))
            kl, ksit = 0.40, 0.0
        else:
            v = smooth(9.2, 9.8, t)
            kx, kz = bx2+0.28*math.sin(yawB)-1.00*v*math.sin(yawB), bz2+0.28*math.cos(yawB)-1.00*v*math.cos(yawB)
            kl, ksit = 0.40*(1-v), 1.0 if v > 0.8 else 0.0
        kyaw = yawB if t < 9.2 else yawB+math.pi
        K = dict(x=kx, z=kz, yaw=kyaw, scale=0.55, grey=True, lift=kl, sit=ksit,
                 pitch=0.25 if t < 9.2 else 0.0, head_pitch=0.3 if t < 9.2 else -0.1,
                 tail_t=t*1.0, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        dv = smooth(8.2, 10.0, t)
        dx, dz = 2.6+(1.5-2.6)*dv, 2.6+(1.9-2.6)*dv
        if t > 8.2:
            faces += dog_faces(dx, dz, math.atan2(bx2-dx, bz2-dz), t)
        sh = [(bx2, bz2, 0.30, (40, 28, 20))]
        if t >= 9.6:
            sh.append((kx, kz, 0.18, (40, 28, 20)))
        if t > 8.2:
            sh.append((dx, dz, 0.34, (40, 28, 20)))
        shadow = sh
        cam = make_cam((0.3, 0.85, -1.5), (0.3, 0.5, 1.7))
    elif k == 66:
        # ЭП10 ч1: стойка снята — Тень садится и смотрит в ворота, дождь кончился
        sky = sky_img("night", (24, 28, 44), (70, 76, 96))
        grid = False
        faces += spring_yard(True, t)
        faces += human_house(-3.4, 4.0, yaw=0.45, s=0.85, night=True, glow=0.6)
        arch = 1.0-smooth(4.0, 7.0, t)
        bx2, bz2 = -0.55, 1.25
        yawB = math.atan2(1.5-bx2, 1.9-bz2)
        BB = dict(x=bx2, z=bz2, yaw=yawB, sit=0.0, pitch=-0.30*arch, rear=0.5*arch,
                  head_pitch=0.25*(1-arch), ear_tw=0.6 if 7.5 < t < 8.0 else 0.0,
                  tail_t=t*(1.4+1.6*arch), blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        kx, kz = -0.15, 0.95
        K = dict(x=kx, z=kz, yaw=yawB, scale=0.55, grey=True, lift=0.0, sit=0.0,
                 head_pitch=0.2, tail_t=t*1.2, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        g = smooth(6.0, 8.0, t)
        dvx = (bx2-1.5)*(1-g)+(3.3-1.5)*g
        dvz = (bz2-1.9)*(1-g)+(3.4-1.9)*g
        faces += dog_faces(1.5, 1.9, math.atan2(dvx, dvz), t, sit=smooth(5.0, 7.0, t))
        shadow = [(bx2, bz2, 0.30, (40, 28, 20)), (kx, kz, 0.18, (40, 28, 20)), (1.5, 1.9, 0.34, (40, 28, 20))]
        cam = make_cam((0.15, 0.9, -1.7), (0.45, 0.5, 1.9))
    elif k == 67:
        # ЭП10 ч1: у ворот пустая миска; Тень ложится и ждёт; Борис решает
        sky = sky_img("night", (22, 26, 40), (64, 70, 92))
        grid = False
        faces += spring_yard(True, t)
        faces += human_house(-3.4, 4.0, yaw=0.45, s=0.85, night=True, glow=0.4)
        faces += bowl_prop(2.2, 3.1, (96, 96, 104))
        liev = smooth(4.0, 6.0, t)
        faces += dog_faces(2.9, 3.2, -1.2, t, sit=1-liev, lie=liev, headp=-0.15*liev)
        if t < 9.0:
            bx2, bz2, bw = 1.3, 1.8, None
            yawB = math.atan2(2.9-bx2, 3.2-bz2)
        else:
            u = smooth(9.0, 14.0, t)
            bx2, bz2 = 1.3+(-2.2-1.3)*u, 1.8+(2.3-1.8)*u
            bw = t*1.8
            yawB = math.atan2(-2.8, 0.7)
        BB = dict(x=bx2, z=bz2, yaw=yawB, walk=bw, sit=1.0 if t < 9.0 else 0.0,
                  head_pitch=0.15, tail_t=t*1.4, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        shadow = [(2.9, 3.2, 0.34, (40, 28, 20))]
        if bx2 > -2.3:
            shadow.append((bx2, bz2, 0.30, (40, 28, 20)))
        cam = make_cam((2.0, 0.9, 0.9), (2.8, 0.35, 3.2))
    elif k == 68:
        # ЭП10 ч1: рассветная кухня — Борис занимает сосиску со стола
        sky = sky_img("dawn", (72, 76, 84), (152, 154, 157))
        faces += room_faces(night=False, lamp=0.0, door_ang=1.05)
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        K0 = dict(x=0.30, z=2.10, yaw=0.4, scale=0.55, grey=True, lift=0.62, sit=1.0,
                  head_pitch=0.35, tail_t=t*0.5, blink=1.0 if (t % 3.0) < 2.4 else 0.0)
        cf, cl = cat_faces(K0); faces += cf; lines += cl
        if t < 3.5:
            u = smooth(0.5, 3.5, t)
            bx2, bz2 = -2.4+(-1.9+2.4)*u, 2.2+(2.7-2.2)*u
            blift, bw = 0.0, t*2.6
        elif t < 4.0:
            bx2, bz2 = -1.9, 2.7
            blift, bw = -0.06*math.sin(math.pi*(t-3.5)/0.5), None
        elif t < 4.8:
            u = (t-4.0)/0.8
            bx2, bz2 = -1.9+(-1.5+1.9)*u, 2.7+(3.3-2.7)*u
            blift, bw = 0.525*math.sin(math.pi*u)*0.9+0.525*u, None
        else:
            bx2, bz2, blift, bw = -1.5, 3.3, 0.525, None
        yawB = math.atan2(-1.55-bx2, 3.42-bz2) if t < 6.4 else math.atan2(-1.2-bx2, 2.6-bz2)
        if t >= 6.4 and t < 7.2:
            u = (t-6.4)/0.8
            bx2, bz2 = -1.5+(-1.2+1.5)*u, 3.3+(2.6-3.3)*u
            blift = 0.525*(1-u)
        if t >= 8.0:
            u = smooth(8.0, 11.0, t)
            bx2, bz2 = -1.2+(-2.5+1.2)*u, 2.6+(2.1-2.6)*u
            blift, bw = 0.0, t*2.6
        BB = dict(x=bx2, z=bz2, yaw=yawB, walk=bw, lift=blift, sit=0.0,
                  head_pitch=0.2 if t > 5.2 else 0.0, tail_t=t*1.5, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        if t < 5.2:
            faces += sausage_faces(-1.55, 0.545, 3.42, 0.6)
        elif bx2 > -2.4:
            faces += sausage_faces(bx2+0.26*math.sin(yawB), blift+0.40, bz2+0.26*math.cos(yawB), yawB)
        M = dict(x=-2.0, z=1.2, yaw=math.atan2(0.6, 1.6), sit=1.0, lift=0.05, grey=True,
                 head_pitch=0.45, tail_t=t*0.4, blink=1.0 if (t % 4.0) < 3.4 else 0.0)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(0.30, 2.10, 0.55, (70, 50, 36))]
        if -2.4 < bx2 < 0.9:
            shadow.append((bx2, bz2, 0.30/(1+max(blift, 0.0)*1.6), (70, 50, 36)))
        cam = make_cam((1.6, 1.25, 1.5), (-1.6, 0.62, 3.3))
    elif k == 69:
        # ЭП10 ч2: общая сосиска на рассвете
        sky = sky_img("dawn", (72, 76, 84), (152, 154, 157))
        grid = False
        faces += spring_yard(False, t)
        faces += human_house(-4.4, 4.3, yaw=0.45, s=0.75, night=False)
        faces += bowl_prop(2.2, 3.1, (96, 96, 104))
        if t < 4.0:
            u = smooth(0.5, 4.0, t)
            bx2, bz2 = -1.8+(0.9+1.8)*u, 2.6+(2.55-2.6)*u
            bw = t*2.4
        elif t < 5.5:
            u = smooth(4.2, 5.5, t)
            bx2, bz2 = 0.9+(-0.2-0.9)*u, 2.55+(2.3-2.55)*u
            bw = t*2.4
        else:
            bx2, bz2, bw = -0.2, 2.3, None
        yawB = math.atan2(2.6-bx2, 3.1-bz2)
        BB = dict(x=bx2, z=bz2, yaw=yawB, walk=bw, sit=1.0 if t > 5.5 else 0.0,
                  head_pitch=0.15, tail_t=t*1.5, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        if t < 4.2:
            faces += sausage_faces(bx2+0.26*math.sin(yawB), 0.40, bz2+0.26*math.cos(yawB), yawB)
        else:
            faces += sausage_faces(0.9, 0.045, 2.9, 1.1)
        if t < 5.5:
            dx, dz = 2.6, 3.1
            eatv, wagv = 0.0, 0.0
        elif t < 7.5:
            u = smooth(5.5, 7.5, t)
            dx, dz = 2.6+(1.5-2.6)*u, 3.1+(3.0-3.1)*u
            eatv, wagv = 0.0, 0.0
        else:
            dx, dz = 1.5, 3.0
            eatv = 1.0
            wagv = smooth(9.0, 10.5, t)
        faces += dog_faces(dx, dz, math.atan2(0.9-dx, 2.9-dz), t, eat=eatv, wag=wagv)
        shadow = [(0.9, 2.9, 0.10, (70, 50, 36))]
        if bx2 > -2.0:
            shadow.append((bx2, bz2, 0.30, (70, 50, 36)))
        shadow.append((dx, dz, 0.34, (70, 50, 36)))
        cam = make_cam((-0.9, 0.85, 1.1), (1.3, 0.35, 3.0))
    elif k == 70:
        # ЭП10 ч2: скамейка — Тень облизывает комочка
        sky = sky_img("day", (128, 168, 208), (196, 216, 232))
        grid = False
        faces += spring_yard(False, t)
        faces += human_house(-4.4, 4.3, yaw=0.45, s=0.75, night=False)
        lick = smooth(6.0, 7.0, t)*(1-smooth(9.0, 9.6, t))
        K = dict(x=1.75, z=2.45, yaw=math.atan2(2.35-1.75, 2.15-2.45), scale=0.55, grey=True,
                 lift=0.575, sit=1.0, head_pitch=0.35*lick, tail_t=t*1.1, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        faces += dog_faces(2.35, 2.15, math.atan2(1.75-2.35, 2.45-2.15), t, lie=1.0,
                           wag=0.5, headp=-0.30*lick)
        BB = dict(x=0.7, z=1.5, yaw=math.atan2(1.75-0.7, 2.45-1.5), sit=1.0,
                  tail_t=t*1.2, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        shadow = [(0.7, 1.5, 0.30, (70, 50, 36)), (2.35, 2.15, 0.34, (70, 50, 36))]
        cam = make_cam((3.2, 0.8, 1.6), (1.7, 0.5, 2.45))
    elif k == 71:
        # ЭП10 ч2: имя и место — комочек в коробке, Борис на крыше
        sky = sky_img("day", (128, 168, 208), (196, 216, 232))
        faces += room_faces(night=False, lamp=0.0, door_ang=0.0)
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        K = dict(x=0.30, z=1.85, yaw=0.3*math.sin(t*0.5), scale=0.55, grey=True, lift=0.62, sit=1.0,
                 ear_tw=0.5 if 6.0 < t < 6.4 else 0.0, tail_t=t*1.3, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        BB = dict(x=0.30, z=2.25, yaw=math.pi+0.2*math.sin(t*0.4), sit=1.0, lift=0.86, painted=True,
                  head_yaw=0.3*math.sin(t*0.7), tail_t=t*0.9, blink=blink(t))
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=1.6, z=3.3, yaw=math.atan2(0.3-1.6, 2.1-3.3), sit=1.0, lift=0.0, grey=True,
                 tail_t=t*0.6, blink=blink(t+1.1))
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(0.30, 2.10, 0.55, (70, 50, 36)), (1.6, 3.3, 0.30, (70, 50, 36))]
        cam = make_cam((0.15, 1.05, -0.85), (0.10, 0.55, 2.15))
    elif k == 72:
        # ЭП10 ч3: вечер — вторая миска полна, Тень спит у крыльца
        sky = sky_img("night", (22, 26, 40), (64, 70, 92))
        grid = False
        faces += spring_yard(True, t)
        faces += human_house(-3.4, 4.0, yaw=0.45, s=0.85, night=True, glow=1.0)
        faces += bowl_prop(2.2, 3.1, (96, 96, 104), food=True)
        faces += dog_faces(-1.9, 2.6, math.atan2(-3.0+1.9, 3.4-2.6), t, lie=1.0, headp=-0.25)
        BB = dict(x=-1.1, z=1.7, yaw=math.atan2(-3.0+1.1, 3.6-1.7), sit=1.0,
                  tail_t=t*1.0, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        K = dict(x=-0.65, z=1.5, yaw=math.atan2(-3.0+0.65, 3.6-1.5), scale=0.55, grey=True,
                 lift=0.0, sit=1.0, head_pitch=0.25, tail_t=t*0.9, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        shadow = [(-1.9, 2.6, 0.34, (40, 28, 20)), (-1.1, 1.7, 0.30, (40, 28, 20)), (-0.65, 1.5, 0.18, (40, 28, 20))]
        cam = make_cam((0.5, 0.8, 0.3), (-1.6, 0.5, 2.6))
    elif k == 73:
        # ЭП10 ч3: рассвет-зеркало — три силуэта смотрят на улицу
        sky = sky_img("dawnw", (86, 80, 92), (214, 170, 142))
        grid = False
        faces += spring_yard(False, t)
        BB = dict(x=-0.5, z=1.3, yaw=0.0, sit=1.0, head_pitch=0.1*math.sin(t*0.6),
                  tail_t=t*0.8, blink=blink(t), painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        K = dict(x=-0.05, z=1.5, yaw=0.0, scale=0.55, grey=True, lift=0.0, sit=1.0,
                 ear_tw=0.5 if 5.0 < t < 5.4 else 0.0, tail_t=t*1.0, blink=blink(t+0.6))
        cf, cl = cat_faces(K); faces += cf; lines += cl
        faces += dog_faces(0.55, 1.35, 0.0, t, lie=1.0, wag=0.3, headp=0.1*math.sin(t*0.5))
        shadow = [(-0.5, 1.3, 0.30, (70, 50, 36)), (-0.05, 1.5, 0.18, (70, 50, 36)), (0.55, 1.35, 0.34, (70, 50, 36))]
        cam = make_cam((0.0, 0.62, -1.15), (0.0, 0.40, 2.4))
    elif k == 74:
        # ЭП10 ч3: финал — коробка горит, все дома
        sky = sky_img("night", (22, 26, 40), (64, 70, 92))
        faces += room_faces(night=True, lamp=1.0, door_ang=0.0)
        faces += cardboard_box(0.30, 2.10, yaw=0.0, flap=0.05, cut=2, y=0.016)
        K = dict(x=0.30, z=2.10, yaw=0.5, scale=0.55, grey=True, lift=0.62, sit=1.0,
                 head_pitch=0.3, tail_t=t*0.5, blink=1.0 if (t % 3.5) < 2.9 else 0.0)
        cf, cl = cat_faces(K); faces += cf; lines += cl
        BB = dict(x=-0.75, z=1.30, yaw=math.atan2(0.3+0.75, 2.1-1.30), sit=1.0,
                  head_pitch=0.30, tail_t=t*0.7, blink=1.0 if (t % 4.0) < 3.3 else 0.0, painted=True)
        cf, cl = cat_faces(BB); faces += cf; lines += cl
        M = dict(x=-1.60, z=1.60, yaw=math.atan2(0.3+1.6, 2.1-1.6), sit=1.0, lift=0.05, grey=True,
                 head_pitch=0.4, tail_t=t*0.4, blink=1.0 if (t % 4.5) < 3.8 else 0.0)
        cf, cl = cat_faces(M); faces += cf; lines += cl
        shadow = [(0.30, 2.10, 0.55, (40, 28, 20)), (-0.75, 1.30, 0.30, (40, 28, 20)), (-1.60, 1.60, 0.30, (40, 28, 20))]
        cam = make_cam((0.5, 0.9, 0.1), (0.3, 0.5, 2.1))
    else:
        sky = sky_img("studio", (118, 118, 121), (162, 162, 164))
        cam = make_cam((0, 0.8, -2.6), (0, 0.4, 0))
    img = sky.copy()
    dr = ImageDraw.Draw(img)
    if grid: draw_grid(dr, cam)
    if shadow:
        shs = shadow if (shadow and isinstance(shadow[0], (list, tuple))) else [shadow]
        for sh in shs:
            x, z = sh[0], sh[1]
            r = sh[2] if len(sh) > 2 else 0.35
            col = sh[3] if len(sh) > 3 else (95, 95, 97)
            lite = tuple(min(255, c+22) for c in col)
            outer, inner = [], []
            for kk in range(16):
                a = math.radians(360.0*kk/16.0)
                ca, sa = math.cos(a), math.sin(a)
                outer.append((x + r*ca, 0.018, z + r*0.78*sa))
                inner.append((x + r*0.66*ca, 0.018, z + r*0.52*sa))
            faces = [(outer, lite, True, False, 0.22), (inner, col, True, False, 0.22)] + faces
    proj = []
    for item in faces:
        q, col, emis = item[0], item[1], item[2]
        ol = item[3] if len(item) > 3 else False
        ymax = max(p[1] for p in q); ymean = sum(p[1] for p in q)/len(q)
        cs = [cam_space(p, cam) for p in q]
        clp = []
        nn = len(cs)
        for i in range(nn):
            a, b = cs[i], cs[(i + 1) % nn]
            ain, binp = a[2] >= 0.15, b[2] >= 0.15
            if ain: clp.append(a)
            if ain != binp:
                tt = (0.15 - a[2]) / (b[2] - a[2])
                clp.append(tuple(a[j] + (b[j] - a[j]) * tt for j in range(3)))
        if len(clp) < 3: continue
        pp = [project_cs(p) for p in clp]
        depth = sum(p[2] for p in pp)/len(pp)
        bias = item[4] if len(item) > 4 else 0.0
        proj.append((depth - bias, [(p[0], p[1]) for p in pp], shade((q, col, emis)), ol, ymean, ymax))
    ground = [p for p in proj if p[5] <= 0.035]   # horizontal layers of floor/rug/shadow
    objs = [p for p in proj if p[5] > 0.035]
    ground.sort(key=lambda x: (x[4], -x[0]))      # higher Y = closer to camera = on top
    objs.sort(key=lambda x: -x[0])
    for depth, poly, col, ol, ymean, ymax in ground + objs:
        dr.polygon(poly, fill=col, outline=col)
        if ol:
            dr.line(poly + [poly[0]], fill=(36, 36, 40), width=2, joint="curve")
    for pa, pb in lines:
        qa, qb = project(pa, cam), project(pb, cam)
        if qa and qb:
            dr.line([qa[0], qa[1], qb[0], qb[1]], fill=(238, 238, 238), width=2)
    if rain:
        for i in range(70):
            xi = ((i*137) % 100)/100.0*8 - 4
            zi = ((i*71) % 100)/100.0*9 - 2.0
            yy = 2.3 - ((t*3.0 + i*0.37) % 2.3)
            pa, pb = project((xi, yy, zi), cam), project((xi-0.03, yy+0.28, zi), cam)
            if pa and pb:
                dr.line([pa[0], pa[1], pb[0], pb[1]], fill=(205, 215, 230), width=1)
    tt = t if ot is None else ot
    if snow:
        for i in range(46):
            xi = ((i*97) % 100)/100.0*7.0 - 3.5
            zi = ((i*53) % 100)/100.0*8.0 - 1.5
            yy = 2.4 - ((t*0.55 + i*0.21) % 2.4)
            xx = xi + 0.18*math.sin(t*0.9 + i)
            pa = project((xx, yy, zi), cam)
            if pa:
                dr.ellipse([pa[0]-2, pa[1]-2, pa[0]+2, pa[1]+2], fill=(246, 249, 253))
    for im, ta, tb in ovl_imgs:
        if ta <= tt <= tb:
            img = img.convert("RGBA")
            img.alpha_composite(im)
            img = img.convert("RGB")
            dr = ImageDraw.Draw(img)
    return img

def render_scene(k, ovl, out_path, only_t=None, D=None, tscale=1.0):
    S = B.scenes[k] if k < len(B.scenes) else {}
    Dl = D if D is not None else S.get("D", 10.0)
    ovl_imgs = [(Image.open(p).convert("RGBA"), a, b) for p, a, b in ovl]
    if only_t is not None:
        img = render_frame(k, only_t, ovl_imgs)
        img.save(out_path)
        return
    N = int(round(Dl*FPS))
    proc = subprocess.Popen([FF, "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                             "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "fast",
                             "-crf", "20", "-pix_fmt", "yuv420p", out_path],
                            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for i in range(N):
        img = render_frame(k, i/FPS*tscale, ovl_imgs, ot=i/FPS)
        proc.stdin.write(img.tobytes())
    proc.stdin.close(); proc.wait()
    print("scene", k, "rendered", N, "frames ->", out_path)

if __name__ == "__main__":
    ovl = B.make_overlays()
    if len(sys.argv) > 1 and sys.argv[1] == "preview":
        ts = [5.0, 5.0, 11.0, 8.0, 8.0, 12.0, 4.0]
        for k in range(len(B.scenes)):
            render_scene(k, ovl[k], os.path.join(TMP, f"prev_{k}.png"), only_t=ts[k])
        print("previews done")
    else:
        for k in range(len(B.scenes)):
            render_scene(k, ovl[k], os.path.join(TMP, f"seg{k}.mp4"))
        B.assemble()
