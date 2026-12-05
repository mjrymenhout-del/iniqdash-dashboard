/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqDiscovery — SMART DISCOVERY'S BROWSER ENGINE (pure functions: no requests, no DOM). It turns what the server found
   (api/discovery.php: the changes since the reviewed inventory, and every entity in the generator's discovery format) into DEVICES,
   recommends WIDGETS for them, suggests WHERE they go in a given dashboard, and builds the updated dashboard the user approved.

   It is the dashboard generator's classification, not a second one: an entity's role (control / reading / security / technical…) and
   its room-popup tab come from IniqGenerateDemo (roleOf / classify / tabOf); room popups are made by IniqDesign.roomPopup; generated
   widgets pass the generator's conform() (the same text limits and the same validator as a saved dashboard).

     refs(model)                       → Map(entity id → [{ where, holder, holderName, item, type, path, label }])   every binding
     devices(rows, opts)               → [device]   entities grouped by their Home Assistant device, classified (kind, category…)
     kindOf(device)                    → { kind, label, icon, category, tab }
     recommend(device, ctx)            → [{ id, type, label, why, config, popupConfig, extra? }]   first = recommended
     destinations(device, model, ctx)  → { pages, page, newPage, popup, tab, createTab }
     build(model, plan, R)             → { ok, model, summary, notes, errors }   the updated dashboard (validated), never saved here
     rebind(model, map)                → { model, count }   structured binding update: whole values only, never inside a text
     roleFor(type, entity)             → the binding a widget type has for that entity (appliance mappings, vehicle roles…)
   ========================================================================== */
(function (global) {
  'use strict';

  const GD = () => global.IniqGenerateDemo;
  const ID = /^[a-z_]+\.[a-z0-9_]+$/;
  /** keys whose value is the user's TEXT (a label that happens to look like an entity id is never rebound) */
  const TEXT_KEYS = new Set(['name', 'label', 'title', 'subtitle', 'message', 'primary', 'secondary', 'location', 'text', 'emptyText', 'description', 'tooltip', 'unit', 'icon', 'image']);
  const SKIP_ITEM_KEYS = new Set(['id', 'type', 'parent', 'tab', 'layout', 'frame']);
  const fold = (t) => String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const clean = (v, n) => { const t = String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
  const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'x';
  const clone = (v) => JSON.parse(JSON.stringify(v));

  /* ======================================================================== REFERENCES — every place a dashboard binds an entity */
  function walkStrings(v, path, fn) {
    if (typeof v === 'string') { fn(v, path); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walkStrings(x, [...path, i], fn)); return; }
    if (v && typeof v === 'object') Object.keys(v).forEach((k) => walkStrings(v[k], [...path, k], fn));
  }
  const isBinding = (v, path) => ID.test(v) && !TEXT_KEYS.has(String(path[path.length - 1]));
  /** the SIDEBAR's areas (app.sidebar — components/sidebar) as item holders: header, every panel, footer. A sidebar widget is an ordinary
      item, so its bindings are found, renamed and reported exactly like a page's (never invisible to Smart Discovery). */
  function sideHolders(m) {
    const sb = m && m.app && m.app.sidebar;
    if (!sb || typeof sb !== 'object') return [];
    const out = [];
    if (sb.header && Array.isArray(sb.header.items)) out.push({ id: 'sidebar:header', name: 'Sidebar · Header', items: sb.header.items });
    (Array.isArray(sb.panels) ? sb.panels : []).forEach((p) => { if (p && Array.isArray(p.items)) out.push({ id: `sidebar:${p.id}`, name: `Sidebar · ${p.name || p.id}`, items: p.items }); });
    if (sb.footer && Array.isArray(sb.footer.items)) out.push({ id: 'sidebar:footer', name: 'Sidebar · Footer', items: sb.footer.items });
    return out;
  }
  /** where each entity is used: pages, popups and the sidebar (widgets, their actions, visibility rules, Studio source groups), notification rules */
  function refs(model) {
    const out = new Map();
    const put = (e, r) => { if (!out.has(e)) out.set(e, []); out.get(e).push(r); };
    const holders = [...(model.pages || []).map((p) => ['page', p]), ...(model.popups || []).map((p) => ['popup', p]), ...sideHolders(model).map((p) => ['sidebar', p])];
    holders.forEach(([where, h]) => (h.items || []).forEach((it) => {
      Object.keys(it).forEach((k) => {
        if (SKIP_ITEM_KEYS.has(k)) return;
        walkStrings(it[k], [k], (v, path) => { if (isBinding(v, path)) put(v, { where, holder: h.id, holderName: h.name || (h.config && h.config.title) || h.id, item: it.id, type: it.type, path, studio: it.type === 'studio' }); });
      });
    }));
    ((model.notifications && model.notifications.rules) || []).forEach((r, i) => {
      const m = r && typeof r.event === 'string' && /^ha\.([a-z_]+\.[a-z0-9_]+)\.[a-z0-9_]+$/.exec(r.event);
      if (m) put(m[1], { where: 'notification', holder: 'notifications', holderName: 'Notifications', item: r.id || `rule-${i}`, type: 'rule', path: ['notifications', 'rules', i, 'event'] });
    });
    return out;
  }

  /** REBIND: every binding of an old entity id becomes the new one (whole values in binding places only — the same places refs()
      finds; a text that merely contains the id is never changed). Returns a new model and how many bindings changed. */
  function rebind(model, map) {
    const m = clone(model);
    let count = 0;
    const swap = (o) => {
      const rec = (v, path) => {
        if (Array.isArray(v)) { v.forEach((x, i) => { if (typeof x === 'string') { if (map[x] && isBinding(x, [...path, i])) { v[i] = map[x]; count++; } } else rec(x, [...path, i]); }); return; }
        if (v && typeof v === 'object') Object.keys(v).forEach((k) => { const x = v[k]; if (typeof x === 'string') { if (map[x] && isBinding(x, [...path, k])) { v[k] = map[x]; count++; } } else rec(x, [...path, k]); });
      };
      rec(o, []);
    };
    [...(m.pages || []), ...(m.popups || []), ...sideHolders(m)].forEach((h) => (h.items || []).forEach((it) => Object.keys(it).forEach((k) => { if (!SKIP_ITEM_KEYS.has(k) && it[k] && typeof it[k] === 'object') swap(it[k]); else if (!SKIP_ITEM_KEYS.has(k) && typeof it[k] === 'string' && map[it[k]] && isBinding(it[k], [k])) { it[k] = map[it[k]]; count++; } })));
    ((m.notifications && m.notifications.rules) || []).forEach((r) => {
      const x = r && typeof r.event === 'string' && /^ha\.([a-z_]+\.[a-z0-9_]+)\.([a-z0-9_]+)$/.exec(r.event);
      if (x && map[x[1]]) { r.event = `ha.${map[x[1]]}.${x[2]}`; count++; }
    });
    return { model: m, count };
  }

  /* ======================================================================== DEVICES */
  const NO_DEVICE_DOMAINS = ['scene', 'script', 'person', 'calendar', 'todo', 'weather', 'zone', 'sun'];
  /** the entities grouped by Home Assistant DEVICE (an entity without one is a "device" of its own), each with its generator role */
  function devices(rows, opts = {}) {
    const C = GD().classify(rows || [], { advanced: true });
    const devs = new Map();
    C.kept.forEach((e) => {
      const key = e.device && !NO_DEVICE_DOMAINS.includes(e.domain) ? `d:${e.device}` : `e:${e.id}`;
      if (!devs.has(key)) devs.set(key, { key, device: e.device && !NO_DEVICE_DOMAINS.includes(e.domain) ? e.device : null, entities: [] });
      devs.get(key).entities.push(e);
    });
    const areaName = new Map(((opts.areas && Object.entries(opts.areas)) || []).map(([id, n]) => [id, n]));
    const out = [];
    devs.forEach((d) => {
      const ents = d.entities;
      const useful = ents.filter((e) => ['control', 'reading', 'security', 'meter'].includes(e.role));
      const votes = {};
      ents.forEach((e) => { if (e.areaId) votes[e.areaId] = (votes[e.areaId] || 0) + (useful.includes(e) ? 2 : 1); });
      const areaId = (opts.deviceAreas && d.device && opts.deviceAreas[d.device]) || Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] || null;
      const name = clean((ents[0] && ents[0].deviceName) || (useful[0] || ents[0]).name, 80);
      const dev = { key: d.key, device: d.device, name, areaId, area: areaId ? areaName.get(areaId) || (ents.find((e) => e.areaId === areaId) || {}).area || null : null,
        entities: ents, useful, technical: ents.length - useful.length };
      dev.kind = kindOf(dev);
      out.push(dev);
    });
    return out;
  }

  /* ---- KINDS: decided by CAPABILITIES (domains, device classes, units, state classes); a name only breaks a tie between appliances
     that expose the same kind of readings (a washing machine vs a dishwasher) and never makes a device something it cannot be */
  const K = (kind, label, icon, category, tab) => ({ kind, label, icon, category, tab });
  const KINDS = {
    vehicle: K('vehicle', 'Electric vehicle', 'mdi:car-electric', 'vehicle', 'devices'),
    robot: K('robot', 'Robot', 'mdi:robot-vacuum', 'appliances', 'devices'),
    thermostat: K('thermostat', 'Thermostat', 'mdi:thermostat', 'climate', 'heating'),
    aircon: K('aircon', 'Air conditioner', 'mdi:air-conditioner', 'climate', 'heating'),
    humidifier: K('humidifier', 'Humidifier', 'mdi:air-humidifier', 'climate', 'heating'),
    fan: K('fan', 'Fan', 'mdi:fan', 'climate', 'heating'),
    garage: K('garage', 'Garage door', 'mdi:garage', 'security', 'devices'),
    cover: K('cover', 'Blind / cover', 'mdi:blinds', 'devices', 'devices'),
    lock: K('lock', 'Smart lock', 'mdi:lock', 'security', 'security'),
    alarm: K('alarm', 'Alarm system', 'mdi:shield-home', 'security', 'security'),
    camera: K('camera', 'Camera', 'mdi:cctv', 'security', 'security'),
    tv: K('tv', 'Television', 'mdi:television', 'media', 'media'),
    speaker: K('speaker', 'Media player', 'mdi:speaker', 'media', 'media'),
    light: K('light', 'Light', 'mdi:lightbulb', 'lights', 'lights'),
    washer: K('washer', 'Washing machine', 'mdi:washing-machine', 'appliances', 'devices'),
    dishwasher: K('dishwasher', 'Dishwasher', 'mdi:dishwasher', 'appliances', 'devices'),
    dryer: K('dryer', 'Tumble dryer', 'mdi:tumble-dryer', 'appliances', 'devices'),
    appliance: K('appliance', 'Appliance', 'mdi:cog-outline', 'appliances', 'devices'),
    fridge: K('fridge', 'Refrigerator', 'mdi:fridge-outline', 'appliances', 'sensors'),
    solar: K('solar', 'Solar inverter', 'mdi:solar-power-variant', 'energy', null),
    homebattery: K('homebattery', 'Home battery', 'mdi:home-battery', 'energy', null),
    evcharger: K('evcharger', 'EV charger', 'mdi:ev-station', 'energy', 'devices'),
    plug: K('plug', 'Smart plug', 'mdi:power-socket-eu', 'devices', 'devices'),
    switch: K('switch', 'Switch', 'mdi:toggle-switch-outline', 'devices', 'devices'),
    climate_sensor: K('climate_sensor', 'Temperature sensor', 'mdi:thermometer', 'climate', 'sensors'),
    air: K('air', 'Air quality sensor', 'mdi:air-filter', 'climate', 'sensors'),
    contact: K('contact', 'Door / window sensor', 'mdi:door', 'security', 'security'),
    motion: K('motion', 'Motion sensor', 'mdi:motion-sensor', 'security', 'security'),
    safety: K('safety', 'Safety sensor', 'mdi:smoke-detector', 'security', 'security'),
    meter: K('meter', 'Meter', 'mdi:meter-electric-outline', 'energy', null),
    calendar: K('calendar', 'Calendar', 'mdi:calendar', 'family', null),
    todo: K('todo', 'To-do list', 'mdi:format-list-checks', 'family', null),
    person: K('person', 'Person', 'mdi:account', 'family', null),
    weather: K('weather', 'Weather', 'mdi:weather-partly-cloudy', 'home', null),
    scene: K('scene', 'Scene', 'mdi:palette-outline', 'home', null),
    sensor: K('sensor', 'Sensor', 'mdi:gauge', 'sensors', 'sensors'),
    other: K('other', 'Device', 'mdi:devices', 'devices', 'devices'),
  };
  const isPct = (e) => e.unit === '%';
  const isDuration = (e) => e.domain === 'sensor' && (e.dc === 'duration' || ['min', 'h', 's'].includes(e.unit) || (e.dc === 'timestamp' && /end|finish|done|fin|klaar/i.test(e.id)));
  const isStateText = (e) => e.domain === 'sensor' && (e.dc === 'enum' || (!e.unit && !e.dc && Number.isNaN(Number(e.state))));
  function kindOf(dev) {
    const es = dev.entities, txt = fold(`${dev.name} ${es.map((e) => e.id).join(' ')}`);
    const has = (d, dc) => es.find((e) => e.domain === d && (dc === undefined || (Array.isArray(dc) ? dc.includes(e.dc) : e.dc === dc)));
    const only = (doms) => es.every((e) => doms.includes(e.domain));
    if (has('vacuum') || has('lawn_mower')) return KINDS.robot;
    const batt = has('sensor', 'battery'), dist = has('sensor', 'distance');
    // a vehicle: a battery level AND a range / odometer, or a battery level with a charging plug on something named like a car
    if (batt && !has('light') && (dist || (has('binary_sensor', ['plug', 'battery_charging']) && /\bcar\b|vehicle|voiture|\bauto\b|\bev\b|tesla|\bvan\b/.test(txt)))) return KINDS.vehicle;
    if (has('climate')) { const c = has('climate'); const modes = (c.x && c.x.hv) || []; return modes.includes('cool') && !modes.includes('heat') && !modes.includes('heat_cool') ? KINDS.aircon : KINDS.thermostat; }
    if (has('alarm_control_panel')) return KINDS.alarm;
    if (has('lock') && !has('light')) return KINDS.lock;
    if (has('camera')) return KINDS.camera;
    if (has('media_player')) return has('media_player', 'tv') || /\btv\b|televis/.test(txt) ? KINDS.tv : KINDS.speaker;
    if (has('humidifier')) return KINDS.humidifier;
    if (has('cover')) return has('cover', ['garage', 'gate']) ? KINDS.garage : KINDS.cover;
    if (has('light')) return KINDS.light;
    if (has('fan')) return KINDS.fan;
    // appliances: a programme that runs (a time left, a progress %, a state text)
    const running = es.some(isDuration) || es.some((e) => e.domain === 'sensor' && isPct(e) && /progress|voortgang|avancement|percent/i.test(e.id)) || es.some((e) => e.domain === 'binary_sensor' && e.dc === 'running');
    if (running && (es.some(isStateText) || es.some(isDuration))) {
      if (/dish|vaatwas|lave.?vaisselle|geschirr/.test(txt)) return KINDS.dishwasher;
      if (/dryer|droog|seche|trockner/.test(txt)) return KINDS.dryer;
      if (/wash|laundry|lave.?linge|wasmachine|waschmaschine/.test(txt)) return KINDS.washer;
      return KINDS.appliance;
    }
    if (/fridge|freezer|refrig|frigo|congel|koelkast|vriezer/.test(txt) && has('sensor', 'temperature')) return KINDS.fridge;
    const power = has('sensor', 'power'), energy = has('sensor', 'energy');
    if ((power || energy) && /solar|\bpv\b|photovolt|inverter|onduleur|omvormer|zonne/.test(txt) && !batt) return KINDS.solar;
    if (batt && (power || energy) && /battery|batterie|accu|powerwall|storage/.test(txt)) return KINDS.homebattery;
    if ((has('switch') || power) && /charger|wallbox|evse|borne|laadpaal|ladestation/.test(txt)) return KINDS.evcharger;
    if (has('switch') || has('input_boolean')) return power || energy || /plug|prise|stopcontact|socket|outlet/.test(txt) || has('switch', 'outlet') ? KINDS.plug : KINDS.switch;
    if (has('calendar')) return KINDS.calendar;
    if (has('todo')) return KINDS.todo;
    if (has('person')) return KINDS.person;
    if (has('weather')) return KINDS.weather;
    if (has('scene') || has('script')) return KINDS.scene;
    if (has('binary_sensor', ['smoke', 'gas', 'carbon_monoxide', 'moisture', 'safety', 'heat'])) return KINDS.safety;
    if (has('binary_sensor', ['door', 'window', 'opening', 'garage_door'])) return KINDS.contact;
    if (has('binary_sensor', ['motion', 'occupancy', 'presence'])) return KINDS.motion;
    if (has('sensor', ['carbon_dioxide', 'pm25', 'pm10', 'volatile_organic_compounds', 'aqi', 'volatile_organic_compounds_parts'])) return KINDS.air;
    if (has('sensor', ['temperature', 'humidity']) && only(['sensor', 'binary_sensor'])) return KINDS.climate_sensor;
    if (has('sensor', ['water', 'gas']) || ((power || energy) && only(['sensor']))) return KINDS.meter;
    if (only(['sensor', 'binary_sensor'])) return KINDS.sensor;
    return KINDS.other;
  }

  /* ======================================================================== WIDGET ROLES — which binding of a widget an entity can fill
     (the same rules recommend a new widget and ENHANCE an existing one: a washing machine that gains a "time left" sensor…) */
  const ROLE_RULES = {
    appliance: [
      ['mappings.remaining', (e) => isDuration(e)],
      ['mappings.progress', (e) => e.domain === 'sensor' && isPct(e) && !['battery', 'humidity'].includes(e.dc)],
      ['mappings.program', (e) => ['sensor', 'select', 'input_select'].includes(e.domain) && /program|programme|cycle|mode/i.test(e.id) && !isDuration(e)],
      ['mappings.power', (e) => e.domain === 'sensor' && e.dc === 'power'],
      ['mappings.door', (e) => e.domain === 'binary_sensor' && ['door', 'opening'].includes(e.dc)],
    ],
    vehicle: [
      ['vehicles.0.battery', (e) => e.domain === 'sensor' && e.dc === 'battery'],
      ['vehicles.0.range', (e) => e.domain === 'sensor' && e.dc === 'distance' && e.sc !== 'total_increasing' && !/odometer|mileage|kilom/i.test(e.id)],
      ['vehicles.0.mileage', (e) => e.domain === 'sensor' && e.dc === 'distance' && (e.sc === 'total_increasing' || /odometer|mileage|kilom/i.test(e.id))],
      ['vehicles.0.charging', (e) => e.domain === 'binary_sensor' && e.dc === 'battery_charging'],
      ['vehicles.0.plug', (e) => e.domain === 'binary_sensor' && e.dc === 'plug'],
      ['vehicles.0.power', (e) => e.domain === 'sensor' && e.dc === 'power'],
      ['vehicles.0.remaining', (e) => isDuration(e)],
      ['vehicles.0.target', (e) => ['number', 'input_number', 'sensor'].includes(e.domain) && isPct(e) && /limit|target|max|charge_limit/i.test(e.id) && e.dc !== 'battery'],
      ['vehicles.0.lock', (e) => e.domain === 'lock'],
      ['vehicles.0.climate', (e) => e.domain === 'climate' || (e.domain === 'switch' && /climat|precond|hvac|aircon/i.test(e.id))],
    ],
    robot: [['mappings.battery', (e) => e.domain === 'sensor' && e.dc === 'battery']],
    solar: [
      ['map.power', (e) => e.domain === 'sensor' && e.dc === 'power'],
      ['map.today', (e) => e.domain === 'sensor' && e.dc === 'energy' && /today|daily|day|jour|dag/i.test(e.id)],
    ],
    homebattery: [
      ['map.level', (e) => e.domain === 'sensor' && e.dc === 'battery'],
      ['map.power', (e) => e.domain === 'sensor' && e.dc === 'power'],
      ['map.temp', (e) => e.domain === 'sensor' && e.dc === 'temperature'],
    ],
  };
  const getPath = (o, path) => path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o);
  const setPath = (o, path, val) => { const ks = path.split('.'); let v = o; ks.slice(0, -1).forEach((k, i) => { if (v[k] == null) v[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; v = v[k]; }); v[ks[ks.length - 1]] = val; };
  /** the binding (config path) of a widget type that this entity can fill, or null */
  function roleFor(type, e) {
    const r = (ROLE_RULES[type] || []).find(([, test]) => test(e));
    return r ? r[0] : null;
  }
  /** fill a widget's role bindings from a device's entities (each role once, the first match) */
  function fillRoles(type, config, ents) {
    const used = new Set(), filled = [];
    (ROLE_RULES[type] || []).forEach(([path, test]) => {
      if (getPath(config, path)) return;
      const e = ents.find((x) => !used.has(x.id) && test(x));
      if (e) { setPath(config, path, e.id); used.add(e.id); filled.push(path.split('.').pop()); }
    });
    return filled;
  }

  /* ======================================================================== RECOMMENDATIONS */
  const ROLE_WORDS = { remaining: 'time left', progress: 'progress', program: 'programme', power: 'power', door: 'door', battery: 'battery', range: 'range', mileage: 'odometer',
    charging: 'charging state', plug: 'plug', target: 'charge target', lock: 'lock', climate: 'climate control', today: 'today’s production', level: 'charge level', temp: 'temperature' };
  const listWords = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  const pick = (dev, test) => dev.useful.find(test) || dev.entities.find(test);
  const mainOf = (dev, domains) => dev.useful.find((e) => domains.includes(e.domain)) || dev.entities.find((e) => domains.includes(e.domain));
  const lightCaps = (e) => { const cm = (e.x && e.x.cm) || []; return { colour: cm.some((m) => ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'].includes(m)), temp: cm.includes('color_temp'), dim: cm.some((m) => m !== 'onoff') || !!(e.x && e.x.br) }; };
  const SENSOR_ICON = (e) => (global.IniqDesign && (e.domain === 'binary_sensor' ? global.IniqDesign.STATUS_ICON[e.dc] : global.IniqDesign.SENSOR_ICON[e.dc])) || (e.domain === 'binary_sensor' ? 'mdi:checkbox-blank-circle-outline' : 'mdi:gauge');

  /**
   * recommend(device, { short }) → widget options, the RECOMMENDED one first. Each: { id, type, label, why, config (a page widget),
   * popupConfig (its compact form for a room popup), extra: [{ type, config, label }] optional supplementary widgets, limits: [text] }.
   * Only real entities are bound; nothing is invented (no demo value, no control the device does not have).
   */
  function recommend(dev, ctx = {}) {
    const name = clean(ctx.name || dev.name, 60), out = [];
    const add = (o) => out.push({ extra: [], limits: [], ...o });
    const k = dev.kind.kind;
    const ent = (domains) => mainOf(dev, domains);
    const readings = dev.useful.filter((e) => e.domain === 'sensor' && e.role === 'reading');
    const listOf = (es) => ({ name, rows: es.slice(0, 12).map((e, i) => ({ id: `i${i + 1}`, entity: e.id })) });
    const generic = () => {
      const es = (dev.useful.length ? dev.useful : dev.entities).filter((e) => !['update', 'button'].includes(e.domain));
      if (es.length === 1) {
        const e = es[0];
        if (['light', 'switch', 'fan', 'climate', 'media_player', 'input_boolean'].includes(e.domain)) return { id: 'tile', type: 'devicetile', label: 'Device tile', config: { name, entity: e.id, icon: dev.kind.icon } };
        return { id: 'sensor', type: 'sensor', label: 'Sensor', config: { variant: e.domain === 'binary_sensor' ? 'status' : 'standard', name, entity: e.id, icon: SENSOR_ICON(e) } };
      }
      return es.length ? { id: 'list', type: 'entitylist', label: 'Entity list', config: listOf(es) } : null;
    };
    if (k === 'light') {
      const e = ent(['light']), c = lightCaps(e);
      const caps = [c.dim && 'brightness', c.temp && 'colour temperature', c.colour && 'colour'].filter(Boolean);
      add({ id: 'light', type: 'light', label: 'Light', why: caps.length ? `Controls on / off and ${listWords(caps)} — what this light supports.` : 'This light switches on and off (it does not dim).',
        config: { variant: 'artwork', name, entity: e.id }, popupConfig: { variant: 'compact', name, entity: e.id } });
      add({ id: 'light-compact', type: 'light', label: 'Light — compact', why: 'A slim row with the switch.', config: { variant: 'compact', name, entity: e.id } });
      add({ id: 'tile', type: 'devicetile', label: 'Device tile', why: 'A square tile with its switch.', config: { name, entity: e.id, icon: 'mdi:lightbulb' } });
    } else if (k === 'thermostat' || k === 'aircon') {
      const e = ent(['climate']);
      add({ id: 'climate', type: 'climate', label: 'Thermostat', why: `Current and target temperature${(e.x && e.x.hum) ? ', humidity' : ''} and the heating modes Home Assistant reports.`,
        config: { variant: 'dial', name, entity: e.id }, popupConfig: { variant: 'compact', name, entity: e.id } });
      add({ id: 'climate-compact', type: 'climate', label: 'Thermostat — compact', config: { variant: 'compact', name, entity: e.id } });
      add({ id: 'tile', type: 'devicetile', label: 'Device tile', config: { name, entity: e.id, icon: dev.kind.icon } });
    } else if (['washer', 'dishwasher', 'dryer', 'appliance'].includes(k)) {
      const st = pick(dev, isStateText) || pick(dev, (e) => e.domain === 'binary_sensor' && e.dc === 'running') || pick(dev, (e) => e.domain === 'switch');
      if (st) {
        const config = { variant: k === 'washer' ? 'artwork' : 'compact', name, ...(k === 'washer' ? { profile: 'washer' } : {}), entity: st.id };
        const filled = fillRoles('appliance', config, dev.entities.filter((e) => e.id !== st.id));
        add({ id: 'appliance', type: 'appliance', label: `${dev.kind.label} widget`, why: `This device provides its state${filled.length ? `, ${listWords(filled.map((r) => ROLE_WORDS[r] || r))}` : ''}.`,
          config, popupConfig: { ...clone(config), variant: 'compact' } });
        const en = pick(dev, (e) => e.domain === 'sensor' && e.dc === 'energy') || pick(dev, (e) => e.domain === 'sensor' && e.dc === 'power');
        if (en) out[out.length - 1].extra.push({ type: 'sensor', label: `Energy monitoring (${en.dc === 'energy' ? 'energy used' : 'power'})`, config: { variant: 'standard', name: clean(`${name} ${en.dc === 'energy' ? 'energy' : 'power'}`, 60), entity: en.id, icon: en.dc === 'energy' ? 'mdi:lightning-bolt' : 'mdi:flash-outline' } });
      } else out.push({ ...generic(), extra: [], limits: ['No state entity: the appliance widget needs one (Running, Finished…). Its readings are offered as a list.'] });
      const g = generic(); if (g && g.type !== (out[0] && out[0].type)) add({ ...g, label: `${g.label} (every reading)` });
    } else if (k === 'vehicle') {
      const v = { id: 'v1', name };
      const config = { variant: 'hero', name, vehicles: [v] };
      const filled = fillRoles('vehicle', config, dev.entities);
      add({ id: 'vehicle', type: 'vehicle', label: 'Vehicle', why: `Shows the car’s ${listWords(filled.map((r) => ROLE_WORDS[r] || r))}.`, config, popupConfig: { ...clone(config), variant: 'compact' },
        limits: !filled.includes('battery') ? ['No battery level found: the vehicle widget shows less.'] : [] });
      add({ id: 'vehicle-compact', type: 'vehicle', label: 'Vehicle — compact', config: { ...clone(config), variant: 'compact' } });
    } else if (k === 'robot') {
      const e = ent(['vacuum', 'lawn_mower']), config = { variant: 'standard', name, entity: e.id };
      fillRoles('robot', config, dev.entities);
      add({ id: 'robot', type: 'robot', label: 'Robot', why: 'Status, battery and its start / dock controls.', config, popupConfig: { ...clone(config), variant: 'compact' } });
    } else if (k === 'solar') {
      const config = { name };
      const filled = fillRoles('solar', config, dev.entities);
      if (config.map && config.map.power) add({ id: 'solar', type: 'solar', label: 'Solar', why: `Solar power now${filled.includes('today') ? ' and today’s production' : ''}.`, config });
      const g = generic(); if (g) add(g);
    } else if (k === 'homebattery') {
      const config = { name };
      fillRoles('homebattery', config, dev.entities);
      if (config.map && config.map.level) add({ id: 'homebattery', type: 'homebattery', label: 'Home battery', why: 'Charge level and whether it charges or discharges.', config });
      const g = generic(); if (g) add(g);
    } else if (k === 'humidifier') {
      const e = ent(['humidifier']);
      add({ id: 'humidifier', type: 'humidifier', label: 'Humidifier', config: { name, unit: e.id } });
    } else if (k === 'fan') {
      const e = ent(['fan']);
      add({ id: 'fan', type: 'fan', label: 'Fan', why: 'On / off and its speed when it has one.', config: { name, entity: e.id } });
      add({ id: 'tile', type: 'devicetile', label: 'Device tile', config: { name, entity: e.id, icon: 'mdi:fan' } });
    } else if (k === 'garage' || k === 'cover') {
      const e = ent(['cover']);
      add({ id: 'cover', type: 'cover', label: k === 'garage' ? 'Garage door' : 'Blind / cover', config: { variant: k === 'garage' ? 'garage' : 'window', name, entity: e.id }, popupConfig: { variant: 'compact', name, entity: e.id } });
      add({ id: 'cover-compact', type: 'cover', label: 'Compact', config: { variant: 'compact', name, entity: e.id } });
    } else if (k === 'lock') {
      const e = ent(['lock']);
      add({ id: 'lock', type: 'lock', label: 'Lock', why: 'Locked / unlocked, with a confirmation before unlocking.', config: { name, entity: e.id, confirmUnlock: true } });
    } else if (k === 'alarm') {
      const e = ent(['alarm_control_panel']);
      add({ id: 'alarm', type: 'alarm', label: 'Alarm panel', config: { variant: 'modern', name, entity: e.id, modes: ['arm_home', 'arm_away'], confirmDisarm: true }, popupConfig: { variant: 'compact', name, entity: e.id, modes: ['arm_home', 'arm_away'], confirmDisarm: true } });
    } else if (k === 'camera') {
      const e = ent(['camera']);
      add({ id: 'camera', type: 'camera', label: 'Camera', why: 'Its live picture, refreshed every few seconds.', config: { variant: 'picture', name, entity: e.id, fit: 'cover', refresh: 10, showName: true, expandable: true } });
    } else if (k === 'tv' || k === 'speaker') {
      const e = ent(['media_player']);
      add({ id: 'media', type: 'media', label: k === 'tv' ? 'Television' : 'Media player', why: 'What is playing, play / pause and the volume.', config: { variant: 'artwork', name, entity: e.id }, popupConfig: { variant: 'minibar', name, entity: e.id } });
      add({ id: 'media-compact', type: 'media', label: 'Compact player', config: { variant: 'compact', name, entity: e.id } });
    } else if (k === 'plug' || k === 'switch' || k === 'evcharger') {
      const e = ent(['switch', 'input_boolean']), p = pick(dev, (x) => x.domain === 'sensor' && x.dc === 'power');
      if (e) add({ id: 'tile', type: 'devicetile', label: 'Device tile', why: p ? 'Its switch; the power it uses is offered as an extra.' : 'Its switch, as a tile.', config: { name, entity: e.id, icon: dev.kind.icon },
        extra: p ? [{ type: 'sensor', label: 'Power monitoring', config: { variant: 'standard', name: clean(`${name} power`, 60), entity: p.id, icon: 'mdi:flash-outline' } }] : [] });
      const g = generic(); if (g && (!e || g.type !== 'devicetile')) add(g);
    } else if (k === 'climate_sensor') {
      const t = pick(dev, (e) => e.dc === 'temperature'), hm = pick(dev, (e) => e.dc === 'humidity');
      if (t && hm) add({ id: 'readings', type: 'readings', label: 'Temperature & humidity', why: 'Both readings of this sensor side by side.', config: { name, columns: 2, items: [{ id: 'v1', entity: t.id, label: 'Temperature', color: 'warning', decimals: 1 }, { id: 'v2', entity: hm.id, label: 'Humidity', color: 'info', decimals: 0 }] },
        popupConfig: null, popupSplit: [t, hm].map((e) => ({ type: 'sensor', config: { variant: 'standard', name: e.dc === 'temperature' ? 'Temperature' : 'Humidity', entity: e.id, icon: SENSOR_ICON(e) } })) });
      [t, hm].filter(Boolean).forEach((e) => add({ id: `sensor-${e.dc}`, type: 'sensor', label: e.dc === 'temperature' ? 'Temperature tile' : 'Humidity tile', config: { variant: 'standard', name: clean(`${name}`, 60), entity: e.id, icon: SENSOR_ICON(e) } }));
    } else if (k === 'air') {
      const e = pick(dev, (x) => x.dc === 'carbon_dioxide') || readings[0] || dev.entities[0];
      add({ id: 'sensor', type: 'sensor', label: 'Air quality', config: { variant: 'standard', name, entity: e.id, icon: SENSOR_ICON(e) } });
      if (e.dc === 'carbon_dioxide') add({ id: 'gauge', type: 'gauge', label: 'CO₂ gauge', config: { name, entity: e.id, style: 'arc', min: 400, max: 2000, unit: 'ppm' } });
      if (readings.length > 1) add({ id: 'list', type: 'entitylist', label: 'Every reading', config: listOf(readings) });
    } else if (['contact', 'motion', 'safety'].includes(k)) {
      const e = pick(dev, (x) => x.domain === 'binary_sensor' && x.role !== 'technical') || dev.entities[0];
      add({ id: 'sensor', type: 'sensor', label: 'Status tile', why: 'Open / closed, motion or alarm at a glance.', config: { variant: 'status', name, entity: e.id, icon: SENSOR_ICON(e) }, popupConfig: { variant: 'standard', name, entity: e.id, icon: SENSOR_ICON(e) } });
    } else if (k === 'meter' || k === 'sensor' || k === 'fridge') {
      const es = readings.length ? readings : dev.useful.length ? dev.useful : dev.entities;
      if (es.length === 1 || k !== 'fridge') {
        const e = es[0];
        if (e) add({ id: 'sensor', type: 'sensor', label: 'Sensor', config: { variant: 'standard', name, entity: e.id, icon: SENSOR_ICON(e) } });
        if (e && e.sc && ['total_increasing', 'measurement', 'total'].includes(e.sc)) add({ id: 'chart', type: 'chart', label: 'History chart', config: { name, entity: e.id, kind: 'area', range: '24h' } });
      }
      if (es.length > 1) add({ id: 'list', type: 'entitylist', label: 'Every reading', config: listOf(es) });
    } else if (k === 'calendar') {
      const e = ent(['calendar']);
      add({ id: 'calendar', type: 'calendar', label: 'Calendar', config: { name, view: 'list', days: 7, calendars: [{ id: 'c1', entity: e.id, label: clean(name, 24) }] } });
    } else if (k === 'todo') {
      const e = ent(['todo']);
      add({ id: 'todo', type: 'todo', label: 'To-do list', config: { name, lists: [{ id: 'l1', entity: e.id }] } });
    } else if (k === 'person') {
      const e = ent(['person']);
      add({ id: 'presence', type: 'presence', label: 'Who’s home', config: { variant: 'row', name: 'Who’s home', people: [{ id: 'p1', entity: e.id, label: clean(name, 24) }] } });
    } else if (k === 'weather') {
      const e = ent(['weather']);
      add({ id: 'weather', type: 'weather', label: 'Weather', config: { variant: 'standard', location: name, entity: e.id } });
    } else {
      const g = generic(); if (g) add(g);
    }
    return out.filter((o) => o && o.type && o.config);
  }

  /* ======================================================================== DESTINATIONS */
  const CAT_PAGE = { lights: /light|lamp|lumi[eè]r|verlicht|licht|eclair/, climate: /climat|heat|temp|chauff|verwarm|klima|comfort/, appliances: /applian|device|appareil|apparat|machine|laundry|buanderie/,
    energy: /energ|solar|power|[eé]nergie|stroom/, security: /secur|alarm|camera|s[eé]curit|beveilig|sicher/, media: /media|music|musique|tv|entertain/, vehicle: /car|vehicle|ev\b|auto|voiture|garage|charg/,
    family: /family|famil|agenda|calendar|planning/, devices: /device|appareil|apparat|my devices/, home: /^home$|accueil|thuis|overview/, sensors: /sensor|capteur|climat/ };
  const CAT_NEW = { lights: ['Lights', 'bulb'], climate: ['Climate', 'thermo'], appliances: ['Appliances', 'washer'], energy: ['Energy', 'bolt'], security: ['Security', 'shield'], media: ['Media', 'music'],
    vehicle: ['Vehicles', 'car'], family: ['Family', 'calendar'], devices: ['Devices', 'plug'], home: ['Home', 'home'], sensors: ['Sensors', 'gauge'] };
  const CAT_TYPES = { lights: ['light'], climate: ['climate', 'climategroup', 'humidifier', 'fan', 'readings'], appliances: ['appliance', 'robot'], energy: ['energy', 'solar', 'homebattery', 'chart'],
    security: ['alarm', 'camera', 'lock'], media: ['media'], vehicle: ['vehicle'], family: ['calendar', 'todo', 'countdown'], devices: ['devicetile', 'appliance', 'cover', 'robot'] };
  /** the page that best fits a category: by its name, then by the widgets it already holds */
  function pageScores(model, category) {
    const re = CAT_PAGE[category], types = CAT_TYPES[category] || [];
    return (model.pages || []).map((p) => {
      const nm = fold(`${p.name || ''} ${p.id}`);
      const byName = re && re.test(nm) ? 10 : 0;
      const byContent = (p.items || []).filter((it) => types.includes(it.type)).length;
      return { id: p.id, name: p.name || p.id, score: byName + Math.min(8, byContent) };
    }).sort((a, b) => b.score - a.score);
  }
  /** the ROOM POPUP of an area: its name, a generator id (p-room-<slug>), else the popup most of whose entities are in that area */
  function roomPopupOf(model, areaId, areaName, rowsById, refIndex) {
    if (!areaId) return null;
    const pops = model.popups || [];
    const nm = fold(areaName || '');
    let best = pops.find((p) => nm && (fold(p.name) === nm || fold(p.config && p.config.title) === nm)) || pops.find((p) => nm && p.id === `p-room-${slug(areaName)}`);
    if (best) return best;
    const votes = new Map();
    (refIndex || new Map()).forEach((list, eid) => {
      const r = rowsById && rowsById.get(eid);
      if (!r || !r.areaId) return;
      list.forEach((ref) => { if (ref.where === 'popup') { const v = votes.get(ref.holder) || {}; v[r.areaId] = (v[r.areaId] || 0) + 1; votes.set(ref.holder, v); } });
    });
    let top = null, topN = 0;
    votes.forEach((v, pid) => { const tot = Object.values(v).reduce((a, b) => a + b, 0), n = v[areaId] || 0; if (n >= 2 && n / tot >= 0.6 && n > topN) { top = pid; topN = n; } });
    return top ? pops.find((p) => p.id === top) || null : null;
  }
  const tabsOf = (popup) => (popup && (popup.items || []).find((it) => it.type === 'tabs' && !it.parent)) || null;
  /** where a device goes: { pages (ranked), page (suggested id | null), newPage { name, icon } (when no page fits), popup, tab, createTab } */
  function destinations(dev, model, ctx = {}) {
    const cat = dev.kind.category;
    const ranked = pageScores(model, cat);
    const page = ranked[0] && ranked[0].score > 0 ? ranked[0].id : null;
    const pop = roomPopupOf(model, dev.areaId, dev.area, ctx.rowsById, ctx.refIndex);
    let tab = null, createTab = false;
    const T = tabsOf(pop);
    const want = dev.kind.tab === 'devices' ? 'active' : dev.kind.tab;
    if (pop && T && want) {
      const tabs = (T.config && T.config.tabs) || [];
      tab = tabs.find((t) => t.id === want) ? want : null;
      if (!tab) { createTab = true; tab = want; }
    }
    return { pages: ranked, page, newPage: page ? null : { name: (CAT_NEW[cat] || ['Devices'])[0], icon: (CAT_NEW[cat] || ['', 'plug'])[1] }, popup: pop && dev.kind.tab ? pop.id : null, tab, createTab };
  }

  /* ======================================================================== PLACEMENT (never moves an existing widget) */
  const COLS0 = { desktop: 12, tablet: 8, mobile: 4 }, EST_W = { desktop: 1200, tablet: 748, mobile: 358 };
  const pickC = (c, k) => (c && typeof c === 'object' ? c[k] : c);
  /** a widget's size on a grid: the editor's default (its type's size, same share of the width) and never below its own minimum */
  function sizeOn(R, type, config, cols, geo, want = {}) {
    const T = R.TYPES[type], G = global.MaisonGrid, out = {};
    ['desktop', 'tablet', 'mobile'].forEach((k) => {
      const C = cols[k];
      let w = want[k] || Math.max(1, Math.round(T.size.w * C / COLS0[k]));
      if (k === 'mobile' && !want[k]) w = T.size.w >= 4 ? C : Math.max(1, Math.round(C / 2));
      w = Math.min(w, C);
      const px = w * (EST_W[k] + 16) / C - 16;
      const c = T.constraints ? T.constraints(R.fullConfig(type, config), px) : {};
      w = Math.max(w, Math.min(pickC(c.minW, k) || 1, C));
      const rows = (n) => (G && G.rowsFor ? G.rowsFor(n, k, geo) : n);
      const minH = pickC(c.minH, k) ? rows(pickC(c.minH, k)) : 1;
      out[k] = { w, h: Math.max(rows(T.size.h), minH) };
    });
    return out;
  }
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  /** the first free spot for a w×h box: in the LAST band of the grid (beside the bottom row), else a new row under everything */
  function spot(boxes, cols, w, h) {
    const live = boxes.filter((b) => b && b.y < 290);
    if (!live.length) return { x: 1, y: 1 };
    const bottom = Math.max(...live.map((b) => b.y + b.h)), lastTop = Math.max(...live.map((b) => b.y));
    for (let y = lastTop; y < bottom; y++) {
      for (let x = 1; x + w - 1 <= cols; x++) {
        const c = { x, y, w, h };
        if (!live.some((b) => overlaps(b, c))) return { x, y };
      }
    }
    return { x: 1, y: bottom };
  }

  /* ======================================================================== BUILD — the updated dashboard */
  /**
   * build(model, plan, R) — plan: {
   *   add:    [{ device (from devices()), option (from recommend()), extra: [indexes of option.extra], page: id | null, newPage: { name, icon } | null,
   *              popup: id | null, tab, createTab }]
   *   rebind: { old: new, … }                      structured binding updates (renames, replacements)
   *   enhance:[{ holder, item, path, entity }]     set ONE empty binding of an existing widget (never overwrites one that is set)
   *   rooms:  [{ area: { id, name }, devices: [device], rooms page id | null }]   a new room card + its popup (IniqDesign.roomPopup)
   *   retitle:[{ holder, item, from, to }]         a widget / popup title that showed the old name
   *   movePopup: [{ from, to, items: [item ids], copy: bool }]   room-popup widgets of a device that moved to another room
   *   remove: [{ holder, item }]                   explicit removals the user chose (destructive — listed apart in the review)
   * }
   * Every existing widget keeps its position, size, design and bindings except what the plan names. The result is validated with the
   * editor's own validator; nothing is saved here.
   */
  function build(model, plan, R) {
    // the dashboard's DESIGN COLLECTION (app.design): a widget added to a Simplicity dashboard gets the same design (and its presets) —
    // nothing else on the dashboard is restyled
    const DESIGN = model && model.app && R.DESIGNS && R.DESIGNS.includes(model.app.design) ? model.app.design : null;
    const designed = (type, config) => (DESIGN && R.withDesign ? R.withDesign(type, config, DESIGN) : config);
    const M = global.MaisonModel;
    let m = clone(model);
    const notes = [], summary = { added: 0, popups: 0, bindings: 0, rooms: 0, removed: 0, pages: 0, updated: 0 };
    const ids = new Set();
    [...(m.pages || []), ...(m.popups || []), ...sideHolders(m)].forEach((h) => (h.items || []).forEach((it) => ids.add(it.id)));
    const newId = (base) => { let id = `sd-${slug(base)}`.slice(0, 48), n = 2; while (ids.has(id)) id = `sd-${slug(base)}-${n++}`.slice(0, 56); ids.add(id); return id; };
    const grid = (m.app && m.app.grid) || null;
    const pageCols = { desktop: grid ? grid.desktop.cols : 12, tablet: grid ? grid.tablet.cols : 8, mobile: grid ? grid.mobile.cols : 4 };
    const popupGeo = grid && grid.popups === 'page' ? grid : null;
    const conform = (type, config, where) => {
      const G = global.IniqGenerate;
      if (!G || !G.conformAll) return config;
      return G.conformAll(R, [{ type, config, size: { w: 4, h: 4 } }], where, { pages: (m.pages || []).map((p) => p.id), popups: (m.popups || []).map((p) => p.id) })[0].config;
    };
    // a SIDEBAR area ("sidebar:<panel id>" | "sidebar:header" | "sidebar:footer") — only when the user chose it as a destination
    const sideOf = (id) => { if (typeof id !== 'string' || !id.startsWith('sidebar:')) return null; const sb = m.app && m.app.sidebar; if (!sb) return null; const k = id.slice(8);
      return k === 'header' || k === 'footer' ? sb[k] || null : (Array.isArray(sb.panels) ? sb.panels : []).find((p) => p && p.id === k) || null; };
    const holderOf = (id) => (m.pages || []).find((p) => p.id === id) || (m.popups || []).find((p) => p.id === id) || sideOf(id) || null;
    const refIdx = () => refs(m);
    const alreadyIn = (holderId, entityIds) => { const idx = refIdx(); return entityIds.some((e) => (idx.get(e) || []).some((r) => r.holder === holderId)); };

    // ---- removals first (explicit), then rebinds, enhancements, titles
    (plan.remove || []).forEach((r) => {
      const h = holderOf(r.holder); if (!h) return;
      const kill = new Set([r.item]);
      let grew = true;
      while (grew) { grew = false; h.items.forEach((it) => { if (it.parent && kill.has(it.parent) && !kill.has(it.id)) { kill.add(it.id); grew = true; } }); }
      const before = h.items.length;
      h.items = h.items.filter((it) => !kill.has(it.id));
      summary.removed += before - h.items.length;
    });
    // a whole ROOM the user chose to remove (its area is gone): the popup and every card that opens it — never automatic
    (plan.removePopup || []).forEach((pid) => {
      const pop = holderOf(pid); if (!pop || !(m.popups || []).includes(pop)) return;
      m.popups = m.popups.filter((p) => p !== pop); summary.removed++;
      (m.pages || []).forEach((pg) => { const n = pg.items.length; pg.items = pg.items.filter((it) => !(it.config && it.config.interactions && it.config.interactions.tap && it.config.interactions.tap.popup === pid)); summary.removed += n - pg.items.length; });
    });
    if (plan.rebind && Object.keys(plan.rebind).length) { const r = rebind(m, plan.rebind); m = r.model; summary.bindings += r.count; }
    (plan.enhance || []).forEach((x) => {
      const h = holderOf(x.holder), it = h && h.items.find((i) => i.id === x.item);
      if (!it || !ID.test(x.entity)) return;
      if (getPath(it.config, x.path)) { notes.push(`${it.config.name || it.id}: “${x.path}” is already set — left as it is.`); return; }
      setPath(it.config, x.path, x.entity); summary.bindings++; summary.updated++;
    });
    (plan.retitle || []).forEach((x) => {
      const h = holderOf(x.holder); if (!h) return;
      if (!x.item) { if (h.name === x.from) h.name = clean(x.to, 60); if (h.config && h.config.title === x.from) h.config.title = clean(x.to, 60); summary.updated++; return; }
      const it = h.items.find((i) => i.id === x.item); if (!it || !it.config) return;
      ['name', 'title', 'location'].forEach((k) => { if (it.config[k] === x.from) { it.config[k] = clean(x.to, 60); summary.updated++; } });
    });

    // ---- placing a widget on a PAGE (top-level grid) and in a POPUP (a tab of its tabs container, or its free surface)
    function onPage(page, type, config, name) {
      const sz = sizeOn(R, type, config, pageCols, grid);
      const layout = {};
      ['desktop', 'tablet'].forEach((k) => {
        const boxes = page.items.filter((it) => !it.parent && it.layout && it.layout[k] && it.type !== 'radial').map((it) => it.layout[k]);
        const p = spot(boxes, pageCols[k], sz[k].w, sz[k].h);
        layout[k] = { x: p.x, y: p.y, w: sz[k].w, h: sz[k].h };
      });
      layout.mobile = { w: sz.mobile.w, h: sz.mobile.h };
      const it = { id: newId(name), type, parent: null, config: designed(type, config), layout };
      // the phone shows a page in item order: the new widget goes after the last one, before a floating menu
      const radial = page.items.findIndex((x) => x.type === 'radial');
      if (radial >= 0) page.items.splice(radial, 0, it); else page.items.push(it);
      return it;
    }
    function onPopup(pop, tabId, createTab, type, config, name) {
      const T = tabsOf(pop);
      if (T) {
        const tabs = T.config.tabs || (T.config.tabs = []);
        if (!tabs.find((t) => t.id === tabId)) {
          if (!createTab) return null;
          const ORDER = (global.IniqDesign && global.IniqDesign.ORDER) || ['active', 'lights', 'heating', 'media', 'security', 'sensors'];
          const LABEL = { active: 'Active', lights: 'Lights', heating: 'Heating', media: 'Media', security: 'Security', sensors: 'Sensors' };
          const at = tabs.findIndex((t) => ORDER.indexOf(t.id) > ORDER.indexOf(tabId));
          tabs.splice(at < 0 ? tabs.length : at, 0, { id: tabId, label: LABEL[tabId] || tabId });
          notes.push(`${pop.name}: a “${LABEL[tabId] || tabId}” tab was added.`);
        }
        const frameW = { desktop: (T.frame && T.frame.desktop && T.frame.desktop.w) || 868, tablet: (T.frame && T.frame.tablet && T.frame.tablet.w) || 708 };
        const colsFor = (px) => (global.MaisonFree && global.MaisonFree.colsFor ? global.MaisonFree.colsFor(px) : Math.max(4, Math.round(px / 96)));
        const cols = { desktop: colsFor(frameW.desktop), tablet: colsFor(frameW.tablet), mobile: 4 };
        const wide = ['camera', 'entitylist', 'media', 'alarm', 'vehicle', 'readings', 'calendar'].includes(type);
        const want = { desktop: wide ? cols.desktop : Math.max(2, Math.floor(cols.desktop / 3)), tablet: wide ? cols.tablet : Math.max(2, Math.floor(cols.tablet / 2)), mobile: wide || !['sensor', 'lock', 'devicetile'].includes(type) ? 4 : 2 };
        const sz = sizeOn(R, type, config, cols, popupGeo, want);
        const layout = {};
        const siblings = pop.items.filter((it) => it.parent === T.id && it.tab === tabId);
        ['desktop', 'tablet'].forEach((k) => {
          const p = spot(siblings.map((it) => it.layout && it.layout[k]).filter(Boolean), cols[k], sz[k].w, sz[k].h);
          layout[k] = { x: p.x, y: p.y, w: sz[k].w, h: sz[k].h };
        });
        layout.mobile = { w: sz.mobile.w, h: sz.mobile.h };
        const it = { id: newId(name), type, parent: T.id, tab: tabId, config: designed(type, config), layout };
        pop.items.push(it);
        // the popup grows (never shrinks) when the fullest tab is now taller — up to the generator's limit; it scrolls beyond
        const D = global.IniqDesign;
        if (D && T.frame && pop.config && pop.config.size === 'custom' && pop.config.custom) {
          ['desktop', 'tablet'].forEach((k) => {
            const rowsUsed = Math.max(...pop.items.filter((x) => x.parent === T.id).map((x) => (x.layout && x.layout[k] ? x.layout[k].y + x.layout[k].h - 1 : 0)), 0);
            const content = D.px(rowsUsed, k) + 56;
            if (T.frame[k] && content > T.frame[k].h) {
              const grow = content - T.frame[k].h;
              T.frame[k].h = content;
              if (pop.config.custom[k]) pop.config.custom[k].h = Math.min(1100, pop.config.custom[k].h + grow);
            }
          });
        }
        return it;
      }
      // a popup without tabs: its free surface — under the lowest widget, full width of the content
      const fr = (pop.items || []).filter((it) => !it.parent && it.frame && it.frame.desktop).map((it) => it.frame.desktop);
      const y = fr.length ? Math.max(...fr.map((f) => f.y + f.h)) + 16 : 16;
      const w = fr.length ? Math.max(...fr.map((f) => f.x + f.w)) - Math.min(...fr.map((f) => f.x)) : 600;
      const x = fr.length ? Math.min(...fr.map((f) => f.x)) : 16;
      const h = Math.max(96, sizeOn(R, type, config, { desktop: 12, tablet: 8, mobile: 4 }, null).desktop.h * 40);
      const it = { id: newId(name), type, parent: null, config: designed(type, config), frame: { desktop: { x, y, w, h }, tablet: { x, y, w: Math.min(w, 708), h } }, layout: { mobile: { w: 4, h: Math.ceil(h / 40) } } };
      pop.items.push(it);
      return it;
    }

    // ---- new PAGES asked for (one per name)
    const madePages = new Map();
    const pageFor = (a) => {
      if (a.page) return holderOf(a.page);
      if (!a.newPage) return null;
      const key = fold(a.newPage.name);
      if (madePages.has(key)) return madePages.get(key);
      const used = new Set((m.pages || []).map((p) => p.id));
      let id = slug(a.newPage.name), n = 2; while (used.has(id)) id = `${slug(a.newPage.name)}-${n++}`;
      const icons = R.pageIcons ? R.pageIcons() : [];
      const pg = { id, name: clean(a.newPage.name, 60), ...(icons.includes(a.newPage.icon) ? { icon: a.newPage.icon } : {}), nav: true, items: [] };
      m.pages.push(pg); madePages.set(key, pg); summary.pages++;
      return pg;
    };

    // ---- ADDITIONS (each device once per destination: a device already shown there is not added again)
    (plan.add || []).forEach((a) => {
      const opt = a.option, devName = a.device.name;
      const entityIds = [...new Set(JSON.stringify(opt.config).match(/"[a-z_]+\.[a-z0-9_]+"/g) || [])].map((s) => s.slice(1, -1)).filter((x) => ID.test(x));
      const pg = pageFor(a);
      if (pg) {
        if (alreadyIn(pg.id, entityIds.slice(0, 1))) notes.push(`${devName} is already on ${pg.name} — not added twice.`);
        else {
          onPage(pg, opt.type, conform(opt.type, clone(opt.config), devName), devName); summary.added++;
          (a.extra || []).forEach((i) => { const x = opt.extra[i]; if (x && !alreadyIn(pg.id, [x.config.entity])) { onPage(pg, x.type, conform(x.type, clone(x.config), devName), `${devName} extra`); summary.added++; } });
        }
      }
      if (a.popup) {
        const pop = holderOf(a.popup);
        if (pop && (m.popups || []).includes(pop)) {
          const parts = opt.popupSplit && !opt.popupConfig ? opt.popupSplit : [{ type: opt.type, config: opt.popupConfig || opt.config }];
          parts.forEach((p) => {
            const eids = (JSON.stringify(p.config).match(/"[a-z_]+\.[a-z0-9_]+"/g) || []).map((s) => s.slice(1, -1));
            if (alreadyIn(pop.id, eids.slice(0, 1))) { notes.push(`${devName} is already in ${pop.name} — not added twice.`); return; }
            if (onPopup(pop, a.tab, a.createTab, p.type, conform(p.type, clone(p.config), `${pop.name}`), devName)) summary.popups++;
          });
        }
      }
    });

    // ---- ROOM-POPUP moves (a device moved to another room): the same widget, its design kept
    (plan.movePopup || []).forEach((mv) => {
      const from = holderOf(mv.from), to = holderOf(mv.to);
      if (!from || !to) return;
      mv.items.forEach((iid) => {
        const it = from.items.find((x) => x.id === iid); if (!it) return;
        const T = tabsOf(to), tab = T ? (it.tab && (T.config.tabs || []).some((t) => t.id === it.tab) ? it.tab : (T.config.tabs || [])[0] && T.config.tabs[0].id) : null;
        const placed = onPopup(to, tab || 'sensors', true, it.type, clone(it.config), it.config.name || it.type);
        if (placed && !mv.copy) { from.items = from.items.filter((x) => x.id !== iid); }
        if (placed) summary.updated++;
      });
    });

    // ---- NEW ROOMS: a room popup in the generator's design + a room card like the dashboard's own (else a standard room tile)
    (plan.rooms || []).forEach((rm) => {
      const D = global.IniqDesign, GDm = GD();
      if (!D || !GDm) return;
      const name = clean(rm.area.name, 60), look = GDm.lookOf(name, (m.popups || []).length);
      let pid = `p-room-${slug(name)}`, n = 2; while ((m.popups || []).some((p) => p.id === pid)) pid = `p-room-${slug(name)}-${n++}`;
      const ents = rm.devices.flatMap((d) => d.useful).map((e) => ({ id: e.id, domain: e.domain, name: clean(e.name, 60), dc: e.dc, state: e.state, tab: GDm.tabOf(e) })).filter((e) => e.tab);
      const temp = GDm.roomTemp(ents, name), hum = ents.find((e) => e.domain === 'sensor' && e.dc === 'humidity');
      const photo = look.photo ? `assets/img/photos/room-${look.photo}.jpg` : null;
      const pp = D.roomPopup({ id: pid, name, icon: look.icon, photo, subtitle: '', temp: temp && temp.id, hum: hum && hum.id, entities: ents });
      const popObj = { id: pp.id, name: pp.name, config: pp.config, items: pp.items };
      (m.popups || (m.popups = [])).push(popObj);
      pp.items.forEach((it) => ids.add(it.id));
      summary.rooms++;
      // devices the room rules leave out of a popup (an appliance's readings, a car, a plug's meter): their own compact widget, in Active
      rm.devices.forEach((dv) => {
        if (dv.useful.some((e) => ents.find((x) => x.id === e.id && x.tab))) return;
        const rec = recommend(dv)[0];
        if (!rec) return;
        const cfg = rec.popupConfig || rec.config;
        if (onPopup(popObj, 'active', true, rec.type, conform(rec.type, clone(cfg), name), dv.name)) summary.popups++;
      });
      // the card: a copy of the rooms page's own last room card (its design), its bindings mapped by role; else a standard room tile
      const page = rm.page ? holderOf(rm.page) : null;
      if (!page) { notes.push(`${name}: the room popup was made; no Rooms page was chosen for its card.`); return; }
      const cards = page.items.filter((it) => !it.parent && it.config && it.config.interactions && it.config.interactions.tap && it.config.interactions.tap.action === 'popup');
      const tpl = cards[cards.length - 1];
      let config;
      if (tpl) {
        config = clone(tpl.config);
        const oldPop = holderOf(tpl.config.interactions.tap.popup);
        const oldName = (oldPop && (oldPop.name || (oldPop.config && oldPop.config.title))) || '';
        const lights = ents.filter((e) => e.domain === 'light').map((e) => e.id);
        const swap = (v) => {
          if (Array.isArray(v)) { const arr = v.filter((x) => typeof x !== 'string' || !ID.test(x)).map(swap); return v.some((x) => typeof x === 'string' && ID.test(x) && x.startsWith('light.')) ? [...arr, ...lights] : arr; }
          if (v && typeof v === 'object') { Object.keys(v).forEach((k) => { const x = v[k];
            // the card's own picture and icon belong to the room it showed: the new room's (or a neutral house picture), never another room's
            if (typeof x === 'string' && /^(assets\/img\/|api\/asset\.php)/.test(x) && /\.(jpe?g|png|webp)$|asset\.php/.test(x)) { v[k] = photo || 'assets/img/photos/house-night.jpg'; return; }
            if (typeof x === 'string' && /^(?:mdi|bi):[a-z0-9-]+$/.test(x) && k !== 'icon' || (k === 'icon' && typeof x === 'string' && /^mdi:/.test(x))) { v[k] = look.icon; return; }
            if (typeof x === 'string' && ID.test(x)) { const r = (rm.rowsById && rm.rowsById.get(x)) || { domain: x.split('.')[0] }; const match = ents.find((e) => e.domain === r.domain && (e.dc || null) === (r.dc || null)); if (match) v[k] = match.id; else delete v[k]; } else if (typeof x === 'string' && oldName && x === oldName) v[k] = name; else v[k] = swap(x); }); }
          return v;
        };
        config = swap(config);
        config.interactions = { ...config.interactions, tap: { ...config.interactions.tap, popup: pid } };
        if (config.image !== undefined && photo) config.image = photo;
        if (config.settings && typeof config.settings === 'object') { if (config.settings.photo !== undefined && photo) config.settings.photo = photo; }
        try { config = conform(tpl.type, config, name); } catch (e) { config = null; }
      }
      const type = config ? tpl.type : 'roomtile';
      if (!config) config = conform('roomtile', { name, subtitle: 'From Home Assistant', icon: look.icon, color: look.color, image: photo || 'none', ...(temp ? { temperature: temp.id } : {}), ...(hum ? { humidity: hum.id } : {}), interactions: { tap: { action: 'popup', popup: pid } } }, name);
      const sz = tpl ? { desktop: { ...tpl.layout.desktop }, tablet: { ...(tpl.layout.tablet || tpl.layout.desktop) }, mobile: { ...(tpl.layout.mobile || { w: 2, h: 9 }) } } : null;
      const placed = onPage(page, type, config, `${name} room`);
      if (sz) ['desktop', 'tablet'].forEach((k) => {
        const boxes = page.items.filter((it) => it !== placed && !it.parent && it.layout && it.layout[k] && it.type !== 'radial').map((it) => it.layout[k]);
        const p = spot(boxes, pageCols[k], Math.min(sz[k].w, pageCols[k]), sz[k].h);
        placed.layout[k] = { x: p.x, y: p.y, w: Math.min(sz[k].w, pageCols[k]), h: sz[k].h };
      });
      if (sz) placed.layout.mobile = { w: sz.mobile.w, h: sz.mobile.h };
      summary.added++;
    });

    // never a dangling link (a menu or a button that still opens a removed room): refused, the user removes those links first
    const broken = M && M.brokenReferences ? M.brokenReferences(m) : [];
    if (broken.length) return { ok: false, errors: broken.slice(0, 4).map((b) => `Something still opens “${b.ref}” (${b.where || b.kind}) — remove that link in the editor first.`), notes, summary };
    const v = M && M.validate ? M.validate(m, R) : { ok: true, model: m };
    if (!v.ok) return { ok: false, errors: v.errors.slice(0, 8), notes, summary };
    return { ok: true, model: v.model || m, notes, summary };
  }

  /* ======================================================================== CHANGES → what the review shows */
  /** possible REPLACEMENTS: a removed device and a new device of the same kind in the same room (evidence, never the name alone) */
  function replacements(removed, added) {
    const out = [];
    removed.forEach((r) => {
      const c = added.filter((a) => a.kind.kind === r.kind.kind && a.areaId && a.areaId === r.areaId);
      if (c.length === 1) out.push({ old: r, new: c[0] });
    });
    return out;
  }
  /** a role map from an old device's entities to a new device's: only compatible roles (same domain and device class) */
  function roleMap(oldEnts, newEnts) {
    const map = {}, missing = [];
    oldEnts.forEach((o) => {
      const n = newEnts.find((x) => x.domain === o.domain && (x.dc || null) === (o.dc || null) && !Object.values(map).includes(x.id));
      if (n) map[o.id] = n.id; else missing.push(o);
    });
    return { map, missing };
  }

  global.IniqDiscovery = Object.freeze({ sideHolders, refs, rebind, devices, kindOf, KINDS, recommend, destinations, roomPopupOf, build, roleFor, fillRoles, replacements, roleMap, sizeOn, spot, tabsOf, ID });
})(typeof window !== 'undefined' ? window : globalThis);
