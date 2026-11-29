"""Synthetic, private FFmpeg integration test; not footage or publication."""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_promo import render

with tempfile.TemporaryDirectory() as d:
    root = Path(d)
    source = root / 'synthetic.mp4'
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-f', 'lavfi', '-i',
                    'color=c=blue:s=64x64:r=1:d=420', '-f', 'lavfi', '-i',
                    'sine=frequency=440:sample_rate=8000:duration=420', '-c:v', 'libx264',
                    '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', str(source)], check=True, timeout=240)
    plan = root / 'plan.json'
    plan.write_text(json.dumps({'segments': [[10, 18], [30, 38]],
                                'captions': [[11, 13, 'Первый'], [31, 33, 'Второй']]}))
    output = root / 'draft'
    render(source, plan, output)
    info = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
        'stream=codec_type,width,height:format=duration', '-of', 'json', str(output / 'zuza-warzone-teaser.mp4')],
        check=True, capture_output=True, text=True).stdout)
    video = next(stream for stream in info['streams'] if stream['codec_type'] == 'video')
    assert (video['width'], video['height']) == (720, 1280)
    assert any(stream['codec_type'] == 'audio' for stream in info['streams'])
    assert abs(float(info['format']['duration']) - 16) < .5
    assert '00:00:09,000 --> 00:00:11,000' in (output / 'zuza-warzone-teaser.ru.srt').read_text()
    assert json.loads((output / 'report.json').read_text())['uploaded'] is False
    print('Private synthetic teaser encoding and captions verified; no upload.')
