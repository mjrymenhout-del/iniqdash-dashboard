/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE SIMPLICITY SHOWCASE (assets/demo/simplicity-showcase.json): an ordinary dashboard of STANDARD widgets, every one with the Simplicity
// design collection (config.design = 'simplicity', app.design = 'simplicity'), on the simulated home (app.simulated: real entity bindings,
// live values, working controls — no Home Assistant needed). It is separate from the official demo (assets/demo/iniqdash-demo.json).
// Pages: Home · Lights · Climate · Energy · Security · All widgets (every registered standard widget, for the coverage check).
// The sidebar (app.sidebar, "navigation and widgets"): the brand, the page menu, a clock, the weather and the home status.
//   node tools/build-simplicity-showcase.mjs [theme-id]     (default: simplicity-night; e.g. simplicity-day for the light theme)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'assets', 'demo', 'simplicity-showcase.json');
const DESIGN = 'simplicity';

/* the Simplicity collection's PRESETS (components/editor/registry.js DESIGN_PRESETS — the generator and the gallery apply the same) */
const PRESETS = { climate: { controls: [{ type: 'dial', design: 'arc', label: 'Temperature' }] } };
const preset = (type, config) => ({ ...structuredClone(PRESETS[type] || {}), ...config });
/* the item helper: desktop [x, y, w, h] on 24 columns (rows of 10 px + 18 px gaps), tablet [x, y, w, h] on 16, phone [w, h] on 4 */
function page(id, name, icon, subtitle, title) { return { id, name, icon, ...(title ? { title } : {}), subtitle, nav: true, items: [] }; }
function adder(pg) {
  return (id, type, config, d, t, m) => {
    const layout = { desktop: { x: d[0], y: d[1], w: d[2], h: d[3] }, tablet: { x: t[0], y: t[1], w: t[2], h: t[3] }, mobile: { w: m[0], h: m[1] } };
    const layoutOnly = ['container', 'tabs', 'floating'].includes(type);
    pg.items.push({ id, type, parent: null, config: layoutOnly ? config : preset(type, { ...config, design: DESIGN }), layout });
  };
}

/* ================================================================== HOME */
const home = page('home', 'Home', 'home', 'Your smart home at a glance', 'Home Overview');
{
  const add = adder(home);
  // the HERO: the living room as an animated Overview (the Room tile's Overview variant) — the drifting photo, the temperature large,
  // and its devices as live bubbles whose animations run while they are on; a tap on the card opens the room
  add('h-room', 'roomtile', { variant: 'scene', name: 'Living Room', subtitle: 'Lights · Climate · Media', icon: 'mdi:sofa-outline', color: 'orange', image: 'assets/img/library/rooms/living-room.webp',
    temperature: 'sensor.demo_living_temperature', humidity: 'sensor.demo_living_humidity', climate: 'climate.demo_living', lightList: ['light.demo_living_ceiling', 'light.demo_living_floor', 'light.demo_living_strip'],
    actions: [{ id: 'a1', entity: 'climate.demo_living', label: 'Heating' }, { id: 'a2', entity: 'light.demo_living_ceiling', label: 'Ceiling' }, { id: 'a3', entity: 'light.demo_living_floor', label: 'Floor lamp' },
      { id: 'a4', entity: 'light.demo_living_strip', label: 'LED strip' }, { id: 'a5', entity: 'media_player.demo_living', label: 'Speaker' }],
    interactions: { tap: { action: 'popup', popup: 'p-room-living' } } },
    [1, 1, 24, 18], [1, 1, 16, 17], [4, 40]);
  add('h-lights', 'entitylist', { name: 'Lighting', headIcon: 'mdi:lightbulb-outline', rows: [{ id: 'i1', entity: 'light.demo_living_ceiling', label: 'Living room' }, { id: 'i2', entity: 'light.demo_kitchen_main', label: 'Kitchen' },
    { id: 'i3', entity: 'light.demo_bedside_left', label: 'Bedroom' }], interactions: { tap: { action: 'navigate', page: 'lights' } } }, [1, 19, 8, 13], [1, 18, 8, 12], [4, 11]);
  add('h-energy', 'chart', { name: 'Energy', headIcon: 'mdi:lightning-bolt-outline', entity: 'sensor.house_energy_today', kind: 'bar', source: 'statistics', period: 'day', count: 7, unit: 'kWh', color: 'accent', showAxes: true, valueAxis: false, valuePlace: 'below', axisLabels: 'weekday', trend: 'average', barWidth: 45, barRadius: 8, interactions: { tap: { action: 'navigate', page: 'energy' } } }, [9, 19, 8, 13], [9, 18, 8, 12], [4, 10]);
  add('h-media', 'media', { variant: 'artwork', name: 'Media', subtitle: '', headIcon: 'mdi:play-outline', entity: 'media_player.demo_living', interactions: { tap: { action: 'popup', popup: 'p-room-living' } } }, [17, 19, 8, 13], [1, 30, 8, 11], [4, 11]);
  add('h-devices', 'sensor', { name: 'Lights on', entity: 'sensor.demo_lights_on', icon: 'mdi:lightbulb-group-outline', precision: 0 }, [1, 32, 8, 5], [9, 30, 8, 5], [2, 6]);
  add('h-today', 'sensor', { name: 'Energy today', entity: 'sensor.house_energy_today', icon: 'mdi:leaf', precision: 1 }, [9, 32, 8, 5], [9, 35, 8, 6], [2, 6]);
  add('h-alarm', 'alarm', { variant: 'status', name: 'Security', entity: 'alarm_control_panel.demo_alarm' }, [17, 32, 8, 5], [1, 41, 16, 6], [4, 6]);
}

