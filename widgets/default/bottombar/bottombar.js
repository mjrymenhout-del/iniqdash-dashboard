/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Bottom bar V1 — a row of icon buttons that floats over the bottom of the dashboard (both editions).

   MaisonBottomBar.create(config) → HTMLElement (.bb), with
     el.bottombar = { getState(), setState(patch), refresh(), play(reason), destroy() }

   config = {
     buttons:  [{ icon: 'mdi:…', label?, type: 'popup' | 'navigate' | 'ha' | 'url', popup?, page?, entity?, url? }, …]   (1–8)
     labels:   false        a label under each icon
     style:    'glass' | 'solid'
     width:    'compact' | 'full'
     anim:     'none' | 'slide' | 'fade' | 'pop' | 'bump' | 'wobble' | 'jelly' | 'stagger' | 'stagger-bump'
     speed:    'fast' | 'normal' | 'slow'
     replay:   true         the entrance plays again when the page comes back into view (tab or app back in focus)
     isOn:     (button) → boolean   the host: is this button's page open / its device on (highlighted)
     onAction: (request, meta) → void   request = { index, action: { …copy of the button } }
   }
   The component never executes anything: it REPORTS the request (the host opens the popup, the page, switches the device…).
   Placement (floating at the bottom of the screen, room under the last card) is the host's job: the bar draws itself in its box.
   The entrance animation respects prefers-reduced-motion (bottombar.css).
   ========================================================================== */
(function (global) {
  'use strict';

  const ANIMS = ['none', 'slide', 'fade', 'pop', 'bump', 'wobble', 'jelly', 'stagger', 'stagger-bump'];
  const SPEEDS = { fast: 0.6, normal: 1, slow: 1.6 };
  const MAX = 8;

  // a colour: #rrggbb or one of the shared colour tokens (var(--token)); anything else: unset
  const TOKENS = ['accent', 'accent-hot', 'light-warm', 'warning', 'success', 'info', 'cool', 'danger', 'purple', 'neutral'];
  const colour = (v) => (typeof v === 'string' ? (/^#[0-9a-fA-F]{6}$/.test(v) ? v : TOKENS.includes(v) ? `var(--${v})` : '') : '');
  const COLOURS = [['barColor', '--bb-bg'], ['buttonColor', '--bb-btn'], ['iconColor', '--bb-ic'], ['labelColor', '--bb-lc'], ['activeColor', '--bb-on']];
  function create(config) {
    let s = { buttons: [], labels: false, style: 'glass', width: 'compact', anim: 'slide', speed: 'normal', replay: true, ...(config || {}) };
    const root = document.createElement('nav');
    root.className = 'bb';
    root.setAttribute('aria-label', 'Navigation');
    const row = document.createElement('div');
    row.className = 'bb__row';
    root.append(row);

    const list = () => (Array.isArray(s.buttons) ? s.buttons : []).slice(0, MAX);
    function draw() {
      root.dataset.style = s.style === 'solid' ? 'solid' : 'glass';
      root.dataset.width = s.width === 'full' ? 'full' : 'compact';
      root.dataset.labels = String(!!s.labels);
      root.style.setProperty('--bb-speed', String(SPEEDS[s.speed] || 1));
      // COLOURS (each optional: unset = the style's own): the bar, the buttons behind the icons, the icons, the labels, the active button
      COLOURS.forEach(([k, v]) => { const c = colour(s[k]); if (c) root.style.setProperty(v, c); else root.style.removeProperty(v); });
      const bs = list();
      root.dataset.empty = String(!bs.length);
      row.replaceChildren(...bs.map((b, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bb__b';
        btn.dataset.index = String(i);
        btn.dataset.type = String(b.type || '');
        btn.style.setProperty('--bb-i', String(i));
        const label = String(b.label || '');
        btn.setAttribute('aria-label', label || `Button ${i + 1}`);
        if (!s.labels && label) btn.title = label;
        const ic = document.createElement('span');
        ic.className = 'bb__ic';
        ic.setAttribute('aria-hidden', 'true');
        if (typeof b.icon === 'string' && /^(?:mdi|bi):[a-z0-9-]{1,64}$/.test(b.icon)) { ic.dataset.mdi = b.icon; if (global.IniqIcons) global.IniqIcons.fill(ic); }
        btn.append(ic);
        if (s.labels && label) { const t = document.createElement('span'); t.className = 'bb__l'; t.textContent = label; btn.append(t); }
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const { ...action } = b;
          if (typeof s.onAction === 'function') s.onAction({ index: i, action }, { source: e.detail === 0 ? 'keyboard' : 'pointer' });
        });
        return btn;
      }));
      refresh();
    }
    /** which buttons are highlighted (their page is open, their device is on) — the host knows */
    function refresh() {
      const bs = list();
      row.querySelectorAll('.bb__b').forEach((btn) => {
        const b = bs[Number(btn.dataset.index)];
        const on = !!(b && typeof s.isOn === 'function' && s.isOn(b));
        btn.classList.toggle('is-on', on);
        if (b && b.type === 'navigate') { if (on) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current'); }
        else if (b && b.type === 'ha') btn.setAttribute('aria-pressed', String(on));
      });
    }
    /** the ENTRANCE: on first show, and (replay) when the page comes back into view */
    let tPlay = 0;
    function play() {
      const a = ANIMS.includes(s.anim) ? s.anim : 'slide';
      root.dataset.anim = 'none';
      clearTimeout(tPlay);
      if (a === 'none') return;
      void root.offsetWidth;            // restart the animation
      root.dataset.anim = a;
      tPlay = setTimeout(() => { if (root.dataset.anim === a) root.dataset.anim = 'done'; }, 2400 * (SPEEDS[s.speed] || 1));
    }
    const onVisible = () => { if (document.visibilityState === 'visible' && s.replay !== false && root.isConnected) play(); };
    document.addEventListener('visibilitychange', onVisible);
    const onNav = () => refresh();
    ['popstate', 'location-changed', 'hashchange', 'maison:page'].forEach((ev) => global.addEventListener(ev, onNav));

    draw();
    // the first entrance: as soon as the bar is on the page
    let firstDone = false;
    const first = () => { if (firstDone) return; if (!root.isConnected) { requestAnimationFrame(first); return; } firstDone = true; play(); };
    requestAnimationFrame(first);

    root.bottombar = {
      getState: () => ({ ...s, buttons: list().map((b) => ({ ...b })) }),
      setState(patch) { s = { ...s, ...(patch || {}) }; draw(); },
      refresh,
      play,
      destroy() { clearTimeout(tPlay); document.removeEventListener('visibilitychange', onVisible); ['popstate', 'location-changed', 'hashchange', 'maison:page'].forEach((ev) => global.removeEventListener(ev, onNav)); },
    };
    return root;
  }
  function constraints() { return { minW: { desktop: 4, tablet: 4, mobile: 4 }, minH: 1 }; }

  global.MaisonBottomBar = { create, constraints, ANIMS, MAX };
})(window);
