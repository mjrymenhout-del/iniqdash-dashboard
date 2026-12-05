# Smart Discovery — keep your dashboard up to date

Your Home Assistant keeps changing: a new washing machine, an extra sensor, a light in a new room, a renamed entity. **Smart Discovery**
finds what changed since you last looked, recommends the right widgets and where they belong, and adds **only what you approve** to an
existing dashboard — without regenerating it, without moving your widgets and without touching your Widget Studio designs.

It has three parts that share one discovery and one set of rules:

| | What it does |
|---|---|
| **Generate a dashboard** | (Dashboards → *Generate from Home Assistant…*) builds a complete new dashboard — the generator you already know. |
| **Discover new devices** | finds new devices, entities and rooms, and recommends how to add them to an existing dashboard. |
| **Synchronisation review** | lists renamed entities, devices moved to another room, removed devices and new capabilities, and updates the widgets that use them. |

## Running a scan

Open **Discover new devices…** — in the editor's **More** menu, in the **Dashboards** window, or from the notification when automatic
discovery found something. Smart Discovery then:

1. reads Home Assistant through IniqDash's own server connection (your token never reaches the browser);
2. reads the device, entity and area registries — **read-only**: nothing in Home Assistant is renamed, moved, removed or installed;
3. compares the result with the inventory you reviewed last time;
4. looks at the chosen dashboard: which devices it already shows, which pages and room popups it has;
5. shows the changes with a recommendation for each. **Nothing is changed until you apply it.**

The **first scan** is the starting point: your existing home is not reported as "new". Devices you already have that are not on the chosen
dashboard are listed separately under **Not on this dashboard** — you can add them, but they are never selected for you.

If Home Assistant cannot be reached, refuses the token or answers only partly, the scan says so and stops. **A failed or incomplete scan
never counts as devices removed**, and your dashboards stay exactly as they were.

## The overview

At the top: whether Home Assistant was reached, when, and how many devices, entities and rooms it has; then a tile per kind of change
(new devices, new entities, renamed, removed, moved, not on this dashboard). Click a tile or use the filters — *All changes, New devices,
New entities, Renamed, Relocated, Removed, Not on this dashboard, Attention* — and the search box (device, room or entity).

Entities are grouped under their **device**: a washing machine with twenty entities is one card, not twenty. Diagnostic and configuration
entities (signal strength, firmware, LED, child lock…) are counted but not offered as widgets. Expand a card to see every entity with its
id, state and role.

## How devices are recognised

By their **capabilities** — the domains, device classes, units and features Home Assistant reports — not by brand or name:

| Device | Recognised by | Recommended widget |
|---|---|---|
| Light | a light entity; its colour modes decide what the widget offers | Light (on/off, brightness, colour temperature, colour — only what it supports) |
| Washing machine, dishwasher, dryer, other appliance | a running state, a time left and / or a progress | Appliance widget with the state, time left, progress, programme, power and door bound; energy monitoring offered as an extra |
| Thermostat, air conditioner | a climate entity | Thermostat (compact in a room popup) |
| Temperature / humidity sensor | sensors of those classes | Temperature & humidity readings |
| Electric vehicle | a battery level plus a range (or a charging plug) | Vehicle widget with battery, range, charging, plug, charge limit, lock and climate when present |
| Solar inverter · home battery · EV charger · smart plug | power / energy sensors, a battery level, a switch | Solar · Home battery · Device tile with power monitoring |
| Camera · lock · alarm · blinds / garage door · media player / TV · robot vacuum · fan · humidifier | their domain and class | the matching standard widget |
| Door / window / motion / leak / smoke sensor | binary sensor class | a status tile |
| Water / gas / energy meter · air quality · calendar · to-do list | class, state class, domain | sensor or chart · gauge · calendar · to-do |

When no specialised widget fits, a generic one is offered (a sensor tile, a device tile or a list of the device's readings). No control
the device does not have is ever added and no value is invented. Each recommendation says **why** (for example *"This device provides its
state, time left, progress, programme and power"*), and you can choose another compatible widget from the list.

## Choosing what to add and where

For every device you choose:

- **the widget** (the recommended one first);
- **the dashboard page** — the pages of *your* dashboard, ranked by their name and what they already show, plus *New page: …* and
  *No main page*;
- **the room popup** — *Also in the Bedroom popup → Lights*: the device's room popup and the tab it belongs in (Active, Lights, Heating,
  Media, Security, Sensors). A missing tab is created only when something goes in it;
- **extras** — for example the washing machine's energy monitoring;
- **Ignore…** — this device, this entity, or only this suggestion.

Select all / Deselect all act on what the filter shows. Pick the dashboard to update at the top when you have several.

### How new widgets fit in

New widgets use your dashboard's own theme, grid and room-popup design. They are placed in free space at the end of the page (beside the
last row, else below it) on desktop and tablet; on a phone they come after the existing widgets. **No existing widget is moved or resized.**
In a room popup they use the compact presentation and the popup grows a little if needed.

### New rooms

A new Home Assistant area with devices in it is offered as **New room**: a room card in your Rooms page's own card design (a copy of your
latest room card, with the new room's name, picture or a neutral picture, icon and readings) and its room popup with only the tabs it
needs. Existing rooms are never regenerated. A **renamed area** offers to update the room's title (its design is kept). A **removed area** is
only listed: *Keep* (the default) or explicitly *Remove the room card and its popup*.

