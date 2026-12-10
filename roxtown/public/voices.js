// Lossless compressed voice bundle loader. Full original data is in voices.js.gz.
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
      const marker = 'window.CC_VOICES = ';
      const start = source.indexOf(marker);
      const end = source.lastIndexOf(';');
      if (start < 0 || end <= start) throw new Error('invalid voice bundle');
      window.CC_VOICES = JSON.parse(source.slice(start + marker.length, end));
      return window.CC_VOICES;
    } catch (error) {
      console.warn('[RoxTown] voice clips unavailable:', error && error.message || error);
      return null;
    }
  })();
})();
