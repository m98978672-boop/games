// Validate dimensions and compressed size *before* decoding untrusted images.
import {RatCoreError} from '../core/seal.js';
export function safeTextureImageBytes(input){
  const d=input instanceof Uint8Array?input:input instanceof ArrayBuffer?new Uint8Array(input):null;
  if(!d||d.length<16||d.length>8*1024*1024)throw new RatCoreError('RC-201','Неверный размер изображения','Передай PNG/JPEG не более 8 МиБ.');
  let w=0,h=0;
  if(d[0]===137&&d[1]===80&&d[2]===78&&d[3]===71){
    if(d.length<24)throw new RatCoreError('RC-201','Оборван PNG','Не удалось прочитать размеры.');
    const v=new DataView(d.buffer,d.byteOffset,d.byteLength);
    if(v.getUint32(8,false)!==13||String.fromCharCode(...d.subarray(12,16))!=='IHDR')throw new RatCoreError('RC-201','Неверный заголовок PNG','Нужен IHDR в начале.');
    w=v.getUint32(16,false);h=v.getUint32(20,false);
    let p=8,headers=0,ended=false;
    while(p+12<=d.length){const len=v.getUint32(p,false),end=p+12+len;if(end>d.length)throw new RatCoreError('RC-201','Оборван PNG','Блок выходит за пределы файла.');const type=String.fromCharCode(...d.subarray(p+4,p+8));if(type==='IHDR'&&++headers>1)throw new RatCoreError('RC-201','Повторный IHDR','Проверь PNG.');p=end;if(type==='IEND'){ended=true;break;}}
    if(!ended)throw new RatCoreError('RC-201','Нет IEND','Проверь PNG.');
  }else if(d[0]===255&&d[1]===216){
    let p=2;while(p+4<=d.length){
      if(d[p++]!==255)throw new RatCoreError('RC-201','Повреждён JPEG','Не удалось прочитать заголовок.');
      while(p<d.length&&d[p]===255)p++;
      const marker=d[p++];if(marker===0xd9||marker===0xda)break;if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if(p+2>d.length)break;const len=(d[p]<<8)|d[p+1];if(len<2||p+len>d.length)break;
      if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){if(len<8)break;if(w||h)throw new RatCoreError('RC-201','Повторный заголовок JPEG','Проверь JPEG.');h=(d[p+3]<<8)|d[p+4];w=(d[p+5]<<8)|d[p+6];}p+=len;
    }
  }else throw new RatCoreError('RC-202','Неподдерживаемая текстура','Нужен PNG или JPEG.');
  if(!w||!h||w>2048||h>2048||w*h>2048*2048)throw new RatCoreError('RC-204','Недопустимый размер текстуры','Максимум 2048 × 2048 пикселей.');
  return d;
}
