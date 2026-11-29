"""Create a voiced promotional draft from a verified private Warzone capture.

This is a teaser for an unreleased video, not the full review. The chosen trace
is the second movement attempt, whose before/after frames were inspected.
It never uploads to YouTube or claims the campaign was completed.
"""
import importlib.util
import json
import math
import os
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from gameplay_captions import render_srt

LINES = [
    'Привет, я Зуза! Смогу ли я разобраться в стратегии Варзон две тысячи сто?',
    'Я начинаю сюжетную кампанию и учусь отдавать приказы и двигать отряды.',
    'Получится ли пройти дальше и что окажется самым сложным?',
    'Полный игровой выпуск готовится. Скоро увидимся на канале!',
]


def make_teaser(capture, output, model):
    capture, output, model = Path(capture), Path(output), Path(model)
    trace_path, video = capture / 'trace.json', capture / 'capture.mp4'
    if any(p.is_symlink() or not p.is_file() for p in (trace_path, video, model, Path(str(model)+'.json'))):
        raise ValueError('Missing capture, trace, or voice model')
    if output.exists() or output.is_symlink() or not output.parent.is_dir():
        raise ValueError('Invalid output directory')
    trace = json.loads(trace_path.read_text(encoding='utf-8'))
    if trace.get('private_probe') is not True:
        raise ValueError('Expected a private capture')
    moves = [x for x in trace.get('actions', []) if str(x.get('action', '')).startswith('MOVE_')]
    if len(moves) < 2 or moves[1].get('step') != 16 or moves[1].get('action') != 'MOVE_BC':
        raise ValueError('Expected the manually inspected second movement attempt')
    at = moves[1].get('elapsed_seconds')
    if isinstance(at, bool) or not isinstance(at, (int, float)) or not math.isfinite(at) or at < 2:
        raise ValueError('Invalid action time')
    start = at - 2
    with tempfile.TemporaryDirectory(prefix='.zuza-teaser-', dir=output.parent) as temp:
        tmp = Path(temp)
        clips, cues, clock = [], [], 0.6
        for index, text in enumerate(LINES):
            wav = tmp / f'voice-{index}.wav'
            subprocess.run(['piper', '--model', str(model), '--output_file', str(wav)],
                           input=text, text=True, check=True, timeout=60, stdout=subprocess.DEVNULL)
            with wave.open(str(wav), 'rb') as f:
                length = f.getnframes() / f.getframerate()
            if not 0 < length < 12:
                raise ValueError('Voice clip has unexpected duration')
            clips.append((clock, wav))
            cues.append((clock, clock + length, text))
            clock += length + .45
        duration = max(25.0, clock + .5)
        if duration > 40:
            raise ValueError('Narration is too long for this teaser')
        out = tmp / 'teaser.mp4'
        subtitles = tmp / 'teaser.ru.srt'
        subtitles.write_text(render_srt(cues, end=duration), encoding='utf-8')
        mascot_script = Path(__file__).resolve().parents[2] / 'kvenya' / 'letsplay' / 'mascot2d.py'
        spec = importlib.util.spec_from_file_location('zuza_mascot2d', mascot_script)
        if spec is None or spec.loader is None:
            raise ValueError('Zuza mascot artwork is unavailable')
        mascot = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mascot)
        portrait = tmp / 'zuza.png'
        mascot.frame('excited', 0.15, 160).save(portrait)
        args = ['ffmpeg', '-nostdin', '-v', 'error', '-n', '-ss', str(start), '-i', str(video)]
        for _, wav in clips:
            args += ['-i', str(wav)]
        args += ['-loop', '1', '-i', str(portrait)]
        filters = ["[0:v]scale=720:540:force_original_aspect_ratio=decrease,"
                   "pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=0x101521,setsar=1[base]",
                   f"[base][{len(clips)+1}:v]overlay=(W-w)/2:45:shortest=1,"
                   "drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:"
                   "text='ЗУЗА И WARZONE 2100':fontcolor=white:fontsize=38:x=(w-text_w)/2:y=228,"
                   "drawtext=fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf:"
                   "text='СЮЖЕТНАЯ КАМПАНИЯ':fontcolor=0x63d9c2:fontsize=27:x=(w-text_w)/2:y=285,"
                   f"subtitles='{subtitles}':force_style='FontName=DejaVu Sans,FontSize=11,MarginV=16,"
                   "Alignment=2,Outline=1,Shadow=0,PrimaryColour=&H00FFFFFF'" + '[v]']
        for i, (offset, _) in enumerate(clips, 1):
            filters.append(f'[{i}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={round(offset*1000)}:all=1[a{i}]')
        filters.append(''.join(f'[a{i}]' for i in range(1, len(clips)+1)) +
                       f'amix=inputs={len(clips)}:duration=longest:normalize=0,apad[a]')
        args += ['-filter_complex', ';'.join(filters), '-map', '[v]', '-map', '[a]', '-t', str(duration),
                 '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac',
                 '-movflags', '+faststart', str(out)]
        subprocess.run(args, check=True, timeout=600)
        info = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
             'stream=codec_type,width,height:format=duration', '-of', 'json', str(out)],
             capture_output=True, text=True, check=True, timeout=30).stdout)
        v = next(x for x in info['streams'] if x['codec_type'] == 'video')
        if (v['width'], v['height']) != (720, 1280) or not any(x['codec_type'] == 'audio' for x in info['streams']) or abs(float(info['format']['duration'])-duration) > .5:
            raise ValueError('Output verification failed')
        (tmp / 'README.txt').write_text('Рекламный шортс Зузы для готовящегося выпуска Warzone 2100.\n'
            'Использован реальный фрагмент частной записи: приказ движения отряда. '
            'Озвучка наложена после игры, звука игры в исходной записи нет. Дата выхода полного видео не подтверждена.\n'
            'Проверить перед публикацией; на YouTube не загружено.\n', encoding='utf-8')
        for _, wav in clips:
            wav.unlink()
        portrait.unlink()
        if output.exists() or output.is_symlink():
            raise FileExistsError('Output directory appeared during rendering')
        os.rename(tmp, output)
    print(f'::notice::Private Zuza teaser: duration={duration:.2f}, 720x1280, voiced, not uploaded')


if __name__ == '__main__':
    make_teaser(sys.argv[1], sys.argv[2], os.environ['PIPER_MODEL_PATH'])
