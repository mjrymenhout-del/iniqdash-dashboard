# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
# Copyright (c) 2026 Marcel Rymenhout and IniqDash contributors
"""UPDATE the Smart Home Image Library in place from individual transparent PNG sets (no contact sheets needed):
   python3 tools/update-image-library.py <set folder> [<set folder> ...]
Every file listed in tools/build-image-library.py SETS that is found in the given folders REPLACES the library image with the same id
(same path: dashboards that use it update by themselves) or is ADDED; nothing else in the library changes. The images are taken exactly
as supplied (the whole canvas: nothing trimmed or removed), as a WebP (<= 1200 px) and a thumbnail (<= 360 px)."""
import importlib.util, json, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('build_library', os.path.join(HERE, 'build-image-library.py'))
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
OUT = B.OUT


def main(folders):
    path = os.path.join(OUT, 'library.json')
    man = json.load(open(path))
    items = man['items']; byid = {i['id']: n for n, i in enumerate(items)}
    done = {}
    for rel, iid, name, cat, kw in B.SETS:
        src = B.find_in_sets(folders, rel)
        if not src: continue
        photo = cat == 'rooms'                                   # a room PHOTO: taken whole (no transparency to trim)
        im = Image.open(src).convert('RGB' if photo else 'RGBA')
        # taken EXACTLY as supplied: the whole canvas, nothing trimmed or removed (only resized for the web if larger than 1200 px)
        d = os.path.join(OUT, cat); os.makedirs(os.path.join(d, 'thumbs'), exist_ok=True)
        w, h = B.save(im, os.path.join(d, f'{iid}.webp'), 1200, 86)
        B.save(im, os.path.join(d, 'thumbs', f'{iid}.webp'), 360, 76)
        tile = os.path.join(d, f'{iid}-tile.webp')
        if os.path.exists(tile): os.remove(tile)
        key = f'{cat}/{iid}'
        entry = {'id': key, 'name': name, 'category': cat, 'kind': 'photo' if photo else 'cutout', 'keywords': kw.split(),
                 'src': f'assets/img/library/{cat}/{iid}.webp', 'thumb': f'assets/img/library/{cat}/thumbs/{iid}.webp', 'w': w, 'h': h, 'source': 'individual'}
        if key in byid: items[byid[key]] = entry
        else: byid[key] = len(items); items.append(entry)
        done[key] = 'replaced' if key in done or byid[key] < len(items) - 1 else 'added'
    man['categories'] = [{'id': c, 'name': n} for c, n in B.CATEGORIES]
    with open(path, 'w') as f: json.dump(man, f, indent=1, ensure_ascii=False); f.write('\n')
    print(len(done), 'images applied;', len(items), 'in the library')


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1:])
