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


def cropped_main_menu_candidates(text):
    """Recover a partly obscured Single Player label, only with menu landmarks.

    Input is TSV from a 2x crop at (240,230)-(560,520). The exact bounded
    landmarks prevent guessing a target on a mission screen. OCR suggests a
    button; the model still chooses it, and no click is evidence of gameplay.
    """
    if not isinstance(text, str) or len(text) > 1_000_000:
        raise ValueError('Invalid OCR result')
    words = []
    for row in csv.DictReader(io.StringIO(text), delimiter='\t'):
        try:
            word = re.sub(r'[^A-Za-z]', '', row['text']).lower()
            conf = float(row['conf'])
            x, y, w, h = (int(row[k]) for k in ('left', 'top', 'width', 'height'))
        except (KeyError, TypeError, ValueError):
            continue
        if conf >= 70 and word and 0 <= x < 640 and 0 <= y < 580 and w > 0 and h > 0 and x+w <= 640 and y+h <= 580:
            words.append((word, x, y, w, h))
    def find(names, x1, x2, y1, y2):
        return next((w for w in words if w[0] in names and x1 <= w[1] <= x2 and y1 <= w[2] <= y2), None)
    first = find({'single', 'ingle', 'ngle'}, 140, 240, 70, 110)
    second = find({'player', 'play', 'pla', 'pl'}, 300, 360, 70, 110)
    tutorial = find({'tutorial'}, 180, 270, 190, 250)
    options = find({'options'}, 180, 270, 280, 330)
    quit_word = find({'quit'}, 170, 230, 490, 530)
    game = find({'game'}, 290, 350, 490, 530)
    if not all((first, second, tutorial, options, quit_word, game)):
        return []
    left = min(first[1], second[1]); right = max(first[1]+first[3], second[1]+second[3])
    top = min(first[2], second[2]); bottom = max(first[2]+first[4], second[2]+second[4])
    return [{'label': 'single player', 'at': (240+(left+right)//4, 230+(top+bottom)//4)}]


def cropped_campaign_menu_candidates(text):
    """Find a partially obscured New Campaign label on a verified submenu.

    The green-channel 2x crop recovers fragments of the top label and several
    independent, positioned submenu labels. Never infer gameplay from a click.
    """
    if not isinstance(text, str) or len(text) > 1_000_000:
        raise ValueError('Invalid OCR result')
    words = []
    for row in csv.DictReader(io.StringIO(text), delimiter='\t'):
        try:
            word = re.sub(r'[^A-Za-z]', '', row['text']).lower()
            conf = float(row['conf'])
            x, y, w, h = (int(row[k]) for k in ('left', 'top', 'width', 'height'))
        except (KeyError, TypeError, ValueError):
            continue
        if conf >= 70 and word and 0 <= x < 640 and 0 <= y < 580 and w > 0 and h > 0 and x+w <= 640 and y+h <= 580:
            words.append((word, x, y))
    def find(names, x1, x2, y1, y2):
        return any(word in names and x1 <= x <= x2 and y1 <= y <= y2 for word, x, y in words)
    required = (
        find({'w', 'new'}, 180, 230, 80, 110),
        find({'cam', 'campaign'}, 250, 290, 80, 110),
        find({'challenges'}, 170, 220, 190, 240),
        find({'load'}, 50, 90, 280, 315),
        find({'campaign'}, 180, 220, 280, 315),
        find({'game'}, 430, 460, 280, 315),
        find({'skirmish'}, 190, 230, 350, 390),
    )
    return [{'label': 'new campaign', 'at': (400, 285)}] if all(required) else []


def scan_menu(png):
    if not isinstance(png, bytes) or not 0 < len(png) <= 2_000_000:
        raise ValueError('Invalid screenshot')
    with Image.open(io.BytesIO(png)) as image:
        if image.format != 'PNG' or image.size != (800, 600):
            raise ValueError('Expected an 800x600 PNG screenshot')
        gray = ImageOps.autocontrast(image.convert('L'))
        boosted = ImageEnhance.Contrast(gray).enhance(2)
        cropped = ImageOps.autocontrast(image.convert('L').crop((240, 230, 560, 520))).resize((640, 580))
        cropped_buffer = io.BytesIO()
        cropped.save(cropped_buffer, format='PNG')
        green = ImageOps.autocontrast(image.convert('RGB').getchannel('G').crop((240, 230, 560, 520))).resize((640, 580))
        green_buffer = io.BytesIO()
        green.save(green_buffer, format='PNG')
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
    if not found:
        proc = subprocess.run(['tesseract', 'stdin', 'stdout', '--psm', '11', 'tsv'],
                              input=cropped_buffer.getvalue(), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              timeout=20, check=True)
        found.extend(cropped_main_menu_candidates(proc.stdout.decode('utf-8', errors='replace')))
    if not found:
        proc = subprocess.run(['tesseract', 'stdin', 'stdout', '--psm', '11', 'tsv'],
                              input=green_buffer.getvalue(), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              timeout=20, check=True)
        found.extend(cropped_campaign_menu_candidates(proc.stdout.decode('utf-8', errors='replace')))
    return sorted(found, key=lambda c: (c['at'][1], c['at'][0]))[:16]