/* ================================================================== LIGHTS (the Lights page): the lighting hero, the brightness dial, the rooms
   with their brightness sliders, the colour-temperature presets and the scenes */
const lights = page('lights', 'Lights', 'bulb', 'Simple lighting control');
{
  const add = adder(lights);
  add('l-hero', 'roomtile', { name: 'Room Lighting', subtitle: '5 rooms', summary: 'lights', icon: 'mdi:lightbulb-outline', image: 'assets/img/library/rooms/living-room.webp',
    lights: 'sensor.demo_lights_on', actions: [{ id: 'a1', entity: 'light.demo_living_ceiling' }, { id: 'a2', entity: 'light.demo_living_floor', icon: 'mdi:floor-lamp-outline' },
      { id: 'a3', entity: 'light.demo_living_strip', icon: 'mdi:led-strip-variant' }, { id: 'a4', entity: 'light.demo_kitchen_main', icon: 'mdi:ceiling-light-outline' }],
    interactions: { tap: { action: 'popup', popup: 'p-room-living' } } }, [1, 1, 14, 11], [1, 1, 10, 10], [4, 10]);
  add('l-dial', 'light', { variant: 'dial', name: 'Brightness Scene', subtitle: 'Living room', headIcon: 'mdi:layers-outline', entity: 'light.demo_living_ceiling' }, [15, 1, 10, 11], [11, 1, 6, 10], [4, 10]);
  add('l-rooms', 'entitylist', { name: 'Rooms', headIcon: 'mdi:home-outline', rowSliders: true, rows: [
    { id: 'i1', entity: 'light.demo_living_ceiling', label: 'Living room', icon: 'mdi:sofa-outline' }, { id: 'i2', entity: 'light.demo_kitchen_main', label: 'Kitchen', icon: 'mdi:silverware-fork-knife' },
    { id: 'i3', entity: 'light.demo_bedside_left', label: 'Bedroom', icon: 'mdi:bed-outline' }, { id: 'i4', entity: 'light.demo_office_desk', label: 'Study', icon: 'mdi:laptop' },
    { id: 'i5', entity: 'light.demo_hall', label: 'Hallway', icon: 'mdi:coach-lamp' }], interactions: { tap: { action: 'navigate', page: 'rooms' } } }, [1, 12, 14, 18], [1, 11, 16, 16], [4, 16]);
  add('l-amb', 'light', { variant: 'ambience', name: 'Ambience', headIcon: 'mdi:thermometer', entity: 'light.demo_living_ceiling' }, [15, 12, 10, 8], [1, 27, 16, 7], [4, 7]);
  // QUICK ACTIONS: one card (a container) holding four scene buttons
  lights.items.push({ id: 'l-qa', type: 'container', parent: null, config: { title: 'Quick Actions', variant: 'primary', innerRow: 10, innerGap: 12 },
    layout: { desktop: { x: 15, y: 20, w: 10, h: 10 }, tablet: { x: 1, y: 34, w: 16, h: 9 }, mobile: { w: 4, h: 10 } } });
  const SC = [['scene.demo_evening', 'Relax', 'mdi:spa-outline'], ['scene.demo_welcome', 'Evening', 'mdi:weather-night'], ['scene.demo_movie', 'Focus', 'mdi:target'], ['scene.demo_good_night', 'Night', 'mdi:bed-outline']];
  SC.forEach(([e, n, icon], i) => lights.items.push({ id: `l-qa${i}`, type: 'action', parent: 'l-qa', config: preset('action', { name: n, icon, run: 'ha', entity: e, look: 'pill', design: DESIGN }),
    layout: { desktop: { x: 1 + (i % 2) * 5, y: 1 + Math.floor(i / 2) * 3, w: 5, h: 3 }, tablet: { x: 1 + (i % 2) * 8, y: 1 + Math.floor(i / 2) * 3, w: 8, h: 3 }, mobile: { w: 2, h: 3 } } }));
}

/* ================================================================== CLIMATE (the Climate page): the thermostat, the heating zones, indoor
   temperature and humidity with their last hour, the heating schedules, the air quality and the pellet stove */
