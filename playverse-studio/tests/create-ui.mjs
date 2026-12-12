import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

class Element {
  constructor() { this.value = ''; this.textContent = ''; this.children = []; this.listeners = {}; this.checked = false; this.className = ''; this.disabled = false; this.scrollHeight = 0; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute() {}
  remove() { this.removed = true; }
  focus() {}
}
const elements = new Map();
const document = {
  documentElement: {dataset:{}},
  querySelector(selector) { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector); },
  createElement() { return new Element(); },
};
let resolveFetch, lastPayload;
const fetch = (_url, options) => { lastPayload = JSON.parse(options.body); return new Promise(resolve => { resolveFetch = resolve; }); };
const context = vm.createContext({document, location:{hostname:'m98978672-boop.github.io'}, fetch, AbortController, setTimeout, clearTimeout, setInterval, clearInterval, Date, URL, Blob, confirm:()=>true, innerWidth:800, innerHeight:800});
vm.runInContext(await readFile(new URL('../workspace.js', import.meta.url), 'utf8'), context);
vm.runInContext(await readFile(new URL('../virtual-terminal.js', import.meta.url), 'utf8'), context);
vm.runInContext(await readFile(new URL('../create.js', import.meta.url), 'utf8'), context);
assert.equal(document.documentElement.dataset.theme, 'dark');
document.querySelector('#theme-toggle').onclick();
assert.equal(document.documentElement.dataset.theme, 'light');
document.querySelector('#editor').hidden = true;
const form = document.querySelector('#form'), prompt = document.querySelector('#prompt'), status = document.querySelector('#status'), send = document.querySelector('#send'), messages = document.querySelector('#messages');
prompt.value = 'Создай игру';
const first = form.listeners.submit({preventDefault(){}});
assert.equal(send.disabled, true);
const pending = messages.children.at(-1);
assert.equal(pending.className, 'message-row progress-row');
assert.match(pending.children[1].children[1].textContent, /Отправляю запрос/);
resolveFetch({ok:false,status:429,json:async()=>({error:'Общий лимит исчерпан.'})});
await first;
assert.equal(send.disabled, false);
assert.equal(pending.removed, true);
assert.match(status.textContent, /Общий лимит исчерпан.*429/);
assert.equal(prompt.value, 'Создай игру');
assert.match(messages.children.at(-1).children.at(-1).textContent, /Общий лимит исчерпан/);
const second = form.listeners.submit({preventDefault(){}});
resolveFetch({ok:true,status:200,json:async()=>({files:{'index.html':'<!doctype html><html><body>Готово</body></html>'}})});
await second;
assert.match(document.querySelector('#preview').srcdoc, /Готово/);
assert.equal(status.textContent, '');
assert.equal(send.disabled, false);
document.querySelector('#mode-chat').onclick();
prompt.value = 'Объясни идею';
const third = form.listeners.submit({preventDefault(){}});
assert.equal(lastPayload.action, 'chat');
resolveFetch({ok:true,status:200,json:async()=>({text:'Привет! Вот объяснение.'})});
await third;
assert.match(messages.children.at(-1).children.at(-1).textContent, /Вот объяснение/);
assert.match(document.querySelector('#preview').srcdoc, /Готово/);
prompt.value = 'Продолжи';
const fourth = form.listeners.submit({preventDefault(){}});
assert.equal(lastPayload.history.length, 2);
resolveFetch({ok:true,status:200,json:async()=>({text:'Продолжение.'})});
await fourth;
document.querySelector('#view-code').onclick();
assert.equal(document.querySelector('#editor').hidden, false);
document.querySelector('#code').value = '<html><body>Ручная правка</body></html>';
document.querySelector('#run-code').onclick();
assert.match(document.querySelector('#preview').srcdoc, /Ручная правка/);
document.querySelector('#terminal-input').value = 'ls';
document.querySelector('#terminal-form').listeners.submit({preventDefault(){}});
assert.match(document.querySelector('#terminal-output').textContent, /index.html/);
console.log('create-ui: theme, progress, errors, chat, editor, terminal and preview OK');
