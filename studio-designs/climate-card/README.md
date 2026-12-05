# Climate Card — an example Widget Studio design package

A simple card for one Home Assistant `climate` entity: the target temperature on a 270° gauge, a heat / cool switch, and four small
information tiles (the current temperature and three text tiles you fill in per copy).

It is an **example of a design package**: DATA only — one Widget Studio definition (`iniqdash-design.json`). Every element is an
ordinary Widget Studio element and stays editable in Widget Studio. Use it to try installing, updating and removing a package, or as a
starting point for your own design.

## Requirements

- IniqDash with **Widget Studio engine 2** or later.
- The PHP **zip** extension on the server (`ZipArchive`), to install a design package.
- Not installable in the hosted public demo.

## Install, update, remove

Widget Studio → **Manage widgets…** → **Install package…** and choose `iniqdash.climate-card-<version>.iniqdash-design.zip`. The widget
**Climate Card** appears in the **Studio Design** collection. Place it on a dashboard and choose the climate entity in its settings.

A newer version of the same package replaces the widget in place (every dashboard copy follows it). **Remove…** (Manage widgets →
*Design packages*) is refused while a dashboard places the widget.

Build the package: `packaging/design-zip.sh studio-designs/climate-card <output folder>`.

Licence: MPL-2.0.
