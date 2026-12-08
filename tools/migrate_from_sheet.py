"""One-time migration: HR Tracker Google Sheet (xlsx export) -> Herd Book backup JSON.

Usage:
    python3 -I tools/migrate_from_sheet.py <sheet.xlsx> <out.json>

The output is a normal Herd Book backup file: open the app, Backup -> Restore,
pick the file. Nothing from the sheet is written into this repository.

What moves:
  * every row of the Horses tab (typed columns as data; the sheet's calculated
    coat colour / genotype / carries / pattern are kept as a snapshot until the
    colour engine is ported)
  * the photo anchored in column A of each row (shrunk to 360 px JPEG)
  * the Setup dropdown lists
  * Studs & Vials input rows, the Goals definitions and the Sales ranch box
"""
import sys, json, io, re, uuid, zipfile, datetime
import xml.etree.ElementTree as ET
import openpyxl
from PIL import Image

SRC, OUT = sys.argv[1], sys.argv[2]

wb = openpyxl.load_workbook(SRC, read_only=True, data_only=True)


def clean(v):
    if v is None:
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    if isinstance(v, datetime.datetime):
        return v.date().isoformat()
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


# ---------------------------------------------------------------- Horses
ws = wb['Horses']
rows = list(ws.iter_rows(min_row=3, max_col=81, values_only=True))
HEAD = rows[0]
ix = {h: i for i, h in enumerate(HEAD)}

CONFO = ['Walk', 'Trot', 'Canter', 'Gallop', 'Posture', 'Head', 'Neck', 'Back',
         'Shoulders', 'Front legs', 'Hindquarters', 'Socks']
CONFO_KEYS = ['walk', 'trot', 'canter', 'gallop', 'posture', 'head', 'neck', 'back',
              'shoulders', 'frontLegs', 'hindquarters', 'socks']
HEALTH = ['Fertility', 'Colic resistance', 'Hoof quality', 'Back problems',
          'Respiratory disease', 'Resistance to lameness']
HEALTH_KEYS = ['fertility', 'colic', 'hoof', 'backProblems', 'respiratory', 'lameness']
GPS = ['Acceleration', 'Agility', 'Balance', 'Bascule', 'Pulling power', 'Speed',
       'Sprint', 'Stamina', 'Strength', 'Surefootedness']
GPS_KEYS = ['acceleration', 'agility', 'balance', 'bascule', 'pullingPower', 'speed',
            'sprint', 'stamina', 'strength', 'surefootedness']
GENES = ['Extension', 'Agouti', 'Cream/Pearl', 'Dun', 'Champagne', 'Silver', 'Grey',
         'Frame (OLW)', 'Splash (SW1)', 'Flaxen', 'Rabicano', 'Appaloosa (LP)', 'PATN1']
GENE_KEYS = ['extension', 'agouti', 'creamPearl', 'dun', 'champagne', 'silver', 'grey',
             'frame', 'splash', 'flaxen', 'rabicano', 'lp', 'patn1']

now = datetime.datetime.utcnow().isoformat() + 'Z'
horses, row_of = [], {}
for n, r in enumerate(rows[1:], start=4):
    g = lambda col: clean(r[ix[col]])
    name = g('Name')
    if not name:
        continue
    url = g('Horse URL')
    hr_id = g('ID 🔒')
    if not hr_id and url:
        m = re.search(r'/horses/(\d+)', url)
        hr_id = m.group(1) if m else None
    h = {
        'id': uuid.uuid4().hex[:12],
        'hrId': str(hr_id) if hr_id else None,
        'name': str(name),
        'breed': g('Breed'), 'gender': g('Gender'), 'status': g('Status'),
        'stable': g('Stable'),
        '_sire': g('Sire'), '_dam': g('Dam'),
        'bredBy': g('Bred By'), 'breeder': g('Breeder'), 'breederUrl': g('Breeder URL'),
        'purpose': g('Breeding Purpose'), 'roll': g('Roll'), 'keptSold': g('Kept / Sold'),
        'ageChecked': g('Age Checked'), 'dateChecked': g('Date Checked'),
        'genetics': {k: g(c) for k, c in zip(GENE_KEYS, GENES)},
        'shade': g('Shade'), 'patternSeen': g('Pattern seen'), 'markings': g('Markings'),
        'notes': g('Notes'), 'url': url,
        'conformation': {k: g(c) for k, c in zip(CONFO_KEYS, CONFO)},
        'health': {k: g(c) for k, c in zip(HEALTH_KEYS, HEALTH)},
        'gpStats': {k: g(c) for k, c in zip(GPS_KEYS, GPS)},
        'gpTyped': g('GP typed (was)'), 'vgTyped': g('VG typed (was)'),
        'hTyped': g('h typed (was)'),
        'coi': None, 'showConfoBest': None, 'showCompBest': None, 'showsDone': None,
        'sheetSnapshot': {
            'coatColour': g('Coat Colour 🔒'), 'genotype': g('Genotype 🔒'),
            'carries': g('Carries 🔒'), 'pattern': g('Pattern 🔒'),
        },
        'createdAt': now, 'updatedAt': now,
    }
    horses.append(h)
    row_of[n] = h

