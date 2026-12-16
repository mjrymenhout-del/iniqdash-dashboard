#!/bin/bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
# Copyright © 2026 Marcel Rymenhout and IniqDash contributors
#
# The deployment package of a HOSTED PUBLIC DEMO (docs/hosted-demo.md), made from a one-commit copy of the project — like the install ZIP
# (packaging/release-zip.sh) and with the same content: the application, the demo and the user documentation, plus the demo's example
# settings (server/local.demo-example.php). It contains NO server/local.php, no private folder, no account and no Home Assistant settings:
# the person deploying it creates those (docs/hosted-demo.md → Setting it up).
#
# usage: packaging/demo-zip.sh <snapshot repository> <output .zip>
set -euo pipefail
SNAP=${1:?snapshot repository}; OUT=${2:?output zip}
[ "$(git -C "$SNAP" rev-list --count HEAD)" = 1 ] || { echo "refusing: $SNAP is not a one-commit copy"; exit 1; }
[ -z "$(git -C "$SNAP" remote)" ] || { echo "refusing: $SNAP has a remote"; exit 1; }
for f in server/Demo.php server/demo-cleanup.php server/local.demo-example.php demo-cron.php demo-stats.php assets/js/demo-session.js docs/hosted-demo.md; do
  git -C "$SNAP" cat-file -e "HEAD:$f" 2>/dev/null || { echo "refusing: $f is missing from this copy (no public demo support)"; exit 1; }
done
VER=$(git -C "$SNAP" show HEAD:VERSION 2>/dev/null || echo snapshot)
rm -f "$OUT"
git -C "$SNAP" archive --format=zip --prefix=iniqdash-demo/ -o "$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")" HEAD -- . \
  ':!tests' ':!tools' ':!packaging' ':!studio-designs' ':!catalog' ':!.github' ':!dev' ':!docs/iniqdash-demo' ':!docs/theme-studio' ':!docs/screenshots'
# never a deployment's own settings or data
if unzip -Z1 "$OUT" | grep -E -q '(^|/)(server/local\.php|iniqdash-secrets\.php|iniqdash-private/)'; then echo "FAIL: private settings in $OUT"; rm -f "$OUT"; exit 1; fi
echo "demo zip: $OUT  version=$VER  files=$(unzip -Z1 "$OUT" | grep -v '/$' | wc -l)  sha256=$(sha256sum "$OUT" | awk '{print $1}')"
