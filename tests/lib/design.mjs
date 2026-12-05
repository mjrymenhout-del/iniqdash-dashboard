/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// The Widget Studio DESIGN PACKAGE a test installs: studio-designs/climate-card (the example package) unless IQ_DESIGN names another
// folder of studio-designs/. Built with packaging/design-zip.sh; its identity, widget key, name and size come from the package itself.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export function designPackage(ROOT, outDir) {
  const dir = path.join(ROOT, 'studio-designs', process.env.IQ_DESIGN || 'climate-card');
  const p = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  execFileSync(path.join(ROOT, 'packaging/design-zip.sh'), [dir, outDir], { stdio: 'pipe' });
  const def = JSON.parse(fs.readFileSync(path.join(dir, p.widgets[0].file), 'utf8'));
  return { dir, zip: path.join(outDir, `${p.id}-${p.version}.iniqdash-design.zip`), id: p.id, version: p.version, key: p.widgets[0].key,
    name: def.meta.name, components: def.components.length, def };
}
