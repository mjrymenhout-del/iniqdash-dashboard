# Room — a Widget Studio design

A room at a glance: its photo, whether someone is there, the temperature and humidity, and its lights, fan and plug.

It is one of the IniqDash **Studio Design** tiles: the appliance cards' look (the photo fading into the card, the title, the state pill,
an animated hero) on a smaller card. It is built from ordinary Widget Studio elements only, and every element and every rule stays
editable in Widget Studio.

## Its modes

Occupied (the presence sensor is on) · Lights on · Fan on · Plug on

A mode is on while the main source's value **contains** one of its words, in any case. Your device says something else?
Open the copy's settings → **Modes** and click the states it reports.

## Connect it

Place it and, in its settings (or the Home Assistant card editor), choose the entities:

| Source | Entity (example) | Needed? |
|---|---|---|
| Temperature | `sensor.living_room_temperature` | yes |
| Humidity | `sensor.living_room_humidity` | optional |
| Presence | `binary_sensor.living_room_motion` | optional |
| Lights | `light.living_room` | yes |
| Fan | `fan.living_room` | optional |
| Plug | `switch.living_room_plug` | optional |
