# Widget Studio

Widget Studio lets you **compose your own widgets** from INIQDASH's building blocks and reuse them on any dashboard.

**Open it:** in the editor, **Widget Studio**.

![Widget Studio](screenshots/widget-studio.jpg)

- **Toolbar** — *Widgets* (open a widget: a gallery of your designs with real thumbnails, search, collection and category filters, grid or
  list view, sorting; same names are told apart by collection, date and id), *New*, the widget's name, **Add element**, **Widget settings**
  (the gear), *Layers*, undo / redo, *Preview* (the widget as a dashboard shows it), Save, Close. Unsaved changes are never lost by
  switching: Studio asks Save · Discard · Cancel.
- **Add element** — a gallery of every element (visual elements, text and information, shapes and containers, gauges and indicators,
  interactive controls, charts and data), each with a miniature drawn by the real renderer. Click one to add it (it is selected at
  once), or drag it onto the canvas.
- **Canvas** — place, resize and align the elements (the canvas toolbar: align, distribute, stack, group, copy / paste, the grid and
  snapping); undo / redo. *Layers* floats over the canvas when you need it.
- **Properties** (right) — the selected element only: a compact action bar (layer order, duplicate, hide, lock, delete), then its
  content and appearance, the **data** it shows or controls, **Visibility** (shown on the dashboard · shown only with data / with a tab ·
  locked in the editor), **Interaction** (on tap), **Customize each copy**, **When…** rules and **Layout** (box, rotation, pins).
- **Widget settings** — whatever is selected: General (name, collection, category, description, gallery icon), Canvas and size
  (canvas, Fill or Fit in a dashboard cell, smallest size, the recommended and minimum dashboard size), Appearance (the background
  element), **Entity bindings** (properties: add, edit, delete; sources: their entity types, required or optional, preview entity),
  Customize each copy (the names a placed copy shows) and File and library (duplicate, export, import, design packages, delete).
- **Library** — save the widget into a collection; it appears in the editor's widget gallery like a standard widget. Export and import
  widget definitions as files.
  Every library starts with an empty **Studio Design** collection, a place for your own finished designs. It is an ordinary collection:
  rename or delete it as you like (it is not created again).

## Edit in Widget Studio (from a standard widget)

Any standard widget on a dashboard can become a Studio widget you change freely: in the editor, select it → **Edit in Widget Studio**.

- Widget Studio opens on an **unsaved copy** of the widget as it is drawn now: every visible part is its own element — surfaces (colours,
  gradients, borders, corners), texts (size, weight, colour, alignment), icons, pictures, buttons, switches, sliders and the dial. Colours
  that are the theme's stay the theme's, so the copy follows Dark and Light.
- **The same entities:** a text that shows an entity's value is bound to it (e.g. the room temperature), a button or switch keeps acting on
  its entity (on / off), a slider keeps setting its value (brightness), the dial its target temperature. One entity source group per
  entity the widget used, previewing that entity.
- Drawings with no element of their own (a chart, a drawn appliance) and gradients that fade to transparent become **pictures** of the
  same look (PNG User Assets) — moved, resized and given corners like any picture. Effects drawn through a mask (a light beam) are left
  out; the status line says how many. Studio allows 40 elements: the smallest parts beyond that are left out (also reported).
- **The original is untouched** until you save. After **Save**, choose: **Replace this widget** (same place and size, the entities
  assigned), **Add it beside the original**, or **Not now** (it stays in My Widgets, in Add → its collection).
- Test: `tests/edit-in-studio.mjs` (room tile and light, through the real editor).

## Design packages

A **design package** is one or more finished Studio designs in a single `.zip` file — installed, updated, exported and removed on its
own, without reinstalling INIQDASH. It is the Studio widget file grown up: the same Widget Studio definitions, plus a package name, a
version, the **Widget Studio engine** version it needs, and its pictures. It contains **data only** (definitions and PNG / JPEG / WebP
pictures) — never code; the server refuses any other file.

