# Hosted public demo

An INIQDASH installation can run as a **public online demo**: anyone who opens its address gets their **own temporary copy** of the
official demo dashboard — a simulated home they can explore, control and change with the full editor, Widget Studio and Theme Studio —
with no account, no installation and no Home Assistant. Every visitor's demo is separate; it ends after a set time and is then deleted.

This is an **explicit deployment setting**. A normal INIQDASH installation never runs in this mode: it keeps its login, its account and
its Home Assistant connection exactly as before. Do **not** turn it on for the installation that runs your own home.

![The demo on a computer](hosted-demo/desktop-home.jpg)

## What a visitor gets

- **Straight into the dashboard.** The first visit opens the IniqDash demo's Home page — Home, Lights, Climate, Rooms, Meters, Security and **Showcase** (seven animated Widget Studio appliances: a washing machine, robot vacuum, ceiling fan, tumble dryer, air fryer, dishwasher and coffee machine, each running its own simulated cycle) —
  within a second or two. No registration, login, e-mail, wizard or token.
- **Everything works.** Pages, room popups, lights, thermostats, media players, the energy flow, the editor (move, resize, add, remove and
  configure widgets, new pages), Widget Studio, Theme Studio, popups and notifications. Changes are saved automatically for that visitor.
- **A simulated home.** Every device is simulated by the server. Nothing controls real equipment, and the dashboard says so.
- **Time.** A small control in the bottom-left corner shows the time left (`DEMO · 48:32`). Its menu offers **Extend by 60 minutes**,
  **Reset demo…**, *Quick tour*, *Try Smart Discovery*, **Download INIQDASH** and **INIQDASH on GitHub**. Five minutes before the end a warning offers to extend; extending
  never touches the visitor's work. A demo can last at most four hours in total (configurable).
- **Reset.** After a confirmation the visitor's demo is deleted and a fresh copy of the official demo starts.
- **Smart Discovery on a simulated home.** *Try Smart Discovery* in the demo menu (or More → Discover new devices) runs the real Smart
  Discovery against the visitor's simulated home, whose registries behave like Home Assistant's. *Simulate new devices*, *Rename an
  entity*, *Move a device*, *Remove a device* and *New capabilities* change that visitor's simulated home only; the visitor reviews and
  applies the result to the demo dashboard (with Undo). A reset restores the original home and dashboard.
- **A guided tour.** A new visitor is welcomed once ("Welcome to INIQDASH" — *Take a quick tour* / *Explore on my own*). The tour has twelve
  short steps; each darkens the page around one real control — the navigation, the room spotlight, the device rings, a room card, the
  animated Showcase widgets, *Edit dashboard*, *Add*, a widget's *Edit configuration*, *Widget Studio*, *More → Dashboards* (generate a
  dashboard from Home Assistant), *More → Discover new devices* and the demo timer — and explains it in a small card beside it (Back, Next,
  Skip tour, "Step 3 of 12"). The tour moves through the application itself (pages, edit mode, the More menu) and
  never changes the dashboard; afterwards everything is as it was. *Quick tour* in the demo menu starts it again. It is not shown again
  after a refresh, another page or an extension, and the five-minute warning always comes first. Keyboard: ← / → and Escape.
- **The end.** When a demo ends, the page says so ("Your INIQDASH demo session has ended") with **Start a new demo**, **Download
  INIQDASH** and **Visit GitHub**. The demo's data is deleted.

| | |
|---|---|
| ![The welcome](hosted-demo/tour-desktop-welcome.jpg) | ![A tour step: the animated Showcase widgets](hosted-demo/tour-desktop-05-showcase.jpg) |
| ![Five minutes left](hosted-demo/desktop-expiry-warning.jpg) | ![The demo has ended](hosted-demo/desktop-ended.jpg) |
| ![The demo menu on a phone](hosted-demo/mobile-demo-menu.jpg) | ![A tour step on a phone](hosted-demo/tour-mobile-06-edit.jpg) |

## How it works

