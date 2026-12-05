# Ceiling Fan — a Widget Studio design

A ceiling fan card: the blades turn at the fan’s own speed in four steps, the air flows around it, stronger as it speeds up, a breeze on both sides at the higher speeds.

It is the Washing Machine design's card (the same look: the photo header, the phase pill, the animated hero with its effects, the
readings and three tiles), built from ordinary Widget Studio elements only — the image library, the animation gallery, texts, a badge,
icons and tiles. Every element and every rule stays editable in Widget Studio.

## Its modes

On · Off — and the speed: the fan’s percentage (above 30 %, 60 %, 85 %: faster)

A mode is on while the main source's value **contains** one of its words, in any case (a word that is a whole number is a code and matches
only exactly). Your machine says something else? Open the copy's settings → **Modes** and click the states your machine reports.

## Connect it

1. Widget Studio → **Manage widgets…** → **Install package…** → `iniqdash.ceiling-fan-<version>.iniqdash-design.zip`. The widget **Ceiling Fan**
   appears in the **Studio Design** collection.
2. Place it and, in its settings, choose the **Device**: every source is filled from that device (each stays changeable).

| Source | Entity (example) | Needed? |
|---|---|---|
| Fan | `fan.<fan>` | **yes** — it drives the animations |
| Room temperature | `sensor.<room>_temperature` | optional |
| Room humidity | `sensor.<room>_humidity` | optional |

An optional source left empty is simply left out of that copy.

Build: `node studio-designs/ceiling-fan/build.mjs` (writes `design.json`), then `packaging/design-zip.sh studio-designs/ceiling-fan <output folder>`.

Licence: MPL-2.0. The pictures and the animations are IniqDash's own bundled assets, referenced by path.
