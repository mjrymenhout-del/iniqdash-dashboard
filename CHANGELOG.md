# Changelog

All notable changes to INIQDASH. The version of a copy is in the `VERSION` file. Versions follow [Semantic Versioning](https://semver.org/);
during the beta, minor versions may change dashboards' saved format (with an automatic migration).

## Unreleased

### Fixed
- **Rooms with some light groups** — a group whose members Home Assistant holds as a set made Home Assistant refuse IniqDash's room
  discovery, so the setup wizard showed "0 areas" and could not go on. Thanks to @burghr for the fix
  ([#14](https://github.com/mjrymenhout-del/iniqdash-dashboard/pull/14)).
- **No dead end without rooms** — when Home Assistant does not share its rooms, or has no area with devices yet, the generator and
  the setup wizard say why (with Home Assistant's status code), offer *Read again*, and preselect the Simple design with a page
  "Other", so a dashboard can still be created.

## 0.2.0-beta.2 — tester fixes, Docker, shortcut buttons

### Fixed
- **Setup wizard readability** — in the default (light) editor appearance, the wizard's titles were dark on its dark card and its
  buttons (*Test connection*, *Back*, *Explore the demo instead*) only showed on hover. The wizard now always uses its dark colours.
- **Page icons in the IniqDash menu** — an icon chosen in the page settings was drawn without a size and did not show properly in the
  menu (editor preview and dashboard). The page settings also showed "No icon" for an IniqDash page's own icon, and saving them
  removed it.
- **Desktop preview height** — the editor's desktop preview is now as tall as the browser window the dashboard opens in, so widgets
  that fill the screen look the same in the preview and on the dashboard. The full-screen preview starts at the top of the screen.
- **Sidebar editing buttons** — *Back to Home*, *Header / Main / Footer* and *Sidebar settings* were unreadable (light on light) in
  the default editor appearance.
- **Menu after adding a page** — a new page's icon filled the sidebar and pushed the other menu items out of place.
- **Room tiles without sensors** — with Home Assistant connected, a room tile with no temperature, humidity or lights linked showed
  sample values (50 % · 20.0° · 1/2 lights). It now shows only the room's name and picture. Also in the Home Assistant edition.
- **Room hero tabs** — the *Events* button now sits with the room tabs, so you can switch back to the events after opening a room.

### Changed
- **Shortcuts, page tabs and quick actions** — their buttons are now listed in the widget's settings: add, rename, reorder and remove
  them, and choose the page or popup each opens (up to 8). Widgets in the sidebar show on every page.
- **Browser tab icon** — the editor and the sign-in page show the IniqDash mark in the browser tab.

### New
- **Docker** — a `Dockerfile` and `compose.yaml` (PHP 8.3 with Apache and the zip extension for design packages; your data in a volume). See [docs/docker.md](docs/docker.md).
- **Minimum password length** — `INIQDASH_MIN_PASSWORD_LENGTH` (or `min_password_length` in `server/local.php`) changes the
  12-character minimum, from 8 up.
- **`INIQDASH_REQUIRE_HTTPS=off`** — plain HTTP on a trusted home network without editing `server/local.php`.

## 0.2.0-beta.1 — the IniqDash design, animated Studio widgets, automatic Home Assistant detection

### New
- **The IniqDash design** — a new dashboard design: a dark, glowing look with a room spotlight, sky weather, a daylight bar, reading
  rings, device rings, a capsule heater and a floating navigation dock on phones. It is the **dashboard generator's default** and the
  dashboard of a **new installation's demo**. Simplicity and Standard are one choice away; every widget keeps a *Design* choice
  (Configure → Appearance), shown at once in the Live preview and on a dashboard in any design.
- **Animated Widget Studio appliances** — seven ready-made Studio designs whose animations follow the appliance live: a **Washing
  Machine** (the drum's motion and speed follow the programme phase — wash, rinse, spin, dry, steam — including hOn's numeric phase
  codes), a **Robot Vacuum**, a **Ceiling Fan** (turns at its speed step), a **Tumble Dryer**, an **Air Fryer**, a **Dishwasher** and a
  **Coffee Machine**. Each is an ordinary Studio widget: every element and rule can be edited in Widget Studio. Optional downloads
  (`iniqdash.<name>-<version>.iniqdash-design.zip`); sources in `studio-designs/`.
- **Widget Studio modes** — named device states (*Washing*, *Spinning*, *Docked*…) that each placed copy maps to its own device's
  states (words or codes), and rules that change any element's look, text, animation and speed per mode.
- **Automatic Home Assistant detection for Studio widgets** — choose the **device** (Home Assistant's device registry) and every source
  of the widget fills from that device's entities; when only one device matches, it is chosen at once.
- **Showcase page in the demo** — the IniqDash demo has a *Showcase* page with the seven appliances, each running its own simulated
  cycle in the demo home.
- **A new online demo** — the hosted demo opens the IniqDash dashboard with the Showcase and a new twelve-step guided tour (navigation,
  room spotlight, device rings, rooms, the animated widgets, editing, adding and customizing widgets, Widget Studio, generating a
  dashboard, Smart Discovery, the demo timer).
- **Dynamic sidebar** — the page menu, widgets and several swipeable panels beside the dashboard. Five modes (traditional navigation,
  navigation and widgets, widgets only, multi-panel, disabled); a fixed header and footer; panels created, renamed, duplicated, reordered,
  hidden and deleted in a panel manager; eight transitions (slide, fade, zoom, 3D flip, 3D cube…) with touch, mouse, trackpad and keyboard
  navigation; its own appearance (presets, gradients, glass, pictures, borders, shadows, typography) per sidebar or per panel; menu styling
  and per-page menu labels; optional automatic rotation; its own behaviour on desktop, tablet (compact) and phone (a drawer). Sidebar
  widgets are ordinary widgets, edited with the same editor. See [docs/sidebar.md](docs/sidebar.md).
- **Smart Discovery** — finds new devices, sensors and rooms in Home Assistant (and renames, moves and removals), recommends a widget
  and a place for each, and changes your dashboard only after you approve; every change can be undone. Optional automatic check with a
  scheduled command. See [docs/SMART-DISCOVERY.md](docs/SMART-DISCOVERY.md).
- **Widget Studio** — a new interface: an *Add element* gallery, a widget picker, a *Widget settings* window (general, canvas,
  appearance, bindings, copy settings, file) and a clearer property panel. New capabilities in the shared engine (gauge gradient middle colours,
  a design's smallest size, proportional scaling in any cell).
- **Design packages** — one or more Studio designs as a single `.zip` (data and pictures only, never code): install, update in place,
  export and remove from *Manage widgets*. Every library starts with a **Studio Design** collection. An example to try: the
  **Climate Card** — `iniqdash.climate-card-1.0.0.iniqdash-design.zip`, a separate, optional download (source in
  `studio-designs/climate-card`; install steps in [docs/widget-studio.md](docs/widget-studio.md#try-it-the-climate-card)).
- **Light editor, the default** — the editor, Widget Studio, its dialogs and the sign-in / setup page are light; *More → Editor: Dark /
  Light / System* changes it (per browser). Only the editor changes; dashboards keep their own theme.
  Screenshots: [docs/screenshots/editor-light/](docs/screenshots/editor-light/).
- **Forgot your password?** — a new password without e-mail: prove access to the server by creating a one-time file in the private
  folder (bound to the browser, 30 minutes, rate-limited).
- **Hosting a public demo** — an installation can run as an online demo with temporary, isolated visitor demos (time limit, extension,
  reset, cleanup), a guided tour and a private visitor counter. See [docs/hosted-demo.md](docs/hosted-demo.md). Normal installations are
  not affected.

### Improved
- The gallery shows each widget once, with a *Design* choice, instead of one copy per design collection.
- Studio *Image* elements: size below 100 %, move and stretch; every widget picture gets fit, size, focus and move.
- Layer order in Widget Studio: Send backward / Bring forward step past the next overlapping element; Ctrl + [ / ]; drag rows in the
  Layers panel.
- Copy and paste: a widget pasted into a narrower page, container or sidebar is fitted to its columns (it used to be refused on save).
- The sidebar stays in place when switching pages (no sideways or vertical shift).
- Light: at a high brightness (about 80 % and more) the percentage moves beside the brightness bar's handle instead of under it.

### Compatibility
- Dashboards, Studio widgets, pictures, the account and the Home Assistant connection of 0.1.0-beta.1 are used as they are. The dashboard
  format is unchanged (model version 3); the sidebar is an optional addition. Nothing is converted on the server.
- **Going back to 0.1.0-beta.1** is safe only with a backup of the private folder made before the update: a dashboard saved with a
  sidebar, or a Studio design that uses the new engine features, is not understood by 0.1.0-beta.1.
- Design packages need the PHP `zip` extension (`ZipArchive`); everything else works without it.
- Requirements are unchanged: PHP 8.1+, Apache with `mod_rewrite` (or Nginx), HTTPS.

### Known limitations
- Tested against a simulated Home Assistant and synthetic installations; real installations vary — please report what the generator or
  Smart Discovery gets wrong.
- Smart Discovery checks automatically only while an IniqDash screen is open, unless the server runs the optional scheduled command.
- Glass (backdrop blur) is costly to redraw while sidebar panels change: on a device that cannot keep it smooth the blur pauses during the
  change (automatic, measured per device; *Transitions › Glass on slower devices*). A wall tablet without a GPU may still prefer
  *Crossfade* or *No animation*.
- The alarm's *Keypad* and *Modern* variants accept the alarm's smallest size (2 × 3) but need more room to show every key or
  button: give a keypad at least 3 × 5 and *Modern* 2 × 4 (to be enforced in a later version without changing existing dashboards).
- *Readings* with four values at its very smallest heights (about 2 rows) draws its second row partly below the widget: give it 3 rows.
- Design packages cannot be installed in the hosted public demo.
- There is no automatic in-app update: update by replacing the application files (see [docs/updating.md](docs/updating.md)).
- The limitations of 0.1.0-beta.1 below still apply.

## 0.1.0-beta.1 — first public beta

The first public release of INIQDASH, a self-hosted, customizable dashboard for Home Assistant.

### Features
- **Visual editor** — pages, a responsive grid with separate desktop, tablet and phone layouts, containers and tabbed containers,
  drag and resize, undo / redo, copy / paste, multi-select with align and distribute, a preview at any screen size.
- **More than 40 standard widgets** with variants — lights, climate, sensors, energy flow, weather, alarm, locks, covers, media, cameras,
  calendars, who's home, activity, charts, gauges, room cards and more. Controls follow what Home Assistant reports each device supports.
- **Dashboard generator** — builds Home, Lights, Climate, Rooms, Energy and Security pages from Home Assistant's areas, devices and
  entities; leaves out diagnostic, configuration, hidden and duplicate entities (using Home Assistant's registries when available);
  compact room popups with only the tabs a room needs; a house-centred energy flow.
- **Widget Studio** — compose your own widgets from building blocks, bind them to entities, save them in collections.
- **Appearance and Theme Studio**, **popups**, **notifications** with a notification centre, a navigation dock and a **radial menu**.
- **Demo home** — a new installation can start with a fully simulated home (no Home Assistant needed).
- **Installation wizard** — account, Home Assistant connection, first dashboard, all in the browser; the private data folder is created
  outside the website automatically, including on shared hosting with restricted PHP folders.

### Requirements
PHP 8.1+ (curl, json, session, hash, pcre, fileinfo, mbstring), Apache with `mod_rewrite` and `.htaccess` (or Nginx with the example
configuration), HTTPS. Home Assistant reachable from the web server, with a long-lived access token.

### Security
The Home Assistant token and the password hash are kept in a private folder outside the website and never reach the browser; Argon2id
password hashes, CSRF protection, rate-limited sign-in, a Content-Security-Policy. No external security review yet — see
[docs/security.md](docs/security.md).

### Known limitations
- Tested against a simulated Home Assistant and synthetic installations (up to 18 areas / 330 entities); real installations vary —
  please report what the generator gets wrong.
- Media cards keep their size: they do not expand automatically when playback starts.
- Very large lighting installations make a long Lights page on phones (one light a row).
- The daily weather card keeps its height when Home Assistant provides no forecast.
- An energy flow with only one or two sources leaves empty space around the house.
- There is no single compact / standard / expanded setting across all widgets (each widget has its own variants).
- Custom widget packages (code) are not sandboxed — install only packages you trust.
- One administrator account; no multi-user permissions. There is no official logo yet.

### Upgrade notes
First public release. Installations made from development versions keep their data: replace the application folder, keep the private
folder and `server/local.php` ([docs/updating.md](docs/updating.md)).
