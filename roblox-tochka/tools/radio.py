"""Радио «Табуретка» и звонок «Камикадзе»: из сухих записей ведущего — эфир, из нот — мелодия.
Запуск из папки roblox-tochka: python3 tools/radio.py. Нужны numpy, scipy, imageio-ffmpeg."""
import re, subprocess, wave
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly
import imageio_ffmpeg

R = 44100
rng = np.random.default_rng(7)
note = lambda n: 220 * 2 ** (n / 12)

def band(x, lo, hi, order=4):
    return sosfilt(butter(order, [lo, hi], "band", fs=R, output="sos"), x)

def voice(i):
    w = wave.open(f"radio/raw/0{i}.wav")
    x = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768
    return resample_poly(x, R, w.getframerate())

def level(x):  # быстрый уровень громкости: по нему работает сжатие и приглушается подложка
    return np.sqrt(sosfilt(butter(1, 9, fs=R, output="sos"), x * x).clip(1e-9))

def squeeze(x, k=0.55, at=0.1):  # эфирное сжатие: тихое подтянуто, голос стоит плотно
    e = level(x).clip(0.012)
    return x * (at / e) ** k

def tone(f, dur, shape="saw"):
    t = np.arange(int(R * dur)) / R
    p = (f * t) % 1
    x = 2 * p - 1 if shape == "saw" else np.sign(p - 0.5) if shape == "square" else np.sin(2 * np.pi * f * t)
    return x * np.minimum(1, t / 0.006) * np.minimum(1, (dur - t).clip(0) / 0.03)

def add(out, x, at, g):
    i = int(at * R); n = min(len(x), len(out) - i)
    if n > 0: out[i:i + n] += x[:n] * g

def bed(dur, bpm=112):  # своя подложка: бас, аккорды, тарелочка
    out = np.zeros(int(R * dur)); q = 60 / bpm; b = 0
    chords = [(0, 3, 7), (-4, 0, 3), (-7, -4, 0), (-2, 2, 5)]
    while b * q < dur:
        c = chords[(b // 4) % 4]
        t = np.arange(int(R * 0.22)) / R
        add(out, np.sin(2 * np.pi * (48 * t + 5 * (1 - np.exp(-t * 34)))) * np.exp(-t * 13), b * q, 0.9)
        for e in (0, 0.5):
            add(out, tone(note(c[0] - 24 + (12 if e else 0)), q * 0.4, "saw"), (b + e) * q, 0.22)
        for n in c:
            add(out, tone(note(n), q * 0.3, "saw"), (b + 0.5) * q, 0.07)
        h = rng.normal(size=int(R * 0.05)) * np.exp(-np.arange(int(R * 0.05)) / R * 90)
        add(out, h, (b + 0.5) * q, 0.12)
        b += 1
    return out

def jingle():
    out = np.zeros(int(R * 2.6))
    for i, n in enumerate([0, 3, 7, 12, 10, 15]):
        add(out, tone(note(n + 12), 0.2 if i < 5 else 0.9, "square") * np.linspace(1, 0.2, int(R * (0.2 if i < 5 else 0.9))), 0.12 * i + (0.1 if i == 5 else 0), 0.3)
        add(out, tone(note(n), 0.25, "saw"), 0.12 * i, 0.16)
    return out

def tuning():  # шум и свист: приёмник ловит волну
    n = int(R * 0.9); t = np.arange(n) / R
    f = 500 + 1900 * np.abs(np.sin(t * 5.2)) * (1 - t / 0.9)
    return (rng.normal(size=n) * 0.35 + 0.25 * np.sin(2 * np.pi * np.cumsum(f) / R)) * np.linspace(1, 0.1, n)

def on_air(i, start=True):
    v = squeeze(voice(i)); v /= np.abs(v).max()
    head = 1.9 if start else 0.3
    n = int(R * head) + len(v) + int(R * 1.5)
    dry = np.zeros(n); add(dry, v, head, 1)
    room = np.zeros(n)  # студия: два очень тихих близких отражения
    for d, g in ((0.013, 0.16), (0.029, 0.09)): add(room, v, head + d, g)
    dry += room
    music = bed(n / R)
    duck = 1 - 0.8 * np.clip(level(dry) * 9, 0, 1)
    duck = sosfilt(butter(1, 1.6, fs=R, output="sos"), duck)
    x = dry * 0.8 + music * duck * 0.5
    if start: add(x, jingle(), 0, 0.9)
    x = band(x, 240, 4300, 3)  # маленький динамик
    x = np.tanh(x * 2.3) * 0.62  # перегруз приёмника
    t = np.arange(n) / R
    fade = 1 - 0.07 * (np.sin(t * 2.1) * np.sin(t * 0.73) + 1)  # волна чуть «плывёт»
    hiss = band(rng.normal(size=n), 900, 5200) * 0.012 + np.sin(2 * np.pi * 50 * t) * 0.003
    pops = np.zeros(n); pops[rng.integers(0, n, int(n / R * 5))] = rng.uniform(-0.35, 0.35, int(n / R * 5))
    x = x * fade + hiss + band(pops, 700, 5000, 2)
    if start: add(x, band(tuning(), 300, 4300), 0, 0.35)
    k = int(R * 0.5); x[-k:] *= np.linspace(1, 0, k)
    return x / np.abs(x).max() * 0.89

def save(x, path, rate="160k"):
    raw = (x * 32767).astype("<i2").tobytes()
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(R), "-ac", "1", "-i", "-", "-b:a", rate, path], input=raw, check=True)
    print(path, round(len(x) / R, 1), "с")

parts = [on_air(i) for i in range(1, 6)]
for i, x in enumerate(parts, 1): save(x, f"radio/taburetka-0{i}.mp3")
gap = np.zeros(int(R * 0.4))
save(np.concatenate([y for x in parts for y in (x, gap)]), "radio/taburetka-ves-efir.mp3")

src = open("src/shared/Sounds.luau", encoding="utf8").read()
phone = src[src.index("Phone.Tempo"):src.index("Музыкальная коробка на базах")]
tempo = float(re.search(r"Phone\.Tempo = ([\d.]+)", phone).group(1))
lead = re.search(r"Phone\.Notes = (.*)", phone).group(1)
tracks = [(float(p), float(v), lead if "Sounds" in n else n) for p, v, n in re.findall(r"Tone = \{ \d+, ([\d.]+), ([\d.]+) \}, Notes = (.*)", phone)]
row = lambda text: [(int(a), int(b) if b else None, float(c or 1)) for a, b, c in re.findall(r"\{ (\d+)(?:, (-?\d+))?(?:, ([\d.]+))? \}", text)]
size = tempo * sum(n[0] for n in row(lead))
ring = np.zeros(int(R * size * 2) + R // 2)
for i, (pitch, loud, text) in enumerate(tracks):
    at = 0
    while at < size * 2 - 0.01:
        for d, n, g in row(text):
            if n is not None and i == 3: x = rng.normal(size=int(R * 0.03)) * np.linspace(1, 0, int(R * 0.03))
            elif n is not None: x = tone(note(n) * 2 * pitch, d * tempo * 0.9, "square") * np.exp(-np.arange(int(R * d * tempo * 0.9)) / R * 3)
            if n is not None: add(ring, x, at, loud * g * 0.4)
            at += d * tempo
save(band(ring, 180, 7000, 2) * 0.8 / np.abs(ring).max(), "radio/zvonok-kamikadze.mp3")
