# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
# Copyright (c) 2026 Marcel Rymenhout and IniqDash contributors
"""THE ANIMATION LIBRARY (assets/animations/): the supplied animated SVG sets, for Widget Studio's Animation element.
   python3 -I tools/build-animations.py <showcase folder (…/INIQDASH_Showcase_55_SVG)> <simple folder (…/iniqdash simple animation)>
Each SVG is copied as supplied (self-contained: its own CSS keyframes). The SIMPLE set repeats drawings under several device names
(e.g. one water-drop effect named kettle, humidifier, dehumidifier, water dispenser and soda maker): each DRAWING is kept ONCE — under a
neutral name, with every device name as a search keyword. Writes assets/animations/animations.json (what the gallery lists)."""
import hashlib, json, os, re, shutil, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets', 'animations')
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')

# a neutral name for a drawing the simple set uses under several device names (first file of the group → name)
SIMPLE_NAMES = {
    '02_washing_machine_spin': 'Water swirl', '03_washing_machine_rinse': 'Water spray', '05_dishwasher_drying': 'Heat waves',
    '06_tumble_dryer_drum': 'Amber swirl', '11_robot_lawnmower_cutting': 'Amber pulse', '12_fan_rotation': 'Fan',
    '13_air_purifier_filter': 'Airflow', '14_air_conditioner_cooling': 'Snowflake', '22_kettle_boiling': 'Water drops',
}


def norm(svg):
    """the drawing itself: without its title / description / labels (what tells two copies apart only by name)"""
    s = re.sub(r'<title>.*?</title>|<desc>.*?</desc>', '', svg, flags=re.S)
    return re.sub(r'\s(aria-label|data-effect|data-state)="[^"]*"', '', s)


def main(showcase, simple):
    if os.path.isdir(OUT): shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, 'showcase')); os.makedirs(os.path.join(OUT, 'simple'))
    items = []
    # SHOWCASE (55 + one variant): names and categories from its manifest
    man = {os.path.basename(m['file']): m for m in json.load(open(os.path.join(showcase, 'manifest.json')))}
    for f in sorted(os.listdir(os.path.join(showcase, 'assets'))):
        if not f.endswith('.svg'): continue
        m = man.get(f)
        stem = f[:-4]
        name = m['name'] if m else ('Pellet stove flame (simple)' if stem.endswith('flamesxx') else stem.split('_', 1)[1].replace('_', ' ').capitalize())
        if m is None and stem == '19_pellet_stove_flames': name = 'Pellet stove flames'
        iid = slug(re.sub(r'^\d+_', '', stem).replace('flamesxx', 'flame-simple'))
        shutil.copyfile(os.path.join(showcase, 'assets', f), os.path.join(OUT, 'showcase', f'{iid}.svg'))
        items.append({'id': f'showcase/{iid}', 'name': name, 'set': 'showcase', 'group': (m or {}).get('category', 'Effects'),
                      'keywords': sorted(set(re.findall(r'[a-z0-9]+', f"{name} {(m or {}).get('animation', '')}".lower()))),
                      'src': f'assets/animations/showcase/{iid}.svg'})
    # SIMPLE (40): one per drawing
    sman = {m['id']: m for m in json.load(open(os.path.join(simple, 'manifest.json')))}
    groups = {}
    for f in sorted(os.listdir(os.path.join(simple, 'svg'))):
        if f.endswith('.svg'):
            groups.setdefault(hashlib.md5(norm(open(os.path.join(simple, 'svg', f)).read()).encode()).hexdigest(), []).append(f[:-4])
    skipped = []
    for stems in groups.values():
        first = stems[0]; m = sman.get(first, {})
        name = SIMPLE_NAMES.get(first) or m.get('device', first).replace(' / ', ' – ')
        iid = slug(name)
        shutil.copyfile(os.path.join(simple, 'svg', f'{first}.svg'), os.path.join(OUT, 'simple', f'{iid}.svg'))
        words = ' '.join(f"{sman.get(s, {}).get('device', s)} {sman.get(s, {}).get('description', '')}" for s in stems)
        items.append({'id': f'simple/{iid}', 'name': name, 'set': 'simple', 'group': 'Simple effects',
                      'keywords': sorted(set(re.findall(r'[a-z0-9]+', f'{name} {words}'.lower()))), 'src': f'assets/animations/simple/{iid}.svg',
                      **({'covers': [sman.get(s, {}).get('device', s) for s in stems]} if len(stems) > 1 else {})})
        skipped += stems[1:]
    out = {'version': 1, 'note': 'Built by tools/build-animations.py from the animated SVG sets supplied for IniqDash (self-contained SVG + CSS). '
           'Provenance: supplied by the project owner; redistribution to be reviewed before any public packaging.',
           'sets': [{'id': 'showcase', 'name': 'Showcase animations'}, {'id': 'simple', 'name': 'Simple effects'}], 'items': items}
    with open(os.path.join(OUT, 'animations.json'), 'w') as fh: json.dump(out, fh, indent=1, ensure_ascii=False); fh.write('\n')
    print(len(items), 'animations;', len(skipped), 'simple duplicates left out:', ', '.join(skipped))


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
