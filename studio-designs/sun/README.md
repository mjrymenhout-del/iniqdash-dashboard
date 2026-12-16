# Sunrise & Sunset — a Widget Studio design

The sun: its place on the arc between sunrise and sunset, the next sunrise and sunset, and a glow while it is up.

It is one of the IniqDash **Studio Design** tiles: the appliance cards' look (the photo fading into the card, the title, the state pill,
an animated hero) on a smaller card. It is built from ordinary Widget Studio elements only, and every element and every rule stays
editable in Widget Studio.

## Its modes

Day (above the horizon)

A mode is on while the main source's value **contains** one of its words, in any case. Your device says something else?
Open the copy's settings → **Modes** and click the states it reports.

## Connect it

Place it and, in its settings (or the Home Assistant card editor), choose the entities:

| Source | Entity (example) | Needed? |
|---|---|---|
| Sun | `sun.sun` | yes |
