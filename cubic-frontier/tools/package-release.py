"""Package the Studio place and the original 16x16 source textures."""
from pathlib import Path
import json
import subprocess
import zipfile

root=Path(__file__).resolve().parents[1]
subprocess.run(['python3',str(root/'tools/generate-textures.py'),'--check'],check=True)
place=root/'CubicFrontier.rbxlx'
assert place.is_file(), 'build CubicFrontier.rbxlx before packaging'
names=json.loads((root/'assets/textures16.json').read_text(encoding='utf-8'))
with zipfile.ZipFile(root/'CubicFrontier.zip','w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
    archive.write(place,'CubicFrontier.rbxlx')
    for name in sorted(names):
        archive.write(root/'assets/textures'/f'{name}.png',f'textures/{name}.png')
print(f'Packaged place and {len(names)} source textures')