const climate = page('climate', 'Climate', 'thermo', 'Comfort at a glance');
{
  const add = adder(climate);
  add('c-thermo', 'climate', { variant: 'dial', name: 'Thermostat', subtitle: 'Living room', headIcon: 'mdi:thermometer', entity: 'climate.demo_living', hvacModes: ['heat', 'auto', 'cool', 'off'],
    controls: [{ type: 'dial', design: 'arc', showLabel: false, minmax: false, ticks: false, showCurrent: false, marker: false },
      { type: 'minus', place: 'center-left' }, { type: 'plus', place: 'center-right' },
      { type: 'mode', place: 'bottom-center', order: ['heat', 'auto', 'cool', 'off'], height: 54, iconSize: 26, padX: 26, gap: 12, modes: { auto: { icon: 'mdi:leaf' } } }, { type: 'power', show: false }],
    interactions: { tap: { action: 'popup', popup: 'p-room-living' } } }, [1, 1, 13, 13], [1, 1, 9, 13], [4, 13]);
  add('c-zones', 'entitylist', { name: 'Heating zones', headIcon: 'mdi:radiator', rows: [
    { id: 'i1', entity: 'climate.demo_living', label: 'Living room', value: 'target_temperature' }, { id: 'i2', entity: 'climate.demo_kitchen', label: 'Kitchen', value: 'target_temperature' },
    { id: 'i3', entity: 'climate.demo_bedroom', label: 'Bedroom', value: 'target_temperature' }], interactions: { tap: { action: 'navigate', page: 'rooms' } } }, [14, 1, 11, 13], [10, 1, 7, 13], [4, 13]);
  add('c-indoor', 'sensor', { variant: 'graph', name: 'Indoor temperature', entity: 'sensor.demo_living_temperature', icon: 'mdi:thermometer', headIcon: 'mdi:thermometer', precision: 1,
    graphPlace: 'side', change: 'hour', interactions: { tap: { action: 'details' } } }, [1, 14, 12, 7], [1, 14, 8, 7], [4, 7]);
  add('c-hum', 'sensor', { variant: 'graph', name: 'Humidity', entity: 'sensor.demo_living_humidity', icon: 'mdi:water-outline', precision: 0,
    graphPlace: 'side', graphStyle: 'bars', change: 'hour', headIcon: 'mdi:water-outline', interactions: { tap: { action: 'details' } } }, [13, 14, 12, 7], [9, 14, 8, 7], [4, 7]);
  add('c-sched', 'entitylist', { name: 'Schedule', headIcon: 'mdi:calendar-blank-outline', rows: [
    { id: 'i1', entity: 'input_boolean.demo_heating_home', label: 'Heating (Home)', note: '06:30 – 22:30', icon: 'mdi:calendar-blank-outline' },
    { id: 'i2', entity: 'input_boolean.demo_heating_night', label: 'Eco (Night)', note: '22:30 – 06:30', icon: 'mdi:weather-night' }] }, [1, 21, 8, 10], [1, 21, 8, 10], [4, 9]);
  add('c-air', 'sensor', { variant: 'level', name: 'Air quality', entity: 'sensor.demo_air_quality', icon: 'mdi:leaf', headIcon: 'mdi:leaf', precision: 0, prefix: 'AQI', levelMin: 0, levelMax: 150,
    bands: [{ id: 'b1', upTo: 50, label: 'Good', tone: 'positive' }, { id: 'b2', upTo: 100, label: 'Moderate', tone: 'warning' }, { id: 'b3', upTo: 500, label: 'Poor', tone: 'critical' }], interactions: { tap: { action: 'details' } } },
    [9, 21, 8, 10], [9, 21, 8, 10], [4, 8]);
  add('c-stove', 'climate', { variant: 'artwork', name: 'Pellet stove', headIcon: 'mdi:fire', entity: 'climate.demo_stove', image: 'assets/img/library/appliances/pellet-stove.webp', runningLabel: 'Running',
    info: [{ id: 'f1', entity: 'sensor.demo_stove_pellets', icon: 'mdi:basket-outline', showLabel: false }], interactions: { tap: { action: 'details' } } }, [17, 21, 8, 10], [1, 31, 16, 8], [4, 9]);
}

/* ================================================================== ENERGY */
const energy = page('energy', 'Energy', 'bolt', 'Power, production and usage');
{
  const add = adder(energy);
  add('e-home', 'sensor', { variant: 'graph', name: 'Home consumption', entity: 'sensor.house_energy_today', icon: 'mdi:home-outline', precision: 1, change: 'day', changeAs: 'percent' }, [1, 1, 8, 7], [1, 1, 8, 7], [4, 7]);
  add('e-solar', 'sensor', { variant: 'graph', name: 'Solar production', entity: 'sensor.solar_energy_today', icon: 'mdi:white-balance-sunny', precision: 1, change: 'day', changeAs: 'percent' }, [9, 1, 8, 7], [9, 1, 8, 7], [4, 7]);
  // grid import and export: ONE card, two values (Readings, with its title and an icon per value)
  add('e-grid', 'readings', { name: 'Grid import / export', showTitle: true, headIcon: 'mdi:transmission-tower', columns: 2, items: [
    { id: 'r1', entity: 'sensor.grid_import_today', label: 'Import', icon: 'mdi:arrow-down', decimals: 1 }, { id: 'r2', entity: 'sensor.grid_export_today', label: 'Export', icon: 'mdi:arrow-up', decimals: 1 }] },
    [17, 1, 8, 7], [1, 8, 16, 6], [4, 7]);
  add('e-battery', 'homebattery', { name: 'Battery status', variant: 'ring', headIcon: 'mdi:battery-outline', capacity: 10, map: { level: 'sensor.demo_energy_battery_level', power: 'sensor.demo_energy_battery',
    health: 'sensor.demo_energy_battery_health', temp: 'sensor.demo_energy_battery_temperature', inToday: 'sensor.demo_energy_battery_in_today', outToday: 'sensor.demo_energy_battery_out_today' } },
    [1, 8, 7, 14], [1, 14, 8, 14], [4, 14]);
  add('e-flow', 'energy', { variant: 'house', name: 'Energy flow', headIcon: 'mdi:graph-outline', entity: 'sensor.house_power', houseImage: 'assets/img/library/energy/house.webp', lineShape: 'curve', flowStyle: 'pulse', glow: true, nodeSize: 's', lineColor: 'accent',
    nodes: [{ id: 'solar', type: 'solar', entity: 'sensor.solar_power', side: 'left' }, { id: 'battery', type: 'battery', entity: 'sensor.demo_energy_battery', side: 'left' },
      { id: 'grid', type: 'grid', entity: 'sensor.grid_power', positive: 'toward', side: 'right' }] }, [8, 8, 17, 14], [9, 14, 8, 14], [4, 14]);
  add('e-daily', 'chart', { name: 'Daily usage', headIcon: 'mdi:chart-bar', entity: 'sensor.house_energy_today', kind: 'bar', source: 'statistics', period: 'day', count: 7, unit: 'kWh', color: 'accent', showAxes: true,
    axisLabels: 'weekday', trend: 'previous', barWidth: 45, barRadius: 8 },
    [1, 22, 13, 11], [1, 28, 16, 11], [4, 11]);
  // the key metrics: ONE card, four values as tiles (Readings)
  add('e-metrics', 'readings', { name: 'Key metrics', showTitle: true, headIcon: 'mdi:lightning-bolt-outline', columns: 2, items: [
    { id: 'r1', entity: 'sensor.self_sufficiency_today', label: 'Self-sufficiency', icon: 'mdi:leaf', decimals: 0 },
    { id: 'r2', entity: 'sensor.solar_self_consumption_today', label: 'Self-consumption', icon: 'mdi:sync', decimals: 0 },
    { id: 'r3', entity: 'sensor.solar_savings_today', label: 'Saved today', icon: 'mdi:piggy-bank-outline', decimals: 2 },
    { id: 'r4', entity: 'sensor.energy_net_cost_today', label: 'Energy cost', icon: 'mdi:currency-eur', decimals: 2 }] }, [14, 22, 11, 11], [1, 39, 16, 11], [4, 12]);
}

