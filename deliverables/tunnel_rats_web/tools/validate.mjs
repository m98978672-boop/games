import fs from 'fs';
const api = JSON.parse(fs.readFileSync('tools/api.json','utf8'));
const scene = JSON.parse(fs.readFileSync('src/data/scene.json','utf8'));
const classes = Object.fromEntries(api.Classes.map(c=>[c.Name,c]));
const enums = Object.fromEntries(api.Enums.map(e=>[e.Name,new Set(e.Items.map(i=>i.Name))]));
let errors = 0; const err = m => { errors++; console.log('ERR', m); };
const findMember = (cls, name) => { let c = classes[cls]; while (c) { const m = c.Members.find(m=>m.Name===name && m.MemberType==='Property'); if (m) return m; c = classes[c.Superclass]; } return null; };
for (const [cls, n] of Object.entries(scene.log.classes)) { const c = classes[cls]; if (!c) err(`class ${cls} missing`); else if ((c.Tags||[]).includes('NotCreatable')) err(`class ${cls} NotCreatable`); }
for (const [cls, props] of Object.entries(scene.log.props)) {
  if (!classes[cls]) { err(`class ${cls} missing (props)`); continue; }
  for (const p of props) { const m = findMember(cls, p); if (!m) { err(`${cls}.${p} not a property`); continue; }
    const tags = m.Tags||[]; if (tags.includes('ReadOnly')||tags.includes('NotScriptable')) err(`${cls}.${p} tags ${tags}`);
    const w = m.Security?.Write ?? m.Security; if (!['None','PluginSecurity','LocalUserSecurity'].includes(w)) err(`${cls}.${p} write security ${w}`);
    if (tags.includes('Deprecated')) console.log('WARN deprecated', cls, p);
  }
}
for (const e of scene.log.enums) { const [t,i] = e.split('.'); if (!enums[t]) err(`Enum ${t} missing`); else if (!enums[t].has(i)) err(`Enum ${e} missing item`); }
const cnt = Object.values(scene.log.classes).reduce((a,b)=>a+b,0);
console.log(`validated: ${Object.keys(scene.log.props).length} classes w/ props, ${scene.log.enums.length} enum items, ${cnt} created instances, errors=${errors}`);
console.log('configCheck:', scene.log.configCheck, '| modules:', scene.log.modules.join('; '), '| waypoint:', scene.log.waypoint);
console.log('prints:', scene.log.prints.join(' | '));
