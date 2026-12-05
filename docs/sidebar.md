# The sidebar

The sidebar can be the classic page menu, or a persistent control area beside your dashboard: navigation, widgets, Widget Studio designs
and several swipeable panels, each with its own look. Every option is in **Sidebar settings**; nothing needs code.

Open it with **Edit → Sidebar** (toolbar), from **Dashboard settings → Navigation → Sidebar settings…**, or with the gear on the sidebar
itself while editing. The settings are previewed live on your dashboard; **Apply** keeps them (one step you can undo), **Cancel** leaves
everything as it was.

## Keep the traditional navigation

An existing dashboard keeps its Navigation Dock exactly as before: nothing changes until you choose another mode. To go back at any time,
choose **Traditional navigation** under *General*. Your panels and widgets are kept (they come back when you choose a widget mode again).

## Modes (General)

| Mode | What you get |
| --- | --- |
| Traditional navigation | The dock, as before. |
| Navigation and widgets | The page menu plus one area of widgets (a clock, the weather, quick controls…). |
| Widgets only | Widgets, no menu in the sidebar — the dock stays where you put it (top, bottom) or you navigate otherwise. |
| Multi-panel sidebar | Several panels of widgets; swipe, arrows or dots switch between them. |
| Disabled | No sidebar. A dock on the left or right is hidden too; a top or bottom dock stays. |

Also under *General*: left or right, the width (and the smallest / largest width you may drag it to), the collapsed width, full height /
inset / floating presentation, and the top, bottom and outside margins.

## Add widgets

While editing, every sidebar area shows **Edit panel** (or **Edit header** / **Edit footer**). It opens the area on the canvas at the
sidebar's real width. Then use **Add** as on a page: the same gallery (standard widgets, Widget Studio designs, the Studio Design
collection, your collections, installed design packages), the same configuration dialogs and the same Home Assistant entities.
Clicking a widget in the sidebar while editing the page also opens its area with that widget selected.

**Back to …** returns to the page. The bar above the canvas switches between the header, every panel and the footer; **Panels…** shows
them all as cards with a preview.

## Move, resize, columns

- **Drag** a widget to change its place (the sidebar reads in order, like a phone layout — widgets never overlap).
- **Resize** with the editor's grips. A one-column widget sits beside another; a widget can take the full width.
- **Headings, dividers and spacing**: the *Text / Label* widget has the styles Heading, Divider (a line, with an optional label) and
  Spacing (empty room) — on pages too.
- **Columns** (*Layout*): 1 to 4. Small widgets (a sensor, a button) fit side by side in a two-column sidebar.
- **Duplicate, copy, paste, delete** work as on a page. To send a widget to another panel, select it and use **Sidebar › Move** or
  **Copy** in the inspector.
- If a widget (or a Studio design) needs more room than the sidebar gives, the inspector says so — widen the sidebar or give the widget
  the full width. A Studio design always keeps its proportions; it is never stretched or cropped.
- While editing the page, drag the sidebar's **inner edge** to change its width.

## Header and footer

The header and footer stay in place while the panels change — a clock, the date, the security status, quick controls. Choose where the
page menu goes (*Layout › Navigation*): above the panels, below them, inside a panel, or outside the sidebar (the dock).

## Panels (multi-panel mode)

*Sidebar settings › Panels* shows every panel as a card with a live preview, its name, its number of widgets and badges:

- **New panel**, rename in place, **duplicate** (with all its widgets), **delete** (a panel with widgets asks first; Undo brings it back);
- **reorder** with the arrows or by dragging a card;
- the **star** makes it the default panel; the **eye** hides a panel without deleting it;
- the **pencil** opens it for editing;
- select a card to give that panel its own **icon** (shown when the sidebar is collapsed), **appearance**, padding, widget spacing,
  alignment and title.

Each panel keeps its own widgets and layout.

## Appearance

*Sidebar settings › Appearance* starts with presets — **Classic, Minimal, Glass, Gradient, Floating, Transparent**. A preset only fills in
the settings below; change any of them afterwards.

- **Background**: theme, solid colour, linear or radial gradient, image, transparent, glass.
- **Gradients**: as many colour stops as you like (colour, position, opacity), the angle, and the centre of a radial gradient. It is the
  same stop editor as in Widget Studio.