/* ================================================================== SECURITY */
const security = page('security', 'Security', 'shield', 'Locks, doors and cameras');
{
  const add = adder(security);
  add('s-alarm', 'alarm', { variant: 'standard', name: 'Alarm', entity: 'alarm_control_panel.demo_alarm', modes: ['arm_home', 'arm_away'] }, [1, 1, 9, 12], [1, 1, 8, 12], [4, 12]);
  add('s-cam', 'camera', { variant: 'picture', name: 'Garden', image: 'assets/img/photos/cam-garden.jpg', state: 'idle', fit: 'cover', showName: true }, [10, 1, 15, 12], [9, 1, 8, 12], [4, 9]);
  ['front_door', 'back_door', 'garage'].forEach((k, i) => add(`s-lock${i}`, 'lock', { name: ['Front door', 'Back door', 'Garage'][i], entity: `lock.demo_${k}` },
    [1 + i * 4, 13, 4, 7], [1 + i * 5, 13, 5, 7], [2, 6]));
  add('s-doors', 'entitylist', { name: 'Doors & windows', rows: [{ id: 'i1', entity: 'binary_sensor.demo_front_door', label: 'Front door' }, { id: 'i2', entity: 'binary_sensor.demo_back_door', label: 'Back door' },
    { id: 'i3', entity: 'binary_sensor.demo_living_window', label: 'Living room window' }, { id: 'i4', entity: 'binary_sensor.demo_bedroom_window', label: 'Bedroom window' }] }, [13, 13, 12, 12], [1, 20, 16, 11], [4, 11]);
  add('s-people', 'presence', { variant: 'row', name: 'Who’s home', people: [{ id: 'p1', entity: 'person.demo_mia', label: 'Mia' }, { id: 'p2', entity: 'person.demo_noah', label: 'Noah' },
    { id: 'p3', entity: 'person.demo_lea', label: 'Léa' }, { id: 'p4', entity: 'person.demo_theo', label: 'Theo' }] }, [1, 20, 12, 5], [1, 31, 16, 5], [4, 6]);
}

