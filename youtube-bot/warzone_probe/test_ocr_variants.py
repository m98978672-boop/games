"""One-shot menu OCR analysis, never chooses or performs game actions."""
import io
import json
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageOps, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from warzone_menu_ocr import candidates_from_tsv
im = Image.open(sys.argv[1]).convert('RGB')
variants = {'raw': im, 'contrast': ImageEnhance.Contrast(ImageOps.grayscale(im)).enhance(2),
            'autocontrast': ImageOps.autocontrast(ImageOps.grayscale(im)),
            'invert': ImageOps.invert(ImageOps.autocontrast(ImageOps.grayscale(im)))}
for name, image in variants.items():
    buf = io.BytesIO(); image.save(buf, format='PNG')
    proc = subprocess.run(['tesseract','stdin','stdout','--psm','11','tsv'],input=buf.getvalue(), capture_output=True,check=True,timeout=30)
    tsv=proc.stdout.decode('utf-8',errors='replace')
    parsed=candidates_from_tsv(tsv)
    rows=[line.split('\t')[-1] for line in tsv.splitlines()[1:] if len(line.split('\t'))>=12 and line.split('\t')[-1]]
    msg=json.dumps({'variant':name,'candidates':parsed,'recognized_words':rows[:80]},ensure_ascii=True)
    print('::notice::OCRDIAG '+msg)
# Inspect the central menu independently of visually busy page backgrounds.
for channel in ('gray', 'red', 'green', 'blue'):
    crop = im.crop((240, 230, 560, 520))
    if channel == 'gray':
        crop = ImageOps.grayscale(crop)
    else:
        crop = crop.getchannel({'red': 'R', 'green': 'G', 'blue': 'B'}[channel])
    crop = ImageOps.autocontrast(crop).resize((640, 580))
    for psm in (6, 11):
        buf = io.BytesIO(); crop.save(buf, format='PNG')
        proc = subprocess.run(['tesseract', 'stdin', 'stdout', '--psm', str(psm), 'tsv'],
                              input=buf.getvalue(), capture_output=True, check=True, timeout=30)
        import csv
        rows = [r for r in csv.DictReader(io.StringIO(proc.stdout.decode('utf-8', errors='replace')), delimiter='\t') if r.get('text', '').strip()]
        summary = [{k: r[k] for k in ('text', 'conf', 'left', 'top', 'width', 'height')} for r in rows[:25]]
        print('::notice::OCRCROP ' + json.dumps({'channel': channel, 'psm': psm, 'words': summary}, ensure_ascii=True))
