#!/usr/bin/env python3
"""Original, deterministic 44.1 kHz mono PCM effects for Skyhop (no external samples)."""
from pathlib import Path
import math
import random
import struct
import wave

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'audio'
SR = 44100
TAU = math.tau


def envelope(t, length, attack=0.01, release=0.08):
    if t < 0 or t >= length:
        return 0.0
    a = min(1.0, t / max(attack, 0.001))
    r = min(1.0, (length - t) / max(release, 0.001))
    return a * r


def tone(t, frequency, length, gain=1.0, shape='sine', attack=0.008, release=0.10):
    if t < 0 or t >= length:
        return 0.0
    phase = TAU * frequency * t
    if shape == 'triangle':
        value = 2 / math.pi * math.asin(math.sin(phase))
    elif shape == 'soft':
        value = math.sin(phase) + 0.2 * math.sin(2 * phase) + 0.07 * math.sin(3 * phase)
    else:
        value = math.sin(phase)
    return gain * value * envelope(t, length, attack, release)


def chirp(t, start, end, length, gain=1.0):
    if t < 0 or t >= length:
        return 0.0
    phase = TAU * (start * t + (end - start) * t * t / (2 * length))
    return gain * math.sin(phase) * envelope(t, length, 0.012, 0.12)


def noise(rng, frequency=0.0):
    return rng.uniform(-1.0, 1.0)


def make(name, length, callback):
    samples = []
    for index in range(int(length * SR)):
        value = callback(index / SR)
        samples.append(value)
    peak = max((abs(value) for value in samples), default=0) or 1
    scale = 0.76 / peak
    pcm = bytearray()
    for value in samples:
        pcm.extend(struct.pack('<h', int(max(-1, min(1, value * scale)) * 32767)))
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(SR)
        output.writeframes(pcm)
    print(f'{name}.wav: {length:.2f}s, {len(pcm):,} bytes')


def star(t):
    return tone(t, 880, 0.14, 0.60, 'soft') + tone(t - 0.075, 1320, 0.21, 0.42, 'soft') + tone(t - 0.145, 1760, 0.22, 0.24, 'sine')


def checkpoint(t):
    return sum(tone(t - i * 0.10, frequency, 0.35, 0.46 - i * 0.08, 'soft') for i, frequency in enumerate([523.25, 659.25, 783.99, 1046.5]))


def finish(t):
    notes = [(0, 523.25), (0.11, 659.25), (0.22, 783.99), (0.33, 1046.5), (0.51, 783.99), (0.65, 1046.5), (0.80, 1318.51)]
    return sum(tone(t - start, f, 0.48, 0.40 if i < 4 else 0.34, 'soft') for i, (start, f) in enumerate(notes)) + tone(t - 0.75, 261.63, 0.75, 0.16, 'triangle')


def dash(t):
    return chirp(t, 220, 1050, 0.26, 0.50) + chirp(t - 0.03, 160, 620, 0.24, 0.23) + tone(t, 92, 0.25, 0.18, 'triangle')


def jump(t):
    return chirp(t, 340, 690, 0.18, 0.54) + tone(t - 0.02, 920, 0.13, 0.16, 'sine')


def click(t):
    return tone(t, 740, 0.085, 0.65, 'soft', 0.003, 0.05) + tone(t - 0.025, 1110, 0.08, 0.22, 'sine', 0.003, 0.04)


def fall(t):
    return chirp(t, 680, 180, 0.53, 0.45) + tone(t - 0.12, 220, 0.42, 0.22, 'triangle')


def main():
    make('Star', 0.42, star)
    make('Checkpoint', 0.78, checkpoint)
    make('Finish', 1.62, finish)
    make('Dash', 0.34, dash)
    make('Jump', 0.23, jump)
    make('Click', 0.15, click)
    make('Fall', 0.66, fall)

    wind_rng = random.Random(4817)
    last = 0.0
    def wind(t):
        nonlocal last
        white = noise(wind_rng)
        last = 0.93 * last + 0.07 * white
        swell = 0.55 + 0.45 * math.sin(TAU * t / 1.4 - math.pi / 2)
        return last * 2.4 * swell * envelope(t, 1.4, 0.15, 0.22) + tone(t, 146.83, 1.4, 0.12, 'sine', 0.25, 0.35)
    make('Wind', 1.4, wind)

    ambient_length = 8.0
    notes = [261.63, 329.63, 392.00, 523.25, 392.00, 329.63, 293.66, 392.00]
    def ambient(t):
        melody = sum(tone(t - i * 0.95, notes[i], 0.92, 0.19, 'soft', 0.06, 0.20) for i in range(len(notes)))
        pad = (tone(t, 130.81, ambient_length, 0.09, 'sine', 0.6, 0.6) + tone(t, 196.0, ambient_length, 0.065, 'sine', 0.6, 0.6))
        return melody + pad
    make('Ambient', ambient_length, ambient)


if __name__ == '__main__':
    main()
