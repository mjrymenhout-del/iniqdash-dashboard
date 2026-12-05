/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   IniqMotion — the shared TRANSITION ENGINE and SWIPE GESTURE of IniqDash layout areas.
   Written for the sidebar panels; made for any area that switches between "pages" of content (later: dashboard pages, popup tabs,
   carousel widget areas). Transform and opacity only (compositor-friendly); the Web Animations API, so every transition can be scrubbed
   by a finger, reversed (a cancelled swipe) or finished at once (a new request while one runs — never two panels left on screen).

   EFFECTS: none · slide · slide-v (vertical slide) · fade (crossfade) · slide-fade · zoom · flip (3D) · cube (3D cube rotation)
   EASINGS: ease · ease-in · ease-out · ease-in-out · linear · smooth
   dir: +1 = forwards (next: the new content comes from the right / from below), -1 = backwards — the two directions never look the same.

   IniqMotion.run(stage, from, to, { effect, dir, duration, easing }) → Promise (resolves when done; from hidden, to shown)
   IniqMotion.scrub(stage, from, to, { effect, dir, duration }) → { set(progress 0–1), commit(easing?) → Promise, cancel() → Promise }
   IniqMotion.finish(stage)   ends a running transition at once (its end state)
   IniqMotion.swipe(el, { axis, threshold, sensitivity, mouse, wheel, enabled(), ignore(target), begin(dir) → scrubber | null, step(dir) }) → detach()
     A gesture is decided only once the movement is clearly along the axis (the other direction stays page scrolling); it never starts on a
     control that is dragged itself (sliders, dials, inputs, anything marked data-iq-control or data-noswipe); the click that follows a
     swipe is cancelled; a swipe released before the threshold (or swiped back) returns to where it started.
   IniqMotion.reduced()       true when the user asked the system for reduced motion: transitions then become a short crossfade.
   ========================================================================== */
