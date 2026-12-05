# Tumble Dryer — a Widget Studio design

A tumble dryer card: the drum turns at its own speed for every phase, heat rises while it dries, cool air while it cools, steam during the steam and anti-crease phases.

It is the Washing Machine design's card (the same look: the photo header, the phase pill, the animated hero with its effects, the
readings and three tiles), built from ordinary Widget Studio elements only — the image library, the animation gallery, texts, a badge,
icons and tiles. Every element and every rule stays editable in Widget Studio.

## Its modes

Ready · Drying (dry, tumble, heat) · Cooling · Anti-crease (crease, refresh) · Steam · Paused · Error

A mode is on while the main source's value **contains** one of its words, in any case (a word that is a whole number is a code and matches
only exactly). Your machine says something else? Open the copy's settings → **Modes** and click the states your machine reports.

## Connect it

1. Widget Studio → **Manage widgets…** → **Install package…** → `iniqdash.tumble-dryer-<version>.iniqdash-design.zip`. The widget **Tumble Dryer**
   appears in the **Studio Design** collection.
2. Place it and, in its settings, choose the **Device**: every source is filled from that device (each stays changeable).

| Source | Entity (example) | Needed? |
|---|---|---|
| Programme phase | `sensor.<dryer>_program_phase` | **yes** — it drives the animations |
| Machine status | `sensor.<dryer>_machine_status` | optional |
| Programme | `sensor.<dryer>_program` | optional |
| Time remaining | `sensor.<dryer>_remaining_time` | optional |
| Temperature | `sensor.<dryer>_temperature` | optional |
| Door | `binary_sensor.<dryer>_door` | optional |

An optional source left empty is simply left out of that copy.

Build: `node studio-designs/tumble-dryer/build.mjs` (writes `design.json`), then `packaging/design-zip.sh studio-designs/tumble-dryer <output folder>`.

Licence: MPL-2.0. The pictures and the animations are IniqDash's own bundled assets, referenced by path.
