"""Emit small private diagnostic frames without overflowing Actions annotations.

These thumbnails are only a debugging aid. A changed frame is not proof of
unit selection, actual play, rights, editorial quality, or release readiness.
"""
import base64
import io
from pathlib import Path
import sys

from PIL import Image


def encode_thumbnail(path: Path, limit: int = 4000) -> str:
    if limit < 2000:
        raise ValueError('Thumbnail limit is too small')
    with Image.open(path) as source:
        image = source.convert('RGB')
    for size in ((400, 300), (320, 240), (240, 180), (160, 120)):
        small = image.copy()
        small.thumbnail(size)
        for quality in (45, 30, 20):
            buffer = io.BytesIO()
            small.save(buffer, format='JPEG', quality=quality, optimize=True)
            encoded = base64.b64encode(buffer.getvalue()).decode('ascii')
            if len(encoded) <= limit:
                return encoded
    raise ValueError('Thumbnail exceeds diagnostic annotation bound')


def main(folder: Path) -> None:
    for name in ('notice-before.png', 'notice-after.png', 'final-frame.png'):
        path = folder / name
        if not path.is_file() or path.is_symlink():
            continue
        encoded = encode_thumbnail(path)
        for index in range(0, len(encoded), 2000):
            print(f'::notice::{name}:{index // 2000:03d}:{encoded[index:index + 2000]}')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
