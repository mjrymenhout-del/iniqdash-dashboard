/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
/* ==========================================================================
   Light widget — one component, four VARIANTS, each with its own Micro · Compact · Normal · Large composition for the widget's
   OWN box (MaisonFit). Built on the reference pattern of docs/WIDGET-REFERENCE.md:  TYPE → VARIANT → MAISONFIT → APPEARANCE → STATE.

   MaisonLight.create(config) → HTMLElement (.lw), with el.light = { getState(), setState(patch), getConfirmed() }

   config = {
     id, name,
     state:        'on' | 'off'                 available: false → unavailable (never lit, controls inert)
     brightness:   1…100                        (only with capabilities.brightness)
     capabilities: { power, brightness, colorTemp, color, effect }   — what the light REPORTS (the HA binding fills them);
                   a control exists only for a capability the light has — never a placeholder
     dimmable:     legacy shorthand for capabilities.brightness
     colorTempRange { min, max } kelvin · colorTempK · hue 0…359 · effects [] · effect
     image:        the ARTWORK (the shared Image / Artwork picker): a built-in (BUILTINS — the Pendant cut-out, the Dining room
                   illustration) · an uploaded image · 'none' (literally no image). Each variant presents it its own way (a hanging
                   fixture, a picture panel, a thumbnail, the whole card); none → the fallback icon if one is chosen, else nothing
                   (the layout closes up). A missing image is the same as none.
     fallbackIcon: { icon: 'mdi:…', color?: <token>, background?: 'none' | 'accent' (absent: subtle), animation?, animateWhen?: 'active' | 'always',
                   size?: 16…160 px (the GLYPH; absent: sized by the variant) } — shown only with no image; it animates (the shared IniqIcons
                   animation) only as configured, never while the light is unavailable. A background never shrinks the glyph: the
                   surface grows around it (and the glyph is never larger than the space the variant has).
     power:        the POWER control's look (the shared control button, components/controls): { style: 'theme' (default: the light's
                   own switch / round button, as the variant chooses) | 'switch' | 'round' | 'filled' | 'soft' | 'outline' | 'bare', icon: 'mdi:…',
                   size, iconSize (px), shape, color, iconColor (token | #rrggbb), stateLook: 'auto' | 'fixed' }. ON / OFF always shows.
     controls:     the other controls, IN THE ORDER the card presents them: [{ type: 'brightness', show?, track?, handle?, color? } ·
                   { type: 'colorTemp' | 'color' | 'effect', show? } · { type: 'toggle', name?, a: OPTION, b: OPTION, height?, iconSize?, gap?,
                   padX?, style?, shape?, inactive?, color? }] — absent: every control the light has. A control the light does not have is never
                   drawn. OPTION = { icon, label, showLabel, color, set: 'on' | 'off' | 'brightness' | 'colorTemp' | 'color', brightness | kelvin | hue }
                   — a TOGGLE (the shared segmented control) sets that value of the light; its selected option is the one the CONFIRMED state
                   matches (none while nothing matches). An older { brightness: false… } is read as the list.
     controlAlign: 'left' | 'center' | 'right' · controlGap: px — the controls row
     imageRatio:   width / height of a fixture cut-out
     onChange:     (next, prev, { source }) → the HA binding turns it into a secure call
     variant:      'artwork'  STANDARD — the fixture lamp, its light, power, brightness, colour (the id it has had since 1.0)
                   'compact'  COMPACT  — a row: lamp thumbnail · name · state · power (many lights on one page)
                   'slider'   SLIDER   — the card IS the brightness (horizontal, or vertical in a tall box)
                   'image'    ARTWORK  — the picture is the card; it lights up with the light
                   (an older 'tile' becomes Standard)
     Appearance (allow-listed, never CSS): titleSize · align · imageTreatment · glow — see LOOK (an older powerStyle is read as power.style)
   }

   Functional state = what HA reports (state, brightness, colour, availability). Visual state = how the lamp / picture reacts:
   lit with the CONFIRMED state only (data-lit + the shared glow layer), its glow colour from the reported colour / colour
   temperature (--lw-glow), its strength from the confirmed brightness (tastefully bounded). Unavailable → never lit.
   ========================================================================== */
