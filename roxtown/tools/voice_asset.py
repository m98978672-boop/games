"""Read and write RoxTown's losslessly compressed, browser-loadable voice bundle."""
from __future__ import annotations

import gzip
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOICE_DATA = ROOT / 'public' / 'voices.js.gz'
VOICE_LOADER = ROOT / 'public' / 'voices.js'

LOADER_SOURCE = """// Lossless compressed voice bundle loader. Full original data is in voices.js.gz.
(() => {
  const script = document.currentScript;
  const url = new URL('voices.js.gz', script && script.src ? script.src : location.href);
  window.CC_VOICES_READY = (async () => {
    if (typeof DecompressionStream !== 'function') return null;
    try {
      const response = await fetch(url, { cache: 'force-cache' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
      const source = await new Response(stream).text();
      (0, eval)(source);
      return window.CC_VOICES || null;
    } catch (error) {
      console.warn('[RoxTown] voice clips unavailable:', error && error.message || error);
      return null;
    }
  })();
})();
"""


def read_voice_source() -> str:
    """Return the exact generated JavaScript data before gzip packaging."""
    return gzip.decompress(VOICE_DATA.read_bytes()).decode('utf-8')


def write_voice_source(source: str) -> None:
    """Store all voice clips losslessly, with a small asynchronous browser loader."""
    packed = gzip.compress(source.encode('utf-8'), compresslevel=9, mtime=0)
    VOICE_DATA.write_bytes(packed)
    VOICE_LOADER.write_text(LOADER_SOURCE, encoding='utf-8')
    print(f'wrote {VOICE_LOADER} + {VOICE_DATA} ({len(source):,} → {len(packed):,} bytes)')
