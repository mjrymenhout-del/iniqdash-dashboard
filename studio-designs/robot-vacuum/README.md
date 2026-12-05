# Robot Vacuum — a Widget Studio design

A robot vacuum card: the robot turns while cleaning and faster on its way home, its side brushes spin, the suction flows (stronger at maximum power), a charging glow while docked.

It is the Washing Machine design's card (the same look: the photo header, the phase pill, the animated hero with its effects, the
readings and three tiles), built from ordinary Widget Studio elements only — the image library, the animation gallery, texts, a badge,
icons and tiles. Every element and every rule stays editable in Widget Studio.

## Its modes

Cleaning (clean, vacuum, mop, sweep, segment, zone, spot) · Returning (return, home) · Docked (dock, charging) · Paused · Error

A mode is on while the main source's value **contains** one of its words, in any case (a word that is a whole number is a code and matches
only exactly). Your machine says something else? Open the copy's settings → **Modes** and click the states your machine reports.

## Connect it

1. Widget Studio → **Manage widgets…** → **Install package…** → `iniqdash.robot-vacuum-<version>.iniqdash-design.zip`. The widget **Robot Vacuum**
   appears in the **Studio Design** collection.
2. Place it and, in its settings, choose the **Device**: every source is filled from that device (each stays changeable).

| Source | Entity (example) | Needed? |
|---|---|---|
| Robot vacuum | `vacuum.<robot>` | **yes** — it drives the animations |
| Battery | `sensor.<robot>_battery` | optional |
| Cleaned area | `sensor.<robot>_cleaned_area` | optional |
| Cleaning time | `sensor.<robot>_cleaning_time` | optional |

An optional source left empty is simply left out of that copy.

Build: `node studio-designs/robot-vacuum/build.mjs` (writes `design.json`), then `packaging/design-zip.sh studio-designs/robot-vacuum <output folder>`.

Licence: MPL-2.0. The pictures and the animations are IniqDash's own bundled assets, referenced by path.
