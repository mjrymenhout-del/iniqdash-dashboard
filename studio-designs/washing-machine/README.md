# Washing Machine — a Widget Studio design for Haier hOn (and other washers)

A washing-machine card that shows **what the machine is doing**: the drum turns at its own speed for every phase of the programme,
with its own effects. It is built from ordinary Widget Studio elements only (the image library, the animation gallery, texts, a badge,
icons, a status light and tiles). Every element and every rule stays editable in Widget Studio.

| Phase (what the integration reports contains…) | Drum | Effects | Phase pill |
|---|---|---|---|
| `wash`, `heat`, `weigh`, `soak` | turns slowly (60 %) | soap bubbles behind the machine | Washing · blue |
| `rins` | faster (120 %) | a water swirl in front of the door | Rinsing |
| `spin`, `drain` | full speed (300 %) | water thrown out on both sides; the spin indicator races | Spinning · orange |
| `dry`, `tumbl`, `cool` | becomes a **tumble dryer** (90 %) | light steam | Drying |
| `steam`, `refresh`, `crease` | slow (45 %) | steam rising | Steam |
| `ready`, `end`, `finish`, `idle`… | still | — | Ready · green, time left becomes "Done" |
| status contains `pause` | stops where it is | effects stop | Paused |
| status contains `error`, `fault` | — | — | Error · red |

The programme icon follows the programme: cottons, wool / hand wash, quick, eco, baby / allergy, sport, synthetics / mix / delicates,
drum clean. Matching is by words the value **contains**, in any case. So `washing`, `Main wash` and `prewash` all count as washing.

Some hOn installations report the phase as Haier's **raw code** (a number) instead of a word. Those codes are recognised too: 1, 2, 12–16,
25–27 washing · 4–6, 17, 18 rinsing · 3, 11 spinning · 7, 20 drying · 9, 24 steam · 0, 10 ready. A number matches only exactly
(IniqDash with this rule: a phase `13` is washing, never spinning).

## Requirements

IniqDash with **Widget Studio engine 3** or later. Engine 3 adds the "is one of" and "contains any of" tests and up to 8 rules per
element.

## Connect your hOn washing machine

1. Install the hOn integration in Home Assistant. Your washer then appears with sensors such as *Program phase*, *Machine status*,
   *Program*, *Remaining time*, *Temperature*, *Spin speed* and a *Door lock* binary sensor. The names depend on your machine and its
   language.
2. Widget Studio → **Manage widgets…** → **Install package…** → `iniqdash.washing-machine-<version>.iniqdash-design.zip`. The widget
   **Washing Machine** appears in the **Studio Design** collection.
3. Place it on a dashboard and, in its settings, choose the entity for each source:

| Source | hOn entity (example) | Needed? |
|---|---|---|
| Programme phase | `sensor.<washer>_program_phase` | **yes** — it drives the animations |
| Machine status | `sensor.<washer>_machine_status` | optional (pause / error) |
| Programme | `sensor.<washer>_program` | optional (name and icon) |
| Time remaining | `sensor.<washer>_remaining_time` | optional — left out when not chosen |
| Temperature | `sensor.<washer>_temperature` | optional |
| Spin speed | `sensor.<washer>_spin_speed` | optional — the speed reading and its indicator are left out when not chosen |
| Door lock | `binary_sensor.<washer>_door_lock` | optional |

If your integration uses other words for its phases, open the widget in Widget Studio, select **Drum** (or **PhasePill**, **Bubbles**
and so on) and edit its rules under **When…**. The **Title** can be set per copy.

In the hosted demo, a simulated hOn washer (`sensor.hon_washer_*`) runs a 12-minute cycle around the clock: weighing, washing,
rinsing, spinning, steam, ready.

Build the package with `node studio-designs/washing-machine/build.mjs` (writes `design.json`), then
`packaging/design-zip.sh studio-designs/washing-machine <output folder>`.

Licence: MPL-2.0. The laundry photo and the animations are IniqDash's own bundled assets, referenced by path.
