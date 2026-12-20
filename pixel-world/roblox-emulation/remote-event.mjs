// TEST HARNESS ONLY: represents the direction of a RemoteEvent with a real
// WebSocket connection to the browser prototype. This is not Roblox or Luau.
import {createRequire} from 'node:module';
const {WebSocket}=createRequire(new URL('../chat-server/package.json',import.meta.url))('ws');

export class SimulatedPlayer {
  constructor({url,origin,room,name,locale}) {
    this.socket=new WebSocket(url,{headers:{Origin:origin}});
    this.messages=[];this.waiters=[];this.ended=false;
    this.connected=new Promise((resolve,reject)=>{
      this.socket.once('error',reject);
      this.socket.once('open',()=>this.socket.send(JSON.stringify({type:'join',room,name,locale})));
      this.onReady=resolve;
    });
    this.socket.on('message',raw=>{
      const message=JSON.parse(raw.toString());
      if(message.type==='ready')this.onReady(message);
      else {this.messages.push(message);for(const wake of this.waiters.splice(0))wake();}
    });
    this.socket.on('close',()=>{this.ended=true;for(const wake of this.waiters.splice(0))wake();});
  }
  fireServer(message) {this.socket.send(JSON.stringify(message));}
  setLocale(locale) {this.fireServer({type:'locale',locale});}
  async receive(predicate=()=>true,timeout=2500) {
    const deadline=Date.now()+timeout;
    while(true) {
      const index=this.messages.findIndex(predicate);if(index!==-1)return this.messages.splice(index,1)[0];
      if(this.ended)throw new Error('player disconnected');
      const remaining=deadline-Date.now();if(remaining<=0)throw new Error('timed out waiting for event');
      await new Promise(resolve=>{const wake=()=>{clearTimeout(timer);resolve();};const timer=setTimeout(()=>{this.waiters=this.waiters.filter(x=>x!==wake);resolve();},remaining);this.waiters.push(wake);});
    }
  }
  close(){this.socket.terminate();}
}
