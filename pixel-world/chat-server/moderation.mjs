// A deliberately small, auditable baseline, not a complete safety system.
// No raw text or matching words are logged. Reject; do not punish user accounts.
const translit={а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ы:'y',э:'e',ю:'yu',я:'ya',ь:'',ъ:'',і:'i',ї:'i',є:'e',ѕ:'s',ӏ:'l',α:'a',ο:'o'};
const leet={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s'};
// Restricted roots; English terms use boundaries, Russian stems permit inflections.
const roots=[['fuck',true],['shit',true],['bitch',true],['cunt',true],['pizd',true],['huy',true],['blyad',true],['yob',true],['yeb',true],['ebal',true],['ebat',true],['eban',true],['eblo',true],['eblan',true],['ebash',true]];
const forms=roots.map(([root,suffix])=>new RegExp('(?<![a-z])'+[...root].join('[^a-z]{0,3}')+(suffix?'[a-z]*':'')+'(?![a-z])','u'));
export function normalizedForModeration(value) {
  let result='';
  for(const c of String(value).normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu,'')) result+=translit[c]??leet[c]??c;
  return result.normalize('NFKD').replace(/\p{M}/gu,'');
}
export function moderateText(value) {
  if(typeof value!=='string' || !value.trim()) return {allowed:false,reason:'empty'};
  const normalized=normalizedForModeration(value);
  return forms.some(pattern=>pattern.test(normalized)) ? {allowed:false,reason:'restricted'} : {allowed:true};
}
