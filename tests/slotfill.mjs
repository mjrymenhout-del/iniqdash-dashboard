/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// ONE DEVICE, ALL ITS SOURCES (components/ha/slotfill.js, shared by the standalone dashboard editor and the Home Assistant card editor):
// one pick fills the other empty sources from the same device; a device fills them all; numbers tell sources apart (Phase 1/2/3, L1/L2).
import path from 'node:path';
import { check } from './lib/harness.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
await import(path.join(ROOT, 'components/ha/slotfill.js'));
const SF = globalThis.IniqSlotFill;
const E = (id, name, device = null, deviceName = null) => ({ id, domain: id.split('.')[0], name, ...(device ? { device, deviceName } : {}) });

// a washer: programme phase, spin speed, time left
const washer = [E('sensor.washer_program_phase', 'Washer Program phase', 'd1', 'Washer'), E('sensor.washer_spin_speed', 'Washer Spin speed', 'd1', 'Washer'),
  E('sensor.washer_remaining_time', 'Washer Remaining time', 'd1', 'Washer'), E('sensor.dryer_program_phase', 'Dryer Program phase', 'd2', 'Dryer')];
const wslots = [{ id: 'a', label: 'Programme phase', domains: ['sensor'], required: true }, { id: 'b', label: 'Spin speed', domains: ['sensor'] }, { id: 'c', label: 'Remaining time', domains: ['sensor'] }];
const w = SF.fromPick(wslots, { a: 'sensor.washer_program_phase' }, wslots[0], 'sensor.washer_program_phase', washer);
check('one pick fills the other sources from the same device', w.n === 2 && w.map.b === 'sensor.washer_spin_speed' && w.map.c === 'sensor.washer_remaining_time', JSON.stringify(w));
const keep = SF.fromPick(wslots, { a: 'sensor.washer_program_phase', b: 'sensor.dryer_program_phase' }, wslots[0], 'sensor.washer_program_phase', washer);
check('nothing already chosen is replaced', keep.map.b === 'sensor.dryer_program_phase' && keep.n === 1, JSON.stringify(keep));
const devs = SF.devices(wslots, washer);
check('devices offered: those with the main source', devs.map((d) => d.name).join() === 'Dryer,Washer', JSON.stringify(devs.map((d) => d.name)));
const wd = SF.fromDevice(devs.find((d) => d.id === 'd1'), wslots);
check('a device fills every source it has', wd.a === 'sensor.washer_program_phase' && wd.b === 'sensor.washer_spin_speed' && wd.c === 'sensor.washer_remaining_time', JSON.stringify(wd));

// a three-phase meter: numbers decide
const meter = [E('sensor.p1_meter_power_phase_3', 'Power phase 3', 'm', 'P1 meter'), E('sensor.p1_meter_power_phase_1', 'Power phase 1', 'm', 'P1 meter'),
  E('sensor.p1_meter_power_phase_2', 'Power phase 2', 'm', 'P1 meter'), E('sensor.p1_meter_power', 'Power', 'm', 'P1 meter')];
const ps = [1, 2, 3].map((n) => ({ id: `p${n}`, label: `Phase ${n}`, domains: ['sensor'], required: n === 1 }));
const pp = SF.fromPick(ps, { p1: 'sensor.p1_meter_power_phase_1' }, ps[0], 'sensor.p1_meter_power_phase_1', meter);
check('phases: picking phase 1 fills phase 2 and 3 with the right sensors', pp.map.p2 === 'sensor.p1_meter_power_phase_2' && pp.map.p3 === 'sensor.p1_meter_power_phase_3', JSON.stringify(pp.map));
const pd = SF.fromDevice(SF.devices(ps, meter)[0], ps);
check('phases: the device fills each phase with its own sensor', pd.p1 === 'sensor.p1_meter_power_phase_1' && pd.p2 === 'sensor.p1_meter_power_phase_2' && pd.p3 === 'sensor.p1_meter_power_phase_3', JSON.stringify(pd));
const l = [E('sensor.grid_voltage_l2', 'Voltage L2', 'g', 'Grid'), E('sensor.grid_voltage_l1', 'Voltage L1', 'g', 'Grid')];
const ls = [{ id: 'v1', label: 'Voltage L1', domains: ['sensor'] }, { id: 'v2', label: 'Voltage L2', domains: ['sensor'] }];
const lp = SF.fromPick(ls, { v1: 'sensor.grid_voltage_l1' }, ls[0], 'sensor.grid_voltage_l1', l);
check('L1 / L2: the other line is filled with its own sensor', lp.map.v2 === 'sensor.grid_voltage_l2', JSON.stringify(lp.map));
const pm = SF.fromDevice({ id: 'x', name: 'Air', ents: [E('sensor.air_pm25', 'Air PM2.5')] }, [{ id: 'q', label: 'PM2.5', domains: ['sensor'] }]);
check('a number that names a thing (PM2.5) still matches', pm.q === 'sensor.air_pm25', JSON.stringify(pm));
console.log('finished');