(function (global) {
  'use strict';

  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3.6"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
  /** the built-in artworks (the configurator offers them by name; a kind tells each variant how to present it). Anything else
      (an upload) is a photo. */
  const BUILTINS = [
    { value: 'widgets/default/light/assets/pendant-dome.png', label: 'Pendant', kind: 'fixture' },
    { value: 'widgets/default/light/assets/artwork-pendant.svg', label: 'Dining room', kind: 'scene' },
  ];
  const MDI = /^(?:mdi|bi):[a-z0-9-]{1,64}$/;
  const ICON_COLORS = ['accent', 'accent-hot', 'light-warm', 'warning', 'success', 'info', 'cool', 'danger', 'purple', 'neutral'];
  /** what the card shows as its visual: { kind: 'fixture' | 'scene' | 'photo' | 'icon' | 'none', src?, icon? } */
  function visualOf(s) {
    const v = s.image;
    if (typeof v === 'string' && v && v !== 'none') { const b = BUILTINS.find((x) => x.value === v); return { kind: b ? b.kind : 'photo', src: v }; }
    const f = s.fallbackIcon && typeof s.fallbackIcon === 'object' ? s.fallbackIcon : null;
    return f && MDI.test(f.icon) ? { kind: 'icon', icon: f.icon, color: ICON_COLORS.includes(f.color) ? f.color : null, anim: typeof f.animation === 'string' ? f.animation : 'none', when: f.animateWhen === 'always' ? 'always' : 'active', bg: f.background,
      size: typeof f.size === 'number' && Number.isFinite(f.size) ? Math.max(16, Math.min(160, Math.round(f.size))) : null } : { kind: 'none' };
  }

  const clampPct = (v) => Math.max(1, Math.min(100, Math.round(Number(v) || 0)));
  const VARIANTS = ['artwork', 'compact', 'slider', 'image', 'dial', 'ambience', 'card'];
  const variantOf = (c) => (VARIANTS.includes(c && c.variant) ? c.variant : 'artwork');
  /* APPEARANCE — semantic choices; the first value of each is the default (not stored). Offered per variant (LOOK_FOR). */
  const LOOK = {
    titleSize: ['auto', 'small', 'medium', 'large'],
    align: ['left', 'center', 'right'],
    imageTreatment: ['natural', 'dark', 'dim', 'soft'],
    glow: ['natural', 'subtle', 'strong'],
  };
  const LOOK_FOR = {
    artwork: ['titleSize', 'glow'],
    compact: ['titleSize', 'glow'],
    slider: ['align', 'titleSize', 'glow'],
    image: ['align', 'imageTreatment', 'titleSize', 'glow'],
    dial: ['titleSize'],
    ambience: ['titleSize'],
  };

  function normalise(cfg) {
    const caps = { power: true, brightness: false, ...(cfg.capabilities || {}) };
    if (cfg.dimmable !== undefined) caps.brightness = !!cfg.dimmable;
    const r = cfg.colorTempRange;
    caps.colorTemp = !!caps.colorTemp && !!r && Number(r.max) > Number(r.min);
    caps.effect = !!caps.effect && Array.isArray(cfg.effects) && cfg.effects.length > 0;
    caps.color = !!caps.color;
    return {
      ...cfg,
      capabilities: caps,
      state: cfg.state === 'on' ? 'on' : 'off',
      available: cfg.available !== false,
      brightness: caps.brightness ? clampPct(cfg.brightness ?? 100) : null,
      colorTempK: caps.colorTemp && Number.isFinite(Number(cfg.colorTempK)) && cfg.colorTempK !== null ? Number(cfg.colorTempK) : null,
      hue: caps.color && Number.isFinite(Number(cfg.hue)) && cfg.hue !== null ? ((Math.round(Number(cfg.hue)) % 360) + 360) % 360 : null,
      effect: caps.effect && typeof cfg.effect === 'string' ? cfg.effect : null,
    };
  }

  /** the colour of the light it gives (never the app accent): its reported hue, or its colour temperature, else a warm white */
  function glowOf(s) {
    if (s.hue !== null) return `hsl(${s.hue} 95% 66%)`;
    if (s.colorTempK !== null) {
      const k = Math.max(1800, Math.min(6500, s.colorTempK)), t = (k - 1800) / 4700;
      const mix = (a, b, f) => Math.round(a + (b - a) * f);
      const [r, g, b] = t < 0.5 ? [255, mix(170, 236, t * 2), mix(92, 205, t * 2)] : [mix(255, 214, (t - 0.5) * 2), mix(236, 230, (t - 0.5) * 2), mix(205, 255, (t - 0.5) * 2)];
      return `rgb(${r} ${g} ${b})`;
    }
    return 'rgb(255 190 112)';
  }

  /** a high brightness brings the slider's handle under the percentage (at the right end): the percentage then sits on the
      handle's left, on the fill (--lw-pr), instead of under it */
  const placePct = (node) => {
    const pct = node.querySelector('.lw__pct'), w = node.clientWidth;
    if (!pct || !w || node.lwPct == null) return;
    const d = 9 + (w - 18) * (1 - node.lwPct / 100);           // the handle's centre, from the right edge (the thumb is 18 px)
    if (d < 12 + pct.offsetWidth + 8) { node.dataset.hi = ''; node.style.setProperty('--lw-pr', `${Math.round(d + 10)}px`); } else delete node.dataset.hi;
  };

  /* ---------------------------------------------------------------- capability controls (one renderer each; rendered only
     for a capability the light has). render(ctx) → Node, update(node, state). */
  const CONTROLS = {
    brightness: {
      render(ctx) {
        const wrap = document.createElement('div');
        wrap.className = 'lw__dim';
        // the SHARED slider in Light's own skin (its brightness bar): Light says what the number means
        const range = global.IniqSlider.create({ skin: 'lw__range', label: `${ctx.name} brightness`,
          onInput: (v) => ctx.set({ brightness: clampPct(v), state: 'on' }, 'brightness', false),
          onCommit: (v) => ctx.set({ brightness: clampPct(v), state: 'on' }, 'brightness', true) });
        wrap.innerHTML = `<span class="lw__dim-icon">${SUN}</span><span class="lw__pct"></span>`;
        wrap.prepend(range);
        if (global.ResizeObserver) new ResizeObserver(() => placePct(wrap)).observe(wrap);
        return wrap;
      },
      update(node, s) {
        node.querySelector('input').slider.update({ value: s.brightness, min: 1, max: 100, step: 1, valueText: `${s.brightness}%`, disabled: !s.available });
        node.querySelector('.lw__pct').textContent = `${s.brightness}%`;
        node.lwPct = clampPct(s.brightness); placePct(node);
      },
    },
    /** colour temperature: warm → cool inside the range the light reports (kelvin) */
    colorTemp: {
      render(ctx) {
        const wrap = document.createElement('div');
        wrap.className = 'iq-light-ct';
        wrap.innerHTML = '<span class="iq-light-ct__k">Warm</span><span class="iq-light-ct__k">Cool</span><b class="iq-light-ct__v"></b>';
        // the SHARED slider in Light's own skin (its warm → cool strip): Light says what the number means (kelvin)
        const range = global.IniqSlider.create({ skin: 'iq-light-ct__range', label: `${ctx.name} colour temperature`,
          onInput: (v) => ctx.set({ colorTempK: v, state: 'on' }, 'colorTemp', false),
          onCommit: (v) => ctx.set({ colorTempK: v, state: 'on' }, 'colorTemp', true) });
        wrap.firstElementChild.after(range);
        return wrap;
      },
      update(node, s) {
        const r = s.colorTempRange, v = s.colorTempK ?? Math.round((Number(r.min) + Number(r.max)) / 2);
        node.querySelector('input').slider.update({ value: v, min: r.min, max: r.max, step: 50, valueText: `${v} K`, disabled: !s.available });
        node.querySelector('.iq-light-ct__v').textContent = s.colorTempK === null ? '' : `${s.colorTempK} K`;
        node.dataset.unknown = s.colorTempK === null ? 'true' : 'false';        // no reading (the light is in a colour mode): the thumb is only a place to start
      },
    },
    /** colour: a few hues at full saturation (the light's own colour mode converts them) */
    color: {
      render(ctx) {
        const wrap = document.createElement('div');
        wrap.className = 'iq-light-sw';
        wrap.setAttribute('role', 'group');
        wrap.setAttribute('aria-label', `${ctx.name} colour`);
        HUES.forEach(([h, label]) => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'iq-light-sw__b'; b.dataset.hue = String(h); b.dataset.iqControl = '';
          b.style.setProperty('--iq-light-hue', h);
          b.setAttribute('aria-label', label);
          b.addEventListener('click', () => ctx.set({ hue: h, state: 'on' }, 'color', true));
          wrap.append(b);
        });
        return wrap;
      },
      update(node, s) {
        node.querySelectorAll('.iq-light-sw__b').forEach((b) => { b.disabled = !s.available; b.setAttribute('aria-pressed', String(s.hue !== null && Math.abs(((s.hue - Number(b.dataset.hue) + 540) % 360) - 180) <= 12)); });
      },
    },
  };
  /** effects: exactly the list the light reports; the choice is sent back verbatim */
  CONTROLS.effect = {
    render(ctx) {
      const wrap = document.createElement('label');
      wrap.className = 'iq-light-fx';
      wrap.innerHTML = '<span class="iq-light-fx__k">Effect</span><select class="iq-light-fx__sel"></select>';
      const sel = wrap.querySelector('select');
      sel.dataset.iqControl = '';
      sel.setAttribute('aria-label', `${ctx.name} effect`);
      sel.addEventListener('change', () => ctx.set({ effect: sel.value, state: 'on' }, 'effect', true));
      return wrap;
    },
    update(node, s) {
      const sel = node.querySelector('select'), list = s.effects || [];
      const sig = JSON.stringify(list);
      if (sel.dataset.sig !== sig) { sel.dataset.sig = sig; sel.replaceChildren(...[''].concat(list).map((v) => { const o = document.createElement('option'); o.value = v; o.textContent = v || '—'; return o; })); }
      sel.value = s.effect && list.includes(s.effect) ? s.effect : '';
      sel.disabled = !s.available;
    },
  };
  const HUES = [[0, 'Red'], [30, 'Orange'], [55, 'Yellow'], [120, 'Green'], [180, 'Cyan'], [220, 'Blue'], [275, 'Purple'], [320, 'Pink']];
  const CONTROL_ORDER = ['brightness', 'colorTemp', 'color', 'effect'];
  const EXTRA = ['colorTemp', 'color', 'effect'];

  /** the composition for the widget's OWN box, per variant: micro · compact · normal · large (Slider adds data-orient) */
  function arrangement(w, h, variant) {
    if (variant === 'compact') return w < 180 || h < 56 ? 'micro' : h < 200 ? 'compact' : w >= 600 && h >= 380 ? 'large' : 'normal';
    if (variant === 'slider') { const a = w * h; return Math.min(w, h) < 100 || a < 150 * 150 ? 'micro' : a < 300 * 220 ? 'compact' : a >= 600 * 380 ? 'large' : 'normal'; }
    if (Math.min(w, h) < 112 || (w < 170 && h < 170)) return 'micro';
    if (w < 300 || h < 220) return 'compact';
    return w >= 600 && h >= 380 ? 'large' : 'normal';
  }
  /** what a variant shows at a size: the brightness bar · the colour tools (inline, behind a "Colour" button, or not at all) ·
      the resolved power control. Only ever a subset of what the light reports. */
  const SHOW = {
    artwork: { micro: [0, 'none', 'button'], compact: [1, 'pop', 'switch'], normal: [1, 'pop', 'switch'], large: [1, 'inline', 'switch'] },
    compact: { micro: [0, 'none', 'button'], compact: [0, 'none', 'button'], normal: [1, 'pop', 'button'], large: [1, 'pop', 'button'] },
    slider: { micro: [1, 'none', 'button'], compact: [1, 'none', 'button'], normal: [1, 'pop', 'button'], large: [1, 'inline', 'button'] },
    image: { micro: [0, 'none', 'button'], compact: [0, 'pop', 'button'], normal: [1, 'pop', 'button'], large: [1, 'pop', 'button'] },
    dial: { micro: [0, 'none', 'button'], compact: [0, 'none', 'button'], normal: [0, 'none', 'button'], large: [0, 'none', 'button'] },
    ambience: { micro: [0, 'none', 'button'], compact: [0, 'none', 'button'], normal: [0, 'none', 'button'], large: [0, 'none', 'button'] },
  };
  /** the POWER style: a Theme style (the light's own look, drawn as a shared look) or one of the shared control-button styles */
  const THEMED = ['theme', 'switch', 'round'], OWN = ['filled', 'soft', 'outline', 'bare'];
  function powerOf(c) {
    const p = c.power && typeof c.power === 'object' ? c.power : {};
    const legacy = c.variant === 'slider' ? 'theme' : c.powerStyle === 'switch' ? 'switch' : c.powerStyle === 'button' ? 'round' : 'theme';   // (Slider never offered it)
    return { ...p, style: [...THEMED, ...OWN].includes(p.style) ? p.style : legacy };
  }
  /** the POWER button's look (the shared control button): the Theme styles resolve to shared looks (form: the variant's 'switch' |
      'button'); everything else is exactly what is configured. One mapping, module-level. */
  function powerLook(pw, form) {
    const themed = THEMED.includes(pw.style);
    const style = pw.style === 'theme' ? (form === 'switch' ? 'switch' : 'filled') : pw.style === 'round' ? 'filled' : pw.style;
    return { icon: pw.icon || (style === 'switch' ? 'mdi:lightbulb' : 'mdi:power'), size: pw.size, iconSize: pw.iconSize, style, shape: pw.shape, color: pw.color, iconColor: pw.iconColor,
      stateLook: pw.stateLook, finish: themed ? 'glow' : '' };
  }
  function looks(c, variant, arr) {
    const pick = (k) => (LOOK_FOR[variant].includes(k) && LOOK[k].includes(c[k]) ? c[k] : LOOK[k][0]);
    const show = SHOW[variant][arr] || SHOW[variant].normal;
    const ps = powerOf(c).style;
    return { title: pick('titleSize'), align: pick('align'), image: pick('imageTreatment'), glow: pick('glow'), dim: !!show[0], extra: show[1],
      // toggles: where the card has room for a row of controls (Normal / Large) — never squeezed into Micro / Compact
      ctrls: arr === 'normal' || arr === 'large',
      // the power FORM: a switch or a button — the configured style decides; only Theme (Automatic) lets the variant choose (as it always has)
      power: ps === 'switch' ? 'switch' : ps !== 'theme' ? 'button' : arr === 'micro' ? 'button' : show[2] };
  }
  /** the controls list (the configurator normalises it; an older object form and junk are read safely here too) */
  const KINDS = ['brightness', 'colorTemp', 'color', 'effect'];
  function controlsOf(c) {
    const v = c.controls;
    let out;
    if (v && typeof v === 'object' && !Array.isArray(v)) out = KINDS.map((type) => (v[type] === false ? { type, show: false } : { type }));
    else if (!Array.isArray(v)) out = KINDS.map((type) => ({ type }));
    else {
      out = v.filter((x) => x && typeof x === 'object' && (x.type === 'toggle' || x.type === 'power' || KINDS.includes(x.type)));
      KINDS.forEach((k) => { if (!out.some((x) => x.type === k)) out.push({ type: k, show: false }); });   // a listed set: what it leaves out is not shown
    }
    if (!out.some((x) => x.type === 'power')) out.unshift({ type: 'power' });          // Power is always a control (first unless ordered)
    return out;
  }
  /* PLACEMENT (structured, never coordinates): a control or the title may name one of nine regions ("<top|center|bottom>-<left|center|right>");
     the brightness a line (top · center · bottom). With none named the variant's own composition is used as it always was; once one is
     named, the card is composed in the nine regions and everything not named takes the VARIANT's default region. */
  const PLACES = ['top', 'center', 'bottom'].flatMap((r) => ['left', 'center', 'right'].map((col) => `${r}-${col}`));
  const LINES = ['top', 'center', 'bottom'];
  const placeOf = (v) => (PLACES.includes(v) ? v : null);
  /** the variant's default regions at a size: title · power · the slider's big value · the brightness line */
  function defaults(variant, arr, tall, align) {
    if (variant === 'compact') return { title: 'center-left', power: 'center-right', big: null, line: 'center' };
    if (variant === 'slider') return { title: 'top-left', power: 'top-right', big: 'bottom-left', line: 'bottom' };
    if (variant === 'image') {
      if (align === 'center') return { title: 'bottom-center', power: 'bottom-center', big: null, line: 'bottom' };
      if (align === 'right') return { title: 'bottom-right', power: 'bottom-left', big: null, line: 'bottom' };
      return { title: 'bottom-left', power: 'bottom-right', big: null, line: 'bottom' };
    }
    if (arr === 'micro') return { title: 'bottom-left', power: 'top-left', big: null, line: 'bottom' };
    if (arr === 'large') return { title: 'top-left', power: 'top-right', big: null, line: 'center' };
    if (tall) return { title: 'bottom-left', power: 'bottom-right', big: null, line: 'bottom' };
    return { title: 'top-left', power: 'top-left', big: null, line: 'bottom' };
  }
  /** a toggle option's automatic colour: the colour of what it sets (warm / cool white, the hue, the light's own; off: neutral) */
  function optionAuto(o, s) {
    if (o.set === 'colorTemp') return glowOf({ hue: null, colorTempK: Number(o.kelvin) || 2700 });
    if (o.set === 'color') return `hsl(${Number(o.hue) || 0} 90% 62%)`;
    if (o.set === 'off') return 'rgb(138 143 155)';
    return glowOf(s);
  }

  /** a TOGGLE's options (only what the light can do: two of them, or it is not a choice) and its look */
  const toggleOptions = (x, caps) => [['a', x.a], ['b', x.b]].filter(([, o]) => o && typeof o === 'object' && (o.set === 'on' || o.set === 'off' || caps[o.set]));
  const toggleLook = (x, opts, s) => ({ options: opts.map(([id, o]) => ({ id, icon: o.icon, label: o.label, showLabel: o.showLabel, color: o.color, auto: optionAuto(o, s) })),
    height: x.height, iconSize: x.iconSize, gap: x.gap, padX: x.padX, style: x.style, shape: x.shape, inactive: x.inactive, color: x.color });
  /** what a toggle option asks of the light (the binding turns it into the Home Assistant call) */
  /** an option's colour temperature, within the light's own range */
  const kelvinOf = (o, r) => { const k = Number(o.kelvin) || 2700; return r && Number(r.max) > Number(r.min) ? Math.max(Number(r.min), Math.min(Number(r.max), k)) : k; };
  function optionPatch(o, r) {
    if (o.set === 'off') return { state: 'off' };
    if (o.set === 'brightness') return { state: 'on', brightness: clampPct(o.brightness ?? 100) };
    if (o.set === 'colorTemp') return { state: 'on', colorTempK: kelvinOf(o, r), hue: null };
    if (o.set === 'color') return { state: 'on', hue: Number(o.hue) || 0, colorTempK: null };
    return { state: 'on' };
  }
  /** is the light (its CONFIRMED state) what this option sets? */
  function matches(o, cf, r) {
    if (!cf.available) return false;
    if (o.set === 'off') return cf.state === 'off';
    if (cf.state !== 'on') return false;
    if (o.set === 'on') return true;
    if (o.set === 'brightness') return cf.brightness !== null && Math.abs(cf.brightness - clampPct(o.brightness ?? 100)) <= 3;
    if (o.set === 'colorTemp') return cf.colorTempK !== null && cf.colorTempK !== undefined && Math.abs(cf.colorTempK - kelvinOf(o, r)) <= 150;
    if (o.set === 'color') return cf.hue !== null && cf.hue !== undefined && Math.abs(((cf.hue - (Number(o.hue) || 0) + 540) % 360) - 180) <= 12;
    return false;
  }

  /* ---------------------------------------------------------------- component (ONE tree for every variant) */
  /* ================================================================ CARD (variant 'card'): a light as a card — a glowing bulb and its
     switch, its name and what it is ("On · 71% · dimmable · colour · white tones"), then a brightness slider, a colour-temperature slider and
     colour swatches as the light supports them, over the picture of its fixture (IniqDeviceBg — glowing in the light's own colour while on).
     config: deviceBg ('light' (default) | 'none' | a preset name of IniqDeviceBg), the usual light state / capabilities / onChange. */
  const CARD_HUES = [0, 30, 50, 120, 180, 220, 270, 320];
  /** the shared Slider with a skin of this widget (the card's rows, the group's brightness) */
  const slider = (skin, label) => global.IniqSlider.create({ skin, label });
  function createCard(config) {
    let s = normalise(config || {});
    const caps = s.capabilities;
    const el = document.createElement('article');
    el.className = 'lw lw-card'; el.dataset.variant = 'card'; el.dataset.lwVariant = 'card';
    const bgSpec = s.deviceBg === 'none' ? null : (s.deviceBg || 'light');
    const bg = bgSpec && global.IniqDeviceBg ? global.IniqDeviceBg.render(bgSpec, { design: config && config.design }) : null;
    if (bg) el.append(bg);
    el.insertAdjacentHTML('beforeend', `<div class="lwc__top"><span class="lwc__bulb" aria-hidden="true"><i class="bi"></i></span><button type="button" class="lwc__sw" role="switch" data-iq-control><i></i></button></div>
      <div class="lwc__name"><b></b><small></small></div>`);
    const $ = (q) => el.querySelector(q);
    const row = (icon, cls, min, max, step) => { const r = document.createElement('div'); r.className = `lwc__row ${cls}`;
      r.innerHTML = `<i class="bi bi-${icon}" aria-hidden="true"></i><output></output>`;
      const input = slider('lwc__range', `${s.name || 'Light'} ${cls === 'is-ct' ? 'colour temperature' : 'brightness'}`); input.slider.update({ min, max, step, value: min });
      r.insertBefore(input, r.querySelector('output')); el.append(r); return r; };
    const rb = caps.brightness ? row('brightness-low', 'is-br', 1, 100, 1) : null;
    const lo = caps.colorTemp ? Math.min(s.colorTempRange.min, s.colorTempRange.max) : 0, hi = caps.colorTemp ? Math.max(s.colorTempRange.min, s.colorTempRange.max) : 0;
    const rc = caps.colorTemp ? row('thermometer-sun', 'is-ct', lo, hi, 50) : null;
    let sw = null;
    if (caps.color) { sw = document.createElement('div'); sw.className = 'lwc__sws';
      sw.append(...CARD_HUES.map((h) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lwc__swatch'; b.dataset.iqControl = ''; b.style.setProperty('--sw', `hsl(${h}, 90%, 58%)`);
        b.setAttribute('aria-label', `${s.name || 'Light'} colour ${h}°`); b.addEventListener('click', (e) => { e.stopPropagation(); set({ state: 'on', hue: h, colorTempK: null }, 'swatch'); }); return b; }));
      el.append(sw); }
    const pct = (v, a, b) => `${b > a ? Math.round(((v - a) / (b - a)) * 100) : 0}%`;
    const glowOf = () => (s.hue !== null && s.hue !== undefined && caps.color ? `hsl(${Math.round(s.hue)} 90% 62%)` : s.colorTempK ? (s.colorTempK < 3300 ? '#ffb347' : s.colorTempK < 4800 ? '#ffe2a8' : '#dfeaff') : '#ffc83d');
    function render() {
      const on = s.state === 'on', na = !s.available, g = glowOf();
      el.dataset.state = na ? 'unavailable' : on ? 'on' : 'off';
      el.style.setProperty('--lc', g);
      if (bg) global.IniqDeviceBg.update(bg, { state: na ? 'na' : on ? 'on' : 'off', color: g, level: on && caps.brightness && s.brightness ? s.brightness / 100 : 1 });
      $('.lwc__bulb .bi').className = `bi bi-lightbulb${on ? '-fill' : ''}`;
      const t = $('.lwc__sw'); t.setAttribute('aria-checked', String(on)); t.disabled = na; t.setAttribute('aria-label', `${s.name || 'Light'}: turn ${on ? 'off' : 'on'}`);
      $('.lwc__name b').textContent = s.name || 'Light';
      const st = na ? 'Not reachable' : [on ? (caps.brightness && s.brightness ? `On · ${s.brightness}%` : 'On') : 'Off', [caps.brightness && 'dimmable', caps.color && 'colour', caps.colorTemp && 'white tones'].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
      $('.lwc__name small').textContent = st;
      if (rb) { const r = rb.querySelector('input'), v = on ? (s.brightness || 100) : 0; if (document.activeElement !== r) r.value = String(Math.max(1, v)); r.disabled = !on || na;
        r.style.setProperty('--p', `${on ? v : 0}%`); r.style.setProperty('--accent', g); rb.querySelector('output').textContent = on ? `${v}%` : '—'; }
      if (rc) { const r = rc.querySelector('input'), k = s.colorTempK || lo; if (document.activeElement !== r) r.value = String(k); r.disabled = !on || na;
        r.style.setProperty('--p', pct(k, lo, hi)); rc.querySelector('output').textContent = on && s.colorTempK ? `${Math.round(k)} K` : '—'; }
      if (sw) [...sw.children].forEach((b, i) => { b.disabled = !on || na; b.classList.toggle('is-active', on && s.hue !== null && s.hue !== undefined && Math.abs(((s.hue - CARD_HUES[i]) + 540) % 360 - 180) < 8); });
      el.setAttribute('aria-label', `${s.name || 'Light'}, ${st}`);
    }
    const linked = () => typeof s.onChange === 'function';
    function set(patch, source = 'api', commit = true) {
      if (source !== 'external' && !s.available) return;
      const pk = () => ({ state: s.state, brightness: s.brightness, colorTempK: s.colorTempK, hue: s.hue, effect: s.effect });
      const prev = pk();
      s = { ...s, ...patch };
      s.state = s.state === 'on' ? 'on' : 'off';
      if (patch.available !== undefined) s.available = patch.available !== false;
      render();
      if (commit && linked() && source !== 'external') s.onChange(pk(), prev, { source });
    }
    $('.lwc__sw').addEventListener('click', (e) => { e.stopPropagation(); set({ state: s.state === 'on' ? 'off' : 'on' }, 'power'); });
    if (rb) { const r = rb.querySelector('input'); r.addEventListener('input', () => { rb.querySelector('output').textContent = `${r.value}%`; r.style.setProperty('--p', `${r.value}%`); });
      r.addEventListener('change', () => set({ brightness: Number(r.value) }, 'brightness')); }
    if (rc) { const r = rc.querySelector('input'); r.addEventListener('input', () => { rc.querySelector('output').textContent = `${r.value} K`; r.style.setProperty('--p', pct(Number(r.value), lo, hi)); });
      r.addEventListener('change', () => set({ colorTempK: Number(r.value), hue: null }, 'colorTemp')); }
    render();
    el.light = { getState: () => ({ ...s }), setState(patch) { set(patch || {}, 'external', false); } };
    return el;
  }


  /* ================================================================ GROUP (variant 'group'): a room's lights as cards — a round icon, the
     room name and a line under it, a pill "1/2"; every light a card: its fixture pictured on the right (glowing in its own colour while on),
     a bulb, its name and what it is ("On · 71% · dimmable"), a switch, a brightness slider when it dims. show: 'on' → every light of the list
     that is ON (an "Active lights" panel: its title, "5 on", an empty state). config.lights: [{ entity, name, fixture }] — values from the
     binding (items.lights), else their own demo state ({ state, brightness }). */
  const FIXTURES = { pendant: '50% 72%', table: '50% 24%', pendants: '55% 58%', ledstrip: '50% 46%', outdoor: '50% 40%', bath: '50% 48%' };
  /** each fixture's picture (the image library) */
  /** an optional design's own fixture pictures and glows (the Maison design; null without it) */
  let MAISON_FIXTURES = null;
  const FIXTURE_IMG = { pendant: 'lighting/pendant-light', table: 'lighting/table-lamp', pendants: 'lighting/cluster-pendant', ledstrip: 'lighting/led-profile', outdoor: 'lighting/outdoor-lantern', bath: 'lighting/ceiling-light' };
  const fixtureOf = (x) => (FIXTURES[x.fixture] ? x.fixture : ([[/spot.*(bbq|piscine|pool|jardin|garden)|parking|terrasse|terrace|garden|jardin|outdoor/, 'outdoor'],
    [/led|strip|ambiance/, 'ledstrip'], [/ilot|îlot|island/, 'pendants'], [/bain|bath|lumi[eè]re/, 'bath'], [/chambre|bed|lampe|lamp/, 'table']]
    .find(([re]) => re.test(`${x.entity || ''} ${x.name || ''}`.toLowerCase())) || [0, 'pendant'])[1]);
  const escH = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /** the lights as shown: Home Assistant's values (items.lights, by entity) or the config's own demo state */
  function groupLights(s) {
    const live = s.items && Array.isArray(s.items.lights) ? new Map(s.items.lights.map((x) => [x.entity, x])) : null;
    return (Array.isArray(s.lights) ? s.lights : []).filter((x) => x && typeof x.entity === 'string').map((x) => {
      const v = live ? live.get(x.entity) : null;
      const d = live ? (v || { state: 'na' }) : { state: x.state === 'on' ? 'on' : 'off', bri: x.state === 'on' ? (x.brightness ?? 80) : null, dim: x.entity.startsWith('light.'), color: !!x.color, ct: !!x.ct };
      return { ...x, ...d, name: x.name || (v && v.name) || x.entity };
    });
  }
  function lightCardHtml(l, design) {
    const MF = design === 'maison' && MAISON_FIXTURES ? MAISON_FIXTURES : null;
    const on = l.state === 'on', na = l.state === 'na';
    const caps = [l.dim && 'dimmable', l.color && 'colour', l.ct && 'white tones'].filter(Boolean);
    const sub = na ? 'Unavailable' : [on ? (l.dim && l.bri ? `On · ${l.bri}%` : 'On') : 'Off', ...caps].join(' · ');
    const lc = on && l.hs ? `hsl(${Math.round(l.hs[0])} ${Math.max(35, Math.round(l.hs[1]))}% 62%)` : on && l.kelvin ? (l.kelvin < 3300 ? '#ffb347' : l.kelvin < 4800 ? '#ffe2a8' : '#dfeaff') : '#ffc83d';
    const fx = fixtureOf(l), v = on ? (l.bri || 100) : 0;
    return `<div class="iq-lgc${on ? ' is-on' : ''}${na ? ' is-na' : ''}" data-entity="${escH(l.entity)}" style="--lc:${lc};--lv:${(on && l.bri ? l.bri / 100 : 1).toFixed(2)}">
      <div class="iq-lgc__fx" aria-hidden="true"><i class="iq-lgc__img" style="background-image:url(&quot;${MF ? MF.img(fx) : `assets/img/library/${FIXTURE_IMG[fx]}.webp`}&quot;)"></i><i class="iq-lgc__glow" style="--gp:${MF ? MF.glow[fx] : FIXTURES[fx]}"></i></div>
      <span class="iq-lgc__bulb"><i class="bi bi-lightbulb${on ? '-fill' : na ? '-off' : ''}"></i></span>
      <span class="iq-lgc__text"><b>${escH(l.name)}</b><small>${escH(sub)}</small></span>
      ${na ? '<span class="iq-lgc__chip">Unavailable</span>' : `<button type="button" class="iq-lgc__sw" role="switch" aria-checked="${on}" aria-label="${escH(l.name)}: turn ${on ? 'off' : 'on'}" data-iq-control></button>`}
      ${l.dim && !na ? `<div class="iq-lgc__dim"><i class="bi bi-sun" aria-hidden="true"></i><i class="iq-lgc__slot" data-v="${Math.max(1, v)}" data-on="${on}" data-name="${escH(l.name)}"></i><output>${on ? `${v}%` : '–'}</output></div>` : ''}
    </div>`;
  }
  function createGroup(config) {
    let s = { ...(config || {}) };
    const root = document.createElement('section');
    root.className = 'iq-lg'; root.dataset.variant = 'group';
    function render() {
      const all = groupLights(s), active = s.show === 'on', list = active ? all.filter((l) => l.state === 'on') : all;
      const on = all.filter((l) => l.state === 'on').length;
      root.dataset.show = active ? 'on' : 'all'; root.classList.toggle('has-on', on > 0);
      const icon = typeof s.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(s.icon) ? s.icon.slice(3) : 'lightbulb';
      const pill = active ? `${on} on` : `${on}/${all.length}`;
      const head = active ? `<header class="iq-lg__head"><h2 class="iq-lg__title">${escH(s.name || 'Active lights')}</h2><span class="iq-lg__pill${on ? ' is-on' : ''}">${pill}</span></header>`
        : `<header class="iq-lg__head"><span class="iq-lg__ico"><i class="bi bi-${icon}"></i></span><span class="iq-lg__text"><b>${escH(s.name || 'Lights')}</b><small>${escH(s.sub || `${all.length} light${all.length === 1 ? '' : 's'}`)}</small></span><span class="iq-lg__pill${on ? ' is-on' : ''}">${pill}</span></header>`;
      const body = list.length ? `<div class="iq-lg__list">${list.map((l) => lightCardHtml(l, s.design)).join('')}</div>`
        : `<div class="iq-lg__empty"><span class="iq-lg__orb"><i class="bi bi-moon-stars"></i></span><strong>All lights are off</strong><span>Turn one on here or in a room.</span></div>`;
      // keep a slider the user is dragging (a live update must not snap it back)
      if (root.querySelector('.iq-lgc__range:active')) return;
      root.innerHTML = head + body;
      root.querySelectorAll('.iq-lgc__slot').forEach((slot) => { const v = Number(slot.dataset.v), r = slider('iq-lgc__range', `${slot.dataset.name} brightness`);
        r.slider.update({ min: 1, max: 100, step: 1, value: v, disabled: slot.dataset.on !== 'true' }); r.style.setProperty('--p', `${slot.dataset.on === 'true' ? v : 0}%`); slot.replaceWith(r); });
      root.setAttribute('aria-label', `${s.name || 'Lights'}: ${pill}`);
    }
    const ask = (entity, ctl) => {
      if (typeof s.onRequest === 'function') { s.onRequest(entity, ctl); return; }
      const x = (s.lights || []).find((l) => l.entity === entity); if (!x) return;            // demo: its own state
      if (ctl.type === 'toggle') x.state = ctl.on ? 'off' : 'on'; else if (ctl.type === 'brightness') { x.state = 'on'; x.brightness = ctl.value; }
      render();
    };
    root.addEventListener('click', (e) => { const b = e.target.closest('.iq-lgc__sw'); if (!b) return; e.stopPropagation();
      const c = b.closest('.iq-lgc'); ask(c.dataset.entity, { type: 'toggle', on: b.getAttribute('aria-checked') === 'true' }); });
    root.addEventListener('input', (e) => { const r = e.target.closest('.iq-lgc__range'); if (!r) return; r.style.setProperty('--p', `${r.value}%`); r.nextElementSibling.textContent = `${r.value}%`; });
    root.addEventListener('change', (e) => { const r = e.target.closest('.iq-lgc__range'); if (!r) return; ask(r.closest('.iq-lgc').dataset.entity, { type: 'brightness', value: Number(r.value) }); });
    render();
    root.light = { getState: () => ({ ...s }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }

  /* ================================================================ OVERVIEW (variant 'overview'): the house's lights at a glance over a
     picture — "5 lights on", "of 17 · the rooms that have one on", the average brightness of those, how many are unavailable; a bar of
     SCENES below ({ id, name, icon, accent, on: [entities], off: [entities], allOff: every other light of the list }). config.lights: [{ entity, room }] */
  function createOverview(config) {
    let s = { ...(config || {}) };
    const root = document.createElement('section');
    root.className = 'iq-lo'; root.dataset.variant = 'overview';
    const scenes = () => (Array.isArray(s.scenes) ? s.scenes : []).filter((x) => x && typeof x.name === 'string').slice(0, 8);
    function render() {
      const all = groupLights(s), on = all.filter((l) => l.state === 'on'), na = all.filter((l) => l.state === 'na').length;
      const rooms = [...new Set(on.map((l) => l.room).filter(Boolean))];
      const dims = on.filter((l) => l.dim && l.bri), avg = dims.length ? Math.round(dims.reduce((a, l) => a + l.bri, 0) / dims.length) : null;
      root.classList.toggle('is-dark', !on.length);
      const img = typeof s.image === 'string' && /^(assets|widgets\/(default|custom))\/[A-Za-z0-9._\/-]+$/.test(s.image) && !s.image.includes('..') ? `<img class="iq-lo__img" src="${escH(s.image)}" alt="" decoding="async" draggable="false">` : '';
      root.innerHTML = `${img}<div class="iq-lo__top"><div class="iq-lo__count"><span class="iq-lo__big">${on.length}</span><span><b>light${on.length === 1 ? '' : 's'} on</b><small>of ${all.length}${rooms.length ? ` · ${escH(rooms.join(', '))}` : ''}</small></span></div>
        <div class="iq-lo__facts"><div><b>${avg === null ? '–' : `${avg}%`}</b><small>Average brightness</small></div><div><b>${na}</b><small>Unavailable · hidden</small></div></div></div>
        ${scenes().length ? `<div class="iq-lo__bar"><span class="iq-lo__label">Scenes</span>${scenes().map((x, i) => `<button type="button" class="iq-lo__scene" data-i="${i}" data-iq-control style="--accent:${/^#[0-9a-f]{6}$/i.test(x.accent || '') ? x.accent : '#ff8a2b'}"><span class="iq-lo__orb"><i class="bi bi-${typeof x.icon === 'string' && /^bi:[a-z0-9-]{1,40}$/.test(x.icon) ? x.icon.slice(3) : 'stars'}"></i></span>${escH(x.name)}</button>`).join('')}</div>` : ''}`;
      root.setAttribute('aria-label', `${on.length} of ${all.length} lights on`);
    }
    root.addEventListener('click', (e) => {
      const b = e.target.closest('.iq-lo__scene'); if (!b) return; e.stopPropagation();
      const x = scenes()[Number(b.dataset.i)]; if (!x) return;
      const ids = (Array.isArray(s.lights) ? s.lights : []).map((l) => l.entity);
      const off = x.allOff === true || x.off === '*' ? ids.filter((id) => !(x.on || []).includes(id)) : Array.isArray(x.off) ? x.off : [];
      const wantOn = Array.isArray(x.on) ? x.on : [];
      if (typeof s.onRequest === 'function') { wantOn.forEach((id) => s.onRequest(id, { type: 'set', on: true })); off.forEach((id) => s.onRequest(id, { type: 'set', on: false })); }
      else { (s.lights || []).forEach((l) => { if (wantOn.includes(l.entity)) l.state = 'on'; else if (off.includes(l.entity)) l.state = 'off'; }); render(); }
      b.classList.add('is-active'); setTimeout(() => b.classList.remove('is-active'), 1200);
    });
    render();
    root.light = { getState: () => ({ ...s }), setState(patch) { s = { ...s, ...(patch || {}) }; render(); } };
    return root;
  }

  function create(config) {
    if (config && config.variant === 'group') return createGroup(config);
    if (config && config.variant === 'overview') return createOverview(config);
    if (config && config.variant === 'card') return createCard(config);
    let s = normalise(config || {});
    const variant = variantOf(s);
    const caps = s.capabilities, name = () => s.name || 'Light';
    const C = global.IniqControls, list = controlsOf(s), pw = powerOf(s);
    // what the card PRESENTS: a control the light has, unless the owner chose not to show it (power always)
    const shows = (k) => !!caps[k] && list.some((x) => x.type === k && x.show !== false);
    const el = document.createElement('article');
    el.className = 'lw';
    el.dataset.variant = variant;
    el.dataset.lwVariant = variant;
    if (s.id) el.dataset.lightId = s.id;
    if (shows('brightness')) el.dataset.dimmable = '';   // (a slider presented: the Slider fills by brightness)
    el.dataset.caps = ['brightness', ...EXTRA].filter((k) => caps[k]).join(' ') || 'power';
    if (s.imageRatio) el.style.setProperty('--lw-art-ratio', s.imageRatio);

    el.innerHTML = `
      <div class="lw__media" aria-hidden="true"><img class="lw__photo" data-iq-frame alt="" decoding="async" draggable="false"><span class="lw__tint"></span></div>
      <div class="lw__fill" aria-hidden="true"></div>
      <div class="lw__stage" data-iq-frame aria-hidden="true"><div class="lw__wash"></div><div class="lw__beam"></div><img class="lw__art" alt="" decoding="async" draggable="false"><div class="lw__bloom"></div></div>
      <span class="lw__icon" aria-hidden="true"></span>
      <div class="lw__body">
        <div class="lw__id"><h3 class="lw__name"></h3><p class="lw__state"></p></div>
        <b class="lw__big" aria-hidden="true"></b>
      </div>`;
    const $ = (q) => el.querySelector(q);
    const stage = $('.lw__stage'), art = $('.lw__art'), photo = $('.lw__photo'), body = $('.lw__body'), idEl = $('.lw__id'), bigEl = $('.lw__big');
    stage.dataset.iqControl = '';                        // tapping the fixture toggles it (a convenience; the switch is the accessible control)
    // an image that does not load is shown as no image (never a broken-image symbol)
    art.addEventListener('error', () => { el.dataset.visual = 'none'; });
    photo.addEventListener('error', () => { el.dataset.visual = 'none'; });
    const iconEl = $('.lw__icon');
    stage.addEventListener('click', () => { if (s.available) set({ state: s.state === 'on' ? 'off' : 'on' }, 'artwork', true); });
    /* POWER — ONE renderer for every variant and every style: the shared control button (components/controls). The variant only says
       where it sits and its automatic size; its look (icon, sizes, style, shape, colours, state appearance) is the configured one. The
       Theme styles are shared looks too: the theme switch = the 'switch' style, the theme button = 'filled', both with the 'glow' finish
       in the light's own colour (--iqc-auto). */
    const toggleLight = () => set({ state: s.state === 'on' ? 'off' : 'on' }, 'power', true);
    const power = C ? C.button({ role: 'switch', label: `${name()} power`, onPress: toggleLight }) : Object.assign(document.createElement('button'), { type: 'button' });
    if (!C) { power.setAttribute('role', 'switch'); power.dataset.iqControl = ''; power.addEventListener('click', toggleLight); }
    power.classList.add('lw__power');
    body.append(power);

    const ctx = { name: name(), set: (patch, source, commit) => set(patch, source, commit) };
    const nodes = [];
    const mk = (k) => { const n = CONTROLS[k].render(ctx); nodes.push({ k, n }); return n; };
    /* the CONTROLS ROW: brightness and toggles in the configured order (the Slider's brightness is the card itself) */
    const ctrls = document.createElement('div');
    ctrls.className = 'lw__ctrls';
    body.append(ctrls);
    const toggles = [];
    let dimNode = null;
    list.forEach((x, i) => {
      if (x.type === 'brightness' && shows('brightness')) {
        const n = mk('brightness');
        dimNode = n;
        if (typeof x.track === 'number') el.style.setProperty('--lw-dh', `${Math.max(6, Math.min(64, x.track))}px`);
        if (x.track < 22) n.dataset.thin = '';
        if (typeof x.handle === 'number') { n.dataset.knob = ''; n.style.setProperty('--lw-hs', `${Math.max(8, Math.min(40, x.handle))}px`); }
        const bc = C && C.colour(x.color); if (bc) el.style.setProperty('--lw-bc', bc);
        (variant === 'slider' ? body : ctrls).append(n);
      }
      if (x.type === 'toggle' && C) {
        const opts = toggleOptions(x, caps);
        if (opts.length < 2) return;                                    // an option the light cannot do is not offered; one option is not a choice
        const seg = C.segmented({ label: `${name()} ${x.name || 'mode'}`, onSelect: (id) => { const o = x[id]; if (s.available && o) set(optionPatch(o, s.colorTempRange), 'toggle', true, { sets: o.set }); } });
        seg.dataset.ctrl = String(i);
        toggles.push({ x, seg, opts });
        ctrls.append(seg);
      }
    });
    // the colour tools: ONE set of controls, shown inline or as a small panel behind a "Colour" button (by variant and size)
    const kinds = list.map((x) => x.type).filter((k) => EXTRA.includes(k) && shows(k));
    let more = null, extra = null;
    if (kinds.length) {
      more = document.createElement('button');
      more.type = 'button'; more.className = 'iq-light-more'; more.dataset.iqControl = '';
      more.textContent = kinds.length === 1 && kinds[0] === 'effect' ? 'Effects' : kinds.includes('effect') ? 'Colour & effects' : 'Colour';
      more.setAttribute('aria-expanded', 'false');
      idEl.append(more);
      extra = document.createElement('div');
      extra.className = 'lw__extra iq-light-pop'; extra.dataset.iqControl = '';
      extra.innerHTML = '<button type="button" class="iq-light-pop__x" aria-label="Close colour">×</button>';
      kinds.forEach((k) => extra.append(mk(k)));
      body.append(extra);
      const toggle = (on) => { el.dataset.extraOpen = on ? 'true' : 'false'; more.setAttribute('aria-expanded', String(on)); };
      more.addEventListener('click', () => toggle(el.dataset.extraOpen !== 'true'));
      extra.querySelector('.iq-light-pop__x').addEventListener('click', () => { toggle(false); more.focus(); });
      extra.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); toggle(false); more.focus(); } });
    }
    /* the NINE REGIONS and three lines (only when something is placed): the variant's composition is the default for the rest */
    const brightItem = list.find((x) => x.type === 'brightness') || {};
    const zoned = !!(placeOf(s.titlePlace) || placeOf(pw.place) || LINES.includes(brightItem.place) || toggles.some(({ x }) => placeOf(x.place)));
    const zones = {}, lines = {};
    if (zoned) {
      el.dataset.zones = '';
      PLACES.forEach((p) => { const z = document.createElement('div'); z.className = 'lw__z'; z.dataset.z = p; zones[p] = z; });
      LINES.forEach((p) => { const z = document.createElement('div'); z.className = 'lw__ln'; z.dataset.ln = p; lines[p] = z; });
      body.prepend(...PLACES.map((p) => zones[p]), ...LINES.map((p) => lines[p]));
    }
    let laid = '';
    /** put the title, the big value and the controls in their regions — the configured ones, else the variant's — in the list's order */
    function compose(lk) {
      if (!zoned) return;
      const tall = variant === 'artwork' && box.h > 0 && box.w / box.h < 5 / 6;
      const d = defaults(variant, box.arr || 'normal', tall, lk.align);
      // a card too short for three rows of regions (a Compact row, a very low card): the horizontal intent is kept, all in the middle row
      const flat = (variant === 'compact' && (box.arr === 'micro' || box.arr === 'compact')) || (box.h > 0 && box.h < 100);
      const key = `${box.arr}|${tall}|${lk.align}|${lk.extra}|${el.dataset.orient}|${flat}`;
      if (key === laid) return;
      laid = key;
      const into = {};
      // a constrained card (Micro / Compact): a line joins its row (the brightness beside the controls there, not under them)
      const tight = box.arr === 'micro' || box.arr === 'compact';
      const put = (where, node) => {
        let w = flat && !where.startsWith('line:') ? `center-${where.split('-')[1]}` : flat ? 'line:center' : where;
        if (tight && w.startsWith('line:')) w = `${w.slice(5)}-center`;
        (into[w] = into[w] || []).push(node);
      };
      put(placeOf(s.titlePlace) || d.title, idEl);
      if (variant === 'slider') put(d.big, bigEl);
      const line = LINES.includes(brightItem.place) ? brightItem.place : d.line;
      list.forEach((x) => {
        if (x.type === 'power') put(placeOf(pw.place) || d.power, power);
        if (x.type === 'brightness' && dimNode && variant !== 'slider') put(`line:${line}`, dimNode);
        if (x.type === 'toggle') { const t = toggles.find((y) => y.x === x); if (t) put(placeOf(x.place) || `line:${line}`, t.seg); }
      });
      if (extra && lk.extra === 'inline') put(`line:${line}`, extra); else if (extra) body.append(extra);
      PLACES.forEach((p) => zones[p].replaceChildren(...(into[p] || [])));
      // in each row a region takes the room its empty neighbours leave (a long title does not squeeze another row's controls)
      ['top', 'center', 'bottom'].forEach((r) => {
        const [L, M, R] = ['left', 'center', 'right'].map((col) => zones[`${r}-${col}`]), has = (z) => z.childElementCount > 0;
        [L, M, R].forEach((z) => z.style.removeProperty('grid-column'));
        if (has(M)) { if (!has(L) || !has(R)) M.style.gridColumn = `${has(L) ? 2 : 1} / ${has(R) ? 3 : 4}`; }
        else if (has(L)) L.style.gridColumn = `1 / ${has(R) ? 3 : 4}`;
        else if (has(R)) R.style.gridColumn = '1 / 4';
      });
      LINES.forEach((p) => lines[p].replaceChildren(...(into[`line:${p}`] || [])));
    }
    // Slider without a brightness slider: nothing to slide — the whole card switches the light
    if (variant === 'slider' && !shows('brightness')) {
      const hit = document.createElement('button');
      hit.type = 'button'; hit.className = 'iq-light-alt__hit'; hit.dataset.iqControl = '';
      hit.setAttribute('aria-label', `${name()} power`);
      hit.addEventListener('click', () => set({ state: s.state === 'on' ? 'off' : 'on' }, 'power', true));
      el.append(hit);
    }

    /* VISUAL STATE: the shared glow layer (components/widget-visuals) follows the CONFIRMED state — Home Assistant's last report
       when linked, the light's own state as a demo; its intensity the confirmed brightness. */
    const V = global.IniqVisuals;
    const glow = V ? V.layers([{ target: el, rules: [{ when: { state: 'on' }, animate: { type: 'glow', intensity: { from: 'brightness', range: [1, 100], to: [0, 1] } } }] }]) : null;
    const linked = () => typeof s.onChange === 'function';
    let confirmed = { state: s.state, brightness: s.brightness, available: s.available, colorTempK: s.colorTempK, hue: s.hue };
    let box = { w: 0, h: 0, arr: '' };

    function stateText(cf) {
      if (!cf.available) return 'Unavailable';
      return cf.state === 'on' ? `On${caps.brightness && cf.brightness ? ` · ${cf.brightness}%` : ''}` : 'Off';
    }
    /* TWO MORE LOOKS (the same light, the same requests): 'dial' — the brightness on the shared dial (IniqDial) with − / +; 'ambience' —
       colour-temperature presets (Warm 2700 K · Cozy 3000 K · Neutral 4000 K · Daylight 6500 K, each clamped to the light's own range) */
    const PRESETS = [['warm', 'Warm', 2700, '#ffb25c'], ['cozy', 'Cozy', 3000, '#ffc47a'], ['neutral', 'Neutral', 4000, '#e6ecf5'], ['daylight', 'Daylight', 6500, '#9fd3ff']];
    let pane = null, dialD = null, stepB = null, tiles = [];
    if (variant === 'dial' || variant === 'ambience') {
      pane = document.createElement('div'); pane.className = 'lw__pane';
      if (variant === 'dial' && global.IniqDial) {
        const dEl = global.IniqDial.create({ design: 'arc',
          onInput: (v) => set({ brightness: Math.max(1, Math.round(v)), state: 'on' }, 'dial', false),
          onCommit: (v) => set({ brightness: Math.max(1, Math.round(v)), state: 'on' }, 'dial', true) });
        dialD = dEl.dial; dialD.look({ marker: false, showLabel: true, showAction: false, showCurrent: false, ticks: false, minmax: false });
        const mk = (k, txt, d) => { const b = document.createElement('button'); b.type = 'button'; b.className = `lw__step lw__step--${k}`; b.textContent = txt; b.dataset.iqControl = '';
          b.setAttribute('aria-label', `${d} ${name()}`); b.addEventListener('click', (e) => { e.stopPropagation(); const cur = s.state === 'on' ? Number(s.brightness) || 0 : 0; const n = Math.max(1, Math.min(100, cur + (k === 'plus' ? 10 : -10)));
            set({ brightness: n, state: 'on' }, k, true); }); return b; };
        stepB = { minus: mk('minus', '−', 'Dim'), plus: mk('plus', '+', 'Brighten') };
        pane.append(stepB.minus, dEl, stepB.plus);
      } else if (variant === 'ambience') {
        const sub = document.createElement('p'); sub.className = 'lw__pane-sub'; sub.textContent = 'Colour temperature';
        const grid = document.createElement('div'); grid.className = 'lw__temps'; grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Colour temperature');
        tiles = PRESETS.map(([k, label, kelvin, col]) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'lw__temp'; b.dataset.k = k; b.dataset.iqControl = ''; b.style.setProperty('--lw-tc', col);
          b.innerHTML = `<span class="lw__temp-ic" data-mdi="mdi:lightbulb" aria-hidden="true"></span><b></b><small></small>`;
          b.querySelector('b').textContent = label; b.querySelector('small').textContent = `${kelvin}K`;
          b.addEventListener('click', (e) => { e.stopPropagation(); const r = s.colorTempRange || {}; const lo = Number(r.min), hi = Number(r.max);
            const want = Number.isFinite(lo) && Number.isFinite(hi) ? Math.max(lo, Math.min(hi, kelvin)) : kelvin; set({ colorTempK: want, state: 'on' }, 'ambience', true); });
          grid.append(b); return { b, kelvin };
        });
        pane.append(sub, grid);
        if (global.IniqIcons) global.IniqIcons.fill(grid);
      }
      el.append(pane);
    }
    function paintPane() {
      if (!pane) return;
      const on = s.state === 'on' && s.available;
      if (dialD) {
        const b = on ? (Number(s.brightness) || (caps.brightness ? 0 : 100)) : 0;
        dialD.update({ min: 0, max: 100, step: 1, decimals: 0, unit: '%', value: b, setpoint: b, label: s.subtitle || '', tone: on ? 'warm' : 'idle', off: !on,
          interactive: () => !!caps.brightness && s.available, name: `${name()} brightness`, aria: `${b} %` });
        stepB.minus.disabled = !caps.brightness || !s.available || !on; stepB.plus.disabled = !caps.brightness || !s.available || (on && b >= 100);
      }
      if (tiles.length) {
        const k = on && Number.isFinite(Number(s.colorTempK)) && s.colorTempK !== null ? Number(s.colorTempK) : null;
        const best = k === null ? -1 : tiles.reduce((bi, t, i) => (Math.abs(t.kelvin - k) < Math.abs(tiles[bi].kelvin - k) ? i : bi), 0);
        tiles.forEach((t, i) => { t.b.setAttribute('aria-pressed', String(i === best)); t.b.disabled = !caps.colorTemp || !s.available; });
      }
    }
    function render() {
      paintPane();
      const cf = confirmed, on = cf.available && cf.state === 'on';
      const lk = looks(s, variant, box.arr || 'normal');
      el.dataset.state = s.available ? s.state : 'off';
      el.dataset.available = s.available ? 'true' : 'false';
      el.dataset.lit = on ? 'on' : cf.available ? 'off' : 'unavailable';
      el.dataset.title = lk.title; el.dataset.align = lk.align; el.dataset.image = lk.image; el.dataset.glow = lk.glow; el.dataset.power = lk.power;
      // the title size as a scale (%, the configurator's shared Slider + Number): a number overrides the former Small / Medium / Large
      if (typeof s.titleSize === 'number' && LOOK_FOR[variant].includes('titleSize')) { el.dataset.title = 'n'; el.style.setProperty('--lw-ts', String(Math.min(160, Math.max(60, s.titleSize)) / 100)); }
      else el.style.removeProperty('--lw-ts');
      el.dataset.dim = shows('brightness') && lk.dim ? 'true' : 'false';
      el.dataset.extra = kinds.length ? lk.extra : 'none';
      if (lk.extra !== 'pop' && el.dataset.extraOpen === 'true') el.dataset.extraOpen = 'false';
      el.style.setProperty('--b', caps.brightness ? (s.brightness / 100).toFixed(3) : (s.state === 'on' ? 1 : 0));
      el.style.setProperty('--lw-glow', glowOf(s));
      if (glow) glow.update({ state: on ? 'on' : 'off', available: cf.available, brightness: caps.brightness ? cf.brightness : 100 });
      $('.lw__name').textContent = name();
      const st = $('.lw__state'); st.textContent = stateText(cf);
      $('.lw__big').textContent = !cf.available ? '—' : caps.brightness ? (cf.state === 'on' ? `${cf.brightness}%` : 'Off') : (cf.state === 'on' ? 'On' : 'Off');
      // the power's look: the shared mapping (Theme styles → shared looks in the variant's form; anything else exactly as configured)
      if (power.control) power.control.update(powerLook(pw, lk.power), { on: s.state === 'on', disabled: !s.available, label: `${name()} power` });
      else { power.setAttribute('aria-checked', String(s.state === 'on')); power.disabled = !s.available; }
      compose(lk);
      // TOGGLES: the selected option is the one the CONFIRMED state matches — never assumed from a press
      const showT = lk.ctrls && toggles.length > 0;
      toggles.forEach(({ x, seg, opts }) => {
        seg.hidden = !showT;
        seg.control.update(toggleLook(x, opts, s),
        { selected: (opts.find(([, o]) => matches(o, cf, s.colorTempRange)) || [null])[0], disabled: !s.available });
      });
      el.dataset.ctrls = (lk.dim && shows('brightness') && variant !== 'slider') || showT ? 'true' : 'false';
      el.dataset.calign = ['center', 'right'].includes(s.controlAlign) ? s.controlAlign : 'left';
      if (typeof s.controlGap === 'number') el.style.setProperty('--lw-cgap', `${Math.max(0, Math.min(40, s.controlGap))}px`); else el.style.removeProperty('--lw-cgap');
      el.querySelectorAll('.iq-light-alt__hit').forEach((b) => { b.disabled = !s.available; b.setAttribute('aria-pressed', String(s.state === 'on')); });
      if (more) more.disabled = !s.available;
      // the VISUAL: the chosen artwork (each variant presents it its own way — light.css), else the fallback icon, else nothing
      const vis = visualOf(s);
      el.dataset.visual = vis.kind;
      if (vis.kind === 'fixture') { const src = s.state === 'off' && s.imageOff ? s.imageOff : vis.src; if (art.getAttribute('src') !== src) art.src = src; } else art.removeAttribute('src');
      if (vis.kind === 'scene' || vis.kind === 'photo') { if (photo.getAttribute('src') !== vis.src) photo.src = vis.src; } else photo.removeAttribute('src');
      if (vis.kind === 'icon') {
        if (iconEl.dataset.mdi !== vis.icon) { iconEl.dataset.mdi = vis.icon; iconEl.replaceChildren(); if (global.IniqIcons) global.IniqIcons.fill(iconEl); }
        if (global.IniqIcons) global.IniqIcons.background(iconEl, vis.bg);       // its surface: the shared none · subtle · accent
        if (vis.size) { iconEl.dataset.size = 'n'; el.style.setProperty('--lw-is', `${vis.size}px`); } else { delete iconEl.dataset.size; el.style.removeProperty('--lw-is'); }
        if (vis.color) iconEl.style.color = `var(--${vis.color})`; else iconEl.style.removeProperty('color');   // an allow-listed token name, never a CSS value
        if (global.IniqIcons) global.IniqIcons.animate(iconEl, vis.anim, vis.anim !== 'none' && cf.available && (vis.when === 'always' || on));
      } else { delete iconEl.dataset.mdi; iconEl.replaceChildren(); if (global.IniqIcons) global.IniqIcons.animate(iconEl, 'none', false); }
      nodes.forEach(({ k, n }) => CONTROLS[k].update(n, s));
      el.setAttribute('aria-label', `${name()}, ${stateText(cf)}`);
    }

    /** Local state change. commit=true marks the end of an interaction (onChange fires). */
    function set(patch, source = 'api', commit = true, meta = {}) {
      if (source !== 'external' && !s.available) return;                 // an unavailable light takes no input
      const pk = () => ({ state: s.state, brightness: s.brightness, colorTempK: s.colorTempK, hue: s.hue, effect: s.effect });
      const prev = pk();
      const next = { ...s, ...patch };
      next.state = next.state === 'on' ? 'on' : 'off';
      next.available = patch.available === undefined ? s.available : patch.available !== false;
      next.brightness = caps.brightness ? clampPct(next.brightness) : null;
      next.colorTempK = caps.colorTemp && Number.isFinite(Number(next.colorTempK)) && next.colorTempK !== null ? Number(next.colorTempK) : null;
      next.hue = caps.color && Number.isFinite(Number(next.hue)) && next.hue !== null ? ((Math.round(Number(next.hue)) % 360) + 360) % 360 : null;
      next.effect = caps.effect && typeof next.effect === 'string' ? next.effect : null;
      s = next;
      if (source === 'external' || !linked()) confirmed = { state: s.state, brightness: s.brightness, available: s.available, colorTempK: s.colorTempK, hue: s.hue };
      render();
      if (commit && linked()) s.onChange(pk(), prev, { ...meta, source });
    }

    render();
    // the composition follows the widget's OWN box (MaisonFit); a new arrangement re-draws once
    let queued = false;
    if (global.MaisonFit) global.MaisonFit.observe(el, { arrange: (w, h) => {
      const arr = arrangement(w, h, variant);
      el.dataset.orient = variant === 'slider' && h > w * 1.15 ? 'vertical' : 'horizontal';
      const shape = `${el.dataset.orient}|${w / h < 5 / 6}|${h < 100}`;
      if (arr !== box.arr || (zoned && shape !== box.shape)) { box = { w, h, arr, shape }; if (!queued) { queued = true; Promise.resolve().then(() => { queued = false; render(); }); } }
      box.w = w; box.h = h;
      return arr;
    } });
    el.light = {
      getState: () => ({ state: s.state, brightness: s.brightness, colorTempK: s.colorTempK, hue: s.hue, effect: s.effect, available: s.available }),
      setState: (patch) => set({ ...patch }, 'external', false),   // incoming Home Assistant state (the confirmed state)
      getConfirmed: () => ({ ...confirmed }),
    };
    return el;
  }

  /** The smallest grid area that keeps the widget usable (40px rows) — every variant has a Micro composition. */
  function constraints() {
    return { minW: { desktop: 2, tablet: 2, mobile: 2 }, minH: 2 };
  }

  global.MaisonLight = { create, constraints, arrangement, looks, glowOf, CONTROLS, CONTROL_ORDER, VARIANTS, LOOK, LOOK_FOR, BUILTINS, visualOf };
})(window);