/* ================================================================== ALL WIDGETS (coverage: every registered standard widget) */
const all = page('widgets', 'All widgets', 'star', 'Every standard widget in the Simplicity design');
all.nav = false;                                     // the coverage page: in the dashboard (pages list, editor), not in the menu
{
  const add = adder(all);
  // the same flow on the desktop (24 columns: w quarters of 6 columns) and the tablet (16 columns: w quarters of 4 columns)
  const flow = (cols, unit) => { let col = 0, y = 1, rowH = 0; return (w, h) => { const wd = w * unit; if (col + wd > cols) { col = 0; y += rowH; rowH = 0; } const at = [1 + col, y, wd, h]; col += wd; rowH = Math.max(rowH, h); return at; }; };
  const fD = flow(24, 3), fT = flow(16, 2);
  const cell = (id, type, config, w, h) => add(id, type, config, fD(w, h), fT(w, h), [Math.min(4, Math.max(2, w)), h]);
  cell('w-light', 'light', { name: 'Ceiling', entity: 'light.demo_living_ceiling' }, 2, 7);
  cell('w-light-off', 'light', { variant: 'compact', name: 'Kitchen', entity: 'light.demo_kitchen_main' }, 2, 7);
  cell('w-switch', 'switch', { name: 'Coffee machine', entity: 'switch.coffee_machine' }, 2, 7);
  cell('w-devtile', 'devicetile', { name: 'Sound bar', entity: 'switch.sound_bar', icon: 'mdi:soundbar', color: 'orange' }, 2, 7);
  cell('w-climate', 'climate', { variant: 'horizontal', name: 'Bedroom', entity: 'climate.demo_bedroom' }, 4, 8);
  cell('w-fan', 'fan', { name: 'Extractor', entity: 'fan.bathroom_extractor' }, 4, 8);
  cell('w-sensor', 'sensor', { name: 'Garden', entity: 'sensor.demo_garden_temperature', icon: 'mdi:thermometer' }, 2, 6);
  cell('w-sensor-status', 'sensor', { variant: 'status', name: 'Front door', entity: 'binary_sensor.demo_front_door' }, 2, 6);
  cell('w-sensor-level', 'sensor', { variant: 'level', name: 'Car battery', entity: 'sensor.demo_car_battery' }, 2, 6);
  cell('w-gauge', 'gauge', { name: 'Kitchen power', entity: 'sensor.demo_kitchen_power', min: 0, max: 3000 }, 2, 6);
  cell('w-numsel', 'numsel', { name: 'Charge limit', entity: 'number.demo_car_charge_limit' }, 4, 5);
  cell('w-select', 'numsel', { variant: 'options', name: 'Stove mode', entity: 'select.pellet_stove_mode' }, 4, 5);
  cell('w-cover', 'cover', { name: 'Living room blinds' }, 4, 7);
  cell('w-action', 'action', { name: 'Evening', icon: 'mdi:weather-sunset', run: 'ha', entity: 'scene.demo_evening', look: 'scene' }, 2, 7);
  cell('w-button', 'button', { text: 'Dinner', action: 'ha', entity: 'scene.dinner' }, 2, 7);
  cell('w-weather', 'weather', { variant: 'standard', location: 'Home', entity: 'weather.home' }, 4, 8);
  cell('w-sun', 'sunmoon', { variant: 'arc', name: 'Sun', entity: 'sun.sun' }, 4, 8);
  cell('w-clock', 'datetime', { name: 'Clock' }, 2, 5);
  cell('w-timer', 'timer', { name: 'Oven timer' }, 2, 5);
  cell('w-countdown', 'countdown', { name: 'Holiday', source: 'sensor.demo_next_holiday' }, 4, 5);
  cell('w-chart', 'chart', { name: 'Electricity', entity: 'sensor.house_power', kind: 'area', range: '24h', unit: 'W', color: 'accent', smooth: true, showAxes: true }, 4, 10);
  cell('w-energy', 'energy', { variant: 'compact', name: 'Energy', entity: 'sensor.demo_energy_house', nodes: [{ id: 'solar', type: 'solar', entity: 'sensor.demo_energy_solar' },
    { id: 'grid', type: 'grid', entity: 'sensor.demo_energy_grid' }] }, 4, 10);
  cell('w-solar', 'solar', { name: 'Solar', map: { power: 'sensor.demo_energy_solar', today: 'sensor.demo_energy_solar_today', forecast: 'sensor.demo_energy_forecast_today',
    remaining: 'sensor.demo_energy_forecast_remaining', tomorrow: 'sensor.demo_energy_forecast_tomorrow' } }, 4, 12);
  cell('w-vehicle', 'vehicle', { name: 'Car', vehicles: [{ id: 'v1', name: 'Car', battery: 'sensor.demo_car_battery', range: 'sensor.demo_car_range', charging: 'binary_sensor.demo_car_charging',
    plugged: 'binary_sensor.demo_car_plugged', power: 'sensor.demo_car_charging_power', target: 'number.demo_car_charge_limit' }] }, 4, 12);
  cell('w-batteries', 'batteries', { name: 'Batteries' }, 4, 10);
  cell('w-media', 'media', { variant: 'compact', name: 'Kitchen', entity: 'media_player.demo_kitchen' }, 4, 6);
  cell('w-camera', 'camera', { variant: 'picture', name: 'Driveway', image: 'assets/img/photos/cam-garden.jpg', state: 'idle', fit: 'cover', showName: true }, 4, 9);
  cell('w-lock', 'lock', { name: 'Front door', entity: 'lock.demo_front_door' }, 2, 7);
  cell('w-alarm', 'alarm', { variant: 'compact', name: 'Alarm', entity: 'alarm_control_panel.demo_alarm', modes: ['arm_home', 'arm_away'] }, 2, 7);
  cell('w-appliance', 'appliance', { name: 'Washing machine', profile: 'washer', entity: 'sensor.demo_washer_state' }, 4, 7);
  cell('w-robot', 'robot', { name: 'Robot vacuum', entity: 'vacuum.robot', mappings: { battery: 'sensor.robot_battery' } }, 4, 7);
  cell('w-humid', 'humidifier', { name: 'Humidifier', unit: 'humidifier.demo_bedroom' }, 4, 10);
  cell('w-climategroup', 'climategroup', { name: 'Thermostats', units: [{ id: 'u1', entity: 'climate.demo_bathroom', label: 'Bathroom' }, { id: 'u2', entity: 'climate.demo_office', label: 'Office' }] }, 4, 10);
  cell('w-person', 'person', { name: 'Mia', entity: 'person.demo_mia' }, 2, 6);
  cell('w-presence', 'presence', { variant: 'list', name: 'Who’s home', people: [{ id: 'p1', entity: 'person.demo_noah', label: 'Noah' }, { id: 'p2', entity: 'person.demo_lea', label: 'Léa' }] }, 2, 6);
  cell('w-calendar', 'calendar', { name: 'Household', entity: 'calendar.demo_household' }, 4, 10);
  cell('w-spotlight', 'spotlight', { name: 'Coming up', entity: 'calendar.demo_household', max: 3 }, 4, 10);
  cell('w-todo', 'todo', { name: 'Shopping', lists: [{ id: 't1', entity: 'todo.demo_shopping' }] }, 4, 10);
  cell('w-updates', 'updates', { name: 'Updates', units: [{ id: 'up1', entity: 'update.demo_core' }, { id: 'up2', entity: 'update.demo_router' }] }, 4, 8);
  cell('w-elist', 'entitylist', { name: 'Devices', rows: [{ id: 'i1', entity: 'switch.coffee_machine', label: 'Coffee machine' }, { id: 'i2', entity: 'switch.demo_extractor', label: 'Extractor' },
    { id: 'i3', entity: 'fan.bathroom_extractor', label: 'Bathroom fan' }] }, 4, 8);
  cell('w-activity', 'activity', { name: 'Live activity', max: 4, entries: [{ entity: 'light.demo_kitchen_cabinet', icon: 'mdi:lightbulb-on', color: 'warning' },
    { entity: 'media_player.demo_living', icon: 'mdi:speaker', color: 'info' }, { entity: 'climate.demo_living', icon: 'mdi:fire', color: 'warning' }] }, 4, 10);
  cell('w-alog', 'activitylog', { name: 'Activity', max: 4, entries: [{ id: 'e1', entity: 'binary_sensor.demo_front_door' }, { id: 'e2', entity: 'binary_sensor.demo_living_motion' }] }, 4, 10);
  cell('w-inbox', 'inbox', { variant: 'list', name: 'Notifications', max: 3 }, 4, 8);
  cell('w-readings', 'readings', { name: 'Readings', columns: 2, items: [{ id: 'r1', entity: 'sensor.demo_living_temperature', label: 'Living', decimals: 1 },
    { id: 'r2', entity: 'sensor.demo_living_humidity', label: 'Humidity', decimals: 0 }] }, 4, 8);
  cell('w-room', 'roomtile', { name: 'Kitchen', icon: 'mdi:silverware-fork-knife', color: 'orange', image: 'assets/img/photos/room-kitchen.jpg', temperature: 'sensor.demo_kitchen_temperature' }, 2, 8);
  cell('w-image', 'image', { name: 'Garden', src: 'assets/img/photos/cam-garden.jpg' }, 2, 8);
  cell('w-text', 'text', { variant: 'text', primary: 'Welcome home', secondary: 'Everything is quiet tonight.', align: 'left' }, 4, 4);
  cell('w-divider', 'text', { variant: 'divider', primary: 'Section' }, 4, 4);
  cell('w-hb', 'homebattery', { name: 'Home battery', map: { level: 'sensor.demo_energy_battery_level', power: 'sensor.demo_energy_battery' } }, 4, 12);
}

