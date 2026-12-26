(()=>{var ku=0,Lc=1,zu=2;var $r=1,Io=2,zs=3,Ci=0,un=1,Ne=2,Ji=0,Hs=1,Dc=2,Nc=3,Uc=4,Hu=5;var Ki=100,Gu=101,Vu=102,Wu=103,Xu=104,qu=200,Yu=201,$u=202,Zu=203,Fc=204,Oc=205,Ju=206,Ku=207,Qu=208,ju=209,td=210,ed=211,nd=212,id=213,sd=214,$a=0,Za=1,Ja=2,Es=3,Ka=4,Qa=5,ja=6,to=7,Bc=0,rd=1,ad=2,Zn=0,kc=1,zc=2,Hc=3,Zr=4,Gc=5,Vc=6,Wc=7;var Xc=300,ci=301,Ii=302,Jr=303,Kr=304,gn=1e3,Vn=1001,eo=1002,De=1003,Po=1004;var qc=1005;var cn=1006,od=1007;var Qi=1008;var fn=1009,Yc=1010,$c=1011,Gs=1012,Lo=1013,Un=1014,Mn=1015,Fn=1016,Do=1017,No=1018,ji=1020,Zc=35902,Jc=35899,Kc=1021,Qc=1022,On=1023,Wn=1026,Jn=1027,Uo=1028,Fo=1029,Pi=1030,Oo=1031;var Bo=1033,Qr=33776,jr=33777,ta=33778,ea=33779,ko=35840,zo=35841,Ho=35842,Go=35843,Vo=36196,Wo=37492,Xo=37496,qo=37488,Yo=37489,na=37490,$o=37491,Zo=37808,Jo=37809,Ko=37810,Qo=37811,jo=37812,tl=37813,el=37814,nl=37815,il=37816,sl=37817,rl=37818,al=37819,ol=37820,ll=37821,cl=36492,hl=36494,ul=36495,dl=36283,fl=36284,ia=36285,pl=36286;var fr=2300,no=2301,qa=2302,yc=2303,vc=2400,Mc=2401,Sc=2402;var ld=3200;var ml=0,cd=1,hi="",Ie="srgb",pr="srgb-linear",mr="linear",ye="srgb";var Ya=7680;var hd=519,ud=512,dd=513,fd=514,jc=515,pd=516,md=517,th=518,eh=519,nh=35044;var ih="300 es",En=2e3,Ts=2001;function Bf(i){for(let t=i.length-1;t>=0;--t)if(i[t]>=65535)return!0;return!1}var kf={Int8Array,Uint8Array,Uint8ClampedArray,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array};typeof Float16Array<"u"&&(kf.Float16Array=Float16Array);function zf(i){return ArrayBuffer.isView(i)&&!(i instanceof DataView)}function gr(i){return document.createElementNS("http://www.w3.org/1999/xhtml",i)}function gd(){let i=gr("canvas");return i.style.display="block",i}var tu={},ws=null;function xr(...i){let t="THREE."+i.shift();ws?ws("log",t,...i):console.log(t,...i)}function xd(i){let t=i[0];if(typeof t=="string"&&t.startsWith("TSL:")){let e=i[1];e&&e.isStackTrace?i[0]+=" "+e.getLocation():i[1]='Stack trace not available. Enable "THREE.Node.captureStackTrace" to capture stack traces.'}return i}function $t(...i){i=xd(i);let t="THREE."+i.shift();if(ws)ws("warn",t,...i);else{let e=i[0];e&&e.isStackTrace?console.warn(e.getError(t)):console.warn(t,...i)}}function Wt(...i){i=xd(i);let t="THREE."+i.shift();if(ws)ws("error",t,...i);else{let e=i[0];e&&e.isStackTrace?console.error(e.getError(t)):console.error(t,...i)}}function Tn(...i){let t=i.join(" ");t in tu||(tu[t]=!0,$t(...i))}function _d(i,t,e){return new Promise(function(n,s){function r(){switch(i.clientWaitSync(t,i.SYNC_FLUSH_COMMANDS_BIT,0)){case i.WAIT_FAILED:s();break;case i.TIMEOUT_EXPIRED:setTimeout(r,e);break;default:n()}}setTimeout(r,e)})}var yd={[$a]:$a,[Ja]:ja,[Ka]:Ka,[Es]:Qa,[Za]:Za,[ja]:Ja,[to]:to,[Qa]:Es},Xn=class{addEventListener(t,e){this._listeners===void 0&&(this._listeners={});let n=this._listeners;n[t]===void 0&&(n[t]=[]),n[t].indexOf(e)===-1&&n[t].push(e)}hasEventListener(t,e){let n=this._listeners;return n===void 0?!1:n[t]!==void 0&&n[t].indexOf(e)!==-1}removeEventListener(t,e){let n=this._listeners;if(n===void 0)return;let s=n[t];if(s!==void 0){let r=s.indexOf(e);r!==-1&&s.splice(r,1)}}dispatchEvent(t){let e=this._listeners;if(e===void 0)return;let n=e[t.type];if(n!==void 0){t.target=this;let s=n.slice(0);for(let r=0,a=s.length;r<a;r++)s[r].call(this,t);t.target=null}}},je=["00","01","02","03","04","05","06","07","08","09","0a","0b","0c","0d","0e","0f","10","11","12","13","14","15","16","17","18","19","1a","1b","1c","1d","1e","1f","20","21","22","23","24","25","26","27","28","29","2a","2b","2c","2d","2e","2f","30","31","32","33","34","35","36","37","38","39","3a","3b","3c","3d","3e","3f","40","41","42","43","44","45","46","47","48","49","4a","4b","4c","4d","4e","4f","50","51","52","53","54","55","56","57","58","59","5a","5b","5c","5d","5e","5f","60","61","62","63","64","65","66","67","68","69","6a","6b","6c","6d","6e","6f","70","71","72","73","74","75","76","77","78","79","7a","7b","7c","7d","7e","7f","80","81","82","83","84","85","86","87","88","89","8a","8b","8c","8d","8e","8f","90","91","92","93","94","95","96","97","98","99","9a","9b","9c","9d","9e","9f","a0","a1","a2","a3","a4","a5","a6","a7","a8","a9","aa","ab","ac","ad","ae","af","b0","b1","b2","b3","b4","b5","b6","b7","b8","b9","ba","bb","bc","bd","be","bf","c0","c1","c2","c3","c4","c5","c6","c7","c8","c9","ca","cb","cc","cd","ce","cf","d0","d1","d2","d3","d4","d5","d6","d7","d8","d9","da","db","dc","dd","de","df","e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","ea","eb","ec","ed","ee","ef","f0","f1","f2","f3","f4","f5","f6","f7","f8","f9","fa","fb","fc","fd","fe","ff"];var Xl=Math.PI/180,io=180/Math.PI;function Li(){let i=Math.random()*4294967295|0,t=Math.random()*4294967295|0,e=Math.random()*4294967295|0,n=Math.random()*4294967295|0;return(je[i&255]+je[i>>8&255]+je[i>>16&255]+je[i>>24&255]+"-"+je[t&255]+je[t>>8&255]+"-"+je[t>>16&15|64]+je[t>>24&255]+"-"+je[e&63|128]+je[e>>8&255]+"-"+je[e>>16&255]+je[e>>24&255]+je[n&255]+je[n>>8&255]+je[n>>16&255]+je[n>>24&255]).toLowerCase()}function se(i,t,e){return Math.max(t,Math.min(e,i))}function Hf(i,t){return(i%t+t)%t}function ql(i,t,e){return(1-e)*i+e*t}function gl(i){return Math.pow(2,Math.floor(Math.log2(i)))}function xl(i){switch(i.constructor){case Uint32Array:return 4294967295;case Uint16Array:return 65535;case Uint8Array:case Uint8ClampedArray:return 255;case Int32Array:return 2147483647;case Int16Array:return 32767;case Int8Array:return 127;default:return}}function vd(i,t){if(t.constructor===Float32Array||typeof Float16Array<"u"&&t.constructor===Float16Array)return i;let e=xl(t);if(e===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.max(i/e,-1)}function Md(i,t){if(t.constructor===Float32Array||typeof Float16Array<"u"&&t.constructor===Float16Array)return i;let e=xl(t);if(e===void 0)throw new Error("THREE.MathUtils: Invalid component type.");return Math.round(i*e)}var ch=class ch{constructor(t=0,e=0){this.x=t,this.y=e}get width(){return this.x}set width(t){this.x=t}get height(){return this.y}set height(t){this.y=t}set(t,e){return this.x=t,this.y=e,this}setScalar(t){return this.x=t,this.y=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;default:throw new Error("THREE.Vector2: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;default:throw new Error("THREE.Vector2: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y)}copy(t){return this.x=t.x,this.y=t.y,this}add(t){return this.x+=t.x,this.y+=t.y,this}addScalar(t){return this.x+=t,this.y+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this}subScalar(t){return this.x-=t,this.y-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this}multiply(t){return this.x*=t.x,this.y*=t.y,this}multiplyScalar(t){return this.x*=t,this.y*=t,this}divide(t){return this.x/=t.x,this.y/=t.y,this}divideScalar(t){return this.multiplyScalar(1/t)}applyMatrix3(t){let e=this.x,n=this.y,s=t.elements;return this.x=s[0]*e+s[3]*n+s[6],this.y=s[1]*e+s[4]*n+s[7],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this}clamp(t,e){return this.x=se(this.x,t.x,e.x),this.y=se(this.y,t.y,e.y),this}clampScalar(t,e){return this.x=se(this.x,t,e),this.y=se(this.y,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(se(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this}negate(){return this.x=-this.x,this.y=-this.y,this}dot(t){return this.x*t.x+this.y*t.y}cross(t){return this.x*t.y-this.y*t.x}lengthSq(){return this.x*this.x+this.y*this.y}length(){return Math.sqrt(this.x*this.x+this.y*this.y)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)}normalize(){return this.divideScalar(this.length()||1)}angle(){return Math.atan2(-this.y,-this.x)+Math.PI}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let n=this.dot(t)/e;return Math.acos(se(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,n=this.y-t.y;return e*e+n*n}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this}equals(t){return t.x===this.x&&t.y===this.y}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this}rotateAround(t,e){let n=Math.cos(e),s=Math.sin(e),r=this.x-t.x,a=this.y-t.y;return this.x=r*n-a*s+t.x,this.y=r*s+a*n+t.y,this}random(){return this.x=Math.random(),this.y=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y}};ch.prototype.isVector2=!0;var dt=ch,qn=class{constructor(t=0,e=0,n=0,s=1){this.isQuaternion=!0,this._x=t,this._y=e,this._z=n,this._w=s}static slerpFlat(t,e,n,s,r,a,o){let l=n[s+0],c=n[s+1],h=n[s+2],u=n[s+3],d=r[a+0],f=r[a+1],x=r[a+2],_=r[a+3];if(u!==_||l!==d||c!==f||h!==x){let p=l*d+c*f+h*x+u*_;p<0&&(d=-d,f=-f,x=-x,_=-_,p=-p);let g=1-o;if(p<.9995){let S=Math.acos(p),b=Math.sin(S);g=Math.sin(g*S)/b,o=Math.sin(o*S)/b,l=l*g+d*o,c=c*g+f*o,h=h*g+x*o,u=u*g+_*o}else{l=l*g+d*o,c=c*g+f*o,h=h*g+x*o,u=u*g+_*o;let S=1/Math.sqrt(l*l+c*c+h*h+u*u);l*=S,c*=S,h*=S,u*=S}}t[e]=l,t[e+1]=c,t[e+2]=h,t[e+3]=u}static multiplyQuaternionsFlat(t,e,n,s,r,a){let o=n[s],l=n[s+1],c=n[s+2],h=n[s+3],u=r[a],d=r[a+1],f=r[a+2],x=r[a+3];return t[e]=o*x+h*u+l*f-c*d,t[e+1]=l*x+h*d+c*u-o*f,t[e+2]=c*x+h*f+o*d-l*u,t[e+3]=h*x-o*u-l*d-c*f,t}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get w(){return this._w}set w(t){this._w=t,this._onChangeCallback()}set(t,e,n,s){return this._x=t,this._y=e,this._z=n,this._w=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._w)}copy(t){return this._x=t.x,this._y=t.y,this._z=t.z,this._w=t.w,this._onChangeCallback(),this}setFromEuler(t,e=!0){let n=t._x,s=t._y,r=t._z,a=t._order,o=Math.cos,l=Math.sin,c=o(n/2),h=o(s/2),u=o(r/2),d=l(n/2),f=l(s/2),x=l(r/2);switch(a){case"XYZ":this._x=d*h*u+c*f*x,this._y=c*f*u-d*h*x,this._z=c*h*x+d*f*u,this._w=c*h*u-d*f*x;break;case"YXZ":this._x=d*h*u+c*f*x,this._y=c*f*u-d*h*x,this._z=c*h*x-d*f*u,this._w=c*h*u+d*f*x;break;case"ZXY":this._x=d*h*u-c*f*x,this._y=c*f*u+d*h*x,this._z=c*h*x+d*f*u,this._w=c*h*u-d*f*x;break;case"ZYX":this._x=d*h*u-c*f*x,this._y=c*f*u+d*h*x,this._z=c*h*x-d*f*u,this._w=c*h*u+d*f*x;break;case"YZX":this._x=d*h*u+c*f*x,this._y=c*f*u+d*h*x,this._z=c*h*x-d*f*u,this._w=c*h*u-d*f*x;break;case"XZY":this._x=d*h*u-c*f*x,this._y=c*f*u-d*h*x,this._z=c*h*x+d*f*u,this._w=c*h*u+d*f*x;break;default:$t("Quaternion: .setFromEuler() encountered an unknown order: "+a)}return e===!0&&this._onChangeCallback(),this}setFromAxisAngle(t,e){let n=e/2,s=Math.sin(n);return this._x=t.x*s,this._y=t.y*s,this._z=t.z*s,this._w=Math.cos(n),this._onChangeCallback(),this}setFromRotationMatrix(t){let e=t.elements,n=e[0],s=e[4],r=e[8],a=e[1],o=e[5],l=e[9],c=e[2],h=e[6],u=e[10],d=n+o+u;if(d>0){let f=.5/Math.sqrt(d+1);this._w=.25/f,this._x=(h-l)*f,this._y=(r-c)*f,this._z=(a-s)*f}else if(n>o&&n>u){let f=2*Math.sqrt(1+n-o-u);this._w=(h-l)/f,this._x=.25*f,this._y=(s+a)/f,this._z=(r+c)/f}else if(o>u){let f=2*Math.sqrt(1+o-n-u);this._w=(r-c)/f,this._x=(s+a)/f,this._y=.25*f,this._z=(l+h)/f}else{let f=2*Math.sqrt(1+u-n-o);this._w=(a-s)/f,this._x=(r+c)/f,this._y=(l+h)/f,this._z=.25*f}return this._onChangeCallback(),this}setFromUnitVectors(t,e){let n=t.dot(e)+1;return n<1e-8?(n=0,Math.abs(t.x)>Math.abs(t.z)?(this._x=-t.y,this._y=t.x,this._z=0,this._w=n):(this._x=0,this._y=-t.z,this._z=t.y,this._w=n)):(this._x=t.y*e.z-t.z*e.y,this._y=t.z*e.x-t.x*e.z,this._z=t.x*e.y-t.y*e.x,this._w=n),this.normalize()}angleTo(t){return 2*Math.acos(Math.abs(se(this.dot(t),-1,1)))}rotateTowards(t,e){let n=this.angleTo(t);if(n===0)return this;let s=Math.min(1,e/n);return this.slerp(t,s),this}identity(){return this.set(0,0,0,1)}invert(){return this.conjugate()}conjugate(){return this._x*=-1,this._y*=-1,this._z*=-1,this._onChangeCallback(),this}dot(t){return this._x*t._x+this._y*t._y+this._z*t._z+this._w*t._w}lengthSq(){return this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w}length(){return Math.sqrt(this._x*this._x+this._y*this._y+this._z*this._z+this._w*this._w)}normalize(){let t=this.length();return t===0?(this._x=0,this._y=0,this._z=0,this._w=1):(t=1/t,this._x=this._x*t,this._y=this._y*t,this._z=this._z*t,this._w=this._w*t),this._onChangeCallback(),this}multiply(t){return this.multiplyQuaternions(this,t)}premultiply(t){return this.multiplyQuaternions(t,this)}multiplyQuaternions(t,e){let n=t._x,s=t._y,r=t._z,a=t._w,o=e._x,l=e._y,c=e._z,h=e._w;return this._x=n*h+a*o+s*c-r*l,this._y=s*h+a*l+r*o-n*c,this._z=r*h+a*c+n*l-s*o,this._w=a*h-n*o-s*l-r*c,this._onChangeCallback(),this}slerp(t,e){let n=t._x,s=t._y,r=t._z,a=t._w,o=this.dot(t);o<0&&(n=-n,s=-s,r=-r,a=-a,o=-o);let l=1-e;if(o<.9995){let c=Math.acos(o),h=Math.sin(c);l=Math.sin(l*c)/h,e=Math.sin(e*c)/h,this._x=this._x*l+n*e,this._y=this._y*l+s*e,this._z=this._z*l+r*e,this._w=this._w*l+a*e,this._onChangeCallback()}else this._x=this._x*l+n*e,this._y=this._y*l+s*e,this._z=this._z*l+r*e,this._w=this._w*l+a*e,this.normalize();return this}slerpQuaternions(t,e,n){return this.copy(t).slerp(e,n)}random(){let t=2*Math.PI*Math.random(),e=2*Math.PI*Math.random(),n=Math.random(),s=Math.sqrt(1-n),r=Math.sqrt(n);return this.set(s*Math.sin(t),s*Math.cos(t),r*Math.sin(e),r*Math.cos(e))}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._w===this._w}fromArray(t,e=0){return this._x=t[e],this._y=t[e+1],this._z=t[e+2],this._w=t[e+3],this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._w,t}fromBufferAttribute(t,e){return this._x=t.getX(e),this._y=t.getY(e),this._z=t.getZ(e),this._w=t.getW(e),this._onChangeCallback(),this}toJSON(){return this.toArray()}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._w}},hh=class hh{constructor(t=0,e=0,n=0){this.x=t,this.y=e,this.z=n}set(t,e,n){return n===void 0&&(n=this.z),this.x=t,this.y=e,this.z=n,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;default:throw new Error("THREE.Vector3: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;default:throw new Error("THREE.Vector3: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this}multiplyVectors(t,e){return this.x=t.x*e.x,this.y=t.y*e.y,this.z=t.z*e.z,this}applyEuler(t){return this.applyQuaternion(eu.setFromEuler(t))}applyAxisAngle(t,e){return this.applyQuaternion(eu.setFromAxisAngle(t,e))}applyMatrix3(t){let e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[3]*n+r[6]*s,this.y=r[1]*e+r[4]*n+r[7]*s,this.z=r[2]*e+r[5]*n+r[8]*s,this}applyNormalMatrix(t){return this.applyMatrix3(t).normalize()}applyMatrix4(t){let e=this.x,n=this.y,s=this.z,r=t.elements,a=1/(r[3]*e+r[7]*n+r[11]*s+r[15]);return this.x=(r[0]*e+r[4]*n+r[8]*s+r[12])*a,this.y=(r[1]*e+r[5]*n+r[9]*s+r[13])*a,this.z=(r[2]*e+r[6]*n+r[10]*s+r[14])*a,this}applyQuaternion(t){let e=this.x,n=this.y,s=this.z,r=t.x,a=t.y,o=t.z,l=t.w,c=2*(a*s-o*n),h=2*(o*e-r*s),u=2*(r*n-a*e);return this.x=e+l*c+a*u-o*h,this.y=n+l*h+o*c-r*u,this.z=s+l*u+r*h-a*c,this}project(t){return this.applyMatrix4(t.matrixWorldInverse).applyMatrix4(t.projectionMatrix)}unproject(t){return this.applyMatrix4(t.projectionMatrixInverse).applyMatrix4(t.matrixWorld)}transformDirection(t){let e=this.x,n=this.y,s=this.z,r=t.elements;return this.x=r[0]*e+r[4]*n+r[8]*s,this.y=r[1]*e+r[5]*n+r[9]*s,this.z=r[2]*e+r[6]*n+r[10]*s,this.normalize()}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this}divideScalar(t){return this.multiplyScalar(1/t)}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this}clamp(t,e){return this.x=se(this.x,t.x,e.x),this.y=se(this.y,t.y,e.y),this.z=se(this.z,t.z,e.z),this}clampScalar(t,e){return this.x=se(this.x,t,e),this.y=se(this.y,t,e),this.z=se(this.z,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(se(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this}cross(t){return this.crossVectors(this,t)}crossVectors(t,e){let n=t.x,s=t.y,r=t.z,a=e.x,o=e.y,l=e.z;return this.x=s*l-r*o,this.y=r*a-n*l,this.z=n*o-s*a,this}projectOnVector(t){let e=t.lengthSq();if(e===0)return this.set(0,0,0);let n=t.dot(this)/e;return this.copy(t).multiplyScalar(n)}projectOnPlane(t){return Yl.copy(this).projectOnVector(t),this.sub(Yl)}reflect(t){return this.sub(Yl.copy(t).multiplyScalar(2*this.dot(t)))}angleTo(t){let e=Math.sqrt(this.lengthSq()*t.lengthSq());if(e===0)return Math.PI/2;let n=this.dot(t)/e;return Math.acos(se(n,-1,1))}distanceTo(t){return Math.sqrt(this.distanceToSquared(t))}distanceToSquared(t){let e=this.x-t.x,n=this.y-t.y,s=this.z-t.z;return e*e+n*n+s*s}manhattanDistanceTo(t){return Math.abs(this.x-t.x)+Math.abs(this.y-t.y)+Math.abs(this.z-t.z)}setFromSpherical(t){return this.setFromSphericalCoords(t.radius,t.phi,t.theta)}setFromSphericalCoords(t,e,n){let s=Math.sin(e)*t;return this.x=s*Math.sin(n),this.y=Math.cos(e)*t,this.z=s*Math.cos(n),this}setFromCylindrical(t){return this.setFromCylindricalCoords(t.radius,t.theta,t.y)}setFromCylindricalCoords(t,e,n){return this.x=t*Math.sin(e),this.y=n,this.z=t*Math.cos(e),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this}setFromMatrixScale(t){let e=this.setFromMatrixColumn(t,0).length(),n=this.setFromMatrixColumn(t,1).length(),s=this.setFromMatrixColumn(t,2).length();return this.x=e,this.y=n,this.z=s,this}setFromMatrixColumn(t,e){return this.fromArray(t.elements,e*4)}setFromMatrix3Column(t,e){return this.fromArray(t.elements,e*3)}setFromEuler(t){return this.x=t._x,this.y=t._y,this.z=t._z,this}setFromColor(t){return this.x=t.r,this.y=t.g,this.z=t.b,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this}randomDirection(){let t=Math.random()*Math.PI*2,e=Math.random()*2-1,n=Math.sqrt(1-e*e);return this.x=n*Math.cos(t),this.y=e,this.z=n*Math.sin(t),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z}};hh.prototype.isVector3=!0;var B=hh,Yl=new B,eu=new qn,uh=class uh{constructor(t,e,n,s,r,a,o,l,c){this.elements=[1,0,0,0,1,0,0,0,1],t!==void 0&&this.set(t,e,n,s,r,a,o,l,c)}set(t,e,n,s,r,a,o,l,c){let h=this.elements;return h[0]=t,h[1]=s,h[2]=o,h[3]=e,h[4]=r,h[5]=l,h[6]=n,h[7]=a,h[8]=c,this}identity(){return this.set(1,0,0,0,1,0,0,0,1),this}copy(t){let e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],this}extractBasis(t,e,n){return t.setFromMatrix3Column(this,0),e.setFromMatrix3Column(this,1),n.setFromMatrix3Column(this,2),this}setFromMatrix4(t){let e=t.elements;return this.set(e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]),this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let n=t.elements,s=e.elements,r=this.elements,a=n[0],o=n[3],l=n[6],c=n[1],h=n[4],u=n[7],d=n[2],f=n[5],x=n[8],_=s[0],p=s[3],g=s[6],S=s[1],b=s[4],y=s[7],w=s[2],v=s[5],m=s[8];return r[0]=a*_+o*S+l*w,r[3]=a*p+o*b+l*v,r[6]=a*g+o*y+l*m,r[1]=c*_+h*S+u*w,r[4]=c*p+h*b+u*v,r[7]=c*g+h*y+u*m,r[2]=d*_+f*S+x*w,r[5]=d*p+f*b+x*v,r[8]=d*g+f*y+x*m,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[3]*=t,e[6]*=t,e[1]*=t,e[4]*=t,e[7]*=t,e[2]*=t,e[5]*=t,e[8]*=t,this}determinant(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],a=t[4],o=t[5],l=t[6],c=t[7],h=t[8];return e*a*h-e*o*c-n*r*h+n*o*l+s*r*c-s*a*l}invert(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],a=t[4],o=t[5],l=t[6],c=t[7],h=t[8],u=h*a-o*c,d=o*l-h*r,f=c*r-a*l,x=e*u+n*d+s*f;if(x===0)return this.set(0,0,0,0,0,0,0,0,0);let _=1/x;return t[0]=u*_,t[1]=(s*c-h*n)*_,t[2]=(o*n-s*a)*_,t[3]=d*_,t[4]=(h*e-s*l)*_,t[5]=(s*r-o*e)*_,t[6]=f*_,t[7]=(n*l-c*e)*_,t[8]=(a*e-n*r)*_,this}transpose(){let t,e=this.elements;return t=e[1],e[1]=e[3],e[3]=t,t=e[2],e[2]=e[6],e[6]=t,t=e[5],e[5]=e[7],e[7]=t,this}getNormalMatrix(t){return this.setFromMatrix4(t).invert().transpose()}transposeIntoArray(t){let e=this.elements;return t[0]=e[0],t[1]=e[3],t[2]=e[6],t[3]=e[1],t[4]=e[4],t[5]=e[7],t[6]=e[2],t[7]=e[5],t[8]=e[8],this}setUvTransform(t,e,n,s,r,a,o){let l=Math.cos(r),c=Math.sin(r);return this.set(n*l,n*c,-n*(l*a+c*o)+a+t,-s*c,s*l,-s*(-c*a+l*o)+o+e,0,0,1),this}scale(t,e){return Tn("Matrix3: .scale() is deprecated. Use .makeScale() instead."),this.premultiply($l.makeScale(t,e)),this}rotate(t){return Tn("Matrix3: .rotate() is deprecated. Use .makeRotation() instead."),this.premultiply($l.makeRotation(-t)),this}translate(t,e){return Tn("Matrix3: .translate() is deprecated. Use .makeTranslation() instead."),this.premultiply($l.makeTranslation(t,e)),this}makeTranslation(t,e){return t.isVector2?this.set(1,0,t.x,0,1,t.y,0,0,1):this.set(1,0,t,0,1,e,0,0,1),this}makeRotation(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,n,e,0,0,0,1),this}makeScale(t,e){return this.set(t,0,0,0,e,0,0,0,1),this}equals(t){let e=this.elements,n=t.elements;for(let s=0;s<9;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<9;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){let n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t}clone(){return new this.constructor().fromArray(this.elements)}};uh.prototype.isMatrix3=!0;var Qt=uh,$l=new Qt,nu=new Qt().set(.4123908,.3575843,.1804808,.212639,.7151687,.0721923,.0193308,.1191948,.9505322),iu=new Qt().set(3.2409699,-1.5373832,-.4986108,-.9692436,1.8759675,.0415551,.0556301,-.203977,1.0569715);function Gf(){let i={enabled:!0,workingColorSpace:pr,spaces:{},convert:function(s,r,a){return this.enabled===!1||r===a||!r||!a||(this.spaces[r].transfer===ye&&(s.r=ri(s.r),s.g=ri(s.g),s.b=ri(s.b)),this.spaces[r].primaries!==this.spaces[a].primaries&&(s.applyMatrix3(this.spaces[r].toXYZ),s.applyMatrix3(this.spaces[a].fromXYZ)),this.spaces[a].transfer===ye&&(s.r=bs(s.r),s.g=bs(s.g),s.b=bs(s.b))),s},workingToColorSpace:function(s,r){return this.convert(s,this.workingColorSpace,r)},colorSpaceToWorking:function(s,r){return this.convert(s,r,this.workingColorSpace)},getPrimaries:function(s){return this.spaces[s].primaries},getTransfer:function(s){return s===hi?mr:this.spaces[s].transfer},getToneMappingMode:function(s){return this.spaces[s].outputColorSpaceConfig.toneMappingMode||"standard"},getLuminanceCoefficients:function(s,r=this.workingColorSpace){return s.fromArray(this.spaces[r].luminanceCoefficients)},define:function(s){Object.assign(this.spaces,s)},_getMatrix:function(s,r,a){return s.copy(this.spaces[a].fromXYZ).multiply(this.spaces[r].toXYZ)},_getDrawingBufferColorSpace:function(s){return this.spaces[s].outputColorSpaceConfig.drawingBufferColorSpace},_getUnpackColorSpace:function(s=this.workingColorSpace){return this.spaces[s].workingColorSpaceConfig.unpackColorSpace}},t=[.64,.33,.3,.6,.15,.06],e=[.2126,.7152,.0722],n=[.3127,.329];return i.define({[pr]:{primaries:t,whitePoint:n,transfer:mr,toXYZ:nu,fromXYZ:iu,luminanceCoefficients:e,workingColorSpaceConfig:{unpackColorSpace:Ie},outputColorSpaceConfig:{drawingBufferColorSpace:Ie}},[Ie]:{primaries:t,whitePoint:n,transfer:ye,toXYZ:nu,fromXYZ:iu,luminanceCoefficients:e,outputColorSpaceConfig:{drawingBufferColorSpace:Ie}}}),i}var ce=Gf();function ri(i){return i<.04045?i*.0773993808:Math.pow(i*.9478672986+.0521327014,2.4)}function bs(i){return i<.0031308?i*12.92:1.055*Math.pow(i,.41666)-.055}var rs,so=class{static getDataURL(t,e="image/png"){if(/^data:/i.test(t.src)||typeof HTMLCanvasElement>"u")return t.src;let n;if(t instanceof HTMLCanvasElement)n=t;else{rs===void 0&&(rs=gr("canvas")),rs.width=t.width,rs.height=t.height;let s=rs.getContext("2d");t instanceof ImageData?s.putImageData(t,0,0):s.drawImage(t,0,0,t.width,t.height),n=rs}return n.toDataURL(e)}static sRGBToLinear(t){if(typeof HTMLImageElement<"u"&&t instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&t instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&t instanceof ImageBitmap){let e=gr("canvas");e.width=t.width,e.height=t.height;let n=e.getContext("2d");n.drawImage(t,0,0,t.width,t.height);let s=n.getImageData(0,0,t.width,t.height),r=s.data;for(let a=0;a<r.length;a++)r[a]=ri(r[a]/255)*255;return n.putImageData(s,0,0),e}else if(t.data){let e=t.data.slice(0);for(let n=0;n<e.length;n++)e instanceof Uint8Array||e instanceof Uint8ClampedArray?e[n]=Math.floor(ri(e[n]/255)*255):e[n]=ri(e[n]);return{data:e,width:t.width,height:t.height}}else return $t("ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied."),t}},Vf=0,As=class{constructor(t=null){this.isTextureSource=!0,Object.defineProperty(this,"id",{value:Vf++}),this.uuid=Li(),this.data=t,this.dataReady=!0,this.version=0}getSize(t){let e=this.data;return typeof HTMLVideoElement<"u"&&e instanceof HTMLVideoElement?t.set(e.videoWidth,e.videoHeight,0):typeof VideoFrame<"u"&&e instanceof VideoFrame?t.set(e.displayWidth,e.displayHeight,0):e!==null?t.set(e.width||0,e.height||0,e.depth||0):t.set(0,0,0),t}set needsUpdate(t){t===!0&&this.version++}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.images[this.uuid]!==void 0)return t.images[this.uuid];let n={uuid:this.uuid,url:""},s=this.data;if(s!==null){let r;if(Array.isArray(s)){r=[];for(let a=0,o=s.length;a<o;a++)s[a].isDataTexture?r.push(Zl(s[a].image)):r.push(Zl(s[a]))}else r=Zl(s);n.url=r}return e||(t.images[this.uuid]=n),n}};function Zl(i){return typeof HTMLImageElement<"u"&&i instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&i instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&i instanceof ImageBitmap?so.getDataURL(i):i.data?{data:Array.from(i.data),width:i.width,height:i.height,type:i.data.constructor.name}:($t("Texture: Unable to serialize Texture."),{})}var Wf=0,Jl=new B,hn=class i extends Xn{constructor(t=i.DEFAULT_IMAGE,e=i.DEFAULT_MAPPING,n=Vn,s=Vn,r=cn,a=Qi,o=On,l=fn,c=i.DEFAULT_ANISOTROPY,h=hi){super(),this.isTexture=!0,Object.defineProperty(this,"id",{value:Wf++}),this.uuid=Li(),this.name="",this.source=new As(t),this.mipmaps=[],this.mapping=e,this.channel=0,this.wrapS=n,this.wrapT=s,this.magFilter=r,this.minFilter=a,this.anisotropy=c,this.format=o,this.internalFormat=null,this.type=l,this.offset=new dt(0,0),this.repeat=new dt(1,1),this.center=new dt(0,0),this.rotation=0,this.matrixAutoUpdate=!0,this.matrix=new Qt,this.generateMipmaps=!0,this.mipmapsAutoUpdate=!0,this.premultiplyAlpha=!1,this.flipY=!0,this.unpackAlignment=4,this.colorSpace=h,this.userData={},this.updateRanges=[],this.version=0,this.onUpdate=null,this.renderTarget=null,this.isRenderTargetTexture=!1,this.isArrayTexture=!!(t&&t.depth&&t.depth>1),this.pmremVersion=0,this.isPMREMTexture=!1,this.normalized=!1}get width(){return this.source.getSize(Jl).x}get height(){return this.source.getSize(Jl).y}get depth(){return this.source.getSize(Jl).z}get image(){return this.source.data}set image(t){this.source.data=t}updateMatrix(){this.matrix.setUvTransform(this.offset.x,this.offset.y,this.repeat.x,this.repeat.y,this.rotation,this.center.x,this.center.y)}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}clone(){return new this.constructor().copy(this)}copy(t){return this.name=t.name,this.source=t.source,this.mipmaps=t.mipmaps.slice(0),this.mapping=t.mapping,this.channel=t.channel,this.wrapS=t.wrapS,this.wrapT=t.wrapT,this.magFilter=t.magFilter,this.minFilter=t.minFilter,this.anisotropy=t.anisotropy,this.format=t.format,this.internalFormat=t.internalFormat,this.type=t.type,this.normalized=t.normalized,this.offset.copy(t.offset),this.repeat.copy(t.repeat),this.center.copy(t.center),this.rotation=t.rotation,this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrix.copy(t.matrix),this.generateMipmaps=t.generateMipmaps,this.mipmapsAutoUpdate=t.mipmapsAutoUpdate,this.premultiplyAlpha=t.premultiplyAlpha,this.flipY=t.flipY,this.unpackAlignment=t.unpackAlignment,this.colorSpace=t.colorSpace,this.renderTarget=t.renderTarget,this.isRenderTargetTexture=t.isRenderTargetTexture,this.isPMREMTexture=t.isPMREMTexture,this.isArrayTexture=t.isArrayTexture,this.userData=JSON.parse(JSON.stringify(t.userData)),this.needsUpdate=!0,this}setValues(t){for(let e in t){let n=t[e];if(n===void 0){$t(`Texture.setValues(): parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){$t(`Texture.setValues(): property '${e}' does not exist.`);continue}s&&n&&s.isVector2&&n.isVector2||s&&n&&s.isVector3&&n.isVector3||s&&n&&s.isMatrix3&&n.isMatrix3?s.copy(n):this[e]=n}}toJSON(t){let e=t===void 0||typeof t=="string";if(!e&&t.textures[this.uuid]!==void 0)return t.textures[this.uuid];let n={metadata:{version:4.7,type:"Texture",generator:"Texture.toJSON"},uuid:this.uuid,name:this.name,image:this.source.toJSON(t).uuid,mapping:this.mapping,channel:this.channel,repeat:[this.repeat.x,this.repeat.y],offset:[this.offset.x,this.offset.y],center:[this.center.x,this.center.y],rotation:this.rotation,wrap:[this.wrapS,this.wrapT],format:this.format,internalFormat:this.internalFormat,type:this.type,normalized:this.normalized,colorSpace:this.colorSpace,minFilter:this.minFilter,magFilter:this.magFilter,anisotropy:this.anisotropy,flipY:this.flipY,generateMipmaps:this.generateMipmaps,mipmapsAutoUpdate:this.mipmapsAutoUpdate,premultiplyAlpha:this.premultiplyAlpha,unpackAlignment:this.unpackAlignment};return Object.keys(this.userData).length>0&&(n.userData=this.userData),e||(t.textures[this.uuid]=n),n}dispose(){this.dispatchEvent({type:"dispose"})}transformUv(t){if(this.mapping!==Xc)return t;if(t.applyMatrix3(this.matrix),t.x<0||t.x>1)switch(this.wrapS){case gn:t.x=t.x-Math.floor(t.x);break;case Vn:t.x=t.x<0?0:1;break;case eo:Math.abs(Math.floor(t.x)%2)===1?t.x=Math.ceil(t.x)-t.x:t.x=t.x-Math.floor(t.x);break}if(t.y<0||t.y>1)switch(this.wrapT){case gn:t.y=t.y-Math.floor(t.y);break;case Vn:t.y=t.y<0?0:1;break;case eo:Math.abs(Math.floor(t.y)%2)===1?t.y=Math.ceil(t.y)-t.y:t.y=t.y-Math.floor(t.y);break}return this.flipY&&(t.y=1-t.y),t}set needsUpdate(t){t===!0&&(this.version++,this.source.needsUpdate=!0)}set needsPMREMUpdate(t){t===!0&&this.pmremVersion++}};hn.DEFAULT_IMAGE=null;hn.DEFAULT_MAPPING=Xc;hn.DEFAULT_ANISOTROPY=1;var dh=class dh{constructor(t=0,e=0,n=0,s=1){this.x=t,this.y=e,this.z=n,this.w=s}get width(){return this.z}set width(t){this.z=t}get height(){return this.w}set height(t){this.w=t}set(t,e,n,s){return this.x=t,this.y=e,this.z=n,this.w=s,this}setScalar(t){return this.x=t,this.y=t,this.z=t,this.w=t,this}setX(t){return this.x=t,this}setY(t){return this.y=t,this}setZ(t){return this.z=t,this}setW(t){return this.w=t,this}setComponent(t,e){switch(t){case 0:this.x=e;break;case 1:this.y=e;break;case 2:this.z=e;break;case 3:this.w=e;break;default:throw new Error("THREE.Vector4: index is out of range: "+t)}return this}getComponent(t){switch(t){case 0:return this.x;case 1:return this.y;case 2:return this.z;case 3:return this.w;default:throw new Error("THREE.Vector4: index is out of range: "+t)}}clone(){return new this.constructor(this.x,this.y,this.z,this.w)}copy(t){return this.x=t.x,this.y=t.y,this.z=t.z,this.w=t.w!==void 0?t.w:1,this}add(t){return this.x+=t.x,this.y+=t.y,this.z+=t.z,this.w+=t.w,this}addScalar(t){return this.x+=t,this.y+=t,this.z+=t,this.w+=t,this}addVectors(t,e){return this.x=t.x+e.x,this.y=t.y+e.y,this.z=t.z+e.z,this.w=t.w+e.w,this}addScaledVector(t,e){return this.x+=t.x*e,this.y+=t.y*e,this.z+=t.z*e,this.w+=t.w*e,this}sub(t){return this.x-=t.x,this.y-=t.y,this.z-=t.z,this.w-=t.w,this}subScalar(t){return this.x-=t,this.y-=t,this.z-=t,this.w-=t,this}subVectors(t,e){return this.x=t.x-e.x,this.y=t.y-e.y,this.z=t.z-e.z,this.w=t.w-e.w,this}multiply(t){return this.x*=t.x,this.y*=t.y,this.z*=t.z,this.w*=t.w,this}multiplyScalar(t){return this.x*=t,this.y*=t,this.z*=t,this.w*=t,this}applyMatrix4(t){let e=this.x,n=this.y,s=this.z,r=this.w,a=t.elements;return this.x=a[0]*e+a[4]*n+a[8]*s+a[12]*r,this.y=a[1]*e+a[5]*n+a[9]*s+a[13]*r,this.z=a[2]*e+a[6]*n+a[10]*s+a[14]*r,this.w=a[3]*e+a[7]*n+a[11]*s+a[15]*r,this}divide(t){return this.x/=t.x,this.y/=t.y,this.z/=t.z,this.w/=t.w,this}divideScalar(t){return this.multiplyScalar(1/t)}setAxisAngleFromQuaternion(t){let e=se(t.w,-1,1);this.w=2*Math.acos(e);let n=Math.sqrt(1-e*e);return n<1e-4?(this.x=1,this.y=0,this.z=0):(this.x=t.x/n,this.y=t.y/n,this.z=t.z/n),this}setAxisAngleFromRotationMatrix(t){let e,n,s,r,l=t.elements,c=l[0],h=l[4],u=l[8],d=l[1],f=l[5],x=l[9],_=l[2],p=l[6],g=l[10];if(Math.abs(h-d)<.01&&Math.abs(u-_)<.01&&Math.abs(x-p)<.01){if(Math.abs(h+d)<.1&&Math.abs(u+_)<.1&&Math.abs(x+p)<.1&&Math.abs(c+f+g-3)<.1)return this.set(1,0,0,0),this;e=Math.PI;let b=(c+1)/2,y=(f+1)/2,w=(g+1)/2,v=(h+d)/4,m=(u+_)/4,T=(x+p)/4;return b>y&&b>w?b<.01?(n=0,s=.707106781,r=.707106781):(n=Math.sqrt(b),s=v/n,r=m/n):y>w?y<.01?(n=.707106781,s=0,r=.707106781):(s=Math.sqrt(y),n=v/s,r=T/s):w<.01?(n=.707106781,s=.707106781,r=0):(r=Math.sqrt(w),n=m/r,s=T/r),this.set(n,s,r,e),this}let S=Math.sqrt((p-x)*(p-x)+(u-_)*(u-_)+(d-h)*(d-h));return Math.abs(S)<.001&&(S=1),this.x=(p-x)/S,this.y=(u-_)/S,this.z=(d-h)/S,this.w=Math.acos((c+f+g-1)/2),this}setFromMatrixPosition(t){let e=t.elements;return this.x=e[12],this.y=e[13],this.z=e[14],this.w=e[15],this}min(t){return this.x=Math.min(this.x,t.x),this.y=Math.min(this.y,t.y),this.z=Math.min(this.z,t.z),this.w=Math.min(this.w,t.w),this}max(t){return this.x=Math.max(this.x,t.x),this.y=Math.max(this.y,t.y),this.z=Math.max(this.z,t.z),this.w=Math.max(this.w,t.w),this}clamp(t,e){return this.x=se(this.x,t.x,e.x),this.y=se(this.y,t.y,e.y),this.z=se(this.z,t.z,e.z),this.w=se(this.w,t.w,e.w),this}clampScalar(t,e){return this.x=se(this.x,t,e),this.y=se(this.y,t,e),this.z=se(this.z,t,e),this.w=se(this.w,t,e),this}clampLength(t,e){let n=this.length();return this.divideScalar(n||1).multiplyScalar(se(n,t,e))}floor(){return this.x=Math.floor(this.x),this.y=Math.floor(this.y),this.z=Math.floor(this.z),this.w=Math.floor(this.w),this}ceil(){return this.x=Math.ceil(this.x),this.y=Math.ceil(this.y),this.z=Math.ceil(this.z),this.w=Math.ceil(this.w),this}round(){return this.x=Math.round(this.x),this.y=Math.round(this.y),this.z=Math.round(this.z),this.w=Math.round(this.w),this}roundToZero(){return this.x=Math.trunc(this.x),this.y=Math.trunc(this.y),this.z=Math.trunc(this.z),this.w=Math.trunc(this.w),this}negate(){return this.x=-this.x,this.y=-this.y,this.z=-this.z,this.w=-this.w,this}dot(t){return this.x*t.x+this.y*t.y+this.z*t.z+this.w*t.w}lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w}length(){return Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)}manhattanLength(){return Math.abs(this.x)+Math.abs(this.y)+Math.abs(this.z)+Math.abs(this.w)}normalize(){return this.divideScalar(this.length()||1)}setLength(t){return this.normalize().multiplyScalar(t)}lerp(t,e){return this.x+=(t.x-this.x)*e,this.y+=(t.y-this.y)*e,this.z+=(t.z-this.z)*e,this.w+=(t.w-this.w)*e,this}lerpVectors(t,e,n){return this.x=t.x+(e.x-t.x)*n,this.y=t.y+(e.y-t.y)*n,this.z=t.z+(e.z-t.z)*n,this.w=t.w+(e.w-t.w)*n,this}equals(t){return t.x===this.x&&t.y===this.y&&t.z===this.z&&t.w===this.w}fromArray(t,e=0){return this.x=t[e],this.y=t[e+1],this.z=t[e+2],this.w=t[e+3],this}toArray(t=[],e=0){return t[e]=this.x,t[e+1]=this.y,t[e+2]=this.z,t[e+3]=this.w,t}fromBufferAttribute(t,e){return this.x=t.getX(e),this.y=t.getY(e),this.z=t.getZ(e),this.w=t.getW(e),this}random(){return this.x=Math.random(),this.y=Math.random(),this.z=Math.random(),this.w=Math.random(),this}*[Symbol.iterator](){yield this.x,yield this.y,yield this.z,yield this.w}};dh.prototype.isVector4=!0;var Ae=dh,ro=class extends Xn{constructor(t=1,e=1,n={}){super(),n=Object.assign({generateMipmaps:!1,internalFormat:null,minFilter:cn,depthBuffer:!0,stencilBuffer:!1,resolveColorBuffer:!0,resolveDepthBuffer:!0,resolveStencilBuffer:!0,storeMultisampledColorBuffer:!0,storeMultisampledDepthBuffer:!0,storeMultisampledStencilBuffer:!0,depthTexture:null,samples:0,count:1,depth:1,multiview:!1,useArrayDepthTexture:!1},n),this.isRenderTarget=!0,this.width=t,this.height=e,this.depth=n.depth,this.scissor=new Ae(0,0,t,e),this.scissorTest=!1,this.viewport=new Ae(0,0,t,e),this.textures=[];let s=n.count;for(let r=0;r<s;r++)this.textures[r]=new hn({width:t,height:e,depth:n.depth}),this.textures[r].isRenderTargetTexture=!0,this.textures[r].renderTarget=this;this._setTextureOptions(n),this.depthBuffer=n.depthBuffer,this.stencilBuffer=n.stencilBuffer,this.resolveColorBuffer=n.resolveColorBuffer,this.resolveDepthBuffer=n.resolveDepthBuffer,this.resolveStencilBuffer=n.resolveStencilBuffer,this.storeMultisampledColorBuffer=n.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=n.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=n.storeMultisampledStencilBuffer,this._depthTexture=null,this.depthTexture=n.depthTexture,this.samples=n.samples,this.multiview=n.multiview,this.useArrayDepthTexture=n.useArrayDepthTexture}_setTextureOptions(t={}){let e={minFilter:cn,generateMipmaps:!1,flipY:!1,internalFormat:null};t.mapping!==void 0&&(e.mapping=t.mapping),t.wrapS!==void 0&&(e.wrapS=t.wrapS),t.wrapT!==void 0&&(e.wrapT=t.wrapT),t.wrapR!==void 0&&(e.wrapR=t.wrapR),t.magFilter!==void 0&&(e.magFilter=t.magFilter),t.minFilter!==void 0&&(e.minFilter=t.minFilter),t.format!==void 0&&(e.format=t.format),t.type!==void 0&&(e.type=t.type),t.anisotropy!==void 0&&(e.anisotropy=t.anisotropy),t.colorSpace!==void 0&&(e.colorSpace=t.colorSpace),t.flipY!==void 0&&(e.flipY=t.flipY),t.generateMipmaps!==void 0&&(e.generateMipmaps=t.generateMipmaps),t.mipmapsAutoUpdate!==void 0&&(e.mipmapsAutoUpdate=t.mipmapsAutoUpdate),t.internalFormat!==void 0&&(e.internalFormat=t.internalFormat);for(let n=0;n<this.textures.length;n++)this.textures[n].setValues(e)}get texture(){return this.textures[0]}set texture(t){this.textures[0]=t}set depthTexture(t){this._depthTexture!==null&&this._depthTexture.renderTarget===this&&(this._depthTexture.renderTarget=null),t!==null&&t.renderTarget===null&&(t.renderTarget=this),this._depthTexture=t}get depthTexture(){return this._depthTexture}setSize(t,e,n=1){if(this.width!==t||this.height!==e||this.depth!==n){this.width=t,this.height=e,this.depth=n;for(let r=0,a=this.textures.length;r<a;r++){let o=this.textures[r],l=o.images?o.images[0]:o.image;l.width=t,l.height=e,l.depth=n,o.isData3DTexture!==!0&&(o.isArrayTexture=l.depth>1)}let s=this._depthTexture;this.textures.length===0&&s!==null&&s.renderTarget===this&&(s.image.width=t,s.image.height=e,s.image.depth=n),this.dispose()}this.viewport.set(0,0,t,e),this.scissor.set(0,0,t,e)}clone(){return new this.constructor().copy(this)}copy(t){this.width=t.width,this.height=t.height,this.depth=t.depth,this.scissor.copy(t.scissor),this.scissorTest=t.scissorTest,this.viewport.copy(t.viewport),this.textures.length=0;for(let e=0,n=t.textures.length;e<n;e++){this.textures[e]=t.textures[e].clone(),this.textures[e].isRenderTargetTexture=!0,this.textures[e].renderTarget=this;let s=Object.assign({},t.textures[e].image);this.textures[e].source=new As(s)}if(this.depthBuffer=t.depthBuffer,this.stencilBuffer=t.stencilBuffer,this.resolveColorBuffer=t.resolveColorBuffer,this.resolveDepthBuffer=t.resolveDepthBuffer,this.resolveStencilBuffer=t.resolveStencilBuffer,this.storeMultisampledColorBuffer=t.storeMultisampledColorBuffer,this.storeMultisampledDepthBuffer=t.storeMultisampledDepthBuffer,this.storeMultisampledStencilBuffer=t.storeMultisampledStencilBuffer,t.depthTexture!==null)if(t.depthTexture.renderTarget===t){let e=t.depthTexture.clone();e.renderTarget=null,this.depthTexture=e}else this.depthTexture=t.depthTexture;else this.depthTexture=null;return this.samples=t.samples,this.multiview=t.multiview,this.useArrayDepthTexture=t.useArrayDepthTexture,this}dispose(){this.dispatchEvent({type:"dispose"})}},xn=class extends ro{constructor(t=1,e=1,n={}){super(t,e,n),this.isWebGLRenderTarget=!0}},_r=class extends hn{constructor(t=null,e=1,n=1,s=1){super(null),this.isDataArrayTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=De,this.minFilter=De,this.wrapR=Vn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1,this.layerUpdates=new Set}copy(t){return super.copy(t),this.wrapR=t.wrapR,this}addLayerUpdate(t){this.layerUpdates.add(t)}clearLayerUpdates(){this.layerUpdates.clear()}};var ao=class extends hn{constructor(t=null,e=1,n=1,s=1){super(null),this.isData3DTexture=!0,this.image={data:t,width:e,height:n,depth:s},this.magFilter=De,this.minFilter=De,this.wrapR=Vn,this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}copy(t){return super.copy(t),this.wrapR=t.wrapR,this}};var Co=class Co{constructor(t,e,n,s,r,a,o,l,c,h,u,d,f,x,_,p){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],t!==void 0&&this.set(t,e,n,s,r,a,o,l,c,h,u,d,f,x,_,p)}set(t,e,n,s,r,a,o,l,c,h,u,d,f,x,_,p){let g=this.elements;return g[0]=t,g[4]=e,g[8]=n,g[12]=s,g[1]=r,g[5]=a,g[9]=o,g[13]=l,g[2]=c,g[6]=h,g[10]=u,g[14]=d,g[3]=f,g[7]=x,g[11]=_,g[15]=p,this}identity(){return this.set(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1),this}clone(){return new Co().fromArray(this.elements)}copy(t){let e=this.elements,n=t.elements;return e[0]=n[0],e[1]=n[1],e[2]=n[2],e[3]=n[3],e[4]=n[4],e[5]=n[5],e[6]=n[6],e[7]=n[7],e[8]=n[8],e[9]=n[9],e[10]=n[10],e[11]=n[11],e[12]=n[12],e[13]=n[13],e[14]=n[14],e[15]=n[15],this}copyPosition(t){let e=this.elements,n=t.elements;return e[12]=n[12],e[13]=n[13],e[14]=n[14],this}setFromMatrix3(t){let e=t.elements;return this.set(e[0],e[3],e[6],0,e[1],e[4],e[7],0,e[2],e[5],e[8],0,0,0,0,1),this}extractBasis(t,e,n){return this.determinantAffine()===0?(t.set(1,0,0),e.set(0,1,0),n.set(0,0,1),this):(t.setFromMatrixColumn(this,0),e.setFromMatrixColumn(this,1),n.setFromMatrixColumn(this,2),this)}makeBasis(t,e,n){return this.set(t.x,e.x,n.x,0,t.y,e.y,n.y,0,t.z,e.z,n.z,0,0,0,0,1),this}extractRotation(t){if(t.determinantAffine()===0)return this.identity();let e=this.elements,n=t.elements,s=1/as.setFromMatrixColumn(t,0).length(),r=1/as.setFromMatrixColumn(t,1).length(),a=1/as.setFromMatrixColumn(t,2).length();return e[0]=n[0]*s,e[1]=n[1]*s,e[2]=n[2]*s,e[3]=0,e[4]=n[4]*r,e[5]=n[5]*r,e[6]=n[6]*r,e[7]=0,e[8]=n[8]*a,e[9]=n[9]*a,e[10]=n[10]*a,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromEuler(t){let e=this.elements,n=t.x,s=t.y,r=t.z,a=Math.cos(n),o=Math.sin(n),l=Math.cos(s),c=Math.sin(s),h=Math.cos(r),u=Math.sin(r);if(t.order==="XYZ"){let d=a*h,f=a*u,x=o*h,_=o*u;e[0]=l*h,e[4]=-l*u,e[8]=c,e[1]=f+x*c,e[5]=d-_*c,e[9]=-o*l,e[2]=_-d*c,e[6]=x+f*c,e[10]=a*l}else if(t.order==="YXZ"){let d=l*h,f=l*u,x=c*h,_=c*u;e[0]=d+_*o,e[4]=x*o-f,e[8]=a*c,e[1]=a*u,e[5]=a*h,e[9]=-o,e[2]=f*o-x,e[6]=_+d*o,e[10]=a*l}else if(t.order==="ZXY"){let d=l*h,f=l*u,x=c*h,_=c*u;e[0]=d-_*o,e[4]=-a*u,e[8]=x+f*o,e[1]=f+x*o,e[5]=a*h,e[9]=_-d*o,e[2]=-a*c,e[6]=o,e[10]=a*l}else if(t.order==="ZYX"){let d=a*h,f=a*u,x=o*h,_=o*u;e[0]=l*h,e[4]=x*c-f,e[8]=d*c+_,e[1]=l*u,e[5]=_*c+d,e[9]=f*c-x,e[2]=-c,e[6]=o*l,e[10]=a*l}else if(t.order==="YZX"){let d=a*l,f=a*c,x=o*l,_=o*c;e[0]=l*h,e[4]=_-d*u,e[8]=x*u+f,e[1]=u,e[5]=a*h,e[9]=-o*h,e[2]=-c*h,e[6]=f*u+x,e[10]=d-_*u}else if(t.order==="XZY"){let d=a*l,f=a*c,x=o*l,_=o*c;e[0]=l*h,e[4]=-u,e[8]=c*h,e[1]=d*u+_,e[5]=a*h,e[9]=f*u-x,e[2]=x*u-f,e[6]=o*h,e[10]=_*u+d}return e[3]=0,e[7]=0,e[11]=0,e[12]=0,e[13]=0,e[14]=0,e[15]=1,this}makeRotationFromQuaternion(t){return this.compose(Xf,t,qf)}lookAt(t,e,n){let s=this.elements;return pn.subVectors(t,e),pn.lengthSq()===0&&(pn.z=1),pn.normalize(),_i.crossVectors(n,pn),_i.lengthSq()===0&&(Math.abs(n.z)===1?pn.x+=1e-4:pn.z+=1e-4,pn.normalize(),_i.crossVectors(n,pn)),_i.normalize(),ma.crossVectors(pn,_i),s[0]=_i.x,s[4]=ma.x,s[8]=pn.x,s[1]=_i.y,s[5]=ma.y,s[9]=pn.y,s[2]=_i.z,s[6]=ma.z,s[10]=pn.z,this}multiply(t){return this.multiplyMatrices(this,t)}premultiply(t){return this.multiplyMatrices(t,this)}multiplyMatrices(t,e){let n=t.elements,s=e.elements,r=this.elements,a=n[0],o=n[4],l=n[8],c=n[12],h=n[1],u=n[5],d=n[9],f=n[13],x=n[2],_=n[6],p=n[10],g=n[14],S=n[3],b=n[7],y=n[11],w=n[15],v=s[0],m=s[4],T=s[8],I=s[12],R=s[1],U=s[5],H=s[9],L=s[13],k=s[2],G=s[6],$=s[10],q=s[14],it=s[3],Z=s[7],at=s[11],gt=s[15];return r[0]=a*v+o*R+l*k+c*it,r[4]=a*m+o*U+l*G+c*Z,r[8]=a*T+o*H+l*$+c*at,r[12]=a*I+o*L+l*q+c*gt,r[1]=h*v+u*R+d*k+f*it,r[5]=h*m+u*U+d*G+f*Z,r[9]=h*T+u*H+d*$+f*at,r[13]=h*I+u*L+d*q+f*gt,r[2]=x*v+_*R+p*k+g*it,r[6]=x*m+_*U+p*G+g*Z,r[10]=x*T+_*H+p*$+g*at,r[14]=x*I+_*L+p*q+g*gt,r[3]=S*v+b*R+y*k+w*it,r[7]=S*m+b*U+y*G+w*Z,r[11]=S*T+b*H+y*$+w*at,r[15]=S*I+b*L+y*q+w*gt,this}multiplyScalar(t){let e=this.elements;return e[0]*=t,e[4]*=t,e[8]*=t,e[12]*=t,e[1]*=t,e[5]*=t,e[9]*=t,e[13]*=t,e[2]*=t,e[6]*=t,e[10]*=t,e[14]*=t,e[3]*=t,e[7]*=t,e[11]*=t,e[15]*=t,this}determinant(){let t=this.elements,e=t[0],n=t[4],s=t[8],r=t[12],a=t[1],o=t[5],l=t[9],c=t[13],h=t[2],u=t[6],d=t[10],f=t[14],x=t[3],_=t[7],p=t[11],g=t[15],S=l*f-c*d,b=o*f-c*u,y=o*d-l*u,w=a*f-c*h,v=a*d-l*h,m=a*u-o*h;return e*(_*S-p*b+g*y)-n*(x*S-p*w+g*v)+s*(x*b-_*w+g*m)-r*(x*y-_*v+p*m)}determinantAffine(){let t=this.elements,e=t[0],n=t[4],s=t[8],r=t[1],a=t[5],o=t[9],l=t[2],c=t[6],h=t[10];return e*(a*h-o*c)-n*(r*h-o*l)+s*(r*c-a*l)}transpose(){let t=this.elements,e;return e=t[1],t[1]=t[4],t[4]=e,e=t[2],t[2]=t[8],t[8]=e,e=t[6],t[6]=t[9],t[9]=e,e=t[3],t[3]=t[12],t[12]=e,e=t[7],t[7]=t[13],t[13]=e,e=t[11],t[11]=t[14],t[14]=e,this}setPosition(t,e,n){let s=this.elements;return t.isVector3?(s[12]=t.x,s[13]=t.y,s[14]=t.z):(s[12]=t,s[13]=e,s[14]=n),this}invert(){let t=this.elements,e=t[0],n=t[1],s=t[2],r=t[3],a=t[4],o=t[5],l=t[6],c=t[7],h=t[8],u=t[9],d=t[10],f=t[11],x=t[12],_=t[13],p=t[14],g=t[15],S=e*o-n*a,b=e*l-s*a,y=e*c-r*a,w=n*l-s*o,v=n*c-r*o,m=s*c-r*l,T=h*_-u*x,I=h*p-d*x,R=h*g-f*x,U=u*p-d*_,H=u*g-f*_,L=d*g-f*p,k=S*L-b*H+y*U+w*R-v*I+m*T;if(k===0)return this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);let G=1/k;return t[0]=(o*L-l*H+c*U)*G,t[1]=(s*H-n*L-r*U)*G,t[2]=(_*m-p*v+g*w)*G,t[3]=(d*v-u*m-f*w)*G,t[4]=(l*R-a*L-c*I)*G,t[5]=(e*L-s*R+r*I)*G,t[6]=(p*y-x*m-g*b)*G,t[7]=(h*m-d*y+f*b)*G,t[8]=(a*H-o*R+c*T)*G,t[9]=(n*R-e*H-r*T)*G,t[10]=(x*v-_*y+g*S)*G,t[11]=(u*y-h*v-f*S)*G,t[12]=(o*I-a*U-l*T)*G,t[13]=(e*U-n*I+s*T)*G,t[14]=(_*b-x*w-p*S)*G,t[15]=(h*w-u*b+d*S)*G,this}scale(t){let e=this.elements,n=t.x,s=t.y,r=t.z;return e[0]*=n,e[4]*=s,e[8]*=r,e[1]*=n,e[5]*=s,e[9]*=r,e[2]*=n,e[6]*=s,e[10]*=r,e[3]*=n,e[7]*=s,e[11]*=r,this}getMaxScaleOnAxis(){let t=this.elements,e=t[0]*t[0]+t[1]*t[1]+t[2]*t[2],n=t[4]*t[4]+t[5]*t[5]+t[6]*t[6],s=t[8]*t[8]+t[9]*t[9]+t[10]*t[10];return Math.sqrt(Math.max(e,n,s))}makeTranslation(t,e,n){return t.isVector3?this.set(1,0,0,t.x,0,1,0,t.y,0,0,1,t.z,0,0,0,1):this.set(1,0,0,t,0,1,0,e,0,0,1,n,0,0,0,1),this}makeRotationX(t){let e=Math.cos(t),n=Math.sin(t);return this.set(1,0,0,0,0,e,-n,0,0,n,e,0,0,0,0,1),this}makeRotationY(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,0,n,0,0,1,0,0,-n,0,e,0,0,0,0,1),this}makeRotationZ(t){let e=Math.cos(t),n=Math.sin(t);return this.set(e,-n,0,0,n,e,0,0,0,0,1,0,0,0,0,1),this}makeRotationAxis(t,e){let n=Math.cos(e),s=Math.sin(e),r=1-n,a=t.x,o=t.y,l=t.z,c=r*a,h=r*o;return this.set(c*a+n,c*o-s*l,c*l+s*o,0,c*o+s*l,h*o+n,h*l-s*a,0,c*l-s*o,h*l+s*a,r*l*l+n,0,0,0,0,1),this}makeScale(t,e,n){return this.set(t,0,0,0,0,e,0,0,0,0,n,0,0,0,0,1),this}makeShear(t,e,n,s,r,a){return this.set(1,n,r,0,t,1,a,0,e,s,1,0,0,0,0,1),this}compose(t,e,n){let s=this.elements,r=e._x,a=e._y,o=e._z,l=e._w,c=r+r,h=a+a,u=o+o,d=r*c,f=r*h,x=r*u,_=a*h,p=a*u,g=o*u,S=l*c,b=l*h,y=l*u,w=n.x,v=n.y,m=n.z;return s[0]=(1-(_+g))*w,s[1]=(f+y)*w,s[2]=(x-b)*w,s[3]=0,s[4]=(f-y)*v,s[5]=(1-(d+g))*v,s[6]=(p+S)*v,s[7]=0,s[8]=(x+b)*m,s[9]=(p-S)*m,s[10]=(1-(d+_))*m,s[11]=0,s[12]=t.x,s[13]=t.y,s[14]=t.z,s[15]=1,this}decompose(t,e,n){let s=this.elements;t.x=s[12],t.y=s[13],t.z=s[14];let r=this.determinantAffine();if(r===0)return n.set(1,1,1),e.identity(),this;let a=as.set(s[0],s[1],s[2]).length(),o=as.set(s[4],s[5],s[6]).length(),l=as.set(s[8],s[9],s[10]).length();r<0&&(a=-a),In.copy(this);let c=1/a,h=1/o,u=1/l;return In.elements[0]*=c,In.elements[1]*=c,In.elements[2]*=c,In.elements[4]*=h,In.elements[5]*=h,In.elements[6]*=h,In.elements[8]*=u,In.elements[9]*=u,In.elements[10]*=u,e.setFromRotationMatrix(In),n.x=a,n.y=o,n.z=l,this}makePerspective(t,e,n,s,r,a,o=En,l=!1){let c=this.elements,h=2*r/(e-t),u=2*r/(n-s),d=(e+t)/(e-t),f=(n+s)/(n-s),x,_;if(l)x=r/(a-r),_=a*r/(a-r);else if(o===En)x=-(a+r)/(a-r),_=-2*a*r/(a-r);else if(o===Ts)x=-a/(a-r),_=-a*r/(a-r);else throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: "+o);return c[0]=h,c[4]=0,c[8]=d,c[12]=0,c[1]=0,c[5]=u,c[9]=f,c[13]=0,c[2]=0,c[6]=0,c[10]=x,c[14]=_,c[3]=0,c[7]=0,c[11]=-1,c[15]=0,this}makeOrthographic(t,e,n,s,r,a,o=En,l=!1){let c=this.elements,h=2/(e-t),u=2/(n-s),d=-(e+t)/(e-t),f=-(n+s)/(n-s),x,_;if(l)x=1/(a-r),_=a/(a-r);else if(o===En)x=-2/(a-r),_=-(a+r)/(a-r);else if(o===Ts)x=-1/(a-r),_=-r/(a-r);else throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: "+o);return c[0]=h,c[4]=0,c[8]=0,c[12]=d,c[1]=0,c[5]=u,c[9]=0,c[13]=f,c[2]=0,c[6]=0,c[10]=x,c[14]=_,c[3]=0,c[7]=0,c[11]=0,c[15]=1,this}equals(t){let e=this.elements,n=t.elements;for(let s=0;s<16;s++)if(e[s]!==n[s])return!1;return!0}fromArray(t,e=0){for(let n=0;n<16;n++)this.elements[n]=t[n+e];return this}toArray(t=[],e=0){let n=this.elements;return t[e]=n[0],t[e+1]=n[1],t[e+2]=n[2],t[e+3]=n[3],t[e+4]=n[4],t[e+5]=n[5],t[e+6]=n[6],t[e+7]=n[7],t[e+8]=n[8],t[e+9]=n[9],t[e+10]=n[10],t[e+11]=n[11],t[e+12]=n[12],t[e+13]=n[13],t[e+14]=n[14],t[e+15]=n[15],t}};Co.prototype.isMatrix4=!0;var pe=Co,as=new B,In=new pe,Xf=new B(0,0,0),qf=new B(1,1,1),_i=new B,ma=new B,pn=new B,su=new pe,ru=new qn,ai=class i{constructor(t=0,e=0,n=0,s=i.DEFAULT_ORDER){this.isEuler=!0,this._x=t,this._y=e,this._z=n,this._order=s}get x(){return this._x}set x(t){this._x=t,this._onChangeCallback()}get y(){return this._y}set y(t){this._y=t,this._onChangeCallback()}get z(){return this._z}set z(t){this._z=t,this._onChangeCallback()}get order(){return this._order}set order(t){this._order=t,this._onChangeCallback()}set(t,e,n,s=this._order){return this._x=t,this._y=e,this._z=n,this._order=s,this._onChangeCallback(),this}clone(){return new this.constructor(this._x,this._y,this._z,this._order)}copy(t){return this._x=t._x,this._y=t._y,this._z=t._z,this._order=t._order,this._onChangeCallback(),this}setFromRotationMatrix(t,e=this._order,n=!0){let s=t.elements,r=s[0],a=s[4],o=s[8],l=s[1],c=s[5],h=s[9],u=s[2],d=s[6],f=s[10];switch(e){case"XYZ":this._y=Math.asin(se(o,-1,1)),Math.abs(o)<.9999999?(this._x=Math.atan2(-h,f),this._z=Math.atan2(-a,r)):(this._x=Math.atan2(d,c),this._z=0);break;case"YXZ":this._x=Math.asin(-se(h,-1,1)),Math.abs(h)<.9999999?(this._y=Math.atan2(o,f),this._z=Math.atan2(l,c)):(this._y=Math.atan2(-u,r),this._z=0);break;case"ZXY":this._x=Math.asin(se(d,-1,1)),Math.abs(d)<.9999999?(this._y=Math.atan2(-u,f),this._z=Math.atan2(-a,c)):(this._y=0,this._z=Math.atan2(l,r));break;case"ZYX":this._y=Math.asin(-se(u,-1,1)),Math.abs(u)<.9999999?(this._x=Math.atan2(d,f),this._z=Math.atan2(l,r)):(this._x=0,this._z=Math.atan2(-a,c));break;case"YZX":this._z=Math.asin(se(l,-1,1)),Math.abs(l)<.9999999?(this._x=Math.atan2(-h,c),this._y=Math.atan2(-u,r)):(this._x=0,this._y=Math.atan2(o,f));break;case"XZY":this._z=Math.asin(-se(a,-1,1)),Math.abs(a)<.9999999?(this._x=Math.atan2(d,c),this._y=Math.atan2(o,r)):(this._x=Math.atan2(-h,f),this._y=0);break;default:$t("Euler: .setFromRotationMatrix() encountered an unknown order: "+e)}return this._order=e,n===!0&&this._onChangeCallback(),this}setFromQuaternion(t,e,n){return su.makeRotationFromQuaternion(t),this.setFromRotationMatrix(su,e,n)}setFromVector3(t,e=this._order){return this.set(t.x,t.y,t.z,e)}reorder(t){return ru.setFromEuler(this),this.setFromQuaternion(ru,t)}equals(t){return t._x===this._x&&t._y===this._y&&t._z===this._z&&t._order===this._order}fromArray(t){return this._x=t[0],this._y=t[1],this._z=t[2],t[3]!==void 0&&(this._order=t[3]),this._onChangeCallback(),this}toArray(t=[],e=0){return t[e]=this._x,t[e+1]=this._y,t[e+2]=this._z,t[e+3]=this._order,t}_onChange(t){return this._onChangeCallback=t,this}_onChangeCallback(){}*[Symbol.iterator](){yield this._x,yield this._y,yield this._z,yield this._order}};ai.DEFAULT_ORDER="XYZ";var Rs=class{constructor(){this.mask=1}set(t){this.mask=(1<<t|0)>>>0}enable(t){this.mask|=1<<t|0}enableAll(){this.mask=-1}toggle(t){this.mask^=1<<t|0}disable(t){this.mask&=~(1<<t|0)}disableAll(){this.mask=0}test(t){return(this.mask&t.mask)!==0}isEnabled(t){return(this.mask&(1<<t|0))!==0}},Yf=0,au=new B,os=new qn,ti=new pe,ga=new B,er=new B,$f=new B,Zf=new qn,ou=new B(1,0,0),lu=new B(0,1,0),cu=new B(0,0,1),hu={type:"added"},Jf={type:"removed"},ls={type:"childadded",child:null},Kl={type:"childremoved",child:null},Ql=!0,jl=!0,$e=class i extends Xn{constructor(){super(),this.isObject3D=!0,Object.defineProperty(this,"id",{value:Yf++}),this.uuid=Li(),this.name="",this.type="Object3D",this.parent=null,this.children=[],this.up=i.DEFAULT_UP.clone();let t=new B,e=new ai,n=new qn,s=new B(1,1,1);function r(){n.setFromEuler(e,!1)}function a(){e.setFromQuaternion(n,void 0,!1)}e._onChange(r),n._onChange(a),Object.defineProperties(this,{position:{configurable:!0,enumerable:!0,value:t},rotation:{configurable:!0,enumerable:!0,value:e},quaternion:{configurable:!0,enumerable:!0,value:n},scale:{configurable:!0,enumerable:!0,value:s},modelViewMatrix:{value:new pe},normalMatrix:{value:new Qt}}),this.matrix=new pe,this.matrixWorld=new pe,this.matrixAutoUpdate=Ql,this.matrixWorldAutoUpdate=jl,this.matrixWorldNeedsUpdate=!1,this.layers=new Rs,this.visible=!0,this.castShadow=!1,this.receiveShadow=!1,this.frustumCulled=!0,this.renderOrder=0,this.animations=[],this.customDepthMaterial=void 0,this.customDistanceMaterial=void 0,this.static=!1,this.userData={},this.pivot=null}onBeforeShadow(){}onAfterShadow(){}onBeforeRender(){}onAfterRender(){}applyMatrix4(t){this.matrixAutoUpdate&&this.updateMatrix(),this.matrix.premultiply(t),this.matrix.decompose(this.position,this.quaternion,this.scale),this.pivot!==null&&this.position.copy(this.pivot).applyMatrix4(this.matrix).sub(this.pivot)}applyQuaternion(t){return this.quaternion.premultiply(t),this}setRotationFromAxisAngle(t,e){this.quaternion.setFromAxisAngle(t,e)}setRotationFromEuler(t){this.quaternion.setFromEuler(t,!0)}setRotationFromMatrix(t){this.quaternion.setFromRotationMatrix(t)}setRotationFromQuaternion(t){this.quaternion.copy(t)}rotateOnAxis(t,e){return os.setFromAxisAngle(t,e),this.quaternion.multiply(os),this}rotateOnWorldAxis(t,e){return os.setFromAxisAngle(t,e),this.quaternion.premultiply(os),this}rotateX(t){return this.rotateOnAxis(ou,t)}rotateY(t){return this.rotateOnAxis(lu,t)}rotateZ(t){return this.rotateOnAxis(cu,t)}translateOnAxis(t,e){return au.copy(t).applyQuaternion(this.quaternion),this.position.add(au.multiplyScalar(e)),this}translateX(t){return this.translateOnAxis(ou,t)}translateY(t){return this.translateOnAxis(lu,t)}translateZ(t){return this.translateOnAxis(cu,t)}localToWorld(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(this.matrixWorld)}worldToLocal(t){return this.updateWorldMatrix(!0,!1),t.applyMatrix4(ti.copy(this.matrixWorld).invert())}lookAt(t,e,n){t.isVector3?ga.copy(t):ga.set(t,e,n);let s=this.parent;this.updateWorldMatrix(!0,!1),er.setFromMatrixPosition(this.matrixWorld),this.isCamera||this.isLight?ti.lookAt(er,ga,this.up):ti.lookAt(ga,er,this.up),this.quaternion.setFromRotationMatrix(ti),s&&(ti.extractRotation(s.matrixWorld),os.setFromRotationMatrix(ti),this.quaternion.premultiply(os.invert()))}add(t){if(arguments.length>1){for(let e=0;e<arguments.length;e++)this.add(arguments[e]);return this}return t===this?(Wt("Object3D.add: object can't be added as a child of itself.",t),this):(t&&t.isObject3D?(t.removeFromParent(),t.parent=this,this.children.push(t),t.dispatchEvent(hu),ls.child=t,this.dispatchEvent(ls),ls.child=null):Wt("Object3D.add: object not an instance of THREE.Object3D.",t),this)}remove(t){if(arguments.length>1){for(let n=0;n<arguments.length;n++)this.remove(arguments[n]);return this}let e=this.children.indexOf(t);return e!==-1&&(t.parent=null,this.children.splice(e,1),t.dispatchEvent(Jf),Kl.child=t,this.dispatchEvent(Kl),Kl.child=null),this}removeFromParent(){let t=this.parent;return t!==null&&t.remove(this),this}clear(){return this.remove(...this.children)}attach(t){return this.updateWorldMatrix(!0,!1),ti.copy(this.matrixWorld).invert(),t.parent!==null&&(t.parent.updateWorldMatrix(!0,!1),ti.multiply(t.parent.matrixWorld)),t.applyMatrix4(ti),t.removeFromParent(),t.parent=this,this.children.push(t),t.updateWorldMatrix(!1,!0),t.dispatchEvent(hu),ls.child=t,this.dispatchEvent(ls),ls.child=null,this}getObjectById(t){return this.getObjectByProperty("id",t)}getObjectByName(t){return this.getObjectByProperty("name",t)}getObjectByProperty(t,e){if(this[t]===e)return this;for(let n=0,s=this.children.length;n<s;n++){let a=this.children[n].getObjectByProperty(t,e);if(a!==void 0)return a}}getObjectsByProperty(t,e,n=[]){this[t]===e&&n.push(this);let s=this.children;for(let r=0,a=s.length;r<a;r++)s[r].getObjectsByProperty(t,e,n);return n}getWorldPosition(t){return this.updateWorldMatrix(!0,!1),t.setFromMatrixPosition(this.matrixWorld)}getWorldQuaternion(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(er,t,$f),t}getWorldScale(t){return this.updateWorldMatrix(!0,!1),this.matrixWorld.decompose(er,Zf,t),t}getWorldDirection(t){this.updateWorldMatrix(!0,!1);let e=this.matrixWorld.elements;return t.set(e[8],e[9],e[10]).normalize()}raycast(){}intersectsFrustum(){return!0}traverse(t){t(this);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverse(t)}traverseVisible(t){if(this.visible===!1)return;t(this);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].traverseVisible(t)}traverseAncestors(t){let e=this.parent;e!==null&&(t(e),e.traverseAncestors(t))}updateMatrix(){this.matrix.compose(this.position,this.quaternion,this.scale);let t=this.pivot;if(t!==null){let e=t.x,n=t.y,s=t.z,r=this.matrix.elements;r[12]+=e-r[0]*e-r[4]*n-r[8]*s,r[13]+=n-r[1]*e-r[5]*n-r[9]*s,r[14]+=s-r[2]*e-r[6]*n-r[10]*s}this.matrixWorldNeedsUpdate=!0}updateMatrixWorld(t){this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||t)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,t=!0);let e=this.children;for(let n=0,s=e.length;n<s;n++)e[n].updateMatrixWorld(t)}updateWorldMatrix(t,e,n=!1){let s=this.parent;if(t===!0&&s!==null&&s.updateWorldMatrix(!0,!1)===!0&&(n=!0),this.matrixAutoUpdate&&this.updateMatrix(),(this.matrixWorldNeedsUpdate||n)&&(this.matrixWorldAutoUpdate===!0&&(this.parent===null?this.matrixWorld.copy(this.matrix):this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix)),this.matrixWorldNeedsUpdate=!1,n=!0),e===!0){let r=this.children;for(let a=0,o=r.length;a<o;a++)r[a].updateWorldMatrix(!1,!0,n)}return n}toJSON(t){let e=t===void 0||typeof t=="string",n={};e&&(t={geometries:{},materials:{},textures:{},images:{},shapes:{},skeletons:{},animations:{},nodes:{}},n.metadata={version:4.7,type:"Object",generator:"Object3D.toJSON"});let s={};s.uuid=this.uuid,s.type=this.type,s.name=this.name,s.castShadow=this.castShadow,s.receiveShadow=this.receiveShadow,s.visible=this.visible,s.frustumCulled=this.frustumCulled,s.renderOrder=this.renderOrder,s.static=this.static,s.matrixAutoUpdate=this.matrixAutoUpdate,s.matrixWorldAutoUpdate=this.matrixWorldAutoUpdate,Object.keys(this.userData).length>0&&(s.userData=this.userData),s.layers=this.layers.mask,s.matrix=this.matrix.toArray(),s.up=this.up.toArray(),this.pivot!==null&&(s.pivot=this.pivot.toArray()),this.morphTargetDictionary!==void 0&&(s.morphTargetDictionary=Object.assign({},this.morphTargetDictionary)),this.morphTargetInfluences!==void 0&&(s.morphTargetInfluences=this.morphTargetInfluences.slice()),this.isMesh&&(s.count=this.count),this.isInstancedMesh&&(s.type="InstancedMesh",s.instanceMatrix=this.instanceMatrix.toJSON(),this.instanceColor!==null&&(s.instanceColor=this.instanceColor.toJSON()),this.morphTexture!==null&&(s.morphTexture=this.morphTexture.toJSON(t))),this.isBatchedMesh&&(s.type="BatchedMesh",s.perObjectFrustumCulled=this.perObjectFrustumCulled,s.sortObjects=this.sortObjects,s.drawRanges=this._drawRanges,s.reservedRanges=this._reservedRanges,s.geometryInfo=this._geometryInfo.map(o=>({...o,boundingBox:o.boundingBox?o.boundingBox.toJSON():void 0,boundingSphere:o.boundingSphere?o.boundingSphere.toJSON():void 0})),s.instanceInfo=this._instanceInfo.map(o=>({...o})),s.availableInstanceIds=this._availableInstanceIds.slice(),s.availableGeometryIds=this._availableGeometryIds.slice(),s.nextIndexStart=this._nextIndexStart,s.nextVertexStart=this._nextVertexStart,s.geometryCount=this._geometryCount,s.maxInstanceCount=this._maxInstanceCount,s.maxVertexCount=this._maxVertexCount,s.maxIndexCount=this._maxIndexCount,s.geometryInitialized=this._geometryInitialized,s.matricesTexture=this._matricesTexture.toJSON(t),s.indirectTexture=this._indirectTexture.toJSON(t),this._colorsTexture!==null&&(s.colorsTexture=this._colorsTexture.toJSON(t)),this.boundingSphere!==null&&(s.boundingSphere=this.boundingSphere.toJSON()),this.boundingBox!==null&&(s.boundingBox=this.boundingBox.toJSON()));function r(o,l){return o[l.uuid]===void 0&&(o[l.uuid]=l.toJSON(t)),l.uuid}if(this.isScene)this.background&&(this.background.isColor?s.background=this.background.toJSON():this.background.isTexture&&(s.background=this.background.toJSON(t).uuid)),this.environment&&this.environment.isTexture&&this.environment.isRenderTargetTexture!==!0&&(s.environment=this.environment.toJSON(t).uuid);else if(this.isMesh||this.isLine||this.isPoints){s.geometry=r(t.geometries,this.geometry);let o=this.geometry.parameters;if(o!==void 0&&o.shapes!==void 0){let l=o.shapes;if(Array.isArray(l))for(let c=0,h=l.length;c<h;c++){let u=l[c];r(t.shapes,u)}else r(t.shapes,l)}}if(this.isSkinnedMesh&&(s.bindMode=this.bindMode,s.bindMatrix=this.bindMatrix.toArray(),this.skeleton!==void 0&&(r(t.skeletons,this.skeleton),s.skeleton=this.skeleton.uuid)),this.material!==void 0)if(Array.isArray(this.material)){let o=[];for(let l=0,c=this.material.length;l<c;l++)o.push(r(t.materials,this.material[l]));s.material=o}else s.material=r(t.materials,this.material);if(this.children.length>0){s.children=[];for(let o=0;o<this.children.length;o++)s.children.push(this.children[o].toJSON(t).object)}if(this.animations.length>0){s.animations=[];for(let o=0;o<this.animations.length;o++){let l=this.animations[o];s.animations.push(r(t.animations,l))}}if(e){let o=a(t.geometries),l=a(t.materials),c=a(t.textures),h=a(t.images),u=a(t.shapes),d=a(t.skeletons),f=a(t.animations),x=a(t.nodes);o.length>0&&(n.geometries=o),l.length>0&&(n.materials=l),c.length>0&&(n.textures=c),h.length>0&&(n.images=h),u.length>0&&(n.shapes=u),d.length>0&&(n.skeletons=d),f.length>0&&(n.animations=f),x.length>0&&(n.nodes=x)}return n.object=s,n;function a(o){let l=[];for(let c in o){let h=o[c];delete h.metadata,l.push(h)}return l}}clone(t){return new this.constructor().copy(this,t)}copy(t,e=!0){if(this.name=t.name,this.up.copy(t.up),this.position.copy(t.position),this.rotation.order=t.rotation.order,this.quaternion.copy(t.quaternion),this.scale.copy(t.scale),this.pivot=t.pivot!==null?t.pivot.clone():null,this.matrix.copy(t.matrix),this.matrixWorld.copy(t.matrixWorld),this.matrixAutoUpdate=t.matrixAutoUpdate,this.matrixWorldAutoUpdate=t.matrixWorldAutoUpdate,this.matrixWorldNeedsUpdate=t.matrixWorldNeedsUpdate,this.layers.mask=t.layers.mask,this.visible=t.visible,this.castShadow=t.castShadow,this.receiveShadow=t.receiveShadow,this.frustumCulled=t.frustumCulled,this.renderOrder=t.renderOrder,this.static=t.static,this.animations=t.animations.slice(),this.userData=JSON.parse(JSON.stringify(t.userData)),e===!0)for(let n=0;n<t.children.length;n++){let s=t.children[n];this.add(s.clone())}return this}dispose(){this.dispatchEvent({type:"dispose"})}static get DEFAULT_MATRIX_AUTO_UPDATE(){return Tn('Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.'),Ql}static set DEFAULT_MATRIX_AUTO_UPDATE(t){Tn('Object3D: "DEFAULT_MATRIX_AUTO_UPDATE" has been deprecated. Set "matrixAutoUpdate" per object instead.'),Ql=t}static get DEFAULT_MATRIX_WORLD_AUTO_UPDATE(){return Tn('Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.'),jl}static set DEFAULT_MATRIX_WORLD_AUTO_UPDATE(t){Tn('Object3D: "DEFAULT_MATRIX_WORLD_AUTO_UPDATE" has been deprecated. Set "matrixWorldAutoUpdate" per object instead.'),jl=t}};$e.DEFAULT_UP=new B(0,1,0);var Le=class extends $e{constructor(){super(),this.isGroup=!0,this.type="Group"}},Kf={type:"move"},Cs=class{constructor(){this._targetRay=null,this._grip=null,this._hand=null}getHandSpace(){return this._hand===null&&(this._hand=new Le,this._hand.matrixAutoUpdate=!1,this._hand.visible=!1,this._hand.joints={},this._hand.inputState={pinching:!1}),this._hand}getTargetRaySpace(){return this._targetRay===null&&(this._targetRay=new Le,this._targetRay.matrixAutoUpdate=!1,this._targetRay.visible=!1,this._targetRay.hasLinearVelocity=!1,this._targetRay.linearVelocity=new B,this._targetRay.hasAngularVelocity=!1,this._targetRay.angularVelocity=new B),this._targetRay}getGripSpace(){return this._grip===null&&(this._grip=new Le,this._grip.matrixAutoUpdate=!1,this._grip.visible=!1,this._grip.hasLinearVelocity=!1,this._grip.linearVelocity=new B,this._grip.hasAngularVelocity=!1,this._grip.angularVelocity=new B,this._grip.eventsEnabled=!1),this._grip}dispatchEvent(t){return this._targetRay!==null&&this._targetRay.dispatchEvent(t),this._grip!==null&&this._grip.dispatchEvent(t),this._hand!==null&&this._hand.dispatchEvent(t),this}connect(t){if(t&&t.hand){let e=this._hand;if(e)for(let n of t.hand.values())this._getHandJoint(e,n)}return this.dispatchEvent({type:"connected",data:t}),this}disconnect(t){return this.dispatchEvent({type:"disconnected",data:t}),this._targetRay!==null&&(this._targetRay.visible=!1),this._grip!==null&&(this._grip.visible=!1),this._hand!==null&&(this._hand.visible=!1),this}update(t,e,n){let s=null,r=null,a=null,o=this._targetRay,l=this._grip,c=this._hand;if(t&&e.session.visibilityState!=="visible-blurred"){if(c&&t.hand){a=!0;for(let _ of t.hand.values()){let p=e.getJointPose(_,n),g=this._getHandJoint(c,_);p!==null&&(g.matrix.fromArray(p.transform.matrix),g.matrix.decompose(g.position,g.quaternion,g.scale),g.matrixWorldNeedsUpdate=!0,g.jointRadius=p.radius),g.visible=p!==null}let h=c.joints["index-finger-tip"],u=c.joints["thumb-tip"],d=h.position.distanceTo(u.position),f=.02,x=.005;c.inputState.pinching&&d>f+x?(c.inputState.pinching=!1,this.dispatchEvent({type:"pinchend",handedness:t.handedness,target:this})):!c.inputState.pinching&&d<=f-x&&(c.inputState.pinching=!0,this.dispatchEvent({type:"pinchstart",handedness:t.handedness,target:this}))}else l!==null&&t.gripSpace&&(r=e.getPose(t.gripSpace,n),r!==null&&(l.matrix.fromArray(r.transform.matrix),l.matrix.decompose(l.position,l.quaternion,l.scale),l.matrixWorldNeedsUpdate=!0,r.linearVelocity?(l.hasLinearVelocity=!0,l.linearVelocity.copy(r.linearVelocity)):l.hasLinearVelocity=!1,r.angularVelocity?(l.hasAngularVelocity=!0,l.angularVelocity.copy(r.angularVelocity)):l.hasAngularVelocity=!1,l.eventsEnabled&&l.dispatchEvent({type:"gripUpdated",data:t,target:this})));o!==null&&(s=e.getPose(t.targetRaySpace,n),s===null&&r!==null&&(s=r),s!==null&&(o.matrix.fromArray(s.transform.matrix),o.matrix.decompose(o.position,o.quaternion,o.scale),o.matrixWorldNeedsUpdate=!0,s.linearVelocity?(o.hasLinearVelocity=!0,o.linearVelocity.copy(s.linearVelocity)):o.hasLinearVelocity=!1,s.angularVelocity?(o.hasAngularVelocity=!0,o.angularVelocity.copy(s.angularVelocity)):o.hasAngularVelocity=!1,this.dispatchEvent(Kf)))}return o!==null&&(o.visible=s!==null),l!==null&&(l.visible=r!==null),c!==null&&(c.visible=a!==null),this}_getHandJoint(t,e){if(t.joints[e.jointName]===void 0){let n=new Le;n.matrixAutoUpdate=!1,n.visible=!1,t.joints[e.jointName]=n,t.add(n)}return t.joints[e.jointName]}},Sd={aliceblue:15792383,antiquewhite:16444375,aqua:65535,aquamarine:8388564,azure:15794175,beige:16119260,bisque:16770244,black:0,blanchedalmond:16772045,blue:255,blueviolet:9055202,brown:10824234,burlywood:14596231,cadetblue:6266528,chartreuse:8388352,chocolate:13789470,coral:16744272,cornflowerblue:6591981,cornsilk:16775388,crimson:14423100,cyan:65535,darkblue:139,darkcyan:35723,darkgoldenrod:12092939,darkgray:11119017,darkgreen:25600,darkgrey:11119017,darkkhaki:12433259,darkmagenta:9109643,darkolivegreen:5597999,darkorange:16747520,darkorchid:10040012,darkred:9109504,darksalmon:15308410,darkseagreen:9419919,darkslateblue:4734347,darkslategray:3100495,darkslategrey:3100495,darkturquoise:52945,darkviolet:9699539,deeppink:16716947,deepskyblue:49151,dimgray:6908265,dimgrey:6908265,dodgerblue:2003199,firebrick:11674146,floralwhite:16775920,forestgreen:2263842,fuchsia:16711935,gainsboro:14474460,ghostwhite:16316671,gold:16766720,goldenrod:14329120,gray:8421504,green:32768,greenyellow:11403055,grey:8421504,honeydew:15794160,hotpink:16738740,indianred:13458524,indigo:4915330,ivory:16777200,khaki:15787660,lavender:15132410,lavenderblush:16773365,lawngreen:8190976,lemonchiffon:16775885,lightblue:11393254,lightcoral:15761536,lightcyan:14745599,lightgoldenrodyellow:16448210,lightgray:13882323,lightgreen:9498256,lightgrey:13882323,lightpink:16758465,lightsalmon:16752762,lightseagreen:2142890,lightskyblue:8900346,lightslategray:7833753,lightslategrey:7833753,lightsteelblue:11584734,lightyellow:16777184,lime:65280,limegreen:3329330,linen:16445670,magenta:16711935,maroon:8388608,mediumaquamarine:6737322,mediumblue:205,mediumorchid:12211667,mediumpurple:9662683,mediumseagreen:3978097,mediumslateblue:8087790,mediumspringgreen:64154,mediumturquoise:4772300,mediumvioletred:13047173,midnightblue:1644912,mintcream:16121850,mistyrose:16770273,moccasin:16770229,navajowhite:16768685,navy:128,oldlace:16643558,olive:8421376,olivedrab:7048739,orange:16753920,orangered:16729344,orchid:14315734,palegoldenrod:15657130,palegreen:10025880,paleturquoise:11529966,palevioletred:14381203,papayawhip:16773077,peachpuff:16767673,peru:13468991,pink:16761035,plum:14524637,powderblue:11591910,purple:8388736,rebeccapurple:6697881,red:16711680,rosybrown:12357519,royalblue:4286945,saddlebrown:9127187,salmon:16416882,sandybrown:16032864,seagreen:3050327,seashell:16774638,sienna:10506797,silver:12632256,skyblue:8900331,slateblue:6970061,slategray:7372944,slategrey:7372944,snow:16775930,springgreen:65407,steelblue:4620980,tan:13808780,teal:32896,thistle:14204888,tomato:16737095,turquoise:4251856,violet:15631086,wheat:16113331,white:16777215,whitesmoke:16119285,yellow:16776960,yellowgreen:10145074},Pn={h:0,s:0,l:0},zi={h:0,s:0,l:0};function tc(i,t,e){return e<0&&(e+=1),e>1&&(e-=1),e<1/6?i+(t-i)*6*e:e<1/2?t:e<2/3?i+(t-i)*6*(2/3-e):i}var qt=class{constructor(t,e,n){return this.isColor=!0,this.r=1,this.g=1,this.b=1,this.set(t,e,n)}set(t,e,n){if(e===void 0&&n===void 0){let s=t;s&&s.isColor?this.copy(s):typeof s=="number"?this.setHex(s):typeof s=="string"&&this.setStyle(s)}else this.setRGB(t,e,n);return this}setScalar(t){return this.r=t,this.g=t,this.b=t,this}setHex(t,e=Ie){return t=Math.floor(t),this.r=(t>>16&255)/255,this.g=(t>>8&255)/255,this.b=(t&255)/255,ce.colorSpaceToWorking(this,e),this}setRGB(t,e,n,s=ce.workingColorSpace){return this.r=t,this.g=e,this.b=n,ce.colorSpaceToWorking(this,s),this}setHSL(t,e,n,s=ce.workingColorSpace){if(t=Hf(t,1),e=se(e,0,1),n=se(n,0,1),e===0)this.r=this.g=this.b=n;else{let r=n<=.5?n*(1+e):n+e-n*e,a=2*n-r;this.r=tc(a,r,t+1/3),this.g=tc(a,r,t),this.b=tc(a,r,t-1/3)}return ce.colorSpaceToWorking(this,s),this}setStyle(t,e=Ie){function n(r){r!==void 0&&parseFloat(r)<1&&$t("Color: Alpha component of "+t+" will be ignored.")}let s;if(s=/^(\w+)\(([^\)]*)\)/.exec(t)){let r,a=s[1],o=s[2];switch(a){case"rgb":case"rgba":if(r=/^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(r[4]),this.setRGB(Math.min(255,parseInt(r[1],10))/255,Math.min(255,parseInt(r[2],10))/255,Math.min(255,parseInt(r[3],10))/255,e);if(r=/^\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(r[4]),this.setRGB(Math.min(100,parseFloat(r[1]))/100,Math.min(100,parseFloat(r[2]))/100,Math.min(100,parseFloat(r[3]))/100,e);break;case"hsl":case"hsla":if(r=/^\s*([+-]?(?:\d+(?:\.\d+)?|\.\d+))\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*,\s*(\d+(?:\.\d+)?|\.\d+)\%\s*(?:,\s*(\d+(?:\.\d+)?|\.\d+)\s*)?$/.exec(o))return n(r[4]),this.setHSL(parseFloat(r[1])/360,parseFloat(r[2])/100,parseFloat(r[3])/100,e);break;default:$t("Color: Unknown color model "+t)}}else if(s=/^\#([A-Fa-f\d]+)$/.exec(t)){let r=s[1],a=r.length;if(a===3)return this.setRGB(parseInt(r.charAt(0),16)/15,parseInt(r.charAt(1),16)/15,parseInt(r.charAt(2),16)/15,e);if(a===6)return this.setHex(parseInt(r,16),e);$t("Color: Invalid hex color "+t)}else if(t&&t.length>0)return this.setColorName(t,e);return this}setColorName(t,e=Ie){let n=Sd[t.toLowerCase()];return n!==void 0?this.setHex(n,e):$t("Color: Unknown color "+t),this}clone(){return new this.constructor(this.r,this.g,this.b)}copy(t){return this.r=t.r,this.g=t.g,this.b=t.b,this}copySRGBToLinear(t){return this.r=ri(t.r),this.g=ri(t.g),this.b=ri(t.b),this}copyLinearToSRGB(t){return this.r=bs(t.r),this.g=bs(t.g),this.b=bs(t.b),this}convertSRGBToLinear(){return this.copySRGBToLinear(this),this}convertLinearToSRGB(){return this.copyLinearToSRGB(this),this}getHex(t=Ie){return ce.workingToColorSpace(tn.copy(this),t),Math.round(se(tn.r*255,0,255))*65536+Math.round(se(tn.g*255,0,255))*256+Math.round(se(tn.b*255,0,255))}getHexString(t=Ie){return("000000"+this.getHex(t).toString(16)).slice(-6)}getHSL(t,e=ce.workingColorSpace){ce.workingToColorSpace(tn.copy(this),e);let n=tn.r,s=tn.g,r=tn.b,a=Math.max(n,s,r),o=Math.min(n,s,r),l,c,h=(o+a)/2;if(o===a)l=0,c=0;else{let u=a-o;switch(c=h<=.5?u/(a+o):u/(2-a-o),a){case n:l=(s-r)/u+(s<r?6:0);break;case s:l=(r-n)/u+2;break;case r:l=(n-s)/u+4;break}l/=6}return t.h=l,t.s=c,t.l=h,t}getRGB(t,e=ce.workingColorSpace){return ce.workingToColorSpace(tn.copy(this),e),t.r=tn.r,t.g=tn.g,t.b=tn.b,t}getStyle(t=Ie){ce.workingToColorSpace(tn.copy(this),t);let e=tn.r,n=tn.g,s=tn.b;return t!==Ie?`color(${t} ${e.toFixed(3)} ${n.toFixed(3)} ${s.toFixed(3)})`:`rgb(${Math.round(e*255)},${Math.round(n*255)},${Math.round(s*255)})`}offsetHSL(t,e,n){return this.getHSL(Pn),this.setHSL(Pn.h+t,Pn.s+e,Pn.l+n)}add(t){return this.r+=t.r,this.g+=t.g,this.b+=t.b,this}addColors(t,e){return this.r=t.r+e.r,this.g=t.g+e.g,this.b=t.b+e.b,this}addScalar(t){return this.r+=t,this.g+=t,this.b+=t,this}sub(t){return this.r=Math.max(0,this.r-t.r),this.g=Math.max(0,this.g-t.g),this.b=Math.max(0,this.b-t.b),this}multiply(t){return this.r*=t.r,this.g*=t.g,this.b*=t.b,this}multiplyScalar(t){return this.r*=t,this.g*=t,this.b*=t,this}lerp(t,e){return this.r+=(t.r-this.r)*e,this.g+=(t.g-this.g)*e,this.b+=(t.b-this.b)*e,this}lerpColors(t,e,n){return this.r=t.r+(e.r-t.r)*n,this.g=t.g+(e.g-t.g)*n,this.b=t.b+(e.b-t.b)*n,this}lerpHSL(t,e){this.getHSL(Pn),t.getHSL(zi),Pn.s===0&&(Pn.h=zi.h),zi.s===0&&(zi.h=Pn.h);let n=ql(Pn.h,zi.h,e),s=ql(Pn.s,zi.s,e),r=ql(Pn.l,zi.l,e);return this.setHSL(n,s,r),this}setFromVector3(t){return this.r=t.x,this.g=t.y,this.b=t.z,this}applyMatrix3(t){let e=this.r,n=this.g,s=this.b,r=t.elements;return this.r=r[0]*e+r[3]*n+r[6]*s,this.g=r[1]*e+r[4]*n+r[7]*s,this.b=r[2]*e+r[5]*n+r[8]*s,this}equals(t){return t.r===this.r&&t.g===this.g&&t.b===this.b}fromArray(t,e=0){return this.r=t[e],this.g=t[e+1],this.b=t[e+2],this}toArray(t=[],e=0){return t[e]=this.r,t[e+1]=this.g,t[e+2]=this.b,t}fromBufferAttribute(t,e){return this.r=t.getX(e),this.g=t.getY(e),this.b=t.getZ(e),this}toJSON(){return this.getHex()}*[Symbol.iterator](){yield this.r,yield this.g,yield this.b}},tn=new qt;qt.NAMES=Sd;var yr=class i{constructor(t,e=1,n=1e3){this.isFog=!0,this.name="",this.color=new qt(t),this.near=e,this.far=n}clone(){return new i(this.color,this.near,this.far)}toJSON(){return{type:"Fog",name:this.name,color:this.color.getHex(),near:this.near,far:this.far}}},vr=class extends $e{constructor(){super(),this.isScene=!0,this.type="Scene",this.background=null,this.environment=null,this.fog=null,this.backgroundBlurriness=0,this.backgroundIntensity=1,this.backgroundRotation=new ai,this.environmentIntensity=1,this.environmentRotation=new ai,this.overrideMaterial=null,typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}copy(t,e){return super.copy(t,e),this.background=t.background!==null?t.background.clone():null,this.environment=t.environment!==null?t.environment.clone():null,this.fog=t.fog!==null?t.fog.clone():null,this.backgroundBlurriness=t.backgroundBlurriness,this.backgroundIntensity=t.backgroundIntensity,this.backgroundRotation.copy(t.backgroundRotation),this.environmentIntensity=t.environmentIntensity,this.environmentRotation.copy(t.environmentRotation),this.overrideMaterial=t.overrideMaterial!==null?t.overrideMaterial.clone():null,this.matrixAutoUpdate=t.matrixAutoUpdate,this}toJSON(t){let e=super.toJSON(t);return this.fog!==null&&(e.object.fog=this.fog.toJSON()),e.object.backgroundBlurriness=this.backgroundBlurriness,e.object.backgroundIntensity=this.backgroundIntensity,e.object.backgroundRotation=this.backgroundRotation.toArray(),e.object.environmentIntensity=this.environmentIntensity,e.object.environmentRotation=this.environmentRotation.toArray(),e}},Ln=new B,ei=new B,ec=new B,ni=new B,cs=new B,hs=new B,uu=new B,nc=new B,ic=new B,sc=new B,rc=new Ae,ac=new Ae,oc=new Ae,Is=class i{constructor(t=new B,e=new B,n=new B){this.a=t,this.b=e,this.c=n}static getNormal(t,e,n,s){s.subVectors(n,e),Ln.subVectors(t,e),s.cross(Ln);let r=s.lengthSq();return r>0?s.multiplyScalar(1/Math.sqrt(r)):s.set(0,0,0)}static getBarycoord(t,e,n,s,r){Ln.subVectors(s,e),ei.subVectors(n,e),ec.subVectors(t,e);let a=Ln.dot(Ln),o=Ln.dot(ei),l=Ln.dot(ec),c=ei.dot(ei),h=ei.dot(ec),u=a*c-o*o;if(u===0)return r.set(0,0,0),null;let d=1/u,f=(c*l-o*h)*d,x=(a*h-o*l)*d;return r.set(1-f-x,x,f)}static containsPoint(t,e,n,s){return this.getBarycoord(t,e,n,s,ni)===null?!1:ni.x>=0&&ni.y>=0&&ni.x+ni.y<=1}static getInterpolation(t,e,n,s,r,a,o,l){return this.getBarycoord(t,e,n,s,ni)===null?(l.x=0,l.y=0,"z"in l&&(l.z=0),"w"in l&&(l.w=0),null):(l.setScalar(0),l.addScaledVector(r,ni.x),l.addScaledVector(a,ni.y),l.addScaledVector(o,ni.z),l)}static getInterpolatedAttribute(t,e,n,s,r,a){return rc.setScalar(0),ac.setScalar(0),oc.setScalar(0),rc.fromBufferAttribute(t,e),ac.fromBufferAttribute(t,n),oc.fromBufferAttribute(t,s),a.setScalar(0),a.addScaledVector(rc,r.x),a.addScaledVector(ac,r.y),a.addScaledVector(oc,r.z),a}static isFrontFacing(t,e,n,s){return Ln.subVectors(n,e),ei.subVectors(t,e),Ln.cross(ei).dot(s)<0}set(t,e,n){return this.a.copy(t),this.b.copy(e),this.c.copy(n),this}setFromPointsAndIndices(t,e,n,s){return this.a.copy(t[e]),this.b.copy(t[n]),this.c.copy(t[s]),this}setFromAttributeAndIndices(t,e,n,s){return this.a.fromBufferAttribute(t,e),this.b.fromBufferAttribute(t,n),this.c.fromBufferAttribute(t,s),this}clone(){return new this.constructor().copy(this)}copy(t){return this.a.copy(t.a),this.b.copy(t.b),this.c.copy(t.c),this}getArea(){return Ln.subVectors(this.c,this.b),ei.subVectors(this.a,this.b),Ln.cross(ei).length()*.5}getMidpoint(t){return t.addVectors(this.a,this.b).add(this.c).multiplyScalar(1/3)}getNormal(t){return i.getNormal(this.a,this.b,this.c,t)}getPlane(t){return t.setFromCoplanarPoints(this.a,this.b,this.c)}getBarycoord(t,e){return i.getBarycoord(t,this.a,this.b,this.c,e)}getInterpolation(t,e,n,s,r){return i.getInterpolation(t,this.a,this.b,this.c,e,n,s,r)}containsPoint(t){return i.containsPoint(t,this.a,this.b,this.c)}isFrontFacing(t){return i.isFrontFacing(this.a,this.b,this.c,t)}intersectsBox(t){return t.intersectsTriangle(this)}closestPointToPoint(t,e){let n=this.a,s=this.b,r=this.c,a,o;cs.subVectors(s,n),hs.subVectors(r,n),nc.subVectors(t,n);let l=cs.dot(nc),c=hs.dot(nc);if(l<=0&&c<=0)return e.copy(n);ic.subVectors(t,s);let h=cs.dot(ic),u=hs.dot(ic);if(h>=0&&u<=h)return e.copy(s);let d=l*u-h*c;if(d<=0&&l>=0&&h<=0&&l-h>0)return a=l/(l-h),e.copy(n).addScaledVector(cs,a);sc.subVectors(t,r);let f=cs.dot(sc),x=hs.dot(sc);if(x>=0&&f<=x)return e.copy(r);let _=f*c-l*x;if(_<=0&&c>=0&&x<=0)return o=c/(c-x),e.copy(n).addScaledVector(hs,o);let p=h*x-f*u;if(p<=0&&u-h>=0&&f-x>=0)return uu.subVectors(r,s),o=(u-h)/(u-h+(f-x)),e.copy(s).addScaledVector(uu,o);let g=1/(p+_+d);return a=_*g,o=d*g,e.copy(n).addScaledVector(cs,a).addScaledVector(hs,o)}equals(t){return t.a.equals(this.a)&&t.b.equals(this.b)&&t.c.equals(this.c)}},Yn=class{constructor(t=new B(1/0,1/0,1/0),e=new B(-1/0,-1/0,-1/0)){this.isBox3=!0,this.min=t,this.max=e}set(t,e){return this.min.copy(t),this.max.copy(e),this}setFromArray(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e+=3)this.expandByPoint(Dn.fromArray(t,e));return this}setFromBufferAttribute(t){this.makeEmpty();for(let e=0,n=t.count;e<n;e++)this.expandByPoint(Dn.fromBufferAttribute(t,e));return this}setFromPoints(t){this.makeEmpty();for(let e=0,n=t.length;e<n;e++)this.expandByPoint(t[e]);return this}setFromCenterAndSize(t,e){let n=Dn.copy(e).multiplyScalar(.5);return this.min.copy(t).sub(n),this.max.copy(t).add(n),this}setFromObject(t,e=!1){return this.makeEmpty(),this.expandByObject(t,e)}clone(){return new this.constructor().copy(this)}copy(t){return this.min.copy(t.min),this.max.copy(t.max),this}makeEmpty(){return this.min.x=this.min.y=this.min.z=1/0,this.max.x=this.max.y=this.max.z=-1/0,this}isEmpty(){return this.max.x<this.min.x||this.max.y<this.min.y||this.max.z<this.min.z}getCenter(t){return this.isEmpty()?t.set(0,0,0):t.addVectors(this.min,this.max).multiplyScalar(.5)}getSize(t){return this.isEmpty()?t.set(0,0,0):t.subVectors(this.max,this.min)}expandByPoint(t){return this.min.min(t),this.max.max(t),this}expandByVector(t){return this.min.sub(t),this.max.add(t),this}expandByScalar(t){return this.min.addScalar(-t),this.max.addScalar(t),this}expandByObject(t,e=!1){t.updateWorldMatrix(!1,!1);let n=t.geometry;if(n!==void 0){let r=n.getAttribute("position");if(e===!0&&r!==void 0&&t.isInstancedMesh!==!0&&t.isBatchedMesh!==!0)for(let a=0,o=r.count;a<o;a++)t.isMesh===!0?t.getVertexPosition(a,Dn):Dn.fromBufferAttribute(r,a),Dn.applyMatrix4(t.matrixWorld),this.expandByPoint(Dn);else t.boundingBox!==void 0?(t.boundingBox===null&&t.computeBoundingBox(),xa.copy(t.boundingBox)):(n.boundingBox===null&&n.computeBoundingBox(),xa.copy(n.boundingBox)),xa.applyMatrix4(t.matrixWorld),this.union(xa)}let s=t.children;for(let r=0,a=s.length;r<a;r++)this.expandByObject(s[r],e);return this}containsPoint(t){return t.x>=this.min.x&&t.x<=this.max.x&&t.y>=this.min.y&&t.y<=this.max.y&&t.z>=this.min.z&&t.z<=this.max.z}containsBox(t){return this.min.x<=t.min.x&&t.max.x<=this.max.x&&this.min.y<=t.min.y&&t.max.y<=this.max.y&&this.min.z<=t.min.z&&t.max.z<=this.max.z}getParameter(t,e){return e.set((t.x-this.min.x)/(this.max.x-this.min.x),(t.y-this.min.y)/(this.max.y-this.min.y),(t.z-this.min.z)/(this.max.z-this.min.z))}intersectsBox(t){return t.max.x>=this.min.x&&t.min.x<=this.max.x&&t.max.y>=this.min.y&&t.min.y<=this.max.y&&t.max.z>=this.min.z&&t.min.z<=this.max.z}intersectsSphere(t){return t.isEmpty()?!1:(this.clampPoint(t.center,Dn),Dn.distanceToSquared(t.center)<=t.radius*t.radius)}intersectsPlane(t){let e,n;return t.normal.x>0?(e=t.normal.x*this.min.x,n=t.normal.x*this.max.x):(e=t.normal.x*this.max.x,n=t.normal.x*this.min.x),t.normal.y>0?(e+=t.normal.y*this.min.y,n+=t.normal.y*this.max.y):(e+=t.normal.y*this.max.y,n+=t.normal.y*this.min.y),t.normal.z>0?(e+=t.normal.z*this.min.z,n+=t.normal.z*this.max.z):(e+=t.normal.z*this.max.z,n+=t.normal.z*this.min.z),e<=-t.constant&&n>=-t.constant}intersectsTriangle(t){if(this.isEmpty()||(this.getCenter(nr),_a.subVectors(this.max,nr),us.subVectors(t.a,nr),ds.subVectors(t.b,nr),fs.subVectors(t.c,nr),!lc(Qf,us,ds,fs,_a)))return!1;yi.subVectors(ds,us),vi.subVectors(fs,ds),Hi.subVectors(us,fs);let e=[0,-yi.z,yi.y,0,-vi.z,vi.y,0,-Hi.z,Hi.y,yi.z,0,-yi.x,vi.z,0,-vi.x,Hi.z,0,-Hi.x,-yi.y,yi.x,0,-vi.y,vi.x,0,-Hi.y,Hi.x,0];return lc(e,us,ds,fs,_a)?(ya.crossVectors(yi,vi),e=[ya.x,ya.y,ya.z],lc(e,us,ds,fs,_a)):!1}clampPoint(t,e){return e.copy(t).clamp(this.min,this.max)}distanceToPoint(t){return this.clampPoint(t,Dn).distanceTo(t)}getBoundingSphere(t){return this.isEmpty()?t.makeEmpty():(this.getCenter(t.center),t.radius=this.getSize(Dn).length()*.5),t}intersect(t){return this.min.max(t.min),this.max.min(t.max),this.isEmpty()&&this.makeEmpty(),this}union(t){return this.min.min(t.min),this.max.max(t.max),this}applyMatrix4(t){return this.isEmpty()?this:(ii[0].set(this.min.x,this.min.y,this.min.z).applyMatrix4(t),ii[1].set(this.min.x,this.min.y,this.max.z).applyMatrix4(t),ii[2].set(this.min.x,this.max.y,this.min.z).applyMatrix4(t),ii[3].set(this.min.x,this.max.y,this.max.z).applyMatrix4(t),ii[4].set(this.max.x,this.min.y,this.min.z).applyMatrix4(t),ii[5].set(this.max.x,this.min.y,this.max.z).applyMatrix4(t),ii[6].set(this.max.x,this.max.y,this.min.z).applyMatrix4(t),ii[7].set(this.max.x,this.max.y,this.max.z).applyMatrix4(t),this.setFromPoints(ii),this)}translate(t){return this.min.add(t),this.max.add(t),this}equals(t){return t.min.equals(this.min)&&t.max.equals(this.max)}toJSON(){return{min:this.min.toArray(),max:this.max.toArray()}}fromJSON(t){return this.min.fromArray(t.min),this.max.fromArray(t.max),this}},ii=[new B,new B,new B,new B,new B,new B,new B,new B],Dn=new B,xa=new Yn,us=new B,ds=new B,fs=new B,yi=new B,vi=new B,Hi=new B,nr=new B,_a=new B,ya=new B,Gi=new B,Qf=[1,0,0,0,1,0,0,0,1];function lc(i,t,e,n,s){for(let r=0,a=i.length-3;r<=a;r+=3){Gi.fromArray(i,r);let o=s.x*Math.abs(Gi.x)+s.y*Math.abs(Gi.y)+s.z*Math.abs(Gi.z),l=t.dot(Gi),c=e.dot(Gi),h=n.dot(Gi);if(Math.max(-Math.max(l,c,h),Math.min(l,c,h))>o)return!1}return!0}var He=new B,va=new dt,jf=0,we=class extends Xn{constructor(t,e,n=!1){if(super(),Array.isArray(t))throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");this.isBufferAttribute=!0,Object.defineProperty(this,"id",{value:jf++}),this.name="",this.array=t,this.itemSize=e,this.count=t!==void 0?t.length/e:0,this.normalized=n,this.usage=nh,this.updateRanges=[],this.gpuType=Mn,this.version=0,this._normalizationScale=t!==void 0?xl(t):void 0}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.name=t.name,this.array=new t.array.constructor(t.array),this.itemSize=t.itemSize,this.count=t.count,this.normalized=t.normalized,this.usage=t.usage,this.gpuType=t.gpuType,this._normalizationScale=t._normalizationScale,this}copyAt(t,e,n){t*=this.itemSize,n*=e.itemSize;for(let s=0,r=this.itemSize;s<r;s++)this.array[t+s]=e.array[n+s];return this}copyArray(t){return this.array.set(t),this}applyMatrix3(t){if(this.itemSize===2)for(let e=0,n=this.count;e<n;e++)va.fromBufferAttribute(this,e),va.applyMatrix3(t),this.setXY(e,va.x,va.y);else if(this.itemSize===3)for(let e=0,n=this.count;e<n;e++)He.fromBufferAttribute(this,e),He.applyMatrix3(t),this.setXYZ(e,He.x,He.y,He.z);return this}applyMatrix4(t){for(let e=0,n=this.count;e<n;e++)He.fromBufferAttribute(this,e),He.applyMatrix4(t),this.setXYZ(e,He.x,He.y,He.z);return this}applyNormalMatrix(t){for(let e=0,n=this.count;e<n;e++)He.fromBufferAttribute(this,e),He.applyNormalMatrix(t),this.setXYZ(e,He.x,He.y,He.z);return this}transformDirection(t){for(let e=0,n=this.count;e<n;e++)He.fromBufferAttribute(this,e),He.transformDirection(t),this.setXYZ(e,He.x,He.y,He.z);return this}set(t,e=0){return this.array.set(t,e),this}getComponent(t,e){let n=this.array[t*this.itemSize+e];return this.normalized&&(n=this._denormalize(n)),n}setComponent(t,e,n){return this.normalized&&(n=this._normalize(n)),this.array[t*this.itemSize+e]=n,this}getX(t){let e=this.array[t*this.itemSize];return this.normalized&&(e=this._denormalize(e)),e}setX(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize]=e,this}getY(t){let e=this.array[t*this.itemSize+1];return this.normalized&&(e=this._denormalize(e)),e}setY(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize+1]=e,this}getZ(t){let e=this.array[t*this.itemSize+2];return this.normalized&&(e=this._denormalize(e)),e}setZ(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize+2]=e,this}getW(t){let e=this.array[t*this.itemSize+3];return this.normalized&&(e=this._denormalize(e)),e}setW(t,e){return this.normalized&&(e=this._normalize(e)),this.array[t*this.itemSize+3]=e,this}setXY(t,e,n){return t*=this.itemSize,this.normalized&&(e=this._normalize(e),n=this._normalize(n)),this.array[t+0]=e,this.array[t+1]=n,this}setXYZ(t,e,n,s){return t*=this.itemSize,this.normalized&&(e=this._normalize(e),n=this._normalize(n),s=this._normalize(s)),this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this}setXYZW(t,e,n,s,r){return t*=this.itemSize,this.normalized&&(e=this._normalize(e),n=this._normalize(n),s=this._normalize(s),r=this._normalize(r)),this.array[t+0]=e,this.array[t+1]=n,this.array[t+2]=s,this.array[t+3]=r,this}onUpload(t){return this.onUploadCallback=t,this}clone(){return new this.constructor(this.array,this.itemSize).copy(this)}toJSON(){let t={itemSize:this.itemSize,type:this.array.constructor.name,array:Array.from(this.array),normalized:this.normalized};return t.name=this.name,t.usage=this.usage,t.gpuType=this.gpuType,t}dispose(){this.dispatchEvent({type:"dispose"})}_denormalize(t){let e=this._normalizationScale;return e!==void 0?Math.max(t/e,-1):vd(t,this.array)}_normalize(t){let e=this._normalizationScale;return e!==void 0?Math.round(t*e):Md(t,this.array)}};var Mr=class extends we{constructor(t,e,n){super(new Uint16Array(t),e,n)}};var Sr=class extends we{constructor(t,e,n){super(new Uint32Array(t),e,n)}};var he=class extends we{constructor(t,e,n){super(new Float32Array(t),e,n)}},tp=new Yn,ir=new B,cc=new B,Si=class{constructor(t=new B,e=-1){this.isSphere=!0,this.center=t,this.radius=e}set(t,e){return this.center.copy(t),this.radius=e,this}setFromPoints(t,e){let n=this.center;e!==void 0?n.copy(e):tp.setFromPoints(t).getCenter(n);let s=0;for(let r=0,a=t.length;r<a;r++)s=Math.max(s,n.distanceToSquared(t[r]));return this.radius=Math.sqrt(s),this}copy(t){return this.center.copy(t.center),this.radius=t.radius,this}isEmpty(){return this.radius<0}makeEmpty(){return this.center.set(0,0,0),this.radius=-1,this}containsPoint(t){return this.radius>=0&&t.distanceToSquared(this.center)<=this.radius*this.radius}distanceToPoint(t){return t.distanceTo(this.center)-this.radius}intersectsSphere(t){if(this.isEmpty()||t.isEmpty())return!1;let e=this.radius+t.radius;return t.center.distanceToSquared(this.center)<=e*e}intersectsBox(t){return t.intersectsSphere(this)}intersectsPlane(t){return Math.abs(t.distanceToPoint(this.center))<=this.radius}clampPoint(t,e){let n=this.center.distanceToSquared(t);return e.copy(t),n>this.radius*this.radius&&(e.sub(this.center).normalize(),e.multiplyScalar(this.radius).add(this.center)),e}getBoundingBox(t){return this.isEmpty()?(t.makeEmpty(),t):(t.set(this.center,this.center),t.expandByScalar(this.radius),t)}applyMatrix4(t){return this.center.applyMatrix4(t),this.radius=this.radius*t.getMaxScaleOnAxis(),this}translate(t){return this.center.add(t),this}expandByPoint(t){if(this.isEmpty())return this.center.copy(t),this.radius=0,this;ir.subVectors(t,this.center);let e=ir.lengthSq();if(e>this.radius*this.radius){let n=Math.sqrt(e),s=(n-this.radius)*.5;this.center.addScaledVector(ir,s/n),this.radius+=s}return this}union(t){return t.isEmpty()?this:this.isEmpty()?(this.copy(t),this):(this.center.equals(t.center)===!0?this.radius=Math.max(this.radius,t.radius):(cc.subVectors(t.center,this.center).setLength(t.radius),this.expandByPoint(ir.copy(t.center).add(cc)),this.expandByPoint(ir.copy(t.center).sub(cc))),this)}equals(t){return t.center.equals(this.center)&&t.radius===this.radius}clone(){return new this.constructor().copy(this)}toJSON(){return{radius:this.radius,center:this.center.toArray()}}fromJSON(t){return this.radius=t.radius,this.center.fromArray(t.center),this}},ep=0,bn=new pe,hc=new $e,ps=new B,mn=new Yn,sr=new Yn,Hn=new B,Ma=new B,Sa=new B,Be=class i extends Xn{constructor(){super(),this.isBufferGeometry=!0,Object.defineProperty(this,"id",{value:ep++}),this.uuid=Li(),this.name="",this.type="BufferGeometry",this.index=null,this.indirect=null,this.indirectOffset=0,this.attributes={},this.morphAttributes={},this.morphTargetsRelative=!1,this.groups=[],this.boundingBox=null,this.boundingSphere=null,this.drawRange={start:0,count:1/0},this.userData={},this._transformed=!1}getIndex(){return this.index}setIndex(t){return Array.isArray(t)?this.index=new(Bf(t)?Sr:Mr)(t,1):this.index=t,this}setIndirect(t,e=0){return this.indirect=t,this.indirectOffset=e,this}getIndirect(){return this.indirect}getAttribute(t){return this.attributes[t]}setAttribute(t,e){return this.attributes[t]=e,this}deleteAttribute(t){return delete this.attributes[t],this}hasAttribute(t){return this.attributes[t]!==void 0}addGroup(t,e,n=0){this.groups.push({start:t,count:e,materialIndex:n})}clearGroups(){this.groups=[]}setDrawRange(t,e){this.drawRange.start=t,this.drawRange.count=e}applyMatrix4(t){let e=this.attributes.position;e!==void 0&&(e.applyMatrix4(t),e.needsUpdate=!0);let n=this.attributes.normal;if(n!==void 0){let r=new Qt().getNormalMatrix(t);n.applyNormalMatrix(r),n.needsUpdate=!0}let s=this.attributes.tangent;return s!==void 0&&(s.transformDirection(t),s.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this._transformed=!0,this}applyQuaternion(t){return bn.makeRotationFromQuaternion(t),this.applyMatrix4(bn),this}rotateX(t){return bn.makeRotationX(t),this.applyMatrix4(bn),this}rotateY(t){return bn.makeRotationY(t),this.applyMatrix4(bn),this}rotateZ(t){return bn.makeRotationZ(t),this.applyMatrix4(bn),this}translate(t,e,n){return bn.makeTranslation(t,e,n),this.applyMatrix4(bn),this}scale(t,e,n){return bn.makeScale(t,e,n),this.applyMatrix4(bn),this}lookAt(t){return hc.lookAt(t),hc.updateMatrix(),this.applyMatrix4(hc.matrix),this}center(){return this.computeBoundingBox(),this.boundingBox.getCenter(ps).negate(),this.translate(ps.x,ps.y,ps.z),this}setFromPoints(t){let e=this.getAttribute("position");if(e===void 0){let n=[];for(let s=0,r=t.length;s<r;s++){let a=t[s];n.push(a.x,a.y,a.z||0)}this.setAttribute("position",new he(n,3))}else{let n=Math.min(t.length,e.count);for(let s=0;s<n;s++){let r=t[s];e.setXYZ(s,r.x,r.y,r.z||0)}t.length>e.count&&$t("BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry."),e.needsUpdate=!0}return this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Yn);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){Wt("BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.",this),this.boundingBox.set(new B(-1/0,-1/0,-1/0),new B(1/0,1/0,1/0));return}if(t!==void 0){if(this.boundingBox.setFromBufferAttribute(t),e)for(let n=0,s=e.length;n<s;n++){let r=e[n];mn.setFromBufferAttribute(r),this.morphTargetsRelative?(Ma.addVectors(this.boundingBox.min,mn.min),Sa.addVectors(this.boundingBox.max,mn.max),this.boundingBox.expandByPoint(Ma),this.boundingBox.expandByPoint(Sa)):(this.boundingBox.expandByPoint(mn.min),this.boundingBox.expandByPoint(mn.max))}}else this.boundingBox.makeEmpty();(isNaN(this.boundingBox.min.x)||isNaN(this.boundingBox.min.y)||isNaN(this.boundingBox.min.z))&&Wt('BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.',this)}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new Si);let t=this.attributes.position,e=this.morphAttributes.position;if(t&&t.isGLBufferAttribute){Wt("BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.",this),this.boundingSphere.set(new B,1/0);return}if(t){let n=this.boundingSphere.center;if(mn.setFromBufferAttribute(t),e)for(let r=0,a=e.length;r<a;r++){let o=e[r];sr.setFromBufferAttribute(o),this.morphTargetsRelative?(Ma.addVectors(mn.min,sr.min),Sa.addVectors(mn.max,sr.max),mn.expandByPoint(Ma),mn.expandByPoint(Sa)):(mn.expandByPoint(sr.min),mn.expandByPoint(sr.max))}mn.getCenter(n);let s=0;for(let r=0,a=t.count;r<a;r++)Hn.fromBufferAttribute(t,r),s=Math.max(s,n.distanceToSquared(Hn));if(e)for(let r=0,a=e.length;r<a;r++){let o=e[r],l=this.morphTargetsRelative;for(let c=0,h=o.count;c<h;c++)Hn.fromBufferAttribute(o,c),l&&(ps.fromBufferAttribute(t,c),Hn.add(ps)),s=Math.max(s,n.distanceToSquared(Hn))}this.boundingSphere.radius=Math.sqrt(s),isNaN(this.boundingSphere.radius)&&Wt('BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.',this)}}computeTangents(){let t=this.index,e=this.attributes;if(t===null||e.position===void 0||e.normal===void 0||e.uv===void 0){Wt("BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");return}let n=e.position,s=e.normal,r=e.uv,a=this.getAttribute("tangent");(a===void 0||a.count!==n.count)&&(a=new we(new Float32Array(4*n.count),4),this.setAttribute("tangent",a));let o=[],l=[],c=new Uint8Array(n.count);for(let I=0;I<n.count;I++)o[I]=new B,l[I]=new B;let h=new B,u=new B,d=new B,f=new dt,x=new dt,_=new dt,p=new B,g=new B;function S(I,R,U){c[I]=c[R]=c[U]=1,h.fromBufferAttribute(n,I),u.fromBufferAttribute(n,R),d.fromBufferAttribute(n,U),f.fromBufferAttribute(r,I),x.fromBufferAttribute(r,R),_.fromBufferAttribute(r,U),u.sub(h),d.sub(h),x.sub(f),_.sub(f);let H=1/(x.x*_.y-_.x*x.y);isFinite(H)&&(p.copy(u).multiplyScalar(_.y).addScaledVector(d,-x.y).multiplyScalar(H),g.copy(d).multiplyScalar(x.x).addScaledVector(u,-_.x).multiplyScalar(H),o[I].add(p),o[R].add(p),o[U].add(p),l[I].add(g),l[R].add(g),l[U].add(g))}let b=this.groups;b.length===0&&(b=[{start:0,count:t.count}]);for(let I=0,R=b.length;I<R;++I){let U=b[I],H=U.start,L=U.count;for(let k=H,G=Math.min(t.count,H+L);k<G;k+=3)S(t.getX(k+0),t.getX(k+1),t.getX(k+2))}let y=new B,w=new B,v=new B,m=new B;function T(I){v.fromBufferAttribute(s,I),m.copy(v);let R=o[I];y.copy(R),y.sub(v.multiplyScalar(v.dot(R))).normalize(),y.lengthSq()===0&&(Math.abs(m.x)<.9?y.set(1,0,0):y.set(0,1,0),y.crossVectors(m,y).normalize()),w.crossVectors(m,R);let H=w.dot(l[I])<0?-1:1;a.setXYZW(I,y.x,y.y,y.z,H)}for(let I=0,R=n.count;I<R;++I)c[I]&&T(I);this._transformed=!0}computeVertexNormals(){let t=this.index,e=this.getAttribute("position");if(e!==void 0){let n=this.getAttribute("normal");if(n===void 0||n.count!==e.count)n=new we(new Float32Array(e.count*3),3),this.setAttribute("normal",n);else for(let d=0,f=n.count;d<f;d++)n.setXYZ(d,0,0,0);let s=new B,r=new B,a=new B,o=new B,l=new B,c=new B,h=new B,u=new B;if(t)for(let d=0,f=t.count;d<f;d+=3){let x=t.getX(d+0),_=t.getX(d+1),p=t.getX(d+2);s.fromBufferAttribute(e,x),r.fromBufferAttribute(e,_),a.fromBufferAttribute(e,p),h.subVectors(a,r),u.subVectors(s,r),h.cross(u),o.fromBufferAttribute(n,x),l.fromBufferAttribute(n,_),c.fromBufferAttribute(n,p),o.add(h),l.add(h),c.add(h),n.setXYZ(x,o.x,o.y,o.z),n.setXYZ(_,l.x,l.y,l.z),n.setXYZ(p,c.x,c.y,c.z)}else for(let d=0,f=e.count;d<f;d+=3)s.fromBufferAttribute(e,d+0),r.fromBufferAttribute(e,d+1),a.fromBufferAttribute(e,d+2),h.subVectors(a,r),u.subVectors(s,r),h.cross(u),n.setXYZ(d+0,h.x,h.y,h.z),n.setXYZ(d+1,h.x,h.y,h.z),n.setXYZ(d+2,h.x,h.y,h.z);this.normalizeNormals(),n.needsUpdate=!0}}normalizeNormals(){let t=this.attributes.normal;for(let e=0,n=t.count;e<n;e++)Hn.fromBufferAttribute(t,e),Hn.normalize(),t.setXYZ(e,Hn.x,Hn.y,Hn.z)}toNonIndexed(){function t(o,l){let c=o.array,h=o.itemSize,u=o.normalized,d=new c.constructor(l.length*h),f=0,x=0;for(let _=0,p=l.length;_<p;_++){o.isInterleavedBufferAttribute?f=l[_]*o.data.stride+o.offset:f=l[_]*h;for(let g=0;g<h;g++)d[x++]=c[f++]}return new we(d,h,u)}if(this.index===null)return $t("BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed."),this;let e=new i,n=this.index.array,s=this.attributes;for(let o in s){let l=s[o],c=t(l,n);e.setAttribute(o,c)}let r=this.morphAttributes;for(let o in r){let l=[],c=r[o];for(let h=0,u=c.length;h<u;h++){let d=c[h],f=t(d,n);l.push(f)}e.morphAttributes[o]=l}e.morphTargetsRelative=this.morphTargetsRelative;let a=this.groups;for(let o=0,l=a.length;o<l;o++){let c=a[o];e.addGroup(c.start,c.count,c.materialIndex)}return e}toJSON(){let t={metadata:{version:4.7,type:"BufferGeometry",generator:"BufferGeometry.toJSON"}};if(t.uuid=this.uuid,t.type=this.parameters!==void 0&&this._transformed===!0?"BufferGeometry":this.type,t.name=this.name,Object.keys(this.userData).length>0&&(t.userData=this.userData),this.parameters!==void 0&&this._transformed!==!0){let l=this.parameters;for(let c in l)l[c]!==void 0&&(t[c]=l[c]);return t}t.data={attributes:{}};let e=this.index;e!==null&&(t.data.index={type:e.array.constructor.name,array:Array.prototype.slice.call(e.array)});let n=this.attributes;for(let l in n){let c=n[l];t.data.attributes[l]=c.toJSON(t.data)}let s={},r=!1;for(let l in this.morphAttributes){let c=this.morphAttributes[l],h=[];for(let u=0,d=c.length;u<d;u++){let f=c[u];h.push(f.toJSON(t.data))}h.length>0&&(s[l]=h,r=!0)}r&&(t.data.morphAttributes=s,t.data.morphTargetsRelative=this.morphTargetsRelative);let a=this.groups;a.length>0&&(t.data.groups=JSON.parse(JSON.stringify(a)));let o=this.boundingSphere;return o!==null&&(t.data.boundingSphere=o.toJSON()),t}clone(){return new this.constructor().copy(this)}copy(t){this.index=null,this.attributes={},this.morphAttributes={},this.groups=[],this.boundingBox=null,this.boundingSphere=null;let e={};this.name=t.name;let n=t.index;n!==null&&this.setIndex(n.clone());let s=t.attributes;for(let c in s){let h=s[c];this.setAttribute(c,h.clone(e))}let r=t.morphAttributes;for(let c in r){let h=[],u=r[c];for(let d=0,f=u.length;d<f;d++)h.push(u[d].clone(e));this.morphAttributes[c]=h}this.morphTargetsRelative=t.morphTargetsRelative;let a=t.groups;for(let c=0,h=a.length;c<h;c++){let u=a[c];this.addGroup(u.start,u.count,u.materialIndex)}let o=t.boundingBox;o!==null&&(this.boundingBox=o.clone());let l=t.boundingSphere;return l!==null&&(this.boundingSphere=l.clone()),this.drawRange.start=t.drawRange.start,this.drawRange.count=t.drawRange.count,this.userData=t.userData,this._transformed=t._transformed,this}dispose(){this.dispatchEvent({type:"dispose"})}},oo=class{constructor(t,e){this.isInterleavedBuffer=!0,this.array=t,this.stride=e,this.count=t!==void 0?t.length/e:0,this.usage=nh,this.updateRanges=[],this.version=0,this.uuid=Li()}onUploadCallback(){}set needsUpdate(t){t===!0&&this.version++}setUsage(t){return this.usage=t,this}addUpdateRange(t,e){this.updateRanges.push({start:t,count:e})}clearUpdateRanges(){this.updateRanges.length=0}copy(t){return this.array=new t.array.constructor(t.array),this.count=t.count,this.stride=t.stride,this.usage=t.usage,this}copyAt(t,e,n){t*=this.stride,n*=e.stride;for(let s=0,r=this.stride;s<r;s++)this.array[t+s]=e.array[n+s];return this}set(t,e=0){return this.array.set(t,e),this}clone(t){t.arrayBuffers===void 0&&(t.arrayBuffers={});let e=du(this.array);t.arrayBuffers[e]===void 0&&(t.arrayBuffers[e]=this.array.slice(0).buffer);let n=new this.array.constructor(t.arrayBuffers[e]),s=new this.constructor(n,this.stride);return s.setUsage(this.usage),s}onUpload(t){return this.onUploadCallback=t,this}toJSON(t){t.arrayBuffers===void 0&&(t.arrayBuffers={});let e=du(this.array);t.arrayBuffers[e]===void 0&&(t.arrayBuffers[e]=Array.from(new Uint32Array(this.array.slice(0).buffer)));let n={uuid:this.uuid,buffer:e,type:this.array.constructor.name,stride:this.stride};return n.usage=this.usage,n}};function du(i){return i.buffer._uuid===void 0&&(i.buffer._uuid=Li()),i.byteOffset===0&&i.byteLength===i.buffer.byteLength?i.buffer._uuid:i.buffer._uuid+":"+i.byteOffset+":"+i.byteLength}var ln=new B,br=class i{constructor(t,e,n,s=!1){this.isInterleavedBufferAttribute=!0,this.name="",this.data=t,this.itemSize=e,this.offset=n,this.normalized=s,this._normalizationScale=t!==void 0?xl(t.array):void 0}get count(){return this.data.count}get array(){return this.data.array}set needsUpdate(t){this.data.needsUpdate=t}applyMatrix4(t){for(let e=0,n=this.data.count;e<n;e++)ln.fromBufferAttribute(this,e),ln.applyMatrix4(t),this.setXYZ(e,ln.x,ln.y,ln.z);return this}applyNormalMatrix(t){for(let e=0,n=this.count;e<n;e++)ln.fromBufferAttribute(this,e),ln.applyNormalMatrix(t),this.setXYZ(e,ln.x,ln.y,ln.z);return this}transformDirection(t){for(let e=0,n=this.count;e<n;e++)ln.fromBufferAttribute(this,e),ln.transformDirection(t),this.setXYZ(e,ln.x,ln.y,ln.z);return this}getComponent(t,e){let n=this.array[t*this.data.stride+this.offset+e];return this.normalized&&(n=this._denormalize(n)),n}setComponent(t,e,n){return this.normalized&&(n=this._normalize(n)),this.data.array[t*this.data.stride+this.offset+e]=n,this}setX(t,e){return this.normalized&&(e=this._normalize(e)),this.data.array[t*this.data.stride+this.offset]=e,this}setY(t,e){return this.normalized&&(e=this._normalize(e)),this.data.array[t*this.data.stride+this.offset+1]=e,this}setZ(t,e){return this.normalized&&(e=this._normalize(e)),this.data.array[t*this.data.stride+this.offset+2]=e,this}setW(t,e){return this.normalized&&(e=this._normalize(e)),this.data.array[t*this.data.stride+this.offset+3]=e,this}getX(t){let e=this.data.array[t*this.data.stride+this.offset];return this.normalized&&(e=this._denormalize(e)),e}getY(t){let e=this.data.array[t*this.data.stride+this.offset+1];return this.normalized&&(e=this._denormalize(e)),e}getZ(t){let e=this.data.array[t*this.data.stride+this.offset+2];return this.normalized&&(e=this._denormalize(e)),e}getW(t){let e=this.data.array[t*this.data.stride+this.offset+3];return this.normalized&&(e=this._denormalize(e)),e}setXY(t,e,n){return t=t*this.data.stride+this.offset,this.normalized&&(e=this._normalize(e),n=this._normalize(n)),this.data.array[t+0]=e,this.data.array[t+1]=n,this}setXYZ(t,e,n,s){return t=t*this.data.stride+this.offset,this.normalized&&(e=this._normalize(e),n=this._normalize(n),s=this._normalize(s)),this.data.array[t+0]=e,this.data.array[t+1]=n,this.data.array[t+2]=s,this}setXYZW(t,e,n,s,r){return t=t*this.data.stride+this.offset,this.normalized&&(e=this._normalize(e),n=this._normalize(n),s=this._normalize(s),r=this._normalize(r)),this.data.array[t+0]=e,this.data.array[t+1]=n,this.data.array[t+2]=s,this.data.array[t+3]=r,this}clone(t){if(t===void 0){xr("InterleavedBufferAttribute.clone(): Cloning an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return new we(new this.array.constructor(e),this.itemSize,this.normalized)}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.clone(t)),new i(t.interleavedBuffers[this.data.uuid],this.itemSize,this.offset,this.normalized)}toJSON(t){if(t===void 0){xr("InterleavedBufferAttribute.toJSON(): Serializing an interleaved buffer attribute will de-interleave buffer data.");let e=[];for(let n=0;n<this.count;n++){let s=n*this.data.stride+this.offset;for(let r=0;r<this.itemSize;r++)e.push(this.data.array[s+r])}return{itemSize:this.itemSize,type:this.array.constructor.name,array:e,normalized:this.normalized}}else return t.interleavedBuffers===void 0&&(t.interleavedBuffers={}),t.interleavedBuffers[this.data.uuid]===void 0&&(t.interleavedBuffers[this.data.uuid]=this.data.toJSON(t)),{isInterleavedBufferAttribute:!0,itemSize:this.itemSize,data:this.data.uuid,offset:this.offset,normalized:this.normalized}}_denormalize(t){let e=this._normalizationScale;return e!==void 0?Math.max(t/e,-1):vd(t,this.data.array)}_normalize(t){let e=this._normalizationScale;return e!==void 0?Math.round(t*e):Md(t,this.data.array)}},uc=new B,np=new B,ip=new Qt,Nn=class{constructor(t=new B(1,0,0),e=0){this.isPlane=!0,this.normal=t,this.constant=e}set(t,e){return this.normal.copy(t),this.constant=e,this}setComponents(t,e,n,s){return this.normal.set(t,e,n),this.constant=s,this}setFromNormalAndCoplanarPoint(t,e){return this.normal.copy(t),this.constant=-e.dot(this.normal),this}setFromCoplanarPoints(t,e,n){let s=uc.subVectors(n,e).cross(np.subVectors(t,e)).normalize();return this.setFromNormalAndCoplanarPoint(s,t),this}copy(t){return this.normal.copy(t.normal),this.constant=t.constant,this}normalize(){let t=1/this.normal.length();return this.normal.multiplyScalar(t),this.constant*=t,this}negate(){return this.constant*=-1,this.normal.negate(),this}distanceToPoint(t){return this.normal.dot(t)+this.constant}distanceToSphere(t){return this.distanceToPoint(t.center)-t.radius}projectPoint(t,e){return e.copy(t).addScaledVector(this.normal,-this.distanceToPoint(t))}intersectLine(t,e,n=!0){let s=t.delta(uc),r=this.normal.dot(s);if(r===0)return this.distanceToPoint(t.start)===0?e.copy(t.start):null;let a=-(t.start.dot(this.normal)+this.constant)/r;return n===!0&&(a<0||a>1)?null:e.copy(t.start).addScaledVector(s,a)}intersectsLine(t){let e=this.distanceToPoint(t.start),n=this.distanceToPoint(t.end);return e<0&&n>0||n<0&&e>0}intersectsBox(t){return t.intersectsPlane(this)}intersectsSphere(t){return t.intersectsPlane(this)}coplanarPoint(t){return t.copy(this.normal).multiplyScalar(-this.constant)}applyMatrix4(t,e){let n=e||ip.getNormalMatrix(t),s=this.coplanarPoint(uc).applyMatrix4(t),r=this.normal.applyMatrix3(n).normalize();return this.constant=-s.dot(r),this}translate(t){return this.constant-=t.dot(this.normal),this}equals(t){return t.normal.equals(this.normal)&&t.constant===this.constant}clone(){return new this.constructor().copy(this)}toJSON(){return{normal:this.normal.toArray(),constant:this.constant}}fromJSON(t){return this.normal.fromArray(t.normal),this.constant=t.constant,this}},sp=0,oi=class extends Xn{constructor(){super(),this.isMaterial=!0,Object.defineProperty(this,"id",{value:sp++}),this.uuid=Li(),this.name="",this.type="Material",this.blending=Hs,this.side=Ci,this.vertexColors=!1,this.opacity=1,this.transparent=!1,this.alphaHash=!1,this.blendSrc=Fc,this.blendDst=Oc,this.blendEquation=Ki,this.blendSrcAlpha=null,this.blendDstAlpha=null,this.blendEquationAlpha=null,this.blendColor=new qt(0,0,0),this.blendAlpha=0,this.depthFunc=Es,this.depthTest=!0,this.depthWrite=!0,this.stencilWriteMask=255,this.stencilFunc=hd,this.stencilRef=0,this.stencilFuncMask=255,this.stencilFail=Ya,this.stencilZFail=Ya,this.stencilZPass=Ya,this.stencilWrite=!1,this.clippingPlanes=null,this.clipIntersection=!1,this.clipShadows=!1,this.shadowSide=null,this.colorWrite=!0,this.precision=null,this.polygonOffset=!1,this.polygonOffsetFactor=0,this.polygonOffsetUnits=0,this.dithering=!1,this.alphaToCoverage=!1,this.premultipliedAlpha=!1,this.forceSinglePass=!1,this.allowOverride=!0,this.visible=!0,this.toneMapped=!0,this.userData={},this.version=0,this._alphaTest=0}get alphaTest(){return this._alphaTest}set alphaTest(t){this._alphaTest>0!=t>0&&this.version++,this._alphaTest=t}onBeforeRender(){}onBeforeCompile(){}customProgramCacheKey(){return this.onBeforeCompile.toString()}setValues(t){if(t!==void 0)for(let e in t){let n=t[e];if(n===void 0){$t(`Material: parameter '${e}' has value of undefined.`);continue}let s=this[e];if(s===void 0){$t(`Material: '${e}' is not a property of THREE.${this.type}.`);continue}s&&s.isColor?s.set(n):s&&s.isVector2&&n&&n.isVector2||s&&s.isEuler&&n&&n.isEuler||s&&s.isVector3&&n&&n.isVector3?s.copy(n):this[e]=n}}toJSON(t){let e=t===void 0||typeof t=="string";e&&(t={textures:{},images:{}});let n={metadata:{version:4.7,type:"Material",generator:"Material.toJSON"}};n.uuid=this.uuid,n.type=this.type,n.blending=this.blending,n.side=this.side,n.shadowSide=this.shadowSide,n.vertexColors=this.vertexColors,n.opacity=this.opacity,n.transparent=this.transparent,n.blendSrc=this.blendSrc,n.blendDst=this.blendDst,n.blendEquation=this.blendEquation,n.blendSrcAlpha=this.blendSrcAlpha,n.blendDstAlpha=this.blendDstAlpha,n.blendEquationAlpha=this.blendEquationAlpha,n.blendColor=this.blendColor.getHex(),n.blendAlpha=this.blendAlpha,n.depthFunc=this.depthFunc,n.depthTest=this.depthTest,n.depthWrite=this.depthWrite,n.colorWrite=this.colorWrite,n.clipIntersection=this.clipIntersection,n.clipShadows=this.clipShadows,n.stencilWriteMask=this.stencilWriteMask,n.stencilFunc=this.stencilFunc,n.stencilRef=this.stencilRef,n.stencilFuncMask=this.stencilFuncMask,n.stencilFail=this.stencilFail,n.stencilZFail=this.stencilZFail,n.stencilZPass=this.stencilZPass,n.stencilWrite=this.stencilWrite,n.polygonOffset=this.polygonOffset,n.polygonOffsetFactor=this.polygonOffsetFactor,n.polygonOffsetUnits=this.polygonOffsetUnits,n.dithering=this.dithering,n.alphaTest=this.alphaTest,n.alphaHash=this.alphaHash,n.alphaToCoverage=this.alphaToCoverage,n.premultipliedAlpha=this.premultipliedAlpha,n.forceSinglePass=this.forceSinglePass,n.allowOverride=this.allowOverride,n.visible=this.visible,n.toneMapped=this.toneMapped,n.name=this.name,this.color&&this.color.isColor&&(n.color=this.color.getHex()),this.roughness!==void 0&&(n.roughness=this.roughness),this.metalness!==void 0&&(n.metalness=this.metalness),this.sheen!==void 0&&(n.sheen=this.sheen),this.sheenColor&&this.sheenColor.isColor&&(n.sheenColor=this.sheenColor.getHex()),this.sheenRoughness!==void 0&&(n.sheenRoughness=this.sheenRoughness),this.emissive&&this.emissive.isColor&&(n.emissive=this.emissive.getHex()),this.emissiveIntensity!==void 0&&(n.emissiveIntensity=this.emissiveIntensity),this.specular&&this.specular.isColor&&(n.specular=this.specular.getHex()),this.specularIntensity!==void 0&&(n.specularIntensity=this.specularIntensity),this.specularColor&&this.specularColor.isColor&&(n.specularColor=this.specularColor.getHex()),this.shininess!==void 0&&(n.shininess=this.shininess),this.clearcoat!==void 0&&(n.clearcoat=this.clearcoat),this.clearcoatRoughness!==void 0&&(n.clearcoatRoughness=this.clearcoatRoughness),this.diffuseRoughness!==void 0&&(n.diffuseRoughness=this.diffuseRoughness),this.diffuseRoughnessMap&&this.diffuseRoughnessMap.isTexture&&(n.diffuseRoughnessMap=this.diffuseRoughnessMap.toJSON(t).uuid),this.clearcoatMap&&this.clearcoatMap.isTexture&&(n.clearcoatMap=this.clearcoatMap.toJSON(t).uuid),this.clearcoatRoughnessMap&&this.clearcoatRoughnessMap.isTexture&&(n.clearcoatRoughnessMap=this.clearcoatRoughnessMap.toJSON(t).uuid),this.clearcoatNormalMap&&this.clearcoatNormalMap.isTexture&&(n.clearcoatNormalMap=this.clearcoatNormalMap.toJSON(t).uuid,n.clearcoatNormalScale=this.clearcoatNormalScale.toArray()),this.sheenColorMap&&this.sheenColorMap.isTexture&&(n.sheenColorMap=this.sheenColorMap.toJSON(t).uuid),this.sheenRoughnessMap&&this.sheenRoughnessMap.isTexture&&(n.sheenRoughnessMap=this.sheenRoughnessMap.toJSON(t).uuid),this.dispersion!==void 0&&(n.dispersion=this.dispersion),this.retroreflectivity!==void 0&&(n.retroreflectivity=this.retroreflectivity),this.iridescence!==void 0&&(n.iridescence=this.iridescence),this.iridescenceIOR!==void 0&&(n.iridescenceIOR=this.iridescenceIOR),this.iridescenceThicknessMinimum!==void 0&&(n.iridescenceThicknessMinimum=this.iridescenceThicknessMinimum),this.iridescenceThicknessMaximum!==void 0&&(n.iridescenceThicknessMaximum=this.iridescenceThicknessMaximum),this.iridescenceMap&&this.iridescenceMap.isTexture&&(n.iridescenceMap=this.iridescenceMap.toJSON(t).uuid),this.iridescenceThicknessMap&&this.iridescenceThicknessMap.isTexture&&(n.iridescenceThicknessMap=this.iridescenceThicknessMap.toJSON(t).uuid),this.anisotropy!==void 0&&(n.anisotropy=this.anisotropy),this.anisotropyRotation!==void 0&&(n.anisotropyRotation=this.anisotropyRotation),this.anisotropyMap&&this.anisotropyMap.isTexture&&(n.anisotropyMap=this.anisotropyMap.toJSON(t).uuid),this.map&&this.map.isTexture&&(n.map=this.map.toJSON(t).uuid),this.matcap&&this.matcap.isTexture&&(n.matcap=this.matcap.toJSON(t).uuid),this.alphaMap&&this.alphaMap.isTexture&&(n.alphaMap=this.alphaMap.toJSON(t).uuid),this.lightMap&&this.lightMap.isTexture&&(n.lightMap=this.lightMap.toJSON(t).uuid,n.lightMapIntensity=this.lightMapIntensity),this.aoMap&&this.aoMap.isTexture&&(n.aoMap=this.aoMap.toJSON(t).uuid,n.aoMapIntensity=this.aoMapIntensity),this.bumpMap&&this.bumpMap.isTexture&&(n.bumpMap=this.bumpMap.toJSON(t).uuid,n.bumpScale=this.bumpScale),this.normalMap&&this.normalMap.isTexture&&(n.normalMap=this.normalMap.toJSON(t).uuid,n.normalMapType=this.normalMapType,n.normalScale=this.normalScale.toArray()),this.displacementMap&&this.displacementMap.isTexture&&(n.displacementMap=this.displacementMap.toJSON(t).uuid,n.displacementScale=this.displacementScale,n.displacementBias=this.displacementBias),this.roughnessMap&&this.roughnessMap.isTexture&&(n.roughnessMap=this.roughnessMap.toJSON(t).uuid),this.metalnessMap&&this.metalnessMap.isTexture&&(n.metalnessMap=this.metalnessMap.toJSON(t).uuid),this.emissiveMap&&this.emissiveMap.isTexture&&(n.emissiveMap=this.emissiveMap.toJSON(t).uuid),this.specularMap&&this.specularMap.isTexture&&(n.specularMap=this.specularMap.toJSON(t).uuid),this.specularIntensityMap&&this.specularIntensityMap.isTexture&&(n.specularIntensityMap=this.specularIntensityMap.toJSON(t).uuid),this.specularColorMap&&this.specularColorMap.isTexture&&(n.specularColorMap=this.specularColorMap.toJSON(t).uuid),this.envMap&&this.envMap.isTexture&&(n.envMap=this.envMap.toJSON(t).uuid,this.combine!==void 0&&(n.combine=this.combine)),this.envMapRotation!==void 0&&(n.envMapRotation=this.envMapRotation.toArray()),this.envMapIntensity!==void 0&&(n.envMapIntensity=this.envMapIntensity),this.reflectivity!==void 0&&(n.reflectivity=this.reflectivity),this.refractionRatio!==void 0&&(n.refractionRatio=this.refractionRatio),this.gradientMap&&this.gradientMap.isTexture&&(n.gradientMap=this.gradientMap.toJSON(t).uuid),this.transmission!==void 0&&(n.transmission=this.transmission),this.transmissionMap&&this.transmissionMap.isTexture&&(n.transmissionMap=this.transmissionMap.toJSON(t).uuid),this.thickness!==void 0&&(n.thickness=this.thickness),this.thicknessMap&&this.thicknessMap.isTexture&&(n.thicknessMap=this.thicknessMap.toJSON(t).uuid),this.attenuationDistance!==void 0&&(n.attenuationDistance=this.attenuationDistance),this.attenuationColor!==void 0&&(n.attenuationColor=this.attenuationColor.getHex()),this.size!==void 0&&(n.size=this.size),this.sizeAttenuation!==void 0&&(n.sizeAttenuation=this.sizeAttenuation),Array.isArray(this.clippingPlanes)&&this.clippingPlanes.length>0&&(n.clippingPlanes=this.clippingPlanes.map(r=>r.toJSON())),this.rotation!==void 0&&(n.rotation=this.rotation),this.depthPacking!==void 0&&(n.depthPacking=this.depthPacking),this.linewidth!==void 0&&(n.linewidth=this.linewidth),this.linecap!==void 0&&(n.linecap=this.linecap),this.linejoin!==void 0&&(n.linejoin=this.linejoin),this.dashSize!==void 0&&(n.dashSize=this.dashSize),this.gapSize!==void 0&&(n.gapSize=this.gapSize),this.scale!==void 0&&(n.scale=this.scale),this.wireframe!==void 0&&(n.wireframe=this.wireframe),this.wireframeLinewidth!==void 0&&(n.wireframeLinewidth=this.wireframeLinewidth),this.wireframeLinecap!==void 0&&(n.wireframeLinecap=this.wireframeLinecap),this.wireframeLinejoin!==void 0&&(n.wireframeLinejoin=this.wireframeLinejoin),this.flatShading!==void 0&&(n.flatShading=this.flatShading),this.fog!==void 0&&(n.fog=this.fog),Object.keys(this.userData).length>0&&(n.userData=this.userData);function s(r){let a=[];for(let o in r){let l=r[o];delete l.metadata,a.push(l)}return a}if(e){let r=s(t.textures),a=s(t.images);r.length>0&&(n.textures=r),a.length>0&&(n.images=a)}return n}fromJSON(t,e){if(t.uuid!==void 0&&(this.uuid=t.uuid),t.name!==void 0&&(this.name=t.name),t.color!==void 0&&this.color!==void 0&&this.color.setHex(t.color),t.roughness!==void 0&&(this.roughness=t.roughness),t.metalness!==void 0&&(this.metalness=t.metalness),t.sheen!==void 0&&(this.sheen=t.sheen),t.sheenColor!==void 0&&(this.sheenColor=new qt().setHex(t.sheenColor)),t.sheenRoughness!==void 0&&(this.sheenRoughness=t.sheenRoughness),t.emissive!==void 0&&this.emissive!==void 0&&this.emissive.setHex(t.emissive),t.specular!==void 0&&this.specular!==void 0&&this.specular.setHex(t.specular),t.specularIntensity!==void 0&&(this.specularIntensity=t.specularIntensity),t.specularColor!==void 0&&this.specularColor!==void 0&&this.specularColor.setHex(t.specularColor),t.shininess!==void 0&&(this.shininess=t.shininess),t.clearcoat!==void 0&&(this.clearcoat=t.clearcoat),t.clearcoatRoughness!==void 0&&(this.clearcoatRoughness=t.clearcoatRoughness),t.diffuseRoughness!==void 0&&(this.diffuseRoughness=t.diffuseRoughness),t.dispersion!==void 0&&(this.dispersion=t.dispersion),t.retroreflectivity!==void 0&&(this.retroreflectivity=t.retroreflectivity),t.iridescence!==void 0&&(this.iridescence=t.iridescence),t.iridescenceIOR!==void 0&&(this.iridescenceIOR=t.iridescenceIOR),t.iridescenceThicknessMinimum!==void 0&&(this.iridescenceThicknessMinimum=t.iridescenceThicknessMinimum),t.iridescenceThicknessMaximum!==void 0&&(this.iridescenceThicknessMaximum=t.iridescenceThicknessMaximum),t.iridescenceThicknessRange!==void 0&&(this.iridescenceThicknessMinimum=t.iridescenceThicknessRange[0],this.iridescenceThicknessMaximum=t.iridescenceThicknessRange[1]),t.transmission!==void 0&&(this.transmission=t.transmission),t.thickness!==void 0&&(this.thickness=t.thickness),t.attenuationDistance!==void 0&&(this.attenuationDistance=t.attenuationDistance===null?1/0:t.attenuationDistance),t.attenuationColor!==void 0&&this.attenuationColor!==void 0&&this.attenuationColor.setHex(t.attenuationColor),t.anisotropy!==void 0&&(this.anisotropy=t.anisotropy),t.anisotropyRotation!==void 0&&(this.anisotropyRotation=t.anisotropyRotation),t.fog!==void 0&&(this.fog=t.fog),t.flatShading!==void 0&&(this.flatShading=t.flatShading),t.blending!==void 0&&(this.blending=t.blending),t.combine!==void 0&&(this.combine=t.combine),t.side!==void 0&&(this.side=t.side),t.shadowSide!==void 0&&(this.shadowSide=t.shadowSide),t.opacity!==void 0&&(this.opacity=t.opacity),t.transparent!==void 0&&(this.transparent=t.transparent),t.alphaTest!==void 0&&(this.alphaTest=t.alphaTest),t.alphaHash!==void 0&&(this.alphaHash=t.alphaHash),t.depthFunc!==void 0&&(this.depthFunc=t.depthFunc),t.depthTest!==void 0&&(this.depthTest=t.depthTest),t.depthWrite!==void 0&&(this.depthWrite=t.depthWrite),t.colorWrite!==void 0&&(this.colorWrite=t.colorWrite),t.clippingPlanes!==void 0&&(this.clippingPlanes=t.clippingPlanes.map(n=>new Nn().fromJSON(n))),t.clipIntersection!==void 0&&(this.clipIntersection=t.clipIntersection),t.clipShadows!==void 0&&(this.clipShadows=t.clipShadows),t.depthPacking!==void 0&&(this.depthPacking=t.depthPacking),t.blendSrc!==void 0&&(this.blendSrc=t.blendSrc),t.blendDst!==void 0&&(this.blendDst=t.blendDst),t.blendEquation!==void 0&&(this.blendEquation=t.blendEquation),t.blendSrcAlpha!==void 0&&(this.blendSrcAlpha=t.blendSrcAlpha),t.blendDstAlpha!==void 0&&(this.blendDstAlpha=t.blendDstAlpha),t.blendEquationAlpha!==void 0&&(this.blendEquationAlpha=t.blendEquationAlpha),t.blendColor!==void 0&&this.blendColor!==void 0&&this.blendColor.setHex(t.blendColor),t.blendAlpha!==void 0&&(this.blendAlpha=t.blendAlpha),t.stencilWriteMask!==void 0&&(this.stencilWriteMask=t.stencilWriteMask),t.stencilFunc!==void 0&&(this.stencilFunc=t.stencilFunc),t.stencilRef!==void 0&&(this.stencilRef=t.stencilRef),t.stencilFuncMask!==void 0&&(this.stencilFuncMask=t.stencilFuncMask),t.stencilFail!==void 0&&(this.stencilFail=t.stencilFail),t.stencilZFail!==void 0&&(this.stencilZFail=t.stencilZFail),t.stencilZPass!==void 0&&(this.stencilZPass=t.stencilZPass),t.stencilWrite!==void 0&&(this.stencilWrite=t.stencilWrite),t.wireframe!==void 0&&(this.wireframe=t.wireframe),t.wireframeLinewidth!==void 0&&(this.wireframeLinewidth=t.wireframeLinewidth),t.wireframeLinecap!==void 0&&(this.wireframeLinecap=t.wireframeLinecap),t.wireframeLinejoin!==void 0&&(this.wireframeLinejoin=t.wireframeLinejoin),t.rotation!==void 0&&(this.rotation=t.rotation),t.linewidth!==void 0&&(this.linewidth=t.linewidth),t.linecap!==void 0&&(this.linecap=t.linecap),t.linejoin!==void 0&&(this.linejoin=t.linejoin),t.dashSize!==void 0&&(this.dashSize=t.dashSize),t.gapSize!==void 0&&(this.gapSize=t.gapSize),t.scale!==void 0&&(this.scale=t.scale),t.polygonOffset!==void 0&&(this.polygonOffset=t.polygonOffset),t.polygonOffsetFactor!==void 0&&(this.polygonOffsetFactor=t.polygonOffsetFactor),t.polygonOffsetUnits!==void 0&&(this.polygonOffsetUnits=t.polygonOffsetUnits),t.dithering!==void 0&&(this.dithering=t.dithering),t.alphaToCoverage!==void 0&&(this.alphaToCoverage=t.alphaToCoverage),t.premultipliedAlpha!==void 0&&(this.premultipliedAlpha=t.premultipliedAlpha),t.forceSinglePass!==void 0&&(this.forceSinglePass=t.forceSinglePass),t.allowOverride!==void 0&&(this.allowOverride=t.allowOverride),t.visible!==void 0&&(this.visible=t.visible),t.toneMapped!==void 0&&(this.toneMapped=t.toneMapped),t.userData!==void 0&&(this.userData=t.userData),t.vertexColors!==void 0&&(typeof t.vertexColors=="number"?this.vertexColors=t.vertexColors>0:this.vertexColors=t.vertexColors),t.size!==void 0&&(this.size=t.size),t.sizeAttenuation!==void 0&&(this.sizeAttenuation=t.sizeAttenuation),t.map!==void 0&&(this.map=e[t.map]||null),t.matcap!==void 0&&(this.matcap=e[t.matcap]||null),t.alphaMap!==void 0&&(this.alphaMap=e[t.alphaMap]||null),t.bumpMap!==void 0&&(this.bumpMap=e[t.bumpMap]||null),t.bumpScale!==void 0&&(this.bumpScale=t.bumpScale),t.normalMap!==void 0&&(this.normalMap=e[t.normalMap]||null),t.normalMapType!==void 0&&(this.normalMapType=t.normalMapType),t.normalScale!==void 0){let n=t.normalScale;Array.isArray(n)===!1&&(n=[n,n]),this.normalScale=new dt().fromArray(n)}return t.displacementMap!==void 0&&(this.displacementMap=e[t.displacementMap]||null),t.displacementScale!==void 0&&(this.displacementScale=t.displacementScale),t.displacementBias!==void 0&&(this.displacementBias=t.displacementBias),t.roughnessMap!==void 0&&(this.roughnessMap=e[t.roughnessMap]||null),t.metalnessMap!==void 0&&(this.metalnessMap=e[t.metalnessMap]||null),t.emissiveMap!==void 0&&(this.emissiveMap=e[t.emissiveMap]||null),t.emissiveIntensity!==void 0&&(this.emissiveIntensity=t.emissiveIntensity),t.specularMap!==void 0&&(this.specularMap=e[t.specularMap]||null),t.specularIntensityMap!==void 0&&(this.specularIntensityMap=e[t.specularIntensityMap]||null),t.specularColorMap!==void 0&&(this.specularColorMap=e[t.specularColorMap]||null),t.envMap!==void 0&&(this.envMap=e[t.envMap]||null),t.envMapRotation!==void 0&&this.envMapRotation.fromArray(t.envMapRotation),t.envMapIntensity!==void 0&&(this.envMapIntensity=t.envMapIntensity),t.reflectivity!==void 0&&(this.reflectivity=t.reflectivity),t.refractionRatio!==void 0&&(this.refractionRatio=t.refractionRatio),t.lightMap!==void 0&&(this.lightMap=e[t.lightMap]||null),t.lightMapIntensity!==void 0&&(this.lightMapIntensity=t.lightMapIntensity),t.aoMap!==void 0&&(this.aoMap=e[t.aoMap]||null),t.aoMapIntensity!==void 0&&(this.aoMapIntensity=t.aoMapIntensity),t.gradientMap!==void 0&&(this.gradientMap=e[t.gradientMap]||null),t.clearcoatMap!==void 0&&(this.clearcoatMap=e[t.clearcoatMap]||null),t.clearcoatRoughnessMap!==void 0&&(this.clearcoatRoughnessMap=e[t.clearcoatRoughnessMap]||null),t.clearcoatNormalMap!==void 0&&(this.clearcoatNormalMap=e[t.clearcoatNormalMap]||null),t.clearcoatNormalScale!==void 0&&(this.clearcoatNormalScale=new dt().fromArray(t.clearcoatNormalScale)),t.diffuseRoughnessMap!==void 0&&(this.diffuseRoughnessMap=e[t.diffuseRoughnessMap]||null),t.iridescenceMap!==void 0&&(this.iridescenceMap=e[t.iridescenceMap]||null),t.iridescenceThicknessMap!==void 0&&(this.iridescenceThicknessMap=e[t.iridescenceThicknessMap]||null),t.transmissionMap!==void 0&&(this.transmissionMap=e[t.transmissionMap]||null),t.thicknessMap!==void 0&&(this.thicknessMap=e[t.thicknessMap]||null),t.anisotropyMap!==void 0&&(this.anisotropyMap=e[t.anisotropyMap]||null),t.sheenColorMap!==void 0&&(this.sheenColorMap=e[t.sheenColorMap]||null),t.sheenRoughnessMap!==void 0&&(this.sheenRoughnessMap=e[t.sheenRoughnessMap]||null),this}clone(){return new this.constructor().copy(this)}copy(t){this.name=t.name,this.blending=t.blending,this.side=t.side,this.vertexColors=t.vertexColors,this.opacity=t.opacity,this.transparent=t.transparent,this.blendSrc=t.blendSrc,this.blendDst=t.blendDst,this.blendEquation=t.blendEquation,this.blendSrcAlpha=t.blendSrcAlpha,this.blendDstAlpha=t.blendDstAlpha,this.blendEquationAlpha=t.blendEquationAlpha,this.blendColor.copy(t.blendColor),this.blendAlpha=t.blendAlpha,this.depthFunc=t.depthFunc,this.depthTest=t.depthTest,this.depthWrite=t.depthWrite,this.stencilWriteMask=t.stencilWriteMask,this.stencilFunc=t.stencilFunc,this.stencilRef=t.stencilRef,this.stencilFuncMask=t.stencilFuncMask,this.stencilFail=t.stencilFail,this.stencilZFail=t.stencilZFail,this.stencilZPass=t.stencilZPass,this.stencilWrite=t.stencilWrite;let e=t.clippingPlanes,n=null;if(e!==null){let s=e.length;n=new Array(s);for(let r=0;r!==s;++r)n[r]=e[r].clone()}return this.clippingPlanes=n,this.clipIntersection=t.clipIntersection,this.clipShadows=t.clipShadows,this.shadowSide=t.shadowSide,this.colorWrite=t.colorWrite,this.precision=t.precision,this.polygonOffset=t.polygonOffset,this.polygonOffsetFactor=t.polygonOffsetFactor,this.polygonOffsetUnits=t.polygonOffsetUnits,this.dithering=t.dithering,this.alphaTest=t.alphaTest,this.alphaHash=t.alphaHash,this.alphaToCoverage=t.alphaToCoverage,this.premultipliedAlpha=t.premultipliedAlpha,this.forceSinglePass=t.forceSinglePass,this.allowOverride=t.allowOverride,this.visible=t.visible,this.toneMapped=t.toneMapped,this.userData=JSON.parse(JSON.stringify(t.userData)),this}dispose(){this.dispatchEvent({type:"dispose"})}set needsUpdate(t){t===!0&&this.version++}},Ps=class extends oi{constructor(t){super(),this.isSpriteMaterial=!0,this.type="SpriteMaterial",this.color=new qt(16777215),this.map=null,this.alphaMap=null,this.rotation=0,this.sizeAttenuation=!0,this.transparent=!0,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.alphaMap=t.alphaMap,this.rotation=t.rotation,this.sizeAttenuation=t.sizeAttenuation,this.fog=t.fog,this}},ms,rr=new B,gs=new B,xs=new B,_s=new dt,ar=new dt,bd=new pe,ba=new B,or=new B,Ea=new B,fu=new dt,dc=new dt,pu=new dt,Er=class extends $e{constructor(t=new Ps){if(super(),this.isSprite=!0,this.type="Sprite",ms===void 0){ms=new Be;let e=new Float32Array([-.5,-.5,0,0,0,.5,-.5,0,1,0,.5,.5,0,1,1,-.5,.5,0,0,1]),n=new oo(e,5);ms.setIndex([0,1,2,0,2,3]),ms.setAttribute("position",new br(n,3,0,!1)),ms.setAttribute("uv",new br(n,2,3,!1))}this.geometry=ms,this.material=t,this.center=new dt(.5,.5),this.count=1}intersectsFrustum(t){return t.intersectsSprite(this)}raycast(t,e){t.camera===null&&Wt('Sprite: "Raycaster.camera" needs to be set in order to raycast against sprites.'),gs.setFromMatrixScale(this.matrixWorld),bd.copy(t.camera.matrixWorld),this.modelViewMatrix.multiplyMatrices(t.camera.matrixWorldInverse,this.matrixWorld),xs.setFromMatrixPosition(this.modelViewMatrix),t.camera.isPerspectiveCamera&&this.material.sizeAttenuation===!1&&gs.multiplyScalar(-xs.z);let n=this.material.rotation,s,r;n!==0&&(r=Math.cos(n),s=Math.sin(n));let a=this.center;Ta(ba.set(-.5,-.5,0),xs,a,gs,s,r),Ta(or.set(.5,-.5,0),xs,a,gs,s,r),Ta(Ea.set(.5,.5,0),xs,a,gs,s,r),fu.set(0,0),dc.set(1,0),pu.set(1,1);let o=t.ray.intersectTriangle(ba,or,Ea,!1,rr);if(o===null&&(Ta(or.set(-.5,.5,0),xs,a,gs,s,r),dc.set(0,1),o=t.ray.intersectTriangle(ba,Ea,or,!1,rr),o===null))return;let l=t.ray.origin.distanceTo(rr);l<t.near||l>t.far||e.push({distance:l,point:rr.clone(),uv:Is.getInterpolation(rr,ba,or,Ea,fu,dc,pu,new dt),face:null,object:this})}copy(t,e){return super.copy(t,e),t.center!==void 0&&this.center.copy(t.center),this.material=t.material,this.count=t.count,this}toJSON(t){let e=super.toJSON(t);return e.object.center=this.center.toArray(),e.object.count=this.count,e}};function Ta(i,t,e,n,s,r){_s.subVectors(i,e).addScalar(.5).multiply(n),s!==void 0?(ar.x=r*_s.x-s*_s.y,ar.y=s*_s.x+r*_s.y):ar.copy(_s),i.copy(t),i.x+=ar.x,i.y+=ar.y,i.applyMatrix4(bd)}var si=new B,fc=new B,wa=new B,Aa=new B,Tr=class{constructor(t=new B,e=new B(0,0,-1)){this.origin=t,this.direction=e}set(t,e){return this.origin.copy(t),this.direction.copy(e),this}copy(t){return this.origin.copy(t.origin),this.direction.copy(t.direction),this}at(t,e){return e.copy(this.origin).addScaledVector(this.direction,t)}lookAt(t){return this.direction.copy(t).sub(this.origin).normalize(),this}recast(t){return this.origin.copy(this.at(t,si)),this}closestPointToPoint(t,e){e.subVectors(t,this.origin);let n=e.dot(this.direction);return n<0?e.copy(this.origin):e.copy(this.origin).addScaledVector(this.direction,n)}distanceToPoint(t){return Math.sqrt(this.distanceSqToPoint(t))}distanceSqToPoint(t){let e=si.subVectors(t,this.origin).dot(this.direction);return e<0?this.origin.distanceToSquared(t):(si.copy(this.origin).addScaledVector(this.direction,e),si.distanceToSquared(t))}distanceSqToSegment(t,e,n,s){fc.copy(t).add(e).multiplyScalar(.5),wa.copy(e).sub(t).normalize(),Aa.copy(this.origin).sub(fc);let r=t.distanceTo(e)*.5,a=-this.direction.dot(wa),o=Aa.dot(this.direction),l=-Aa.dot(wa),c=Aa.lengthSq(),h=Math.abs(1-a*a),u,d,f,x;if(h>0)if(u=a*l-o,d=a*o-l,x=r*h,u>=0)if(d>=-x)if(d<=x){let _=1/h;u*=_,d*=_,f=u*(u+a*d+2*o)+d*(a*u+d+2*l)+c}else d=r,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*l)+c;else d=-r,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*l)+c;else d<=-x?(u=Math.max(0,-(-a*r+o)),d=u>0?-r:Math.min(Math.max(-r,-l),r),f=-u*u+d*(d+2*l)+c):d<=x?(u=0,d=Math.min(Math.max(-r,-l),r),f=d*(d+2*l)+c):(u=Math.max(0,-(a*r+o)),d=u>0?r:Math.min(Math.max(-r,-l),r),f=-u*u+d*(d+2*l)+c);else d=a>0?-r:r,u=Math.max(0,-(a*d+o)),f=-u*u+d*(d+2*l)+c;return n&&n.copy(this.origin).addScaledVector(this.direction,u),s&&s.copy(fc).addScaledVector(wa,d),f}intersectSphere(t,e){if(t.radius<0)return null;si.subVectors(t.center,this.origin);let n=si.dot(this.direction),s=si.dot(si)-n*n,r=t.radius*t.radius;if(s>r)return null;let a=Math.sqrt(r-s),o=n-a,l=n+a;return l<0?null:o<0?this.at(l,e):this.at(o,e)}intersectsSphere(t){return t.radius<0?!1:this.distanceSqToPoint(t.center)<=t.radius*t.radius}distanceToPlane(t){let e=t.normal.dot(this.direction);if(e===0)return t.distanceToPoint(this.origin)===0?0:null;let n=-(this.origin.dot(t.normal)+t.constant)/e;return n>=0?n:null}intersectPlane(t,e){let n=this.distanceToPlane(t);return n===null?null:this.at(n,e)}intersectsPlane(t){let e=t.distanceToPoint(this.origin);return e===0||t.normal.dot(this.direction)*e<0}intersectBox(t,e){let n,s,r,a,o,l,c=1/this.direction.x,h=1/this.direction.y,u=1/this.direction.z,d=this.origin;return c>=0?(n=(t.min.x-d.x)*c,s=(t.max.x-d.x)*c):(n=(t.max.x-d.x)*c,s=(t.min.x-d.x)*c),h>=0?(r=(t.min.y-d.y)*h,a=(t.max.y-d.y)*h):(r=(t.max.y-d.y)*h,a=(t.min.y-d.y)*h),n>a||r>s||((r>n||isNaN(n))&&(n=r),(a<s||isNaN(s))&&(s=a),u>=0?(o=(t.min.z-d.z)*u,l=(t.max.z-d.z)*u):(o=(t.max.z-d.z)*u,l=(t.min.z-d.z)*u),n>l||o>s)||((o>n||n!==n)&&(n=o),(l<s||s!==s)&&(s=l),s<0)?null:this.at(n>=0?n:s,e)}intersectsBox(t){return this.intersectBox(t,si)!==null}intersectTriangle(t,e,n,s,r){let a=this.origin,o=this.direction,l=o.x,c=o.y,h=o.z,u=t.x-a.x,d=t.y-a.y,f=t.z-a.z,x=e.x-a.x,_=e.y-a.y,p=e.z-a.z,g=n.x-a.x,S=n.y-a.y,b=n.z-a.z,y=Math.abs(l),w=Math.abs(c),v=Math.abs(h),m,T,I,R,U,H,L,k,G,$,q,it;if(y>=w&&y>=v?(I=l,H=u,G=x,it=g,l>=0?(m=c,T=h,R=d,U=f,L=_,k=p,$=S,q=b):(m=h,T=c,R=f,U=d,L=p,k=_,$=b,q=S)):w>=v?(I=c,H=d,G=_,it=S,c>=0?(m=h,T=l,R=f,U=u,L=p,k=x,$=b,q=g):(m=l,T=h,R=u,U=f,L=x,k=p,$=g,q=b)):(I=h,H=f,G=p,it=b,h>=0?(m=l,T=c,R=u,U=d,L=x,k=_,$=g,q=S):(m=c,T=l,R=d,U=u,L=_,k=x,$=S,q=g)),I===0)return null;let Z=m/I,at=T/I,gt=1/I,D=R-Z*H,ot=U-at*H,X=L-Z*G,ut=k-at*G,xt=$-Z*it,Pt=q-at*it,pt=xt*ut-Pt*X,Bt=D*Pt-ot*xt,de=X*ot-ut*D;if(s){if(pt<0||Bt<0||de<0)return null}else if((pt<0||Bt<0||de<0)&&(pt>0||Bt>0||de>0))return null;let Gt=pt+Bt+de;if(Gt===0)return null;let jt=gt*(pt*H+Bt*G+de*it);return(Gt>0?jt<0:jt>0)?null:this.at(jt/Gt,r)}applyMatrix4(t){return this.origin.applyMatrix4(t),this.direction.transformDirection(t),this}equals(t){return t.origin.equals(this.origin)&&t.direction.equals(this.direction)}clone(){return new this.constructor().copy(this)}},_n=class extends oi{constructor(t){super(),this.isMeshBasicMaterial=!0,this.type="MeshBasicMaterial",this.color=new qt(16777215),this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.specularMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new ai,this.combine=Bc,this.reflectivity=1,this.refractionRatio=.98,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.color.copy(t.color),this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.specularMap=t.specularMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.combine=t.combine,this.reflectivity=t.reflectivity,this.refractionRatio=t.refractionRatio,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.fog=t.fog,this}},mu=new pe,Vi=new Tr,Ra=new Si,gu=new B,Ca=new B,Ia=new B,Pa=new B,xu=new B,_u=new B,yu=new B,La=new dt,Da=new dt,Na=new dt,pc=new Ae,Ua=new Ae,vu=new B,Fa=new B,Mt=class extends $e{constructor(t=new Be,e=new _n){super(),this.isMesh=!0,this.type="Mesh",this.geometry=t,this.material=e,this.morphTargetDictionary=void 0,this.morphTargetInfluences=void 0,this.count=1,this.updateMorphTargets()}copy(t,e){return super.copy(t,e),t.morphTargetInfluences!==void 0?this.morphTargetInfluences=t.morphTargetInfluences.slice():this.morphTargetInfluences=void 0,t.morphTargetDictionary!==void 0?this.morphTargetDictionary=Object.assign({},t.morphTargetDictionary):this.morphTargetDictionary=void 0,this.material=Array.isArray(t.material)?t.material.slice():t.material,this.geometry=t.geometry,this.count=t.count,this}updateMorphTargets(){let e=this.geometry.morphAttributes,n=Object.keys(e);if(n.length>0){let s=e[n[0]];if(s!==void 0){this.morphTargetInfluences=[],this.morphTargetDictionary={};for(let r=0,a=s.length;r<a;r++){let o=s[r].name||String(r);this.morphTargetInfluences.push(0),this.morphTargetDictionary[o]=r}}}}getVertexPosition(t,e){return this.getVertexAttribute("position",t,e)}getVertexAttribute(t,e,n){let s=this.geometry,r=s.attributes[t],a=s.morphAttributes[t],o=s.morphTargetsRelative;n.fromBufferAttribute(r,e);let l=this.morphTargetInfluences;if(a&&l){Ua.setScalar(0);for(let c=0,h=a.length;c<h;c++){let u=l[c];u!==0&&(pc.fromBufferAttribute(a[c],e),o?Ua.addScaledVector(pc,u):Ua.addScaledVector(pc.sub(n),u))}n.add(Ua)}return n}intersectsFrustum(t){return t.intersectsObject(this)}raycast(t,e){let n=this.geometry,s=this.material,r=this.matrixWorld;s!==void 0&&(n.boundingSphere===null&&n.computeBoundingSphere(),Ra.copy(n.boundingSphere),Ra.applyMatrix4(r),Vi.copy(t.ray).recast(t.near),!(Ra.containsPoint(Vi.origin)===!1&&(Vi.intersectSphere(Ra,gu)===null||Vi.origin.distanceToSquared(gu)>(t.far-t.near)**2))&&(mu.copy(r).invert(),Vi.copy(t.ray).applyMatrix4(mu),!(n.boundingBox!==null&&Vi.intersectsBox(n.boundingBox)===!1)&&this._computeIntersections(t,e,Vi)))}_computeIntersections(t,e,n){let s,r=this.geometry,a=this.material,o=r.index,l=r.attributes.position,c=r.attributes.uv,h=r.attributes.uv1,u=r.attributes.normal,d=r.groups,f=r.drawRange;if(o!==null)if(Array.isArray(a))for(let x=0,_=d.length;x<_;x++){let p=d[x],g=a[p.materialIndex],S=Math.max(p.start,f.start),b=Math.min(o.count,Math.min(p.start+p.count,f.start+f.count));for(let y=S,w=b;y<w;y+=3){let v=o.getX(y),m=o.getX(y+1),T=o.getX(y+2);s=Oa(this,g,t,n,c,h,u,v,m,T),s&&(s.faceIndex=Math.floor(y/3),s.face.materialIndex=p.materialIndex,e.push(s))}}else{let x=Math.max(0,f.start),_=Math.min(o.count,f.start+f.count);for(let p=x,g=_;p<g;p+=3){let S=o.getX(p),b=o.getX(p+1),y=o.getX(p+2);s=Oa(this,a,t,n,c,h,u,S,b,y),s&&(s.faceIndex=Math.floor(p/3),e.push(s))}}else if(l!==void 0)if(Array.isArray(a))for(let x=0,_=d.length;x<_;x++){let p=d[x],g=a[p.materialIndex],S=Math.max(p.start,f.start),b=Math.min(l.count,Math.min(p.start+p.count,f.start+f.count));for(let y=S,w=b;y<w;y+=3){let v=y,m=y+1,T=y+2;s=Oa(this,g,t,n,c,h,u,v,m,T),s&&(s.faceIndex=Math.floor(y/3),s.face.materialIndex=p.materialIndex,e.push(s))}}else{let x=Math.max(0,f.start),_=Math.min(l.count,f.start+f.count);for(let p=x,g=_;p<g;p+=3){let S=p,b=p+1,y=p+2;s=Oa(this,a,t,n,c,h,u,S,b,y),s&&(s.faceIndex=Math.floor(p/3),e.push(s))}}}};function rp(i,t,e,n,s,r,a,o){let l;if(t.side===un?l=n.intersectTriangle(a,r,s,!0,o):l=n.intersectTriangle(s,r,a,t.side===Ci,o),l===null)return null;Fa.copy(o),Fa.applyMatrix4(i.matrixWorld);let c=e.ray.origin.distanceTo(Fa);return c<e.near||c>e.far?null:{distance:c,point:Fa.clone(),object:i}}function Oa(i,t,e,n,s,r,a,o,l,c){i.getVertexAttribute("position",o,Ca),i.getVertexAttribute("position",l,Ia),i.getVertexAttribute("position",c,Pa);let h=rp(i,t,e,n,Ca,Ia,Pa,vu);if(h){let u=new B;Is.getBarycoord(vu,Ca,Ia,Pa,u),s&&(i.getVertexAttribute("uv",o,La),i.getVertexAttribute("uv",l,Da),i.getVertexAttribute("uv",c,Na),h.uv=new dt().addScaledVector(La,u.x).addScaledVector(Da,u.y).addScaledVector(Na,u.z)),r&&(i.getVertexAttribute("uv1",o,La),i.getVertexAttribute("uv1",l,Da),i.getVertexAttribute("uv1",c,Na),h.uv1=new dt().addScaledVector(La,u.x).addScaledVector(Da,u.y).addScaledVector(Na,u.z)),a&&(i.getVertexAttribute("normal",o,xu),i.getVertexAttribute("normal",l,_u),i.getVertexAttribute("normal",c,yu),h.normal=new B().addScaledVector(xu,u.x).addScaledVector(_u,u.y).addScaledVector(yu,u.z),h.normal.dot(n.direction)>0&&h.normal.multiplyScalar(-1));let d={a:o,b:l,c,normal:new B,materialIndex:0};Is.getNormal(Ca,Ia,Pa,d.normal),h.face=d,h.barycoord=u}return h}var wr=class extends hn{constructor(t=null,e=1,n=1,s,r,a,o,l,c=De,h=De,u,d){super(null,a,o,l,c,h,s,r,u,d),this.isDataTexture=!0,this.image={data:t,width:e,height:n},this.generateMipmaps=!1,this.flipY=!1,this.unpackAlignment=1}};var Ar=class extends we{constructor(t,e,n,s=1){super(t,e,n),this.isInstancedBufferAttribute=!0,this.meshPerAttribute=s}copy(t){return super.copy(t),this.meshPerAttribute=t.meshPerAttribute,this}toJSON(){let t=super.toJSON();return t.meshPerAttribute=this.meshPerAttribute,t.isInstancedBufferAttribute=!0,t}},ys=new pe,Mu=new pe,Ba=[],Su=new Yn,ap=new pe,lr=new Mt,cr=new Si,Ls=class extends Mt{constructor(t,e,n){super(t,e),this.isInstancedMesh=!0,this.instanceMatrix=new Ar(new Float32Array(n*16),16),this.instanceColor=null,this.morphTexture=null,this.previousMorphTexture=null,this.count=n,this.boundingBox=null,this.boundingSphere=null;for(let s=0;s<n;s++)this.setMatrixAt(s,ap)}computeBoundingBox(){let t=this.geometry,e=this.count;this.boundingBox===null&&(this.boundingBox=new Yn),t.boundingBox===null&&t.computeBoundingBox(),this.boundingBox.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,ys),Su.copy(t.boundingBox).applyMatrix4(ys),this.boundingBox.union(Su)}computeBoundingSphere(){let t=this.geometry,e=this.count;this.boundingSphere===null&&(this.boundingSphere=new Si),t.boundingSphere===null&&t.computeBoundingSphere(),this.boundingSphere.makeEmpty();for(let n=0;n<e;n++)this.getMatrixAt(n,ys),cr.copy(t.boundingSphere).applyMatrix4(ys),this.boundingSphere.union(cr)}copy(t,e){return super.copy(t,e),this.instanceMatrix.copy(t.instanceMatrix),this.morphTexture=t.morphTexture!==null?t.morphTexture.clone():null,this.instanceColor=t.instanceColor!==null?t.instanceColor.clone():null,this.count=t.count,this.boundingBox=t.boundingBox!==null?t.boundingBox.clone():null,this.boundingSphere=t.boundingSphere!==null?t.boundingSphere.clone():null,this}getColorAt(t,e){return this.instanceColor===null?e.setRGB(1,1,1):e.fromArray(this.instanceColor.array,t*3)}getMatrixAt(t,e){return e.fromArray(this.instanceMatrix.array,t*16)}getMorphAt(t,e){let n=e.morphTargetInfluences,s=this.morphTexture.source.data.data,r=n.length+1,a=t*r+1;for(let o=0;o<n.length;o++)n[o]=s[a+o]}raycast(t,e){let n=this.matrixWorld,s=this.count;if(lr.geometry=this.geometry,lr.material=this.material,lr.material!==void 0&&(this.boundingSphere===null&&this.computeBoundingSphere(),cr.copy(this.boundingSphere),cr.applyMatrix4(n),t.ray.intersectsSphere(cr)!==!1))for(let r=0;r<s;r++){this.getMatrixAt(r,ys),Mu.multiplyMatrices(n,ys),lr.matrixWorld=Mu,lr.raycast(t,Ba);for(let a=0,o=Ba.length;a<o;a++){let l=Ba[a];l.instanceId=r,l.object=this,e.push(l)}Ba.length=0}}setColorAt(t,e){return this.instanceColor===null&&(this.instanceColor=new Ar(new Float32Array(this.instanceMatrix.count*3).fill(1),3)),e.toArray(this.instanceColor.array,t*3),this}setMatrixAt(t,e){return e.toArray(this.instanceMatrix.array,t*16),this}setMorphAt(t,e){let n=e.morphTargetInfluences,s=n.length+1;this.morphTexture===null&&(this.morphTexture=new wr(new Float32Array(s*this.count),s,this.count,Uo,Mn));let r=this.morphTexture.source.data.data,a=0;for(let c=0;c<n.length;c++)a+=n[c];let o=this.geometry.morphTargetsRelative?1:1-a,l=s*t;return r[l]=o,r.set(n,l+1),this}updateMorphTargets(){}dispose(){super.dispose(),this.instanceMatrix.dispose(),this.instanceColor!==null&&this.instanceColor.dispose(),this.morphTexture!==null&&(this.morphTexture.dispose(),this.morphTexture=null),this.previousMorphTexture!==null&&(this.previousMorphTexture.dispose(),this.previousMorphTexture=null)}},Wi=new Si,op=new dt(.5,.5),ka=new B,bi=class{constructor(t=new Nn,e=new Nn,n=new Nn,s=new Nn,r=new Nn,a=new Nn){this.planes=[t,e,n,s,r,a]}set(t,e,n,s,r,a){let o=this.planes;return o[0].copy(t),o[1].copy(e),o[2].copy(n),o[3].copy(s),o[4].copy(r),o[5].copy(a),this}copy(t){let e=this.planes;for(let n=0;n<6;n++)e[n].copy(t.planes[n]);return this}setFromProjectionMatrix(t,e=En,n=!1){let s=this.planes,r=t.elements,a=r[0],o=r[1],l=r[2],c=r[3],h=r[4],u=r[5],d=r[6],f=r[7],x=r[8],_=r[9],p=r[10],g=r[11],S=r[12],b=r[13],y=r[14],w=r[15];if(s[0].setComponents(c-a,f-h,g-x,w-S).normalize(),s[1].setComponents(c+a,f+h,g+x,w+S).normalize(),s[2].setComponents(c+o,f+u,g+_,w+b).normalize(),s[3].setComponents(c-o,f-u,g-_,w-b).normalize(),n)s[4].setComponents(l,d,p,y).normalize(),s[5].setComponents(c-l,f-d,g-p,w-y).normalize();else if(s[4].setComponents(c-l,f-d,g-p,w-y).normalize(),e===En)s[5].setComponents(c+l,f+d,g+p,w+y).normalize();else if(e===Ts)s[5].setComponents(l,d,p,y).normalize();else throw new Error("THREE.Frustum.setFromProjectionMatrix(): Invalid coordinate system: "+e);return this}intersectsObject(t){if(t.boundingSphere!==void 0)t.boundingSphere===null&&t.computeBoundingSphere(),Wi.copy(t.boundingSphere).applyMatrix4(t.matrixWorld);else{let e=t.geometry;e.boundingSphere===null&&e.computeBoundingSphere(),Wi.copy(e.boundingSphere).applyMatrix4(t.matrixWorld)}return this.intersectsSphere(Wi)}intersectsSprite(t){Wi.center.set(0,0,0);let e=op.distanceTo(t.center);return Wi.radius=.7071067811865476+e,Wi.applyMatrix4(t.matrixWorld),this.intersectsSphere(Wi)}intersectsSphere(t){let e=this.planes,n=t.center,s=-t.radius;for(let r=0;r<6;r++)if(e[r].distanceToPoint(n)<s)return!1;return!0}intersectsBox(t){let e=this.planes;for(let n=0;n<6;n++){let s=e[n];if(ka.x=s.normal.x>0?t.max.x:t.min.x,ka.y=s.normal.y>0?t.max.y:t.min.y,ka.z=s.normal.z>0?t.max.z:t.min.z,s.distanceToPoint(ka)<0)return!1}return!0}containsPoint(t){let e=this.planes;for(let n=0;n<6;n++)if(e[n].distanceToPoint(t)<0)return!1;return!0}clone(){return new this.constructor().copy(this)}},bu=new pe,lo=class i{constructor(){this.coordinateSystem=En,this._frustums=[],this._count=0}setFromArrayCamera(t){let e=t.cameras,n=this._frustums;for(let s=0;s<e.length;s++){let r=e[s];bu.multiplyMatrices(r.projectionMatrix,r.matrixWorldInverse),n[s]===void 0&&(n[s]=new bi),n[s].setFromProjectionMatrix(bu,r.coordinateSystem,r.reversedDepth)}return this._count=e.length,this}getFrustum(t){return this._frustums[t]}intersectsObject(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsObject(t))return!0;return!1}intersectsSprite(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsSprite(t))return!0;return!1}intersectsSphere(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsSphere(t))return!0;return!1}intersectsBox(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].intersectsBox(t))return!0;return!1}containsPoint(t){let e=this._frustums;for(let n=0;n<this._count;n++)if(e[n].containsPoint(t))return!0;return!1}copy(t){this.coordinateSystem=t.coordinateSystem;let e=this._frustums,n=t._frustums;for(let s=0;s<t._count;s++)e[s]===void 0&&(e[s]=new bi),e[s].copy(n[s]);return this._count=t._count,this}clone(){return new i().copy(this)}};var Rr=class extends hn{constructor(t=[],e=ci,n,s,r,a,o,l,c,h){super(t,e,n,s,r,a,o,l,c,h),this.isCubeTexture=!0,this.flipY=!1}get images(){return this.image}set images(t){this.image=t}},wn=class extends hn{constructor(t,e,n,s,r,a,o,l,c){super(t,e,n,s,r,a,o,l,c),this.isCanvasTexture=!0,this.needsUpdate=!0}};var li=class extends hn{constructor(t,e,n=Un,s,r,a,o=De,l=De,c,h=Wn,u=1){if(h!==Wn&&h!==Jn)throw new Error("THREE.DepthTexture: format must be either THREE.DepthFormat or THREE.DepthStencilFormat");let d={width:t,height:e,depth:u};super(d,s,r,a,o,l,h,n,c),this.isDepthTexture=!0,this.flipY=!1,this.generateMipmaps=!1,this.compareFunction=null}copy(t){return super.copy(t),this.source=new As(Object.assign({},t.image)),this.compareFunction=t.compareFunction,this}toJSON(t){let e=super.toJSON(t);return e.compareFunction=this.compareFunction,e}},Cr=class extends li{constructor(t,e=Un,n=ci,s,r,a=De,o=De,l,c=Wn){let h={width:t,height:t,depth:1},u=[h,h,h,h,h,h];super(t,t,e,n,s,r,a,o,l,c),this.image=u,this.isCubeDepthTexture=!0,this.isCubeTexture=!0}get images(){return this.image}set images(t){this.image=t}},Ir=class extends hn{constructor(t=null){super(),this.sourceTexture=t,this.isExternalTexture=!0}copy(t){return super.copy(t),this.sourceTexture=t.sourceTexture,this}},Ze=class i extends Be{constructor(t=1,e=1,n=1,s=1,r=1,a=1){super(),this.type="BoxGeometry",this.parameters={width:t,height:e,depth:n,widthSegments:s,heightSegments:r,depthSegments:a};let o=this;s=Math.floor(s),r=Math.floor(r),a=Math.floor(a);let l=[],c=[],h=[],u=[],d=0,f=0;x("z","y","x",-1,-1,n,e,t,a,r,0),x("z","y","x",1,-1,n,e,-t,a,r,1),x("x","z","y",1,1,t,n,e,s,a,2),x("x","z","y",1,-1,t,n,-e,s,a,3),x("x","y","z",1,-1,t,e,n,s,r,4),x("x","y","z",-1,-1,t,e,-n,s,r,5),this.setIndex(l),this.setAttribute("position",new he(c,3)),this.setAttribute("normal",new he(h,3)),this.setAttribute("uv",new he(u,2));function x(_,p,g,S,b,y,w,v,m,T,I){let R=y/m,U=w/T,H=y/2,L=w/2,k=v/2,G=m+1,$=T+1,q=0,it=0,Z=new B;for(let at=0;at<$;at++){let gt=at*U-L;for(let D=0;D<G;D++){let ot=D*R-H;Z[_]=ot*S,Z[p]=gt*b,Z[g]=k,c.push(Z.x,Z.y,Z.z),Z[_]=0,Z[p]=0,Z[g]=v>0?1:-1,h.push(Z.x,Z.y,Z.z),u.push(D/m),u.push(1-at/T),q+=1}}for(let at=0;at<T;at++)for(let gt=0;gt<m;gt++){let D=d+gt+G*at,ot=d+gt+G*(at+1),X=d+(gt+1)+G*(at+1),ut=d+(gt+1)+G*at;l.push(D,ot,ut),l.push(ot,X,ut),it+=6}o.addGroup(f,it,I),f+=it,d+=q}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.width,t.height,t.depth,t.widthSegments,t.heightSegments,t.depthSegments)}},Pr=class i extends Be{constructor(t=1,e=1,n=4,s=8,r=1){super(),this.type="CapsuleGeometry",this.parameters={radius:t,height:e,capSegments:n,radialSegments:s,heightSegments:r},e=Math.max(0,e),n=Math.max(1,Math.floor(n)),s=Math.max(3,Math.floor(s)),r=Math.max(1,Math.floor(r));let a=[],o=[],l=[],c=[],h=e/2,u=Math.PI/2*t,d=e,f=2*u+d,x=n*2+r,_=s+1,p=new B,g=new B;for(let S=0;S<=x;S++){let b=0,y=0,w=0,v=0;if(S<=n){let I=S/n,R=I*Math.PI/2;y=-h-t*Math.cos(R),w=t*Math.sin(R),v=-t*Math.cos(R),b=I*u}else if(S<=n+r){let I=(S-n)/r;y=-h+I*e,w=t,v=0,b=u+I*d}else{let I=(S-n-r)/n,R=I*Math.PI/2;y=h+t*Math.sin(R),w=t*Math.cos(R),v=t*Math.sin(R),b=u+d+I*u}let m=Math.max(0,Math.min(1,b/f)),T=0;S===0?T=-.5/s:S===x&&(T=.5/s);for(let I=0;I<=s;I++){let R=I/s,U=R*Math.PI*2,H=Math.sin(U),L=Math.cos(U);g.x=-w*L,g.y=y,g.z=w*H,o.push(g.x,g.y,g.z),p.set(-w*L,v,w*H),p.normalize(),l.push(p.x,p.y,p.z),c.push(R+T,m)}if(S>0){let I=(S-1)*_;for(let R=0;R<s;R++){let U=I+R,H=I+R+1,L=S*_+R,k=S*_+R+1;a.push(U,H,L),a.push(H,k,L)}}}this.setIndex(a),this.setAttribute("position",new he(o,3)),this.setAttribute("normal",new he(l,3)),this.setAttribute("uv",new he(c,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radius,t.height,t.capSegments,t.radialSegments,t.heightSegments)}},qi=class i extends Be{constructor(t=1,e=32,n=0,s=Math.PI*2){super(),this.type="CircleGeometry",this.parameters={radius:t,segments:e,thetaStart:n,thetaLength:s},e=Math.max(3,e);let r=[],a=[],o=[],l=[],c=new B,h=new dt;a.push(0,0,0),o.push(0,0,1),l.push(.5,.5);for(let u=0,d=3;u<=e;u++,d+=3){let f=n+u/e*s;c.x=t*Math.cos(f),c.y=t*Math.sin(f),a.push(c.x,c.y,c.z),o.push(0,0,1),h.x=(a[d]/t+1)/2,h.y=(a[d+1]/t+1)/2,l.push(h.x,h.y)}for(let u=1;u<=e;u++)r.push(u,u+1,0);this.setIndex(r),this.setAttribute("position",new he(a,3)),this.setAttribute("normal",new he(o,3)),this.setAttribute("uv",new he(l,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radius,t.segments,t.thetaStart,t.thetaLength)}},ue=class i extends Be{constructor(t=1,e=1,n=1,s=32,r=1,a=!1,o=0,l=Math.PI*2){super(),this.type="CylinderGeometry",this.parameters={radiusTop:t,radiusBottom:e,height:n,radialSegments:s,heightSegments:r,openEnded:a,thetaStart:o,thetaLength:l};let c=this;s=Math.floor(s),r=Math.floor(r);let h=[],u=[],d=[],f=[],x=0,_=[],p=n/2,g=0;S(),a===!1&&(t>0&&b(!0),e>0&&b(!1)),this.setIndex(h),this.setAttribute("position",new he(u,3)),this.setAttribute("normal",new he(d,3)),this.setAttribute("uv",new he(f,2));function S(){let y=new B,w=new B,v=0,m=(e-t)/n;for(let T=0;T<=r;T++){let I=[],R=T/r,U=R*(e-t)+t;for(let H=0;H<=s;H++){let L=H/s,k=L*l+o,G=Math.sin(k),$=Math.cos(k);w.x=U*G,w.y=-R*n+p,w.z=U*$,u.push(w.x,w.y,w.z),y.set(G,m,$).normalize(),d.push(y.x,y.y,y.z),f.push(L,1-R),I.push(x++)}_.push(I)}for(let T=0;T<s;T++)for(let I=0;I<r;I++){let R=_[I][T],U=_[I+1][T],H=_[I+1][T+1],L=_[I][T+1];(t>0||I!==0)&&(h.push(R,U,L),v+=3),(e>0||I!==r-1)&&(h.push(U,H,L),v+=3)}c.addGroup(g,v,0),g+=v}function b(y){let w=x,v=new dt,m=new B,T=0,I=y===!0?t:e,R=y===!0?1:-1;for(let H=1;H<=s;H++)u.push(0,p*R,0),d.push(0,R,0),f.push(.5,.5),x++;let U=x;for(let H=0;H<=s;H++){let k=H/s*l+o,G=Math.cos(k),$=Math.sin(k);m.x=I*$,m.y=p*R,m.z=I*G,u.push(m.x,m.y,m.z),d.push(0,R,0),v.x=G*.5+.5,v.y=$*.5*R+.5,f.push(v.x,v.y),x++}for(let H=0;H<s;H++){let L=w+H,k=U+H;y===!0?h.push(k,k+1,L):h.push(k+1,k,L),T+=3}c.addGroup(g,T,y===!0?1:2),g+=T}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radiusTop,t.radiusBottom,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}},Ei=class i extends ue{constructor(t=1,e=1,n=32,s=1,r=!1,a=0,o=Math.PI*2){super(0,t,e,n,s,r,a,o),this.type="ConeGeometry",this.parameters={radius:t,height:e,radialSegments:n,heightSegments:s,openEnded:r,thetaStart:a,thetaLength:o}}static fromJSON(t){return new i(t.radius,t.height,t.radialSegments,t.heightSegments,t.openEnded,t.thetaStart,t.thetaLength)}};var yn=class{constructor(){this.type="Curve",this.arcLengthDivisions=200,this.needsUpdate=!1,this.cacheArcLengths=null}getPoint(){$t("Curve: .getPoint() not implemented.")}getPointAt(t,e){let n=this.getUtoTmapping(t);return this.getPoint(n,e)}getPoints(t=5){let e=[];for(let n=0;n<=t;n++)e.push(this.getPoint(n/t));return e}getSpacedPoints(t=5){let e=[];for(let n=0;n<=t;n++)e.push(this.getPointAt(n/t));return e}getLength(){let t=this.getLengths();return t[t.length-1]}getLengths(t=this.arcLengthDivisions){if(this.cacheArcLengths&&this.cacheArcLengths.length===t+1&&!this.needsUpdate)return this.cacheArcLengths;this.needsUpdate=!1;let e=[],n,s=this.getPoint(0),r=0;e.push(0);for(let a=1;a<=t;a++)n=this.getPoint(a/t),r+=n.distanceTo(s),e.push(r),s=n;return this.cacheArcLengths=e,e}updateArcLengths(){this.needsUpdate=!0,this.getLengths()}getUtoTmapping(t,e=null){let n=this.getLengths(),s=0,r=n.length,a;e?a=e:a=t*n[r-1];let o=0,l=r-1,c;for(;o<=l;)if(s=Math.floor(o+(l-o)/2),c=n[s]-a,c<0)o=s+1;else if(c>0)l=s-1;else{l=s;break}if(s=l,n[s]===a)return s/(r-1);let h=n[s],d=n[s+1]-h,f=(a-h)/d;return(s+f)/(r-1)}getTangent(t,e){let s=t-1e-4,r=t+1e-4;s<0&&(s=0),r>1&&(r=1);let a=this.getPoint(s),o=this.getPoint(r),l=e||(a.isVector2?new dt:new B);return l.copy(o).sub(a).normalize(),l}getTangentAt(t,e){let n=this.getUtoTmapping(t);return this.getTangent(n,e)}computeFrenetFrames(t,e=!1){let n=new B,s=[],r=[],a=[],o=new B,l=new pe;for(let f=0;f<=t;f++){let x=f/t;s[f]=this.getTangentAt(x,new B)}r[0]=new B,a[0]=new B;let c=Number.MAX_VALUE,h=Math.abs(s[0].x),u=Math.abs(s[0].y),d=Math.abs(s[0].z);h<=c&&(c=h,n.set(1,0,0)),u<=c&&(c=u,n.set(0,1,0)),d<=c&&n.set(0,0,1),o.crossVectors(s[0],n).normalize(),r[0].crossVectors(s[0],o),a[0].crossVectors(s[0],r[0]);for(let f=1;f<=t;f++){if(r[f]=r[f-1].clone(),a[f]=a[f-1].clone(),o.crossVectors(s[f-1],s[f]),o.length()>Number.EPSILON){o.normalize();let x=Math.acos(se(s[f-1].dot(s[f]),-1,1));r[f].applyMatrix4(l.makeRotationAxis(o,x))}a[f].crossVectors(s[f],r[f])}if(e===!0){let f=Math.acos(se(r[0].dot(r[t]),-1,1));f/=t,s[0].dot(o.crossVectors(r[0],r[t]))>0&&(f=-f);for(let x=1;x<=t;x++)r[x].applyMatrix4(l.makeRotationAxis(s[x],f*x)),a[x].crossVectors(s[x],r[x])}return{tangents:s,normals:r,binormals:a}}clone(){return new this.constructor().copy(this)}copy(t){return this.arcLengthDivisions=t.arcLengthDivisions,this.cacheArcLengths=null,this}toJSON(){let t={metadata:{version:4.7,type:"Curve",generator:"Curve.toJSON"}};return t.arcLengthDivisions=this.arcLengthDivisions,t.type=this.type,t}fromJSON(t){return this.arcLengthDivisions=t.arcLengthDivisions,this.cacheArcLengths=null,this}},Ds=class extends yn{constructor(t=0,e=0,n=1,s=1,r=0,a=Math.PI*2,o=!1,l=0){super(),this.isEllipseCurve=!0,this.type="EllipseCurve",this.aX=t,this.aY=e,this.xRadius=n,this.yRadius=s,this.aStartAngle=r,this.aEndAngle=a,this.aClockwise=o,this.aRotation=l}getPoint(t,e=new dt){let n=e,s=Math.PI*2,r=this.aEndAngle-this.aStartAngle,a=Math.abs(r)<Number.EPSILON;for(;r<0;)r+=s;for(;r>s;)r-=s;r<Number.EPSILON&&(a?r=0:r=s),this.aClockwise===!0&&!a&&(r===s?r=-s:r=r-s);let o=this.aStartAngle+t*r,l=this.aX+this.xRadius*Math.cos(o),c=this.aY+this.yRadius*Math.sin(o);if(this.aRotation!==0){let h=Math.cos(this.aRotation),u=Math.sin(this.aRotation),d=l-this.aX,f=c-this.aY;l=d*h-f*u+this.aX,c=d*u+f*h+this.aY}return n.set(l,c)}copy(t){return super.copy(t),this.aX=t.aX,this.aY=t.aY,this.xRadius=t.xRadius,this.yRadius=t.yRadius,this.aStartAngle=t.aStartAngle,this.aEndAngle=t.aEndAngle,this.aClockwise=t.aClockwise,this.aRotation=t.aRotation,this}toJSON(){let t=super.toJSON();return t.aX=this.aX,t.aY=this.aY,t.xRadius=this.xRadius,t.yRadius=this.yRadius,t.aStartAngle=this.aStartAngle,t.aEndAngle=this.aEndAngle,t.aClockwise=this.aClockwise,t.aRotation=this.aRotation,t}fromJSON(t){return super.fromJSON(t),this.aX=t.aX,this.aY=t.aY,this.xRadius=t.xRadius,this.yRadius=t.yRadius,this.aStartAngle=t.aStartAngle,this.aEndAngle=t.aEndAngle,this.aClockwise=t.aClockwise,this.aRotation=t.aRotation,this}},co=class extends Ds{constructor(t,e,n,s,r,a){super(t,e,n,n,s,r,a),this.isArcCurve=!0,this.type="ArcCurve"}};function sh(){let i=0,t=0,e=0,n=0;function s(r,a,o,l){i=r,t=o,e=-3*r+3*a-2*o-l,n=2*r-2*a+o+l}return{initCatmullRom:function(r,a,o,l,c){s(a,o,c*(o-r),c*(l-a))},initNonuniformCatmullRom:function(r,a,o,l,c,h,u){let d=(a-r)/c-(o-r)/(c+h)+(o-a)/h,f=(o-a)/h-(l-a)/(h+u)+(l-o)/u;d*=h,f*=h,s(a,o,d,f)},calc:function(r){let a=r*r,o=a*r;return i+t*r+e*a+n*o}}}var Eu=new B,Tu=new B,mc=new sh,gc=new sh,xc=new sh,Ns=class extends yn{constructor(t=[],e=!1,n="centripetal",s=.5){super(),this.isCatmullRomCurve3=!0,this.type="CatmullRomCurve3",this.points=t,this.closed=e,this.curveType=n,this.tension=s}getPoint(t,e=new B){let n=e,s=this.points,r=s.length,a=(r-(this.closed?0:1))*t,o=Math.floor(a),l=a-o;this.closed?o+=o>0?0:(Math.floor(Math.abs(o)/r)+1)*r:l===0&&o===r-1&&(o=r-2,l=1);let c,h;this.closed||o>0?c=s[(o-1)%r]:(Tu.subVectors(s[0],s[1]).add(s[0]),c=Tu);let u=s[o%r],d=s[(o+1)%r];if(this.closed||o+2<r?h=s[(o+2)%r]:(Eu.subVectors(s[r-1],s[r-2]).add(s[r-1]),h=Eu),this.curveType==="centripetal"||this.curveType==="chordal"){let f=this.curveType==="chordal"?.5:.25,x=Math.pow(c.distanceToSquared(u),f),_=Math.pow(u.distanceToSquared(d),f),p=Math.pow(d.distanceToSquared(h),f);_<1e-4&&(_=1),x<1e-4&&(x=_),p<1e-4&&(p=_),mc.initNonuniformCatmullRom(c.x,u.x,d.x,h.x,x,_,p),gc.initNonuniformCatmullRom(c.y,u.y,d.y,h.y,x,_,p),xc.initNonuniformCatmullRom(c.z,u.z,d.z,h.z,x,_,p)}else this.curveType==="catmullrom"&&(mc.initCatmullRom(c.x,u.x,d.x,h.x,this.tension),gc.initCatmullRom(c.y,u.y,d.y,h.y,this.tension),xc.initCatmullRom(c.z,u.z,d.z,h.z,this.tension));return n.set(mc.calc(l),gc.calc(l),xc.calc(l)),n}copy(t){super.copy(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(s.clone())}return this.closed=t.closed,this.curveType=t.curveType,this.tension=t.tension,this}toJSON(){let t=super.toJSON();t.points=[];for(let e=0,n=this.points.length;e<n;e++){let s=this.points[e];t.points.push(s.toArray())}return t.closed=this.closed,t.curveType=this.curveType,t.tension=this.tension,t}fromJSON(t){super.fromJSON(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(new B().fromArray(s))}return this.closed=t.closed,this.curveType=t.curveType,this.tension=t.tension,this}};function wu(i,t,e,n,s){let r=(n-t)*.5,a=(s-e)*.5,o=i*i,l=i*o;return(2*e-2*n+r+a)*l+(-3*e+3*n-2*r-a)*o+r*i+e}function lp(i,t){let e=1-i;return e*e*t}function cp(i,t){return 2*(1-i)*i*t}function hp(i,t){return i*i*t}function ur(i,t,e,n){return lp(i,t)+cp(i,e)+hp(i,n)}function up(i,t){let e=1-i;return e*e*e*t}function dp(i,t){let e=1-i;return 3*e*e*i*t}function fp(i,t){return 3*(1-i)*i*i*t}function pp(i,t){return i*i*i*t}function dr(i,t,e,n,s){return up(i,t)+dp(i,e)+fp(i,n)+pp(i,s)}var Lr=class extends yn{constructor(t=new dt,e=new dt,n=new dt,s=new dt){super(),this.isCubicBezierCurve=!0,this.type="CubicBezierCurve",this.v0=t,this.v1=e,this.v2=n,this.v3=s}getPoint(t,e=new dt){let n=e,s=this.v0,r=this.v1,a=this.v2,o=this.v3;return n.set(dr(t,s.x,r.x,a.x,o.x),dr(t,s.y,r.y,a.y,o.y)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this.v3.copy(t.v3),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t.v3=this.v3.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this.v3.fromArray(t.v3),this}},ho=class extends yn{constructor(t=new B,e=new B,n=new B,s=new B){super(),this.isCubicBezierCurve3=!0,this.type="CubicBezierCurve3",this.v0=t,this.v1=e,this.v2=n,this.v3=s}getPoint(t,e=new B){let n=e,s=this.v0,r=this.v1,a=this.v2,o=this.v3;return n.set(dr(t,s.x,r.x,a.x,o.x),dr(t,s.y,r.y,a.y,o.y),dr(t,s.z,r.z,a.z,o.z)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this.v3.copy(t.v3),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t.v3=this.v3.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this.v3.fromArray(t.v3),this}},Dr=class extends yn{constructor(t=new dt,e=new dt){super(),this.isLineCurve=!0,this.type="LineCurve",this.v1=t,this.v2=e}getPoint(t,e=new dt){let n=e;return t===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(t).add(this.v1)),n}getPointAt(t,e){return this.getPoint(t,e)}getTangent(t,e=new dt){return e.subVectors(this.v2,this.v1).normalize()}getTangentAt(t,e){return this.getTangent(t,e)}copy(t){return super.copy(t),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},uo=class extends yn{constructor(t=new B,e=new B){super(),this.isLineCurve3=!0,this.type="LineCurve3",this.v1=t,this.v2=e}getPoint(t,e=new B){let n=e;return t===1?n.copy(this.v2):(n.copy(this.v2).sub(this.v1),n.multiplyScalar(t).add(this.v1)),n}getPointAt(t,e){return this.getPoint(t,e)}getTangent(t,e=new B){return e.subVectors(this.v2,this.v1).normalize()}getTangentAt(t,e){return this.getTangent(t,e)}copy(t){return super.copy(t),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},Nr=class extends yn{constructor(t=new dt,e=new dt,n=new dt){super(),this.isQuadraticBezierCurve=!0,this.type="QuadraticBezierCurve",this.v0=t,this.v1=e,this.v2=n}getPoint(t,e=new dt){let n=e,s=this.v0,r=this.v1,a=this.v2;return n.set(ur(t,s.x,r.x,a.x),ur(t,s.y,r.y,a.y)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},fo=class extends yn{constructor(t=new B,e=new B,n=new B){super(),this.isQuadraticBezierCurve3=!0,this.type="QuadraticBezierCurve3",this.v0=t,this.v1=e,this.v2=n}getPoint(t,e=new B){let n=e,s=this.v0,r=this.v1,a=this.v2;return n.set(ur(t,s.x,r.x,a.x),ur(t,s.y,r.y,a.y),ur(t,s.z,r.z,a.z)),n}copy(t){return super.copy(t),this.v0.copy(t.v0),this.v1.copy(t.v1),this.v2.copy(t.v2),this}toJSON(){let t=super.toJSON();return t.v0=this.v0.toArray(),t.v1=this.v1.toArray(),t.v2=this.v2.toArray(),t}fromJSON(t){return super.fromJSON(t),this.v0.fromArray(t.v0),this.v1.fromArray(t.v1),this.v2.fromArray(t.v2),this}},Ur=class extends yn{constructor(t=[]){super(),this.isSplineCurve=!0,this.type="SplineCurve",this.points=t}getPoint(t,e=new dt){let n=e,s=this.points,r=(s.length-1)*t,a=Math.floor(r),o=r-a,l=s[a===0?a:a-1],c=s[a],h=s[a>s.length-2?s.length-1:a+1],u=s[a>s.length-3?s.length-1:a+2];return n.set(wu(o,l.x,c.x,h.x,u.x),wu(o,l.y,c.y,h.y,u.y)),n}copy(t){super.copy(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(s.clone())}return this}toJSON(){let t=super.toJSON();t.points=[];for(let e=0,n=this.points.length;e<n;e++){let s=this.points[e];t.points.push(s.toArray())}return t}fromJSON(t){super.fromJSON(t),this.points=[];for(let e=0,n=t.points.length;e<n;e++){let s=t.points[e];this.points.push(new dt().fromArray(s))}return this}},bc=Object.freeze({__proto__:null,ArcCurve:co,CatmullRomCurve3:Ns,CubicBezierCurve:Lr,CubicBezierCurve3:ho,EllipseCurve:Ds,LineCurve:Dr,LineCurve3:uo,QuadraticBezierCurve:Nr,QuadraticBezierCurve3:fo,SplineCurve:Ur}),po=class extends yn{constructor(){super(),this.type="CurvePath",this.curves=[],this.autoClose=!1,this.cacheLengths=null}add(t){this.curves.push(t)}closePath(){let t=this.curves[0].getPoint(0),e=this.curves[this.curves.length-1].getPoint(1);if(!t.equals(e)){let n=t.isVector2===!0?"LineCurve":"LineCurve3";this.curves.push(new bc[n](e,t))}return this}getPoint(t,e){let n=t*this.getLength(),s=this.getCurveLengths(),r=0;for(;r<s.length;){if(s[r]>=n){let a=s[r]-n,o=this.curves[r],l=o.getLength(),c=l===0?0:1-a/l;return o.getPointAt(c,e)}r++}return null}getLength(){let t=this.getCurveLengths();return t[t.length-1]}updateArcLengths(){this.needsUpdate=!0,this.cacheLengths=null,this.getCurveLengths()}getCurveLengths(){if(this.cacheLengths&&this.cacheLengths.length===this.curves.length)return this.cacheLengths;let t=[],e=0;for(let n=0,s=this.curves.length;n<s;n++)e+=this.curves[n].getLength(),t.push(e);return this.cacheLengths=t,t}getSpacedPoints(t=40){let e=[];for(let n=0;n<=t;n++)e.push(this.getPoint(n/t));return this.autoClose&&e.push(e[0]),e}getPoints(t=12){let e=[],n;for(let s=0,r=this.curves;s<r.length;s++){let a=r[s],o=a.isEllipseCurve?t*2:a.isLineCurve||a.isLineCurve3?1:a.isSplineCurve?t*a.points.length:t,l=a.getPoints(o);for(let c=0;c<l.length;c++){let h=l[c];n&&n.equals(h)||(e.push(h),n=h)}}return this.autoClose&&e.length>1&&!e[e.length-1].equals(e[0])&&e.push(e[0]),e}copy(t){super.copy(t),this.curves=[];for(let e=0,n=t.curves.length;e<n;e++){let s=t.curves[e];this.curves.push(s.clone())}return this.autoClose=t.autoClose,this.cacheLengths=null,this}toJSON(){let t=super.toJSON();t.autoClose=this.autoClose,t.curves=[];for(let e=0,n=this.curves.length;e<n;e++){let s=this.curves[e];t.curves.push(s.toJSON())}return t}fromJSON(t){super.fromJSON(t),this.autoClose=t.autoClose,this.curves=[];for(let e=0,n=t.curves.length;e<n;e++){let s=t.curves[e];this.curves.push(new bc[s.type]().fromJSON(s))}return this.cacheLengths=null,this}},Fr=class extends po{constructor(t){super(),this.type="Path",this.currentPoint=new dt,t&&this.setFromPoints(t)}setFromPoints(t){this.moveTo(t[0].x,t[0].y);for(let e=1,n=t.length;e<n;e++)this.lineTo(t[e].x,t[e].y);return this}moveTo(t,e){return this.currentPoint.set(t,e),this}lineTo(t,e){let n=new Dr(this.currentPoint.clone(),new dt(t,e));return this.curves.push(n),this.currentPoint.set(t,e),this}quadraticCurveTo(t,e,n,s){let r=new Nr(this.currentPoint.clone(),new dt(t,e),new dt(n,s));return this.curves.push(r),this.currentPoint.set(n,s),this}bezierCurveTo(t,e,n,s,r,a){let o=new Lr(this.currentPoint.clone(),new dt(t,e),new dt(n,s),new dt(r,a));return this.curves.push(o),this.currentPoint.set(r,a),this}splineThru(t){let e=[this.currentPoint.clone()].concat(t),n=new Ur(e);return this.curves.push(n),this.currentPoint.copy(t[t.length-1]),this}arc(t,e,n,s,r,a){let o=this.currentPoint.x,l=this.currentPoint.y;return this.absarc(t+o,e+l,n,s,r,a),this}absarc(t,e,n,s,r,a){return this.absellipse(t,e,n,n,s,r,a),this}ellipse(t,e,n,s,r,a,o,l){let c=this.currentPoint.x,h=this.currentPoint.y;return this.absellipse(t+c,e+h,n,s,r,a,o,l),this}absellipse(t,e,n,s,r,a,o,l){let c=new Ds(t,e,n,s,r,a,o,l);if(this.curves.length>0){let u=c.getPoint(0);u.equals(this.currentPoint)||this.lineTo(u.x,u.y)}this.curves.push(c);let h=c.getPoint(1);return this.currentPoint.copy(h),this}copy(t){return super.copy(t),this.currentPoint.copy(t.currentPoint),this}toJSON(){let t=super.toJSON();return t.currentPoint=this.currentPoint.toArray(),t}fromJSON(t){return super.fromJSON(t),this.currentPoint.fromArray(t.currentPoint),this}},Us=class extends Fr{constructor(t){super(t),this.uuid=Li(),this.type="Shape",this.holes=[]}getPointsHoles(t){let e=[];for(let n=0,s=this.holes.length;n<s;n++)e[n]=this.holes[n].getPoints(t);return e}extractPoints(t){return{shape:this.getPoints(t),holes:this.getPointsHoles(t)}}copy(t){super.copy(t),this.holes=[];for(let e=0,n=t.holes.length;e<n;e++){let s=t.holes[e];this.holes.push(s.clone())}return this}toJSON(){let t=super.toJSON();t.uuid=this.uuid,t.holes=[];for(let e=0,n=this.holes.length;e<n;e++){let s=this.holes[e];t.holes.push(s.toJSON())}return t}fromJSON(t){super.fromJSON(t),this.uuid=t.uuid,this.holes=[];for(let e=0,n=t.holes.length;e<n;e++){let s=t.holes[e];this.holes.push(new Fr().fromJSON(s))}return this}};function mp(i,t,e=2){let n=t&&t.length,s=n?t[0]*e:i.length,r=Ed(i,0,s,e,!0),a=[];if(!r||r.next===r.prev)return a;let o,l,c;if(n&&(r=vp(i,t,r,e)),i.length>80*e){o=i[0],l=i[1];let h=o,u=l;for(let d=e;d<s;d+=e){let f=i[d],x=i[d+1];f<o&&(o=f),x<l&&(l=x),f>h&&(h=f),x>u&&(u=x)}c=Math.max(h-o,u-l),c=c!==0?32767/c:0}return Or(r,a,e,o,l,c,0),a}function Ed(i,t,e,n,s){let r;if(s===Pp(i,t,e,n)>0)for(let a=t;a<e;a+=n)r=Au(a/n|0,i[a],i[a+1],r);else for(let a=e-n;a>=t;a-=n)r=Au(a/n|0,i[a],i[a+1],r);return r&&Fs(r,r.next)&&(kr(r),r=r.next),r}function Yi(i,t){if(!i)return i;t||(t=i);let e=i,n;do if(n=!1,!e.steiner&&(Fs(e,e.next)||Pe(e.prev,e,e.next)===0)){if(kr(e),e=t=e.prev,e===e.next)break;n=!0}else e=e.next;while(n||e!==t);return t}function Or(i,t,e,n,s,r,a){if(!i)return;!a&&r&&Tp(i,n,s,r);let o=i;for(;i.prev!==i.next;){let l=i.prev,c=i.next;if(r?xp(i,n,s,r):gp(i)){t.push(l.i,i.i,c.i),kr(i),i=c.next,o=c.next;continue}if(i=c,i===o){a?a===1?(i=_p(Yi(i),t),Or(i,t,e,n,s,r,2)):a===2&&yp(i,t,e,n,s,r):Or(Yi(i),t,e,n,s,r,1);break}}}function gp(i){let t=i.prev,e=i,n=i.next;if(Pe(t,e,n)>=0)return!1;let s=t.x,r=e.x,a=n.x,o=t.y,l=e.y,c=n.y,h=Math.min(s,r,a),u=Math.min(o,l,c),d=Math.max(s,r,a),f=Math.max(o,l,c),x=n.next;for(;x!==t;){if(x.x>=h&&x.x<=d&&x.y>=u&&x.y<=f&&hr(s,o,r,l,a,c,x.x,x.y)&&Pe(x.prev,x,x.next)>=0)return!1;x=x.next}return!0}function xp(i,t,e,n){let s=i.prev,r=i,a=i.next;if(Pe(s,r,a)>=0)return!1;let o=s.x,l=r.x,c=a.x,h=s.y,u=r.y,d=a.y,f=Math.min(o,l,c),x=Math.min(h,u,d),_=Math.max(o,l,c),p=Math.max(h,u,d),g=Ec(f,x,t,e,n),S=Ec(_,p,t,e,n),b=i.prevZ,y=i.nextZ;for(;b&&b.z>=g&&y&&y.z<=S;){if(b.x>=f&&b.x<=_&&b.y>=x&&b.y<=p&&b!==s&&b!==a&&hr(o,h,l,u,c,d,b.x,b.y)&&Pe(b.prev,b,b.next)>=0||(b=b.prevZ,y.x>=f&&y.x<=_&&y.y>=x&&y.y<=p&&y!==s&&y!==a&&hr(o,h,l,u,c,d,y.x,y.y)&&Pe(y.prev,y,y.next)>=0))return!1;y=y.nextZ}for(;b&&b.z>=g;){if(b.x>=f&&b.x<=_&&b.y>=x&&b.y<=p&&b!==s&&b!==a&&hr(o,h,l,u,c,d,b.x,b.y)&&Pe(b.prev,b,b.next)>=0)return!1;b=b.prevZ}for(;y&&y.z<=S;){if(y.x>=f&&y.x<=_&&y.y>=x&&y.y<=p&&y!==s&&y!==a&&hr(o,h,l,u,c,d,y.x,y.y)&&Pe(y.prev,y,y.next)>=0)return!1;y=y.nextZ}return!0}function _p(i,t){let e=i;do{let n=e.prev,s=e.next.next;!Fs(n,s)&&wd(n,e,e.next,s)&&Br(n,s)&&Br(s,n)&&(t.push(n.i,e.i,s.i),kr(e),kr(e.next),e=i=s),e=e.next}while(e!==i);return Yi(e)}function yp(i,t,e,n,s,r){let a=i;do{let o=a.next.next;for(;o!==a.prev;){if(a.i!==o.i&&Rp(a,o)){let l=Ad(a,o);a=Yi(a,a.next),l=Yi(l,l.next),Or(a,t,e,n,s,r,0),Or(l,t,e,n,s,r,0);return}o=o.next}a=a.next}while(a!==i)}function vp(i,t,e,n){let s=[];for(let r=0,a=t.length;r<a;r++){let o=t[r]*n,l=r<a-1?t[r+1]*n:i.length,c=Ed(i,o,l,n,!1);c===c.next&&(c.steiner=!0),s.push(Ap(c))}s.sort(Mp);for(let r=0;r<s.length;r++)e=Sp(s[r],e);return e}function Mp(i,t){let e=i.x-t.x;if(e===0&&(e=i.y-t.y,e===0)){let n=(i.next.y-i.y)/(i.next.x-i.x),s=(t.next.y-t.y)/(t.next.x-t.x);e=n-s}return e}function Sp(i,t){let e=bp(i,t);if(!e)return t;let n=Ad(e,i);return Yi(n,n.next),Yi(e,e.next)}function bp(i,t){let e=t,n=i.x,s=i.y,r=-1/0,a;if(Fs(i,e))return e;do{if(Fs(i,e.next))return e.next;if(s<=e.y&&s>=e.next.y&&e.next.y!==e.y){let u=e.x+(s-e.y)*(e.next.x-e.x)/(e.next.y-e.y);if(u<=n&&u>r&&(r=u,a=e.x<e.next.x?e:e.next,u===n))return a}e=e.next}while(e!==t);if(!a)return null;let o=a,l=a.x,c=a.y,h=1/0;e=a;do{if(n>=e.x&&e.x>=l&&n!==e.x&&Td(s<c?n:r,s,l,c,s<c?r:n,s,e.x,e.y)){let u=Math.abs(s-e.y)/(n-e.x);Br(e,i)&&(u<h||u===h&&(e.x>a.x||e.x===a.x&&Ep(a,e)))&&(a=e,h=u)}e=e.next}while(e!==o);return a}function Ep(i,t){return Pe(i.prev,i,t.prev)<0&&Pe(t.next,i,i.next)<0}function Tp(i,t,e,n){let s=i;do s.z===0&&(s.z=Ec(s.x,s.y,t,e,n)),s.prevZ=s.prev,s.nextZ=s.next,s=s.next;while(s!==i);s.prevZ.nextZ=null,s.prevZ=null,wp(s)}function wp(i){let t,e=1;do{let n=i,s;i=null;let r=null;for(t=0;n;){t++;let a=n,o=0;for(let c=0;c<e&&(o++,a=a.nextZ,!!a);c++);let l=e;for(;o>0||l>0&&a;)o!==0&&(l===0||!a||n.z<=a.z)?(s=n,n=n.nextZ,o--):(s=a,a=a.nextZ,l--),r?r.nextZ=s:i=s,s.prevZ=r,r=s;n=a}r.nextZ=null,e*=2}while(t>1);return i}function Ec(i,t,e,n,s){return i=(i-e)*s|0,t=(t-n)*s|0,i=(i|i<<8)&16711935,i=(i|i<<4)&252645135,i=(i|i<<2)&858993459,i=(i|i<<1)&1431655765,t=(t|t<<8)&16711935,t=(t|t<<4)&252645135,t=(t|t<<2)&858993459,t=(t|t<<1)&1431655765,i|t<<1}function Ap(i){let t=i,e=i;do(t.x<e.x||t.x===e.x&&t.y<e.y)&&(e=t),t=t.next;while(t!==i);return e}function Td(i,t,e,n,s,r,a,o){return(s-a)*(t-o)>=(i-a)*(r-o)&&(i-a)*(n-o)>=(e-a)*(t-o)&&(e-a)*(r-o)>=(s-a)*(n-o)}function hr(i,t,e,n,s,r,a,o){return!(i===a&&t===o)&&Td(i,t,e,n,s,r,a,o)}function Rp(i,t){return i.next.i!==t.i&&i.prev.i!==t.i&&!Cp(i,t)&&(Br(i,t)&&Br(t,i)&&Ip(i,t)&&(Pe(i.prev,i,t.prev)||Pe(i,t.prev,t))||Fs(i,t)&&Pe(i.prev,i,i.next)>0&&Pe(t.prev,t,t.next)>0)}function Pe(i,t,e){return(t.y-i.y)*(e.x-t.x)-(t.x-i.x)*(e.y-t.y)}function Fs(i,t){return i.x===t.x&&i.y===t.y}function wd(i,t,e,n){let s=Ha(Pe(i,t,e)),r=Ha(Pe(i,t,n)),a=Ha(Pe(e,n,i)),o=Ha(Pe(e,n,t));return!!(s!==r&&a!==o||s===0&&za(i,e,t)||r===0&&za(i,n,t)||a===0&&za(e,i,n)||o===0&&za(e,t,n))}function za(i,t,e){return t.x<=Math.max(i.x,e.x)&&t.x>=Math.min(i.x,e.x)&&t.y<=Math.max(i.y,e.y)&&t.y>=Math.min(i.y,e.y)}function Ha(i){return i>0?1:i<0?-1:0}function Cp(i,t){let e=i;do{if(e.i!==i.i&&e.next.i!==i.i&&e.i!==t.i&&e.next.i!==t.i&&wd(e,e.next,i,t))return!0;e=e.next}while(e!==i);return!1}function Br(i,t){return Pe(i.prev,i,i.next)<0?Pe(i,t,i.next)>=0&&Pe(i,i.prev,t)>=0:Pe(i,t,i.prev)<0||Pe(i,i.next,t)<0}function Ip(i,t){let e=i,n=!1,s=(i.x+t.x)/2,r=(i.y+t.y)/2;do e.y>r!=e.next.y>r&&e.next.y!==e.y&&s<(e.next.x-e.x)*(r-e.y)/(e.next.y-e.y)+e.x&&(n=!n),e=e.next;while(e!==i);return n}function Ad(i,t){let e=Tc(i.i,i.x,i.y),n=Tc(t.i,t.x,t.y),s=i.next,r=t.prev;return i.next=t,t.prev=i,e.next=s,s.prev=e,n.next=e,e.prev=n,r.next=n,n.prev=r,n}function Au(i,t,e,n){let s=Tc(i,t,e);return n?(s.next=n.next,s.prev=n,n.next.prev=s,n.next=s):(s.prev=s,s.next=s),s}function kr(i){i.next.prev=i.prev,i.prev.next=i.next,i.prevZ&&(i.prevZ.nextZ=i.nextZ),i.nextZ&&(i.nextZ.prevZ=i.prevZ)}function Tc(i,t,e){return{i,x:t,y:e,prev:null,next:null,z:0,prevZ:null,nextZ:null,steiner:!1}}function Pp(i,t,e,n){let s=0;for(let r=t,a=e-n;r<e;r+=n)s+=(i[a]-i[r])*(i[r+1]+i[a+1]),a=r;return s}var wc=class{static triangulate(t,e,n=2){return mp(t,e,n)}},Xi=class i{static area(t){let e=t.length,n=0;for(let s=e-1,r=0;r<e;s=r++)n+=t[s].x*t[r].y-t[r].x*t[s].y;return n*.5}static isClockWise(t){return i.area(t)<0}static triangulateShape(t,e){let n=[],s=[],r=[];Ru(t),Cu(n,t);let a=t.length;e.forEach(Ru);for(let l=0;l<e.length;l++)s.push(a),a+=e[l].length,Cu(n,e[l]);let o=wc.triangulate(n,s);for(let l=0;l<o.length;l+=3)r.push(o.slice(l,l+3));return r}};function Ru(i){let t=i.length;t>2&&i[t-1].equals(i[0])&&i.pop()}function Cu(i,t){for(let e=0;e<t.length;e++)i.push(t[e].x),i.push(t[e].y)}var zr=class i extends Be{constructor(t=new Us([new dt(.5,.5),new dt(-.5,.5),new dt(-.5,-.5),new dt(.5,-.5)]),e={}){super(),this.type="ExtrudeGeometry",this.parameters={shapes:t,options:e},t=Array.isArray(t)?t:[t];let n=this,s=[],r=[];for(let o=0,l=t.length;o<l;o++){let c=t[o];a(c)}this.setAttribute("position",new he(s,3)),this.setAttribute("uv",new he(r,2)),this.computeVertexNormals();function a(o){let l=[],c=e.curveSegments!==void 0?e.curveSegments:12,h=e.steps!==void 0?e.steps:1,u=e.depth!==void 0?e.depth:1,d=e.bevelEnabled!==void 0?e.bevelEnabled:!0,f=e.bevelThickness!==void 0?e.bevelThickness:.2,x=e.bevelSize!==void 0?e.bevelSize:f-.1,_=e.bevelOffset!==void 0?e.bevelOffset:0,p=e.bevelSegments!==void 0?e.bevelSegments:3,g=e.extrudePath,S=e.UVGenerator!==void 0?e.UVGenerator:Lp,b,y=!1,w,v,m,T;if(g){b=g.getSpacedPoints(h),y=!0,d=!1;let rt=g.isCatmullRomCurve3?g.closed:!1;w=g.computeFrenetFrames(h,rt),v=new B,m=new B,T=new B}d||(p=0,f=0,x=0,_=0);let I=o.extractPoints(c),R=I.shape,U=I.holes;!Xi.isClockWise(R)&&(R=R.reverse());for(let rt=0,O=U.length;rt<O;rt++){let z=U[rt];Xi.isClockWise(z)&&(U[rt]=z.reverse())}function L(rt){let z=10000000000000001e-36,nt=rt[0];for(let Q=1;Q<=rt.length;Q++){let At=Q%rt.length,Tt=rt[At],Ut=Tt.x-nt.x,zt=Tt.y-nt.y,Jt=Ut*Ut+zt*zt,N=Math.max(Math.abs(Tt.x),Math.abs(Tt.y),Math.abs(nt.x),Math.abs(nt.y)),ve=z*N*N;if(Jt<=ve){rt.splice(At,1),Q--;continue}nt=Tt}}L(R),U.forEach(L);let k=U.length,G=R;for(let rt=0;rt<k;rt++){let O=U[rt];R=R.concat(O)}function $(rt,O,z){return O||Wt("ExtrudeGeometry: vec does not exist"),rt.clone().addScaledVector(O,z)}let q=R.length;function it(rt,O,z){let nt,Q,At,Tt=rt.x-O.x,Ut=rt.y-O.y,zt=z.x-rt.x,Jt=z.y-rt.y,N=Tt*Tt+Ut*Ut,ve=Tt*Jt-Ut*zt;if(Math.abs(ve)>Number.EPSILON){let ee=Math.sqrt(N),Me=Math.sqrt(zt*zt+Jt*Jt),_t=O.x-Ut/ee,Fe=O.y+Tt/ee,Xt=z.x-Jt/Me,Kt=z.y+zt/Me,A=((Xt-_t)*Jt-(Kt-Fe)*zt)/(Tt*Jt-Ut*zt);nt=_t+Tt*A-rt.x,Q=Fe+Ut*A-rt.y;let M=nt*nt+Q*Q;if(M<=2)return new dt(nt,Q);At=Math.sqrt(M/2)}else{let ee=!1;Tt>Number.EPSILON?zt>Number.EPSILON&&(ee=!0):Tt<-Number.EPSILON?zt<-Number.EPSILON&&(ee=!0):Math.sign(Ut)===Math.sign(Jt)&&(ee=!0),ee?(nt=-Ut,Q=Tt,At=Math.sqrt(N)):(nt=Tt,Q=Ut,At=Math.sqrt(N/2))}return new dt(nt/At,Q/At)}let Z=[];for(let rt=0,O=G.length,z=O-1,nt=rt+1;rt<O;rt++,z++,nt++)z===O&&(z=0),nt===O&&(nt=0),Z[rt]=it(G[rt],G[z],G[nt]);let at=[],gt,D=Z.concat();for(let rt=0,O=k;rt<O;rt++){let z=U[rt];gt=[];for(let nt=0,Q=z.length,At=Q-1,Tt=nt+1;nt<Q;nt++,At++,Tt++)At===Q&&(At=0),Tt===Q&&(Tt=0),gt[nt]=it(z[nt],z[At],z[Tt]);at.push(gt),D=D.concat(gt)}let ot;if(p===0)ot=Xi.triangulateShape(G,U);else{let rt=[],O=[];for(let z=0;z<p;z++){let nt=z/p,Q=f*Math.cos(nt*Math.PI/2),At=x*Math.sin(nt*Math.PI/2)+_;for(let Tt=0,Ut=G.length;Tt<Ut;Tt++){let zt=$(G[Tt],Z[Tt],At);Bt(zt.x,zt.y,-Q),nt===0&&rt.push(zt)}for(let Tt=0,Ut=k;Tt<Ut;Tt++){let zt=U[Tt];gt=at[Tt];let Jt=[];for(let N=0,ve=zt.length;N<ve;N++){let ee=$(zt[N],gt[N],At);Bt(ee.x,ee.y,-Q),nt===0&&Jt.push(ee)}nt===0&&O.push(Jt)}}ot=Xi.triangulateShape(rt,O)}let X=ot.length,ut=x+_;for(let rt=0;rt<q;rt++){let O=d?$(R[rt],D[rt],ut):R[rt];y?(m.copy(w.normals[0]).multiplyScalar(O.x),v.copy(w.binormals[0]).multiplyScalar(O.y),T.copy(b[0]).add(m).add(v),Bt(T.x,T.y,T.z)):Bt(O.x,O.y,0)}for(let rt=1;rt<=h;rt++)for(let O=0;O<q;O++){let z=d?$(R[O],D[O],ut):R[O];y?(m.copy(w.normals[rt]).multiplyScalar(z.x),v.copy(w.binormals[rt]).multiplyScalar(z.y),T.copy(b[rt]).add(m).add(v),Bt(T.x,T.y,T.z)):Bt(z.x,z.y,u/h*rt)}for(let rt=p-1;rt>=0;rt--){let O=rt/p,z=f*Math.cos(O*Math.PI/2),nt=x*Math.sin(O*Math.PI/2)+_;for(let Q=0,At=G.length;Q<At;Q++){let Tt=$(G[Q],Z[Q],nt);Bt(Tt.x,Tt.y,u+z)}for(let Q=0,At=U.length;Q<At;Q++){let Tt=U[Q];gt=at[Q];for(let Ut=0,zt=Tt.length;Ut<zt;Ut++){let Jt=$(Tt[Ut],gt[Ut],nt);y?Bt(Jt.x,Jt.y+b[h-1].y,b[h-1].x+z):Bt(Jt.x,Jt.y,u+z)}}}xt(),Pt();function xt(){let rt=s.length/3;if(d){let O=0,z=q*O;for(let nt=0;nt<X;nt++){let Q=ot[nt];de(Q[2]+z,Q[1]+z,Q[0]+z)}O=h+p*2,z=q*O;for(let nt=0;nt<X;nt++){let Q=ot[nt];de(Q[0]+z,Q[1]+z,Q[2]+z)}}else{for(let O=0;O<X;O++){let z=ot[O];de(z[2],z[1],z[0])}for(let O=0;O<X;O++){let z=ot[O];de(z[0]+q*h,z[1]+q*h,z[2]+q*h)}}n.addGroup(rt,s.length/3-rt,0)}function Pt(){let rt=s.length/3,O=0;pt(G,O),O+=G.length;for(let z=0,nt=U.length;z<nt;z++){let Q=U[z];pt(Q,O),O+=Q.length}n.addGroup(rt,s.length/3-rt,1)}function pt(rt,O){let z=rt.length;for(;--z>=0;){let nt=z,Q=z-1;Q<0&&(Q=rt.length-1);for(let At=0,Tt=h+p*2;At<Tt;At++){let Ut=q*At,zt=q*(At+1),Jt=O+nt+Ut,N=O+Q+Ut,ve=O+Q+zt,ee=O+nt+zt;Gt(Jt,N,ve,ee)}}}function Bt(rt,O,z){l.push(rt),l.push(O),l.push(z)}function de(rt,O,z){jt(rt),jt(O),jt(z);let nt=s.length/3,Q=S.generateTopUV(n,s,nt-3,nt-2,nt-1);oe(Q[0]),oe(Q[1]),oe(Q[2])}function Gt(rt,O,z,nt){jt(rt),jt(O),jt(nt),jt(O),jt(z),jt(nt);let Q=s.length/3,At=S.generateSideWallUV(n,s,Q-6,Q-3,Q-2,Q-1);oe(At[0]),oe(At[1]),oe(At[3]),oe(At[1]),oe(At[2]),oe(At[3])}function jt(rt){s.push(l[rt*3+0]),s.push(l[rt*3+1]),s.push(l[rt*3+2])}function oe(rt){r.push(rt.x),r.push(rt.y)}}}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}toJSON(){let t=super.toJSON(),e=this.parameters.shapes,n=this.parameters.options;return Dp(e,n,t)}static fromJSON(t,e){let n=[];for(let r=0,a=t.shapes.length;r<a;r++){let o=e[t.shapes[r]];n.push(o)}let s=t.options.extrudePath;return s!==void 0&&(t.options.extrudePath=new bc[s.type]().fromJSON(s)),new i(n,t.options)}},Lp={generateTopUV:function(i,t,e,n,s){let r=t[e*3],a=t[e*3+1],o=t[n*3],l=t[n*3+1],c=t[s*3],h=t[s*3+1];return[new dt(r,a),new dt(o,l),new dt(c,h)]},generateSideWallUV:function(i,t,e,n,s,r){let a=t[e*3],o=t[e*3+1],l=t[e*3+2],c=t[n*3],h=t[n*3+1],u=t[n*3+2],d=t[s*3],f=t[s*3+1],x=t[s*3+2],_=t[r*3],p=t[r*3+1],g=t[r*3+2];return Math.abs(o-h)<Math.abs(a-c)?[new dt(a,1-l),new dt(c,1-u),new dt(d,1-x),new dt(_,1-g)]:[new dt(o,1-l),new dt(h,1-u),new dt(f,1-x),new dt(p,1-g)]}};function Dp(i,t,e){if(e.shapes=[],Array.isArray(i))for(let n=0,s=i.length;n<s;n++){let r=i[n];e.shapes.push(r.uuid)}else e.shapes.push(i.uuid);return e.options=Object.assign({},t),t.extrudePath!==void 0&&(e.options.extrudePath=t.extrudePath.toJSON()),e}var Hr=class i extends Be{constructor(t=[new dt(0,-.5),new dt(.5,0),new dt(0,.5)],e=12,n=0,s=Math.PI*2){super(),this.type="LatheGeometry",this.parameters={points:t,segments:e,phiStart:n,phiLength:s},e=Math.floor(e),s=se(s,0,Math.PI*2);let r=[],a=[],o=[],l=[],c=[],h=1/e,u=new B,d=new dt,f=new B,x=new B,_=new B,p=0,g=0;for(let S=0;S<=t.length-1;S++)switch(S){case 0:p=t[S+1].x-t[S].x,g=t[S+1].y-t[S].y,f.x=g*1,f.y=-p,f.z=g*0,_.copy(f),f.normalize(),l.push(f.x,f.y,f.z);break;case t.length-1:_.normalize(),l.push(_.x,_.y,_.z);break;default:p=t[S+1].x-t[S].x,g=t[S+1].y-t[S].y,f.x=g*1,f.y=-p,f.z=g*0,x.copy(f),f.x+=_.x,f.y+=_.y,f.z+=_.z,f.normalize(),l.push(f.x,f.y,f.z),_.copy(x)}for(let S=0;S<=e;S++){let b=n+S*h*s,y=Math.sin(b),w=Math.cos(b);for(let v=0;v<=t.length-1;v++){u.x=t[v].x*y,u.y=t[v].y,u.z=t[v].x*w,a.push(u.x,u.y,u.z),d.x=S/e,d.y=v/(t.length-1),o.push(d.x,d.y);let m=l[3*v+0]*y,T=l[3*v+1],I=l[3*v+0]*w;c.push(m,T,I)}}for(let S=0;S<e;S++)for(let b=0;b<t.length-1;b++){let y=b+S*t.length,w=y,v=y+t.length,m=y+t.length+1,T=y+1;r.push(w,v,T),r.push(m,T,v)}this.setIndex(r),this.setAttribute("position",new he(a,3)),this.setAttribute("uv",new he(o,2)),this.setAttribute("normal",new he(c,3))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.points,t.segments,t.phiStart,t.phiLength)}};var en=class i extends Be{constructor(t=1,e=1,n=1,s=1){super(),this.type="PlaneGeometry",this.parameters={width:t,height:e,widthSegments:n,heightSegments:s};let r=t/2,a=e/2,o=Math.floor(n),l=Math.floor(s),c=o+1,h=l+1,u=t/o,d=e/l,f=[],x=[],_=[],p=[];for(let g=0;g<h;g++){let S=g*d-a;for(let b=0;b<c;b++){let y=b*u-r;x.push(y,-S,0),_.push(0,0,1),p.push(b/o),p.push(1-g/l)}}for(let g=0;g<l;g++)for(let S=0;S<o;S++){let b=S+c*g,y=S+c*(g+1),w=S+1+c*(g+1),v=S+1+c*g;f.push(b,y,v),f.push(y,w,v)}this.setIndex(f),this.setAttribute("position",new he(x,3)),this.setAttribute("normal",new he(_,3)),this.setAttribute("uv",new he(p,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.width,t.height,t.widthSegments,t.heightSegments)}};var Gr=class i extends Be{constructor(t=1,e=32,n=16,s=0,r=Math.PI*2,a=0,o=Math.PI){super(),this.type="SphereGeometry",this.parameters={radius:t,widthSegments:e,heightSegments:n,phiStart:s,phiLength:r,thetaStart:a,thetaLength:o},e=Math.max(3,Math.floor(e)),n=Math.max(2,Math.floor(n));let l=Math.min(a+o,Math.PI),c=0,h=[],u=new B,d=new B,f=[],x=[],_=[],p=[];for(let g=0;g<=n;g++){let S=[],b=g/n,y=a+b*o,w=t*Math.cos(y),v=Math.sqrt(t*t-w*w),m=0;g===0&&a===0?m=.5/e:g===n&&l===Math.PI&&(m=-.5/e);for(let T=0;T<=e;T++){let I=T/e,R=s+I*r;u.x=-v*Math.cos(R),u.y=w,u.z=v*Math.sin(R),x.push(u.x,u.y,u.z),d.copy(u).normalize(),_.push(d.x,d.y,d.z),p.push(I+m,1-b),S.push(c++)}h.push(S)}for(let g=0;g<n;g++)for(let S=0;S<e;S++){let b=h[g][S+1],y=h[g][S],w=h[g+1][S],v=h[g+1][S+1];(g!==0||a>0)&&f.push(b,y,v),(g!==n-1||l<Math.PI)&&f.push(y,w,v)}this.setIndex(f),this.setAttribute("position",new he(x,3)),this.setAttribute("normal",new he(_,3)),this.setAttribute("uv",new he(p,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radius,t.widthSegments,t.heightSegments,t.phiStart,t.phiLength,t.thetaStart,t.thetaLength)}};var nn=class i extends Be{constructor(t=1,e=.4,n=12,s=48,r=Math.PI*2,a=0,o=Math.PI*2){super(),this.type="TorusGeometry",this.parameters={radius:t,tube:e,radialSegments:n,tubularSegments:s,arc:r,thetaStart:a,thetaLength:o},n=Math.floor(n),s=Math.floor(s);let l=[],c=[],h=[],u=[],d=new B,f=new B,x=new B;for(let _=0;_<=n;_++){let p=a+_/n*o;for(let g=0;g<=s;g++){let S=g/s*r;f.x=(t+e*Math.cos(p))*Math.cos(S),f.y=(t+e*Math.cos(p))*Math.sin(S),f.z=e*Math.sin(p),c.push(f.x,f.y,f.z),d.x=t*Math.cos(S),d.y=t*Math.sin(S),x.subVectors(f,d).normalize(),h.push(x.x,x.y,x.z),u.push(g/s),u.push(_/n)}}for(let _=1;_<=n;_++)for(let p=1;p<=s;p++){let g=(s+1)*_+p-1,S=(s+1)*(_-1)+p-1,b=(s+1)*(_-1)+p,y=(s+1)*_+p;l.push(g,S,y),l.push(S,b,y)}this.setIndex(l),this.setAttribute("position",new he(c,3)),this.setAttribute("normal",new he(h,3)),this.setAttribute("uv",new he(u,2))}copy(t){return super.copy(t),this.parameters=Object.assign({},t.parameters),this}static fromJSON(t){return new i(t.radius,t.tube,t.radialSegments,t.tubularSegments,t.arc,t.thetaStart,t.thetaLength)}};function ts(i){let t={};for(let e in i){t[e]={};for(let n in i[e]){let s=i[e][n];if(Iu(s))s.isRenderTargetTexture?($t("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms()."),t[e][n]=null):t[e][n]=s.clone();else if(Array.isArray(s))if(Iu(s[0])){let r=[];for(let a=0,o=s.length;a<o;a++)r[a]=s[a].clone();t[e][n]=r}else t[e][n]=s.slice();else t[e][n]=s}}return t}function sn(i){let t={};for(let e=0;e<i.length;e++){let n=ts(i[e]);for(let s in n)t[s]=n[s]}return t}function Iu(i){return i&&(i.isColor||i.isMatrix3||i.isMatrix4||i.isVector2||i.isVector3||i.isVector4||i.isTexture||i.isQuaternion)}function Np(i){let t=[];for(let e=0;e<i.length;e++)t.push(i[e].clone());return t}function rh(i){let t=i.getRenderTarget();return t===null?i.outputColorSpace:t.isXRRenderTarget===!0?t.texture.colorSpace:ce.workingColorSpace}var Rd={clone:ts,merge:sn},Up=`void main() {
	gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,Fp=`void main() {
	gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 );
}`,$n=class extends oi{constructor(t){super(),this.isShaderMaterial=!0,this.type="ShaderMaterial",this.defines={},this.uniforms={},this.uniformsGroups=[],this.vertexShader=Up,this.fragmentShader=Fp,this.linewidth=1,this.wireframe=!1,this.wireframeLinewidth=1,this.fog=!1,this.lights=!1,this.clipping=!1,this.forceSinglePass=!0,this.extensions={clipCullDistance:!1,multiDraw:!1},this.defaultAttributeValues={color:[1,1,1],uv:[0,0],uv1:[0,0]},this.index0AttributeName=void 0,this.uniformsNeedUpdate=!1,this.glslVersion=null,t!==void 0&&this.setValues(t)}copy(t){return super.copy(t),this.fragmentShader=t.fragmentShader,this.vertexShader=t.vertexShader,this.uniforms=ts(t.uniforms),this.uniformsGroups=Np(t.uniformsGroups),this.defines=Object.assign({},t.defines),this.linewidth=t.linewidth,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.fog=t.fog,this.lights=t.lights,this.clipping=t.clipping,this.extensions=Object.assign({},t.extensions),this.glslVersion=t.glslVersion,this.defaultAttributeValues=Object.assign({},t.defaultAttributeValues),this.index0AttributeName=t.index0AttributeName,this.uniformsNeedUpdate=t.uniformsNeedUpdate,this}toJSON(t){let e=super.toJSON(t);e.glslVersion=this.glslVersion,e.uniforms={};for(let s in this.uniforms){let a=this.uniforms[s].value;a&&a.isTexture?e.uniforms[s]={type:"t",value:a.toJSON(t).uuid}:a&&a.isColor?e.uniforms[s]={type:"c",value:a.getHex()}:a&&a.isVector2?e.uniforms[s]={type:"v2",value:a.toArray()}:a&&a.isVector3?e.uniforms[s]={type:"v3",value:a.toArray()}:a&&a.isVector4?e.uniforms[s]={type:"v4",value:a.toArray()}:a&&a.isMatrix3?e.uniforms[s]={type:"m3",value:a.toArray()}:a&&a.isMatrix4?e.uniforms[s]={type:"m4",value:a.toArray()}:e.uniforms[s]={value:a}}Object.keys(this.defines).length>0&&(e.defines=this.defines),e.vertexShader=this.vertexShader,e.fragmentShader=this.fragmentShader,e.lights=this.lights,e.clipping=this.clipping;let n={};for(let s in this.extensions)this.extensions[s]===!0&&(n[s]=!0);return Object.keys(n).length>0&&(e.extensions=n),e}fromJSON(t,e){if(super.fromJSON(t,e),t.uniforms!==void 0)for(let n in t.uniforms){let s=t.uniforms[n];switch(this.uniforms[n]={},s.type){case"t":this.uniforms[n].value=e[s.value]||null;break;case"c":this.uniforms[n].value=new qt().setHex(s.value);break;case"v2":this.uniforms[n].value=new dt().fromArray(s.value);break;case"v3":this.uniforms[n].value=new B().fromArray(s.value);break;case"v4":this.uniforms[n].value=new Ae().fromArray(s.value);break;case"m3":this.uniforms[n].value=new Qt().fromArray(s.value);break;case"m4":this.uniforms[n].value=new pe().fromArray(s.value);break;default:this.uniforms[n].value=s.value}}if(t.defines!==void 0&&(this.defines=t.defines),t.vertexShader!==void 0&&(this.vertexShader=t.vertexShader),t.fragmentShader!==void 0&&(this.fragmentShader=t.fragmentShader),t.glslVersion!==void 0&&(this.glslVersion=t.glslVersion),t.extensions!==void 0)for(let n in t.extensions)this.extensions[n]=t.extensions[n];return t.lights!==void 0&&(this.lights=t.lights),t.clipping!==void 0&&(this.clipping=t.clipping),this}},mo=class extends $n{constructor(t){super(t),this.isRawShaderMaterial=!0,this.type="RawShaderMaterial"}},Nt=class extends oi{constructor(t){super(),this.isMeshStandardMaterial=!0,this.type="MeshStandardMaterial",this.defines={STANDARD:""},this.color=new qt(16777215),this.roughness=1,this.metalness=0,this.map=null,this.lightMap=null,this.lightMapIntensity=1,this.aoMap=null,this.aoMapIntensity=1,this.emissive=new qt(0),this.emissiveIntensity=1,this.emissiveMap=null,this.bumpMap=null,this.bumpScale=1,this.normalMap=null,this.normalMapType=ml,this.normalScale=new dt(1,1),this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.roughnessMap=null,this.metalnessMap=null,this.alphaMap=null,this.envMap=null,this.envMapRotation=new ai,this.envMapIntensity=1,this.wireframe=!1,this.wireframeLinewidth=1,this.wireframeLinecap="round",this.wireframeLinejoin="round",this.flatShading=!1,this.fog=!0,this.setValues(t)}copy(t){return super.copy(t),this.defines={STANDARD:""},this.color.copy(t.color),this.roughness=t.roughness,this.metalness=t.metalness,this.map=t.map,this.lightMap=t.lightMap,this.lightMapIntensity=t.lightMapIntensity,this.aoMap=t.aoMap,this.aoMapIntensity=t.aoMapIntensity,this.emissive.copy(t.emissive),this.emissiveMap=t.emissiveMap,this.emissiveIntensity=t.emissiveIntensity,this.bumpMap=t.bumpMap,this.bumpScale=t.bumpScale,this.normalMap=t.normalMap,this.normalMapType=t.normalMapType,this.normalScale.copy(t.normalScale),this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.roughnessMap=t.roughnessMap,this.metalnessMap=t.metalnessMap,this.alphaMap=t.alphaMap,this.envMap=t.envMap,this.envMapRotation.copy(t.envMapRotation),this.envMapIntensity=t.envMapIntensity,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this.wireframeLinecap=t.wireframeLinecap,this.wireframeLinejoin=t.wireframeLinejoin,this.flatShading=t.flatShading,this.fog=t.fog,this}},$i=class extends Nt{constructor(t){super(),this.isMeshPhysicalMaterial=!0,this.defines={STANDARD:"",PHYSICAL:""},this.type="MeshPhysicalMaterial",this.anisotropyRotation=0,this.anisotropyMap=null,this.clearcoatMap=null,this.clearcoatRoughness=0,this.clearcoatRoughnessMap=null,this.clearcoatNormalScale=new dt(1,1),this.clearcoatNormalMap=null,this.diffuseRoughnessMap=null,this.ior=1.5,this.iridescenceMap=null,this.iridescenceIOR=1.3,this.iridescenceThicknessMinimum=100,this.iridescenceThicknessMaximum=400,this.iridescenceThicknessMap=null,this.sheenColor=new qt(0),this.sheenColorMap=null,this.sheenRoughness=1,this.sheenRoughnessMap=null,this.transmissionMap=null,this.thickness=0,this.thicknessMap=null,this.attenuationDistance=1/0,this.attenuationColor=new qt(1,1,1),this.specularIntensity=1,this.specularIntensityMap=null,this.specularColor=new qt(1,1,1),this.specularColorMap=null,this._anisotropy=0,this._clearcoat=0,this._diffuseRoughness=0,this._dispersion=0,this._iridescence=0,this._retroreflectivity=0,this._sheen=0,this._transmission=0,this.setValues(t)}get anisotropy(){return this._anisotropy}set anisotropy(t){this._anisotropy>0!=t>0&&this.version++,this._anisotropy=t}get clearcoat(){return this._clearcoat}set clearcoat(t){this._clearcoat>0!=t>0&&this.version++,this._clearcoat=t}get diffuseRoughness(){return this._diffuseRoughness}set diffuseRoughness(t){this._diffuseRoughness>0!=t>0&&this.version++,this._diffuseRoughness=t}get iridescence(){return this._iridescence}set iridescence(t){this._iridescence>0!=t>0&&this.version++,this._iridescence=t}get dispersion(){return this._dispersion}set dispersion(t){this._dispersion>0!=t>0&&this.version++,this._dispersion=t}get reflectivity(){return se(2.5*(this.ior-1)/(this.ior+1),0,1)}set reflectivity(t){this.ior=(1+.4*t)/(1-.4*t)}get retroreflectivity(){return this._retroreflectivity}set retroreflectivity(t){this._retroreflectivity>0!=t>0&&this.version++,this._retroreflectivity=t}get sheen(){return this._sheen}set sheen(t){this._sheen>0!=t>0&&this.version++,this._sheen=t}get transmission(){return this._transmission}set transmission(t){this._transmission>0!=t>0&&this.version++,this._transmission=t}get iridescenceThicknessRange(){return Tn('MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".'),[this.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum]}set iridescenceThicknessRange(t){Tn('MeshPhysicalMaterial: The "iridescenceThicknessRange" property has been replaced by "iridescenceThicknessMinimum" and "iridescenceThicknessMaximum".'),this.iridescenceThicknessMinimum=t[0],this.iridescenceThicknessMaximum=t[1]}copy(t){return super.copy(t),this.defines={STANDARD:"",PHYSICAL:""},this.anisotropy=t.anisotropy,this.anisotropyRotation=t.anisotropyRotation,this.anisotropyMap=t.anisotropyMap,this.clearcoat=t.clearcoat,this.clearcoatMap=t.clearcoatMap,this.clearcoatRoughness=t.clearcoatRoughness,this.clearcoatRoughnessMap=t.clearcoatRoughnessMap,this.clearcoatNormalMap=t.clearcoatNormalMap,this.clearcoatNormalScale.copy(t.clearcoatNormalScale),this.diffuseRoughness=t.diffuseRoughness,this.diffuseRoughnessMap=t.diffuseRoughnessMap,this.dispersion=t.dispersion,this.ior=t.ior,this.iridescence=t.iridescence,this.iridescenceMap=t.iridescenceMap,this.iridescenceIOR=t.iridescenceIOR,this.iridescenceThicknessMinimum=t.iridescenceThicknessMinimum,this.iridescenceThicknessMaximum=t.iridescenceThicknessMaximum,this.iridescenceThicknessMap=t.iridescenceThicknessMap,this.retroreflectivity=t.retroreflectivity,this.sheen=t.sheen,this.sheenColor.copy(t.sheenColor),this.sheenColorMap=t.sheenColorMap,this.sheenRoughness=t.sheenRoughness,this.sheenRoughnessMap=t.sheenRoughnessMap,this.transmission=t.transmission,this.transmissionMap=t.transmissionMap,this.thickness=t.thickness,this.thicknessMap=t.thicknessMap,this.attenuationDistance=t.attenuationDistance,this.attenuationColor.copy(t.attenuationColor),this.specularIntensity=t.specularIntensity,this.specularIntensityMap=t.specularIntensityMap,this.specularColor.copy(t.specularColor),this.specularColorMap=t.specularColorMap,this}};var go=class extends oi{constructor(t){super(),this.isMeshDepthMaterial=!0,this.type="MeshDepthMaterial",this.depthPacking=ld,this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.wireframe=!1,this.wireframeLinewidth=1,this.setValues(t)}copy(t){return super.copy(t),this.depthPacking=t.depthPacking,this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this.wireframe=t.wireframe,this.wireframeLinewidth=t.wireframeLinewidth,this}},xo=class extends oi{constructor(t){super(),this.isMeshDistanceMaterial=!0,this.type="MeshDistanceMaterial",this.map=null,this.alphaMap=null,this.displacementMap=null,this.displacementScale=1,this.displacementBias=0,this.setValues(t)}copy(t){return super.copy(t),this.map=t.map,this.alphaMap=t.alphaMap,this.displacementMap=t.displacementMap,this.displacementScale=t.displacementScale,this.displacementBias=t.displacementBias,this}};function vs(i,t){return!i||i.constructor===t?i:typeof t.BYTES_PER_ELEMENT=="number"?new t(i):Array.prototype.slice.call(i)}function Ga(i){return i!==void 0&&i.inTangents!==void 0&&i.outTangents!==void 0}var Ti=class{constructor(t,e,n,s){this.parameterPositions=t,this._cachedIndex=0,this.resultBuffer=s!==void 0?s:new e.constructor(n),this.sampleValues=e,this.valueSize=n,this.settings=null,this.DefaultSettings_={}}evaluate(t){let e=this.parameterPositions,n=this._cachedIndex,s=e[n],r=e[n-1];n:{t:{let a;e:{i:if(!(t<s)){for(let o=n+2;;){if(s===void 0){if(t<r)break i;return n=e.length,this._cachedIndex=n,this.copySampleValue_(n-1)}if(n===o)break;if(r=s,s=e[++n],t<s)break t}a=e.length;break e}if(!(t>=r)){let o=e[1];t<o&&(n=2,r=o);for(let l=n-2;;){if(r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(n===l)break;if(s=r,r=e[--n-1],t>=r)break t}a=n,n=0;break e}break n}for(;n<a;){let o=n+a>>>1;t<e[o]?a=o:n=o+1}if(s=e[n],r=e[n-1],r===void 0)return this._cachedIndex=0,this.copySampleValue_(0);if(s===void 0)return n=e.length,this._cachedIndex=n,this.copySampleValue_(n-1)}this._cachedIndex=n,this.intervalChanged_(n,r,s)}return this.interpolate_(n,r,t,s)}getSettings_(){return this.settings||this.DefaultSettings_}copySampleValue_(t){let e=this.resultBuffer,n=this.sampleValues,s=this.valueSize,r=t*s;for(let a=0;a!==s;++a)e[a]=n[r+a];return e}interpolate_(){throw new Error("THREE.Interpolant: Call to abstract method.")}intervalChanged_(){}},_o=class extends Ti{constructor(t,e,n,s){super(t,e,n,s),this._weightPrev=-0,this._offsetPrev=-0,this._weightNext=-0,this._offsetNext=-0,this.DefaultSettings_={endingStart:vc,endingEnd:vc}}intervalChanged_(t,e,n){let s=this.parameterPositions,r=t-2,a=t+1,o=s[r],l=s[a];if(o===void 0)switch(this.getSettings_().endingStart){case Mc:r=t,o=2*e-n;break;case Sc:r=s.length-2,o=e+s[r]-s[r+1];break;default:r=t,o=n}if(l===void 0)switch(this.getSettings_().endingEnd){case Mc:a=t,l=2*n-e;break;case Sc:a=1,l=n+s[1]-s[0];break;default:a=t-1,l=e}let c=(n-e)*.5,h=this.valueSize;this._weightPrev=c/(e-o),this._weightNext=c/(l-n),this._offsetPrev=r*h,this._offsetNext=a*h}interpolate_(t,e,n,s){let r=this.resultBuffer,a=this.sampleValues,o=this.valueSize,l=t*o,c=l-o,h=this._offsetPrev,u=this._offsetNext,d=this._weightPrev,f=this._weightNext,x=(n-e)/(s-e),_=x*x,p=_*x,g=-d*p+2*d*_-d*x,S=(1+d)*p+(-1.5-2*d)*_+(-.5+d)*x+1,b=(-1-f)*p+(1.5+f)*_+.5*x,y=f*p-f*_;for(let w=0;w!==o;++w)r[w]=g*a[h+w]+S*a[c+w]+b*a[l+w]+y*a[u+w];return r}},yo=class extends Ti{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t,e,n,s){let r=this.resultBuffer,a=this.sampleValues,o=this.valueSize,l=t*o,c=l-o,h=(n-e)/(s-e),u=1-h;for(let d=0;d!==o;++d)r[d]=a[c+d]*u+a[l+d]*h;return r}},vo=class extends Ti{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t){return this.copySampleValue_(t-1)}},Mo=class extends Ti{interpolate_(t,e,n,s){let r=this.resultBuffer,a=this.sampleValues,o=this.valueSize,l=t*o,c=l-o,h=this.inTangents,u=this.outTangents;if(!h||!u){let x=(n-e)/(s-e),_=1-x;for(let p=0;p!==o;++p)r[p]=a[c+p]*_+a[l+p]*x;return r}let d=o*2,f=t-1;for(let x=0;x!==o;++x){let _=a[c+x],p=a[l+x],g=f*d+x*2,S=u[g],b=u[g+1],y=t*d+x*2,w=h[y],v=h[y+1],m=Bp(n,e,S,w,s);r[x]=Cd(m,_,b,v,p)}return r}};function Cd(i,t,e,n,s){let r=1-i;return r*r*r*t+3*r*r*i*e+3*r*i*i*n+i*i*i*s}function Op(i,t,e,n,s){let r=1-i;return 3*r*r*(e-t)+6*r*i*(n-e)+3*i*i*(s-n)}function Bp(i,t,e,n,s){let r=(i-t)/(s-t);for(let a=0;a<8;a++){let o=Cd(r,t,e,n,s)-i;if(Math.abs(o)<1e-10)break;let l=Op(r,t,e,n,s);if(Math.abs(l)<1e-10)break;r=Math.max(0,Math.min(1,r-o/l))}return r}var vn=class{constructor(t,e,n,s){if(t===void 0)throw new Error("THREE.KeyframeTrack: track name is undefined");if(e===void 0||e.length===0)throw new Error("THREE.KeyframeTrack: no keyframes in track named "+t);this.name=t,this.times=vs(e,this.TimeBufferType),this.values=vs(n,this.ValueBufferType),this.setInterpolation(s||this.DefaultInterpolation)}static toJSON(t){let e=t.constructor,n;if(e.toJSON!==this.toJSON)n=e.toJSON(t);else{n={name:t.name,times:vs(t.times,Array),values:vs(t.values,Array)};let s=t.getInterpolation();s!==t.DefaultInterpolation&&(n.interpolation=s),Ga(t.settings)&&(n.settings={inTangents:vs(t.settings.inTangents,Array),outTangents:vs(t.settings.outTangents,Array)})}return n.type=t.ValueTypeName,n}InterpolantFactoryMethodDiscrete(t){return new vo(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodLinear(t){return new yo(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodSmooth(t){return new _o(this.times,this.values,this.getValueSize(),t)}InterpolantFactoryMethodBezier(t){let e=new Mo(this.times,this.values,this.getValueSize(),t);return this.settings&&(e.inTangents=this.settings.inTangents,e.outTangents=this.settings.outTangents),e}setInterpolation(t){let e;switch(t){case fr:e=this.InterpolantFactoryMethodDiscrete;break;case no:e=this.InterpolantFactoryMethodLinear;break;case qa:e=this.InterpolantFactoryMethodSmooth;break;case yc:e=this.InterpolantFactoryMethodBezier;break}if(e===void 0){let n="unsupported interpolation for "+this.ValueTypeName+" keyframe track named "+this.name;if(this.createInterpolant===void 0)if(t!==this.DefaultInterpolation)this.setInterpolation(this.DefaultInterpolation);else throw new Error(n);return $t("KeyframeTrack:",n),this}return this.createInterpolant=e,this}getInterpolation(){switch(this.createInterpolant){case this.InterpolantFactoryMethodDiscrete:return fr;case this.InterpolantFactoryMethodLinear:return no;case this.InterpolantFactoryMethodSmooth:return qa;case this.InterpolantFactoryMethodBezier:return yc}}getValueSize(){return this.values.length/this.times.length}shift(t){if(t!==0){let e=this.times;for(let n=0,s=e.length;n!==s;++n)e[n]+=t;Ga(this.settings)&&(Pu(this.settings.inTangents,t),Pu(this.settings.outTangents,t))}return this}scale(t){if(t!==1){let e=this.times;for(let n=0,s=e.length;n!==s;++n)e[n]*=t;Ga(this.settings)&&(Lu(this.settings.inTangents,t),Lu(this.settings.outTangents,t))}return this}trim(t,e){let n=this.times,s=n.length,r=0,a=s-1;for(;r!==s&&n[r]<t;)++r;for(;a!==-1&&n[a]>e;)--a;if(++a,r!==0||a!==s){r>=a&&(a=Math.max(a,1),r=a-1);let o=this.getValueSize();this.times=n.slice(r,a),this.values=this.values.slice(r*o,a*o)}return this}validate(){let t=!0,e=this.getValueSize();e-Math.floor(e)!==0&&(Wt("KeyframeTrack: Invalid value size in track.",this),t=!1);let n=this.times,s=this.values,r=n.length;r===0&&(Wt("KeyframeTrack: Track is empty.",this),t=!1);let a=null;for(let o=0;o!==r;o++){let l=n[o];if(typeof l=="number"&&isNaN(l)){Wt("KeyframeTrack: Time is not a valid number.",this,o,l),t=!1;break}if(a!==null&&a>l){Wt("KeyframeTrack: Out of order keys.",this,o,l,a),t=!1;break}a=l}if(s!==void 0&&zf(s))for(let o=0,l=s.length;o!==l;++o){let c=s[o];if(isNaN(c)){Wt("KeyframeTrack: Value is not a valid number.",this,o,c),t=!1;break}}return t}optimize(){let t=this.times.slice(),e=this.values.slice(),n=this.getValueSize(),s=this.getInterpolation()===qa,r=t.length-1,a=1;for(let o=1;o<r;++o){let l=!1,c=t[o],h=t[o+1];if(c!==h&&(o!==1||c!==t[0]))if(s)l=!0;else{let u=o*n,d=u-n,f=u+n;for(let x=0;x!==n;++x){let _=e[u+x];if(_!==e[d+x]||_!==e[f+x]){l=!0;break}}}if(l){if(o!==a){t[a]=t[o];let u=o*n,d=a*n;for(let f=0;f!==n;++f)e[d+f]=e[u+f]}++a}}if(r>0){t[a]=t[r];for(let o=r*n,l=a*n,c=0;c!==n;++c)e[l+c]=e[o+c];++a}return a!==t.length?(this.times=t.slice(0,a),this.values=e.slice(0,a*n)):(this.times=t,this.values=e),this}clone(){let t=this.times.slice(),e=this.values.slice(),n=this.constructor,s=new n(this.name,t,e);return s.createInterpolant=this.createInterpolant,Ga(this.settings)&&(s.settings={inTangents:this.settings.inTangents.slice(),outTangents:this.settings.outTangents.slice()}),s}};function Pu(i,t){for(let e=0,n=i.length;e!==n;e+=2)i[e]+=t}function Lu(i,t){for(let e=0,n=i.length;e!==n;e+=2)i[e]*=t}vn.prototype.ValueTypeName="";vn.prototype.TimeBufferType=Float32Array;vn.prototype.ValueBufferType=Float32Array;vn.prototype.DefaultInterpolation=no;var wi=class extends vn{constructor(t,e,n){super(t,e,n)}};wi.prototype.ValueTypeName="bool";wi.prototype.ValueBufferType=Array;wi.prototype.DefaultInterpolation=fr;wi.prototype.InterpolantFactoryMethodLinear=void 0;wi.prototype.InterpolantFactoryMethodSmooth=void 0;var So=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}};So.prototype.ValueTypeName="color";var bo=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}};bo.prototype.ValueTypeName="number";var Eo=class extends Ti{constructor(t,e,n,s){super(t,e,n,s)}interpolate_(t,e,n,s){let r=this.resultBuffer,a=this.sampleValues,o=this.valueSize,l=(n-e)/(s-e),c=t*o;for(let h=c+o;c!==h;c+=4)qn.slerpFlat(r,0,a,c-o,a,c,l);return r}},Vr=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}InterpolantFactoryMethodLinear(t){return new Eo(this.times,this.values,this.getValueSize(),t)}};Vr.prototype.ValueTypeName="quaternion";Vr.prototype.InterpolantFactoryMethodSmooth=void 0;var Ai=class extends vn{constructor(t,e,n){super(t,e,n)}};Ai.prototype.ValueTypeName="string";Ai.prototype.ValueBufferType=Array;Ai.prototype.DefaultInterpolation=fr;Ai.prototype.InterpolantFactoryMethodLinear=void 0;Ai.prototype.InterpolantFactoryMethodSmooth=void 0;var To=class extends vn{constructor(t,e,n,s){super(t,e,n,s)}};To.prototype.ValueTypeName="vector";var wo=class{constructor(t,e,n){let s=this,r=!1,a=0,o=0,l,c=[];this.onStart=void 0,this.onLoad=t,this.onProgress=e,this.onError=n,this._abortController=null,this.itemStart=function(h){o++,r===!1&&s.onStart!==void 0&&s.onStart(h,a,o),r=!0},this.itemEnd=function(h){a++,s.onProgress!==void 0&&s.onProgress(h,a,o),a===o&&(r=!1,s.onLoad!==void 0&&s.onLoad())},this.itemError=function(h){s.onError!==void 0&&s.onError(h)},this.resolveURL=function(h){return h=h.normalize("NFC"),l?l(h):h},this.setURLModifier=function(h){return l=h,this},this.addHandler=function(h,u){return c.push(h,u),this},this.removeHandler=function(h){let u=c.indexOf(h);return u!==-1&&c.splice(u,2),this},this.getHandler=function(h){for(let u=0,d=c.length;u<d;u+=2){let f=c[u],x=c[u+1];if(f.global&&(f.lastIndex=0),f.test(h))return x}return null},this.abort=function(){return this.abortController.abort(),this._abortController=null,this}}get abortController(){return this._abortController||(this._abortController=new AbortController),this._abortController}},Id=new wo,Ao=class{constructor(t){this.manager=t!==void 0?t:Id,this.crossOrigin="anonymous",this.withCredentials=!1,this.path="",this.resourcePath="",this.requestHeader={},this.priority="auto",this.cache="default",typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}load(){}loadAsync(t,e){let n=this;return new Promise(function(s,r){n.load(t,s,e,r)})}parse(){}setCrossOrigin(t){return this.crossOrigin=t,this}setWithCredentials(t){return this.withCredentials=t,this}setPath(t){return this.path=t,this}setResourcePath(t){return this.resourcePath=t,this}setRequestHeader(t){return this.requestHeader=t,this}setPriority(t){return this.priority=t,this}setCache(t){return this.cache=t,this}abort(){return this}};Ao.DEFAULT_MATERIAL_NAME="__DEFAULT";var Os=class extends $e{static registerNode(t){this.prototype._lightNode=t}constructor(t,e=1){super(),this.isLight=!0,this.type="Light",this.color=new qt(t),this.intensity=e}copy(t,e){return super.copy(t,e),this.color.copy(t.color),this.intensity=t.intensity,this}toJSON(t){let e=super.toJSON(t);return e.object.color=this.color.getHex(),e.object.intensity=this.intensity,e}},Wr=class extends Os{constructor(t,e,n){super(t,n),this.isHemisphereLight=!0,this.type="HemisphereLight",this.position.copy($e.DEFAULT_UP),this.updateMatrix(),this.groundColor=new qt(e)}copy(t,e){return super.copy(t,e),this.groundColor.copy(t.groundColor),this}toJSON(t){let e=super.toJSON(t);return e.object.groundColor=this.groundColor.getHex(),e}},_c=new pe,Du=new B,Nu=new B,Xr=class{constructor(t){this.camera=t,this.intensity=1,this.bias=0,this.biasNode=null,this.filterNode=null,this.shadowNode=null,this.normalBias=0,this.radius=1,this.blurSamples=8,this.mapSize=new dt(512,512),this.mapType=fn,this.map=null,this.mapPass=null,this.matrix=new pe,this.autoUpdate=!0,this.needsUpdate=!1,this._frustum=new bi,this._frameExtents=new dt(1,1),this._viewportCount=1,this._viewports=[new Ae(0,0,1,1)]}getViewportCount(){return this._viewportCount}getCamera(){return this.camera}getFrustum(){return this._frustum}updateMatrices(t){let e=this.camera;Du.setFromMatrixPosition(t.matrixWorld),e.position.copy(Du),Nu.setFromMatrixPosition(t.target.matrixWorld),e.lookAt(Nu),e.updateMatrixWorld(),this._updateMatrix(e,this.matrix,this._frustum)}_updateMatrix(t,e,n,s){_c.multiplyMatrices(t.projectionMatrix,t.matrixWorldInverse),n.setFromProjectionMatrix(_c,t.coordinateSystem,t.reversedDepth);let r=this._frameExtents,a=s?s.z/r.x:1,o=s?s.w/r.y:1,l=s?s.x/r.x:0,c=s?s.y/r.y:0;t.coordinateSystem===Ts||t.reversedDepth?e.set(.5*a,0,0,.5*a+l,0,.5*o,0,.5*o+c,0,0,1,0,0,0,0,1):e.set(.5*a,0,0,.5*a+l,0,.5*o,0,.5*o+c,0,0,.5,.5,0,0,0,1),e.multiply(_c)}getViewport(t){return this._viewports[t]}getFrameExtents(){return this._frameExtents}dispose(){this.map&&this.map.dispose(),this.mapPass&&this.mapPass.dispose()}copy(t){return this.camera=t.camera.clone(),this.intensity=t.intensity,this.bias=t.bias,this.radius=t.radius,this.autoUpdate=t.autoUpdate,this.needsUpdate=t.needsUpdate,this.normalBias=t.normalBias,this.blurSamples=t.blurSamples,this.mapSize.copy(t.mapSize),this.mapType=t.mapType,this.biasNode=t.biasNode,this.filterNode=t.filterNode,this}clone(){return new this.constructor().copy(this)}toJSON(){let t={};return t.intensity=this.intensity,t.bias=this.bias,t.normalBias=this.normalBias,t.radius=this.radius,t.autoUpdate=this.autoUpdate,t.blurSamples=this.blurSamples,t.mapSize=this.mapSize.toArray(),t.mapType=this.mapType,t.camera=this.camera.toJSON(!1).object,delete t.camera.matrix,t}},Va=new B,Wa=new qn,Gn=new B,qr=class extends $e{constructor(){super(),this.isCamera=!0,this.type="Camera",this.matrixWorldInverse=new pe,this.projectionMatrix=new pe,this.projectionMatrixInverse=new pe,this.coordinateSystem=En,this._reversedDepth=!1}get reversedDepth(){return this._reversedDepth}copy(t,e){return super.copy(t,e),this.matrixWorldInverse.copy(t.matrixWorldInverse),this.projectionMatrix.copy(t.projectionMatrix),this.projectionMatrixInverse.copy(t.projectionMatrixInverse),this.coordinateSystem=t.coordinateSystem,this}getWorldDirection(t){return super.getWorldDirection(t).negate()}updateMatrixWorld(t){super.updateMatrixWorld(t),this.matrixWorld.decompose(Va,Wa,Gn),Gn.x===1&&Gn.y===1&&Gn.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(Va,Wa,Gn.set(1,1,1)).invert()}updateWorldMatrix(t,e,n=!1){let s=super.updateWorldMatrix(t,e,n);return this.matrixWorld.decompose(Va,Wa,Gn),Gn.x===1&&Gn.y===1&&Gn.z===1?this.matrixWorldInverse.copy(this.matrixWorld).invert():this.matrixWorldInverse.compose(Va,Wa,Gn.set(1,1,1)).invert(),s}clone(){return new this.constructor().copy(this)}},Mi=new B,Uu=new dt,Fu=new dt,dn=class extends qr{constructor(t=50,e=1,n=.1,s=2e3){super(),this.isPerspectiveCamera=!0,this.type="PerspectiveCamera",this.fov=t,this.zoom=1,this.near=n,this.far=s,this.focus=10,this.aspect=e,this.view=null,this.filmGauge=35,this.filmOffset=0,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.fov=t.fov,this.zoom=t.zoom,this.near=t.near,this.far=t.far,this.focus=t.focus,this.aspect=t.aspect,this.view=t.view===null?null:Object.assign({},t.view),this.filmGauge=t.filmGauge,this.filmOffset=t.filmOffset,this}setFocalLength(t){let e=.5*this.getFilmHeight()/t;this.fov=io*2*Math.atan(e),this.updateProjectionMatrix()}getFocalLength(){let t=Math.tan(Xl*.5*this.fov);return .5*this.getFilmHeight()/t}getEffectiveFOV(){return io*2*Math.atan(Math.tan(Xl*.5*this.fov)/this.zoom)}getFilmWidth(){return this.filmGauge*Math.min(this.aspect,1)}getFilmHeight(){return this.filmGauge/Math.max(this.aspect,1)}getViewBounds(t,e,n){Mi.set(-1,-1,.5).applyMatrix4(this.projectionMatrixInverse),e.set(Mi.x,Mi.y).multiplyScalar(-t/Mi.z),Mi.set(1,1,.5).applyMatrix4(this.projectionMatrixInverse),n.set(Mi.x,Mi.y).multiplyScalar(-t/Mi.z)}getViewSize(t,e){return this.getViewBounds(t,Uu,Fu),e.subVectors(Fu,Uu)}setViewOffset(t,e,n,s,r,a){this.aspect=t/e,this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=this.near,e=t*Math.tan(Xl*.5*this.fov)/this.zoom,n=2*e,s=this.aspect*n,r=-.5*s,a=this.view;if(this.view!==null&&this.view.enabled){let l=a.fullWidth,c=a.fullHeight;r+=a.offsetX*s/l,e-=a.offsetY*n/c,s*=a.width/l,n*=a.height/c}let o=this.filmOffset;o!==0&&(r+=t*o/this.getFilmWidth()),this.projectionMatrix.makePerspective(r,r+s,e,e-n,t,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.fov=this.fov,e.object.zoom=this.zoom,e.object.near=this.near,e.object.far=this.far,e.object.focus=this.focus,e.object.aspect=this.aspect,this.view!==null&&(e.object.view=Object.assign({},this.view)),e.object.filmGauge=this.filmGauge,e.object.filmOffset=this.filmOffset,e}};var Ac=class extends Xr{constructor(){super(new dn(90,1,.5,500)),this.isPointLightShadow=!0}},Ri=class extends Os{constructor(t,e,n=0,s=2){super(t,e),this.isPointLight=!0,this.type="PointLight",this.distance=n,this.decay=s,this.shadow=new Ac}get power(){return this.intensity*4*Math.PI}set power(t){this.intensity=t/(4*Math.PI)}dispose(){super.dispose(),this.shadow.dispose()}copy(t,e){return super.copy(t,e),this.distance=t.distance,this.decay=t.decay,this.shadow=t.shadow.clone(),this}toJSON(t){let e=super.toJSON(t);return e.object.distance=this.distance,e.object.decay=this.decay,e.object.shadow=this.shadow.toJSON(),e}},Zi=class extends qr{constructor(t=-1,e=1,n=1,s=-1,r=.1,a=2e3){super(),this.isOrthographicCamera=!0,this.type="OrthographicCamera",this.zoom=1,this.view=null,this.left=t,this.right=e,this.top=n,this.bottom=s,this.near=r,this.far=a,this.updateProjectionMatrix()}copy(t,e){return super.copy(t,e),this.left=t.left,this.right=t.right,this.top=t.top,this.bottom=t.bottom,this.near=t.near,this.far=t.far,this.zoom=t.zoom,this.view=t.view===null?null:Object.assign({},t.view),this}setViewOffset(t,e,n,s,r,a){this.view===null&&(this.view={enabled:!0,fullWidth:1,fullHeight:1,offsetX:0,offsetY:0,width:1,height:1}),this.view.enabled=!0,this.view.fullWidth=t,this.view.fullHeight=e,this.view.offsetX=n,this.view.offsetY=s,this.view.width=r,this.view.height=a,this.updateProjectionMatrix()}clearViewOffset(){this.view!==null&&(this.view.enabled=!1),this.updateProjectionMatrix()}updateProjectionMatrix(){let t=(this.right-this.left)/(2*this.zoom),e=(this.top-this.bottom)/(2*this.zoom),n=(this.right+this.left)/2,s=(this.top+this.bottom)/2,r=n-t,a=n+t,o=s+e,l=s-e;if(this.view!==null&&this.view.enabled){let c=(this.right-this.left)/this.view.fullWidth/this.zoom,h=(this.top-this.bottom)/this.view.fullHeight/this.zoom;r+=c*this.view.offsetX,a=r+c*this.view.width,o-=h*this.view.offsetY,l=o-h*this.view.height}this.projectionMatrix.makeOrthographic(r,a,o,l,this.near,this.far,this.coordinateSystem,this.reversedDepth),this.projectionMatrixInverse.copy(this.projectionMatrix).invert()}toJSON(t){let e=super.toJSON(t);return e.object.zoom=this.zoom,e.object.left=this.left,e.object.right=this.right,e.object.top=this.top,e.object.bottom=this.bottom,e.object.near=this.near,e.object.far=this.far,this.view!==null&&(e.object.view=Object.assign({},this.view)),e}},Rc=class extends Xr{constructor(){super(new Zi(-5,5,5,-5,.5,500)),this.isDirectionalLightShadow=!0}},Bs=class extends Os{constructor(t,e){super(t,e),this.isDirectionalLight=!0,this.type="DirectionalLight",this.position.copy($e.DEFAULT_UP),this.updateMatrix(),this.target=new $e,this.shadow=new Rc}dispose(){super.dispose(),this.shadow.dispose()}copy(t,e){return super.copy(t,e),this.target=t.target.clone(),this.shadow=t.shadow.clone(),this}toJSON(t){let e=super.toJSON(t);return e.object.shadow=this.shadow.toJSON(),e.object.target=this.target.uuid,e}};var Ms=-90,Ss=1,ks=class extends $e{constructor(t,e,n){super(),this.type="CubeCamera",this.renderTarget=n,this.coordinateSystem=null,this.activeMipmapLevel=0;let s=new dn(Ms,Ss,t,e);s.layers=this.layers,this.add(s);let r=new dn(Ms,Ss,t,e);r.layers=this.layers,this.add(r);let a=new dn(Ms,Ss,t,e);a.layers=this.layers,this.add(a);let o=new dn(Ms,Ss,t,e);o.layers=this.layers,this.add(o);let l=new dn(Ms,Ss,t,e);l.layers=this.layers,this.add(l);let c=new dn(Ms,Ss,t,e);c.layers=this.layers,this.add(c)}updateCoordinateSystem(){let t=this.coordinateSystem,e=this.children.concat(),[n,s,r,a,o,l]=e;for(let c of e)this.remove(c);if(t===En)n.up.set(0,1,0),n.lookAt(1,0,0),s.up.set(0,1,0),s.lookAt(-1,0,0),r.up.set(0,0,-1),r.lookAt(0,1,0),a.up.set(0,0,1),a.lookAt(0,-1,0),o.up.set(0,1,0),o.lookAt(0,0,1),l.up.set(0,1,0),l.lookAt(0,0,-1);else if(t===Ts)n.up.set(0,-1,0),n.lookAt(-1,0,0),s.up.set(0,-1,0),s.lookAt(1,0,0),r.up.set(0,0,1),r.lookAt(0,1,0),a.up.set(0,0,-1),a.lookAt(0,-1,0),o.up.set(0,-1,0),o.lookAt(0,0,1),l.up.set(0,-1,0),l.lookAt(0,0,-1);else throw new Error("THREE.CubeCamera.updateCoordinateSystem(): Invalid coordinate system: "+t);for(let c of e)this.add(c),c.updateMatrixWorld()}update(t,e){this.parent===null&&this.updateMatrixWorld();let{renderTarget:n,activeMipmapLevel:s}=this;this.coordinateSystem!==t.coordinateSystem&&(this.coordinateSystem=t.coordinateSystem,this.updateCoordinateSystem());let[r,a,o,l,c,h]=this.children,u=t.getRenderTarget(),d=t.getActiveCubeFace(),f=t.getActiveMipmapLevel(),x=t.xr.enabled;t.xr.enabled=!1;let _=n.texture.mipmapsAutoUpdate;n.texture.mipmapsAutoUpdate=!1;let p=!1;t.isWebGLRenderer===!0?p=t.state.buffers.depth.getReversed():p=t.reversedDepthBuffer,t.setRenderTarget(n,0,s),p&&t.autoClear===!1&&t.clearDepth(),t.render(e,r),t.setRenderTarget(n,1,s),p&&t.autoClear===!1&&t.clearDepth(),t.render(e,a),t.setRenderTarget(n,2,s),p&&t.autoClear===!1&&t.clearDepth(),t.render(e,o),t.setRenderTarget(n,3,s),p&&t.autoClear===!1&&t.clearDepth(),t.render(e,l),t.setRenderTarget(n,4,s),p&&t.autoClear===!1&&t.clearDepth(),t.render(e,c),n.texture.mipmapsAutoUpdate=_,t.setRenderTarget(n,5,s),p&&t.autoClear===!1&&t.clearDepth(),t.render(e,h),t.setRenderTarget(u,d,f),t.xr.enabled=x,n.texture.needsPMREMUpdate=!0}},Ro=class extends dn{constructor(t=[]){super(),this.isArrayCamera=!0,this.isMultiViewCamera=!1,this.cameras=t,this.perCameraFrustumCulled=!1}};var ah="\\[\\]\\.:\\/",kp=new RegExp("["+ah+"]","g"),oh="[^"+ah+"]",zp="[^"+ah.replace("\\.","")+"]",Hp=/((?:WC+[\/:])*)/.source.replace("WC",oh),Gp=/(WCOD+)?/.source.replace("WCOD",zp),Vp=/(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC",oh),Wp=/\.(WC+)(?:\[(.+)\])?/.source.replace("WC",oh),Xp=new RegExp("^"+Hp+Gp+Vp+Wp+"$"),qp=["material","materials","bones","map"],Xa=["__proto__","constructor","prototype"],Cc=class{constructor(t,e,n){let s=n||Ce.parseTrackName(e);this._targetGroup=t,this._bindings=t.subscribe_(e,s)}getValue(t,e){this.bind();let n=this._targetGroup.nCachedObjects_,s=this._bindings[n];s!==void 0&&s.getValue(t,e)}setValue(t,e){let n=this._bindings;for(let s=this._targetGroup.nCachedObjects_,r=n.length;s!==r;++s)n[s].setValue(t,e)}bind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,n=t.length;e!==n;++e)t[e].bind()}unbind(){let t=this._bindings;for(let e=this._targetGroup.nCachedObjects_,n=t.length;e!==n;++e)t[e].unbind()}},Ce=class i{constructor(t,e,n){this.path=e,this.parsedPath=n||i.parseTrackName(e),this.node=i.findNode(t,this.parsedPath.nodeName),this.rootNode=t,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}static create(t,e,n){return t&&t.isAnimationObjectGroup?new i.Composite(t,e,n):new i(t,e,n)}static sanitizeNodeName(t){return t.replace(/\s/g,"_").replace(kp,"")}static parseTrackName(t){let e=Xp.exec(t);if(e===null)throw new Error("THREE.PropertyBinding: Cannot parse trackName: "+t);let n={nodeName:e[2],objectName:e[3],objectIndex:e[4],propertyName:e[5],propertyIndex:e[6]},s=n.nodeName&&n.nodeName.lastIndexOf(".");if(s!==void 0&&s!==-1){let r=n.nodeName.substring(s+1);qp.indexOf(r)!==-1&&(n.nodeName=n.nodeName.substring(0,s),n.objectName=r)}if(n.propertyName===null||n.propertyName.length===0)throw new Error("THREE.PropertyBinding: can not parse propertyName from trackName: "+t);return n}static findNode(t,e){if(e===void 0||e===""||e==="."||e===-1||e===t.name||e===t.uuid)return t;if(t.skeleton){let n=t.skeleton.getBoneByName(e);if(n!==void 0)return n}if(t.children){let n=function(r){for(let a=0;a<r.length;a++){let o=r[a];if(o.name===e||o.uuid===e)return o;let l=n(o.children);if(l)return l}return null},s=n(t.children);if(s)return s}return null}_getValue_unavailable(){}_setValue_unavailable(){}_getValue_direct(t,e){t[e]=this.targetObject[this.propertyName]}_getValue_array(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)t[e++]=n[s]}_getValue_arrayElement(t,e){t[e]=this.resolvedProperty[this.propertyIndex]}_getValue_toArray(t,e){this.resolvedProperty.toArray(t,e)}_setValue_direct(t,e){this.targetObject[this.propertyName]=t[e]}_setValue_direct_setNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.needsUpdate=!0}_setValue_direct_setMatrixWorldNeedsUpdate(t,e){this.targetObject[this.propertyName]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_array(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++]}_setValue_array_setNeedsUpdate(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++];this.targetObject.needsUpdate=!0}_setValue_array_setMatrixWorldNeedsUpdate(t,e){let n=this.resolvedProperty;for(let s=0,r=n.length;s!==r;++s)n[s]=t[e++];this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_arrayElement(t,e){this.resolvedProperty[this.propertyIndex]=t[e]}_setValue_arrayElement_setNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.needsUpdate=!0}_setValue_arrayElement_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty[this.propertyIndex]=t[e],this.targetObject.matrixWorldNeedsUpdate=!0}_setValue_fromArray(t,e){this.resolvedProperty.fromArray(t,e)}_setValue_fromArray_setNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.needsUpdate=!0}_setValue_fromArray_setMatrixWorldNeedsUpdate(t,e){this.resolvedProperty.fromArray(t,e),this.targetObject.matrixWorldNeedsUpdate=!0}_getValue_unbound(t,e){this.bind(),this.getValue(t,e)}_setValue_unbound(t,e){this.bind(),this.setValue(t,e)}bind(){let t=this.node,e=this.parsedPath,n=e.objectName,s=e.propertyName,r=e.propertyIndex;if(t||(t=i.findNode(this.rootNode,e.nodeName),this.node=t),this.getValue=this._getValue_unavailable,this.setValue=this._setValue_unavailable,!t){$t("PropertyBinding: No target node found for track: "+this.path+".");return}if(Xa.includes(n)||Xa.includes(e.objectIndex)||Xa.includes(s)||Xa.includes(r)){Wt("PropertyBinding: Can not bind to unsafe property for track: "+this.path+".");return}if(n){let c=e.objectIndex;switch(n){case"materials":if(!t.material){Wt("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.materials){Wt("PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.",this);return}t=t.material.materials;break;case"bones":if(!t.skeleton){Wt("PropertyBinding: Can not bind to bones as node does not have a skeleton.",this);return}t=t.skeleton.bones;for(let h=0;h<t.length;h++)if(t[h].name===c){c=h;break}break;case"map":if("map"in t){t=t.map;break}if(!t.material){Wt("PropertyBinding: Can not bind to material as node does not have a material.",this);return}if(!t.material.map){Wt("PropertyBinding: Can not bind to material.map as node.material does not have a map.",this);return}t=t.material.map;break;default:if(t[n]===void 0){Wt("PropertyBinding: Can not bind to objectName of node undefined.",this);return}t=t[n]}if(c!==void 0){if(t[c]===void 0){Wt("PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.",this,t);return}t=t[c]}}let a=t[s];if(a===void 0){let c=e.nodeName;Wt("PropertyBinding: Trying to update property for track: "+c+"."+s+" but it wasn't found.",t);return}let o=this.Versioning.None;this.targetObject=t,t.isMaterial===!0?o=this.Versioning.NeedsUpdate:t.isObject3D===!0&&(o=this.Versioning.MatrixWorldNeedsUpdate);let l=this.BindingType.Direct;if(r!==void 0){if(s==="morphTargetInfluences"){if(!t.geometry){Wt("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.",this);return}if(!t.geometry.morphAttributes){Wt("PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.",this);return}t.morphTargetDictionary[r]!==void 0&&(r=t.morphTargetDictionary[r])}if(a[r]===void 0){Wt("PropertyBinding: Trying to update property index for track: "+this.path+" but it wasn't found.",t);return}l=this.BindingType.ArrayElement,this.resolvedProperty=a,this.propertyIndex=r}else a.fromArray!==void 0&&a.toArray!==void 0?(l=this.BindingType.HasFromToArray,this.resolvedProperty=a):Array.isArray(a)?(l=this.BindingType.EntireArray,this.resolvedProperty=a):this.propertyName=s;this.getValue=this.GetterByBindingType[l],this.setValue=this.SetterByBindingTypeAndVersioning[l][o]}unbind(){this.node=null,this.getValue=this._getValue_unbound,this.setValue=this._setValue_unbound}};Ce.Composite=Cc;Ce.prototype.BindingType={Direct:0,EntireArray:1,ArrayElement:2,HasFromToArray:3};Ce.prototype.Versioning={None:0,NeedsUpdate:1,MatrixWorldNeedsUpdate:2};Ce.prototype.GetterByBindingType=[Ce.prototype._getValue_direct,Ce.prototype._getValue_array,Ce.prototype._getValue_arrayElement,Ce.prototype._getValue_toArray];Ce.prototype.SetterByBindingTypeAndVersioning=[[Ce.prototype._setValue_direct,Ce.prototype._setValue_direct_setNeedsUpdate,Ce.prototype._setValue_direct_setMatrixWorldNeedsUpdate],[Ce.prototype._setValue_array,Ce.prototype._setValue_array_setNeedsUpdate,Ce.prototype._setValue_array_setMatrixWorldNeedsUpdate],[Ce.prototype._setValue_arrayElement,Ce.prototype._setValue_arrayElement_setNeedsUpdate,Ce.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate],[Ce.prototype._setValue_fromArray,Ce.prototype._setValue_fromArray_setNeedsUpdate,Ce.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate]];var J_=new Float32Array(1);var Ou=new pe,Yr=class{constructor(t,e,n=0,s=1/0){this.ray=new Tr(t,e),this.near=n,this.far=s,this.camera=null,this.layers=new Rs,this.params={Mesh:{},Line:{threshold:1},LOD:{},Points:{threshold:1},Sprite:{}}}set(t,e){this.ray.set(t,e)}setFromCamera(t,e){e.isPerspectiveCamera?(this.ray.origin.setFromMatrixPosition(e.matrixWorld),this.ray.direction.set(t.x,t.y,.5).unproject(e).sub(this.ray.origin).normalize(),this.camera=e):e.isOrthographicCamera?(this.ray.origin.set(t.x,t.y,e.projectionMatrix.elements[14]).unproject(e),this.ray.direction.set(0,0,-1).transformDirection(e.matrixWorld),this.camera=e):Wt("Raycaster: Unsupported camera type: "+e.type)}setFromXRController(t){return Ou.identity().extractRotation(t.matrixWorld),this.ray.origin.setFromMatrixPosition(t.matrixWorld),this.ray.direction.set(0,0,-1).applyMatrix4(Ou),this}intersectObject(t,e=!0,n=[]){return Ic(t,this,n,e),n.sort(Bu),n}intersectObjects(t,e=!0,n=[]){for(let s=0,r=t.length;s<r;s++)Ic(t[s],this,n,e);return n.sort(Bu),n}};function Bu(i,t){return i.distance-t.distance}function Ic(i,t,e,n){let s=!0;if(i.layers.test(t.layers)&&i.raycast(t,e)===!1&&(s=!1),s===!0&&n===!0){let r=i.children;for(let a=0,o=r.length;a<o;a++)Ic(r[a],t,e,!0)}}var fh=class fh{constructor(t,e,n,s){this.elements=[1,0,0,1],t!==void 0&&this.set(t,e,n,s)}identity(){return this.set(1,0,0,1),this}fromArray(t,e=0){for(let n=0;n<4;n++)this.elements[n]=t[n+e];return this}set(t,e,n,s){let r=this.elements;return r[0]=t,r[2]=e,r[1]=n,r[3]=s,this}};fh.prototype.isMatrix2=!0;var Pc=fh;function lh(i,t,e,n){let s=Yp(n);switch(e){case Kc:return i*t;case Uo:return i*t/s.components*s.byteLength;case Fo:return i*t/s.components*s.byteLength;case Pi:return i*t*2/s.components*s.byteLength;case Oo:return i*t*2/s.components*s.byteLength;case Qc:return i*t*3/s.components*s.byteLength;case On:return i*t*4/s.components*s.byteLength;case Bo:return i*t*4/s.components*s.byteLength;case Qr:case jr:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*8;case ta:case ea:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case zo:case Go:return Math.max(i,16)*Math.max(t,8)/4;case ko:case Ho:return Math.max(i,8)*Math.max(t,8)/2;case Vo:case Wo:case qo:case Yo:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*8;case Xo:case na:case $o:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case Zo:return Math.floor((i+3)/4)*Math.floor((t+3)/4)*16;case Jo:return Math.floor((i+4)/5)*Math.floor((t+3)/4)*16;case Ko:return Math.floor((i+4)/5)*Math.floor((t+4)/5)*16;case Qo:return Math.floor((i+5)/6)*Math.floor((t+4)/5)*16;case jo:return Math.floor((i+5)/6)*Math.floor((t+5)/6)*16;case tl:return Math.floor((i+7)/8)*Math.floor((t+4)/5)*16;case el:return Math.floor((i+7)/8)*Math.floor((t+5)/6)*16;case nl:return Math.floor((i+7)/8)*Math.floor((t+7)/8)*16;case il:return Math.floor((i+9)/10)*Math.floor((t+4)/5)*16;case sl:return Math.floor((i+9)/10)*Math.floor((t+5)/6)*16;case rl:return Math.floor((i+9)/10)*Math.floor((t+7)/8)*16;case al:return Math.floor((i+9)/10)*Math.floor((t+9)/10)*16;case ol:return Math.floor((i+11)/12)*Math.floor((t+9)/10)*16;case ll:return Math.floor((i+11)/12)*Math.floor((t+11)/12)*16;case cl:case hl:case ul:return Math.ceil(i/4)*Math.ceil(t/4)*16;case dl:case fl:return Math.ceil(i/4)*Math.ceil(t/4)*8;case ia:case pl:return Math.ceil(i/4)*Math.ceil(t/4)*16}throw new Error(`Unable to determine texture byte length for ${e} format.`)}function Yp(i){switch(i){case fn:case Yc:return{byteLength:1,components:1};case Gs:case $c:case Fn:return{byteLength:2,components:1};case Do:case No:return{byteLength:2,components:4};case Un:case Lo:case Mn:return{byteLength:4,components:1};case Zc:case Jc:return{byteLength:4,components:3}}throw new Error(`THREE.TextureUtils: Unknown texture type ${i}.`)}typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register",{detail:{revision:"188"}}));typeof window<"u"&&(window.__THREE__?$t("WARNING: Multiple instances of Three.js being imported."):window.__THREE__="188");function Qd(){let i=null,t=!1,e=null,n=null;function s(r,a){n=i.requestAnimationFrame(s),e(r,a)}return{start:function(){t!==!0&&e!==null&&i!==null&&(n=i.requestAnimationFrame(s),t=!0)},stop:function(){i!==null&&i.cancelAnimationFrame(n),t=!1},setAnimationLoop:function(r){e=r},setContext:function(r){i=r}}}function Zp(i){let t=new WeakMap;function e(l,c){let h=l.array,u=l.usage,d=h.byteLength,f=i.createBuffer();i.bindBuffer(c,f),i.bufferData(c,h,u),l.onUploadCallback();let x;if(h instanceof Float32Array)x=i.FLOAT;else if(typeof Float16Array<"u"&&h instanceof Float16Array)x=i.HALF_FLOAT;else if(h instanceof Uint16Array)x=i.UNSIGNED_SHORT;else if(h instanceof Int16Array)x=i.SHORT;else if(h instanceof Uint32Array)x=i.UNSIGNED_INT;else if(h instanceof Int32Array)x=i.INT;else if(h instanceof Int8Array)x=i.BYTE;else if(h instanceof Uint8Array)x=i.UNSIGNED_BYTE;else if(h instanceof Uint8ClampedArray)x=i.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+h);return{buffer:f,type:x,bytesPerElement:h.BYTES_PER_ELEMENT,version:l.version,size:d}}function n(l,c,h){let u=c.array,d=c.updateRanges;if(i.bindBuffer(h,l),d.length===0)i.bufferSubData(h,0,u);else{d.sort(s);let f=0;for(let x=1;x<d.length;x++){let _=d[f],p=d[x];p.start<=_.start+_.count+1?_.count=Math.max(_.count,p.start+p.count-_.start):(++f,d[f]=p)}d.length=f+1;for(let x=0,_=d.length;x<_;x++){let p=d[x];i.bufferSubData(h,p.start*u.BYTES_PER_ELEMENT,u,p.start,p.count)}c.clearUpdateRanges()}c.onUploadCallback()}function s(l,c){return l.start-c.start}function r(l){return l.isInterleavedBufferAttribute&&(l=l.data),t.get(l)}function a(l){l.isInterleavedBufferAttribute&&(l=l.data);let c=t.get(l);c&&(i.deleteBuffer(c.buffer),t.delete(l))}function o(l,c){if(l.isInterleavedBufferAttribute&&(l=l.data),l.isGLBufferAttribute){let u=t.get(l);(!u||u.version<l.version)&&t.set(l,{buffer:l.buffer,type:l.type,bytesPerElement:l.elementSize,version:l.version});return}let h=t.get(l);if(h===void 0)t.set(l,e(l,c));else if(h.version<l.version){if(h.size!==l.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");n(h.buffer,l,c),h.version=l.version}}return{get:r,remove:a,update:o}}var Jp=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,Kp=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,Qp=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,jp=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,tm=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,em=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,nm=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	#if defined( STANDARD )
		reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion( ambientOcclusion, material.diffuseContribution );
	#else
		reflectedLight.indirectDiffuse *= ambientOcclusion;
	#endif
	#if defined( USE_CLEARCOAT )
		clearcoatSpecularIndirect *= computeSpecularOcclusion( saturate( dot( geometryClearcoatNormal, geometryViewDir ) ), ambientOcclusion, material.clearcoatRoughness );
	#endif
	#if defined( USE_SHEEN )
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		float specularOcclusion = computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
		reflectedLight.indirectSpecular *= computeMultiBounceOcclusion( specularOcclusion, material.specularColorBlended );
	#endif
#endif`,im=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,sm=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec4 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 );
	}
#endif`,rm=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,am=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,om=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,lm=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,cm=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,hm=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,um=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,dm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,fm=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,pm=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,mm=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#endif`,gm=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#endif`,xm=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec4 vColor;
#endif`,_m=`#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec4( 1.0 );
#endif
#ifdef USE_COLOR_ALPHA
	vColor *= color;
#elif defined( USE_COLOR )
	vColor.rgb *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.rgb *= instanceColor.rgb;
#endif
#ifdef USE_BATCHING_COLOR
	vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif`,ym=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
#define inverseTransformDirection transformDirectionByInverseViewMatrix
vec3 transformNormalByInverseViewMatrix( in vec3 normal, in mat4 viewMatrix ) {
	return normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
}
vec3 transformDirectionByInverseViewMatrix( in vec3 dir, in mat4 viewMatrix ) {
	return normalize( ( vec4( dir, 0.0 ) * viewMatrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,vm=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
#endif`,Mm=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Sm=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,bm=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Em=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Tm="gl_FragColor = linearToOutputTexel( gl_FragColor );",wm=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,Am=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * reflectVec );
		#ifdef ENVMAP_BLENDING_MULTIPLY
			outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_MIX )
			outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
		#elif defined( ENVMAP_BLENDING_ADD )
			outgoingLight += envColor.xyz * specularStrength * reflectivity;
		#endif
	#endif
#endif`,Rm=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform mat3 envMapRotation;
	uniform samplerCube envMap;
	#ifdef ENVMAP_TYPE_PMREM
		float roughnessToMip( const in float roughness ) {
			float r = clamp( roughness, 0.0, 1.0 );
			return ENVMAP_MAX_LOD * r * ( 2.0 - r );
		}
	#endif
#endif`,Cm=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Im=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS

		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Pm=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,Lm=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Dm=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Nm=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Um=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Fm=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( textureLod( gradientMap, coord, 0.0 ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,Om=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,Bm=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,km=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,zm=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_SUN_LIGHTS > 0
	struct SunLight {
		vec3 direction;
		vec3 color;
	};
	uniform SunLight sunLights[ NUM_SUN_LIGHTS ];
	void getSunLightInfo( const in SunLight sunLight, out IncidentLight light ) {
		light.color = sunLight.color;
		light.direction = sunLight.direction;
		light.visible = true;
	}
#endif
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
	vec3 getHemisphereLightRadiance( const in HemisphereLight hemiLight, const in vec3 radianceVec, const in float roughness ) {
		float alpha = pow2( roughness );
		float t = 2.0 * alpha / ( 1.0 + alpha );
		float dotRL = dot( radianceVec, hemiLight.direction );
		float pixelHalfWidth = 0.5 * length( vec2( dFdx( dotRL ), dFdy( dotRL ) ) );
		float lobeWidth2 = pow2( t ) * ( 1.0 - pow2( dotRL ) );
		float upper = sqrt( pow2( dotRL + pixelHalfWidth ) + lobeWidth2 );
		float lower = sqrt( pow2( dotRL - pixelHalfWidth ) + lobeWidth2 );
		float hemiSpecularWeight = saturate( dotRL / max( upper + lower, 2e-4 ) + 0.5 );
		return mix( hemiLight.groundColor, hemiLight.skyColor, hemiSpecularWeight ) * RECIPROCAL_PI;
	}
#endif
vec3 getIndirectLightRadiance( const in vec3 lookupVec, const in vec3 lookupNormal, const in float roughness ) {
	vec3 radiance = getAmbientLightIrradiance( ambientLightColor ) * RECIPROCAL_PI;
	#if ( NUM_HEMI_LIGHTS > 0 )
		vec3 radianceVec = normalize( mix( lookupVec, lookupNormal, pow4( roughness ) ) );
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			radiance += getHemisphereLightRadiance( hemisphereLights[ i ], radianceVec, roughness );
		}
		#pragma unroll_loop_end
	#endif
	return radiance;
}
#include <lightprobes_pars_fragment>`,Hm=`#ifdef USE_ANISOTROPY
	vec3 getAnisotropyBentNormal( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
		vec3 bentNormal = cross( bitangent, viewDir );
		bentNormal = normalize( cross( bentNormal, bitangent ) );
		return normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
	}
#endif
#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 worldNormal = transformNormalByInverseViewMatrix( normal, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_PMREM
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );
			vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_RETROREFLECTION
		vec3 getIBLRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
			#ifdef ENVMAP_TYPE_PMREM
				vec3 retroVec = normalize( mix( viewDir, normal, pow4( roughness ) ) );
				retroVec = transformDirectionByInverseViewMatrix( retroVec, viewMatrix );
				vec4 envMapColor = textureLod( envMap, envMapRotation * retroVec, roughnessToMip( roughness ) );
				return envMapColor.rgb * envMapIntensity;
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_PMREM
				return getIBLRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
		#ifdef USE_RETROREFLECTION
			vec3 getIBLAnisotropyRetroRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
				#ifdef ENVMAP_TYPE_PMREM
					return getIBLRetroRadiance( viewDir, getAnisotropyBentNormal( viewDir, normal, roughness, bitangent, anisotropy ), roughness );
				#else
					return vec3( 0.0 );
				#endif
			}
		#endif
	#endif
#endif`,Gm=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Vm=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Wm=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,Xm=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,qm=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.045 );
material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef USE_DIFFUSE_ROUGHNESS
	float diffuseRoughnessFactor = diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		diffuseRoughnessFactor *= texture2D( diffuseRoughnessMap, vDiffuseRoughnessMapUv ).r;
	#endif
	material.diffuseRoughness = saturate( diffuseRoughnessFactor );
#endif
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.045 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_RETROREFLECTION
	material.retroreflectivity = retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,Ym=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	vec2 dfg;
	vec3 multiScatteringCompensation;
	#ifdef USE_DIFFUSE_ROUGHNESS
		float diffuseRoughness;
	#endif
	#ifdef USE_RETROREFLECTION
		float retroreflectivity;
	#endif
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0Dielectric;
		vec3 iridescenceF0Metallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
#ifdef USE_DIFFUSE_ROUGHNESS
	const float EON_EPSILON = 1e-7;
	float FON_DirectionalAlbedo( const in float mu, const in float roughness, const in float A ) {
		float muComp = 1.0 - mu;
		float gOverPi = muComp * ( 0.0571085289 + muComp * ( 0.491881867 + muComp * ( - 0.332181442 + muComp * 0.0714429953 ) ) );
		return A * ( 1.0 + roughness * gOverPi );
	}
	vec3 BRDF_EON( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 diffuseColor, const in float roughness ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return BRDF_Lambert( rho );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float s = dot( lightDir, viewDir ) - dotNL * dotNV;
		float sOverT = ( s > 0.0 ) ? s / max( max( dotNL, dotNV ), EON_EPSILON ) : s;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		vec3 singleScatter = rho * RECIPROCAL_PI * A * ( 1.0 + roughness * sOverT );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		float albedoV = FON_DirectionalAlbedo( dotNV, roughness, A );
		float albedoL = FON_DirectionalAlbedo( dotNL, roughness, A );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		vec3 multiScatter = rhoMultiScatter * RECIPROCAL_PI
			* max( EON_EPSILON, 1.0 - albedoV )
			* max( EON_EPSILON, 1.0 - albedoL )
			/ max( EON_EPSILON, 1.0 - averageAlbedo );
		return singleScatter + multiScatter;
	}
	vec3 EON_DirectionalAlbedo( const in vec3 diffuseColor, const in float roughness, const in float dotNV ) {
		vec3 rho = saturate( diffuseColor );
		if ( roughness <= EON_EPSILON ) return rho;
		float A = 1.0 / ( 1.0 + ( 0.5 - 2.0 / ( 3.0 * PI ) ) * roughness );
		float directionalAlbedo = FON_DirectionalAlbedo( dotNV, roughness, A );
		float averageAlbedo = A * ( 1.0 + ( 2.0 / 3.0 - 28.0 / ( 15.0 * PI ) ) * roughness );
		vec3 rhoMultiScatter = rho * rho * averageAlbedo / max( vec3( EON_EPSILON ), vec3( 1.0 ) - rho * ( 1.0 - averageAlbedo ) );
		return rho * directionalAlbedo + rhoMultiScatter * ( 1.0 - directionalAlbedo );
	}
#endif
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		return 0.5 / max( gv + gl, EPSILON );
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = max( material.clearcoatRoughness, 0.045 );
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = max( material.roughness, 0.045 );
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float alphaT = max( material.alphaT, alpha );
		float V = V_GGX_SmithCorrelated_Anisotropic( alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = textureLod( dfgLUT, vec2( roughness, dotNV ), 0.0 ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec2 fab, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec2 fab, const in vec3 specularColor, const in float specularF90, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = textureLod( ltc_1, uv, 0.0 );
		vec4 t2 = textureLod( ltc_2, uv, 0.0 );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( material.specularF90 - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
		#ifdef USE_CLEARCOAT
			vec3 Ncc = geometryClearcoatNormal;
			vec2 uvClearcoat = LTC_Uv( Ncc, viewDir, material.clearcoatRoughness );
			vec4 t1Clearcoat = textureLod( ltc_1, uvClearcoat, 0.0 );
			vec4 t2Clearcoat = textureLod( ltc_2, uvClearcoat, 0.0 );
			mat3 mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3(             0, 1,             0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);
			vec3 fresnelClearcoat = material.clearcoatF0 * t2Clearcoat.x + ( material.clearcoatF90 - material.clearcoatF0 ) * t2Clearcoat.y;
			clearcoatSpecularDirect += lightColor * fresnelClearcoat * LTC_Evaluate( Ncc, viewDir, position, mInvClearcoat, rectCoords );
		#endif
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN

		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );

		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );

		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );

		irradiance *= sheenEnergyComp;

	#endif
	vec3 specularBRDF = BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
	#ifdef USE_RETROREFLECTION
		vec3 retroViewDir = reflect( - geometryViewDir, geometryNormal );
		vec3 retroSpecularBRDF = BRDF_GGX( directLight.direction, retroViewDir, geometryNormal, material );
		specularBRDF = mix( specularBRDF, retroSpecularBRDF, saturate( material.retroreflectivity ) );
	#endif
	reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	float dotVH = saturate( dot( geometryViewDir, halfDir ) );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, dotVH );
	#ifdef USE_RETROREFLECTION
		vec3 retroHalfDir = normalize( directLight.direction + retroViewDir );
		float dotRetroVH = saturate( dot( retroViewDir, retroHalfDir ) );
		vec3 retroF = F_Schlick( material.specularColor, material.specularF90, dotRetroVH );
		F = mix( F, retroF, saturate( material.retroreflectivity ) );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		vec3 diffuseBRDF = BRDF_EON( directLight.direction, geometryViewDir, geometryNormal, material.diffuseColor, material.diffuseRoughness ) * ( 1.0 - material.metalness );
	#else
		vec3 diffuseBRDF = BRDF_Lambert( material.diffuseContribution );
	#endif
	reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 singleScattering = vec3( 0.0 );
	vec3 multiScattering = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScattering, multiScattering );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScattering, multiScattering );
	#endif
	#ifdef USE_DIFFUSE_ROUGHNESS
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		vec3 diffuseAlbedo = EON_DirectionalAlbedo( material.diffuseColor, material.diffuseRoughness, dotNV ) * ( 1.0 - material.metalness );
		vec3 diffuse = irradiance * RECIPROCAL_PI * diffuseAlbedo * ( 1.0 - singleScattering - multiScattering );
	#else
		vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - singleScattering - multiScattering );
	#endif
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		sheenSpecularIndirect += irradiance * material.sheenColor * sheenAlbedo * RECIPROCAL_PI;
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( material.dfg, material.specularColor, material.specularF90, material.iridescence, material.iridescenceF0Dielectric, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( material.dfg, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceF0Metallic, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( material.dfg, material.specularColor, material.specularF90, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( material.dfg, material.diffuseColor, material.specularF90, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 indirectSpecular = radiance * ( singleScattering + multiScattering );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}
vec3 computeMultiBounceOcclusion( const in float visibility, const in vec3 albedo ) {
	vec3 a = 2.0404 * albedo - 0.3324;
	vec3 b = - 4.7951 * albedo + 0.6417;
	vec3 c = 2.7552 * albedo + 0.6903;
	return max( vec3( visibility ), ( ( visibility * a + b ) * visibility + c ) * visibility );
}`,$m=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		vec3 iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		vec3 iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0Dielectric = Schlick_to_F0( iridescenceFresnelDielectric, 1.0, dotNVi );
		material.iridescenceF0Metallic = Schlick_to_F0( iridescenceFresnelMetallic, 1.0, dotNVi );
	}
#endif
#ifdef STANDARD
	float dotNVms = saturate( dot( geometryNormal, geometryViewDir ) );
	material.dfg = textureLod( dfgLUT, vec2( material.roughness, dotNVms ), 0.0 ).rg;
	#if ( NUM_SUN_LIGHTS > 0 || NUM_DIR_LIGHTS > 0 || NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 )
		float EssMs = material.dfg.x + material.dfg.y;
		material.multiScatteringCompensation = 1.0 + material.specularColorBlended * ( 1.0 / EssMs - 1.0 );
	#endif
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )
	SunLight sunLight;
	#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHTS; i ++ ) {
		sunLight = sunLights[ i ];
		getSunLightInfo( sunLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SUN_LIGHT_SHADOWS )
		sunLightShadow = sunLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getSunShadow( sunShadowMap[ i ], sunLightShadow, UNROLLED_LOOP_INDEX ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_LIGHT_PROBE_GRIDS > 0
		vec3 probeWorldPos = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
		vec3 probeWorldNormal = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix );
		int probeGrid = - 1;
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( isInsideLightProbeGrid( probeWorldPos, probeWorldNormal, probesMin[ i ], probesMax[ i ], probesResolution[ i ] ) ) probeGrid = UNROLLED_LOOP_INDEX;
		}
		#pragma unroll_loop_end
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_LIGHT_PROBE_GRIDS; i ++ ) {
			if ( probeGrid == UNROLLED_LOOP_INDEX ) irradiance += getLightProbeGridIrradiance( probesSH[ i ], probesMin[ i ], probesMax[ i ], probesResolution[ i ], probeWorldPos, probeWorldNormal ) * probesIntensity[ i ];
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 radianceNormal = getAnisotropyBentNormal( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 radianceNormal = geometryNormal;
	#endif
	vec3 radiance = getIndirectLightRadiance( reflect( - geometryViewDir, radianceNormal ), radianceNormal, material.roughness );
	#ifdef USE_RETROREFLECTION
		radiance = mix( radiance, getIndirectLightRadiance( geometryViewDir, radianceNormal, material.roughness ), saturate( material.retroreflectivity ) );
	#endif
	vec3 clearcoatRadiance = vec3( 0.0 );
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIndirectLightRadiance( reflect( - geometryViewDir, geometryClearcoatNormal ), geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Zm=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
		#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
			irradiance += getIBLIrradiance( geometryNormal );
		#endif
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		vec3 iblRadiance = getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_RETROREFLECTION
		#ifdef USE_ANISOTROPY
			vec3 retroIBLRadiance = getIBLAnisotropyRetroRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
		#else
			vec3 retroIBLRadiance = getIBLRetroRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif
		iblRadiance = mix( iblRadiance, retroIBLRadiance, saturate( material.retroreflectivity ) );
	#endif
	radiance += iblRadiance;
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,Jm=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,Km=`#if NUM_LIGHT_PROBE_GRIDS > 0
uniform highp sampler3D probesSH[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMin[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesMax[ NUM_LIGHT_PROBE_GRIDS ];
uniform vec3 probesResolution[ NUM_LIGHT_PROBE_GRIDS ];
uniform float probesIntensity[ NUM_LIGHT_PROBE_GRIDS ];
bool isInsideLightProbeGrid( vec3 worldPos, vec3 worldNormal, vec3 probesMin, vec3 probesMax, vec3 probesResolution ) {
	vec3 spacing = ( probesMax - probesMin ) / probesResolution;
	vec3 samplePos = worldPos + worldNormal * spacing * 0.5 * step( 1.5, probesResolution );
	vec3 margin = spacing * 0.01;
	return all( greaterThanEqual( samplePos, probesMin - margin ) ) && all( lessThanEqual( samplePos, probesMax + margin ) );
}
vec3 getLightProbeGridIrradiance( highp sampler3D probesSH, vec3 probesMin, vec3 probesMax, vec3 probesResolution, vec3 worldPos, vec3 worldNormal ) {
	vec3 res = probesResolution;
	vec3 gridRange = probesMax - probesMin;
	vec3 probeSpacing = gridRange / res;
	vec3 samplePos = worldPos + worldNormal * probeSpacing * 0.5;
	vec3 uvw = clamp( ( samplePos - probesMin ) / gridRange, 0.5 / res, 1.0 - 0.5 / res );
	float nz          = res.z;
	float paddedSlices = nz + 2.0;
	float atlasDepth  = 7.0 * paddedSlices;
	float uvZBase     = uvw.z * nz + 1.0;
	vec4 s0 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase                       ) / atlasDepth ), 0.0 );
	vec4 s1 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase +       paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s2 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 2.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s3 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 3.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s4 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 4.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s5 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 5.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec4 s6 = textureLod( probesSH, vec3( uvw.xy, ( uvZBase + 6.0 * paddedSlices   ) / atlasDepth ), 0.0 );
	vec3 c0 = s0.xyz;
	vec3 c1 = vec3( s0.w, s1.xy );
	vec3 c2 = vec3( s1.zw, s2.x );
	vec3 c3 = s2.yzw;
	vec3 c4 = s3.xyz;
	vec3 c5 = vec3( s3.w, s4.xy );
	vec3 c6 = vec3( s4.zw, s5.x );
	vec3 c7 = s5.yzw;
	vec3 c8 = s6.xyz;
	float x = worldNormal.x, y = worldNormal.y, z = worldNormal.z;
	vec3 result = c0 * 0.886227;
	result += c1 * 2.0 * 0.511664 * y;
	result += c2 * 2.0 * 0.511664 * z;
	result += c3 * 2.0 * 0.511664 * x;
	result += c4 * 2.0 * 0.429043 * x * y;
	result += c5 * 2.0 * 0.429043 * y * z;
	result += c6 * ( 0.743125 * z * z - 0.247708 );
	result += c7 * 2.0 * 0.429043 * x * z;
	result += c8 * 0.429043 * ( x * x - y * y );
	return max( result, vec3( 0.0 ) );
}
#endif`,Qm=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,jm=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,t0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,e0=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,n0=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,i0=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,s0=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,r0=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,a0=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,o0=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,l0=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,c0=`#if defined( USE_MORPHCOLORS )
	#if defined( USE_COLOR_ALPHA )
		vColor *= morphTargetBaseInfluence;
	#elif defined( USE_COLOR )
		vColor.rgb *= morphTargetBaseInfluence;
	#endif
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor.rgb += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,h0=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,u0=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,d0=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,f0=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#ifdef DOUBLE_SIDED
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#ifdef DOUBLE_SIDED
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,p0=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#if defined( USE_PACKED_NORMALMAP )
		mapN = vec3( mapN.xy, sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ) );
	#endif
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,m0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,g0=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,x0=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
		#ifdef FLIP_SIDED
			vBitangent = - vBitangent;
		#endif
	#endif
#endif`,_0=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,y0=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,v0=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,M0=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,S0=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,b0=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,E0=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	#ifdef USE_REVERSED_DEPTH_BUFFER

		return depth * ( far - near ) - far;
	#else
		return depth * ( near - far ) - near;
	#endif
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {

	#ifdef USE_REVERSED_DEPTH_BUFFER
		return ( near * far ) / ( ( near - far ) * depth - near );
	#else
		return ( near * far ) / ( ( far - near ) * depth - far );
	#endif
}`,T0=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,w0=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,A0=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,R0=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,C0=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,I0=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,P0=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		#define SUN_LIGHT_CASCADES 2
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#else
			uniform sampler2D sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ];
		#endif
		uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * SUN_LIGHT_CASCADES ];
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
		struct SunLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				vec2 radius = shadowRadius * texelSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = textureLod( shadowMap, shadowCoord.xy, 0.0 ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif

				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadowCoord.z -= shadowBias;
			#else
				shadowCoord.z += shadowBias;
			#endif
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = textureLod( shadowMap, shadowCoord.xy, 0.0 ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_SUN_LIGHT_SHADOWS > 0
		float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow sunLightShadow,
			int shadowIndex
		) {
			vec4 shadowWorldPosition = vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * sunLightShadow.shadowNormalBias, 1.0 );
			float viewDepth = vSunShadowWorldPosition.w;
			int cascadeOffset = shadowIndex * SUN_LIGHT_CASCADES;
			float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				vec4 cascade = sunShadowCascade[ cascadeOffset + i ];
				if ( viewDepth >= cascade.x && viewDepth < cascade.y ) {
					float cascadeShadow = getShadow(
						shadowMap,
						sunLightShadow.shadowMapSize,
						sunLightShadow.shadowIntensity,
						sunLightShadow.shadowBias,
						sunLightShadow.shadowRadius,
						sunShadowMatrix[ cascadeOffset + i ] * shadowWorldPosition
					);
					shadow = mix( cascadeShadow, shadow, smoothstep( cascade.z, cascade.y, viewDepth ) );
				}
			}
			return shadow;
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float lightDistance = length( lightToPosition );
			float depthRange = shadowCameraFar - shadowCameraNear;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				float depthA = - shadowCameraNear / depthRange - shadowBias;
				float depthB = shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#else
				float depthA = shadowCameraFar / depthRange + shadowBias;
				float depthB = - shadowCameraNear * shadowCameraFar / ( depthRange * lightDistance );
			#endif
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
			shadow = 0.0;
			for ( int i = 0; i < 5; i ++ ) {
				vec2 offset = vogelDiskSample( i, 5, phi );
				vec3 direction = bd3D + ( tangent * offset.x + bitangent * offset.y ) * texelSize;
				vec3 absDirection = abs( direction );
				float dp = depthA + depthB / max( max( absDirection.x, absDirection.y ), absDirection.z );
				shadow += texture( shadowMap, vec4( direction, dp ) );
			}
			shadow *= 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			vec3 bd3D = normalize( lightToPosition );
			float depth = textureLod( shadowMap, bd3D, 0.0 ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				depth = 1.0 - depth;
			#endif
			shadow = step( dp, depth );
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,L0=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
		varying vec4 vSunShadowWorldPosition;
		varying vec3 vSunShadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,D0=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SUN_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	#ifdef HAS_NORMAL
		vec3 shadowWorldNormal = transformNormalByInverseViewMatrix( transformedNormal, viewMatrix );
	#else
		vec3 shadowWorldNormal = vec3( 0.0 );
	#endif
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_SUN_LIGHT_SHADOWS > 0
		vSunShadowWorldPosition = vec4( worldPosition.xyz, - mvPosition.z );
		vSunShadowWorldNormal = shadowWorldNormal;
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,N0=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_SUN_LIGHT_SHADOWS > 0
	SunLightShadow sunLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SUN_LIGHT_SHADOWS; i ++ ) {
		sunLight = sunLightShadows[ i ];
		shadow *= receiveShadow ? getSunShadow( sunShadowMap[ i ], sunLight, UNROLLED_LOOP_INDEX ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,U0=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,F0=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,O0=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,B0=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,k0=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,z0=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,H0=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,G0=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,V0=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = transformNormalByInverseViewMatrix( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,W0=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,X0=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,q0=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	uniform mat3 diffuseRoughnessMapTransform;
	varying vec2 vDiffuseRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,Y0=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DIFFUSE_ROUGHNESSMAP
	vDiffuseRoughnessMapUv = ( diffuseRoughnessMapTransform * vec3( DIFFUSE_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,$0=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`,Z0=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,J0=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,K0=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,Q0=`uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <envmap_common_pars_fragment>
#ifndef ENVMAP_TYPE_PMREM
vec3 cubeDirection( int axis, float side, vec2 uv ) {
	vec3 d = vec3( 2.0 * uv - 1.0, side );
	return axis == 0 ? d.zxy : axis == 1 ? d.yzx : d;
}
vec4 sampleBlurred( vec3 direction ) {
	vec3 a = abs( direction );
	int axis = a.x > a.z && a.x > a.y ? 0 : a.z > a.y ? 2 : 1;
	vec3 d = direction / max( max( a.x, a.y ), a.z );
	float side = d[ axis ];
	vec2 uv = 0.5 * ( axis == 0 ? d.yz : axis == 1 ? d.zx : d.xy ) + 0.5;
	float size = float( textureSize( envMap, 0 ).x );
	vec2 p = uv * size - 0.5;
	vec2 i = floor( p );
	vec2 f = p - i;
	vec2 s1 = ( 1.0 + f * ( 3.0 + f * ( 3.0 - 2.0 * f ) ) ) / 6.0;
	vec2 s0 = 1.0 - s1;
	vec2 q = 1.0 - f;
	vec2 t0 = ( i + 0.5 - q * q * q / ( 6.0 * s0 ) ) / size;
	vec2 t1 = ( i + 1.5 + f * f * f / ( 6.0 * s1 ) ) / size;
	return mix(
		mix( textureCube( envMap, cubeDirection( axis, side, t0 ) ), textureCube( envMap, cubeDirection( axis, side, vec2( t1.x, t0.y ) ) ), s1.x ),
		mix( textureCube( envMap, cubeDirection( axis, side, vec2( t0.x, t1.y ) ) ), textureCube( envMap, cubeDirection( axis, side, t1 ) ), s1.x ),
		s1.y
	);
}
#endif
void main() {
	#ifdef ENVMAP_TYPE_PMREM
		vec4 texColor = textureLod( envMap, backgroundRotation * vWorldDirection, roughnessToMip( backgroundBlurriness ) );
	#else
		vec3 direction = backgroundRotation * vWorldDirection;
		vec4 texColor;
		if ( backgroundBlurriness > 0.0 ) {
			texColor = sampleBlurred( direction );
		} else {
			texColor = textureCube( envMap, direction );
		}
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,j0=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,tg=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,eg=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,ng=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,ig=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,sg=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,rg=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,ag=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,og=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,lg=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,cg=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,hg=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,ug=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,dg=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,fg=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,pg=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,mg=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,gg=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,xg=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,_g=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,yg=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,vg=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DIFFUSE_ROUGHNESS
	uniform float diffuseRoughness;
	#ifdef USE_DIFFUSE_ROUGHNESSMAP
		uniform sampler2D diffuseRoughnessMap;
	#endif
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_RETROREFLECTION
	uniform float retroreflectivity;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN

		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;

	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Mg=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Sg=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,bg=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,Eg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Tg=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,wg=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Ag=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Rg=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,re={alphahash_fragment:Jp,alphahash_pars_fragment:Kp,alphamap_fragment:Qp,alphamap_pars_fragment:jp,alphatest_fragment:tm,alphatest_pars_fragment:em,aomap_fragment:nm,aomap_pars_fragment:im,batching_pars_vertex:sm,batching_vertex:rm,begin_vertex:am,beginnormal_vertex:om,bsdfs:lm,iridescence_fragment:cm,bumpmap_pars_fragment:hm,clipping_planes_fragment:um,clipping_planes_pars_fragment:dm,clipping_planes_pars_vertex:fm,clipping_planes_vertex:pm,color_fragment:mm,color_pars_fragment:gm,color_pars_vertex:xm,color_vertex:_m,common:ym,defaultnormal_vertex:vm,displacementmap_pars_vertex:Mm,displacementmap_vertex:Sm,emissivemap_fragment:bm,emissivemap_pars_fragment:Em,colorspace_fragment:Tm,colorspace_pars_fragment:wm,envmap_fragment:Am,envmap_common_pars_fragment:Rm,envmap_pars_fragment:Cm,envmap_pars_vertex:Im,envmap_physical_pars_fragment:Hm,envmap_vertex:Pm,fog_vertex:Lm,fog_pars_vertex:Dm,fog_fragment:Nm,fog_pars_fragment:Um,gradientmap_pars_fragment:Fm,lightmap_pars_fragment:Om,lights_lambert_fragment:Bm,lights_lambert_pars_fragment:km,lights_pars_begin:zm,lights_toon_fragment:Gm,lights_toon_pars_fragment:Vm,lights_phong_fragment:Wm,lights_phong_pars_fragment:Xm,lights_physical_fragment:qm,lights_physical_pars_fragment:Ym,lights_fragment_begin:$m,lights_fragment_maps:Zm,lights_fragment_end:Jm,lightprobes_pars_fragment:Km,logdepthbuf_fragment:Qm,logdepthbuf_pars_fragment:jm,logdepthbuf_pars_vertex:t0,logdepthbuf_vertex:e0,map_fragment:n0,map_pars_fragment:i0,map_particle_fragment:s0,map_particle_pars_fragment:r0,metalnessmap_fragment:a0,metalnessmap_pars_fragment:o0,morphinstance_vertex:l0,morphcolor_vertex:c0,morphnormal_vertex:h0,morphtarget_pars_vertex:u0,morphtarget_vertex:d0,normal_fragment_begin:f0,normal_fragment_maps:p0,normal_pars_fragment:m0,normal_pars_vertex:g0,normal_vertex:x0,normalmap_pars_fragment:_0,clearcoat_normal_fragment_begin:y0,clearcoat_normal_fragment_maps:v0,clearcoat_pars_fragment:M0,iridescence_pars_fragment:S0,opaque_fragment:b0,packing:E0,premultiplied_alpha_fragment:T0,project_vertex:w0,dithering_fragment:A0,dithering_pars_fragment:R0,roughnessmap_fragment:C0,roughnessmap_pars_fragment:I0,shadowmap_pars_fragment:P0,shadowmap_pars_vertex:L0,shadowmap_vertex:D0,shadowmask_pars_fragment:N0,skinbase_vertex:U0,skinning_pars_vertex:F0,skinning_vertex:O0,skinnormal_vertex:B0,specularmap_fragment:k0,specularmap_pars_fragment:z0,tonemapping_fragment:H0,tonemapping_pars_fragment:G0,transmission_fragment:V0,transmission_pars_fragment:W0,uv_pars_fragment:X0,uv_pars_vertex:q0,uv_vertex:Y0,worldpos_vertex:$0,background_vert:Z0,background_frag:J0,backgroundCube_vert:K0,backgroundCube_frag:Q0,cube_vert:j0,cube_frag:tg,depth_vert:eg,depth_frag:ng,distance_vert:ig,distance_frag:sg,equirect_vert:rg,equirect_frag:ag,linedashed_vert:og,linedashed_frag:lg,meshbasic_vert:cg,meshbasic_frag:hg,meshlambert_vert:ug,meshlambert_frag:dg,meshmatcap_vert:fg,meshmatcap_frag:pg,meshnormal_vert:mg,meshnormal_frag:gg,meshphong_vert:xg,meshphong_frag:_g,meshphysical_vert:yg,meshphysical_frag:vg,meshtoon_vert:Mg,meshtoon_frag:Sg,points_vert:bg,points_frag:Eg,shadow_vert:Tg,shadow_frag:wg,sprite_vert:Ag,sprite_frag:Rg},aa=class extends xn{constructor(t=1,e={}){super(t,t,e),this.isWebGLCubeRenderTarget=!0;let n={width:t,height:t,depth:1},s=[n,n,n,n,n,n];this.texture=new Rr(s),this._setTextureOptions(e),this.texture.isRenderTargetTexture=!0}fromEquirectangularTexture(t,e){this.texture.type=e.type,this.texture.colorSpace=e.colorSpace,this.texture.generateMipmaps=e.generateMipmaps,this.texture.minFilter=e.minFilter,this.texture.magFilter=e.magFilter;let n={uniforms:{tEquirect:{value:null}},vertexShader:`

				varying vec3 vWorldDirection;

				vec3 transformDirection( in vec3 dir, in mat4 matrix ) {

					return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );

				}

				void main() {

					vWorldDirection = transformDirection( position, modelMatrix );

					#include <begin_vertex>
					#include <project_vertex>

				}
			`,fragmentShader:`

				uniform sampler2D tEquirect;

				varying vec3 vWorldDirection;

				#include <common>

				void main() {

					vec3 direction = normalize( vWorldDirection );

					vec2 sampleUV = equirectUv( direction );

					gl_FragColor = texture2D( tEquirect, sampleUV );

				}
			`},s=new Ze(5,5,5),r=new $n({name:"CubemapFromEquirect",uniforms:ts(n.uniforms),vertexShader:n.vertexShader,fragmentShader:n.fragmentShader,side:un,blending:Ji});r.uniforms.tEquirect.value=e;let a=new Mt(s,r),o=e.minFilter;return e.minFilter===Qi&&(e.minFilter=cn),new ks(1,10,this).update(t,a),e.minFilter=o,a.geometry.dispose(),a.material.dispose(),this}clear(t,e=!0,n=!0,s=!0){let r=t.getRenderTarget();for(let a=0;a<6;a++)t.setRenderTarget(this,a),t.clear(e,n,s);t.setRenderTarget(r)}},vl=class{constructor(t,e){this._renderer=t,this._name=e,this._cubeCamera=new ks(1,10,null),this._boxMesh=new Mt(new Ze(5,5,5),null),this._cubemapMaterial=null,this._equirectMaterial=null}fromTexture(t,e){let n;return t.mapping===ci||t.mapping===Ii?(this._cubemapMaterial===null&&(this._cubemapMaterial=Ld(this._name)),n=this._cubemapMaterial,n.uniforms.flipEnvMap.value=t.isRenderTargetTexture===!1?-1:1):(this._equirectMaterial===null&&(this._equirectMaterial=Pd(this._name)),n=this._equirectMaterial),n.uniforms.envMap.value=t,this.render(e,0,n),e}render(t,e,n){let s=this._boxMesh,r=this._cubeCamera;s.material=n,r.renderTarget=t,r.activeMipmapLevel=e;let a=t.width>>e;t.viewport.set(0,0,a,a),r.update(this._renderer,s),t.viewport.set(0,0,t.width,t.height)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=Ld(this._name),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Pd(this._name),this._compileMaterial(this._equirectMaterial))}dispose(){this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._boxMesh.geometry.dispose()}_compileMaterial(t){this._boxMesh.material=t,this._renderer.compile(this._boxMesh,this._cubeCamera.children[0])}};function Ml(i,t,e){return new aa(i,{minFilter:Qi,generateMipmaps:t,type:Fn,colorSpace:pr,depthBuffer:e})}function Ws(i,t,e){return new $n({name:i,uniforms:t,vertexShader:re.cube_vert,fragmentShader:e,side:un,blending:Ji,depthTest:!1,depthWrite:!1})}function Pd(i){return Ws(i+"EquirectangularToCubemap",{envMap:{value:null}},`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	`)}function Ld(i){return Ws(i+"CubemapToCubemap",{envMap:{value:null},flipEnvMap:{value:-1}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureLod( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ), 0.0 ).rgb, 1.0 );

		}
	`)}var Cg=256,Dd=256,Ig=512,gh=class{constructor(t){this._cubeMapGenerator=new vl(t,"BackgroundBlur"),this._sourceTarget=null,this._blurMaterial=null}fromTexture(t,e,n=null){let s=e*9-1,r=(s<0?Math.max(s+1,0):Math.pow(2,s))/64,a=Math.min(Math.max(gl(6/r),16),Cg),o=Math.min(2*a,Dd),l=2/o,c=2/a,h=Math.max(Math.sqrt(Math.max(r*r-c*c/3-l*l/6,0)),.25*c);n!==null&&n.width!==a&&(n.dispose(),n=null),n===null&&(n=Ml(a,!1,!1),n.texture.minFilter=cn);let u=this._getSourceTarget(t);this._blurMaterial===null&&(this._blurMaterial=Pg());let d=this._blurMaterial.uniforms;return d.envMap.value=u.texture,d.falloff.value=-.5/(h*h),d.level.value=Math.log2(u.width/o),d.sourceSize.value=o,d.radius.value=a>16?Math.ceil(4*h/l):0,this._cubeMapGenerator.render(n,0,this._blurMaterial),n}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._cubeMapGenerator.dispose()}_getSourceTarget(t){let e=t.image,s=t.mapping===ci||t.mapping===Ii?e[0].width||e[0].image.width:e.width/8,r=Math.min(Math.max(gl(s),Dd),Ig);return this._sourceTarget!==null&&this._sourceTarget.width!==r&&(this._sourceTarget.dispose(),this._sourceTarget=null),this._sourceTarget===null&&(this._sourceTarget=Ml(r,!0,!1)),this._cubeMapGenerator.fromTexture(t,this._sourceTarget),this._sourceTarget}};function Pg(){return Ws("BackgroundBlur",{envMap:{value:null},falloff:{value:0},level:{value:0},sourceSize:{value:0},radius:{value:0}},`

		#include <common>

		uniform samplerCube envMap;
		uniform float falloff;
		uniform float level;
		uniform int sourceSize;
		uniform int radius;

		varying vec3 vWorldDirection;

		// The texels of a cube map get smaller towards the edges of a face.
		// Taps read a coarser level there, so that they do not skip texels.
		vec3 sampleSource( vec3 tap ) {

			vec3 a = abs( tap );

			float m = max( a.x, max( a.y, a.z ) );

			return textureLod( envMap, tap, m < 1.0 ? level - 2.0 * log2( m ) : level ).rgb;

		}

		void main() {

			vec3 direction = normalize( vWorldDirection );
			float spacing = 2.0 / float( sourceSize );
			vec3 color = vec3( 0.0 );
			float weightSum = 0.0;

			if ( radius > 0 ) {

				vec3 up = abs( direction.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, direction ) );
				vec3 bitangent = cross( direction, tangent );

				// Weight tangent-plane taps by angular Gaussian and solid angle.
				// Uniform bounds prevent loop unrolling.
				int radius2 = radius * radius;

				for ( int i = - radius; i <= radius; i ++ ) {

					int jMax = int( sqrt( float( radius2 - i * i ) + 0.5 ) );
					float ox = float( i ) * spacing;
					vec3 row = direction + ox * tangent;

					for ( int j = 0; j <= jMax; j ++ ) {

						float oy = float( j ) * spacing;
						float r2 = ox * ox + oy * oy;
						float theta = atan( sqrt( r2 ) );
						float invR = inversesqrt( 1.0 + r2 );
						float weight = exp( falloff * theta * theta ) * invR * invR * invR;
						vec3 dy = oy * bitangent;

						color += weight * sampleSource( row + dy );
						weightSum += weight;

						// Mirrored taps share Gaussian and solid angle weights.
						if ( j > 0 ) {

							color += weight * sampleSource( row - dy );
							weightSum += weight;

						}

					}

				}

			} else {

				// Wide blurs pair every texel of the source with its antipode.
				for ( int axis = 0; axis < 3; axis ++ ) {

					for ( int y = 0; y < sourceSize; y ++ ) {

						for ( int x = 0; x < sourceSize; x ++ ) {

							vec2 st = ( vec2( float( x ), float( y ) ) + 0.5 ) * spacing - 1.0;

							vec3 d = axis == 0 ? vec3( 1.0, st ) : axis == 1 ? vec3( st.x, 1.0, st.y ) : vec3( st, 1.0 );
							float r2 = dot( d, d );
							float solidAngle = inversesqrt( r2 * r2 * r2 );
							float theta = acos( clamp( dot( direction, d * inversesqrt( r2 ) ), - 1.0, 1.0 ) );
							float weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, d, level ).rgb;
							weightSum += weight;

							theta = PI - theta;
							weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, - d, level ).rgb;
							weightSum += weight;

						}

					}

				}

			}

			gl_FragColor = vec4( color / weightSum, 1.0 );

		}
	`)}var It={common:{diffuse:{value:new qt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Qt},alphaMap:{value:null},alphaMapTransform:{value:new Qt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Qt}},envmap:{envMap:{value:null},envMapRotation:{value:new Qt},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Qt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Qt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Qt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Qt},normalScale:{value:new dt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Qt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Qt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Qt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Qt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new qt(16777215)}},lights:{ambientLightColor:{value:[]},sunLights:{value:[],properties:{direction:{},color:{}}},sunLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},sunShadowMatrix:{value:[]},sunShadowCascade:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null},probesSH:{value:[]},probesMin:{value:[]},probesMax:{value:[]},probesResolution:{value:[]},probesIntensity:{value:[]}},points:{diffuse:{value:new qt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Qt},alphaTest:{value:0},uvTransform:{value:new Qt}},sprite:{diffuse:{value:new qt(16777215)},opacity:{value:1},center:{value:new dt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Qt},alphaMap:{value:null},alphaMapTransform:{value:new Qt},alphaTest:{value:0}}},Qn={basic:{uniforms:sn([It.common,It.specularmap,It.envmap,It.aomap,It.lightmap,It.fog]),vertexShader:re.meshbasic_vert,fragmentShader:re.meshbasic_frag},lambert:{uniforms:sn([It.common,It.specularmap,It.envmap,It.aomap,It.lightmap,It.emissivemap,It.bumpmap,It.normalmap,It.displacementmap,It.fog,It.lights,{emissive:{value:new qt(0)},envMapIntensity:{value:1}}]),vertexShader:re.meshlambert_vert,fragmentShader:re.meshlambert_frag},phong:{uniforms:sn([It.common,It.specularmap,It.envmap,It.aomap,It.lightmap,It.emissivemap,It.bumpmap,It.normalmap,It.displacementmap,It.fog,It.lights,{emissive:{value:new qt(0)},specular:{value:new qt(1118481)},shininess:{value:30},envMapIntensity:{value:1}}]),vertexShader:re.meshphong_vert,fragmentShader:re.meshphong_frag},standard:{uniforms:sn([It.common,It.envmap,It.aomap,It.lightmap,It.emissivemap,It.bumpmap,It.normalmap,It.displacementmap,It.roughnessmap,It.metalnessmap,It.fog,It.lights,{emissive:{value:new qt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:re.meshphysical_vert,fragmentShader:re.meshphysical_frag},toon:{uniforms:sn([It.common,It.aomap,It.lightmap,It.emissivemap,It.bumpmap,It.normalmap,It.displacementmap,It.gradientmap,It.fog,It.lights,{emissive:{value:new qt(0)}}]),vertexShader:re.meshtoon_vert,fragmentShader:re.meshtoon_frag},matcap:{uniforms:sn([It.common,It.bumpmap,It.normalmap,It.displacementmap,It.fog,{matcap:{value:null}}]),vertexShader:re.meshmatcap_vert,fragmentShader:re.meshmatcap_frag},points:{uniforms:sn([It.points,It.fog]),vertexShader:re.points_vert,fragmentShader:re.points_frag},dashed:{uniforms:sn([It.common,It.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:re.linedashed_vert,fragmentShader:re.linedashed_frag},depth:{uniforms:sn([It.common,It.displacementmap]),vertexShader:re.depth_vert,fragmentShader:re.depth_frag},normal:{uniforms:sn([It.common,It.bumpmap,It.normalmap,It.displacementmap,{opacity:{value:1}}]),vertexShader:re.meshnormal_vert,fragmentShader:re.meshnormal_frag},sprite:{uniforms:sn([It.sprite,It.fog]),vertexShader:re.sprite_vert,fragmentShader:re.sprite_frag},background:{uniforms:{uvTransform:{value:new Qt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:re.background_vert,fragmentShader:re.background_frag},backgroundCube:{uniforms:{envMap:{value:null},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Qt}},vertexShader:re.backgroundCube_vert,fragmentShader:re.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:re.cube_vert,fragmentShader:re.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:re.equirect_vert,fragmentShader:re.equirect_frag},distance:{uniforms:sn([It.common,It.displacementmap,{referencePosition:{value:new B},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:re.distance_vert,fragmentShader:re.distance_frag},shadow:{uniforms:sn([It.lights,It.fog,{color:{value:new qt(0)},opacity:{value:1}}]),vertexShader:re.shadow_vert,fragmentShader:re.shadow_frag}};Qn.physical={uniforms:sn([Qn.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Qt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Qt},clearcoatNormalScale:{value:new dt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Qt},diffuseRoughness:{value:0},diffuseRoughnessMap:{value:null},diffuseRoughnessMapTransform:{value:new Qt},dispersion:{value:0},retroreflectivity:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Qt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Qt},sheen:{value:0},sheenColor:{value:new qt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Qt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Qt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Qt},transmissionSamplerSize:{value:new dt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Qt},attenuationDistance:{value:0},attenuationColor:{value:new qt(0)},specularColor:{value:new qt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Qt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Qt},anisotropyVector:{value:new dt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Qt}}]),vertexShader:re.meshphysical_vert,fragmentShader:re.meshphysical_frag};var _l={r:0,b:0,g:0},Lg=new pe,jd=new Qt;jd.set(-1,0,0,0,1,0,0,0,1);function Dg(i,t,e,n,s,r){let a=new qt(0),o=s===!0?0:1,l,c,h=null,u=0,d=null,f=new WeakMap,x=null;function _(w){let v=w.isScene===!0?w.background:null;if(v&&v.isTexture){let m=v.mapping;(m===ci||m===Ii||m===Jr||m===Kr)&&w.backgroundBlurriness>0&&v.isPMREMTexture===!1?v=p(w):v=t.get(v)}return v}function p(w){let v=w.background,m=f.get(w);m===void 0&&(m={texture:null,version:0,blurriness:0,renderTarget:null,onTextureDispose:function(){m.texture.removeEventListener("dispose",m.onTextureDispose),m.texture=null,m.renderTarget.dispose(),m.renderTarget=null}},f.set(w,m));let T=w.backgroundBlurriness;if(m.texture!==v||m.version!==v.pmremVersion||m.blurriness!==T){let I=v.image;if(!(I&&(v.isCubeTexture===!0?I.length===6&&I.includes(void 0)===!1:I.height>0)))return null;x===null&&(x=new gh(i)),m.renderTarget=x.fromTexture(v,T,m.renderTarget),m.texture!==v&&(m.texture!==null&&m.texture.removeEventListener("dispose",m.onTextureDispose),v.addEventListener("dispose",m.onTextureDispose),m.texture=v),m.version=v.pmremVersion,m.blurriness=T}return m.renderTarget.texture}function g(w){let v=!1,m=_(w);m===null?b(a,o):m&&m.isColor&&(b(m,1),v=!0);let T=i.xr.getEnvironmentBlendMode();T==="additive"?e.buffers.color.setClear(0,0,0,1,r):T==="alpha-blend"&&e.buffers.color.setClear(0,0,0,0,r),(i.autoClear||v)&&(e.buffers.depth.setTest(!0),e.buffers.depth.setMask(!0),e.buffers.color.setMask(!0),i.clear(i.autoClearColor,i.autoClearDepth,i.autoClearStencil))}function S(w,v){let m=_(v);m&&m.isCubeTexture?(c===void 0&&(c=new Mt(new Ze(1,1,1),new $n({name:"BackgroundCubeMaterial",uniforms:ts(Qn.backgroundCube.uniforms),vertexShader:Qn.backgroundCube.vertexShader,fragmentShader:Qn.backgroundCube.fragmentShader,side:un,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),c.geometry.deleteAttribute("normal"),c.geometry.deleteAttribute("uv"),c.onBeforeRender=function(T,I,R){this.matrixWorld.copyPosition(R.matrixWorld)},Object.defineProperty(c.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),n.update(c)),c.material.uniforms.envMap.value=m,c.material.uniforms.backgroundBlurriness.value=v.backgroundBlurriness,c.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,c.material.uniforms.backgroundRotation.value.setFromMatrix4(Lg.makeRotationFromEuler(v.backgroundRotation)).transpose(),m.isRenderTargetTexture===!1&&c.material.uniforms.backgroundRotation.value.premultiply(jd),c.material.toneMapped=ce.getTransfer(m.colorSpace)!==ye,(h!==m||u!==m.version||d!==i.toneMapping)&&(c.material.needsUpdate=!0,h=m,u=m.version,d=i.toneMapping),c.layers.enableAll(),w.unshift(c,c.geometry,c.material,0,0,null)):m&&m.isTexture&&(l===void 0&&(l=new Mt(new en(2,2),new $n({name:"BackgroundMaterial",uniforms:ts(Qn.background.uniforms),vertexShader:Qn.background.vertexShader,fragmentShader:Qn.background.fragmentShader,side:Ci,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),l.geometry.deleteAttribute("normal"),Object.defineProperty(l.material,"map",{get:function(){return this.uniforms.t2D.value}}),n.update(l)),l.material.uniforms.t2D.value=m,l.material.uniforms.backgroundIntensity.value=v.backgroundIntensity,l.material.toneMapped=ce.getTransfer(m.colorSpace)!==ye,m.matrixAutoUpdate===!0&&m.updateMatrix(),l.material.uniforms.uvTransform.value.copy(m.matrix),(h!==m||u!==m.version||d!==i.toneMapping)&&(l.material.needsUpdate=!0,h=m,u=m.version,d=i.toneMapping),l.layers.enableAll(),w.unshift(l,l.geometry,l.material,0,0,null))}function b(w,v){w.getRGB(_l,rh(i)),e.buffers.color.setClear(_l.r,_l.g,_l.b,v,r)}function y(){c!==void 0&&(c.geometry.dispose(),c.material.dispose(),c=void 0),l!==void 0&&(l.geometry.dispose(),l.material.dispose(),l=void 0),f=new WeakMap,x!==null&&(x.dispose(),x=null)}return{getClearColor:function(){return a},setClearColor:function(w,v=1){a.set(w),o=v,b(a,o)},getClearAlpha:function(){return o},setClearAlpha:function(w){o=w,b(a,o)},render:g,addToRenderList:S,dispose:y}}function Ng(i,t){let e=i.getParameter(i.MAX_VERTEX_ATTRIBS),n={},s=d(null),r=s,a=!1;function o(U,H,L,k,G){let $=!1,q=u(U,k,L,H);r!==q&&(r=q,c(r.object)),$=f(U,k,L,G),$&&x(U,k,L,G),G!==null&&t.update(G,i.ELEMENT_ARRAY_BUFFER),($||a)&&(a=!1,y(U,H,L,k),G!==null&&i.bindBuffer(i.ELEMENT_ARRAY_BUFFER,t.get(G).buffer))}function l(){return i.createVertexArray()}function c(U){return i.bindVertexArray(U)}function h(U){return i.deleteVertexArray(U)}function u(U,H,L,k){let G=k.wireframe===!0,$=n[H.id];$===void 0&&($={},n[H.id]=$);let q=U.isInstancedMesh===!0?U.id:0,it=$[q];it===void 0&&(it={},$[q]=it);let Z=it[L.id];Z===void 0&&(Z={},it[L.id]=Z);let at=Z[G];return at===void 0&&(at=d(l()),Z[G]=at),at}function d(U){let H=[],L=[],k=[];for(let G=0;G<e;G++)H[G]=0,L[G]=0,k[G]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:H,enabledAttributes:L,attributeDivisors:k,object:U,attributes:{},index:null}}function f(U,H,L,k){let G=r.attributes,$=H.attributes,q=0,it=L.getAttributes();for(let Z in it)if(it[Z].location>=0){let gt=G[Z],D=$[Z];if(D===void 0&&(Z==="instanceMatrix"&&U.instanceMatrix&&(D=U.instanceMatrix),Z==="instanceColor"&&U.instanceColor&&(D=U.instanceColor)),gt===void 0||gt.attribute!==D||D&&gt.data!==D.data)return!0;q++}return r.attributesNum!==q||r.index!==k}function x(U,H,L,k){let G={},$=H.attributes,q=0,it=L.getAttributes();for(let Z in it)if(it[Z].location>=0){let gt=$[Z];gt===void 0&&(Z==="instanceMatrix"&&U.instanceMatrix&&(gt=U.instanceMatrix),Z==="instanceColor"&&U.instanceColor&&(gt=U.instanceColor));let D={};D.attribute=gt,gt&&gt.data&&(D.data=gt.data),G[Z]=D,q++}r.attributes=G,r.attributesNum=q,r.index=k}function _(){let U=r.newAttributes;for(let H=0,L=U.length;H<L;H++)U[H]=0}function p(U){g(U,0)}function g(U,H){let L=r.newAttributes,k=r.enabledAttributes,G=r.attributeDivisors;L[U]=1,k[U]===0&&(i.enableVertexAttribArray(U),k[U]=1),G[U]!==H&&(i.vertexAttribDivisor(U,H),G[U]=H)}function S(){let U=r.newAttributes,H=r.enabledAttributes;for(let L=0,k=H.length;L<k;L++)H[L]!==U[L]&&(i.disableVertexAttribArray(L),H[L]=0)}function b(U,H,L,k,G,$,q){q===!0?i.vertexAttribIPointer(U,H,L,G,$):i.vertexAttribPointer(U,H,L,k,G,$)}function y(U,H,L,k){_();let G=k.attributes,$=L.getAttributes(),q=H.defaultAttributeValues;for(let it in $){let Z=$[it];if(Z.location>=0){let at=G[it];if(at===void 0&&(it==="instanceMatrix"&&U.instanceMatrix&&(at=U.instanceMatrix),it==="instanceColor"&&U.instanceColor&&(at=U.instanceColor)),at!==void 0){let gt=at.normalized,D=at.itemSize,ot=t.get(at);if(ot===void 0)continue;let X=ot.buffer,ut=ot.type,xt=ot.bytesPerElement,Pt=ut===i.INT||ut===i.UNSIGNED_INT||at.gpuType===Lo;if(at.isInterleavedBufferAttribute){let pt=at.data,Bt=pt.isInterleavedBuffer===!0?pt.stride:pt.itemSize,de=at.offset;if(pt.isInstancedInterleavedBuffer||pt.isInstancedBufferAttribute){for(let Gt=0;Gt<Z.locationSize;Gt++)g(Z.location+Gt,pt.meshPerAttribute);U.isInstancedMesh!==!0&&k._maxInstanceCount===void 0&&(k._maxInstanceCount=pt.meshPerAttribute*pt.count)}else for(let Gt=0;Gt<Z.locationSize;Gt++)p(Z.location+Gt);i.bindBuffer(i.ARRAY_BUFFER,X);for(let Gt=0;Gt<Z.locationSize;Gt++)b(Z.location+Gt,D/Z.locationSize,ut,gt,Bt*xt,(de+D/Z.locationSize*Gt)*xt,Pt)}else{if(at.isInstancedBufferAttribute){for(let pt=0;pt<Z.locationSize;pt++)g(Z.location+pt,at.meshPerAttribute);U.isInstancedMesh!==!0&&k._maxInstanceCount===void 0&&(k._maxInstanceCount=at.meshPerAttribute*at.count)}else for(let pt=0;pt<Z.locationSize;pt++)p(Z.location+pt);i.bindBuffer(i.ARRAY_BUFFER,X);for(let pt=0;pt<Z.locationSize;pt++)b(Z.location+pt,D/Z.locationSize,ut,gt,D*xt,D/Z.locationSize*pt*xt,Pt)}}else if(q!==void 0){let gt=q[it];if(gt!==void 0)switch(gt.length){case 2:i.vertexAttrib2fv(Z.location,gt);break;case 3:i.vertexAttrib3fv(Z.location,gt);break;case 4:i.vertexAttrib4fv(Z.location,gt);break;default:i.vertexAttrib1fv(Z.location,gt)}}}}S()}function w(){I();for(let U in n){let H=n[U];for(let L in H){let k=H[L];for(let G in k){let $=k[G];for(let q in $)h($[q].object),delete $[q];delete k[G]}}delete n[U]}}function v(U){if(n[U.id]===void 0)return;let H=n[U.id];for(let L in H){let k=H[L];for(let G in k){let $=k[G];for(let q in $)h($[q].object),delete $[q];delete k[G]}}delete n[U.id]}function m(U){for(let H in n){let L=n[H];for(let k in L){let G=L[k];if(G[U.id]===void 0)continue;let $=G[U.id];for(let q in $)h($[q].object),delete $[q];delete G[U.id]}}}function T(U){for(let H in n){let L=n[H],k=U.isInstancedMesh===!0?U.id:0,G=L[k];if(G!==void 0){for(let $ in G){let q=G[$];for(let it in q)h(q[it].object),delete q[it];delete G[$]}delete L[k],Object.keys(L).length===0&&delete n[H]}}}function I(){R(),a=!0,r!==s&&(r=s,c(r.object))}function R(){s.geometry=null,s.program=null,s.wireframe=!1}return{setup:o,reset:I,resetDefaultState:R,dispose:w,releaseStatesOfGeometry:v,releaseStatesOfObject:T,releaseStatesOfProgram:m,initAttributes:_,enableAttribute:p,disableUnusedAttributes:S}}function Ug(i,t,e){let n;function s(l){n=l}function r(l,c){i.drawArrays(n,l,c),e.update(c,n,1)}function a(l,c,h){h!==0&&(i.drawArraysInstanced(n,l,c,h),e.update(c,n,h))}function o(l,c,h){if(h===0)return;t.get("WEBGL_multi_draw").multiDrawArraysWEBGL(n,l,0,c,0,h);let d=0;for(let f=0;f<h;f++)d+=c[f];e.update(d,n,1)}this.setMode=s,this.render=r,this.renderInstances=a,this.renderMultiDraw=o}function Fg(i,t,e,n){let s;function r(){if(s!==void 0)return s;if(t.has("EXT_texture_filter_anisotropic")===!0){let m=t.get("EXT_texture_filter_anisotropic");s=i.getParameter(m.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else s=0;return s}function a(m){return!(m!==On&&n.convert(m)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_FORMAT))}function o(m){let T=m===Fn&&(t.has("EXT_color_buffer_half_float")||t.has("EXT_color_buffer_float"));return!(m!==fn&&m!==Mn&&!T&&n.convert(m)!==i.getParameter(i.IMPLEMENTATION_COLOR_READ_TYPE))}function l(m){if(m==="highp"){if(i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.HIGH_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.HIGH_FLOAT).precision>0)return"highp";m="mediump"}return m==="mediump"&&i.getShaderPrecisionFormat(i.VERTEX_SHADER,i.MEDIUM_FLOAT).precision>0&&i.getShaderPrecisionFormat(i.FRAGMENT_SHADER,i.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let c=e.precision!==void 0?e.precision:"highp",h=l(c);h!==c&&($t("WebGLRenderer:",c,"not supported, using",h,"instead."),c=h);let u=e.reversedDepthBuffer===!0&&t.has("EXT_clip_control"),d=e.logarithmicDepthBuffer===!0&&u===!1;e.reversedDepthBuffer===!0&&u===!1&&$t("WebGLRenderer: Unable to use reversed depth buffer due to missing EXT_clip_control extension. Fallback to default depth buffer."),e.logarithmicDepthBuffer===!0&&u===!0&&$t("WebGLRenderer: Logarithmic depth buffer is ignored when reversed depth buffer is enabled.");let f=i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS),x=i.getParameter(i.MAX_VERTEX_TEXTURE_IMAGE_UNITS),_=i.getParameter(i.MAX_TEXTURE_SIZE),p=i.getParameter(i.MAX_CUBE_MAP_TEXTURE_SIZE),g=i.getParameter(i.MAX_VERTEX_ATTRIBS),S=i.getParameter(i.MAX_VERTEX_UNIFORM_VECTORS),b=i.getParameter(i.MAX_VARYING_VECTORS),y=i.getParameter(i.MAX_FRAGMENT_UNIFORM_VECTORS),w=i.getParameter(i.MAX_SAMPLES),v=i.getParameter(i.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:r,getMaxPrecision:l,textureFormatReadable:a,textureTypeReadable:o,precision:c,logarithmicDepthBuffer:d,reversedDepthBuffer:u,maxTextures:f,maxVertexTextures:x,maxTextureSize:_,maxCubemapSize:p,maxAttributes:g,maxVertexUniforms:S,maxVaryings:b,maxFragmentUniforms:y,maxSamples:w,samples:v}}function Og(i){let t=this,e=null,n=0,s=!1,r=!1,a=new Nn,o=new Qt,l={value:null,needsUpdate:!1};this.uniform=l,this.numPlanes=0,this.numIntersection=0,this.init=function(u,d){let f=u.length!==0||d||n!==0||s;return s=d,n=u.length,f},this.beginShadows=function(){r=!0,h(null)},this.endShadows=function(){r=!1},this.setGlobalState=function(u,d){e=h(u,d,0)},this.setState=function(u,d,f){let x=u.clippingPlanes,_=u.clipIntersection,p=u.clipShadows,g=i.get(u);if(!s||x===null||x.length===0||r&&!p)r?h(null):c();else{let S=r?0:n,b=S*4,y=g.clippingState||null;l.value=y,y=h(x,d,b,f);for(let w=0;w!==b;++w)y[w]=e[w];g.clippingState=y,this.numIntersection=_?this.numPlanes:0,this.numPlanes+=S}};function c(){l.value!==e&&(l.value=e,l.needsUpdate=n>0),t.numPlanes=n,t.numIntersection=0}function h(u,d,f,x){let _=u!==null?u.length:0,p=null;if(_!==0){if(p=l.value,x!==!0||p===null){let g=f+_*4,S=d.matrixWorldInverse;o.getNormalMatrix(S),(p===null||p.length<g)&&(p=new Float32Array(g));for(let b=0,y=f;b!==_;++b,y+=4)a.copy(u[b]).applyMatrix4(S,o),a.normal.toArray(p,y),p[y+3]=a.constant}l.value=p,l.needsUpdate=!0}return t.numPlanes=_,t.numIntersection=0,p}}var Nd=256,Bg=3,kg=20,tf=256,ef=16,zg=3,Hg=new B,Gg=new qt,Sl=class i{constructor(t){this._renderer=t,this._cubeSize=0,this._sourceTarget=null,this._cubeMapGenerator=new vl(t,"PMREM"),this._blurMaterial=null,this._ggxMaterial=null,this._integrationMaterial=null}fromScene(t,e=0,n=.1,s=100,r={}){let{size:a=256,position:o=Hg}=r,l=this._renderer;this._setSize(a);let c=this._allocateTarget(),h=this._getSourceTarget(!0);e>0&&(h.texture.mipmapsAutoUpdate=!1);let u=l.autoClear,d=l.autoClearColor,f=l.autoClearDepth,x=l.autoClearStencil,_=t.background;l.autoClear=!0,l.autoClearColor=!0,l.autoClearDepth=!0,l.autoClearStencil=!0,_===null&&(t.background=l.getClearColor(Gg));let p=new ks(n,s,h);return p.position.copy(o),p.update(l,t),l.autoClear=u,l.autoClearColor=d,l.autoClearDepth=f,l.autoClearStencil=x,t.background=_,e>0&&(h.texture.mipmapsAutoUpdate=!0,this._blur(c,e)),this._applyPMREM(c),c}fromEquirectangular(t,e=null){return this._fromTexture(t,e)}fromCubemap(t,e=null){return this._fromTexture(t,e)}compileCubemapShader(){this._cubeMapGenerator.compileCubemapShader()}compileEquirectangularShader(){this._cubeMapGenerator.compileEquirectangularShader()}dispose(){this._sourceTarget!==null&&this._sourceTarget.dispose(),this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._integrationMaterial!==null&&this._integrationMaterial.dispose(),this._cubeMapGenerator.dispose()}static lodToRoughness(t,e){return e>0?1-Math.sqrt(1-t/e):0}_setSize(t){this._cubeSize=Math.max(Nd,gl(t))}_fromTexture(t,e){t.mapping===ci||t.mapping===Ii?this._setSize(t.image.length===0?Nd:t.image[0].width||t.image[0].image.width):this._setSize(t.image.width/4);let n=e||this._allocateTarget();return this._cubeMapGenerator.fromTexture(t,this._getSourceTarget()),this._applyPMREM(n),n}_allocateTarget(){let t=this._cubeSize,e=Ml(t,!1,!1),n=Math.log2(t)-Bg;for(let s=0;s<=n;s++)e.texture.mipmaps.push({width:t>>s,height:t>>s});return e.texture.name="PMREM",e.texture.isPMREMTexture=!0,e}_getSourceTarget(t=!1){let e=this._cubeSize,n=this._sourceTarget;return(n===null||n.width!==e||t&&n.depthBuffer===!1)&&(n!==null&&n.dispose(),this._sourceTarget=Ml(e,!0,t)),this._sourceTarget}_applyPMREM(t){this._ggxMaterial===null&&(this._ggxMaterial=Vg(),this._integrationMaterial=Wg());let e=this._cubeSize,n=t.texture.mipmaps.length-1,s=this._ggxMaterial.uniforms;s.envMap.value=this._sourceTarget.texture;let r=this._integrationMaterial.uniforms;r.envMap.value=this._sourceTarget.texture,r.sourceLod.value=Math.log2(e/ef);for(let a=0;a<=n;a++){let o=i.lodToRoughness(a,n);if(a>n-zg)r.roughness.value=o,this._cubeMapGenerator.render(t,a,this._integrationMaterial);else{let l=o>0?Math.log2(e)+.5*Math.log2(6/(tf*Math.pow(o,4)))+.5:0;s.roughness.value=o,s.lodBias.value=l,this._cubeMapGenerator.render(t,a,this._ggxMaterial)}}}_blur(t,e){this._blurMaterial===null&&(this._blurMaterial=Xg());let n=this._blurMaterial,s=n.uniforms,r=this._sourceTarget;s.sigma.value=Math.min(e,Math.PI)/Math.SQRT2,s.envMap.value=r.texture,this._cubeMapGenerator.render(t,0,n),s.envMap.value=t.texture,this._cubeMapGenerator.render(r,0,n)}};function Vg(){return Ws("PMREMGGXConvolution",{envMap:{value:null},roughness:{value:0},lodBias:{value:0}},`

		#define GGX_SAMPLES ${tf}u

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float lodBias;

		#include <common>

		// Van der Corput radical inverse
		float radicalInverse_VdC( uint bits ) {

			bits = ( bits << 16u ) | ( bits >> 16u );
			bits = ( ( bits & 0x55555555u ) << 1u ) | ( ( bits & 0xAAAAAAAAu ) >> 1u );
			bits = ( ( bits & 0x33333333u ) << 2u ) | ( ( bits & 0xCCCCCCCCu ) >> 2u );
			bits = ( ( bits & 0x0F0F0F0Fu ) << 4u ) | ( ( bits & 0xF0F0F0F0u ) >> 4u );
			bits = ( ( bits & 0x00FF00FFu ) << 8u ) | ( ( bits & 0xFF00FF00u ) >> 8u );
			return float( bits ) * 2.3283064365386963e-10; // / 0x100000000

		}

		// Hammersley sequence
		vec2 hammersley( uint i, uint N ) {

			return vec2( float( i ) / float( N ), radicalInverse_VdC( i ) );

		}

		void main() {

			vec3 N = normalize( vWorldDirection );

			// For very low roughness, just sample the environment directly
			if ( roughness < 0.001 ) {

				gl_FragColor = vec4( textureLod( envMap, N, 0.0 ).rgb, 1.0 );
				return;

			}

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			// Tangent space basis for VNDF sampling
			vec3 up = abs( N.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, N ) );
			vec3 bitangent = cross( N, tangent );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			for ( uint i = 0u; i < GGX_SAMPLES; i ++ ) {

				vec2 Xi = hammersley( i, GGX_SAMPLES );

				// With V = N, sample the reflected direction directly.
				float invQ = 1.0 / ( 1.0 - Xi.x + alpha2 * Xi.x );
				float NdotL = ( 1.0 - Xi.x - alpha2 * Xi.x ) * invQ;

				if ( NdotL > 0.0 ) {

					float phi = 2.0 * PI * Xi.y;
					float sinTheta = 2.0 * alpha * sqrt( Xi.x * ( 1.0 - Xi.x ) ) * invQ;
					vec3 L = N * NdotL + ( tangent * cos( phi ) + bitangent * sin( phi ) ) * sinTheta;

					// Match the source mip to the sample's solid angle. The terms
					// independent of the sample are precomputed in lodBias.
					float d = alpha2 * invQ;
					float lod = max( log2( d ) + lodBias, 0.0 );

					// Weight by NdotL for the split-sum approximation
					prefilteredColor += textureLod( envMap, L, lod ).rgb * NdotL;
					totalWeight += NdotL;

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Wg(){return Ws("PMREMGGXIntegration",{envMap:{value:null},roughness:{value:0},sourceLod:{value:0},sourceSize:{value:ef}},`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float roughness;
		uniform float sourceLod;
		uniform int sourceSize;

		void main() {

			vec3 N = normalize( vWorldDirection );

			float alpha = roughness * roughness;
			float alpha2 = alpha * alpha;

			float texelSize = 2.0 / float( sourceSize );

			vec3 prefilteredColor = vec3( 0.0 );
			float totalWeight = 0.0;

			// Pair opposite texels: only the one in N's hemisphere contributes.
			for ( int face = 0; face < 3; face ++ ) {

				for ( int y = 0; y < sourceSize; y ++ ) {

					for ( int x = 0; x < sourceSize; x ++ ) {

						vec2 uv = ( vec2( x, y ) + 0.5 ) * texelSize - 1.0;
						vec3 texelDirection = face == 0 ? vec3( 1.0, uv ) : ( face == 1 ? vec3( uv.x, 1.0, uv.y ) : vec3( uv, 1.0 ) );

						float invDistance = inversesqrt( 1.0 + dot( uv, uv ) );
						float NdotL = dot( N, texelDirection );
						texelDirection *= NdotL < 0.0 ? - 1.0 : 1.0;
						NdotL = abs( NdotL ) * invDistance;

						// With V = N, NdotH squared is ( 1 + NdotL ) / 2. Common factors
						// in the GGX distribution and texel solid angle cancel when normalized.
						float d = 1.0 + alpha2 + ( alpha2 - 1.0 ) * NdotL;
						float weight = NdotL * invDistance * invDistance * invDistance / ( d * d );

						prefilteredColor += textureLod( envMap, texelDirection, sourceLod ).rgb * weight;
						totalWeight += weight;

					}

				}

			}

			gl_FragColor = vec4( prefilteredColor / totalWeight, 1.0 );

		}
	`)}function Xg(){return Ws("PMREMSphericalGaussianBlur",{envMap:{value:null},sigma:{value:0}},`

		#define SAMPLES ${kg}
		#define GOLDEN_ANGLE 2.39996322973

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float sigma;

		#include <common>

		void main() {

			vec3 outputDirection = normalize( vWorldDirection );

			vec3 up = abs( outputDirection.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
			vec3 tangent = normalize( cross( up, outputDirection ) );
			vec3 bitangent = cross( outputDirection, tangent );

			// Truncate the kernel at three standard deviations or at the antipode.
			float thetaMax = min( 3.0 * sigma, PI );
			float truncation = 1.0 - exp( - 0.5 * thetaMax * thetaMax / ( sigma * sigma ) );

			vec3 accumColor = vec3( 0.0 );
			float accumWeight = 0.0;

			for ( int i = 0; i < SAMPLES; i ++ ) {

				// Stratified inverse-CDF sampling of the Gaussian, placed on a golden-angle spiral.
				float stratum = ( float( i ) + 0.5 ) / float( SAMPLES );
				float theta = sigma * sqrt( - 2.0 * log( 1.0 - stratum * truncation ) );
				float phi = float( i ) * GOLDEN_ANGLE;

				vec3 offset = cos( phi ) * tangent + sin( phi ) * bitangent;
				vec3 sampleDirection = cos( theta ) * outputDirection + sin( theta ) * offset;

				// Correct the planar sample density to solid angle.
				float weight = sin( theta ) / theta;

				accumColor += weight * textureLod( envMap, sampleDirection, 0.0 ).rgb;
				accumWeight += weight;

			}

			gl_FragColor = vec4( accumColor / accumWeight, 1.0 );

		}
	`)}function qg(i){let t=new WeakMap,e=new WeakMap,n=null;function s(d,f=!1){return d==null?null:f?a(d):r(d)}function r(d){if(d&&d.isTexture){let f=d.mapping;if(f===Jr||f===Kr)if(t.has(d)){let x=t.get(d).texture;return o(x,d.mapping)}else{let x=d.image;if(x&&x.height>0){let _=new aa(x.height);return _.fromEquirectangularTexture(i,d),t.set(d,_),d.addEventListener("dispose",c),o(_.texture,d.mapping)}else return null}}return d}function a(d){if(d&&d.isTexture&&d.isPMREMTexture!==!0){let f=d.mapping,x=f===Jr||f===Kr,_=f===ci||f===Ii;if(x||_){let p=e.get(d),g=p!==void 0?p.texture.pmremVersion:0;if(d.isRenderTargetTexture&&d.pmremVersion!==g)return n===null&&(n=new Sl(i)),p=x?n.fromEquirectangular(d,p):n.fromCubemap(d,p),p.texture.pmremVersion=d.pmremVersion,e.set(d,p),p.texture;if(p!==void 0)return p.texture;{let S=d.image;return x&&S&&S.height>0||_&&S&&l(S)?(n===null&&(n=new Sl(i)),p=x?n.fromEquirectangular(d):n.fromCubemap(d),p.texture.pmremVersion=d.pmremVersion,e.set(d,p),d.addEventListener("dispose",h),p.texture):null}}}return d}function o(d,f){return f===Jr?d.mapping=ci:f===Kr&&(d.mapping=Ii),d}function l(d){let f=0,x=6;for(let _=0;_<x;_++)d[_]!==void 0&&f++;return f===x}function c(d){let f=d.target;f.removeEventListener("dispose",c);let x=t.get(f);x!==void 0&&(t.delete(f),x.dispose())}function h(d){let f=d.target;f.removeEventListener("dispose",h);let x=e.get(f);x!==void 0&&(e.delete(f),x.dispose())}function u(){t=new WeakMap,e=new WeakMap,n!==null&&(n.dispose(),n=null)}return{get:s,dispose:u}}function Yg(i){let t={};function e(n){if(t[n]!==void 0)return t[n];let s=i.getExtension(n);return t[n]=s,s}return{has:function(n){return e(n)!==null},init:function(){e("EXT_color_buffer_float"),e("WEBGL_clip_cull_distance"),e("OES_texture_float_linear"),e("EXT_color_buffer_half_float"),e("WEBGL_multisampled_render_to_texture"),e("WEBGL_render_shared_exponent")},get:function(n){let s=e(n);return s===null&&Tn("WebGLRenderer: "+n+" extension not supported."),s}}}function $g(i,t,e,n){let s={},r=new WeakMap,a=new FinalizationRegistry(x=>delete s[x]);function o(x){l(x.target)}function l(x){x.index!==null&&t.remove(x.index);for(let p in x.attributes)t.remove(x.attributes[p]);x.removeEventListener("dispose",o),delete s[x.id],a.unregister(x);let _=r.get(x);_&&(t.remove(_),r.delete(x)),n.releaseStatesOfGeometry(x),x.isInstancedBufferGeometry===!0&&delete x._maxInstanceCount,e.memory.geometries--}function c(x,_){return s[_.id]!==void 0||(_.addEventListener("dispose",o),s[_.id]=new WeakRef(_),a.register(_,_.id,_),e.memory.geometries++),_}function h(x){let _=x.attributes;for(let p in _)t.update(_[p],i.ARRAY_BUFFER)}function u(x){let _=x.index,p=x.attributes.position,g=0;if(p===void 0)return;let S=_!==null?_.count:p.count-1,b=p.count>=65535?Sr:Mr,y=new b(Math.ceil(S/3)*6,1),w=y.array;if(_!==null){let m=_.array;g=_.version;for(let T=0,I=0;T<S;T+=3){let R=m[T+0],U=m[T+1],H=m[T+2];w[I++]=R,w[I++]=U,w[I++]=U,w[I++]=H,w[I++]=H,w[I++]=R}}else{g=p.version;for(let m=0,T=0;m<S;m+=3){let I=m+0,R=m+1,U=m+2;w[T++]=I,w[T++]=R,w[T++]=R,w[T++]=U,w[T++]=U,w[T++]=I}}y.version=g;let v=r.get(x);v&&t.remove(v),r.set(x,y)}function d(x){let _=r.get(x);if(_){let p=x.index;p!==null&&_.version<p.version&&u(x)}else u(x);return r.get(x)}function f(){for(let x in s){let _=s[x].deref();_!==void 0&&l(_)}}return{get:c,update:h,getWireframeAttribute:d,dispose:f}}function Zg(i,t,e){let n;function s(u){n=u}let r,a;function o(u){r=u.type,a=u.bytesPerElement}function l(u,d){i.drawElements(n,d,r,u*a),e.update(d,n,1)}function c(u,d,f){f!==0&&(i.drawElementsInstanced(n,d,r,u*a,f),e.update(d,n,f))}function h(u,d,f){if(f===0)return;t.get("WEBGL_multi_draw").multiDrawElementsWEBGL(n,d,0,r,u,0,f);let _=0;for(let p=0;p<f;p++)_+=d[p];e.update(_,n,1)}this.setMode=s,this.setIndex=o,this.render=l,this.renderInstances=c,this.renderMultiDraw=h}function Jg(i){let t={geometries:0,textures:0},e={frame:0,calls:0,triangles:0,points:0,lines:0};function n(r,a,o){switch(e.calls++,a){case i.TRIANGLES:e.triangles+=o*(r/3);break;case i.LINES:e.lines+=o*(r/2);break;case i.LINE_STRIP:e.lines+=o*(r-1);break;case i.LINE_LOOP:e.lines+=o*r;break;case i.POINTS:e.points+=o*r;break;default:Wt("WebGLInfo: Unknown draw mode:",a);break}}function s(){e.calls=0,e.triangles=0,e.points=0,e.lines=0}return{memory:t,render:e,programs:null,autoReset:!0,reset:s,update:n}}function Kg(i,t,e){let n=new WeakMap,s=new Ae;function r(a,o,l){let c=a.morphTargetInfluences,h=o.morphAttributes.position||o.morphAttributes.normal||o.morphAttributes.color,u=h!==void 0?h.length:0,d=n.get(o);if(d===void 0||d.count!==u){let I=function(){m.dispose(),n.delete(o),o.removeEventListener("dispose",I)};d!==void 0&&d.texture.dispose();let f=o.morphAttributes.position!==void 0,x=o.morphAttributes.normal!==void 0,_=o.morphAttributes.color!==void 0,p=o.morphAttributes.position||[],g=o.morphAttributes.normal||[],S=o.morphAttributes.color||[],b=0;f===!0&&(b=1),x===!0&&(b=2),_===!0&&(b=3);let y=o.attributes.position.count*b,w=1;y>t.maxTextureSize&&(w=Math.ceil(y/t.maxTextureSize),y=t.maxTextureSize);let v=new Float32Array(y*w*4*u),m=new _r(v,y,w,u);m.type=Mn,m.needsUpdate=!0;let T=b*4;for(let R=0;R<u;R++){let U=p[R],H=g[R],L=S[R],k=y*w*4*R;for(let G=0;G<U.count;G++){let $=G*T;f===!0&&(s.fromBufferAttribute(U,G),v[k+$+0]=s.x,v[k+$+1]=s.y,v[k+$+2]=s.z,v[k+$+3]=0),x===!0&&(s.fromBufferAttribute(H,G),v[k+$+4]=s.x,v[k+$+5]=s.y,v[k+$+6]=s.z,v[k+$+7]=0),_===!0&&(s.fromBufferAttribute(L,G),v[k+$+8]=s.x,v[k+$+9]=s.y,v[k+$+10]=s.z,v[k+$+11]=L.itemSize===4?s.w:1)}}d={count:u,texture:m,size:new dt(y,w)},n.set(o,d),o.addEventListener("dispose",I)}if(a.isInstancedMesh===!0&&a.morphTexture!==null)l.getUniforms().setValue(i,"morphTexture",a.morphTexture,e);else{let f=0;for(let _=0;_<c.length;_++)f+=c[_];let x=o.morphTargetsRelative?1:1-f;l.getUniforms().setValue(i,"morphTargetBaseInfluence",x),l.getUniforms().setValue(i,"morphTargetInfluences",c)}l.getUniforms().setValue(i,"morphTargetsTexture",d.texture,e),l.getUniforms().setValue(i,"morphTargetsTextureSize",d.size)}return{update:r}}function Qg(i,t,e,n,s){let r=new WeakMap;function a(c){let h=s.render.frame,u=c.geometry,d=t.get(c,u);if(r.get(d)!==h&&(t.update(d),r.set(d,h)),c.isInstancedMesh&&(c.hasEventListener("dispose",l)===!1&&c.addEventListener("dispose",l),r.get(c)!==h&&(e.update(c.instanceMatrix,i.ARRAY_BUFFER),c.instanceColor!==null&&e.update(c.instanceColor,i.ARRAY_BUFFER),r.set(c,h))),c.isSkinnedMesh){let f=c.skeleton;r.get(f)!==h&&(f.update(),r.set(f,h))}return d}function o(){r=new WeakMap}function l(c){let h=c.target;h.removeEventListener("dispose",l),n.releaseStatesOfObject(h),e.remove(h.instanceMatrix),h.instanceColor!==null&&e.remove(h.instanceColor)}return{update:a,dispose:o}}var jg={[kc]:"LINEAR_TONE_MAPPING",[zc]:"REINHARD_TONE_MAPPING",[Hc]:"CINEON_TONE_MAPPING",[Zr]:"ACES_FILMIC_TONE_MAPPING",[Vc]:"AGX_TONE_MAPPING",[Wc]:"NEUTRAL_TONE_MAPPING",[Gc]:"CUSTOM_TONE_MAPPING"};function tx(i,t,e,n,s,r){let a=new xn(t,e,{type:i,depthBuffer:s,stencilBuffer:r,samples:n?4:0,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,resolveDepthBuffer:!1,resolveStencilBuffer:!1}),o=null,l=null,c=null,h=new Be;h.setAttribute("position",new he([-1,3,0,-1,-1,0,3,-1,0],3)),h.setAttribute("uv",new he([0,2,0,0,2,0],2));let u=new mo({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),d=new Mt(h,u),f=new Zi(-1,1,1,-1,0,1),x=null,_=null,p=!1,g,S=null,b=[],y=!1,w=performance.now();this.setSize=function(v,m){a.setSize(v,m),o!==null&&o.setSize(v,m),l!==null&&l.setSize(v,m);for(let T=0;T<b.length;T++){let I=b[T];I.setSize&&I.setSize(v,m)}},this.setEffects=function(v){b=v,y=b.length>0&&b[0].isRenderPass===!0;let m=a.width,T=a.height;b.length>0&&o===null&&(o=new xn(m,T,{type:Fn,depthBuffer:!1,stencilBuffer:!1}),l=new xn(m,T,{type:Fn,depthBuffer:!1,stencilBuffer:!1}));let I=s===!0&&b.some(R=>R.needsDepthTexture===!0);I!==(a.depthTexture!==null)&&(I===!0&&c===null&&(c=new li(m,T),r===!0&&(c.format=Jn,c.type=ji)),a.dispose(),a.depthTexture=I?c:null,a.resolveDepthBuffer=I,a.storeMultisampledDepthBuffer=I);for(let R=0;R<b.length;R++){let U=b[R];U.setSize&&U.setSize(m,T),I&&U.needsDepthTexture===!0&&U.setDepthTexture&&U.setDepthTexture(c)}},this.begin=function(v,m){if(p||v.toneMapping===Zn&&b.length===0)return!1;if(S=m,m!==null){let T=m.width,I=m.height;(a.width!==T||a.height!==I)&&this.setSize(T,I)}return y===!1&&v.setRenderTarget(a),g=v.toneMapping,v.toneMapping=Zn,!0},this.hasRenderPass=function(){return y},this.end=function(v){v.toneMapping=g,p=!0;let m=performance.now(),T=(m-w)/1e3;w=m;let I=a,R=o;for(let U=0;U<b.length;U++){let H=b[U];H.enabled!==!1&&(H.render(v,R,I,T),H.needsSwap!==!1&&(I=R,R=R===o?l:o))}if(x!==v.outputColorSpace||_!==v.toneMapping){x=v.outputColorSpace,_=v.toneMapping,u.defines={},ce.getTransfer(x)===ye&&(u.defines.SRGB_TRANSFER="");let U=jg[_];U&&(u.defines[U]=""),u.needsUpdate=!0}u.uniforms.tDiffuse.value=I.texture,v.setRenderTarget(S),v.render(d,f),S=null,p=!1},this.isCompositing=function(){return p},this.dispose=function(){a.dispose(),o!==null&&o.dispose(),l!==null&&l.dispose(),c!==null&&c.dispose(),h.dispose(),u.dispose()}}var nf=new hn,sf=new li(1,1),rf=new Cr(1),af=new _r,of=new ao,lf=new Rr,Ud=[],Fd=[],Od=new Float32Array(16),Bd=new Float32Array(9),kd=new Float32Array(4);function Xs(i,t,e){let n=i[0];if(n<=0||n>0)return i;let s=t*e,r=Ud[s];if(r===void 0&&(r=new Float32Array(s),Ud[s]=r),t!==0){n.toArray(r,0);for(let a=1,o=0;a!==t;++a)o+=e,i[a].toArray(r,o)}return r}function We(i,t){if(i.length!==t.length)return!1;for(let e=0,n=i.length;e<n;e++)if(i[e]!==t[e])return!1;return!0}function Xe(i,t){for(let e=0,n=t.length;e<n;e++)i[e]=t[e]}function El(i,t){let e=Fd[t];e===void 0&&(e=new Int32Array(t),Fd[t]=e);for(let n=0;n!==t;++n)e[n]=i.allocateTextureUnit();return e}function ex(i,t){let e=this.cache;e[0]!==t&&(i.uniform1f(this.addr,t),e[0]=t)}function nx(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2f(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(We(e,t))return;i.uniform2fv(this.addr,t),Xe(e,t)}}function ix(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3f(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else if(t.r!==void 0)(e[0]!==t.r||e[1]!==t.g||e[2]!==t.b)&&(i.uniform3f(this.addr,t.r,t.g,t.b),e[0]=t.r,e[1]=t.g,e[2]=t.b);else{if(We(e,t))return;i.uniform3fv(this.addr,t),Xe(e,t)}}function sx(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4f(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(We(e,t))return;i.uniform4fv(this.addr,t),Xe(e,t)}}function rx(i,t){let e=this.cache,n=t.elements;if(n===void 0){if(We(e,t))return;i.uniformMatrix2fv(this.addr,!1,t),Xe(e,t)}else{if(We(e,n))return;kd.set(n),i.uniformMatrix2fv(this.addr,!1,kd),Xe(e,n)}}function ax(i,t){let e=this.cache,n=t.elements;if(n===void 0){if(We(e,t))return;i.uniformMatrix3fv(this.addr,!1,t),Xe(e,t)}else{if(We(e,n))return;Bd.set(n),i.uniformMatrix3fv(this.addr,!1,Bd),Xe(e,n)}}function ox(i,t){let e=this.cache,n=t.elements;if(n===void 0){if(We(e,t))return;i.uniformMatrix4fv(this.addr,!1,t),Xe(e,t)}else{if(We(e,n))return;Od.set(n),i.uniformMatrix4fv(this.addr,!1,Od),Xe(e,n)}}function lx(i,t){let e=this.cache;t=Number(t),e[0]!==t&&(i.uniform1i(this.addr,t),e[0]=t)}function cx(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2i(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(We(e,t))return;i.uniform2iv(this.addr,t),Xe(e,t)}}function hx(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3i(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(We(e,t))return;i.uniform3iv(this.addr,t),Xe(e,t)}}function ux(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4i(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(We(e,t))return;i.uniform4iv(this.addr,t),Xe(e,t)}}function dx(i,t){let e=this.cache;e[0]!==t&&(i.uniform1ui(this.addr,t),e[0]=t)}function fx(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y)&&(i.uniform2ui(this.addr,t.x,t.y),e[0]=t.x,e[1]=t.y);else{if(We(e,t))return;i.uniform2uiv(this.addr,t),Xe(e,t)}}function px(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z)&&(i.uniform3ui(this.addr,t.x,t.y,t.z),e[0]=t.x,e[1]=t.y,e[2]=t.z);else{if(We(e,t))return;i.uniform3uiv(this.addr,t),Xe(e,t)}}function mx(i,t){let e=this.cache;if(t.x!==void 0)(e[0]!==t.x||e[1]!==t.y||e[2]!==t.z||e[3]!==t.w)&&(i.uniform4ui(this.addr,t.x,t.y,t.z,t.w),e[0]=t.x,e[1]=t.y,e[2]=t.z,e[3]=t.w);else{if(We(e,t))return;i.uniform4uiv(this.addr,t),Xe(e,t)}}function Tl(i){return i.version===0&&(i.compareFunction=eh,i.needsUpdate=!0),i}function gx(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_2D_SHADOW?r=Tl(sf):r=nf,e.setTexture2D(t||r,s)}function xx(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),e.setTexture3D(t||of,s)}function _x(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s);let r;this.type===i.SAMPLER_CUBE_SHADOW?r=Tl(rf):r=lf,e.setTextureCube(t||r,s)}function yx(i,t,e){let n=this.cache,s=e.allocateTextureUnit();n[0]!==s&&(i.uniform1i(this.addr,s),n[0]=s),e.setTexture2DArray(t||af,s)}function vx(i){switch(i){case 5126:return ex;case 35664:return nx;case 35665:return ix;case 35666:return sx;case 35674:return rx;case 35675:return ax;case 35676:return ox;case 5124:case 35670:return lx;case 35667:case 35671:return cx;case 35668:case 35672:return hx;case 35669:case 35673:return ux;case 5125:return dx;case 36294:return fx;case 36295:return px;case 36296:return mx;case 35678:case 36198:case 36298:case 36306:case 35682:return gx;case 35679:case 36299:case 36307:return xx;case 35680:case 36300:case 36308:case 36293:return _x;case 36289:case 36303:case 36311:case 36292:return yx}}function Mx(i,t){i.uniform1fv(this.addr,t)}function Sx(i,t){let e=Xs(t,this.size,2);i.uniform2fv(this.addr,e)}function bx(i,t){let e=Xs(t,this.size,3);i.uniform3fv(this.addr,e)}function Ex(i,t){let e=Xs(t,this.size,4);i.uniform4fv(this.addr,e)}function Tx(i,t){let e=Xs(t,this.size,4);i.uniformMatrix2fv(this.addr,!1,e)}function wx(i,t){let e=Xs(t,this.size,9);i.uniformMatrix3fv(this.addr,!1,e)}function Ax(i,t){let e=Xs(t,this.size,16);i.uniformMatrix4fv(this.addr,!1,e)}function Rx(i,t){i.uniform1iv(this.addr,t)}function Cx(i,t){i.uniform2iv(this.addr,t)}function Ix(i,t){i.uniform3iv(this.addr,t)}function Px(i,t){i.uniform4iv(this.addr,t)}function Lx(i,t){i.uniform1uiv(this.addr,t)}function Dx(i,t){i.uniform2uiv(this.addr,t)}function Nx(i,t){i.uniform3uiv(this.addr,t)}function Ux(i,t){i.uniform4uiv(this.addr,t)}function Fx(i,t,e){let n=this.cache,s=t.length,r=El(e,s);We(n,r)||(i.uniform1iv(this.addr,r),Xe(n,r));let a;this.type===i.SAMPLER_2D_SHADOW?a=Tl(sf):a=nf;for(let o=0;o!==s;++o)e.setTexture2D(t[o]||a,r[o])}function Ox(i,t,e){let n=this.cache,s=t.length,r=El(e,s);We(n,r)||(i.uniform1iv(this.addr,r),Xe(n,r));for(let a=0;a!==s;++a)e.setTexture3D(t[a]||of,r[a])}function Bx(i,t,e){let n=this.cache,s=t.length,r=El(e,s);We(n,r)||(i.uniform1iv(this.addr,r),Xe(n,r));let a;this.type===i.SAMPLER_CUBE_SHADOW?a=Tl(rf):a=lf;for(let o=0;o!==s;++o)e.setTextureCube(t[o]||a,r[o])}function kx(i,t,e){let n=this.cache,s=t.length,r=El(e,s);We(n,r)||(i.uniform1iv(this.addr,r),Xe(n,r));for(let a=0;a!==s;++a)e.setTexture2DArray(t[a]||af,r[a])}function zx(i){switch(i){case 5126:return Mx;case 35664:return Sx;case 35665:return bx;case 35666:return Ex;case 35674:return Tx;case 35675:return wx;case 35676:return Ax;case 5124:case 35670:return Rx;case 35667:case 35671:return Cx;case 35668:case 35672:return Ix;case 35669:case 35673:return Px;case 5125:return Lx;case 36294:return Dx;case 36295:return Nx;case 36296:return Ux;case 35678:case 36198:case 36298:case 36306:case 35682:return Fx;case 35679:case 36299:case 36307:return Ox;case 35680:case 36300:case 36308:case 36293:return Bx;case 36289:case 36303:case 36311:case 36292:return kx}}var xh=class{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.setValue=vx(e.type)}},_h=class{constructor(t,e,n){this.id=t,this.addr=n,this.cache=[],this.type=e.type,this.size=e.size,this.setValue=zx(e.type)}},yh=class{constructor(t){this.id=t,this.seq=[],this.map={}}setValue(t,e,n){let s=this.seq;for(let r=0,a=s.length;r!==a;++r){let o=s[r];o.setValue(t,e[o.id],n)}}},ph=/(\w+)(\])?(\[|\.)?/g;function zd(i,t){i.seq.push(t),i.map[t.id]=t}function Hx(i,t,e){let n=i.name,s=n.length;for(ph.lastIndex=0;;){let r=ph.exec(n),a=ph.lastIndex,o=r[1],l=r[2]==="]",c=r[3];if(l&&(o=o|0),c===void 0||c==="["&&a+2===s){zd(e,c===void 0?new xh(o,i,t):new _h(o,i,t));break}else{let u=e.map[o];u===void 0&&(u=new yh(o),zd(e,u)),e=u}}}var Vs=class{constructor(t,e){this.seq=[],this.map={};let n=t.getProgramParameter(e,t.ACTIVE_UNIFORMS);for(let a=0;a<n;++a){let o=t.getActiveUniform(e,a),l=t.getUniformLocation(e,o.name);Hx(o,l,this)}let s=[],r=[];for(let a of this.seq)a.type===t.SAMPLER_2D_SHADOW||a.type===t.SAMPLER_CUBE_SHADOW||a.type===t.SAMPLER_2D_ARRAY_SHADOW?s.push(a):r.push(a);s.length>0&&(this.seq=s.concat(r))}setValue(t,e,n,s){let r=this.map[e];r!==void 0&&r.setValue(t,n,s)}setOptional(t,e,n){let s=e[n];s!==void 0&&this.setValue(t,n,s)}static upload(t,e,n,s){for(let r=0,a=e.length;r!==a;++r){let o=e[r],l=n[o.id];l.needsUpdate!==!1&&o.setValue(t,l.value,s)}}static seqWithValue(t,e){let n=[];for(let s=0,r=t.length;s!==r;++s){let a=t[s];a.id in e&&n.push(a)}return n}};function Hd(i,t,e){let n=i.createShader(t);return i.shaderSource(n,e),i.compileShader(n),n}var Gx=37297,Vx=0;function Wx(i,t){let e=i.split(`
`),n=[],s=Math.max(t-6,0),r=Math.min(t+6,e.length);for(let a=s;a<r;a++){let o=a+1;n.push(`${o===t?">":" "} ${o}: ${e[a]}`)}return n.join(`
`)}var Gd=new Qt;function Xx(i){ce._getMatrix(Gd,ce.workingColorSpace,i);let t=`mat3( ${Gd.elements.map(e=>e.toFixed(4))} )`;switch(ce.getTransfer(i)){case mr:return[t,"LinearTransferOETF"];case ye:return[t,"sRGBTransferOETF"];default:return $t("WebGLProgram: Unsupported color space: ",i),[t,"LinearTransferOETF"]}}function Vd(i,t,e){let n=i.getShaderParameter(t,i.COMPILE_STATUS),r=(i.getShaderInfoLog(t)||"").trim();if(n&&r==="")return"";let a=/ERROR: 0:(\d+)/.exec(r);if(a){let o=parseInt(a[1]);return e.toUpperCase()+`

`+r+`

`+Wx(i.getShaderSource(t),o)}else return r}function qx(i,t){let e=Xx(t);return[`vec4 ${i}( vec4 value ) {`,`	return ${e[1]}( vec4( ${e[0]} * value.rgb, value.a ) );`,"}"].join(`
`)}var Yx={[kc]:"Linear",[zc]:"Reinhard",[Hc]:"Cineon",[Zr]:"ACESFilmic",[Vc]:"AgX",[Wc]:"Neutral",[Gc]:"Custom"};function $x(i,t){let e=Yx[t];return e===void 0?($t("WebGLProgram: Unsupported toneMapping:",t),"vec3 "+i+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+i+"( vec3 color ) { return "+e+"ToneMapping( color ); }"}var yl=new B;function Zx(){ce.getLuminanceCoefficients(yl);let i=yl.x.toFixed(4),t=yl.y.toFixed(4),e=yl.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${i}, ${t}, ${e} );`,"	return dot( weights, rgb );","}"].join(`
`)}function Jx(i){return[i.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",i.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(ra).join(`
`)}function Kx(i){let t=[];for(let e in i){let n=i[e];n!==!1&&t.push("#define "+e+" "+n)}return t.join(`
`)}function Qx(i,t){let e={},n=i.getProgramParameter(t,i.ACTIVE_ATTRIBUTES);for(let s=0;s<n;s++){let r=i.getActiveAttrib(t,s),a=r.name,o=1;r.type===i.FLOAT_MAT2&&(o=2),r.type===i.FLOAT_MAT3&&(o=3),r.type===i.FLOAT_MAT4&&(o=4),e[a]={type:r.type,location:i.getAttribLocation(t,a),locationSize:o}}return e}function ra(i){return i!==""}function Wd(i,t){let e=t.numSpotLightShadows+t.numSpotLightMaps-t.numSpotLightShadowsWithMaps;return i.replace(/NUM_SUN_LIGHTS/g,t.numSunLights).replace(/NUM_DIR_LIGHTS/g,t.numDirLights).replace(/NUM_SPOT_LIGHTS/g,t.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,t.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,e).replace(/NUM_RECT_AREA_LIGHTS/g,t.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,t.numPointLights).replace(/NUM_HEMI_LIGHTS/g,t.numHemiLights).replace(/NUM_SUN_LIGHT_SHADOWS/g,t.numSunLightShadows).replace(/NUM_DIR_LIGHT_SHADOWS/g,t.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,t.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,t.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,t.numPointLightShadows).replace(/NUM_LIGHT_PROBE_GRIDS/g,t.numLightProbeGrids)}function Xd(i,t){return i.replace(/NUM_CLIPPING_PLANES/g,t.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,t.numClippingPlanes-t.numClipIntersection)}var jx=/^[ \t]*#include +<([\w\d./]+)>/gm;function vh(i){return i.replace(jx,t_)}function t_(i,t){let e=re[t];if(e===void 0)throw new Error("THREE.WebGLProgram: Can not resolve #include <"+t+">");return vh(e)}var e_=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function qd(i){return i.replace(e_,n_)}function n_(i,t,e,n){let s="";for(let r=parseInt(t);r<parseInt(e);r++)s+=n.replace(/\[\s*i\s*\]/g,"[ "+r+" ]").replace(/UNROLLED_LOOP_INDEX/g,r);return s}function Yd(i){let t=`precision ${i.precision} float;
	precision ${i.precision} int;
	precision ${i.precision} sampler2D;
	precision ${i.precision} samplerCube;
	precision ${i.precision} sampler3D;
	precision ${i.precision} sampler2DArray;
	precision ${i.precision} sampler2DShadow;
	precision ${i.precision} samplerCubeShadow;
	precision ${i.precision} sampler2DArrayShadow;
	precision ${i.precision} isampler2D;
	precision ${i.precision} isampler3D;
	precision ${i.precision} isamplerCube;
	precision ${i.precision} isampler2DArray;
	precision ${i.precision} usampler2D;
	precision ${i.precision} usampler3D;
	precision ${i.precision} usamplerCube;
	precision ${i.precision} usampler2DArray;
	`;return i.precision==="highp"?t+=`
#define HIGH_PRECISION`:i.precision==="mediump"?t+=`
#define MEDIUM_PRECISION`:i.precision==="lowp"&&(t+=`
#define LOW_PRECISION`),t}var i_={[$r]:"SHADOWMAP_TYPE_PCF",[zs]:"SHADOWMAP_TYPE_VSM"};function s_(i){return i_[i.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}var r_={[Ii]:"ENVMAP_MODE_REFRACTION"};function a_(i){return i.envMap===!1?"ENVMAP_MODE_REFLECTION":r_[i.envMapMode]||"ENVMAP_MODE_REFLECTION"}var o_={[Bc]:"ENVMAP_BLENDING_MULTIPLY",[rd]:"ENVMAP_BLENDING_MIX",[ad]:"ENVMAP_BLENDING_ADD"};function l_(i){return i.envMap===!1?"ENVMAP_BLENDING_NONE":o_[i.combine]||"ENVMAP_BLENDING_NONE"}function c_(i,t,e,n){let s=i.getContext(),r=e.defines,a=e.vertexShader,o=e.fragmentShader,l=s_(e),c=e.envMapPMREM===!0?"ENVMAP_TYPE_PMREM":"ENVMAP_TYPE_CUBE",h=a_(e),u=l_(e),d=Jx(e),f=Kx(r),x=s.createProgram(),_,p,g=e.glslVersion?"#version "+e.glslVersion+`
`:"";e.isRawShaderMaterial?(_=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f].filter(ra).join(`
`),_.length>0&&(_+=`
`),p=["#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f].filter(ra).join(`
`),p.length>0&&(p+=`
`)):(_=[Yd(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f,e.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",e.batching?"#define USE_BATCHING":"",e.batchingColor?"#define USE_BATCHING_COLOR":"",e.instancing?"#define USE_INSTANCING":"",e.instancingColor?"#define USE_INSTANCING_COLOR":"",e.instancingMorph?"#define USE_INSTANCING_MORPH":"",e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.map?"#define USE_MAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+h:"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.displacementMap?"#define USE_DISPLACEMENTMAP":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.mapUv?"#define MAP_UV "+e.mapUv:"",e.alphaMapUv?"#define ALPHAMAP_UV "+e.alphaMapUv:"",e.lightMapUv?"#define LIGHTMAP_UV "+e.lightMapUv:"",e.aoMapUv?"#define AOMAP_UV "+e.aoMapUv:"",e.emissiveMapUv?"#define EMISSIVEMAP_UV "+e.emissiveMapUv:"",e.bumpMapUv?"#define BUMPMAP_UV "+e.bumpMapUv:"",e.normalMapUv?"#define NORMALMAP_UV "+e.normalMapUv:"",e.displacementMapUv?"#define DISPLACEMENTMAP_UV "+e.displacementMapUv:"",e.metalnessMapUv?"#define METALNESSMAP_UV "+e.metalnessMapUv:"",e.roughnessMapUv?"#define ROUGHNESSMAP_UV "+e.roughnessMapUv:"",e.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+e.anisotropyMapUv:"",e.clearcoatMapUv?"#define CLEARCOATMAP_UV "+e.clearcoatMapUv:"",e.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+e.clearcoatNormalMapUv:"",e.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+e.clearcoatRoughnessMapUv:"",e.diffuseRoughnessMapUv?"#define DIFFUSE_ROUGHNESSMAP_UV "+e.diffuseRoughnessMapUv:"",e.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+e.iridescenceMapUv:"",e.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+e.iridescenceThicknessMapUv:"",e.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+e.sheenColorMapUv:"",e.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+e.sheenRoughnessMapUv:"",e.specularMapUv?"#define SPECULARMAP_UV "+e.specularMapUv:"",e.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+e.specularColorMapUv:"",e.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+e.specularIntensityMapUv:"",e.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+e.transmissionMapUv:"",e.thicknessMapUv?"#define THICKNESSMAP_UV "+e.thicknessMapUv:"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexNormals?"#define HAS_NORMAL":"",e.vertexColors?"#define USE_COLOR":"",e.vertexAlphas?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.flatShading?"#define FLAT_SHADED":"",e.skinning?"#define USE_SKINNING":"",e.morphTargets?"#define USE_MORPHTARGETS":"",e.morphNormals&&e.flatShading===!1?"#define USE_MORPHNORMALS":"",e.morphColors?"#define USE_MORPHCOLORS":"",e.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+e.morphTextureStride:"",e.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+e.morphTargetsCount:"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.sizeAttenuation?"#define USE_SIZEATTENUATION":"",e.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",e.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(ra).join(`
`),p=[Yd(e),"#define SHADER_TYPE "+e.shaderType,"#define SHADER_NAME "+e.shaderName,f,e.useFog&&e.fog?"#define USE_FOG":"",e.useFog&&e.fogExp2?"#define FOG_EXP2":"",e.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",e.map?"#define USE_MAP":"",e.matcap?"#define USE_MATCAP":"",e.envMap?"#define USE_ENVMAP":"",e.envMap?"#define "+c:"",e.envMap?"#define "+h:"",e.envMap?"#define "+u:"",e.envMapPMREM?"#define ENVMAP_MAX_LOD "+e.envMapMaxLod+".0":"",e.envMapPMREM?"#define ENVMAP_SIZE "+e.envMapSize+".0":"",e.lightMap?"#define USE_LIGHTMAP":"",e.aoMap?"#define USE_AOMAP":"",e.bumpMap?"#define USE_BUMPMAP":"",e.normalMap?"#define USE_NORMALMAP":"",e.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",e.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",e.packedNormalMap?"#define USE_PACKED_NORMALMAP":"",e.emissiveMap?"#define USE_EMISSIVEMAP":"",e.anisotropy?"#define USE_ANISOTROPY":"",e.anisotropyMap?"#define USE_ANISOTROPYMAP":"",e.clearcoat?"#define USE_CLEARCOAT":"",e.clearcoatMap?"#define USE_CLEARCOATMAP":"",e.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",e.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",e.diffuseRoughness?"#define USE_DIFFUSE_ROUGHNESS":"",e.diffuseRoughnessMap?"#define USE_DIFFUSE_ROUGHNESSMAP":"",e.dispersion?"#define USE_DISPERSION":"",e.retroreflection?"#define USE_RETROREFLECTION":"",e.iridescence?"#define USE_IRIDESCENCE":"",e.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",e.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",e.specularMap?"#define USE_SPECULARMAP":"",e.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",e.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",e.roughnessMap?"#define USE_ROUGHNESSMAP":"",e.metalnessMap?"#define USE_METALNESSMAP":"",e.alphaMap?"#define USE_ALPHAMAP":"",e.alphaTest?"#define USE_ALPHATEST":"",e.alphaHash?"#define USE_ALPHAHASH":"",e.sheen?"#define USE_SHEEN":"",e.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",e.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",e.transmission?"#define USE_TRANSMISSION":"",e.transmissionMap?"#define USE_TRANSMISSIONMAP":"",e.thicknessMap?"#define USE_THICKNESSMAP":"",e.vertexTangents&&e.flatShading===!1?"#define USE_TANGENT":"",e.vertexColors||e.instancingColor?"#define USE_COLOR":"",e.vertexAlphas||e.batchingColor?"#define USE_COLOR_ALPHA":"",e.vertexUv1s?"#define USE_UV1":"",e.vertexUv2s?"#define USE_UV2":"",e.vertexUv3s?"#define USE_UV3":"",e.pointsUvs?"#define USE_POINTS_UV":"",e.gradientMap?"#define USE_GRADIENTMAP":"",e.flatShading?"#define FLAT_SHADED":"",e.doubleSided?"#define DOUBLE_SIDED":"",e.flipSided?"#define FLIP_SIDED":"",e.shadowMapEnabled?"#define USE_SHADOWMAP":"",e.shadowMapEnabled?"#define "+l:"",e.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",e.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",e.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",e.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",e.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",e.toneMapping!==Zn?"#define TONE_MAPPING":"",e.toneMapping!==Zn?re.tonemapping_pars_fragment:"",e.toneMapping!==Zn?$x("toneMapping",e.toneMapping):"",e.dithering?"#define DITHERING":"",e.opaque?"#define OPAQUE":"",re.colorspace_pars_fragment,qx("linearToOutputTexel",e.outputColorSpace),Zx(),e.useDepthPacking?"#define DEPTH_PACKING "+e.depthPacking:"",`
`].filter(ra).join(`
`)),a=vh(a),a=Wd(a,e),a=Xd(a,e),o=vh(o),o=Wd(o,e),o=Xd(o,e),a=qd(a),o=qd(o),e.isRawShaderMaterial!==!0&&(g=`#version 300 es
`,_=[d,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+_,p=["#define varying in",e.glslVersion===ih?"":"layout(location = 0) out highp vec4 pc_fragColor;",e.glslVersion===ih?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+p);let S=g+_+a,b=g+p+o,y=Hd(s,s.VERTEX_SHADER,S),w=Hd(s,s.FRAGMENT_SHADER,b);s.attachShader(x,y),s.attachShader(x,w),e.index0AttributeName!==void 0?s.bindAttribLocation(x,0,e.index0AttributeName):e.hasPositionAttribute===!0&&s.bindAttribLocation(x,0,"position"),s.linkProgram(x);function v(R){if(i.debug.checkShaderErrors){let U=s.getProgramInfoLog(x)||"",H=s.getShaderInfoLog(y)||"",L=s.getShaderInfoLog(w)||"",k=U.trim(),G=H.trim(),$=L.trim(),q=!0,it=!0;if(s.getProgramParameter(x,s.LINK_STATUS)===!1)if(q=!1,typeof i.debug.onShaderError=="function")i.debug.onShaderError(s,x,y,w);else{let Z=Vd(s,y,"vertex"),at=Vd(s,w,"fragment");Wt("WebGLProgram: Shader Error "+s.getError()+" - VALIDATE_STATUS "+s.getProgramParameter(x,s.VALIDATE_STATUS)+`

Material Name: `+R.name+`
Material Type: `+R.type+`

Program Info Log: `+k+`
`+Z+`
`+at)}else k!==""?$t("WebGLProgram: Program Info Log:",k):(G===""||$==="")&&(it=!1);it&&(R.diagnostics={runnable:q,programLog:k,vertexShader:{log:G,prefix:_},fragmentShader:{log:$,prefix:p}})}s.deleteShader(y),s.deleteShader(w),m=new Vs(s,x),T=Qx(s,x)}let m;this.getUniforms=function(){return m===void 0&&v(this),m};let T;this.getAttributes=function(){return T===void 0&&v(this),T};let I=e.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return I===!1&&(I=s.getProgramParameter(x,Gx)),I},this.destroy=function(){n.releaseStatesOfProgram(this),s.deleteProgram(x),this.program=void 0},this.type=e.shaderType,this.name=e.shaderName,this.id=Vx++,this.cacheKey=t,this.usedTimes=1,this.program=x,this.vertexShader=y,this.fragmentShader=w,this}var h_=0,Mh=class{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(t,e,n){let s=this._getShaderCacheForMaterial(t);return s.has(e)===!1&&(s.add(e),e.usedTimes++),s.has(n)===!1&&(s.add(n),n.usedTimes++),this}remove(t){let e=this.materialCache.get(t);for(let n of e)n.usedTimes--,n.usedTimes===0&&this.shaderCache.delete(n.code);return this.materialCache.delete(t),this}getVertexShaderStage(t){return this._getShaderStage(t.vertexShader)}getFragmentShaderStage(t){return this._getShaderStage(t.fragmentShader)}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(t){let e=this.materialCache,n=e.get(t);return n===void 0&&(n=new Set,e.set(t,n)),n}_getShaderStage(t){let e=this.shaderCache,n=e.get(t);return n===void 0&&(n=new Sh(t),e.set(t,n)),n}},Sh=class{constructor(t){this.id=h_++,this.code=t,this.usedTimes=0}};function u_(i){return i===Pi||i===na||i===ia}function d_(i,t,e,n,s,r){let a=new Rs,o=new Mh,l=new Set,c=[],h=new Map,u=n.logarithmicDepthBuffer,d={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function f(m){return l.add(m),m===0?"uv":`uv${m}`}function x(m,T,I,R,U,H){let L=R.fog,k=U.geometry,G=m.isMeshStandardMaterial||m.isMeshLambertMaterial||m.isMeshPhongMaterial?R.environment:null,$=m.isMeshStandardMaterial||m.isMeshLambertMaterial&&!m.envMap||m.isMeshPhongMaterial&&!m.envMap,q=t.get(m.envMap||G,$),it=d[m.type],Z=n.precision;m.precision!==null&&(Z=n.getMaxPrecision(m.precision),Z!==m.precision&&$t("WebGLProgram.getParameters:",m.precision,"not supported, using",Z,"instead."));let at=k.morphAttributes.position||k.morphAttributes.normal||k.morphAttributes.color,gt=at!==void 0?at.length:0,D=0;k.morphAttributes.position!==void 0&&(D=1),k.morphAttributes.normal!==void 0&&(D=2),k.morphAttributes.color!==void 0&&(D=3);let ot,X,ut,xt;if(it){let Ct=Qn[it];ot=Ct.vertexShader,X=Ct.fragmentShader}else{ot=m.vertexShader,X=m.fragmentShader;let Ct=o.getVertexShaderStage(m),ie=o.getFragmentShaderStage(m);o.update(m,Ct,ie),ut=Ct.id,xt=ie.id}let Pt=i.getRenderTarget(),pt=i.state.buffers.depth.getReversed(),Bt=U.isInstancedMesh===!0,de=U.isBatchedMesh===!0,Gt=!!m.map,jt=!!m.matcap,oe=!!q,rt=oe&&q.isPMREMTexture===!0,O=!!m.aoMap,z=!!m.lightMap,nt=!!m.bumpMap&&m.wireframe===!1,Q=!!m.normalMap,At=!!m.displacementMap,Tt=!!m.emissiveMap,Ut=!!m.metalnessMap,zt=!!m.roughnessMap,Jt=m.anisotropy>0,N=m.clearcoat>0,ve=m.diffuseRoughness>0,ee=m.dispersion>0,Me=m.retroreflectivity>0,_t=m.iridescence>0,Fe=m.sheen>0,Xt=m.transmission>0,Kt=Jt&&!!m.anisotropyMap,A=N&&!!m.clearcoatMap,M=N&&!!m.clearcoatNormalMap,V=N&&!!m.clearcoatRoughnessMap,lt=ve&&!!m.diffuseRoughnessMap,st=_t&&!!m.iridescenceMap,yt=_t&&!!m.iridescenceThicknessMap,St=Fe&&!!m.sheenColorMap,tt=Fe&&!!m.sheenRoughnessMap,et=!!m.specularMap,vt=!!m.specularColorMap,Dt=!!m.specularIntensityMap,C=Xt&&!!m.transmissionMap,K=Xt&&!!m.thicknessMap,ct=!!m.gradientMap,mt=!!m.alphaMap,wt=m.alphaTest>0,Rt=!!m.alphaHash,Yt=!!m.extensions,ht=Zn;m.toneMapped&&(Pt===null||Pt.isXRRenderTarget===!0)&&(ht=i.toneMapping);let ne=rt?q.isCompressedCubeTexture?q.image[0].mipmaps:q.mipmaps:null,Ht={shaderID:it,shaderType:m.type,shaderName:m.name,vertexShader:ot,fragmentShader:X,defines:m.defines,customVertexShaderID:ut,customFragmentShaderID:xt,isRawShaderMaterial:m.isRawShaderMaterial===!0,glslVersion:m.glslVersion,precision:Z,batching:de,batchingColor:de&&U._colorsTexture!==null,instancing:Bt,instancingColor:Bt&&U.instanceColor!==null,instancingMorph:Bt&&U.morphTexture!==null,outputColorSpace:Pt===null?i.outputColorSpace:Pt.isXRRenderTarget===!0?Pt.texture.colorSpace:ce.workingColorSpace,alphaToCoverage:!!m.alphaToCoverage,map:Gt,matcap:jt,envMap:oe,envMapMode:oe&&q.mapping,envMapPMREM:rt,envMapMaxLod:rt?ne.length-1:null,envMapSize:rt?ne[0].width:null,aoMap:O,lightMap:z,bumpMap:nt,normalMap:Q,displacementMap:At,emissiveMap:Tt,normalMapObjectSpace:Q&&m.normalMapType===cd,normalMapTangentSpace:Q&&m.normalMapType===ml,packedNormalMap:Q&&m.normalMapType===ml&&u_(m.normalMap.format),metalnessMap:Ut,roughnessMap:zt,anisotropy:Jt,anisotropyMap:Kt,clearcoat:N,clearcoatMap:A,clearcoatNormalMap:M,clearcoatRoughnessMap:V,diffuseRoughness:ve,diffuseRoughnessMap:lt,dispersion:ee,retroreflection:Me,iridescence:_t,iridescenceMap:st,iridescenceThicknessMap:yt,sheen:Fe,sheenColorMap:St,sheenRoughnessMap:tt,specularMap:et,specularColorMap:vt,specularIntensityMap:Dt,transmission:Xt,transmissionMap:C,thicknessMap:K,gradientMap:ct,opaque:m.transparent===!1&&m.blending===Hs&&m.alphaToCoverage===!1,alphaMap:mt,alphaTest:wt,alphaHash:Rt,combine:m.combine,mapUv:Gt&&f(m.map.channel),aoMapUv:O&&f(m.aoMap.channel),lightMapUv:z&&f(m.lightMap.channel),bumpMapUv:nt&&f(m.bumpMap.channel),normalMapUv:Q&&f(m.normalMap.channel),displacementMapUv:At&&f(m.displacementMap.channel),emissiveMapUv:Tt&&f(m.emissiveMap.channel),metalnessMapUv:Ut&&f(m.metalnessMap.channel),roughnessMapUv:zt&&f(m.roughnessMap.channel),anisotropyMapUv:Kt&&f(m.anisotropyMap.channel),clearcoatMapUv:A&&f(m.clearcoatMap.channel),clearcoatNormalMapUv:M&&f(m.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:V&&f(m.clearcoatRoughnessMap.channel),diffuseRoughnessMapUv:lt&&f(m.diffuseRoughnessMap.channel),iridescenceMapUv:st&&f(m.iridescenceMap.channel),iridescenceThicknessMapUv:yt&&f(m.iridescenceThicknessMap.channel),sheenColorMapUv:St&&f(m.sheenColorMap.channel),sheenRoughnessMapUv:tt&&f(m.sheenRoughnessMap.channel),specularMapUv:et&&f(m.specularMap.channel),specularColorMapUv:vt&&f(m.specularColorMap.channel),specularIntensityMapUv:Dt&&f(m.specularIntensityMap.channel),transmissionMapUv:C&&f(m.transmissionMap.channel),thicknessMapUv:K&&f(m.thicknessMap.channel),alphaMapUv:mt&&f(m.alphaMap.channel),vertexTangents:!!k.attributes.tangent&&(Q||Jt),vertexNormals:!!k.attributes.normal,vertexColors:m.vertexColors,vertexAlphas:m.vertexColors===!0&&!!k.attributes.color&&k.attributes.color.itemSize===4,pointsUvs:U.isPoints===!0&&!!k.attributes.uv&&(Gt||mt),fog:!!L,useFog:m.fog===!0,fogExp2:!!L&&L.isFogExp2,flatShading:m.wireframe===!1&&(m.flatShading===!0||k.attributes.normal===void 0&&Q===!1&&(m.isMeshLambertMaterial||m.isMeshPhongMaterial||m.isMeshStandardMaterial||m.isMeshPhysicalMaterial)),sizeAttenuation:m.sizeAttenuation===!0,logarithmicDepthBuffer:u,reversedDepthBuffer:pt,skinning:U.isSkinnedMesh===!0,hasPositionAttribute:k.attributes.position!==void 0,morphTargets:k.morphAttributes.position!==void 0,morphNormals:k.morphAttributes.normal!==void 0,morphColors:k.morphAttributes.color!==void 0,morphTargetsCount:gt,morphTextureStride:D,numSunLights:T.sun.length,numDirLights:T.directional.length,numPointLights:T.point.length,numSpotLights:T.spot.length,numSpotLightMaps:T.spotLightMap.length,numRectAreaLights:T.rectArea.length,numHemiLights:T.hemi.length,numSunLightShadows:T.sunShadowMap.length,numDirLightShadows:T.directionalShadowMap.length,numPointLightShadows:T.pointShadowMap.length,numSpotLightShadows:T.spotShadowMap.length,numSpotLightShadowsWithMaps:T.numSpotLightShadowsWithMaps,numLightProbeGrids:H.filter(Ct=>Ct.texture!==null).length,numClippingPlanes:r.numPlanes,numClipIntersection:r.numIntersection,dithering:m.dithering,shadowMapEnabled:i.shadowMap.enabled&&I.length>0,shadowMapType:i.shadowMap.type,toneMapping:ht,decodeVideoTexture:Gt&&m.map.isVideoTexture===!0&&ce.getTransfer(m.map.colorSpace)===ye,decodeVideoTextureEmissive:Tt&&m.emissiveMap.isVideoTexture===!0&&ce.getTransfer(m.emissiveMap.colorSpace)===ye,premultipliedAlpha:m.premultipliedAlpha,doubleSided:m.side===Ne,flipSided:m.side===un,useDepthPacking:m.depthPacking>=0,depthPacking:m.depthPacking||0,index0AttributeName:m.index0AttributeName,extensionClipCullDistance:Yt&&m.extensions.clipCullDistance===!0&&e.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(Yt&&m.extensions.multiDraw===!0||de)&&e.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:e.has("KHR_parallel_shader_compile"),customProgramCacheKey:m.customProgramCacheKey()};return Ht.vertexUv1s=l.has(1),Ht.vertexUv2s=l.has(2),Ht.vertexUv3s=l.has(3),l.clear(),Ht}function _(m){let T=[];if(m.shaderID?T.push(m.shaderID):(T.push(m.customVertexShaderID),T.push(m.customFragmentShaderID)),m.defines!==void 0)for(let I in m.defines)T.push(I),T.push(m.defines[I]);return m.isRawShaderMaterial===!1&&(p(T,m),g(T,m)),T.push(m.customProgramCacheKey),T.join()}function p(m,T){m.push(T.precision),m.push(T.outputColorSpace),m.push(T.envMapMode),m.push(T.envMapPMREM),m.push(T.envMapMaxLod),m.push(T.envMapSize),m.push(T.mapUv),m.push(T.alphaMapUv),m.push(T.lightMapUv),m.push(T.aoMapUv),m.push(T.bumpMapUv),m.push(T.normalMapUv),m.push(T.displacementMapUv),m.push(T.emissiveMapUv),m.push(T.metalnessMapUv),m.push(T.roughnessMapUv),m.push(T.anisotropyMapUv),m.push(T.clearcoatMapUv),m.push(T.clearcoatNormalMapUv),m.push(T.clearcoatRoughnessMapUv),m.push(T.diffuseRoughnessMapUv),m.push(T.iridescenceMapUv),m.push(T.iridescenceThicknessMapUv),m.push(T.sheenColorMapUv),m.push(T.sheenRoughnessMapUv),m.push(T.specularMapUv),m.push(T.specularColorMapUv),m.push(T.specularIntensityMapUv),m.push(T.transmissionMapUv),m.push(T.thicknessMapUv),m.push(T.combine),m.push(T.fogExp2),m.push(T.sizeAttenuation),m.push(T.morphTargetsCount),m.push(T.numSunLights),m.push(T.numDirLights),m.push(T.numPointLights),m.push(T.numSpotLights),m.push(T.numSpotLightMaps),m.push(T.numHemiLights),m.push(T.numRectAreaLights),m.push(T.numSunLightShadows),m.push(T.numDirLightShadows),m.push(T.numPointLightShadows),m.push(T.numSpotLightShadows),m.push(T.numSpotLightShadowsWithMaps),m.push(T.numLightProbeGrids),m.push(T.shadowMapType),m.push(T.toneMapping),m.push(T.numClippingPlanes),m.push(T.numClipIntersection),m.push(T.depthPacking)}function g(m,T){a.disableAll(),T.instancing&&a.enable(0),T.instancingColor&&a.enable(1),T.instancingMorph&&a.enable(2),T.matcap&&a.enable(3),T.envMap&&a.enable(4),T.normalMapObjectSpace&&a.enable(5),T.normalMapTangentSpace&&a.enable(6),T.clearcoat&&a.enable(7),T.iridescence&&a.enable(8),T.alphaTest&&a.enable(9),T.vertexColors&&a.enable(10),T.vertexAlphas&&a.enable(11),T.vertexUv1s&&a.enable(12),T.vertexUv2s&&a.enable(13),T.vertexUv3s&&a.enable(14),T.vertexTangents&&a.enable(15),T.anisotropy&&a.enable(16),T.alphaHash&&a.enable(17),T.batching&&a.enable(18),T.dispersion&&a.enable(19),T.retroreflection&&a.enable(24),T.diffuseRoughness&&a.enable(25),T.batchingColor&&a.enable(20),T.gradientMap&&a.enable(21),T.packedNormalMap&&a.enable(22),T.vertexNormals&&a.enable(23),m.push(a.mask),a.disableAll(),T.fog&&a.enable(0),T.useFog&&a.enable(1),T.flatShading&&a.enable(2),T.logarithmicDepthBuffer&&a.enable(3),T.reversedDepthBuffer&&a.enable(4),T.skinning&&a.enable(5),T.morphTargets&&a.enable(6),T.morphNormals&&a.enable(7),T.morphColors&&a.enable(8),T.premultipliedAlpha&&a.enable(9),T.shadowMapEnabled&&a.enable(10),T.doubleSided&&a.enable(11),T.flipSided&&a.enable(12),T.useDepthPacking&&a.enable(13),T.dithering&&a.enable(14),T.transmission&&a.enable(15),T.sheen&&a.enable(16),T.opaque&&a.enable(17),T.pointsUvs&&a.enable(18),T.decodeVideoTexture&&a.enable(19),T.decodeVideoTextureEmissive&&a.enable(20),T.alphaToCoverage&&a.enable(21),T.numLightProbeGrids>0&&a.enable(22),T.hasPositionAttribute&&a.enable(23),m.push(a.mask)}function S(m){let T=d[m.type],I;if(T){let R=Qn[T];I=Rd.clone(R.uniforms)}else I=m.uniforms;return I}function b(m,T){let I=h.get(T);return I!==void 0?++I.usedTimes:(I=new c_(i,T,m,s),c.push(I),h.set(T,I)),I}function y(m){if(--m.usedTimes===0){let T=c.indexOf(m);c[T]=c[c.length-1],c.pop(),h.delete(m.cacheKey),m.destroy()}}function w(m){o.remove(m)}function v(){o.dispose()}return{getParameters:x,getProgramCacheKey:_,getUniforms:S,acquireProgram:b,releaseProgram:y,releaseShaderCache:w,programs:c,dispose:v}}function f_(){let i=new WeakMap;function t(a){return i.has(a)}function e(a){let o=i.get(a);return o===void 0&&(o={},i.set(a,o)),o}function n(a){i.delete(a)}function s(a,o,l){i.get(a)[o]=l}function r(){i=new WeakMap}return{has:t,get:e,remove:n,update:s,dispose:r}}function p_(i,t){return i.groupOrder!==t.groupOrder?i.groupOrder-t.groupOrder:i.renderOrder!==t.renderOrder?i.renderOrder-t.renderOrder:i.material.id!==t.material.id?i.material.id-t.material.id:i.materialVariant!==t.materialVariant?i.materialVariant-t.materialVariant:i.z!==t.z?i.z-t.z:i.id-t.id}function $d(i,t){return i.groupOrder!==t.groupOrder?i.groupOrder-t.groupOrder:i.renderOrder!==t.renderOrder?i.renderOrder-t.renderOrder:i.z!==t.z?t.z-i.z:i.id-t.id}function Zd(){let i=[],t=0,e=[],n=[],s=[];function r(){t=0,e.length=0,n.length=0,s.length=0}function a(d){let f=0;return d.isInstancedMesh&&(f+=2),d.isSkinnedMesh&&(f+=1),f}function o(d,f,x,_,p,g){let S=i[t];return S===void 0?(S={id:d.id,object:d,geometry:f,material:x,materialVariant:a(d),groupOrder:_,renderOrder:d.renderOrder,z:p,group:g},i[t]=S):(S.id=d.id,S.object=d,S.geometry=f,S.material=x,S.materialVariant=a(d),S.groupOrder=_,S.renderOrder=d.renderOrder,S.z=p,S.group=g),t++,S}function l(d,f,x,_,p,g,S){S.reversedDepth===!0&&(p=-p);let b=o(d,f,x,_,p,g);x.transmission>0?n.push(b):x.transparent===!0?s.push(b):e.push(b)}function c(d,f,x,_,p,g){let S=o(d,f,x,_,p,g);x.transmission>0?n.unshift(S):x.transparent===!0?s.unshift(S):e.unshift(S)}function h(d,f){e.length>1&&e.sort(d||p_),n.length>1&&n.sort(f||$d),s.length>1&&s.sort(f||$d)}function u(){for(let d=t,f=i.length;d<f;d++){let x=i[d];if(x.id===null)break;x.id=null,x.object=null,x.geometry=null,x.material=null,x.group=null}}return{opaque:e,transmissive:n,transparent:s,init:r,push:l,unshift:c,finish:u,sort:h}}function m_(){let i=new WeakMap;function t(n,s){let r=i.get(n),a;return r===void 0?(a=new Zd,i.set(n,[a])):s>=r.length?(a=new Zd,r.push(a)):a=r[s],a}function e(){i=new WeakMap}return{get:t,dispose:e}}function g_(){let i={};return{get:function(t){if(i[t.id]!==void 0)return i[t.id];let e;switch(t.type){case"SunLight":case"DirectionalLight":e={direction:new B,color:new qt};break;case"SpotLight":e={position:new B,direction:new B,color:new qt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":e={position:new B,color:new qt,distance:0,decay:0};break;case"HemisphereLight":e={direction:new B,skyColor:new qt,groundColor:new qt};break;case"RectAreaLight":e={color:new qt,position:new B,halfWidth:new B,halfHeight:new B};break}return i[t.id]=e,e}}}function x_(){let i={};return{get:function(t){if(i[t.id]!==void 0)return i[t.id];let e;switch(t.type){case"SunLight":case"DirectionalLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new dt};break;case"SpotLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new dt};break;case"PointLight":e={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new dt,shadowCameraNear:1,shadowCameraFar:1e3};break}return i[t.id]=e,e}}}var __=0;function y_(i,t){return(t.castShadow?2:0)-(i.castShadow?2:0)+(t.map?1:0)-(i.map?1:0)}function v_(i){let t=new g_,e=x_(),n={version:0,hash:{sunLength:-1,directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numSunShadows:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1},ambient:[0,0,0],sun:[],sunShadow:[],sunShadowMap:[],sunShadowMatrix:[],sunShadowCascade:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0},s=new B,r=new pe,a=new pe;function o(c){let h=0,u=0,d=0,f=0,x=0,_=0,p=0,g=0,S=0,b=0,y=0,w=0,v=0,m=0,T=0,I=0;c.sort(y_);for(let U=0,H=c.length;U<H;U++){let L=c[U],k=L.color,G=L.intensity,$=L.distance,q=null;if(L.shadow&&L.shadow.map&&(L.shadow.map.texture.format===Pi?q=L.shadow.map.texture:q=L.shadow.map.depthTexture||L.shadow.map.texture),L.isAmbientLight)h+=k.r*G,u+=k.g*G,d+=k.b*G;else if(L.isSunLight){let it=t.get(L);if(it.color.copy(L.color).multiplyScalar(L.intensity),L.castShadow){let Z=L.shadow,at=e.get(L);at.shadowIntensity=Z.intensity,at.shadowBias=Z.bias,at.shadowNormalBias=Z.normalBias,at.shadowRadius=Z.radius,at.shadowMapSize.copy(Z.mapSize).multiply(Z.getFrameExtents()),n.sunShadow[x]=at,n.sunShadowMap[x]=q;let gt=Z.getViewportCount();for(let D=0;D<gt;D++)n.sunShadowMatrix[_+D]=Z.getMatrix(D),n.sunShadowCascade[_+D]=Z._cascadeData[D];_+=gt,x++}n.sun[f]=it,f++}else if(L.isDirectionalLight){let it=t.get(L);if(it.color.copy(L.color).multiplyScalar(L.intensity),L.castShadow){let Z=L.shadow,at=e.get(L);at.shadowIntensity=Z.intensity,at.shadowBias=Z.bias,at.shadowNormalBias=Z.normalBias,at.shadowRadius=Z.radius,at.shadowMapSize=Z.mapSize,n.directionalShadow[p]=at,n.directionalShadowMap[p]=q,n.directionalShadowMatrix[p]=L.shadow.matrix,w++}n.directional[p]=it,p++}else if(L.isSpotLight){let it=t.get(L);it.position.setFromMatrixPosition(L.matrixWorld),it.color.copy(k).multiplyScalar(G),it.distance=$,it.coneCos=Math.cos(L.angle),it.penumbraCos=Math.cos(L.angle*(1-L.penumbra)),it.decay=L.decay,n.spot[S]=it;let Z=L.shadow;if(L.map&&(n.spotLightMap[T]=L.map,T++,Z.updateMatrices(L),L.castShadow&&I++),n.spotLightMatrix[S]=Z.matrix,L.castShadow){let at=e.get(L);at.shadowIntensity=Z.intensity,at.shadowBias=Z.bias,at.shadowNormalBias=Z.normalBias,at.shadowRadius=Z.radius,at.shadowMapSize=Z.mapSize,n.spotShadow[S]=at,n.spotShadowMap[S]=q,m++}S++}else if(L.isRectAreaLight){let it=t.get(L);it.color.copy(k).multiplyScalar(G),it.halfWidth.set(L.width*.5,0,0),it.halfHeight.set(0,L.height*.5,0),n.rectArea[b]=it,b++}else if(L.isPointLight){let it=t.get(L);if(it.color.copy(L.color).multiplyScalar(L.intensity),it.distance=L.distance,it.decay=L.decay,L.castShadow){let Z=L.shadow,at=e.get(L);at.shadowIntensity=Z.intensity,at.shadowBias=Z.bias,at.shadowNormalBias=Z.normalBias,at.shadowRadius=Z.radius,at.shadowMapSize=Z.mapSize,at.shadowCameraNear=Z.camera.near,at.shadowCameraFar=Z.camera.far,n.pointShadow[g]=at,n.pointShadowMap[g]=q,n.pointShadowMatrix[g]=L.shadow.matrix,v++}n.point[g]=it,g++}else if(L.isHemisphereLight){let it=t.get(L);it.skyColor.copy(L.color).multiplyScalar(G),it.groundColor.copy(L.groundColor).multiplyScalar(G),n.hemi[y]=it,y++}}b>0&&(i.has("OES_texture_float_linear")===!0?(n.rectAreaLTC1=It.LTC_FLOAT_1,n.rectAreaLTC2=It.LTC_FLOAT_2):(n.rectAreaLTC1=It.LTC_HALF_1,n.rectAreaLTC2=It.LTC_HALF_2)),n.ambient[0]=h,n.ambient[1]=u,n.ambient[2]=d;let R=n.hash;(R.sunLength!==f||R.directionalLength!==p||R.pointLength!==g||R.spotLength!==S||R.rectAreaLength!==b||R.hemiLength!==y||R.numSunShadows!==x||R.numDirectionalShadows!==w||R.numPointShadows!==v||R.numSpotShadows!==m||R.numSpotMaps!==T)&&(n.sun.length=f,n.directional.length=p,n.spot.length=S,n.rectArea.length=b,n.point.length=g,n.hemi.length=y,n.sunShadow.length=x,n.sunShadowMap.length=x,n.sunShadowMatrix.length=_,n.sunShadowCascade.length=_,n.directionalShadow.length=w,n.directionalShadowMap.length=w,n.directionalShadowMatrix.length=w,n.pointShadow.length=v,n.pointShadowMap.length=v,n.pointShadowMatrix.length=v,n.spotShadow.length=m,n.spotShadowMap.length=m,n.spotLightMatrix.length=m+T-I,n.spotLightMap.length=T,n.numSpotLightShadowsWithMaps=I,R.sunLength=f,R.directionalLength=p,R.pointLength=g,R.spotLength=S,R.rectAreaLength=b,R.hemiLength=y,R.numSunShadows=x,R.numDirectionalShadows=w,R.numPointShadows=v,R.numSpotShadows=m,R.numSpotMaps=T,n.version=__++)}function l(c,h){let u=0,d=0,f=0,x=0,_=0,p=0,g=h.matrixWorldInverse;for(let S=0,b=c.length;S<b;S++){let y=c[S];if(y.isSunLight){let w=n.sun[u];w.direction.setFromMatrixPosition(y.matrixWorld),w.direction.transformDirection(g),u++}else if(y.isDirectionalLight){let w=n.directional[d];w.direction.setFromMatrixPosition(y.matrixWorld),s.setFromMatrixPosition(y.target.matrixWorld),w.direction.sub(s),w.direction.transformDirection(g),d++}else if(y.isSpotLight){let w=n.spot[x];w.position.setFromMatrixPosition(y.matrixWorld),w.position.applyMatrix4(g),w.direction.setFromMatrixPosition(y.matrixWorld),s.setFromMatrixPosition(y.target.matrixWorld),w.direction.sub(s),w.direction.transformDirection(g),x++}else if(y.isRectAreaLight){let w=n.rectArea[_];w.position.setFromMatrixPosition(y.matrixWorld),w.position.applyMatrix4(g),a.identity(),r.copy(y.matrixWorld),r.premultiply(g),a.extractRotation(r),w.halfWidth.set(y.width*.5,0,0),w.halfHeight.set(0,y.height*.5,0),w.halfWidth.applyMatrix4(a),w.halfHeight.applyMatrix4(a),_++}else if(y.isPointLight){let w=n.point[f];w.position.setFromMatrixPosition(y.matrixWorld),w.position.applyMatrix4(g),f++}else if(y.isHemisphereLight){let w=n.hemi[p];w.direction.setFromMatrixPosition(y.matrixWorld),w.direction.transformDirection(g),p++}}}return{setup:o,setupView:l,state:n}}function Jd(i){let t=new v_(i),e=[],n=[],s=[];function r(u){h.camera=u,e.length=0,n.length=0,s.length=0}function a(u){u.isLightProbeGrid?s.push(u):e.push(u)}function o(u){n.push(u)}function l(){t.setup(e),s.sort((u,d)=>u.priority-d.priority||u.id-d.id)}function c(u){t.setupView(e,u)}let h={lightsArray:e,shadowsArray:n,lightProbeGridArray:s,camera:null,lights:t,transmissionRenderTarget:{},textureUnits:0};return{init:r,state:h,setupLights:l,setupLightsView:c,pushLight:a,pushShadow:o}}function M_(i){let t=new WeakMap;function e(s,r=0){let a=t.get(s),o;return a===void 0?(o=new Jd(i),t.set(s,[o])):r>=a.length?(o=new Jd(i),a.push(o)):o=a[r],o}function n(){t=new WeakMap}return{get:e,dispose:n}}var S_=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,b_=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution, 0.0 ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = textureLod( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution, 0.0 ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,E_=[new B(1,0,0),new B(-1,0,0),new B(0,1,0),new B(0,-1,0),new B(0,0,1),new B(0,0,-1)],T_=[new B(0,-1,0),new B(0,-1,0),new B(0,0,1),new B(0,0,-1),new B(0,-1,0),new B(0,-1,0)],Kd=new pe,sa=new B,mh=new B;function w_(i,t,e){let n=new bi,s=new dt,r=new dt,a=new Ae,o=new go,l=new xo,c={},h=e.maxTextureSize,u={[Ci]:un,[un]:Ci,[Ne]:Ne},d=new $n({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new dt},radius:{value:4}},vertexShader:S_,fragmentShader:b_}),f=d.clone();f.defines.HORIZONTAL_PASS=1;let x=new Be;x.setAttribute("position",new we(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));let _=new Mt(x,d),p=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=$r;let g=this.type;this.render=function(v,m,T){if(p.enabled===!1||p.autoUpdate===!1&&p.needsUpdate===!1||v.length===0)return;this.type===Io&&($t("WebGLShadowMap: PCFSoftShadowMap has been removed. Using PCFShadowMap instead."),this.type=$r);let I=i.getRenderTarget(),R=i.getActiveCubeFace(),U=i.getActiveMipmapLevel(),H=i.state;H.setBlending(Ji),H.buffers.depth.getReversed()===!0?H.buffers.color.setClear(0,0,0,0):H.buffers.color.setClear(1,1,1,1),H.buffers.depth.setTest(!0),H.setScissorTest(!1);let L=g!==this.type;L&&m.traverse(function(k){k.material&&(Array.isArray(k.material)?k.material.forEach(G=>G.needsUpdate=!0):k.material.needsUpdate=!0)});for(let k=0,G=v.length;k<G;k++){let $=v[k],q=$.shadow;if(q===void 0){$t("WebGLShadowMap:",$,"has no shadow.");continue}if(q.autoUpdate===!1&&q.needsUpdate===!1)continue;s.copy(q.mapSize);let it=q.getFrameExtents();s.multiply(it),r.copy(q.mapSize),(s.x>h||s.y>h)&&(s.x>h&&(r.x=Math.floor(h/it.x),s.x=r.x*it.x,q.mapSize.x=r.x),s.y>h&&(r.y=Math.floor(h/it.y),s.y=r.y*it.y,q.mapSize.y=r.y));let Z=i.state.buffers.depth.getReversed();if(q.camera._reversedDepth=Z,q.map===null||L===!0){if(q.map!==null&&(q.map.depthTexture!==null&&(q.map.depthTexture.dispose(),q.map.depthTexture=null),q.map.dispose()),this.type===zs){if($.isPointLight){$t("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}q.map=new xn(s.x,s.y,{format:Pi,type:Fn,minFilter:cn,magFilter:cn,generateMipmaps:!1}),q.map.texture.name=$.name+".shadowMap",q.map.depthTexture=new li(s.x,s.y,Mn),q.map.depthTexture.name=$.name+".shadowMapDepth",q.map.depthTexture.format=Wn,q.map.depthTexture.compareFunction=null,q.map.depthTexture.minFilter=De,q.map.depthTexture.magFilter=De}else $.isPointLight?(q.map=new aa(s.x),q.map.depthTexture=new Cr(s.x,Un)):(q.map=new xn(s.x,s.y),q.map.depthTexture=new li(s.x,s.y,Un)),q.map.depthTexture.name=$.name+".shadowMap",q.map.depthTexture.format=Wn,this.type===$r?(q.map.depthTexture.compareFunction=Z?th:jc,q.map.depthTexture.minFilter=cn,q.map.depthTexture.magFilter=cn):(q.map.depthTexture.compareFunction=null,q.map.depthTexture.minFilter=De,q.map.depthTexture.magFilter=De);q.camera.updateProjectionMatrix()}q.map.isWebGLCubeRenderTarget!==!0&&(q.map.width!==s.x||q.map.height!==s.y)&&q.map.setSize(s.x,s.y);let at=q.map.isWebGLCubeRenderTarget?6:q.getViewportCount();$.isPointLight!==!0&&q.updateMatrices($,T);let gt=(q.camera.layers.mask&4294967294)!==0?q.camera.layers:T.layers;for(let D=0;D<at;D++){let ot=q.getCamera(D);if($.isPointLight){let X=q.camera,ut=q.matrix,xt=$.distance||X.far;xt!==X.far&&(X.far=xt,X.updateProjectionMatrix()),sa.setFromMatrixPosition($.matrixWorld),X.position.copy(sa),mh.copy(X.position),mh.add(E_[D]),X.up.copy(T_[D]),X.lookAt(mh),X.updateMatrixWorld(),ut.makeTranslation(-sa.x,-sa.y,-sa.z),Kd.multiplyMatrices(X.projectionMatrix,X.matrixWorldInverse),q._frustum.setFromProjectionMatrix(Kd,X.coordinateSystem,X.reversedDepth)}if(q.map.isWebGLCubeRenderTarget)i.setRenderTarget(q.map,D),i.clear();else{D===0&&(i.setRenderTarget(q.map),i.clear());let X=q.getViewport(D);a.set(r.x*X.x,r.y*X.y,r.x*X.z,r.y*X.w),H.viewport(a)}n=q.getFrustum(D),y(m,T,ot,$,gt,this.type)}q.isPointLightShadow!==!0&&this.type===zs&&S(q,T),q.needsUpdate=!1}g=this.type,p.needsUpdate=!1,i.setRenderTarget(I,R,U)};function S(v,m){let T=t.update(_);d.defines.VSM_SAMPLES!==v.blurSamples&&(d.defines.VSM_SAMPLES=v.blurSamples,f.defines.VSM_SAMPLES=v.blurSamples,d.needsUpdate=!0,f.needsUpdate=!0),v.mapPass===null?v.mapPass=new xn(s.x,s.y,{format:Pi,type:Fn}):(v.mapPass.width!==v.map.width||v.mapPass.height!==v.map.height)&&v.mapPass.setSize(v.map.width,v.map.height),d.uniforms.shadow_pass.value=v.map.depthTexture,d.uniforms.resolution.value.set(v.map.width,v.map.height),d.uniforms.radius.value=v.radius,i.setRenderTarget(v.mapPass),i.clear(),i.renderBufferDirect(m,null,T,d,_,null),f.uniforms.shadow_pass.value=v.mapPass.texture,f.uniforms.resolution.value.set(v.map.width,v.map.height),f.uniforms.radius.value=v.radius,i.setRenderTarget(v.map),i.clear(),i.renderBufferDirect(m,null,T,f,_,null)}function b(v,m,T,I){let R=null,U=T.isPointLight===!0?v.customDistanceMaterial:v.customDepthMaterial;if(U!==void 0)R=U;else if(R=T.isPointLight===!0?l:o,i.localClippingEnabled&&m.clipShadows===!0&&Array.isArray(m.clippingPlanes)&&m.clippingPlanes.length!==0||m.displacementMap&&m.displacementScale!==0||m.alphaMap&&m.alphaTest>0||m.map&&m.alphaTest>0||m.alphaToCoverage===!0){let H=R.uuid,L=m.uuid,k=c[H];k===void 0&&(k={},c[H]=k);let G=k[L];G===void 0&&(G=R.clone(),k[L]=G,m.addEventListener("dispose",w)),R=G}if(R.visible=m.visible,R.wireframe=m.wireframe,I===zs?R.side=m.shadowSide!==null?m.shadowSide:m.side:R.side=m.shadowSide!==null?m.shadowSide:u[m.side],R.alphaMap=m.alphaMap,R.alphaTest=m.alphaToCoverage===!0?.5:m.alphaTest,R.map=m.map,R.clipShadows=m.clipShadows,R.clippingPlanes=m.clippingPlanes,R.clipIntersection=m.clipIntersection,R.displacementMap=m.displacementMap,R.displacementScale=m.displacementScale,R.displacementBias=m.displacementBias,R.wireframeLinewidth=m.wireframeLinewidth,R.linewidth=m.linewidth,T.isPointLight===!0&&R.isMeshDistanceMaterial===!0){let H=i.properties.get(R);H.light=T}return R}function y(v,m,T,I,R,U){if(v.visible===!1)return;if(v.layers.test(R)&&(v.isMesh||v.isLine||v.isPoints)&&(v.castShadow||v.receiveShadow&&U===zs)&&(!v.frustumCulled||v.intersectsFrustum(n))){v.modelViewMatrix.multiplyMatrices(T.matrixWorldInverse,v.matrixWorld);let k=t.update(v),G=v.material;if(Array.isArray(G)){let $=k.groups;for(let q=0,it=$.length;q<it;q++){let Z=$[q],at=G[Z.materialIndex];if(at&&at.visible){let gt=b(v,at,I,U);v.onBeforeShadow(i,v,m,T,k,gt,Z),i.renderBufferDirect(T,null,k,gt,v,Z),v.onAfterShadow(i,v,m,T,k,gt,Z)}}}else if(G.visible){let $=b(v,G,I,U);v.onBeforeShadow(i,v,m,T,k,$,null),i.renderBufferDirect(T,null,k,$,v,null),v.onAfterShadow(i,v,m,T,k,$,null)}}let L=v.children;for(let k=0,G=L.length;k<G;k++)y(L[k],m,T,I,R,U)}function w(v){v.target.removeEventListener("dispose",w);for(let T in c){let I=c[T],R=v.target.uuid;R in I&&(I[R].dispose(),delete I[R])}}}function A_(i,t){function e(){let C=!1,K=new Ae,ct=null,mt=new Ae(0,0,0,0);return{setMask:function(wt){ct!==wt&&!C&&(i.colorMask(wt,wt,wt,wt),ct=wt)},setLocked:function(wt){C=wt},setClear:function(wt,Rt,Yt,ht,ne){ne===!0&&(wt*=ht,Rt*=ht,Yt*=ht),K.set(wt,Rt,Yt,ht),mt.equals(K)===!1&&(i.clearColor(wt,Rt,Yt,ht),mt.copy(K))},reset:function(){C=!1,ct=null,mt.set(-1,0,0,0)}}}function n(){let C=!1,K=!1,ct=null,mt=null,wt=null;return{setReversed:function(Rt){if(K!==Rt){let Yt=t.get("EXT_clip_control");Rt?Yt.clipControlEXT(Yt.LOWER_LEFT_EXT,Yt.ZERO_TO_ONE_EXT):Yt.clipControlEXT(Yt.LOWER_LEFT_EXT,Yt.NEGATIVE_ONE_TO_ONE_EXT),K=Rt;let ht=wt;wt=null,this.setClear(ht)}},getReversed:function(){return K},setTest:function(Rt){Rt?pt(i.DEPTH_TEST):Bt(i.DEPTH_TEST)},setMask:function(Rt){ct!==Rt&&!C&&(i.depthMask(Rt),ct=Rt)},setFunc:function(Rt){if(K&&(Rt=yd[Rt]),mt!==Rt){switch(Rt){case $a:i.depthFunc(i.NEVER);break;case Za:i.depthFunc(i.ALWAYS);break;case Ja:i.depthFunc(i.LESS);break;case Es:i.depthFunc(i.LEQUAL);break;case Ka:i.depthFunc(i.EQUAL);break;case Qa:i.depthFunc(i.GEQUAL);break;case ja:i.depthFunc(i.GREATER);break;case to:i.depthFunc(i.NOTEQUAL);break;default:i.depthFunc(i.LEQUAL)}mt=Rt}},setLocked:function(Rt){C=Rt},setClear:function(Rt){wt!==Rt&&(wt=Rt,K&&(Rt=1-Rt),i.clearDepth(Rt))},reset:function(){C=!1,ct=null,mt=null,wt=null,K=!1}}}function s(){let C=!1,K=null,ct=null,mt=null,wt=null,Rt=null,Yt=null,ht=null,ne=null;return{setTest:function(Ht){C||(Ht?pt(i.STENCIL_TEST):Bt(i.STENCIL_TEST))},setMask:function(Ht){K!==Ht&&!C&&(i.stencilMask(Ht),K=Ht)},setFunc:function(Ht,Ct,ie){(ct!==Ht||mt!==Ct||wt!==ie)&&(i.stencilFunc(Ht,Ct,ie),ct=Ht,mt=Ct,wt=ie)},setOp:function(Ht,Ct,ie){(Rt!==Ht||Yt!==Ct||ht!==ie)&&(i.stencilOp(Ht,Ct,ie),Rt=Ht,Yt=Ct,ht=ie)},setLocked:function(Ht){C=Ht},setClear:function(Ht){ne!==Ht&&(i.clearStencil(Ht),ne=Ht)},reset:function(){C=!1,K=null,ct=null,mt=null,wt=null,Rt=null,Yt=null,ht=null,ne=null}}}let r=new e,a=new n,o=new s,l={},c=new WeakMap,h={},u={},d={},f=new WeakMap,x=[],_=null,p=!1,g=null,S=null,b=null,y=null,w=null,v=null,m=null,T=new qt(0,0,0),I=0,R=!1,U=null,H=null,L=null,k=null,G=null,$=i.getParameter(i.MAX_COMBINED_TEXTURE_IMAGE_UNITS),q=!1,it=0,Z=i.getParameter(i.VERSION);Z.indexOf("WebGL")!==-1?(it=parseFloat(/^WebGL (\d)/.exec(Z)[1]),q=it>=1):Z.indexOf("OpenGL ES")!==-1&&(it=parseFloat(/^OpenGL ES (\d)/.exec(Z)[1]),q=it>=2);let at=null,gt={},D=i.getParameter(i.SCISSOR_BOX),ot=i.getParameter(i.VIEWPORT),X=new Ae().fromArray(D),ut=new Ae().fromArray(ot);function xt(C,K,ct,mt){let wt=new Uint8Array(4),Rt=i.createTexture();i.bindTexture(C,Rt),i.texParameteri(C,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(C,i.TEXTURE_MAG_FILTER,i.NEAREST);for(let Yt=0;Yt<ct;Yt++)C===i.TEXTURE_3D||C===i.TEXTURE_2D_ARRAY?i.texImage3D(K,0,i.RGBA,1,1,mt,0,i.RGBA,i.UNSIGNED_BYTE,wt):i.texImage2D(K+Yt,0,i.RGBA,1,1,0,i.RGBA,i.UNSIGNED_BYTE,wt);return Rt}let Pt={};Pt[i.TEXTURE_2D]=xt(i.TEXTURE_2D,i.TEXTURE_2D,1),Pt[i.TEXTURE_CUBE_MAP]=xt(i.TEXTURE_CUBE_MAP,i.TEXTURE_CUBE_MAP_POSITIVE_X,6),Pt[i.TEXTURE_2D_ARRAY]=xt(i.TEXTURE_2D_ARRAY,i.TEXTURE_2D_ARRAY,1,1),Pt[i.TEXTURE_3D]=xt(i.TEXTURE_3D,i.TEXTURE_3D,1,1),r.setClear(0,0,0,1),a.setClear(1),o.setClear(0),pt(i.DEPTH_TEST),a.setFunc(Es),Q(!1),At(Lc),pt(i.CULL_FACE),z(Ji);function pt(C){h[C]!==!0&&(i.enable(C),h[C]=!0)}function Bt(C){h[C]!==!1&&(i.disable(C),h[C]=!1)}function de(C,K){return C===i.FRAMEBUFFER?d[i.DRAW_FRAMEBUFFER]===K&&d[i.READ_FRAMEBUFFER]===K?!1:(i.bindFramebuffer(i.FRAMEBUFFER,K),d[i.DRAW_FRAMEBUFFER]=K,d[i.READ_FRAMEBUFFER]=K,!0):d[C]===K?!1:(i.bindFramebuffer(C,K),d[C]=K,!0)}function Gt(C){return C===i.FRAMEBUFFER&&(C=i.DRAW_FRAMEBUFFER),d[C]||null}function jt(C,K){let ct=x,mt=!1;if(C){ct=f.get(K),ct===void 0&&(ct=[],f.set(K,ct));let wt=C.textures;if(ct.length!==wt.length||ct[0]!==i.COLOR_ATTACHMENT0){for(let Rt=0,Yt=wt.length;Rt<Yt;Rt++)ct[Rt]=i.COLOR_ATTACHMENT0+Rt;ct.length=wt.length,mt=!0}}else ct[0]!==i.BACK&&(ct[0]=i.BACK,mt=!0);mt&&i.drawBuffers(ct)}function oe(C){return _!==C?(i.useProgram(C),_=C,!0):!1}let rt={[Ki]:i.FUNC_ADD,[Gu]:i.FUNC_SUBTRACT,[Vu]:i.FUNC_REVERSE_SUBTRACT};rt[Wu]=i.MIN,rt[Xu]=i.MAX;let O={[qu]:i.ZERO,[Yu]:i.ONE,[$u]:i.SRC_COLOR,[Fc]:i.SRC_ALPHA,[td]:i.SRC_ALPHA_SATURATE,[Qu]:i.DST_COLOR,[Ju]:i.DST_ALPHA,[Zu]:i.ONE_MINUS_SRC_COLOR,[Oc]:i.ONE_MINUS_SRC_ALPHA,[ju]:i.ONE_MINUS_DST_COLOR,[Ku]:i.ONE_MINUS_DST_ALPHA,[ed]:i.CONSTANT_COLOR,[nd]:i.ONE_MINUS_CONSTANT_COLOR,[id]:i.CONSTANT_ALPHA,[sd]:i.ONE_MINUS_CONSTANT_ALPHA};function z(C,K,ct,mt,wt,Rt,Yt,ht,ne,Ht){if(C===Ji){p===!0&&(Bt(i.BLEND),p=!1);return}if(p===!1&&(pt(i.BLEND),p=!0),C!==Hu){if(C!==g||Ht!==R){if((S!==Ki||w!==Ki)&&(i.blendEquation(i.FUNC_ADD),S=Ki,w=Ki),Ht)switch(C){case Hs:i.blendFuncSeparate(i.ONE,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Dc:i.blendFunc(i.ONE,i.ONE);break;case Nc:i.blendFuncSeparate(i.ZERO,i.ONE_MINUS_SRC_COLOR,i.ZERO,i.ONE);break;case Uc:i.blendFuncSeparate(i.DST_COLOR,i.ONE_MINUS_SRC_ALPHA,i.ZERO,i.ONE);break;default:Wt("WebGLState: Invalid blending: ",C);break}else switch(C){case Hs:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE_MINUS_SRC_ALPHA,i.ONE,i.ONE_MINUS_SRC_ALPHA);break;case Dc:i.blendFuncSeparate(i.SRC_ALPHA,i.ONE,i.ONE,i.ONE);break;case Nc:Wt("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case Uc:Wt("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:Wt("WebGLState: Invalid blending: ",C);break}b=null,y=null,v=null,m=null,T.set(0,0,0),I=0,g=C,R=Ht}return}wt=wt||K,Rt=Rt||ct,Yt=Yt||mt,(K!==S||wt!==w)&&(i.blendEquationSeparate(rt[K],rt[wt]),S=K,w=wt),(ct!==b||mt!==y||Rt!==v||Yt!==m)&&(i.blendFuncSeparate(O[ct],O[mt],O[Rt],O[Yt]),b=ct,y=mt,v=Rt,m=Yt),(ht.equals(T)===!1||ne!==I)&&(i.blendColor(ht.r,ht.g,ht.b,ne),T.copy(ht),I=ne),g=C,R=!1}function nt(C,K){C.side===Ne?Bt(i.CULL_FACE):pt(i.CULL_FACE);let ct=C.side===un;K&&(ct=!ct),Q(ct),C.blending===Hs&&C.transparent===!1?z(Ji):z(C.blending,C.blendEquation,C.blendSrc,C.blendDst,C.blendEquationAlpha,C.blendSrcAlpha,C.blendDstAlpha,C.blendColor,C.blendAlpha,C.premultipliedAlpha),a.setFunc(C.depthFunc),a.setTest(C.depthTest),a.setMask(C.depthWrite),r.setMask(C.colorWrite);let mt=C.stencilWrite;o.setTest(mt),mt&&(o.setMask(C.stencilWriteMask),o.setFunc(C.stencilFunc,C.stencilRef,C.stencilFuncMask),o.setOp(C.stencilFail,C.stencilZFail,C.stencilZPass)),Ut(C.polygonOffset,C.polygonOffsetFactor,C.polygonOffsetUnits),C.alphaToCoverage===!0?pt(i.SAMPLE_ALPHA_TO_COVERAGE):Bt(i.SAMPLE_ALPHA_TO_COVERAGE)}function Q(C){U!==C&&(C?i.frontFace(i.CW):i.frontFace(i.CCW),U=C)}function At(C){C!==ku?(pt(i.CULL_FACE),C!==H&&(C===Lc?i.cullFace(i.BACK):C===zu?i.cullFace(i.FRONT):i.cullFace(i.FRONT_AND_BACK))):Bt(i.CULL_FACE),H=C}function Tt(C){C!==L&&(q&&i.lineWidth(C),L=C)}function Ut(C,K,ct){C?(pt(i.POLYGON_OFFSET_FILL),(k!==K||G!==ct)&&(k=K,G=ct,a.getReversed()&&(K=-K,ct=-ct),i.polygonOffset(K,ct))):Bt(i.POLYGON_OFFSET_FILL)}function zt(C){C?pt(i.SCISSOR_TEST):Bt(i.SCISSOR_TEST)}function Jt(C){C===void 0&&(C=i.TEXTURE0+$-1),at!==C&&(i.activeTexture(C),at=C)}function N(C,K,ct){ct===void 0&&(at===null?ct=i.TEXTURE0+$-1:ct=at);let mt=gt[ct];mt===void 0&&(mt={type:void 0,texture:void 0},gt[ct]=mt),(mt.type!==C||mt.texture!==K)&&(at!==ct&&(i.activeTexture(ct),at=ct),i.bindTexture(C,K||Pt[C]),mt.type=C,mt.texture=K)}function ve(){let C=gt[at];C!==void 0&&C.type!==void 0&&(i.bindTexture(C.type,null),C.type=void 0,C.texture=void 0)}function ee(){try{i.compressedTexImage2D(...arguments)}catch(C){Wt("WebGLState:",C)}}function Me(){try{i.compressedTexImage3D(...arguments)}catch(C){Wt("WebGLState:",C)}}function _t(){try{i.texSubImage2D(...arguments)}catch(C){Wt("WebGLState:",C)}}function Fe(){try{i.texSubImage3D(...arguments)}catch(C){Wt("WebGLState:",C)}}function Xt(){try{i.compressedTexSubImage2D(...arguments)}catch(C){Wt("WebGLState:",C)}}function Kt(){try{i.compressedTexSubImage3D(...arguments)}catch(C){Wt("WebGLState:",C)}}function A(){try{i.texStorage2D(...arguments)}catch(C){Wt("WebGLState:",C)}}function M(){try{i.texStorage3D(...arguments)}catch(C){Wt("WebGLState:",C)}}function V(){try{i.texImage2D(...arguments)}catch(C){Wt("WebGLState:",C)}}function lt(){try{i.texImage3D(...arguments)}catch(C){Wt("WebGLState:",C)}}function st(C){return u[C]!==void 0?u[C]:i.getParameter(C)}function yt(C,K){u[C]!==K&&(i.pixelStorei(C,K),u[C]=K)}function St(C){X.equals(C)===!1&&(i.scissor(C.x,C.y,C.z,C.w),X.copy(C))}function tt(C){ut.equals(C)===!1&&(i.viewport(C.x,C.y,C.z,C.w),ut.copy(C))}function et(C,K){let ct=c.get(K);ct===void 0&&(ct=new WeakMap,c.set(K,ct));let mt=ct.get(C);mt===void 0&&(mt=i.getUniformBlockIndex(K,C.name),i.uniformBlockBinding(K,mt,mt),ct.set(C,mt))}function vt(C,K,ct){let wt=c.get(K).get(C);l[wt]!==ct&&(i.bindBufferBase(i.UNIFORM_BUFFER,wt,ct),l[wt]=ct)}function Dt(){i.disable(i.BLEND),i.disable(i.CULL_FACE),i.disable(i.DEPTH_TEST),i.disable(i.POLYGON_OFFSET_FILL),i.disable(i.SCISSOR_TEST),i.disable(i.STENCIL_TEST),i.disable(i.SAMPLE_ALPHA_TO_COVERAGE),i.blendEquation(i.FUNC_ADD),i.blendFunc(i.ONE,i.ZERO),i.blendFuncSeparate(i.ONE,i.ZERO,i.ONE,i.ZERO),i.blendColor(0,0,0,0),i.colorMask(!0,!0,!0,!0),i.clearColor(0,0,0,0),i.depthMask(!0),i.depthFunc(i.LESS),a.setReversed(!1),i.clearDepth(1),i.stencilMask(4294967295),i.stencilFunc(i.ALWAYS,0,4294967295),i.stencilOp(i.KEEP,i.KEEP,i.KEEP),i.clearStencil(0),i.cullFace(i.BACK),i.frontFace(i.CCW),i.polygonOffset(0,0),i.activeTexture(i.TEXTURE0),i.bindFramebuffer(i.FRAMEBUFFER,null),i.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),i.bindFramebuffer(i.READ_FRAMEBUFFER,null),i.useProgram(null),i.lineWidth(1),i.scissor(0,0,i.canvas.width,i.canvas.height),i.viewport(0,0,i.canvas.width,i.canvas.height),i.pixelStorei(i.PACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_ALIGNMENT,4),i.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,!1),i.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),i.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,i.BROWSER_DEFAULT_WEBGL),i.pixelStorei(i.PACK_ROW_LENGTH,0),i.pixelStorei(i.PACK_SKIP_PIXELS,0),i.pixelStorei(i.PACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_ROW_LENGTH,0),i.pixelStorei(i.UNPACK_IMAGE_HEIGHT,0),i.pixelStorei(i.UNPACK_SKIP_PIXELS,0),i.pixelStorei(i.UNPACK_SKIP_ROWS,0),i.pixelStorei(i.UNPACK_SKIP_IMAGES,0),h={},u={},at=null,gt={},d={},l={},f=new WeakMap,x=[],_=null,p=!1,g=null,S=null,b=null,y=null,w=null,v=null,m=null,T=new qt(0,0,0),I=0,R=!1,U=null,H=null,L=null,k=null,G=null,X.set(0,0,i.canvas.width,i.canvas.height),ut.set(0,0,i.canvas.width,i.canvas.height),r.reset(),a.reset(),o.reset()}return{buffers:{color:r,depth:a,stencil:o},enable:pt,disable:Bt,bindFramebuffer:de,getBoundFramebuffer:Gt,drawBuffers:jt,useProgram:oe,setBlending:z,setMaterial:nt,setFlipSided:Q,setCullFace:At,setLineWidth:Tt,setPolygonOffset:Ut,setScissorTest:zt,activeTexture:Jt,bindTexture:N,unbindTexture:ve,compressedTexImage2D:ee,compressedTexImage3D:Me,texImage2D:V,texImage3D:lt,pixelStorei:yt,getParameter:st,updateUBOMapping:et,uniformBlockBinding:vt,texStorage2D:A,texStorage3D:M,texSubImage2D:_t,texSubImage3D:Fe,compressedTexSubImage2D:Xt,compressedTexSubImage3D:Kt,scissor:St,viewport:tt,reset:Dt}}function R_(i,t,e,n,s,r,a){let o=t.has("WEBGL_multisampled_render_to_texture")?t.get("WEBGL_multisampled_render_to_texture"):null,l=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),c=new dt,h=new WeakMap,u=new Set,d,f=new WeakMap,x=new Set,_=new FinalizationRegistry(A=>x.delete(A)),p=!1;try{p=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function g(A,M){return p?new OffscreenCanvas(A,M):gr("canvas")}function S(A,M,V){let lt=1,st=Kt(A);if((st.width>V||st.height>V)&&(lt=V/Math.max(st.width,st.height)),lt<1)if(typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&A instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&A instanceof ImageBitmap||typeof VideoFrame<"u"&&A instanceof VideoFrame){let yt=Math.floor(lt*st.width),St=Math.floor(lt*st.height);d===void 0&&(d=g(yt,St));let tt=M?g(yt,St):d;return tt.width=yt,tt.height=St,tt.getContext("2d").drawImage(A,0,0,yt,St),$t("WebGLRenderer: Texture has been resized from ("+st.width+"x"+st.height+") to ("+yt+"x"+St+")."),tt}else return"data"in A&&$t("WebGLRenderer: Image in DataTexture is too big ("+st.width+"x"+st.height+")."),A;return A}function b(A){return A.type===Mn&&(t.has("OES_texture_float_linear")===!1||t.has("EXT_color_buffer_float")===!1)?!1:A.generateMipmaps}function y(A){i.generateMipmap(A)}function w(A){return A.isWebGLCubeRenderTarget?i.TEXTURE_CUBE_MAP:A.isWebGL3DRenderTarget?i.TEXTURE_3D:A.isWebGLArrayRenderTarget||A.isCompressedArrayTexture?i.TEXTURE_2D_ARRAY:i.TEXTURE_2D}function v(A,M,V,lt,st,yt=!1){if(A!==null){if(i[A]!==void 0)return i[A];$t("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+A+"'")}let St;lt&&(St=t.get("EXT_texture_norm16"),St||$t("WebGLRenderer: Unable to use normalized textures without EXT_texture_norm16 extension"));let tt=M;if(M===i.RED&&(V===i.FLOAT&&(tt=i.R32F),V===i.HALF_FLOAT&&(tt=i.R16F),V===i.UNSIGNED_BYTE&&(tt=i.R8),V===i.UNSIGNED_SHORT&&St&&(tt=St.R16_EXT),V===i.SHORT&&St&&(tt=St.R16_SNORM_EXT)),M===i.RED_INTEGER&&(V===i.UNSIGNED_BYTE&&(tt=i.R8UI),V===i.UNSIGNED_SHORT&&(tt=i.R16UI),V===i.UNSIGNED_INT&&(tt=i.R32UI),V===i.BYTE&&(tt=i.R8I),V===i.SHORT&&(tt=i.R16I),V===i.INT&&(tt=i.R32I)),M===i.RG&&(V===i.FLOAT&&(tt=i.RG32F),V===i.HALF_FLOAT&&(tt=i.RG16F),V===i.UNSIGNED_BYTE&&(tt=i.RG8),V===i.UNSIGNED_SHORT&&St&&(tt=St.RG16_EXT),V===i.SHORT&&St&&(tt=St.RG16_SNORM_EXT)),M===i.RG_INTEGER&&(V===i.UNSIGNED_BYTE&&(tt=i.RG8UI),V===i.UNSIGNED_SHORT&&(tt=i.RG16UI),V===i.UNSIGNED_INT&&(tt=i.RG32UI),V===i.BYTE&&(tt=i.RG8I),V===i.SHORT&&(tt=i.RG16I),V===i.INT&&(tt=i.RG32I)),M===i.RGB_INTEGER&&(V===i.UNSIGNED_BYTE&&(tt=i.RGB8UI),V===i.UNSIGNED_SHORT&&(tt=i.RGB16UI),V===i.UNSIGNED_INT&&(tt=i.RGB32UI),V===i.BYTE&&(tt=i.RGB8I),V===i.SHORT&&(tt=i.RGB16I),V===i.INT&&(tt=i.RGB32I)),M===i.RGBA_INTEGER&&(V===i.UNSIGNED_BYTE&&(tt=i.RGBA8UI),V===i.UNSIGNED_SHORT&&(tt=i.RGBA16UI),V===i.UNSIGNED_INT&&(tt=i.RGBA32UI),V===i.BYTE&&(tt=i.RGBA8I),V===i.SHORT&&(tt=i.RGBA16I),V===i.INT&&(tt=i.RGBA32I)),M===i.RGB&&(V===i.UNSIGNED_SHORT&&St&&(tt=St.RGB16_EXT),V===i.SHORT&&St&&(tt=St.RGB16_SNORM_EXT),V===i.UNSIGNED_INT_5_9_9_9_REV&&(tt=i.RGB9_E5),V===i.UNSIGNED_INT_10F_11F_11F_REV&&(tt=i.R11F_G11F_B10F)),M===i.RGBA){let et=yt?mr:ce.getTransfer(st);V===i.FLOAT&&(tt=i.RGBA32F),V===i.HALF_FLOAT&&(tt=i.RGBA16F),V===i.UNSIGNED_BYTE&&(tt=et===ye?i.SRGB8_ALPHA8:i.RGBA8),V===i.UNSIGNED_SHORT&&St&&(tt=St.RGBA16_EXT),V===i.SHORT&&St&&(tt=St.RGBA16_SNORM_EXT),V===i.UNSIGNED_SHORT_4_4_4_4&&(tt=i.RGBA4),V===i.UNSIGNED_SHORT_5_5_5_1&&(tt=i.RGB5_A1)}return(tt===i.R16F||tt===i.R32F||tt===i.RG16F||tt===i.RG32F||tt===i.RGBA16F||tt===i.RGBA32F)&&t.get("EXT_color_buffer_float"),tt}function m(A,M){let V;return A?M===null||M===Un||M===ji?V=i.DEPTH24_STENCIL8:M===Mn?V=i.DEPTH32F_STENCIL8:M===Gs&&(V=i.DEPTH24_STENCIL8,$t("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):M===null||M===Un||M===ji?V=i.DEPTH_COMPONENT24:M===Mn?V=i.DEPTH_COMPONENT32F:M===Gs&&(V=i.DEPTH_COMPONENT16),V}function T(A,M){return b(A)===!0||A.isFramebufferTexture&&A.minFilter!==De&&A.minFilter!==cn?Math.log2(Math.max(M.width,M.height))+1:A.mipmaps.length>0?A.mipmaps.length:A.isCompressedTexture&&Array.isArray(A.image)?M.mipmaps.length:1}function I(A){let M=new WeakRef(A);n.get(A).__ref=M,x.add(M),_.register(A,M,M)}function R(A){let M=n.get(A).__ref;M!==void 0&&(x.delete(M),_.unregister(M))}function U(A){L(A.target)}function H(A){k(A.target)}function L(A){A.removeEventListener("dispose",U),R(A),$(A),A.isVideoTexture&&h.delete(A),A.isHTMLTexture&&u.delete(A)}function k(A){A.removeEventListener("dispose",H),R(A),it(A)}function G(){for(let A of x){let M=A.deref();M!==void 0&&(M.isRenderTarget===!0?k(M):L(M))}x.clear(),u.clear()}function $(A){let M=n.get(A);if(M.__webglInit===void 0)return;let V=A.source,lt=f.get(V);if(lt){let st=lt[M.__cacheKey];st.usedTimes--,st.usedTimes===0&&q(A),Object.keys(lt).length===0&&f.delete(V)}n.remove(A)}function q(A){let M=n.get(A);i.deleteTexture(M.__webglTexture);let V=A.source,lt=f.get(V);delete lt[M.__cacheKey],a.memory.textures--}function it(A){let M=n.get(A);M.__depthDisposeCallback&&M.__depthDisposeCallback();let V=A.depthTexture;if(V&&V.renderTarget===A&&L(V),A.isWebGLCubeRenderTarget)for(let st=0;st<6;st++){if(Array.isArray(M.__webglFramebuffer[st]))for(let yt=0;yt<M.__webglFramebuffer[st].length;yt++)i.deleteFramebuffer(M.__webglFramebuffer[st][yt]);else i.deleteFramebuffer(M.__webglFramebuffer[st]);M.__webglDepthbuffer&&i.deleteRenderbuffer(M.__webglDepthbuffer[st])}else{if(Array.isArray(M.__webglFramebuffer))for(let st=0;st<M.__webglFramebuffer.length;st++)i.deleteFramebuffer(M.__webglFramebuffer[st]);else i.deleteFramebuffer(M.__webglFramebuffer);if(M.__webglDepthbuffer&&i.deleteRenderbuffer(M.__webglDepthbuffer),M.__webglMultisampledFramebuffer&&i.deleteFramebuffer(M.__webglMultisampledFramebuffer),M.__webglColorRenderbuffer)for(let st=0;st<M.__webglColorRenderbuffer.length;st++)M.__webglColorRenderbuffer[st]&&i.deleteRenderbuffer(M.__webglColorRenderbuffer[st]);M.__webglDepthRenderbuffer&&i.deleteRenderbuffer(M.__webglDepthRenderbuffer)}let lt=A.textures;for(let st=0,yt=lt.length;st<yt;st++){let St=n.get(lt[st]);St.__webglTexture&&(i.deleteTexture(St.__webglTexture),a.memory.textures--),n.remove(lt[st])}n.remove(A)}let Z=0;function at(){Z=0}function gt(){return Z}function D(A){Z=A}function ot(){let A=Z;return A>=s.maxTextures&&$t("WebGLTextures: Trying to use "+(A+1)+" texture units while this GPU supports only "+s.maxTextures),Z+=1,A}function X(A){let M=[];return M.push(A.wrapS),M.push(A.wrapT),M.push(A.wrapR||0),M.push(A.magFilter),M.push(A.minFilter),M.push(A.anisotropy),M.push(A.internalFormat),M.push(A.format),M.push(A.type),M.push(A.generateMipmaps),M.push(A.mipmapsAutoUpdate),M.push(A.premultiplyAlpha),M.push(A.flipY),M.push(A.unpackAlignment),M.push(A.colorSpace),M.join()}function ut(A,M){let V=n.get(A);if(A.isVideoTexture&&Fe(A),A.isRenderTargetTexture===!1&&A.isExternalTexture!==!0&&A.version>0&&V.__version!==A.version){let lt=A.image;if(lt===null)$t("WebGLRenderer: Texture marked for update but no image data found.");else if(lt.complete===!1)$t("WebGLRenderer: Texture marked for update but image is incomplete");else{z(V,A,M);return}}else A.isExternalTexture&&(V.__webglTexture=A.sourceTexture?A.sourceTexture:null);e.bindTexture(i.TEXTURE_2D,V.__webglTexture,i.TEXTURE0+M)}function xt(A,M){let V=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&V.__version!==A.version){z(V,A,M);return}else A.isExternalTexture&&(V.__webglTexture=A.sourceTexture?A.sourceTexture:null);e.bindTexture(i.TEXTURE_2D_ARRAY,V.__webglTexture,i.TEXTURE0+M)}function Pt(A,M){let V=n.get(A);if(A.isRenderTargetTexture===!1&&A.version>0&&V.__version!==A.version){z(V,A,M);return}e.bindTexture(i.TEXTURE_3D,V.__webglTexture,i.TEXTURE0+M)}function pt(A,M){let V=n.get(A);if(A.version>0&&V.__version!==A.version){nt(V,A,M);return}e.bindTexture(i.TEXTURE_CUBE_MAP,V.__webglTexture,i.TEXTURE0+M)}let Bt={[gn]:i.REPEAT,[Vn]:i.CLAMP_TO_EDGE,[eo]:i.MIRRORED_REPEAT},de={[De]:i.NEAREST,[Po]:i.NEAREST_MIPMAP_NEAREST,[qc]:i.NEAREST_MIPMAP_LINEAR,[cn]:i.LINEAR,[od]:i.LINEAR_MIPMAP_NEAREST,[Qi]:i.LINEAR_MIPMAP_LINEAR},Gt={[ud]:i.NEVER,[eh]:i.ALWAYS,[dd]:i.LESS,[jc]:i.LEQUAL,[fd]:i.EQUAL,[th]:i.GEQUAL,[pd]:i.GREATER,[md]:i.NOTEQUAL};function jt(A,M){let V=M.magFilter,lt=M.minFilter;if(M.type===Mn&&M.format!==Wn&&M.format!==Jn&&t.has("OES_texture_float_linear")===!1&&((V!==De||lt!==De&&lt!==Po)&&Tn("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device. Falling back to nearest filtering."),V=De,lt=lt!==De&&lt!==cn&&M.mipmaps.length>0?Po:De),i.texParameteri(A,i.TEXTURE_WRAP_S,Bt[M.wrapS]),i.texParameteri(A,i.TEXTURE_WRAP_T,Bt[M.wrapT]),(A===i.TEXTURE_3D||A===i.TEXTURE_2D_ARRAY)&&i.texParameteri(A,i.TEXTURE_WRAP_R,Bt[M.wrapR]),i.texParameteri(A,i.TEXTURE_MAG_FILTER,de[V]),i.texParameteri(A,i.TEXTURE_MIN_FILTER,de[lt]),M.compareFunction&&(i.texParameteri(A,i.TEXTURE_COMPARE_MODE,i.COMPARE_REF_TO_TEXTURE),i.texParameteri(A,i.TEXTURE_COMPARE_FUNC,Gt[M.compareFunction])),t.has("EXT_texture_filter_anisotropic")===!0){if(M.magFilter===De||M.minFilter!==qc&&M.minFilter!==Qi||M.type===Mn&&t.has("OES_texture_float_linear")===!1)return;if(M.anisotropy>1||n.get(M).__currentAnisotropy){let st=t.get("EXT_texture_filter_anisotropic");i.texParameterf(A,st.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(M.anisotropy,s.getMaxAnisotropy())),n.get(M).__currentAnisotropy=M.anisotropy}}}function oe(A,M){let V=!1;A.__webglInit===void 0&&(A.__webglInit=!0,M.addEventListener("dispose",U),I(M));let lt=M.source,st=f.get(lt);st===void 0&&(st={},f.set(lt,st));let yt=X(M);if(yt!==A.__cacheKey){st[yt]===void 0&&(st[yt]={texture:i.createTexture(),usedTimes:0},a.memory.textures++,V=!0),st[yt].usedTimes++;let St=st[A.__cacheKey];St!==void 0&&(st[A.__cacheKey].usedTimes--,St.usedTimes===0&&q(M)),A.__cacheKey=yt,A.__webglTexture=st[yt].texture}return V}function rt(A,M,V){return Math.floor(Math.floor(A/V)/M)}function O(A,M,V,lt){let yt=A.updateRanges;if(yt.length===0)e.texSubImage2D(i.TEXTURE_2D,0,0,0,M.width,M.height,V,lt,M.data);else{yt.sort((Dt,C)=>Dt.start-C.start);let St=0;for(let Dt=1;Dt<yt.length;Dt++){let C=yt[St],K=yt[Dt],ct=C.start+C.count,mt=rt(K.start,M.width,4),wt=rt(C.start,M.width,4);K.start<=ct+1&&mt===wt&&rt(K.start+K.count-1,M.width,4)===mt?C.count=Math.max(C.count,K.start+K.count-C.start):(++St,yt[St]=K)}yt.length=St+1;let tt=e.getParameter(i.UNPACK_ROW_LENGTH),et=e.getParameter(i.UNPACK_SKIP_PIXELS),vt=e.getParameter(i.UNPACK_SKIP_ROWS);e.pixelStorei(i.UNPACK_ROW_LENGTH,M.width);for(let Dt=0,C=yt.length;Dt<C;Dt++){let K=yt[Dt],ct=Math.floor(K.start/4),mt=Math.ceil(K.count/4),wt=ct%M.width,Rt=Math.floor(ct/M.width),Yt=mt,ht=1;e.pixelStorei(i.UNPACK_SKIP_PIXELS,wt),e.pixelStorei(i.UNPACK_SKIP_ROWS,Rt),e.texSubImage2D(i.TEXTURE_2D,0,wt,Rt,Yt,ht,V,lt,M.data)}A.clearUpdateRanges(),e.pixelStorei(i.UNPACK_ROW_LENGTH,tt),e.pixelStorei(i.UNPACK_SKIP_PIXELS,et),e.pixelStorei(i.UNPACK_SKIP_ROWS,vt)}}function z(A,M,V){let lt=i.TEXTURE_2D;(M.isDataArrayTexture||M.isCompressedArrayTexture)&&(lt=i.TEXTURE_2D_ARRAY),M.isData3DTexture&&(lt=i.TEXTURE_3D);let st=oe(A,M),yt=M.source;e.bindTexture(lt,A.__webglTexture,i.TEXTURE0+V);let St=n.get(yt);if(yt.version!==St.__version||st===!0){if(e.activeTexture(i.TEXTURE0+V),(typeof ImageBitmap<"u"&&M.image instanceof ImageBitmap)===!1){let ht=ce.getPrimaries(ce.workingColorSpace),ne=M.colorSpace===hi?null:ce.getPrimaries(M.colorSpace),Ht=M.colorSpace===hi||ht===ne?i.NONE:i.BROWSER_DEFAULT_WEBGL;e.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,M.flipY),e.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,M.premultiplyAlpha),e.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,Ht)}e.pixelStorei(i.UNPACK_ALIGNMENT,M.unpackAlignment);let et=S(M.image,!1,s.maxTextureSize);et=Xt(M,et);let vt=r.convert(M.format,M.colorSpace),Dt=r.convert(M.type),C=v(M.internalFormat,vt,Dt,M.normalized,M.colorSpace,M.isVideoTexture);jt(lt,M);let K,ct=M.mipmaps,mt=M.isVideoTexture!==!0,wt=St.__version===void 0||st===!0,Rt=yt.dataReady,Yt=T(M,et);if(M.isDepthTexture)C=m(M.format===Jn,M.type),wt&&(mt?e.texStorage2D(i.TEXTURE_2D,1,C,et.width,et.height):e.texImage2D(i.TEXTURE_2D,0,C,et.width,et.height,0,vt,Dt,null));else if(M.isDataTexture)if(ct.length>0){mt&&wt&&e.texStorage2D(i.TEXTURE_2D,Yt,C,ct[0].width,ct[0].height);for(let ht=0,ne=ct.length;ht<ne;ht++)K=ct[ht],mt?Rt&&e.texSubImage2D(i.TEXTURE_2D,ht,0,0,K.width,K.height,vt,Dt,K.data):e.texImage2D(i.TEXTURE_2D,ht,C,K.width,K.height,0,vt,Dt,K.data);M.generateMipmaps=!1}else mt?(wt&&e.texStorage2D(i.TEXTURE_2D,Yt,C,et.width,et.height),Rt&&O(M,et,vt,Dt)):e.texImage2D(i.TEXTURE_2D,0,C,et.width,et.height,0,vt,Dt,et.data);else if(M.isCompressedTexture)if(M.isCompressedArrayTexture){mt&&wt&&e.texStorage3D(i.TEXTURE_2D_ARRAY,Yt,C,ct[0].width,ct[0].height,et.depth);for(let ht=0,ne=ct.length;ht<ne;ht++)if(K=ct[ht],M.format!==On)if(vt!==null)if(mt){if(Rt)if(M.layerUpdates.size>0){let Ht=lh(K.width,K.height,M.format,M.type);for(let Ct of M.layerUpdates){let ie=K.data.subarray(Ct*Ht/K.data.BYTES_PER_ELEMENT,(Ct+1)*Ht/K.data.BYTES_PER_ELEMENT);e.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,ht,0,0,Ct,K.width,K.height,1,vt,ie)}}else e.compressedTexSubImage3D(i.TEXTURE_2D_ARRAY,ht,0,0,0,K.width,K.height,et.depth,vt,K.data)}else e.compressedTexImage3D(i.TEXTURE_2D_ARRAY,ht,C,K.width,K.height,et.depth,0,K.data,0,0);else $t("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else mt?Rt&&e.texSubImage3D(i.TEXTURE_2D_ARRAY,ht,0,0,0,K.width,K.height,et.depth,vt,Dt,K.data):e.texImage3D(i.TEXTURE_2D_ARRAY,ht,C,K.width,K.height,et.depth,0,vt,Dt,K.data);M.layerUpdates.size>0&&M.clearLayerUpdates()}else{mt&&wt&&e.texStorage2D(i.TEXTURE_2D,Yt,C,ct[0].width,ct[0].height);for(let ht=0,ne=ct.length;ht<ne;ht++)K=ct[ht],M.format!==On?vt!==null?mt?Rt&&e.compressedTexSubImage2D(i.TEXTURE_2D,ht,0,0,K.width,K.height,vt,K.data):e.compressedTexImage2D(i.TEXTURE_2D,ht,C,K.width,K.height,0,K.data):$t("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):mt?Rt&&e.texSubImage2D(i.TEXTURE_2D,ht,0,0,K.width,K.height,vt,Dt,K.data):e.texImage2D(i.TEXTURE_2D,ht,C,K.width,K.height,0,vt,Dt,K.data)}else if(M.isDataArrayTexture)if(mt){if(wt&&e.texStorage3D(i.TEXTURE_2D_ARRAY,Yt,C,et.width,et.height,et.depth),Rt)if(M.layerUpdates.size>0){let ht=lh(et.width,et.height,M.format,M.type);for(let ne of M.layerUpdates){let Ht=et.data.subarray(ne*ht/et.data.BYTES_PER_ELEMENT,(ne+1)*ht/et.data.BYTES_PER_ELEMENT);e.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,ne,et.width,et.height,1,vt,Dt,Ht)}M.clearLayerUpdates()}else e.texSubImage3D(i.TEXTURE_2D_ARRAY,0,0,0,0,et.width,et.height,et.depth,vt,Dt,et.data)}else e.texImage3D(i.TEXTURE_2D_ARRAY,0,C,et.width,et.height,et.depth,0,vt,Dt,et.data);else if(M.isData3DTexture)mt?(wt&&e.texStorage3D(i.TEXTURE_3D,Yt,C,et.width,et.height,et.depth),Rt&&e.texSubImage3D(i.TEXTURE_3D,0,0,0,0,et.width,et.height,et.depth,vt,Dt,et.data)):e.texImage3D(i.TEXTURE_3D,0,C,et.width,et.height,et.depth,0,vt,Dt,et.data);else if(M.isFramebufferTexture){if(wt)if(mt)e.texStorage2D(i.TEXTURE_2D,Yt,C,et.width,et.height);else{let ht=et.width,ne=et.height;for(let Ht=0;Ht<Yt;Ht++)e.texImage2D(i.TEXTURE_2D,Ht,C,ht,ne,0,vt,Dt,null),ht>>=1,ne>>=1}}else if(M.isHTMLTexture){if(typeof i.texElementSubImage2D=="function"){let ht=i.canvas;if(ht.getAttribute("content")!=="drawable"&&ht.setAttribute("content","drawable"),et.hasAttribute("drawable")||et.setAttribute("drawable",""),et.parentNode!==ht){ht.appendChild(et),u.add(M),ht.onpaint=ie=>{let ze=ie.changedElements;for(let Rn of u)ze.includes(Rn.image)&&(Rn.needsUpdate=!0)},ht.requestPaint();return}let ne;try{ne=ht.getElementImageDefaultSize(et)}catch(ie){if(ie.name!=="InvalidStateError")throw ie;ht.requestPaint();return}let Ht=Math.ceil(ne.width),Ct=Math.ceil(ne.height);if(Ht===0||Ct===0)return;(wt||A.__width!==Ht||A.__height!==Ct)&&(e.texImage2D(i.TEXTURE_2D,0,i.RGBA8,Ht,Ct,0,i.RGBA,i.UNSIGNED_BYTE,null),A.__width=Ht,A.__height=Ct),i.texElementSubImage2D(i.TEXTURE_2D,0,0,0,et,{width:Ht,height:Ct}),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.LINEAR),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}}else if(ct.length>0){if(mt&&wt){let ht=Kt(ct[0]);e.texStorage2D(i.TEXTURE_2D,Yt,C,ht.width,ht.height)}for(let ht=0,ne=ct.length;ht<ne;ht++)K=ct[ht],mt?Rt&&e.texSubImage2D(i.TEXTURE_2D,ht,0,0,vt,Dt,K):e.texImage2D(i.TEXTURE_2D,ht,C,vt,Dt,K);M.generateMipmaps=!1}else if(mt){if(wt){let ht=Kt(et);e.texStorage2D(i.TEXTURE_2D,Yt,C,ht.width,ht.height)}Rt&&e.texSubImage2D(i.TEXTURE_2D,0,0,0,vt,Dt,et)}else e.texImage2D(i.TEXTURE_2D,0,C,vt,Dt,et);b(M)&&M.mipmapsAutoUpdate===!0&&y(lt),St.__version=yt.version,M.onUpdate&&M.onUpdate(M)}A.__version=M.version}function nt(A,M,V){if(M.image.length!==6)return;let lt=oe(A,M),st=M.source;e.bindTexture(i.TEXTURE_CUBE_MAP,A.__webglTexture,i.TEXTURE0+V);let yt=n.get(st);if(st.version!==yt.__version||lt===!0){e.activeTexture(i.TEXTURE0+V);let St=ce.getPrimaries(ce.workingColorSpace),tt=M.colorSpace===hi?null:ce.getPrimaries(M.colorSpace),et=M.colorSpace===hi||St===tt?i.NONE:i.BROWSER_DEFAULT_WEBGL;e.pixelStorei(i.UNPACK_FLIP_Y_WEBGL,M.flipY),e.pixelStorei(i.UNPACK_PREMULTIPLY_ALPHA_WEBGL,M.premultiplyAlpha),e.pixelStorei(i.UNPACK_ALIGNMENT,M.unpackAlignment),e.pixelStorei(i.UNPACK_COLORSPACE_CONVERSION_WEBGL,et);let vt=M.isCompressedTexture||M.image[0].isCompressedTexture,Dt=M.image[0]&&M.image[0].isDataTexture,C=[];for(let Ct=0;Ct<6;Ct++)!vt&&!Dt?C[Ct]=S(M.image[Ct],!0,s.maxCubemapSize):C[Ct]=Dt?M.image[Ct].image:M.image[Ct],C[Ct]=Xt(M,C[Ct]);let K=C[0],ct=r.convert(M.format,M.colorSpace),mt=r.convert(M.type),wt=v(M.internalFormat,ct,mt,M.normalized,M.colorSpace),Rt=M.isVideoTexture!==!0,Yt=yt.__version===void 0||lt===!0,ht=st.dataReady,ne=T(M,K);jt(i.TEXTURE_CUBE_MAP,M);let Ht;if(M.isDepthTexture){if(wt=m(M.format===Jn,M.type),Yt)if(Rt)e.texStorage2D(i.TEXTURE_CUBE_MAP,1,wt,K.width,K.height);else for(let Ct=0;Ct<6;Ct++)e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,0,wt,K.width,K.height,0,ct,mt,null)}else if(vt){Rt&&Yt&&e.texStorage2D(i.TEXTURE_CUBE_MAP,ne,wt,K.width,K.height);for(let Ct=0;Ct<6;Ct++){Ht=C[Ct].mipmaps;for(let ie=0;ie<Ht.length;ie++){let ze=Ht[ie];M.format!==On?ct!==null?Rt?ht&&e.compressedTexSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie,0,0,ze.width,ze.height,ct,ze.data):e.compressedTexImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie,wt,ze.width,ze.height,0,ze.data):$t("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):Rt?ht&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie,0,0,ze.width,ze.height,ct,mt,ze.data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie,wt,ze.width,ze.height,0,ct,mt,ze.data)}}}else{if(Ht=M.mipmaps,Rt&&Yt){Ht.length>0&&ne++;let Ct=Kt(C[0]);e.texStorage2D(i.TEXTURE_CUBE_MAP,ne,wt,Ct.width,Ct.height)}for(let Ct=0;Ct<6;Ct++)if(Dt){Rt?ht&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,0,0,0,C[Ct].width,C[Ct].height,ct,mt,C[Ct].data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,0,wt,C[Ct].width,C[Ct].height,0,ct,mt,C[Ct].data);for(let ie=0;ie<Ht.length;ie++){let Rn=Ht[ie].image[Ct].image;Rt?ht&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie+1,0,0,Rn.width,Rn.height,ct,mt,Rn.data):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie+1,wt,Rn.width,Rn.height,0,ct,mt,Rn.data)}}else{Rt?ht&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,0,0,0,ct,mt,C[Ct]):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,0,wt,ct,mt,C[Ct]);for(let ie=0;ie<Ht.length;ie++){let ze=Ht[ie];Rt?ht&&e.texSubImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie+1,0,0,ct,mt,ze.image[Ct]):e.texImage2D(i.TEXTURE_CUBE_MAP_POSITIVE_X+Ct,ie+1,wt,ct,mt,ze.image[Ct])}}}b(M)&&M.mipmapsAutoUpdate===!0&&y(i.TEXTURE_CUBE_MAP),yt.__version=st.version,M.onUpdate&&M.onUpdate(M)}A.__version=M.version}function Q(A,M,V,lt,st,yt){let St=r.convert(V.format,V.colorSpace),tt=r.convert(V.type),et=v(V.internalFormat,St,tt,V.normalized,V.colorSpace),vt=n.get(M),Dt=n.get(V);if(Dt.__renderTarget=M,!vt.__hasExternalTextures){let C=Math.max(1,M.width>>yt),K=Math.max(1,M.height>>yt);st===i.TEXTURE_3D||st===i.TEXTURE_2D_ARRAY?e.texImage3D(st,yt,et,C,K,M.depth,0,St,tt,null):e.texImage2D(st,yt,et,C,K,0,St,tt,null)}e.bindFramebuffer(i.FRAMEBUFFER,A),_t(M)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,lt,st,Dt.__webglTexture,0,Me(M)):(st===i.TEXTURE_2D||st>=i.TEXTURE_CUBE_MAP_POSITIVE_X&&st<=i.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&i.framebufferTexture2D(i.FRAMEBUFFER,lt,st,Dt.__webglTexture,yt),e.bindFramebuffer(i.FRAMEBUFFER,null)}function At(A,M,V){if(i.bindRenderbuffer(i.RENDERBUFFER,A),M.depthBuffer){let lt=M.depthTexture,st=lt&&lt.isDepthTexture?lt.type:null,yt=m(M.stencilBuffer,st),St=M.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;_t(M)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,Me(M),yt,M.width,M.height):V?i.renderbufferStorageMultisample(i.RENDERBUFFER,Me(M),yt,M.width,M.height):i.renderbufferStorage(i.RENDERBUFFER,yt,M.width,M.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,St,i.RENDERBUFFER,A)}else{let lt=M.textures;for(let st=0;st<lt.length;st++){let yt=lt[st],St=r.convert(yt.format,yt.colorSpace),tt=r.convert(yt.type),et=v(yt.internalFormat,St,tt,yt.normalized,yt.colorSpace);_t(M)?o.renderbufferStorageMultisampleEXT(i.RENDERBUFFER,Me(M),et,M.width,M.height):V?i.renderbufferStorageMultisample(i.RENDERBUFFER,Me(M),et,M.width,M.height):i.renderbufferStorage(i.RENDERBUFFER,et,M.width,M.height)}}i.bindRenderbuffer(i.RENDERBUFFER,null)}function Tt(A,M,V){let lt=M.isWebGLCubeRenderTarget===!0;if(e.bindFramebuffer(i.FRAMEBUFFER,A),!(M.depthTexture&&M.depthTexture.isDepthTexture))throw new Error("THREE.WebGLTextures: renderTarget.depthTexture must be an instance of THREE.DepthTexture.");let st=n.get(M.depthTexture);st.__renderTarget=M;let yt=lt?M.depthTexture.image[0]:M.depthTexture.image;(!st.__webglTexture||yt.width!==M.width||yt.height!==M.height)&&(yt.width=M.width,yt.height=M.height,M.depthTexture.needsUpdate=!0),lt?pt(M.depthTexture,0):ut(M.depthTexture,0);let St=st.__webglTexture,tt=Me(M),et=lt?i.TEXTURE_CUBE_MAP_POSITIVE_X+V:i.TEXTURE_2D,vt=M.depthTexture.format===Jn?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;if(M.depthTexture.format===Wn)_t(M)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,vt,et,St,0,tt):i.framebufferTexture2D(i.FRAMEBUFFER,vt,et,St,0);else if(M.depthTexture.format===Jn)_t(M)?o.framebufferTexture2DMultisampleEXT(i.FRAMEBUFFER,vt,et,St,0,tt):i.framebufferTexture2D(i.FRAMEBUFFER,vt,et,St,0);else throw new Error("THREE.WebGLTextures: Unknown depthTexture format.")}function Ut(A){let M=n.get(A),V=A.isWebGLCubeRenderTarget===!0;if(M.__boundDepthTexture!==A.depthTexture){let lt=A.depthTexture;if(M.__depthDisposeCallback&&M.__depthDisposeCallback(),lt){let st=()=>{delete M.__boundDepthTexture,delete M.__depthDisposeCallback,lt.removeEventListener("dispose",st)};lt.addEventListener("dispose",st),M.__depthDisposeCallback=st}M.__boundDepthTexture=lt}if(A.depthTexture&&!M.__autoAllocateDepthBuffer)if(V)for(let lt=0;lt<6;lt++)Tt(M.__webglFramebuffer[lt],A,lt);else A.texture.mipmaps.length>0?Tt(M.__webglFramebuffer[0],A,0):Tt(M.__webglFramebuffer,A,0);else if(V){M.__webglDepthbuffer=[];for(let lt=0;lt<6;lt++)if(e.bindFramebuffer(i.FRAMEBUFFER,M.__webglFramebuffer[lt]),M.__webglDepthbuffer[lt]===void 0)M.__webglDepthbuffer[lt]=i.createRenderbuffer(),At(M.__webglDepthbuffer[lt],A,!1);else{let st=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,yt=M.__webglDepthbuffer[lt];i.bindRenderbuffer(i.RENDERBUFFER,yt),i.framebufferRenderbuffer(i.FRAMEBUFFER,st,i.RENDERBUFFER,yt)}}else if(A.texture.mipmaps.length>0?e.bindFramebuffer(i.FRAMEBUFFER,M.__webglFramebuffer[0]):e.bindFramebuffer(i.FRAMEBUFFER,M.__webglFramebuffer),M.__webglDepthbuffer===void 0)M.__webglDepthbuffer=i.createRenderbuffer(),At(M.__webglDepthbuffer,A,!1);else{let st=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,yt=M.__webglDepthbuffer;i.bindRenderbuffer(i.RENDERBUFFER,yt),i.framebufferRenderbuffer(i.FRAMEBUFFER,st,i.RENDERBUFFER,yt)}e.bindFramebuffer(i.FRAMEBUFFER,null)}function zt(A,M,V){let lt=n.get(A);M!==void 0&&Q(lt.__webglFramebuffer,A,A.texture,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,0),V!==void 0&&Ut(A)}function Jt(A){let M=A.texture,V=n.get(A),lt=n.get(M);A.addEventListener("dispose",H),I(A);let st=A.textures,yt=A.isWebGLCubeRenderTarget===!0,St=st.length>1;if(St||(lt.__webglTexture===void 0&&(lt.__webglTexture=i.createTexture()),lt.__version=M.version,a.memory.textures++),yt){V.__webglFramebuffer=[];for(let tt=0;tt<6;tt++)if(M.mipmaps.length>0){V.__webglFramebuffer[tt]=[];for(let et=0;et<M.mipmaps.length;et++)V.__webglFramebuffer[tt][et]=i.createFramebuffer()}else V.__webglFramebuffer[tt]=i.createFramebuffer()}else{if(M.mipmaps.length>0){V.__webglFramebuffer=[];for(let tt=0;tt<M.mipmaps.length;tt++)V.__webglFramebuffer[tt]=i.createFramebuffer()}else V.__webglFramebuffer=i.createFramebuffer();if(St)for(let tt=0,et=st.length;tt<et;tt++){let vt=n.get(st[tt]);vt.__webglTexture===void 0&&(vt.__webglTexture=i.createTexture(),a.memory.textures++)}if(A.samples>0&&_t(A)===!1){V.__webglMultisampledFramebuffer=i.createFramebuffer(),V.__webglColorRenderbuffer=[],e.bindFramebuffer(i.FRAMEBUFFER,V.__webglMultisampledFramebuffer);for(let tt=0;tt<st.length;tt++){let et=st[tt];V.__webglColorRenderbuffer[tt]=i.createRenderbuffer(),i.bindRenderbuffer(i.RENDERBUFFER,V.__webglColorRenderbuffer[tt]);let vt=r.convert(et.format,et.colorSpace),Dt=r.convert(et.type),C=v(et.internalFormat,vt,Dt,et.normalized,et.colorSpace,A.isXRRenderTarget===!0),K=Me(A);i.renderbufferStorageMultisample(i.RENDERBUFFER,K,C,A.width,A.height),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+tt,i.RENDERBUFFER,V.__webglColorRenderbuffer[tt])}i.bindRenderbuffer(i.RENDERBUFFER,null),A.depthBuffer&&(V.__webglDepthRenderbuffer=i.createRenderbuffer(),At(V.__webglDepthRenderbuffer,A,!0)),e.bindFramebuffer(i.FRAMEBUFFER,null)}}if(yt){e.bindTexture(i.TEXTURE_CUBE_MAP,lt.__webglTexture),jt(i.TEXTURE_CUBE_MAP,M);for(let tt=0;tt<6;tt++)if(M.mipmaps.length>0)for(let et=0;et<M.mipmaps.length;et++)Q(V.__webglFramebuffer[tt][et],A,M,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+tt,et);else Q(V.__webglFramebuffer[tt],A,M,i.COLOR_ATTACHMENT0,i.TEXTURE_CUBE_MAP_POSITIVE_X+tt,0);b(M)?y(i.TEXTURE_CUBE_MAP):M.mipmaps.length>0&&i.texParameteri(i.TEXTURE_CUBE_MAP,i.TEXTURE_MAX_LEVEL,M.mipmaps.length-1),e.unbindTexture()}else if(St){for(let tt=0,et=st.length;tt<et;tt++){let vt=st[tt],Dt=n.get(vt),C=i.TEXTURE_2D;(A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(C=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),e.bindTexture(C,Dt.__webglTexture),jt(C,vt),Q(V.__webglFramebuffer,A,vt,i.COLOR_ATTACHMENT0+tt,C,0),b(vt)&&y(C)}e.unbindTexture()}else{let tt=i.TEXTURE_2D;if((A.isWebGL3DRenderTarget||A.isWebGLArrayRenderTarget)&&(tt=A.isWebGL3DRenderTarget?i.TEXTURE_3D:i.TEXTURE_2D_ARRAY),e.bindTexture(tt,lt.__webglTexture),jt(tt,M),M.mipmaps.length>0)for(let et=0;et<M.mipmaps.length;et++)Q(V.__webglFramebuffer[et],A,M,i.COLOR_ATTACHMENT0,tt,et);else Q(V.__webglFramebuffer,A,M,i.COLOR_ATTACHMENT0,tt,0);b(M)?y(tt):M.mipmaps.length>0&&i.texParameteri(tt,i.TEXTURE_MAX_LEVEL,M.mipmaps.length-1),e.unbindTexture()}A.depthBuffer&&Ut(A)}function N(A){let M=A.textures;for(let V=0,lt=M.length;V<lt;V++){let st=M[V];if(b(st)&&st.mipmapsAutoUpdate===!0){let yt=w(A),St=n.get(st).__webglTexture;e.bindTexture(yt,St),y(yt),e.unbindTexture()}}}let ve=[];function ee(A){if(A.samples>0){if(_t(A)===!1){let M=A.textures,V=A.width,lt=A.height,st=i.COLOR_BUFFER_BIT,yt=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT,St=n.get(A),tt=M.length>1;if(tt)for(let vt=0;vt<M.length;vt++)e.bindFramebuffer(i.FRAMEBUFFER,St.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+vt,i.RENDERBUFFER,null),e.bindFramebuffer(i.FRAMEBUFFER,St.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+vt,i.TEXTURE_2D,null,0);e.bindFramebuffer(i.READ_FRAMEBUFFER,St.__webglMultisampledFramebuffer),A.texture.mipmaps.length>0?e.bindFramebuffer(i.DRAW_FRAMEBUFFER,St.__webglFramebuffer[0]):e.bindFramebuffer(i.DRAW_FRAMEBUFFER,St.__webglFramebuffer);for(let vt=0;vt<M.length;vt++){if(A.resolveDepthBuffer&&(A.depthBuffer&&(st|=i.DEPTH_BUFFER_BIT),A.stencilBuffer&&A.resolveStencilBuffer&&(st|=i.STENCIL_BUFFER_BIT)),tt){i.framebufferRenderbuffer(i.READ_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.RENDERBUFFER,St.__webglColorRenderbuffer[vt]);let Dt=n.get(M[vt]).__webglTexture;i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0,i.TEXTURE_2D,Dt,0)}i.blitFramebuffer(0,0,V,lt,0,0,V,lt,st,i.NEAREST),l===!0&&(ve.length=0,ve.push(i.COLOR_ATTACHMENT0+vt),A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&ve.push(yt),i.invalidateFramebuffer(i.READ_FRAMEBUFFER,ve))}if(e.bindFramebuffer(i.READ_FRAMEBUFFER,null),e.bindFramebuffer(i.DRAW_FRAMEBUFFER,null),tt)for(let vt=0;vt<M.length;vt++){e.bindFramebuffer(i.FRAMEBUFFER,St.__webglMultisampledFramebuffer),i.framebufferRenderbuffer(i.FRAMEBUFFER,i.COLOR_ATTACHMENT0+vt,i.RENDERBUFFER,St.__webglColorRenderbuffer[vt]);let Dt=n.get(M[vt]).__webglTexture;e.bindFramebuffer(i.FRAMEBUFFER,St.__webglFramebuffer),i.framebufferTexture2D(i.DRAW_FRAMEBUFFER,i.COLOR_ATTACHMENT0+vt,i.TEXTURE_2D,Dt,0)}e.bindFramebuffer(i.DRAW_FRAMEBUFFER,St.__webglMultisampledFramebuffer)}else if(A.depthBuffer&&A.storeMultisampledDepthBuffer===!1&&l){let M=A.stencilBuffer?i.DEPTH_STENCIL_ATTACHMENT:i.DEPTH_ATTACHMENT;i.invalidateFramebuffer(i.DRAW_FRAMEBUFFER,[M])}}}function Me(A){return Math.min(s.maxSamples,A.samples)}function _t(A){let M=n.get(A);return A.samples>0&&t.has("WEBGL_multisampled_render_to_texture")===!0&&M.__useRenderToTexture!==!1}function Fe(A){let M=a.render.frame;h.get(A)!==M&&(h.set(A,M),A.update())}function Xt(A,M){let V=A.colorSpace,lt=A.format,st=A.type;return A.isCompressedTexture===!0||A.isVideoTexture===!0||V!==pr&&V!==hi&&(ce.getTransfer(V)===ye?(lt!==On||st!==fn)&&$t("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):Wt("WebGLTextures: Unsupported texture color space:",V)),M}function Kt(A){return typeof HTMLImageElement<"u"&&A instanceof HTMLImageElement?(c.width=A.naturalWidth||A.width,c.height=A.naturalHeight||A.height):typeof VideoFrame<"u"&&A instanceof VideoFrame?(c.width=A.displayWidth,c.height=A.displayHeight):(c.width=A.width,c.height=A.height),c}this.allocateTextureUnit=ot,this.resetTextureUnits=at,this.getTextureUnits=gt,this.setTextureUnits=D,this.setTexture2D=ut,this.setTexture2DArray=xt,this.setTexture3D=Pt,this.setTextureCube=pt,this.rebindTextures=zt,this.setupRenderTarget=Jt,this.updateRenderTargetMipmap=N,this.updateMultisampleRenderTarget=ee,this.setupDepthRenderbuffer=Ut,this.setupFrameBufferTexture=Q,this.useMultisampledRTT=_t,this.dispose=G}function C_(i,t){function e(n,s=hi){let r,a=ce.getTransfer(s);if(n===fn)return i.UNSIGNED_BYTE;if(n===Do)return i.UNSIGNED_SHORT_4_4_4_4;if(n===No)return i.UNSIGNED_SHORT_5_5_5_1;if(n===Zc)return i.UNSIGNED_INT_5_9_9_9_REV;if(n===Jc)return i.UNSIGNED_INT_10F_11F_11F_REV;if(n===Yc)return i.BYTE;if(n===$c)return i.SHORT;if(n===Gs)return i.UNSIGNED_SHORT;if(n===Lo)return i.INT;if(n===Un)return i.UNSIGNED_INT;if(n===Mn)return i.FLOAT;if(n===Fn)return i.HALF_FLOAT;if(n===Kc)return i.ALPHA;if(n===Qc)return i.RGB;if(n===On)return i.RGBA;if(n===Wn)return i.DEPTH_COMPONENT;if(n===Jn)return i.DEPTH_STENCIL;if(n===Uo)return i.RED;if(n===Fo)return i.RED_INTEGER;if(n===Pi)return i.RG;if(n===Oo)return i.RG_INTEGER;if(n===Bo)return i.RGBA_INTEGER;if(n===Qr||n===jr||n===ta||n===ea)if(a===ye)if(r=t.get("WEBGL_compressed_texture_s3tc_srgb"),r!==null){if(n===Qr)return r.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(n===jr)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(n===ta)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(n===ea)return r.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(r=t.get("WEBGL_compressed_texture_s3tc"),r!==null){if(n===Qr)return r.COMPRESSED_RGB_S3TC_DXT1_EXT;if(n===jr)return r.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(n===ta)return r.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(n===ea)return r.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(n===ko||n===zo||n===Ho||n===Go)if(r=t.get("WEBGL_compressed_texture_pvrtc"),r!==null){if(n===ko)return r.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(n===zo)return r.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(n===Ho)return r.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(n===Go)return r.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(n===Vo||n===Wo||n===Xo||n===qo||n===Yo||n===na||n===$o)if(r=t.get("WEBGL_compressed_texture_etc"),r!==null){if(n===Vo||n===Wo)return a===ye?r.COMPRESSED_SRGB8_ETC2:r.COMPRESSED_RGB8_ETC2;if(n===Xo)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:r.COMPRESSED_RGBA8_ETC2_EAC;if(n===qo)return r.COMPRESSED_R11_EAC;if(n===Yo)return r.COMPRESSED_SIGNED_R11_EAC;if(n===na)return r.COMPRESSED_RG11_EAC;if(n===$o)return r.COMPRESSED_SIGNED_RG11_EAC}else return null;if(n===Zo||n===Jo||n===Ko||n===Qo||n===jo||n===tl||n===el||n===nl||n===il||n===sl||n===rl||n===al||n===ol||n===ll)if(r=t.get("WEBGL_compressed_texture_astc"),r!==null){if(n===Zo)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:r.COMPRESSED_RGBA_ASTC_4x4_KHR;if(n===Jo)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:r.COMPRESSED_RGBA_ASTC_5x4_KHR;if(n===Ko)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:r.COMPRESSED_RGBA_ASTC_5x5_KHR;if(n===Qo)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:r.COMPRESSED_RGBA_ASTC_6x5_KHR;if(n===jo)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:r.COMPRESSED_RGBA_ASTC_6x6_KHR;if(n===tl)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:r.COMPRESSED_RGBA_ASTC_8x5_KHR;if(n===el)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:r.COMPRESSED_RGBA_ASTC_8x6_KHR;if(n===nl)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:r.COMPRESSED_RGBA_ASTC_8x8_KHR;if(n===il)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:r.COMPRESSED_RGBA_ASTC_10x5_KHR;if(n===sl)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:r.COMPRESSED_RGBA_ASTC_10x6_KHR;if(n===rl)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:r.COMPRESSED_RGBA_ASTC_10x8_KHR;if(n===al)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:r.COMPRESSED_RGBA_ASTC_10x10_KHR;if(n===ol)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:r.COMPRESSED_RGBA_ASTC_12x10_KHR;if(n===ll)return a===ye?r.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:r.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(n===cl||n===hl||n===ul)if(r=t.get("EXT_texture_compression_bptc"),r!==null){if(n===cl)return a===ye?r.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:r.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(n===hl)return r.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(n===ul)return r.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(n===dl||n===fl||n===ia||n===pl)if(r=t.get("EXT_texture_compression_rgtc"),r!==null){if(n===dl)return r.COMPRESSED_RED_RGTC1_EXT;if(n===fl)return r.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(n===ia)return r.COMPRESSED_RED_GREEN_RGTC2_EXT;if(n===pl)return r.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return n===ji?i.UNSIGNED_INT_24_8:i[n]!==void 0?i[n]:null}return{convert:e}}var I_=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,P_=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`,bh=class{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(t,e){if(this.texture===null){let n=new Ir(t.texture);(t.depthNear!==e.depthNear||t.depthFar!==e.depthFar)&&(this.depthNear=t.depthNear,this.depthFar=t.depthFar),this.texture=n}}getMesh(t){if(this.texture!==null&&this.mesh===null){let e=t.cameras[0].viewport,n=new $n({vertexShader:I_,fragmentShader:P_,uniforms:{depthColor:{value:this.texture},depthWidth:{value:e.z},depthHeight:{value:e.w}}});this.mesh=new Mt(new en(20,20),n)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}},Eh=class extends Xn{constructor(t,e){super();let n=this,s=null,r=1,a=null,o="local-floor",l=1,c=null,h=null,u=null,d=null,f=null,x=null,_=typeof XRWebGLBinding<"u",p=new bh,g={},S=e.getContextAttributes(),b=null,y=null,w=[],v=[],m=new dt,T=null,I=null,R=new dn;R.viewport=new Ae;let U=new dn;U.viewport=new Ae;let H=[R,U],L=new Ro,k=null,G=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(X){let ut=w[X];return ut===void 0&&(ut=new Cs,w[X]=ut),ut.getTargetRaySpace()},this.getControllerGrip=function(X){let ut=w[X];return ut===void 0&&(ut=new Cs,w[X]=ut),ut.getGripSpace()},this.getHand=function(X){let ut=w[X];return ut===void 0&&(ut=new Cs,w[X]=ut),ut.getHandSpace()};function $(X){let ut=v.indexOf(X.inputSource);if(ut===-1)return;let xt=w[ut];xt!==void 0&&(xt.update(X.inputSource,X.frame,c||a),xt.dispatchEvent({type:X.type,data:X.inputSource}))}function q(){s.removeEventListener("select",$),s.removeEventListener("selectstart",$),s.removeEventListener("selectend",$),s.removeEventListener("squeeze",$),s.removeEventListener("squeezestart",$),s.removeEventListener("squeezeend",$),s.removeEventListener("end",q),s.removeEventListener("inputsourceschange",it);for(let X=0;X<w.length;X++){let ut=v[X];ut!==null&&(v[X]=null,w[X].disconnect(ut))}k=null,G=null,p.reset();for(let X in g)delete g[X];if(t.setRenderTarget(b),f=null,d=null,u=null,s=null,y=null,ot.stop(),n.isPresenting=!1,t.setPixelRatio(T),t.setSize(m.width,m.height,!1),I!==null){let X=I.camera;X.fov=I.fov,X.zoom=I.zoom,X.updateProjectionMatrix(),I=null}n.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(X){r=X,n.isPresenting===!0&&$t("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(X){o=X,n.isPresenting===!0&&$t("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return c||a},this.setReferenceSpace=function(X){c=X},this.getBaseLayer=function(){return d!==null?d:f},this.getBinding=function(){return u===null&&_&&(u=new XRWebGLBinding(s,e)),u},this.getFrame=function(){return x},this.getSession=function(){return s},this.setSession=async function(X){if(s=X,s!==null){if(b=t.getRenderTarget(),s.addEventListener("select",$),s.addEventListener("selectstart",$),s.addEventListener("selectend",$),s.addEventListener("squeeze",$),s.addEventListener("squeezestart",$),s.addEventListener("squeezeend",$),s.addEventListener("end",q),s.addEventListener("inputsourceschange",it),S.xrCompatible!==!0&&await e.makeXRCompatible(),T=t.getPixelRatio(),t.getSize(m),_&&"createProjectionLayer"in XRWebGLBinding.prototype){let xt=null,Pt=null,pt=null;S.depth&&(pt=S.stencil?e.DEPTH24_STENCIL8:e.DEPTH_COMPONENT24,xt=S.stencil?Jn:Wn,Pt=S.stencil?ji:Un);let Bt={colorFormat:e.RGBA8,depthFormat:pt,scaleFactor:r};u=this.getBinding(),d=u.createProjectionLayer(Bt),s.updateRenderState({layers:[d]}),t.setPixelRatio(1),t.setSize(d.textureWidth,d.textureHeight,!1),y=new xn(d.textureWidth,d.textureHeight,{format:On,type:fn,depthTexture:new li(d.textureWidth,d.textureHeight,Pt,void 0,void 0,void 0,void 0,void 0,void 0,xt),stencilBuffer:S.stencil,colorSpace:t.outputColorSpace,samples:S.antialias?4:0,resolveDepthBuffer:d.ignoreDepthValues===!1,resolveStencilBuffer:d.ignoreDepthValues===!1,storeMultisampledDepthBuffer:d.ignoreDepthValues===!1,storeMultisampledStencilBuffer:d.ignoreDepthValues===!1})}else{let xt={antialias:S.antialias,alpha:!0,depth:S.depth,stencil:S.stencil,framebufferScaleFactor:r};f=new XRWebGLLayer(s,e,xt),s.updateRenderState({baseLayer:f}),t.setPixelRatio(1),t.setSize(f.framebufferWidth,f.framebufferHeight,!1),y=new xn(f.framebufferWidth,f.framebufferHeight,{format:On,type:fn,colorSpace:t.outputColorSpace,stencilBuffer:S.stencil,resolveDepthBuffer:f.ignoreDepthValues===!1,resolveStencilBuffer:f.ignoreDepthValues===!1,storeMultisampledDepthBuffer:f.ignoreDepthValues===!1,storeMultisampledStencilBuffer:f.ignoreDepthValues===!1})}y.isXRRenderTarget=!0,this.setFoveation(l),c=null,a=await s.requestReferenceSpace(o),ot.setContext(s),ot.start(),n.isPresenting=!0,n.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(s!==null)return s.environmentBlendMode},this.getDepthTexture=function(){return p.getDepthTexture()};function it(X){for(let ut=0;ut<X.removed.length;ut++){let xt=X.removed[ut],Pt=v.indexOf(xt);Pt>=0&&(v[Pt]=null,w[Pt].disconnect(xt))}for(let ut=0;ut<X.added.length;ut++){let xt=X.added[ut],Pt=v.indexOf(xt);if(Pt===-1){for(let Bt=0;Bt<w.length;Bt++)if(Bt>=v.length){v.push(xt),Pt=Bt;break}else if(v[Bt]===null){v[Bt]=xt,Pt=Bt;break}if(Pt===-1)break}let pt=w[Pt];pt&&pt.connect(xt)}}function Z(X,ut){ut===null?X.matrixWorld.copy(X.matrix):X.matrixWorld.multiplyMatrices(ut.matrixWorld,X.matrix),X.matrixWorldInverse.copy(X.matrixWorld).invert()}this.updateCamera=function(X){if(s===null)return;let ut=X.near,xt=X.far;p.texture!==null&&(p.depthNear>0&&(ut=p.depthNear),p.depthFar>0&&(xt=p.depthFar)),L.near=U.near=R.near=ut,L.far=U.far=R.far=xt,(k!==L.near||G!==L.far)&&(s.updateRenderState({depthNear:L.near,depthFar:L.far}),k=L.near,G=L.far),L.layers.mask=X.layers.mask|6,R.layers.mask=L.layers.mask&-5,U.layers.mask=L.layers.mask&-3;let Pt=X.parent,pt=L.cameras;Z(L,Pt);for(let Bt=0;Bt<pt.length;Bt++)Z(pt[Bt],Pt);L.projectionMatrix.copy(R.projectionMatrix),L.projectionMatrixInverse.copy(R.projectionMatrixInverse),I===null&&X.isPerspectiveCamera&&(I={camera:X,fov:X.fov,zoom:X.zoom}),at(X,L,Pt)};function at(X,ut,xt){xt===null?X.matrix.copy(ut.matrixWorld):(X.matrix.copy(xt.matrixWorld),X.matrix.invert(),X.matrix.multiply(ut.matrixWorld)),X.matrix.decompose(X.position,X.quaternion,X.scale),X.updateMatrixWorld(!0),X.projectionMatrix.copy(ut.projectionMatrix),X.projectionMatrixInverse.copy(ut.projectionMatrixInverse),X.isPerspectiveCamera&&(X.fov=io*2*Math.atan(1/X.projectionMatrix.elements[5]),X.zoom=1)}this.getCamera=function(){return L},this.getFoveation=function(){if(!(d===null&&f===null))return l},this.setFoveation=function(X){l=X,d!==null&&(d.fixedFoveation=X),f!==null&&f.fixedFoveation!==void 0&&(f.fixedFoveation=X)},this.hasDepthSensing=function(){return p.texture!==null},this.getDepthSensingMesh=function(){return p.getMesh(L)},this.getCameraTexture=function(X){return g[X]};let gt=null;function D(X,ut){if(h=ut.getViewerPose(c||a),x=ut,h!==null){let xt=h.views;f!==null&&(t.setRenderTargetFramebuffer(y,f.framebuffer),t.setRenderTarget(y));let Pt=!1;xt.length!==L.cameras.length&&(L.cameras.length=0,Pt=!0);for(let Gt=0;Gt<xt.length;Gt++){let jt=xt[Gt],oe=null;if(f!==null)oe=f.getViewport(jt);else{let O=u.getViewSubImage(d,jt);oe=O.viewport,Gt===0&&(t.setRenderTargetTextures(y,O.colorTexture,O.depthStencilTexture),t.setRenderTarget(y))}let rt=H[Gt];rt===void 0&&(rt=new dn,rt.layers.enable(Gt),rt.viewport=new Ae,H[Gt]=rt),rt.matrix.fromArray(jt.transform.matrix),rt.matrix.decompose(rt.position,rt.quaternion,rt.scale),rt.projectionMatrix.fromArray(jt.projectionMatrix),rt.projectionMatrixInverse.copy(rt.projectionMatrix).invert(),rt.viewport.set(oe.x,oe.y,oe.width,oe.height),Gt===0&&(L.matrix.copy(rt.matrix),L.matrix.decompose(L.position,L.quaternion,L.scale)),Pt===!0&&L.cameras.push(rt)}let pt=s.enabledFeatures;if(pt&&pt.includes("depth-sensing")&&s.depthUsage=="gpu-optimized"&&_){u=n.getBinding();let Gt=u.getDepthInformation(xt[0]);Gt&&Gt.isValid&&Gt.texture&&p.init(Gt,s.renderState)}if(pt&&pt.includes("camera-access")&&_){t.state.unbindTexture(),u=n.getBinding();for(let Gt=0;Gt<xt.length;Gt++){let jt=xt[Gt].camera;if(jt){let oe=g[jt];oe||(oe=new Ir,g[jt]=oe);let rt=u.getCameraImage(jt);oe.sourceTexture=rt}}}}for(let xt=0;xt<w.length;xt++){let Pt=v[xt],pt=w[xt];Pt!==null&&pt!==void 0&&pt.update(Pt,ut,c||a)}gt&&gt(X,ut),ut.detectedPlanes&&n.dispatchEvent({type:"planesdetected",data:ut}),x=null}let ot=new Qd;ot.setAnimationLoop(D),this.setAnimationLoop=function(X){gt=X},this.dispose=function(){}}},L_=new pe,cf=new Qt;cf.set(-1,0,0,0,1,0,0,0,1);function D_(i,t){function e(p,g){p.matrixAutoUpdate===!0&&p.updateMatrix(),g.value.copy(p.matrix)}function n(p,g){g.color.getRGB(p.fogColor.value,rh(i)),g.isFog?(p.fogNear.value=g.near,p.fogFar.value=g.far):g.isFogExp2&&(p.fogDensity.value=g.density)}function s(p,g,S,b,y){g.isNodeMaterial?g.uniformsNeedUpdate=!1:g.isMeshBasicMaterial?r(p,g):g.isMeshLambertMaterial?(r(p,g),g.envMap&&(p.envMapIntensity.value=g.envMapIntensity)):g.isMeshToonMaterial?(r(p,g),u(p,g)):g.isMeshPhongMaterial?(r(p,g),h(p,g),g.envMap&&(p.envMapIntensity.value=g.envMapIntensity)):g.isMeshStandardMaterial?(r(p,g),d(p,g),g.isMeshPhysicalMaterial&&f(p,g,y)):g.isMeshMatcapMaterial?(r(p,g),x(p,g)):g.isMeshDepthMaterial?r(p,g):g.isMeshDistanceMaterial?(r(p,g),_(p,g)):g.isMeshNormalMaterial?r(p,g):g.isLineBasicMaterial?(a(p,g),g.isLineDashedMaterial&&o(p,g)):g.isPointsMaterial?l(p,g,S,b):g.isSpriteMaterial?c(p,g):g.isShadowMaterial?(p.color.value.copy(g.color),p.opacity.value=g.opacity):g.isShaderMaterial&&(g.uniformsNeedUpdate=!1)}function r(p,g){p.opacity.value=g.opacity,g.color&&p.diffuse.value.copy(g.color),g.emissive&&p.emissive.value.copy(g.emissive).multiplyScalar(g.emissiveIntensity),g.map&&(p.map.value=g.map,e(g.map,p.mapTransform)),g.alphaMap&&(p.alphaMap.value=g.alphaMap,e(g.alphaMap,p.alphaMapTransform)),g.bumpMap&&(p.bumpMap.value=g.bumpMap,e(g.bumpMap,p.bumpMapTransform),p.bumpScale.value=g.bumpScale,g.side===un&&(p.bumpScale.value*=-1)),g.normalMap&&(p.normalMap.value=g.normalMap,e(g.normalMap,p.normalMapTransform),p.normalScale.value.copy(g.normalScale),g.side===un&&p.normalScale.value.negate()),g.displacementMap&&(p.displacementMap.value=g.displacementMap,e(g.displacementMap,p.displacementMapTransform),p.displacementScale.value=g.displacementScale,p.displacementBias.value=g.displacementBias),g.emissiveMap&&(p.emissiveMap.value=g.emissiveMap,e(g.emissiveMap,p.emissiveMapTransform)),g.specularMap&&(p.specularMap.value=g.specularMap,e(g.specularMap,p.specularMapTransform)),g.alphaTest>0&&(p.alphaTest.value=g.alphaTest);let S=t.get(g),b=S.envMap,y=S.envMapRotation;b&&(p.envMap.value=b,p.envMapRotation.value.setFromMatrix4(L_.makeRotationFromEuler(y)).transpose(),b.isCubeTexture&&b.isRenderTargetTexture===!1&&p.envMapRotation.value.premultiply(cf),p.reflectivity.value=g.reflectivity,p.ior.value=g.ior,p.refractionRatio.value=g.refractionRatio),g.lightMap&&(p.lightMap.value=g.lightMap,p.lightMapIntensity.value=g.lightMapIntensity,e(g.lightMap,p.lightMapTransform)),g.aoMap&&(p.aoMap.value=g.aoMap,p.aoMapIntensity.value=g.aoMapIntensity,e(g.aoMap,p.aoMapTransform))}function a(p,g){p.diffuse.value.copy(g.color),p.opacity.value=g.opacity,g.map&&(p.map.value=g.map,e(g.map,p.mapTransform))}function o(p,g){p.dashSize.value=g.dashSize,p.totalSize.value=g.dashSize+g.gapSize,p.scale.value=g.scale}function l(p,g,S,b){p.diffuse.value.copy(g.color),p.opacity.value=g.opacity,p.size.value=g.size*S,p.scale.value=b*.5,g.map&&(p.map.value=g.map,e(g.map,p.uvTransform)),g.alphaMap&&(p.alphaMap.value=g.alphaMap,e(g.alphaMap,p.alphaMapTransform)),g.alphaTest>0&&(p.alphaTest.value=g.alphaTest)}function c(p,g){p.diffuse.value.copy(g.color),p.opacity.value=g.opacity,p.rotation.value=g.rotation,g.map&&(p.map.value=g.map,e(g.map,p.mapTransform)),g.alphaMap&&(p.alphaMap.value=g.alphaMap,e(g.alphaMap,p.alphaMapTransform)),g.alphaTest>0&&(p.alphaTest.value=g.alphaTest)}function h(p,g){p.specular.value.copy(g.specular),p.shininess.value=Math.max(g.shininess,1e-4)}function u(p,g){g.gradientMap&&(p.gradientMap.value=g.gradientMap)}function d(p,g){p.metalness.value=g.metalness,g.metalnessMap&&(p.metalnessMap.value=g.metalnessMap,e(g.metalnessMap,p.metalnessMapTransform)),p.roughness.value=g.roughness,g.roughnessMap&&(p.roughnessMap.value=g.roughnessMap,e(g.roughnessMap,p.roughnessMapTransform)),g.envMap&&(p.envMapIntensity.value=g.envMapIntensity)}function f(p,g,S){p.ior.value=g.ior,g.diffuseRoughness>0&&(p.diffuseRoughness.value=g.diffuseRoughness,g.diffuseRoughnessMap&&(p.diffuseRoughnessMap.value=g.diffuseRoughnessMap,e(g.diffuseRoughnessMap,p.diffuseRoughnessMapTransform))),g.sheen>0&&(p.sheenColor.value.copy(g.sheenColor).multiplyScalar(g.sheen),p.sheenRoughness.value=g.sheenRoughness,g.sheenColorMap&&(p.sheenColorMap.value=g.sheenColorMap,e(g.sheenColorMap,p.sheenColorMapTransform)),g.sheenRoughnessMap&&(p.sheenRoughnessMap.value=g.sheenRoughnessMap,e(g.sheenRoughnessMap,p.sheenRoughnessMapTransform))),g.clearcoat>0&&(p.clearcoat.value=g.clearcoat,p.clearcoatRoughness.value=g.clearcoatRoughness,g.clearcoatMap&&(p.clearcoatMap.value=g.clearcoatMap,e(g.clearcoatMap,p.clearcoatMapTransform)),g.clearcoatRoughnessMap&&(p.clearcoatRoughnessMap.value=g.clearcoatRoughnessMap,e(g.clearcoatRoughnessMap,p.clearcoatRoughnessMapTransform)),g.clearcoatNormalMap&&(p.clearcoatNormalMap.value=g.clearcoatNormalMap,e(g.clearcoatNormalMap,p.clearcoatNormalMapTransform),p.clearcoatNormalScale.value.copy(g.clearcoatNormalScale),g.side===un&&p.clearcoatNormalScale.value.negate())),g.dispersion>0&&(p.dispersion.value=g.dispersion),g.retroreflectivity>0&&(p.retroreflectivity.value=g.retroreflectivity),g.iridescence>0&&(p.iridescence.value=g.iridescence,p.iridescenceIOR.value=g.iridescenceIOR,p.iridescenceThicknessMinimum.value=g.iridescenceThicknessMinimum,p.iridescenceThicknessMaximum.value=g.iridescenceThicknessMaximum,g.iridescenceMap&&(p.iridescenceMap.value=g.iridescenceMap,e(g.iridescenceMap,p.iridescenceMapTransform)),g.iridescenceThicknessMap&&(p.iridescenceThicknessMap.value=g.iridescenceThicknessMap,e(g.iridescenceThicknessMap,p.iridescenceThicknessMapTransform))),g.transmission>0&&(p.transmission.value=g.transmission,p.transmissionSamplerMap.value=S.texture,p.transmissionSamplerSize.value.set(S.width,S.height),g.transmissionMap&&(p.transmissionMap.value=g.transmissionMap,e(g.transmissionMap,p.transmissionMapTransform)),p.thickness.value=g.thickness,g.thicknessMap&&(p.thicknessMap.value=g.thicknessMap,e(g.thicknessMap,p.thicknessMapTransform)),p.attenuationDistance.value=g.attenuationDistance,p.attenuationColor.value.copy(g.attenuationColor)),g.anisotropy>0&&(p.anisotropyVector.value.set(g.anisotropy*Math.cos(g.anisotropyRotation),g.anisotropy*Math.sin(g.anisotropyRotation)),g.anisotropyMap&&(p.anisotropyMap.value=g.anisotropyMap,e(g.anisotropyMap,p.anisotropyMapTransform))),p.specularIntensity.value=g.specularIntensity,p.specularColor.value.copy(g.specularColor),g.specularColorMap&&(p.specularColorMap.value=g.specularColorMap,e(g.specularColorMap,p.specularColorMapTransform)),g.specularIntensityMap&&(p.specularIntensityMap.value=g.specularIntensityMap,e(g.specularIntensityMap,p.specularIntensityMapTransform))}function x(p,g){g.matcap&&(p.matcap.value=g.matcap)}function _(p,g){let S=t.get(g).light;p.referencePosition.value.setFromMatrixPosition(S.matrixWorld),p.nearDistance.value=S.shadow.camera.near,p.farDistance.value=S.shadow.camera.far}return{refreshFogUniforms:n,refreshMaterialUniforms:s}}function N_(i,t,e,n){let s={},r={};function a(S,b){let y=b.program;n.uniformBlockBinding(S,y,s[S.id])}function o(S,b){let y=s[S.id];y===void 0&&(x(S),y=l(S),s[S.id]=y,S.addEventListener("dispose",p));let w=b.program;n.updateUBOMapping(S,w);let v=t.render.frame;r[S.id]!==v&&(c(S),r[S.id]=v)}function l(S){let b=i.createBuffer(),y=S.__size,w=S.usage;return i.bindBuffer(i.UNIFORM_BUFFER,b),i.bufferData(i.UNIFORM_BUFFER,y,w),i.bindBuffer(i.UNIFORM_BUFFER,null),b}function c(S){let b=s[S.id],y=S.uniforms,w=S.__cache;i.bindBuffer(i.UNIFORM_BUFFER,b);for(let v=0,m=y.length;v<m;v++){let T=y[v];if(Array.isArray(T))for(let I=0,R=T.length;I<R;I++)h(T[I],v,I,w);else h(T,v,0,w)}i.bindBuffer(i.UNIFORM_BUFFER,null)}function h(S,b,y,w){if(d(S,b,y,w)===!0){let v=S.__offset,m=S.value;if(Array.isArray(m)){let T=0;for(let I=0;I<m.length;I++){let R=m[I],U=_(R,!0);u(R,S.__data,T),T+=U.storage/Float32Array.BYTES_PER_ELEMENT}}else u(m,S.__data,0);i.bufferSubData(i.UNIFORM_BUFFER,v,S.__data)}}function u(S,b,y){typeof S=="number"||typeof S=="boolean"?b[y]=S:S.isMatrix3?(b[y]=S.elements[0],b[y+1]=S.elements[1],b[y+2]=S.elements[2],b[y+3]=0,b[y+4]=S.elements[3],b[y+5]=S.elements[4],b[y+6]=S.elements[5],b[y+7]=0,b[y+8]=S.elements[6],b[y+9]=S.elements[7],b[y+10]=S.elements[8],b[y+11]=0):ArrayBuffer.isView(S)?b.set(S.subarray(0,b.length-y),y):S.toArray(b,y)}function d(S,b,y,w){let v=S.value,m=b+"_"+y;if(Array.isArray(v)){w[m]===void 0&&(w[m]=[]);let T=w[m],I=!1;for(let R=0;R<v.length;R++)f(v[R],T,R)===!0&&(I=!0);return I}return f(v,w,m)}function f(S,b,y){if(b[y]===void 0)return typeof S=="number"||typeof S=="boolean"?b[y]=S:ArrayBuffer.isView(S)?b[y]=S.slice():b[y]=S.clone(),!0;{let w=b[y];if(typeof S=="number"||typeof S=="boolean"){if(w!==S)return b[y]=S,!0}else{if(ArrayBuffer.isView(S))return!0;if(w.equals(S)===!1)return w.copy(S),!0}}return!1}function x(S){let b=S.uniforms,y=0,w=16;for(let m=0,T=b.length;m<T;m++){let I=Array.isArray(b[m])?b[m]:[b[m]];for(let R=0,U=I.length;R<U;R++){let H=I[R],L=Array.isArray(H.value)?H.value:[H.value],k=Array.isArray(b[m])||Array.isArray(H.value),G=y;for(let q=0,it=L.length;q<it;q++){let Z=L[q],at=_(Z,k),gt=y%w,D=gt%at.boundary,ot=gt+D;y+=D,ot!==0&&w-ot<at.storage&&(y+=w-ot),q===0&&(G=y),y+=at.storage}let $=H.type==="int"?Int32Array:H.type==="uint"?Uint32Array:Float32Array;H.__data=new $((y-G)/Float32Array.BYTES_PER_ELEMENT),H.__offset=G}}let v=y%w;return v>0&&(y+=w-v),S.__size=y,S.__cache={},this}function _(S,b){let y={boundary:0,storage:0};return typeof S=="number"||typeof S=="boolean"?(y.boundary=4,y.storage=4):S.isVector2?(y.boundary=8,y.storage=8):S.isVector3||S.isColor?(y.boundary=16,y.storage=12):S.isVector4?(y.boundary=16,y.storage=16):S.isMatrix3?(y.boundary=16,y.storage=48):S.isMatrix4?(y.boundary=16,y.storage=64):S.isTexture?$t("WebGLRenderer: Texture samplers can not be part of an uniforms group."):ArrayBuffer.isView(S)?(y.boundary=16,y.storage=S.byteLength):$t("WebGLRenderer: Unsupported uniform value type.",S),b===!0&&(y.boundary=16,y.storage=Math.ceil(y.storage/16)*16),y}function p(S){let b=S.target;b.removeEventListener("dispose",p),i.deleteBuffer(s[b.id]),delete s[b.id],delete r[b.id]}function g(){for(let S in s)i.deleteBuffer(s[S]);s={},r={}}return{bind:a,update:o,dispose:g}}var U_=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]),Kn=null;function F_(){return Kn===null&&(Kn=new wr(U_,16,16,Pi,Fn),Kn.name="DFG_LUT",Kn.minFilter=cn,Kn.magFilter=cn,Kn.wrapS=Vn,Kn.wrapT=Vn,Kn.generateMipmaps=!1,Kn.needsUpdate=!0),Kn}var bl=class{constructor(t={}){let{canvas:e=gd(),context:n=null,depth:s=!0,stencil:r=!1,alpha:a=!1,antialias:o=!1,premultipliedAlpha:l=!0,preserveDrawingBuffer:c=!1,powerPreference:h="default",failIfMajorPerformanceCaveat:u=!1,reversedDepthBuffer:d=!1,outputBufferType:f=fn}=t;this.isWebGLRenderer=!0;let x;if(n!==null){if(typeof WebGLRenderingContext<"u"&&n instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");x=n.getContextAttributes().alpha}else x=a;let _=f,p=new Set([Bo,Oo,Fo]),g=new Set([fn,Un,Gs,ji,Do,No]),S=new Uint32Array(4),b=new Int32Array(4),y={textures:[],min:[],max:[],resolution:[],intensity:[]},w=null,v=null,m=[],T=[],I=null;this.domElement=e,this.debug={checkShaderErrors:!0,diagnostics:{keywords:!1},onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Zn,this.toneMappingExposure=1,this.transmissionResolutionScale=1;let R=this,U=!1,H=null,L=null,k=null,G=null;this._outputColorSpace=Ie;let $=0,q=0,it=null,Z=-1,at=null,gt=new Ae,D=new Ae,ot=null,X=new qt(0),ut=0,xt=e.width,Pt=e.height,pt=1,Bt=null,de=null,Gt=new Ae(0,0,xt,Pt),jt=new Ae(0,0,xt,Pt),oe=!1,rt=new bi,O=new lo,z=!1,nt=!1,Q=new pe,At=new B,Tt=new Ae,Ut={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0},zt=!1;function Jt(){return it===null?pt:1}let N=n;function ve(E,F){return e.getContext(E,F)}let ee,Me,_t,Fe,Xt,Kt,A,M,V,lt,st,yt,St,tt,et,vt,Dt,C,K,ct,mt,wt,Rt;try{let E={alpha:!0,depth:s,stencil:r,antialias:o,premultipliedAlpha:l,preserveDrawingBuffer:c,powerPreference:h,failIfMajorPerformanceCaveat:u};if("setAttribute"in e&&e.setAttribute("data-engine",`three.js r${"188"}`),e.addEventListener("webglcontextlost",ne,!1),e.addEventListener("webglcontextrestored",Ht,!1),e.addEventListener("webglcontextcreationerror",Ct,!1),N===null){let F="webgl2";if(N=ve(F,E),N===null)throw ve(F)?new Error("THREE.WebGLRenderer: Error creating WebGL context with your selected attributes."):new Error("THREE.WebGLRenderer: Error creating WebGL context.")}Yt()}catch(E){throw e.removeEventListener("webglcontextlost",ne,!1),e.removeEventListener("webglcontextrestored",Ht,!1),e.removeEventListener("webglcontextcreationerror",Ct,!1),Wt("WebGLRenderer: "+E.message),E}function Yt(){ee=new Yg(N),ee.init(),mt=new C_(N,ee),Me=new Fg(N,ee,t,mt),_t=new A_(N,ee),Me.reversedDepthBuffer&&d&&_t.buffers.depth.setReversed(!0),L=N.createFramebuffer(),k=N.createFramebuffer(),G=N.createFramebuffer(),Fe=new Jg(N),Xt=new f_,Kt=new R_(N,ee,_t,Xt,Me,mt,Fe),A=new qg(R),M=new Zp(N),wt=new Ng(N,M),V=new $g(N,M,Fe,wt),lt=new Qg(N,V,M,wt,Fe),C=new Kg(N,Me,Kt),et=new Og(Xt),st=new d_(R,A,ee,Me,wt,et),yt=new D_(R,Xt),St=new m_,tt=new M_(ee),Dt=new Dg(R,A,_t,lt,x,l),vt=new w_(R,lt,Me),Rt=new N_(N,Fe,Me,_t),K=new Ug(N,ee,Fe),ct=new Zg(N,ee,Fe),Fe.programs=st.programs,R.capabilities=Me,R.extensions=ee,R.properties=Xt,R.renderLists=St,R.shadowMap=vt,R.state=_t,R.info=Fe}_!==fn&&(I=new tx(_,e.width,e.height,o,s,r));let ht=new Eh(R,N);this.xr=ht,this.getContext=function(){return N},this.getContextAttributes=function(){return N.getContextAttributes()},this.forceContextLoss=function(){let E=ee.get("WEBGL_lose_context");E&&E.loseContext()},this.forceContextRestore=function(){let E=ee.get("WEBGL_lose_context");E&&E.restoreContext()},this.getPixelRatio=function(){return pt},this.setPixelRatio=function(E){E===void 0||E===pt||(pt=E,this.setSize(xt,Pt,!1))},this.getSize=function(E){return E.set(xt,Pt)},this.setSize=function(E,F,J=!0){if(ht.isPresenting){$t("WebGLRenderer: Can't change size while VR device is presenting.");return}xt=E,Pt=F,e.width=Math.floor(E*pt),e.height=Math.floor(F*pt),J===!0&&(e.style.width=E+"px",e.style.height=F+"px"),I!==null&&I.setSize(e.width,e.height),this.setViewport(0,0,E,F)},this.getDrawingBufferSize=function(E){return E.set(xt*pt,Pt*pt).floor()},this.setDrawingBufferSize=function(E,F,J){xt=E,Pt=F,pt=J,e.width=Math.floor(E*J),e.height=Math.floor(F*J),I!==null&&I.setSize(e.width,e.height),this.setViewport(0,0,E,F)},this.setEffects=function(E){if(_===fn){Wt("WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(E){for(let F=0;F<E.length;F++)if(E[F].isOutputPass===!0){$t("WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}I.setEffects(E||[])},this.getCurrentViewport=function(E){return E.copy(gt)},this.getViewport=function(E){return E.copy(Gt)},this.setViewport=function(E,F,J,W){E.isVector4?Gt.set(E.x,E.y,E.z,E.w):Gt.set(E,F,J,W),_t.viewport(gt.copy(Gt).multiplyScalar(Jt()).round())},this.getScissor=function(E){return E.copy(jt)},this.setScissor=function(E,F,J,W){E.isVector4?jt.set(E.x,E.y,E.z,E.w):jt.set(E,F,J,W),_t.scissor(D.copy(jt).multiplyScalar(Jt()).round())},this.getScissorTest=function(){return oe},this.setScissorTest=function(E){_t.setScissorTest(oe=E)},this.setOpaqueSort=function(E){Bt=E},this.setTransparentSort=function(E){de=E},this.getClearColor=function(E){return E.copy(Dt.getClearColor())},this.setClearColor=function(){Dt.setClearColor(...arguments)},this.getClearAlpha=function(){return Dt.getClearAlpha()},this.setClearAlpha=function(){Dt.setClearAlpha(...arguments)},this.clear=function(E=!0,F=!0,J=!0){let W=0;if(E){let Y=!1;if(it!==null){let bt=it.texture.format;Y=p.has(bt)}if(Y){let bt=it.texture.type,Ft=g.has(bt),Et=Dt.getClearColor(),Lt=Dt.getClearAlpha(),Vt=Et.r,Zt=Et.g,le=Et.b;Ft?(S[0]=Vt,S[1]=Zt,S[2]=le,S[3]=Lt,N.clearBufferuiv(N.COLOR,0,S)):(b[0]=Vt,b[1]=Zt,b[2]=le,b[3]=Lt,N.clearBufferiv(N.COLOR,0,b))}else W|=N.COLOR_BUFFER_BIT}F&&(W|=N.DEPTH_BUFFER_BIT,this.state.buffers.depth.setMask(!0)),J&&(W|=N.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),W!==0&&N.clear(W)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.setNodesHandler=function(E){E.setRenderer(this),H=E},this.dispose=function(){e.removeEventListener("webglcontextlost",ne,!1),e.removeEventListener("webglcontextrestored",Ht,!1),e.removeEventListener("webglcontextcreationerror",Ct,!1),I!==null&&I.dispose(),Dt.dispose(),St.dispose(),tt.dispose(),Kt.dispose(),Xt.dispose(),A.dispose(),lt.dispose(),V.dispose(),wt.dispose(),Rt.dispose(),st.dispose(),ht.dispose(),ht.removeEventListener("sessionstart",Wh),ht.removeEventListener("sessionend",Xh),Oi.stop()};function ne(E){E.preventDefault(),xr("WebGLRenderer: Context Lost."),U=!0}function Ht(){xr("WebGLRenderer: Context Restored."),U=!1;let E=Fe.autoReset,F=vt.enabled,J=vt.autoUpdate,W=vt.needsUpdate,Y=vt.type;Yt(),Fe.autoReset=E,vt.enabled=F,vt.autoUpdate=J,vt.needsUpdate=W,vt.type=Y}function Ct(E){Wt("WebGLRenderer: A WebGL context could not be created. Reason: ",E.statusMessage)}function ie(E){let F=E.target;F.removeEventListener("dispose",ie),ze(F)}function ze(E){Rn(E),Xt.remove(E)}function Rn(E){let F=Xt.get(E).programs;F!==void 0&&(F.forEach(function(J){st.releaseProgram(J)}),(E.isShaderMaterial||E.isNodeMaterial)&&st.releaseShaderCache(E))}this.renderBufferDirect=function(E,F,J,W,Y,bt){F===null&&(F=Ut);let Ft=Y.isMesh&&Y.matrixWorld.determinantAffine()<0,Et=Uf(E,F,J,W,Y);_t.setMaterial(W,Ft);let Lt=J.index,Vt=1;if(W.wireframe===!0){if(Lt=V.getWireframeAttribute(J),Lt===void 0)return;Vt=2}let Zt=J.drawRange,le=J.attributes.position,kt=Zt.start*Vt,ae=(Zt.start+Zt.count)*Vt;bt!==null&&(kt=Math.max(kt,bt.start*Vt),ae=Math.min(ae,(bt.start+bt.count)*Vt)),Lt!==null?(kt=Math.max(kt,0),ae=Math.min(ae,Lt.count)):le!=null&&(kt=Math.max(kt,0),ae=Math.min(ae,le.count));let Oe=ae-kt;if(Oe<0||Oe===1/0)return;wt.setup(Y,W,Et,J,Lt);let Te,Se=K;if(Lt!==null&&(Te=M.get(Lt),Se=ct,Se.setIndex(Te)),Y.isMesh)W.wireframe===!0?(_t.setLineWidth(W.wireframeLinewidth*Jt()),Se.setMode(N.LINES)):Se.setMode(N.TRIANGLES);else if(Y.isLine){let Ke=W.linewidth;Ke===void 0&&(Ke=1),_t.setLineWidth(Ke*Jt()),Y.isLineSegments?Se.setMode(N.LINES):Y.isLineLoop?Se.setMode(N.LINE_LOOP):Se.setMode(N.LINE_STRIP)}else Y.isPoints?Se.setMode(N.POINTS):Y.isSprite&&Se.setMode(N.TRIANGLES);if(Y.isBatchedMesh)if(ee.get("WEBGL_multi_draw"))Se.renderMultiDraw(Y._multiDrawStarts,Y._multiDrawCounts,Y._multiDrawCount);else{let Ke=Y._multiDrawStarts,Ot=Y._multiDrawCounts,on=Y._multiDrawCount,_e=Lt?M.get(Lt).bytesPerElement:1,Bi=Xt.get(W).currentProgram.getUniforms();for(let Qe=0;Qe<on;Qe++)Bi.setValue(N,"_gl_DrawID",Qe),Se.render(Ke[Qe]/_e,Ot[Qe])}else if(Y.isInstancedMesh)Se.renderInstances(kt,Oe,Y.count);else if(J.isInstancedBufferGeometry){let Ke=J._maxInstanceCount!==void 0?J._maxInstanceCount:1/0,Ot=Math.min(J.instanceCount,Ke);Se.renderInstances(kt,Oe,Ot)}else Se.render(kt,Oe)};function Vh(E,F,J,W){H!==null&&E.isNodeMaterial&&H.setObject(W,E),z===!0&&et.setState(E,J,!1),E.transparent===!0&&E.side===Ne&&E.forceSinglePass===!1?(E.side=un,E.needsUpdate=!0,tr(E,F,W),E.side=Ci,E.needsUpdate=!0,tr(E,F,W),E.side=Ne):tr(E,F,W)}this.compile=function(E,F,J=null){J===null&&(J=E),H!==null&&H.renderStart(E,F,J),v=tt.get(J),v.init(F),T.push(v),J.traverseVisible(function(Y){Y.isLight&&Y.layers.test(F.layers)&&(v.pushLight(Y),Y.castShadow&&v.pushShadow(Y))}),E!==J&&E.traverseVisible(function(Y){Y.isLight&&Y.layers.test(F.layers)&&(v.pushLight(Y),Y.castShadow&&v.pushShadow(Y))}),v.setupLights(),H!==null&&H.updateLights(v.state.lightsArray),nt=this.localClippingEnabled,z=et.init(this.clippingPlanes,nt),z===!0&&et.setGlobalState(this.clippingPlanes,F),H!==null&&vt.render(v.state.shadowsArray,J,F);let W=new Set;return E.traverse(function(Y){if(!(Y.isMesh||Y.isPoints||Y.isLine||Y.isSprite))return;let bt=Y.material;if(bt)if(Array.isArray(bt))for(let Ft=0;Ft<bt.length;Ft++){let Et=bt[Ft];Vh(Et,J,F,Y),W.add(Et)}else Vh(bt,J,F,Y),W.add(bt)}),v=T.pop(),H!==null&&H.renderEnd(),W},this.compileAsync=function(E,F,J=null){let W=this.compile(E,F,J);return new Promise(Y=>{function bt(){if(W.forEach(function(Ft){let Lt=Xt.get(Ft).currentProgram;(Lt===void 0||Lt.isReady())&&W.delete(Ft)}),W.size===0){Y(E);return}setTimeout(bt,10)}ee.get("KHR_parallel_shader_compile")!==null?bt():setTimeout(bt,10)})};let Vl=null;function Df(E){Vl&&Vl(E)}function Wh(){Oi.stop()}function Xh(){Oi.start()}let Oi=new Qd;Oi.setAnimationLoop(Df),typeof self<"u"&&Oi.setContext(self),this.setAnimationLoop=function(E){Vl=E,ht.setAnimationLoop(E),E===null?Oi.stop():Oi.start()},ht.addEventListener("sessionstart",Wh),ht.addEventListener("sessionend",Xh),this.render=function(E,F){if(F!==void 0&&F.isCamera!==!0){Wt("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(U===!0)return;H!==null&&H.renderStart(E,F);let J=ht.enabled===!0&&ht.isPresenting===!0,W=I!==null&&(it===null||J)&&I.begin(R,it);if(E.matrixWorldAutoUpdate===!0&&E.updateMatrixWorld(),F.parent===null&&F.matrixWorldAutoUpdate===!0&&F.updateMatrixWorld(),ht.enabled===!0&&ht.isPresenting===!0&&(I===null||I.isCompositing()===!1)&&(ht.cameraAutoUpdate===!0&&ht.updateCamera(F),F=ht.getCamera()),E.isScene===!0&&E.onBeforeRender(R,E,F,it),v=tt.get(E,T.length),v.init(F),v.state.textureUnits=Kt.getTextureUnits(),T.push(v),Q.multiplyMatrices(F.projectionMatrix,F.matrixWorldInverse),F.isArrayCamera?O.setFromArrayCamera(F):rt.setFromProjectionMatrix(Q,En,F.reversedDepth),nt=this.localClippingEnabled,z=et.init(this.clippingPlanes,nt),w=St.get(E,m.length),w.init(),m.push(w),this.info.render.frame++,ht.enabled===!0&&ht.isPresenting===!0){let Ft=R.xr.getDepthSensingMesh();Ft!==null&&Wl(Ft,F,-1/0,R.sortObjects)}Wl(E,F,0,R.sortObjects),w.finish(),H!==null&&H.updateLights(v.state.lightsArray),R.sortObjects===!0&&w.sort(Bt,de),zt=ht.enabled===!1||ht.isPresenting===!1||ht.hasDepthSensing()===!1,zt&&Dt.addToRenderList(w,E),this.info.autoReset===!0&&this.info.reset(),z===!0&&et.beginShadows();let Y=v.state.shadowsArray;if(vt.render(Y,E,F),z===!0&&et.endShadows(),(W&&I.hasRenderPass())===!1){let Ft=w.opaque,Et=w.transmissive;if(v.setupLights(),F.isArrayCamera){let Lt=F.cameras;if(Et.length>0)for(let Vt=0,Zt=Lt.length;Vt<Zt;Vt++){let le=Lt[Vt];Yh(Ft,Et,E,le)}zt&&Dt.render(E);for(let Vt=0,Zt=Lt.length;Vt<Zt;Vt++){let le=Lt[Vt];qh(w,E,le,le.viewport)}}else Et.length>0&&Yh(Ft,Et,E,F),zt&&Dt.render(E),qh(w,E,F)}it!==null&&q===0&&(Kt.updateMultisampleRenderTarget(it),Kt.updateRenderTargetMipmap(it)),W&&I.end(R),E.isScene===!0&&E.onAfterRender(R,E,F),wt.resetDefaultState(),Z=-1,at=null,T.pop(),T.length>0?(v=T[T.length-1],Kt.setTextureUnits(v.state.textureUnits),z===!0&&et.setGlobalState(R.clippingPlanes,v.state.camera)):v=null,m.pop(),m.length>0?w=m[m.length-1]:w=null,H!==null&&H.renderEnd()};function Wl(E,F,J,W){if(E.visible===!1)return;if(E.layers.test(F.layers)){if(E.isGroup)J=E.renderOrder;else if(E.isLOD)E.autoUpdate===!0&&E.update(F);else if(E.isLight)v.pushLight(E),E.castShadow&&v.pushShadow(E);else if(E.isSprite){let Ft=F.isArrayCamera?O:rt;if(!E.frustumCulled||E.intersectsFrustum(Ft)){W&&Tt.setFromMatrixPosition(E.matrixWorld).applyMatrix4(Q);let Et=lt.update(E),Lt=E.material;Lt.visible&&w.push(E,Et,Lt,J,Tt.z,null,F)}}else if(E.isMesh||E.isLine||E.isPoints){let Ft=F.isArrayCamera?O:rt;if(!E.frustumCulled||E.intersectsFrustum(Ft)){let Et=lt.update(E),Lt=E.material;if(W&&(E.boundingSphere!==void 0?(E.boundingSphere===null&&E.computeBoundingSphere(),Tt.copy(E.boundingSphere.center)):(Et.boundingSphere===null&&Et.computeBoundingSphere(),Tt.copy(Et.boundingSphere.center)),Tt.applyMatrix4(E.matrixWorld).applyMatrix4(Q)),Array.isArray(Lt)){let Vt=Et.groups;for(let Zt=0,le=Vt.length;Zt<le;Zt++){let kt=Vt[Zt],ae=Lt[kt.materialIndex];ae&&ae.visible&&w.push(E,Et,ae,J,Tt.z,kt,F)}}else Lt.visible&&w.push(E,Et,Lt,J,Tt.z,null,F)}}}let bt=E.children;for(let Ft=0,Et=bt.length;Ft<Et;Ft++)Wl(bt[Ft],F,J,W)}function qh(E,F,J,W){let{opaque:Y,transmissive:bt,transparent:Ft}=E;v.setupLightsView(J),z===!0&&et.setGlobalState(R.clippingPlanes,J),W&&_t.viewport(gt.copy(W)),Y.length>0&&fa(Y,F,J),bt.length>0&&fa(bt,F,J),Ft.length>0&&fa(Ft,F,J),_t.buffers.depth.setTest(!0),_t.buffers.depth.setMask(!0),_t.buffers.color.setMask(!0),_t.setPolygonOffset(!1)}function Yh(E,F,J,W){if((J.isScene===!0?J.overrideMaterial:null)!==null)return;if(v.state.transmissionRenderTarget[W.id]===void 0){let kt=ee.has("EXT_color_buffer_half_float")||ee.has("EXT_color_buffer_float");v.state.transmissionRenderTarget[W.id]=new xn(1,1,{generateMipmaps:!0,type:kt?Fn:fn,minFilter:Qi,samples:Math.max(4,Me.samples),stencilBuffer:r,resolveDepthBuffer:!1,resolveStencilBuffer:!1,storeMultisampledDepthBuffer:!1,storeMultisampledStencilBuffer:!1,colorSpace:ce.workingColorSpace})}let bt=v.state.transmissionRenderTarget[W.id],Ft=W.viewport||gt;bt.setSize(Ft.z*R.transmissionResolutionScale,Ft.w*R.transmissionResolutionScale);let Et=R.getRenderTarget(),Lt=R.getActiveCubeFace(),Vt=R.getActiveMipmapLevel();R.setRenderTarget(bt),R.getClearColor(X),ut=R.getClearAlpha(),ut<1&&R.setClearColor(16777215,.5),R.clear(),zt&&Dt.render(J);let Zt=R.toneMapping;R.toneMapping=Zn;let le=W.viewport;if(W.viewport!==void 0&&(W.viewport=void 0),v.setupLightsView(W),z===!0&&et.setGlobalState(R.clippingPlanes,W),fa(E,J,W),Kt.updateMultisampleRenderTarget(bt),Kt.updateRenderTargetMipmap(bt),ee.has("WEBGL_multisampled_render_to_texture")===!1){let kt=!1;for(let ae=0,Oe=F.length;ae<Oe;ae++){let Te=F[ae],{object:Se,geometry:Ke,material:Ot,group:on}=Te;if(Ot.side===Ne&&Se.layers.test(W.layers)){let _e=Ot.side;Ot.side=un,Ot.needsUpdate=!0,$h(Se,J,W,Ke,Ot,on),Ot.side=_e,Ot.needsUpdate=!0,kt=!0}}kt===!0&&(Kt.updateMultisampleRenderTarget(bt),Kt.updateRenderTargetMipmap(bt))}R.setRenderTarget(Et,Lt,Vt),R.setClearColor(X,ut),le!==void 0&&(W.viewport=le),R.toneMapping=Zt}function fa(E,F,J){let W=F.isScene===!0?F.overrideMaterial:null;for(let Y=0,bt=E.length;Y<bt;Y++){let Ft=E[Y],{object:Et,geometry:Lt,group:Vt}=Ft,Zt=Ft.material;Zt.allowOverride===!0&&W!==null&&(Zt=W),Et.layers.test(J.layers)&&$h(Et,F,J,Lt,Zt,Vt)}}function $h(E,F,J,W,Y,bt){H!==null&&Y.isNodeMaterial&&H.setObject(E,Y),E.onBeforeRender(R,F,J,W,Y,bt),E.modelViewMatrix.multiplyMatrices(J.matrixWorldInverse,E.matrixWorld),E.normalMatrix.getNormalMatrix(E.modelViewMatrix),Y.onBeforeRender(R,F,J,W,E,bt),Y.transparent===!0&&Y.side===Ne&&Y.forceSinglePass===!1?(Y.side=un,Y.needsUpdate=!0,R.renderBufferDirect(J,F,W,Y,E,bt),Y.side=Ci,Y.needsUpdate=!0,R.renderBufferDirect(J,F,W,Y,E,bt),Y.side=Ne):R.renderBufferDirect(J,F,W,Y,E,bt),E.onAfterRender(R,F,J,W,Y,bt)}function Zh(E){let F=0;for(let J of E)J.texture!==null&&F++;return F}function tr(E,F,J){F.isScene!==!0&&(F=Ut);let W=Xt.get(E),Y=v.state.lights,bt=v.state.shadowsArray,Ft=Y.state.version,Et=st.getParameters(E,Y.state,bt,F,J,v.state.lightProbeGridArray),Lt=st.getProgramCacheKey(Et),Vt=W.programs;W.environment=E.isMeshStandardMaterial||E.isMeshLambertMaterial||E.isMeshPhongMaterial?F.environment:null,W.fog=F.fog;let Zt=E.isMeshStandardMaterial||E.isMeshLambertMaterial&&!E.envMap||E.isMeshPhongMaterial&&!E.envMap;W.envMap=A.get(E.envMap||W.environment,Zt),W.envMapRotation=W.environment!==null&&E.envMap===null?F.environmentRotation:E.envMapRotation,Vt===void 0&&(E.addEventListener("dispose",ie),Vt=new Map,W.programs=Vt,W.programVariants=new Map);let le=Vt.get(Lt);if(le!==void 0){if(W.currentProgram===le&&W.lightsStateVersion===Ft)return Kh(E,Et),le}else Et.uniforms=st.getUniforms(E),H!==null&&E.isNodeMaterial&&H.build(E,J,Et),E.onBeforeCompile(Et,R),le=st.acquireProgram(Et,Lt),Vt.set(Lt,le),W.uniforms=Et.uniforms;let kt=W.uniforms;return(!E.isShaderMaterial&&!E.isRawShaderMaterial||E.clipping===!0)&&(kt.clippingPlanes=et.uniform),Kh(E,Et),W.needsLights=Of(E),W.lightsStateVersion=Ft,W.needsLights&&(kt.ambientLightColor.value=Y.state.ambient,kt.sunLights.value=Y.state.sun,kt.sunLightShadows.value=Y.state.sunShadow,kt.directionalLights.value=Y.state.directional,kt.directionalLightShadows.value=Y.state.directionalShadow,kt.spotLights.value=Y.state.spot,kt.spotLightShadows.value=Y.state.spotShadow,kt.rectAreaLights.value=Y.state.rectArea,kt.ltc_1.value=Y.state.rectAreaLTC1,kt.ltc_2.value=Y.state.rectAreaLTC2,kt.pointLights.value=Y.state.point,kt.pointLightShadows.value=Y.state.pointShadow,kt.hemisphereLights.value=Y.state.hemi,kt.sunShadowMatrix.value=Y.state.sunShadowMatrix,kt.sunShadowCascade.value=Y.state.sunShadowCascade,kt.directionalShadowMatrix.value=Y.state.directionalShadowMatrix,kt.spotLightMatrix.value=Y.state.spotLightMatrix,kt.spotLightMap.value=Y.state.spotLightMap,kt.pointShadowMatrix.value=Y.state.pointShadowMatrix),W.numLightProbeGrids=Zh(v.state.lightProbeGridArray),W.currentProgram=le,W.uniformsList=null,le}function Nf(E,F,J,W,Y){let bt=Xt.get(E),Ft=bt.currentProgram.id+","+W+","+Y,Et=bt.programVariants.get(Ft);return Et===void 0?(Et=tr(E,F,J),bt.programVariants.set(Ft,Et)):(bt.currentProgram=Et,bt.uniformsList=null,bt.outputColorSpace=W,bt.toneMapping=Y),Et}function Jh(E){if(E.uniformsList===null){let F=E.currentProgram.getUniforms();E.uniformsList=Vs.seqWithValue(F.seq,E.uniforms)}return E.uniformsList}function Kh(E,F){let J=Xt.get(E);J.outputColorSpace=F.outputColorSpace,J.batching=F.batching,J.batchingColor=F.batchingColor,J.instancing=F.instancing,J.instancingColor=F.instancingColor,J.instancingMorph=F.instancingMorph,J.skinning=F.skinning,J.morphTargets=F.morphTargets,J.morphNormals=F.morphNormals,J.morphColors=F.morphColors,J.morphTargetsCount=F.morphTargetsCount,J.numClippingPlanes=F.numClippingPlanes,J.numIntersection=F.numClipIntersection,J.vertexAlphas=F.vertexAlphas,J.vertexTangents=F.vertexTangents,J.toneMapping=F.toneMapping}function Uf(E,F,J,W,Y){F.isScene!==!0&&(F=Ut),Kt.resetTextureUnits();let bt=F.fog,Ft=W.isMeshStandardMaterial||W.isMeshLambertMaterial||W.isMeshPhongMaterial?F.environment:null,Et=it===null?R.outputColorSpace:it.isXRRenderTarget===!0?it.texture.colorSpace:ce.workingColorSpace,Lt=W.isMeshStandardMaterial||W.isMeshLambertMaterial&&!W.envMap||W.isMeshPhongMaterial&&!W.envMap,Vt=A.get(W.envMap||Ft,Lt),Zt=W.vertexColors===!0&&!!J.attributes.color&&J.attributes.color.itemSize===4,le=!!J.attributes.tangent&&(!!W.normalMap||W.anisotropy>0),kt=!!J.morphAttributes.position,ae=!!J.morphAttributes.normal,Oe=!!J.morphAttributes.color,Te=Zn;W.toneMapped&&(it===null||it.isXRRenderTarget===!0)&&(Te=R.toneMapping);let Se=J.morphAttributes.position||J.morphAttributes.normal||J.morphAttributes.color,Ke=Se!==void 0?Se.length:0,Ot=Xt.get(W),on=v.state.lights;if(z===!0&&(nt===!0||E!==at)){let Re=E===at&&W.id===Z;et.setState(W,E,Re)}let _e=!1,Bi=!1;W.version===Ot.__version?Ot.needsLights&&Ot.lightsStateVersion!==on.state.version||Y.isBatchedMesh&&Ot.batching===!1||!Y.isBatchedMesh&&Ot.batching===!0||Y.isBatchedMesh&&Ot.batchingColor===!0&&Y._colorsTexture===null||Y.isBatchedMesh&&Ot.batchingColor===!1&&Y._colorsTexture!==null||Y.isInstancedMesh&&Ot.instancing===!1||!Y.isInstancedMesh&&Ot.instancing===!0||Y.isSkinnedMesh&&Ot.skinning===!1||!Y.isSkinnedMesh&&Ot.skinning===!0||Y.isInstancedMesh&&Ot.instancingColor===!0&&Y.instanceColor===null||Y.isInstancedMesh&&Ot.instancingColor===!1&&Y.instanceColor!==null||Y.isInstancedMesh&&Ot.instancingMorph===!0&&Y.morphTexture===null||Y.isInstancedMesh&&Ot.instancingMorph===!1&&Y.morphTexture!==null||Ot.envMap!==Vt||W.fog===!0&&Ot.fog!==bt||Ot.numClippingPlanes!==void 0&&(Ot.numClippingPlanes!==et.numPlanes||Ot.numIntersection!==et.numIntersection)||Ot.vertexAlphas!==Zt||Ot.vertexTangents!==le||Ot.morphTargets!==kt||Ot.morphNormals!==ae||Ot.morphColors!==Oe||Ot.morphTargetsCount!==Ke||Ot.numLightProbeGrids!==Zh(v.state.lightProbeGridArray)?_e=!0:(Ot.outputColorSpace!==Et||Ot.toneMapping!==Te)&&(Bi=!0):(_e=!0,Ot.__version=W.version);let Qe=Ot.currentProgram;(_e===!0||Bi===!0)&&(Qe=Bi===!0?Nf(W,F,Y,Et,Te):tr(W,F,Y),H&&W.isNodeMaterial&&H.onUpdateProgram(W,Qe,Ot));let pa=!1,xi=!1,ki=!1,fe=Qe.getUniforms(),Ye=Ot.uniforms;if(_t.useProgram(Qe.program)&&(pa=!0,xi=!0,ki=!0),W.id!==Z&&(Z=W.id,xi=!0),pa||at!==E){_t.buffers.depth.getReversed()&&E.reversedDepth!==!0&&(E._reversedDepth=!0,E.updateProjectionMatrix()),fe.setValue(N,"projectionMatrix",E.projectionMatrix),fe.setValue(N,"viewMatrix",E.matrixWorldInverse);let Ve=fe.map.cameraPosition;Ve!==void 0&&Ve.setValue(N,At.setFromMatrixPosition(E.matrixWorld)),Me.logarithmicDepthBuffer&&fe.setValue(N,"logDepthBufFC",2/(Math.log(E.far+1)/Math.LN2)),(W.isMeshPhongMaterial||W.isMeshToonMaterial||W.isMeshLambertMaterial||W.isMeshBasicMaterial||W.isMeshStandardMaterial||W.isShaderMaterial)&&fe.setValue(N,"isOrthographic",E.isOrthographicCamera===!0),at!==E&&(at=E,xi=!0,ki=!0)}if(Ot.needsLights&&(on.state.sunShadowMap.length>0&&fe.setValue(N,"sunShadowMap",on.state.sunShadowMap,Kt),on.state.directionalShadowMap.length>0&&fe.setValue(N,"directionalShadowMap",on.state.directionalShadowMap,Kt),on.state.spotShadowMap.length>0&&fe.setValue(N,"spotShadowMap",on.state.spotShadowMap,Kt),on.state.pointShadowMap.length>0&&fe.setValue(N,"pointShadowMap",on.state.pointShadowMap,Kt)),Y.isSkinnedMesh){fe.setOptional(N,Y,"bindMatrix"),fe.setOptional(N,Y,"bindMatrixInverse");let Re=Y.skeleton;Re&&(Re.boneTexture===null&&Re.computeBoneTexture(),fe.setValue(N,"boneTexture",Re.boneTexture,Kt))}Y.isBatchedMesh&&(fe.setOptional(N,Y,"batchingTexture"),fe.setValue(N,"batchingTexture",Y._matricesTexture,Kt),fe.setOptional(N,Y,"batchingIdTexture"),fe.setValue(N,"batchingIdTexture",Y._indirectTexture,Kt),fe.setOptional(N,Y,"batchingColorTexture"),Y._colorsTexture!==null&&fe.setValue(N,"batchingColorTexture",Y._colorsTexture,Kt));let Cn=J.morphAttributes;if((Cn.position!==void 0||Cn.normal!==void 0||Cn.color!==void 0)&&C.update(Y,J,Qe),(xi||Ot.receiveShadow!==Y.receiveShadow)&&(Ot.receiveShadow=Y.receiveShadow,fe.setValue(N,"receiveShadow",Y.receiveShadow)),(W.isMeshStandardMaterial||W.isMeshLambertMaterial||W.isMeshPhongMaterial)&&W.envMap===null&&F.environment!==null&&(Ye.envMapIntensity.value=F.environmentIntensity),Ye.dfgLUT!==void 0&&(Ye.dfgLUT.value=F_()),xi){if(fe.setValue(N,"toneMappingExposure",R.toneMappingExposure),Ot.needsLights&&Ff(Ye,ki),bt&&W.fog===!0&&yt.refreshFogUniforms(Ye,bt),yt.refreshMaterialUniforms(Ye,W,pt,Pt,v.state.transmissionRenderTarget[E.id]),Ot.needsLights&&Ot.numLightProbeGrids>0){let Re=y,Ve=0;for(let zn of v.state.lightProbeGridArray)zn.texture!==null&&(Re.textures[Ve]=zn.texture,Re.min[Ve]=zn.boundingBox.min,Re.max[Ve]=zn.boundingBox.max,Re.resolution[Ve]=zn.resolution,Re.intensity[Ve]=zn.intensity,Ve++);for(let zn in Re)Re[zn].length=Ve;Ye.probesSH.value=Re.textures,Ye.probesMin.value=Re.min,Ye.probesMax.value=Re.max,Ye.probesResolution.value=Re.resolution,Ye.probesIntensity.value=Re.intensity}Vs.upload(N,Jh(Ot),Ye,Kt)}if(W.isShaderMaterial&&W.uniformsNeedUpdate===!0&&(Vs.upload(N,Jh(Ot),Ye,Kt),W.uniformsNeedUpdate=!1),W.isSpriteMaterial&&fe.setValue(N,"center",Y.center),fe.setValue(N,"modelViewMatrix",Y.modelViewMatrix),fe.setValue(N,"normalMatrix",Y.normalMatrix),fe.setValue(N,"modelMatrix",Y.matrixWorld),W.uniformsGroups!==void 0){let Re=W.uniformsGroups;for(let Ve=0,zn=Re.length;Ve<zn;Ve++){let jh=Re[Ve];Rt.update(jh,Qe),Rt.bind(jh,Qe)}}return Qe}function Ff(E,F){E.ambientLightColor.needsUpdate=F,E.sunLights.needsUpdate=F,E.sunLightShadows.needsUpdate=F,E.directionalLights.needsUpdate=F,E.directionalLightShadows.needsUpdate=F,E.pointLights.needsUpdate=F,E.pointLightShadows.needsUpdate=F,E.spotLights.needsUpdate=F,E.spotLightShadows.needsUpdate=F,E.rectAreaLights.needsUpdate=F,E.hemisphereLights.needsUpdate=F}function Of(E){return E.isMeshLambertMaterial||E.isMeshToonMaterial||E.isMeshPhongMaterial||E.isMeshStandardMaterial||E.isShadowMaterial||E.isShaderMaterial&&E.lights===!0}this.getActiveCubeFace=function(){return $},this.getActiveMipmapLevel=function(){return q},this.getRenderTarget=function(){return it},this.setRenderTargetTextures=function(E,F,J){let W=Xt.get(E);W.__autoAllocateDepthBuffer=E.resolveDepthBuffer===!1,W.__autoAllocateDepthBuffer===!1&&(W.__useRenderToTexture=!1),Xt.get(E.texture).__webglTexture=F,Xt.get(E.depthTexture).__webglTexture=W.__autoAllocateDepthBuffer?void 0:J,W.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(E,F){let J=Xt.get(E);J.__webglFramebuffer=F,J.__useDefaultFramebuffer=F===void 0},this.setRenderTarget=function(E,F=0,J=0){it=E,$=F,q=J;let W=null,Y=!1,bt=!1;if(E){let Et=Xt.get(E);if(Et.__useDefaultFramebuffer!==void 0){_t.bindFramebuffer(N.FRAMEBUFFER,Et.__webglFramebuffer),gt.copy(E.viewport),D.copy(E.scissor),ot=E.scissorTest,_t.viewport(gt),_t.scissor(D),_t.setScissorTest(ot),Z=-1;return}else if(Et.__webglFramebuffer===void 0)Kt.setupRenderTarget(E);else if(Et.__hasExternalTextures)Kt.rebindTextures(E,Xt.get(E.texture).__webglTexture,Xt.get(E.depthTexture).__webglTexture);else if(E.depthBuffer){let Zt=E.depthTexture;if(Et.__boundDepthTexture!==Zt){if(Zt!==null&&Xt.has(Zt)&&(E.width!==Zt.image.width||E.height!==Zt.image.height))throw new Error("THREE.WebGLRenderer: Attached DepthTexture is initialized to the incorrect size.");Kt.setupDepthRenderbuffer(E)}}let Lt=E.texture;(Lt.isData3DTexture||Lt.isDataArrayTexture||Lt.isCompressedArrayTexture)&&(bt=!0);let Vt=Xt.get(E).__webglFramebuffer;E.isWebGLCubeRenderTarget?(Array.isArray(Vt[F])?W=Vt[F][J]:W=Vt[F],Y=!0):E.samples>0&&Kt.useMultisampledRTT(E)===!1?W=Xt.get(E).__webglMultisampledFramebuffer:Array.isArray(Vt)?W=Vt[J]:W=Vt,gt.copy(E.viewport),D.copy(E.scissor),ot=E.scissorTest}else gt.copy(Gt).multiplyScalar(pt).round(),D.copy(jt).multiplyScalar(pt).round(),ot=oe;if(J!==0&&(W=L),_t.bindFramebuffer(N.FRAMEBUFFER,W)&&_t.drawBuffers(E,W),_t.viewport(gt),_t.scissor(D),_t.setScissorTest(ot),Y){let Et=Xt.get(E.texture);N.framebufferTexture2D(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_CUBE_MAP_POSITIVE_X+F,Et.__webglTexture,J)}else if(bt){let Et=F;for(let Lt=0;Lt<E.textures.length;Lt++){let Vt=Xt.get(E.textures[Lt]);N.framebufferTextureLayer(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0+Lt,Vt.__webglTexture,J,Et)}}else if(E!==null&&J!==0){let Et=Xt.get(E.texture);N.framebufferTexture2D(N.FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_2D,Et.__webglTexture,J)}Z=-1};function Qh(E){let F=Xt.get(E);return(F.__readFormat!==E.format||F.__readType!==E.type)&&(F.__readFormat=E.format,F.__readType=E.type,F.__formatReadable=Me.textureFormatReadable(E.format),F.__typeReadable=Me.textureTypeReadable(E.type)),F}this.readRenderTargetPixels=function(E,F,J,W,Y,bt,Ft,Et=0){if(!(E&&E.isWebGLRenderTarget)){Wt("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Lt=Xt.get(E).__webglFramebuffer;if(E.isWebGLCubeRenderTarget&&Ft!==void 0&&(Lt=Lt[Ft]),Array.isArray(Lt)&&(Lt=Lt[0]),Lt){let Vt=_t.getBoundFramebuffer(N.READ_FRAMEBUFFER);_t.bindFramebuffer(N.READ_FRAMEBUFFER,Lt);try{let Zt=E.textures[Et],le=Zt.format,kt=Zt.type;E.textures.length>1&&N.readBuffer(N.COLOR_ATTACHMENT0+Et);let ae=Qh(Zt);if(ae.__formatReadable===!1){Wt("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(ae.__typeReadable===!1){Wt("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}F>=0&&F<=E.width-W&&J>=0&&J<=E.height-Y&&N.readPixels(F,J,W,Y,mt.convert(le),mt.convert(kt),bt)}finally{_t.bindFramebuffer(N.READ_FRAMEBUFFER,Vt)}}},this.readRenderTargetPixelsAsync=async function(E,F,J,W,Y,bt,Ft,Et=0){if(!(E&&E.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Lt=Xt.get(E).__webglFramebuffer;if(E.isWebGLCubeRenderTarget&&Ft!==void 0&&(Lt=Lt[Ft]),Array.isArray(Lt)&&(Lt=Lt[0]),Lt)if(F>=0&&F<=E.width-W&&J>=0&&J<=E.height-Y){let Vt=_t.getBoundFramebuffer(N.READ_FRAMEBUFFER);_t.bindFramebuffer(N.READ_FRAMEBUFFER,Lt);let Zt=E.textures[Et],le=Zt.format,kt=Zt.type;E.textures.length>1&&N.readBuffer(N.COLOR_ATTACHMENT0+Et);let ae=Qh(Zt);if(ae.__formatReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(ae.__typeReadable===!1)throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");let Oe=N.createBuffer();N.bindBuffer(N.PIXEL_PACK_BUFFER,Oe),N.bufferData(N.PIXEL_PACK_BUFFER,bt.byteLength,N.STREAM_READ),N.readPixels(F,J,W,Y,mt.convert(le),mt.convert(kt),0),N.bindBuffer(N.PIXEL_PACK_BUFFER,null),_t.bindFramebuffer(N.READ_FRAMEBUFFER,Vt);let Te=N.fenceSync(N.SYNC_GPU_COMMANDS_COMPLETE,0);return N.flush(),await _d(N,Te,4),N.bindBuffer(N.PIXEL_PACK_BUFFER,Oe),N.getBufferSubData(N.PIXEL_PACK_BUFFER,0,bt),N.bindBuffer(N.PIXEL_PACK_BUFFER,null),N.deleteBuffer(Oe),N.deleteSync(Te),bt}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(E,F=null,J=0){let W=Math.pow(2,-J),Y=Math.floor(E.image.width*W),bt=Math.floor(E.image.height*W),Ft=F!==null?F.x:0,Et=F!==null?F.y:0;Kt.setTexture2D(E,0),_t.activeTexture(N.TEXTURE0),N.copyTexSubImage2D(N.TEXTURE_2D,J,0,0,Ft,Et,Y,bt),_t.unbindTexture()},this.copyTextureToTexture=function(E,F,J=null,W=null,Y=0,bt=0){let Ft,Et,Lt,Vt,Zt,le,kt,ae,Oe,Te=E.isCompressedTexture?E.mipmaps[bt]:E.image;if(J!==null)Ft=J.max.x-J.min.x,Et=J.max.y-J.min.y,Lt=J.isBox3?J.max.z-J.min.z:1,Vt=J.min.x,Zt=J.min.y,le=J.isBox3?J.min.z:0;else{let fe=Math.pow(2,-Y);Ft=Math.floor(E.width*fe),Et=Math.floor(E.height*fe),E.isDataArrayTexture?Lt=Te.depth:E.isData3DTexture?Lt=Math.floor(Te.depth*fe):Lt=1,Vt=0,Zt=0,le=0}W!==null?(kt=W.x,ae=W.y,Oe=W.z):(kt=0,ae=0,Oe=0);let Se=mt.convert(F.format),Ke=mt.convert(F.type),Ot;F.isData3DTexture?(Kt.setTexture3D(F,0),Ot=N.TEXTURE_3D):F.isDataArrayTexture||F.isCompressedArrayTexture?(Kt.setTexture2DArray(F,0),Ot=N.TEXTURE_2D_ARRAY):(Kt.setTexture2D(F,0),Ot=N.TEXTURE_2D),_t.activeTexture(N.TEXTURE0),_t.pixelStorei(N.UNPACK_FLIP_Y_WEBGL,F.flipY),_t.pixelStorei(N.UNPACK_PREMULTIPLY_ALPHA_WEBGL,F.premultiplyAlpha),_t.pixelStorei(N.UNPACK_ALIGNMENT,F.unpackAlignment);let on=_t.getParameter(N.UNPACK_ROW_LENGTH),_e=_t.getParameter(N.UNPACK_IMAGE_HEIGHT),Bi=_t.getParameter(N.UNPACK_SKIP_PIXELS),Qe=_t.getParameter(N.UNPACK_SKIP_ROWS),pa=_t.getParameter(N.UNPACK_SKIP_IMAGES);_t.pixelStorei(N.UNPACK_ROW_LENGTH,Te.width),_t.pixelStorei(N.UNPACK_IMAGE_HEIGHT,Te.height),_t.pixelStorei(N.UNPACK_SKIP_PIXELS,Vt),_t.pixelStorei(N.UNPACK_SKIP_ROWS,Zt),_t.pixelStorei(N.UNPACK_SKIP_IMAGES,le);let xi=E.isDataArrayTexture||E.isData3DTexture,ki=F.isDataArrayTexture||F.isData3DTexture;if(E.isDepthTexture){let fe=Xt.get(E),Ye=Xt.get(F),Cn=Xt.get(fe.__renderTarget),Re=Xt.get(Ye.__renderTarget);_t.bindFramebuffer(N.READ_FRAMEBUFFER,Cn.__webglFramebuffer),_t.bindFramebuffer(N.DRAW_FRAMEBUFFER,Re.__webglFramebuffer);for(let Ve=0;Ve<Lt;Ve++)xi&&(N.framebufferTextureLayer(N.READ_FRAMEBUFFER,N.COLOR_ATTACHMENT0,Xt.get(E).__webglTexture,Y,le+Ve),N.framebufferTextureLayer(N.DRAW_FRAMEBUFFER,N.COLOR_ATTACHMENT0,Xt.get(F).__webglTexture,bt,Oe+Ve)),N.blitFramebuffer(Vt,Zt,Vt+Ft,Zt+Et,kt,ae,kt+Ft,ae+Et,N.DEPTH_BUFFER_BIT,N.NEAREST);_t.bindFramebuffer(N.READ_FRAMEBUFFER,null),_t.bindFramebuffer(N.DRAW_FRAMEBUFFER,null)}else if(Y!==0||E.isRenderTargetTexture||Xt.has(E)){let fe=Xt.get(E),Ye=Xt.get(F);_t.bindFramebuffer(N.READ_FRAMEBUFFER,k),_t.bindFramebuffer(N.DRAW_FRAMEBUFFER,G);for(let Cn=0;Cn<Lt;Cn++)xi?N.framebufferTextureLayer(N.READ_FRAMEBUFFER,N.COLOR_ATTACHMENT0,fe.__webglTexture,Y,le+Cn):N.framebufferTexture2D(N.READ_FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_2D,fe.__webglTexture,Y),ki?N.framebufferTextureLayer(N.DRAW_FRAMEBUFFER,N.COLOR_ATTACHMENT0,Ye.__webglTexture,bt,Oe+Cn):N.framebufferTexture2D(N.DRAW_FRAMEBUFFER,N.COLOR_ATTACHMENT0,N.TEXTURE_2D,Ye.__webglTexture,bt),Y!==0?N.blitFramebuffer(Vt,Zt,Vt+Ft,Zt+Et,kt,ae,kt+Ft,ae+Et,N.COLOR_BUFFER_BIT,N.NEAREST):ki?N.copyTexSubImage3D(Ot,bt,kt,ae,Oe+Cn,Vt,Zt,Ft,Et):N.copyTexSubImage2D(Ot,bt,kt,ae,Vt,Zt,Ft,Et);_t.bindFramebuffer(N.READ_FRAMEBUFFER,null),_t.bindFramebuffer(N.DRAW_FRAMEBUFFER,null)}else ki?E.isDataTexture||E.isData3DTexture?N.texSubImage3D(Ot,bt,kt,ae,Oe,Ft,Et,Lt,Se,Ke,Te.data):F.isCompressedArrayTexture?N.compressedTexSubImage3D(Ot,bt,kt,ae,Oe,Te.width,Te.height,Lt,Se,Te.data):N.texSubImage3D(Ot,bt,kt,ae,Oe,Ft,Et,Lt,Se,Ke,Te):E.isDataTexture?N.texSubImage2D(N.TEXTURE_2D,bt,kt,ae,Ft,Et,Se,Ke,Te.data):E.isCompressedTexture?N.compressedTexSubImage2D(N.TEXTURE_2D,bt,kt,ae,Te.width,Te.height,Se,Te.data):N.texSubImage2D(N.TEXTURE_2D,bt,kt,ae,Ft,Et,Se,Ke,Te);_t.pixelStorei(N.UNPACK_ROW_LENGTH,on),_t.pixelStorei(N.UNPACK_IMAGE_HEIGHT,_e),_t.pixelStorei(N.UNPACK_SKIP_PIXELS,Bi),_t.pixelStorei(N.UNPACK_SKIP_ROWS,Qe),_t.pixelStorei(N.UNPACK_SKIP_IMAGES,pa),bt===0&&F.generateMipmaps===!0&&F.mipmapsAutoUpdate===!0&&N.generateMipmap(Ot),_t.unbindTexture()},this.initRenderTarget=function(E){Xt.get(E).__webglFramebuffer===void 0&&Kt.setupRenderTarget(E)},this.initTexture=function(E){E.isCubeTexture?Kt.setTextureCube(E,0):E.isData3DTexture?Kt.setTexture3D(E,0):E.isDataArrayTexture||E.isCompressedArrayTexture?Kt.setTexture2DArray(E,0):Kt.setTexture2D(E,0),_t.unbindTexture()},this.resetState=function(){$=0,q=0,it=null,_t.reset(),wt.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return En}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(t){this._outputColorSpace=t;let e=this.getContext();e.drawingBufferColorSpace=ce._getDrawingBufferColorSpace(t),e.unpackColorSpace=ce._getUnpackColorSpace()}};var qs=(i,t,e)=>i<t?t:i>e?e:i;function Je(i){let t=typeof globalThis<"u"?globalThis:null,e=t&&t.RatCore&&typeof t.RatCore.createRng=="function"?t.RatCore.createRng:null;if(e){let s=e(i>>>0);return function(){return s.next()}}let n=i>>>0;return function(){n=n+1831565813>>>0;let s=n;return s=Math.imul(s^s>>>15,s|1),s^=s+Math.imul(s^s>>>7,s|61),((s^s>>>14)>>>0)/4294967296}}function hf(i){let t=(Math.floor(i)%1440+1440)%1440,e=Math.floor(t/60),n=Math.floor(t%60);return String(e).padStart(2,"0")+":"+String(n).padStart(2,"0")}var Th=new Map;function Ue(i,t,e,n,{repeat:s=[1,1],srgb:r=!0,aniso:a=8}={}){if(Th.has(i))return Th.get(i);let o=document.createElement("canvas");o.width=t,o.height=e;let l=o.getContext("2d");n(l,t,e);let c=new wn(o);return c.wrapS=c.wrapT=gn,c.repeat.set(s[0],s[1]),c.anisotropy=a,r&&(c.colorSpace=Ie),Th.set(i,c),c}function es(i,t,e,n,s,r=2,a=1){let o=Je(a);for(let l=0;l<n;l++){i.fillStyle=s[Math.floor(o()*s.length)];let c=1+o()*r;i.fillRect(o()*t,o()*e,c,c)}}function Di(i,t,e,n=.05,s=3){let r=Je(s);for(let a=0;a<900;a++){i.fillStyle=`rgba(0,0,0,${r()*n})`;let o=6+r()*40;i.beginPath(),i.arc(r()*t,r()*e,o,0,Math.PI*2),i.fill()}}var jn={asphalt(){return Ue("asphalt-v2",1024,1024,(i,t,e)=>{i.fillStyle="#4c5053",i.fillRect(0,0,t,e),es(i,t,e,42e3,["#43474a","#54585b","#5c6063","#3c4043","#62666a"],2.4,11);let n=Je(5);for(let s=0;s<2600;s++){let r=n()*t,a=n()*e,o=1.2+n()*3.2;i.fillStyle=n()>.5?"rgba(120,124,128,0.5)":"rgba(52,56,60,0.55)",i.beginPath(),i.ellipse(r,a,o,o*(.6+n()*.6),n()*3.14,0,Math.PI*2),i.fill()}for(let s of[t*.3,t*.7]){let r=i.createLinearGradient(s-90,0,s+90,0);r.addColorStop(0,"rgba(90,94,97,0)"),r.addColorStop(.5,"rgba(104,108,112,0.22)"),r.addColorStop(1,"rgba(90,94,97,0)"),i.fillStyle=r,i.fillRect(s-90,0,180,e)}Di(i,t,e,.06,7),i.strokeStyle="rgba(30,33,35,0.5)",i.lineWidth=2;for(let s=0;s<4;s++){i.beginPath();let r=s/4*e+30;i.moveTo(0,r),i.bezierCurveTo(t*.3,r+12,t*.7,r-12,t,r+4),i.stroke()}})},grassTuft(){return Ue("grass-tuft",128,128,(i,t,e)=>{i.clearRect(0,0,t,e);let n=Je(77);for(let s=0;s<46;s++){let r=t*.5+(n()-.5)*t*.72,a=e*(.35+n()*.6),o=(n()-.5)*26,l=i.createLinearGradient(r,e,r+o,e-a),c=70+Math.floor(n()*60);l.addColorStop(0,`rgba(${28+c*.3|0}, ${c}, ${26+c*.25|0}, 0.95)`),l.addColorStop(1,`rgba(${70+c*.4|0}, ${c+45}, ${40+c*.2|0}, 0.85)`),i.strokeStyle=l,i.lineWidth=1.2+n()*2.2,i.lineCap="round",i.beginPath(),i.moveTo(r,e),i.quadraticCurveTo(r+o*.4,e-a*.55,r+o,e-a),i.stroke()}},{repeat:[1,1]})},grass(){return Ue("grass-v3",1024,1024,(i,t,e)=>{i.fillStyle="#6d8a4a",i.fillRect(0,0,t,e);let n=Je(31);for(let s=0;s<70;s++){let r=n()*t,a=n()*e,o=45+n()*210,l=i.createRadialGradient(r,a,0,r,a,o),c=["93,146,72","112,160,80","82,116,58","128,160,92","104,132,66"],h=c[Math.floor(n()*c.length)];l.addColorStop(0,`rgba(${h},${.2+n()*.25})`),l.addColorStop(1,`rgba(${h},0)`),i.fillStyle=l,i.beginPath(),i.arc(r,a,o,0,Math.PI*2),i.fill()}i.save(),i.globalAlpha=.06;for(let s=-e;s<t+e;s+=96)i.fillStyle=s%192===0?"#ffffff":"#0d1a08",i.save(),i.translate(s,0),i.rotate(.22),i.fillRect(0,-e,48,e*3),i.restore();i.restore(),es(i,t,e,6e4,["#7a9954","#628044","#86a55c","#587844","#93b06a"],3,21);for(let s=0;s<6200;s++){let r=n()*t,a=n()*e,o=6+n()*16;i.strokeStyle=n()>.5?"rgba(126,158,86,0.5)":"rgba(58,80,38,0.55)",i.lineWidth=1+n(),i.beginPath(),i.moveTo(r,a),i.lineTo(r+(n()-.5)*7,a-o),i.stroke()}for(let s=0;s<34;s++){let r=n()*t,a=n()*e,o=14+n()*64,l=i.createRadialGradient(r,a,0,r,a,o);l.addColorStop(0,"rgba(104,90,58,0.5)"),l.addColorStop(.6,"rgba(96,84,54,0.22)"),l.addColorStop(1,"rgba(96,84,54,0)"),i.fillStyle=l,i.beginPath(),i.arc(r,a,o,0,Math.PI*2),i.fill()}Di(i,t,e,.055,13)})},concrete(){return Ue("concrete-v2",512,512,(i,t,e)=>{i.fillStyle="#a8a8a2",i.fillRect(0,0,t,e),es(i,t,e,16e3,["#a0a09a","#b0b0aa","#9a9a94","#b8b8b2"],2,3),i.strokeStyle="rgba(120,120,116,0.7)",i.lineWidth=3;for(let n=1;n<4;n++)i.beginPath(),i.moveTo(n/4*t,0),i.lineTo(n/4*t,e),i.moveTo(0,n/4*e),i.lineTo(t,n/4*e),i.stroke();Di(i,t,e,.05,9)})},building(){return Ue("building-v2",512,512,(i,t,e)=>{i.fillStyle="#b9b3a5",i.fillRect(0,0,t,e),es(i,t,e,12e3,["#c2bcae","#aea89a","#c8c2b4"],2,17);let n=Je(23),s=5,r=7,a=t/s,o=e/r;for(let l=0;l<r;l++){for(let c=0;c<s;c++){let h=c*a+a*.18,u=l*o+o*.16,d=a*.64,f=o*.56;i.fillStyle="rgba(90,92,88,0.85)",i.fillRect(h-3,u-3,d+6,f+6);let x=n()>.62,_=i.createLinearGradient(h,u,h,u+f);x?(_.addColorStop(0,"#ffd9a1"),_.addColorStop(1,"#d8a45f")):(_.addColorStop(0,"#3a4650"),_.addColorStop(1,"#28323a")),i.fillStyle=_,i.fillRect(h,u,d,f),i.fillStyle="rgba(70,72,68,0.9)",i.fillRect(h+d/2-1.5,u,3,f),i.fillRect(h,u+f/2-1.5,d,3),i.fillStyle="rgba(200,196,186,0.9)",i.fillRect(h-4,u+f+3,d+8,4)}i.fillStyle="rgba(160,154,144,0.35)",i.fillRect(0,(l+1)*o-3,t,3)}Di(i,t,e,.04,29)},{repeat:[1,1]})},wall(){return Ue("wall-v2",512,512,(i,t,e)=>{i.fillStyle="#c9c2b2",i.fillRect(0,0,t,e),es(i,t,e,18e3,["#d2cbba","#bdb6a6","#d8d2c2"],2.4,41),Di(i,t,e,.06,43)})},asphaltNormal(){return Ue("asphalt-normal",512,512,(i,t,e)=>{let n=Je(77),s=new Float32Array(t*e);for(let o=0;o<s.length;o++)s[o]=.5;for(let o=0;o<900;o++){let l=Math.floor(n()*t),c=Math.floor(n()*e),h=1+Math.floor(n()*4),u=.12+n()*.2;for(let d=-h;d<=h;d++)for(let f=-h;f<=h;f++){if(f*f+d*d>h*h)continue;let x=(l+f+t)%t,_=(c+d+e)%e;s[_*t+x]+=u*(1-Math.sqrt(f*f+d*d)/h)}}let r=i.createImageData(t,e),a=(o,l)=>s[(l+e)%e*t+(o+t)%t];for(let o=0;o<e;o++)for(let l=0;l<t;l++){let c=a(l+1,o)-a(l-1,o),h=a(l,o+1)-a(l,o-1),u=-c*2.2,d=-h*2.2,f=1,x=Math.hypot(u,d,f),_=(o*t+l)*4;r.data[_]=Math.round((u/x*.5+.5)*255),r.data[_+1]=Math.round((d/x*.5+.5)*255),r.data[_+2]=Math.round((f/x*.5+.5)*255),r.data[_+3]=255}i.putImageData(r,0,0)},{srgb:!1})},asphaltRoughness(){return Ue("asphalt-rough",512,512,(i,t,e)=>{i.fillStyle="#b9b9b9",i.fillRect(0,0,t,e);let n=Je(303);for(let s=0;s<26;s++){let r=n()*t,a=n()*e,o=20+n()*90,l=i.createRadialGradient(r,a,0,r,a,o);l.addColorStop(0,"rgba(70,70,70,0.55)"),l.addColorStop(1,"rgba(70,70,70,0)"),i.fillStyle=l,i.beginPath(),i.arc(r,a,o,0,Math.PI*2),i.fill()}es(i,t,e,6e3,["#a8a8a8","#c8c8c8","#9a9a9a"],2,9)},{srgb:!1})},gravel(){return Ue("gravel-v2",512,512,(i,t,e)=>{i.fillStyle="#6d6a60",i.fillRect(0,0,t,e);let n=Je(451);for(let s=0;s<12e3;s++){let r=n()*t,a=n()*e,o=1+n()*3.4,l=70+n()*90;i.fillStyle=`rgb(${l},${l-4},${l-12})`,i.beginPath(),i.ellipse(r,a,o,o*(.6+n()*.7),n()*3.14,0,Math.PI*2),i.fill()}Di(i,t,e,.08,17)})},bark(){return Ue("bark",128,256,(i,t,e)=>{i.fillStyle="#4a3a2a",i.fillRect(0,0,t,e);let n=Je(61);for(let s=0;s<260;s++){i.strokeStyle=`rgba(${30+n()*40},${22+n()*30},${14+n()*20},0.7)`,i.lineWidth=1+n()*2,i.beginPath();let r=n()*t;i.moveTo(r,0),i.bezierCurveTo(r+6,e*.3,r-6,e*.7,r+2,e),i.stroke()}})},facade(i=0){let t=[["#bdb6a6","#8f8a7c","#2f3a40"],["#c8b9a4","#9a8d7c","#3a3f3a"],["#a9b2b6","#868f93","#2b3338"]],[e,n,s]=t[i%3];return Ue("facade-"+i%3,512,512,(r,a,o)=>{r.fillStyle=e,r.fillRect(0,0,a,o),es(r,a,o,9e3,[e,n,"#d0c8b8"],2,5+i);let l=Je(17+i*13),c=4,h=5,u=a/c,d=o/h;for(let f=0;f<h;f++){for(let x=0;x<c;x++){let _=x*u+u*.2,p=f*d+d*.18,g=u*.6,S=d*.54;r.fillStyle="rgba(0,0,0,0.22)",r.fillRect(_-4,p-4,g+8,S+8);let b=r.createLinearGradient(_,p,_+g,p+S);b.addColorStop(0,"#5d747e"),b.addColorStop(.45,s),b.addColorStop(1,"#22303a"),r.fillStyle=b,r.fillRect(_,p,g,S),r.fillStyle="rgba(255,255,255,0.13)",r.beginPath(),r.moveTo(_,p+S*.62),r.lineTo(_+g*.62,p),r.lineTo(_+g,p),r.lineTo(_,p+S),r.closePath(),r.fill(),r.fillStyle="rgba(232,228,216,0.82)",r.fillRect(_+g/2-2,p,4,S),r.fillRect(_,p+S*.48-2,g,4),r.fillStyle="rgba(240,236,226,0.9)",r.fillRect(_-6,p+S+4,g+12,5),r.fillStyle="rgba(0,0,0,0.16)",r.fillRect(_-6,p+S+9,g+12,4),l()>.72&&(r.fillStyle="rgba(210,210,204,0.9)",r.fillRect(_+g*.22,p+S+16,g*.5,10))}r.fillStyle="rgba(0,0,0,0.1)",r.fillRect(0,(f+1)*d-4,a,4),r.fillStyle="rgba(255,255,255,0.12)",r.fillRect(0,(f+1)*d,a,3)}Di(r,a,o,.06,23+i)})},skyline(){return Ue("skyline-v2",1024,256,(i,t,e)=>{i.clearRect(0,0,t,e);let n=Je(99);for(let s=0;s<110;s++){let r=10+n()*44,a=26+n()*200,o=n()*t,l=26+n()*26;i.fillStyle=`rgba(${l},${l+7},${l+14},0.9)`,i.fillRect(o,e-a,r,a);for(let c=e-a+8;c<e-8;c+=11)for(let h=o+4;h<o+r-4;h+=9)n()>.62&&(i.fillStyle=`rgba(255,${196+n()*40},${110+n()*60},0.8)`,i.fillRect(h,c,3,4))}})}},Al=null;function uf(){if(Al)return Al;let i=jn.asphalt(),t=jn.grass(),e=jn.concrete(),n=jn.building(),s=jn.wall();return Al={asphalt:new Nt({color:11844029,map:i,normalMap:jn.asphaltNormal(),normalScale:new dt(.55,.55),roughnessMap:jn.asphaltRoughness(),roughness:.88,metalness:.02}),gravel:new Nt({color:13617851,map:jn.gravel(),roughness:.98}),bark:new Nt({color:10521197,map:jn.bark(),roughness:.95}),grass:new Nt({color:15923174,map:t,roughness:1}),grassDark:new Nt({color:14674376,map:t,roughness:1}),concrete:new Nt({color:13684679,map:e,roughness:.92}),whiteLine:new Nt({color:16052968,roughness:.62,emissive:1710618}),yellowLine:new Nt({color:15778122,roughness:.7}),metal:new Nt({color:10133926,metalness:.72,roughness:.38}),darkMetal:new Nt({color:3949641,metalness:.55,roughness:.62}),wall:new Nt({color:14209732,map:s,roughness:.9}),building:new Nt({color:16777215,map:n,emissive:16765066,emissiveMap:n,emissiveIntensity:0,roughness:.85}),facades:[0,1,2].map(r=>{let a=jn.facade(r);a.wrapS=a.wrapT=gn;let o=new Nt({color:16777215,map:a,emissive:16764810,emissiveMap:a,emissiveIntensity:0,roughness:.82});return o.onBeforeCompile=l=>{l.vertexShader=`attribute vec3 aFacadeScale;
`+l.vertexShader,l.vertexShader=l.vertexShader.replace("#include <uv_vertex>",`#include <uv_vertex>
#ifdef USE_MAP
  vMapUv *= aFacadeScale.xy;
#endif`)},o.customProgramCacheKey=()=>"facade-uv",o}),roof:new Nt({color:9268828,roughness:.95}),roofLight:new Nt({color:11844543,roughness:.9}),trunk:new Nt({color:6048311,roughness:1}),leaves:[new Nt({color:8229236,map:Rl(),roughness:1,flatShading:!0}),new Nt({color:9150846,map:Rl(),roughness:1,flatShading:!0}),new Nt({color:7176553,map:Rl(),roughness:1,flatShading:!0}),new Nt({color:10135677,map:Rl(),roughness:1,flatShading:!0})],glass:new $i({color:11126994,metalness:.2,roughness:.08,transparent:!0,opacity:.34,transmission:.35,side:Ne,depthWrite:!1}),mirror:new Nt({color:8358803,map:O_(),metalness:.68,roughness:.3,envMapIntensity:.7}),lamp:new Nt({color:16773833,emissive:16767114,emissiveIntensity:.8,roughness:.4}),lampOff:new Nt({color:12170920,roughness:.6}),redLight:new Nt({color:13842988,emissive:9180168,emissiveIntensity:.9}),blueSign:new Nt({color:1920908,roughness:.62}),greenSign:new Nt({color:2059078,roughness:.62}),tyres:new Nt({color:2237994,roughness:.92}),rim:new Nt({color:12896717,metalness:.88,roughness:.26}),chrome:new Nt({color:14673127,metalness:1,roughness:.14}),headlight:new Nt({color:16774872,emissive:16773312,emissiveIntensity:.6}),taillight:new Nt({color:13774370,emissive:9047816,emissiveIntensity:.7})},Al}function df(i="Auriga",t="#4a6b7a"){let e="trailer-rear:"+i+t;return Ue(e,512,512,(n,s,r)=>{n.fillStyle=t,n.fillRect(0,0,s,r);for(let o=0;o<s;o+=18)n.fillStyle="rgba(0,0,0,0.16)",n.fillRect(o,0,6,r),n.fillStyle="rgba(255,255,255,0.09)",n.fillRect(o+10,0,4,r);n.strokeStyle="rgba(0,0,0,0.55)",n.lineWidth=6,n.beginPath(),n.moveTo(s/2,0),n.lineTo(s/2,r),n.stroke(),n.strokeStyle="rgba(255,255,255,0.12)",n.lineWidth=2,n.beginPath(),n.moveTo(s/2+5,0),n.lineTo(s/2+5,r),n.stroke();for(let o of[.14,.42,.7])for(let l of[.08,.9])n.fillStyle="#2a3034",n.fillRect(l*s,o*r,22,54),n.fillStyle="rgba(255,255,255,0.18)",n.fillRect(l*s+3,o*r+4,4,46);for(let o of[.3,.68])n.fillStyle="rgba(210,214,216,0.75)",n.fillRect(o*s-5,40,10,r-120),n.fillStyle="rgba(60,66,70,0.9)",n.fillRect(o*s-18,r*.52,36,16);let a=n.createLinearGradient(0,r-110,0,r);a.addColorStop(0,"rgba(58,54,48,0)"),a.addColorStop(1,"rgba(58,54,48,0.6)"),n.fillStyle=a,n.fillRect(0,r-110,s,110);for(let o=0;o<s;o+=64)n.fillStyle=o%128===0?"#f2f0e6":"#c0392b",n.fillRect(o+4,r-46,56,18);n.fillStyle="#f4f4ee",n.fillRect(s/2-62,r-116,124,44),n.strokeStyle="#20262a",n.lineWidth=3,n.strokeRect(s/2-62,r-116,124,44),n.fillStyle="#1d2327",n.font="bold 30px system-ui, Arial",n.textAlign="center",n.fillText("B\xB7AR 4210",s/2,r-83),n.fillStyle="rgba(238,240,236,0.9)",n.font="bold 44px system-ui, Arial",n.fillText(i.toUpperCase().slice(0,14),s/2,90,s-60),n.fillStyle="rgba(238,240,236,0.5)",n.font="bold 20px system-ui, Arial",n.fillText("\u0415\u0412\u0420\u041E\u041F\u0415\u0419\u0421\u041A\u0418\u0415 \u0413\u0420\u0423\u0417\u041E\u0412\u042B\u0415 \u041B\u0418\u041D\u0418\u0418",s/2,122,s-60),n.fillStyle="rgba(0,0,0,0.3)",n.fillRect(0,0,s,12)})}function ff(i,t="#cf5b3a"){let e="container-tile:"+i+t;return Ue(e,1024,512,(n,s,r)=>{n.fillStyle=t,n.fillRect(0,0,s,r);for(let l=0;l<s;l+=26){let c=n.createLinearGradient(l,0,l+26,0);c.addColorStop(0,"rgba(0,0,0,0.22)"),c.addColorStop(.35,"rgba(255,255,255,0.06)"),c.addColorStop(.55,"rgba(255,255,255,0.14)"),c.addColorStop(1,"rgba(0,0,0,0.2)"),n.fillStyle=c,n.fillRect(l,0,26,r)}let a=Je(37);for(let l=0;l<260;l++)n.fillStyle=`rgba(40,36,32,${.02+a()*.06})`,n.fillRect(a()*s,a()*r,2+a()*30,1+a()*8);let o=n.createLinearGradient(0,r-90,0,r);o.addColorStop(0,"rgba(56,52,44,0)"),o.addColorStop(1,"rgba(56,52,44,0.5)"),n.fillStyle=o,n.fillRect(0,r-90,s,90),n.fillStyle="rgba(245,244,238,0.92)",n.font="bold 96px system-ui, Arial",n.fillText(i.toUpperCase(),54,r*.44,s-120),n.fillStyle="rgba(245,244,238,0.55)",n.font="bold 30px system-ui, Arial",n.fillText("\u041C\u0415\u0416\u0414\u0423\u041D\u0410\u0420\u041E\u0414\u041D\u042B\u0415 \u041F\u0415\u0420\u0415\u0412\u041E\u0417\u041A\u0418",58,r*.58,s-120);for(let[l,c]of[[8,8],[s-46,8],[8,r-46],[s-46,r-46]])n.fillStyle="rgba(30,34,38,0.85)",n.fillRect(l,c,38,38)})}function O_(){return Ue("mirror-view",256,384,(i,t,e)=>{let n=i.createLinearGradient(0,0,0,e*.62);n.addColorStop(0,"#9db9cf"),n.addColorStop(.7,"#cfdde6"),n.addColorStop(1,"#e6eef2"),i.fillStyle=n,i.fillRect(0,0,t,e*.62),i.fillStyle="#7c8f6c",i.fillRect(0,e*.56,t,e*.06);let s=i.createLinearGradient(0,e*.62,0,e);s.addColorStop(0,"#6c757a"),s.addColorStop(1,"#3e464b"),i.fillStyle=s,i.fillRect(0,e*.62,t,e*.38),i.fillStyle="#7f8a90",i.beginPath(),i.moveTo(t*.3,e*.62),i.lineTo(t*.7,e*.62),i.lineTo(t,e),i.lineTo(0,e),i.closePath(),i.fill(),i.strokeStyle="rgba(240,240,232,0.8)",i.lineWidth=3;for(let o=0;o<6;o++){let l=o/6,c=e*.66+l*l*e*.34,h=2+l*12;i.beginPath(),i.moveTo(t*.5-h,c),i.lineTo(t*.5+h,c),i.stroke()}let r=i.createLinearGradient(0,0,t,e);r.addColorStop(0,"rgba(255,255,255,0.18)"),r.addColorStop(.45,"rgba(255,255,255,0.02)"),r.addColorStop(1,"rgba(255,255,255,0.12)"),i.fillStyle=r,i.fillRect(0,0,t,e);let a=i.createRadialGradient(t/2,e*.45,t*.2,t/2,e*.5,t*.85);a.addColorStop(0,"rgba(0,0,0,0)"),a.addColorStop(1,"rgba(8,12,14,0.42)"),i.fillStyle=a,i.fillRect(0,0,t,e)})}function Rl(){return Ue("leaf-v2",256,256,(i,t,e)=>{i.fillStyle="#5d7a45",i.fillRect(0,0,t,e);let n=Je(53);for(let s=0;s<2400;s++){let r=n()*t,a=n()*e,o=2+n()*9,l=["#6f8f4f","#4a6438","#7d9a58","#3f5730","#88a463"];i.fillStyle=l[Math.floor(n()*l.length)],i.globalAlpha=.35+n()*.45,i.beginPath(),i.ellipse(r,a,o,o*(.6+n()*.7),n()*3.14,0,Math.PI*2),i.fill()}i.globalAlpha=1;for(let s=0;s<40;s++){let r=n()*t,a=n()*e,o=10+n()*34,l=i.createRadialGradient(r,a,0,r,a,o);l.addColorStop(0,"rgba(20,32,16,0.34)"),l.addColorStop(1,"rgba(20,32,16,0)"),i.fillStyle=l,i.beginPath(),i.arc(r,a,o,0,Math.PI*2),i.fill()}})}function pf(i="#8f5a3e"){let t="container-roof:"+i;return Ue(t,512,512,(e,n,s)=>{e.fillStyle=i,e.fillRect(0,0,n,s);for(let a=0;a<s;a+=22){let o=e.createLinearGradient(0,a,0,a+22);o.addColorStop(0,"rgba(0,0,0,0.24)"),o.addColorStop(.4,"rgba(255,255,255,0.1)"),o.addColorStop(1,"rgba(0,0,0,0.22)"),e.fillStyle=o,e.fillRect(0,a,n,22)}let r=Je(71);for(let a=0;a<90;a++){let o=r()*n,l=r()*s,c=10+r()*60,h=e.createRadialGradient(o,l,0,o,l,c);h.addColorStop(0,`rgba(${r()>.5?"150,146,132":"60,52,44"},${.05+r()*.12})`),h.addColorStop(1,"rgba(0,0,0,0)"),e.fillStyle=h,e.beginPath(),e.arc(o,l,c,0,Math.PI*2),e.fill()}Di(e,n,s,.06,19)})}function wh(i,t="#e8e4d9"){let e="trailer-v2:"+i+t;return Ue(e,1024,512,(n,s,r)=>{n.fillStyle=t,n.fillRect(0,0,s,r);for(let o=0;o<s;o+=22)n.fillStyle=`rgba(0,0,0,${.03+(o%44===0?.03:0)})`,n.fillRect(o,0,8,r),n.fillStyle="rgba(255,255,255,0.05)",n.fillRect(o+10,0,4,r);let a=n.createLinearGradient(0,r-90,0,r);a.addColorStop(0,"rgba(70,66,58,0)"),a.addColorStop(1,"rgba(70,66,58,0.45)"),n.fillStyle=a,n.fillRect(0,r-90,s,90),n.fillStyle="#2f4a3c",n.fillRect(0,r*.66,s,12),n.fillStyle="#c9a13a",n.fillRect(0,r*.66+12,s,4),n.fillStyle="#22302a",n.font="bold 92px system-ui, Arial",n.fillText(i.toUpperCase(),48,r*.4,s-96),n.fillStyle="#5d6b5f",n.font="bold 28px system-ui, Arial",n.fillText("\u0415\u0412\u0420\u041E\u041F\u0415\u0419\u0421\u041A\u0418\u0415 \u0413\u0420\u0423\u0417\u041E\u0412\u042B\u0415 \u041B\u0418\u041D\u0418\u0418",50,r*.52,s-100),n.strokeStyle="rgba(50,58,52,0.45)",n.lineWidth=5,n.strokeRect(10,10,s-20,r-20);for(let o=26;o<r-20;o+=44)n.fillStyle="rgba(120,124,116,0.7)",n.fillRect(14,o,8,4),n.fillRect(s-22,o,8,4)})}var B_=new Set(["position","normal","uv","color"]);function k_(i){if(!i.length)return null;let t=i.every(f=>f.index),e=i.every(f=>f.attributes.color),n=0,s=0;for(let f of i)n+=f.attributes.position.count,s+=f.index?f.index.count:f.attributes.position.count;let r=new Float32Array(n*3),a=new Float32Array(n*3),o=new Float32Array(n*2),l=e?new Float32Array(n*3):null,c=new Uint32Array(s),h=0,u=0;for(let f of i){let x=f.attributes.position;if(r.set(x.array,h*3),a.set(f.attributes.normal.array,h*3),o.set(f.attributes.uv.array,h*2),l&&l.set(f.attributes.color.array,h*3),f.index){let _=f.index.array;for(let p=0;p<_.length;p++)c[u+p]=_[p]+h;u+=_.length}else{for(let _=0;_<x.count;_++)c[u+_]=_+h;u+=x.count}h+=x.count}let d=new Be;return d.setAttribute("position",new we(r,3)),d.setAttribute("normal",new we(a,3)),d.setAttribute("uv",new we(o,2)),l&&d.setAttribute("color",new we(l,3)),t?d.setIndex(new we(c,1)):d.setIndex(new we(c,1)),d}function oa(i,t=[]){if(!i)return{merged:0,removed:0};i.updateMatrixWorld(!0);let e=new pe().copy(i.matrixWorld).invert(),n=new pe,s=new Map,r=new Set(t);i.traverse(l=>{if(!l.isMesh||l.isInstancedMesh||l.isSkinnedMesh||r.has(l))return;let c=!1;for(let _=l.parent;_;_=_.parent)if(r.has(_)){c=!0;break}if(c)return;let h=l.material,u=l.geometry;if(!h||Array.isArray(h)||h.transparent||h.isShaderMaterial||!u?.attributes?.position)return;for(let _ of Object.keys(u.attributes))B_.has(_)||u.deleteAttribute(_);u.attributes.normal||u.computeVertexNormals(),u.attributes.uv||u.setAttribute("uv",new we(new Float32Array(u.attributes.position.count*2),2));let d=[h.uuid,u.index?1:0,u.attributes.color?1:0,l.castShadow?1:0,l.receiveShadow?1:0].join("|"),f=s.get(d);f||(f={mat:h,cast:l.castShadow,receive:l.receiveShadow,items:[]},s.set(d,f)),n.multiplyMatrices(e,l.matrixWorld);let x=u.clone();x.applyMatrix4(n),f.items.push({mesh:l,geo:x})});let a=0,o=0;for(let l of s.values()){if(l.items.length<2){for(let u of l.items)u.geo.dispose();continue}let c=k_(l.items.map(u=>u.geo),!1);for(let u of l.items)u.geo.dispose();if(!c)continue;c.computeBoundingSphere();let h=new Mt(c,l.mat);h.castShadow=l.cast,h.receiveShadow=l.receive,h.matrixAutoUpdate=!1,i.add(h),a++;for(let u of l.items)u.mesh.parent&&(u.mesh.parent.remove(u.mesh),u.mesh.geometry?.dispose?.(),o++)}return{merged:a,removed:o}}var mf={"auriga-3":{id:"auriga-3",title:"Auriga 3 \xB7 4\xD72 \xB7 \u043D\u0438\u0437\u043A\u0430\u044F \u043A\u0430\u0431\u0438\u043D\u0430",roof:"low",deflector:"none",roofLights:2,horns:!1,grille:"classic",lights:"halogen",bumper:"steel",mirrors:"classic",skirts:!1,rearAxles:1,exhaust:"side",wheels:"steel",fenders:"plastic",tank:"paint",chrome:!1,led:!1,accent:9080982},"auriga-4":{id:"auriga-4",title:"Auriga 4 \xB7 4\xD72 \xB7 \u0432\u044B\u0441\u043E\u043A\u0430\u044F \u043A\u0440\u044B\u0448\u0430",roof:"high",deflector:"low",roofLights:3,horns:!1,grille:"modern",lights:"projector",bumper:"chrome",mirrors:"classic",skirts:!0,rearAxles:1,exhaust:"side",wheels:"alu",fenders:"plastic",tank:"alu",chrome:!0,led:!1,accent:14729850},"auriga-5":{id:"auriga-5",title:"Auriga 5 \xB7 4\xD72 \xB7 \u043C\u0435\u0433\u0430-\u043A\u0430\u0431\u0438\u043D\u0430",roof:"mega",deflector:"high",roofLights:5,horns:!0,grille:"modern",lights:"led",bumper:"chrome",mirrors:"aero",skirts:!0,rearAxles:1,exhaust:"side",wheels:"alu",fenders:"paint",tank:"alu",chrome:!0,led:!0,accent:6017216},"auriga-6":{id:"auriga-6",title:"Auriga 6 \xB7 4\xD72 \xB7 \u0444\u043B\u0430\u0433\u043C\u0430\u043D",roof:"mega",deflector:"high",roofLights:5,horns:!0,grille:"modern",lights:"led",bumper:"paint",mirrors:"aero",skirts:!0,rearAxles:1,exhaust:"side",wheels:"alu",fenders:"paint",tank:"alu",chrome:!0,led:!0,accent:10473727},"auriga-6x":{id:"auriga-6x",title:"Auriga 6X \xB7 6\xD74 \xB7 \u0442\u044F\u0436\u0451\u043B\u044B\u0439",roof:"mega",deflector:"low",roofLights:5,horns:!0,grille:"heavy",lights:"quad",bumper:"steel",mirrors:"classic",skirts:!1,rearAxles:2,exhaust:"stack",wheels:"steel",fenders:"plastic",tank:"alu",chrome:!0,led:!1,accent:14181167}};function Cl(i){return mf[i]||mf["auriga-4"]}var hS=new B(0,1,0),j={rear:-.58,front:3.42,width:2.5,skirt:1.16,sill:2.12,roof:3.52,floor:1.34,windshieldBottom:2.06,windshieldTop:3.22,windshieldZ:3.2},rn={x:-.55,y:2.5,z:1.2},be=.52,gf={curtain:{length:13.6,height:2.62,floor:1.42,kind:"box"},fridge:{length:13.6,height:2.66,floor:1.42,kind:"box"},tank:{length:13.2,height:2.32,floor:1.42,axisY:2.4,radius:1.16,kind:"tank"},flatbed:{length:13.7,height:.18,floor:1.5,kind:"flat"},container:{length:13.6,height:2.62,floor:1.42,kind:"box"},log:{length:14,height:2.4,floor:1.5,kind:"log"},tipper:{length:12.4,height:1.55,floor:1.46,kind:"tipper"},lowboy:{length:14.6,height:.55,floor:1.2,kind:"lowboy"}};function P(i,t,e,n,s,r,a,o,l=null){let c=new Mt(new Ze(t,e,n),s);return c.position.set(r,a,o),l&&c.rotation.set(l[0]||0,l[1]||0,l[2]||0),i.add(c),c}function ns(i,t,e,n,s,r,a,o=null){let l=new Mt(new en(t,e),n);return l.position.set(s,r,a),o&&l.rotation.set(o[0]||0,o[1]||0,o[2]||0),i.add(l),l}function ke(i,t,e,n,s,r,a,o,l="y",c=18){let h=new Mt(new ue(t,e,n,c),s);return h.position.set(r,a,o),l==="x"&&(h.rotation.z=Math.PI/2),l==="z"&&(h.rotation.x=Math.PI/2),i.add(h),h}function z_(i){let t=0,e=0;for(let h of i)t+=h.attributes.position.count,e+=h.index?h.index.count:h.attributes.position.count;let n=new Float32Array(t*3),s=new Float32Array(t*3),r=new Float32Array(t*2),a=new Uint32Array(e),o=0,l=0;for(let h of i){if(h.attributes.normal||h.computeVertexNormals(),h.attributes.uv||h.setAttribute("uv",new we(new Float32Array(h.attributes.position.count*2),2)),n.set(h.attributes.position.array,o*3),s.set(h.attributes.normal.array,o*3),r.set(h.attributes.uv.array,o*2),h.index){let u=h.index.array;for(let d=0;d<u.length;d++)a[l+d]=u[d]+o;l+=u.length}else{for(let u=0;u<h.attributes.position.count;u++)a[l+u]=u+o;l+=h.attributes.position.count}o+=h.attributes.position.count}let c=new Be;return c.setAttribute("position",new we(n,3)),c.setAttribute("normal",new we(s,3)),c.setAttribute("uv",new we(r,2)),c.setIndex(new we(a,1)),c.computeBoundingSphere(),c}function Il(i,t,e,n,s=.03){let r=new Us;r.moveTo(t[0][0],t[0][1]);for(let l=1;l<t.length;l++)r.lineTo(t[l][0],t[l][1]);r.closePath();let a=new zr(r,{depth:Math.max(.01,e-s*2),bevelEnabled:s>0,bevelThickness:s,bevelSize:s,bevelSegments:2,curveSegments:6});a.computeVertexNormals();let o=new Mt(a,n);return o.rotation.y=-Math.PI/2,o.position.x=e/2,i.add(o),o}var Pl=class{constructor(t,e=3112872,n="auriga-4"){this.scene=t,this.modelId=n,this.look=Cl(n),this.mats=uf(),this.root=new Le,this.root.name="truck",t.add(this.root),this.paint=new $i({color:e,metalness:.35,roughness:.3,clearcoat:.9,clearcoatRoughness:.16,envMapIntensity:1}),this.paintDark=new Nt({color:new qt(e).multiplyScalar(.55),metalness:.4,roughness:.42}),this.trimDark=new Nt({color:2172715,roughness:.78}),this.headlightMat=new Nt({color:16775398,emissive:16773312,emissiveIntensity:.5,metalness:.2,roughness:.18}),this.indicatorMatL=new Nt({color:14256927,emissive:16753690,emissiveIntensity:.15,roughness:.4}),this.indicatorMatR=new Nt({color:14256927,emissive:16753690,emissiveIntensity:.15,roughness:.4}),this.wheels=[],this.frontWheels=[],this.trailerWheels=[],this.wipers=[],this.indicatorLights={left:[],right:[]},this.brakeLights=[],this.tyreGeo=this.buildTyreGeometry(),this.rimGeo=new ue(be*.58,be*.58,.24,22),this.rimWithBolts=this.buildRimGeometry(),this.capGeo=new ue(be*.3,be*.34,.26,16),this.buildTractor(),this.buildTrailer("curtain","NordTrans"),this.buildInterior(),this.buildLights(),oa(this.root,[this.interior,this.trailerGroup,this.headlights,this.wheelPivot,...this.wheels,...this.wipers,...this.glazing]),this.applyShadowFlags(this.shadowOn!==!1)}buildTyreGeometry(){let t=[[be*.78,-.16],[be*.93,-.17],[be*.99,-.13],[be,-.07],[be,.07],[be*.99,.13],[be*.93,.17],[be*.78,.16]].map(([n,s])=>new dt(n,s)),e=new Hr(t,26);return e.rotateZ(Math.PI/2),e}buildRimGeometry(){let e=[this.rimGeo.clone()];for(let n=0;n<6;n++){let s=n/6*Math.PI*2,r=new ue(.022,.022,.28,6);r.rotateX(Math.PI/2),r.translate(0,Math.cos(s)*be*.44,Math.sin(s)*be*.44),e.push(r)}return z_(e)}addWheels(t,e){let{front:n,rear:s,width:r,steer:a,trailer:o=!1,rimMat:l=null,capMat:c=null}=e,h=this.mats,u=(d,f,x)=>{let _=new Le,p=new Mt(this.tyreGeo,h.tyres);_.add(p);let g=new Mt(this.rimWithBolts||this.rimGeo,l||h.rim);_.add(g);let S=new Mt(this.capGeo,c||h.chrome);return _.add(S),_.position.set(d,be,f),_.userData.trailer=o,t.add(_),this.wheels.push(_),o?this.trailerWheels.push(_):x&&this.frontWheels.push(_),_};for(let d of[-1,1])if(a&&u(d*r,n,!0),s)for(let f of s)u(d*(r-.18),f,!1),u(d*(r+.17),f,!1)}buildTractor(){let t=this.mats,e=this.tractor=new Le;e.name="tractor",this.root.add(e);let n=this.look||Cl("auriga-4"),s=j.width/2,r=j.front-j.rear,a=(j.front+j.rear)/2,o=n.chrome?t.chrome:t.darkMetal,l=this.aluMat=this.aluMat||new Nt({color:14080734,metalness:.92,roughness:.26}),c=this.accentMat=this.accentMat||new Nt({color:14729850,metalness:.35,roughness:.34});c.color.setHex(n.accent??14729850);let h=n.wheels==="alu"?l:t.rim,u=n.tank==="alu"?l:this.paint;this.indicatorLights={left:(this.indicatorLights?.left||[]).filter(D=>D.userData.trailer),right:(this.indicatorLights?.right||[]).filter(D=>D.userData.trailer)},this.brakeLights=(this.brakeLights||[]).filter(D=>D.userData.trailer);let d=(D,ot,X,ut,xt=t.darkMetal)=>{let Pt=new Mt(new nn(ut,.022,6,20),xt);return Pt.position.set(D,ot,X),e.add(Pt),Pt},f=n.rearAxles===2?[-1.15,-2.1]:[-1.5],x=Math.min(...f)-1.35,_=2.85,p=_-x,g=(_+x)/2;for(let D of[-1,1])P(e,.14,.3,p,t.darkMetal,D*.45,1.02,g);for(let D=_-.4;D>x+.2;D-=.95)P(e,.9,.1,.12,t.darkMetal,0,1,D);P(e,1.06,.2,.18,t.darkMetal,0,.96,x+.06);let S=j.rear-.62;P(e,1.6,.05,.9,t.metal,0,1.2,S);for(let D=S+.38;D>S-.45;D-=.17)P(e,1.56,.012,.05,t.darkMetal,0,1.23,D);P(e,1.16,.12,1,t.metal,0,1.2,-1.6),P(e,1,.05,.86,t.darkMetal,0,1.27,-1.6),P(e,.26,.12,.2,t.darkMetal,0,1.16,-1.06),P(e,.46,.06,.06,o,-.66,1.12,-1.06);for(let[D,ot]of[[-.34,-.42],[-.22,-.5]]){let X=new Mt(new nn(.1,.018,6,14),t.darkMetal);X.position.set(D,1.34,ot),X.rotation.x=Math.PI/2,e.add(X)}for(let D of[-1,1]){ke(e,.36,.36,1.9,u,D*1.18,.8,.45,"z",22);for(let ot of[-.6,.6])d(D*1.18,.8,.45+ot,.375);ke(e,.1,.1,.06,o,D*1.18,.8,1.42,"z",12),P(e,.34,.03,.5,t.darkMetal,D*1.2,1.17,.75),P(e,.04,.5,.62,this.trimDark,D*1.24,.9,1.5)}P(e,.36,.46,.5,t.metal,1.16,.86,-.5),P(e,.38,.05,.52,t.darkMetal,1.16,1.1,-.5),P(e,.5,.42,.64,t.darkMetal,-1,.78,-.7);for(let D=0;D<3;D++)P(e,.52,.02,.03,t.metal,-1,.93-D*.1,-1);if(ke(e,.14,.14,.7,t.metal,-.95,.5,.1,"z",14),ke(e,.14,.14,.55,t.metal,-.95,.5,-.62,"z",14),n.skirts)for(let D of[-1,1])P(e,.05,.72,2,this.paintDark,D*1.3,.66,.5),P(e,.06,.04,2,t.rubberTrim||t.darkMetal,D*1.3,.3,.5),P(e,.02,.05,1.7,c,D*1.33,.92,.5);let b=j.sill-j.skirt,y=j.front-j.rear,w=j.skirt+b/2;for(let D of[-1,1])P(e,.07,b,y,this.paint,D*(s-.035),w,a);P(e,j.width,b-.06,.09,this.paint,0,w-.03,j.front-.045),P(e,j.width,b-.1,.09,this.paint,0,w-.05,j.rear+.045),P(e,j.width-.1,.08,y-.1,this.trimDark,0,j.floor-.06,a);for(let D of[-1,1])P(e,.02,.09,r*.74,c,D*(s+.006),j.skirt+.32,a+.06),P(e,.02,.03,r*.74,o,D*(s+.008),j.skirt+.2,a+.06);Il(e,[[j.rear+.02,j.skirt+.02],[j.rear+.02,j.roof-.02],[j.rear-.06,j.roof-.1],[j.rear-.06,j.skirt+.06]],j.width-.02,this.paint,.02);for(let D of[-.92,-.3,.3,.92])P(e,.04,j.roof-j.skirt-.2,.04,this.trimDark,D,(j.roof+j.skirt)/2,j.rear-.08);P(e,j.width,.14,r-.24,this.paint,0,j.roof,a);let v=n.roof==="mega"?.4:n.roof==="high"?.22:0,m=j.roof+v;if(v>0&&(P(e,j.width-.14,v,r-.3,this.paint,0,j.roof+v/2,a-.06),Il(e,[[a-.1,j.roof+v],[j.front-.45,j.roof+v*.35],[j.front-.5,j.roof+.02],[a-.1,j.roof+.02]],j.width-.15,this.paint,.02),P(e,.8,v*.5,.03,t.glass,0,j.roof+v*.5,j.rear+.01)),n.deflector!=="none"){let D=n.deflector==="high"?.52:.3;Il(e,[[j.front-.32,m+.03],[j.rear+.16,m+D],[j.rear+.16,m+.03]],j.width-.22,this.paint,.03);for(let ot of[-1,1])Il(e,[[j.front-.3,m+.02],[j.rear+.1,m+D*.92],[j.rear+.1,m+.02]],.07,this.paintDark,.01).position.x=ot*(s-.02)+(ot<0?0:-.07)}let T=n.roofLights||0;for(let D=0;D<T;D++){let ot=T===1?.5:D/(T-1);P(e,.08,.05,.05,t.lamp,-.92+ot*1.84,m+.06,j.front-.36)}if(n.horns)for(let D of[-1,1])ke(e,.055,.055,.3,o,D*.52,m+.12,j.rear+.34,"z",12),P(e,.12,.03,.12,t.darkMetal,D*.52,m+.03,j.rear+.34);ke(e,.012,.012,.36,t.darkMetal,-1.02,m+.2,j.rear+.5,"y",6),P(e,.36,.03,.36,this.paintDark,.5,m+.02,j.rear+.62);let I=j.windshieldTop-j.windshieldBottom,R=j.windshieldZ,U=-Math.atan2(R-(j.front-.06),I),H=(j.windshieldTop+j.windshieldBottom)/2;this.glazing=[];let L=ns(e,j.width-.16,I,t.glass,0,H,R+.02,[U,0,0]);this.windshield=L,this.glazing.push(L),P(e,j.width,.12,.22,this.paintDark,0,j.windshieldTop+.03,R-.07,[U,0,0]),P(e,j.width-.04,.1,.24,this.trimDark,0,j.windshieldBottom-.04,j.front-.02);for(let D of[-1,1])P(e,.12,I+.14,.24,this.paintDark,D*(s-.07),H+.01,R-.02,[U,0,0]);P(e,j.width-.02,.1,.52,this.paintDark,0,j.roof+.02,R-.16,[-.16,0,0]);let k=j.sill+.06,G=j.roof-.1;for(let D of[-1,1]){let ot=D*(s-.005),X=D>0?Math.PI/2:-Math.PI/2,ut=ns(e,1.34,G-k,t.glass,ot,(G+k)/2,2.24,[0,X,0]),xt=ns(e,.86,G-k-.1,t.glass,ot,(G+k)/2-.05,1.02,[0,X,0]);this.glazing.push(ut,xt),P(e,.06,G-k+.14,.16,this.paintDark,ot+D*.02,(G+k)/2,2.94),P(e,.06,G-k+.1,.1,this.paintDark,ot+D*.02,(G+k)/2,1.53),P(e,.06,G-k+.1,.12,this.paintDark,ot+D*.02,(G+k)/2,.55),P(e,.09,.09,2.6,this.trimDark,ot,k-.02,1.72),P(e,.09,.1,2.62,this.paintDark,ot,G+.06,1.72),P(e,.04,1,.05,this.trimDark,ot+D*.02,1.66,2.92),P(e,.05,.07,.36,o,ot+D*.04,2.02,2.6);for(let pt of[2.62,1.58])P(e,.03,.14,.1,t.darkMetal,ot+D*.01,pt,2.9);P(e,.05,.12,2.5,this.trimDark,ot+D*.02,1.34,1.72),P(e,.02,.1,.42,o,ot+D*.03,1.78,2.3);let Pt=new Mt(new ue(.68,.68,.1,22,1,!0,-.2,Math.PI+.4),new Nt({color:1645856,roughness:.95,side:Ne}));Pt.position.set(D*(s+.005),be,2.55),Pt.rotation.set(0,0,Math.PI/2),e.add(Pt);for(let[pt,Bt]of[[1,2.2],[.66,1.72]])P(e,.4,.06,.5,n.chrome?t.chrome:t.darkMetal,D*(s-.12),pt,Bt);if(n.mirrors==="aero")P(e,.34,.05,.06,o,D*(s+.16),3.2,3.16),P(e,.24,.62,.14,this.trimDark,D*(s+.34),2.9,3.16),ns(e,.2,.52,t.mirror,D*(s+.28),2.9,3.16,[0,D>0?Math.PI/2:-Math.PI/2,0]),P(e,.16,.2,.1,this.trimDark,D*(s+.3),2.48,3.14),ns(e,.13,.15,t.mirror,D*(s+.25),2.48,3.14,[0,D>0?Math.PI/2:-Math.PI/2,0]),P(e,.07,.07,.12,t.darkMetal,D*(s+.34),2.6,3.2);else{let pt=P(e,.46,.05,.05,t.darkMetal,D*(s+.2),3.28,3.24);pt.rotation.z=D*-.06,P(e,.09,.6,.24,this.trimDark,D*(s+.42),2.88,3.3),ns(e,.2,.5,t.mirror,D*(s+.37),2.88,3.3,[0,D>0?Math.PI/2:-Math.PI/2,0]),P(e,.07,.2,.18,this.trimDark,D*(s+.4),2.4,3.26),ns(e,.15,.16,t.mirror,D*(s+.36),2.4,3.26,[0,D>0?Math.PI/2:-Math.PI/2,0])}P(e,.5,.55,.04,this.trimDark,D*1.02,.34,1.66)}let $=j.front+.05,q=(D,ot,X,ut,xt="classic")=>{let Pt=xt==="heavy"?.07:.05,pt=xt==="modern"?o:n.chrome?t.chrome:t.darkMetal;P(e,D,Pt,.08,pt,0,X+ot/2,$),P(e,D,Pt,.08,pt,0,X-ot/2,$),P(e,Pt,ot,.08,pt,-D/2,X,$),P(e,Pt,ot,.08,pt,D/2,X,$),P(e,D-2*Pt,ot-2*Pt,.04,this.trimDark,0,X,$+.03);let Bt=ot-2*Pt-.1;for(let de=0;de<ut;de++){let Gt=X+Bt/2-(ut===1?0:de*Bt/(ut-1));P(e,D-2*Pt-.04,xt==="heavy"?.06:.04,.03,pt,0,Gt,$-.02)}};if(n.grille==="heavy")P(e,2.2,.9,.1,this.trimDark,0,1.66,$-.04),q(1.7,.72,1.68,5,"heavy"),P(e,2.2,.05,.08,t.chrome,0,2.14,$-.02);else if(n.grille==="modern"){q(1.5,.6,1.68,4,"modern");for(let D of[-1,1])P(e,.3,.62,.06,t.darkMetal,D*.9,1.68,$-.02)}else{P(e,2.06,.52,.08,this.trimDark,0,1.62,$-.03);for(let D=0;D<3;D++)P(e,2,.05,.1,o,0,1.5+D*.15,$)}let it=new Mt(new ue(.13,.13,.05,20),t.chrome);it.rotation.x=Math.PI/2,it.position.set(0,n.grille==="heavy"?2:1.42,$+.08),e.add(it);let Z=new Mt(new ue(.09,.09,.02,20),c);Z.rotation.x=Math.PI/2,Z.position.set(0,it.position.y,$+.11),e.add(Z);let at=(D,ot,X,ut,xt)=>(P(e,ut,xt,.06,t.chrome,D,ot,X),P(e,ut*.9,xt*.86,.03,this.headlightMat,D,ot,X+.04));for(let D of[-1,1])if(n.lights==="led"){P(e,.62,.2,.06,this.trimDark,D*.8,1.2,$+.02),P(e,.58,.05,.03,this.headlightMat,D*.8,1.26,$+.06);let ot=new Mt(new ue(.07,.07,.04,18),this.headlightMat);ot.rotation.x=Math.PI/2,ot.position.set(D*.8,1.13,$+.07),e.add(ot),P(e,.3,.04,.03,D<0?this.indicatorMatR:this.indicatorMatL,D*.95,1.06,$+.07)}else if(n.lights==="projector"){P(e,.6,.28,.06,this.trimDark,D*.8,1.2,$+.02);for(let ot of[-.14,.14]){let X=new Mt(new ue(.075,.075,.04,18),this.headlightMat);X.rotation.x=Math.PI/2,X.position.set(D*.8+ot,1.24,$+.07),e.add(X)}P(e,.34,.05,.03,D<0?this.indicatorMatR:this.indicatorMatL,D*.9,1.05,$+.07)}else if(n.lights==="quad"){for(let ot of[-.16,.16]){let X=new Mt(new ue(.1,.1,.05,18),t.chrome);X.rotation.x=Math.PI/2,X.position.set(D*.78+ot,1.24,$+.05),e.add(X);let ut=new Mt(new ue(.075,.075,.03,18),this.headlightMat);ut.rotation.x=Math.PI/2,ut.position.set(D*.78+ot,1.24,$+.08),e.add(ut)}P(e,.3,.06,.03,D<0?this.indicatorMatR:this.indicatorMatL,D*.95,1.04,$+.07)}else{at(D*.8,1.2,$+.02,.6,.26);let ot=P(e,.22,.1,.06,D<0?this.indicatorMatR:this.indicatorMatL,D*1.12,1.12,$+.04);(D<0?this.indicatorLights.left:this.indicatorLights.right).push(ot)}n.led&&P(e,2.1,.04,.03,this.headlightMat,0,1.08,$+.06);let gt=n.bumper==="chrome"?t.chrome:n.bumper==="steel"?t.darkMetal:this.paintDark;P(e,2.52,.44,.34,gt,0,.98,j.front+.18),P(e,2.3,.1,.1,t.darkMetal,0,.78,j.front+.34),P(e,.52,.13,.02,t.whiteLine,0,1,j.front+.36);for(let D of[-1,1]){P(e,.42,.03,.2,t.darkMetal,D*.92,1.21,j.front+.12);let ot=new Mt(new ue(.055,.055,.03,16),this.headlightMat);ot.rotation.x=Math.PI/2,ot.position.set(D*.94,.86,j.front+.36),e.add(ot),P(e,.09,.13,.07,t.darkMetal,D*.38,.72,j.front+.34),P(e,.3,.4,.36,gt,D*1.18,.98,j.front+.12)}if(n.exhaust==="stack")for(let D of[-1,1])ke(e,.075,.075,2.5,t.chrome,D*1.16,2.35,-.5,"y",14),P(e,.2,2.1,.06,t.darkMetal,D*1.06,2.4,-.5),ke(e,.09,.075,.12,t.darkMetal,D*1.16,3.62,-.5,"y",14);else ke(e,.09,.08,2.4,t.chrome,-1.18,1.9,-.66,"y",12),P(e,.2,2,.05,t.darkMetal,-1.08,1.9,-.66),P(e,.18,.12,.3,t.darkMetal,-1.18,3.12,-.66);for(let D of[-1,1]){for(let ot of f){let X=n.fenders==="paint"?this.paint:t.darkMetal,ut=new Mt(new ue(be+.1,be+.1,1.02,20,1,!0,0,Math.PI),X);ut.rotation.set(0,0,Math.PI/2),ut.position.set(D*.86,be,ot),ut.material.side=Ne,e.add(ut);let xt=new Mt(new nn(be+.1,.035,6,22,Math.PI),X);xt.rotation.set(Math.PI/2,0,0),xt.position.set(D*.86,be,ot),e.add(xt),P(e,1,.34,.03,this.trimDark,D*.86,be-.16,ot-(be+.09))}P(e,.5,.62,.04,this.trimDark,D*1.02,.36,Math.min(...f)-1.02)}for(let D of[-.9,.9]){let ot=P(e,.26,.18,.07,t.taillight,D,1.2,x-.04);this.brakeLights.push(ot);let X=P(e,.12,.1,.07,D<0?this.indicatorMatL:this.indicatorMatR,D+(D<0?.2:-.2),1.2,x-.04);(D<0?this.indicatorLights.left:this.indicatorLights.right).push(X)}P(e,2.3,.1,.12,this.trimDark,0,.9,x),P(e,.5,.12,.02,t.whiteLine,0,.76,x-.03);for(let D of[-1,1])P(e,.08,.16,.08,t.darkMetal,D*.5,1.14,x+.35);this.addWheels(e,{front:2.55,rear:f,width:1.02,steer:!0,rimMat:h})}buildTrailer(t,e){this.trailerGroup&&(this.trailerGroup.traverse(b=>{b.geometry&&b.geometry.dispose(),b.material&&b.material.__generated&&(b.material.map?.dispose?.(),b.material.dispose())}),this.root.remove(this.trailerGroup)),this.wheels=this.wheels.filter(b=>!b.userData.trailer),this.trailerWheels=[],this.brakeLights=this.brakeLights.filter(b=>!b.userData.trailer),this.indicatorLights={left:this.indicatorLights.left.filter(b=>!b.userData.trailer),right:this.indicatorLights.right.filter(b=>!b.userData.trailer)};let n=this.mats,s=this.trailerGroup=new Le;s.name="trailer";let r=gf[t]||gf.curtain,a=r.length,o=r.height,l=r.floor,c=-.9,h=c-a/2,u=c-a,d=l+o/2,f=1.27,x=this.look?.chrome===!1?n.darkMetal:n.chrome,_=(b,y,w=.8,v=null)=>{let m=new Nt({map:b,roughness:w,metalness:.06});m.__generated=!0;let T=b.clone();T.needsUpdate=!0,T.wrapS=gn,T.repeat.x=-1,T.offset.x=1;let I=new Nt({map:T,roughness:w,metalness:.06});I.__generated=!0;let R=new Nt({color:v?16777215:y,map:v||null,roughness:Math.min(1,w+.12)});v&&(R.__generated=!0);let U=new Nt({color:2764337,roughness:.95}),H=new Nt({color:new qt(y).multiplyScalar(.86),roughness:w+.05}),L=new Nt({color:new qt(y).multiplyScalar(.9),roughness:w+.04});return[m,I,R,U,H,L]},p=b=>{let y=new Mt(new Ze(f*2,o,a),b);return y.position.set(0,d,h),s.add(y),y},g=(b,y,w,v=.34)=>{for(let m=b;m>y;m-=v)P(s,2.58,.03,.03,x,0,w,m)};if(t==="tank"){let b=this.mats.chrome;ke(s,r.radius,r.radius,a-.5,b,0,r.axisY,h,"z",30),ke(s,r.radius,r.radius*.72,.3,b,0,r.axisY,h+a/2-.36,"z",30),ke(s,r.radius,r.radius*.72,.3,b,0,r.axisY,h-a/2+.36,"z",30);for(let w of[-4.2,-2,.2,2.4,4.6]){let v=new Mt(new nn(r.radius+.02,.025,6,28),n.darkMetal);v.rotation.y=Math.PI/2,v.position.set(0,r.axisY,h+w),s.add(v)}for(let w of[-3.6,.6,4.4])ke(s,.26,.26,.14,n.metal,0,r.axisY+r.radius-.02,h+w,"y",16),ke(s,.28,.24,.08,x,0,r.axisY+r.radius+.08,h+w,"y",16);for(let w=0;w<5;w++)P(s,.34,.03,.03,n.metal,0,1.7+w*.36,u+.55);for(let w of[-1,1])P(s,.03,1.9,.03,n.metal,w*.17,2.6,u+.55);ke(s,.1,.1,.5,x,0,1.32,h-1.6,"y",12),P(s,.5,.14,.5,n.darkMetal,0,1.2,h-1.6);let y=new Mt(new en(.8,.56),new Nt({map:this.labelTexture("ADR","33","#e8a72b"),roughness:.7}));y.position.set(0,1.95,u-.04),y.rotation.y=Math.PI,s.add(y);for(let w of[-1,1])P(s,.06,.16,a-3.2,x,w*1.2,1.05,h)}else if(t==="flatbed"){for(let w=0;w<11;w++)P(s,.22,.1,a,n.concrete,-1.1+w*.22,1.5,h);for(let w of[-1,1]){P(s,.09,.26,a,n.metal,w*1.24,1.66,h);for(let v=0;v<6;v++)P(s,.09,.62,.1,n.metal,w*1.22,1.96,c-1.2-v*2.3);for(let v=0;v<9;v++)P(s,.1,.1,.06,n.darkMetal,w*1.3,1.44,c-.8-v*1.5)}let b=new Nt({color:10127976,roughness:.92}),y=new Nt({color:2830130,roughness:.9});for(let w=0;w<7;w++)P(s,2.22,1.5,1.72,b,0,2.36,h+5.6-w*1.82),P(s,2.28,.05,.1,y,0,3.06,h+5.6-w*1.82)}else if(t==="container"){let b=ff(e,"#b8552f");b.repeat.set(1,1);let y=pf("#8a5236");y.repeat.set(3,1),p(_(b,12080431,.66,y));for(let w of[-1,1]){P(s,.1,.16,a,n.darkMetal,w*1.25,l+o-.04,h),P(s,.1,.14,a,n.darkMetal,w*1.25,l+.06,h);for(let v of[c-.1,u+.1])P(s,.18,.18,.18,n.darkMetal,w*1.22,l+.1,v),P(s,.18,.18,.18,n.darkMetal,w*1.22,l+o-.1,v)}P(s,2.6,.12,.1,n.darkMetal,0,l+o-.02,c+.02),P(s,2.6,.12,.1,n.darkMetal,0,l+o-.02,u-.02);for(let w of[-.66,-.22,.22,.66])ke(s,.03,.03,o-.3,n.darkMetal,w,d,u-.03,"y",8),P(s,.16,.05,.06,n.metal,w,d-.3,u-.05);P(s,2.56,.1,a,n.darkMetal,0,1.44,h)}else if(t==="log"){P(s,2.3,.16,a,n.darkMetal,0,1.5,h);for(let v of[5.2,1,-3.2,-6.6]){for(let m of[-1,1]){let T=P(s,.12,2.4,.12,n.metal,m*1.16,2.7,h+v);T.rotation.z=m*.07,P(s,.5,.1,.14,n.metal,m*1.05,3.9,h+v)}P(s,2.3,.1,.12,n.metal,0,1.6,h+v)}let b=new Nt({color:8215609,roughness:1}),y=new Nt({color:11702886,roughness:.9}),w=new ue(.3,.3,a-1.2,10);for(let v=0;v<3;v++)for(let m=0;m<3;m++){let T=new Mt(w,[b,y,y]);T.rotation.x=Math.PI/2,T.position.set((m-1)*.66,1.9+v*.58,h),s.add(T)}for(let v of[4.4,.2,-4])P(s,2.4,.03,.1,n.darkMetal,0,3.72,h+v)}else if(t==="tipper"){P(s,2.32,.12,a,n.darkMetal,0,l,h);let b=1.06,y=new Mt(new ue(b,b,a-.2,26,1,!0,-Math.PI/2,Math.PI),this.paintDark);y.rotation.x=Math.PI/2,y.position.set(0,l+b,h),y.material.side=Ne,s.add(y);for(let v of[-1,1])P(s,.1,.12,a-.2,n.metal,v*b,l+b,h);for(let v of[-1,1])for(let m=0;m<5;m++){let T=c-1.2-m*(a-2.2)/4;P(s,.06,.16,a-1.6,n.darkMetal,v*1.24,l+.34,h),P(s,.05,.5,.14,n.metal,v*1.24,l+.3,T)}P(s,2.3,1.5,.1,this.paintDark,0,l+.78,c-.14),P(s,2.3,1.3,.1,this.paintDark,0,l+.68,u+.12);for(let v of[-1,1])P(s,.14,1.35,.16,n.darkMetal,v*1.16,l+.68,u+.12);ke(s,.13,.13,2.4,n.metal,0,1,c-2.2,"z",12),P(s,.34,.2,.5,n.darkMetal,0,1.05,c-1.05);let w=new Nt({color:10130568,roughness:1,flatShading:!0});for(let v=0;v<7;v++){let m=new Mt(new Ei(1-v*.03,.5,7),w);m.position.set(v%2?.14:-.12,l+b+.06,c-1.5-v*1.55),m.rotation.y=v,s.add(m)}for(let v=0;v<4;v++)P(s,.3,.03,.03,n.metal,0,1.6+v*.3,c-.42);for(let v of[-1,1])P(s,.03,1.1,.03,n.metal,v*.15,2,c-.42)}else if(t==="lowboy"){P(s,2.2,.2,3.4,n.darkMetal,0,1.28,c-1.7),P(s,2.06,.16,a-4,n.darkMetal,0,.95,u+5.3);for(let m of[-1,1])P(s,.1,.2,a-4,n.metal,m*1.06,.95,u+5.3),P(s,.14,.14,a-4.2,n.darkMetal,m*1.12,1.02,u+5.3);for(let m=u+3.6;m<c-3.6;m+=.55)P(s,2,.05,.1,n.metal,0,1,m);let b=P(s,1.9,.1,1.7,n.darkMetal,0,.72,u+.95);b.rotation.x=.16;for(let m of[-1,1])P(s,.1,.3,1.7,n.metal,m*1,.9,u+.95);let y=new Nt({color:13214247,roughness:.55,metalness:.25}),w=new Nt({color:2764080,roughness:.95});for(let m of[-1,1]){P(s,.5,.5,4.4,w,m*.82,1.35,h+.4);for(let T=0;T<5;T++){let I=new Mt(new ue(.2,.2,.52,12),n.darkMetal);I.rotation.z=Math.PI/2,I.position.set(m*.82,1.2,h-1.4+T*.95),s.add(I)}}P(s,1.9,.6,3,y,0,1.9,h+.8),P(s,1.1,.9,1,y,-.2,2.6,h+1.6),P(s,1,.5,.04,n.glass,-.2,2.75,h+2.08),ke(s,.09,.09,2.2,y,.55,2.7,h-.4,"y",8),P(s,.5,.12,2.4,y,.55,3.7,h-1.3);let v=P(s,1.2,.7,.9,n.darkMetal,.55,3.1,h-2.5);v.rotation.x=.25,P(s,1.5,.5,.16,n.darkMetal,0,1.4,h+3)}else if(t==="fridge"){let b=wh(e,"#eef1f0");b.repeat.set(1,1),p(_(b,15659504,.44)),P(s,1.6,.9,.42,n.metal,0,l+o-.55,c+.05),P(s,1.3,.62,.05,n.darkMetal,0,l+o-.55,c+.27);for(let y of[-.32,.32]){let w=new Mt(new nn(.18,.02,6,14),n.metal);w.position.set(y,l+o-.55,c+.3),s.add(w)}P(s,.5,.4,.3,n.metal,-.9,1.05,c-.2),ke(s,.03,.03,1.2,n.darkMetal,-1.22,1.3,c-.7,"y",6);for(let y of[-1,1])P(s,.05,.1,a-.2,n.darkMetal,y*1.29,l+.12,h),P(s,.05,.1,a-.2,n.darkMetal,y*1.29,l+o-.12,h);for(let y of[-1,1])for(let w of[l+.3,l+o-.3])P(s,.04,.05,a-.4,x,y*1.3,w,h)}else{let b=wh(e,"#eae6d9");b.repeat.set(1,1),p(_(b,15394521,.88));for(let y=0;y<Math.round(a/1.1);y++)P(s,2.5,.045,.05,n.darkMetal,0,l+o-.02,c-.5-y*1.1);for(let y=0;y<Math.round(a/1.8);y++)P(s,2.555,.03,.04,x,0,1.62,c-.8-y*1.8);for(let y=0;y<Math.round(a/2.2);y++)for(let w of[-1,1])P(s,.04,.5,.06,x,w*1.28,1.72,c-1.1-y*2.2)}P(s,2.18,.16,a-.5,n.darkMetal,0,1.34,h);for(let b of[-1,1])P(s,.12,.26,a-.7,n.darkMetal,b*.42,1.2,h);for(let b=c-.7;b>u+.6;b-=1.1)P(s,.86,.1,.1,n.darkMetal,0,1.18,b);if(t!=="flatbed"&&t!=="log"&&t!=="lowboy"&&t!=="tipper")for(let b of[-1,1]){P(s,.06,.12,3.6,n.metal,b*1.26,.72,h+1.2);for(let y of[2.9,.4])P(s,.06,.42,.06,n.metal,b*1.26,.94,h+y)}for(let b of[-1,1])ke(s,.07,.07,.95,n.metal,b*.72,.62,c-3.1,"y",10),P(s,.3,.06,.3,n.darkMetal,b*.72,.14,c-3.1),P(s,.12,.2,.12,n.darkMetal,b*.72,1.18,c-3.1);if(P(s,1.1,.18,1.4,n.darkMetal,0,1.3,c-.55),ke(s,.06,.06,.16,x,0,1.18,c-.2,"y",10),P(s,.62,.36,.9,n.darkMetal,1,.98,c-4.2),t!=="flatbed"&&t!=="log"&&t!=="tank"&&t!=="lowboy"&&t!=="tipper"){let b=df(e,t==="container"?"#a94f2c":t==="fridge"?"#dfe3e2":"#4d6672"),y=new Nt({map:b,roughness:.72,metalness:.04});y.__generated=!0;let w=new Mt(new en(f*2-.06,o-.06),y);w.position.set(0,d,u-.012),w.rotation.y=Math.PI,s.add(w),P(s,2.5,.08,.06,x,0,1.52,u-.03);for(let v of[-1.2,1.2])for(let m of[l+.4,d,l+o-.4])P(s,.12,.1,.1,n.darkMetal,v,m,u-.06)}P(s,2.44,.12,.14,this.trimDark,0,.86,u-.02),P(s,2.3,.06,.06,n.metal,0,.7,u+.02);for(let b of[-.92,-.56,.56,.92]){let y=P(s,.22,.18,.07,n.taillight,b,1.06,u-.06);y.userData.trailer=!0,this.brakeLights.push(y)}for(let b of[-1,1]){let y=P(s,.14,.26,.07,b<0?this.indicatorMatL:this.indicatorMatR,b,1.06,u-.06);y.userData.trailer=!0,(b<0?this.indicatorLights.left:this.indicatorLights.right).push(y),P(s,.62,.5,.04,this.trimDark,b*1.02,.6,u+1.15);for(let w=1;w<=4;w++)P(s,.05,.08,.14,n.lamp,b*1.28,1.2,c-a*w/5)}P(s,.5,.12,.02,n.whiteLine,1,.78,u-.07);for(let b of[-1,1])P(s,.02,.06,a-1.2,n.whiteLine,b*1.285,1.05,h);P(s,1.1,.18,1.4,n.darkMetal,0,1.3,c-.6);let S=new Le;s.add(S),this.addWheels(S,{front:0,rear:[u+2.1,u+3.5],width:1.02,steer:!1,trailer:!0,rimMat:this.look?.wheels==="alu"?this.mats.chrome:null});for(let b of[-1,1])for(let y of[u+2.1,u+3.5]){let w=new Mt(new ue(be+.12,be+.12,1,18,1,!0,0,Math.PI),this.trimDark);w.rotation.set(0,0,Math.PI/2),w.position.set(b*.86,be,y),w.material=this.trimDark,s.add(w)}this.root.add(s),this.shadowOn=this.shadowOn!==!1,oa(s,[...this.trailerWheels]),this.applyShadowFlags(this.shadowOn)}applyShadowFlags(t=!0){let e=this.interior;this.root.traverse(n=>{if(!n.isMesh)return;let s=!1,r=n;for(;r;){if(r===e){s=!0;break}r=r.parent}let a=this.glazing&&this.glazing.includes(n);n.castShadow=t&&!s&&!a,n.receiveShadow=t})}labelTexture(t,e,n){let s=document.createElement("canvas");s.width=128,s.height=96;let r=s.getContext("2d");r.fillStyle=n,r.fillRect(0,0,128,96),r.strokeStyle="#1a1a1a",r.lineWidth=4,r.strokeRect(2,2,124,92),r.fillStyle="#1a1a1a",r.textAlign="center",r.font="bold 20px system-ui, Arial",r.fillText(t,64,32),r.font="bold 40px system-ui, Arial",r.fillText(e,64,76);let a=new wn(s);return a.colorSpace=Ie,a}leatherTexture(){if(this._leatherTex)return this._leatherTex;let t=document.createElement("canvas");t.width=256,t.height=256;let e=t.getContext("2d");e.fillStyle="#2f343a",e.fillRect(0,0,256,256);for(let s=0;s<6400;s++){let r=Math.random()*256,a=Math.random()*256,o=34+Math.random()*40;e.fillStyle=`rgba(${o},${o+3},${o+6},${.22+Math.random()*.4})`,e.fillRect(r,a,1.3+Math.random(),1.3+Math.random())}e.strokeStyle="rgba(206, 214, 219, 0.9)",e.lineWidth=2,e.setLineDash([7,5]),e.beginPath(),e.moveTo(0,20),e.lineTo(256,20),e.stroke(),e.beginPath(),e.moveTo(0,236),e.lineTo(256,236),e.stroke();let n=new wn(t);return n.wrapS=gn,n.wrapT=gn,n.repeat.set(3,1),n.colorSpace=Ie,this._leatherTex=n,n}leatherBumpTexture(){return this._leatherBump?this._leatherBump:(this._leatherBump=Ue("wheel-leather-bump",256,256,(t,e,n)=>{t.fillStyle="#808080",t.fillRect(0,0,e,n);for(let s=0;s<9e3;s++){let r=96+Math.floor(Math.random()*64);t.fillStyle=`rgb(${r},${r},${r})`,t.fillRect(Math.random()*e,Math.random()*n,1.6,1.6)}t.strokeStyle="rgba(64,64,64,0.5)",t.lineWidth=1;for(let s=0;s<120;s++){let r=Math.random()*e,a=Math.random()*n;t.beginPath(),t.moveTo(r,a),t.lineTo(r+3+Math.random()*6,a+(Math.random()-.5)*4),t.stroke()}},{srgb:!1,repeat:[3,1]}),this._leatherBump)}badgeTexture(){return Ue("wheel-badge",256,256,(t,e,n)=>{let s=t.createRadialGradient(e*.38,n*.32,10,e*.5,n*.52,e*.62);s.addColorStop(0,"#4b565e"),s.addColorStop(.55,"#232b31"),s.addColorStop(1,"#0d1215"),t.fillStyle=s,t.beginPath(),t.arc(e/2,n/2,e*.5,0,Math.PI*2),t.fill(),t.strokeStyle="#cfd8dd",t.lineWidth=9,t.beginPath(),t.arc(e/2,n/2,e*.44,0,Math.PI*2),t.stroke(),t.fillStyle="#e9eff3",t.beginPath(),t.moveTo(e/2,n*.2),t.lineTo(e*.63,n*.56),t.lineTo(e*.55,n*.56),t.lineTo(e/2,n*.4),t.lineTo(e*.45,n*.56),t.lineTo(e*.37,n*.56),t.closePath(),t.fill(),t.fillRect(e*.44,n*.48,e*.12,n*.03),t.font="bold 26px system-ui, Arial",t.textAlign="center",t.fillStyle="#cdd7dc",t.fillText("AURIGA",e/2,n*.75)})}buildInterior(){let t=this.mats,e=this.interior=new Le;e.scale.x=-1,this.root.add(e),this.eye=new B(rn.x,rn.y,rn.z),this.glazing=this.glazing||[],this.wipers=this.wipers||[];let n="int-v4",s=(O,z,nt,Q,At=256,Tt=[3,2])=>{let Ut=Ue(n+O,At,At,(zt,Jt,N)=>{zt.fillStyle=z,zt.fillRect(0,0,Jt,N);let ve=Je(Q);for(let ee=0;ee<6200;ee++)zt.fillStyle=nt[Math.floor(ve()*nt.length)],zt.globalAlpha=.05+ve()*.15,zt.fillRect(ve()*Jt,ve()*N,1+ve()*2,1+ve()*2);zt.globalAlpha=1});return Ut.repeat.set(Tt[0],Tt[1]),Ut},r=s("dash","#4a545c",["#424b53","#535d65","#3a434a"],5),a=s("fabric","#6b7379",["#61696f","#767e84","#585f65"],9,256,[4,4]),o=s("head","#92999e",["#878e93","#9da4a9","#7d8489"],13,256,[4,4]),l=s("carpet","#232a2f",["#1d2429","#2a3136","#181f24"],11,128,[4,4]),c=(O,z={})=>new Nt({color:z.color??16777215,map:O??null,roughness:z.roughness??.92,metalness:z.metalness??0,emissive:z.emissive??790547,emissiveIntensity:z.emissiveIntensity??1,envMapIntensity:z.envMapIntensity??.35,side:Ne}),h=c(r,{color:12173509,roughness:.92}),u=c(r,{color:6121069,roughness:.99}),d=c(a,{color:8884117,roughness:.97}),f=c(o,{color:9673376,roughness:.98}),x=c(l,{color:9080981,roughness:1}),_=c(a,{color:7239292,roughness:.85}),p=c(null,{color:10726577,roughness:.3,metalness:.72}),g=c(null,{color:1909544,roughness:.55}),S=c(null,{color:1185306,roughness:.62}),b=c(r,{color:8357773,roughness:.95}),y=j.width/2,w=(j.front+j.rear)/2,v=new Ri(16770756,4.6,7,2);v.position.set(.05,3.12,1.55),e.add(v);let m=new Ri(12572648,2.1,4,2);m.position.set(.1,2.22,2.55),e.add(m);let T=new Ri(11126492,1.5,5,2);T.position.set(.2,2.6,.3),e.add(T),P(e,j.width-.08,.06,3.94,x,0,j.floor+.02,w-.1),P(e,j.width-.08,.05,3.94,f,0,j.roof-.06,w-.1),P(e,j.width-.12,2.1,.06,f,0,2.4,j.rear+.2);for(let O of[-1,1])P(e,.07,.76,3.7,d,O*(y-.07),(j.floor+j.sill)/2+.02,1.45),P(e,.07,.24,3.7,f,O*(y-.07),j.roof-.18,1.45),P(e,.07,.1,2.9,g,O*(y-.09),j.sill+.04,1.6);let I=j.windshieldTop-j.windshieldBottom,R=-Math.atan2(j.windshieldZ-(j.front-.06),I);for(let O of[-1,1])P(e,.08,1.36,.56,d,O*(y-.06),2.72,3.16),P(e,.08,1.36,.13,d,O*(y-.06),2.72,1.51),P(e,.08,2.12,.62,d,O*(y-.06),2.4,.28),P(e,.08,.1,1.45,d,O*(y-.06),3.36,1.9),P(e,.08,.1,1.45,d,O*(y-.06),2.13,1.9),P(e,.05,.34,.05,p,O*(y-.16),2.72,2.98),P(e,.12,1.52,.26,d,O*(y-.09),2.72,2.9),P(e,.16,.09,1.1,g,O*(y-.2),j.sill+.06,1.35),P(e,.18,.05,1.12,d,O*(y-.2),j.sill+.12,1.35),P(e,.12,.03,.3,p,O*(y-.19),j.sill+.15,1.55),P(e,.07,.05,.34,p,O*(y-.16),j.sill-.14,2.32),P(e,.1,1.4,.12,d,O*(y-.05),2.74,2.72);for(let O of[-1,1])P(e,.17,I+.16,.22,d,O*(y-.1),j.windshieldTop-I/2,j.windshieldZ-.06,[R,0,0]),P(e,.08,I+.24,.34,d,O*(y-.04),j.windshieldTop-I/2,j.windshieldZ-.16,[R,0,0]),P(e,.15,.5,.08,d,O*(y-.1),j.windshieldBottom-.24,j.front-.22,[R,0,0]);P(e,j.width-.1,.12,.2,f,0,j.windshieldTop-.02,j.windshieldZ-.12,[R,0,0]);for(let O of[-.54,.54])P(e,.8,.03,.34,g,O,j.windshieldTop+.11,j.windshieldZ-.2,[R+.08,0,0]),P(e,.06,.05,.07,p,O+.42,j.windshieldTop+.1,j.windshieldZ-.18);P(e,.26,.02,.12,c(null,{color:16774104,roughness:.4,emissive:16771517,emissiveIntensity:.9}),0,j.roof-.1,2.3);let U=[[2.52,1.08],[2.56,1.42],[2.64,1.66],[2.78,1.82],[3,1.9],[3.22,1.9],[3.34,1.84]];for(let O=0;O<U.length-1;O++){let z=U[O][0],nt=U[O][1],Q=U[O+1][0],At=U[O+1][1],Tt=Math.hypot(Q-z,At-nt),Ut=-Math.atan2(At-nt,Q-z);P(e,j.width-.1,.08,Tt+.02,O>=3?u:h,0,(nt+At)/2,(z+Q)/2,[Ut,0,0])}for(let O=0;O<26;O++)P(e,.03,.012,.1,g,-1.05+O*.084,1.912,3.18,[-.03,0,0]);for(let O=0;O<30;O++)P(e,.028,.012,.012,c(null,{color:12173766,roughness:.7}),-1.12+O*.077,1.9,2.93,[-.03,0,0]);P(e,j.width-.1,.05,.5,u,0,1.9,3.06,[-.03,0,0]),P(e,j.width-.14,.045,.06,u,0,1.925,3.32),P(e,j.width-.12,.02,.025,p,0,1.72,2.62),P(e,j.width-.12,.02,.025,p,0,1.845,3.28),P(e,j.width-.12,.36,.5,b,0,1.22,2.72),P(e,.62,.26,.03,h,.66,1.2,2.48),P(e,.2,.025,.04,p,.66,1.29,2.5),P(e,.42,.5,1.2,b,.02,1.48,2),P(e,.44,.05,1.22,h,.02,1.75,2,[-.03,0,0]);for(let O of[-1,1]){let z=rn.x+O*.56;P(e,.26,.14,.05,g,z,1.84,2.66);for(let nt=0;nt<4;nt++)P(e,.2,.014,.018,c(null,{color:2830904,roughness:.5,metalness:.35}),z,1.795+nt*.028,2.635);P(e,.27,.012,.02,p,z,1.905,2.64)}let H=(O,z,nt,Q,At,Tt)=>{let Ut=new Le;Ut.position.set(Q,At,Tt),Ut.up.set(0,1,0),Ut.lookAt(this.eye);let zt=new Mt(new Ze(O+.04,z+.035,.03),g);zt.position.z=-.025,Ut.add(zt);let Jt=new Mt(new en(O,z),nt);return Jt.position.z=.004,Ut.add(Jt),e.add(Ut),Jt};P(e,.66,.045,.3,u,rn.x,2.16,2.82,[.16,0,0]);for(let O of[-1,1])P(e,.04,.1,.22,h,rn.x+O*.33,2.1,2.78);this.dashCanvas=document.createElement("canvas"),this.dashCanvas.width=512,this.dashCanvas.height=256,this.dashTex=new wn(this.dashCanvas),this.dashTex.colorSpace=Ie,this.dashTex.wrapS=gn,this.dashTex.repeat.x=-1,this.dashTex.offset.x=1,this.dashScreen=H(.5,.25,new _n({map:this.dashTex,side:Ne}),rn.x,2,2.78);let L=rn.x+.86;P(e,.44,.34,.26,h,L,1.82,2.92,[.02,-.1,0]),P(e,.4,.04,.2,u,L,1.99,2.9,[.02,-.1,0]);for(let O of[-.15,.15]){P(e,.16,.1,.04,g,L+O,1.99,2.78);for(let z=0;z<3;z++)P(e,.13,.009,.016,c(null,{color:2830904,roughness:.5,metalness:.35}),L+O,1.966+z*.024,2.755)}this.navCanvas=document.createElement("canvas"),this.navCanvas.width=384,this.navCanvas.height=240,this.navTex=new wn(this.navCanvas),this.navTex.colorSpace=Ie,this.navTex.wrapS=gn,this.navTex.repeat.x=-1,this.navTex.offset.x=1,this.navScreen=H(.32,.2,new _n({map:this.navTex,side:Ne}),L,1.9,2.66);for(let O=0;O<4;O++)P(e,.055,.022,.03,p,L-.11+O*.073,1.72,2.68);this.wheelPivot=new Le,this.wheelPivot.position.set(rn.x,2.05,1.96),this.wheelPivot.rotation.x=-.42;let k=-1,G=c(this.leatherTexture(),{color:14673128,roughness:.66,metalness:.04});G.bumpMap=this.leatherBumpTexture(),G.bumpScale=.9;let $=c(null,{color:14078141,roughness:.6}),q=c(null,{color:13095126,roughness:.16,metalness:.95}),it=c(null,{color:10134699,roughness:.36,metalness:.88}),Z=c(null,{color:1382685,roughness:.5,metalness:.22}),at=c(null,{color:2830904,roughness:.42,metalness:.32}),gt=.268,D=new Mt(new nn(gt,.03,14,88),G);D.scale.z=.92,this.wheelPivot.add(D);let ot=new Mt(new nn(gt,.034,12,36,Math.PI*.55),G);ot.rotation.z=3.85,this.wheelPivot.add(ot);for(let O of[-1,1]){let z=new Mt(new Gr(.036,12,10),G);z.position.set(O*.152,.221,.002),z.rotation.z=Math.atan2(.221,O*.152)-Math.PI/2,z.scale.set(1.5,.82,.86),this.wheelPivot.add(z)}for(let[O,z]of[[.2395,.0038],[.2965,.0026]]){let nt=new Mt(new nn(O,z,8,84),q);nt.position.z=k*.004,this.wheelPivot.add(nt)}{let O=new Ze(.011,.0035,.0055),z=112,nt=new Ls(O,$,z),Q=new $e;for(let At=0;At<2;At++){let Tt=At?.2885:.2475;for(let Ut=0;Ut<56;Ut++){let zt=Ut/56*Math.PI*2;Q.position.set(Math.cos(zt)*Tt,Math.sin(zt)*Tt,k*(At?.016:.02)),Q.rotation.set(0,0,zt),Q.updateMatrix(),nt.setMatrixAt(At*56+Ut,Q.matrix)}}nt.instanceMatrix.needsUpdate=!0,this.wheelPivot.add(nt)}let X=new Mt(new Ze(.026,.0075,.012),c(null,{color:14274473,roughness:.5}));X.position.set(0,gt+.003,k*.02),this.wheelPivot.add(X);for(let O of[-1,1]){let z=new Mt(new ue(.017,.031,.19,8),Z);z.rotation.z=Math.PI/2,z.position.set(O*.135,-.002,k*.004),this.wheelPivot.add(z);let nt=new Mt(new Ze(.15,.005,.012),it);nt.position.set(O*.14,.019,k*.014),this.wheelPivot.add(nt);let Q=new Mt(new Pr(.023,.058,4,10),at);Q.rotation.z=Math.PI/2,Q.scale.set(1,1,.6),Q.position.set(O*.148,.002,k*.028),this.wheelPivot.add(Q);let At=new Mt(new ue(.011,.011,.008,12),it);At.rotation.x=Math.PI/2,At.position.set(O*.148,.027,k*.044),this.wheelPivot.add(At)}{let O=new Ze(.019,.011,.006),z=c(null,{color:16777215,roughness:.45,metalness:.3}),nt=new Ls(O,z,12),Q=new $e,At=new qt,Tt=0;for(let Ut of[-1,1])for(let zt=0;zt<2;zt++)for(let Jt=0;Jt<3;Jt++){Q.position.set(Ut*.148+(Jt-1)*.021,.013-zt*.021,k*.045),Q.updateMatrix(),nt.setMatrixAt(Tt,Q.matrix);let N=zt===0&&Jt===0;At.setHex(N?8837568:zt?3818058:5397862),nt.setColorAt(Tt,At),Tt++}nt.instanceMatrix.needsUpdate=!0,nt.instanceColor&&(nt.instanceColor.needsUpdate=!0),this.wheelPivot.add(nt)}let ut=new Mt(new ue(.016,.026,.19,6),Z);ut.position.set(0,-.14,k*.003),this.wheelPivot.add(ut);let xt=new Mt(new ue(.082,.094,.052,28),Z);xt.rotation.x=Math.PI/2,xt.position.z=k*.012,this.wheelPivot.add(xt);let Pt=new Mt(new nn(.084,.005,8,40),q);Pt.position.z=k*.038,this.wheelPivot.add(Pt);let pt=new Mt(new ue(.062,.068,.03,28),c(null,{color:2041130,roughness:.62}));pt.rotation.x=Math.PI/2,pt.position.z=k*.042,this.wheelPivot.add(pt);let Bt=new Mt(new qi(.032,28),c(this.badgeTexture(),{roughness:.3,metalness:.6}));Bt.position.z=k*.058,Bt.rotation.y=Math.PI,this.wheelPivot.add(Bt);for(let O=0;O<3;O++){let z=O*(Math.PI*2/3)+.4,nt=new Mt(new ue(.005,.005,.004,8),it);nt.rotation.x=Math.PI/2,nt.position.set(Math.cos(z)*.073,Math.sin(z)*.073,k*.038),this.wheelPivot.add(nt)}e.add(this.wheelPivot);let de=new Mt(new ue(.05,.08,.68,18),Z);de.position.set(rn.x,1.9,2.26),de.rotation.x=Math.PI/2-.42,this.wheelColumn=de,e.add(de);let Gt=new Mt(new nn(.062,.008,8,28),it);Gt.position.set(rn.x,2,2.06),Gt.rotation.x=-.34,e.add(Gt);let jt=new Mt(new ue(.105,.128,.26,20),p);jt.rotation.x=Math.PI/2-.42,jt.scale.set(1,1,.82),jt.position.set(rn.x,1.94,2.3),e.add(jt),this.stalks=[];for(let O of[-1,1]){let z=new Le;z.position.set(rn.x+O*.115,1.97,2.22);let nt=new Mt(new ue(.01,.013,.17,8),Z);nt.rotation.z=Math.PI/2,nt.rotation.y=O*.15,nt.position.x=O*.06,z.add(nt);let Q=new Mt(new ue(.016,.016,.028,10),it);Q.rotation.z=Math.PI/2,Q.position.x=O*.02,z.add(Q);let At=new Mt(new ue(.016,.013,.034,12),c(null,{color:2830646,roughness:.45}));At.rotation.z=Math.PI/2,At.position.x=O*.148,z.add(At);let Tt=new Mt(new qi(.012,10),c(null,{color:O<0?14726234:8365784,roughness:.5,emissive:O<0?3811850:662058,emissiveIntensity:1}));Tt.rotation.y=O*Math.PI/2,Tt.position.x=O*.166,z.add(Tt),e.add(z),this.stalks.push(z)}this.indicatorStalk=0,this.stalkTick=0,this.wheelVibe=0;let oe=(O,z)=>{P(e,.56,.16,.62,_,O,1.58,z),P(e,.1,.5,.58,_,O-.28,1.82,z,[0,0,.1]),P(e,.1,.5,.58,_,O+.28,1.82,z,[0,0,-.1]),P(e,.52,.66,.14,_,O,1.98,z-.36,[.1,0,0]),P(e,.28,.2,.13,_,O,2.42,z-.4),P(e,.055,.055,.5,p,O,1.69,z+.3)};oe(rn.x,1),oe(.62,.86),P(e,.34,.24,.3,t.darkMetal,rn.x,1.4,1);for(let O of[-1,1]){let z=O*(y-.1);P(e,.1,.14,.8,d,z-O*.02,1.62,1.85),P(e,.06,.04,.3,p,z-O*.07,1.71,1.8),P(e,.04,.12,.24,g,z-O*.08,1.62,2.02);let nt=new Mt(new qi(.095,20),g);nt.position.set(z-O*.06,1.9,.72),nt.rotation.y=O>0?-Math.PI/2:Math.PI/2,e.add(nt),P(e,.05,.05,.12,p,z-O*.07,1.86,1.48),P(e,.08,.06,.42,g,z-O*.04,1.98,2.16)}let rt=O=>Ue(n+"mirror"+O,256,160,(z,nt,Q)=>{let At=z.createLinearGradient(0,0,0,Q*.58);At.addColorStop(0,"#8fb6d6"),At.addColorStop(1,"#c9d9e2"),z.fillStyle=At,z.fillRect(0,0,nt,Q*.6),z.fillStyle="#6d7f68",z.fillRect(0,Q*.5,nt,Q*.12);let Tt=z.createLinearGradient(0,Q*.58,0,Q);Tt.addColorStop(0,"#7d8386"),Tt.addColorStop(1,"#5b6165"),z.fillStyle=Tt,z.fillRect(0,Q*.58,nt,Q*.42),z.strokeStyle="rgba(238,238,232,0.85)";for(let Ut=0;Ut<3;Ut++){z.lineWidth=3+Ut*2;let zt=Q*.63+Ut*13,Jt=16+Ut*34;z.beginPath(),z.moveTo(nt*.5-Jt,zt),z.lineTo(nt*.5+Jt,zt+4),z.stroke()}z.fillStyle="#9aa2a4",z.fillRect(0,Q*.585,nt,5),z.fillStyle="#1f5d7a",z.fillRect(O>0?nt-20:0,Q*.34,20,Q*.66),z.fillStyle="rgba(255,255,255,0.18)",z.fillRect(O>0?nt-20:0,Q*.34,4,Q*.66)});for(let O of[-1,1]){let z=O*(y+.34);P(e,.13,.56,.24,g,z,2.62,2.62);let nt=rt(O);nt.repeat.x=-1,nt.offset.x=1;let Q=new Mt(new en(.21,.46),new _n({map:nt,side:Ne}));Q.position.set(z-O*.07,2.62,2.62),e.add(Q),Q.lookAt(this.eye);let At=new Mt(new en(.14,.1),new _n({map:rt(-O),side:Ne}));At.position.set(z-O*.06,2.32,2.62),e.add(At),At.lookAt(this.eye),P(e,.42,.035,.035,g,O*(y+.16),2.94,2.66),P(e,.035,.34,.035,g,O*(y+.32),2.78,2.66)}for(let O of[-1,1]){let z=new Le;z.position.set(O*.4,j.windshieldBottom+.02,j.windshieldZ+.12);let nt=new Mt(new Ze(.17,.014,.014),S);nt.position.x=O*.085,z.add(nt);let Q=new Mt(new Ze(.5,.018,.016),S);Q.position.set(O*.42,-.012,.008),z.add(Q),e.add(z),this.wipers.push(z)}this.cabinLight=new Ri(16773336,2.6,6.5,2),this.cabinLight.position.set(0,j.roof-.35,2.05),e.add(this.cabinLight),P(e,j.width-.3,.012,.012,c(null,{color:16763271,roughness:.5,emissive:16751932,emissiveIntensity:.5}),0,1.895,3.3,[-.03,0,0]),this.interiorVisible=!0,e.visible=!0,oa(e,[this.wheelPivot,...this.stalks||[]]),this.applyShadowFlags(this.shadowOn!==!1)}buildLights(){this.headlights=new Le,this.root.add(this.headlights);let t=new _n({color:16773312,transparent:!0,opacity:.09,depthWrite:!1});for(let e of[-.76,.76]){let n=new Mt(new Ei(2.4,28,14,1,!0),t);n.rotation.x=-Math.PI/2,n.position.set(e,1,17),this.headlights.add(n)}this.headlights.visible=!1,this.beamMat=t}applyModel(t,e=null){if(!t||t===this.modelId)return e!=null&&this.setPaint(e),!1;e!=null&&this.setPaint(e);let n=this.tractor,s=this.wheels.filter(r=>{let a=r;for(;a;){if(a===n)return!0;a=a.parent}return!1});return this.wheels=this.wheels.filter(r=>!s.includes(r)),this.frontWheels=[],n&&(n.traverse(r=>{r.isMesh&&r.geometry?.dispose?.()}),this.root.remove(n)),this.modelId=t,this.look=Cl(t),this.buildTractor(),oa(this.tractor,[...this.wheels,...this.glazing,...this.wipers]),this.applyShadowFlags(this.shadowOn!==!1),!0}setPaint(t){this.paint.color.setHex(t),this.paintDark.color.setHex(t).multiplyScalar(.55)}setNight(t,e){this.headlights.visible=!!e,this.beamMat.opacity=.04+(t||0)*.08,this.headlightMat.emissiveIntensity=e?2.4:.45,this.mats.lamp.emissiveIntensity=e?1.5:.5}setIndicator(t,e){let n=t<0?this.indicatorMatL:this.indicatorMatR;n.emissiveIntensity=e?2.6:.15}setIndicatorStalk(t){this.indicatorDir=t||0}setBrakeLights(t){for(let e of this.brakeLights)e.material.emissiveIntensity=t?2.4:.7}update(t,e,n={}){let{steer:s=0,trailerType:r,company:a}=n;r&&this.currentTrailer!==r+"|"+a&&(this.currentTrailer=r+"|"+a,this.buildTrailer(r,a||"NordTrans"));let o=Math.abs(t.speedKmh||0)/3.6/be*e;for(let h of this.wheels)h.rotation.x-=t.speedKmh<0?-o:o;let l=Math.max(-1,Math.min(1,(this.wheelAngle||0)/4.4));for(let h of this.frontWheels)h.rotation.y=l*.46;if(this.wheelPivot){let h=-s*4.6,u=Math.min(e,.05),d=(h-(this.wheelAngle||0))*118-(this.wheelVel||0)*15;this.wheelVel=(this.wheelVel||0)+d*u,this.wheelAngle=(this.wheelAngle||0)+this.wheelVel*u,this.wheelPivot.rotation.z=this.wheelAngle;let f=qs((t.rpm||700)/700,.8,2.2),x=performance.now()*.001;this.wheelPivot.position.y=2.05+Math.sin(x*47)*.0018*f,this.wheelPivot.position.x=rn.x+Math.cos(x*63)*.001*f,this.wheelColumn&&(this.wheelColumn.rotation.z=this.wheelAngle*.06)}if(this.stalks&&this.stalks.length){let h=this.indicatorDir?this.indicatorDir>0?.18:-.18:0,u=this.stalks[0];u.rotation.z+=(h-u.rotation.z)*Math.min(1,e*14);let d=this.stalks[1],f=(n.rain||0)>.15?.12:0;d.rotation.z+=(f-d.rotation.z)*Math.min(1,e*8)}let c=(n.rain||0)>.15;if(this.wipers.length){this.wiperPhase=(this.wiperPhase||0)+e*(c?4.2:0);let h=c?Math.abs(Math.sin(this.wiperPhase))*.72:0;this.wipers.forEach((u,d)=>u.rotation.z=(d===0?-1:1)*h)}this.dashAcc=(this.dashAcc||0)+e,this.dashAcc>.08&&(this.dashAcc=0,this.drawDash(t))}drawDash(t){let e=this.dashCanvas.getContext("2d"),n=this.dashCanvas.width,s=this.dashCanvas.height,r=e.createLinearGradient(0,0,0,s);r.addColorStop(0,"#243138"),r.addColorStop(1,"#0e161a"),e.fillStyle=r,e.fillRect(0,0,n,s),e.strokeStyle="rgba(130,165,175,0.35)",e.lineWidth=2,e.strokeRect(3,3,n-6,s-6);let a=(d,f,x,_,p,g,S,b,y,w=.85)=>{e.save(),e.translate(d,f);let v=Math.PI*.78,m=Math.PI*1.44;for(let R=0;R<=28;R++){let U=v+m*R/28,H=R%4===0,L=x-(H?11:6);e.strokeStyle=R/28>w?"#e2564a":H?"#cdd9df":"rgba(150,175,185,0.4)",e.lineWidth=H?3:2,e.beginPath(),e.moveTo(Math.cos(U)*L,Math.sin(U)*L),e.lineTo(Math.cos(U)*x,Math.sin(U)*x),e.stroke()}let T=qs((_||0)/p,0,1);e.lineCap="round",e.lineWidth=7,e.strokeStyle=b,e.beginPath(),e.arc(0,0,x-20,v,v+m*T),e.stroke(),e.lineCap="butt";let I=v+m*T;e.strokeStyle="#ff8f6b",e.lineWidth=3,e.beginPath(),e.moveTo(0,0),e.lineTo(Math.cos(I)*(x-26),Math.sin(I)*(x-26)),e.stroke(),e.fillStyle="#0b1114",e.globalAlpha=.55,e.beginPath(),e.arc(0,0,5,0,Math.PI*2),e.fill(),e.globalAlpha=1,e.textAlign="center",e.textBaseline="alphabetic",e.fillStyle="#eef7fa",e.font=`bold ${y}px system-ui, Arial`,e.fillText(String(Math.round(_||0)),0,22,x*1.4),e.fillStyle="#8ba0a8",e.font="bold 14px system-ui, Arial",e.fillText(g,0,44,x*1.3),e.fillStyle="rgba(165,190,200,0.75)",e.font="bold 11px system-ui, Arial",e.fillText(S,0,x*.66,x*1.4),e.restore()};a(118,112,84,t.speedKmh,125,"\u041A\u041C/\u0427","\u0421\u041A\u041E\u0420\u041E\u0421\u0422\u042C","#5fc8ef",40),a(394,112,84,t.rpm,2400,"\u041E\u0411/\u041C\u0418\u041D","\u041E\u0411\u041E\u0420\u041E\u0422\u042B","#f2c14e",34);let o=212,l=88;e.fillStyle="rgba(19,29,34,0.94)",e.roundRect?(e.beginPath(),e.roundRect(o,40,l,142,12),e.fill(),e.strokeStyle="rgba(120,150,160,0.26)",e.lineWidth=2,e.stroke()):e.fillRect(o,40,l,142);let c=o+l/2;e.textAlign="center",e.fillStyle="#8ba0a8",e.font="bold 11px system-ui, Arial",e.fillText("\u041F\u0415\u0420\u0415\u0414\u0410\u0427\u0410",c,60,l-12),e.fillStyle=t.autoGearbox===!1?"#7fe0a8":"#f2c14e",e.font="bold 52px system-ui, Arial",e.fillText(t.gear===-1?"R":t.gear===0?"N":String(t.gear||1),c,110,l-12);let h=qs((t.fuel||0)/480,0,1);e.fillStyle="rgba(120,150,160,0.24)",e.fillRect(o+14,126,l-28,7),e.fillStyle=h<.15?"#e2564a":"#7fe0a8",e.fillRect(o+14,126,(l-28)*h,7),e.fillStyle="#9fb2ba",e.font="bold 10px system-ui, Arial",e.fillText("\u0422\u041E\u041F\u041B\u0418\u0412\u041E "+Math.round(t.fuel||0)+" \u043B",c,148,l-10);let u=qs(((t.temp||80)-40)/80,0,1);e.fillStyle="rgba(120,150,160,0.24)",e.fillRect(o+14,156,l-28,7),e.fillStyle=(t.temp||0)>100?"#e2564a":"#5fc8ef",e.fillRect(o+14,156,(l-28)*u,7),e.fillStyle="#9fb2ba",e.font="bold 10px system-ui, Arial",e.fillText("\u041E\u0416 "+Math.round(t.temp||0)+"\xB0C",c,176,l-10),e.strokeStyle="rgba(110,140,150,0.16)",e.lineWidth=1,e.beginPath(),e.moveTo(16,198),e.lineTo(n-16,198),e.stroke(),e.textBaseline="middle",e.font="bold 15px system-ui, Arial",e.textAlign="left",e.fillStyle="#d7e6ea",e.fillText(t.clock!=null?hf(t.clock):"--:--",18,216,90),e.textAlign="center",e.fillStyle="#93a9b1",e.fillText(t.odometer!=null?Math.round(t.odometer).toLocaleString("ru-RU")+" \u041A\u041C":"\u2014",n/2,216,190),e.textAlign="right",e.fillStyle=t.cruise?"#7fe0a8":"#5d7078",e.fillText(t.cruise?"\u041A\u0420\u0423\u0418\u0417 "+Math.round(t.cruise):"\u041A\u0420\u0423\u0418\u0417 \u2014",n-18,216,150),e.textBaseline="alphabetic",this.dashTex.needsUpdate=!0}drawNav(t){let e=this.navCanvas.getContext("2d"),n=this.navCanvas.width,s=this.navCanvas.height,r=e.createLinearGradient(0,0,0,s);r.addColorStop(0,"#0d2027"),r.addColorStop(1,"#071114"),e.fillStyle=r,e.fillRect(0,0,n,s),e.strokeStyle="rgba(95,200,239,0.35)",e.lineWidth=3,e.strokeRect(6,6,n-12,s-12),e.textAlign="center",e.fillStyle="#5fc8ef",e.font="bold 22px system-ui, Arial",e.fillText(t.title||"\u041C\u0410\u0420\u0428\u0420\u0423\u0422",n/2,42,n-30),e.save(),e.translate(n/2,84),e.fillStyle="#5fc8ef",e.beginPath(),e.moveTo(0,-16),e.lineTo(16,4),e.lineTo(6,4),e.lineTo(6,18),e.lineTo(-6,18),e.lineTo(-6,4),e.lineTo(-16,4),e.closePath(),e.fill(),e.restore(),e.fillStyle="#f0f7f9",e.font="bold 46px system-ui, Arial",e.fillText(t.distance||"\u2014",n/2,170,n-30),e.fillStyle="#93a9b0",e.font="bold 20px system-ui, Arial",e.fillText(t.eta||"",n/2,198,n-30),t.sub&&(e.fillStyle="#f2c14e",e.font="bold 16px system-ui, Arial",e.fillText(t.sub,n/2,222,n-30)),this.navTex.needsUpdate=!0}setInteriorVisible(t){this.interiorVisible!==t&&(this.interiorVisible=t,this.interior.visible=t,this.windshield&&(this.windshield.visible=!t))}setPosition(t,e,n,s,r=0,a=0){this.root.position.set(t,e,n),this.root.rotation.set(r,s,a,"YXZ")}setTrailerAngle(t,e=0){this.trailerGroup&&this.trailerGroup.rotation.set(0,t,e,"YXZ")}dispose(){this.scene.remove(this.root)}};var Ll={title:"\u0413\u0420\u0423\u0417\u041E\u0412\u041E\u0419 \u0422\u0410\u0419\u041A\u0423\u041D: \u041B\u043E\u0433\u0438\u0441\u0442\u0438\u043A\u0430",version:"2.0.0",size:1200,spawn:[0,3,0],plots:[{id:1,name:"\u0411\u0410\u0417\u0410 01",position:[-105,0,85],side:1,accent:"#ffb347"},{id:2,name:"\u0411\u0410\u0417\u0410 02",position:[105,0,85],side:-1,accent:"#56d6c3"},{id:3,name:"\u0411\u0410\u0417\u0410 03",position:[-105,0,-85],side:1,accent:"#8ea9ff"},{id:4,name:"\u0411\u0410\u0417\u0410 04",position:[105,0,-85],side:-1,accent:"#f38b9a"}],supplier:{position:[-175,0,0],name:"\u041F\u041E\u0421\u0422\u0410\u0412\u0429\u0418\u041A",accent:"#56d6c3"},market:{position:[175,0,0],name:"\u0422\u041E\u0420\u0413\u041E\u0412\u042B\u0419 \u0425\u0410\u0411",accent:"#ffb347"},cities:[{id:"forest",name:"\u041B\u0435\u0441\u043D\u043E\u0439",position:[-400,0,-220],accent:"#68d6a0",role:"\u0414\u0435\u0440\u0435\u0432\u043E",resource:"wood"},{id:"steel",name:"\u0421\u0442\u0430\u043B\u044C\u0433\u0440\u0430\u0434",position:[0,0,-400],accent:"#89b9ed",role:"\u0421\u0442\u0430\u043B\u044C",resource:"steel"},{id:"port",name:"\u041F\u043E\u0440\u0442\u043E\u0432\u044B\u0439",position:[420,0,-170],accent:"#a79aff",role:"\u041F\u043B\u0430\u0441\u0442\u0438\u043A",resource:"plastic"},{id:"sun",name:"\u0421\u043E\u043B\u043D\u0435\u0447\u043D\u044B\u0439",position:[400,0,260],accent:"#ffb347",role:"\u041C\u0435\u0431\u0435\u043B\u044C \u0438 \u044D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u0438\u043A\u0430",product:"furniture"},{id:"east",name:"\u0412\u043E\u0441\u0442\u043E\u0447\u043D\u044B\u0439",position:[-420,0,260],accent:"#ff858d",role:"\u042F\u0449\u0438\u043A\u0438 \u0438 \u0434\u043E\u0441\u0442\u0430\u0432\u043A\u0430",product:"crates"},{id:"hub",name:"\u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u044B\u0439",position:[0,0,0],accent:"#56d6c3",role:"\u041B\u043E\u0433\u0438\u0441\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u0443\u0437\u0435\u043B",product:"electronics"}],roads:[{position:[0,0,0],size:[840,.18,18]},{position:[0,0,0],size:[18,.18,800]},{position:[-26,0,85],size:[52,.18,14]},{position:[26,0,85],size:[52,.18,14]},{position:[-26,0,-85],size:[52,.18,14]},{position:[26,0,-85],size:[52,.18,14]},{position:[-290,0,-110],size:[260,.18,18]},{position:[-400,0,-165],size:[18,.18,110]},{position:[-175,0,-55],size:[18,.18,110]},{position:[210,0,-285],size:[420,.18,18]},{position:[420,0,-227],size:[18,.18,116]},{position:[420,0,45],size:[18,.18,430]},{position:[0,0,260],size:[840,.18,18]},{position:[-420,0,20],size:[18,.18,480]},{position:[400,0,260],size:[40,.18,18]}],decor:[{position:[-180,0,145],type:"tree"},{position:[-155,0,150],type:"tree"},{position:[160,0,145],type:"tree"},{position:[180,0,120],type:"tree"},{position:[-180,0,-140],type:"tree"},{position:[-155,0,-150],type:"tree"},{position:[160,0,-145],type:"tree"},{position:[180,0,-120],type:"tree"},{position:[-500,0,-320],type:"tree"},{position:[-470,0,-260],type:"tree"},{position:[-320,0,-330],type:"tree"},{position:[-260,0,-240],type:"tree"},{position:[240,0,-360],type:"tree"},{position:[320,0,-330],type:"tree"},{position:[520,0,-80],type:"tree"},{position:[520,0,120],type:"tree"},{position:[310,0,350],type:"tree"},{position:[200,0,360],type:"tree"},{position:[-300,0,350],type:"tree"},{position:[-500,0,340],type:"tree"}]};var is={id:"base",name:"\u0422\u0432\u043E\u044F \u0431\u0430\u0437\u0430",x:-105,z:85,color:"#ffb347"},$s=Ll.cities.map(i=>({...i,x:i.position[0],z:i.position[2]})),Ge=Object.fromEntries($s.map(i=>[i.id,i])),an={wood:{name:"\u0414\u0435\u0440\u0435\u0432\u043E",price:7,color:"#d7a36d",city:"forest"},steel:{name:"\u0421\u0442\u0430\u043B\u044C",price:9,color:"#8bb8e8",city:"steel"},plastic:{name:"\u041F\u043B\u0430\u0441\u0442\u0438\u043A",price:8,color:"#65d8c3",city:"port"}},qe={crates:{name:"\u042F\u0449\u0438\u043A\u0438",recipe:{wood:2,plastic:1},time:8,price:55,color:"#ffb347"},furniture:{name:"\u041C\u0435\u0431\u0435\u043B\u044C",recipe:{wood:3,steel:2},time:14,price:125,color:"#8bb8e8"},electronics:{name:"\u042D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u0438\u043A\u0430",recipe:{steel:2,plastic:3},time:18,price:190,color:"#a79aff"}},Sn=Object.keys(qe),Zs=Object.keys(an),Ah=[{id:"warehouse1",name:"\u0421\u043A\u043B\u0430\u0434 I",cost:220,needs:[],text:"+40 \u0441\u044B\u0440\u044C\u044F \u0438 +20 \u0442\u043E\u0432\u0430\u0440\u043E\u0432",icon:"\u25A4"},{id:"furniture",name:"\u041C\u0435\u0431\u0435\u043B\u044C",cost:300,needs:["warehouse1"],text:"\u041E\u0442\u043A\u0440\u044B\u0432\u0430\u0435\u0442 \u043B\u0438\u043D\u0438\u044E \u043C\u0435\u0431\u0435\u043B\u0438",icon:"\u25A7"},{id:"electronics",name:"\u042D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u0438\u043A\u0430",cost:600,needs:["furniture"],text:"\u041E\u0442\u043A\u0440\u044B\u0432\u0430\u0435\u0442 \u043B\u0438\u043D\u0438\u044E \u044D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u0438\u043A\u0438",icon:"\u25A6"},{id:"automation",name:"\u0410\u0432\u0442\u043E\u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E",cost:650,needs:["furniture"],text:"\u041B\u0438\u043D\u0438\u0438 \u0441\u0430\u043C\u0438 \u0441\u0442\u0430\u0432\u044F\u0442 \u0442\u043E\u0432\u0430\u0440\u044B \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u044C",icon:"\u2699"},{id:"production2",name:"\u0421\u043A\u043E\u0440\u043E\u0441\u0442\u044C \u043B\u0438\u043D\u0438\u0439",cost:550,needs:["automation"],text:"\u041F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E \u043D\u0430 25% \u0431\u044B\u0441\u0442\u0440\u0435\u0435",icon:"\u03DF"},{id:"autoSupply",name:"\u0410\u0432\u0442\u043E\u0437\u0430\u043A\u0443\u043F\u043A\u0430",cost:700,needs:["automation","fleet2"],text:"\u0421\u044B\u0440\u044C\u0451 \u0437\u0430\u043A\u0443\u043F\u0430\u0435\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438",icon:"\u21BB"},{id:"fleet2",name:"\u0412\u0442\u043E\u0440\u043E\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A",cost:450,needs:["warehouse1"],text:"\u0412\u0442\u043E\u0440\u043E\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A \u0438 \u043F\u0430\u0440\u0430\u043B\u043B\u0435\u043B\u044C\u043D\u044B\u0435 \u0440\u0435\u0439\u0441\u044B",icon:"\u25B0"},{id:"fleet3",name:"\u0422\u0440\u0435\u0442\u0438\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A",cost:900,needs:["fleet2"],text:"\u0422\u0440\u0435\u0442\u0438\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A \u0438 \u0435\u0449\u0451 \u0431\u043E\u043B\u044C\u0448\u0435 \u0440\u0435\u0439\u0441\u043E\u0432",icon:"\u25B0"},{id:"speed1",name:"\u041C\u043E\u0449\u043D\u044B\u0439 \u043C\u043E\u0442\u043E\u0440",cost:400,needs:["fleet2"],text:"\u0413\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u0438 \u043D\u0430 25% \u0431\u044B\u0441\u0442\u0440\u0435\u0435",icon:"\u27A4"},{id:"capacity1",name:"\u0411\u043E\u043B\u044C\u0448\u043E\u0439 \u043A\u0443\u0437\u043E\u0432",cost:450,needs:["fleet2"],text:"\u0413\u0440\u0443\u0437\u043E\u043F\u043E\u0434\u044A\u0451\u043C\u043D\u043E\u0441\u0442\u044C 24 \u0435\u0434\u0438\u043D\u0438\u0446\u044B",icon:"\u25A3"},{id:"warehouse2",name:"\u0421\u043A\u043B\u0430\u0434 II",cost:650,needs:["warehouse1"],text:"+80 \u0441\u044B\u0440\u044C\u044F \u0438 +40 \u0442\u043E\u0432\u0430\u0440\u043E\u0432",icon:"\u25A4"},{id:"expansion",name:"\u0420\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435 \u0431\u0430\u0437\u044B",cost:1100,needs:["warehouse2"],text:"+60 \u0441\u044B\u0440\u044C\u044F \u0438 +30 \u0442\u043E\u0432\u0430\u0440\u043E\u0432",icon:"\u2302"},{id:"market1",name:"\u041C\u0430\u0440\u043A\u0435\u0442\u043F\u043B\u0435\u0439\u0441",cost:350,needs:["warehouse2"],text:"\u0418\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u044B \u043E\u043F\u043B\u0430\u0447\u0438\u0432\u0430\u044E\u0442\u0441\u044F \u043D\u0430 10% \u0432\u044B\u0448\u0435",icon:"\u25CE"},{id:"officeRemote",name:"\u0423\u0434\u0430\u043B\u0451\u043D\u043D\u044B\u0439 \u043E\u0444\u0438\u0441",cost:300,needs:["market1"],text:"\u041E\u0444\u0438\u0441\u043D\u044B\u0435 \u043F\u0440\u043E\u0434\u0430\u0436\u0438 \u043D\u0430 10% \u0432\u044B\u0433\u043E\u0434\u043D\u0435\u0435",icon:"\u2301"},{id:"contracts",name:"\u041F\u0440\u0435\u043C\u0438\u0443\u043C-\u043A\u043E\u043D\u0442\u0440\u0430\u043A\u0442\u044B",cost:800,needs:["market1","electronics"],text:"\u041A\u0440\u0443\u043F\u043D\u044B\u0435 \u0437\u0430\u043A\u0430\u0437\u044B \u0438 \u043F\u0440\u0435\u043C\u0438\u0430\u043B\u044C\u043D\u0430\u044F \u043E\u043F\u043B\u0430\u0442\u0430",icon:"\u2605"},{id:"logistics",name:"\u041B\u043E\u0433\u0438\u0441\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u0448\u0442\u0430\u0431",cost:1800,needs:["fleet3","expansion","contracts"],text:"+15% \u043A\u043E \u0432\u0441\u0435\u043C \u043F\u0440\u043E\u0434\u0430\u0436\u0430\u043C",icon:"\u265C"}],ui=Object.fromEntries(Ah.map(i=>[i.id,i])),di=[{name:"\u041F\u0435\u0440\u0432\u044B\u0439 \u0440\u0435\u0439\u0441",subtitle:"\u042F\u0449\u0438\u043A\u0438 \u0443\u0436\u0435 \u043D\u0430 \u0441\u043A\u043B\u0430\u0434\u0435. \u041E\u0442\u043F\u0440\u0430\u0432\u044C \u0438\u0445 \u0432 \u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u044B\u0439.",reward:180,goals:[{type:"deliver",target:2,city:"hub",label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 2 \u0437\u0430\u043A\u0430\u0437\u0430 \u0432 \u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u044B\u0439"},{type:"produce",target:3,label:"\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438 3 \u0442\u043E\u0432\u0430\u0440\u0430"}]},{name:"\u0421\u043A\u043B\u0430\u0434 \u0438 \u0441\u044B\u0440\u044C\u0451",subtitle:"\u0420\u0430\u0441\u0448\u0438\u0440\u044C \u0441\u043A\u043B\u0430\u0434 \u0438 \u043D\u0430\u043B\u0430\u0434\u044C \u043F\u043E\u0441\u0442\u0430\u0432\u043A\u0438.",reward:260,goals:[{type:"tech",id:"warehouse1",label:"\u041A\u0443\u043F\u0438 \xAB\u0421\u043A\u043B\u0430\u0434 I\xBB"},{type:"supply",target:2,label:"\u041F\u043E\u043B\u0443\u0447\u0438 2 \u043F\u043E\u0441\u0442\u0430\u0432\u043A\u0438 \u0441\u044B\u0440\u044C\u044F"},{type:"produce",target:6,label:"\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438 6 \u0442\u043E\u0432\u0430\u0440\u043E\u0432"}]},{name:"\u041D\u043E\u0432\u044B\u0439 \u043C\u0430\u0440\u0448\u0440\u0443\u0442",subtitle:"\u041B\u0435\u0441\u043D\u043E\u0439 \u0438 \u0421\u0442\u0430\u043B\u044C\u0433\u0440\u0430\u0434 \u0436\u0434\u0443\u0442 \u0442\u0432\u043E\u0438 \u0433\u0440\u0443\u0437\u044B.",reward:420,goals:[{type:"deliver",target:3,city:"forest",label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 3 \u0437\u0430\u043A\u0430\u0437\u0430 \u0432 \u041B\u0435\u0441\u043D\u043E\u0439"},{type:"deliver",target:2,city:"steel",label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 2 \u0437\u0430\u043A\u0430\u0437\u0430 \u0432 \u0421\u0442\u0430\u043B\u044C\u0433\u0440\u0430\u0434"},{type:"tech",id:"fleet2",label:"\u041A\u0443\u043F\u0438 \u0432\u0442\u043E\u0440\u043E\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A"}]},{name:"\u041C\u0435\u0431\u0435\u043B\u044C\u043D\u044B\u0439 \u0446\u0435\u0445",subtitle:"\u041E\u0442\u043A\u0440\u043E\u0439 \u043C\u0435\u0431\u0435\u043B\u044C \u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u044C \u0435\u0451 \u0432 \u0421\u043E\u043B\u043D\u0435\u0447\u043D\u044B\u0439.",reward:520,goals:[{type:"tech",id:"furniture",label:"\u041E\u0442\u043A\u0440\u043E\u0439 \u043B\u0438\u043D\u0438\u044E \u043C\u0435\u0431\u0435\u043B\u0438"},{type:"produce",product:"furniture",target:5,label:"\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438 5 \u0435\u0434\u0438\u043D\u0438\u0446 \u043C\u0435\u0431\u0435\u043B\u0438"},{type:"deliver",target:3,city:"sun",label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 3 \u0437\u0430\u043A\u0430\u0437\u0430 \u0432 \u0421\u043E\u043B\u043D\u0435\u0447\u043D\u044B\u0439"}]},{name:"\u041F\u043E\u0440\u0442\u043E\u0432\u044B\u0439 \u043A\u043E\u043D\u0442\u0440\u0430\u043A\u0442",subtitle:"\u041D\u0430\u043B\u0430\u0434\u044C \u043F\u043B\u0430\u0441\u0442\u0438\u043A \u0438 \u0431\u043E\u043B\u044C\u0448\u0438\u0435 \u043F\u043E\u0441\u0442\u0430\u0432\u043A\u0438.",reward:650,goals:[{type:"deliver",target:4,city:"port",label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 4 \u0437\u0430\u043A\u0430\u0437\u0430 \u0432 \u041F\u043E\u0440\u0442\u043E\u0432\u044B\u0439"},{type:"supply",target:3,label:"\u041F\u043E\u043B\u0443\u0447\u0438 3 \u043F\u043E\u0441\u0442\u0430\u0432\u043A\u0438 \u0441\u044B\u0440\u044C\u044F"},{type:"tech",id:"capacity1",label:"\u041A\u0443\u043F\u0438 \u0431\u043E\u043B\u044C\u0448\u043E\u0439 \u043A\u0443\u0437\u043E\u0432"}]},{name:"\u042D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u0438\u043A\u0430",subtitle:"\u041D\u043E\u0432\u044B\u0439 \u043F\u0440\u043E\u0434\u0443\u043A\u0442 \u043E\u0442\u043A\u0440\u044B\u0432\u0430\u0435\u0442 \u0434\u043E\u0440\u043E\u0433\u0438\u0435 \u043A\u043E\u043D\u0442\u0440\u0430\u043A\u0442\u044B.",reward:780,goals:[{type:"tech",id:"electronics",label:"\u041E\u0442\u043A\u0440\u043E\u0439 \u044D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u0438\u043A\u0443"},{type:"produce",product:"electronics",target:4,label:"\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438 4 \u0435\u0434\u0438\u043D\u0438\u0446\u044B \u044D\u043B\u0435\u043A\u0442\u0440\u043E\u043D\u0438\u043A\u0438"},{type:"deliver",target:3,city:"hub",label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 3 \u0437\u0430\u043A\u0430\u0437\u0430 \u0432 \u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u044B\u0439"}]},{name:"\u0410\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0437\u0430\u0446\u0438\u044F",subtitle:"\u041F\u0443\u0441\u0442\u044C \u043B\u0438\u043D\u0438\u0438 \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0442, \u043F\u043E\u043A\u0430 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u0438 \u0432 \u043F\u0443\u0442\u0438.",reward:900,goals:[{type:"tech",id:"automation",label:"\u041A\u0443\u043F\u0438 \u0430\u0432\u0442\u043E\u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E"},{type:"produce",target:12,label:"\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438 12 \u0442\u043E\u0432\u0430\u0440\u043E\u0432"},{type:"deliver",target:4,label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 4 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u0430"}]},{name:"\u0422\u0440\u0435\u0442\u0438\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A",subtitle:"\u0422\u0440\u0438 \u0440\u0435\u0439\u0441\u0430 \u043E\u0434\u043D\u043E\u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E \u2014 \u0442\u0440\u0438 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A\u0430 \u0434\u043E\u0445\u043E\u0434\u0430.",reward:1050,goals:[{type:"tech",id:"fleet3",label:"\u041A\u0443\u043F\u0438 \u0442\u0440\u0435\u0442\u0438\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A"},{type:"deliver",target:5,label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 5 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u043E\u0432"},{type:"tech",id:"warehouse2",label:"\u041A\u0443\u043F\u0438 \xAB\u0421\u043A\u043B\u0430\u0434 II\xBB"}]},{name:"\u041C\u0435\u0436\u0434\u0443\u0433\u043E\u0440\u043E\u0434\u043D\u044F\u044F \u0441\u0435\u0442\u044C",subtitle:"\u0421\u043E\u0435\u0434\u0438\u043D\u0438 \u0432\u0441\u0435 \u0448\u0435\u0441\u0442\u044C \u0433\u043E\u0440\u043E\u0434\u043E\u0432 \u0440\u0435\u0433\u0443\u043B\u044F\u0440\u043D\u044B\u043C\u0438 \u0440\u0435\u0439\u0441\u0430\u043C\u0438.",reward:1250,goals:[{type:"cities",target:6,label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C \u0445\u043E\u0442\u044F \u0431\u044B \u043F\u043E \u043E\u0434\u043D\u043E\u043C\u0443 \u0437\u0430\u043A\u0430\u0437\u0443 \u0432\u043E \u0432\u0441\u0435 6 \u0433\u043E\u0440\u043E\u0434\u043E\u0432"},{type:"deliver",target:6,label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 6 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u043E\u0432"},{type:"tech",id:"market1",label:"\u041A\u0443\u043F\u0438 \u043C\u0430\u0440\u043A\u0435\u0442\u043F\u043B\u0435\u0439\u0441"}]},{name:"\u041F\u0440\u0435\u043C\u0438\u0443\u043C-\u043A\u043E\u043D\u0442\u0440\u0430\u043A\u0442\u044B",subtitle:"\u041A\u0440\u0443\u043F\u043D\u044B\u0435 \u043F\u0430\u0440\u0442\u0438\u0438 \u0434\u0430\u044E\u0442 \u0431\u043E\u043B\u044C\u0448\u0443\u044E \u043F\u0440\u0438\u0431\u044B\u043B\u044C.",reward:1450,goals:[{type:"tech",id:"contracts",label:"\u041E\u0442\u043A\u0440\u043E\u0439 \u043F\u0440\u0435\u043C\u0438\u0443\u043C-\u043A\u043E\u043D\u0442\u0440\u0430\u043A\u0442\u044B"},{type:"deliver",target:5,label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 5 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u043E\u0432"},{type:"produce",target:15,label:"\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438 15 \u0442\u043E\u0432\u0430\u0440\u043E\u0432"}]},{name:"\u041B\u043E\u0433\u0438\u0441\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u0448\u0442\u0430\u0431",subtitle:"\u0421\u043E\u0431\u0435\u0440\u0438 \u0444\u0438\u043D\u0430\u043B\u044C\u043D\u0443\u044E \u0438\u043D\u0444\u0440\u0430\u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0443 \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u0438.",reward:1800,goals:[{type:"tech",id:"expansion",label:"\u0420\u0430\u0441\u0448\u0438\u0440\u044C \u0431\u0430\u0437\u0443"},{type:"tech",id:"logistics",label:"\u041F\u043E\u0441\u0442\u0440\u043E\u0439 \u043B\u043E\u0433\u0438\u0441\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u0448\u0442\u0430\u0431"},{type:"deliver",target:6,label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 6 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u043E\u0432"}]},{name:"\u0411\u043E\u043B\u044C\u0448\u043E\u0439 \u0444\u0438\u043D\u0430\u043B",subtitle:"\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u044F\u044F \u0441\u0435\u0440\u0438\u044F \u0440\u0435\u0439\u0441\u043E\u0432 \u0438 \u0438\u0442\u043E\u0433 \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u0438.",reward:3e3,goals:[{type:"deliver",target:8,label:"\u0414\u043E\u0441\u0442\u0430\u0432\u044C 8 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u043E\u0432"},{type:"produce",target:20,label:"\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438 20 \u0442\u043E\u0432\u0430\u0440\u043E\u0432"},{type:"time",target:3600,label:"\u041F\u0440\u043E\u0432\u0435\u0434\u0438 \u0432 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439 \u0438\u0433\u0440\u0435 \u043D\u0435 \u043C\u0435\u043D\u044C\u0448\u0435 60 \u043C\u0438\u043D\u0443\u0442"}]}],Ys=[[-71,85],[-53,85],[0,85]],xf={hub:[...Ys,[0,0],[0,32]],forest:[...Ys,[0,0],[-175,0],[-175,-110],[-400,-110],[-400,-175]],steel:[...Ys,[0,0],[0,-350]],port:[...Ys,[0,0],[0,-285],[420,-285],[420,-120]],sun:[...Ys,[0,0],[420,0],[420,260],[350,260]],east:[...Ys,[0,260],[-365,260]]};function Rh(i,t=0){let e=(xf[i]||xf.hub).map(([n,s])=>({x:n,z:s}));if(t>0){let n=85-t*13;e.splice(0,3,{x:-71,z:n},{x:-53,z:n},{x:-53,z:85},{x:0,z:85})}return e}function Ch(i,t=0){let e=Rh(i,t);return e.slice(1).reduce((n,s,r)=>n+Math.hypot(s.x-e[r].x,s.z-e[r].z),0)}var Ih=[["forest","steel",[[-400,-175],[-400,-110],[-175,-110],[-175,0],[0,0],[0,-350]]],["steel","port",[[0,-350],[0,-285],[420,-285],[420,-120]]],["port","sun",[[420,-120],[420,260],[350,260]]],["sun","east",[[350,260],[-365,260]]],["east","forest",[[-365,260],[-420,260],[-420,-110],[-400,-110],[-400,-175]]],["hub","sun",[[0,32],[0,0],[420,0],[420,260],[350,260]]],["hub","east",[[0,32],[0,0],[0,260],[-365,260]]]];var xe=(i,t={})=>new Nt({color:i,roughness:.8,metalness:.08,...t}),G_=new Ze(1,1,1);function me(i,t,e,n,s,r,a,o,l=""){let c=new Mt(G_,o);return c.position.set(t,e,n),c.scale.set(s,r,a),c.castShadow=!0,c.receiveShadow=!0,c.name=l,i.add(c),c}function Dl(i,t,e,n,s,r,a,o="y",l=12){let c=new Mt(new ue(s,s,r,l),a);return c.position.set(t,e,n),o==="x"&&(c.rotation.z=Math.PI/2),o==="z"&&(c.rotation.x=Math.PI/2),c.castShadow=!0,i.add(c),c}function Js(i,t="#f3f6ee",e=92){let n=document.createElement("canvas");n.width=512,n.height=128;let s=n.getContext("2d");s.fillStyle="#10242be8",s.strokeStyle=t,s.lineWidth=7,s.beginPath(),s.roundRect(8,8,496,112,24),s.fill(),s.stroke(),s.fillStyle="#f3f6ee",s.font="bold 47px Arial, sans-serif",s.textAlign="center",s.textBaseline="middle",s.fillText(i,256,66,460);let r=new wn(n);r.colorSpace=Ie;let a=new Er(new Ps({map:r,transparent:!0,depthWrite:!1}));return a.scale.set(e,e/4,1),a}function _f(i,t){let e=i.slice(1).map((r,a)=>Math.hypot(r.x-i[a].x,r.z-i[a].z)),n=e.reduce((r,a)=>r+a,0),s=Math.max(0,Math.min(1,t))*n;for(let r=0;r<e.length;r++){if(s<=e[r]||r===e.length-1){let a=e[r]?s/e[r]:0,o=i[r],l=i[r+1];return{x:o.x+(l.x-o.x)*a,z:o.z+(l.z-o.z)*a,heading:Math.atan2(l.x-o.x,l.z-o.z)}}s-=e[r]}return{...i[i.length-1],heading:0}}var Nl=class{constructor(t,e){this.canvas=t,this.onCity=e,this.scene=new vr,this.scene.background=new qt("#12333a"),this.scene.fog=new yr("#12333a",900,2200),this.renderer=new bl({canvas:t,antialias:!0,alpha:!1,powerPreference:"high-performance"}),this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6)),this.renderer.outputColorSpace=Ie,this.renderer.toneMapping=Zr,this.renderer.toneMappingExposure=1.15,this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=Io,this.camera=new Zi(-600,600,450,-450,1,2500),this.target=new B(0,0,0),this.camera.position.set(430,720,620),this.camera.lookAt(this.target),this.zoom=1,this.desiredZoom=1,this.desiredTarget=this.target.clone(),this.scene.add(new Wr("#d7f3ff","#193b32",2.2));let n=new Bs("#ffe2ae",3.1);n.position.set(-350,650,320),n.castShadow=!0,n.shadow.mapSize.set(2048,2048),Object.assign(n.shadow.camera,{left:-750,right:750,top:650,bottom:-650,near:1,far:1400}),n.shadow.bias=-3e-4,n.shadow.normalBias=.6,this.scene.add(n);let s=new Bs("#79cddd",1.1);s.position.set(400,220,-400),this.scene.add(s),this.materials={ground:xe("#315b4d"),road:xe("#26343c",{roughness:.95}),shoulder:xe("#71816b"),line:xe("#f0d98b",{emissive:"#6a5424",emissiveIntensity:.12}),water:xe("#2f8492",{roughness:.2,metalness:.3,transparent:!0,opacity:.9}),steel:xe("#20343e",{metalness:.45,roughness:.45}),dark:xe("#10252f"),roof:xe("#263d4e",{metalness:.3}),glass:xe("#83c8d4",{metalness:.35,roughness:.18}),amber:xe("#ffb347",{emissive:"#ff9d2b",emissiveIntensity:.35}),teal:xe("#56d6c3",{emissive:"#2c9f91",emissiveIntensity:.3})},this.animations=[],this.trucks=[],this.traffic=[],this.cityMarkers=[],this.cityHits=[],this.conveyor=[],this.buildTerrain(),this.buildRoads(),this.buildCities(),this.buildBase(),this.buildTraffic(),this.ensureTrucks(1),this.resize(),this.bind()}buildTerrain(){let t=new en(1600,1200,32,24);t.rotateX(-Math.PI/2);let e=[],n=t.attributes.position;for(let p=0;p<n.count;p++){let g=n.getX(p),S=n.getZ(p),b=.92+.08*Math.sin(g*.018)*Math.cos(S*.021),y=new qt("#3d6b55").multiplyScalar(b);e.push(y.r,y.g,y.b)}t.setAttribute("color",new he(e,3));let s=new Mt(t,new Nt({vertexColors:!0,roughness:1}));s.position.y=-.25,s.receiveShadow=!0,this.scene.add(s);let r=[];for(let p=-800;p<=800;p+=20)r.push(new B(p,.03,-65+Math.sin(p/210)*75));let o=new Ns(r).getPoints(160),l=[],c=[];for(let p=0;p<o.length;p++){let g=o[p],S=o[Math.max(0,p-1)],b=o[Math.min(o.length-1,p+1)],y=b.x-S.x,w=b.z-S.z,v=Math.hypot(y,w)||1,m=-w/v*13,T=y/v*13;if(l.push(g.x+m,.04,g.z+T,g.x-m,.04,g.z-T),p<o.length-1){let I=p*2;c.push(I,I+1,I+2,I+1,I+3,I+2)}}let h=new Be;h.setAttribute("position",new he(l,3)),h.setIndex(c),h.computeVertexNormals();let u=new Mt(h,this.materials.water);u.material.side=Ne,this.scene.add(u),this.river=u;let d=xe("#62734a");for(let[p,g,S,b]of[[-280,-300,115,70],[250,-340,105,75],[280,330,125,75],[-280,340,120,65],[520,70,70,120]]){let y=me(this.scene,p,-.16,g,S,.1,b,d);y.castShadow=!1;for(let w=0;w<7;w++)me(this.scene,p-S/2+8+w*(S-16)/6,-.08,g,1.2,.08,b-8,xe(w%2?"#8d985d":"#536c48"))}let f=xe("#6d5341"),x=[xe("#2f7053"),xe("#438663"),xe("#5d9b70")],_=[];for(let p=0;p<125;p++){let g=-555+p*137%1110,S=-405+p*193%810;Math.abs(S)<30||Math.abs(g)<35||$s.some(b=>Math.hypot(b.x-g,b.z-S)<75)||Math.hypot(is.x-g,is.z-S)<85||_.push([g,S,.7+p%4*.18])}for(let[p,g,S]of _){Dl(this.scene,p,2.2*S,g,.6*S,4.4*S,f,"y",7);let b=new Mt(new Ei(3.8*S,8*S,7),x[Math.floor((p+g)%3+3)%3]);b.position.set(p,6*S,g),b.castShadow=!0,this.scene.add(b)}}buildRoads(){for(let t of Ll.roads){let[e,n,s]=t.position,[r,,a]=t.size;me(this.scene,e,.04,s,r+5,.18,a+5,this.materials.shoulder),me(this.scene,e,.16,s,r,.18,a,this.materials.road);let o=r>a,l=o?r:a;for(let c=-Math.floor(l/15);c<=Math.floor(l/15);c++){let h=c*15;Math.abs(h)>l/2-5||(o?me(this.scene,e+h,.29,s,6,.08,.45,this.materials.line):me(this.scene,e,.29,s+h,.45,.08,6,this.materials.line))}}for(let[t,e]of[[-175,0],[0,0],[420,0],[0,260],[-400,-110]]){let n=me(this.scene,t,.4,e,25,.5,25,this.materials.steel);n.castShadow=!1}}buildCities(){for(let t of $s){let e=new Le;e.position.set(t.x,0,t.z),this.scene.add(e);let n=new Mt(new en(100,85),new _n({transparent:!0,opacity:0,depthWrite:!1}));n.rotation.x=-Math.PI/2,n.position.y=.45,n.userData.city=t.id,e.add(n),this.cityHits.push(n);let s=me(e,0,.06,0,92,.1,78,xe("#6e8584"));s.castShadow=!1;let r=xe(t.accent,{emissive:t.accent,emissiveIntensity:.18}),a=[xe("#728b9a"),xe("#8b9ca0"),xe("#607e8a"),xe("#9a8d78")];for(let h=0;h<9;h++){if(t.id==="hub"&&h===4)continue;let u=Math.floor(h/3),d=h%3,f=-29+d*29,x=-22+u*23,_=10+(h*7+t.id.length)%18,p=me(e,f,_/2+.4,x,17,_,15,a[h%a.length]);p.castShadow=!0,me(e,f,_+.8,x,18,.8,16,this.materials.roof),me(e,f,_+1.3,x,6,.5,5,r);for(let g=0;g<3;g++)me(e,f-5+g*5,3.5,x+7.6,2.3,2.2,.15,this.materials.glass)}let o=new Mt(new nn(49,.8,6,64),r);o.rotation.x=Math.PI/2,o.position.y=.5,e.add(o),this.cityMarkers.push({mesh:o,city:t,baseScale:1});let l=Js(t.name.toUpperCase(),t.accent,115);l.position.set(0,42,0),e.add(l);let c=Js(t.role.toUpperCase(),"#8bb8e8",76);c.position.set(0,30,0),e.add(c)}}buildBase(){let t=new Le;t.position.set(is.x,0,is.z),this.scene.add(t);let e=new Mt(new en(115,95),new _n({transparent:!0,opacity:0,depthWrite:!1}));e.rotation.x=-Math.PI/2,e.position.y=.45,e.userData.city="base",t.add(e),this.cityHits.push(e);let n=me(t,0,.2,0,110,.4,90,xe("#8a9998"));n.castShadow=!1,me(t,-35,5,25,18,10,14,xe("#718b9a")),me(t,-35,10.3,25,19,.6,15,this.materials.roof),me(t,-35,5.5,32.2,15,4.5,.2,this.materials.glass),me(t,-35,8.3,32.4,13,1.5,.2,this.materials.dark);let s=Js("\u041E\u0424\u0418\u0421 \u2022 \u041F\u0420\u041E\u0414\u0410\u0416\u0418","#ffb347",49);s.position.set(-35,9,33),t.add(s),me(t,25,6,22,28,12,22,xe("#7b929d")),me(t,25,12.3,22,29,.6,23,this.materials.roof),this.door=me(t,25,4.1,33.2,15,8.2,.3,this.materials.dark,"warehouseDoor");for(let c=0;c<6;c++)me(t,25,.8+c*1.1,33.4,14.5,.1,.1,xe("#607d8c"));let r=Js("\u0421\u041A\u041B\u0410\u0414 \u2022 \u0421\u042B\u0420\u042C\u0401","#56d6c3",55);r.position.set(25,11,34),t.add(r),me(t,-15,.3,-18,42,.6,28,xe("#637b7d")),me(t,-15,10,-25,43,.6,15,this.materials.roof);for(let c of[-35,5])me(t,c,5,-12,.7,10,.7,this.materials.amber);for(let c=0;c<3;c++){let h=-26+c*13;me(t,h,4.5,-19,6.5,5,5,this.materials.steel),me(t,h,7.2,-19,7,.4,5.6,xe(["#ffb347","#8bb8e8","#a79aff"][c])),me(t,h,1.6,-12,5.5,.6,8,this.materials.dark);for(let u=0;u<5;u++){let d=Dl(t,h,1.95,-15+u*1.3,.18,5.2,xe("#9caeae",{metalness:.7}),"x",10);this.conveyor.push({mesh:d,line:c})}for(let u=0;u<2;u++){let d=me(t,h,2.4,-13+u*2.2,1.6,1.2,1.6,xe("#b98250"));this.animations.push({type:"crate",mesh:d,baseZ:-13+u*2.2,line:c})}}let a=Js("\u0422\u0412\u041E\u042F \u0411\u0410\u0417\u0410","#ffb347",100);a.position.set(0,22,-2),t.add(a);let o=me(t,53,5,0,.4,4,10,this.materials.dark);o.castShadow=!1;let l=Js("\u0411\u0410\u0417\u0410 01","#ffb347",48);l.position.set(53,6,0),t.add(l);for(let[c,h]of[[-45,-35],[45,35]])Dl(t,c,4,h,.2,8,this.materials.steel),me(t,c,8.3,h,2.2,.4,.8,this.materials.amber)}ensureTrucks(t){for(;this.trucks.length<t;){let e=this.trucks.length,n=[16757575,5691075,10984191][e],s=new Pl(this.scene,n,"auriga-4");s.setInteriorVisible(!1),s.root.scale.setScalar(1.75),s.root.position.set(-71,.3,85-e*13),s.root.rotation.y=Math.PI/2,s.heading=Math.PI/2,s.cargoMarker=me(s.root,0,4.45,-5,1.3,.3,1.3,this.materials.amber),s.cargoMarker.visible=!1,this.trucks.push(s)}}buildTraffic(){for(let t=0;t<10;t++){let e=new Le,n=xe(["#db7c67","#6dc2d0","#c5d19b","#a89bd8","#e4bd69"][t%5]);me(e,0,.9,0,2.2,1.1,4.4,n),me(e,0,1.6,-.3,1.8,.8,2.1,this.materials.glass);let s=[];for(let o of[-1.15,1.15])for(let l of[-1.3,1.3])s.push(Dl(e,o,.45,l,.42,.3,this.materials.dark,"x",10));this.scene.add(e);let r=Ih[t%Ih.length],a=r[2].map(([o,l])=>({x:o,z:l}));this.traffic.push({group:e,wheels:s,path:[...a,...a.slice(0,-1).reverse()],phase:t*.17%1,speed:.025+t%3*.008})}}bind(){let t=!1,e=null,n=null,s=!1,r=new Yr,a=new dt;this.canvas.addEventListener("pointerdown",o=>{t=!0,s=!1,e=n=[o.clientX,o.clientY],this.canvas.setPointerCapture(o.pointerId)}),this.canvas.addEventListener("pointermove",o=>{if(!t||!e)return;let l=o.clientX-e[0],c=o.clientY-e[1];Math.hypot(o.clientX-n[0],o.clientY-n[1])>5&&(s=!0),s&&(this.desiredTarget.x-=l*1.1/this.zoom,this.desiredTarget.z-=c*1.1/this.zoom),e=[o.clientX,o.clientY]}),this.canvas.addEventListener("pointerup",o=>{if(!s&&n){let l=this.canvas.getBoundingClientRect();a.set((o.clientX-l.left)/l.width*2-1,-((o.clientY-l.top)/l.height)*2+1),r.setFromCamera(a,this.camera);let c=r.intersectObjects(this.cityHits,!1)[0];c&&this.onCity?.(c.object.userData.city)}t=!1,e=n=null}),this.canvas.addEventListener("pointercancel",()=>{t=!1,e=n=null}),this.canvas.addEventListener("wheel",o=>{o.preventDefault(),this.desiredZoom=Math.max(.7,Math.min(2.4,this.desiredZoom+(o.deltaY<0?.12:-.12)))},{passive:!1}),this.resizeObserver=new ResizeObserver(()=>this.resize()),this.resizeObserver.observe(this.canvas.parentElement)}resize(){let t=this.canvas.clientWidth||900,e=this.canvas.clientHeight||650;this.renderer.setSize(t,e,!1);let n=t/e,s=Math.max(1050,1150/n);this.camera.left=-s*n/2,this.camera.right=s*n/2,this.camera.top=s/2,this.camera.bottom=-s/2,this.camera.updateProjectionMatrix()}focus(t){t==="base"?(this.desiredTarget.set(is.x,0,is.z),this.desiredZoom=1.75):t==="map"?(this.desiredTarget.set(0,0,0),this.desiredZoom=1):Ge[t]&&(this.desiredTarget.set(Ge[t].x,0,Ge[t].z),this.desiredZoom=1.55)}update(t,e,n){let s=t.paused||t.finished&&!t.sandbox?0:e;this.ensureTrucks(1+(t.tech.fleet2?1:0)+(t.tech.fleet3?1:0)),this.zoom+=(this.desiredZoom-this.zoom)*Math.min(1,e*4),this.target.lerp(this.desiredTarget,Math.min(1,e*4)),this.camera.position.set(this.target.x+430,720,this.target.z+620),this.camera.lookAt(this.target),this.camera.zoom=this.zoom,this.camera.updateProjectionMatrix();for(let r=0;r<this.trucks.length;r++){let a=this.trucks[r],o=t.jobs.find(l=>l.truck===r);if(o){let l=Rh(o.city,r),c=o.progress<.5?o.progress*2:(1-o.progress)*2,h=_f(l,c),u=o.progress<.5?h.heading:h.heading+Math.PI,d=Math.atan2(Math.sin(u-a.heading),Math.cos(u-a.heading));a.heading+=d*Math.min(1,e*5),a.setPosition(h.x,.3,h.z,a.heading),a.setTrailerAngle(Math.max(-.35,Math.min(.35,-d*.55))),a.setIndicator(-1,d<-.2&&Math.sin(n*13)>0),a.setIndicator(1,d>.2&&Math.sin(n*13)>0),a.update({speedKmh:48,rpm:900},s),a.cargoMarker&&(a.cargoMarker.visible=o.type==="online"?o.progress<.5:o.progress>=.5)}else{let l=Math.atan2(Math.sin(Math.PI/2-a.heading),Math.cos(Math.PI/2-a.heading));a.heading+=l*Math.min(1,e*5),a.setPosition(-71,.3,85-r*13,a.heading),a.setTrailerAngle(0),a.setIndicator(-1,!1),a.setIndicator(1,!1),a.update({speedKmh:0,rpm:700},s),a.cargoMarker&&(a.cargoMarker.visible=!1)}a.trailerGroup&&(a.trailerGroup.visible=!0)}for(let r of this.traffic){r.phase=(r.phase+s*r.speed)%1;let a=_f(r.path,r.phase);r.group.position.set(a.x,.3,a.z),r.group.rotation.y=a.heading;for(let o of r.wheels)o.rotation.x+=s*8}for(let r of this.cityMarkers){let a=t.selectedCity===r.city.id;r.mesh.scale.setScalar(1+Math.sin(n*2.4)*.025+(a?.08:0))}for(let r of this.conveyor)r.mesh.rotation.x+=s*(t.production[["crates","furniture","electronics"][r.line]].queue>0?5:.3);for(let r of this.animations)if(r.type==="crate"){let a=t.production[["crates","furniture","electronics"][r.line]].queue>0;r.mesh.visible=a,a&&(r.mesh.position.z=r.baseZ+(n*2+r.line)%5)}if(this.door){let r=t.jobs.some(a=>a.progress<.1||a.progress>.9);this.door.position.y+=((r?9:4.1)-this.door.position.y)*Math.min(1,s*3)}this.river&&(this.river.position.y=.04+Math.sin(n*.8)*.025),this.renderer.render(this.scene,this.camera)}};var Fl="cargo-tycoon-2.0";var yf=i=>JSON.parse(JSON.stringify(i)),Ul=(i,t,e)=>Math.max(t,Math.min(e,i)),ge=(i,t)=>!!i.tech[t],Ol=i=>1+(ge(i,"fleet2")?1:0)+(ge(i,"fleet3")?1:0),Bl=i=>ge(i,"capacity1")?24:12,la=i=>[60+(ge(i,"warehouse1")?40:0)+(ge(i,"warehouse2")?80:0)+(ge(i,"expansion")?60:0),30+(ge(i,"warehouse1")?20:0)+(ge(i,"warehouse2")?40:0)+(ge(i,"expansion")?30:0)],Ks=i=>Object.values(i).reduce((t,e)=>t+e,0),Ni=(i,t)=>t==="crates"||ge(i,t);function V_(){return{version:2,money:1e3,rep:0,tech:{},raw:{wood:12,steel:8,plastic:8},goods:{crates:2,furniture:0,electronics:0},production:{crates:{queue:0,progress:0},furniture:{queue:0,progress:0},electronics:{queue:0,progress:0}},stats:{produced:0,supplied:0,delivered:0,office:0,cities:{},byProduct:{crates:0,furniture:0,electronics:0}},chapter:0,chapterStart:{produced:0,supplied:0,delivered:0,byProduct:{crates:0,furniture:0,electronics:0},cities:{}},jobs:[],orders:[],orderSerial:0,playTime:0,paused:!1,auto:{production:!1,supply:!1},finished:!1,sandbox:!1,selectedCity:"hub",sound:!0}}function vf(i){let t=V_();if(!i||i.version!==2)return t;for(let n of["money","rep","chapter","orderSerial","playTime"])Number.isFinite(i[n])&&(t[n]=Math.max(0,i[n]));t.chapter=Math.min(di.length-1,Math.floor(t.chapter)),t.finished=!!i.finished,t.sandbox=!!i.sandbox,t.sound=i.sound!==!1,Ge[i.selectedCity]&&(t.selectedCity=i.selectedCity);for(let[n]of Object.entries(ui))i.tech?.[n]===!0&&(t.tech[n]=!0);for(let n of Zs)Number.isFinite(i.raw?.[n])&&(t.raw[n]=Ul(Math.floor(i.raw[n]),0,240));for(let n of Sn)Number.isFinite(i.goods?.[n])&&(t.goods[n]=Ul(Math.floor(i.goods[n]),0,120));for(let n of Sn)i.production?.[n]&&(t.production[n]={queue:Ul(Math.floor(i.production[n].queue||0),0,10),progress:Ul(i.production[n].progress||0,0,qe[n].time)});for(let n of["produced","supplied","delivered","office"])Number.isFinite(i.stats?.[n])&&(t.stats[n]=Math.max(0,i.stats[n]));for(let n of Sn)Number.isFinite(i.stats?.byProduct?.[n])&&(t.stats.byProduct[n]=Math.max(0,i.stats.byProduct[n]));for(let n of Object.keys(Ge))Number.isFinite(i.stats?.cities?.[n])&&(t.stats.cities[n]=Math.max(0,i.stats.cities[n]));if(i.chapterStart){let n=i.chapterStart;for(let s of["produced","supplied","delivered"])Number.isFinite(n[s])&&(t.chapterStart[s]=Math.max(0,n[s]));for(let s of Sn)Number.isFinite(n.byProduct?.[s])&&(t.chapterStart.byProduct[s]=Math.max(0,n.byProduct[s]));for(let s of Object.keys(Ge))Number.isFinite(n.cities?.[s])&&(t.chapterStart.cities[s]=Math.max(0,n.cities[s]))}t.auto.production=!!i.auto?.production&&ge(t,"automation"),t.auto.supply=!!i.auto?.supply&&ge(t,"autoSupply"),Array.isArray(i.orders)&&(t.orders=i.orders.filter(n=>n&&typeof n.id=="string"&&Ge[n.city]&&qe[n.product]&&Number.isInteger(n.quantity)&&n.quantity>0&&Number.isFinite(n.price)&&n.price>=0&&!n.taken).slice(0,3));let e=new Set;return Array.isArray(i.jobs)&&(t.jobs=i.jobs.filter(n=>!n||!["supply","online"].includes(n.type)||!Number.isFinite(n.progress)||n.progress<0||n.progress>=1||!Ge[n.city]||!Number.isInteger(n.truck)||n.truck<0||n.truck>=Ol(t)||e.has(n.truck)||!Number.isFinite(n.duration)||n.duration<=0||(n.type==="supply"?!an[n.resource]:!qe[n.product]||!Number.isFinite(n.price))||!Number.isInteger(n.amount)||n.amount<1?!1:(e.add(n.truck),n.phase=n.progress>=.5?"return":"out",!0)).slice(0,3)),t}function Ph(i,t){let e=ui[t];if(!e)return[!1,"\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u043E\u0435 \u0443\u043B\u0443\u0447\u0448\u0435\u043D\u0438\u0435"];if(ge(i,t))return[!1,"\u0423\u0436\u0435 \u043A\u0443\u043F\u043B\u0435\u043D\u043E"];let n=e.needs.find(s=>!ge(i,s));return n?[!1,`\u0421\u043D\u0430\u0447\u0430\u043B\u0430: ${ui[n].name}`]:i.money<e.cost?[!1,"\u041D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u0434\u0435\u043D\u0435\u0433"]:[!0,"\u0414\u043E\u0441\u0442\u0443\u043F\u043D\u043E"]}function Lh(i,t){let[e,n]=Ph(i,t);return e?(i.money-=ui[t].cost,i.tech[t]=!0,[!0,`${ui[t].name}: \u043A\u0443\u043F\u043B\u0435\u043D\u043E`]):[!1,n]}function Mf(i,t){let e=t==="production"?"automation":t==="supply"?"autoSupply":null;return!e||!ge(i,e)?[!1,"\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043A\u0443\u043F\u0438 \u0443\u043B\u0443\u0447\u0448\u0435\u043D\u0438\u0435"]:(i.auto[t]=!i.auto[t],[!0,`${t==="production"?"\u0410\u0432\u0442\u043E\u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E":"\u0410\u0432\u0442\u043E\u0437\u0430\u043A\u0443\u043F\u043A\u0430"}: ${i.auto[t]?"\u0432\u043A\u043B\u044E\u0447\u0435\u043D\u043E":"\u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u043E"}`])}function Sf(i){return Sn.reduce((t,e)=>t+i.production[e].queue,0)}function W_(i,t,e=1){let n=qe[t];if(!n)return[!1,"\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u0442\u043E\u0432\u0430\u0440"];if(!Ni(i,t))return[!1,"\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043E\u0442\u043A\u0440\u043E\u0439 \u043B\u0438\u043D\u0438\u044E \u0432 \u043F\u0440\u043E\u043A\u0430\u0447\u043A\u0430\u0445"];if(!Number.isInteger(e)||e<1||e>10)return[!1,"\u041C\u043E\u0436\u043D\u043E \u043F\u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043E\u0442 1 \u0434\u043E 10 \u0442\u043E\u0432\u0430\u0440\u043E\u0432"];if(Ks(i.goods)+Sf(i)+e>la(i)[1])return[!1,"\u0421\u043A\u043B\u0430\u0434 \u0433\u043E\u0442\u043E\u0432\u043E\u0439 \u043F\u0440\u043E\u0434\u0443\u043A\u0446\u0438\u0438 \u0437\u0430\u043F\u043E\u043B\u043D\u0435\u043D"];for(let[s,r]of Object.entries(n.recipe))if(i.raw[s]<r*e)return[!1,`\u041D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442: ${an[s].name}`];return[!0,"\u0413\u043E\u0442\u043E\u0432\u043E"]}function ca(i,t,e=1){let[n,s]=W_(i,t,e);if(!n)return[!1,s];for(let[r,a]of Object.entries(qe[t].recipe))i.raw[r]-=a*e;return i.production[t].queue+=e,[!0,`${qe[t].name}: +${e} \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u044C`]}function Dh(i,t){let e=qe[t]?.price||0;return Math.round(e*(ge(i,"officeRemote")?1.1:1)*(ge(i,"logistics")?1.15:1))}function Nh(i,t,e=1){if(!qe[t]||!Number.isInteger(e)||e<1||i.goods[t]<e)return[!1,"\u041D\u0435\u0442 \u0442\u0430\u043A\u043E\u0433\u043E \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u0430 \u0442\u043E\u0432\u0430\u0440\u0430"];let n=Dh(i,t)*e;return i.goods[t]-=e,i.money+=n,i.stats.office+=e,i.rep+=e,[!0,`\u041F\u0440\u043E\u0434\u0430\u043D\u043E \u0432 \u043E\u0444\u0438\u0441\u0435: +${n} \u20BD`]}function Qs(i){for(let t=0;t<Ol(i);t++)if(!i.jobs.some(e=>e.truck===t))return t;return-1}function X_(i){return i.jobs.filter(t=>t.type==="supply").reduce((t,e)=>t+e.amount,0)}function ha(i,t){return an[i]?an[i].price*t+15:0}function bf(i,t,e){return an[t]?!Number.isInteger(e)||e<1||e>Bl(i)?[!1,"\u041D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u0432 \u043A\u0443\u0437\u043E\u0432"]:Ks(i.raw)+X_(i)+e>la(i)[0]?[!1,"\u041D\u0430 \u0441\u043A\u043B\u0430\u0434\u0435 \u043D\u0435\u0442 \u043C\u0435\u0441\u0442\u0430"]:i.money<ha(t,e)?[!1,"\u041D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u0434\u0435\u043D\u0435\u0433"]:Qs(i)<0?[!1,"\u041D\u0435\u0442 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0433\u043E \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u0430"]:[!0,"\u0413\u043E\u0442\u043E\u0432\u043E"]:[!1,"\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u043E\u0435 \u0441\u044B\u0440\u044C\u0451"]}function ua(i,t,e){let[n,s]=bf(i,t,e);if(!n)return[!1,s];let r=Qs(i);return i.money-=ha(t,e),i.jobs.push({type:"supply",resource:t,city:an[t].city,amount:e,truck:r,progress:0,duration:Uh(i,an[t].city)*2+4,phase:"out",id:`s${Date.now()}${r}`}),[!0,`\u0413\u0440\u0443\u0437\u043E\u0432\u0438\u043A \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D: ${an[t].name} \xD7${e}`]}function Uh(i,t){return Math.max(32,Math.round(Ch(t)/(ge(i,"speed1")?7.5:6)))}function q_(i,t=0,e=null){let n=Object.keys(Ge),s=e||(t===0&&i.chapter===0?"hub":n[(i.orderSerial+t)%n.length]),r=t===0&&i.chapter===0?"crates":t===1&&Ni(i,"furniture")?"furniture":t===2&&Ni(i,"electronics")?"electronics":"crates",a=(i.chapter===0?2:2+(i.orderSerial+t)%3)+(ge(i,"contracts")&&t===2?3:0),o=(ge(i,"market1")?1.1:1)*(ge(i,"contracts")&&t===2?1.18:1)*(ge(i,"logistics")?1.15:1),l=qe[r].price*a*(1.45+t%3*.08),c=Math.round(l*o+Ch(s)*.12);return{id:`o${++i.orderSerial}`,city:s,product:r,quantity:a,price:c,duration:Uh(i,s),premium:t===2&&ge(i,"contracts"),taken:!1}}function js(i){if(i.orders.length>=3)return;let t=di[i.chapter].goals.filter(e=>e.type==="deliver"&&e.city&&kl(i,e)<e.target);for(;i.orders.length<3;){let e=i.orders.length,n=t.find(a=>!i.orders.some(o=>o.city===a.city)),s=new Set(i.orders.map(a=>a.city)),r=n?.city;if(!r){let a=Object.keys(Ge);for(let o=0;o<a.length;o++){let l=a[(i.orderSerial+e+o)%a.length];if(!s.has(l)){r=l;break}}}i.orders.push(q_(i,e,r||null))}}function Fh(i,t){let e=i.orders.find(s=>s.id===t);if(!e)return[!1,"\u0417\u0430\u043A\u0430\u0437 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D"];if(e.taken)return[!1,"\u0417\u0430\u043A\u0430\u0437 \u0443\u0436\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D"];if(!Ni(i,e.product))return[!1,"\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043E\u0442\u043A\u0440\u043E\u0439 \u043B\u0438\u043D\u0438\u044E \u0442\u043E\u0432\u0430\u0440\u0430"];if(i.goods[e.product]<e.quantity)return[!1,"\u041D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u0433\u043E\u0442\u043E\u0432\u043E\u0433\u043E \u0442\u043E\u0432\u0430\u0440\u0430"];if(e.quantity>Bl(i))return[!1,"\u041D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u0432 \u043A\u0443\u0437\u043E\u0432"];let n=Qs(i);return n<0?[!1,"\u0412\u0441\u0435 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u0438 \u0432 \u0440\u0435\u0439\u0441\u0435"]:(i.goods[e.product]-=e.quantity,e.taken=!0,i.jobs.push({type:"online",city:e.city,product:e.product,amount:e.quantity,price:e.price,truck:n,progress:0,duration:Uh(i,e.city)*2+4,phase:"out",id:e.id}),i.orders=i.orders.filter(s=>s!==e),js(i),[!0,`${Ge[e.city].name}: \u0433\u0440\u0443\u0437 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D`])}function Y_(i){let t=i.chapterStart||{};return{produced:i.stats.produced-(t.produced||0),supplied:i.stats.supplied-(t.supplied||0),delivered:i.stats.delivered-(t.delivered||0),byProduct:Object.fromEntries(Sn.map(e=>[e,i.stats.byProduct[e]-(t.byProduct?.[e]||0)])),cities:Object.fromEntries(Object.keys(Ge).map(e=>[e,(i.stats.cities[e]||0)-(t.cities?.[e]||0)]))}}function kl(i,t){let e=Y_(i);return t.type==="tech"?ge(i,t.id)?1:0:t.type==="time"?Math.min(i.playTime,t.target):t.type==="cities"?Object.keys(Ge).filter(n=>(i.stats.cities[n]||0)>0).length:t.type==="deliver"?t.city?e.cities[t.city]||0:e.delivered:t.type==="produce"?t.product?e.byProduct[t.product]||0:e.produced:t.type==="supply"?e.supplied:0}function $_(i){return di[i.chapter].goals.every(t=>kl(i,t)>=(t.target||1))}function Z_(i){return i.finished||!$_(i)?!1:(i.money+=di[i.chapter].reward,i.rep+=40,i.chapter===di.length-1?(i.finished=!0,!0):(i.chapter++,i.chapterStart={produced:i.stats.produced,supplied:i.stats.supplied,delivered:i.stats.delivered,byProduct:yf(i.stats.byProduct),cities:yf(i.stats.cities)},!0))}function Oh(i,t){if(i.paused||i.finished&&!i.sandbox)return[];let e=[];i.playTime+=t;for(let n of Sn){let s=i.production[n];if(s.queue===0&&i.auto.production&&ge(i,"automation")&&Ni(i,n)&&Ks(i.goods)+Sf(i)<la(i)[1]&&ca(i,n,1),s.queue>0){s.progress+=t;let r=qe[n].time*(ge(i,"production2")?.75:1);for(;s.progress>=r&&s.queue>0;)s.progress-=r,s.queue--,i.goods[n]++,i.stats.produced++,i.stats.byProduct[n]++,e.push({type:"produced",product:n});s.queue===0&&(s.progress=0)}}for(let n of[...i.jobs])n.progress+=t/n.duration,n.progress>=.5&&n.phase!=="return"&&(n.phase="return",n.type==="online"&&(i.money+=n.price,i.stats.delivered++,i.stats.cities[n.city]=(i.stats.cities[n.city]||0)+1,i.rep+=8+n.amount*2,e.push({type:"delivery",job:n}))),n.progress>=1&&(n.type==="supply"&&(i.raw[n.resource]+=n.amount,i.stats.supplied++,e.push({type:"supply",job:n})),i.jobs=i.jobs.filter(s=>s!==n));if(i.auto.supply&&ge(i,"autoSupply")&&Qs(i)>=0){for(let n of Zs)if(i.raw[n]<8&&!i.jobs.some(s=>s.type==="supply"&&s.resource===n)){let[s]=bf(i,n,8);s&&ua(i,n,8)}}return Z_(i)&&e.push({type:"chapter",chapter:i.chapter}),e}function zl(i){let t=Math.max(0,Math.floor(i));return`${String(Math.floor(t/60)).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`}var te=i=>document.getElementById(i),pi=i=>`${Math.round(i).toLocaleString("ru-RU")} \u20BD`,Rf=null;try{Rf=JSON.parse(localStorage.getItem(Fl)||"null")}catch{}var ft=vf(Rf);js(ft);var Ef=window.GamesEngine?.clock?.({tickHz:20})||{advance(i,t){t(i)}},kn=null,fi=null,Hl="",Bh=0,kh=0,zh=0,Tf=0,Hh=!1,wf=!1,An=null,Af=new Map;function Fi(){try{localStorage.setItem(Fl,JSON.stringify(ft))}catch{}}function Cf(i=!0){if(ft.sound)try{An||(An=new(window.AudioContext||window.webkitAudioContext)),An.state==="suspended"&&An.resume();let t=An.createOscillator(),e=An.createGain();t.type="sine",t.frequency.setValueAtTime(i?660:220,An.currentTime),t.frequency.exponentialRampToValueAtTime(i?920:150,An.currentTime+.16),e.gain.setValueAtTime(.035,An.currentTime),e.gain.exponentialRampToValueAtTime(.001,An.currentTime+.2),t.connect(e),e.connect(An.destination),t.start(),t.stop(An.currentTime+.21)}catch{}}function ss(i,t=!1){let e=document.createElement("div");e.className=`toast${t?" error":""}`,e.textContent=i,te("toasts").append(e),setTimeout(()=>e.remove(),3600),Cf(!t)}function Ee(i,t){let e=te(i);e&&e.textContent!==String(t)&&(e.textContent=t)}function da(i,t){if(Af.get(i)===t)return;let e=te(i);e&&(e.innerHTML=t,Af.set(i,t))}function Gh(i){let t=kl(ft,i),e=i.target||1;return{value:Math.min(t,e),target:e,done:t>=e}}function gi(){let i=di[ft.chapter];Ee("money",pi(ft.money)),Ee("chapter-number",`${String(ft.chapter+1).padStart(2,"0")} / 12`),Ee("play-time",zl(ft.playTime)),Ee("fleet-count",`${Ol(ft)} / 3`),Ee("chapter-pill",`\u0413\u041B\u0410\u0412\u0410 ${ft.chapter+1}`),Ee("chapter-title",i.name),Ee("chapter-subtitle",i.subtitle),Ee("chapter-reward",`+${pi(i.reward)}`),te("pause").textContent=ft.paused?"\u25B6":"\u2161",te("sound").textContent=ft.sound?"\u266B":"\u266A",te("sound").style.opacity=ft.sound?"1":".45";let t=i.goals.reduce((r,a)=>{let o=Gh(a);return r+o.value/o.target},0)/i.goals.length;te("chapter-progress").style.width=`${Math.min(100,t*100)}%`,da("goals",i.goals.map(r=>{let a=Gh(r),o=r.type==="time"?`${Math.floor(a.value/60)} / 60 \u043C\u0438\u043D`:r.type==="tech"?a.done?"\u041A\u0443\u043F\u043B\u0435\u043D\u043E":"\u041D\u0435 \u043A\u0443\u043F\u043B\u0435\u043D\u043E":`${a.value} / ${a.target}`;return`<div class="goal ${a.done?"done":""}"><span class="check">${a.done?"\u2713":"\xB7"}</span><span>${r.label}<small>${o}</small></span></div>`}).join(""));let[e,n]=la(ft);Ee("raw-total",`${Ks(ft.raw)} / ${e}`),Ee("goods-total",`${Ks(ft.goods)} / ${n}`),da("stock",[...Zs.map(r=>`<div class="stock-row"><span><i style="background:${an[r].color}"></i>${an[r].name}</span><b>${ft.raw[r]}</b></div>`),...Sn.map(r=>`<div class="stock-row"><span><i style="background:${qe[r].color}"></i>${qe[r].name}</span><b>${ft.goods[r]}${ft.production[r].queue?` \xB7 \u043E\u0447\u0435\u0440\u0435\u0434\u044C ${ft.production[r].queue}`:""}</b></div>`)].join("")),da("orders",ft.orders.map(r=>{let a=ft.goods[r.product]>=r.quantity&&Qs(ft)>=0&&Ni(ft,r.product);return`<article class="order"><div class="order-head"><b>${Ge[r.city].name}</b><span>${pi(r.price)}</span></div><p>${qe[r.product].name} \xD7${r.quantity}${r.premium?" \u2022 \u041F\u0420\u0415\u041C\u0418\u0423\u041C":""}</p><div class="order-foot"><small>${Math.ceil(r.duration/60)} \u043C\u0438\u043D \u0432 \u043E\u0434\u043D\u0443 \u0441\u0442\u043E\u0440\u043E\u043D\u0443</small><button data-order="${r.id}" class="${a?"":"warning"}">${a?"\u041E\u0422\u041F\u0420\u0410\u0412\u0418\u0422\u042C \u2192":"\u041E\u0422\u041F\u0420\u0410\u0412\u0418\u0422\u042C"}</button></div></article>`}).join("")),Ee("jobs-count",ft.jobs.length),da("jobs",ft.jobs.length?ft.jobs.map(r=>{let a=r.progress<.5?r.type==="supply"?"\u0415\u0434\u0435\u0442 \u0437\u0430 \u0441\u044B\u0440\u044C\u0451\u043C":"\u0414\u043E\u0441\u0442\u0430\u0432\u043B\u044F\u0435\u0442 \u0433\u0440\u0443\u0437":"\u0412\u043E\u0437\u0432\u0440\u0430\u0449\u0430\u0435\u0442\u0441\u044F",o=Math.ceil(r.duration*(1-r.progress));return`<div class="job"><div><b>\u0413\u0440\u0443\u0437\u043E\u0432\u0438\u043A ${r.truck+1} \xB7 ${Ge[r.city].name}</b><small>${zl(o)}</small></div><small>${a}</small><div class="bar"><i style="width:${Math.min(100,r.progress*100)}%"></i></div></div>`}).join(""):'<div class="empty">\u0412\u0441\u0435 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u0438 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u044B.</div>'),da("city-buttons",$s.map(r=>`<button data-city="${r.id}" class="${ft.selectedCity===r.id?"active":""}" style="border-color:${ft.selectedCity===r.id?r.accent:""}">${r.name}</button>`).join(""));let s=i.goals.find(r=>!Gh(r).done);Ee("hint",s?s.type==="deliver"?`\u041E\u0442\u043F\u0440\u0430\u0432\u044C \u0437\u0430\u043A\u0430\u0437 \u0432 ${s.city?Ge[s.city].name:"\u043B\u044E\u0431\u043E\u0439 \u0433\u043E\u0440\u043E\u0434"}. \u0413\u0440\u0443\u0437\u043E\u0432\u0438\u043A \u0441\u0430\u043C \u0435\u0434\u0435\u0442 \u043F\u043E \u0434\u043E\u0440\u043E\u0433\u0435.`:s.type==="produce"?s.product?`\u041E\u0442\u043A\u0440\u043E\u0439 \xAB\u0411\u0430\u0437\u0443\xBB \u0438 \u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0438: ${qe[s.product].name}.`:"\u041D\u0430\u0436\u043C\u0438 \xAB\u041F\u0440\u043E\u0438\u0437\u0432\u0435\u0441\u0442\u0438 \u044F\u0449\u0438\u043A\u0438\xBB; \u0441\u044B\u0440\u044C\u0451 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C \u043D\u0430 \u0441\u043A\u043B\u0430\u0434\u0435.":s.type==="supply"?"\u041D\u0430\u0436\u043C\u0438 \xAB\u0417\u0430\u043A\u0443\u043F\u0438\u0442\u044C \u0434\u0435\u0440\u0435\u0432\u043E\xBB \u2014 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A \u043F\u0440\u0438\u0432\u0435\u0437\u0451\u0442 \u0441\u044B\u0440\u044C\u0451.":s.type==="tech"?`\u041E\u0442\u043A\u0440\u043E\u0439 \xAB\u041F\u0440\u043E\u043A\u0430\u0447\u043A\u0438\xBB \u0438 \u043A\u0443\u043F\u0438 \xAB${ui[s.id]?.name||"\u0443\u043B\u0443\u0447\u0448\u0435\u043D\u0438\u0435"}\xBB.`:"\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0439 \u0440\u0435\u0439\u0441\u044B; \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0435 \u0432\u0440\u0435\u043C\u044F \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u0438 \u0441\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438.":"\u0413\u043B\u0430\u0432\u0430 \u0432\u044B\u043F\u043E\u043B\u043D\u0435\u043D\u0430! \u041D\u0430\u0433\u0440\u0430\u0434\u0430 \u043D\u0430\u0447\u0438\u0441\u043B\u044F\u0435\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438."),fi&&If()}function Bn(i){fi=i,Hl="",te("modal").hidden=!1,If()}function Gl(){fi=null,Hl="",te("modal").hidden=!0}function If(){let i=JSON.stringify([fi,ft.money,ft.chapter,ft.tech,ft.auto,ft.raw,ft.goods,Sn.map(r=>ft.production[r].queue),ft.stats]);if(i===Hl)return;Hl=i;let t=document.activeElement?.closest?.("[data-tech],[data-produce],[data-supply],[data-auto],[data-sell]"),e=t&&Object.keys(t.dataset)[0],n=e&&t.dataset[e],s=t?.dataset.amount;fi==="tech"&&(Ee("modal-eyebrow","\u0414\u0415\u0420\u0415\u0412\u041E \u041F\u0420\u041E\u041A\u0410\u0427\u0415\u041A \u2022 16 \u0423\u041B\u0423\u0427\u0428\u0415\u041D\u0418\u0419"),Ee("modal-title","\u0420\u0430\u0437\u0432\u0438\u0432\u0430\u0439 \u043A\u043E\u043C\u043F\u0430\u043D\u0438\u044E"),Ee("modal-subtitle","\u0412\u044B\u0431\u0438\u0440\u0430\u0439 \u0443\u043B\u0443\u0447\u0448\u0435\u043D\u0438\u0435. \u0422\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u044F \u0438 \u0446\u0435\u043D\u0430 \u0432\u0438\u0434\u043D\u044B \u0441\u0440\u0430\u0437\u0443."),te("modal-body").innerHTML=`<div class="tech-grid">${Ah.map(r=>{let a=ge(ft,r.id),[o,l]=Ph(ft,r.id);return`<article class="tech-card ${a?"owned":o?"":"locked"}"><b>${r.icon} ${r.name}</b><small>${r.text}</small><small>${r.needs.length?`\u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F: ${r.needs.map(c=>ui[c].name).join(", ")}`:"\u0411\u0435\u0437 \u0442\u0440\u0435\u0431\u043E\u0432\u0430\u043D\u0438\u0439"}</small><button data-tech="${r.id}" ${a?"disabled":""}>${a?"\u041A\u0423\u041F\u041B\u0415\u041D\u041E":o?`\u041A\u0423\u041F\u0418\u0422\u042C \u2022 ${pi(r.cost)}`:`${pi(r.cost)} \u2022 ${l}`}</button></article>`}).join("")}</div>`),fi==="base"&&(Ee("modal-eyebrow","\u0411\u0410\u0417\u0410 \u2022 \u041F\u0420\u041E\u0418\u0417\u0412\u041E\u0414\u0421\u0422\u0412\u041E \u0418 \u0421\u042B\u0420\u042C\u0401"),Ee("modal-title","\u0423\u043F\u0440\u0430\u0432\u043B\u044F\u0439 \u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E\u043C"),Ee("modal-subtitle","\u0421\u044B\u0440\u044C\u0451 \u043F\u0440\u0438\u0432\u043E\u0437\u044F\u0442 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u0438. \u0422\u043E\u0432\u0430\u0440\u044B \u0438\u0437 \u043E\u0447\u0435\u0440\u0435\u0434\u0438 \u043F\u043E\u044F\u0432\u043B\u044F\u044E\u0442\u0441\u044F \u043D\u0430 \u0441\u043A\u043B\u0430\u0434\u0435 \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438."),te("modal-body").innerHTML=`<div class="base-grid"><section class="base-card"><h3>\u041F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0435 \u043B\u0438\u043D\u0438\u0438</h3><p>\u0421\u044B\u0440\u044C\u0451 \u0441\u043F\u0438\u0441\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u0441\u0440\u0430\u0437\u0443. \u041E\u0447\u0435\u0440\u0435\u0434\u044C \u0432\u0438\u0434\u043D\u0430 \u043D\u0430 \u0441\u043A\u043B\u0430\u0434\u0435.</p><div class="quick">${Sn.map(r=>{let a=qe[r],o=Ni(ft,r),l=Object.entries(a.recipe).map(([c,h])=>`${an[c].name} \xD7${h}`).join(" + ");return`<button data-produce="${r}" ${o?"":"disabled"} title="${o?l:"\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043E\u0442\u043A\u0440\u043E\u0439 \u043B\u0438\u043D\u0438\u044E \u0432 \u043F\u0440\u043E\u043A\u0430\u0447\u043A\u0430\u0445"}">${a.name} <b>${o?"+1":"\u0417\u0410\u041A\u0420\u042B\u0422\u041E"}</b></button><p>${l} \u2022 ${a.time} \u0441\u0435\u043A${ft.production[r].queue?` \u2022 \u043E\u0447\u0435\u0440\u0435\u0434\u044C ${ft.production[r].queue}`:""}</p>`}).join("")}</div></section><section class="base-card"><h3>\u0417\u0430\u043A\u0443\u043F\u043A\u0430 \u0441\u044B\u0440\u044C\u044F</h3><p>\u0426\u0435\u043D\u0430 \u0441\u044B\u0440\u044C\u044F + 15 \u20BD \u0437\u0430 \u0440\u0435\u0439\u0441. 16 \u0438 24 \u0435\u0434\u0438\u043D\u0438\u0446\u044B \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B \u043F\u043E\u0441\u043B\u0435 \xAB\u0411\u043E\u043B\u044C\u0448\u043E\u0433\u043E \u043A\u0443\u0437\u043E\u0432\u0430\xBB.</p><div class="quick">${Zs.map(r=>`<div class="supply-row"><b>${an[r].name}</b><div class="supply-options">${[8,16,24].map(a=>`<button data-supply="${r}" data-amount="${a}" ${a>Bl(ft)?"disabled":""} title="${pi(ha(r,a))}">${a} <b>${pi(ha(r,a))}</b></button>`).join("")}</div></div>`).join("")}</div></section><section class="base-card automation"><h3>\u0410\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0437\u0430\u0446\u0438\u044F</h3><p>\u041F\u043E\u0441\u043B\u0435 \u043F\u043E\u043A\u0443\u043F\u043A\u0438 \u0443\u043B\u0443\u0447\u0448\u0435\u043D\u0438\u0439 \u043C\u043E\u0436\u043D\u043E \u0432\u043A\u043B\u044E\u0447\u0430\u0442\u044C \u0438 \u0432\u044B\u043A\u043B\u044E\u0447\u0430\u0442\u044C \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E.</p><div class="quick"><button data-auto="production" class="${ft.auto.production?"enabled":""}" ${ge(ft,"automation")?"":"disabled"}>\u0410\u0432\u0442\u043E\u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E <b>${ge(ft,"automation")?ft.auto.production?"\u0412\u041A\u041B":"\u0412\u042B\u041A\u041B":"\u041D\u0415\u0422 \u041F\u0420\u041E\u041A\u0410\u0427\u041A\u0418"}</b></button><button data-auto="supply" class="${ft.auto.supply?"enabled":""}" ${ge(ft,"autoSupply")?"":"disabled"}>\u0410\u0432\u0442\u043E\u0437\u0430\u043A\u0443\u043F\u043A\u0430 <b>${ge(ft,"autoSupply")?ft.auto.supply?"\u0412\u041A\u041B":"\u0412\u042B\u041A\u041B":"\u041D\u0415\u0422 \u041F\u0420\u041E\u041A\u0410\u0427\u041A\u0418"}</b></button></div></section></div>`),fi==="office"&&(Ee("modal-eyebrow","\u041E\u0424\u0418\u0421 \u2022 \u041C\u0413\u041D\u041E\u0412\u0415\u041D\u041D\u042B\u0415 \u041F\u0420\u041E\u0414\u0410\u0416\u0418"),Ee("modal-title","\u041F\u0440\u043E\u0434\u0430\u0439 \u0433\u043E\u0442\u043E\u0432\u044B\u0439 \u0442\u043E\u0432\u0430\u0440"),Ee("modal-subtitle","\u041E\u0444\u0438\u0441 \u043F\u043B\u0430\u0442\u0438\u0442 \u0441\u0440\u0430\u0437\u0443. \u0418\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u044B \u0432\u044B\u0433\u043E\u0434\u043D\u0435\u0435, \u043D\u043E \u0442\u0440\u0435\u0431\u0443\u044E\u0442 \u0434\u043E\u0441\u0442\u0430\u0432\u043A\u0438 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u043E\u043C."),te("modal-body").innerHTML=`<div class="office-grid">${Sn.map(r=>`<div class="office-row"><div><b>${qe[r].name}</b><small>\u041D\u0430 \u0441\u043A\u043B\u0430\u0434\u0435: ${ft.goods[r]} \u2022 ${pi(Dh(ft,r))} \u0437\u0430 \u0448\u0442\u0443\u043A\u0443</small></div><div><button data-sell="${r}" data-amount="1" ${ft.goods[r]<1?"disabled":""}>\u041F\u0440\u043E\u0434\u0430\u0442\u044C 1</button> <button data-sell="${r}" data-amount="all" ${ft.goods[r]<1?"disabled":""}>\u0412\u0441\u0451</button></div></div>`).join("")}</div>`),fi==="help"&&(Ee("modal-eyebrow","\u041A\u0410\u041A \u0418\u0413\u0420\u0410\u0422\u042C \u2022 2.0"),Ee("modal-title","\u0412\u0441\u0451 \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u043F\u0440\u044F\u043C\u043E \u0437\u0434\u0435\u0441\u044C"),Ee("modal-subtitle","\u041D\u0438\u0447\u0435\u0433\u043E \u0443\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0442\u044C \u043D\u0435 \u043D\u0443\u0436\u043D\u043E. \u041F\u0440\u043E\u0433\u0440\u0435\u0441\u0441 \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0435\u0442\u0441\u044F \u0432 \u044D\u0442\u043E\u043C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435."),te("modal-body").innerHTML='<div class="help-list"><div><b>1.</b> \u0423 \u043F\u0435\u0440\u0432\u043E\u0433\u043E \u0437\u0430\u043A\u0430\u0437\u0430 \u0443\u0436\u0435 \u0435\u0441\u0442\u044C 2 \u044F\u0449\u0438\u043A\u0430. \u041D\u0430\u0436\u043C\u0438 \xAB\u041E\u0442\u043F\u0440\u0430\u0432\u0438\u0442\u044C\xBB \u2014 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A \u043F\u043E\u0435\u0434\u0435\u0442 \u0432 \u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u044B\u0439.</div><div><b>2.</b> \u041F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0438 \u0442\u043E\u0432\u0430\u0440\u044B \u043A\u043D\u043E\u043F\u043A\u043E\u0439 \u0441\u043B\u0435\u0432\u0430. \u0421\u044B\u0440\u044C\u0451 \u0440\u0430\u0441\u0445\u043E\u0434\u0443\u0435\u0442\u0441\u044F \u0441\u0440\u0430\u0437\u0443; \u0433\u043E\u0442\u043E\u0432\u044B\u0435 \u0442\u043E\u0432\u0430\u0440\u044B \u043F\u043E\u044F\u0432\u043B\u044F\u044E\u0442\u0441\u044F \u043D\u0430 \u0441\u043A\u043B\u0430\u0434\u0435.</div><div><b>3.</b> \u0417\u0430\u043A\u0443\u043F\u0430\u0439 \u0441\u044B\u0440\u044C\u0451. \u0413\u0440\u0443\u0437\u043E\u0432\u0438\u043A \u0435\u0434\u0435\u0442 \u0432 \u041B\u0435\u0441\u043D\u043E\u0439, \u0421\u0442\u0430\u043B\u044C\u0433\u0440\u0430\u0434 \u0438\u043B\u0438 \u041F\u043E\u0440\u0442\u043E\u0432\u044B\u0439 \u0438 \u0432\u043E\u0437\u0432\u0440\u0430\u0449\u0430\u0435\u0442\u0441\u044F \u0441 \u0433\u0440\u0443\u0437\u043E\u043C.</div><div><b>4.</b> \u041F\u0440\u043E\u0434\u0430\u0432\u0430\u0439 \u0432 \u043E\u0444\u0438\u0441\u0435 \u0441\u0440\u0430\u0437\u0443 \u0438\u043B\u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0439 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u044B \u043C\u0435\u0436\u0434\u0443 \u0448\u0435\u0441\u0442\u044C\u044E \u0433\u043E\u0440\u043E\u0434\u0430\u043C\u0438.</div><div><b>5.</b> \u041F\u043E\u043A\u0443\u043F\u0430\u0439 \u043F\u0440\u043E\u043A\u0430\u0447\u043A\u0438: \u0441\u043A\u043B\u0430\u0434\u044B, \u043D\u043E\u0432\u044B\u0435 \u043B\u0438\u043D\u0438\u0438, \u0430\u0432\u0442\u043E\u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E, \u0432\u0442\u043E\u0440\u043E\u0439 \u0438 \u0442\u0440\u0435\u0442\u0438\u0439 \u0433\u0440\u0443\u0437\u043E\u0432\u0438\u043A\u0438.</div><div><b>6.</b> \u041A\u0430\u043C\u043F\u0430\u043D\u0438\u044F \u2014 12 \u0433\u043B\u0430\u0432, \u043C\u0438\u043D\u0438\u043C\u0443\u043C 60 \u043C\u0438\u043D\u0443\u0442 \u0430\u043A\u0442\u0438\u0432\u043D\u043E\u0439 \u0438\u0433\u0440\u044B. \u041F\u0430\u0443\u0437\u0430 \u0438 \u0441\u043A\u0440\u044B\u0442\u0430\u044F \u0432\u043A\u043B\u0430\u0434\u043A\u0430 \u043D\u0435 \u0441\u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F.</div><div><b>\u0423\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u0435:</b> \u043F\u0435\u0440\u0435\u0442\u0430\u0441\u043A\u0438\u0432\u0430\u0439 \u043A\u0430\u0440\u0442\u0443; \u043A\u043E\u043B\u0435\u0441\u043E \u043C\u044B\u0448\u0438 \u2014 \u043C\u0430\u0441\u0448\u0442\u0430\u0431; M \u2014 \u043A\u0430\u0440\u0442\u0430; B \u2014 \u0431\u0430\u0437\u0430; O \u2014 \u043E\u0444\u0438\u0441; T \u2014 \u043F\u0440\u043E\u043A\u0430\u0447\u043A\u0438; H \u2014 \u043F\u043E\u043C\u043E\u0449\u044C; \u043F\u0440\u043E\u0431\u0435\u043B \u2014 \u043F\u0430\u0443\u0437\u0430.</div></div>'),fi==="final"&&(Ee("modal-eyebrow","\u041A\u0410\u041C\u041F\u0410\u041D\u0418\u042F \u041F\u0420\u041E\u0419\u0414\u0415\u041D\u0410"),Ee("modal-title","\u041B\u043E\u0433\u0438\u0441\u0442\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0438\u043C\u043F\u0435\u0440\u0438\u044F \u0433\u043E\u0442\u043E\u0432\u0430"),Ee("modal-subtitle","\u0412\u0441\u0435 12 \u0433\u043B\u0430\u0432 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u044B. \u0422\u044B \u0441\u043E\u0435\u0434\u0438\u043D\u0438\u043B \u0433\u043E\u0440\u043E\u0434\u0430, \u043F\u043E\u0441\u0442\u0440\u043E\u0438\u043B \u0444\u043B\u043E\u0442 \u0438 \u043D\u0430\u043B\u0430\u0434\u0438\u043B \u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0441\u0442\u0432\u043E."),te("modal-body").innerHTML=`<div class="final-stats"><div><b>${ft.stats.delivered}</b><span>\u0414\u041E\u0421\u0422\u0410\u0412\u041E\u041A</span></div><div><b>${ft.stats.produced}</b><span>\u0422\u041E\u0412\u0410\u0420\u041E\u0412</span></div><div><b>${zl(ft.playTime)}</b><span>\u0410\u041A\u0422\u0418\u0412\u041D\u041E\u0415 \u0412\u0420\u0415\u041C\u042F</span></div></div><div class="quick" style="margin-top:18px"><button class="primary" data-sandbox>\u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u0443\u044E \u0438\u0433\u0440\u0443</button><button data-reset>\u041D\u0430\u0447\u0430\u0442\u044C \u043D\u043E\u0432\u0443\u044E \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u044E</button></div>`),e&&n&&te("modal-body").querySelector(`[data-${e}="${CSS.escape(n)}"]${s?`[data-amount="${CSS.escape(s)}"]`:""}`)?.focus({preventScroll:!0})}function Ui(i){ss(i[1],!i[0]),i[0]&&Fi(),gi()}function mi(i){kn?.focus(i),document.querySelectorAll(".toolbar button").forEach(t=>t.classList.remove("active")),i==="base"&&te("nav-base").classList.add("active"),i==="map"&&te("nav-map").classList.add("active")}function Pf(i){let t=te(i),e=t.classList.contains("mobile-open");document.querySelectorAll(".panel").forEach(n=>n.classList.remove("mobile-open")),e||t.classList.add("mobile-open")}te("quick-produce").addEventListener("click",()=>Ui(ca(ft,"crates",1)));te("quick-supply").addEventListener("click",()=>Ui(ua(ft,"wood",8)));te("refresh-orders").addEventListener("click",()=>{ft.orders=[],js(ft),Fi(),gi(),ss("\u041D\u043E\u0432\u044B\u0435 \u0438\u043D\u0442\u0435\u0440\u043D\u0435\u0442-\u0437\u0430\u043A\u0430\u0437\u044B \u0433\u043E\u0442\u043E\u0432\u044B")});te("orders").addEventListener("click",i=>{let t=i.target.closest("[data-order]");t&&Ui(Fh(ft,t.dataset.order))});te("city-buttons").addEventListener("click",i=>{let t=i.target.closest("[data-city]");t&&(ft.selectedCity=t.dataset.city,mi(t.dataset.city),gi())});te("modal-body").addEventListener("click",i=>{let t=i.target.closest("[data-tech]"),e=i.target.closest("[data-sell]"),n=i.target.closest("[data-produce]"),s=i.target.closest("[data-supply]"),r=i.target.closest("[data-auto]");t&&Ui(Lh(ft,t.dataset.tech)),e&&Ui(Nh(ft,e.dataset.sell,e.dataset.amount==="all"?ft.goods[e.dataset.sell]:1)),n&&Ui(ca(ft,n.dataset.produce,1)),s&&Ui(ua(ft,s.dataset.supply,Number(s.dataset.amount||8))),r&&Ui(Mf(ft,r.dataset.auto)),i.target.closest("[data-sandbox]")&&(ft.sandbox=!0,Fi(),Gl(),ss("\u0421\u0432\u043E\u0431\u043E\u0434\u043D\u0430\u044F \u0438\u0433\u0440\u0430: \u043C\u043E\u0436\u043D\u043E \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0442\u044C \u0440\u0435\u0439\u0441\u044B")),i.target.closest("[data-reset]")&&confirm("\u041D\u0430\u0447\u0430\u0442\u044C \u043D\u043E\u0432\u0443\u044E \u043A\u0430\u043C\u043F\u0430\u043D\u0438\u044E? \u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0440\u043E\u0433\u0440\u0435\u0441\u0441 \u0431\u0443\u0434\u0435\u0442 \u0443\u0434\u0430\u043B\u0451\u043D.")&&(localStorage.removeItem(Fl),location.reload())});for(let i of["help","nav-help"])te(i).addEventListener("click",()=>Bn("help"));te("office").addEventListener("click",()=>Bn("office"));te("tech").addEventListener("click",()=>Bn("tech"));te("modal-close").addEventListener("click",Gl);te("modal").addEventListener("click",i=>{i.target===te("modal")&&Gl()});te("nav-map").addEventListener("click",()=>mi("map"));te("map-fit").addEventListener("click",()=>mi("map"));te("nav-base").addEventListener("click",()=>{mi("base"),Bn("base")});te("base-actions").addEventListener("click",()=>Bn("base"));te("focus-base").addEventListener("click",()=>mi("base"));te("zoom-in").addEventListener("click",()=>{kn&&(kn.desiredZoom=Math.min(2.4,kn.desiredZoom+.2))});te("zoom-out").addEventListener("click",()=>{kn&&(kn.desiredZoom=Math.max(.7,kn.desiredZoom-.2))});te("mobile-mission").addEventListener("click",()=>Pf("mission-panel"));te("mobile-orders").addEventListener("click",()=>Pf("orders-panel"));te("pause").addEventListener("click",()=>{ft.paused=!ft.paused,gi(),ss(ft.paused?"\u041F\u0430\u0443\u0437\u0430":"\u0418\u0433\u0440\u0430 \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0435\u0442\u0441\u044F")});te("sound").addEventListener("click",()=>{ft.sound=!ft.sound,Fi(),gi(),ft.sound&&Cf(!0)});document.addEventListener("keydown",i=>{if(i.target instanceof HTMLInputElement)return;let t=i.key.toLowerCase();t==="escape"&&Gl(),t==="m"&&mi("map"),t==="b"&&(mi("base"),Bn("base")),t==="o"&&Bn("office"),t==="t"&&Bn("tech"),t==="h"&&Bn("help"),i.code==="Space"&&(i.preventDefault(),ft.paused=!ft.paused,gi())});document.addEventListener("visibilitychange",()=>{document.hidden?(ft.paused||(ft.paused=!0,Hh=!0),Fi()):Hh&&(Hh=!1,ft.paused=!1)});window.addEventListener("beforeunload",Fi);try{kn=new Nl(te("scene"),i=>{i==="base"?(mi("base"),Bn("base")):(ft.selectedCity=i,mi(i),gi())})}catch(i){console.error(i),te("loading").innerHTML="<b>WEBGL \u041D\u0415\u0414\u041E\u0421\u0422\u0423\u041F\u0415\u041D</b><small>\u041E\u0442\u043A\u0440\u043E\u0439 \u0438\u0433\u0440\u0443 \u0432 \u0441\u043E\u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E\u043C \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435. \u041C\u0435\u043D\u044E \u0438 \u044D\u043A\u043E\u043D\u043E\u043C\u0438\u043A\u0430 \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0442.</small>"}gi();kn&&(te("loading").hidden=!0);function Lf(i){let t=Bh?Math.min(.1,(i-Bh)/1e3):0;Bh=i;let e=!ft.paused&&(!ft.finished||ft.sandbox);Ef.setPaused?.(!e);let n=[];e&&Ef.advance(t,s=>{Tf+=s,n.push(...Oh(ft,s))});for(let s of n)s.type==="delivery"&&ss(`\u0414\u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u043E \u0432 ${Ge[s.job.city].name}: +${pi(s.job.price)}`),s.type==="supply"&&ss(`\u0421\u044B\u0440\u044C\u0451 \u0432\u044B\u0433\u0440\u0443\u0436\u0435\u043D\u043E: ${an[s.job.resource].name} \xD7${s.job.amount}`),s.type==="chapter"&&(ss(ft.finished?"\u041A\u0430\u043C\u043F\u0430\u043D\u0438\u044F \u043F\u0440\u043E\u0439\u0434\u0435\u043D\u0430!":`\u0413\u043B\u0430\u0432\u0430 ${ft.chapter+1}: ${di[ft.chapter].name}`),Fi());ft.finished&&!wf&&!ft.sandbox&&(wf=!0,Bn("final")),ft.orders.length<3&&js(ft),kn?.update(ft,t,Tf),kh+=t,zh+=t,kh>=.3&&(kh=0,gi()),zh>=5&&(zh=0,Fi()),requestAnimationFrame(Lf)}requestAnimationFrame(Lf);window.__cargoGame={state:ft,scene:kn,actions:{produce:ca,supply:ua,dispatch:Fh,buyTech:Lh,sell:Nh,tick:Oh,refreshOrders:js},version:"2.0.0"};})();
/*! Bundled license information:

three/build/three.core.js:
three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2026 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
