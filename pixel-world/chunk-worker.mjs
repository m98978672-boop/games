import { StreamingWorld } from './streaming-world.mjs';
import { estimateChunkGrowth } from './background-simulation.mjs';

// Generate deterministic base voxels off the render thread. The caller applies
// any newer edits after receiving the transferable buffer.
self.onmessage = ({data}) => {
  if (!data) return;
  const {id,cx,cz,seed,version,tiles,height} = data;
  try {
    if (data.type === 'estimate') {
      self.postMessage({type:'estimated',id,changes:estimateChunkGrowth(data)}); return;
    }
    if (data.type !== 'generate') return;
    const world = new StreamingWorld(seed,tiles,height,1,version);
    const voxels=world.generate(cx,cz);
    self.postMessage({type:'generated',id,cx,cz,voxels},[voxels.buffer]);
  } catch (error) {
    self.postMessage({type:'error',id,message:String(error)});
  }
};