/* ================================================================== ROOMS — image-led room cards (the Smart Home Image Library), quick actions,
   each opening its ROOM POPUP (IniqDesign.roomPopup — the generator's own rules; the Heating tab in its full form); then three
   image-led device cards: a washing machine, a floor lamp, the house-centred Energy Flow */
const rooms = page('rooms', 'Rooms', 'sofa', 'All rooms in your home');
const popups = [];
{
  const add = adder(rooms);
  const req = createRequire(import.meta.url); global.window = global; req(path.join(ROOT, 'components/editor/design-presets.js'));
  const LIB = (cat, id) => `assets/img/library/${cat}/${id}.webp`;
  // the rooms of the simulated home: what each holds (entity, its tab in the room popup), its photo and quick actions
  const ROOMS = [
    { id: 'living', name: 'Living Room', icon: 'mdi:sofa-outline', photo: 'living-room', temp: 'sensor.demo_living_temperature', hum: 'sensor.demo_living_humidity',
      ents: [['light.demo_living_ceiling', 'lights', 'Ceiling'], ['light.demo_living_floor', 'lights', 'Floor lamp'], ['light.demo_living_strip', 'lights', 'LED strip'], ['climate.demo_living', 'heating', 'Living room'], ['media_player.demo_living', 'media', 'Speaker']],
      acts: ['light.demo_living_ceiling', 'climate.demo_living', 'media_player.demo_living', 'light.demo_living_floor'] },
    { id: 'dining', name: 'Dining Room', icon: 'mdi:silverware-fork-knife', photo: 'dining-room', temp: 'sensor.demo_dining_temperature', hum: 'sensor.demo_dining_humidity',
      ents: [['light.demo_dining_pendant', 'lights', 'Pendant'], ['climate.pellet_stove', 'heating', 'Pellet stove', 'stove'], ['sensor.pellet_stove_status', 'sensors', 'Pellet stove status', 'stove'],
        ['sensor.pellet_stove_power_level', 'sensors', 'Pellet stove power level', 'stove'], ['sensor.pellet_stove_exhaust', 'sensors', 'Pellet stove exhaust', 'stove']],
      acts: ['light.demo_dining_pendant', 'climate.pellet_stove'] },
    { id: 'kitchen', name: 'Kitchen', icon: 'mdi:countertop-outline', photo: 'kitchen', temp: 'sensor.demo_kitchen_temperature', hum: 'sensor.demo_kitchen_humidity',
      ents: [['light.demo_kitchen_main', 'lights', 'Main lights'], ['light.demo_kitchen_cabinet', 'lights', 'Under-cabinet'], ['media_player.demo_kitchen', 'media', 'Kitchen speaker']],
      acts: ['light.demo_kitchen_main', 'light.demo_kitchen_cabinet', 'media_player.demo_kitchen'] },
    { id: 'office', name: 'Office', icon: 'mdi:laptop', photo: 'office', temp: 'sensor.demo_office_temperature', hum: 'sensor.demo_office_humidity',
      ents: [['light.demo_office_desk', 'lights', 'Desk lamp'], ['light.demo_office_ceiling', 'lights', 'Ceiling'], ['climate.demo_office', 'heating', 'Office']],
      acts: ['light.demo_office_desk', 'climate.demo_office'] },
    { id: 'bedroom', name: 'Master Bedroom', icon: 'mdi:bed-king-outline', photo: 'parents-bedroom', temp: 'sensor.demo_bedroom_temperature', hum: 'sensor.demo_bedroom_humidity',
      ents: [['light.demo_bedroom_ceiling', 'lights', 'Ceiling'], ['light.demo_bedside_left', 'lights', 'Bedside left'], ['light.demo_bedside_right', 'lights', 'Bedside right'], ['climate.demo_bedroom', 'heating', 'Bedroom']],
      acts: ['light.demo_bedroom_ceiling', 'climate.demo_bedroom', 'light.demo_bedside_left'] },
    { id: 'bathroom', name: 'Bathroom', icon: 'mdi:bathtub-outline', photo: 'bathroom', temp: 'sensor.demo_bathroom_temperature', hum: 'sensor.demo_bathroom_humidity',
      ents: [['light.demo_bathroom_ceiling', 'lights', 'Ceiling'], ['light.demo_bathroom_mirror', 'lights', 'Mirror'], ['climate.demo_bathroom', 'heating', 'Bathroom'], ['switch.demo_extractor', 'devices', 'Extractor']],
      acts: ['light.demo_bathroom_ceiling', 'climate.demo_bathroom', 'switch.demo_extractor'] },
    { id: 'hall', name: 'Hallway', icon: 'mdi:door', photo: 'hallway', ents: [['light.demo_hall', 'lights', 'Hall light']], acts: ['light.demo_hall'] },
    { id: 'laundry', name: 'Laundry Room', icon: 'mdi:washing-machine', photo: 'laundry', ents: [], acts: [] },
  ];
  const DOM = (id) => id.split('.')[0];
  ROOMS.forEach((r, i) => {
    const pid = `p-room-${r.id}`;
    const n = r.ents.filter((e) => e[1] !== 'sensors').length;
    add(`r-${r.id}`, 'roomtile', { name: r.name, subtitle: n ? `${n} device${n === 1 ? '' : 's'}` : 'Laundry', icon: r.icon, image: LIB('rooms', r.photo),
      ...(r.temp ? { temperature: r.temp } : {}), ...(r.hum ? { humidity: r.hum } : {}), ...(r.acts.length ? { actions: r.acts.map((e, k) => ({ id: `a${k + 1}`, entity: e })) } : {}),
      ...(r.ents.length ? { interactions: { tap: { action: 'popup', popup: pid } } } : {}) },
      [1 + (i % 4) * 6, 1 + Math.floor(i / 4) * 9, 6, 9], [1 + (i % 2) * 8, 1 + Math.floor(i / 2) * 9, 8, 9], [4, 9]);
    if (!r.ents.length) return;
    const pp = global.IniqDesign.roomPopup({ id: pid, name: r.name, icon: r.icon, photo: LIB('rooms', r.photo), heating: 'full', overview: true, temp: r.temp, hum: r.hum,
      ...(r.ents.some((e) => e[0].startsWith('light.')) ? { lightsOn: `sensor.demo_${r.id}_lights_on` } : {}),
      subtitle: [...new Set(r.ents.map((e) => ({ lights: 'Lights', heating: 'Climate', media: 'Media' })[e[1]]).filter(Boolean))].join(' · '),
      entities: r.ents.map(([id, tab, name, device]) => ({ id, domain: DOM(id), name, tab, ...(device ? { device } : {}) })) });
    pp.items.forEach((it) => { if (!['tabs', 'container', 'floating'].includes(it.type)) it.config = preset(it.type, { ...it.config, design: DESIGN }); });
    popups.push({ id: pp.id, name: pp.name, config: pp.config, items: pp.items });
  });
  // the image-led device cards
  add('r-washer', 'appliance', { profile: 'washer', name: 'Washing machine', subtitle: 'Laundry room', entity: 'sensor.demo_washer_state', headIcon: 'mdi:washing-machine',
    image: LIB('appliances', 'washing-machine') }, [1, 19, 5, 13], [1, 37, 8, 12], [4, 12]);
  add('r-lamp', 'light', { variant: 'image', name: 'Floor lamp', entity: 'light.demo_living_floor', image: LIB('lighting', 'floor-lamp') }, [6, 19, 5, 13], [9, 37, 8, 12], [4, 12]);
  add('r-flow', 'energy', { variant: 'house', name: 'Energy flow', headIcon: 'mdi:graph-outline', entity: 'sensor.house_power', houseImage: LIB('energy', 'house'), lineShape: 'curve', flowStyle: 'arrows', glow: true, nodeSize: 's', lineColor: 'accent',
    nodes: [{ id: 'solar', type: 'solar', entity: 'sensor.solar_power', side: 'left' }, { id: 'grid', type: 'grid', entity: 'sensor.grid_power', positive: 'toward', side: 'right' }] },
    [11, 19, 14, 13], [1, 49, 16, 13], [4, 13]);
}