- **Glass and transparency**: background opacity, backdrop blur, saturation, light from above and a light glass edge. A browser without
  backdrop blur shows the tint nearly opaque instead, so text stays readable.
- **Images**: pick a packaged picture or **Upload image** (your IniqDash assets). Choose cover, contain or stretch, the position, opacity,
  blur and a colour or gradient overlay for readability.
- **Border and corners**: thickness, colour, opacity, style, one radius or each corner on its own.
- **Shadow and glow**: any number of outer and inner shadows (offset, blur, spread, colour, strength) and a soft glow.
- **Typography**: font, size, weight, text / secondary / icon colours. They apply to the sidebar's own text; switch on
  *Also use these text colours inside widgets* to hand them to the widgets too. Studio designs keep their own colours otherwise.
- **Theme**: *Theme* follows the dashboard theme. Every value you set overrides only that property. Changing the sidebar never changes the
  rest of the dashboard.

Panels can **use the sidebar's look**, **change some properties**, or have **their own background and style**. Each panel's background
moves with it during a transition.

The menu's own style is under *Navigation*: icons and text / icons / text only (this wins over a theme whose dock shows icons only),
vertical list or horizontal row, alignment, icon size, label size and weight, button height, spacing and corners, button background and
border, active and hover colours, the active indicator (background, outline, bar, dot), and the menu's own background, padding and
corners. Each page can have its own **menu label** (empty: the page's name).

## Swipe and transitions (multi-panel)

Swipe left or right on a touch screen, drag with the mouse, use a trackpad's sideways swipe, the arrows, the dots, or the keyboard
(← → Home End on the focused sidebar). The panel follows your finger; lift it before the swipe distance and it returns.

*Transitions*: **No animation, Horizontal slide, Vertical slide, Crossfade, Slide and fade, Zoom, 3D flip, 3D cube**; the duration; the
easing (ease, ease-in, ease-out, ease-in-out, linear, smooth); swipe sensitivity and distance; looping; mouse and trackpad. The **live
preview** at the top runs your own panels with these settings, through the same engine as the sidebar — swipe it or use its buttons.

When your system asks for **reduced motion**, every transition becomes a short crossfade.

**Glass on slower devices** (*Transitions*): backdrop blur is redrawn on every frame of a panel change. On a device that cannot keep it
smooth — measured on that device during two glass transitions (under 40 frames per second), or when the system asks for reduced
transparency — the blur pauses while the panels change: the glass shows its own tint for that moment and is glass again at rest. The
device remembers it. Choose *Always keep the full glass effect* to never pause it.

Swipes never start on a control that is dragged itself (sliders, a thermostat's dial, colour wheels, inputs) or while you edit, and
moving up or down always scrolls.

## Panel switcher (Navigation)

Dots, arrows, dots and arrows, the panel's title, or swipe only. Each can be placed and coloured (arrow size, background, opacity; dot
size, spacing, colours; title size and colour), with an optional *2 / 5* counter. With *swipe only* the arrows still exist for the
keyboard and screen readers — they appear when focused.

*Default panel* and *When the dashboard opens* choose between the default panel and the one used last on this device. The sidebar's
panel and the dashboard's page are independent: changing one never changes the other.

## Automatic rotation

Off by default. Switch it on under *Automatic rotation* for a wall tablet. Choose the interval, the direction and the resume delay. It
pauses while the mouse is over the sidebar, after a touch, while a control is being used (a thermostat, a light slider), while you edit,
and while the browser tab is hidden.

## Screen sizes (Responsive)

- **Desktop**: always visible, collapsible (a button collapses it to icons — one per panel), floating (it opens over the page), hidden.
- **Tablet**: always visible, compact (icons), collapsible, hidden; its own width.
- **Phone**: a slide-out drawer or a full-screen panel opened by a button, or hidden. The phone keeps its own top or bottom navigation;
  the drawer's panels swipe like on a tablet.

## Smart Discovery

Widgets in the sidebar are ordinary dashboard widgets: Smart Discovery finds their entities, renames them when Home Assistant renames an
entity, and reports removed devices. New devices are never added to the sidebar on their own; a sidebar panel can be chosen as the
destination when you review a new device.
