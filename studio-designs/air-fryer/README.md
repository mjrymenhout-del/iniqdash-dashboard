# Air Fryer — a Widget Studio design

An air fryer card: the hot air turns while it preheats and cooks, faster when it is time to shake, heat shimmers above it while cooking, a warm glow while preheating, steam to keep warm.

It is the Washing Machine design's card (the same look: the photo header, the phase pill, the animated hero with its effects, the
readings and three tiles), built from ordinary Widget Studio elements only — the image library, the animation gallery, texts, a badge,
icons and tiles. Every element and every rule stays editable in Widget Studio.

## Its modes

Off · Preheating · Cooking (cook, fry, roast, bake, grill) · Shake · Keep warm · Done · Paused

A mode is on while the main source's value **contains** one of its words, in any case (a word that is a whole number is a code and matches
only exactly). Your machine says something else? Open the copy's settings → **Modes** and click the states your machine reports.

## Connect it

1. Widget Studio → **Manage widgets…** → **Install package…** → `iniqdash.air-fryer-<version>.iniqdash-design.zip`. The widget **Air Fryer**
   appears in the **Studio Design** collection.
2. Place it and, in its settings, choose the **Device**: every source is filled from that device (each stays changeable).

| Source | Entity (example) | Needed? |
|---|---|---|
| Status | `sensor.<air_fryer>_status` | **yes** — it drives the animations |
| Temperature | `sensor.<air_fryer>_temperature` | optional |
| Time remaining | `sensor.<air_fryer>_remaining_time` | optional |
| Programme | `sensor.<air_fryer>_program` | optional |

An optional source left empty is simply left out of that copy.

Build: `node studio-designs/air-fryer/build.mjs` (writes `design.json`), then `packaging/design-zip.sh studio-designs/air-fryer <output folder>`.

Licence: MPL-2.0. The pictures and the animations are IniqDash's own bundled assets, referenced by path.