## Renamed, moved and removed

- **Renamed entity id** (`light.living_room_main` → `light.living_room_ceiling`): when Home Assistant's registry confirms it is the same
  entity, every binding is updated — widgets, room popups, Widget Studio cards, visibility rules, actions, charts and notification rules —
  and nothing else changes (design, position, size, labels, actions). Bindings are updated as whole values in the places that hold an entity;
  a text that only *contains* the id is never edited. Without the registry a possible rename is shown as *"Possible rename — please confirm"*
  and is not selected for you.
- **Renamed device or entity name**: offers to update widget titles that still show the old name.
- **Moved device**: *Keep the widgets where they are* (the default), *move* its room-popup widget to the new room, or *also add* it there.
  Main dashboard pages are never reorganised — your pages may deliberately differ from Home Assistant's rooms.
- **Removed device or entity**: shows which widgets use it. *Keep the widgets* (the default — they show "unavailable"), *Replace the entity
  with…*, or explicitly *Remove* the widgets. A device that is merely **unavailable** or **disabled** is never treated as removed.
- **Possible replacement**: a removed device and a new one of the same kind in the same room are offered as a replacement — the existing
  widgets are updated to the new device for the roles both have (missing roles are named). It is never assumed from names alone.
- **New entity on a device you already show** (a washing machine that gains a door sensor, a car that gains a charge limit): **Enhance
  existing widget** connects it to the widget that already shows the device. A binding you set yourself is never overwritten.
- **New capability** (a light that now supports colour): the widgets read capabilities from Home Assistant and show it by themselves.

Removing a reusable Widget Studio design never happens: Smart Discovery only ever removes a widget *placed* on a dashboard, and only when you
choose it.

## Review and apply

**Review changes** shows exactly what will happen, grouped as additions, rooms, binding and title updates, and — apart, in red — removals
you chose. **Apply selected changes** saves the dashboard once, through the normal dashboard storage:

- the dashboard's revision is checked: if it was saved elsewhere in the meantime, nothing is overwritten (scan again and retry);
- a dashboard with unsaved changes in the editor is not updated until you save or discard them;
- the update is validated like any saved dashboard; the same update submitted twice is applied once;
- the result lists what was added and updated, and offers **Undo**.

**Mark as reviewed** accepts the selected changes without changing a dashboard (they are not listed again).

## Undo and recovery

**Undo** (in the result and under *History, ignored & settings → Applied updates*) puts the dashboard back exactly as it was before that
update, as long as it was not changed again afterwards — later work is never thrown away. The last 10 updates can be undone. The changes
they handled become pending again.

## Ignoring

*Ignore…* on a card: **this device**, **this entity** or **this suggestion**. Ignored items are not suggested again (a rename or removal
that affects a widget is still shown). They are listed under **History, ignored & settings** with **Suggest again**.

## Automatic discovery and notifications

Under **History, ignored & settings → Automatic discovery**: *Off* (the default), *When IniqDash opens*, every 15 or 30 minutes, every hour,
every 6 hours or once a day.

- Automatic checks run **while IniqDash is open in a browser** — one scan at a time for all open screens (a lock), with back-off after
  failures. They never change a dashboard.
- To check while no screen is open, the server administrator can schedule `php server/discovery-cron.php` (for example every 15 minutes).
  It does exactly the same: it scans only when the chosen interval has passed. The notification then appears the next time IniqDash opens.
- When something worth telling is found — new devices or rooms, new capabilities, and renamed or removed entities **that a dashboard uses** —
  one grouped notification appears: *"New devices discovered — 3 new devices and 5 new entities are available in Home Assistant"* with
  **Review changes**, **Remind me later** (in 4 hours) and **Dismiss**. The same result is not notified twice; dismissing it does not lose
  anything — the changes stay in Smart Discovery.

## History

*History, ignored & settings* also shows the last successful and failed scans, how many changes are pending, applied updates and recent
activity. The history is short (the last 40 events) and the stored inventory holds only what synchronisation needs (ids, names, areas,
device classes, a short capability signature) — never states, credentials or the Home Assistant address.

## Limitations

- **Without the registries** (an older Home Assistant, or a token that may not read them) discovery is *limited*: entities are not grouped
  into devices, renames are only "possible", and a removal is reported only after two scans. The window says so.
- Automatic checks need an open IniqDash screen or the optional scheduled command; IniqDash has no background process of its own.
- Widget recommendations use IniqDash's standard widgets; a Widget Studio design is never chosen for you (you can add one yourself).
- Placement fills free space at the end of a page; for a precise spot, move the widget in the editor afterwards.

## In the online demo

The online demo has no Home Assistant: its simulated home has the same registries, so Smart Discovery runs exactly as on a real home. Open
it from the demo menu (**Try Smart Discovery**) or More → Discover new devices, then use **Simulate new devices**, *Rename an entity*,
*Move a device*, *Remove a device* or *New capabilities* and review and apply the result. Simulated changes belong to your own demo only;
**Reset demo** restores the original home and dashboard.
