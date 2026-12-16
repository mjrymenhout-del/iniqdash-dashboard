#!/bin/bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
# Copyright © 2026 Marcel Rymenhout and IniqDash contributors
#
# The UPDATE ZIP of a release: only the application files that are NEW or CHANGED since one older release, made from the one-commit
# copies (public snapshots) of both releases. Unpacked over an installation of exactly that older version it gives the same files as the
# new install ZIP (packaging/release-zip.sh). Same content rules as the install ZIP (no tests, tools, packaging, design sources, GitHub
# templates, developer showroom, documentation screenshots) and never a deployment's own settings or data. It refuses when the new
# release REMOVES an application file (unpacking over an installation cannot delete it: use the install ZIP then).
#
# usage: packaging/update-zip.sh <old snapshot repository> <new snapshot repository> <output .zip>
set -euo pipefail
OLD=${1:?old snapshot}; NEW=${2:?new snapshot}; OUT=${3:?output zip}
for S in "$OLD" "$NEW"; do
  [ "$(git -C "$S" rev-list --count HEAD)" = 1 ] || { echo "refusing: $S is not a one-commit public snapshot"; exit 1; }
  [ -z "$(git -C "$S" remote)" ] || { echo "refusing: $S has a remote"; exit 1; }
done
OV=$(git -C "$OLD" show HEAD:VERSION); NV=$(git -C "$NEW" show HEAD:VERSION)
SKIP='(tests|tools|packaging|studio-designs|catalog|\.github|dev|docs/iniqdash-demo|docs/theme-studio|docs/screenshots)(/|$)'
list() { git -C "$1" ls-tree -r HEAD | awk -F'\t' '{split($1,a," "); print a[3] "\t" $2}' | grep -v -E $'\t'"$SKIP" | LC_ALL=C sort; }
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
list "$OLD" > "$TMP/old"; list "$NEW" > "$TMP/new"
cut -f2 "$TMP/old" | LC_ALL=C sort > "$TMP/old.names"; cut -f2 "$TMP/new" | LC_ALL=C sort > "$TMP/new.names"
removed=$(LC_ALL=C comm -23 "$TMP/old.names" "$TMP/new.names")
[ -z "$removed" ] || { echo "refusing: $NV removes files of $OV (use the install ZIP):"; echo "$removed"; exit 1; }
# new or changed: a (blob, path) pair of the new release that the old release does not have
LC_ALL=C comm -13 "$TMP/old" "$TMP/new" | cut -f2 > "$TMP/files"
n=$(wc -l < "$TMP/files")
[ "$n" -gt 0 ] || { echo "nothing changed"; exit 1; }
mkdir "$TMP/iniqdash"
git -C "$NEW" archive HEAD -- $(cat "$TMP/files") | tar -x -C "$TMP/iniqdash"
find "$TMP/iniqdash" -exec touch -d '2026-01-01 00:00:00 UTC' {} +
rm -f "$OUT"; OUTABS="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
(cd "$TMP" && find iniqdash -type f | LC_ALL=C sort | zip -X -q -@ "$OUTABS")
if unzip -Z1 "$OUTABS" | grep -E -q '(^|/)(server/local\.php|iniqdash-secrets\.php|iniqdash-private/)'; then echo "FAIL: private settings in $OUT"; rm -f "$OUTABS"; exit 1; fi
echo "update zip: $OUT  from=$OV to=$NV  files=$n  sha256=$(sha256sum "$OUTABS" | awk '{print $1}')"
