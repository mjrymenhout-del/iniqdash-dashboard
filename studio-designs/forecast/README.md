# Weather Forecast — a Widget Studio design

The weather now — its condition as an icon and the temperature — and the next four days.

It is one of the IniqDash **Studio Design** tiles: the appliance cards' look (the photo fading into the card, the title, the state pill,
an animated hero) on a smaller card. It is built from ordinary Widget Studio elements only, and every element and every rule stays
editable in Widget Studio.

## Its modes

Cloudy (cloudy) · Partly cloudy (partlycloudy) · Sunny (sunny) · Clear night (clear-night) · Fog (fog) · Rain (rain, pouring) · Snow (snow, hail) · Storm (lightning, exceptional)

A mode is on while the main source's value **contains** one of its words, in any case. Your device says something else?
Open the copy's settings → **Modes** and click the states it reports.

## Connect it

Place it and, in its settings (or the Home Assistant card editor), choose the entities:

| Source | Entity (example) | Needed? |
|---|---|---|
| Weather | `weather.home` | yes |
