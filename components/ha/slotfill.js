/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqSlotFill — ONE DEVICE, ALL ITS SOURCES: the matching both editions use to fill a reusable (Widget Studio) widget's sources.
   Shared by the standalone dashboard editor (components/editor/form.js, "entityslots") and the Home Assistant card editor
   (ha/frontend/src/card-editor.js). Pure functions over the entity list IniqHA.entities() gives ({ id, domain, name, device, deviceName }):
     fromPick(slots, current, slot, picked, all)  one entity was picked for `slot`: every other EMPTY source gets the same device's entity
                                                  for it — the same name stem (sensor.<washer>_program_phase → sensor.<washer>_…) whose
                                                  name has that source's words (Spin speed → spin_speed) → { map, n }. Nothing chosen is replaced.
     devices(slots, all)                          the devices offered for the whole widget: those with an entity for the main source (the
                                                  first required one) → [{ id, name, ents }]
     fromDevice(dev, slots)                       every source filled from that device's entities, matched by the source's words → map
   ========================================================================== */
(function (global) {
  'use strict';
  const stems = (label) => String(label || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3).map((w) => w.slice(0, 4));
  const fold = (t) => String(t || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const oid = (id) => String(id).split('.')[1] || '';
  /* NUMBERS tell sources apart (Phase 1 · Phase 2 · Phase 3, L1 · L2, Zone 2): for a source with a number, an entity whose name has that
     same number as a word of its own (…_phase_2, …_l2, "Power L2") always wins over one that has not; a source without a number is unaffected */
  const nums = (t) => (String(t || '').toLowerCase().match(/\d+/g) || []).map((d) => String(Number(d)));
  /** 0 · a small penalty per other number in the name (sensor.p1_meter_phase_3 for "Phase 3": the p1 is the meter's) · −1000 when a wanted number is missing */
  const numScore = (label, text) => { const want = nums(label); if (!want.length) return 0;
    const have = new Set(String(text || '').toLowerCase().split(/[^a-z0-9]+/).map((w) => (w.match(/^[a-z]{0,2}(\d+)$/) || [])[1]).filter(Boolean).map((d) => String(Number(d))));
    if (!want.every((d) => have.has(d))) return -1000;
    return -5 * [...have].filter((d) => !want.includes(d)).length; };

  /** an entity a source can take: its domains, and the sensor kind it asks for (device class, unit, numeric — IniqHA.fits) */
  const fitsSlot = (x, e) => (!x.domains || !x.domains.length || x.domains.includes(e.domain))
    && (!global.IniqHA || typeof global.IniqHA.fits !== 'function' || global.IniqHA.fits(e, { deviceClasses: x.deviceClasses, units: x.units, numeric: x.numeric }));
  function fromPick(slots, current, slot, picked, all) {
    const cur = { ...(current || {}) };
    const o = oid(picked), own = stems(slot && slot.label);
    const at = own.map((w) => o.indexOf(w)).filter((i) => i > 0);
    const stem = at.length ? o.slice(0, Math.min(...at)) : o.slice(0, o.lastIndexOf('_') + 1);
    if (stem.length < 3) return { map: cur, n: 0 };
    const used = new Set(Object.values(cur));
    let n = 0;
    (slots || []).filter((x) => x.id !== slot.id && !cur[x.id]).forEach((x) => {
      const words = stems(x.label);
      const best = (all || []).filter((e) => fitsSlot(x, e) && !used.has(e.id) && oid(e.id).startsWith(stem)
        )
        .map((e) => { const rest = oid(e.id).slice(stem.length); const hit = words.filter((w) => rest.includes(w)).length;
          return { e, hit, score: hit * 10 - rest.split('_').length + numScore(x.label, `${rest} ${e.name || ''}`) }; })
        .filter((c) => c.hit > 0).sort((a, b) => b.score - a.score)[0];
      if (best) { cur[x.id] = best.e.id; used.add(best.e.id); n += 1; }
    });
    return { map: cur, n };
  }

  function devices(slots, all) {
    const doms = new Set((slots || []).flatMap((x) => x.domains || []));
    const by = new Map();
    (all || []).forEach((e) => { if (!e || !e.device || (doms.size && !doms.has(e.domain))) return;
      if (!by.has(e.device)) by.set(e.device, { id: e.device, name: e.deviceName || e.device, ents: [] }); by.get(e.device).ents.push(e); });
    const main = (slots || []).find((x) => x.required) || (slots || [])[0];
    const words = main ? stems(main.label) : [];
    return [...by.values()].filter((d) => !main || d.ents.some((e) => fitsSlot(main, e) && words.some((w) => fold(`${e.id} ${e.name}`).includes(w))))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function fromDevice(dev, slots) {
    const pairs = [];
    (slots || []).forEach((x) => { const words = stems(x.label);
      dev.ents.filter((e) => fitsSlot(x, e)).forEach((e) => {
        const txt = fold(`${oid(e.id)} ${e.name || ''}`), hit = words.filter((w) => txt.includes(w)).length;
        if (hit) pairs.push({ x, e, score: hit * 10 - oid(e.id).split('_').length + numScore(x.label, txt) });
      }); });
    pairs.sort((a, b) => b.score - a.score);
    const out = {}, used = new Set();
    pairs.forEach((p) => { if (!out[p.x.id] && !used.has(p.e.id)) { out[p.x.id] = p.e.id; used.add(p.e.id); } });
    return out;
  }

  global.IniqSlotFill = Object.freeze({ stems, nums, fromPick, devices, fromDevice });
})(typeof window !== 'undefined' ? window : globalThis);
