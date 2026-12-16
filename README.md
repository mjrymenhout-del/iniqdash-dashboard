<p align="center">
  <img src="docs/readme/hero.jpg" alt="IniqDash Dashboard for Home Assistant" width="100%">
</p>

<p align="center">
  <a href="https://leap-it.be/demoiniqdash"><img src="docs/readme/btn-demo.png" alt="Try the live demo" height="52"></a>
  <a href="../../releases"><img src="docs/readme/btn-download.png" alt="Download" height="52"></a>
  <a href="docs/README.md"><img src="docs/readme/btn-docs.png" alt="Documentation" height="52"></a>
  <a href="https://discord.gg/74YUcBcPrp"><img src="docs/readme/btn-discord.png" alt="Join us on Discord" height="52"></a>
</p>

<p align="center">
  <b>A customizable, open-source Home Assistant dashboard: visual editing, reusable widgets and a dashboard generator.</b>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MPL--2.0-orange.svg" alt="Licence: MPL-2.0"></a>
  <img src="https://img.shields.io/badge/status-public%20beta-orange.svg" alt="Status: public beta">
  <img src="https://img.shields.io/badge/version-0.2.0--beta.2-orange.svg" alt="Version 0.2.0-beta.2">
  <img src="https://img.shields.io/badge/PHP-8.1%2B-777bb4.svg" alt="PHP 8.1+">
</p>

<p align="center">
  <a href="#whats-new">What's new</a> · <a href="docs/installation.md">Install</a> · <a href="docs/quick-start.md">Quick start</a> ·
  <a href="#the-iniqdash-family">IniqDash for Home Assistant</a> · <a href="../../issues/new/choose">Report a problem</a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/iniqdash"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee — support INIQDASH" height="44"></a>
</p>

> **Public beta (0.2.0-beta.2).** INIQDASH works and is ready to be tried, and it is early: expect rough edges, and tell us about them.
> It has been tested against a simulated Home Assistant and synthetic installations; please report how it behaves with yours.

## ▶ Try the live demo

**INIQDASH now has a fully interactive online demo!** Want to try INIQDASH without downloading or installing anything? You can now
explore the complete application directly in your browser.

No registration. No installation. No Home Assistant connection required.

Explore the dashboards, control simulated devices, customize layouts and even create your own widgets using Widget Studio. Open the
**Showcase** page to watch seven animated appliance widgets run their own cycles, or take the **guided tour** that starts when you
arrive. Every visitor gets their own private demo session, so feel free to experiment!

