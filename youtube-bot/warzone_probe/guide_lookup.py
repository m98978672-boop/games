"""Search specific sections of a pinned upstream manual, not arbitrary web text.

The document is downloaded by the runner, never the networkless game. A hash
check is required before any text is returned to the vision model. The lookup
is intentionally narrow and is not general-purpose autonomous web search.
"""
import hashlib
from pathlib import Path

GUIDE_SHA256 = 'ffd8f558d6a0d3087e4b483f8344562c8d6e59861d3cb5a93b60e85458d528cb'
GUIDE_REVISION = 'eb99ed08d555e2731acc81773d06317c29db3ea6'
GUIDE_URL = f'https://github.com/Warzone2100/warzone2100/blob/{GUIDE_REVISION}/doc/quickstartguide.asciidoc'


def load_guide(path):
    path = Path(path)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 100_000:
        raise ValueError('Invalid guide file')
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != GUIDE_SHA256:
        raise ValueError('Guide hash mismatch')
    return raw.decode('utf-8')


def lookup_guide(guide, history):
    """Return a concise upstream passage based on recent action tokens."""
    if not guide or not history:
        return ''
    recent = history[-8:]
    if any(a == 'BUILD' or a == 'TRUCKS' or a.startswith('UI_') for a in recent):
        start = guide.index('To build, you need to select Build on the Command Panel')
        end = guide.index('\nSelecting a location\n', start)
        return 'Official quick-start building instructions: ' + ' '.join(guide[start:end].split())
    if any(a.startswith('MOVE_') or a.startswith('SELECT') for a in recent):
        start = guide.index('To select a unit or cyborg, left click on it.')
        end = guide.index('\n\nQueuing and waypoints', start)
        return 'Official quick-start unit controls: ' + ' '.join(guide[start:end].split())
    return ''
