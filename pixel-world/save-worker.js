// Same RLE format as the synchronous fallback, without blocking the render loop.
self.onmessage = ({data: {tiles, state}}) => {
  const bytes = [];
  for (let i = 0; i < tiles.length;) {
    const value = tiles[i]; let run = 1;
    while (run < 255 && i + run < tiles.length && tiles[i + run] === value) run++;
    bytes.push(run, value); i += run;
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.slice(i, i + 8192));
  state.tilesRleB64 = btoa(bin);
  self.postMessage(JSON.stringify(state));
};
