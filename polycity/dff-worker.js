import {dffCarToObj} from './dff-car.js';
self.onmessage=event=>{
  try{self.postMessage({ok:true,data:dffCarToObj(event.data)});}
  catch(error){self.postMessage({ok:false,error:String(error?.message||error)});}
};
