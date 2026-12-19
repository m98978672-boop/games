/* Упрощённая панель поверх three.js editor r170, с сохранением истории команд. */
import * as THREE from 'three';
import { AddObjectCommand } from './js/commands/AddObjectCommand.js';
import { SetMaterialColorCommand } from './js/commands/SetMaterialColorCommand.js';
import { SetMaterialValueCommand } from './js/commands/SetMaterialValueCommand.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

function ensureLights(editor) {
  let hasLight = false;
  editor.scene.traverse(o => { if (o.isLight) hasLight = true; });
  if (!hasLight) {
    const ambient = new THREE.HemisphereLight(0xffffff, 0x666677, 1.8); ambient.name = 'Свет';
    const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(5, 8, 6); sun.name = 'Направленный свет';
    editor.addObject(ambient); editor.addObject(sun);
  }
}
function addShape(editor, kind) {
  ensureLights(editor);
  const geometries = { box: () => new THREE.BoxGeometry(1.6,1.6,1.6), sphere: () => new THREE.SphereGeometry(1,32,20), cylinder: () => new THREE.CylinderGeometry(.8,.8,1.6,32), cone: () => new THREE.ConeGeometry(.8,1.6,32) };
  if (!geometries[kind]) return;
  const names = {box:'Куб',sphere:'Сфера',cylinder:'Цилиндр',cone:'Конус'};
  const mesh = new THREE.Mesh(geometries[kind](), new THREE.MeshStandardMaterial({color:0xb3c9da,roughness:.6,metalness:0}));
  mesh.name = names[kind];
  editor.execute(new AddObjectCommand(editor,mesh)); editor.select(mesh);
}
export function addStarterScene(editor) { addShape(editor, 'box'); }
export function installGamesControls(editor) {
  const panel = document.createElement('aside'); panel.id = 'games-controls'; panel.setAttribute('aria-label','Быстрые инструменты');
  panel.innerHTML = `<div class="games-title"><strong>форма<span>.</span></strong><div><button type="button" data-help aria-label="Обучение">?</button> <button type="button" data-collapse aria-label="Показать или скрыть инструменты" aria-expanded="true">☰</button></div></div>
    <div class="games-help" hidden>Добавьте форму, выберите её на сцене. W — перемещение, E — поворот, R — масштаб; тяните цветные оси. ЛКМ — вращать камеру, правая кнопка — сдвиг, колесо — приближение. Цвет и материал применяются к выделенному объекту. Свободная камера: WASD, Q/E, Shift; обзор — мышью. Лепка вершин доступна в прежнем редакторе.</div>
    <span class="games-caption">ДОБАВИТЬ</span><div class="games-grid"><button data-shape="box">Куб</button><button data-shape="sphere">Сфера</button><button data-shape="cylinder">Цилиндр</button><button data-shape="cone">Конус</button></div>
    <span class="games-caption">ИЗМЕНИТЬ</span><div class="games-grid"><button data-mode="translate">Двигать</button><button data-mode="rotate">Повернуть</button><button data-mode="scale">Масштаб</button><button data-action="undo">Отменить</button></div>
    <button class="games-flight" type="button" data-flight aria-pressed="false">Свободная камера</button>
    <button class="games-flight" type="button" data-lock hidden>Захватить мышь</button>
    <label class="games-field">Цвет <input type="color" data-color value="#b3c9da" aria-label="Цвет выделенной модели"></label>
    <label class="games-field">Материал <select data-material><option value="matte">Матовый</option><option value="gloss">Глянцевый</option><option value="metal">Металл</option></select></label>
    <div class="games-grid"><button data-action="import">Открыть модель</button><button data-action="export">Скачать GLB</button></div>
    <input type="file" data-file accept=".glb,.obj,.stl,.ply" hidden><p class="games-status" role="status">Нажмите ? для подсказок. Выберите объект или добавьте форму.</p>
    <a href="../../../classic.html">Прежний редактор с лепкой ↗</a> · <a href="../../../../index.html">Games ↗</a>`;
  document.body.appendChild(panel);
  const status = panel.querySelector('.games-status');
  const collapse = panel.querySelector('[data-collapse]');
  function setCollapsed(value) { panel.classList.toggle('is-collapsed',value); collapse.setAttribute('aria-expanded',String(!value)); }
  collapse.onclick=()=>setCollapsed(!panel.classList.contains('is-collapsed'));
  if (window.matchMedia('(max-width: 600px)').matches) setCollapsed(true);
  panel.querySelector('[data-help]').onclick = () => { const help=panel.querySelector('.games-help'); help.hidden=!help.hidden; };
  panel.querySelectorAll('[data-shape]').forEach(button => button.onclick=()=>{ addShape(editor,button.dataset.shape); status.textContent='Форма добавлена. Тяните оси для перемещения.'; });
  panel.querySelectorAll('[data-mode]').forEach(button => button.onclick=()=>{ editor.signals.transformModeChanged.dispatch(button.dataset.mode); status.textContent='Выберите модель и потяните цветные оси.'; });
  panel.querySelector('[data-action="undo"]').onclick=()=>editor.undo();
  const flyButton=panel.querySelector('[data-flight]'), lockButton=panel.querySelector('[data-lock]');
  flyButton.onclick=()=>{ const next=!editor.gamesFlight; editor.setGamesFlight(next); flyButton.setAttribute('aria-pressed',String(next)); flyButton.textContent=next?'Вернуться к редактированию':'Свободная камера'; lockButton.hidden=!next; status.textContent=next?'WASD — движение, Q/E — вниз/вверх, Shift — быстрее. Перетащите мышь для обзора.':'Камера выключена. Выберите модель.'; };
  lockButton.onclick=()=>editor.lockGamesMouse();
  window.addEventListener('blur',()=>{ flyButton.setAttribute('aria-pressed','false'); flyButton.textContent='Свободная камера'; lockButton.hidden=true; });
  panel.querySelector('[data-action="import"]').onclick=()=>panel.querySelector('[data-file]').click();
  panel.querySelector('[data-file]').onchange=e=>{ if(e.target.files.length) editor.loader.loadFiles(e.target.files); e.target.value=''; };
  panel.querySelector('[data-color]').oninput=e=>{
    const obj=editor.selected, mat=obj && obj.material;
    if(!mat || Array.isArray(mat) || !mat.color){ status.textContent='Сначала выберите модель с материалом.'; return; }
    editor.execute(new SetMaterialColorCommand(editor,obj,'color',parseInt(e.target.value.slice(1),16))); status.textContent='Цвет изменён.';
  };
  panel.querySelector('[data-material]').onchange=e=>{
    const obj=editor.selected, mat=obj && obj.material;
    if(!mat || Array.isArray(mat) || !('roughness' in mat)){ status.textContent='Выберите модель с материалом Standard.'; return; }
    const presets={matte:[.85,0],gloss:[.12,0],metal:[.28,1]}, [roughness,metalness]=presets[e.target.value];
    editor.execute(new SetMaterialValueCommand(editor,obj,'roughness',roughness)); editor.execute(new SetMaterialValueCommand(editor,obj,'metalness',metalness)); status.textContent='Материал изменён.';
  };
  panel.querySelector('[data-action="export"]').onclick=async()=>{
    try { status.textContent='Подготовка GLB…'; const result=await new GLTFExporter().parseAsync(editor.scene,{binary:true});
      const blob=new Blob([result],{type:'model/gltf-binary'}),url=URL.createObjectURL(blob),a=document.createElement('a'); a.href=url; a.download='model.glb'; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); status.textContent='GLB скачан.';
    } catch(error){ status.textContent='Ошибка экспорта: '+error.message; }
  };
  editor.signals.objectSelected.add(object=>{ if(object?.material && !Array.isArray(object.material) && object.material.color) panel.querySelector('[data-color]').value='#'+object.material.color.getHexString(); });
}
