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
  locked in the editor), **Interaction** (on tap: nothing, open a page, **show details** or **open the popup**), **Customize each copy**, **When…** rules and **Layout** (box, rotation, pins).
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

### The online gallery

**Widget Studio → Widgets → Online gallery** shows the ready-made designs as pictures. Click one to install it; it appears in your
library like any installed package. When the gallery has a **newer version** of a design you installed, its card says **Update to
x.y.z**, the Online gallery button shows how many updates there are, and the widget itself carries the same badge in Widgets. Updates
are never installed on their own: click the card (or **Update all**). An update works like installing a newer package — in place, so
dashboards keep their copies and entities, and your own edits to that package's widgets are replaced.

The server (or Home Assistant) downloads the design, checks it against the gallery's SHA-256 checksum and then installs it with the
usual package checks; the browser never contacts the gallery itself. **Address…** points the gallery somewhere else (for example your
own copy); empty goes back to the default. Not in the hosted online demo.

For maintainers: `node packaging/catalog.mjs` builds the gallery (`catalog/index.json`, one ZIP and one picture per design in
`studio-designs/`, private designs left out). To publish an update, raise the design's version, run it again and publish `catalog/`.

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

### The Studio Design tiles: one of each everyday widget

The same look on a smaller card, for the everyday widgets: **Light**, **Switch**, **Button**, **Scene**, **Number**, **Sunrise & Sunset**,
**Sensor**, **Energy**, **Solar**, **Home Battery**, **Electric Car**, **Battery**, **Cover**, **Lock**, **Fan**, **Humidifier**, **Weather**,
**Weather Forecast**, **Media**, **Person**, **Motion**, **Door & Window**, **Alarm**, **Timer**, **Update**, **Room** and **Clock**. Each is an
ordinary Studio definition (`studio-designs/<name>/`, built by its `build.mjs` from `studio-designs/_kit/tile.mjs`): every element and rule
stays editable. Not in the set: calendar, to-do, camera and the list widgets (activity, inbox, entity lists) — a fixed-layout design cannot
hold a list of unknown length; use the built-in widgets for those.

Each tile takes its **title from the entity** (Home Assistant's name for it) and the line under it from the entity's **area**; the Room
card takes its name from the area of its first entity. Type a **Title** in the card's settings to use your own name instead (empty: the
entity's name again). **Background picture** (card settings) swaps the photo: one of the library's photos, or your own — `/local/<file>`
(a picture in Home Assistant's `www` folder) or an `https://` address. In Widget Studio the same comes from the text element's **Own text**
and the image element's picture.

Values show the unit Home Assistant reports: a text element's **Show the unit** setting adds it (a P1 meter in W reads `452 W`, one in kW
`0.453 kW`). The energy tiles round watts to whole numbers and keep the decimals of kW. A button on a code-protected alarm or lock asks for
the code in a masked keypad; the code is sent with that one action and not kept.

### Details and popups

Two kinds of popup, in both editions:

- **Details** — the entity's own details. In Home Assistant this is Home Assistant's **more-info** dialog; in the standalone edition it is
  IniqDash's **Entity details**.
- **A popup** — in Home Assistant, any widget (one of your widgets or an example) shown over the dashboard; in the standalone edition, one
  of the dashboard's **Popups**.

Where they open from:

- **Tap, double tap or hold on the card.** Home Assistant: the card editor's **Tap & popup** section (Tap · Double tap · Hold: *Nothing*,
  *More info*, *Open the popup*; **Popup**: the widget to show, with its entities — the ones left empty are taken from the card's own
  entities of the same kind). Standalone: the copy's **Interactions** (Tap · Double tap · Long press: details, a popup, a page or a web
  address). The design's own buttons and sliders keep their own press and never also run the card's tap.
