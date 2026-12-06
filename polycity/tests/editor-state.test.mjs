import {test} from 'node:test';import assert from 'node:assert/strict';
import {emptyScene,validateScene,MAX_OBJECTS} from '../editor-state.js';
const o={id:'obj-1',source:'city:nature-kit/tree-default',x:0,y:1,h:0,yaw:90,scale:1};
test('сцена хранит только ссылки на модели и допустимые преобразования',()=>{
 assert.deepEqual(validateScene(emptyScene()),emptyScene());
 for(const source of ['map:building-repair','map:building-south-repair'])assert.equal(validateScene({version:1,objects:[{...o,source}]}).objects[0].source,source);
 assert.deepEqual(validateScene({version:1,objects:[{...o,extra:'ignored'}]}),{version:1,objects:[o]});
 assert.throws(()=>validateScene({version:1,objects:[o,o]}));
 for(const invalid of [{...o,scale:0},{...o,x:491},{...o,h:NaN},{...o,source:'https://evil.example/model'},{...o,id:'__proto__'}])assert.throws(()=>validateScene({version:1,objects:[invalid]}));
 assert.throws(()=>validateScene({version:1,objects:Array(MAX_OBJECTS+1).fill(o)}));
 assert.throws(()=>validateScene({version:2,objects:[]}));
});
