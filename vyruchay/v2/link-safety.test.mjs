import assert from 'node:assert/strict';
import {referralInput,assessLink,inspectSharedMessage} from './link-safety.mjs';
assert.equal(referralInput('Привет! Моя ссылка: https://example.org/ref?id=42').value,'Привет! Моя ссылка: https://example.org/ref?id=42');
assert.equal(referralInput('Зарегистрируйся', [{type:'text_link',url:'https://example.org/ref',offset:0,length:13}]).value,'Зарегистрируйся\nhttps://example.org/ref');
assert.equal(referralInput('😀 https://example.org/a', [{type:'url',offset:3,length:21}]).value,'😀 https://example.org/a');
assert.equal(referralInput('CODE-123').value,'CODE-123');
assert.ok(referralInput('https://a.example https://b.example').error);
assert.ok(referralInput('http://example.org').error);
for (const s of ['https://user:password@example.org','https://127.0.0.1/test','https://[::1]/','https://localhost/','https://2130706433/']) assert.equal(assessLink(s).blocked,true,s);
assert.ok(assessLink('https://bit.ly/example').warning.includes('сокращённая'));
assert.ok(assessLink('https://xn--e1afmkfd.xn--p1ai').warning.includes('интернациональный'));
assert.ok(!assessLink('https://example.org/ref').blocked);
console.log('link safety tests passed');

const hidden=inspectSharedMessage('Нажми здесь',[{type:'text_link',url:'https://bit.ly/test'}]);
assert.match(hidden.display,/https:\/\/bit.ly/);assert.match(hidden.warning,/Сокращённая/);
assert.match(inspectSharedMessage('Открой http://127.0.0.1/test').warning,/подозрительный/);
assert.equal(inspectSharedMessage('Без ссылки').warning,'');
assert.ok(referralInput('x'.repeat(990),[{type:'text_link',url:'https://example.com/'}]).error);