**Try the live demo: [leap-it.be/demoiniqdash](https://leap-it.be/demoiniqdash)**

I'd love to hear what you think — [share your feedback](../../issues/new/choose).

## What's new

The newest release first. Every release adds a short entry here; the full list of changes is in the [changelog](CHANGELOG.md).

### 0.2.0-beta.2: tester fixes, Docker and shortcut buttons

*Thank you to everyone who tested 0.2.0-beta.1 and reported what they found.*

- **Docker.** Run INIQDASH with `docker compose up -d`; your data stays in a volume. [How](docs/docker.md)
- **Shortcut buttons.** Shortcuts, page tabs and quick actions have a **Buttons** list in their settings: add, rename, reorder and
  remove buttons and choose the page or popup each one opens.
- **Fixes.** The setup wizard and the sidebar editing buttons are readable in the light editor; page icons show at the right size in
  the menu, also after adding a page; the desktop preview matches the dashboard's height; a room tile without sensors shows no
  sample values; the room spotlight always has its *Events* button.
- **Settings.** A minimum password length of your choice, and plain HTTP on a trusted home network without editing files.
  [Details](CHANGELOG.md)

### 0.2.0-beta.1: the IniqDash design, animated Studio widgets, automatic Home Assistant detection, Smart Discovery and a dynamic sidebar

*New since the first public beta (0.1.0-beta.1):*

- **The IniqDash design.** A new dashboard look: dark and glowing, with a room spotlight, sky weather, a daylight bar, reading and
  device rings and a floating dock on phones. It is now what the dashboard generator makes by default.
  [See it](#showcase)
- **Animated Widget Studio appliances.** A washing machine, robot vacuum, ceiling fan, tumble dryer, air fryer, dishwasher and coffee
  machine whose animations follow your appliance live: the drum spins faster while spinning, the robot heads home, the fan speeds up,
  the coffee brews. Every element is editable in Widget Studio. [See them](#animated-widgets)
- **Automatic Home Assistant detection.** Pick a device, and every entity a widget needs fills itself in; the generator builds a whole
  dashboard from your areas and devices; Smart Discovery picks up what you add later. [How](#automatic-home-assistant-detection)
- **A new online demo** with a Showcase page and a new guided tour. [Try it](https://leap-it.be/demoiniqdash)
- **Smart Discovery.** Add a device, a sensor or a room in Home Assistant and INIQDASH finds it, recommends the right widget and the
  page it belongs on, and adds only what you approve to your existing dashboard. Renamed, moved and removed devices are picked up too,
  and every change can be undone. Optionally it checks on a schedule and lets you know. [Guide](docs/SMART-DISCOVERY.md)
- **Dynamic sidebar.** Keep the page menu, widgets and several swipeable panels beside your dashboard: five modes, a fixed header and
  footer, a panel manager, eight transitions (touch, mouse, trackpad and keyboard), its own look per panel (gradients, glass, pictures)
  and its own behaviour on tablets and phones (a drawer). [Guide](docs/sidebar.md)
- **Light editor, now the default.** The editor, Widget Studio, the dialogs and the sign-in and setup pages are light. Prefer dark?
  *More → Editor: Dark* (or *System* to follow your device). Your dashboards keep their own theme.
- **Widget Studio, redesigned.** An *Add element* gallery, a widget picker, a *Widget settings* window and a clearer property panel.
- **Design packages.** Share and install finished Widget Studio designs as a single `.zip` (data only, never code); install, update,
  export and remove them from *Manage widgets*. Try it with the optional [Climate Card](#try-a-design-package-the-climate-card).
- **Forgot your password?** Set a new one without e-mail, by proving you have access to the server.
- **Hosting a public demo.** Run an installation as an online demo with temporary, private visitor sessions and a guided tour; this
  is what powers the [live demo](https://leap-it.be/demoiniqdash). [Guide](docs/hosted-demo.md)
- **Improvements.** A widget pasted into a narrower page, container or sidebar is fitted to it; the sidebar stays put when you switch
  pages; a light's brightness percentage stays readable at high brightness.

| | |
|---|---|
| ![Smart Discovery finds new devices in Home Assistant](docs/screenshots/editor-light/16-smart-discovery.jpg) **Smart Discovery**, new devices found, each with a recommended widget and page | ![Smart Discovery review](docs/screenshots/editor-light/17-smart-discovery-review.jpg) **Review first**, see exactly what will change before anything does |
| ![Sidebar settings](docs/screenshots/editor-light/04-sidebar.jpg) **Dynamic sidebar**, modes, panels, transitions and appearance | ![Widget Studio](docs/screenshots/editor-light/12-studio-element-properties.jpg) **Widget Studio**, the Climate Card design package and an element's properties |

Updating from 0.1.0-beta.1: back up your private folder first, then follow [Updating](docs/updating.md). Your dashboards, widgets and
settings are kept.

### 0.1.0-beta.1: the first public beta

The visual editor, more than 40 standard widgets, the dashboard generator, room popups, energy flow, Widget Studio, Theme Studio,
popups and notifications, the installation wizard and the built-in demo home.

## Showcase

<p align="center"><img src="docs/readme/home-desktop.jpg" alt="The IniqDash design: the Home page with the room spotlight, weather, device rings and readings" width="100%"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/readme/rooms-desktop.jpg" alt="Rooms"></td>
    <td width="50%"><img src="docs/readme/lights-desktop.jpg" alt="Lights"></td>
  </tr>
  <tr>
    <td><b>Rooms</b>, a card for every room, each opening its popup</td>
    <td><b>Lights</b>, every light and group with its brightness</td>
  </tr>
  <tr>
    <td><img src="docs/readme/climate-desktop.jpg" alt="Climate"></td>
    <td><img src="docs/readme/meters-desktop.jpg" alt="Meters"></td>
  </tr>
  <tr>
    <td><b>Climate</b>, thermostats, heaters and ventilation</td>
    <td><b>Meters</b>, live power, consumption and costs</td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/iniq/home-phone.jpg" alt="Phone, Home" width="30%">
  <img src="docs/screenshots/iniq/showcase-phone.jpg" alt="Phone, the animated Showcase" width="30%">
</p>

### Animated widgets

Widget Studio widgets can **move with your home**. The seven appliance designs below are plain Studio widgets, built from shapes,
pictures, text and animations with *when…* rules. No code is involved. Each placed copy maps its appliance's states (words like
`drying`, or the numeric codes some integrations report) to named **modes**, and every mode sets the animation, its speed, the
effects around it and the words in its status pill.

![Seven animated appliance widgets on the Showcase page, each following its appliance](docs/screenshots/iniq/showcase.gif)

<p align="center"><img src="docs/screenshots/iniq/washing-machine.gif" alt="The Washing Machine widget: the drum turns with the programme phase" width="300"></p>

**Washing Machine** · **Robot Vacuum** · **Ceiling Fan** · **Tumble Dryer** · **Air Fryer** · **Dishwasher** · **Coffee Machine**:
optional design packages (`iniqdash.<name>-<version>.iniqdash-design.zip`, in the release's files), installed in Widget Studio like the
[Climate Card](#try-a-design-package-the-climate-card). Watch them run on the demo's **Showcase** page.

### Automatic Home Assistant detection

- **Pick the device, not ten entities.** Add a Studio widget (the washing machine, say), choose your appliance under **Device**, and
  every source the widget needs (phase, remaining time, temperature, door, spin speed…) is filled from that device's entities in Home
  Assistant's device registry. With only one matching device, it is chosen for you.
- **A whole dashboard from your home.** *More → Dashboards → Generate from Home Assistant* reads your areas, devices and entities and
  builds Home, Lights, Climate, Rooms, Meters and Security pages in the IniqDash design, with a popup per room. You choose the rooms.
- **New devices later.** Smart Discovery finds what you add, rename, move or remove in Home Assistant and proposes the change; your
  dashboard changes only when you approve.

### The guided tour

| | |
|---|---|
| ![The welcome](docs/hosted-demo/tour-desktop-welcome.jpg) | ![The animated widgets step](docs/hosted-demo/tour-desktop-05-showcase.jpg) |

![The guided tour of the online demo, step by step](docs/screenshots/iniq/tour.gif)

## What is INIQDASH?

INIQDASH is a dashboard for [Home Assistant](https://www.home-assistant.io/) that you host yourself on a normal PHP web server, including
shared hosting. You design dashboards in the browser, pages, widgets, popups, themes or let INIQDASH **generate a complete
dashboard** from the rooms and devices in your Home Assistant, then change anything you like. A new installation opens a fully working
**demo home** (simulated, no Home Assistant needed), so you can explore before you connect anything.

## Features

- **Visual editor** — drag, drop and resize on a responsive grid with separate desktop, tablet and phone layouts; undo / redo, copy /
  paste, alignment tools and a preview at any screen size.
- **Standard widget library**, more than 40 widget types: lights, climate, sensors, energy flow, weather, alarm, locks, covers, media,
  cameras, calendars, who's home, activity, charts, gauges and more, each with variants. A control appears only when Home Assistant says
  the device supports it.
- **Dashboard generator**, reads your Home Assistant areas, devices and entities and builds Home, Lights, Climate, Rooms, Meters and
  Security pages, in the IniqDash design by default. Technical and diagnostic entities, hidden entities and duplicates are left out; you choose the rooms and pages.
- **Smart Discovery** , when you add a device, a sensor or a room in Home Assistant, INIQDASH finds it, recommends the right widget
  and where it goes, and adds only what you approve to your existing dashboard (renames, moves and removals included), no regeneration.
- **Rooms** , photographic room cards that open a compact room popup with tabs (Active, Lights, Heating, Media, Security, Sensors);
  only the tabs a room needs are shown.
- **Energy** , a house-centred energy flow (solar, grid, battery, gas and water rates) with direction, plus consumption charts.
- **Widget Studio** , compose your own widgets from building blocks (shapes, text, values, gauges, sliders, buttons), bind them to
  entities and reuse them; animations with modes and rules follow your devices live, and choosing a device fills every entity. Finished designs can be shared and installed as **design packages** (one `.zip`, data only).
- **Dynamic sidebar** , keep the page menu, widgets and several swipeable panels beside your dashboard, each with its own look
  (gradients, glass, pictures), with transitions, a fixed header and footer, and its own behaviour on tablets and phones.
- **Appearance and themes** , gradients, pictures, borders and glow per widget; Theme Studio for colours, fonts, corners and backgrounds.
- **Popups, notifications and navigation** , your own popups, notification rules with a notification centre, a navigation dock and a
  radial quick-action menu.
- **Light or dark editor** , the editor is light by default; choose dark or follow your device. Dashboards keep their own theme.
- **Installation wizard** , open the site and follow four steps: administrator account, Home Assistant connection, dashboard, finish.
- **Self-hosted and private** , your Home Assistant token stays on your server and never reaches the browser.

## Screenshots

**Your dashboards in the Standard design** (the IniqDash design is shown in the [Showcase](#showcase) above)

| | |
|---|---|
| ![Lights](docs/screenshots/lights-desktop.jpg) **Lights** , every light, scenes and what is on | ![Climate](docs/screenshots/climate-desktop.jpg) **Climate** , the main thermostat and the other units |
| ![Rooms](docs/screenshots/rooms-desktop.jpg) **Rooms** , photographic room cards | ![Room popup](docs/screenshots/room-popup.jpg) **Room popup** , compact tabs per room |
| ![Energy](docs/screenshots/energy-desktop.jpg) **Energy** , house-centred flow and consumption | ![Security](docs/screenshots/security-desktop.jpg) **Security** , alarm, sensors, cameras, activity |

<p align="center">
  <img src="docs/screenshots/mobile-home.jpg" alt="Phone, Home" width="24%">
  <img src="docs/screenshots/mobile-room-popup.jpg" alt="Phone, room popup" width="24%">
  <img src="docs/screenshots/tablet-home.jpg" alt="Tablet, Home" width="40%">
</p>

**Building them** (the editor in its default light look)

| | |
|---|---|
| ![Editor](docs/screenshots/editor.jpg) **Editor** , select, configure, arrange | ![Configure a widget](docs/screenshots/editor-light/02-configure-dialog.jpg) **Configure a widget** , its settings with a live preview |
| ![Add a widget](docs/screenshots/widget-gallery.jpg) **Add a widget** , the gallery, by collection and category | ![Smart Discovery](docs/screenshots/editor-light/16-smart-discovery.jpg) **Smart Discovery** , new devices found in Home Assistant |
| ![Widget Studio](docs/screenshots/editor-light/11-studio-canvas.jpg) **Widget Studio** , build your own widgets | ![Widget settings](docs/screenshots/editor-light/13-studio-widget-settings.jpg) **Widget settings** , name, collection, canvas, bindings |
| ![Sidebar](docs/screenshots/editor-light/04-sidebar.jpg) **Sidebar** , modes, panels, transitions, appearance | ![First-run wizard](docs/screenshots/setup-wizard.jpg) **First-run wizard** , four steps to your first dashboard |

All screenshots show the built-in **demo home** , fictional rooms, people and devices, simulated by the server. More of the editor
(pages, popups, notifications, dashboard settings, themes, Widget Studio's panels): [docs/screenshots/editor-light/](docs/screenshots/editor-light/).

### Try a design package: the Climate Card

An optional download for trying Widget Studio's **design packages**: `iniqdash.climate-card-1.0.0.iniqdash-design.zip` (in the
release's files). A simple climate card with a target-temperature gauge, a heat / cool switch and four information tiles. Data only, no
code; it does not change INIQDASH itself and can be removed at any time.

1. Open the editor → **Widget Studio** → **Widgets** → **Install design package…** and choose the ZIP (or **Manage widgets… → Install
   package…**). *Climate Card 1.0.0 installed*: it opens in Widget Studio, where every element can be edited.
2. Close Widget Studio → **Add** → Collection **Studio Design** → **Climate Card** → choose your climate entity → **Add**.
3. Resize it with the grips like any widget; tap *heat* / *cool* to change the mode in Home Assistant.

To remove it: take it off your dashboards, then **Manage widgets… → Design packages → Remove…**. Needs the PHP `zip` extension; not
available in the live demo. More in [Widget Studio, design packages](docs/widget-studio.md#try-it-the-climate-card).

## Quick start

**You need:** a web server with **PHP 8.1 or newer** (Apache with `mod_rewrite`, or Nginx), **HTTPS**, and a Home Assistant you can
reach from that server (optional — the demo works without one).

1. **Download** `iniqdash-0.2.0-beta.2.zip` from [Releases](../../releases) and unpack it on your computer.
2. **Upload** the `iniqdash` folder to your web space, for example as `https://example.com/iniqdash/`.
3. **Open** that address in your browser. The installation wizard starts:
   1. create your administrator account;
   2. enter your Home Assistant address and a long-lived access token, and test the connection — or choose the demo;
   3. choose the rooms and pages for your first dashboard;
   4. finish — your dashboard opens.

**Prefer Docker?** Follow [Docker](docs/docker.md) instead.

INIQDASH creates its private data folder (account, token, dashboards) **outside the website** by itself. Details, server
configuration and shared hosting: [docs/installation.md](docs/installation.md). Problems: [docs/troubleshooting.md](docs/troubleshooting.md).

## Documentation

| | |
|---|---|
| [Installation](docs/installation.md) | requirements, upload, the private folder, the wizard, shared hosting |
| [Quick start](docs/quick-start.md) | the first ten minutes |
| [Home Assistant](docs/home-assistant.md) | access tokens, the connection, what INIQDASH reads |
| [Dashboard generator](docs/dashboard-generator.md) | what is generated and how entities are chosen |
| [Smart Discovery](docs/SMART-DISCOVERY.md) | keeping a dashboard up to date with new devices and changes |
| [Editor](docs/widget-editor.md) · [Widget Studio](docs/widget-studio.md) · [Widgets](docs/widgets.md) · [Sidebar](docs/sidebar.md) | building and changing dashboards |
| [Updating](docs/updating.md) · [Troubleshooting](docs/troubleshooting.md) · [Security](docs/security.md) | running it |
| [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) | development |

## Security

**Home Assistant is the backend. IniqDash is the frontend.** INIQDASH shows what Home Assistant reports and sends only the actions you
allow; it has no automation engine of its own. The Home Assistant address and token, your password hash and your dashboards live in a
private folder **outside the website**,
readable only by the web server's user. The token is used only by the server and is never sent to the browser, exported or logged.
Sign-in uses Argon2id password hashes, server-side sessions, CSRF protection and rate limiting. INIQDASH has **not** had an external
security review, and a long-lived Home Assistant token carries the rights of the user who created it — see
[docs/security.md](docs/security.md). Please report vulnerabilities privately: [SECURITY.md](SECURITY.md).

## Contributing

Bug reports, ideas and pull requests are welcome. There is no build step — vanilla JavaScript, CSS and PHP — and the tests run against
the real PHP server with a simulated Home Assistant, so you need no Home Assistant of your own:

```bash
git clone https://github.com/mjrymenhout-del/iniqdash-dashboard.git
cd iniqdash-dashboard
tests/run-all.sh
```

Start with [CONTRIBUTING.md](CONTRIBUTING.md). Issues labelled *good first issue* are a good way in.

## The IniqDash family

<table>
  <tr>
    <td width="33%" align="center"><a href="https://github.com/mjrymenhout-del/iniqdash-dashboard"><img src="docs/readme/family-dashboard.jpg" alt="IniqDash Dashboard"></a><br><b>IniqDash Dashboard</b><br>The standalone dashboard (this repository)</td>
    <td width="33%" align="center"><a href="https://github.com/mjrymenhout-del/iniqdash-ha"><img src="docs/readme/family-widget-studio.jpg" alt="IniqDash Widget Studio"></a><br><b>IniqDash Widget Studio</b><br>The same widgets and designer inside Home Assistant</td>
    <td width="33%" align="center"><a href="https://github.com/mjrymenhout-del/iniqdash-assets"><img src="docs/readme/family-assets.jpg" alt="IniqDash Assets"></a><br><b>IniqDash Assets</b><br>Pictures, animations and designs</td>
  </tr>
</table>

Designs move freely between the editions: a widget or design package exported from one imports into the other.

## Support the project

INIQDASH is free and developed in the open. If it is useful to you and you would like to support its development, you can buy the
project a coffee — on GitHub also through the **Sponsor** button at the top of this page. Bug reports, ideas and pull requests help just as much.

<a href="https://buymeacoffee.com/iniqdash"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee — support INIQDASH" height="50"></a>

The button is Buy Me a Coffee's own button image, shown from their site; *Buy Me a Coffee* is their trademark.

## Licence

INIQDASH is free software under the **Mozilla Public License 2.0** ([LICENSE](LICENSE)). You may use, study, change and redistribute it,
also commercially. If you distribute a modified version, the MPL-2.0 files you changed stay under MPL-2.0 and their source must be made
available; your own separate files (a custom widget package, for example) may use another licence.

Copyright © 2026 Marcel Rymenhout and IniqDash contributors.

## Acknowledgments

Bundled third-party material keeps its own licence: Material Design Icons (Apache-2.0), the Manrope and Poppins fonts (SIL Open Font
License 1.1) and photographs from Wikimedia Commons under their stated licences — see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
Browser tests use [Playwright](https://playwright.dev/).

INIQDASH is not affiliated with or endorsed by Home Assistant or the Open Home Foundation.

## Original Creator & Founder

**Marcel Rymenhout** founded and originally developed INIQDASH in 2026. Contributors are credited in the Git history and the changelog
and keep the copyright in their own contributions. The project's name and branding: [BRANDING.md](BRANDING.md).
