# Electric Car — a Widget Studio design

An electric car: the charger animates while it charges, with the car's battery and the charging power.

It is one of the IniqDash **Studio Design** tiles: the appliance cards' look (the photo fading into the card, the title, the state pill,
an animated hero) on a smaller card. It is built from ordinary Widget Studio elements only, and every element and every rule stays
editable in Widget Studio.

## Connect it

Place it and, in its settings (or the Home Assistant card editor), choose the entities:

| Source | Entity (example) | Needed? |
|---|---|---|
| Car battery | `sensor.car_battery` | yes |
| Charging power | `sensor.car_charger_power` | yes |
