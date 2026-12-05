#!/bin/bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
# Copyright © 2026 Marcel Rymenhout and IniqDash contributors
#
# A WIDGET STUDIO DESIGN PACKAGE (server/StudioPackages.php): one design folder (studio-designs/<name>: package.json, the definition
# files it lists, README.md, assets/) → ONE installable ZIP: iniqdash-design.json (the manifest, format iniqdash-studio-widgets v2) +
# README.md + LICENSE + assets/. Data only — never code. Reproducible: fixed file times and order.
#
# usage: packaging/design-zip.sh studio-designs/<name> <output directory>
set -euo pipefail
DIR=${1:?design folder}; OUTDIR=${2:?output directory}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
NAME=$(node -e '
const fs = require("fs"), path = require("path");
const dir = process.argv[1], tmp = process.argv[2];
const p = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
const widgets = p.widgets.map((w) => { const d = JSON.parse(fs.readFileSync(path.join(dir, w.file), "utf8")); return { key: w.key, definition: d }; });
const pkg = { id: p.id, name: p.name, version: p.version, description: p.description, author: p.author, license: p.license, requires: p.requires };
const m = { format: "iniqdash-studio-widgets", version: 2, package: pkg, collection: p.collection, widgets };
fs.writeFileSync(path.join(tmp, "iniqdash-design.json"), JSON.stringify(m, null, 1) + "\n");
process.stdout.write(`${p.id}-${p.version}`);
' "$DIR" "$TMP")
# executable or unexpected files are never packed
if [ -d "$DIR/assets" ]; then
  mkdir "$TMP/assets"
  for f in "$DIR"/assets/*; do
    case "$f" in *.png|*.jpg|*.jpeg|*.webp) cp "$f" "$TMP/assets/";; *) echo "refusing: $f is not a picture"; exit 1;; esac
  done
fi
cp "$DIR/README.md" "$TMP/README.md"
cp "$ROOT/LICENSE" "$TMP/LICENSE"
find "$TMP" -exec touch -d '2026-01-01 00:00:00 UTC' {} +
mkdir -p "$OUTDIR"; OUT="$(cd "$OUTDIR" && pwd)/$NAME.iniqdash-design.zip"
rm -f "$OUT"
(cd "$TMP" && find . -type f | sed 's|^\./||' | LC_ALL=C sort | zip -X -q -@ "$OUT")
echo "design package: $OUT  files=$(unzip -Z1 "$OUT" | wc -l)  sha256=$(sha256sum "$OUT" | awk '{print $1}')"
