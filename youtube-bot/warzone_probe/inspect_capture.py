"""Inspect a private probe without claiming a played campaign or a review."""
import json
import subprocess
import sys
from pathlib import Path


def summarize(info, trace):
    if trace.get('private_probe') is not True or trace.get('review_ready') is not False:
        raise ValueError('Not a private probe')
    stream = next(s for s in info['streams'] if s['codec_type'] == 'video')
    return {'seconds': info['format']['duration'], 'bytes': info['format']['size'],
            'width': stream['width'], 'height': stream['height'], 'fps': stream['avg_frame_rate'],
            # Container FPS metadata alone does not prove distinct gameplay
            # frames or stable rendering; require a separate verified benchmark.
            'real_gameplay_fps_50_verified': False,
            'model_actions': [x['action'] for x in trace['actions']],
            'ocr_menus': [[item['label'] for item in x.get('ocr_menu', [])] for x in trace['actions']],
            'frame_feedback': [x.get('frame_feedback', {}).get('assessment') for x in trace['actions']],
            'victory_verified': False,
            'game_audio_stream_present': any(s['codec_type'] == 'audio' for s in info['streams']),
            # This capture contains game sound only. Narration is separate.
            'commentary_present': False}


def main(folder):
    folder = Path(folder)
    trace = json.loads((folder / 'trace.json').read_text())
    info = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
        'format=duration,size:stream=width,height,avg_frame_rate,codec_type', '-of', 'json', str(folder / 'capture.mp4')],
        check=True, capture_output=True, text=True, timeout=30).stdout)
    print('::notice::Private Warzone capture: ' + json.dumps(summarize(info, trace), ensure_ascii=True), flush=True)


if __name__ == '__main__':
    main(sys.argv[1])
