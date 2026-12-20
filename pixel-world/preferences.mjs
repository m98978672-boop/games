// Browser-only preferences; world data and other sites are never modified.
export const SETTINGS_KEY = 'pixel-world-settings-v1';
export const LANGUAGES = ['ru','en-US','es','pt-BR','fr','de','hi','ar','zh-CN','ja'];
export const DEFAULT_SETTINGS = Object.freeze({language:'ru',master:70,effects:80,music:30,fov:75,quality:1,sensitivity:100,invertY:false,buttonSize:100,buttons:{}});
const clamp=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Number(n))):fallback;
export function sanitizeSettings(raw={}) {
  if (!raw || typeof raw!=='object' || Array.isArray(raw)) raw={};
  const buttons={};
  if(raw.buttons && typeof raw.buttons==='object') for(const key of ['forward','back','left','right','break','place','jump']) {
    const p=raw.buttons[key]; if(p && Number.isFinite(p.x) && Number.isFinite(p.y)) buttons[key]={x:clamp(p.x,0,1,0),y:clamp(p.y,0,1,0)};
  }
  return {language:LANGUAGES.includes(raw.language)?raw.language:'ru',master:clamp(raw.master,0,100,70),effects:clamp(raw.effects,0,100,80),music:clamp(raw.music,0,100,30),fov:clamp(raw.fov,55,100,75),quality:clamp(raw.quality,.5,2,1),sensitivity:clamp(raw.sensitivity,30,200,100),invertY:raw.invertY===true,buttonSize:clamp(raw.buttonSize,70,150,100),buttons};
}
// Locale is a language preference, not verified physical location or nationality.
export function detectLanguage(preferred=[]) {
  const items=Array.isArray(preferred)?preferred:[preferred];
  const mapping={ru:'ru',en:'en-US',es:'es',pt:'pt-BR',fr:'fr',de:'de',hi:'hi',ar:'ar',zh:'zh-CN',ja:'ja'};
  for(const value of items) if(typeof value==='string') {const found=mapping[value.toLowerCase().split(/[-_]/)[0]];if(found)return found;}
  return 'ru';
}
export function loadSettings(storage,preferred=[]) {
  try { const raw=storage?.getItem(SETTINGS_KEY); return raw ? sanitizeSettings(JSON.parse(raw)) : sanitizeSettings({language:detectLanguage(preferred)}); }
  catch (_) { return sanitizeSettings({language:detectLanguage(preferred)}); }
}
export function storeSettings(storage,value) { try {storage?.setItem(SETTINGS_KEY,JSON.stringify(sanitizeSettings(value)));return !!storage;} catch (_) {return false;} }