# resolve sire / dam names to ids (exact name match, like the sheet)
by_name = {}
for h in horses:
    by_name.setdefault(h['name'], h)
unresolved = 0
for h in horses:
    for key in ('sire', 'dam'):
        nm = h.pop('_' + key)
        h[key + 'Id'] = by_name[nm]['id'] if nm in by_name else None
        h[key + 'Name'] = None if nm in by_name else nm
        if nm and nm not in by_name:
            unresolved += 1

# ---------------------------------------------------------------- photos
NS = {'xdr': 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
      'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
      'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}
photos = []
with zipfile.ZipFile(SRC) as z:
    # Horses is the 2nd sheet -> find its drawing via rels
    rels = z.read('xl/worksheets/_rels/sheet2.xml.rels').decode()
    dpath = re.search(r'Target="\.\./drawings/(drawing\d+\.xml)"', rels).group(1)
    drels = z.read(f'xl/drawings/_rels/{dpath}.rels').decode()
    rid_to_media = dict(re.findall(r'Id="(rId\d+)"[^>]*Target="\.\./media/([^"]+)"', drels))
    rid_to_media.update({a: b for b, a in re.findall(r'Target="\.\./media/([^"]+)"[^>]*Id="(rId\d+)"', drels)})
    root = ET.fromstring(z.read(f'xl/drawings/{dpath}'))
    for anc in list(root):
        frm = anc.find('xdr:from', NS)
        blip = anc.find('.//a:blip', NS)
        if frm is None or blip is None:
            continue
        col = int(frm.find('xdr:col', NS).text)
        row = int(frm.find('xdr:row', NS).text) + 1  # 1-based sheet row
        if col != 0 or row not in row_of:
            continue
        media = rid_to_media.get(blip.get('{%s}embed' % NS['r']))
        if not media:
            continue
        im = Image.open(io.BytesIO(z.read('xl/media/' + media))).convert('RGB')
        im.thumbnail((360, 360))
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=80, optimize=True)
        import base64
        photos.append({'horseId': row_of[row]['id'],
                       'dataUrl': 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()})

# ---------------------------------------------------------------- Setup lists
su = wb['Setup']
grid = [list(r) for r in su.iter_rows(min_row=6, max_row=47, max_col=13, values_only=True)]


def col_list(c):
    out = []
    for r in grid:
        v = clean(r[c])
        if v is None:
            break
        out.append(str(v))
    return out


LIST_KEYS = ['breeds', 'genders', 'statuses', 'bredBy', 'purposes', 'rolls', 'keptSold',
             'confoGrades', 'stables', 'healthGrades', 'shades', 'markings', 'patternsSeen']
lists = {k: col_list(i) for i, k in enumerate(LIST_KEYS)}

# ---------------------------------------------------------------- legacy bits
sv = wb['Studs & Vials']
studs = []
for r in sv.iter_rows(min_row=5, max_col=6, values_only=True):
    if not r[0]:
        continue
    studs.append(dict(zip(['stallion', 'type', 'vials', 'owner', 'link', 'why'], map(clean, r))))

go = wb['Goals']
goals = []
for r in go.iter_rows(min_row=45, max_row=74, max_col=5, values_only=True):
    if r[0]:
        goals.append(dict(zip(['goal', 'breed', 'aim', 'colourTarget', 'notes'], map(clean, r))))

sa = wb['Sales']
ranch = None
for r in sa.iter_rows(min_row=3, max_row=3, values_only=True):
    vals = [clean(v) for v in r]
    if 'RANCH' in vals:
        rest = [v for v in vals[vals.index('RANCH') + 1:] if v]
        ranch = rest[0] if rest and rest[0] != 'PRICE' else None

backup = {
    'app': 'herd-book', 'version': 1, 'exportedAt': now, 'source': 'sheet-migration',
    'horses': horses, 'photos': photos, 'lists': lists,
    'settings': {'stallCap': 250, 'gpTarget': 1000, 'coiWatch': 6.25, 'coiHigh': 12.5,
                 'ranch': ranch},
    'studs': studs, 'goals': goals,
}
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(backup, f, ensure_ascii=False)

print(f'horses {len(horses)}  photos {len(photos)}  unresolved parents {unresolved}')
print('lists', {k: len(v) for k, v in lists.items()})
print(f'studs {len(studs)}  goals {len(goals)}  ranch {ranch!r}')
