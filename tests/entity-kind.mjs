/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// THE RIGHT KIND OF ENTITY (components/ha/picker.js IniqHA.fits / kindOf / expects, components/ha/slotfill.js), both editions:
// a field asks for a domain, a device class (declared, or inferred from its name), a unit or a numeric state; the Device fill follows
// the same rules; a mismatch is named, never refused.
import path from 'node:path';
import { check } from './lib/harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
globalThis.window = globalThis; globalThis.IniqHA = {};
await import(path.join(ROOT, 'components/ha/picker.js'));
await import(path.join(ROOT, 'components/ha/slotfill.js'));
const H = globalThis.IniqHA, SF = globalThis.IniqSlotFill;
const E = (id, dc, state, unit = null, device = null, name = '') => ({ id, domain: id.split('.')[0], dc, state, unit, name: name || id, ...(device ? { device, deviceName: device } : {}) });

check('1 kindOf: a sensor field named after what it measures asks for that device class',
  H.kindOf('Temperature', ['sensor']).deviceClasses.join() === 'temperature' && H.kindOf('Humidity (Spotlight)', ['sensor']).deviceClasses.join() === 'humidity'
  && H.kindOf('Charging power', ['sensor']).deviceClasses.join() === 'power' && H.kindOf('Solar energy (kWh)', ['sensor']).deviceClasses.join() === 'energy'
  && H.kindOf('Battery level (%)', ['sensor']).deviceClasses.join() === 'battery' && H.kindOf('Front door', ['binary_sensor']).deviceClasses.join() === 'door');
check('2 kindOf: the last word decides ("Battery temperature"); nothing for other names or mixed domains',
  H.kindOf('Battery temperature', ['sensor']).deviceClasses.join() === 'temperature' && !H.kindOf('Range', ['sensor']).deviceClasses
  && !H.kindOf('Temperature', ['sensor', 'climate']).deviceClasses && !H.kindOf('Temperature', null).deviceClasses);
const t = E('sensor.living_temp', 'temperature', '21.5', '°C'), hu = E('sensor.living_humidity', 'humidity', '48', '%'), txt = E('sensor.phase', null, 'Spinning'), un = E('sensor.t2', 'temperature', 'unavailable', '°C');
check('3 fits: domain, device class, unit, numeric',
  H.fits(t, { domains: ['sensor'], deviceClasses: ['temperature'] }) && !H.fits(hu, { domains: ['sensor'], deviceClasses: ['temperature'] })
  && H.fits(t, { units: ['°C', '°F'] }) && !H.fits(hu, { units: ['°C', '°F'] }) && H.fits(t, { numeric: true }) && !H.fits(txt, { numeric: true })
  && H.fits(un, { numeric: true }) && !H.fits(E('light.x', null, 'on'), { domains: ['sensor'] }) && H.fits(txt, {}));
check('4 expects: the warning names what the field asks for',
  H.expects({ domains: ['sensor'], deviceClasses: ['temperature'], units: ['°C'] }) === 'a temperature sensor in °C' && H.expects({ domains: ['sensor'], numeric: true }) === 'a numeric sensor');
// the Device fill: a weather station has a temperature and a humidity sensor; the "Temperature" source never takes the humidity one
const station = [E('sensor.station_humidity_temperature_offset', null, 'n/a', null, 'st', 'Station Temperature offset'), E('sensor.station_temperature', 'temperature', '19', '°C', 'st', 'Station Temperature'),
  E('sensor.station_humidity', 'humidity', '60', '%', 'st', 'Station Humidity')];
const slots = [{ id: 'a', label: 'Temperature', domains: ['sensor'], required: true, deviceClasses: ['temperature'], numeric: true }, { id: 'b', label: 'Humidity', domains: ['sensor'], deviceClasses: ['humidity'] }];
const d = SF.devices(slots, station), filled = d.length ? SF.fromDevice(d[0], slots) : {};
check('5 the Device fill follows the same rules (the right sensor per source, nothing of another kind)', filled.a === 'sensor.station_temperature' && filled.b === 'sensor.station_humidity', JSON.stringify(filled));
const pick = SF.fromPick(slots, { b: 'sensor.station_humidity' }, slots[1], 'sensor.station_humidity', station);
check('6 one pick fills the other source only with an entity of its kind', pick.map.a === 'sensor.station_temperature', JSON.stringify(pick.map));
// a sensor without a device class (a template sensor) still fits by its unit; "Door lock" asks for a lock, not a door
const tpl = E('sensor.my_washer_temperature', null, '40', '°C'), rpm = E('sensor.my_washer_spin_speed', null, '1200', 'rpm');
check('7 no device class: the unit decides (°C fits "Temperature", rpm does not); "Door lock" asks for a lock',
  H.fits(tpl, { domains: ['sensor'], deviceClasses: ['temperature'] }) && !H.fits(rpm, { domains: ['sensor'], deviceClasses: ['temperature'] })
  && !H.fits(hu, { domains: ['sensor'], deviceClasses: ['temperature'] }) && H.kindOf('Door lock', ['binary_sensor']).deviceClasses.join() === 'lock'
  && H.fits(E('binary_sensor.my_washer_door_lock', null, 'on'), { domains: ['binary_sensor'], deviceClasses: ['lock'] }));
