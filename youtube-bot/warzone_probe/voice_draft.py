"""Private action-based Russian voice draft, not an editorial review or release.

Only attempted inputs are narrated. A model's observation, pixel changes, or
an input event cannot establish game outcomes or prove an alleged game bug.
"""
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import wave

MENU_LABELS = {
    'single player': 'Пробую открыть одиночную игру.',
    'new campaign': 'Выбираю новую кампанию.',
    'alpha campaign': 'Выбираю кампанию Альфа.',
    'easy': 'Пробую выбрать лёгкую сложность.',
    'normal': 'Пробую выбрать обычную сложность.',
    'hard': 'Пробую выбрать высокую сложность.',
    'continue': 'Нажимаю продолжить.',
    'start game': 'Пробую начать игру.',
    'return': 'Пробую вернуться назад.',
    'back': 'Пробую вернуться назад.',
}
PHRASES = {
    'SELECT': ('Пробую выделить юнит.', 'Попробую выбрать другой участок карты.',
               'Ещё раз пытаюсь выделить технику.'),
    'SELECTALL': ('Пробую выделить всю технику.',),
    'MOVE': ('Пробую указать направление движения.', 'Даю команду на перемещение.',
             'Попробую направить юнит в другую точку.'),
    'PANLEFT': ('Смотрю левее.',), 'PANRIGHT': ('Смотрю правее.',),
    'PANUP': ('Пробую сдвинуть камеру вверх.',), 'PANDOWN': ('Пробую сдвинуть камеру вниз.',),
    'WAIT': ('Пока осмотрюсь.',),
}


def plan(trace, duration):
    if not isinstance(trace, dict) or trace.get('private_probe') is not True or not isinstance(trace.get('actions'), list):
        raise ValueError('Expected a private action trace')
    if type(duration) not in (int, float) or not math.isfinite(duration) or duration <= 0:
        raise ValueError('Invalid video duration')
    result = []
    last = -1.0
    for index, event in enumerate(trace['actions']):
        if not isinstance(event, dict) or event.get('step') != index + 1:
            raise ValueError('Invalid action sequence')
        at = event.get('elapsed_seconds')
        if type(at) not in (int, float) or not math.isfinite(at) or at <= last or not 0 <= at < duration:
            raise ValueError('Action time does not match capture')
        last = at
        action = event.get('action')
        if not isinstance(action, str):
            raise ValueError('Invalid action token')
        text = None
        if len(action) == 3 and action.startswith('M'):
            menu = event.get('ocr_menu') or []
            command = event.get('command') or {}
            point = command.get('at')
            item = next((it for it in menu if isinstance(it, dict) and it.get('at') == point), None)
            if item:
                text = MENU_LABELS.get(item.get('label'))
        else:
            key = action.split('_', 1)[0]
            choices = PHRASES.get(key)
            if choices:
                text = choices[index % len(choices)]
            elif len(action) == 3 and action[0] in 'LR':
                text = 'Пробую нажать на этой части экрана.'
        if text:
            result.append((float(at), text))
    return result


def make_draft(folder, voice_model):
    folder, voice_model = Path(folder), Path(voice_model)
    video, output = folder/'capture.mp4', folder/'voiced-private.mp4'
    if output.exists() or output.is_symlink() or not video.is_file() or video.is_symlink():
        raise ValueError('Missing capture or draft already exists')
    if not voice_model.is_file() or not Path(str(voice_model)+'.json').is_file():
        raise ValueError('Russian Piper voice model is missing')
    raw = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration:stream=codec_type',
                          '-of','json',str(video)],
                         capture_output=True,text=True,check=True,timeout=30).stdout
    info = json.loads(raw)
    duration = float(info['format']['duration'])
    game_audio = any(stream.get('codec_type') == 'audio' for stream in info.get('streams', []))
    events = plan(json.loads((folder/'trace.json').read_text(encoding='utf-8')), duration)
    if not events:
        raise ValueError('No safe action descriptions to voice')
    with tempfile.TemporaryDirectory(prefix='warzone-voice-') as temp:
        tmp = Path(temp); clips = []; speech = 0.0; end = 0.0
        for at, text in events:
            if at < end:
                continue
            wav = tmp/f'{len(clips):03}.wav'
            subprocess.run(['piper','--model',str(voice_model),'--output_file',str(wav)],
                           input=text,text=True,check=True,timeout=60,stdout=subprocess.DEVNULL)
            with wave.open(str(wav),'rb') as f:
                length = f.getnframes()/f.getframerate()
            if not 0 < length <= 15 or at + length > duration:
                continue
            clips.append((at, wav)); speech += length; end = at + length
        if not clips:
            raise ValueError('No narration fits the capture')
        args = ['ffmpeg','-y','-v','error','-i',str(video),'-f','lavfi','-t',str(duration),
                '-i','anullsrc=r=24000:cl=mono']
        for _, wav in clips:
            args += ['-i',str(wav)]
        filters=[]
        if game_audio:
            filters.append('[0:a]aresample=24000,aformat=channel_layouts=mono,volume=0.25[gameaudio]')
        for i,(at,_) in enumerate(clips,2):
            ms = int(at*1000)
            filters.append(f'[{i}:a]adelay={ms}:all=1[a{i}]')
        inputs='[1:a]'+('[gameaudio]' if game_audio else '')+''.join(f'[a{i}]' for i in range(2,len(clips)+2))
        filters.append(f'{inputs}amix=inputs={len(clips)+1+int(game_audio)}:duration=first:normalize=0[aout]')
        args += ['-filter_complex',';'.join(filters),'-map','0:v:0','-map','[aout]',
                 '-c:v','copy','-c:a','aac','-movflags','+faststart',str(output)]
        subprocess.run(args,check=True,timeout=600)
    report = {'private_draft': True, 'is_review': False, 'commentary_source': 'templates_from_attempted_actions',
              'duration_seconds': duration, 'spoken_seconds': round(speech,2),
              'spoken_fraction': round(speech/duration, 4), 'clips': len(clips),
              'game_audio_stream_present': game_audio,
              'requires_editorial_review': True, 'publishable': False}
    (folder/'voice-draft.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('::notice::Private voice draft: '+json.dumps(report),flush=True)
    return report


if __name__ == '__main__':
    import sys
    try:
        make_draft(sys.argv[1], os.environ['PIPER_MODEL_PATH'])
    except Exception:
        import traceback
        message = traceback.format_exc()[-2500:]
        print('::error::Private voice draft failed: ' + message.replace('%','%25').replace('\r','%0D').replace('\n','%0A'), flush=True)
        raise
