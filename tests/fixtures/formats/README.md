# Frozen file formats

Files written by earlier releases. Both editions must keep reading them. They are the compatibility contract for the beta.

| Folder | Format | Read by |
|---|---|---|
| `studio-widgets-v1/` | Widget file `iniqdash-studio-widgets` v1 (Studio definitions, schema 2) | `tests/format-fixtures.mjs` (Standalone), `ha/tests/format_fixtures.py` (PHP + Python checks), `ha/tests/bench/journey.mjs` |
| `design-package-v2/` | Design package v2 ZIP (`iniqdash-design.json`) | the same |
| `popup-v1/` | HA popup file `*.iniqdash-popup.json` | `ha/tests/format_fixtures.py`, `ha/tests/bench/popups.mjs` (S10) |

Rules:

- Never edit or regenerate a file here. A file that no longer loads is a regression in the code, not in the fixture.
- When a format gains a version, add a new folder (for example `popup-v2/`) next to the old one. Keep the old one.
- New optional keys are fine. They must not make an older file invalid.
