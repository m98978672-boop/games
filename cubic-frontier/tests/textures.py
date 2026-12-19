"""Verify PNG dimensions and every decoded RGB pixel against the source artwork."""
from pathlib import Path
import json
import struct
import subprocess
import zlib

root=Path(__file__).resolve().parents[1]
subprocess.run(['python3',str(root/'tools/generate-textures.py'),'--check'],check=True)
art=json.loads((root/'assets/textures16.json').read_text(encoding='utf-8'))
expected={'Grass','Dirt','Stone','Ore','Wood','Leaf','Reinforced','GrassSide','WoodTop','Planks','Brick','Cobble','Bedrock','Crystal','Cloth','Skin','Zombie','Skeleton','Creeper','Boss'}
assert set(art)==expected
assert {p.stem for p in (root/'assets/textures').glob('*.png')}==expected
for name,texture in art.items():
    data=(root/'assets/textures'/f'{name}.png').read_bytes()
    assert data[:8]==b'\x89PNG\r\n\x1a\n'
    pos=8; body=b''; header=None; ended=False
    while pos<len(data):
        length=struct.unpack('>I',data[pos:pos+4])[0]
        kind=data[pos+4:pos+8]; content=data[pos+8:pos+8+length]
        checksum=struct.unpack('>I',data[pos+8+length:pos+12+length])[0]
        assert checksum==zlib.crc32(kind+content)&0xffffffff
        pos+=12+length
        if kind==b'IHDR': header=struct.unpack('>IIBBBBB',content)
        elif kind==b'IDAT': body+=content
        elif kind==b'IEND': ended=True;break
    assert ended and header==(16,16,8,2,0,0,0), (name,header)
    raw=zlib.decompress(body)
    assert len(raw)==16*(1+16*3)
    for y,row in enumerate(texture['rows']):
        start=y*(1+16*3)
        assert raw[start]==0
        expected=b''.join(bytes(texture['palette'][int(c)]) for c in row)
        assert raw[start+1:start+49]==expected, (name,y)
print('Texture PNGs: twenty originals, exactly 16x16 and every pixel matches the game data passed')
