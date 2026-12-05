# Coffee Machine — a Widget Studio design

A coffee machine card: a warm glow while it heats, fast while it grinds, the cup fills and steam rises while it brews, more steam for the milk, drops while it descales.

It is the Washing Machine design's card (the same look: the photo header, the phase pill, the animated hero with its effects, the
readings and three tiles), built from ordinary Widget Studio elements only — the image library, the animation gallery, texts, a badge,
icons and tiles. Every element and every rule stays editable in Widget Studio.

## Its modes

Standby · Heating · Ready · Grinding · Brewing · Milk (steam, froth) · Descaling · Error

A mode is on while the main source's value **contains** one of its words, in any case (a word that is a whole number is a code and matches
only exactly). Your machine says something else? Open the copy's settings → **Modes** and click the states your machine reports.

## Connect it

1. Widget Studio → **Manage widgets…** → **Install package…** → `iniqdash.coffee-machine-<version>.iniqdash-design.zip`. The widget **Coffee Machine**
   appears in the **Studio Design** collection.
2. Place it and, in its settings, choose the **Device**: every source is filled from that device (each stays changeable).

| Source | Entity (example) | Needed? |
|---|---|---|
| Status | `sensor.<coffee_machine>_status` | **yes** — it drives the animations |
| Drink | `sensor.<coffee_machine>_drink` | optional |
| Cups today | `sensor.<coffee_machine>_cups_today` | optional |
| Water tank | `sensor.<coffee_machine>_water_level` | optional |
| Temperature | `sensor.<coffee_machine>_temperature` | optional |

An optional source left empty is simply left out of that copy.

Build: `node studio-designs/coffee-machine/build.mjs` (writes `design.json`), then `packaging/design-zip.sh studio-designs/coffee-machine <output folder>`.

Licence: MPL-2.0. The pictures and the animations are IniqDash's own bundled assets, referenced by path.
