"""Make a private, human-selected vertical teaser from a finished voiced review.

This does not verify gameplay, rights, quality, release dates or publish to YouTube.
Cuts and captions must be checked by an editor against the original recording.
"""
from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile

from gameplay_captions import render_srt
from gameplay_edit import probe


def prepare_segments(segments, cues, duration):
    if not math.isfinite(duration) or not 420 <= duration <= 7200:
        raise ValueError('The source review must be at least seven minutes')
    if not isinstance(segments, list) or not 2 <= len(segments) <= 5:
        raise ValueError('Choose two to five gameplay segments')
    if not isinstance(cues, list) or not cues or len(cues) > 1000:
        raise ValueError('Measured spoken captions are required')
    render_srt(cues, end=duration)
    if any(cue[1] > duration for cue in cues):
        raise ValueError('Captions exceed source duration')
    output_cues, total, previous_end = [], 0.0, 0.0
    for segment in segments:
        if not isinstance(segment, list) or len(segment) != 2:
            raise ValueError('Each segment must be a start/end pair')
        start, end = segment
        if (any(isinstance(t, bool) or not isinstance(t, (int, float)) or not math.isfinite(t) for t in segment)
                or not 0 <= start < end <= duration or start < previous_end or not 3 <= end-start <= 15):
            raise ValueError('Segments must be ordered, non-overlapping and 3–15 seconds')
        selected = []
        for begin, finish, text in cues:
            if begin < end and finish > start:
                if begin < start or finish > end:
                    raise ValueError('A cut would truncate spoken commentary')
                selected.append([total + begin - start, total + finish - start, text])
        if not selected:
            raise ValueError('Every segment needs actual timed speech')
        output_cues.extend(selected)
        total += end-start
        previous_end = end
    if not 15 <= total <= 60:
        raise ValueError('Teaser must be 15–60 seconds')
    return total, output_cues


def render(video: Path, plan_file: Path, output: Path):
    video, plan_file, output = Path(video), Path(plan_file), Path(output)
    if any(p.is_symlink() or not p.is_file() for p in (video, plan_file)):
        raise ValueError('Input files must be regular files')
    if plan_file.stat().st_size > 1_000_000 or output.exists() or output.is_symlink() or not output.parent.is_dir():
        raise ValueError('Invalid plan or output directory')
    data = json.loads(plan_file.read_text(encoding='utf-8'))
    if not isinstance(data, dict) or set(data) != {'segments', 'captions'}:
        raise ValueError('Plan must contain segments and captions')
    duration = probe(video)
    total, cues = prepare_segments(data['segments'], data['captions'], duration)
    with tempfile.TemporaryDirectory(prefix='.promo-', dir=output.parent) as temp:
        tmp = Path(temp)
        filters, labels = [], []
        for index, (start, end) in enumerate(data['segments']):
            filters.append(f'[0:v]trim=start={start:.3f}:end={end:.3f},setpts=PTS-STARTPTS,'
                           f'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,'
                           f'pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=0x101520,setsar=1[v{index}]')
            filters.append(f'[0:a]atrim=start={start:.3f}:end={end:.3f},asetpts=PTS-STARTPTS,'
                           f'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a{index}]')
            labels.append(f'[v{index}][a{index}]')
        filters.append(''.join(labels) + f'concat=n={len(labels)}:v=1:a=1[v][a]')
        result = tmp / 'zuza-warzone-teaser.mp4'
        subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-n', '-i', str(video),
                        '-filter_complex', ';'.join(filters), '-map', '[v]', '-map', '[a]',
                        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac',
                        '-movflags', '+faststart', str(result)], check=True, timeout=1200)
        if abs(probe(result) - total) > 0.5:
            raise ValueError('Rendered duration differs from the cut plan')
        (tmp / 'zuza-warzone-teaser.ru.srt').write_text(render_srt(cues, end=total), encoding='utf-8')
        (tmp / 'report.json').write_text(json.dumps({'private_draft': True, 'uploaded': False,
            'requires_editorial_review': True, 'duration_seconds': total, 'segments': data['segments'],
            'subtitles': 'separate SRT; verify on mobile before publication'}, ensure_ascii=False, indent=2), encoding='utf-8')
        if output.exists() or output.is_symlink():
            raise FileExistsError('Output directory appeared during rendering')
        os.rename(tmp, output)


def main():
    parser = argparse.ArgumentParser(description='Create private Zuza teaser from a voiced review, no upload')
    parser.add_argument('review', type=Path)
    parser.add_argument('plan', type=Path, help='JSON: segments and measured source captions')
    parser.add_argument('output_dir', type=Path)
    args = parser.parse_args()
    render(args.review, args.plan, args.output_dir)


if __name__ == '__main__':
    main()
