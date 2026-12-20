// A multi-chunk tree is rendered only after all chunks containing its
// remaining blocks have meshes. This prevents a permanently sliced crown at
// the edge of the render window without generating extra terrain.
export function treeChunkVisibility(cells,missing,index,chunkSize,currentKey,loaded) {
  const required=new Set();
  for(const cell of cells) {
    if(missing.has(index(cell.x,cell.y,cell.z)))continue;
    required.add(Math.floor(cell.x/chunkSize)+','+Math.floor(cell.z/chunkSize));
  }
  let visible=true;
  for(const key of required)if(key!==currentKey && !loaded.has(key)){visible=false;break;}
  required.delete(currentKey);
  return {visible,dependencies:required};
}
