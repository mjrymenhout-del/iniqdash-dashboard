# Solar — a Widget Studio design

Solar panels: they shine while they produce, with the power now and the last 12 hours.

It is one of the IniqDash **Studio Design** tiles: the appliance cards' look (the photo fading into the card, the title, the state pill,
an animated hero) on a smaller card. It is built from ordinary Widget Studio elements only, and every element and every rule stays
editable in Widget Studio.

## Connect it

Place it and, in its settings (or the Home Assistant card editor), choose the entities:

| Source | Entity (example) | Needed? |
|---|---|---|
| Solar power | `sensor.solar_power` | yes |