const PAGES = [home, rooms, lights, climate, energy, security, all];

/* ================================================================== the HEADER BUTTONS (app.headerActions): notifications and the household,
   each a popup made of standard widgets — the bell's dot is the dashboard's unread notifications */
const small = (title, subtitle, icon, h) => ({ title, subtitle, icon, heroShow: false, size: 'custom', custom: { desktop: { w: 520, h }, tablet: { w: 520, h } },
  closeButton: true, backdrop: true, outsideClose: true, escClose: true, enter: 'scale', exit: 'fade', speed: 'normal' });
const pItem = (id, type, config, d, m) => ({ id, type, parent: null, config: preset(type, { ...config, design: DESIGN }), layout: { desktop: { x: 1, y: 1, w: 12, h: d[1] }, tablet: { x: 1, y: 1, w: 8, h: d[1] }, mobile: { w: m[0], h: m[1] } } });
popups.push({ id: 'p-notifications', name: 'Notifications', config: small('Notifications', 'What happened at home', 'mdi:bell-outline', 560),
  items: [pItem('pn-inbox', 'inbox', { variant: 'list', name: 'Notifications', max: 8, seed: [
    { title: 'Washing machine finished', message: 'The laundry is ready.', icon: 'mdi:washing-machine', tone: 'success', category: 'Appliances', ago: 12 },
    { title: 'Front door opened', message: 'Mia came home.', icon: 'mdi:door-open', tone: 'info', category: 'Security', ago: 46 },
    { title: 'Battery charged', message: 'The home battery is full.', icon: 'mdi:home-battery-outline', tone: 'success', category: 'Energy', ago: 95, read: true }] }, [24, 46], [4, 30])] });