One installation serves every visitor. The application's files are shared and read-only; each visitor gets a small folder of their own
(about 0.1 MB: their dashboards, Widget Studio designs, uploaded images and the simulated devices' states) inside the demo's private folder:

```
<private folder>/var/                       sessions, rate limits, log
<private folder>/demo/visitors/<id>/        one visitor's demo (deleted when it ends)
<private folder>/demo/stats.json            counters only (no visitor content, no addresses)
<private folder>/demo/today.json            today's one-way visitor codes and today's random salt (replaced every day)
```

- The visitor's folder is found **only** from the visitor's server-side session (a random identifier the server chooses). No address,
  parameter or header can name another visitor's folder.
- The official demo (`assets/demo/iniq.json` and its Showcase widgets, `assets/demo/iniq.widgets.json`) is only ever **read**: each visitor gets a copy.
- The end of a demo is decided **by the server** and checked on **every** request. An ended demo is refused (a page of it can no longer
  save anything) and is never revived; a new demo is a new, empty copy.
- A visitor's folder is deleted under a lock (never while one of its requests runs), first moved aside, then removed — and only inside
  the demo's own folders.
- There is **no Home Assistant connection** at all: every device request is answered by the simulated home, the server makes no outbound
  requests, and Settings → Home Assistant cannot be used.
- The demo **refuses to run** in a private folder that holds an account or a Home Assistant connection (another installation's), and it
  never searches for a private folder: it must be named in the settings.

## Security

What visitors can do is enforced by the server, not by hiding buttons:

| Visitors can | Visitors cannot |
|---|---|
| change their own dashboards, pages, widgets, themes, popups, notifications, Widget Studio designs and collections | read or change another visitor's demo (refused: "not found") |
| switch and adjust simulated devices | connect to, test or read a Home Assistant (refused); reach any other address through the server |
| upload a few small images (1 MB each, 10 per demo) | upload anything else (only PNG, JPEG and WebP, checked by content) |
| extend (up to the maximum) or reset their demo | change server settings, create accounts, run the setup wizard, see logs or statistics |

Also unchanged from every installation: CSRF tokens and same-origin checks on every change, a strict Content-Security-Policy (no inline
script, no other hosts), validation of every dashboard and Widget Studio design (no markup, no `javascript:`, no credential-like keys),
server code never served. Widget Studio designs are data drawn by IniqDash's own components; a visitor cannot install widget **packages**
(code).

**Limits** (all configurable): demos at the same time, new demos per address, disk space per demo, dashboards, widgets per dashboard,
Widget Studio designs, uploaded images and their size, requests per minute. When the demo is full, new visitors see "Our demo is
currently busy" with links to GitHub and the download. A client without cookies (a crawler, a link preview) never gets a demo, and
`robots.txt` asks crawlers to stay out.

**Demo-only limitations:** no Home Assistant connection; at most the configured number of dashboards, widgets, designs and images; uploads of
at most 1 MB; the inbox of notifications and the editor's preferences are kept in the visitor's browser (like on every installation) and
are cleared by Reset.

## Setting it up

You need: a separate website or subdomain with **PHP 8.1 or newer** and **HTTPS**, a way to upload files, and a way to run a scheduled
task every 5–10 minutes (a command, or a web address). The demo must **not** share anything with your own installation.

1. **Create the website** (for example `demo.example.com`) and choose PHP 8.1 or newer for it.
2. **Upload** the contents of the demo package (`iniqdash-demo-<version>.zip` → the `iniqdash-demo` folder's contents) into the website's
   folder, so that `gate.php` is in the website's root. Upload every file, including `.htaccess`.
3. **Create the private folder** — a new, empty folder **outside** the website, for example next to the websites' folder:
   `/…/iniqdash-demo-private`. Only the web server's user needs access (`0700`).
4. **Configure:** copy `server/local.demo-example.php` to `server/local.php` and set `private_dir` to the folder's absolute path. Leave
   the other values as they are to start with.
5. **HTTPS:** enable a certificate for the website. Plain HTTP is redirected.
6. **Open the address** in a private browser window: the demo's Home page should appear. If you see "The demo is not available right now",
   the private folder is missing, not writable, inside the website, or holds another installation's files — the PHP error log says which.
7. **Schedule the cleanup** every 5 to 10 minutes:
   - as a command: `php /…/<website>/server/demo-cleanup.php` — it prints one line of JSON (removed, active, time);
   - or, where only a web address can be scheduled: set `cron_key` in `server/local.php` to a random string of 32+ characters and call
     `https://demo.example.com/demo-cron.php?key=<that string>`. Without a key that address does not exist.

   Expired demos are refused on every request whether or not the cleanup runs; the cleanup frees their disk space. A light cleanup also
   runs now and then during normal visits.
8. **Statistics.** On the command line: `php /…/<website>/server/demo-cleanup.php stats`. Or as a private page in the browser: put
   another random string of 32+ characters into `server/local.php` (`'stats_key' => '…'` inside `public_demo`) and bookmark
   `https://demo.example.com/demo-stats.php?key=<that string>`. Without a key (or with a wrong one) that address does not exist.
   Both show: demos open right now, **different visitors** today / last 7 days / last 30 days, demos started per day (30-day chart and
   table) and in total, extensions, resets, Download and GitHub clicks, average duration, peak of simultaneous demos.

   *Different visitors* are counted per day with a one-way code of the address and browser, made with a random salt that is replaced
   every day: the counts cannot be traced back to anyone or linked across days (the same person on two days counts twice). No address,
   browser name or anything a visitor builds is stored.

## Testing a new demo

| Test | How |
|---|---|
| A demo starts | open the address in a private window: Home appears, the corner shows about 60:00 |
| Two visitors are separate | a second browser (or another private window): change something in one, the other still shows the original |
| Changes are kept | edit, save, reload the page: the change is there and the time continues |
| Extend | menu → Extend by 60 minutes: the time grows, the work stays |
| Expiry and the warning | temporarily set `initial_minutes` to 2 and `warning_minutes` to 1, start a demo, wait; set them back afterwards |
| Reset | menu → Reset demo… → Reset demo: the original demo returns |
| Cleanup | run the cleanup command after a demo has ended: it is removed (`removed: 1`) |
| Resources | `du -sh /…/iniqdash-demo-private` and the statistics above |

## Choosing the limits

Measured on a test machine (PHP's built-in server; **not** a shared host — check your host's own figures): one demo uses about 0.1 MB of
disk; creating one takes a fraction of a second; an open demo makes a few small requests a minute; one cleanup run removed 150 ended demos in
about 0.2 s. A first visit downloads about 7 MB uncompressed (the application and the demo's photographs; compressed and cached after that).

Start with the defaults (100 demos at once, 10 MB each at most, 20 new demos per address per hour) and watch the statistics and the host's
CPU and memory graphs; lower `max_sessions` if the host struggles, raise it if visitors see "busy" while the server is idle.

## Updating the demo

Upload the new demo package over the old files, **keeping `server/local.php`** (or upload to a new folder and switch the website's folder).
The private folder is not part of the package and is never touched by an update; running demos continue. To start over completely, delete
the private folder's `demo/` folder (every running demo ends).