(function (global) {
  'use strict';
  const EFFECTS = ['none', 'slide', 'slide-v', 'fade', 'slide-fade', 'zoom', 'flip', 'cube'];
  const EFFECT_LABEL = { none: 'No animation', slide: 'Horizontal slide', 'slide-v': 'Vertical slide', fade: 'Crossfade', 'slide-fade': 'Slide and fade', zoom: 'Zoom', flip: '3D flip', cube: '3D cube' };
  const EASINGS = { ease: 'ease', 'ease-in': 'ease-in', 'ease-out': 'ease-out', 'ease-in-out': 'ease-in-out', linear: 'linear', smooth: 'cubic-bezier(.22, .8, .24, 1)' };
  const EASING_LABEL = { ease: 'Ease', 'ease-in': 'Ease in', 'ease-out': 'Ease out', 'ease-in-out': 'Ease in-out', linear: 'Linear', smooth: 'Smooth' };
  const reduced = () => !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const T = (x, y, extra = '') => `translate3d(${x}%, ${y}%, 0)${extra}`;

  /** the keyframes of an effect: { a: [the leaving content's], b: [the arriving content's], oa, ob: transform origins, persp } */
  function frames(effect, dir) {
    const d = dir < 0 ? -1 : 1;
    switch (effect) {
      case 'slide': return { a: [{ transform: T(0, 0) }, { transform: T(-100 * d, 0) }], b: [{ transform: T(100 * d, 0) }, { transform: T(0, 0) }] };
      case 'slide-v': return { a: [{ transform: T(0, 0) }, { transform: T(0, -100 * d) }], b: [{ transform: T(0, 100 * d) }, { transform: T(0, 0) }] };
      case 'fade': return { a: [{ opacity: 1 }, { opacity: 0 }], b: [{ opacity: 0 }, { opacity: 1 }] };
      case 'slide-fade': return { a: [{ transform: T(0, 0), opacity: 1 }, { transform: T(-28 * d, 0), opacity: 0 }], b: [{ transform: T(28 * d, 0), opacity: 0 }, { transform: T(0, 0), opacity: 1 }] };
      case 'zoom': return d > 0
        ? { a: [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.86)', opacity: 0 }], b: [{ transform: 'scale(1.12)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }] }
        : { a: [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.12)', opacity: 0 }], b: [{ transform: 'scale(.86)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }] };
      case 'flip': return { persp: true, hide: true,
        a: [{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${-180 * d}deg)` }], b: [{ transform: `rotateY(${180 * d}deg)` }, { transform: 'rotateY(0deg)' }] };
      case 'cube': return { persp: true, hide: true, oa: `${d > 0 ? 100 : 0}% 50%`, ob: `${d > 0 ? 0 : 100}% 50%`,
        a: [{ transform: `${T(0, 0)} rotateY(0deg)` }, { transform: `${T(-100 * d, 0)} rotateY(${-90 * d}deg)` }],
        b: [{ transform: `${T(100 * d, 0)} rotateY(${90 * d}deg)` }, { transform: `${T(0, 0)} rotateY(0deg)` }] };
      default: return null;
    }
  }
  const RUN = new WeakMap();           // stage → the running transition { anims, from, to, done() }
  function settle(stage, run) {
    run.anims.forEach((a) => { try { a.cancel(); } catch (e) { /* already gone */ } });
    [run.from, run.to].forEach((n) => { if (n) { n.style.transformOrigin = ''; n.style.backfaceVisibility = ''; n.style.zIndex = ''; } });
    stage.classList.remove('iq-motion--3d', 'iq-motion--busy');
    if (RUN.get(stage) === run) RUN.delete(stage);
  }
  function finish(stage) {
    const run = RUN.get(stage);
    if (!run) return;
    run.anims.forEach((a) => { try { a.finish(); } catch (e) { /* idle */ } });
  }
  function show(n, on) { if (!n) return; n.hidden = !on; if (on) n.removeAttribute('inert'); else n.setAttribute('inert', ''); }
  /** the effect actually used: none when there is nothing to animate with, a short crossfade under reduced motion */
  function resolve(o) {
    const effect = EFFECTS.includes(o.effect) ? o.effect : 'slide';
    if (effect !== 'none' && reduced()) return { effect: 'fade', duration: Math.min(160, o.duration || 160) };
    return { effect, duration: Math.max(0, Math.min(3000, Number(o.duration) || 0)) };
  }
  function prepare(stage, from, to, o) {
    finish(stage);
    const { effect, duration } = resolve(o);
    const f = frames(effect, o.dir);
    if (!f || !duration || !to.animate || from === to) { show(from, false); show(to, true); return null; }
    show(to, true); show(from, true);
    if (f.persp) stage.classList.add('iq-motion--3d');
    stage.classList.add('iq-motion--busy');
    if (f.hide) { from.style.backfaceVisibility = 'hidden'; to.style.backfaceVisibility = 'hidden'; }
    if (f.oa) from.style.transformOrigin = f.oa;
    if (f.ob) to.style.transformOrigin = f.ob;
    to.style.zIndex = '1';
    const timing = { duration, easing: EASINGS[o.easing] || EASINGS.smooth, fill: 'both' };
    const anims = [from.animate(f.a, timing), to.animate(f.b, timing)];
    const run = { anims, from, to };
    RUN.set(stage, run);
    return run;
  }
  const ended = (run) => Promise.all(run.anims.map((a) => a.finished.catch(() => null)));

  /** animate from → to (both children of stage, absolutely stacked); resolves when done */
  function go(stage, from, to, o = {}) {
    const run = prepare(stage, from, to, o);
    if (!run) return Promise.resolve();
    return ended(run).then(() => { if (RUN.get(stage) === run || !RUN.get(stage)) { settle(stage, run); show(run.from, false); show(run.to, true); } });
  }
  /** a transition the user drives (a finger, the mouse): set(progress), then commit() or cancel() */
  function scrub(stage, from, to, o = {}) {
    const run = prepare(stage, from, to, { ...o, easing: 'linear' });
    if (!run) return { set() {}, commit: () => Promise.resolve(), cancel: () => { show(to, false); show(from, true); return Promise.resolve(); } };
    const dur = run.anims[0].effect.getTiming().duration;
    run.anims.forEach((a) => a.pause());
    let p = 0;
    const end = (forward) => {
      const left = forward ? 1 - p : p;
      // the rest of the way: never slower than the configured duration (a short tail when most of it was dragged already)
      const rate = (forward ? 1 : -1) * Math.max(1, 1 / Math.max(0.25, left) * 0.6);
      run.anims.forEach((a) => { a.currentTime = p * dur; a.playbackRate = rate; a.play(); });
      return ended(run).then(() => { settle(stage, run); show(forward ? run.from : run.to, false); show(forward ? run.to : run.from, true); });
    };
    return {
      set(x) { p = Math.max(0, Math.min(1, Number(x) || 0)); run.anims.forEach((a) => { a.currentTime = p * dur; }); },
      commit: () => end(true),
      cancel: () => end(false),
    };
  }

  /* ---------------------------------------------------------------- the gesture */
  const DRAGGED = 'input, select, textarea, [contenteditable], [role="slider"], [role="spinbutton"], [data-noswipe], canvas, .mg__grip, .ed-grip';
  const PRESSED = 'button, a[href], [role="button"], [role="switch"], [role="tab"], [role="radio"], [role="checkbox"]';
  /** a pointer that starts here belongs to a control (a slider, a dial, an input …), never to a swipe */
  const keeps = (t) => !!(t && t.closest && (t.closest(DRAGGED) || (t.closest('[data-iq-control]') && !t.closest('[data-iq-control]').matches(PRESSED))));
  const LOCK = { low: 18, normal: 10, high: 6 };
  function swipe(el, o = {}) {
    const axis = o.axis === 'y' ? 'y' : 'x';
    el.style.touchAction = axis === 'x' ? 'pan-y pinch-zoom' : 'pan-x pinch-zoom';
    let g = null, suppress = false;
    const size = () => (axis === 'x' ? el.clientWidth : el.clientHeight) || 1;
    const down = (e) => {
      if (g && (g.id !== e.pointerId || performance.now() - g.lt > 1500)) g = null;   // a stale gesture whose end never arrived: a new touch starts afresh
      if (g || e.button > 0 || (e.pointerType === 'mouse' && !o.mouse) || (o.enabled && !o.enabled()) || keeps(e.target) || (o.ignore && o.ignore(e.target))) return;
      g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), on: false, sc: null, dir: 0, p: 0, lx: e.clientX, ly: e.clientY, lt: performance.now(), v: 0 };
    };
    const move = (e) => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y, along = axis === 'x' ? dx : dy, across = axis === 'x' ? dy : dx;
      if (!g.on) {
        const lock = LOCK[o.sensitivity] || LOCK.normal;
        if (Math.abs(along) < lock && Math.abs(across) < lock) return;
        if (Math.abs(across) >= Math.abs(along)) { g = null; return; }       // the other direction: scrolling, never a swipe
        g.dir = along < 0 ? 1 : -1;
        g.sc = o.begin ? o.begin(g.dir) : null;
        if (!g.sc) { g = null; return; }
        g.on = true;
        try { el.setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ }
      }
      const now = performance.now(), pos = axis === 'x' ? e.clientX : e.clientY, last = axis === 'x' ? g.lx : g.ly;
      g.v = (pos - last) / Math.max(1, now - g.lt); g.lx = e.clientX; g.ly = e.clientY; g.lt = now;
      g.p = Math.max(0, Math.min(1, (-along * g.dir) / size()));
      g.sc.set(g.p);
      e.preventDefault();
    };
    const up = (e) => {
      if (!g || e.pointerId !== g.id) return;
      const s = g; g = null;
      if (!s.on) return;
      const th = Math.max(0.05, Math.min(0.9, typeof o.threshold === 'number' ? o.threshold : 0.25));
      const fling = (-s.v * s.dir) > 0.45 && s.p > 0.06;                   // a quick flick in the swipe's direction
      const go1 = e.type === 'pointerup' && (s.p >= th || fling);
      suppress = true; setTimeout(() => { suppress = false; }, 350);
      if (go1) s.sc.commit(); else s.sc.cancel();
    };
    const click = (e) => { if (suppress) { e.preventDefault(); e.stopPropagation(); suppress = false; } };
    let wheelAcc = 0, wheelT = 0, wheelLock = 0;
    const wheel = (e) => {
      if (!o.wheel || !o.step || (o.enabled && !o.enabled())) return;
      const d = axis === 'x' ? e.deltaX : e.deltaY, other = axis === 'x' ? e.deltaY : e.deltaX;
      if (Math.abs(d) <= Math.abs(other) || keeps(e.target)) return;          // a trackpad's horizontal swipe only
      e.preventDefault();
      const now = performance.now();
      if (now < wheelLock) return;
      if (now - wheelT > 200) wheelAcc = 0;
      wheelT = now; wheelAcc += d;
      if (Math.abs(wheelAcc) > 60) { o.step(wheelAcc > 0 ? 1 : -1); wheelAcc = 0; wheelLock = now + 650; }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move, { passive: false });
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    // the end of a gesture is caught wherever the finger is lifted (outside the area, or after the element under it was hidden)
    const docUp = (e) => { if (g && e.pointerId === g.id) up(e); };
    document.addEventListener('pointerup', docUp, true); document.addEventListener('pointercancel', docUp, true);
    el.addEventListener('lostpointercapture', (e) => { if (e.target === el && g && g.on && e.pointerId === g.id && !el.hasPointerCapture(e.pointerId)) up({ pointerId: e.pointerId, type: 'pointercancel' }); });
    el.addEventListener('click', click, true);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { document.removeEventListener('pointerup', docUp, true); document.removeEventListener('pointercancel', docUp, true); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('click', click, true); el.removeEventListener('wheel', wheel); };
  }

  global.IniqMotion = Object.freeze({ EFFECTS, EFFECT_LABEL, EASINGS, EASING_LABEL, run: go, scrub, finish, swipe, reduced, keeps, frames });
})(window);