popups.push({ id: 'p-household', name: 'Household', config: small('Household', 'Who is home', 'mdi:account-outline', 360),
  items: [pItem('ph-people', 'presence', { variant: 'list', name: 'Who’s home', people: [{ id: 'p1', entity: 'person.demo_mia', label: 'Mia' }, { id: 'p2', entity: 'person.demo_noah', label: 'Noah' }] }, [24, 24], [4, 16])] });
const headerActions = [{ id: 'notify', icon: 'mdi:bell-outline', label: 'Notifications', popup: 'p-notifications', badge: 'inbox' },
  { id: 'account', icon: 'mdi:account-outline', label: 'Household', popup: 'p-household' }];

/* ================================================================== the SIDEBAR: brand, menu, clock, weather, home status */
const sbItem = (id, type, config, w, h) => ({ id, type, parent: null, config: { ...config, design: DESIGN }, layout: { desktop: { x: 1, y: 1, w, h }, tablet: { x: 1, y: 1, w, h }, mobile: { w, h } } });
const sidebar = {
  mode: 'navwidgets', width: 280, cols: 2, row: 10, gap: 12, padding: 18,
  nav: { place: 'panel', panel: 'main', layout: 'both', indicator: 'pill', iconSize: 26, radius: 16, itemHeight: 48, labelSize: 19, labelWeight: 500, gap: 4 },
  footer: { items: [sbItem('sb-settings', 'button', { text: 'Settings', icon: 'gear', layout: 'icon-left', shape: 'rect', action: 'edit' }, 2, 3)] },
  header: { items: [sbItem('sb-brand', 'text', { variant: 'heading', primary: 'INIQDASH', accentText: 'DASH', secondary: 'Simplicity collection', align: 'left', surface: false }, 2, 5)] },
  panels: [{ id: 'main', name: 'Main', items: [
    sbItem('sb-clock', 'datetime', { name: 'Clock', showDate: true, dateStyle: 'day', widgetBg: 'transparent' }, 2, 5),
    sbItem('sb-weather', 'weather', { variant: 'compact', location: 'Home', entity: 'weather.home' }, 2, 5),
    sbItem('sb-status', 'alarm', { variant: 'status', name: 'Home status', icon: 'mdi:home-outline', entity: 'alarm_control_panel.demo_alarm' }, 2, 4)] }],
};

// the dashboard theme: a built-in theme of components/theme/theme.js, stored complete (as the Theme Studio applies one)
const themeId = process.argv[2] || 'simplicity-night';
const THEME = createRequire(import.meta.url)(path.join(ROOT, 'components/theme/theme.js')).BUILTINS.find((t) => t.id === themeId);
if (!THEME) throw new Error(`no built-in theme "${themeId}"`);
const dashboard = {
  version: 3,
  app: { id: 'simplicity', startPage: 'home', simulated: true, design: DESIGN, theme: structuredClone(THEME),
    grid: { desktop: { cols: 24, row: 10, gap: 18, pad: 24 }, tablet: { cols: 16, row: 10, gap: 16, pad: 20 }, mobile: { cols: 4, row: 10, gap: 12, pad: 14 }, nested: 'page', popups: 'page' },
    navigation: { desktop: 'left', tablet: 'bottom', mobile: 'bottom' }, sidebar, headerActions },
  pages: PAGES,
  popups,
};
fs.writeFileSync(OUT, `${JSON.stringify(dashboard, null, 1)}\n`);
console.log(`${path.relative(ROOT, OUT)}: ${PAGES.length} pages, ${PAGES.reduce((n, p) => n + p.items.length, 0)} widgets, theme ${themeId}`);