- **Install / update:** Widget Studio → **Widgets** → **Install design package…** (also on Studio's empty canvas), or **Manage
  widgets… → Install package…**. The widgets
  appear in the package's collection (for designs: **Studio Design**, created when missing). Installing a **newer version** of the same
  package replaces its widgets *in place* — every dashboard copy follows and keeps its entities and copy settings. The same version again
  asks first; an older version is refused. An update replaces your own edits to that package's widgets: duplicate a widget first to keep
  your version.
- **Remove:** Manage widgets → *Design packages* → **Remove…**. Only that package's widgets and pictures are removed; it is refused,
  with the dashboards named, while a dashboard places one of them. Nothing else is touched.
- **An example:** the **Climate Card** (`studio-designs/climate-card`), see *Try it* below.
- **Export:** select a saved widget → **Export package…** — a `.zip` with the widget and the pictures it uses (a widget installed from a
  package keeps that package's name and version).
- **Editing:** an installed design is an ordinary Studio widget — every element stays editable, and each placed copy chooses its own
  Home Assistant entities.

### Try it: the Climate Card

`iniqdash.climate-card-1.0.0.iniqdash-design.zip` — an optional download in the release's files (or build it yourself:
`packaging/design-zip.sh studio-designs/climate-card <folder>`). One widget for a Home Assistant `climate` entity: the target temperature
on a gauge, a heat / cool switch and four information tiles. Data only (the design, a README and the licence).

1. **Install:** Widget Studio → **Widgets** → **Install design package…** → choose the ZIP. *Climate Card 1.0.0 installed* — it opens
   in Widget Studio (22 elements, all editable; **Widget settings** shows *From the design package “Climate Card” 1.0.0*).
2. **Place:** close Widget Studio → **Add** → Collection **Studio Design** → **Climate Card** → **Next** → choose your climate entity →
   **Next** → **Add**. It starts at its recommended size (4 × 9 on the standard grid).
3. **Use:** it shows that entity's target and room temperature live; *heat* / *cool* change the entity's mode in Home Assistant. Resize
   it with the grips — it never gets smaller than 60 % of its design, and nothing inside is cut off.
4. **Remove:** delete its copies from your dashboards, then **Manage widgets… → Design packages → Remove…** (refused, with the dashboards
   named, while a copy is placed). Installing the ZIP again afterwards works as the first time.

Requirements: the PHP **zip** extension on the server, and an INIQDASH whose Widget Studio engine is at least the package's
`requires.studioEngine` (Manage widgets shows the engine version; this release: **4**). Packages cannot be installed in the hosted
public demo. Format and checks: [server/StudioPackages.php](../server/StudioPackages.php); packing a design folder:
`packaging/design-zip.sh studio-designs/<name> <output folder>`.

## Animated widgets: modes and devices

A Studio widget can move with its device. Three pieces work together:

- **Modes** (Widget settings → *Entity bindings* → **Modes**): named states of the device, such as *Washing* or *Spinning*. Each mode
  watches one property and lists the words its value contains (`spin, drain`), or exact numbers for integrations that report codes. A
  whole number matches only exactly, so `1` does not match `12`.
- **When… rules** on any element: *Mode: Spinning* (or an ordinary test on a property) changes the element while it holds: an
  animation's *Run* and *Speed*, a text, an icon, a colour, visibility. Later rules win.
- **Each placed copy** maps its own device's states to the modes (*Edit configuration* → **Modes**) and may give a mode its own look.

When you place a Studio widget, or open its **Edit configuration**, the **Device** choice above the sources lists the Home Assistant
devices that have the widget's main source. Pick yours and every source fills from that device's entities (Home Assistant's device
registry). When only one device matches, it is chosen for you. You can still change any source by hand.

### Try them: the appliance designs

Seven optional design packages (in the release's files, or build one with `packaging/design-zip.sh studio-designs/<name> <folder>`):
**Washing Machine** (`washing-machine`, 1.2.0), **Robot Vacuum** (`robot-vacuum`), **Ceiling Fan** (`ceiling-fan`), **Tumble Dryer**
(`tumble-dryer`), **Air Fryer** (`air-fryer`), **Dishwasher** (`dishwasher`) and **Coffee Machine** (`coffee-machine`), all 1.0.0. Install
like the Climate Card, then **Add** → Collection **Studio Design** → the appliance → choose your **Device**. The six newer designs are
built on the Washing Machine's card (`studio-designs/_kit/appliance.mjs`). Watch all seven running on the live demo's **Showcase** page.

### On a dashboard: size

A design that **fills its cell** takes the cell's shape: each element follows its pins (Layout). Its **smallest size on a dashboard**
(Widget panel → Canvas size, a % of the design) is the smallest height the grips allow, so the design is never squeezed until it
overlaps.

Studio widgets are made of INIQDASH's own components; they do not run code of their own. (Installable *custom widget packages* are
different — they contain code; see [CUSTOM-WIDGETS.md](CUSTOM-WIDGETS.md) and install only packages you trust.)

More detail: [WIDGET-STUDIO-POC.md](WIDGET-STUDIO-POC.md).
