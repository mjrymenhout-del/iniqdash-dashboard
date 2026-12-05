/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqGenerateIniq — a dashboard IN THE INIQDASH DESIGN (app.design 'iniq': the navy surface, the corner brackets, the colour tiles),
   filled with a home's REAL entities. The same builder makes the IniqDash demo (tools/build-iniq.mjs, on the simulated home).

   Pages (each only when the home has something for it):
     · Home — who is home, the room spotlight (rooms, a brightness rail, scenes) with the coming events, the agenda, the sky weather tile,
       the daylight bar, the readings as rings, a player, the main heater as a capsule tile, my devices as rings, live activity, scenes
     · Rooms — a photo card per room; a tap opens the ROOM POPUP (Active · Lights · Heating · Media · Security · Switches · Sensors —
       only the tabs the room has something for)
     · Lights — the overview with scenes, every room's lights, the lights that are on
     · Climate — the main heater as a capsule, the other thermostats, the readings, heating & ventilation
     · Meters — the live flows around the house (solar, grid, gas, water) and consumption & costs
     · Security — the alarm, the sensors by kind, the cameras, the activity, quick actions (cameras and notifications have their own page)
   What goes where is decided from Home Assistant's metadata (domain, device class, area); names only choose a room's picture, an icon,
   and which meter is which (solar / import / export) — every choice stays editable afterwards.

   IniqGenerateIniq.build(discovered, R, opts) → { dashboard, summary }
     discovered = { entities: [{ id, domain, name, state, unit, dc, areaId }], areas: [{ id, name }] }   (api/ha_entities.php)
     opts = { areas: [area ids] (default: every area with something), exclude: [entity ids], people: [person ids], calendars: [ids],
              owner: the name on the rail's profile, ignore: a RegExp of entity ids never used }
   The result is not validated here as a whole: the caller validates it and creates it in ONE call.
   ========================================================================== */
(function (global) {
  'use strict';
  const DESIGN = 'iniq';
  const ID_OK = /^[a-z_]+\.[a-z0-9_]+$/;
  const D = () => global.IniqGenerateDemo;
  const L = (d, t, m) => ({ desktop: { x: d[0], y: d[1], w: d[2], h: d[3] }, tablet: { x: t[0], y: t[1], w: t[2], h: t[3] }, mobile: { w: m[0], h: m[1] } });
  const fold = (t) => String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const slug = (s, i) => (fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'room') + (i === undefined ? '' : `-${i}`);
  const clip = (s, n) => { const t = String(s || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
  const OFF = (e) => e.state === 'unavailable' || e.state === 'unknown';
  /** "Kitchen ceiling" in the room "Kitchen" → "Ceiling" */
  const short = (name, room) => { const n = String(name || '').trim(), r = String(room || '').trim();
    if (r && fold(n).startsWith(`${fold(r)} `) && n.length > r.length + 1) { const t = n.slice(r.length + 1).trim(); return t.charAt(0).toUpperCase() + t.slice(1); } return n; };

  /* ---- a room's LOOK from its name: its picture (the project's photos and image library), icon and colour */
  const PIC = (f) => `assets/img/${f}`;
  const LOOKS = [
    [/living|lounge|salon|s[eé]jour|woon|wohn|family|tv/i, PIC('photos/room-living.jpg'), 'bi:display', 'blue'],
    [/kitchen|cuisine|keuken|k[uü]che|cocina|cucina/i, PIC('photos/room-kitchen.jpg'), 'bi:egg-fried', 'orange'],
    [/dining|salle [aà] manger|eetkamer|esszimmer/i, PIC('photos/room-dining.jpg'), 'bi:cup-hot', 'blue'],
    [/kid|child|enfant|kinder|nursery|play/i, PIC('library/rooms/playroom.webp'), 'bi:door-closed', 'orange'],
    [/guest|amis|logeer|gast/i, PIC('library/rooms/guest-bedroom.webp'), 'bi:door-closed', 'blue'],
    [/bed|chambre|slaap|schlaf|dormitorio|letto/i, PIC('photos/room-bedroom.jpg'), 'bi:door-open', 'blue'],
    [/bath|salle de bain|salle d.eau|badkamer|\bbad\b|ba[nñ]o|bagno|shower|douche/i, PIC('photos/room-bathroom.jpg'), 'bi:droplet', 'blue'],
    [/toilet|\bwc\b/i, PIC('library/rooms/toilet.webp'), 'bi:droplet', 'blue'],
    [/office|bureau|kantoor|b[uü]ro|study|[eé]tude|werk|desk/i, PIC('photos/room-office.jpg'), 'bi:laptop', 'orange'],
    [/garden|jardin|tuin|garten|yard|lawn|outside|outdoor|buiten|ext[eé]rieur/i, PIC('photos/room-garden.jpg'), 'bi:tree', 'green'],
    [/terrace|terrasse|patio|pool|piscine|balcon|balcony|veranda/i, PIC('library/rooms/covered-patio.webp'), 'bi:sun', 'green'],
    [/cellar|cave|basement|kelder|keller|sous-sol/i, PIC('library/rooms/basement-lounge.webp'), 'bi:box-seam', 'orange'],
    [/garage|carport/i, PIC('library/rooms/garage.webp'), 'bi:car-front', 'orange'],
    [/hall|entr[eé]e|entrance|gang|couloir|corridor|landing|stair/i, PIC('library/rooms/hallway.webp'), 'bi:door-open', 'blue'],
    [/laundry|buanderie|wasruimte|waschk|utility|bijkeuken|lavander/i, PIC('library/rooms/laundry.webp'), 'bi:water', 'blue'],
    [/attic|grenier|zolder|dachboden|roof|toit/i, PIC('library/rooms/attic.webp'), 'bi:house', 'orange'],
    [/gym|fitness|sport/i, PIC('library/rooms/home-gym.webp'), 'bi:heart-pulse', 'orange'],
    [/closet|dressing/i, PIC('library/rooms/walk-in-closet.webp'), 'bi:door-closed', 'blue'],
    [/pantry|cellier|voorraad/i, PIC('library/rooms/pantry.webp'), 'bi:box-seam', 'orange'],
  ];
  const lookOf = (name) => { const m = LOOKS.find(([re]) => re.test(name)); return m ? { image: m[1], icon: m[2], color: m[3] } : { image: PIC('library/rooms/living-room.webp'), icon: 'bi:door-open', color: 'blue' }; };

  /* ---- the kinds of things (Home Assistant's domains and device classes) */
  const OPEN_DC = ['door', 'window', 'garage_door', 'opening', 'lock'];
  const MOTION_DC = ['motion', 'occupancy', 'presence'];
  const WATER_DC = ['moisture', 'smoke', 'gas', 'carbon_monoxide', 'safety', 'heat'];
  const ROOM_SENSOR_DC = ['temperature', 'humidity', 'illuminance', 'carbon_dioxide', 'co2', 'pm25', 'pm10', 'volatile_organic_compounds', 'pressure', 'power', 'energy', 'moisture', 'sound_pressure'];
  const BI = { light: 'bi:lightbulb-fill', climate: 'bi:fire', media_player: 'bi:speaker', fan: 'bi:fan', switch: 'bi:plug', input_boolean: 'bi:toggle-on', cover: 'bi:blinds', humidifier: 'bi:droplet', water_heater: 'bi:fire' };
  const STOVE = /stove|po[eê]le|pellet|kachel|ofen|fireplace|chemin[eé]e|haard|wood|bois|insert/i;

  /** the home as the builder sees it: its rooms (what each holds), its people, weather, calendars, scenes, meters and security */
  function house(discovered, opts = {}) {
    const ex = new Set(Array.isArray(opts.exclude) ? opts.exclude : []);
    const ignore = opts.ignore instanceof RegExp ? opts.ignore : null;
    const every = (discovered.entities || []).filter((e) => e && typeof e.id === 'string' && ID_OK.test(e.id) && !ex.has(e.id) && !(ignore && ignore.test(e.id)));
    const pool = D() ? D().classify(every).kept : every.map((e) => ({ ...e, role: 'control' }));
    const areaName = new Map((discovered.areas || []).map((a) => [a.id, a.name]));
    const inArea = (aid, list = pool) => list.filter((e) => e.areaId === aid);
    const want = Array.isArray(opts.areas) ? opts.areas : null;
    const rooms = [];
    (discovered.areas || []).forEach((a) => {
      if (want && !want.includes(a.id)) return;
      const list = inArea(a.id), all = inArea(a.id, every);
      const of = (dom) => list.filter((e) => e.domain === dom);
      const r = { id: a.id, name: String(a.name || a.id), lights: of('light'), climates: of('climate'), media: of('media_player'),
        fans: of('fan'), switches: list.filter((e) => ['switch', 'input_boolean'].includes(e.domain) && e.role === 'control'),
        secs: list.filter((e) => e.domain === 'binary_sensor' && e.role === 'security'), alarm: of('alarm_control_panel')[0] || null,
        cams: of('camera').filter((e) => !/map/i.test(`${e.id} ${e.name}`)),
        sensors: list.filter((e) => e.domain === 'sensor' && e.role === 'reading' && ROOM_SENSOR_DC.includes(e.dc)), all };
      r.temp = D() ? D().roomTemp(list, r.name) : list.find((e) => e.domain === 'sensor' && e.dc === 'temperature') || null;
      r.hum = list.find((e) => e.domain === 'sensor' && e.dc === 'humidity' && !OFF(e)) || null;
      r.look = lookOf(r.name);
      r.key = slug(r.name, rooms.length);
      if (r.lights.length || r.climates.length || r.media.length || r.fans.length || r.switches.length || r.secs.length || r.sensors.length || r.alarm || r.cams.length) rooms.push(r);
    });
    const anyOf = (dom) => pool.filter((e) => e.domain === dom);
    const peopleWanted = Array.isArray(opts.people) ? opts.people : null;
    const people = anyOf('person').filter((e) => !peopleWanted || peopleWanted.includes(e.id)).slice(0, 4);
    const weather = anyOf('weather').sort((a, b) => (b.id === 'weather.home') - (a.id === 'weather.home'))[0] || null;
    const sun = every.find((e) => e.id === 'sun.sun') || null;
    const calWanted = Array.isArray(opts.calendars) ? opts.calendars : null;
    const calendars = anyOf('calendar').filter((e) => !calWanted || calWanted.includes(e.id)).slice(0, 3);
    const scenes = anyOf('scene').slice(0, 6);
    return { rooms, people, weather, sun, calendars, scenes, every, pool, meters: meters(every), alarm: rooms.map((r) => r.alarm).find(Boolean) || anyOf('alarm_control_panel')[0] || null };
  }

  /** the house's METERS: which sensor is solar, grid import / export, gas and water (by device class first, then the id / name) */
  function meters(every) {
    const s = every.filter((e) => e.domain === 'sensor');
    const txt = (e) => fold(`${e.id} ${e.name}`);
    const SOLAR = /solar|\bpv\b|photovolt|inverter|onduleur|zonne|wechselrichter/, IMP = /import|consum|bezug|afname|levering|from_grid|grid_in/, EXP = /export|inject|production|teruglever|einspeis|to_grid|grid_out/;
    const TODAY = /today|daily|_day\b|jour|vandaag|heute/, TARIFF = /t[12]\b|tari(ff|f)_?[12]|_[12]$/;
    const pick = (list, ...tests) => list.filter((e) => tests.every((t) => t(e))).sort((a, b) => a.id.length - b.id.length)[0] || null;
    const power = s.filter((e) => e.dc === 'power'), energy = s.filter((e) => e.dc === 'energy');
    const m = {
      solar: pick(power, (e) => SOLAR.test(txt(e))),
      import: pick(power, (e) => IMP.test(txt(e)) && !EXP.test(txt(e))),
      export: pick(power, (e) => EXP.test(txt(e)) && !SOLAR.test(txt(e))),
      gasToday: pick(s.filter((e) => e.dc === 'gas'), (e) => TODAY.test(txt(e))),
      gasTotal: pick(s.filter((e) => e.dc === 'gas'), (e) => !TODAY.test(txt(e))),
      waterFlow: pick(s.filter((e) => e.dc === 'volume_flow_rate'), (e) => /water|eau|wasser/.test(txt(e))),
      waterTotal: pick(s.filter((e) => e.dc === 'water'), (e) => !TODAY.test(txt(e))),
      solarEnergy: pick(energy, (e) => SOLAR.test(txt(e)) && !TODAY.test(txt(e))),
    };
    const tariffs = (re) => { const t = energy.filter((e) => re.test(txt(e)) && !TODAY.test(txt(e)) && TARIFF.test(txt(e))).slice(0, 2); if (t.length === 2) return t;
      const one = pick(energy, (e) => re.test(txt(e)) && !TODAY.test(txt(e)) && !SOLAR.test(txt(e))); return one ? [one] : []; };
    m.importEnergy = tariffs(IMP); m.exportEnergy = tariffs(EXP);
    m.any = !!(m.solar || m.import || m.export || m.gasTotal || m.gasToday || m.waterFlow || m.waterTotal || m.importEnergy.length);
    return m;
  }

  /** helpers of a room's main heater (a stove's power level, mode, state and exhaust, when Home Assistant has them in the same area) */
  function heaterOf(r) {
    const c = r.climates[0];
    if (!c) return null;
    const near = r.all.filter((e) => e.id !== c.id);
    const find = (doms, re) => near.find((e) => doms.includes(e.domain) && re.test(fold(`${e.id} ${e.name}`))) || null;
    return { entity: c, stove: STOVE.test(`${c.id} ${c.name}`),
      levels: find(['select', 'input_select', 'number', 'input_number'], /power|level|puissance|niveau|stufe|vermogen/),
      mode: find(['select', 'input_select'], /mode/),
      status: find(['sensor'], /status|state|[eé]tat|zustand/),
      exhaust: near.find((e) => e.domain === 'sensor' && e.dc === 'temperature' && /exhaust|fum[eé]e|flue|smoke|rook|abgas/.test(fold(`${e.id} ${e.name}`))) || null };
  }

  /* ================================================================== the ROOM POPUP: a photo header (humidity · temperature · lights on),
     the tabs the room has something for, each a free-placed tab */
  function roomPopup(r) {
    const id = `p-room-${r.key}`, T = `${id}-tabs`, items = [];
    const at = (tab, iid, type, config, [x, y, w, h], m = [4, Math.ceil(h / 22)]) => items.push({ id: `${id}-${iid}`, type, parent: T, tab, config: { ...config, design: DESIGN },
      layout: { desktop: { x: 1, y: 1, w: 1, h: 1 }, tablet: { x: 1, y: 1, w: 1, h: 1 }, mobile: { w: m[0], h: m[1] } }, frame: { desktop: { x, y, w, h }, tablet: { x, y, w, h } } });
    const head = (tab, iid, title, sub) => at(tab, iid, 'text', { variant: 'text', primary: title, secondary: sub, align: 'left', surface: false }, [20, 13, 618, 35]);
    const q = (ids) => ids.map((e) => `'${e}'`).join(', ');
    const grid2 = (tab, key, list, y0, h, type, cfg) => list.forEach((x, i) => at(tab, `${key}-${i}`, type, cfg(x), [18 + (i % 2) * 316, y0 + Math.floor(i / 2) * (h + 10), 306, h], [4, Math.ceil(h / 22)]));
    const lights = r.lights.slice(0, 12), heat = heaterOf(r), media = r.media.slice(0, 4), secs = r.secs.slice(0, 8), sw = [...r.switches, ...r.fans].slice(0, 8), sens = r.sensors.slice(0, 9);
    const active = [...lights, ...r.climates, ...media, ...r.fans, ...r.switches].slice(0, 8).map((e) => e.id);
    const tabs = ['active'];
    // ACTIVE NOW: what is on in the room
    at('active', 'active', 'roomtile', { variant: 'active', name: r.name, tileArt: 'icon', stateWords: 'long', ...(heat ? { thermoTab: 'heating', climate: heat.entity.id } : {}),
      actions: active.map((e, i) => ({ id: `a${i + 1}`, entity: e, icon: BI[e.split('.')[0]] || 'bi:circle' })) }, [0, 0, 658, 276], [4, 20]);
    // LIGHTS: a card per light, two a row
    if (lights.length) {
      tabs.push('lights');
      head('lights', 'lights-head', 'Lights', `{{ on(${q(lights.map((e) => e.id))}) }} of ${lights.length} on`);
      lights.forEach((e, i) => at('lights', `light-${i}`, 'light', { variant: 'card', name: clip(short(e.name, r.name), 40), entity: e.id }, [18 + (i % 2) * 316, 58 + Math.floor(i / 2) * 175, 306, 165]));
    }
    // HEATING: the room's thermostat as a card
    if (heat) {
      tabs.push('heating');
      at('heating', 'heat', 'climate', { variant: 'card', entity: heat.entity.id, name: clip(short(heat.entity.name, r.name), 40), deviceBg: heat.stove ? 'stove' : 'thermostat', showCurrent: false,
        info: [...(r.temp ? [{ id: 'i1', entity: r.temp.id, value: 'state', unitStyle: 'degree', label: 'Room now', icon: 'bi:thermometer-half' }] : []),
          ...(r.hum ? [{ id: 'i2', entity: r.hum.id, value: 'state', label: 'Humidity', icon: 'bi:droplet' }] : [])] }, [18, 12, 622, 407], [4, 20]);
    }
    // MEDIA: the room's players, one at a time
    if (media.length) { tabs.push('media'); at('media', 'media', 'media', { variant: 'card', players: media.map((m) => ({ entity: m.id, name: clip(short(m.name, r.name), 40) })) }, [18, 12, 622, 302], [4, 16]); }
    // SECURITY: the room's alarm, then its sensors two a row
    if (secs.length || r.alarm) {
      tabs.push('security');
      head('security', 'security-head', 'Security', secs.length ? `{{ on(${q(secs.map((e) => e.id))}) | plural('sensor active', 'sensors active', 'All clear') }}` : 'The alarm');
      let y = 58;
      if (r.alarm) { at('security', 'alarm', 'alarm', { variant: 'card', entity: r.alarm.id, name: clip(r.alarm.name, 40) }, [18, y, 622, 150], [4, 7]); y += 160; }
      grid2('security', 'sec', secs, y, 74, 'devicetile', (x) => ({ variant: 'row', entity: x.id, name: clip(short(x.name, r.name), 40), ...(MOTION_DC.includes(x.dc) && x.dc !== 'motion' ? { onText: 'Occupied' } : {}) }));
    }
    // SWITCHES: the room's switches and fans two a row
    if (sw.length) {
      tabs.push('switches');
      head('switches', 'switches-head', 'Switches', `{{ on(${q(sw.map((e) => e.id))}) }} of ${sw.length} on`);
      grid2('switches', 'sw', sw, 58, 72, 'devicetile', (x) => ({ variant: 'row', entity: x.id, name: clip(short(x.name, r.name), 40), icon: x.domain === 'fan' ? 'bi:fan' : 'bi:plug' }));
    }
    // SENSORS: the room's readings three a row
    if (sens.length) {
      tabs.push('sensors');
      head('sensors', 'sensors-head', 'Sensors', `${sens.length} sensor${sens.length === 1 ? '' : 's'}`);
      sens.forEach((x, i) => at('sensors', `sn-${i}`, 'sensor', { variant: 'tile', entity: x.id, name: clip(short(x.name, r.name), 40) }, [[18, 229, 439][i % 3], 58 + Math.floor(i / 3) * 141, 201, 131], [2, 6]));
    }
    const kinds = tabs.slice(1).map((t) => ({ lights: 'Lights', heating: 'Climate', media: 'Media', security: 'Security', switches: 'Switches', sensors: 'Sensors' })[t]).slice(0, 3).join(' • ');
    items.unshift({ id: T, type: 'tabs', parent: null, config: { title: `${clip(r.name, 40)} tabs`, tabs: tabs.map((t) => ({ id: t, label: t[0].toUpperCase() + t.slice(1), ...(t === 'active' ? { badgeCount: active } : {}) })),
      align: 'center', style: 'bare', free: true, nav: { mode: 'both' } }, layout: L([1, 1, 9, 13], [1, 1, 8, 13], [4, 30]), frame: { desktop: { x: 0, y: 0, w: 658, h: 356 }, tablet: { x: 0, y: 0, w: 658, h: 356 } } });
    r.kinds = kinds; r.popup = id;
    const lightIds = [...r.lights.map((e) => e.id)].slice(0, 24);
    return { id, name: clip(r.name, 60), config: { title: clip(r.name, 60), subtitle: kinds, image: r.look.image, heroShow: true, hero: 'small', backButton: true, closeButton: true, size: 'custom',
      custom: { desktop: { w: 660, h: 540 }, tablet: { w: 660, h: 540 } }, grow: true, backdrop: true, outsideClose: true, escClose: true, enter: 'scale', exit: 'fade', speed: 'normal', menu: 'navigate', menuPage: 'rooms',
      heroInfo: [{ id: 'h1', ...(r.hum ? { entity: r.hum.id, value: 'state' } : {}), label: 'Humidity', icon: 'bi:droplet', slot: 'left', style: 'card' },
        { id: 'h2', ...(r.temp ? { entity: r.temp.id, value: 'state' } : {}), unitStyle: 'degree', label: r.temp ? 'Room temperature' : 'No temperature sensor', slot: 'center', style: 'emphasis' },
        { id: 'h3', count: lightIds, label: 'Lights on', icon: 'bi:lightbulb-fill', slot: 'right', style: 'card' }] }, items };
  }

  /** the READINGS as rings: the main room's temperature, then the weather (or the rooms' temperatures without a weather entity) */
  function readings(H) {
    const out = [], main = H.rooms.find((r) => r.temp);
    if (main) out.push({ id: 'r1', entity: main.temp.id, label: 'Indoor temp', color: 'danger', decimals: 1, unit: '° C' });
    if (H.weather) out.push({ id: 'r2', entity: H.weather.id, attribute: 'temperature', label: 'Outdoor temp', color: 'warning', decimals: 1, unit: '° C' },
      { id: 'r3', entity: H.weather.id, attribute: 'humidity', label: 'Humidity', color: 'info', decimals: 0, unit: '%' },
      { id: 'r4', entity: H.weather.id, attribute: 'wind_speed', label: 'Wind', color: 'purple', decimals: 0, unit: ' km/h' });
    else H.rooms.filter((r) => r.temp && r !== main).slice(0, 3).forEach((r, i) => out.push({ id: `r${i + 2}`, entity: r.temp.id, label: clip(r.name, 20), color: ['warning', 'info', 'purple'][i], decimals: 1, unit: '° C' }));
    return out.slice(0, 4);
  }

  /** scenes made from the rooms' LIGHTS (the spotlight and the Lights overview switch lights only) */
  function lightScenes(H) {
    const lit = H.rooms.filter((r) => r.lights.length), first = lit[0], second = lit[1];
    const out = [];
    if (first) out.push({ id: 'evening', name: 'Evening', desc: `${clip(first.name, 20)}${second ? ` + ${clip(second.name, 20)}` : ''} on`, icon: 'bi:sunset-fill', accent: '#ff8a2b',
      on: [...first.lights.slice(0, 3), ...(second ? second.lights.slice(0, 2) : [])].map((e) => e.id), off: [] });
    if (lit.length) out.push({ id: 'night', name: 'Good night', desc: 'All lights off', icon: 'bi:moon-stars-fill', accent: '#2fc0ff', on: [], off: lit.flatMap((r) => r.lights).slice(0, 30).map((e) => e.id) });
    return out;
  }
  /** the Scenes card: Home Assistant's own scenes (turned on), else the light scenes */
  function scenesOf(H) {
    const ACC = ['#ff8a2b', '#ff4b7d', '#8ff12e', '#2fc0ff', '#c04bff', '#ffc83d'], IC = ['bi:sunset-fill', 'bi:cup-straw', 'bi:tree-fill', 'bi:moon-stars-fill', 'bi:film', 'bi:stars'];
    if (H.scenes.length >= 2) return H.scenes.map((e, i) => ({ id: `s${i + 1}`, name: clip(e.name, 24), icon: IC[i % IC.length], accent: ACC[i % ACC.length], on: [e.id], off: [] }));
    return lightScenes(H);
  }

  /* ================================================================== HOME: four columns at Desktop (the main panel, the outside, the heater
     and my devices, live activity and scenes); bands on a tablet and a phone */
  function homePage(H, sc) {
    const items = [];
    const card = (id, type, config, col, h, grid) => items.push({ id: `home-${id}`, type, column: { id: col, h }, config: { ...config, design: DESIGN },
      layout: { desktop: { x: grid[0], y: grid[1], w: grid[2], h: grid[3] }, tablet: { x: 1, y: grid[1], w: 16, h: grid[3] }, mobile: { w: 4, h: grid[3] } } });
    if (H.people.length) card('who', 'presence', { name: "Who's home", variant: 'row', people: H.people.map((e, i) => ({ id: `p${i + 1}`, entity: e.id })) }, 'main', 120, [1, 1, 9, 12]);
    // the HERO: the coming events and the room spotlight, one shown at a time
    const lit = H.rooms.filter((r) => r.lights.length || r.temp).slice(0, 8);
    const events = H.calendars.length > 0, spot = lit.length > 0;
    if (events || spot) {
      const tabs = [...(events ? [{ id: 'events', label: 'Events' }] : []), ...(spot ? [{ id: 'room', label: 'Room' }] : [])];
      card('hero', 'tabs', { title: 'Home hero', tabs, style: 'bare', free: true, stretch: true, nav: { mode: 'swipe', showTabs: false, transition: 'fade' } }, 'main', 'fill', [1, 13, 9, 39]);
      const inHero = (id, tab, type, config) => items.push({ id: `home-${id}`, type, parent: 'home-hero', tab, config: { ...config, design: DESIGN },
        layout: { desktop: { x: 1, y: 1, w: 9, h: 39 }, tablet: { x: 1, y: 1, w: 16, h: 39 }, mobile: { w: 4, h: 30 } }, frame: { desktop: { x: 0, y: 0, w: 449, h: 394 }, tablet: { x: 0, y: 0, w: 449, h: 394 }, mobile: { x: 0, y: 0, w: 449, h: 394 } } });
      if (events) inHero('events', 'events', 'calendar', { name: 'Events', view: 'carousel', ...(spot ? { roomTab: 'room' } : {}), reminders: true, calendars: H.calendars.map((e, i) => ({ id: `k${i + 1}`, entity: e.id, label: clip(e.name, 24) })) });
      if (spot) inHero('room', 'room', 'roomtile', { variant: 'spot', name: 'Rooms', ...(events ? { eventsTab: 'events' } : {}),
        rooms: lit.slice(0, 6).map((r, i) => ({ id: `r${i + 1}`, name: clip(r.name, 30), image: r.look.image, lights: r.lights.slice(0, 8).map((e) => e.id), ...(r.temp ? { temperature: r.temp.id } : {}), ...(r.hum ? { humidity: r.hum.id } : {}) })),
        scenes: lightScenes(H).slice(0, 2).map(({ name, icon, accent, on, off }) => ({ name, icon, accent, on, off })) });
    }
    if (events) card('agenda', 'calendar', { name: 'Agenda', view: 'dates', count: 2, calendars: H.calendars.map((e, i) => ({ id: `k${i + 1}`, entity: e.id, label: clip(e.name, 24) })) }, 'main', 136, [1, 52, 9, 14]);
    // the OUTSIDE: the sky tile, the daylight bar, the readings, a player
    if (H.weather) card('weather', 'weather', { variant: 'sky', entity: H.weather.id, name: clip(`Outside · ${H.weather.name}`, 40), forecastType: 'hourly' }, 'weather', 330, [10, 1, 7, 33]);
    if (H.sun) card('sun', 'sunmoon', { variant: 'daylight', entity: H.sun.id, name: 'Daylight' }, 'weather', 94, [10, 34, 7, 9]);
    const rd = readings(H);
    if (rd.length) card('stats', 'readings', { name: 'Readings', columns: 2, look: 'rings', items: rd }, 'weather', 120, [10, 43, 7, 12]);
    const player = H.rooms.flatMap((r) => r.media)[0];
    if (player) card('player', 'media', { variant: 'mini', entity: player.id, name: clip(player.name, 40) }, 'weather', 87, [10, 55, 7, 9]);
    // THE HEATER: a capsule tile
    const heatRoom = H.rooms.filter((r) => r.climates.length).sort((a, b) => (STOVE.test(`${b.climates[0].id} ${b.climates[0].name}`) - STOVE.test(`${a.climates[0].id} ${a.climates[0].name}`)))[0];
    const heat = heatRoom ? heaterOf(heatRoom) : null;
    if (heat) card('temp', 'climate', capsule(heat, heatRoom), 'climate', 415, [17, 1, 4, 41]);
    // MY DEVICES: four rings that fill with the time on
    const devs = [], pick = (e, name, icon, iconColor, color) => { if (e && devs.length < 4 && !devs.some((d) => d.entity === e.id)) devs.push({ entity: e.id, name, icon, iconColor, color }); };
    const R = H.rooms;
    pick(R.flatMap((r) => r.lights)[0], 'Light', 'bi:lightbulb-fill', '#ffc83d', 'yellow');
    if (heat) pick(heat.entity, 'Climate', 'bi:thermometer-half', '#ff9b3d', 'orange');
    pick(R.flatMap((r) => r.fans)[0] || R.flatMap((r) => r.switches)[0], 'Fan', 'bi:fan', '#5fd0ff', 'blue');
    if (devs.length && devs[devs.length - 1].entity.startsWith('switch.')) devs[devs.length - 1] = { ...devs[devs.length - 1], name: 'Switch', icon: 'bi:plug' };
    pick(player, 'Sound', 'bi:volume-up-fill', '#ff4b7d', 'pink');
    R.flatMap((r) => r.lights).slice(1).forEach((e) => pick(e, clip(e.name, 20), 'bi:lightbulb-fill', '#ffc83d', 'yellow'));
    if (devs.length) {
      card('devices', 'floating', { title: 'My devices', variant: 'primary', mobile: 'floating', stretch: true, actionPage: 'rooms', actionIcon: 'bi:grid-fill' }, 'climate', 'fill', [17, 42, 4, 27]);
      devs.forEach((d, i) => items.push({ id: `home-dev-${i + 1}`, type: 'devicetile', parent: 'home-devices', config: { variant: 'orb', sinceStyle: 'hm', ...d, design: DESIGN },
        layout: { desktop: { x: 1, y: 1, w: 2, h: 10 }, tablet: { x: 1, y: 1, w: 4, h: 10 }, mobile: { w: 2, h: 10 } },
        frame: Object.fromEntries(['desktop', 'tablet', 'mobile'].map((k) => [k, { x: (i % 2) * 143, y: Math.floor(i / 2) * 116, w: 134, h: 106 }])) }));
    }
    // LIVE ACTIVITY: the heater, an appliance that runs, the lights that are on, an alert
    const rows = [];
    if (heat) rows.push({ kind: 'feature', entity: heat.entity.id, name: clip(heat.entity.name, 40), icon: 'bi:fire', color: '#ff8a2b', ...(heat.status ? { sub: heat.status.id } : {}), preset: true,
      ...(heat.levels ? { levels: heat.levels.id } : {}), ...(heat.exhaust ? { extra: { entity: heat.exhaust.id, label: 'Exhaust', unit: '°' } } : {}), page: 'climate', weight: 100 });
    const appliance = H.every.find((e) => ['input_boolean', 'switch', 'binary_sensor'].includes(e.domain) && /wash|lave|wasch|dish|vaissel|vaat|dryer|s[eè]che|droger/.test(fold(`${e.id} ${e.name}`)));
    if (appliance) rows.push({ kind: 'running', entity: appliance.id, name: clip(appliance.name, 40), icon: 'bi:water', color: '#2fc0ff', weight: 90 });
    const allLights = R.flatMap((r) => r.lights.map((e) => ({ entity: e.id, name: clip(short(e.name, r.name), 30), room: clip(r.name, 30) }))).slice(0, 24);
    if (allLights.length) rows.push({ kind: 'lights', page: 'lights', weight: 50, lights: allLights });
    const door = R.flatMap((r) => r.secs).find((e) => ['door', 'garage_door'].includes(e.dc));
    if (door) rows.push({ kind: 'alerts', page: 'security', weight: 30, alerts: [{ entity: door.id, state: 'on', forMin: 15, title: 'Open for more than 15 min', detail: clip(door.name, 40) }] });
    if (rows.length) card('activity', 'activity', { variant: 'panel', name: 'Live activity', rows }, 'activity', 'fill', [21, 1, 4, 46]);
    if (sc.length) card('scenes', 'action', { variant: 'scenes', name: 'Scenes', scenes: sc.map(({ id, name, desc, icon, accent, on, off }) => ({ id, name, ...(desc ? { desc } : {}), icon, accent, on, off })) }, 'activity', 215, [21, 47, 4, 21]);

    const has = new Set(items.map((it) => it.id));
    const only = (list) => list.filter((x) => has.has(x.id));
    const band = (cols) => ({ cols: cols.map((c) => ({ ...c, items: only(c.items) })).filter((c) => c.items.length) });
    const bands = (list) => list.map((b) => ({ ...b, ...band(b.cols) })).filter((b) => b.cols.length);
    const mainI = [{ id: 'home-who', h: 120 }, { id: 'home-hero', h: 300 }, { id: 'home-agenda', h: 135 }];
    const outI = [{ id: 'home-weather', h: 335 }, { id: 'home-sun', h: 94 }, { id: 'home-stats', h: 120 }, { id: 'home-player', h: 87 }];
    const heatI = [{ id: 'home-temp', h: 414 }, { id: 'home-devices', h: 287 }];
    return { id: 'home', name: 'Home', icon: 'bi:house-door-fill', nav: true, header: false, items,
      columns: { pad: [21, 0, 21, 0], list: [
        { id: 'main', share: 36.6, min: 366, pad: [14, 0, 16, 15], gap: 12, surface: 'panel', radius: [20, 0, 0, 20] },
        { id: 'weather', share: 27.9, min: 279, margin: [1, 0], pad: [20, 14, 20, 11], gap: 10 },
        { id: 'climate', share: 26.6, min: 266, margin: [24, 12], gap: 14 },
        { id: 'activity', share: 29.1, min: 291, margin: [12, 14], pad: [0, 0, 14, 0], gap: 14 }],
        tablet: { pad: [16, 16, 16, 0], gap: 16, bands: bands([
          { cols: [{ surface: 'panel', radius: [22, 22, 22, 22], pad: [14, 14, 14, 14], gap: 12, items: mainI }] },
          { gap: 16, cols: [{ pad: [20, 14, 20, 11], gap: 10, items: outI }, { gap: 14, items: heatI }] },
          { gap: 16, cols: [{ share: 1.2, items: [{ id: 'home-activity', h: 'auto' }] }, { share: 1, align: 'start', items: [{ id: 'home-scenes', h: 215 }] }] }]) },
        narrow: { below: 826, pad: [16, 16, 16, 0], gap: 16, bands: bands([
          { cols: [{ surface: 'panel', radius: [22, 22, 22, 22], pad: [14, 14, 14, 14], gap: 12, items: mainI }] },
          { cols: [{ pad: [20, 14, 20, 11], gap: 10, items: outI }] }, { cols: [{ gap: 14, items: heatI }] },
          { cols: [{ gap: 12, items: [{ id: 'home-activity', h: 'auto' }, { id: 'home-scenes', h: 215 }] }] }]) },
        mobile: { pad: [12, 12, 96, 12], gap: 12, bands: bands([
          { cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [12, 12, 12, 12], gap: 12, items: [{ id: 'home-who', h: 120 }, { id: 'home-hero', h: 260 }, { id: 'home-agenda', h: 135 }] }] },
          { cols: [{ pad: [12, 12, 12, 12], gap: 10, items: [{ id: 'home-weather', h: 336 }, { id: 'home-sun', h: 94 }, { id: 'home-stats', h: 120 }, { id: 'home-player', h: 87 }] }] },
          { cols: [{ gap: 15, items: [{ id: 'home-temp', h: 445 }, { id: 'home-devices', h: 287 }] }] },
          { cols: [{ gap: 12, items: [{ id: 'home-activity', h: 'auto' }, { id: 'home-scenes', h: 215 }] }] }]) } } };
  }
  /** the main heater as a CAPSULE tile (a stove: its power level, exhaust and mode when Home Assistant has them) */
  function capsule(heat, r) {
    return { variant: 'capsule', entity: heat.entity.id, name: clip(heat.entity.name, 40), subtitle: clip(r.name, 40), ...(r.temp ? { room: r.temp.id } : {}),
      ...(heat.status ? { statusEntity: heat.status.id } : {}), ...(heat.exhaust ? { factEntity: heat.exhaust.id, factLabel: 'Exhaust' } : {}),
      ...(heat.levels ? { levels: { entity: heat.levels.id, label: 'Power level' } } : {}), ...(heat.mode ? { modeRow: { label: 'Mode', entity: heat.mode.id } } : {}) };
  }

  /* ================================================================== ROOMS: a photo card per room in auto-filling columns; a tap opens its popup */
  function roomsPage(H) {
    const items = [{ id: 'rooms-head', type: 'text', column: { id: 'rooms', h: 40, mb: 6 }, config: { variant: 'heading', primary: 'Rooms', badge: 'live', align: 'left', surface: false, design: DESIGN,
      tools: [{ id: 't1', label: 'Change room order', icon: 'bi:sort-down', edit: true }, { id: 't2', label: 'Room settings', icon: 'bi:gear', edit: true }] }, layout: L([1, 1, 24, 4], [1, 1, 16, 4], [4, 4]) },
    ...H.rooms.map((r, i) => ({ id: `rooms-${r.key}`, type: 'roomtile', column: { id: 'rooms', card: true }, layout: L([1 + (i % 6) * 4, 5 + Math.floor(i / 6) * 30, 4, 30], [1 + (i % 4) * 4, 5 + Math.floor(i / 4) * 30, 4, 30], [4, 30]),
      config: { name: clip(r.name, 40), subtitle: r.kinds || ' ', icon: r.look.icon, color: r.look.color, image: r.look.image, design: DESIGN, ...(r.temp ? { temperature: r.temp.id } : {}), ...(r.hum ? { humidity: r.hum.id } : {}),
        ...(r.lights.length ? { lightList: r.lights.slice(0, 24).map((e) => e.id) } : {}), interactions: { tap: { action: 'popup', popup: r.popup } } } }))];
    const CARDS = items.slice(1).map((it) => ({ id: it.id, h: 'card' }));
    return { id: 'rooms', name: 'Rooms', icon: 'bi:box-fill', nav: true, header: false, items,
      columns: { pad: [21, 27, 21, 0], list: [{ id: 'rooms', share: 1, pad: [22, 24, 22, 24], gap: 14, surface: 'panel', radius: [22, 22, 22, 22], cards: { min: 214, gap: 14, rowMin: 170, rowMax: 320 } }],
        tablet: { pad: [21, 25, 21, 0], gap: 16, bands: [{ cols: [{ surface: 'panel', radius: [22, 22, 22, 22], pad: [22, 24, 22, 24], gap: 14, cards: { min: 214, gap: 14, ratio: 1.08 }, items: [{ id: 'rooms-head', h: 40, mb: 6 }, ...CARDS] }] }] },
        mobile: { pad: [12, 12, 96, 12], gap: 12, bands: [{ cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [22, 24, 22, 24], gap: 14, cards: { min: 214, gap: 14, ratio: 1.08 }, items: [{ id: 'rooms-head', h: 40, mb: 6 }, ...CARDS] }] }] } } };
  }

  /* ================================================================== LIGHTS: the overview with scenes, every room's lights (three balanced
     columns, scrolling on their own), the lights that are on */
  function lightsPage(H, sc) {
    const groups = H.rooms.filter((r) => r.lights.length);
    if (!groups.length) return null;
    const all = groups.flatMap((r) => r.lights.map((e) => ({ entity: e.id, name: clip(short(e.name, r.name), 30), room: clip(r.name, 30) }))).slice(0, 40);
    const items = [
      { id: 'lights-head', type: 'text', column: { id: 'lt-main', h: 24, mb: 20, span: true }, config: { variant: 'heading', primary: 'Lights', badge: 'live', align: 'left', surface: false, design: DESIGN }, layout: L([1, 1, 24, 3], [1, 1, 16, 3], [4, 3]) },
      { id: 'lights-overview', type: 'light', column: { id: 'lt-main', h: 216, mb: 16, span: true }, config: { variant: 'overview', name: 'Lights', image: PIC('photos/house-night.jpg'), design: DESIGN,
        lights: all.map(({ entity, room }) => ({ entity, room })),
        scenes: lightScenes(H).slice(0, 4).map(({ id, name, icon, accent, on, off }) => (off.length > 8 ? { id, name, icon, accent, on, off: [], allOff: true } : { id, name, icon, accent, on, off })) }, layout: L([1, 4, 16, 22], [1, 4, 16, 22], [4, 22]) },
      ...groups.map((r, i) => ({ id: `lights-${r.key}`, type: 'light', column: { id: 'lt-main', h: 'auto' }, config: { variant: 'group', name: clip(r.name, 40), icon: r.look.icon,
        lights: r.lights.slice(0, 16).map((e) => ({ entity: e.id, name: clip(short(e.name, r.name), 30) })), design: DESIGN },
        layout: L([1 + (i % 3) * 6, 26 + Math.floor(i / 3) * 30, 6, 30], [1 + (i % 2) * 8, 26 + Math.floor(i / 2) * 30, 8, 30], [4, 30]) })),
      { id: 'lights-active', type: 'light', column: { id: 'lt-active', h: 'fill' }, config: { variant: 'group', show: 'on', name: 'Active lights', lights: all.map(({ entity, name }) => ({ entity, name })), design: DESIGN },
        layout: L([17, 4, 8, 60], [1, 4, 16, 40], [4, 40]) }];
    const G = groups.map((r) => ({ id: `lights-${r.key}`, h: 'auto' }));
    return { id: 'lights', name: 'Lights', icon: 'bi:lightbulb-fill', nav: true, header: false, items,
      columns: { pad: [21, 12, 21, 0], list: [
        { id: 'lt-main', share: 67.33, min: 600, pad: [22, 0, 6, 24], gap: 0, surface: 'panel', radius: [22, 0, 0, 22], scroll: true, flow: { cols: 3, min: 180, gap: 14 } },
        { id: 'lt-active', share: 32.67, min: 300, pad: [66, 24, 22, 16], gap: 0, surface: 'panel', radius: [0, 22, 22, 0] }],
        tablet: { pad: [21, 25, 21, 0], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [22, 22, 0, 0], pad: [22, 24, 8, 24], gap: 16, items: [{ id: 'lights-head', h: 24, mb: 4 }, { id: 'lights-overview', h: 260 }, { id: 'lights-active', h: 406 }] }] },
          { cols: [{ surface: 'panel', radius: [0, 0, 22, 22], pad: [8, 24, 8, 24], flow: { cols: 2, min: 220, gap: 14 }, items: G }] }] },
        mobile: { pad: [12, 12, 96, 12], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [22, 24, 8, 24], gap: 16, items: [{ id: 'lights-head', h: 24, mb: 4 }, { id: 'lights-overview', h: 260 }, { id: 'lights-active', h: 406 }, ...G] }] }] } } };
  }

  /* ================================================================== CLIMATE: the main heater as a capsule, the other thermostats, the readings and
     heating & ventilation */
  function climatePage(H) {
    const heated = H.rooms.filter((r) => r.climates.length);
    if (!heated.length) return null;
    const main = heated.sort((a, b) => (STOVE.test(`${b.climates[0].id} ${b.climates[0].name}`) - STOVE.test(`${a.climates[0].id} ${a.climates[0].name}`)))[0];
    const others = H.rooms.flatMap((r) => r.climates.map((c) => ({ c, r }))).filter(({ c }) => c.id !== main.climates[0].id).slice(0, 4);
    const items = [
      { id: 'climate-head', type: 'text', column: { id: 'cl-stove', h: 24, mb: 6 }, config: { variant: 'heading', primary: 'Climate', badge: 'live', align: 'left', surface: false, design: DESIGN }, layout: L([1, 1, 24, 3], [1, 1, 16, 3], [4, 3]) },
      { id: 'climate-stove', type: 'climate', column: { id: 'cl-stove', h: 'fill' }, config: { ...capsule(heaterOf(main), main), design: DESIGN }, layout: L([1, 4, 8, 53], [1, 4, 16, 40], [4, 60]) },
      ...others.map(({ c, r }, i) => ({ id: `climate-t${i + 1}`, type: 'climate', column: { id: others.length ? 'cl-mid' : 'cl-side', h: 'fill' },
        config: { variant: 'thermo', entity: c.id, name: clip(c.name, 40), subtitle: clip(r.name, 40), design: DESIGN }, layout: L([9, 4 + i * 26, 8, 26], [1 + (i % 2) * 8, 44 + Math.floor(i / 2) * 26, 8, 26], [4, 26]) }))];
    const rd = readings(H);
    if (rd.length) items.push({ id: 'climate-stats', type: 'readings', column: { id: 'cl-side', h: 130 }, config: { name: 'Readings', columns: 2, look: 'rings', design: DESIGN, items: rd }, layout: L([17, 4, 8, 13], [1, 72, 8, 13], [4, 13]) });
    const devs = [...H.rooms.flatMap((r) => r.climates.map((e) => ({ entity: e.id, name: clip(e.name, 30), room: clip(r.name, 30) }))), ...H.rooms.flatMap((r) => r.fans.map((e) => ({ entity: e.id, name: clip(e.name, 30), room: clip(r.name, 30), icon: 'bi:fan' })))].slice(0, 8);
    items.push({ id: 'climate-list', type: 'climategroup', column: { id: 'cl-side', h: 266 }, config: { variant: 'list', name: 'Heating & ventilation', design: DESIGN, devices: devs }, layout: L([17, 18, 8, 27], [9, 72, 8, 27], [4, 27]) });
    const mid = others.map((_, i) => ({ id: `climate-t${i + 1}`, h: 198 })), side = items.filter((it) => it.column.id === 'cl-side').map((it) => ({ id: it.id, h: it.id === 'climate-list' ? 266 : it.id === 'climate-stats' ? 130 : 198 }));
    const list = [{ id: 'cl-stove', share: 36.11, min: 400, pad: [22, 8, 108, 24], gap: 14, surface: 'panel', radius: [22, 0, 0, 22] },
      ...(others.length ? [{ id: 'cl-mid', share: 31.42, min: 320, pad: [66, 8, 108, 8], gap: 16, surface: 'panel' }] : []),
      { id: 'cl-side', share: others.length ? 32.47 : 63.89, min: 320, pad: [66, 24, 22, 8], gap: 16, surface: 'panel', radius: [0, 22, 22, 0] }];
    return { id: 'climate', name: 'Climate', icon: 'bi:thermometer-half', nav: true, header: false, items,
      columns: { pad: [21, 12, 21, 0], list,
        tablet: { pad: [21, 25, 21, 0], gap: 0, bands: [
          { cols: [{ surface: 'panel', radius: [22, 22, 0, 0], pad: [22, 24, 8, 24], gap: 16, items: [{ id: 'climate-head', h: 24, mb: 4 }, { id: 'climate-stove', h: 465 }] }] },
          { cols: [...(mid.length ? [{ surface: 'panel', radius: [0, 0, 0, 22], pad: [8, 8, 22, 24], gap: 16, items: mid }] : []),
            { surface: 'panel', radius: mid.length ? [0, 0, 22, 0] : [0, 0, 22, 22], pad: [8, 24, 22, mid.length ? 8 : 24], gap: 16, items: side }] }] },
        mobile: { pad: [12, 12, 96, 12], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [22, 24, 22, 24], gap: 16, items: [{ id: 'climate-head', h: 24, mb: 4 },
          { id: 'climate-stove', h: 521 }, ...mid.map((x) => ({ ...x, h: 180 })), ...side] }] }] } } };
  }

  /* ================================================================== METERS: the live flows around the house, then consumption & costs */
  function metersPage(H) {
    const m = H.meters;
    if (!m.any) return null;
    const id = (e) => (e ? e.id : undefined), ids = (l) => (l.length ? l.map((e) => e.id) : undefined);
    const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    const items = [
      { id: 'meters-head', type: 'text', column: { id: 'mt', h: 57, mb: 10 }, config: { variant: 'heading', primary: 'Meters', secondary: 'Live flows and consumption from Home Assistant', badge: 'live', align: 'left', surface: false, design: DESIGN },
        layout: L([1, 1, 24, 6], [1, 1, 16, 6], [4, 6]) },
      { id: 'meters-flow', type: 'energy', column: { id: 'mt', h: 320, mb: 10 }, config: drop({ variant: 'meters', name: 'Meters', image: PIC('library/energy/house.webp'), design: DESIGN,
        solar: id(m.solar), import: id(m.import), export: id(m.export), gasToday: id(m.gasToday), gasTotal: id(m.gasTotal), waterFlow: id(m.waterFlow), waterTotal: id(m.waterTotal) }), layout: L([1, 7, 24, 32], [1, 7, 16, 32], [4, 40]) },
      { id: 'meters-usage', type: 'energy', column: { id: 'mt', h: 'fill' }, config: drop({ variant: 'usage', name: 'Consumption & costs', design: DESIGN, solar: id(m.solarEnergy),
        import: ids(m.importEnergy), export: ids(m.exportEnergy), gas: id(m.gasTotal), water: id(m.waterTotal), gasTotal: id(m.gasTotal), waterFlow: id(m.waterFlow), waterTotal: id(m.waterTotal) }),
        layout: L([1, 40, 24, 26], [1, 40, 16, 50], [4, 90]) }];
    return { id: 'meters', name: 'Meters', icon: 'bi:lightning-charge-fill', nav: true, header: false, items,
      columns: { pad: [21, 12, 21, 0], list: [{ id: 'mt', share: 1, pad: [22, 24, 22, 24], gap: 0, surface: 'panel', radius: [22, 22, 22, 22] }],
        tablet: { pad: [21, 25, 21, 0], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [22, 22, 22, 22], pad: [22, 24, 22, 24], gap: 10, items: [{ id: 'meters-head', h: 57 }, { id: 'meters-flow', h: 229 }, { id: 'meters-usage', h: 'auto' }] }] }] },
        mobile: { pad: [12, 12, 96, 12], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [22, 24, 22, 24], gap: 10, items: [{ id: 'meters-head', h: 57 }, { id: 'meters-flow', h: 349 }, { id: 'meters-usage', h: 'auto' }] }] }] } } };
  }

  /* ================================================================== SECURITY: the arm modes, the alarm, the sensors (ring, tiles, lists by kind), the
     cameras, the activity, quick actions; Cameras and Notifications are their own pages, reached by the tabs */
  function securityPages(H) {
    const sensors = H.rooms.flatMap((r) => r.secs.map((e) => ({ entity: e.id, name: clip(short(e.name, r.name), 30), room: clip(r.name, 30), dc: e.dc })));
    const openings = sensors.filter((x) => OPEN_DC.includes(x.dc)).slice(0, 12), motions = sensors.filter((x) => MOTION_DC.includes(x.dc)).slice(0, 12), waters = sensors.filter((x) => WATER_DC.includes(x.dc)).slice(0, 12);
    const strip = (l) => l.map(({ dc, ...x }) => (dc === 'garage_door' ? { ...x, icon: 'bi:house-door' } : x));
    const all = strip([...openings, ...motions, ...waters]);
    const cams = H.rooms.flatMap((r) => r.cams).slice(0, 6).map((e) => ({ entity: e.id, name: clip(e.name, 30) }));
    const alarm = H.alarm;
    if (!alarm && !all.length && !cams.length) return [];
    const head = (pid) => ({ id: `${pid}-head`, type: 'text', config: { variant: 'heading', primary: 'Security', secondary: '', badge: 'live', align: 'left', surface: false, design: DESIGN }, layout: L([1, 1, 24, 3], [1, 1, 16, 3], [4, 3]) });
    const watch = openings.slice(0, 4).map((x) => x.entity);
    const tabs = (pid, cur) => ({ id: `${pid}-tabs`, type: 'action', config: { variant: 'tabs', name: 'Security', current: cur, design: DESIGN, buttons: [
      { id: 'overview', label: 'Overview', page: 'security' }, ...(cams.length ? [{ id: 'cameras', label: 'Cameras', page: 'security-cameras', count: cams.length }] : []),
      ...(openings.length ? [{ id: 'alerts', label: 'Notifications', page: 'security-alerts', ...(watch.length ? { badgeCount: watch } : {}) }] : [])] }, layout: L([1, 4, 16, 5], [1, 4, 16, 5], [4, 5]) });
    const items = [head('security'), tabs('security', 'overview')];
    const put = (id, type, config, l) => items.push({ id: `security-${id}`, type, config: { ...config, design: DESIGN }, layout: l });
    if (alarm) {
      put('modes', 'alarm', { variant: 'modes', entity: alarm.id, name: 'Alarm' }, L([20, 4, 5, 5], [12, 4, 5, 5], [4, 5]));
      put('alarm', 'alarm', { variant: 'hero', entity: alarm.id, name: clip(alarm.name, 40) }, L([1, 10, 8, 17], [1, 10, 9, 17], [4, 17]));
    }
    if (all.length) {
      put('ring', 'alarm', { variant: 'ring', name: 'Sensors', sensors: all }, L([9, 10, 6, 17], [10, 10, 7, 17], [4, 17]));
      put('tiles', 'alarm', { variant: 'tiles', name: 'Sensors', kinds: ['open', 'motion', 'water'], sensors: all }, L([15, 10, 10, 17], [1, 28, 16, 17], [4, 17]));
    }
    if (cams.length) put('cams', 'camera', { variant: 'grid', name: 'Live cameras', refresh: 10, cameras: cams, page: 'security-cameras' }, L([1, 28, 16, 54], [1, 46, 16, 30], [4, 40]));
    if (motions.length || openings.length) put('activity', 'activitylog', { name: 'Activity', max: 6, areaFirst: true, words: 'presence', ...(openings.length ? { link: { label: 'Notifications', page: 'security-alerts' } } : {}),
      entries: (motions.length ? motions : openings).slice(0, 8).map((x, i) => ({ id: `e${i + 1}`, entity: x.entity, label: clip(`${x.room} · ${x.name}`, 60) })) }, L([17, 28, 8, 38], [1, 77, 9, 38], [4, 38]));
    const outside = H.rooms.filter((r) => /garden|jardin|tuin|garten|outside|outdoor|terrace|terrasse|patio|pool|piscine|yard/i.test(r.name)).flatMap((r) => r.lights).slice(0, 8).map((e) => e.id);
    const quick = [...(outside.length ? [{ id: 'ext', label: 'Exterior lights', icon: 'bi:lightbulb-fill', color: '#ffc83d', entities: outside }] : []),
      ...(cams.length ? [{ id: 'grid', label: 'Camera grid', icon: 'bi:grid-3x3-gap-fill', color: '#2fc0ff', page: 'security-cameras' }] : []),
      ...(openings.length ? [{ id: 'notes', label: 'Notifications', icon: 'bi:bell', color: '#ff8a2b', page: 'security-alerts' }] : [])];
    if (quick.length) put('quick', 'action', { variant: 'quick', name: 'Quick actions', buttons: quick }, L([17, 67, 8, 15], [10, 77, 7, 15], [4, 15]));
    put('all', 'text', { variant: 'heading', look: 'section', icon: 'bi:list-ul', primary: 'All security sensors', secondary: '', align: 'left', surface: false }, L([1, 84, 24, 2], [1, 120, 16, 2], [4, 2]));
    const groups = [];
    const group = (id, cfg, l) => { put(id, 'alarm', { variant: 'list', ...cfg }, l); groups.push(`security-${id}`); };
    if (alarm) group('g-alarm', { name: 'Alarm', icon: 'bi:shield-lock', alarm: alarm.id, ...(H.rooms.find((r) => r.alarm) ? { alarmRoom: clip(H.rooms.find((r) => r.alarm).name, 30) } : {}), sensors: [] }, L([1, 88, 6, 17], [1, 124, 8, 17], [4, 17]));
    if (waters.length) group('g-water', { name: 'Smoke, gas & water', icon: 'bi:exclamation-octagon', sensors: strip(waters) }, L([7, 88, 6, 22], [9, 124, 8, 22], [4, 22]));
    if (openings.length) group('g-doors', { name: 'Doors & windows', icon: 'bi:door-open', sensors: strip(openings) }, L([13, 88, 6, 33], [1, 146, 8, 33], [4, 33]));
    if (motions.length) group('g-motion', { name: 'Motion & presence', icon: 'bi:person-walking', sensors: strip(motions) }, L([19, 88, 6, 38], [9, 146, 8, 38], [4, 38]));
    const has = new Set(items.map((it) => it.id)), only = (l) => l.filter((x) => has.has(x.id));
    const G = groups.map((id) => ({ id, h: 'card' }));
    const row = (cols) => { const c = cols.map((x) => ({ ...x, items: only(x.items) })).filter((x) => x.items.length); return c; };
    const share = (c) => { const t = c.reduce((n, x) => n + (x.share || 1), 0); return c.map((x) => ({ ...x, share: +(((x.share || 1) / t) * 100).toFixed(2) })); };
    const B = (cols) => { const c = row(cols); return c.length ? { cols: c.length > 1 ? share(c) : c } : null; };
    const desktop = [B([{ surface: 'panel', radius: [22, 22, 0, 0], pad: [22, 24, 20, 24], items: [{ id: 'security-head', h: 24 }] }]),
      B([{ share: 85.3, surface: 'panel', pad: [0, 0, 16, 24], items: [{ id: 'security-tabs', h: 50 }] }, { share: 14.7, surface: 'panel', pad: [0, 24, 16, 0], items: [{ id: 'security-modes', h: 50 }] }]),
      B([{ share: 33.73, surface: 'panel', pad: [0, 7, 14, 24], items: [{ id: 'security-alarm', h: 170 }] }, { share: 24.47, surface: 'panel', pad: [0, 7, 14, 7], items: [{ id: 'security-ring', h: 170 }] },
        { share: 41.8, surface: 'panel', pad: [0, 24, 14, 6], items: [{ id: 'security-tiles', h: 170 }] }]),
      B([{ share: 66.27, surface: 'panel', pad: [0, 7, 40, 24], items: [{ id: 'security-cams', h: 541 }] }, { share: 33.73, surface: 'panel', pad: [0, 24, 40, 7], gap: 13, items: [{ id: 'security-activity', h: 382 }, { id: 'security-quick', h: 146 }] }]),
      B([{ surface: 'panel', pad: [0, 24, 27, 24], items: [{ id: 'security-all', h: 16 }] }]),
      G.length ? { cols: [{ surface: 'panel', radius: [0, 0, 22, 22], pad: [0, 24, 48, 24], gap: 16, cards: { min: 340, gap: 16, align: 'start' }, items: G }] } : null].filter(Boolean);
    const tablet = [B([{ surface: 'panel', radius: [22, 22, 0, 0], pad: [22, 24, 20, 24], items: [{ id: 'security-head', h: 24 }] }]),
      B([{ share: 3, surface: 'panel', pad: [0, 0, 16, 24], items: [{ id: 'security-tabs', h: 50 }] }, { share: 1, surface: 'panel', pad: [0, 24, 16, 0], items: [{ id: 'security-modes', h: 50 }] }]),
      B([{ share: 7, surface: 'panel', pad: [0, 7, 14, 24], items: [{ id: 'security-alarm', h: 170 }] }, { share: 5, surface: 'panel', pad: [0, 24, 14, 7], items: [{ id: 'security-ring', h: 170 }] }]),
      B([{ surface: 'panel', pad: [0, 24, 14, 24], gap: 14, items: [{ id: 'security-tiles', h: 140 }, { id: 'security-cams', h: 'auto' }] }]),
      B([{ share: 7, surface: 'panel', pad: [0, 7, 40, 24], items: [{ id: 'security-activity', h: 382 }] }, { share: 5, surface: 'panel', pad: [0, 24, 40, 7], items: [{ id: 'security-quick', h: 146 }] }]),
      B([{ surface: 'panel', pad: [0, 24, 27, 24], items: [{ id: 'security-all', h: 16 }] }]),
      G.length ? { cols: [{ surface: 'panel', radius: [0, 0, 22, 22], pad: [0, 24, 30, 24], gap: 16, cards: { min: 300, gap: 16, align: 'start' }, items: G }] } : null].filter(Boolean);
    const mobile = [{ cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [22, 24, 22, 24], gap: 14, items: only([{ id: 'security-head', h: 24 }, { id: 'security-tabs', h: 34 }, { id: 'security-modes', h: 50 },
      { id: 'security-alarm', h: 170 }, { id: 'security-ring', h: 170 }, { id: 'security-tiles', h: 140 }, { id: 'security-cams', h: 'auto' }, { id: 'security-activity', h: 382 }, { id: 'security-quick', h: 146 },
      { id: 'security-all', h: 16 }, ...G.map((x) => ({ id: x.id, h: 'auto' }))]) }] }];
    const out = [{ id: 'security', name: 'Security', icon: 'bi:shield-fill-check', nav: true, header: false, ...(watch.length ? { badgeCount: watch } : {}), items,
      columns: { desktop: { pad: [21, 12, 21, 0], gap: 0, bands: desktop }, tablet: { pad: [21, 25, 21, 0], gap: 0, bands: tablet }, mobile: { pad: [12, 12, 96, 12], gap: 0, bands: mobile } } }];
    const sub = (pid, name, body) => ({ id: pid, name, icon: 'bi:shield-fill-check', nav: false, header: false, items: [head(pid), tabs(pid, pid === 'security-cameras' ? 'cameras' : 'alerts'), body],
      columns: { desktop: { pad: [21, 12, 21, 0], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [22, 22, 22, 22], pad: [22, 24, 22, 24], gap: 20, items: [{ id: `${pid}-head`, h: 24 }, { id: `${pid}-tabs`, h: 30, mt: -4 }, { id: body.id, h: 'auto' }] }] }] },
        tablet: { pad: [21, 25, 21, 0], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [22, 22, 22, 22], pad: [22, 24, 22, 24], gap: 20, items: [{ id: `${pid}-head`, h: 24 }, { id: `${pid}-tabs`, h: 30 }, { id: body.id, h: 'auto' }] }] }] },
        mobile: { pad: [12, 12, 96, 12], gap: 0, bands: [{ cols: [{ surface: 'panel', radius: [18, 18, 18, 18], pad: [22, 24, 22, 24], gap: 16, items: [{ id: `${pid}-head`, h: 24 }, { id: `${pid}-tabs`, h: 34 }, { id: body.id, h: 'auto' }] }] }] } } });
    if (cams.length) out.push(sub('security-cameras', 'Cameras', { id: 'security-cameras-grid', type: 'camera', config: { variant: 'grid', name: 'Cameras', refresh: 10, cameras: cams, design: DESIGN }, layout: L([1, 10, 16, 30], [1, 10, 16, 30], [4, 40]) }));
    if (openings.length) out.push(sub('security-alerts', 'Notifications', { id: 'security-alerts-log', type: 'activitylog', config: { name: 'Notifications', max: 10, areaFirst: true, design: DESIGN,
      entries: openings.map((x, i) => ({ id: `e${i + 1}`, entity: x.entity, label: clip(`${x.room} · ${x.name}`, 60) })) }, layout: L([1, 10, 24, 30], [1, 10, 16, 30], [4, 40]) }));
    return out;
  }

  /* ================================================================== the DASHBOARD */
  function build(discovered, R, opts = {}) {
    const H = house(discovered || {}, opts);
    if (!H.rooms.length) { const e = new Error('No room has lights, climate, media, switches or sensors — choose at least one room.'); e.problems = []; throw e; }
    const popups = H.rooms.map(roomPopup);        // first: it gives each room its kinds and its popup
    const sc = scenesOf(H);
    const security = securityPages(H);
    const pages = [homePage(H, sc), lightsPage(H, sc), climatePage(H), roomsPage(H), metersPage(H), ...security].filter(Boolean);
    const navIds = new Set(pages.map((p) => p.id));
    // links to pages that were not made (a home without a Security page): out
    pages.forEach((p) => p.items.forEach((it) => { const c = it.config || {};
      if (Array.isArray(c.rows)) c.rows = c.rows.filter((x) => !x.page || navIds.has(x.page));
      if (c.actionPage && !navIds.has(c.actionPage)) delete c.actionPage; }));
    // every widget conformed to its schema (long names, special characters); what cannot be made valid stops here
    const G = global.IniqGenerate;
    if (R && G && G.conformAll && global.MaisonModel) {
      const ctx = { pages: pages.map((p) => p.id), popups: popups.map((p) => p.id) };
      pages.forEach((p) => { p.items = G.conformAll(R, p.items, p.name, ctx); });
      popups.forEach((p) => { p.items = G.conformAll(R, p.items, p.name, ctx); });
    }
    const owner = typeof opts.owner === 'string' && opts.owner.trim() ? opts.owner.trim() : H.people[0] ? H.people[0].name : 'Home';
    const initials = owner.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'H';
    const dashboard = { version: 3,
      app: { id: 'iniqdash', startPage: 'home', design: DESIGN, scale: { width: 1278, height: 745, from: 1200, steps: [{ below: 1200, zoom: 1.2 }, { below: 768, zoom: 1.15 }] },
        grid: { desktop: { cols: 24, row: 10, gap: 0, pad: 0 }, tablet: { cols: 16, row: 10, gap: 16, pad: 20 }, mobile: { cols: 4, row: 10, gap: 12, pad: 14 }, nested: 'page', popups: 'page' },
        navigation: { desktop: 'left', tablet: 'left', mobile: 'bottom' },
        // the RAIL: the profile, the page icons, a group of shortcuts at the bottom
        sidebar: { mode: 'navwidgets', width: 76, minWidth: 76, maxWidth: 76, padding: 0, gap: 0, sectionGap: 0, cols: 1, row: 9, responsive: { desktop: 'visible', tablet: 'visible', mobile: 'hidden' },
          nav: { place: 'header', order: 'after', layout: 'icons', indicator: 'bar', iconSize: 19, gap: 16, itemHeight: 40, align: 'center' },
          header: { items: [{ id: 'rail-profile', type: 'person', parent: null, config: { variant: 'profile', name: clip(owner, 20), initials: initials.slice(0, 2), design: DESIGN },
            layout: { desktop: { x: 1, y: 1, w: 1, h: 17 }, tablet: { x: 1, y: 1, w: 1, h: 17 }, mobile: { x: 1, y: 1, w: 1, h: 17 } } }] },
          footer: { items: [{ id: 'rail-shortcuts', type: 'action', parent: null, config: { variant: 'rail', name: 'Shortcuts', design: DESIGN, buttons: [
            { id: 's1', label: 'Scenes', icon: 'dots', page: 'home' }, ...(navIds.has('security') ? [{ id: 's2', label: 'Security', icon: 'bi:shield-lock-fill', page: 'security' }] : []),
            { id: 's3', label: 'Rooms', icon: 'bi:hexagon-fill', page: 'rooms' }] },
            layout: { desktop: { x: 1, y: 1, w: 1, h: 16 }, tablet: { x: 1, y: 1, w: 1, h: 16 }, mobile: { x: 1, y: 1, w: 1, h: 16 } } }] } } },
      pages, popups, notifications: { templates: [], rules: [] } };
    const count = (l) => l.reduce((n, p) => n + p.items.length, 0);
    const summary = { pages: pages.filter((p) => p.nav).map((p) => ({ id: p.id, name: p.name, widgets: p.items.length })),
      rooms: H.rooms.map((r) => ({ name: r.name, counts: { lights: r.lights.length, heating: r.climates.length, media: r.media.length, security: r.secs.length, switches: r.switches.length + r.fans.length, sensors: r.sensors.length } })),
      popups: popups.length, widgets: count(pages) + count(popups) };
    return { dashboard, summary };
  }

  global.IniqGenerateIniq = Object.freeze({ build, house, meters, lookOf });
})(typeof window !== 'undefined' ? window : globalThis);