- **A button inside the design.** In Widget Studio, select the element → **Interaction** → **Show details** (the entity of that element,
  otherwise the widget's first entity) or **Open the popup** (the popup chosen where the widget is placed: the Home Assistant card's
  **Popup**, or the standalone copy's popup gesture). With no popup chosen, it shows the details instead.

Stored in the design as `tap: { open: "details" }` or `tap: { open: "popup" }`, so a design keeps the setting when it moves between the
editions; which popup opens is decided by the card or copy, not the design.

### Tabs and swipe pages (panels)

Two elements split one design into several panels — for a popup with tabs, or a card you swipe through:

- **Tab bar** — a row of tabs (a name and an optional icon each; underline, pills or boxed). The selected tab's panel is shown.
- **Swipe pages** — page dots (or bars, or numbers). Swipe left or right on the widget, click a dot, use the arrow keys, or let it
  move on by itself every few seconds. The panels slide in (or fade, or change at once).

Both are in **Add element → Shapes and containers**. Every other element chooses its panel with its own **Show** setting: *Tab bar
shows "Details"*. An element with **Show: Always** (a background, a title) is on every panel. In Widget Studio the canvas shows one
panel at a time — the panel of the element you select — and an element you add goes on the panel shown (when the design has one tab
bar or one swipe pages). **Opens on** (the element's Data) is the panel the widget starts on.

They work the same on a dashboard, in a Home Assistant card and inside a card's popup: use a design with tabs as the card's **Popup**
for a popup with tabs.

### Standard IniqDash widgets as Home Assistant cards

**Add card → IniqDash Widget** opens on one question, *What should this card show?*: a **ready-made widget** (searchable,
"Most used" first, then by kind), **My own design** (a Widget Studio widget) or **Popup**. A ready-made widget puts one of the standalone edition's standard widgets (light, thermostat,
media, room tile, lists…) on any dashboard, linked to its entity by the same shared bindings: choose the widget, its entity (or the
room's devices), name, look and height; every other setting is in **All settings (YAML)**. Until an entity is chosen the card says so
(it never shows demo values). **Change** at the top of the editor goes back to the question.

### Popup cards (Home Assistant): a popup with your widgets and cards

In Home Assistant, **Add card → IniqDash Widget → Popup** makes a popup that holds other cards: IniqDash's standard widgets
(room tile "Active now", light, thermostat, media, lock, lists…), your Widget Studio widgets and Home Assistant's own cards (tile,
entities, graphs, …). It can look exactly like a standalone room popup:

- **Header**: a picture (the image library, or your own `/local/…` or `https://…`), a subtitle, a Back button and **values over the
  picture** — an entity's state (humidity, the room temperature large in the middle) or **how many of several devices are on**
  ("1/2 lights on").
- **Tabs with badges**: a tab can show how many of its devices are on, live.
- **Edit popup** opens the **popup editor** over the whole screen. The popup itself is in the middle, at its real size:
  - **Add**: drag a ready-made widget (with a live preview), a Home Assistant card (tile, entities, button, gauge, history graph, glance,
    text — or **Any other card…**), one of your designs or an example from the left into the popup, where you want it. A click adds it
    at the end of the tab. A ready-made widget or a card starts on a matching entity of your home.
  - **Arrange**: drag a card to move it (drop it on another tab to move it there); select it and drag its **blue handles** to resize it.
    The width snaps to ¼, ⅓, ½, ⅔ or the full popup, the height to rows.
  - **Edit**: click the header, a tab or a card; its settings are on the right. A card's settings include Home Assistant's own editor of
    that card. Double-click a tab to rename it, drag tabs to reorder them, **+ Tab** adds one.
  - **On a phone** the popup comes first; **Add** and **Settings** are two tabs below it.
  - **Popup designs** (Home Assistant): **Import…** lists ready-made popups from the hosted `popups/` folder; an empty popup offers
    **Or start from a popup design**. Your devices are filled in; Undo brings the popup back.
  - **Desktop / Phone** shows both widths. **Undo / Redo** (Ctrl+Z / Ctrl+Shift+Z), **Delete** removes the selected card, the arrow keys
    move it and Shift+arrows resize it.
  - **Save** takes the popup back to the card editor (then Home Assistant's own **Save**). **Cancel** leaves it as it was.
- **Import…** a popup from a `.json` file (or paste its configuration) and **Export** it as a `.json` file (the popup's settings in the
  popup editor) — e.g. to move it to another dashboard.

**Keep your popups on one page.** Add a view called *Popups* to the dashboard and put every popup card there: each shows as a button with
its picture, visible outside edit mode, so all your popups are in one place. Other cards, on any view of the same dashboard, open them
by name (below).

- **On the dashboard** the card is a button (a name, an icon and, optionally, an entity's state). A tap opens the popup.
  With **Show a button on the dashboard** off, nothing shows outside edit mode and other cards open the popup.
- **In the card editor**: what the card is (**Change**), a short summary and the **Edit popup** button. The preview beside it shows the
  popup.
- **Layout**: one page, **tabs**, or **swipe pages** (swipe, drag or use the dots). **Size**: small, medium, large or full screen. On a
  phone the popup opens as a sheet from the bottom.
- **Opened from other cards by its name:** an IniqDash widget card's **Tap & popup → Popup** lists the dashboard's popup cards, and any
  Home Assistant card can open one with the action `fire-dom-event` and `iniqdash_popup: <name>`:

  ```yaml
  tap_action:
    action: fire-dom-event
    iniqdash_popup: Living room
  ```

  A popup card on another view of the same dashboard works too.

The standalone edition has had this from the start: the dashboard's **Popups** hold the dashboard's own widgets, in the same popup
window (header, sizes, animations and the bottom sheet on a phone are shared).

### On a dashboard: size

A design that **fills its cell** takes the cell's shape: each element follows its pins (Layout). Its **smallest size on a dashboard**
(Widget panel → Canvas size, a % of the design) is the smallest height the grips allow, so the design is never squeezed until it
overlaps.

Studio widgets are made of INIQDASH's own components; they do not run code of their own. (Installable *custom widget packages* are
different — they contain code; see [CUSTOM-WIDGETS.md](CUSTOM-WIDGETS.md) and install only packages you trust.)

More detail: [WIDGET-STUDIO-POC.md](WIDGET-STUDIO-POC.md).
