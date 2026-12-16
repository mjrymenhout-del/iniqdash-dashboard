# Home Battery — a Widget Studio design

A home battery: it animates while power flows, with its charge and the power in or out.

It is one of the IniqDash **Studio Design** tiles: the appliance cards' look (the photo fading into the card, the title, the state pill,
an animated hero) on a smaller card. It is built from ordinary Widget Studio elements only, and every element and every rule stays
editable in Widget Studio.

## Connect it

Place it and, in its settings (or the Home Assistant card editor), choose the entities:

| Source | Entity (example) | Needed? |
|---|---|---|
| Battery level | `sensor.home_battery_level` | yes |
| Battery power | `sensor.home_battery_power` | optional |
