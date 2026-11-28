"""Untrusted OCR menu candidates for model-selected desktop input.

OCR is assistance, not a model decision or proof of gameplay. Only a small set
of known navigation labels is eligible; text never becomes code or a command.
"""
import csv
import io
import re
import subprocess
from PIL import Image, ImageOps, ImageEnhance
from collections import defaultdict

# Navigation options only, not game actions or an instruction script.
# User requested the story campaign, not skirmishes or tutorials.  The OCR
# candidates are assistance; the model still chooses whether and what to click.
LABELS = ('single player', 'new campaign', 'alpha campaign',
          'easy', 'normal', 'hard', 'insane', 'start game', 'continue',
          'return', 'back')


def candidates_from_tsv(text):
    if not isinstance(text, str) or len(text) > 1_000_000:
        raise ValueError('Invalid OCR result')
    groups = defaultdict(list)
    for row in csv.DictReader(io.StringIO(text), delimiter='\t'):
        try:
            word = re.sub(r'[^A-Za-z]', '', row['text']).lower()
            conf = float(row['conf'])
            x,y,w,h = (int(row[k]) for k in ('left','top','width','height'))
            key = tuple(row[k] for k in ('page_num','block_num','par_num','line_num'))
        except (KeyError, TypeError, ValueError):
            continue
        if word and conf >= 25 and x >= 0 and y >= 0 and w > 0 and h > 0 and x+w <= 800 and y+h <= 600:
            groups[key].append((x,y,w,h,word))
    choices = []
    for words in groups.values():
        words.sort()
        normalized = ' '.join(v[4] for v in words)
        # A first-run in-game notice covers the mission screen when optional
        # campaign movies are absent. Match its exact visible heading, within
        # the known dialog area, before exposing the safe Dismiss target. This
        # is UI housekeeping, not a gameplay move or evidence of progress.
        if normalized == 'campaign videos are missing':
            x1, y1 = min(w[0] for w in words), min(w[1] for w in words)
            if 130 <= x1 <= 190 and 0 <= y1 <= 65:
                return [{'label': 'dismiss missing videos', 'at': (450, 80)}]
        label = next((s for s in LABELS if normalized == s), None)
        if not label:
            continue
        x1 = min(w[0] for w in words); y1 = min(w[1] for w in words)
        x2 = max(w[0]+w[2] for w in words); y2 = max(w[1]+w[3] for w in words)
        choices.append({'label': label, 'at': ((x1+x2)//2, (y1+y2)//2)})
    return sorted(choices, key=lambda c: (c['at'][1], c['at'][0]))[:16]


def scan_menu(png):
    if not isinstance(png, bytes) or not 0 < len(png) <= 2_000_000:
        raise ValueError('Invalid screenshot')
    with Image.open(io.BytesIO(png)) as image:
        if image.format != 'PNG' or image.size != (800, 600):
            raise ValueError('Expected an 800x600 PNG screenshot')
        gray = ImageOps.autocontrast(image.convert('L'))
        boosted = ImageEnhance.Contrast(gray).enhance(2)
        variants = [png]
        for variant in (gray, boosted):
            out = io.BytesIO()
            variant.save(out, format='PNG')
            variants.append(out.getvalue())
    found = []
    for content in variants:
        proc = subprocess.run(['tesseract', 'stdin', 'stdout', '--psm', '11', 'tsv'],
                              input=content, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              timeout=20, check=True)
        for item in candidates_from_tsv(proc.stdout.decode('utf-8', errors='replace')):
            # Multiple preprocessing passes can identify the same button.
            if not any(item['label'] == prior['label'] and
                       abs(item['at'][0]-prior['at'][0]) < 25 and
                       abs(item['at'][1]-prior['at'][1]) < 25 for prior in found):
                found.append(item)
    return sorted(found, key=lambda c: (c['at'][1], c['at'][0]))[:16]
