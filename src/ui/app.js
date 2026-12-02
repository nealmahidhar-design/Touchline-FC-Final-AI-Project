// Touchline UI: screens, input and rendering. Reads and changes game state only through TL.
import { TL } from '../sim/engine.js';
window.TL = TL;   // handy in the browser console while developing
// ===== Touchline UI v2 =====
(() => {
const app = document.getElementById('app'), ov = document.getElementById('ov'), toastEl = document.getElementById('toast');
// §13.3: live regions sit outside #app so re-renders never recreate them
document.body.insertAdjacentHTML('beforeend', '<div id="srlive" class="sr-only" aria-live="polite"></div><div id="sralert" class="sr-only" aria-live="assertive"></div>');
const tipEl = (() => { const d = document.createElement('div'); d.className = 'ctip'; d.hidden = true; d.setAttribute('role', 'tooltip'); document.body.appendChild(d); return d; })();
document.addEventListener('pointermove', e => { const t = e.target && e.target.closest ? e.target.closest('[data-tip]') : null; if (!t) { tipEl.hidden = true; return; } tipEl.textContent = t.getAttribute('data-tip'); tipEl.hidden = false; const x = Math.min(innerWidth - tipEl.offsetWidth - 8, e.clientX + 14), y = e.clientY - tipEl.offsetHeight - 12; tipEl.style.left = Math.max(8, x) + 'px'; tipEl.style.top = (y < 8 ? e.clientY + 18 : y) + 'px'; });
document.addEventListener('scroll', () => { tipEl.hidden = true; }, true);
function announce(text, urgent) { const el = document.getElementById(urgent ? 'sralert' : 'srlive'); if (!el || !text) return; el.textContent = ''; setTimeout(() => { el.textContent = text; }, 30); }
// the focused control, as a key that survives a re-render (data-act + data-arg + position)
function focusKey() { const a = document.activeElement; if (!a || a === document.body || !a.dataset || !a.dataset.act) return null; const same = [...document.querySelectorAll(`[data-act="${a.dataset.act}"]`)]; return { act: a.dataset.act, arg: a.dataset.arg, i: same.indexOf(a) }; }
function restoreKey(k, screenBefore) {
  if (k) { const same = [...document.querySelectorAll(`[data-act="${k.act}"]`)], el = same.find(e => e.dataset.arg === k.arg) || same[k.i]; if (el) { el.focus({ preventScroll: true }); return; } }
  if (screenKey() !== screenBefore && (k || document.activeElement === document.body)) { const h = app.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
}
function screenKey() { return !S || !S.started ? 'onb:' + ((S && S.onb) || U.step) : U.result ? 'result' : S.match ? 'match' : U.prematch ? 'prematch' : 'tab:' + U.tab; }
// keyboard reach for anything clickable that isn't a native control
function keyboardify(root) { root.querySelectorAll('[data-act]:not(button):not(a):not(input):not(select):not(textarea)').forEach(el => { if (el.querySelector('button,a,input,select,textarea')) return;   // its own controls are reachable; never nest a button in a button
 if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0'); if (!el.getAttribute('role')) el.setAttribute('role', 'button'); }); }
let S = null;
const U = { tab: 'hub', step: 'title', draft: null, player: null, mf: { pos: 'ALL', u23: false, short: false, q: '', sort: 'rating' }, sel: null, bid: null, terms: null, hint: {}, speed: 2, timer: null, chance: null, result: null, modal: null, renew: null, brief: { pos: 'ANY', focus: 'Shot Power', age: 'ANY' }, flash: 0, flashRes: null };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtM = TL.fmtM, fmtW = TL.fmtW, ovr = TL.ovr;
const isDesk = () => window.matchMedia('(min-width:960px)').matches;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- one save slot ----------
const LS_KEY = 'touchline.slot1';
const Store = {
  db: null, uid: null, t: null, lastCmp: '',
  readLocal() { try { const raw = localStorage.getItem(LS_KEY); const v = raw ? JSON.parse(raw) : null; return v && v.v === 3 ? v : null; } catch (e) { return null; } },
  ref() { return this.db.collection('data/users/' + this.uid).doc('slot1'); },
  async connect() {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      this.db = db; this.uid = id;
      const snap = await this.ref().get();
      if (snap.exists) {
        const d = snap.data(), local = this.readLocal();
        if (d && d.json && d.v === 3 && (!local || (d.savedAt || 0) > (local._savedAt || 0)) && !(S && S.match)) {
          S = JSON.parse(d.json); TL.S = S; this.lastCmp = d.json.replace(/"_savedAt":\d+,?/, '');
          try { localStorage.setItem(LS_KEY, d.json); } catch (e) {}
          U.step = S.started ? 'game' : (S.onb || 'flashback'); render();
        }
      } else if (S) this.save(true);
    } catch (e) { /* keep the local save */ }
  },
  save(now) { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), now ? 0 : 600); },
  flush() {
    if (!S) return;
    S._savedAt = Date.now();
    const json = JSON.stringify(S), cmp = json.replace(/"_savedAt":\d+,?/, '');
    if (cmp === this.lastCmp) return;
    this.lastCmp = cmp;
    try { localStorage.setItem(LS_KEY, json); } catch (e) {}
    if (this.db) this.ref().set({ json, savedAt: S._savedAt, v: 3 }).catch(() => {});
  },
  async clear() { try { localStorage.removeItem(LS_KEY); } catch (e) {} this.lastCmp = ''; if (this.db) { try { await this.ref().delete(); } catch (e) {} } },
};

// ---------- sound (synth, no files) ----------
const SFX = (() => {
  let ctx = null;
  const muted = () => { try { return localStorage.getItem('touchline.mute') === '1'; } catch (e) { return false; } };
  function ac() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function tone(f, d, type, v, t0, slide) { if (muted()) return; const a = ac(); if (!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (t0 || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d); g.gain.setValueAtTime(v || .1, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + .03); }
  function noise(d, v, t0, freq) { if (muted()) return; const a = ac(); if (!a) return; const b = a.createBuffer(1, Math.floor(a.sampleRate * d), a.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / x.length, 1.5); const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900; f.Q.value = .6; const g = a.createGain(); g.gain.value = v || .2; s.connect(f); f.connect(g); g.connect(a.destination); s.start(a.currentTime + (t0 || 0)); }
  return {
    muted, toggle() { try { localStorage.setItem('touchline.mute', muted() ? '0' : '1'); } catch (e) {} },
    tap() { tone(700, .04, 'triangle', .04); },
    whistle() { tone(2700, .22, 'sine', .07); tone(2600, .4, 'sine', .07, .26); },
    chance() { [330, 440, 554, 660].forEach((f, i) => tone(f, .12, 'square', .06, i * .07)); },
    goal() { noise(1.6, .32, 0, 800); [523, 659, 784, 1047].forEach((f, i) => tone(f, .28, 'triangle', .11, i * .08)); },
    oppGoal() { tone(260, .3, 'triangle', .08, 0, 180); },
    miss() { tone(220, .35, 'sawtooth', .06, 0, 90); noise(.5, .14, 0, 400); },
    flip() { noise(.14, .14, 0, 2600); },
    rare(r) { const n = { Common: 1, Rare: 2, Epic: 3, Legendary: 6 }[r] || 1; for (let i = 0; i < n; i++) tone(880 * Math.pow(1.19, i), .2, 'triangle', .09, .12 + i * .07); if (r === 'Legendary') noise(1, .18, .2, 3000); },
    cash() { tone(1568, .08, 'square', .05); tone(2093, .3, 'square', .05, .08); noise(.25, .1, .06, 5000); },
    ach() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, .2, 'triangle', .08, i * .07)); },
    level() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, .2, 'square', .055, i * .09)); },
    lose() { tone(392, .3, 'triangle', .07); tone(330, .3, 'triangle', .07, .25); tone(262, .5, 'triangle', .07, .5); },
    post() { tone(1850, .5, 'triangle', .09); tone(2470, .35, 'sine', .06, .02); tone(1200, .6, 'square', .03); },
    win() { [659, 784, 988, 1319].forEach((f, i) => tone(f, .22, 'square', .06, i * .1)); noise(1.2, .2, .1, 900); },
  };
})();

// ---------- visuals ----------
const ICON = {
  calendar: '<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  hub: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  squad: '<path d="M8 3L3 6l2 5 2-1v11h10V10l2 1 2-5-5-3c-1 2-2.5 2.5-4 2.5S9 5 8 3z"/>',
  scout: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8"/>',
  market: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  office: '<rect x="3" y="7" width="18" height="13"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', todo: '<rect x="4" y="4" width="16" height="16"/><path d="M8 12l3 3 5-6"/>', snd: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>', mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6M21 9l-5 6"/>', skip: '<path d="M5 5l9 7-9 7zM17 5v14"/>', pause: '<path d="M9 5v14M15 5v14"/>', play: '<path d="M7 5l12 7-12 7z"/>',
};
const icon = (k, sz = 22) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const darkC = c => { const h = c.replace('#', ''); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return (r * 299 + g * 587 + b * 114) / 1000 < 140; };
function kit(c1, c2, num, size = 40) {
  return `<svg class="kitsvg" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><path d="M34 8 L22 14 L6 30 L18 44 L26 37 L26 94 L74 94 L74 37 L82 44 L94 30 L78 14 L66 8 Q50 20 34 8 Z" fill="${c1}" stroke="#0B0D12" stroke-width="4" stroke-linejoin="round"/>${c2 && num == null ? `<rect x="44" y="12" width="12" height="82" fill="${c2}"/>` : ''}${num != null ? `<text x="50" y="74" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="condensed" font-size="34" fill="${darkC(c1) ? '#FFFFFF' : '#0B0D12'}">${num}</text>` : ''}</svg>`;
}
const CREST_MARKS = {
  bridge: '<path d="M24 56 Q50 27 76 56 M30 54V69 M50 44V69 M70 54V69 M22 69H78"/>',
  arch: '<path d="M24 68H76M31 68V53A19 19 0 0 1 69 53V68M50 34V68M23 74H77"/>',
  houses: '<path d="M22 51L38 37L54 51V67H26V51ZM49 47L64 34L79 47V67H56M34 67V56H45V67M64 54V61"/>',
  peak: '<path d="M22 65L43 39L51 49L63 30L80 65Z"/><path d="M38 45L44 48L49 43M57 40L63 44L68 38"/>',
  wave: '<path d="M21 45Q31 36 41 45T61 45T81 45M21 58Q31 49 41 58T61 58T81 58M21 71Q31 62 41 71T61 71T81 71"/>',
  sun: '<circle cx="50" cy="50" r="13"/><path d="M50 24V31M50 69V77M24 50H31M69 50H77M32 32L37 37M63 63L69 69M68 32L63 37M37 63L31 69"/>',
  olive: '<path d="M50 73Q49 52 33 31M47 57Q31 55 27 45Q40 43 47 57ZM40 43Q41 29 53 24Q57 37 40 43ZM51 66Q62 62 72 67Q64 77 51 66ZM44 51Q56 43 69 47Q60 57 44 51Z"/>',
  fish: '<path d="M25 50Q47 27 70 50Q47 73 25 50ZM70 50L82 39V61ZM39 47A3 3 0 1 0 39 53"/>',
  tower: '<path d="M34 69V40L50 27L66 40V69ZM30 69H70M42 43V51M58 43V51M46 69V57H54V69"/>',
  castle: '<path d="M25 69V39H34V31H43V39H57V31H66V39H75V69ZM20 69H80M38 50V57M62 50V57M46 69V56H54V69"/>',
  anchor: '<circle cx="50" cy="31" r="7"/><path d="M50 38V72M35 51H65M28 58Q31 73 44 76L50 70L56 76Q69 73 72 58"/>',
  heart: '<path d="M50 72L29 52C15 38 35 23 50 40C65 23 85 38 71 52Z"/><path d="M30 58H42L48 48L56 62L61 54H72"/>',
  star: '<path d="M50 25L57 43L76 44L61 56L66 75L50 64L34 75L39 56L24 44L43 43Z"/>',
  windmill: '<path d="M50 47V73M42 73H58M50 47L31 35M50 47L70 31M50 47L70 64M50 47L31 65M50 47V24"/>',
  football: '<circle cx="50" cy="50" r="27"/><path d="M50 36L62 44L58 58H42L38 44ZM50 23V36M74 40L62 44M65 70L58 58M35 70L42 58M26 40L38 44"/>',
};
function crestMark(c) {
  const text = `${c.name || ''} ${c.town || ''} ${c.hook || ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const clues = [
    [/colgados|hanging|casas colgadas/, 'houses'],
    [/puente|bridge|viaduct/, 'bridge'],
    [/amantes|love|lovers|heart|corazon/, 'heart'],
    [/acueduct|roman|arco|arch|ronda/, 'arch'],
    [/river|duero|rio|waterfall|fjord|ishav|sea|boto|crab|coast|harbour|harbor|island/, 'wave'],
    [/mount|peak|cumbre|serra|sierra|fjell|hill|cliff|cave/, 'peak'],
    [/olive|olivar|grove|orchard|vine|citrus/, 'olive'],
    [/castle|castillo|fort|wall|muralla/, 'castle'],
    [/tower|clock|lighthouse/, 'tower'],
    [/sun|solar|heat|desert|gold/, 'sun'],
    [/wind|aero|airship|balloon/, 'windmill'],
    [/anchor|port|sail|boat|fleet/, 'anchor'],
    [/fish|trout|salmon|tuna|squid|skrei/, 'fish'],
  ];
  const match = clues.find(([pattern]) => pattern.test(text));
  if (match) return match[1];
  const id = String(c.id || c.code || c.name || 'touchline');
  const hash = [...id].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return Object.keys(CREST_MARKS)[hash % Object.keys(CREST_MARKS).length];
}
function crest(c, size = 44) {
  const c1 = c.kit || c.c1, c2 = c.kit2 || c.c2 || '#FFFFFF', shape = c.shape || 'shield', sh = esc(c.short || (c.name || '').slice(0, 3).toUpperCase());
  const paths = {
    shield: 'M10 8 H90 V48 C90 72 70 88 50 96 C30 88 10 72 10 48 Z',
    roundshield: 'M10 8 H90 V52 A40 40 0 0 1 10 52 Z',
    roundel: null, oval: null,
    diamond: 'M50 4 L94 50 L50 96 L6 50 Z',
    medallion: 'M30 6 H70 L94 30 V70 L70 94 H30 L6 70 V30 Z',
    plate: 'M12 8 H88 Q94 8 94 14 V86 Q94 92 88 92 H12 Q6 92 6 86 V14 Q6 8 12 8 Z',
  };
  const base = shape === 'roundel' ? `<circle cx="50" cy="50" r="44" fill="${c1}" stroke="#0B0D12" stroke-width="5"/>` : shape === 'oval' ? `<ellipse cx="50" cy="50" rx="36" ry="46" fill="${c1}" stroke="#0B0D12" stroke-width="5"/>` : `<path d="${paths[shape] || paths.shield}" fill="${c1}" stroke="#0B0D12" stroke-width="5" stroke-linejoin="round"/>`;
  const clip = 'cr' + Math.random().toString(36).slice(2, 8);
  const clipShape = shape === 'roundel' ? `<circle cx="50" cy="50" r="42"/>` : shape === 'oval' ? `<ellipse cx="50" cy="50" rx="34" ry="44"/>` : `<path d="${paths[shape] || paths.shield}"/>`;
  const markInk = darkC(c2) ? '#FFFFFF' : '#0B0D12', mark = CREST_MARKS[crestMark(c)];
  return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="${clip}">${clipShape}</clipPath></defs>${base}<g clip-path="url(#${clip})"><path d="M0 70H100V100H0Z" fill="${c2}"/><path d="M0 76H100" stroke="#0B0D12" stroke-width="2" opacity=".55"/></g><circle cx="50" cy="45" r="27" fill="${c2}" stroke="#0B0D12" stroke-width="4"/><g class="crest-mark" fill="none" stroke="${markInk}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${mark}</g><text class="crest-code" x="50" y="91" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="condensed" font-size="16" fill="${markInk}">${sh}</text>${shape === 'plate' ? '<g fill="#0B0D12"><circle cx="16" cy="16" r="3"/><circle cx="84" cy="16" r="3"/><circle cx="16" cy="84" r="3"/><circle cx="84" cy="84" r="3"/></g>' : ''}</svg>`;
}
function starsSvg(n, size = 16) {
  let out = '';
  for (let i = 0; i < 5; i++) {
    const f = Math.max(0, Math.min(1, n - i)), id = 'st' + Math.random().toString(36).slice(2, 7);
    out += `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="${id}"><rect width="${f * 24}" height="24"/></clipPath></defs><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.2 6.1 20.5l1.3-6.6L2.5 9.3l6.6-.8z" style="fill:none;stroke:var(--primary)" stroke-width="1.6" stroke-linejoin="miter"/><path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.2 6.1 20.5l1.3-6.6L2.5 9.3l6.6-.8z" style="fill:var(--primary)" clip-path="url(#${id})"/></svg>`;
  }
  return `<span role="img" aria-label="${n} out of 5 stars" style="display:inline-flex;gap:1px;vertical-align:-3px">${out}</span>`;
}
const LOOK = {
  skin: ['#F5D3B5', '#E8B48F', '#C68A62', '#8D5A3B', '#5A3A26'],
  hairC: ['#1C1C1C', '#5A3A1E', '#A0652E', '#D9B36A', '#A8A8A8'],
  hair: ['short', 'buzz', 'curly', 'long', 'bald'],
  beard: ['none', 'stubble', 'full'],
  jacket: ['#2F5BFF', '#0B0D12', '#EB4A34', '#00A3A3', '#12853F', '#F2B33D'],
};
function avatar(l, size = 120) {
  l = Object.assign({ skin: 1, hairC: 0, hair: 'short', beard: 'none', jacket: '#2F5BFF' }, l || {});
  const sk = LOOK.skin[l.skin] || LOOK.skin[1], hc = LOOK.hairC[l.hairC] || LOOK.hairC[0];
  const hair = {
    short: `<path d="M30 46 Q30 18 60 18 Q90 18 90 46 Q84 34 60 32 Q38 32 30 46Z" fill="${hc}"/>`,
    buzz: `<path d="M32 44 Q32 22 60 22 Q88 22 88 44 Q80 36 60 35 Q40 36 32 44Z" fill="${hc}" opacity=".75"/>`,
    curly: `<g fill="${hc}"><circle cx="38" cy="34" r="11"/><circle cx="52" cy="25" r="12"/><circle cx="68" cy="25" r="12"/><circle cx="82" cy="34" r="11"/><circle cx="60" cy="30" r="10"/></g>`,
    long: `<path d="M28 70 Q22 20 60 18 Q98 20 92 70 L84 70 Q86 40 60 34 Q34 40 36 70Z" fill="${hc}"/>`,
    bald: '',
  }[l.hair] || '';
  const beard = l.beard === 'full' ? `<path d="M38 62 Q40 88 60 90 Q80 88 82 62 Q74 74 60 74 Q46 74 38 62Z" fill="${hc}"/>` : l.beard === 'stubble' ? `<path d="M40 64 Q42 84 60 86 Q78 84 80 64 Q72 74 60 74 Q48 74 40 64Z" fill="${hc}" opacity=".35"/>` : '';
  return `<svg class="av" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="58" fill="var(--soft)" stroke="var(--line)" stroke-width="2"/><path d="M18 120 Q20 92 60 90 Q100 92 102 120Z" fill="${l.jacket}" stroke="#0B0D12" stroke-width="3"/><path d="M52 90 L60 104 L68 90" fill="#fff" stroke="#0B0D12" stroke-width="2"/><rect x="52" y="74" width="16" height="18" fill="${sk}"/><ellipse cx="60" cy="54" rx="29" ry="33" fill="${sk}" stroke="#0B0D12" stroke-width="3"/>${beard}<circle cx="49" cy="54" r="3.2" fill="#0B0D12"/><circle cx="71" cy="54" r="3.2" fill="#0B0D12"/><path d="M52 70 Q60 74 68 70" fill="none" stroke="#0B0D12" stroke-width="2.6" stroke-linecap="round"/><path d="M43 46 L54 45 M66 45 L77 46" stroke="#0B0D12" stroke-width="2.6" stroke-linecap="round"/>${hair}<circle cx="60" cy="60" r="58" fill="none" stroke="#0B0D12" stroke-width="2.5"/></svg>`;
}
const NATION_CODE = { iberia: 'IB', nordic: 'ND', norway: 'NOR', colombia: 'COL', korea: 'KOR' };
const nationTile = (P, size = 96) => {
  const land = P.id === 'iberia' ? 'M27 21L44 14L62 21L75 35L69 48L78 62L69 77L55 84L45 73L32 69L25 54L18 43Z' : P.id === 'nordic' ? 'M48 13L62 18L66 31L61 43L70 54L62 65L66 77L52 88L41 79L47 67L39 56L45 45L39 33Z' : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${P.nationColor}"/><path d="${land}" fill="#111215" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="miter"/><text x="50" y="94" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-size="9" letter-spacing="1.5" fill="#111215">${NATION_CODE[P.id] || ''}</text></svg>`;
};
const SCOUT_LOOK = { local: { skin: 2, hairC: 4, hair: 'buzz', beard: 'full', jacket: '#0B0D12' }, youth: { skin: 0, hairC: 2, hair: 'long', beard: 'none', jacket: '#00A3A3' }, bargain: { skin: 3, hairC: 0, hair: 'curly', beard: 'stubble', jacket: '#F2B33D' } };
function toast(msg, kind) { toastEl.textContent = msg; toastEl.className = 'toast' + (kind ? ' ' + kind : ''); toastEl.hidden = false; clearTimeout(U.toastT); U.toastT = setTimeout(() => { toastEl.hidden = true; }, 2600); }
const uc = () => TL.userClub();
const potLabel = p => { const o = ovr(p); return p.pot > o + 1 ? `<span class="pot up">▲ ${p.pot}</span>` : p.age >= 30 ? `<span class="pot down">▼ ${p.pot}</span>` : `<span class="pot muted">– ${p.pot}</span>`; };
const moraleWord = m => m >= 85 ? 'High' : m >= 65 ? 'Good' : m >= 45 ? 'Low' : 'Unhappy';
const form = arr => `<span class="form">${arr.map(r => `<span class="${r}">${r}</span>`).join(' ')}</span>`;
const tierRow = i => { const t = S.league.tier; return i < 2 && t < 3 ? 'promo' : i >= 2 && i < 6 && t < 3 ? 'po' : i >= TL.safeLine() && t > 0 ? 'rel' : ''; };
const PAL_VARS = { primary: 'primary', 'on-primary': 'onPrimary', 'primary-press': 'primaryPress', secondary: 'secondary', 'on-secondary': 'onSecondary', good: 'good', 'on-good': 'onGood' };
function applyTheme() {
  const d = S ? (!S.started && S.options && S.options[0] ? { nation: S.nation, hometown: S.options[0].wid } : null) : U.draft;
  const pick = d && d.nation && d.hometown ? TL.clubPreview(d.nation, d.hometown).club : null;
  const r = document.documentElement.style, p = S && S.started && S.league ? TL.paletteFor(uc()) : pick ? TL.paletteFor(pick, d.nation) : null;
  for (const [k, f] of Object.entries(PAL_VARS)) p ? r.setProperty('--' + k, p[f]) : r.removeProperty('--' + k);
  [1, 2, 3].forEach(n => p ? r.setProperty('--threat-' + n, p.threats[n - 1].hex) : r.removeProperty('--threat-' + n));
  const nid = S ? S.nation : d && ['nation', 'hometown', 'manager'].includes(U.step) ? d.nation : null;
  nid ? r.setProperty('--nation', TL.NATIONS[nid].nationColor) : r.removeProperty('--nation');
}
const tierMark = t => `<span class="tiermark">${[0, 1, 2, 3].map(i => `<i class="${i <= t ? 'on' : ''}"></i>`).join('')}${esc(TL.tierName(t))}</span>`;

// ---------- people & personality ----------
const ASSIST = { iberia: 'Lola', italy: 'Gianna', nordic: 'Ingrid' };
const ASSIST_LOOK = { skin: 1, hairC: 1, hair: 'long', beard: 'none', jacket: '#7A3FE0' };
function seedOf(id) { let x = (id * 9301 + 49297) % 233280; return () => (x = (x * 9301 + 49297) % 233280) / 233280; }
function pLook(p, jacket) { const r = seedOf(p.id); return { skin: Math.floor(r() * 5), hairC: Math.floor(r() * 5), hair: LOOK.hair[Math.floor(r() * 5)], beard: p.age < 21 ? 'none' : LOOK.beard[Math.floor(r() * 3)], jacket: jacket || '#2F5BFF' }; }
const TRAITS = ['Hits it like a mule', 'Silky on the ball', 'Wins every tackle', 'Reads the game early', 'Finds the gaps'];
function trait(p) { const i = p.a.indexOf(Math.max(...p.a)); if (p.age <= 20 && p.pot - ovr(p) >= 10) return 'Raw, but could be special'; return TRAITS[i] + (p.age >= 31 ? ' · old head' : ''); }
const bossName = () => { const n = S.coach.name.trim(); return /^the /i.test(n) ? n.split(' ').slice(1).join(' ') : n.split(' ')[0]; };
const fullName = p => (p.fn ? TL.fullName(p.fn, p.n.split(' ').slice(1).join(' '), p.nat) : p.n);
const firstName = p => p.fn || p.n.split(' ').slice(-1)[0];
function personCard(p, role, roleColor, extra, act) {
  const [k1, k2] = p.club === S.clubId ? [uc().kit, uc().kit2] : TL.sellerKit(p);
  return `<button class="pc" data-act="${act || 'ownp'}" data-arg="${p.id}"><div class="band" style="background:${k1};border-bottom:6px solid ${k2 || k1}"><span class="face">${avatar(pLook(p, k1), 64)}</span><span class="ovrb">${kOvr(p)}</span>${known(p) ? `<span class="potb">${p.pot > ovr(p) ? "POT " + p.pot : "MAXED"}</span>` : '<span class="potb" style="background:var(--soft)">POT ?</span>'}</div><div class="body">${role ? `<span class="role" style="background:${roleColor}">${role}</span>` : ''}<div class="nm2">${esc(fullName(p))}${p.region ? `<span class="region-tag">${esc(p.region)}</span>` : ''}</div><div class="tr2">${p.pos} · ${p.age} · ${known(p) ? esc(trait(p)) : 'Not scouted yet'}</div>${extra || ''}</div></button>`;
}
function screenH(title, tab, color) { if (U._noH) return ''; return `<div class="screen-h"><span class="badge2" style="background:${color}">${icon(tab, 22)}</span><h1 class="display">${title}</h1></div>`; }
function assistant(text) { return `<p class="line-note">${text}</p>`; }   // one plain line: no avatar bubble
function assistantLine() {
  const boss = esc(bossName());
  const st = TL.standings(), pos = TL.position(), me = st[pos - 1], tier = S.league.tier;
  if (!S.welcomed) return `Welcome, ${boss}. The last manager lasted eight games and left us ${TL.ord(pos)}. Keep us up first, then we climb. I'll keep things short.`;
  const lines = [];
  const L = TL.safeLine(), safe = st[L - 1], drop = st[L];
  if (pos > L) { const g = safe.pts - me.pts; lines.push(g <= 0 ? `We're in the bottom three but level with the teams above. One win changes everything.` : `We're in the bottom three, ${g} ${g === 1 ? 'point' : 'points'} from safety. We need results.`); }
  else if (pos <= 2 && tier < 3) lines.push(`We're ${TL.ord(pos)}. That's a promotion spot, ${boss}!`);
  else if (pos <= 6 && tier < 3) lines.push(`${TL.ord(pos)} and in the play-off places. ${st[1].pts - me.pts} ${st[1].pts - me.pts === 1 ? 'point' : 'points'} off automatic promotion.`);
  else if (tier === 0) { const g = st[5].pts - me.pts; lines.push(`${TL.ord(pos)} right now, ${g} ${g === 1 ? 'point' : 'points'} off the play-offs.`); }
  else lines.push(`${TL.ord(pos)} right now, ${me.pts - drop.pts} ${me.pts - drop.pts === 1 ? 'point' : 'points'} clear of the drop.`);
  const fx = TL.weekFixture();
  if (fx) { const opp = TL.clubById(fx[0] === S.clubId ? fx[1] : fx[0]); const d = TL.stars(opp) - TL.stars(uc(), S.lineup); lines.push(d > .4 ? `${esc(opp.name)} are better than us on paper. Be brave with your chances.` : d < -.4 ? `We should beat ${esc(opp.name)}. No slip-ups.` : `${esc(opp.name)} next. Even game.`); }
  const g = (S.board.goals || []).find(x => !x.done && S.week >= x.week - 3 && TL.position() > x.n); if (g) lines.unshift(`Board wants us ${TL.ord(g.n)} or higher by week ${g.week}. ${g.season ? 'Miss it and you\'re gone.' : 'Don\'t let them down.'}`);
  if (S.reportReady) lines.push(`Scout report's in. Check the Scout tab.`);
  else if (S.newProspects) lines.push(`${esc(S.scout.name.split(' ')[0])} is back with ${S.newProspects} ${S.newProspects === 1 ? 'player' : 'players'} for you.`);
  else if ((S.offers || []).length) lines.push(`A club's asking about one of ours. It's in the Office, no rush.`);
  return lines.slice(0, 2).join(' ');
}
// tiers have no colours of their own (DESIGN.md §2.9): tier UI uses the nation colour, secondary bands use the club secondary
const TIERPAL = [0, 1, 2, 3].map(() => ({ c: 'var(--nation)', c2: 'var(--secondary)', fg: '#000000', fg2: 'var(--on-secondary)' }));
const TIER_COL = TIERPAL.map(t => t.c);
function climbPath() {
  const P = TL.NATIONS[S.nation], t = S.league.tier;
  return `<div class="path">${P.tiers.map((n, i) => `<div class="stone${i > t ? ' off' : ''}${i === t ? ' here' : ''}" style="background:${TIERPAL[i].c};color:${TIERPAL[i].fg}">${esc(n)}</div>`).join('')}</div>`;
}
function standingCard() {
  const st = TL.standings(), pos = TL.position(), i = pos - 1, me = st[i], tier = S.league.tier;
  let line;
  const L = TL.safeLine();
  if (tier > 0 && pos > L) line = `${st[L - 1].pts - me.pts} pts from safety`;
  else if (pos <= 2 && tier < 3) line = 'Promotion spot';
  else if (pos <= 6 && tier < 3) line = 'Play-off spot';
  else line = tier < 3 ? `${st[5].pts - me.pts} pts off the play-offs` : `${me.pts - st[L].pts} pts clear of the drop`;
  if (tier === 0 && pos > L) line = `${st[L - 1].pts - me.pts} pts off ${TL.ord(L)} · board wants us higher`;
  const rows = [i - 1, i, i + 1].filter(k => k >= 0 && k < st.length).map(k => `<tr class="${k === i ? 'me' : ''}"><td class="num">${k + 1}</td><td class="club">${esc(st[k].c.name)}</td><td><b>${st[k].pts}</b></td></tr>`).join('');
  return `<section class="card stripe" style="--sc:${TIER_COL[tier]}"><div class="standing"><div class="bignum">${pos}<span style="font-size:24px">${TL.ord(pos).replace(/\d+/, '')}</span></div><div><b>${esc(TL.tierName())}</b><div class="muted" style="font-size:13px;margin-top:3px">${line}</div></div></div><table class="lt" style="margin-top:8px"><tbody>${rows}</tbody></table><button class="back" style="margin-top:6px" data-act="tab" data-arg="career">Full table ›</button></section>`;
}


// ---------- first-season tutorial ----------
const TUT = [
  { tab: 'hub', sel: '.programme', text: () => `Your matchday programme. It changes every week: derby week, deadline day, the run-in.` },
  { tab: 'hub', sel: '.bcast', text: () => `Next match. Pick Watch, Big moments or Quick sim. Watching earns the most XP.` },
  { tab: 'hub', sel: '.qa', text: () => `Everything you need this week, one tap away. Your to-dos sit just above.` },
  { tab: 'squad', sel: '.pitchwrap', text: () => `Your team. Tap a shirt, then another, to swap.`, todo: 'Swap two players', cond: () => S._tutSwapped },
  { tab: 'squad', sel: '.people', text: () => `Gold POT badge = how good a player could become. Each has a personality too. Leader lifts the squad, Hothead gets booked, Joker keeps spirits up, Quiet type shrugs off defeats. Tap "Personalities?" for all eight.` },
  { tab: 'squad', sel: '.impact', text: () => `Every change moves this panel. Try a formation and watch the win %.` },
  { tab: 'scout', sel: '.scoutcard', text: () => `${esc(S.scout.name.split(' ')[0])}, our scout. Pick what we need, send them out, open the pack when they're back.`, todo: 'Send your scout out', cond: () => !!(S.scout.job || (S.prospects || []).length) },
  { tab: 'market', sel: '.mtabs', text: () => `Scout picks, hot prospects, your shortlist, everyone. "?" means not scouted: tap Scout, then Bid.` },
  { tab: 'office', sel: '.wagebar', text: () => `Money and contracts. Offers for our players wait here. Ignore them if you like.` },
  { tab: 'hub', sel: '.coachchip', text: () => `That's you: coach rating and title. Win to climb from Nobody to Elite. Tap it for your career.` },
  { tab: 'hub', sel: '[data-act=kickoff], [data-act=advance]', text: () => `Matches: 0 to 3 big chances. Shoot or pass, then swipe toward the goal: direction aims, speed is power, curve your swipe to bend it. Let's go, ${esc(bossName())}.`, last: true },
];
function tutActive() { return false && S && S.started && typeof S.tut === 'number' && S.tut < TUT.length && !S.match && !U.result && !S.end && !S.seasonOver && !S.sacked; }
function renderTut() {
  let box = document.getElementById('tut');
  document.querySelectorAll('.tut-hl').forEach(el => el.classList.remove('tut-hl'));
  if (!tutActive() || (U.modal && U.modal.type === 'level')) { if (box) box.innerHTML = ''; document.documentElement.style.removeProperty('--tutpad'); return; }
  const st = TUT[S.tut];
  if (U.tab !== st.tab || U.player) { box.innerHTML = `<div class="tutcard" role="dialog" aria-label="Tutorial"><div class="top3">${avatar(S.coach.look, 40)}<p style="flex:1">Let's get back to the tour.</p></div><div class="tutbtns"><button class="btn" data-act="tutskip">Skip tour</button><button class="btn primary" data-act="tutgo">Back to the tour</button></div></div>`; return; }
  const done = st.cond ? st.cond() : true;
  box.innerHTML = `<div class="tutcard" role="dialog" aria-label="Tutorial"><div class="top3">${avatar(S.coach.look, 48)}<div style="flex:1"><div class="who"><span>Quick tour</span><span class="tutdots">${TUT.map((_, i) => `<i class="${i <= S.tut ? 'on' : ''}"></i>`).join('')}</span></div><p>${st.text()}</p></div></div>
    ${st.todo ? `<div class="todo${done ? ' ok' : ''}">${done ? '✓ ' : 'Try it: '}${st.todo}</div>` : ''}
    <div class="tutbtns"><button class="btn" data-act="tutskip">Skip tour</button><button class="btn primary" data-act="tutnext" ${st.todo && !done ? 'aria-describedby="tutwait"' : ''}>${st.last ? "Let's play" : st.todo && !done ? 'Skip this step' : 'Next'}</button></div></div>`;
  document.documentElement.style.setProperty('--tutpad', '230px');
  const target = document.querySelector(st.sel);
  if (target) { target.classList.add('tut-hl'); if (!U._tutScrolled || U._tutScrolled !== S.tut) { U._tutScrolled = S.tut; target.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); } }
}

// ---------- achievements, reveals, stars ----------
const ACH = [
  ['first_win', 'First win', 'Win a match as coach', 20], ['first_goal', 'Clinical', 'Score from one of your chances', 15], ['top_corner', 'Top bins', 'Score in a top corner', 20],
  ['first_scout', 'Eyes everywhere', 'Open your first scout report', 15], ['rare_find', 'Hidden gem', 'Scout an Epic or Legendary player', 30], ['first_sign', 'Done deal', 'Sign your first player', 20],
  ['wonderkid', 'Future star', 'Sign a player 21 or under with 75+ potential', 30], ['clean_sheet', 'Brick wall', 'Keep a clean sheet', 15], ['streak3', 'On fire', 'Win three in a row', 30],
  ['escape', 'Breathing room', 'Climb out of the bottom three', 25], ['top6', 'Play-off push', 'Reach the top six', 30], ['profit', 'Sold high', 'Sell a player for more than you paid', 20],
  ['level3', 'Known name', 'Reach coach rating 10', 25], ['promoted', 'Out of the mud', 'Win promotion', 100], ['champion', 'Champions', 'Win a league title', 120],
  ['hattrick', 'Hat-trick hero', 'One player scores three in a match', 40], ['comeback', 'Never in doubt', 'Win after going behind', 35], ['five', 'Goal fest', 'Score five in a match', 30],
  ['unbeaten5', 'Unbeatable', 'Go five league games unbeaten', 35], ['tenwins', 'Double digits', 'Win ten league games in a season', 50], ['giant', 'Giant killer', 'Beat a team rated a star above you', 40],
  ['curler', 'Bend it', 'Score a curler from your chance', 25], ['screamer', 'Screamer', 'Score a screamer from your chance', 25], ['bigsave', 'The wall', 'Save their big chance', 20],
  ['hotsign', 'Hot property', 'Sign a hot prospect', 35], ['legend_find', 'Unicorn', 'Scout a Legendary player', 60], ['maxed', 'Finished product', 'Train a player to his potential', 30],
  ['doubleup', 'Wheeler-dealer', 'Sell a player for double what you paid', 40], ['abroad', 'Passport stamped', 'Take a job in another country', 50], ['loyal', 'One-club coach', 'Start a third season at the same club', 40],
  ['secondscout', 'Scouting network', 'Unlock your second scout', 50], ['farpost', 'Inside the post', 'Score within 30 cm of a post', 25], ['longrange', 'From distance', 'Score from the edge of the box', 30],
  ['green_band', 'In the band', 'Hit a PERFECT strike', 15], ['rocket', 'Rocket', 'Score with a power shot', 25], ['dink', 'Dinked it', 'Score with a chip', 25],
  ['perfect_hat', 'Perfect hat-trick', 'Score three PERFECT strikes in one match', 60], ['post_rattler', 'Woodwork', 'Hit the post or bar three times in a season', 15],
];
function award(id) {
  S.ach = S.ach || {}; if (S.ach[id]) return;
  const a = ACH.find(x => x[0] === id); if (!a) return;
  S.ach[id] = S.season + ':' + S.week; TL.gainXp(a[3]); S.coach.rep = Math.min(100, Math.round((S.coach.rep + .5) * 10) / 10);
}
function showAch() {
  if (U.achShowing || !(U.achQ || []).length) return;
  const a = U.achQ.shift(), el = document.getElementById('ach'); if (!el) return;
  U.achShowing = true; SFX.ach();
  el.innerHTML = `<div class="achpop" role="status"><div><div class="label">Achievement unlocked</div><b>${esc(a[1])}</b><div style="font-size:12px;font-weight:600">${esc(a[2])}</div></div><span class="xpb">+${a[3]} XP</span></div>`;
  setTimeout(() => { el.innerHTML = ''; U.achShowing = false; showAch(); }, 2800);
}
const RCOL = { Common: '#A3A9B8', Rare: '#2F5BFF', Epic: '#7A3FE0', Legendary: '#C8A04B' };
function newFinds() { return (S.prospects || []).filter(p => !p.revealed && p.club !== S.clubId); }
function revealSheet() {
  const md = U.modal, ps = md.ids.map(id => TL.anyPlayer(id)).filter(Boolean), all = md.flipped.length >= ps.length;
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="rvh"><div class="sheet stack" style="max-width:640px"><div class="label">${esc(S.scout.name.split(' ')[0])} is back</div><h3 class="display" id="rvh">Scout report</h3><p class="muted" style="margin:0">Tap each card to see who we found.</p>
  <div class="revealgrid">${ps.map((p, i) => { const r = TL.rarity(p), f = md.flipped.includes(i); return `<button class="rcard r-${r}${f ? ' flip' : ''}" data-act="flip" data-arg="${i}" aria-label="${f ? esc(fullName(p)) + ', ' + r : 'Hidden card ' + (i + 1)}"><div class="inner"><div class="face2 back2">?</div><div class="face2 front2"><span class="rbadge">${r}</span>${avatar(pLook(p, TL.sellerKit(p)[0]), 64)}<b style="font:800 14px/1.2 Archivo,sans-serif">${esc(fullName(p))}</b><span style="font:600 12px/1.3 Archivo,sans-serif;color:var(--muted)">${p.pos} · ${p.age} · ${ovr(p)} → ${p.pot}</span>${p.tag ? `<span style="font:800 11px/1.2 Archivo,sans-serif;color:var(--rc)">${esc(p.tag)}</span>` : ''}</div></div></button>`; }).join('')}</div>
  <button class="btn primary big" data-act="revealdone" ${all ? '' : 'disabled'}>${all ? 'Add to prospects' : 'Flip them all'}</button></div></div>`;
}
function signedSheet() {   // the deal summary: what you did and how good a deal it was
  const l = (S.ledger || [])[0]; if (!l) return '';
  const p = TL.anyPlayer(l.pid) || {}, r = l.rating;
  const head = l.t === 'in' ? `${esc(l.n)} joins` : l.t === 'out' ? `${esc(l.n)} leaves for ${esc(l.to)}` : `${esc(l.n)} stays`;
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="sgh"><div class="sheet stack"><span class="label">${l.t === 'in' ? 'Deal done' : l.t === 'out' ? 'Sold' : 'Contract signed'}</span><h2 class="h-screen" id="sgh">${head}</h2>
    ${r ? `<div class="verdictbox">${dealGrade(r)}<div><b>${esc(r.word)}</b><ul>${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div></div>` : ''}
    <dl class="kv">${l.t !== 'renew' ? `<dt>Fee</dt><dd class="num">${l.fee ? fmtM(l.fee) : 'None'}</dd>` : ''}${l.wage ? `<dt>Wages</dt><dd class="num">${fmtW(l.wage)}/wk</dd>` : ''}${l.years ? `<dt>Contract</dt><dd class="num">${l.years} ${l.years === 1 ? 'year' : 'years'}</dd>` : ''}<dt>Budget now</dt><dd class="num">${fmtM(S.budget)}</dd><dt>Wage room now</dt><dd class="num">${fmtW(TL.wageRoom())}/wk</dd></dl>
    ${l.t === 'in' ? `<p class="line-note">${p.pos || ''}, ${p.age || ''}. Put him in the XI from Squad.</p>` : ''}
    <button class="btn primary" data-act="closemodal">Done</button></div></div>`;
}
function starLine() {
  const st = S.stars || []; if (!st.length) return null;
  const k = (S.week + S.season * 3) % st.length, s = st[k], P = TL.NATIONS[S.nation];
  const pw = { FWD: 'striker', MID: 'midfielder', DEF: 'defender', GK: 'keeper' }[s.pos];
  const lines = [`${s.nick} scored twice for ${s.club} at the weekend.`, `${s.nick} was named player of the week in ${P.tiers[3]}.`, `Rumour: ${s.club} want to tie ${s.nick} down to a new deal.`, `${s.nick} says he started out on a muddy pitch just like ours.`, `${s.nick} is the best ${pw} in the ${P.name} game, rated ${s.ovr}.`];
  return { s, text: lines[(S.week + S.season) % lines.length] };
}
const starLook = s => pLook({ id: 900 + parseInt(s.id.slice(1)) * 37, age: s.age }, '#C8A04B');
function starCard(compact) {
  const sl = starLine(); if (!sl) return '';
  const s = sl.s;
  return `<button class="starcard" data-act="tab" data-arg="career">${avatar(starLook(s), compact ? 48 : 60)}<div style="min-width:0"><div class="label" style="color:rgba(11,13,18,.7)">Star watch · ${esc(TL.NATIONS[S.nation].tiers[3])}</div><div class="nick">${esc(s.nick)}</div><div style="font:600 13px/1.35 Archivo,sans-serif">${esc(sl.text)}</div></div><span class="ovrb">${s.ovr}</span></button>`;
}
// ---------- impact: what your choices do ----------
const TAC_HINT = { press: ['+Defence, −Attack', 'No change', '+Control, tires after 60\''], width: ['+Defence', 'No change', '+Attack, −Defence'], tempo: ['+Control', 'No change', '+Attack, −Control'] };
function nextOpp() { const fx = TL.weekFixture(); if (!fx) return null; const home = fx[0] === S.clubId; return { opp: TL.clubById(home ? fx[1] : fx[0]), home }; }
function impactPanel(lineup, title) {
  const n = nextOpp(); if (!n) return '';
  const pv = TL.preview(n.opp.id, null, null, lineup, n.home);
  const edge = d => d >= 4 ? '<span class="edge e2">▲▲</span>' : d >= 1.5 ? '<span class="edge e1">▲</span>' : d > -1.5 ? '<span class="edge e0">=</span>' : d > -4 ? '<span class="edge em1">▼</span>' : '<span class="edge em2">▼▼</span>';
  const r = v => Math.round(v);
  const [vt, vc] = verdict(pv);
  const ch = pv.expCh < 1 ? 'Few' : pv.expCh < 1.8 ? 'Some' : 'Plenty';
  return `<section class="card stripe impact" style="--sc:var(--purple)"><div class="sec-h" style="margin:0"><h2>${title || 'vs ' + esc(n.opp.name)}</h2><span class="label">${n.home ? 'Home' : 'Away'}</span></div>
    <table class="lt imtable"><thead><tr><th class="club" scope="col"><span class="sr-only">Area</span></th><th scope="col">Us</th><th scope="col">Them</th><th scope="col">Edge</th></tr></thead><tbody>
    <tr><td class="club">Attack<small>vs their defence</small></td><td><b class="num2">${r(pv.me.A)}</b></td><td><b class="num2">${r(pv.them.D)}</b></td><td>${edge(pv.me.A - pv.them.D)}</td></tr>
    <tr><td class="club">Control<small>midfield battle</small></td><td><b class="num2">${r(pv.me.M)}</b></td><td><b class="num2">${r(pv.them.M)}</b></td><td>${edge(pv.me.M - pv.them.M)}</td></tr>
    <tr><td class="club">Defence<small>vs their attack</small></td><td><b class="num2">${r(pv.me.D)}</b></td><td><b class="num2">${r(pv.them.A)}</b></td><td>${edge(pv.me.D - pv.them.A)}</td></tr></tbody></table>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="verdict" style="border-left-color:${vc}">${vt}</span><span class="hint" style="margin:0">Big chances: ${ch.toLowerCase()}</span></div></section>`;
}

function winPct(lineup) { return winScore(lineup); }

function statusStrip() {
  const wi = TL.windowInfo(), nT = todos().length;
  return `<div class="status" aria-label="Status"><button class="s todo" data-act="tab" data-arg="todo">To-do <span class="num">${nT}</span></button><button class="s xp" data-act="xpshop"><span class="num">${S.coach.bank || 0}</span> XP</button><span class="s">MD ${Math.min(S.week, TL.WEEKS)}/${TL.WEEKS}</span><span class="s" style="${wi.open && wi.left === 1 ? 'background:var(--loss);border-color:var(--black);color:#0B0D12' : wi.open ? 'background:var(--good);color:var(--on-good);border-color:#0B5E2A;color:#0B3A1C' : ''}">${wi.open ? 'Window open · ' + wi.left + (wi.left === 1 ? ' wk' : ' wks') : 'Window shut' + (wi.opens ? ' · opens in ' + wi.opens + ' wk' + (wi.opens === 1 ? '' : 's') : '')}</span></div>`;
}

// ---------- knowledge, vibes, profiles ----------
const PERS_TXT = { Leader: 'Organises everyone. Lifts the dressing room.', Grafter: 'Runs all day. Never complains.', Showman: 'Lives for big moments and highlight reels.', Joker: 'Keeps the mood light. Good for morale.', Professional: 'Trains right, eats right, never late.', Hothead: 'Passionate. Sometimes too passionate.', 'Quiet type': 'Says little. Does his job.', Dreamer: 'Talks about the summit every single day.' };
const PERS_LIST = Object.keys(PERS_TXT);
const persOf = p => p.pers || PERS_LIST[p.id % PERS_LIST.length];
const homeOf = p => p.home || TL.NATIONS[S.nation].towns[p.id % TL.NATIONS[S.nation].towns.length];
const footOf = p => p.foot || (p.id % 4 === 0 ? 'Left' : 'Right');
const known = p => TL.isKnown(p);
const kOvr = p => known(p) ? ovr(p) : '?';
function vibe(v) { return v < .2 ? ['Long shot', 1] : v < .33 ? ['Tough', 2] : v < .47 ? ['Decent', 3] : v < .6 ? ['Good', 4] : ['Great', 5]; }
function pips(n, col) { return `<span class="pips" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i style="${i <= n ? 'background:' + (col || 'var(--lime)') + ';border-color:' + (col || 'var(--lime)') : ''}"></i>`).join('')}</span>`; }
function verdict(pv) { const d = pv.w - pv.l; return d > .3 ? ['Favourites', 'var(--turf)'] : d > .1 ? ['Slight favourites', 'var(--lime)'] : d > -.1 ? ['Even game', 'var(--amber)'] : d > -.3 ? ['Underdogs', '#FF9A5C'] : ['Big underdogs', 'var(--signal)']; }
function winScore(lineup) { const n = nextOpp(); if (!n) return null; const pv = TL.preview(n.opp.id, null, null, lineup, n.home); return pv.w - pv.l; }
function oddsToast(b, a, prefix) { if (b == null || a == null || Math.abs(a - b) < .005) return; toast((prefix ? prefix + ' · ' : '') + (a > b ? 'Odds look better ▲' : 'Odds look worse ▼'), a > b ? 'good' : 'bad'); }


function moneySplit() {
  const room = Math.max(0, TL.wageRoom()), roomK = room * 40 / 1000, budK = S.budget * 1000, pool = Math.max(1, Math.round(budK + roomK));
  const v = U.splitV != null ? U.splitV : Math.round(roomK);
  const tb = (pool - v) / 1000, wr = v * 1000 / 40;
  return `<div style="border-top:1.5px solid var(--line);padding-top:12px"><div class="moodline" style="margin-bottom:6px"><b>Split your money</b><span class="label">Slide to move it</span></div>
  <div class="split2"><span style="width:${(pool - v) / pool * 100}%;background:var(--teal)">${(pool - v) / pool > .18 ? 'Transfers ' + fmtM(tb) : ''}</span><span style="width:${v / pool * 100}%;background:var(--pink)">${v / pool > .18 ? 'Wages ' + fmtW(wr) + '/wk' : ''}</span></div>
  <input id="split" class="slider" type="range" min="0" max="${pool}" step="${Math.max(1, Math.round(pool / 100))}" value="${v}" aria-label="Money for wages">
  <div class="moodline" style="font:700 13px/1.3 Archivo,sans-serif"><span>Buy players: <b>${fmtM(tb)}</b></span><span>Pay players: <b>${fmtW(wr)}/wk</b></span></div>
  <div class="hint">Every ${fmtM(.04)} of transfer money pays ${fmtW(1000)} a week in wages.</div>${U.splitV != null && U.splitV !== Math.round(roomK) ? `<button class="btn primary" style="width:100%;margin-top:8px" data-act="splitok">Lock it in</button>` : ''}</div>`;
}
function boardCard() {
  const gs = (S.board && S.board.goals) || []; if (!gs.length) return '';
  const pos = TL.position();
  return `<section class="card stripe" style="--sc:var(--signal)"><div class="sec-h" style="margin-top:0"><h2>Board expectations</h2><span class="label">Confidence ${S.board.conf}%</span></div>${gs.map(g => { const ok = pos <= g.n, st = g.done ? (g.met ? ['✓', 'var(--turf)'] : ['✗', 'var(--signal)']) : ok ? ['•', 'var(--lime)'] : ['!', 'var(--amber)']; return `<div class="goalrow"><span class="gico" style="background:${st[1]}">${st[0]}</span><div style="flex:1"><b style="font:800 14px/1.3 Archivo,sans-serif">${esc(g.text)}</b><div class="hint" style="margin-top:2px">${g.done ? (g.met ? 'Done. Board happy.' : 'Missed. ' + g.penalty + '.') : 'Now ' + TL.ord(pos) + ' · ' + (ok ? 'on track' : 'at risk') + ' · miss it: <b style="color:var(--signal)">' + g.penalty.toLowerCase() + '</b>'}</div></div></div>`; }).join('')}</section>`;
}


// ---------- negotiation chat with the other club ----------
const pickL = (arr, k) => arr[Math.abs(k) % arr.length];
function negoLines(o, p) {
  const fn = firstName(p);
  return {
    open: [`We like ${fn}. ${fmtM(o.open || o.fee)} on the table. Quick answer would be nice.`, `${fmtM(o.open || o.fee)} for ${fn}. Fair money for a player at your level.`, `Straight to it: ${fmtM(o.open || o.fee)} for ${fn}. Interested?`],
    you: a => [`We want ${a} for him.`, `${a}. He's worth every cent.`, `Make it ${a} and we've got a deal.`, `${a} or he stays.`],
    agree: f => [`Fine. ${f}. You drive a hard bargain.`, `Deal at ${f}. Shake on it?`, `Alright, ${f}. Don't tell my chairman.`],
    counter: f => [`That's steep. Best I can do is ${f}.`, `Come on, meet me halfway: ${f}.`, `My board won't go there. ${f}, final-ish.`],
    walk: [`Forget it. We'll look elsewhere.`, `You're dreaming. We're out.`, `Not a chance. Good luck selling him.`],
    low: [`That's less than we offered... you sure?`, `Ha. Keep your money, we'll pay what we said.`],
  };
}
function negoSheet() {
  const md = U.modal, o = (S.offers || []).find(x => x.id === md.id), p = o && TL.playerById(o.pid);
  if (!o || !p) { const last = md.log[md.log.length - 1]; return `<div class="overlay" role="dialog" aria-modal="true"><div class="sheet nego"><div class="chatlog">${md.log.map(m => `<div class="msg ${m.w}">${m.t}</div>`).join('')}</div><button class="btn primary big" data-act="closemodal">Done</button></div></div>`; }
  const clubC = TL.S.league.clubs.find(c => c.name === o.from);
  const dLook = { skin: o.dseed % 5, hairC: (o.dseed >> 2) % 5, hair: ['short', 'buzz', 'bald', 'curly', 'long'][(o.dseed >> 3) % 5], beard: ['none', 'stubble', 'full'][(o.dseed >> 1) % 3], jacket: clubC ? clubC.kit : '#0B0D12' };
  const step = v => v < .05 ? .001 : v < .2 ? .005 : v < 1 ? .025 : .1;
  const q = f => Math.round(f * 1000) / 1000;
  const ask = md.ask;
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="ngh"><div class="sheet nego">
    <div class="who2">${avatar(dLook, 52)}<div style="flex:1;min-width:0"><b id="ngh" style="font:800 16px/1.2 Archivo,sans-serif;display:block">${esc(o.dir || 'Sporting director')}</b><span class="hint" style="margin:0">Sporting director · ${esc(o.from)}</span></div></div>
    <div class="moodline" style="background:var(--soft);padding:8px 12px"><span style="display:flex;gap:8px;align-items:center">${avatar(pLook(p, uc().kit), 30)}<b style="font:800 13px/1.2 Archivo,sans-serif">${esc(fullName(p))}</b></span><span class="label">On the table <b style="color:var(--text);font-size:14px">${fmtM(o.fee)}</b></span></div>
    <div class="chatlog" id="chatlog">${md.log.map(m => `<div class="msg ${m.w}">${m.t}</div>`).join('')}${md.typing ? '<div class="typing" aria-label="typing"><i></i><i></i><i></i></div>' : ''}</div>
    ${md.typing ? '' : o.agreed ? `<div class="replies"><button class="reply go" data-act="ngaccept">Shake on it · ${fmtM(o.fee)}</button><button class="reply no" data-act="ngwalk">Actually, no</button></div>` : `
    <div class="replies"><button class="reply" data-act="ngask" data-arg="${q(o.fee * 1.1)}">Ask ${fmtM(q(o.fee * 1.1))}</button><button class="reply" data-act="ngask" data-arg="${q(o.fee * 1.25)}">Ask ${fmtM(q(o.fee * 1.25))}</button><button class="reply" data-act="ngask" data-arg="${q(o.fee * 1.5)}">Cheeky ${fmtM(q(o.fee * 1.5))}</button></div>
    <div style="display:grid;grid-template-columns:44px 1fr 44px auto;gap:8px;align-items:center"><button class="minibtn" style="height:44px;font-size:20px" data-act="ngstep" data-arg="-${step(ask)}" aria-label="Lower">−</button><div class="display" style="text-align:center;font-size:26px">${fmtM(ask)}</div><button class="minibtn" style="height:44px;font-size:20px" data-act="ngstep" data-arg="${step(ask)}" aria-label="Higher">+</button><button class="btn primary" style="height:44px" data-act="ngask" data-arg="${ask}">Send</button></div>
    <div class="replies"><button class="reply go" data-act="ngaccept">Accept ${fmtM(o.fee)}</button><button class="reply no" data-act="ngwalk">No deal</button></div>
    <div class="hint" style="margin:0">Their mood drops each time you push. Push too far and they walk.</div>`}
  </div></div>`;
}
function negoSay(ask) {
  const md = U.modal, o = S.offers.find(x => x.id === md.id), p = o && TL.playerById(o.pid); if (!o || !p || md.typing) return;
  const L = negoLines(o, p), k = md.log.length;
  md.log.push({ w: 'you', t: pickL(L.you(`<b>${fmtM(ask)}</b>`), k) });
  md.typing = true; ov.innerHTML = negoSheet(); SFX.tap(); scrollChat();
  setTimeout(() => {
    const r = TL.counterOffer(md.id, ask); md.typing = false;
    if (r.kind === 'agree') { md.log.push({ w: 'them', t: pickL(L.agree(`<b>${fmtM(r.fee)}</b>`), k) }); SFX.cash(); }
    else if (r.kind === 'counter') { md.log.push({ w: 'them', t: pickL(L.counter(`<b>${fmtM(r.fee)}</b>`), k) }); md.ask = Math.round(r.fee * 1.06 * 1000) / 1000; SFX.flip(); }
    else if (r.kind === 'walk') { md.log.push({ w: 'them', t: pickL(L.walk, k) }); md.log.push({ w: 'sys', t: 'They walked away. ' + esc(fullName(p)) + ' stays.' }); SFX.lose(); }
    else md.log.push({ w: 'them', t: pickL(L.low, k) });
    ov.innerHTML = negoSheet(); scrollChat(); Store.save();
  }, reduced() ? 150 : 900);
}
function scrollChat() { const c = document.getElementById('chatlog'); if (c) c.scrollTop = c.scrollHeight; }


const POSBEST = { GK: 2, DEF: 2, MID: 4, FWD: 0 };
function xpShop() {
  const bank = S.coach.bank || 0, c = uc();
  const sugg = c.players.filter(p => !p.loan && ovr(p) < p.pot).sort((a, b) => (b.pot - ovr(b)) - (a.pot - ovr(a)) || ovr(b) - ovr(a)).slice(0, 6);
  const btn = (act, arg, cost, label) => `<button class="minibtn" data-act="${act}" data-arg="${arg}" ${bank < cost ? 'disabled' : ''} style="${bank >= cost ? 'background:var(--gold);border-color:var(--black);color:var(--black)' : ''}">${label} · ${cost} XP</button>`;
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="xph"><div class="sheet stack">
    <div class="xpbig"><div style="flex:1"><div class="label" style="color:rgba(11,13,18,.7)">XP to spend</div><div class="display" id="xph">${bank} XP</div></div><button class="btn" data-act="closemodal" style="height:40px">Close</button></div>
    <div class="hint" style="margin:0">XP is your currency. Earn it by winning (+25), scoring (+4 each), clean sheets, board targets and trophies. Spend it on players, scouts and your own coaching skills.</div>
    <section><div class="sec-h"><h2>Train a player</h2><button class="back" data-act="xptosquad">All players ›</button></div>${sugg.map(p => { const i = POSBEST[p.pos], cost = TL.trainCost(p, i); return `<div class="xprow">${avatar(pLook(p, c.kit), 40)}<div style="flex:1;min-width:0"><b style="font:800 14px/1.2 Archivo,sans-serif">${esc(fullName(p))}</b>${TL.trainDiscount(p) ? '<span class="disc">−35%</span>' : ''}<div class="hint" style="margin:2px 0 0">${p.pos} · ${ovr(p)} → could reach ${p.pot} · ${TL.ATTR[i]} ${p.a[i]}</div></div>${btn('xptrain', p.id + ':' + i, cost, '+1')}</div>`; }).join('') || '<div class="empty">Everyone has hit their potential.</div>'}</section>
    <section><div class="sec-h"><h2>Boosts</h2></div>
      <div class="xprow">${avatar(SCOUT_LOOK[S.scout.id] || SCOUT_LOOK.local, 40)}<div style="flex:1"><b style="font:800 14px/1.2 Archivo,sans-serif">Train your scout</b><div class="hint" style="margin:2px 0 0">${S.scout.stars}★ → ${Math.min(5, S.scout.stars + 1)}★ · faster, better finds${S.scout.stars < 3 ? ', 3★ can travel abroad' : ''}</div></div>${S.scout.stars >= 5 ? '<span class="label">Maxed</span>' : btn('scoutxp', '', TL.scoutUpgradeCost(), '+1★')}</div>
      ${S.scout2 ? `<div class="xprow">${avatar(SCOUT_LOOK[S.scout2.id] || SCOUT_LOOK.local, 40)}<div style="flex:1"><b style="font:800 14px/1.2 Archivo,sans-serif">Train ${esc(S.scout2.name.split(' ')[0])}</b><div class="hint" style="margin:2px 0 0">${S.scout2.stars}★ → ${Math.min(5, S.scout2.stars + 1)}★</div></div>${S.scout2.stars >= 5 ? '<span class="label">Maxed</span>' : btn('scoutxp', '1', TL.scoutUpgradeCost(1), '+1★')}</div>` : `<div class="xprow"><div style="flex:1"><b style="font:800 14px/1.2 Archivo,sans-serif">Second scout</b><div class="hint" style="margin:2px 0 0">Unlocks at coach rating ${TL.SCOUT2_REP} · you're ${TL.coachRating()}</div></div></div>`}
      <div class="xprow"><div style="flex:1"><b style="font:800 14px/1.2 Archivo,sans-serif">Team talk</b><div class="hint" style="margin:2px 0 0">Whole squad morale up. Happier players play better.</div></div>${btn('xpmorale', '', 40, 'Boost')}</div>
      <div class="xprow"><div style="flex:1"><b style="font:800 14px/1.2 Archivo,sans-serif">Charm the board</b><div class="hint" style="margin:2px 0 0">Board confidence +10%. Buys you time.</div></div>${btn('xpboard', '', 60, '+10%')}</div></section>
  </div></div>`;
}


function potBadge(p) { if (!known(p)) return '<span class="potpill unk">POT ?</span>'; const g = p.pot - ovr(p); return g > 0 ? `<span class="potpill">POT ${p.pot} · +${g}</span>` : `<span class="potpill max">POT ${p.pot} · maxed</span>`; }
const PERS_FX = { Leader: 'In the XI, lifts the whole squad\'s morale after every match.', Grafter: 'Tires about a third slower.', Showman: 'Extra shot power when he takes a big chance.', Joker: 'Squad morale never sinks below Low while he\'s around.', Professional: 'Develops 20% faster.', Hothead: 'Picks up more yellow cards.', 'Quiet type': 'Morale doesn\'t drop after defeats.', Dreamer: 'Young dreamers develop a little faster.' };
function persSheet() {
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="psh"><div class="sheet stack"><div class="label">Personalities</div><h3 class="display" id="psh">Who's who</h3><p class="muted" style="margin:0">Every player has one. Each does something in games.</p>
  <div class="list">${Object.keys(PERS_TXT).map(k => `<div class="card" style="padding:10px 12px"><b style="font:800 15px/1.2 Archivo,sans-serif">${k}</b><div style="font:600 13px/1.35 Archivo,sans-serif;margin-top:3px">${PERS_TXT[k]}</div><div class="hint" style="margin-top:4px;color:var(--purple);font-weight:800">${PERS_FX[k]}</div></div>`).join('')}</div>
  <button class="btn primary big" data-act="closemodal">Got it</button></div></div>`;
}
function scout2Sheet() {   // a plain notice, not a celebration
  const sc = S.scout2; if (!sc) return '';
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="s2h"><div class="sheet stack"><span class="label">Coach rating ${TL.coachRating()} · a second scout</span><h2 class="h-screen" id="s2h">${esc(sc.name)} joins your staff</h2>
    <p class="line-note">${sc.stars}★ scout. Two scouts can work two countries at the same time.</p>
    <button class="btn primary" data-act="scout2ok">Brief ${esc(sc.name.split(' ')[0])}</button></div></div>`;
}

// ---------- retro match: pitch cam + play-by-play ----------
const SKINS = ['#F5D3B5', '#E8B48F', '#C68A62', '#8D5A3B', '#5A3A26'];
function spr(x, y, kit, kit2, k, label, flip) {
  const skin = SKINS[k % 5], hair = ['#1C1C1C', '#5A3A1E', '#A0652E', '#D9B36A', '#2A1A10'][(k * 7) % 5], dark = darkC(kit);
  const sh = kit2 && kit2 !== kit ? kit2 : (dark ? '#FFFFFF' : '#0B0D12');
  return `<g transform="translate(${x},${y})"><g class="runner" style="animation-delay:${(k % 5) * -.13}s">
    <ellipse cx="0" cy="17" rx="9" ry="2.6" fill="rgba(0,0,0,.28)"/>
    <rect x="-5.5" y="7" width="4.2" height="9" fill="${sh}" stroke="#0B0D12" stroke-width="1"/><rect x="1.3" y="7" width="4.2" height="9" fill="${sh}" stroke="#0B0D12" stroke-width="1"/>
    <rect x="-6" y="3" width="12" height="6" fill="#1E2430" stroke="#0B0D12" stroke-width="1"/>
    <path d="M-7 -6 Q0 -9 7 -6 L8 4 Q0 6 -8 4 Z" fill="${kit}" stroke="#0B0D12" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M-7 -5 L-10.5 2" stroke="${skin}" stroke-width="3.2" stroke-linecap="round"/><path d="M7 -5 L10.5 2" stroke="${skin}" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="0" cy="-12.5" r="5.2" fill="${skin}" stroke="#0B0D12" stroke-width="1.1"/>
    <path d="M-5.2 -13.5 Q-5 -18.5 0 -18.5 Q5 -18.5 5.2 -13.5 Q2.5 -15.5 0 -15.5 Q-2.5 -15.5 -5.2 -13.5Z" fill="${hair}"/>
  </g></g>${label ? `<text x="${x}" y="${y - 22}" text-anchor="middle" font-family="Archivo,system-ui,sans-serif" font-weight="800" font-size="8.5" fill="#fff" stroke="#0B0D12" stroke-width="2.4" paint-order="stroke">${esc(label)}</text>` : ''}`;
}
function pitchBg() {
  let s = `<rect width="320" height="150" style="fill:var(--pitch)"/>`;   // tactics board: flat field, no grass stripes
  return s + `<g fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="6" width="308" height="138"/><line x1="160" y1="6" x2="160" y2="144"/><circle cx="160" cy="75" r="20"/><rect x="6" y="42" width="38" height="66"/><rect x="276" y="42" width="38" height="66"/><rect x="6" y="60" width="13" height="30"/><rect x="301" y="60" width="13" height="30"/></g><circle cx="160" cy="75" r="1.8" fill="#fff"/><rect x="1" y="62" width="5" height="26" fill="#fff" opacity=".95"/><rect x="314" y="62" width="5" height="26" fill="#fff" opacity=".95"/>`;
}
function pitchScene(m, p, home, away) {
  const D = U.speed === 2 ? .45 : 1, att = p.side === 0 ? home : away, def = p.side === 0 ? away : home, sg = p.side === 0 ? 1 : -1, gx = p.side === 0 ? 311 : 9;
  const X = v => 160 + sg * v, kOf = s => (s ? s.length : 3) + p.n;
  const kp = `<g id="keeper">${spr(gx - sg * 8, 75 + 8, '#F2B33D', '#0B0D12', p.n + 2, '', sg < 0)}${['save'].includes(p.kind) ? `<animateTransform attributeName="transform" type="translate" from="0 0" to="0 ${p.gy - 75}" begin="${D * .5}s" dur="${D * .3}s" fill="freeze"/>` : ''}</g>`;
  let body = '', ball = '', over = '';
  if (['goal', 'save', 'miss', 'big'].includes(p.kind)) {
    const ax = X(30), ay = p.y1, bx = X(95), by = p.y2;
    const tx = gx + sg * 4, ty = p.kind === 'miss' ? (p.gy < 75 ? 30 : 122) : p.kind === 'save' ? p.gy : p.gy;
    const tx2 = p.kind === 'save' ? gx - sg * 8 : tx;
    body = spr(X(80), by - 16, def.kit, def.kit2, p.n + 1, '', sg > 0) + spr(X(110), by + 22, def.kit, def.kit2, p.n + 3, '', sg > 0) + (p.b ? spr(ax, ay, att.kit, att.kit2, kOf(p.b), p.b, sg < 0) : '') + `<g>${spr(bx - sg * 14, by, att.kit, att.kit2, kOf(p.a), p.a, sg < 0)}<animateTransform attributeName="transform" type="translate" from="0 0" to="${sg * 14} 0" dur="${D * .5}s" fill="freeze"/></g>` + kp;
    ball = `<circle r="3.5" fill="#fff" stroke="#0B0D12" stroke-width="1.2" cx="${p.b ? ax : bx}" cy="${(p.b ? ay : by) + 8}"><animate attributeName="cx" values="${p.b ? ax : bx};${bx};${tx2}" keyTimes="0;.45;1" dur="${D}s" fill="freeze"/><animate attributeName="cy" values="${(p.b ? ay : by) + 8};${by + 8};${ty}" keyTimes="0;.45;1" dur="${D}s" fill="freeze"/></circle>`;
    if (p.kind === 'goal') over = `<rect x="${gx < 160 ? 0 : 306}" y="58" width="14" height="34" fill="#B6E13B" opacity="0"><animate attributeName="opacity" values="0;.9;0;.9;0" begin="${D}s" dur=".8s" fill="freeze"/></rect><text x="160" y="84" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="condensed" font-size="40" fill="#FFD84A" stroke="#0B0D12" stroke-width="5" paint-order="stroke" opacity="0">GOAL!<animate attributeName="opacity" values="0;1" begin="${D}s" dur=".1s" fill="freeze"/></text>`;
    if (p.kind === 'save') over = `<text x="160" y="40" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="condensed" font-size="20" fill="#fff" stroke="#0B0D12" stroke-width="4" paint-order="stroke" opacity="0">SAVED<animate attributeName="opacity" values="0;1" begin="${D}s" dur=".1s" fill="freeze"/></text>`;
    if (p.kind === 'miss') over = `<text x="160" y="40" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="condensed" font-size="20" fill="#fff" stroke="#0B0D12" stroke-width="4" paint-order="stroke" opacity="0">${p.gy < 75 ? 'OVER' : 'WIDE'}<animate attributeName="opacity" values="0;1" begin="${D}s" dur=".1s" fill="freeze"/></text>`;
    if (p.kind === 'big') over = `<text x="160" y="40" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="condensed" font-size="20" fill="#FFD84A" stroke="#0B0D12" stroke-width="4" paint-order="stroke">BIG CHANCE!</text>`;
  } else if (['build', 'wing', 'press'].includes(p.kind)) {
    const ax = X(-40), ay = p.y1, bx = X(p.kind === 'wing' ? 50 : 15), by = p.kind === 'wing' ? (p.y2 < 75 ? 22 : 128) : p.y2, cx2 = X(30), cy2 = (ay + by) / 2 + 10;
    const steal = p.kind === 'press';
    body = spr(ax, ay, att.kit, att.kit2, kOf(p.a), p.a, sg < 0) + spr(bx, by, att.kit, att.kit2, kOf(p.b), p.b, sg < 0) + spr(cx2, cy2, def.kit, def.kit2, kOf(p.c), steal ? p.c : '', sg > 0) + spr(X(-90), 75 + (p.y1 % 30) - 15, att.kit, att.kit2, p.n + 5, '', sg < 0) + spr(X(70), 75 - (p.y2 % 30) + 15, def.kit, def.kit2, p.n + 6, '', sg > 0) + kp;
    const ex = steal ? cx2 : bx, ey = steal ? cy2 : by;
    ball = `<circle r="3.5" fill="#fff" stroke="#0B0D12" stroke-width="1.2" cx="${ax}" cy="${ay + 8}"><animate attributeName="cx" values="${ax};${ex}" dur="${D * .7}s" fill="freeze"/><animate attributeName="cy" values="${ay + 8};${ey + 8}" dur="${D * .7}s" fill="freeze"/></circle>`;
  } else if (p.kind === 'card') {
    body = spr(160, 80, att.kit, att.kit2, kOf(p.a), p.a, false) + `<rect x="170" y="38" width="12" height="16" fill="#F2B33D" stroke="#0B0D12" stroke-width="1.5" shape-rendering="crispEdges"/>`;
  } else {
    const txt = { ht: 'HALF TIME', ft: 'FULL TIME', sub: 'SUBSTITUTION', inj: 'INJURY' }[p.kind] || '';
    over = `<text x="160" y="82" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="condensed" font-size="24" fill="#fff" stroke="#0B0D12" stroke-width="5" paint-order="stroke">${txt}</text>`;
  }
  return `<svg viewBox="0 0 320 150" aria-hidden="true">${pitchBg()}${body}${ball}${over}</svg>`;
}
const PT = {
  shoutl: ['Touchline: "{a}!"'],
  build: ['{a} keeps it ticking over to {b}.', '{a} → {b}. Patient stuff.', '{a} finds {b} between the lines.', 'Neat from {a}. {b} takes it on.'],
  wing: ['{a} spreads it wide to {b}!', '{b} hugs the touchline...', 'Switch of play! {b} on the wing.', '{a} sends {b} racing down the flank.'],
  press: ['{c} snaps into the tackle. Turnover!', 'Pressed! {c} nicks it off {a}.', '{a} dawdles... {c} pounces.'],
  goal: ['{b} threads it... {a} SCORES!!!', '{a} PICKS HIS SPOT. GOAL!!!', '{a} from distance... IT\'S IN!!!', 'Scramble... {a} pokes it home! GOAL!!!'],
  save: ['{b} slips in {a}... SAVED!', '{a} lets fly... keeper tips it over!', '{a} one-on-one... denied!', 'Header from {a}! Straight at the keeper.'],
  miss: ['{a} drags it wide.', '{a} skies it! Row Z.', '{b} cuts it back, {a} scuffs it.', '{a} curls one... just wide!'],
  big: ['BIG CHANCE for {a}!', '{a} is through on goal!'],
  card: ['{a} goes in late. Yellow card.', 'Booking for {a}. Calm down.'],
  sub: ['Change: {a} on, {b} off.'], inj: ['{a} is down. He can\'t continue.'], ht: ['Half-time whistle.'], ft: ['FULL TIME!'],
};
const HOWT = {
  goal: { corner: ['Corner swung in... {a} RISES! GOAL!!!'], freekick: ['{a} steps up... FREE KICK, TOP CORNER!!!'], counter: ['Lightning counter! {b} → {a}... GOAL!!!'], header: ['{b} crosses, {a} HEADS IT IN!!!'], long: ['{a} from 30 yards... WHAT A HIT!!!'] },
  save: { corner: ['Corner... {a} heads it, keeper claws it away!'], freekick: ['{a} curls the free kick... tipped over!'], counter: ['Counter! {a} one-on-one... denied!'], header: ['{a} meets the cross... great save!'], long: ['{a} lets fly from range... parried!'] },
  miss: { corner: ['Corner... {a} heads over.'], freekick: ['{a}\'s free kick hits the wall.'], counter: ['Counter... {a} snatches at it. Wide.'], header: ['{a} gets his head to it... just wide.'], long: ['{a} tries his luck from distance. Row Z.'] },
};
PT.offside = ['{b} breaks clear... flag up. Offside.', '{a} slides it to {b}... OFFSIDE.'];
PT.foul = ['{c} clatters into {a}. Free kick.', 'Cynical from {c}. Foul on {a}.'];
// play-by-play in the style of FC's sim ticker: who, how, from where, what happened
PT.pressure = ['{t} are camped in the final third.', 'Wave after wave from {t}.', '{t} turning the screw. {a} demanding the ball.', 'All {t} now. The other lot can\'t get out.'];
PT.build = PT.build.concat(['{a} switches it to {b}. {t} patient.', '{t} keep the ball. {a}, {b}, back to {a}.']);
PT.wing = PT.wing.concat(['{b} skips past his man on the {w}!', '{a} finds {b} on the {w} overlap.']);
const SHOT_FROM = { open: ['from the centre of the box', 'from the left side of the box', 'from the right side of the box', 'from a tight angle'], long: ['from outside the box', 'from 25 yards', 'from distance'], header: ['header from the centre of the box', 'header from six yards'], corner: ['header from a corner', 'volley from a corner'], freekick: ['direct free kick'], counter: ['on the counter, from the edge of the box', 'after a lightning break'] };
function playText(p, m, home, away) {
  const club = p.side === 0 ? home : away, t = club.name, w = p.y2 < 75 ? 'left' : 'right';
  const fill = str => str.replace(/\{a\}/g, p.a || '').replace(/\{b\}/g, p.b || '').replace(/\{c\}/g, p.c || '').replace(/\{t\}/g, t).replace(/\{w\}/g, w);
  const icon = '';
  if (p.kind === 'stats') return { t: `${p.min}' — Possession ${p.ph}–${100 - p.ph} · Shots ${p.sh[0]}–${p.sh[1]} · On target ${p.sot[0]}–${p.sot[1]}`, icon, stat: true };
  if (['goal', 'save', 'miss'].includes(p.kind)) {
    const from = (SHOT_FROM[p.how] || SHOT_FROM.open)[p.n % (SHOT_FROM[p.how] || SHOT_FROM.open).length], foot = p.how === 'header' || p.how === 'corner' ? '' : (p.foot === 'Left' ? 'left-footed ' : 'right-footed ');
    const corner = (p.gy < 72 ? 'top ' : 'bottom ') + (p.n % 2 ? 'left' : 'right') + ' corner', assist = p.b && p.b !== p.a ? ` Assisted by ${p.b}.` : '';
    let line;
    if (p.kind === 'goal') line = p.you ? `YOUR CALL... ${p.a} SCORES! ${foot}${p.how === 'header' ? 'header' : 'shot'} ${from}, into the ${corner}.` : `GOAL! ${t}. ${p.a} — ${foot}${p.how === 'header' || p.how === 'corner' ? '' : 'shot '}${from} to the ${corner}.${assist}`;
    else if (p.kind === 'save') line = `Attempt saved. ${p.a} (${club.short}) ${foot}${p.how === 'header' || p.how === 'corner' ? '' : 'shot '}${from} is saved in the ${corner}.`;
    else line = `Attempt missed. ${p.a} (${club.short}) ${foot}${p.how === 'header' || p.how === 'corner' ? '' : 'shot '}${from} ${p.gy < 75 ? 'is just too high' : 'misses to the ' + (p.n % 2 ? 'left' : 'right')}.`;
    return { t: line.replace(/\s+/g, ' ').trim(), icon };
  }
  const arr = (p.how && HOWT[p.kind] && HOWT[p.kind][p.how]) || PT[p.kind] || ['...'];
  return { t: fill(arr[p.n % arr.length]), icon };
}
function matchView() {
  if (U.result) return resultView();
  const m = S.match, home = TL.clubById(m.homeId), away = TL.clubById(m.awayId), us = m.userHome ? 0 : 1;
  const minute = Math.min(90, m.phase * 3), tot = m.stats.poss[0] + m.stats.poss[1] || 1;
  const poss = [Math.round(m.stats.poss[0] / tot * 100)]; poss[1] = 100 - poss[0];
  const sr = (l, a, b) => `<div class="statrow"><span>${a}</span><span class="mid">${l}</span><span>${b}</span></div>`;
  const plays = m.plays || [], last = plays[0];
  const lastSeen = U.lastPlayN || 0; U.lastPlayN = last ? last.n : 0;
  const feed = plays.slice(0, m.mode === 'moments' ? 10 : 7).map((p, i) => { const { t, icon, stat } = playText(p, m, home, away); const club = p.side === 0 ? home : away, mine = club.id === S.clubId; return stat ? `<div class="ln stats${i === 0 && p.n > lastSeen ? ' new' : ''}"><span class="tx">${esc(t)}</span></div>` : `<div class="ln ${p.kind}${i === 0 && p.n > lastSeen ? ' new' : ''}${mine ? ' mine' : ''}"><span class="mn">${p.min}'</span><span class="tc">${esc(club.short)}</span><span class="tx">${esc(t)}</span></div>`; }).join('');
  if (U.spokenM !== m) { U.spokenM = m; U.spokenN = plays[0] ? plays[0].n : -1; }
  else if (plays[0] && plays[0].n > U.spokenN) { U.spokenN = plays[0].n; announce(playText(plays[0], m, home, away).t, plays[0].kind === 'goal'); }   // §13.3: commentary is read out, goals interrupt
  const livebar = `<div class="livestats" aria-label="Live stats"><div class="lsrow"><span class="num">${poss[0]}%</span><div class="lsbar"><i style="width:${poss[0]}%;background:${m.userHome ? 'var(--primary)' : 'var(--ink-3)'}"></i><i style="width:${poss[1]}%;background:${m.userHome ? 'var(--ink-3)' : 'var(--primary)'}"></i></div><span class="num">${poss[1]}%</span></div><div class="lsnums"><span>SHOTS <b class="num">${m.stats.shots[0]}–${m.stats.shots[1]}</b></span><span>ON TARGET <b class="num">${m.stats.sot[0]}–${m.stats.sot[1]}</b></span><span>CORNERS <b class="num">${m.stats.corners[0]}–${m.stats.corners[1]}</b></span></div></div>`;
  const momSvg = `<svg viewBox="0 0 ${TL.PHASES * 4} 20" preserveAspectRatio="none" width="100%" height="18" aria-hidden="true"><line x1="0" y1="10" x2="${TL.PHASES * 4}" y2="10" stroke="var(--line)"/>${m.mom.map((v, i) => { const h = Math.min(9, Math.abs(v) * 22 + 1); return `<rect x="${i * 4 + .5}" y="${v >= 0 ? 10 - h : 10}" width="3" height="${h}" fill="${v >= 0 ? home.kit : away.kit}" stroke="#0B0D12" stroke-width=".3"/>`; }).join('')}</svg>`;
  return `<div class="stack retro" style="margin-top:8px;max-width:980px">
    <div class="scoreboard" role="status"><div class="tm">${crest(home, 30)}${esc(home.short)}</div><div><div class="sc">${m.score[0]}-${m.score[1]}</div><div class="min">${m.done ? 'FULL TIME' : minute + "'"}${m.phase < 15 ? ' 1ST' : ' 2ND'}</div></div><div class="tm r">${esc(away.short)}${crest(away, 30)}</div></div>
    <div class="split"><div class="stack">
      <div class="pitchcam" aria-hidden="true">${simScene(m, last, home, away)}</div>
      <div style="padding:0 2px">${momSvg}</div>
      ${lastEffect(m)}${liveControls(m)}<button class="btn ghost" data-act="simend" style="height:38px">Sim to full time <span style="font-weight:600;opacity:.75">· half XP</span></button>
    </div><div class="stack">
      ${livebar}<div class="feed"><div class="hdr"><span>COMMENTARY</span><span>${U.dir ? Math.round(clockNow()) + 's' : ''}</span></div>${feed || '<div class="ln"><span class="tx">Kick-off!</span></div>'}</div>
    </div></div></div>`;
}

// ---------- FIFA-style sim view: shirt markers in formation ----------
function shirtMk(kit, kit2, num, gk, mine) {
  // yours: club primary (keeper in secondary); theirs: ink outline on the board
  const fill = mine ? (gk ? 'var(--secondary)' : 'var(--primary)') : (gk ? 'var(--ink-3)' : 'var(--surface-2)');
  const stroke = mine ? '#000' : 'var(--ink)', txt = mine ? (gk ? 'var(--on-secondary)' : 'var(--on-primary)') : 'var(--ink)';
  return `<path d="M-5 -7 L-8 -5.4 L-11 -1.2 L-8.4 1.2 L-7 0 L-7 8 L7 8 L7 0 L8.4 1.2 L11 -1.2 L8 -5.4 L5 -7 Q0 -4 -5 -7 Z" style="fill:${fill};stroke:${stroke}" stroke-width="1.2" stroke-linejoin="miter"/><text x="0" y="5.2" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="800" font-size="7" style="fill:${txt}">${num}</text>`;
}
function teamPos(lay, home, shiftX, by, attack) {
  return lay.map(([lx, ly], i) => {
    let x = 14 + ly * 2.3 + (i === 0 ? 0 : shiftX + (attack ? 12 : -4));
    x = Math.max(12, Math.min(196, x));
    let y = 18 + lx * 1.64; if (i > 0) y += (by - y) * .18;
    return [home ? x : 320 - x, y];
  });
}
function simScene(m, p, home, away) {
  const D = U.speed === 2 ? .5 : .95;
  const myLay = TL.LAYOUT[S.formation], opLay = TL.LAYOUT[TL.ensureAI(TL.clubById(m.userHome ? m.awayId : m.homeId)).formation] || TL.LAYOUT['4-4-2'];
  const uc0 = uc(), opp = TL.clubById(m.userHome ? m.awayId : m.homeId);
  const hIds = m.userHome ? m.lineup : opp._lu || [], aIds = m.userHome ? (opp._lu || []) : m.lineup;
  const hLay = m.userHome ? myLay : opLay, aLay = m.userHome ? opLay : myLay;
  const hClub = home, aClub = away;
  // where is the ball?
  const atkHome = p ? p.side === 0 : true;
  const shotKinds = ['goal', 'save', 'miss', 'big'];
  let bx = 160, by = p ? p.y2 * 1.25 : 100;
  if (p && shotKinds.includes(p.kind)) bx = atkHome ? 262 : 58;
  else if (p && p.kind === 'wing') bx = atkHome ? 210 : 110;
  else if (p && p.kind === 'press') bx = atkHome ? 175 : 145;
  else if (p && p.kind === 'build') bx = atkHome ? 150 : 170;
  const shiftH = (bx - 160) * .5, shiftA = -(bx - 160) * .5;
  const hp = teamPos(hLay, true, shiftH, by, atkHome), ap = teamPos(aLay, false, shiftA, by, !atkHome);
  const mk = [];
  const label = {};
  if (p) { if (p.aId) label[p.aId] = p.a; if (p.bId) label[p.bId] = p.b; if (p.cId && ['press', 'foul'].includes(p.kind)) label[p.cId] = p.c; }
  const find = (club, ids, pid) => { const i = ids.indexOf(pid); return i; };
  const pos = {};
  const push = (club, ids, pts, side) => pts.forEach(([x, y], i) => { const id = ids[i], pl = id && club.players.find(q => q.id === id); const k = side + i; pos[id] = [x, y]; mk.push({ k, x, y, pl, gk: i === 0, club, id }); });
  push(hClub, hIds, hp, 'h'); push(aClub, aIds, ap, 'a');
  // key players step toward the action
  if (p && shotKinds.includes(p.kind) && p.aId && pos[p.aId]) { const gxp = atkHome ? 276 : 44; const o = mk.find(q => q.id === p.aId); o.x = gxp + (atkHome ? -18 : 18); o.y = p.y2 * .8 + 40; pos[p.aId] = [o.x, o.y]; }
  // ball path
  let path = null, keeperTo = null, gy = p ? 80 + (p.gy - 75) * .9 : 100;
  if (p) {
    const A = pos[p.bId] || pos[p.aId], B = pos[p.aId];
    if (shotKinds.includes(p.kind) && B) {
      const gx = atkHome ? 316 : 4, cornerStart = p.how === 'corner' ? [atkHome ? 312 : 8, p.y1 % 2 ? 10 : 190] : null, fkStart = p.how === 'freekick' ? [atkHome ? 228 : 92, B[1]] : null, tgt = p.kind === 'miss' ? [gx, gy < 100 ? 70 : 132] : p.kind === 'save' ? [gx + (atkHome ? -10 : 10), gy] : [gx, gy];
      path = cornerStart ? [cornerStart, B, tgt] : fkStart ? [fkStart, [(fkStart[0] + gx) / 2, fkStart[1] - 18], tgt] : p.how === 'counter' && A ? [[A[0] - (atkHome ? 90 : -90), A[1]], B, tgt] : [A || B, B, tgt];
      if (p.kind === 'save') keeperTo = gy;
    } else if (['build', 'wing'].includes(p.kind) && pos[p.aId] && pos[p.bId]) path = [pos[p.aId], pos[p.bId]];
    else if (p.kind === 'press' && pos[p.aId] && pos[p.cId]) path = [pos[p.aId], pos[p.cId]];
    else if (['offside', 'foul'].includes(p.kind) && pos[p.aId]) path = [pos[p.aId], pos[p.bId] || pos[p.aId]];
  }
  if (keeperTo != null) { const kgk = mk.find(q => q.gk && q.club === (atkHome ? aClub : hClub)); if (kgk) kgk.y = keeperTo; }
  const prev = U.mkPrev || {}, next = {};
  const marks = mk.map(q => { next[q.k] = [q.x, q.y]; const pv = prev[q.k] || [q.x, q.y]; const hot = q.id && label[q.id]; return `<g class="mk${hot ? ' hot' : ''}" data-k="${q.k}" data-x="${q.x.toFixed(1)}" data-y="${q.y.toFixed(1)}" style="transform:translate(${pv[0].toFixed(1)}px,${pv[1].toFixed(1)}px)">${(() => { const ti = q.club.id !== S.clubId && m.threats ? m.threats.indexOf(q.id) : -1; return ti >= 0 ? `<circle r="14" fill="none" style="stroke:var(--threat-${ti + 1})" stroke-width="3"/><circle r="15.6" fill="none" stroke="#000" stroke-width=".8"/>` : ''; })()}${hot ? '<circle r="13" fill="none" style="stroke:var(--primary)" stroke-width="2"/>' : ''}${shirtMk(q.club.kit, q.club.kit2, q.pl ? q.pl.kit : '', q.gk, q.club.id === S.clubId)}${hot ? (() => { const t = String(label[q.id]).toUpperCase(), w = t.length * 5.6 + 8; return `<rect x="${(-w / 2).toFixed(1)}" y="-26" width="${w.toFixed(1)}" height="11" style="fill:var(--black)"/><text y="-17.6" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="800" font-size="8" letter-spacing=".05em" style="fill:var(--ink)">${esc(t)}</text>`; })() : ''}</g>`; }).join('');
  U.mkNext = next;
  // the live ball keeps moving between events (ballLoop); a new event hands it this path
  if (p && path && p.n !== U.ballEvtN) { U.ballEvtN = p.n; U.ballEvt = { path: path.map(q => [q[0], q[1] + 4]), D, kind: p.kind, atkHome }; }
  if (p) U.ballSide = atkHome ? 'h' : 'a';
  const bpos = U.ball || { x: 160, y: 100 };
  const ball = `<circle id="liveball" r="3.6" fill="#fff" stroke="#000" stroke-width="1.2" cx="${bpos.x.toFixed(1)}" cy="${bpos.y.toFixed(1)}"/>`;
  let over = '';
  const stamp = (t, kind, size) => pitchLabel(t, kind, size, (D + .25).toFixed(2));
  if (p) {
    if (p.kind === 'goal') over = stamp('GOAL!', 'goal', 30);
    else if (p.kind === 'save') over = stamp('SAVED', 'plain', 15);
    else if (p.kind === 'miss') over = stamp(gy < 100 ? 'OVER' : 'WIDE', 'plain', 15);
    else if (p.kind === 'offside') over = stamp('OFFSIDE', 'plain', 15);
    else if (p.kind === 'foul') over = stamp('FOUL', 'plain', 15);
    else if (p.kind === 'big') over = pitchLabel('BIG CHANCE', 'accent', 15, 0);
    else if (p.kind === 'card') over = `<rect x="138" y="20" width="12" height="16" fill="#F2C230" stroke="#000" stroke-width="1.2"/>` + pitchLabel(String(p.a || '').toUpperCase(), 'plain', 13, 0, 196, 32);
    else if (['ht', 'ft', 'sub', 'inj'].includes(p.kind)) over = pitchLabel({ ht: 'HALF-TIME', ft: 'FULL TIME', sub: 'SUBSTITUTION', inj: 'INJURY' }[p.kind], 'plain', 16, 0, 160, 104);
  }
  let grass = `<rect width="320" height="200" style="fill:var(--pitch)"/>`;
  const lines = `<g fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.5" stroke-linecap="round"><rect x="6" y="6" width="308" height="188"/><line x1="160" y1="6" x2="160" y2="194"/><circle cx="160" cy="100" r="24"/><rect x="6" y="56" width="42" height="88"/><rect x="272" y="56" width="42" height="88"/><rect x="6" y="80" width="14" height="40"/><rect x="300" y="80" width="14" height="40"/><path d="M48 82 A20 20 0 0 1 48 118"/><path d="M272 82 A20 20 0 0 0 272 118"/></g><circle cx="160" cy="100" r="1.8" fill="#fff"/><rect x="1" y="84" width="5" height="32" fill="#fff"/><rect x="314" y="84" width="5" height="32" fill="#fff"/>`;
  return `<svg viewBox="0 0 320 200" aria-hidden="true">${grass}${lines}${marks}${ball}${over}</svg>`;
}
// a flat block label on the pitch (ink block, or good-green for goals, primary for big chances)
function pitchLabel(t, kind, size, begin, x = 160, y = null) {
  const w = t.length * size * .72 + size * 1.4, h = size * 1.5, yy = y == null ? (size > 20 ? 100 : 36) : y;
  const fill = kind === 'goal' ? 'var(--good)' : kind === 'accent' ? 'var(--primary)' : 'var(--black)', col = kind === 'goal' ? 'var(--on-good)' : kind === 'accent' ? 'var(--on-primary)' : 'var(--ink)';
  return `<g opacity="${begin ? 0 : 1}"><rect x="${(x - w / 2).toFixed(1)}" y="${(yy - h * .72).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" style="fill:${fill}" stroke="#000" stroke-width="1.5"/><text x="${x}" y="${(yy + size * .28).toFixed(1)}" text-anchor="middle" font-family="Archivo,sans-serif" font-weight="900" font-stretch="expanded" font-size="${size}" letter-spacing=".04em" style="fill:${col}">${esc(t)}</text>${begin ? `<animate attributeName="opacity" values="0;1" begin="${begin}s" dur=".12s" fill="freeze"/>` : ''}</g>`;
}
// ---------- the live ball: always moving between events ----------
// Between engine ticks the side in possession passes it around (short dribbles, passes biased forward);
// a new event (U.ballEvt) takes the ball from wherever it is along the event's path.
function markerPts(side) { return [...document.querySelectorAll(`.pitchcam .mk[data-k^="${side}"]`)].map(g => ({ k: g.dataset.k, x: +g.dataset.x, y: +g.dataset.y + 4, gk: g.dataset.k === side + '0' })); }
function planBall(b) {
  const m = S.match; if (!m) return;
  const ev = U.ballEvt;
  if (ev) {   // an event: run its path, then the restart that follows it
    U.ballEvt = null; b.q = []; const speedPerSeg = ev.D / Math.max(1, ev.path.length - 1);
    ev.path.forEach((pt, i) => b.q.push({ x: pt[0], y: pt[1], t: i === 0 ? TL.clamp(Math.hypot(pt[0] - b.x, pt[1] - b.y) / 260, .18, .9) : speedPerSeg, wait: i === 0 ? .15 : 0 }));   // first leg: carry it to where the move starts (corner flag, free kick spot)
    if (ev.kind === 'goal') b.q.push({ x: b.q[b.q.length - 1].x, y: b.q[b.q.length - 1].y, t: .01, wait: 1.1 }, { x: 160, y: 104, t: .45, wait: .6, side: ev.atkHome ? 'a' : 'h' });   // back to the centre spot; the other side kicks off
    else if (ev.kind === 'save' || ev.kind === 'miss') { const kx = ev.atkHome ? 300 : 20; b.q.push({ x: kx, y: 104, t: .35, wait: .7, side: ev.atkHome ? 'a' : 'h' }); }   // keeper has it / goal kick
    else if (ev.kind === 'press') b.side = ev.atkHome ? 'a' : 'h';   // turnover
    return;
  }
  // ambient: a dribble, then a pass to a teammate, preferring forward options
  const side = b.side || U.ballSide || 'h', dir = side === 'h' ? 1 : -1, mates = markerPts(side).filter(q => !q.gk);
  if (!mates.length) return;
  const cand = mates.filter(q => { const d = Math.hypot(q.x - b.x, q.y - b.y); return d > 22 && d < 120; });
  const pool = cand.length ? cand : mates, wts = pool.map(q => Math.max(.15, 1 + (q.x - b.x) * dir / 60)), tot = wts.reduce((a, v) => a + v, 0);
  let r = Math.random() * tot, pick = pool[0]; for (let i = 0; i < pool.length; i++) { r -= wts[i]; if (r <= 0) { pick = pool[i]; break; } }
  const dx = TL.clamp(b.x + dir * (6 + Math.random() * 10), 12, 308), dy = TL.clamp(b.y + (Math.random() - .5) * 10, 12, 190);
  const dist = Math.hypot(pick.x - dx, pick.y - dy);
  b.q = [{ x: dx, y: dy, t: .35 + Math.random() * .25, wait: .1 + Math.random() * .3 }, { x: pick.x, y: pick.y, t: TL.clamp(dist / (150 + Math.random() * 90), .2, .8), wait: .15 + Math.random() * .35 }];
}
function ballLoop(now) {
  const el = document.getElementById('liveball'), m = S && S.match;
  if (!el || !m || U.result || m.done) { U.ballLoopOn = false; return; }
  const b = U.ball || (U.ball = { x: 160, y: 104, q: [], seg: null });
  const frozen = m.pending || U.userPaused || reduced();
  if (!frozen) {
    if (U.ballEvt && (!b.seg || !b.seg.evt)) { b.seg = null; planBall(b); if (b.q.length) b.q[0].evt = true; }
    if (!b.seg) { if (!b.q.length) planBall(b); const nx = b.q.shift(); if (nx) { if (nx.side) b.side = nx.side; b.seg = { ...nx, fx: b.x, fy: b.y, t0: now, evt: !!nx.evt || (b.q.length && b.q[0].evt) }; } }
    if (b.seg) {
      const sg = b.seg, k = Math.min(1, (now - sg.t0) / (sg.t * 1000)), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      b.x = sg.fx + (sg.x - sg.fx) * e; b.y = sg.fy + (sg.y - sg.fy) * e;
      if (now - sg.t0 >= (sg.t + (sg.wait || 0)) * 1000) b.seg = null;
    }
  }
  el.setAttribute('cx', b.x.toFixed(1)); el.setAttribute('cy', b.y.toFixed(1));
  requestAnimationFrame(ballLoop);
}
function ensureBallLoop() { if (!U.ballLoopOn && document.getElementById('liveball')) { U.ballLoopOn = true; if (U.ball) U.ball.seg = null; requestAnimationFrame(ballLoop); } }
function animateMarkers() {
  const els = document.querySelectorAll('.pitchcam .mk'); if (!els.length) return;
  requestAnimationFrame(() => requestAnimationFrame(() => { els.forEach(g => { g.style.transform = `translate(${g.dataset.x}px,${g.dataset.y}px)`; }); }));
  U.mkPrev = U.mkNext;
}

// ---------- to-do ----------
function todos() {
  const t = [], add = (ic, txt, act, arg, col) => t.push({ ic, txt, act, arg: arg == null ? '' : arg, col });
  const c = uc();
  if ((S.coach.bank || 0) >= 30) add('xp', `Spend ${S.coach.bank} XP on your players`, 'xpshop', '', 'var(--gold)');
  if (newFinds().length || S.reportReady) add('report', 'Open your scout report', 'tab', 'scout', 'var(--teal)');
  if (S.scout && !S.scout.job) add('scout', `Send ${S.scout.name.split(' ')[0]} out scouting`, 'tab', 'scout', 'var(--teal)');
  if (S.scout2 && !S.scout2.job) add('scout', `Send ${S.scout2.name.split(' ')[0]} out scouting`, 'tab', 'scout', 'var(--teal)');
  const wi = TL.windowInfo();
  if (wi.open && wi.left <= 2) add('window', `Transfer window shuts in ${wi.left} ${wi.left === 1 ? 'week' : 'weeks'}`, 'tab', 'market', 'var(--amber)');
  Object.entries(S.negotiations || {}).forEach(([id, n]) => { const p = TL.anyPlayer(+id); if (p && p.club !== S.clubId && n.stage === 'terms') add('terms', `Agree wages with ${fullName(p)}`, 'openp', id, 'var(--amber)'); });
  const hot = TL.marketRows().filter(e => e.p.hot && !known(e.p)).length;
  if (hot && wi.open) add('hot', `${hot} hot ${hot === 1 ? 'prospect needs' : 'prospects need'} scouting`, 'hotmkt', '', 'var(--hot)');
  const g = (S.board.goals || []).find(x => !x.done && S.week >= x.week - 5 && TL.position() > x.n);
  if (g) add('board', `Board wants ${TL.ord(g.n)} or higher by week ${g.week}`, 'tab', 'hub', 'var(--signal)');
  const exp = c.players.filter(p => p.con <= 1 && !p.loan).length;
  if (S.week >= 18 && exp) add('renew', `Renew or let go ${exp} expiring ${exp === 1 ? 'contract' : 'contracts'}`, 'tab', 'office', 'var(--pink)');
  if ((S.offers || []).length) add('offer', `${S.offers.length} ${S.offers.length === 1 ? 'offer' : 'offers'} for your players (optional)`, 'tab', 'office', 'var(--pink)');
  const slots = TL.FORMATIONS[S.formation];
  S.lineup.forEach((id, i) => { const p = c.players.find(x => x.id === id); if (!p) return; if (p.inj) add('injured', `${fullName(p)} is injured but in your XI`, 'tab', 'squad', 'var(--signal)'); else if (p.pos !== slots[i]) add('↔️', `${fullName(p)} is playing out of position`, 'tab', 'squad', 'var(--amber)'); else if (p.fit < 65) add('tired', `${fullName(p)} is tired (${p.fit}%)`, 'tab', 'squad', 'var(--amber)'); });
  if (S.lineup.filter(Boolean).length < 11) add('fill', 'Fill the empty spots in your XI', 'tab', 'squad', 'var(--signal)');
  const fx = TL.weekFixture(); if (fx) { const opp = TL.clubById(fx[0] === S.clubId ? fx[1] : fx[0]); add('match', `Play week ${S.week} vs ${opp.name}`, 'tab', 'hub', 'var(--electric)'); } else add('free', 'Free week. Advance when ready', 'tab', 'hub', 'var(--electric)');
  return t;
}
function todoView() {
  const t = todos(), notes = S.notes || [];
  return `${screenH('To-do', 'todo', 'var(--lime)')}<div class="grid2" style="margin-top:10px"><div class="stack">
    <div class="list">${t.map(x => `<button class="todo-row" style="--tc:${x.col}" data-act="${x.act}" data-arg="${esc(x.arg)}"><span class="tx">${esc(x.txt)}</span><span class="go" aria-hidden="true">›</span></button>`).join('')}</div></div>
    <section class="card stack"><div class="sec-h" style="margin:0"><h2>My notes</h2><span class="label">${notes.filter(n => !n.done).length} open</span></div>
      <div style="display:grid;grid-template-columns:1fr auto;gap:8px"><input id="noteinp" class="search" maxlength="80" placeholder="e.g. Sell the old keeper in January" aria-label="New note"><button class="btn primary" data-act="noteadd">Add</button></div>
      <div class="list">${notes.map(n => `<label class="note${n.done ? ' done' : ''}"><input type="checkbox" data-act="notetog" data-arg="${n.id}" ${n.done ? 'checked' : ''}><span>${esc(n.t)}</span><button class="minibtn" data-act="notedel" data-arg="${n.id}" aria-label="Delete note">✕</button></label>`).join('') || '<div class="hint">Jot down your plans. They stay here between sessions.</div>'}</div></section></div>`;
}

// ---------- Home: programme banner, broadcast next match, to-dos, this week ----------
const confTag = c => `<span class="conf c${c >= .9 ? 3 : c >= .75 ? 2 : c >= .5 ? 1 : 0}">${Math.round(c * 100)}%</span>`;
function pmBoard(opp, r) {
  const lay = TL.LAYOUT[r.formation.shown] || TL.LAYOUT['4-4-2'], pal = TL.paletteFor(uc()), lu = opp._lu || [];
  const rank = {}; r.threats.forEach((t, i) => { rank[t.id] = i; });
  const marks = lay.map(([lx, ly], i) => {
    const x = 12 + lx * 2.96, y = 16 + ly * 1.6, id = lu[i], pl = id && opp.players.find(q => q.id === id), t = id != null ? rank[id] : undefined;
    return `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)})">${t != null ? `<circle r="14" fill="none" style="stroke:${pal.threats[t].hex}" stroke-width="3.5"/><circle r="16" fill="none" stroke="#000" stroke-width="1"/><rect x="9" y="-18" width="10" height="10" style="fill:${pal.threats[t].hex}" stroke="#000"/><text x="14" y="-10.5" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="800" font-size="8" fill="#000">${t + 1}</text>` : ''}${shirtMk(opp.kit, opp.kit2, pl ? pl.kit : '', i === 0, false)}</g>`;
  }).join('');
  return `<svg class="pmboard" viewBox="0 0 320 190" aria-label="Their likely shape: ${esc(r.formation.shown)}"><rect width="320" height="190" style="fill:var(--pitch)"/><g fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.4"><rect x="4" y="4" width="312" height="182"/><rect x="100" y="4" width="120" height="34"/><rect x="132" y="4" width="56" height="12"/><line x1="4" y1="186" x2="316" y2="186"/><path d="M130 186 A30 30 0 0 1 190 186"/></g>${marks}</svg>`;
}
function prematchView() {
  const fx = TL.weekFixture(); if (!fx) { U.prematch = false; return hubView(); }
  const opp = TL.ensureAI(TL.clubById(fx[0] === S.clubId ? fx[1] : fx[0])), r = TL.scoutReport(), pal = TL.paletteFor(uc());
  const styles = r.styles.length ? r.styles.map((st, i) => `<div class="pmrow"><span class="label">${i ? 'Second style' : 'Style'}</span><b>${esc(TL.STYLES[st.key].name)}</b>${confTag(st.conf)}<span class="muted">${esc(TL.STYLES[st.key].tell)}</span></div>`).join('')
    : `<div class="pmrow"><span class="label">Style</span><b>?</b><span class="muted">Not enough scouting time to read how they play. Give your scouts more opposition time.</span></div>`;
  const threats = r.threats.map((t, i) => `<div class="pmrow thr"><span class="trank" style="background:${pal.threats[i].hex}">${t.rank}</span><b>${esc(t.n)}</b><span class="num">${t.pos} · ${t.ovr}</span>${t.foot ? `<span class="muted">${t.foot}-footed</span>` : '<span></span>'}</div>`).join('');
  const sel = S.pmCounters || (S.pmCounters = []), max = TL.maxCounters();
  const cms = Object.entries(TL.COUNTERS).map(([id, cm]) => { const on = sel.includes(id); return `<button class="cmchip${on ? ' on' : ''}" data-act="pmcounter" data-arg="${id}" aria-pressed="${on}" ${!on && sel.length >= max ? 'disabled' : ''}><b>${esc(cm.label)}</b><span>${esc(cm.note)}</span></button>`; }).join('');
  return `<div class="stack prematch" style="max-width:1100px;margin-top:8px">
    <div class="pmhead"><div><div class="label">Pre-match · ${esc(TL.tierName())} · Matchday ${S.week}</div><div class="display" style="font-size:30px">vs ${esc(opp.name)}</div></div><span class="pmtier">REPORT · ${r.tier.toUpperCase()} <span class="num">Q ${r.q.toFixed(2)}</span></span></div>${condLine()}
    <div class="split"><div class="stack"><section class="card"><div class="sec-h" style="margin-top:0"><h2>Their shape</h2><span><b class="num">${esc(r.formation.shown)}</b> ${confTag(r.formation.conf)}</span></div>${pmBoard(opp, r)}</section></div>
    <div class="stack"><section class="card"><div class="sec-h" style="margin-top:0"><h2>How they play</h2></div>${styles}${r.planB ? `<div class="pmrow"><span class="label">Plan B</span><b>${esc(TL.STYLES[r.planB].name)}</b><span class="muted">if they're losing after an hour</span></div>` : ''}${r.setPiece ? `<div class="pmrow"><span class="label">Set pieces</span><b>${esc(r.setPiece)}</b><span class="muted">takes their corners and free kicks</span></div>` : ''}</section>
    <section class="card"><div class="sec-h" style="margin-top:0"><h2>Threats</h2><span class="muted" style="font-size:12px">${r.threats.length} of 3 identified</span></div>${threats}</section>
    <section class="card"><div class="sec-h" style="margin-top:0"><h2>Countermeasures</h2><span class="num">${sel.length}/${max}</span></div><div class="cmgrid">${cms}</div><p class="hint" style="margin:8px 0 0">Right against their style: an edge. Wrong: a small cost. The confidence % tells you the risk.</p></section></div></div>
    <div class="pmfoot"><button class="btn" data-act="pmback">Back</button><button class="btn primary big" data-act="pmkick">Kick off</button></div></div>`;
}
// ---------- the calendar (DESIGN.md §10) ----------
// weather and ground for the coming match (decided again at kick-off)
function forecast() {
  const fx = TL.weekFixture(); if (!fx) return [];
  const out = TL.conditions({ homeId: fx[0], awayId: fx[1] }).filter(c => c.k !== 'typhoon'), g = uc().ground, e = TL.calNow();
  if (g && fx[0] === S.clubId && (!g.effect.months || (e && g.effect.months.includes(e.month)))) out.push({ k: 'trait', t: `${g.name}: ${g.trait}` });
  return out;
}
const condTags = () => forecast().map(c => `<span class="c cond">${esc(c.t)}</span>`).join('');
const condLine = () => { const f = forecast(); return f.length ? `<div class="condline">${f.map(c => `<span class="qtag">${esc(c.t)}</span>`).join(' ')}</div>` : ''; };
function noMatchCard() {
  const e = TL.calNow() || {}, cfg = TL.NATIONS[S.nation].calendar;
  const why = e.phase === 'pre' ? (e.friendly ? `Pre-season friendly this week. ${cfg.preseason && cfg.preseason.note ? esc(cfg.preseason.note) + '.' : ''}` : `Pre-season. Get fit, sort the squad${TL.windowInfo().open ? ', use the window' : ''}.`)
    : e.phase === 'break' ? 'International break. No league match: the squad rests and recovers.'
    : e.phase === 'po' ? (S.po && S.po.groups.some(g => g.includes(S.clubId)) ? 'Your playoff side has no fixture this round.' : `${esc(cfg.tournaments[e.tourn].name)} playoffs: you finished outside the top eight. Watch the race and plan for the next tournament.`)
    : 'No match this week.';
  const fr = (S.friendlies || []).slice(-3).reverse().map(f => `<span class="qtag">${f.gf}–${f.ga} v ${esc(f.code)}</span>`).join(' ');
  return `<section class="panel nextm" aria-label="This week"><div class="p-h"><h2>${e.phase === 'pre' ? 'Pre-season' : e.phase === 'break' ? 'International break' : e.phase === 'po' ? 'Playoffs' : 'Free week'}</h2><span class="label">${esc(TL.calLabel(e))} · week ${S.calIdx + 1} of ${TL.CAL.length}</span></div>
    <p class="muted" style="margin:0 0 12px">${why}</p>${fr ? `<div style="margin:0 0 12px"><span class="label">Friendlies</span> ${fr}</div>` : ''}${poCard()}
    <div class="neg-actions"><button class="btn" data-act="advance">Advance a week</button><button class="btn primary" data-act="simnext">Sim to next event</button></div></section>`;
}
function poCard() {   // Colombia's cuadrangulares: both groups, then the final
  if (!S.po) return '';
  const T = S.po.table, name = TL.NATIONS[S.nation].calendar.tournaments[S.po.tourn].name;
  const grp = (ids, g) => `<div><div class="label">Group ${'AB'[g]}</div>${ids.slice().sort((x, y) => (T[y].pts - T[x].pts) || ((T[y].gf - T[y].ga) - (T[x].gf - T[x].ga))).map(id => { const c = TL.clubById(id); return `<div class="porow${id === S.clubId ? ' me' : ''}"><span>${esc(c.short)}</span><span class="num">${T[id].p}</span><span class="num">${T[id].gf - T[id].ga > 0 ? '+' : ''}${T[id].gf - T[id].ga}</span><b class="num">${T[id].pts}</b></div>`; }).join('')}</div>`;
  const fin = S.po.champion ? `<p class="porow me"><b>${esc(TL.clubById(S.po.champion).name)}</b> win the ${esc(name)} · ${S.po.agg[0]}–${S.po.agg[1]} on aggregate</p>` : S.po.final ? `<p class="muted">Final: ${esc(TL.clubById(S.po.final[0]).short)} v ${esc(TL.clubById(S.po.final[1]).short)}, two legs</p>` : '';
  return `<div class="pocard"><div class="label">${esc(name)} cuadrangulares</div><div class="pogrid">${grp(S.po.groups[0], 0)}${grp(S.po.groups[1], 1)}</div>${fin}</div>`;
}
function calendarView() {
  const cal = TL.CAL, wi = S.windows || [], res = S.results || {}, fr = {}; (S.friendlies || []).forEach(f => { fr[f.week] = f; });
  const inWin = i => wi.some(([a, b]) => i >= a && i <= b), months = [];
  cal.forEach(e => { const last = months[months.length - 1]; if (!last || last.m !== e.month) months.push({ m: e.month, items: [e] }); else last.items.push(e); });
  const cell = e => {
    const r = res[e.i], cur = e.i === S.calIdx, past = e.i < S.calIdx;
    let top = '', mid = '', cls = e.phase;
    if (e.md) { const f = TL.weekFixture(e.md), opp = f && TL.clubById(f[0] === S.clubId ? f[1] : f[0]); top = 'MD ' + e.md; mid = opp ? `${f[0] === S.clubId ? 'H' : 'A'} ${esc(opp.short)}` : '—'; }
    else if (e.phase === 'po') { top = e.poRound <= 6 ? 'PO ' + e.poRound : e.poRound === 7 ? 'FINAL 1' : 'FINAL 2'; mid = r ? `v ${esc(r.opp)}` : 'Playoff'; }
    else if (e.phase === 'break') { top = 'INT'; mid = 'Break'; }
    else { top = e.friendly ? 'FRIENDLY' : 'PRE'; mid = fr[e.i] ? `${fr[e.i].gf}–${fr[e.i].ga}` : e.friendly ? 'Friendly' : 'Training'; }
    const score = r ? `<b class="num ${r.gf > r.ga ? 'w' : r.gf < r.ga ? 'l' : 'd'}">${r.gf}–${r.ga}</b>` : '';
    return `<div class="calc ${cls}${cur ? ' cur' : ''}${past ? ' past' : ''}${inWin(e.i) ? ' win' : ''}"><span class="t">${top}</span><span class="m">${mid}</span>${score}</div>`;
  };
  const grid = months.map(mo => `<div class="calmonth"><div class="mh">${TL.MONTHS[mo.m - 1].toUpperCase()}</div><div class="cells">${mo.items.map(cell).join('')}</div></div>`).join('');
  const next = cal.slice(S.calIdx, S.calIdx + 8).map(e => `<div class="pmrow"><span class="label">${TL.MONTHS[e.month - 1]}</span><b>${esc(TL.calLabel(e).split(' · ')[0])}</b><span class="muted">${e.md ? (() => { const f = TL.weekFixture(e.md), o = f && TL.clubById(f[0] === S.clubId ? f[1] : f[0]); return o ? (f[0] === S.clubId ? 'Home v ' : 'Away at ') + esc(o.name) : ''; })() : e.phase === 'break' ? 'No league match' : e.friendly ? 'Friendly' : ''}</span><span></span></div>`).join('');
  return `${screenH('Calendar', 'calendar', 'var(--secondary)')}<div class="split" style="margin-top:10px"><div class="stack"><section class="card"><div class="sec-h" style="margin-top:0"><h2>Season ${S.season}</h2><span class="muted" style="font-size:12px"><i class="lg win"></i> window · <i class="lg cur"></i> this week</span></div><div class="calgrid">${grid}</div></section>${poCard() ? `<section class="card">${poCard()}</section>` : ''}</div>
    <div class="stack"><section class="card"><div class="sec-h" style="margin-top:0"><h2>Coming up</h2></div>${next}<div class="pmfoot" style="margin-top:12px">${TL.weekFixture() ? '<button class="btn primary big" data-act="tab" data-arg="hub">Go to your match</button>' : '<button class="btn" data-act="advance">Advance a week</button><button class="btn primary big" data-act="simnext">Sim to next event</button>'}</div></section>${tournCard()}</div></div>`;
}
function tournCard() {   // Colombia: the current tournament's table decides the playoffs; the combined table decides relegation
  if (!S.league.tt) return '';
  const e = TL.calNow() || {}, t = e.phase === 'po' ? e.tourn : (S.week <= TL.WEEKS / 2 ? 0 : 1), name = TL.NATIONS[S.nation].calendar.tournaments[t].name;
  const rows = TL.tournTable(t).map((r, i) => `<tr class="${r.c.id === S.clubId ? 'me ' : ''}${i < 8 ? 'promo' : ''}"><td class="num">${i + 1}</td><td class="club">${esc(r.c.short)}</td><td class="num">${r.p}</td><td class="num">${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="num"><b>${r.pts}</b></td></tr>`).join('');
  return `<section class="card"><div class="sec-h" style="margin-top:0"><h2>${esc(name)}</h2><span class="muted" style="font-size:12px">top 8 → cuadrangulares</span></div><table class="tbl"><tbody>${rows}</tbody></table></section>`;
}
function growthSince(k) {   // "Iversen Technical 60, Berg Passing 54" for everything that improved since marker k
  const by = {}; (S.growth || []).filter(g => g.k > k).forEach(g => { const p = TL.playerById(g.pid); if (!p || p.club !== S.clubId) return; (by[g.pid] = by[g.pid] || { n: g.n, ups: [] }).ups.push(TL.ATTR[g.i] + ' ' + g.to); });
  return Object.values(by).map(x => `${x.n} ${x.ups.reverse().join(', ')}`);
}
function weekToasts(log) {   // say what happened in the weeks just played, in one toast
  const fr = log.map(r => r.friendly).filter(Boolean).map(f => `${f.gf}–${f.ga} v ${f.code}`), ev = [].concat(...log.map(r => r.events || [])).map(e => e.t);
  const grown = growthSince(U.gkWeek == null ? (S.growthN || 0) : U.gkWeek); U.gkWeek = S.growthN || 0;
  const msg = [fr.length ? 'Friendlies: ' + fr.join(', ') : '', ...ev, grown.length ? 'Improved: ' + grown.slice(0, 2).join(' · ') + (grown.length > 2 ? ` +${grown.length - 2} more` : '') : ''].filter(Boolean);
  if (S.titleWon) { msg.unshift(S.titleWon + ' champions!'); award('champion'); S.titleWon = null; }
  toast(msg.length ? msg.slice(0, 3).join(' · ') : TL.calLabel(), msg.length ? 'good' : '');
}


// ---------- charts: thin marks, one axis, hover tooltips, a table beside every chart (dataviz method) ----------
const C_US = '#4C8DF0', C_THEM = '#D47A2E';   // validated pair on the dark surface (CVD ΔE 27)
const ssOf = p => p.ss && p.ss.s === S.season ? p.ss : null;
const avgR = ss => ss && ss.apps ? (ss.rSum / ss.apps).toFixed(1) : '–';
function sparkline(vals, w = 64, h = 18, label) {
  if (!vals || vals.length < 2) return `<span class="muted" style="font-size:11px">–</span>`;
  const lo = 4.5, hi = 9.8, x = i => 2 + i * (w - 4) / (vals.length - 1), y = v => h - 2 - (v - lo) / (hi - lo) * (h - 4);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label || 'Recent ratings')}: ${vals.join(', ')}"><polyline points="${vals.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}" fill="none" stroke="var(--ink-2)" stroke-width="1.5"/><circle cx="${x(vals.length - 1).toFixed(1)}" cy="${y(vals[vals.length - 1]).toFixed(1)}" r="2.5" fill="var(--ink)"/></svg>`;
}
function formStrip(log, n = 10) {
  const r = log.slice(-n); if (!r.length) return '<span class="muted">No matches yet</span>';
  return `<span class="form" role="img" aria-label="Last ${r.length}: ${r.map(x => x.res).join(' ')}">${r.map(x => `<i class="f-${x.res}" data-tip="${x.home ? 'v' : '@'} ${esc(x.opp)} · ${x.gf}–${x.ga}${x.md ? ' · MD ' + x.md : ''}">${x.res}</i>`).join('')}</span>`;
}
function posChart(log, N, compact) {
  const L0 = log.filter(x => !x.po);
  if (L0.length < 2) return '<p class="muted" style="margin:0">The chart fills in after a couple of matches.</p>';
  const W = compact ? 320 : 640, H = compact ? 130 : 200, l = 30, r = 40, t = 10, b = 24, iw = W - l - r, ih = H - t - b, Z = TL.zoneRules();
  const x = i => l + i * iw / (L0.length - 1), y = p => t + (p - 1) * ih / Math.max(1, N - 1);
  const ticks = [...new Set([1, Math.round(N / 4), Math.round(N / 2), Math.round(3 * N / 4), N])];
  const band = (a, z, cls, lab) => `<rect x="${l}" y="${(y(a) - ih / (N - 1) / 2).toFixed(1)}" width="${iw}" height="${((z - a + 1) * ih / (N - 1)).toFixed(1)}" class="${cls}"/><text x="${l + 4}" y="${(y(a) + 11).toFixed(1)}" class="cz">${lab}</text>`;
  const up = S.league.tier < 3 ? band(1, Z.autoUp, 'zone-up', 'Promotion') : '', down = S.league.tier > 0 ? band(N - Z.autoDown + 1, N, 'zone-down', 'Drop zone') : '';
  const best = Math.min(...L0.map(e => e.pos)), last = L0[L0.length - 1];
  const hit = L0.map((e, i) => `<rect x="${(x(i) - iw / (L0.length - 1) / 2).toFixed(1)}" y="${t}" width="${(iw / (L0.length - 1)).toFixed(1)}" height="${ih}" fill="transparent" data-tip="MD ${e.md}: ${TL.ord(e.pos)} after ${e.res} ${e.gf}–${e.ga} ${e.home ? 'v' : '@'} ${esc(e.opp)}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="League position by matchday. Started ${TL.ord(L0[0].pos)}, best ${TL.ord(best)}, now ${TL.ord(last.pos)} of ${N}.">${up}${down}
    ${ticks.map(p => `<line x1="${l}" x2="${l + iw}" y1="${y(p).toFixed(1)}" y2="${y(p).toFixed(1)}" class="grid"/><text x="${l - 6}" y="${(y(p) + 3).toFixed(1)}" class="ax" text-anchor="end">${p}</text>`).join('')}
    <polyline points="${L0.map((e, i) => x(i).toFixed(1) + ',' + y(e.pos).toFixed(1)).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
    ${L0.map((e, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(e.pos).toFixed(1)}" r="3.5" fill="var(--ink)" stroke="var(--surface)" stroke-width="2"/>`).join('')}
    <text x="${(x(L0.length - 1) + 8).toFixed(1)}" y="${(y(last.pos) + 4).toFixed(1)}" class="dl">${TL.ord(last.pos)}</text>
    <text x="${l}" y="${H - 6}" class="ax">MD ${L0[0].md}</text><text x="${l + iw}" y="${H - 6}" class="ax" text-anchor="end">MD ${last.md}</text>${hit}</svg>`;
}
function goalsChart(log) {
  if (!log.length) return '';
  const W = 640, H = 150, l = 24, r = 8, t = 10, b = 20, iw = W - l - r, ih = H - t - b, n = log.length, max = Math.max(3, ...log.map(e => Math.max(e.gf, e.ga)));
  const gw = iw / n, bw = Math.max(2, Math.min(12, (gw - 4) / 2)), y = v => t + ih - v / max * ih;
  return `<div class="legend"><span><i style="background:${C_US}"></i>Scored</span><span><i style="background:${C_THEM}"></i>Conceded</span></div>
  <svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Goals per match: ${log.reduce((a, e) => a + e.gf, 0)} scored, ${log.reduce((a, e) => a + e.ga, 0)} conceded over ${n} matches.">
    ${Array.from({ length: max + 1 }, (_, v) => v).filter(v => v % (max > 4 ? 2 : 1) === 0).map(v => `<line x1="${l}" x2="${l + iw}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"/><text x="${l - 5}" y="${(y(v) + 3).toFixed(1)}" class="ax" text-anchor="end">${v}</text>`).join('')}
    ${log.map((e, i) => { const cx = l + gw * i + gw / 2; return `<rect x="${(cx - bw - 1).toFixed(1)}" y="${y(e.gf).toFixed(1)}" width="${bw.toFixed(1)}" height="${(t + ih - y(e.gf)).toFixed(1)}" fill="${C_US}"/><rect x="${(cx + 1).toFixed(1)}" y="${y(e.ga).toFixed(1)}" width="${bw.toFixed(1)}" height="${(t + ih - y(e.ga)).toFixed(1)}" fill="${C_THEM}"/><rect x="${(l + gw * i).toFixed(1)}" y="${t}" width="${gw.toFixed(1)}" height="${ih}" fill="transparent" data-tip="${e.md ? 'MD ' + e.md : 'Playoff'}: ${e.gf}–${e.ga} ${e.home ? 'v' : '@'} ${esc(e.opp)}"/>`; }).join('')}
    <line x1="${l}" x2="${l + iw}" y1="${t + ih}" y2="${t + ih}" class="axis"/></svg>`;
}
function radar(p, cmp, cmpLabel) {   // five attributes: the player against a comparison (squad average at his position)
  const W = 260, H = 230, cx = 130, cy = 118, R = 82, ang = i => -Math.PI / 2 + i * 2 * Math.PI / 5, pt = (v, i) => [cx + Math.cos(ang(i)) * R * v / 100, cy + Math.sin(ang(i)) * R * v / 100];
  const poly = vals => vals.map((v, i) => pt(v, i).map(n => n.toFixed(1)).join(',')).join(' ');
  return `<div class="legend"><span><i style="background:${C_US}"></i>${esc(firstName(p))}</span>${cmp ? `<span><i style="background:${C_THEM}"></i>${esc(cmpLabel)}</span>` : ''}</div>
  <svg viewBox="0 0 ${W} ${H}" class="chart radar" role="img" aria-label="Attributes: ${TL.ATTR.map((a, i) => a + ' ' + p.a[i] + (cmp ? ' (' + cmpLabel + ' ' + Math.round(cmp[i]) + ')' : '')).join(', ')}">
    ${[25, 50, 75, 100].map(v => `<polygon points="${poly([v, v, v, v, v])}" class="grid" fill="none"/>`).join('')}
    ${TL.ATTR.map((a, i) => { const [x2, y2] = pt(100, i), [lx, ly] = pt(122, i); return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="grid"/><text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" class="ax" text-anchor="middle">${TL.ATTR_SHORT ? TL.ATTR_SHORT[i] : a.slice(0, 3)} ${p.a[i]}</text>`; }).join('')}
    ${cmp ? `<polygon points="${poly(cmp)}" fill="none" stroke="${C_THEM}" stroke-width="2"/>` : ''}
    <polygon points="${poly(p.a)}" fill="${C_US}" fill-opacity=".22" stroke="${C_US}" stroke-width="2"/></svg>`;
}
function ratingChart(vals) {   // match ratings, newest last, with the 6.5 "solid game" line
  const W = 640, H = 120, l = 28, r = 10, t = 8, b = 18, iw = W - l - r, ih = H - t - b, lo = 4.5, hi = 9.8, x = i => l + i * iw / Math.max(1, vals.length - 1), y = v => t + ih - (v - lo) / (hi - lo) * ih;
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Match ratings, oldest to newest: ${vals.join(', ')}">${[5, 6.5, 8].map(v => `<line x1="${l}" x2="${l + iw}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="grid"/><text x="${l - 5}" y="${(y(v) + 3).toFixed(1)}" class="ax" text-anchor="end">${v}</text>`).join('')}
    <polyline points="${vals.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}" fill="none" stroke="${C_US}" stroke-width="2" stroke-linejoin="round"/>${vals.map((v, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="${C_US}" stroke="var(--surface)" stroke-width="2" data-tip="Match ${i + 1} of the last ${vals.length}: rated ${v}"/>`).join('')}</svg>`;
}
function seasonView2() {   // Club > Season: the season so far, in numbers and pictures
  const log = S.seasonLog || [], T = S.league.table[S.clubId] || {}, N = TL.leagueN ? TL.leagueN() : S.league.clubs.length, c = uc();
  const tile = (l, v) => `<div><span class="label">${l}</span><b class="num">${v}</b></div>`;
  const players = c.players.map(p => ({ p, ss: ssOf(p) })).filter(x => x.ss).sort((a, b) => b.ss.goals - a.ss.goals || (b.ss.rSum / b.ss.apps) - (a.ss.rSum / a.ss.apps));
  const maxR = 9.8, row = ({ p, ss }) => `<tr><th scope="row"><button class="namebtn" data-act="ownp2" data-arg="${p.id}">${esc(fullName(p))}</button> <span class="muted">${p.pos}</span></th><td class="num">${ss.apps}</td><td class="num">${ss.goals}</td><td class="num">${ss.cs}</td><td class="num">${ss.motm}</td><td><span class="rbar"><i style="width:${((ss.rSum / ss.apps - 4.5) / (maxR - 4.5) * 100).toFixed(0)}%"></i></span> <span class="num">${avgR(ss)}</span></td><td>${sparkline(ss.last, 64, 18, fullName(p) + ' ratings')}</td></tr>`;
  return `<div class="stack">
    <section class="panel"><div class="p-h"><h2>Season ${S.season} so far</h2><span class="label">${esc(TL.tierName())}</span></div>
      <div class="statgrid">${tile('Position', TL.ord(TL.position()))}${tile('Played', T.p || 0)}${tile('Won · drawn · lost', (T.w || 0) + ' · ' + (T.d || 0) + ' · ' + (T.l || 0))}${tile('Goals', (T.gf || 0) + '–' + (T.ga || 0))}${tile('Points', T.pts || 0)}</div>
      <div style="margin-top:12px"><span class="label">Form</span> ${formStrip(log)}</div></section>
    <section class="panel"><div class="p-h"><h2>League position</h2><span class="label">matchday by matchday</span></div>${posChart(log, N)}</section>
    <section class="panel"><div class="p-h"><h2>Goals per match</h2></div>${goalsChart(log) || '<p class="muted" style="margin:0">No matches yet.</p>'}
      ${log.length ? `<details class="tview"><summary>Show as a table</summary><div class="scroll-x"><table class="lt"><thead><tr><th scope="col">MD</th><th scope="col">Opponent</th><th scope="col">Score</th><th scope="col">Result</th><th scope="col">Position</th></tr></thead><tbody>${log.map(e => `<tr><td class="num">${e.md || 'PO'}</td><td>${e.home ? 'v' : '@'} ${esc(e.opp)}</td><td class="num">${e.gf}–${e.ga}</td><td>${e.res}</td><td class="num">${TL.ord(e.pos)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>
    <section class="panel"><div class="p-h"><h2>Player stats</h2><span class="label">this season</span></div>${players.length ? `<div class="scroll-x"><table class="lt sstats"><thead><tr><th scope="col">Player</th><th scope="col">Apps</th><th scope="col">Goals</th><th scope="col">Clean sheets</th><th scope="col">MOTM</th><th scope="col">Avg rating</th><th scope="col">Last 10</th></tr></thead><tbody>${players.map(row).join('')}</tbody></table></div>` : '<p class="muted" style="margin:0">Stats fill in as you play matches.</p>'}</section></div>`;
}

// ---------- the coach's view: Desk, Transfers (the negotiation table), Club ----------
const weeksTxt = n => n <= 0 ? 'this week' : n === 1 ? '1 week' : n + ' weeks';
function windowTxt() { const wi = TL.windowInfo(); return wi.open ? (wi.left === 1 ? 'Window shuts this week' : `Window open · ${wi.left} weeks left`) : wi.opens ? `Window shut · opens in ${weeksTxt(wi.opens)}` : 'Window shut until next season'; }
function rangeTxt(p) { const r = TL.valueRange(p); return r ? `${fmtM(r[0])}–${fmtM(r[1])}` : 'Not scouted'; }
function buyTalks() { return Object.entries(S.negotiations || {}).map(([id, n]) => ({ p: TL.anyPlayer(+id), n })).filter(x => x.p && x.p.club !== S.clubId && (x.n.stage === 'terms' || (x.n.stage === 'bid' && (x.n.hist || []).length) || x.n.stage === 'lost')); }
// everything waiting on the coach, most pressing first: each is one decision with one button
function deskCalls() {
  const out = [], c = uc(), wi = TL.windowInfo(), add = (rank, o) => out.push({ rank, ...o });
  (S.offers || []).forEach(o => { const p = TL.playerById(o.pid); if (!p) return; add(1, { title: `${o.from} bid ${fmtM(o.fee)} for ${fullName(p)}`, detail: o.agreed ? `Agreed · ${fmtM(o.fee)}` : `Offer · ${fmtM(o.fee)}`, due: `${weeksTxt(o.expires - S.week)} left`, act: 'sale', arg: o.id, cta: 'Respond' }); });
  buyTalks().forEach(({ p, n }) => {
    if (n.stage === 'lost') return;
    if (n.stage === 'terms') return add(2, { title: `Agree wages with ${fullName(p)}`, detail: `${n.fee ? fmtM(n.fee) + ' fee agreed' : p.club === 'loan' ? 'Loan agreed' : 'Free agent'} · ${fmtW(n.demand)}/wk`, due: wi.open ? `${weeksTxt(wi.left)} left` : '', act: 'openp', arg: p.id, cta: 'Negotiate' });
    add(1, { title: `${TL.clubLabel(p)} want ${fmtM(n.ask)} for ${fullName(p)}`, detail: `Offer ${fmtM(n.hist[n.hist.length - 1].you)} · ${n.tries}/${n.patience0 || 3}${n.rival ? ' · rival bid' : ''}`, due: wi.open ? `${weeksTxt(wi.left)} left` : '', act: 'openp', arg: p.id, cta: 'Your move', hot: !!n.rival });
  });
  const rp = S.reportReady && TL.anyPlayer(S.reportReady);
  if (rp) add(3, { title: `Scout report · ${fullName(rp)}`, detail: `${rangeTxt(rp)} · ask ${fmtM(TL.askingPrice(rp))}`, act: 'openp', arg: rp.id, cta: 'Read' });
  const slots = TL.FORMATIONS[S.formation], inj = S.lineup.map(id => c.players.find(x => x.id === id)).filter(p => p && p.inj), empty = S.lineup.filter(x => !x).length;
  if (inj.length || empty) add(2, { title: empty ? `${empty} ${empty === 1 ? 'place' : 'places'} open in your XI` : `${firstName(inj[0])} is injured`, detail: 'Team sheet needs a change', act: 'tab', arg: 'squad', cta: 'Team sheet' });
  const exp = c.players.filter(p => p.con <= 1 && !p.loan);
  if (S.week >= 18 && exp.length) add(4, { title: `${exp.length} ${exp.length === 1 ? 'contract expires' : 'contracts expire'}`, detail: exp.slice(0, 2).map(p => firstName(p)).join(' · ') + (exp.length > 2 ? ' · +' + (exp.length - 2) : ''), act: 'clubtab', arg: 'money', cta: 'Contracts' });
  const g = (S.board.goals || []).find(x => !x.done && S.week >= x.week - 5 && TL.position() > x.n);
  if (g) add(3, { title: `Board target · ${TL.ord(g.n)} or higher`, detail: `Now · ${TL.ord(TL.position())}`, act: 'clubtab', arg: 'career', cta: 'Board' });
  [S.scout, S.scout2].filter(sc => sc && !sc.job).forEach(sc => add(5, { title: `${sc.name.split(' ')[0]} · scout available`, detail: wi.open ? 'Transfer window open' : 'Set a scouting brief', act: 'mtabgo', arg: 'scouting', cta: 'Brief' }));
  if ((S.coach.bank || 0) >= 30) add(6, { title: `${S.coach.bank} XP · training ready`, detail: 'Spend on a player', act: 'xpshop', arg: '', cta: 'Train' });
  return out.sort((a, b) => a.rank - b.rank);
}
function callRow(k) { return `<li class="call${k.rank === 1 ? ' top' : ''}"><div class="c-txt"><b>${esc(k.title)}</b><span>${esc(k.detail)}</span></div>${k.due ? `<span class="c-due num">${esc(k.due)}</span>` : '<span class="c-due"></span>'}<button class="btn${k.rank === 1 ? ' primary' : ''}" data-act="${k.act}" data-arg="${esc(String(k.arg))}">${esc(k.cta)}</button></li>`; }
function nextMatchCard() {
  const fx = TL.weekFixture(), me = uc();
  if (!fx) return noMatchCard();
  const home = fx[0] === S.clubId, opp = TL.clubById(home ? fx[1] : fx[0]), md = S.matchMode || 'watch', r = TL.scoutReport();
  return `<section class="panel nextm" aria-label="Next match" style="--home-kit:${me.kit};--away-kit:${opp.kit}">
    <div class="nmatch-top"><b>UP NEXT</b><span>${esc(TL.tierName())} · MD ${S.week} · ${home ? 'HOME' : 'AWAY'}${S.league.rival === opp.id ? ' · DERBY' : ''}</span></div>
    <div class="matchup"><svg class="match-pitch" viewBox="0 0 400 150" preserveAspectRatio="none" aria-hidden="true"><rect x="1" y="1" width="398" height="148" fill="#12503A" stroke="#E8F2EB" stroke-width="2"/><path d="M200 1V149M1 75H35M365 75H399" fill="none" stroke="#E8F2EB" stroke-width="2"/><circle cx="200" cy="75" r="34" fill="none" stroke="#E8F2EB" stroke-width="2"/><circle cx="200" cy="75" r="3" fill="#E8F2EB"/><path d="M1 35H54V115H1M399 35H346V115H399" fill="none" stroke="#E8F2EB" stroke-width="2"/></svg>
      <div class="match-team home"><div class="match-crest">${crest(me, 70)}</div><b>${esc(me.name)}</b><small>${TL.ord(TL.position())}</small></div>
      <div class="match-mid"><span>VS</span><i aria-hidden="true"></i></div>
      <div class="match-team away"><div class="match-crest">${crest(opp, 70)}</div><b>${esc(opp.name)}</b><small>${TL.ord(TL.position(opp.id))}</small></div>
    </div>
    ${r ? `<button class="nm-rep" data-act="pmopen"><span>SCOUT · ${r.tier}</span><span>${r.threats.length} threats${r.styles.length ? ' · ' + esc(TL.STYLES[r.styles[0].key].name) : ''}</span><span aria-hidden="true">›</span></button>` : ''}
    <div class="modepick" role="group" aria-label="How to play this match">${[['watch', 'Watch'], ['moments', 'Big moments'], ['quick', 'Quick sim']].map(([k, l]) => `<button class="${md === k ? 'on' : ''}" data-act="mmode" data-arg="${k}" aria-pressed="${md === k}">${l}</button>`).join('')}</div>
    <button class="btn primary big" data-act="kickoff">${md === 'quick' ? 'Get the result' : 'Kick off'}</button></section>`;
}
function careerIdentity() {
  const c = uc(), P = TL.NATIONS[S.nation], squad = c.players;
  const star = keyPlayers(c)[0]?.[0] || squad[0];
  const avg = ps => Math.round(ps.reduce((n, p) => n + ovr(p), 0) / Math.max(1, ps.length));
  const ratings = [
    ['ATT', avg(squad.filter(p => p.pos === 'FWD').sort((a, b) => ovr(b) - ovr(a)).slice(0, 3))],
    ['MID', avg(squad.filter(p => p.pos === 'MID').sort((a, b) => ovr(b) - ovr(a)).slice(0, 4))],
    ['DEF', avg(squad.filter(p => ['GK', 'DEF'].includes(p.pos)).sort((a, b) => ovr(b) - ovr(a)).slice(0, 5))],
  ];
  return `<section class="club-identity" style="--club-primary:${c.kit};--club-secondary:${c.kit2}">
    <div class="club-identity-main"><div class="identity-badge">${crest(c, 92)}</div><div class="identity-copy"><span class="label">${esc(P.name)} · ${esc(TL.tierName())} · S${S.season}</span><h2 class="display">${esc(c.name)}</h2><p>${esc(c.town)} · ${S.week} played</p></div><div class="club-rank"><small>PLACE</small><b>${TL.ord(TL.position())}</b></div></div>
    <div class="identity-foot"><div class="identity-ratings">${ratings.map(([name, value]) => `<span><b>${value}</b><small>${name}</small></span>`).join('')}<span class="identity-ovr"><b>${TL.teamOvr(c, S.lineup)}</b><small>OVR</small></span></div>
    <div class="identity-star">${avatar(pLook(star, c.kit), 54)}<span><small>PLAYER TO WATCH</small><b>${esc(firstName(star))}</b><em>${star.pos} ${ovr(star)} · ${esc(trait(star))}</em></span></div></div>
  </section>`;
}
function hubView() {
  if (S.scout2New && !U.modal) { U.modal = { type: 'scout2' }; setTimeout(() => SFX.rare('Legendary'), 150); }
  const calls = deskCalls();
  return `<div class="career-desk">${careerIdentity()}<div class="desk"><section class="panel calls"><div class="p-h"><h1 class="h-screen">Manager inbox</h1><span class="label num">${calls.length || 'clear'}</span></div>
    <ol class="calllist">${calls.map(callRow).join('') || '<li class="call empty">All quiet. Matchday is yours.</li>'}</ol></section>
    <div class="desk-side">${nextMatchCard()}<section class="panel clubline" aria-label="Club status"><div><span class="label">League</span><b class="num">${TL.ord(TL.position())}</b></div><div><span class="label">Budget</span><b class="num">${fmtM(S.budget)}</b></div><div><span class="label">Wage room</span><b class="num">${fmtW(TL.wageRoom())}/wk</b></div><div><span class="label">Window</span><b>${esc(windowTxt().replace('Window ', ''))}</b></div><div style="grid-column:1 / -1"><span class="label">Form</span>${formStrip(S.seasonLog || [], 6)}</div><div style="grid-column:1 / -1">${(S.seasonLog || []).filter(x => !x.po).length >= 2 ? posChart(S.seasonLog, TL.leagueN(), true) : ''}<button class="linkbtn" data-act="clubtab" data-arg="season">Season stats</button></div></section></div></div></div>`;
}
// ---------- Transfers ----------
function tRow(p, sub, nums, cta) {
  return `<li class="trow"><button class="t-main" data-act="openp" data-arg="${p.id}"><b>${esc(fullName(p))}</b><small>${esc(sub)}</small></button>${nums.map(([v, l]) => `<span class="t-num"><b class="num">${v}</b><small>${l}</small></span>`).join('')}${cta || ''}</li>`;
}
function targetRow(p) {
  const kn = known(p), price = p.club === 'free' ? 'Free' : p.club === 'loan' ? 'Loan' : fmtM(TL.askingPrice(p));
  const busy = !!(S.scout.job && (!S.scout2 || S.scout2.job));
  const cta = kn || p.club === 'free' || p.club === 'loan' ? `<button class="btn" data-act="openp" data-arg="${p.id}">Talk</button>` : `<button class="btn" data-act="scoutp" data-arg="${p.id}" ${busy ? 'disabled' : ''}>Scout</button>`;
  const on = S.shortlist.includes(p.id), star = `<button class="starbtn${on ? ' on' : ''}" data-act="star" data-arg="${p.id}" aria-pressed="${on}" aria-label="${on ? 'Remove ' + esc(fullName(p)) + ' from' : 'Add ' + esc(fullName(p)) + ' to'} your shortlist">${on ? '★' : '☆'}</button>`;
  return tRow(p, `${p.pos} · ${p.age} · ${TL.clubLabel(p)}${kn ? ' · ' + ovr(p) + ' now, ' + p.pot + ' potential' : ''}`, [[kn ? rangeTxt(p) : '?', 'scout value'], [kn ? price : '?', 'asking']], star + cta).replace('<li class="trow">', '<li class="trow ts">');
}
function transfersView() {
  if (U.sale) { const o = (S.offers || []).find(x => x.id === U.sale); if (o) return saleTable(o); U.sale = null; }
  const sel = U.player && TL.anyPlayer(U.player);
  if (sel && sel.club !== S.clubId) return U.fullProf ? `<button class="back" data-act="fullprof" data-arg="">‹ Back to the talks</button><div style="margin-top:8px">${playerProfile(sel)}</div>` : negotiationTable(sel);
  const talks = buyTalks(), offers = S.offers || [], listed = uc().players.filter(p => p.listed && !offers.some(o => o.pid === p.id));
  if (U.mtab === 'targets') U.mtab = 'shortlist';
  const tab = U.mtab && ['talks', 'shortlist', 'scouting', 'youth', 'search', 'history'].includes(U.mtab) ? U.mtab : (talks.length || offers.length ? 'talks' : 'shortlist');
  const shortN = S.shortlist.filter(id => { const p = TL.anyPlayer(id); return p && p.club !== S.clubId; }).length, youthN = (S.prospects || []).filter(p => p.youthReport && p.club !== S.clubId).length, repN = (S.prospects || []).filter(p => !p.youthReport && p.club !== S.clubId).length;
  const tabs = [['talks', 'Talks', talks.filter(t => t.n.stage !== 'lost').length + offers.length], ['shortlist', 'Shortlist', shortN], ['scouting', 'Scouting', repN], ['youth', 'Youth', youthN], ['search', 'Find players', null], ['history', 'History', (S.ledger || []).length]];
  let body = '';
  if (tab === 'talks') {
    const buy = talks.map(({ p, n }) => n.stage === 'lost' ? tRow(p, `Signed elsewhere: ${n.rival} got there first`, [], '') : tRow(p, `${n.stage === 'terms' ? 'Fee agreed · wages next' : 'Buying from ' + TL.clubLabel(p)}${n.rival && n.stage === 'bid' ? ' · ' + n.rival + ' interested' : ''}`, n.stage === 'terms' ? [[n.fee ? fmtM(n.fee) : 'Free', 'fee'], [fmtW(n.demand) + '/wk', 'he wants']] : [[fmtM(n.hist[n.hist.length - 1].you), 'your offer'], [fmtM(n.ask), 'they want']], `<button class="btn primary" data-act="openp" data-arg="${p.id}">${n.stage === 'terms' ? 'Wages' : 'Your move'}</button>`)).join('');
    const sell = offers.map(o => { const p = TL.playerById(o.pid); return p ? tRow(p, `${o.from} want him · expires in ${weeksTxt(o.expires - S.week)}`, [[fmtM(o.fee), o.agreed ? 'agreed' : 'their bid'], [p.paid ? fmtM(p.paid) : '–', 'you paid']], `<button class="btn primary" data-act="sale" data-arg="${o.id}">Respond</button>`) : ''; }).join('');
    const wait = listed.map(p => tRow(p, 'Listed for sale · waiting for bids', [[fmtM(TL.value(p)), 'value']], `<button class="btn" data-act="list" data-arg="${p.id}">Unlist</button>`)).join('');
    body = `<section class="panel"><div class="p-h"><h2>Buying</h2></div><ul class="tlist">${buy || '<li class="trow empty">No talks open. Pick a target and make an offer.</li>'}</ul></section>
      <section class="panel"><div class="p-h"><h2>Selling</h2></div><ul class="tlist">${sell + wait || '<li class="trow empty">No bids. List a player in Squad or Club to invite offers.</li>'}</ul></section>`;
  } else if (tab === 'shortlist') {
    const list = S.shortlist.map(id => TL.anyPlayer(id)).filter(p => p && p.club !== S.clubId);
    body = `<section class="panel"><div class="p-h"><h2>Shortlist</h2><span class="label">tap ☆ on any player to add him</span></div><ul class="tlist">${list.map(targetRow).join('') || '<li class="trow empty">Nobody shortlisted. Star players from Scouting, Youth or Find players.</li>'}</ul></section>`;
  } else if (tab === 'youth') { body = youthView();
  } else if (tab === 'history') { body = historyView();
  } else if (tab === 'search') {
    const f = U.mf; let rr = TL.marketRows();
    if (f.pos !== 'ALL') rr = rr.filter(e => e.p.pos === f.pos);
    if (f.q) { const q = f.q.toLowerCase(); rr = rr.filter(e => fullName(e.p).toLowerCase().includes(q) || TL.clubLabel(e.p).toLowerCase().includes(q)); }
    const kv = (p, v) => known(p) ? v : -1; rr.sort((a, b) => kv(b.p, ovr(b.p)) - kv(a.p, ovr(a.p)) || TL.askingPrice(a.p) - TL.askingPrice(b.p));
    body = `<section class="panel"><div class="p-h"><h2>Find players</h2><span class="label num">${rr.length}</span></div><input id="msearch" class="search" type="search" placeholder="Search players or clubs" value="${esc(f.q)}" aria-label="Search players">
      <div class="chips" style="margin:8px 0">${['ALL', 'GK', 'DEF', 'MID', 'FWD'].map(p => `<button class="chip${f.pos === p ? ' on' : ''}" data-act="mpos" data-arg="${p}" aria-pressed="${f.pos === p}">${p === 'ALL' ? 'All' : p}</button>`).join('')}</div>
      <ul class="tlist">${rr.slice(0, 30).map(e => targetRow(e.p)).join('') || '<li class="trow empty">No players match.</li>'}</ul></section>`;
  } else { U._noH = true; body = scoutView(); U._noH = false; }
  return `<div class="screen-top"><h1 class="h-screen">Transfers</h1><span class="label">${esc(windowTxt())} · budget <b class="num">${fmtM(S.budget)}</b></span></div>
    <div class="segtabs" role="tablist">${tabs.map(([k, l, n]) => `<button role="tab" class="${tab === k ? 'on' : ''}" data-act="mtab" data-arg="${k}" aria-selected="${tab === k}">${l}${n ? ` <span class="num">${n}</span>` : ''}</button>`).join('')}</div><div class="stack" style="margin-top:10px">${body}</div>`;
}
function youthView() {
  const yr = (S.prospects || []).filter(p => p.youthReport && p.club !== S.clubId), grads = uc().players.filter(p => p.age <= 19).sort((a, b) => b.pot - a.pot), share = TL.scoutAlloc().youth;
  return `<div class="grid2"><section class="panel"><div class="p-h"><h2>Youth reports</h2><span class="label">${share}% of scouting time</span></div><ul class="tlist">${yr.map(targetRow).join('') || `<li class="trow empty">${share ? 'Reports arrive at the start of each month. Free agents sign for wages only.' : 'Your scouts spend no time on youth.'}</li>`}</ul>
    <div class="neg-links"><button class="linkbtn" data-act="mtab" data-arg="scouting">Change the youth share in Scouting</button></div></section>
    <section class="panel"><div class="p-h"><h2>Your academy</h2><span class="label">under 20 · two graduates join each summer</span></div><ul class="tlist">${grads.map(p => tRow(p, `${p.pos} · ${p.age} · ${p.loan ? 'on loan' : p.con + (p.con === 1 ? ' year left' : ' years left')}`, [[ovr(p), 'now'], [p.pot, 'potential']], `<button class="btn" data-act="ownp2" data-arg="${p.id}">Profile</button>`)).join('') || '<li class="trow empty">No players under 20 yet.</li>'}</ul></section></div>`;
}
const GRADE_ORDER = 'ABCDF';
function dealGrade(r) { return r ? `<span class="grade g-${r.g}" title="${esc(r.word)}" aria-label="Rated ${r.g}: ${esc(r.word)}">${r.g}</span>` : '<span class="grade g-none" aria-label="Not rated">–</span>'; }
function historyView() {
  const L = S.ledger || [], f = U.hf || 'all', rows = L.filter(l => f === 'all' || l.t === f);
  const spent = L.filter(l => l.t === 'in').reduce((a, l) => a + (l.fee || 0), 0), got = L.filter(l => l.t === 'out').reduce((a, l) => a + (l.fee || 0), 0);
  const rated = L.filter(l => l.rating), avg = rated.length ? GRADE_ORDER[Math.round(rated.reduce((a, l) => a + GRADE_ORDER.indexOf(l.rating.g), 0) / rated.length)] : null;
  const verb = l => l.t === 'in' ? 'Signed' : l.t === 'out' ? 'Sold' : 'Renewed';
  const det = l => l.t === 'in' ? `from ${esc(l.from || 'unknown')}` : l.t === 'out' ? `to ${esc(l.to || 'unknown')}${l.paid ? ' · paid ' + fmtM(l.paid) : ''}` : `${l.years || '?'} ${l.years === 1 ? 'year' : 'years'}${l.was ? ' · was ' + fmtW(l.was) + '/wk' : ''}`;
  const row = l => `<li class="trow hist"><div class="t-main"><b>${verb(l)} ${esc(l.n)}</b><small>Season ${l.s}, week ${l.w}${l.pos ? ' · ' + l.pos + ', ' + l.age : ''} · ${det(l)}${l.nation && l.nation !== S.nation ? ' · ' + esc(TL.NATIONS[l.nation].name) : ''}</small>${l.rating ? `<small class="why">${esc(l.rating.notes.join(' · '))}</small>` : ''}</div><span class="t-num"><b class="num">${l.t === 'renew' ? '–' : l.fee ? (l.t === 'out' ? '+' : '−') + fmtM(l.fee) : 'Free'}</b><small>fee</small></span><span class="t-num"><b class="num">${l.wage ? fmtW(l.wage) : '–'}</b><small>per week</small></span>${dealGrade(l.rating)}</li>`;
  return `<section class="panel"><div class="p-h"><h2>Transfer history</h2><span class="label">every deal, rated</span></div>
    <div class="clubline" style="grid-template-columns:repeat(4,minmax(0,1fr));margin-bottom:12px"><div><span class="label">Spent</span><b class="num">${fmtM(roundM(spent))}</b></div><div><span class="label">Received</span><b class="num">${fmtM(roundM(got))}</b></div><div><span class="label">Net</span><b class="num">${got - spent >= 0 ? '+' : '−'}${fmtM(roundM(Math.abs(got - spent)))}</b></div><div><span class="label">Average deal</span><b>${avg ? avg : '–'}</b></div></div>
    <div class="chips" role="group" aria-label="Show">${[['all', 'All'], ['in', 'Signings'], ['out', 'Sales'], ['renew', 'Renewals']].map(([k, l]) => `<button class="chip${f === k ? ' on' : ''}" data-act="hfilter" data-arg="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>
    <ul class="tlist" style="margin-top:10px">${rows.map(row).join('') || '<li class="trow empty">No deals yet.</li>'}</ul></section>`;
}
const roundM = v => Math.round(v * 1000) / 1000;
// where the numbers sit: their ask, your offer, your scout's range, your budget
function numberLine(marks, range) {
  const core = marks.filter(m => m.k !== 'budget'), max = Math.max(...core.map(m => m.v), range ? range[1] : 0) * 1.3 || 1, pc = v => Math.min(100, v / max * 100).toFixed(1);
  marks = marks.filter(m => m.k !== 'budget' || m.v <= max);   // the budget only shows when it is in play
  return `<div class="nline" role="img" aria-label="${esc(marks.map(m => m.l + ' ' + fmtM(m.v)).join(', ') + (range ? ', scout value ' + fmtM(range[0]) + ' to ' + fmtM(range[1]) : ''))}"><div class="nl-track">${range ? `<i class="nl-range" style="left:${pc(range[0])}%;width:${(pc(range[1]) - pc(range[0])).toFixed(1)}%"></i>` : ''}${marks.map(m => `<i class="nl-m ${m.k}" style="left:${pc(m.v)}%"></i>`).join('')}</div>
    <div class="nl-key">${range ? '<span><i class="k-range"></i>Scout value</span>' : ''}${marks.map(m => `<span><i class="k-${m.k}"></i>${m.l}</span>`).join('')}</div></div>`;
}
function patiencePips(left, total) { return `<span class="pips" role="img" aria-label="Patience ${left} of ${total}">${Array.from({ length: total }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span>`; }
function negotiationTable(p) {
  const n = TL.negotiation(p), kn = known(p), wi = TL.windowInfo(), open = wi.open || p.club === 'free', range = TL.valueRange(p), star = S.shortlist.includes(p.id);
  const log = [`<li class="them"><b>${esc(TL.clubLabel(p))}</b> ${n.stage === 'terms' && !(n.hist || []).length ? (p.club === 'loan' ? 'will loan him to you. Agree his wages.' : 'He is a free agent: no fee. Agree his wages.') : `open at <b class="num">${fmtM(n.open || n.ask)}</b>`}</li>`].concat((n.hist || []).map(h => `<li class="you"><b>You</b> offer <b class="num">${fmtM(h.you)}</b></li><li class="them">${h.them === 'accept' ? '<b>Accepted.</b> The fee is agreed.' : h.them === 'walk' ? '<b>They end talks.</b>' : `<b>${esc(h.mood || '')}.</b> They come down to <b class="num">${fmtM(h.them)}</b>`}</li>`)).join('');
  let box = '';
  if (n.stage === 'done') box = '<p class="line-note">Deal done. He is yours.</p>';
  else if (n.stage === 'lost') box = `<p class="line-note">${esc(n.rival)} signed him while you talked.</p>`;
  else if (n.stage === 'dead') box = '<p class="line-note">Talks are over for this window.</p>';
  else if (!open) box = `<p class="line-note">${esc(windowTxt())}. Free agents can sign any time.</p>`;
  else if (n.stage === 'bid') {
    if (!U.bid || U.bid.pid !== p.id) U.bid = { pid: p.id, fee: Math.max(.005, Math.round(Math.max(range ? range[1] : 0, n.ask * .75) * 1000) / 1000), addons: { sellon: false, bonus: false, swap: false }, swap: null };
    const b = U.bid, mood = kn ? TL.bidMood(p, b.fee, b.addons, b.swap) : null, mine = uc().players.filter(x => !x.loan).sort((x, y) => TL.value(y) - TL.value(x));
    box = `<div class="offerbox"><div class="ob-h"><span class="label">Your offer</span>${mood ? `<span class="mood ${mood}">They'd be ${mood.toLowerCase()}</span>` : '<span class="muted">Scout him to read their reaction</span>'}</div>
      <div class="stepper"><button data-act="fee" data-arg="-1" aria-label="Lower offer">−</button><div class="v num" aria-live="polite">${fmtM(b.fee)}</div><button data-act="fee" data-arg="1" aria-label="Raise offer">+</button></div>
      <div class="chips" role="group" aria-label="Deal structure"><button class="chip${b.addons.sellon ? ' on' : ''}" data-act="addon" data-arg="sellon" aria-pressed="${b.addons.sellon}">10% sell-on</button><button class="chip${b.addons.bonus ? ' on' : ''}" data-act="addon" data-arg="bonus" aria-pressed="${b.addons.bonus}">Goal bonus</button><button class="chip${b.addons.swap ? ' on' : ''}" data-act="addon" data-arg="swap" aria-pressed="${b.addons.swap}">Include a player</button></div>
      ${b.addons.swap ? `<select id="swapsel" class="search" aria-label="Player to include"><option value="">Choose a player to include</option>${mine.map(x => `<option value="${x.id}"${b.swap === x.id ? ' selected' : ''}>${esc(x.n)} · ${x.pos} · ${fmtM(TL.value(x))}</option>`).join('')}</select>` : ''}
      ${U.hint[p.id] ? `<p class="line-note">His agent: around ${fmtM(U.hint[p.id])} gets it done.</p>` : ''}
      <div class="neg-actions"><button class="btn" data-act="walk">Walk away</button><button class="btn" data-act="meet">Pay ${fmtM(n.ask)}</button><button class="btn primary" data-act="bid">Offer ${fmtM(b.fee)}</button></div>
      <button class="linkbtn" data-act="agent" ${n.agentUsed || !kn ? 'disabled' : ''}>${n.agentUsed ? 'Agent asked' : 'Ask his agent what it takes'}</button></div>`;
  } else if (n.stage === 'terms') {
    if (!U.terms || U.terms.pid !== p.id) U.terms = { pid: p.id, wage: Math.max(50, Math.round(n.demand * .85 / 10) * 10), years: 2 };
    const t = U.terms, mood = TL.termsMood(p, t.wage), loan = p.club === 'loan';
    box = `<div class="offerbox"><div class="ob-h"><span class="label">${loan ? 'Loan wages' : 'His wages'} · he wants about ${kn ? fmtW(n.demand) : '?'}/wk</span><span class="mood ${mood}">He'd be ${mood.toLowerCase()}</span></div>
      <div class="stepper"><button data-act="wage" data-arg="-1" aria-label="Lower wage">−</button><div class="v num" aria-live="polite">${fmtW(t.wage)}/wk</div><button data-act="wage" data-arg="1" aria-label="Raise wage">+</button></div>
      ${loan ? '<p class="line-note">Loan runs to the end of the season. You pay half.</p>' : `<div class="chips" role="group" aria-label="Contract length">${[1, 2, 3, 4].map(y => `<button class="chip${t.years === y ? ' on' : ''}" data-act="years" data-arg="${y}" aria-pressed="${t.years === y}">${y} ${y === 1 ? 'year' : 'years'}</button>`).join('')}</div>`}
      <div class="neg-actions"><button class="btn" data-act="walk">Walk away</button><button class="btn primary" data-act="terms">Offer ${fmtW(t.wage)}/wk</button></div><span class="muted num">Wage room ${fmtW(TL.wageRoom())}/wk</span></div>`;
  }
  const marks = [{ k: 'ask', l: 'They want', v: n.stage === 'terms' ? (n.fee || 0) : n.ask }, { k: 'budget', l: 'Your budget', v: S.budget }].concat(U.bid && U.bid.pid === p.id && n.stage === 'bid' ? [{ k: 'you', l: 'Your offer', v: U.bid.fee }] : []);
  return `<button class="back" data-act="closep">‹ Transfers</button>
  <section class="neg"><div class="neg-h"><div><span class="label">${n.stage === 'terms' ? 'Contract talks' : 'Buying from ' + esc(TL.clubLabel(p))}</span><h1 class="h-screen">${esc(fullName(p))}</h1><span class="muted">${p.pos} · age ${p.age} · ${kn ? ovr(p) + ' now, ' + p.pot + ' potential · earns ' + fmtW(p.wage) + '/wk' : 'not scouted yet'}</span></div>
    <div class="neg-meta"><div><span class="label">${n.stage === 'terms' ? 'His patience' : 'Their patience'}</span>${n.stage === 'terms' ? patiencePips(Math.max(0, n.wPatience == null ? 3 : n.wPatience), 3) : patiencePips(n.tries, n.patience0 || 3)}</div><div><span class="label">Window</span><b class="num">${wi.open ? weeksTxt(wi.left) : 'shut'}</b></div></div></div>
    <div class="neg-grid"><div class="panel"><div class="p-h"><h2>The numbers</h2></div>${n.stage === 'bid' ? numberLine(marks, range) : ''}
      ${n.stage === 'terms' ? `<dl class="kv"><dt>Fee</dt><dd class="num">${n.fee ? fmtM(n.fee) + ' agreed' : 'None'}</dd><dt>He wants</dt><dd class="num">${kn ? fmtW(n.demand) + '/wk' : '?'}</dd><dt>Earns now</dt><dd class="num">${fmtW(p.wage)}/wk</dd><dt>Your wage room</dt><dd class="num">${fmtW(TL.wageRoom())}/wk</dd><dt>Your scout says</dt><dd class="num">${rangeTxt(p)}</dd></dl>`
      : `<dl class="kv"><dt>They want</dt><dd class="num">${fmtM(n.ask)}</dd><dt>Your scout says</dt><dd class="num">${rangeTxt(p)}</dd><dt>Your budget</dt><dd class="num">${fmtM(S.budget)}</dd><dt>Other clubs</dt><dd>${n.rival ? esc(n.rival) + ' are interested. The price rises each week.' : 'None known'}</dd></dl>`}
      <div class="neg-links"><button class="linkbtn" data-act="fullprof" data-arg="${p.id}">Full profile</button><button class="linkbtn" data-act="star" data-arg="${p.id}" aria-pressed="${star}">${star ? 'On your shortlist' : 'Add to shortlist'}</button></div></div>
    <div class="panel"><div class="p-h"><h2>The talks</h2></div><ol class="talklog">${log}</ol>${box}</div></div></section>`;
}
function saleTable(o) {
  const p = TL.playerById(o.pid); if (!p) { U.sale = null; return transfersView(); }
  if (!U.counter || U.counter.id !== o.id) U.counter = { id: o.id, ask: Math.round(o.fee * 1.15 * 1000) / 1000 };
  const log = [`<li class="them"><b>${esc(o.from)}</b> open at <b class="num">${fmtM(o.open || o.fee)}</b></li>`].concat((o.hist || []).map(h => `<li class="you"><b>You</b> ask for <b class="num">${fmtM(h.you)}</b></li><li class="them">${h.them === 'agree' ? `<b>Agreed</b> at <b class="num">${fmtM(h.you)}</b>` : `They come up to <b class="num">${fmtM(h.them)}</b>`}</li>`)).join('');
  const val = TL.value(p);
  return `<button class="back" data-act="saleclose">‹ Transfers</button>
  <section class="neg"><div class="neg-h"><div><span class="label">Selling to ${esc(o.from)}</span><h1 class="h-screen">${esc(fullName(p))}</h1><span class="muted">${p.pos} · age ${p.age} · ${ovr(p)} now, ${p.pot} potential · earns ${fmtW(p.wage)}/wk</span></div>
    <div class="neg-meta"><div><span class="label">Their patience</span>${patiencePips(o.patience == null ? 3 : o.patience, 3)}</div><div><span class="label">Expires</span><b class="num">${weeksTxt(o.expires - S.week)}</b></div></div></div>
    <div class="neg-grid"><div class="panel"><div class="p-h"><h2>The numbers</h2></div>${numberLine([{ k: 'ask', l: 'Their bid', v: o.fee }, { k: 'you', l: 'Your ask', v: U.counter.ask }, { k: 'budget', l: 'His value', v: val }], null)}
      <dl class="kv"><dt>Their bid</dt><dd class="num">${fmtM(o.fee)}</dd><dt>His value</dt><dd class="num">${fmtM(val)}</dd><dt>You paid</dt><dd class="num">${p.paid ? fmtM(p.paid) : 'Nothing'}</dd><dt>In your XI</dt><dd>${S.lineup.includes(p.id) ? 'Yes. You need a replacement.' : 'No'}</dd></dl></div>
    <div class="panel"><div class="p-h"><h2>The talks</h2></div><ol class="talklog">${log}</ol>
      <div class="offerbox">${o.agreed ? `<p class="line-note">They agreed to ${fmtM(o.fee)}.</p><div class="neg-actions"><button class="btn" data-act="offer" data-arg="${o.id}:0">Keep him</button><button class="btn primary" data-act="offer" data-arg="${o.id}:1">Sell for ${fmtM(o.fee)}</button></div>` : `<div class="ob-h"><span class="label">Your asking price</span></div>
        <div class="stepper"><button data-act="cask" data-arg="-1" aria-label="Lower ask">−</button><div class="v num" aria-live="polite">${fmtM(U.counter.ask)}</div><button data-act="cask" data-arg="1" aria-label="Raise ask">+</button></div>
        <div class="neg-actions"><button class="btn" data-act="offer" data-arg="${o.id}:0">Reject</button><button class="btn" data-act="offer" data-arg="${o.id}:1">Accept ${fmtM(o.fee)}</button><button class="btn primary" data-act="csend">Ask ${fmtM(U.counter.ask)}</button></div>
        <span class="muted">Push too hard and they walk.</span>`}</div></div></div></section>`;
}
// ---------- Club: money and contracts, the calendar, career and the table ----------
function officeView() {
  const t = ['money', 'season', 'calendar', 'career'].includes(U.ctab) ? U.ctab : 'season';
  U._noH = true; const body = t === 'season' ? seasonView2() : t === 'calendar' ? calendarView() : t === 'career' ? careerView() : moneyView(); U._noH = false;
  return `<div class="screen-top"><h1 class="h-screen">Club</h1><span class="label">${esc(uc().name)} · ${esc(TL.tierName())}</span></div>
    <div class="segtabs" role="tablist">${[['season', 'Season'], ['money', 'Money & contracts'], ['calendar', 'Calendar'], ['career', 'Career & table']].map(([k, l]) => `<button role="tab" class="${t === k ? 'on' : ''}" data-act="clubtab" data-arg="${k}" aria-selected="${t === k}">${l}</button>`).join('')}</div><div style="margin-top:10px">${body}</div>`;
}

// ---------- shell ----------
const TABS = [['hub', 'Desk'], ['market', 'Transfers'], ['squad', 'Squad'], ['office', 'Club']];
const TAB_ROUTE = { scout: ['market', 'mtab', 'scouting'], calendar: ['office', 'ctab', 'calendar'], career: ['office', 'ctab', 'career'], todo: ['hub'] };   // old screens live inside the four tabs
function routeTab() { const r = TAB_ROUTE[U.tab]; if (!r) return; U.tab = r[0]; if (r[1]) U[r[1]] = r[2]; }
function navButtons() {
  const dot = { hub: deskCalls().some(k => k.rank === 1), market: (S.offers || []).length > 0 || !!S.reportReady };
  return TABS.map(([k, l]) => `<button class="nb${U.tab === k ? ' on' : ''}" data-act="tab" data-arg="${k}" aria-current="${U.tab === k ? 'page' : 'false'}">${icon(k)}<span>${l}</span>${dot[k] ? '<i class="dot" aria-label="new"></i>' : ''}</button>`).join('');
}
function header() {
  const c = uc();
  const sub = S.end || S.seasonOver ? 'Season ' + S.season + ' over' : TL.calLabel();
  return `<header class="top"><div class="brand">${crest(c, 42)}<div style="min-width:0"><div class="display">${esc(c.name)}</div><div class="sub">${tierMark(S.league.tier)} · ${esc(sub)}</div></div></div>
  <nav class="topnav" aria-label="Main">${navButtons()}</nav>
  <div class="right"><button class="mutebtn" data-act="mute" aria-label="${SFX.muted() ? 'Turn sound on' : 'Turn sound off'}">${icon(SFX.muted() ? 'mute' : 'snd', 20)}</button></div></header>`;
}
function render() {
  applyTheme();
  const fid = document.activeElement && document.activeElement.id, fs = document.activeElement && document.activeElement.selectionStart, fk = fid ? null : focusKey(), sk = screenKey();
  if (!S || !S.started) { app.innerHTML = `<main>${onboarding()}</main>`; ov.innerHTML = ''; renderTut(); keyboardify(app); ensureH1('Touchline'); restoreFocus(fid, fs); restoreKey(fk, sk); return; }
  if ((S.seasonOver || S.sacked || S.end) && !U.result) { app.innerHTML = header() + `<main>${seasonView()}</main>`; ov.innerHTML = ''; renderTut(); keyboardify(app); ensureH1('Season over'); restoreKey(fk, sk); return; }
  let body;
  if (U.result || S.match) body = matchView();
  else if (U.prematch) body = prematchView();
  else { routeTab(); body = { hub: hubView, squad: squadView, market: transfersView, office: officeView }[U.tab](); }
  app.innerHTML = header() + `<main>${body}</main>` + (S.match && !S.match.done ? '' : `<nav class="tabbar" aria-label="Main"><div class="in">${navButtons()}</div></nav>`);
  renderOverlay();
  renderTut();
  animateMarkers();
  ensureBallLoop();
  document.querySelectorAll('[data-count]').forEach(el => { const to = +el.dataset.count; if (!to || reduced()) return; const t0 = performance.now(); el.removeAttribute('data-count'); const step = now => { const k = Math.min(1, (now - t0) / 700); el.textContent = '+' + Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); });
  keyboardify(app); keyboardify(ov);
  ensureH1(U.result ? 'Full time' : S.match ? 'Live match' : U.prematch ? 'Pre-match' : ({ hub: 'Your calls', market: 'Transfers', squad: 'Squad', office: 'Club' }[U.tab] || U.tab));
  restoreFocus(fid, fs); restoreKey(fk, sk);
}
function ensureH1(title) { const mn = app.querySelector('main'); if (mn && !app.querySelector('h1')) mn.insertAdjacentHTML('afterbegin', `<h1 class="sr-only">${esc(title)}</h1>`); }
function restoreFocus(id, pos) { if (!id) return; const el = document.getElementById(id); if (el) { el.focus(); if (pos != null && el.setSelectionRange) try { el.setSelectionRange(pos, pos); } catch (e) {} } }

// ---------- onboarding ----------
function stepsBar(n) { return `<div class="steps" role="img" aria-label="Step ${n} of 6">${[1, 2, 3, 4, 5, 6].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`; }
function draft() { return U.draft || (U.draft = { currency: 'EUR', nation: 'iberia', hometown: null, name: '', born: '', age: 34, look: { skin: 1, hairC: 0, hair: 'short', beard: 'stubble', jacket: '#2F5BFF' } }); }
function onboarding() {
  const st = S ? (S.onb || 'flashback') : U.step;
  if (st === 'title') return `<div class="title-screen"><div class="brandband"><svg width="72" height="72" viewBox="0 0 120 120" aria-label="Touchline mark"><rect x="6" y="14" width="80" height="30" fill="#000"/><rect x="31" y="14" width="30" height="96" fill="#000"/><line x1="46" y1="52" x2="46" y2="100" stroke="var(--primary)" stroke-width="3"/><circle cx="100" cy="29" r="16" fill="#000" stroke="var(--primary)" stroke-width="4"/><path d="M100 21 L107.6 26.5 L104.7 35.5 L95.3 35.5 L92.4 26.5 Z" style="fill:var(--primary)"/></svg><div class="label">A coaching career game</div><div class="display big-t">Touchline</div><p>Start in the mud. Coach your way to the summit.</p></div>
    <button class="btn primary big" data-act="go" data-arg="currency">New career</button><p class="muted" style="text-align:center;margin:0;font-size:13px">One save slot. Everything saves automatically.</p></div>`;
  if (st === 'currency') {
    const d = draft();
    return `<div class="onb">${stepsBar(1)}<div><h1 class="display" style="font-size:36px;margin:0">Pick a currency</h1><p class="muted" style="margin:6px 0 0">Every fee and wage shows in this. You can change it later on the Career page.</p></div>
    <div class="list">${TL.CURRENCIES.map(c => `<button class="optcard${d.currency === c.code ? ' on' : ''}" data-act="currency" data-arg="${c.code}" aria-pressed="${d.currency === c.code}"><div class="hd"><div class="display" style="font-size:44px;width:56px;text-align:center">${esc(c.symbol)}</div><div><b>${esc(c.name)}</b><div class="muted" style="font:600 13px/1.4 Archivo,sans-serif">Budget ${esc(c.symbol)}6.8M · wages ${esc(c.symbol)}18K/wk</div></div></div></button>`).join('')}</div>
    <button class="btn primary big" data-act="go" data-arg="nation">Continue</button></div>`;
  }
  if (st === 'nation') {
    const d = draft();
    return `<div class="onb world-select">${stepsBar(2)}<div class="onb-title"><span class="label">New career</span><h1 class="display">Pick a world</h1><p class="muted">64 clubs · four tiers</p></div>
    <div class="world-grid">${TL.START_REGIONS.map(P => `<button class="world-card${d.nation === P.id ? ' on' : ''}" data-act="nation" data-arg="${P.id}" aria-pressed="${d.nation === P.id}" style="--region-color:${P.nationColor}">${nationTile(P, 120)}<span class="world-meta"><b class="display">${esc(P.name)}</b><span>16 clubs · four tiers</span><i>${P.tiers.map((t, i) => `<em>${i + 1}. ${esc(t)}</em>`).join('')}</i></span><span class="world-arrow" aria-hidden="true">→</span></button>`).join('')}</div>
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><button class="btn" data-act="go" data-arg="currency">Back</button><button class="btn primary big" data-act="go" data-arg="hometown">Continue</button></div></div>`;
  }
  if (st === 'hometown') {
    const d = draft(), P = TL.NATIONS[d.nation], opts = TL.starters(d.nation), cur = d.hometown || opts[0].wid;
    const cards = opts.map(o => ({ o, team: TL.clubPreview(d.nation, o.wid) }));
    const selected = cards.find(x => x.o.wid === cur) || cards[0], team = selected.team, club = team.club;
    const ratings = t => `<span class="club-rating"><b>${t.value}</b><small>${t.label}</small><i aria-hidden="true"><em style="width:${t.value}%"></em></i></span>`;
    const playerTiles = team.stars.map(p => `<span class="spotlight-player">${avatar(pLook(p, club.kit), 52)}<b>${esc(TL.fullName(p.fn, p.n.split(' ').slice(1).join(' '), d.nation))}</b><small>${p.pos} · ${ovr(p)}</small></span>`).join('');
    return `<div class="onb club-select">${stepsBar(3)}<div class="onb-title"><span class="label">${esc(P.name)} · ${esc(P.tiers[0])}</span><h1 class="display">Choose your club</h1><p class="muted">${cards.length} clubs · your first job</p></div>
    <section class="club-feature" style="--club-primary:${club.kit};--club-secondary:${club.kit2}" aria-label="Selected club">
      <div class="club-feature-head">${crest(club, 76)}<div><span class="label">Your club · ${esc(P.tiers[0])}</span><h2 class="display">${esc(club.name)}</h2><p>${esc(club.town)} · ${esc(club.hook)}</p></div>${kit(club.kit, club.kit2, null, 60)}</div>
      <div class="club-ratings" role="group" aria-label="Team ratings">${ratings({ label: 'ATT', value: team.stats.attack })}${ratings({ label: 'MID', value: team.stats.midfield })}${ratings({ label: 'DEF', value: team.stats.defense })}</div>
      <div class="club-spotlights"><span class="label">Players to watch</span><div>${playerTiles}</div></div>
    </section>
    <div class="club-grid" aria-label="Choose a club">${cards.map(({ o, team: t }) => `<button class="club-option${cur === o.wid ? ' on' : ''}" data-act="hometown" data-arg="${o.wid}" aria-pressed="${cur === o.wid}" style="--club-primary:${t.club.kit};--club-secondary:${t.club.kit2}">
      <span class="club-option-top">${crest(t.club, 50)}<span><b>${esc(o.name)}</b><small>${esc(o.town)} · ${esc(o.region)}</small></span>${kit(t.club.kit, t.club.kit2, null, 40)}</span>
      <span class="club-option-hook">${esc(o.hook)}</span><span class="club-option-ratings">${ratings({ label: 'ATT', value: t.stats.attack })}${ratings({ label: 'MID', value: t.stats.midfield })}${ratings({ label: 'DEF', value: t.stats.defense })}</span>
    </button>`).join('')}</div>
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><button class="btn" data-act="go" data-arg="nation">Back</button><button class="btn primary big" data-act="go" data-arg="manager">Continue</button></div></div>`;
  }
  if (st === 'manager') {
    const d = draft(), P = TL.NATIONS[d.nation], L = d.look, home = TL.starters(d.nation).find(o => o.wid === d.hometown) || TL.starters(d.nation)[0];
    const sw = (key, arr) => `<div class="swatches">${arr.map((c, i) => `<button class="sw${(key === 'jacket' ? L.jacket === c : L[key] === i) ? ' on' : ''}" style="background:${c}" data-act="look" data-arg="${key}:${key === 'jacket' ? c : i}" aria-label="${key} option ${i + 1}"></button>`).join('')}</div>`;
    return `<div class="onb">${stepsBar(4)}<div><h1 class="display" style="font-size:36px;margin:0">Your manager</h1><p class="muted" style="margin:6px 0 0">Who walks out to the touchline?</p></div>
    <div class="card avatar-edit"><div id="avprev">${avatar(L, 140)}</div><div class="stack">
      <div class="field"><label class="label" for="mname">Name</label><input id="mname" class="search" maxlength="24" placeholder="Your name" value="${esc(d.name)}" autocomplete="off"></div>
      <div class="field"><label class="label" for="mborn">Place of birth</label><input id="mborn" class="search" maxlength="28" list="towns" placeholder="${esc(home.town)}" value="${esc(d.born)}" autocomplete="off"><datalist id="towns">${P.towns.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
      <div class="field"><span class="label">Age</span><div class="stepper" style="grid-template-columns:44px 1fr 44px"><button data-act="age" data-arg="-1" aria-label="Younger">−</button><div class="display v" style="font-size:28px">${d.age}</div><button data-act="age" data-arg="1" aria-label="Older">+</button></div></div>
    </div></div>
    <div class="card stack"><div class="field"><span class="label">Skin</span>${sw('skin', LOOK.skin)}</div><div class="field"><span class="label">Hair</span><div class="chips">${LOOK.hair.map(h => `<button class="chip${L.hair === h ? ' on' : ''}" data-act="look" data-arg="hair:${h}">${h[0].toUpperCase() + h.slice(1)}</button>`).join('')}</div>${sw('hairC', LOOK.hairC)}</div><div class="field"><span class="label">Beard</span><div class="chips">${LOOK.beard.map(b => `<button class="chip${L.beard === b ? ' on' : ''}" data-act="look" data-arg="beard:${b}">${b[0].toUpperCase() + b.slice(1)}</button>`).join('')}</div></div><div class="field"><span class="label">Tracksuit</span>${sw('jacket', LOOK.jacket)}</div></div>
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><button class="btn" data-act="go" data-arg="hometown">Back</button><button class="btn primary big" data-act="begin">Continue</button></div></div>`;
  }
  if (st === 'flashback') return flashbackView();
  if (st === 'scout') {
    const cur = U.scoutPick || 'local';
    return `<div class="onb">${stepsBar(6)}<div><h1 class="display" style="font-size:36px;margin:0">Pick a scout</h1><p class="muted" style="margin:6px 0 0">Every scout starts with one star. They earn more by finding players for you.</p></div>
    <div class="list">${TL.SCOUTS.map((s, i) => `<button class="optcard${cur === s.id ? ' on' : ''}" data-act="scoutpick" data-arg="${s.id}" aria-pressed="${cur === s.id}"><div class="hd">${avatar(SCOUT_LOOK[s.id], 56)}<div><b>${esc(s.name)}</b>${starsSvg(1, 14)}</div></div><span style="font:600 14px/1.4 Archivo,sans-serif">${esc(s.note)}</span></button>`).join('')}</div>
    <button class="btn primary big" data-act="scoutok">Hire scout and take the job</button></div>`;
  }
  return '';
}
function shortOf(name) { const w = name.split(' ').filter(x => !/^(CD|UD|CF|CE|SC|SD|GD|FC|US|AC|AS|SS|IL|IF|FK|BK|SK|Club|Racing|Atlético|Deportivo|Polisportiva|Unione|Virtus|de|da|do|del)$/.test(x)); return ((w.length > 1 ? w[0].slice(0, 2) + w[1][0] : (w[0] || name).slice(0, 3))).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function crowdSvg(n, color) { let s = ''; for (let i = 0; i < n; i++) { const x = (i * 37) % 400, y = 18 + ((i * 13) % 22); s += `<circle cx="${x}" cy="${y}" r="${5 + (i % 3)}" fill="${i % 4 === 0 ? color : 'rgba(255,255,255,.18)'}"/>`; } return `<svg class="crowd" viewBox="0 0 400 46" preserveAspectRatio="none" aria-hidden="true">${s}</svg>`; }
function flashbackView() {
  const f = S.coach.flash, P = TL.NATIONS[S.nation];
  const tierLabel = P.tiers[f.tier];
  if (U.flash === 0) return `<div class="onb">${stepsBar(5)}<div class="flash"><div class="lights"></div><div class="in"><div class="label" style="color:rgba(255,255,255,.7)">Before the touchline</div><div class="display year">${f.year}</div>
    <div style="display:flex;gap:14px;align-items:center">${kit(f.kit, f.kit2, 7, 72)}<div><div class="display" style="font-size:26px">${esc(f.club)}</div><div style="font:600 14px/1.4 Archivo,sans-serif;opacity:.85">${esc(tierLabel)} · you were their ${esc(f.pos)}</div></div></div>
    ${crowdSvg(60, f.kit)}
    <p style="margin:0;font:600 16px/1.5 Archivo,sans-serif">Final day. 90 minutes gone. All square. The ball drops to you.</p>
    <button class="btn primary big" data-act="flashshot">Take the shot</button></div></div></div>`;
  const scored = U.flashRes === 'goal';
  return `<div class="onb">${stepsBar(5)}<div class="flash"><div class="lights"></div><div class="in"><div class="display year" style="color:${scored ? 'var(--lime)' : '#fff'}">${scored ? 'Goal' : 'So close'}</div>
    <p style="margin:0;font:600 16px/1.5 Archivo,sans-serif">${scored ? `${esc(f.club)} won it. That night the whole town sang your name.` : `The keeper got a hand to it. You'd replay that moment for years.`}</p>
    <p style="margin:0;font:600 16px/1.5 Archivo,sans-serif">Two years later your knee went. Boots in the cupboard. The game never left you.</p>
    <div style="border-top:1px solid rgba(255,255,255,.2);padding-top:12px"><div class="label" style="color:rgba(255,255,255,.7)">Now</div><div class="display" style="font-size:30px">${esc(P.tiers[0])}</div><p style="margin:4px 0 0;font:600 15px/1.4 Archivo,sans-serif;opacity:.85">${esc(P.tierNotes[0])}. Coach rating ${TL.coachRating()}. Nobody knows your name yet.</p></div>
    <button class="btn primary big" data-act="flashdone">Find a scout</button></div></div></div>`;
}

// ---------- hub ----------
function leagueTable(rows) {
  return `<div class="scroll-x"><table class="lt"><thead><tr><th scope="col" class="num">#</th><th scope="col" class="club">Club</th><th scope="col">P</th><th scope="col">GD</th><th scope="col">Pts</th></tr></thead><tbody>${rows.map(({ r, i }) => `<tr class="${r.c.id === S.clubId ? 'me ' : ''}${tierRow(i)}"><td class="num">${i + 1}</td><td class="club">${esc(r.c.name)}</td><td>${r.p}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td><b>${r.pts}</b></td></tr>`).join('')}</tbody></table></div>`;
}

function keyPlayers(c) {
  const ps = c.players.slice(), used = new Set(), out = [];
  const take = (p, role, col) => { if (p && !used.has(p.id)) { used.add(p.id); out.push([p, role, col]); } };
  take(ps.slice().sort((a, b) => ovr(b) - ovr(a))[0], 'Star', 'var(--amber)');
  const sc = ps.filter(p => (p.goals || 0) > 0).sort((a, b) => b.goals - a.goals)[0];
  take(sc, 'Top scorer · ' + (sc ? sc.goals : 0), 'var(--lime)');
  take(ps.filter(p => p.age <= 21).sort((a, b) => b.pot - a.pot)[0], 'Wonderkid', 'var(--sky)');
  take(ps.filter(p => p.age >= 28).sort((a, b) => ovr(b) - ovr(a))[0], 'Captain', 'var(--pink)');
  take(ps.slice().sort((a, b) => b.a[3] - a.a[3])[0], 'Brains', 'var(--teal)');
  return out.slice(0, 4);
}
function pickedForYou() {
  const rows = TL.marketRows().filter(e => e.type === 'free' || e.type === 'loan' || TL.askingPrice(e.p) <= S.budget);
  const c = uc(), have = { GK: 0, DEF: 0, MID: 0, FWD: 0 }; c.players.forEach(p => have[p.pos]++);
  const avgPos = pos => { const ps = c.players.filter(p => p.pos === pos).map(ovr).sort((a, b) => b - a).slice(0, pos === 'GK' ? 1 : 3); return ps.reduce((s, x) => s + x, 0) / Math.max(1, ps.length); };
  const score = e => (ovr(e.p) - avgPos(e.p.pos)) * 2 + (e.p.pot - ovr(e.p)) * .4 + (e.p.hot ? 12 : 0) - (e.type === 'transfer' || e.type === 'scouted' ? TL.askingPrice(e.p) / Math.max(.01, S.budget) * 6 : 0);
  const out = [];
  ['FWD', 'MID', 'DEF', 'GK'].forEach(pos => { const best = rows.filter(e => e.p.pos === pos).sort((a, b) => score(b) - score(a))[0]; if (best && score(best) > -6) out.push(best); });
  return out.slice(0, 4);
}
// ---------- squad ----------
function squadView() {
  const own = U.player && TL.playerById(U.player);
  if (own && own.club === S.clubId) return ownPlayerView(own);
  const c = uc(); TL.fillLineup();
  const slots = TL.FORMATIONS[S.formation], lay = TL.LAYOUT[S.formation];
  const fnCount = {}; c.players.forEach(p => { const f = firstName(p); fnCount[f] = (fnCount[f] || 0) + 1; });
  const shortN = p => fnCount[firstName(p)] > 1 ? p.n.split(' ').slice(-1)[0] : firstName(p);
  const toks = S.lineup.map((id, i) => {
    const p = c.players.find(x => x.id === id), [x, y] = lay[i], sel = U.sel && U.sel.slot === i;
    if (!p) return `<button class="tok empty${sel ? ' sel' : ''}" style="left:${x}%;top:${100 - y}%" data-act="slot" data-arg="${i}" aria-label="Empty ${slots[i]} slot">${kit('#DEE1E6', null, '+', 40)}<span class="nm">Need ${slots[i]}</span></button>`;
    const oop = p.pos !== slots[i];
    return `<button class="tok${sel ? ' sel' : ''}${oop ? ' oop' : ''}" style="left:${x}%;top:${100 - y}%;--kc:${c.kit};--kt:${darkC(c.kit) ? '#fff' : '#0B0D12'}" data-act="slot" data-arg="${i}" aria-label="${esc(fullName(p))}, ${p.pos}, rated ${ovr(p)}${oop ? ', out of position' : ''}"><span class="head">${avatar(pLook(p, c.kit), 46)}</span><span class="num">${p.kit}</span><span class="rt">${ovr(p)}</span><span class="nm">${esc(shortN(p))}</span></button>`;
  }).join('');
  const inXI = new Set(S.lineup);
  const bench = c.players.filter(p => !inXI.has(p.id)).sort((a, b) => ovr(b) - ovr(a));
  const seg = (k, labels) => `<div class="seg" role="group">${labels.map((l, i) => `<button class="${S.tactics[k] === i ? 'on' : ''}" data-act="tac" data-arg="${k}:${i}" aria-pressed="${S.tactics[k] === i}">${l}</button>`).join('')}</div><div class="hint">${TAC_HINT[k][S.tactics[k]]}</div>`;
  const train = [['balanced', 'Balanced'], ['shooting', 'Shot Power'], ['technical', 'Technical'], ['defending', 'Defending'], ['iq', 'IQ'], ['passing', 'Passing'], ['fitness', 'Fitness']];
  const order = ['GK', 'DEF', 'MID', 'FWD'];
  const sortChips = `<div class="chips"><span class="label" style="align-self:center">Sort by</span><button class="chip${U.sqSort == null ? ' on' : ''}" data-act="sqsort" data-arg="pos">Position</button><button class="chip${U.sqSort === -1 ? ' on' : ''}" data-act="sqsort" data-arg="-1">Rating</button>${TL.ATTR.map((a, i) => `<button class="chip${U.sqSort === i ? ' on' : ''}" data-act="sqsort" data-arg="${i}">${a}</button>`).join('')}</div>`;
  const sqCard = p => { const best = p.a.indexOf(Math.max(...p.a)); const show = U.sqSort != null && U.sqSort >= 0 ? U.sqSort : best; return `<button class="sqc" data-act="ownp" data-arg="${p.id}">${avatar(pLook(p, c.kit), 46)}<div style="min-width:0"><div class="nm3">${esc(fullName(p))}${p.inj ? ' <span class="down">✚</span>' : ''}</div><div class="sub3">${p.pos} · ${p.age} · morale <span class="num">${Math.round(p.mor)}</span> · ${persOf(p)}</div><div class="sub3"><b style="color:var(--text)">${TL.ATTR[show]} ${p.a[show]}</b></div></div><div class="o">${ovr(p)}<small style="color:var(--black);background:var(--gold);border:1px solid var(--black);padding:2px 5px;margin-top:3px">POT ${p.pot}</small></div></button>`; };
  const PCOL = { GK: 'var(--amber)', DEF: 'var(--sky)', MID: 'var(--lime)', FWD: 'var(--pink)' }, PNAME = { GK: 'Goalkeepers', DEF: 'Defenders', MID: 'Midfielders', FWD: 'Forwards' };
  const groups = U.sqSort == null ? order.map(pos => { const ps = c.players.filter(p => p.pos === pos).sort((a, b) => ovr(b) - ovr(a)); return `<div class="poshead"><i style="background:${PCOL[pos]}"></i>${PNAME[pos]} · ${ps.length}</div><div class="sqgrid">${ps.map(sqCard).join('')}</div>`; }).join('') : `<div class="sqgrid" style="margin-top:10px">${c.players.slice().sort(U.sqSort === -1 ? ((a, b) => ovr(b) - ovr(a)) : ((a, b) => b.a[U.sqSort] - a.a[U.sqSort])).map(sqCard).join('')}</div>`;
  const full = U.fullSquad ? `${sortChips}${groups}<button class="morebtn" style="margin-top:10px" data-act="fullsquad">Hide full squad</button>` : `<button class="morebtn" data-act="fullsquad">Meet all ${c.players.length} players</button>`;
  const prow = p => { const xi = inXI.has(p.id); return `<li class="prow${xi ? ' inxi' : ''}"><button class="pr-main" data-act="ownp" data-arg="${p.id}">${avatar(pLook(p, c.kit), 40)}<span class="pr-txt"><b>${esc(fullName(p))}${xi ? ' <span class="xi">XI</span>' : ''}${p.upAt != null && (S.calIdx || 0) - p.upAt <= 2 ? ' <span class="upmark" aria-label="improved recently">▲</span>' : ''}${p.inj ? ' <span class="down">✚ injured</span>' : ''}${p.listed ? ' <span class="muted">· listed</span>' : ''}</b><small>${p.age} · morale ${Math.round(p.mor)} · ${p.loan ? 'on loan' : p.con + (p.con === 1 ? ' year left' : ' years left')} · ${fmtW(p.wage)}/wk</small><span class="fitbar" role="meter" aria-label="Fitness ${p.fit}%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.fit}"><i style="width:${p.fit}%"></i></span></span></button><span class="pr-form">${(() => { const ss = ssOf(p); return ss ? `<b class="num">${avgR(ss)}</b>${sparkline(ss.last.slice(-5), 48, 16, fullName(p) + ' last ratings')}<small>${ss.apps} apps · ${ss.goals} g</small>` : '<small class="muted">no apps</small>'; })()}</span><span class="pr-ovr"><b class="num">${ovr(p)}</b><small>/ ${p.pot}</small></span>${p.inj ? '<span></span>' : `<button class="btn${xi ? '' : ' primary'}" data-act="${xi ? 'dropp' : 'startp'}" data-arg="${p.id}">${xi ? 'Bench' : 'Start'}</button>`}</li>`; };
  const rows = order.map(pos => { const ps = c.players.filter(p => p.pos === pos).sort((a, b) => inXI.has(b.id) - inXI.has(a.id) || ovr(b) - ovr(a)); return `<li class="poshead2">${PNAME[pos]} <span class="num">${ps.filter(p => inXI.has(p.id)).length}/${slots.filter(x => x === pos).length} starting</span></li>${ps.map(prow).join('')}`; }).join('');
  const sqt = ['sheet', 'players', 'tactics'].includes(U.sqtab) ? U.sqtab : 'sheet';
  const sub = `<div class="segtabs" role="tablist">${[['sheet', 'Team sheet'], ['players', 'Players'], ['tactics', 'Tactics & training']].map(([k, l]) => `<button role="tab" class="${sqt === k ? 'on' : ''}" data-act="sqtab" data-arg="${k}" aria-selected="${sqt === k}">${l}</button>`).join('')}</div>`;
  const head = `<div class="screen-top"><h1 class="h-screen">Squad</h1><span class="label">${S.formation} · team rating <b class="num">${TL.teamOvr(c, S.lineup)}</b> · ${c.players.length} players</span></div>${sub}`;
  if (sqt === 'players') return `${head}<section class="panel" style="margin-top:10px"><div class="p-h"><h2>Players</h2><span class="label">Start puts him in the XI · tap a name for his profile</span></div><ul class="tlist">${rows}</ul></section>`;
  if (sqt === 'tactics') return `${head}<div class="grid2" style="margin-top:10px"><div class="stack">${impactPanel(S.lineup)}</div><div class="stack"><section class="card stripe tac" style="--sc:var(--electric)"><div class="sec-h" style="margin-top:0"><h2>Tactics</h2></div><div><div class="lab label">Pressing</div>${seg('press', ['Sit back', 'Balanced', 'High press'])}</div><div><div class="lab label">Width</div>${seg('width', ['Narrow', 'Balanced', 'Wide'])}</div><div><div class="lab label">Tempo</div>${seg('tempo', ['Patient', 'Balanced', 'Direct'])}</div></section>
    <section class="card stripe" style="--sc:var(--lime)"><div class="sec-h" style="margin-top:0"><h2>Training focus</h2></div><div class="chips">${train.map(([k, l]) => `<button class="chip${S.training === k ? ' on' : ''}" data-act="train" data-arg="${k}" aria-pressed="${S.training === k}">${l}</button>`).join('')}</div></section></div></div>`;
  const selId = U.sel ? (U.sel.slot != null ? S.lineup[U.sel.slot] : U.sel.bench) : null, selP = selId && c.players.find(x => x.id === selId);
  const selBar = selP ? `<div class="selbar" role="status"><span>${avatar(pLook(selP, c.kit), 32)} <b>${esc(fullName(selP))}</b> <span class="muted">${selP.pos} · ${ovr(selP)} · fit ${selP.fit}%</span></span><span class="muted" style="font-size:13px">${U.sel.slot != null ? 'Tap a bench player or another shirt to swap' : 'Tap a shirt to bring him on'}</span><button class="btn" data-act="ownp" data-arg="${selP.id}">Full profile</button></div>` : '';
  return `${head}<div class="stack" style="margin-top:10px;max-width:640px"><div class="chips" role="group" aria-label="Formation">${Object.keys(TL.FORMATIONS).map(f => `<button class="chip${S.formation === f ? ' on' : ''}" data-act="formation" data-arg="${f}" aria-pressed="${S.formation === f}">${f}</button>`).join('')}<button class="chip" data-act="autopick">Auto-pick</button></div><div class="hint" style="margin:-6px 2px 0">${{ '4-3-3': 'Three up front: more attack and more chances.', '4-4-2': 'Two strikers, four across midfield. Balanced.', '3-5-2': 'Five in midfield: more control, one fewer defender.', '4-2-3-1': 'One striker, five midfielders: more control, fewer chances.' }[S.formation]}</div>
    ${selBar}<div class="pitchwrap"><svg class="lines" viewBox="0 0 100 115" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"><rect x="3" y="3" width="94" height="109"/><line x1="3" y1="57.5" x2="97" y2="57.5"/><circle cx="50" cy="57.5" r="11"/><rect x="25" y="3" width="50" height="16"/><rect x="25" y="96" width="50" height="16"/></g></svg>${toks}</div>
    <div><div class="sec-h"><h2>Bench</h2><span class="label">Tap a player, then a shirt</span></div><div class="bench">${bench.map(p => `<button class="bchip${U.sel && U.sel.bench === p.id ? ' sel' : ''}" data-act="benchp" data-arg="${p.id}" style="--kc:${c.kit}"><span class="bhead">${avatar(pLook(p, c.kit), 32)}</span><span>${esc(shortN(p))}${p.inj ? ' ✚' : ''}</span><span class="o">${ovr(p)}</span><span class="muted" style="font-size:11px">${p.pos}</span></button>`).join('')}</div></div></div>`;
}

function bars(p, highlight) {
  return `<div class="bars">${p.a.map((v, i) => `<div class="bar"><div class="lab"><span>${TL.ATTR[i]}${highlight === TL.ATTR[i] ? ' ★' : ''}</span><b>${v}</b></div><div class="tr"><div class="fl${v >= 80 ? ' hi' : ''}" style="width:${v}%"></div></div></div>`).join('')}</div>`;
}
function pTop(p, line) {
  const [k1, k2] = p.club === S.clubId ? [uc().kit, uc().kit2] : TL.sellerKit(p);
  return `<div class="top2">${avatar(pLook(p, k1), 60)}<div style="text-align:center"><div class="bigo">${ovr(p)}</div><div class="pot" style="color:var(--lime);margin-top:4px">POT ${p.pot}</div></div><div style="flex:1;min-width:0"><div class="label" style="color:rgba(255,255,255,.75)">${p.pos} · AGE ${p.age} · ${p.loan || p.club === 'loan' ? 'LOAN' : p.con <= 0 ? 'NO CONTRACT' : p.con + ' YR LEFT'}</div><div class="display pname">${esc(fullName(p))}</div><div style="font:600 13px/1.3 Archivo,sans-serif;color:rgba(255,255,255,.85)">${esc(line)}</div></div>${kit(k1, k2, p.kit, 56)}</div>`;
}
function playerProfile(p, extra) {   // everything about a player on one calm screen, actions first
  const k = known(p), own = p.club === S.clubId, best = p.a.indexOf(Math.max(...p.a)), worst = p.a.indexOf(Math.min(...p.a)), gap = p.pot - ovr(p);
  const [k1] = own ? [uc().kit, uc().kit2] : TL.sellerKit(p), xi = own && S.lineup.includes(p.id);
  const head = `<div class="pf-head">${avatar(pLook(p, k1), 72)}<div class="pf-id"><span class="label">${p.pos} · age ${p.age} · ${esc(own ? uc().name : TL.clubLabel(p))}${xi ? ' · in your XI' : ''}</span><h1 class="h-screen">${esc(fullName(p))}${p.nick ? ` <span class="muted">"${esc(p.nick)}"</span>` : ''}</h1><span class="muted">${k ? esc(trait(p)) + ' · ' : ''}${persOf(p)}${p.inj ? ' · <span class="down">✚ injured</span>' : ''}</span></div>
    <div class="pf-nums"><div><b class="num">${k ? ovr(p) : '?'}</b><small>now</small></div><div><b class="num">${k ? p.pot : '?'}</b><small>potential</small></div></div></div>`;
  const acts = own && !p.loan ? `<div class="pf-acts">${p.inj ? '' : `<button class="btn${xi ? '' : ' primary'}" data-act="${xi ? 'dropp' : 'startp'}" data-arg="${p.id}">${xi ? 'Move to bench' : 'Put in the XI'}</button>`}<button class="btn" data-act="pfrenew" data-arg="${p.id}">Renew contract</button><button class="btn" data-act="list" data-arg="${p.id}">${p.listed ? 'Take off the list' : 'List for sale'}</button></div>` : '';
  const kv = (l, v, num) => `<dt>${l}</dt><dd${num ? ' class="num"' : ''}>${v}</dd>`;
  const facts = `<dl class="kv">${k ? kv('Value', fmtM(TL.value(p)), 1) : ''}${own ? kv('Wage', fmtW(p.wage) + '/wk', 1) + kv('Contract', p.loan ? 'On loan' : p.con + (p.con === 1 ? ' year left' : ' years left')) + kv('Fitness', p.fit + '%', 1) + kv('Morale', moraleWord(p.mor) + ' · ' + Math.round(p.mor), 0) : ''}${kv('From', esc(homeOf(p)))}${kv('Foot', footOf(p))}${k ? kv('Best at', TL.ATTR[best] + ' ' + p.a[best]) + kv('Weakest', TL.ATTR[worst] + ' ' + p.a[worst]) : ''}</dl>`;
  const recent = (S.growth || []).filter(g => g.pid === p.id).slice(0, 4);
  const grownTxt = recent.length ? `<p class="muted" style="margin:6px 0 0;font-size:13px"><b style="color:var(--good)">▲ Recent growth:</b> ${recent.map(g => TL.ATTR[g.i] + ' ' + g.to + (g.s === S.season ? '' : ' (season ' + g.s + ')')).join(' · ')}</p>` : '';
  const grow = k ? `<div class="pf-grow"><div class="p-h"><h2>Growth</h2><span class="label">${gap > 0 ? '+' + gap + ' to reach ' + p.pot : 'maxed out'}</span></div><div class="growbar2" role="img" aria-label="Now ${ovr(p)}, potential ${p.pot}"><i style="width:${ovr(p)}%"></i><u style="left:${ovr(p)}%;width:${Math.max(0, gap)}%"></u></div><p class="muted" style="margin:6px 0 0;font-size:13px">${gap > 0 ? (p.age <= 21 ? 'Young: he improves every week, faster when he plays. XP speeds it up.' : p.age <= 27 ? 'Still improving week by week, faster when he plays. XP speeds it up.' : p.age <= 30 ? 'Improving slowly now. XP is the quickest way.' : "At his age he won't improve on his own. XP still works.") : "He's as good as he'll get."}</p>${grownTxt}</div>` : '';
  const ss = own ? ssOf(p) : null, mates = own ? uc().players.filter(x => x.pos === p.pos && x.id !== p.id) : [];
  const cmp = mates.length ? TL.ATTR.map((_, i) => mates.reduce((a, x) => a + x.a[i], 0) / mates.length) : null;
  const statLine = own ? `<section class="panel" style="margin-top:12px"><div class="p-h"><h2>Season ${S.season}</h2><span class="label">${ss ? 'last ' + ss.last.length + ' ratings' : 'no matches yet'}</span></div>
    <div class="statgrid">${[['Apps', ss ? ss.apps : 0], ['Goals', ss ? ss.goals : 0], ['Avg rating', avgR(ss)], ['Clean sheets', ss ? ss.cs : 0], ['Player of the match', ss ? ss.motm : 0]].map(([l, v]) => `<div><span class="label">${l}</span><b class="num">${v}</b></div>`).join('')}</div>
    ${ss && ss.last.length > 1 ? `<div style="margin-top:10px">${ratingChart(ss.last)}</div>` : ''}</section>` : '';
  const persona = `<p class="line-note"><b>${persOf(p)}.</b> ${PERS_TXT[persOf(p)]} ${PERS_FX[persOf(p)]}</p>`;
  const attrs = k ? bars(p, p.brief ? p.brief.split(' · ')[1] : null) : `<div class="fogbox">Ratings, potential, price and wages are hidden until you scout him.<br><button class="btn primary" style="margin-top:10px" data-act="scoutp" data-arg="${p.id}" ${S.scout.job ? 'disabled' : ''}>${S.scout.job ? 'Scout is busy' : S.scout.stars >= 3 ? 'Scout him now' : 'Scout him · 1 week'}</button></div>`;
  let train = '';
  if (own && !p.loan) {
    const bank = S.coach.bank || 0, capped = ovr(p) >= p.pot;
    train = `<details class="panel"><summary class="p-h"><h2>Train with XP</h2></summary><div class="moodline"><b>${TL.trainDiscount(p) ? '<span class="disc">Wonderkid −35%</span>' : ''}</b><span class="label">You have ${bank} XP</span></div>${capped ? '<div class="muted" style="font-size:13px">He has reached his potential. XP can\'t take him further.</div>' : ''}${p.a.map((v, i) => { const cost = TL.trainCost(p, i); return `<div class="trainrow"><span>${TL.ATTR[i]}</span><b>${v}</b><button class="minibtn" data-act="train1" data-arg="${p.id}:${i}" ${bank < cost || capped ? 'disabled' : ''} style="${bank >= cost && !capped ? 'background:var(--gold);border-color:var(--black);color:var(--black)' : ''}">+1 · ${cost} XP</button></div>`; }).join('')}<div class="hint">XP comes from wins (+25), goals (+4 each), clean sheets, board targets and achievements. Nobody can go past their potential.</div></details>`;
  }
  return `<div class="pf">${head}${acts}${statLine}<div class="grid2" style="margin-top:12px"><section class="panel"><div class="p-h"><h2>Profile</h2></div>${facts}<div style="margin-top:12px">${persona}</div></section><section class="panel"><div class="p-h"><h2>Ratings</h2></div>${k ? radar(p, cmp, 'Squad ' + p.pos + ' average') : ''}${attrs}${grow}</section></div>${train ? `<div style="margin-top:12px">${train}</div>` : ''}${extra || ''}</div>`;
}
function ownPlayerView(p) { return `<button class="back" data-act="closep">${icon('back', 18)} Squad</button><div style="margin-top:8px">${playerProfile(p)}</div>`; }

// ---------- scout ----------
// ---------- scouting department: allocation bar + quality per function (DESIGN.md §9.2) ----------
const SFN = [['youth', 'Youth', 'young talent, 15–20'], ['opp', 'Opposition', 'pre-match reports'], ['senior', 'Senior', 'proven players, 27–33']];
const tierOf = q => q >= .75 ? 'Dossier' : q >= .5 ? 'Detailed' : q >= .25 ? 'Basic' : 'Rumour';
function scoutDeptPanel() {
  const a = TL.scoutAlloc(), segs = { youth: ['var(--primary)', 'var(--on-primary)'], opp: ['var(--secondary)', 'var(--on-secondary)'], senior: ['var(--surface-2)', 'var(--ink)'] };
  const bar = `<div class="allocbar" role="img" aria-label="Scouting time: youth ${a.youth}%, opposition ${a.opp}%, senior ${a.senior}%">${SFN.map(([k, l]) => a[k] ? `<div style="flex:${a[k]};background:${segs[k][0]};color:${segs[k][1]}">${l.toUpperCase()} ${a[k]}%</div>` : '').join('')}</div>`;
  const rows = SFN.map(([k, l, d]) => { const q = TL.scoutQ(k); return `<div class="allocrow"><div><b>${l}</b><span class="muted"> · ${d}</span></div><span class="num">${a[k]}%</span><span class="qtag">${k === 'opp' ? tierOf(q).toUpperCase() : 'Q ' + q.toFixed(2)}</span><div class="stepper2"><button data-act="alloc" data-arg="${k}:-5" aria-label="Less time on ${l}" ${a[k] <= 0 ? 'disabled' : ''}>−</button><button data-act="alloc" data-arg="${k}:5" aria-label="More time on ${l}" ${a[k] >= 100 ? 'disabled' : ''}>+</button></div></div>`; }).join('');
  const ratings = [S.scout, S.scout2].filter(Boolean).map(sc => { const r = TL.scoutRatings(sc); return `<span class="qtag">${esc(sc.name.split(' ')[0].replace(/"/g, ''))} · Y${r[0]} O${r[1]} S${r[2]}</span>`; }).join(' ');
  return `<section class="card deptcard"><div class="sec-h" style="margin-top:0"><h2>Scouting department</h2><span>${ratings}</span></div>${bar}${rows}<p class="hint" style="margin:8px 0 0">Opposition time sharpens the pre-match report on your next opponent. Youth and senior time shape who your scouts find on trips.</p></section>`;
}
function scoutView() {
  const sel = U.player && TL.anyPlayer(U.player);
  if (sel && sel.club !== S.clubId) return `<button class="back" data-act="closep">${icon('back', 18)} Scout</button><div style="margin-top:8px;max-width:620px">${bidPanel(sel)}</div>`;
  const slot = U.scoutSlot === 1 && S.scout2 ? 1 : 0, sc = slot ? S.scout2 : S.scout, b = U.brief, need = [0, 2, 5, 9, 14];
  const job = sc.job;
  const chips = (key, opts) => `<div class="chips">${opts.map(([v, l]) => `<button class="chip${b[key] === v ? ' on' : ''}" data-act="brief" data-arg="${key}:${v}" aria-pressed="${b[key] === v}">${l}</button>`).join('')}</div>`;
  if (!b.region || !TL.NATIONS[b.region]) b.region = S.nation;
  const form = job && job.type === 'player' ? `<div class="stack"><b>Watching ${esc(job.focus)} this week</b><div class="prog"><i style="width:30%"></i></div><div class="muted" style="font-size:13px">Full report after your next match.</div></div>` : job ? `<div class="stack"><b>Searching${job.region && job.region !== S.nation ? ' in ' + esc(TL.NATIONS[job.region].name) : ''}: ${esc(job.pos === 'ANY' ? 'any position' : job.pos)} · ${esc(job.focus)}${job.age !== 'ANY' ? ' · ' + job.age.replace('U', 'under ') : ''}</b><div class="prog" role="meter" aria-label="Search progress" aria-valuemin="0" aria-valuemax="${job.total}" aria-valuenow="${job.total - job.weeksLeft}"><i style="width:${(1 - job.weeksLeft / job.total) * 100}%"></i></div><div class="muted" style="font-size:13px">Back in ${job.weeksLeft} ${job.weeksLeft === 1 ? 'week' : 'weeks'}. Play your matches and the report arrives here.</div></div>`
    : `<div class="stack"><div><div class="label" style="margin-bottom:6px">Position</div>${chips('pos', [['ANY', 'Any'], ['GK', 'GK'], ['DEF', 'DEF'], ['MID', 'MID'], ['FWD', 'FWD']])}</div>
      <div><div class="label" style="margin-bottom:6px">Looking for</div>${chips('focus', TL.ATTR.map(a => [a, a]))}</div>
      <div><div class="label" style="margin-bottom:6px">Age</div>${chips('age', [['ANY', 'Any'], ['U21', 'Under 21'], ['U25', 'Under 25']])}</div>
      <div><label class="label" for="regionsel" style="display:block;margin-bottom:6px">Region</label><select id="regionsel" class="search">${['Europe', 'Asia', 'South America', 'North America', 'Africa', 'Oceania'].map(ct => { const ns = Object.values(TL.NATIONS).filter(P => TL.continentOf(P.id) === ct).sort((a, b) => (b.id === S.nation) - (a.id === S.nation) || a.name.localeCompare(b.name)); return ns.length ? `<optgroup label="${ct}">${ns.map(P => { const reg = b.region || S.nation; return `<option value="${P.id}"${reg === P.id ? ' selected' : ''}>${esc(P.name)}${P.id === S.nation ? ' · home' : ' · ' + fmtM(TL.tripCost(P.id)) + ' · ' + TL.scoutWeeks(P.id, slot) + ' wks'}</option>`; }).join('')}</optgroup>` : ''; }).join('')}</select><div class="hint">Scouts can go anywhere. Trips in your own continent take a week longer, further afield two (one with a 3★ scout). Players found abroad come in slightly better and a little pricier.</div></div>
      <button class="btn primary big" data-act="sendscout">Send ${esc(sc.name.split(' ')[0])}${TL.tripCost(b.region || S.nation) ? ' · ' + fmtM(TL.tripCost(b.region || S.nation)) : ''} · back in ${TL.scoutWeeks(b.region || S.nation, slot)} ${TL.scoutWeeks(b.region || S.nation, slot) === 1 ? 'week' : 'weeks'}</button></div>`;
  const pros = (S.prospects || []).filter(p => p.club !== S.clubId);
  const cards = pros.slice(0, U.allPros ? 18 : 4).map(p => { const isNew = p.foundSeason === S.season && p.foundWeek >= S.week - 1; const rr = TL.rarity(p); return personCard(p, rr + (p.club === 'free' ? ' · Free' : ''), RCOL[rr], `<div class="price2">${p.club === 'free' ? 'Free agent' : fmtM(TL.askingPrice(p))} ${potLabel(p)}</div>`, 'openp'); }).join('');
  const list = pros.map(p => { const isNew = p.foundSeason === S.season && p.foundWeek >= S.week - 1; const [k1, k2] = TL.sellerKit(p); return `<button class="row" data-act="openp" data-arg="${p.id}">${kit(k1, k2, p.kit, 40)}<div class="main"><div class="t">${esc(p.n)}${isNew ? '<span class="newtag">NEW</span>' : ''}</div><div class="s">${p.pos} · ${p.age} · ${esc(TL.clubLabel(p))} · ${esc(p.brief || '')}</div></div><div style="text-align:center"><div class="ovr">${ovr(p)}</div>${potLabel(p)}</div><div class="price">${p.club === 'free' ? 'FREE' : fmtM(TL.askingPrice(p))}</div></button>`; }).join('');
  const rp = S.reportReady && TL.anyPlayer(S.reportReady);
  const slotUI = S.scout2 ? `<div class="slottabs">${[S.scout, S.scout2].map((s, i) => `<button class="${slot === i ? 'on' : ''}" data-act="slot2" data-arg="${i}">${avatar(SCOUT_LOOK[s.id] || SCOUT_LOOK.local, 32)}<span>${esc(s.name.split(' ')[0])}<br>${starsSvg(s.stars, 10)} <span style="font-weight:600">${s.job ? '· away' : '· free'}</span></span></button>`).join('')}</div>` : `<div class="card" style="display:flex;gap:10px;align-items:center;padding:10px 12px;border-style:dashed"><div style="flex:1"><b style="font:800 14px/1.2 Archivo,sans-serif">Second scout</b><div class="hint" style="margin:2px 0 0">Unlocks at coach rating ${TL.SCOUT2_REP} (Rising coach) · you're ${TL.coachRating()}. Two scouts, two countries at once.</div></div></div>`;
  const trainHire = `
      <div class="moodline" style="gap:10px"><div><b>Train ${esc(sc.name.split(' ')[0])}</b><div class="hint" style="margin:2px 0 0">+1 star · faster trips, more finds, better players</div></div><button class="btn" data-act="scoutxp" data-arg="${slot}" ${sc.stars >= 5 || (S.coach.bank || 0) < TL.scoutUpgradeCost(slot) ? 'disabled' : ''} style="${sc.stars < 5 && (S.coach.bank || 0) >= TL.scoutUpgradeCost(slot) ? 'background:var(--gold);border-color:var(--black);color:var(--black)' : ''}">${sc.stars >= 5 ? 'Maxed' : TL.scoutUpgradeCost(slot) + ' XP'}</button></div>
      <div class="hint">You have ${S.coach.bank || 0} XP.</div>
      ${sc.stars < 5 && slot === 0 ? `<div class="label" style="margin:12px 0 6px">Or hire someone better</div><div class="list">${TL.scoutMarket().map((o, i) => { const lockRep = TL.S.coach.rep < o.rep, used = S.hiredSeason === S.season, poor = o.fee > (S.scoutFund || 0), can = !lockRep && !used && !poor; return `<div class="row" style="padding:10px 12px">${avatar(SCOUT_LOOK[o.id], 40)}<div class="main"><div class="t">${esc(o.name)} ${starsSvg(o.stars, 12)}</div><div class="s">${esc(o.note)}</div><div class="s" style="font-weight:800;color:${can ? 'var(--win)' : 'var(--signal)'}">${lockRep ? 'Needs coach rating ' + o.rep + ' (you: ' + TL.coachRating() + ')' : used ? 'Already hired a scout this season' : poor ? 'Scout fund short by ' + fmtM(Math.round((o.fee - (S.scoutFund || 0)) * 1000) / 1000) : 'Ready to sign'}</div></div><button class="minibtn" data-act="hire" data-arg="${i}" ${can ? '' : 'disabled'} style="${can ? 'background:var(--teal);border-color:var(--black);color:var(--black)' : ''}">${fmtM(o.fee)}</button></div>`; }).join('')}</div><div class="hint">Paid from the scout fund (${fmtM(S.scoutFund || 0)}). Good scouts want a name to work for, and you can sign one per season.</div>` : ''}`;
  const reports = pros.filter(p => !p.youthReport);
  const jobTxt = s2 => s2.job ? (s2.job.type === 'player' ? 'Watching ' + esc(s2.job.focus) : 'On a search') + ' · back in ' + weeksTxt(s2.job.weeksLeft) : 'Free: needs a brief';
  const scoutRow = (s2, i) => `<li class="trow"><button class="t-main" data-act="slot2" data-arg="${i}"><b>${esc(s2.name)} ${starsSvg(s2.stars, 12)}</b><small>${jobTxt(s2)}</small></button>${i === slot ? '<span class="label">Selected</span>' : `<button class="btn" data-act="slot2" data-arg="${i}">${s2.job ? 'View' : 'Brief'}</button>`}</li>`;
  return `${screenH('Scout', 'scout', 'var(--teal)')}<div class="grid2"><div class="stack">
    <section class="panel"><div class="p-h"><h2>Your scouts</h2></div><ul class="tlist">${[S.scout, S.scout2].filter(Boolean).map(scoutRow).join('')}</ul>${S.scout2 ? '' : `<p class="line-note" style="margin-top:10px">A second scout unlocks at coach rating ${TL.SCOUT2_REP}. You're ${TL.coachRating()}.</p>`}</section>
    <section class="panel"><div class="p-h"><h2>${job ? esc(sc.name.split(' ')[0]) + ' is away' : 'Brief ' + esc(sc.name.split(' ')[0])}</h2></div>${form}</section>
    <details class="panel"><summary class="p-h"><h2>Department and staff</h2><span class="label">time split, training, hiring</span></summary><div class="stack" style="margin-top:10px">${scoutDeptPanel()}${trainHire}</div></details>
  </div><div class="stack"><section class="panel"><div class="p-h"><h2>Reports</h2><span class="label num">${reports.length}</span></div><ul class="tlist">${reports.map(targetRow).join('') || '<li class="trow empty">No reports yet. Brief a scout and the players he finds land here.</li>'}</ul></section></div></div>`;
}

// ---------- market ----------
function playerRow(p) {
  const [k1, k2] = TL.sellerKit(p);
  const kn = known(p), price = p.club === 'free' ? 'FREE' : p.club === 'loan' ? 'LOAN' : kn ? fmtM(TL.askingPrice(p)) : '?';
  return `<button class="row${U.player === p.id ? ' sel' : ''}" data-act="openp" data-arg="${p.id}">${kit(k1, k2, p.kit, 40)}<div class="main"><div class="t">${esc(fullName(p))}${S.shortlist.includes(p.id) ? ' <span style="color:var(--gold)">★</span>' : ''}${kn ? ' <span class="tag list">Scouted</span>' : ''}${p.star ? ' <span class="tag exp">Star</span>' : ''}${p.hot ? ' <span class="tagHot">Hot</span>' : ''}</div><div class="s">${p.pos} · ${p.age} · ${esc(TL.clubLabel(p))}${/^a\d$/.test(U.mf.sort) && U.browse && kn ? ' · <b>' + TL.ATTR[+U.mf.sort[1]] + ' ' + p.a[+U.mf.sort[1]] + '</b>' : ''}</div></div><div style="text-align:center"><div class="ovr">${kn ? ovr(p) : '?'}</div>${potBadge(p)}</div><div class="price">${price}</div></button>`;
}
function bidPanel(p) {
  const n = TL.negotiation(p), star = S.shortlist.includes(p.id);
  let box = '';
  const open = TL.windowOpen() || p.club === 'free';
  if (n.stage === 'done') box = `<div class="empty">Deal done.</div>`;
  else if (n.stage === 'dead') box = `<div class="empty">Talks have ended for this window.</div>`;
  else if (!open) { const wi = TL.windowInfo(); box = `<div class="empty">Transfer window closed · ${wi.opens ? 'opens in ' + wi.opens + (wi.opens === 1 ? ' week' : ' weeks') : 'opens next season'}. Free agents can sign any time.</div>`; }
  else if (n.stage === 'bid') {
    if (!U.bid || U.bid.pid !== p.id) U.bid = { pid: p.id, fee: known(p) ? TL.clamp(Math.round(n.ask * .75 * 1000) / 1000, .001, 999) : Math.max(.005, Math.round(S.budget * .2 * 1000) / 1000), addons: { sellon: false, bonus: false, swap: false }, swap: null };
    const b = U.bid, mood = TL.bidMood(p, b.fee, b.addons, b.swap);
    const mine = uc().players.filter(x => !x.loan).sort((x, y) => TL.value(y) - TL.value(x));
    const kn = known(p);
    box = `<div class="moodline"><span class="label">Asking</span><span class="display" style="font-size:22px">${kn ? fmtM(n.ask) : '?'}</span></div>
    <div class="stepper"><button data-act="fee" data-arg="-1" aria-label="Lower bid">−</button><div class="display v" aria-live="polite">${fmtM(b.fee)}</div><button data-act="fee" data-arg="1" aria-label="Raise bid">+</button></div>
    <div class="moodline"><span class="label">Selling club</span>${kn ? `<span class="mood ${mood}">${mood}</span>` : '<span class="mood" style="background:var(--soft)">? Scout first</span>'}</div>
    <div class="chips"><button class="chip add${b.addons.sellon ? ' on' : ''}" data-act="addon" data-arg="sellon" aria-pressed="${b.addons.sellon}">+ 10% sell-on</button><button class="chip add${b.addons.bonus ? ' on' : ''}" data-act="addon" data-arg="bonus" aria-pressed="${b.addons.bonus}">+ Goal bonus</button><button class="chip add${b.addons.swap ? ' on' : ''}" data-act="addon" data-arg="swap" aria-pressed="${b.addons.swap}">+ Swap player</button></div>
    ${b.addons.swap ? `<select id="swapsel" class="search" aria-label="Player to include in the swap"><option value="">Choose a player to include</option>${mine.map(x => `<option value="${x.id}"${b.swap === x.id ? ' selected' : ''}>${esc(x.n)} · ${x.pos} · ${ovr(x)} · ${fmtM(TL.value(x))}</option>`).join('')}</select>` : ''}
    ${U.hint[p.id] ? `<div class="card" style="padding:10px 12px;font-size:14px"><b>Agent:</b> around ${fmtM(U.hint[p.id])} should do it.</div>` : ''}
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><button class="btn" data-act="agent" ${n.agentUsed || !kn ? 'disabled' : ''}>Ask agent</button><button class="btn primary" data-act="bid">Submit bid · ${fmtM(b.fee)}</button></div>
    <div class="muted" style="font-size:12px;text-align:center">${n.tries} ${n.tries === 1 ? 'bid' : 'bids'} left · budget ${fmtM(S.budget)}</div>`;
  } else if (n.stage === 'terms') {
    if (!U.terms || U.terms.pid !== p.id) U.terms = { pid: p.id, wage: Math.max(50, Math.round(n.demand * .85 / 10) * 10), years: 2 };
    const t = U.terms, mood = TL.termsMood(p, t.wage), loan = p.club === 'loan';
    const kn = known(p);
    box = `<div class="moodline"><b>${loan ? 'Loan wages' : 'Wage deal'}</b><span class="muted" style="font-size:13px">Wants ${kn ? fmtW(n.demand) : '?'}/wk${loan ? ' · you pay half' : ''}</span></div>
    <div class="stepper"><button data-act="wage" data-arg="-1" aria-label="Lower wage">−</button><div class="display v" aria-live="polite">${fmtW(t.wage)}</div><button data-act="wage" data-arg="1" aria-label="Raise wage">+</button></div>
    <div class="moodline"><span class="label">Player</span>${kn ? `<span class="mood ${mood}">${mood}</span>` : '<span class="mood" style="background:var(--soft)">? Scout first</span>'}</div>
    ${loan ? '<div class="muted" style="font-size:13px">Loan runs to the end of the season.</div>' : `<div class="chips" role="group" aria-label="Contract length">${[1, 2, 3, 4].map(y => `<button class="chip${t.years === y ? ' on' : ''}" data-act="years" data-arg="${y}">${y} ${y === 1 ? 'year' : 'years'}</button>`).join('')}</div>`}
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><button class="btn" data-act="walk">Walk away</button><button class="btn primary" data-act="terms">Offer ${fmtW(t.wage)}/wk</button></div>
    <div class="muted" style="font-size:12px;text-align:center">Wage room ${fmtW(TL.wageRoom())}/wk</div>`;
  }
  const line = TL.clubLabel(p) + ' · ' + fmtW(p.wage) + '/wk';
  const focus = p.brief ? p.brief.split(' · ')[1] : null;
  if (U._boxOnly) return `<div class="bidbox">${box}</div>`;
  return playerProfile(p, `<div class="bidbox"><div class="moodline"><span class="label">${known(p) ? 'Value ' + fmtM(TL.value(p)) : 'Not scouted'}</span><button class="chip" data-act="star" data-arg="${p.id}" aria-pressed="${star}">${star ? '★ Shortlisted' : '☆ Shortlist'}</button></div>${box}</div>`);
}

// ---------- Market: find a target, sign him ----------
function mPrice(p) { return p.club === 'free' ? 'Free' : p.club === 'loan' ? 'Loan' : known(p) ? fmtM(TL.askingPrice(p)) : (S.currency ? S.currency.symbol : '€') + ' ?'; }
function marketRow(p) {
  const kn = known(p), [k1] = TL.sellerKit(p), busy = !!(S.scout.job && (!S.scout2 || S.scout2.job));
  const tags = `${p.hot ? '<span class="tagHot">Hot</span>' : ''}${p.star ? '<span class="tag exp">Star</span>' : ''}${kn && p.club !== S.clubId && !p.star ? '<span class="tag list">Scouted</span>' : ''}${S.shortlist.includes(p.id) ? '<span style="color:var(--gold)">★</span>' : ''}${p.region ? `<span class="region-tag">${esc(p.region)}</span>` : ''}`;
  const cta = kn ? `<button class="cta bid" data-act="openp" data-arg="${p.id}">Bid</button>` : busy ? `<button class="cta busy" data-act="openp" data-arg="${p.id}">View</button>` : `<button class="cta scout" data-act="scoutp" data-arg="${p.id}">Scout</button>`;
  return `<div class="mrow${U.player === p.id ? ' sel' : ''}" data-act="openp" data-arg="${p.id}">${avatar(pLook(p, k1), 44)}<div style="min-width:0"><div class="nm4"><button class="namebtn" data-act="openp" data-arg="${p.id}">${esc(fullName(p))}</button>${tags}</div><div class="sb4">${p.pos} · ${p.age} · ${esc(TL.clubLabel(p))}</div></div><div class="rt4"><div class="o">${kn ? ovr(p) : '?'}</div>${potBadge(p)}</div><div class="act4"><span class="pr4">${mPrice(p)}</span>${cta}</div></div>`;
}
function dealSheet(p) {
  const kn = known(p), [k1, k2] = TL.sellerKit(p), n = TL.negotiation(p);
  const head = `<div class="top5">${avatar(pLook(p, k1), 60)}<div style="flex:1;min-width:0"><div class="label" style="color:rgba(255,255,255,.7)">${p.pos} · Age ${p.age}${p.hot ? ' · Hot prospect' : ''}</div><div class="display" style="font-size:24px;line-height:1.05">${esc(fullName(p))}</div><div style="font:600 12px/1.3 Archivo,sans-serif;opacity:.85">${esc(TL.clubLabel(p))}</div></div><div class="ovrpot"><div style="text-align:center"><div class="o">${kn ? ovr(p) : '?'}</div><div class="label" style="color:rgba(255,255,255,.7)">OVR</div></div><div style="text-align:center"><div class="o" style="color:var(--gold)">${kn ? p.pot : '?'}</div><div class="label" style="color:var(--gold)">POT</div></div></div></div>`;
  const body = kn ? `<div class="minibars">${p.a.map((v, i) => `<div><b>${v}</b>${TL.ATTR_SHORT[i]}<i><u style="width:${v}%"></u></i></div>`).join('')}</div><div class="chips5"><span>${persOf(p)}</span><span>${esc(trait(p))}</span><span>Value ${fmtM(TL.value(p))}</span><span>Earns ${fmtW(p.wage)}/wk</span></div>` : `<div class="fogbox" style="margin-top:14px">Not scouted. Ratings, potential, price and wages are hidden.<br><button class="btn primary" style="margin-top:10px" data-act="scoutp" data-arg="${p.id}" ${S.scout.job && (!S.scout2 || S.scout2.job) ? 'disabled' : ''}>${S.scout.job && (!S.scout2 || S.scout2.job) ? 'Scouts are busy' : 'Scout him first'}</button></div>`;
  const box = bidBox(p);
  return `<div class="pcard deal">${head}${body}${box}<div style="padding:0 16px 14px;display:flex;justify-content:space-between;align-items:center"><button class="back" data-act="fullprof" data-arg="${p.id}">Full profile ›</button><button class="chip" data-act="star" data-arg="${p.id}" aria-pressed="${S.shortlist.includes(p.id)}">${S.shortlist.includes(p.id) ? '★ Shortlisted' : '☆ Shortlist'}</button></div></div>`;
}

function bidBox(p) { U._boxOnly = true; const h = bidPanel(p); U._boxOnly = false; return h; }
// ---------- office: trades & wages ----------
function moneyView() {
  const c = uc(), bill = TL.wageBill(c), cap = S.wageCap, pct = Math.min(100, bill / cap * 100);
  const offers = (S.offers || []).map(o => { const p = TL.playerById(o.pid); if (!p) return ''; return `<div class="row card stripe" style="--sc:var(--lime);flex-wrap:wrap">${avatar(pLook(p, c.kit), 40)}<div class="main" style="flex:1 1 60%"><div class="t">${fmtM(o.fee)} for ${esc(fullName(p))}</div><div class="s">${esc(o.from)} · worth ${fmtM(TL.value(p))} · open until week ${o.expires}</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;width:100%"><button class="minibtn" data-act="offer" data-arg="${o.id}:1" style="background:var(--electric);color:#fff;border-color:var(--black)">Accept${o.agreed ? ' ✓' : ''}</button><button class="minibtn" data-act="negopen" data-arg="${o.id}" style="background:var(--amber);border-color:var(--black);color:var(--black)">Negotiate</button><button class="minibtn" data-act="offer" data-arg="${o.id}:0">Decline</button></div></div>`; }).join('');
  const deals = Object.entries(S.negotiations || {}).map(([id, n]) => ({ p: TL.anyPlayer(+id), n })).filter(x => x.p && x.p.club !== S.clubId && (x.n.stage === 'bid' || x.n.stage === 'terms') && (x.n.tries < 3 || x.n.stage === 'terms')).map(({ p, n }) => `<button class="row card stripe" style="--sc:var(--amber)" data-act="openp" data-arg="${p.id}">${avatar(pLook(p, TL.sellerKit(p)[0]), 40)}<div class="main"><div class="t">${esc(fullName(p))}</div><div class="s">${n.stage === 'terms' ? 'Fee agreed · settle his wages' : 'Bidding · ' + n.tries + ' tries left'}</div></div></button>`).join('');
  const wageCard = p => {
    const exp = p.con <= 1 && !p.loan;
    const rb = U.renew && U.renew.pid === p.id ? `<div class="renewbox"><div class="moodline"><b>New contract</b><span class="muted" style="font-size:13px">Wants about ${fmtW(TL.renewCost(p))}/wk</span></div><div class="stepper"><button data-act="rwage" data-arg="-1" aria-label="Lower wage">−</button><div class="display v" style="font-size:28px">${fmtW(U.renew.wage)}</div><button data-act="rwage" data-arg="1" aria-label="Raise wage">+</button></div><div class="chips">${[1, 2, 3].map(y => `<button class="chip${U.renew.years === y ? ' on' : ''}" data-act="ryears" data-arg="${y}">${y} ${y === 1 ? 'year' : 'years'}</button>`).join('')}</div><div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><button class="btn" data-act="rcancel">Cancel</button><button class="btn primary" data-act="rok">Offer contract</button></div></div>` : '';
    return `<div class="card" style="padding:10px 12px"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">${avatar(pLook(p, c.kit), 40)}<div style="flex:1;min-width:140px"><button class="back" style="padding:0" data-act="ownp2" data-arg="${p.id}"><b>${esc(fullName(p))} ›</b></button> ${exp ? '<span class="tag exp">Expiring</span>' : ''} ${p.listed ? '<span class="tag list">For sale</span>' : ''} ${p.loan ? '<span class="tag">Loan</span>' : ''}<div class="muted" style="font-size:12px;margin-top:2px">${p.pos} · ${ovr(p)} · ${fmtW(p.wage)}/wk · ${p.loan ? 'until season end' : p.con + (p.con === 1 ? ' year left' : ' years left')}</div></div>
    ${p.loan ? '' : `<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="minibtn" data-act="renewopen" data-arg="${p.id}">Renew</button><button class="minibtn" data-act="list" data-arg="${p.id}">${p.listed ? 'Unlist' : 'Sell'}</button><button class="minibtn" data-act="release" data-arg="${p.id}">Release</button></div>`}</div>${rb}</div>`;
  };
  const expiring = c.players.filter(p => p.con <= 1 && !p.loan);
  const attentionAll = c.players.filter(p => p.listed || (U.renew && U.renew.pid === p.id) || (S.week >= 20 && p.con <= 1 && !p.loan));
  const attention = U.allWages ? attentionAll : attentionAll.slice(0, 3);
  const top = c.players.filter(p => !attentionAll.includes(p)).sort((a, b) => b.wage - a.wage).slice(0, 3);
  const all = U.allWages ? c.players.filter(p => !attentionAll.includes(p) && !top.includes(p)).sort((a, b) => b.wage - a.wage).map(wageCard).join('') : '';
  const ledger = (S.ledger || []).slice(0, 6).map(l => `<div class="row"><div class="main"><div class="t">${l.t === 'in' ? 'Signed' : 'Sold'} ${esc(l.n)}</div><div class="s">Season ${l.s}, week ${l.w}${l.to ? ' · to ' + esc(l.to) : ''}</div></div><b class="${l.t === 'in' ? 'down' : 'up'}">${l.t === 'in' ? '−' : '+'}${fmtM(l.fee)}</b></div>`).join('');
  return `${screenH('Office', 'office', 'var(--pink)')}<div class="grid2" style="margin-top:10px"><div class="stack">
    <section class="card stack stripe" style="--sc:var(--gold)"><div class="sec-h" style="margin:0"><h2>Money hub</h2><span class="label">Season ${S.season}</span></div>
      <div class="moneyhub"><div class="tile c c-teal"><div class="display">${fmtM(S.budget)}</div><div class="label">Transfer budget</div><div class="sub">Buy players</div></div><div class="tile c c-pink"><div class="display">${fmtW(TL.wageRoom())}</div><div class="label">Wage room/wk</div><div class="sub">Pay players</div></div><div class="tile c c-gold"><div class="display">${fmtM(S.scoutFund || 0)}</div><div class="label">Scout fund</div><div class="sub">Hire scouts, trips abroad</div></div></div>
      <div class="moodline" style="gap:10px"><span class="hint" style="margin:0">Move 10% of your transfer budget into the scout fund, or take back what you put in${TL.fundBackAmt() > 0 ? ' (' + fmtM(S.fundIn) + ' so far)' : ''}.</span><span style="display:flex;gap:6px"><button class="minibtn" data-act="fundback" ${TL.fundBackAmt() > 0 ? '' : 'disabled'} aria-label="Move ${fmtM(TL.fundBackAmt())} back to the transfer budget" style="white-space:nowrap">− ${fmtM(TL.fundBackAmt())}</button><button class="minibtn" data-act="topup" ${S.budget <= 0 ? 'disabled' : ''} aria-label="Move ${fmtM(Math.round(S.budget * 100) / 1000)} into the scout fund" style="white-space:nowrap">+ ${fmtM(Math.round(S.budget * 100) / 1000)}</button></span></div></section>
    <section class="card stack"><div class="moodline"><span class="label">Wage bill</span><b>${fmtW(bill)} of ${fmtW(cap)}/wk</b></div><div class="wagebar"><i class="${bill > cap ? 'over' : ''}" style="width:${pct}%"></i></div>${moneySplit()}</section>
    ${ledger ? `<section><div class="sec-h"><h2>Transfer history</h2></div><div class="list">${ledger}</div></section>` : ''}
  </div><div class="stack">
    ${attention.length ? `<section><div class="sec-h"><h2>Needs a decision</h2><span class="label">${attentionAll.length}</span></div><div class="list">${attention.map(wageCard).join('')}</div></section>` : ''}
    ${S.week < 20 && expiring.length ? assistant(`${expiring.length} ${expiring.length === 1 ? 'contract runs' : 'contracts run'} out this summer. No rush. I'll flag them here from week 20.`, true) : ''}
    <section><div class="sec-h"><h2>Top earners</h2></div><div class="list">${top.map(wageCard).join('')}${all}</div></section>
    <button class="morebtn" data-act="allwages">${U.allWages ? 'Hide other contracts' : 'Show all ' + c.players.length + ' contracts'}</button></div></div>`;
}

// ---------- match ----------
function resultView() {
  const r = U.result, lr = r.lr, us = r.userHome ? 0 : 1, sign = v => (v > 0 ? '+' : '') + v;
  const goals = r.events.filter(e => e.t === 'GOAL').reverse();
  const word = lr.res === 'W' ? 'Win' : lr.res === 'D' ? 'Draw' : 'Defeat';
  const conf = '';
  const best = r.ratings[0], bp = best && TL.playerById(best.id);
  const potm = bp ? `<p class="line-note">Player of the match: <b>${esc(fullName(bp))}</b>, ${bp.pos}, rated <span class="num">${best.r.toFixed(1)}</span>.</p>` : '';
  const ratings = U.allRatings ? `<section class="card"><div class="scroll-x"><table class="lt"><tbody>${r.ratings.map(x => `<tr><td class="club"><button class="back" style="padding:0;font-weight:700" data-act="rprof" data-arg="${x.id}">${esc(x.n)} ›</button></td><td>${x.pos}</td><td><b style="color:${x.r >= 7.5 ? 'var(--win)' : x.r < 6 ? 'var(--signal)' : 'inherit'}">${x.r.toFixed(1)}</b></td></tr>`).join('')}</tbody></table></div></section>` : '';
  return `<div class="stack" style="margin-top:8px;max-width:720px">
    <div class="result-hero" style="position:relative;overflow:hidden">${conf}<div class="label" style="color:var(--lime)">Full time · ${word}</div><div style="display:flex;align-items:center;justify-content:center;gap:14px;margin:6px 0">${crest(TL.clubById(r.homeId) || {}, 52)}<div class="display sc">${r.score[0]} – ${r.score[1]}</div>${crest(TL.clubById(r.awayId) || {}, 52)}</div><div style="font:800 15px/1.3 Archivo,sans-serif">${esc(r.homeName)} v ${esc(r.awayName)}</div>
    <div style="margin-top:10px;font:600 13px/1.5 Archivo,sans-serif;color:rgba(255,255,255,.85)">${goals.map(g => `${g.min}' ${esc(g.side === us ? g.txt.split(' · ')[0] : (r.userHome ? r.awayShort : r.homeShort))}`).join(' · ') || 'No goals'}</div></div>
    ${potm}${(() => { const g = growthSince(U.gkMatch == null ? Infinity : U.gkMatch); return g.length ? `<p class="line-note"><b>Development:</b> ${esc(g.join(' · '))}.</p>` : ''; })()}
    ${r.tp ? `<section class="tp"><div style="flex:1"><div class="label">Turning point</div><b style="font:800 16px/1.3 Archivo">${esc(r.tp.label)} at ${r.tp.min}'</b><div class="hint" style="margin:3px 0 0">${r.tp.imp ? esc(fxTxt({ A: Math.round(r.tp.imp.A * 10) / 10, M: Math.round(r.tp.imp.M * 10) / 10, D: Math.round(r.tp.imp.D * 10) / 10 })) : ''}${r.tp.led ? ' · led to a goal' : ''}${r.tp.auto ? ' · the default kicked in, your call next time' : ''}</div></div></section>` : ''}
    ${r.plays && r.plays.length ? `<section class="card keymoments"><div class="sec-h" style="margin-top:0"><h2>${r.quick ? 'How it happened' : 'Key moments'}</h2></div>${r.plays.map(p => { const club = p.side === 0 ? TL.clubById(r.homeId) : TL.clubById(r.awayId); const { t, icon } = playText(p, null, TL.clubById(r.homeId), TL.clubById(r.awayId)); return `<div class="ln2" style="border-left:4px solid ${club ? club.kit : '#999'};padding-left:8px"><span class="mn">${p.min}'</span><span>${esc(t)}</span></div>`; }).join('')}</section>` : ''}
    <div class="deltas"><div class="tile c ${lr.dConf > 0 ? 'c-win' : lr.dConf < 0 ? 'c-loss' : ''}"><div class="display">${sign(lr.dConf)}%</div><div class="label">Board</div></div><div class="tile c ${lr.dRep > 0 ? 'c-win' : lr.dRep < 0 ? 'c-loss' : ''}"><div class="display">${sign(lr.dRep)}</div><div class="label">Coach rating</div></div><div class="tile c ${lr.pos < lr.prevPos ? 'c-win' : lr.pos > lr.prevPos ? 'c-loss' : ''}"><div class="display">${TL.ord(lr.pos)}</div><div class="label">${lr.pos < lr.prevPos ? 'Up' : lr.pos > lr.prevPos ? 'Down' : 'Position'}</div></div></div>
    <p class="muted" style="margin:0">Coach XP <b class="num">+${r.xp || 0}</b>${r.xpMul != null && r.xpMul < 1 ? ' (' + Math.round(r.xpMul * 100) + '% for a simmed match)' : ''}</p>
    ${assistant(esc(lr.headline) + '. ' + (lr.res === 'W' ? 'Great work.' : lr.res === 'L' ? 'We go again.' : 'A point is a point.') + (!(S.tips || {}).result ? ' Tip: Board = owners\' mood. Coach rating = you, and it decides who calls. Win to raise both.' : ''), true)}
    ${ratings}<button class="morebtn" data-act="allratings">${U.allRatings ? 'Hide ratings' : 'All player ratings'}</button>
    <button class="btn primary big" data-act="continue">Continue</button></div>`;
}

// ---------- career ----------
function careerView() {
  const c = S.coach, need = TL.xpNeed(), tier = S.league.tier, P = TL.NATIONS[S.nation];
  const rung = i => i < tier ? 'Done' : i === tier ? 'In progress · ' + Math.max(0, TL.WEEKS - S.week + 1) + ' matchdays left' : i === tier + 1 ? 'Unlocks with promotion' : i === tier + 2 ? 'Two promotions away' : 'No shortcuts. No skip. Earn it.';
  const rungs = P.tiers.map((t, i) => `<div class="rung ${i < tier ? 'done' : i === tier ? 'now' : 'locked'}" style="${i === tier ? `background:${TIERPAL[i].c};color:${TIERPAL[i].fg}` : ''}"><div style="flex:1"><div class="display">${esc(t)}</div><div class="s">${esc(P.tierNotes[i])} · ${rung(i)}</div></div>${i > tier ? '<span class="muted">Locked</span>' : i < tier ? '<span aria-hidden="true">✓</span>' : ''}</div>`).join('');
  const hist = S.history.slice().reverse().map(h => `<div class="row"><div class="main"><div class="t">Season ${h.season} · ${esc(h.club)}</div><div class="s">${esc(h.tier)} · ${TL.ord(h.pos)} · ${h.pts} pts</div></div><b style="text-transform:capitalize">${h.outcome === 'stay' ? (h.sacked ? 'Sacked' : 'Stayed') : h.outcome}</b></div>`).join('');
  return `<div class="grid2" style="margin-top:8px"><div class="stack">
    ${(() => { const nt = TL.nextTitle(c.rep), prevT = [0, 10, 20, 35, 50, 65, 80].filter(v => v <= c.rep).pop(); const pct = nt ? (c.rep - prevT) / (nt[0] - prevT) * 100 : 100; return `<section class="card" style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">${avatar(c.look, 110)}<div style="flex:1;min-width:180px"><div class="display" style="font-size:30px">${esc(c.name)}</div><div class="muted" style="font-size:13px;margin-top:4px">${c.age} · born in ${esc(c.born || P.towns[0])} · former ${esc(c.flash.pos)} at ${esc(c.flash.club)}</div><div style="display:flex;align-items:baseline;gap:10px;margin-top:10px"><span class="display" style="font-size:52px">${TL.coachRating()}</span><span><b style="font-size:18px">${TL.repTitle(c.rep)}</b><br><span class="muted" style="font-size:12px">Coach rating out of 100</span></span></div><div class="ratingbar" role="img" aria-label="Progress to next title"><i style="width:${Math.max(3, pct)}%"></i></div><div class="hint">${nt ? `${Math.ceil(nt[0] - c.rep)} to <b>${nt[1]}</b>${nt[0] === TL.SCOUT2_REP ? ' · unlocks a second scout' : ''}` : 'Top of the game.'}</div></div></section>`; })()}
    <section class="card"><div class="sec-h" style="margin-top:0"><h2>Coach skills</h2><span class="label">${c.bank || 0} XP</span></div>${Object.entries(TL.STAT_LABELS).map(([k, l]) => { const cost = TL.coachSkillCost(k), ok = (c.bank || 0) >= cost; return `<div class="trainrow"><span>${l}<br><span class="hint" style="margin:0">${{ tactics: 'Small boost in every match', manage: 'Morale holds, board forgives', youth: 'Young players grow faster', negotiate: 'Clubs accept lower bids' }[k]}</span></span><b>${c.stats[k]}</b><button class="minibtn" data-act="cskill" data-arg="${k}" ${ok ? '' : 'disabled'} style="${ok ? 'background:var(--gold);border-color:var(--black);color:var(--black)' : ''}">+1 · ${cost} XP</button></div>`; }).join('')}</section>
    ${boardCard()}
    <section><div class="sec-h"><h2>Out of the mud</h2></div><div class="climb">${rungs}</div></section>
    <section><div class="sec-h"><h2>Trophy cabinet</h2><span class="label">${Object.keys(S.ach || {}).length}/${ACH.length}</span></div><div class="cabinet">${ACH.map(a => `<div class="ach${(S.ach || {})[a[0]] ? ' on' : ''}"><b>${(S.ach || {})[a[0]] ? '✓ ' : ''}${esc(a[1])}</b>${esc(a[2])}</div>`).join('')}</div></section>
    ${hist ? `<section><div class="sec-h"><h2>History</h2></div><div class="list">${hist}</div></section>` : ''}
  </div><div class="stack">
    <section class="card"><div class="sec-h" style="margin-top:0"><h2>${esc(TL.tierName())} · week ${Math.min(S.week, TL.WEEKS)}</h2></div>${leagueTable(TL.standings().map((r, i) => ({ r, i })))}<div class="muted" style="font-size:12px;margin-top:8px">${tier < 3 ? 'Top 2 go up · 3rd to 6th play-offs' : 'The summit: finish as high as you can'}${tier > 0 ? ' · bottom 3 go down' : ''}</div></section>
    <section class="card"><div class="sec-h" style="margin-top:0"><h2>Save</h2></div><div class="field" style="margin:0 0 12px"><span class="label">Currency</span><div class="chips">${TL.CURRENCIES.map(c => `<button class="chip${S.currency && S.currency.code === c.code ? ' on' : ''}" data-act="setcurrency" data-arg="${c.code}" aria-pressed="${!!(S.currency && S.currency.code === c.code)}">${esc(c.symbol)} ${esc(c.name)}</button>`).join('')}</div></div><div class="field" style="margin:0 0 12px"><span class="label">Decision timers</span><div class="chips"><button class="chip${S.settings && S.settings.untimed ? ' on' : ''}" data-act="untimed" aria-pressed="${!!(S.settings && S.settings.untimed)}">${S.settings && S.settings.untimed ? 'Off: take as long as you need' : 'On'}</button></div></div><div class="field" style="margin:0 0 12px"><span class="label">Quick chances</span><div class="chips"><button class="chip${S.settings && S.settings.quickChances ? ' on' : ''}" data-act="quickchances" aria-pressed="${!!(S.settings && S.settings.quickChances)}">${S.settings && S.settings.quickChances ? 'On: skip shot replays, short shot card' : 'Off'}</button></div></div><p class="muted" style="margin:0 0 10px;font-size:13px">One save slot, saved automatically${Store.db ? ' to your account' : ' in this browser'}.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="tutreplay">Replay the tour</button><button class="btn danger" data-act="newcareer">Start a new career</button></div></section></div></div>`;
}

// ---------- season end ----------
function seasonView() {
  if (!S.end) { if (S.sacked) TL.sackedMidSeason(); else { TL.seasonEnd(); if (S.end.outcome === 'promoted') setTimeout(() => award('promoted'), 400); if (S.end.champion) setTimeout(() => award('champion'), 600); } Store.save(true); }
  const e = S.end, c = uc(), P = TL.NATIONS[S.nation];
  let title, line;
  if (e.sacked && e.midSeason) { title = 'Sacked'; line = 'The board lost patience. You leave ' + c.name + ' in ' + TL.ord(e.pos) + '.'; }
  else if (e.champion) { title = 'Champions'; line = c.name + ' win ' + TL.tierName() + (e.outcome === 'promoted' ? ' and climb out.' : '.'); }
  else if (e.outcome === 'promoted') { title = 'Promoted'; line = (e.playoff && e.playoff.won ? 'Play-off winners. ' : TL.ord(e.pos) + ' place. ') + c.name + ' go up to ' + P.tiers[S.league.tier + 1] + '.'; }
  else if (e.outcome === 'relegated') { title = 'Relegated'; line = c.name + ' finish ' + TL.ord(e.pos) + ' and drop back down.'; }
  else { title = 'Season over'; line = c.name + ' finish ' + TL.ord(e.pos) + (e.playoff && e.playoff.reached ? ' and lose in the play-offs.' : e.playoff ? ' but miss out in the play-offs.' : '.'); }
  const verdict = e.midSeason ? '' : `<div class="card"><b>Board: ${e.met ? 'target met' : 'target missed'}</b><div class="muted" style="font-size:13px;margin-top:4px">${esc(S.board.label)} · coach rating ${e.repD >= 0 ? '+' : ''}${e.repD}${e.sacked ? ' · you have been sacked' : ''}</div></div>`;
  const offers = e.offers.map((o, i) => `<div class="offer"><div style="display:flex;gap:12px;align-items:center">${crest({ ...o, short: o.code || shortOf(o.name) }, 50)}<div style="flex:1"><div class="display" style="font-size:22px">${esc(o.name)}</div><div class="muted" style="font-size:13px;font-weight:600">${o.abroad ? `<span class="abroad">${esc(TL.NATIONS[o.nation].name)}</span> ` : ''}${esc(TL.NATIONS[o.nation || S.nation].tiers[o.tier])} · ${esc(o.target)} · budget ${fmtM(o.budget)}</div></div></div><button class="btn primary" data-act="takeoffer" data-arg="${i}">Take the job</button></div>`).join('');
  const nextTier = P.tiers[TL.clamp(S.league.tier + (e.outcome === 'promoted' ? 1 : e.outcome === 'relegated' ? -1 : 0), 0, 3)];
  return `<div class="stack" style="max-width:640px;margin:8px auto 0"><div class="result-hero"><div class="label" style="color:var(--lime)">Season ${S.season}</div><div class="display sc" style="font-size:60px">${title}</div><div style="font:700 15px/1.4 Archivo,sans-serif">${esc(line)}</div></div>${verdict}
    ${e.prize && !e.midSeason ? `<section class="panel"><div class="p-h"><h2>Prize money</h2><b class="num">+${fmtM(e.prize.total)}</b></div><dl class="kv">${e.prize.lines.map(l => `<dt>${esc(l.label)}</dt><dd class="num">+${fmtM(l.amt)}</dd>`).join('')}</dl><p class="line-note" style="margin-top:10px">${e.sacked ? 'It stays with the club.' : `Added to next season's transfer budget if you stay at ${esc(c.name)}.`}</p></section>` : ''}
    <section><div class="sec-h"><h2>Job offers</h2><span class="label">${e.offers.length}</span></div><div class="list">${offers || '<div class="card empty">No clubs have called. Keep winning and they will.</div>'}</div></section>
    ${e.sacked ? '' : `<button class="btn big ${e.offers.length ? '' : 'primary'}" data-act="stay">Stay at ${esc(c.name)} · ${esc(nextTier)}</button>`}</div>`;
}

// ---------- overlays ----------
function renderOverlay() {
  if (U.chance) return;
  const m = S && S.match;
  if (m && m.pending && !U.timer) {
    const pt = m.pending.type, key = pt + ':' + m.pending.minute + ':' + m.phase;
    if (pt === 'chance') { setTimeout(() => openChance(false), 0); return; }
    if (pt === 'half') { ov.innerHTML = halfSheet(m); if (U.stopKey !== key) { U.stopKey = key; const secs = Math.max(DIR.HT_MIN, Math.min(STOP_TIMER.half, dirStopBudget(m, 'half') || DIR.HT_MIN)); startCountdown(secs, () => act('resume')); } return; }
    if (U.stopKey !== key) { U.stopKey = key; setTimeout(showStop, 0); return; }
    if (!U.stopRes) ov.innerHTML = stopSheet(); return;
  }
  if (U.modal) { ov.innerHTML = modalSheet(); keyboardify(ov); return; }
  ov.innerHTML = '';
}
function halfSheet(m) {
  const c = uc(), sc = `${m.score[0]} – ${m.score[1]}`;
  const onPitch = m.lineup.map(id => c.players.find(x => x.id === id)).filter(Boolean);
  const bench = c.players.filter(p => !m.lineup.includes(p.id) && !p.inj && !(m.subbed || []).includes(p.id)).sort((a, b) => ovr(b) - ovr(a));
  const seg = (k, labels) => `<div class="seg" role="group">${labels.map((l, i) => `<button class="${S.tactics[k] === i ? 'on' : ''}" data-act="tac" data-arg="${k}:${i}">${l}</button>`).join('')}</div><div class="hint">${TAC_HINT[k][S.tactics[k]]}</div>`;
  const subOut = U.subOut;
  const tip = !(S.tips || {}).half ? `<div class="tipline">${avatar(S.coach.look, 34)}<span>Half-time: talk, change shape, make subs.</span></div>` : '';
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="hth"><div class="sheet ht-grid"><div class="stophead" style="display:flex;gap:12px;align-items:center"><div style="flex:1"><div class="label">Half-time · dressing room</div><h3 class="display" id="hth">${sc}</h3></div>${ringHTML('cd', 15)}</div>${tip}
    <div><div class="label" style="margin-bottom:6px">Team talk${m.talked ? ' · done' : ''}</div><div class="shouts" style="grid-template-columns:repeat(3,1fr)">${[['calm', 'Calm', 'Defence up'], ['fired', 'Fired up', 'Attack up'], ['demanding', 'Demanding', 'Control up']].map(([k, l, d]) => `<button class="btn${m.talked === k ? ' primary' : ''}" data-act="ttalk" data-arg="${k}" ${m.talked ? 'disabled' : ''} style="flex-direction:column;gap:2px;height:52px"><b>${l}</b><span style="font-size:10px;font-weight:600;opacity:.8">${d}</span></button>`).join('')}</div></div>
    ${impactPanel(m.lineup, 'Second half')}
    <div><div class="label" style="margin-bottom:6px">Pressing</div>${seg('press', ['Sit back', 'Balanced', 'High press'])}</div>
    <div><div class="label" style="margin-bottom:6px">Tempo</div>${seg('tempo', ['Patient', 'Balanced', 'Direct'])}</div>
    <div><div class="label" style="margin-bottom:6px">Substitutions · ${m.subs} left</div>${!U.htSubs ? `<button class="btn" style="width:100%" data-act="htsubs" ${m.subs <= 0 ? 'disabled' : ''}>Make a substitution</button>` : subOut == null ? `<div class="list">${onPitch.map(p => `<button class="row" style="padding:8px 12px" data-act="htout" data-arg="${p.id}" ${m.subs <= 0 ? 'disabled' : ''}><div class="main"><div class="t">${esc(p.n)}</div><div class="s">${p.pos} · fitness ${p.fit}%</div></div><span class="ovr" style="font-size:20px">${ovr(p)}</span></button>`).join('')}</div>` : `<div class="muted" style="font-size:13px;margin-bottom:6px">Replace ${esc((c.players.find(x => x.id === subOut) || {}).n)} with:</div><div class="list">${bench.map(p => `<button class="row" style="padding:8px 12px" data-act="htin" data-arg="${p.id}"><div class="main"><div class="t">${esc(p.n)}</div><div class="s">${p.pos} · fitness ${p.fit}%</div></div><span class="ovr" style="font-size:20px">${ovr(p)}</span></button>`).join('') || '<div class="empty">No one fit on the bench.</div>'}</div><button class="btn" style="margin-top:8px" data-act="htcancel">Cancel</button>`}${U.htSubs && subOut == null ? '<button class="btn" style="margin-top:8px;width:100%" data-act="htcancel">Done</button>' : ''}</div>
    <button class="btn primary big" data-act="resume">Start second half</button></div></div>`;
}
function modalSheet() {
  const md = U.modal;
  if (md.type === 'level') return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="lvh"><div class="sheet stack" style="position:relative;overflow:hidden">${reduced() ? '' : `<div class="confetti">${Array.from({ length: 24 }, (_, i) => `<i style="left:${(i * 31) % 100}%;background:${['#C8A04B', '#B6E13B', '#7A3FE0', '#2F5BFF'][i % 4]};animation-delay:${(i % 6) * .08}s"></i>`).join('')}</div>`}<div class="label">Coach level ${S.coach.level}</div><h3 class="display" id="lvh" style="font-size:44px;color:var(--gold)">Level up!</h3><p class="muted" style="margin:0">Pick one skill to improve. Your coach rating goes up by one.</p>${Object.entries(TL.STAT_LABELS).map(([k, l]) => `<button class="row" data-act="lvl" data-arg="${k}"><div class="main"><div class="t">${l}</div><div class="s">${{ tactics: 'Small boost to team strength in matches', manage: 'Morale holds; the board forgives bad runs', youth: 'Young players grow faster', negotiate: 'Clubs accept lower bids' }[k]}</div></div><b>${S.coach.stats[k]} → ${S.coach.stats[k] + 1}</b></button>`).join('')}</div></div>`;
  if (md.type === 'derbyq') { const fx = TL.weekFixture(), opp = fx && TL.clubById(fx[0] === S.clubId ? fx[1] : fx[0]); return `<div class="overlay" role="dialog" aria-modal="true"><div class="sheet stack"><h3 class="display">It's the derby</h3><p style="margin:0;font-weight:600">${esc(opp ? opp.name : 'Your rivals')}. Bragging rights. You sure you want to sim this one?</p><button class="btn primary big" data-act="derbyplay">Play it</button><button class="btn" data-act="derbysim">Sim anyway</button></div></div>`; }
  if (md.type === 'xpshop') return xpShop();
  if (md.type === 'keys') return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="kyh"><div class="sheet stack"><h2 class="display" id="kyh" style="margin:0">Keyboard</h2>
    <div class="keys"><kbd>Tab</kbd><span>Move between controls</span><kbd>Enter</kbd><span>Press the focused control</span><kbd>Space</kbd><span>Skip a shot replay</span><kbd>Esc</kbd><span>Close this or the shot card</span><kbd>P</kbd><span>Pause or resume the match</span><kbd>?</kbd><span>This list</span></div>
    <p class="line-note">Every chance can be played from its decision screen: Shoot, Pass or Let him decide. The flashback shot has a keyboard shot button: Tab to it on the shot screen.</p>
    <button class="btn primary" data-act="closemodal">Close</button></div></div>`;
  if (md.type === 'pers') return persSheet();
  if (md.type === 'scout2') return scout2Sheet();
  if (md.type === 'nego') return negoSheet();
  if (md.type === 'reveal') return revealSheet();
  if (md.type === 'signed' || md.type === 'deal') return signedSheet();
  if (md.type === 'confirmnew') return `<div class="overlay" role="dialog" aria-modal="true"><div class="sheet stack"><h3 class="display">Start a new career?</h3><p class="muted" style="margin:0">There's one save slot. Starting again deletes ${esc(S.coach.name)}'s career for good.</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button class="btn" data-act="closemodal">Keep career</button><button class="btn danger" data-act="confirmnew">Delete and restart</button></div></div></div>`;
  return '';
}

// ---------- chance: splash → decide → aim → strike → result ----------
const ZPOS = { TL: [86, 50], TR: [234, 50], BL: [80, 95], BM: [160, 95], BR: [240, 95] };
const ZBOX = { TL: [42, 32, 88, 38], TR: [190, 32, 88, 38], BL: [42, 76, 76, 34], BM: [122, 76, 76, 34], BR: [202, 76, 76, 34] };
const ZHINT = { TL: 'Hard to hit, hard to save', TR: 'Hard to hit, hard to save', BL: 'Easier, keeper can reach', BR: 'Easier, keeper can reach', BM: 'Safe. Scores if he dives' };
function openChance(flash) {
  if (U.chance) return;
  let info, minute;
  let keeper = 'C', tell = 'C';
  if (flash) { info = { shooter: { id: -1, fn: bossName(), n: S.coach.name, pos: 'FWD', age: 24, a: [68, 66, 40, 64, 60] }, gkDef: 60, shootOdds: .5 }; minute = 90; const r = Math.random(); keeper = r < .45 ? 'L' : r < .55 ? 'C' : 'R'; tell = Math.random() < .8 ? keeper : (keeper === 'L' ? 'R' : 'L'); }
  else { const m = S.match; if (!m || !m.pending || m.pending.type !== 'chance') return; info = TL.chanceInfo(m); minute = m.pending.minute; keeper = m.pending.keeper || 'C'; tell = m.pending.tell || keeper; }
  const pc = flash ? null : S.match.pending; const lane = 0, dist = flash ? 'box' : (pc.dist || 'box'), situation = flash ? 'through' : (pc.situation || 'through');
  const kx = flash ? lane * .4 : (pc.kx || 0), lean = flash ? 0 : (pc.lean || 0);
  if (!flash) { const secs = dirStopBudget(S.match, 'chance'); if (!secs) { const r = TL.resolveChance(S.match, 'auto'); toast('Auto: ' + r.text); continueMatch(); return; } U.chanceSecs = secs; }
  const oppC = flash ? null : TL.clubById(S.match.userHome ? S.match.awayId : S.match.homeId);
  U.chance = { gkKit: oppC ? (oppC.kit2 || oppC.kit) : '#2B2E34', flash, info, minute, stage: 'splash', zone: null, pw: 0, res: null, slow: reduced(), keeper, tell, kx, lean, lane, dist, situation, bx: 160 + lane * 95, by: dist === 'close' ? 172 : dist === 'edge' ? 208 : 192, br: dist === 'close' ? 10 : dist === 'edge' ? 8 : 10.5 };
  SFX.chance();
  drawChance();
  setTimeout(() => { if (U.chance && U.chance.stage === 'splash') { U.chance.stage = flash ? 'swipe' : 'decide'; drawChance(); } }, U.chance.slow ? 700 : 1400);
}
function goalSvg(c) {
  let ball = `<circle id="ball" cx="160" cy="172" r="9" fill="#fff" stroke="#0B0D12" stroke-width="3"/>`, kx = 160, rot = 0;
  if (c.stage === 'result' && c.res && c.res.keeper) { kx = c.res.keeper === 'L' ? 100 : c.res.keeper === 'R' ? 220 : 160; rot = c.res.keeper === 'L' ? -60 : c.res.keeper === 'R' ? 60 : 0; }
  if (c.stage === 'result' && c.zone) { const [x, y] = ZPOS[c.zone]; const yy = c.res.why === 'over' ? (ZPOS[c.zone][1] < 60 ? 14 : 100) : y; const xx = c.res.why === 'over' && !ZPOS[c.zone][1] < 60 ? x : (c.res.why === 'over' && y > 60 ? (x < 160 ? 26 : x > 160 ? 294 : x) : x); ball = `<circle cx="${xx}" cy="${yy}" r="9" fill="#fff" stroke="#0B0D12" stroke-width="3"/>`; }
  const sk = '#F2B33D';
  return `<svg class="goalview" viewBox="0 0 320 190" aria-hidden="true">
    <g stroke="#fff" stroke-width="4" fill="none"><path d="M40 112 V30 H280 V112"/></g>
    <g stroke="#fff" stroke-opacity=".22" stroke-width="1">${Array.from({ length: 11 }, (_, i) => `<line x1="${40 + i * 24}" y1="30" x2="${40 + i * 24}" y2="112"/>`).join('')}${Array.from({ length: 4 }, (_, i) => `<line x1="40" y1="${30 + i * 22}" x2="280" y2="${30 + i * 22}"/>`).join('')}</g>
    <line x1="0" y1="112" x2="320" y2="112" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>
    <g id="kp" transform="translate(${kx},86) rotate(${rot})"><rect x="-14" y="-24" width="28" height="50" fill="${sk}" stroke="#0B0D12" stroke-width="3"/><circle cx="0" cy="-32" r="9" fill="${sk}" stroke="#0B0D12" stroke-width="3"/><path d="M-14 -16 L-30 -30 M14 -16 L30 -30" stroke="${sk}" stroke-width="7" stroke-linecap="round"/></g>
    ${c.stage === 'ring' ? `<circle cx="${ZPOS[c.zone][0]}" cy="${ZPOS[c.zone][1]}" r="13" fill="rgba(182,225,59,.35)" stroke="#B6E13B" stroke-width="3"/><circle id="ring" cx="${ZPOS[c.zone][0]}" cy="${ZPOS[c.zone][1]}" r="70" fill="none" stroke="#fff" stroke-width="4"/>` : ''}
    ${ball}${c.stage === 'result' ? `<text x="160" y="160" text-anchor="middle" font-family="JetBrains Mono,monospace" font-weight="800" font-size="22" fill="${c.res.goal ? '#B6E13B' : '#fff'}" stroke="#0B0D12" stroke-width="1.5">${c.res.goal ? 'GOAL!' : c.res.why === 'over' ? 'MISSED!' : 'SAVED!'}</text>` : ''}</svg>`;
}
function chanceBody(c) {
  const sh = c.info.shooter, pct = v => Math.round(v * 100) + '%';
  const head = `<div class="cin" style="padding-bottom:4px"><div style="display:flex;justify-content:space-between;align-items:center"><div class="display chtitle" id="chh">Chance!</div>${c.flash ? `<div class="label" style="color:rgba(255,255,255,.75)">${c.minute}'</div>` : ringHTML('cd', U.chanceSecs || 8)}</div></div>`;
  if (c.stage === 'splash') return `<div class="splash" data-act="chskip">${avatar(c.flash ? S.coach.look : pLook(sh, uc().kit), 84)}<div class="display big" id="chh">${c.flash ? 'For the winner' : 'Big chance'}</div><div class="sub">${esc(firstName(sh))} is through.</div><div class="kbd">Tap to shoot</div></div>`;
  if (c.stage === 'decide') {
    const mate = c.info.mate;
    return `${head}<div class="cin" style="gap:10px"><div style="font:600 14px/1.4 Archivo,sans-serif;opacity:.9">${esc(firstName(sh))} is through.${mate ? ` ${esc(firstName(mate))} is free.` : ''}</div>
      <button class="opt shoot" data-act="chshoot">${avatar(pLook(sh, uc().kit), 46)}<div><b>Shoot · ${esc(firstName(sh))}</b><span class="d">Power ${sh.a[0]} · technique ${sh.a[1]} · keeper ${c.info.gkDef}</span></div><div class="odds">${pips(vibe(c.info.shootOdds)[1])}<small style="margin-top:5px">${vibe(c.info.shootOdds)[0]}</small></div></button>
      ${mate ? `<button class="opt" data-act="chpass">${avatar(pLook(mate, uc().kit), 46)}<div><b>Pass to ${esc(firstName(mate))}</b><span class="d">Passing ${sh.a[4]} → shot ${mate.a[0]}</span></div><div class="odds">${pips(vibe(c.info.passOdds)[1])}<small style="margin-top:5px">${vibe(c.info.passOdds)[0]}</small></div></button>` : ''}
      <button class="btn ghost" data-act="chauto" style="height:40px;font-size:13px">Let him decide</button></div>`;
  }
  if (c.stage === 'swipe') return swipeStage(c);
  if (c.stage === 'read') { const iq = sh.a[3]; return `${head}<div class="goalwrap">${goalSvg(c)}<span class="tellhint" id="tellhint" style="left:${c.tell === 'L' ? 22 : c.tell === 'R' ? 70 : 46}%;display:none" aria-hidden="true">•</span>${Object.entries(TL.ZONES).map(([k, z]) => { const [x, y, w, h] = ZBOX[k]; return `<button class="zonebtn dim" data-act="chzone" data-arg="${k}" style="left:${x / 3.2}%;top:${y / 1.9}%;width:${w / 3.2}%;height:${h / 1.9}%" aria-label="${z.label}">${z.label}</button>`; }).join('')}</div><div class="cin"><div style="font:800 16px/1.3 Archivo,sans-serif" id="readtxt">Watch the keeper...</div><div class="readbar"><i id="readfill" style="width:100%"></i></div><div class="kbd">Watch him closely. Then pick your spot.</div>${c.flash ? '' : '<button class="btn ghost" data-act="chback" style="height:38px;font-size:13px">Back</button>'}</div>`; }
  if (c.stage === 'ring') return `${head}<div class="goalwrap" data-act="chstrike">${goalSvg(c)}</div><div class="cin"><div style="font:800 16px/1.3 Archivo,sans-serif">${TL.ZONES[c.zone].label}. Tap when the ring hits green!</div><div class="grades"><span style="background:#FFD84A;color:#0B0D12">PERFECT</span><span style="background:var(--lime);color:#0B0D12">GREAT</span><span>GOOD</span><span style="color:var(--signal)">MISS</span></div><div class="kbd">Technical (${sh.a[1]}) slows the ring. Shot Power (${sh.a[0]}) beats the keeper. Space works too.</div><button class="btn primary big" data-act="chstrike" id="strikebtn">Strike!</button></div>`;
  if (c.stage === 'result') {
    const r = c.res;
    return `${head}<div class="goalwrap" style="position:relative">${c.zone ? goalSvg(c) : `<div style="padding:24px;text-align:center" class="display"><span style="font-size:56px;color:${r.goal ? 'var(--lime)' : '#fff'}">${r.goal ? 'GOAL!' : 'SAVED!'}</span></div>`}<div id="chconf"></div>${c.grade ? `<div class="gradestamp ${c.grade}">${c.grade === 'miss' ? (c.late ? 'TOO LATE' : 'MISTIMED') : c.grade.toUpperCase() + '!'}</div>` : ''}</div><div class="cin"><div class="why">${esc(c.zone ? 'You went ' + TL.ZONES[c.zone].label.toLowerCase() + '. ' : '')}${c.zone && c.tell ? esc('He leaned ' + ({ L: 'left', R: 'right', C: 'nowhere' })[c.tell] + '. ') : ''}${esc(r.text)}</div><button class="btn primary big" data-act="cdone" id="cdone">${c.flash ? 'Continue' : r.goal ? 'Back to the match' : 'Play on'}</button></div>`;
  }
  return '';
}
function drawChance() {
  const c = U.chance; if (!c) return;
  if (!c.flash && !c.cdStarted && (c.stage === 'decide' || c.stage === 'swipe')) { c.cdStarted = true; startCountdown(U.chanceSecs || STOP_TIMER.chance, () => { if (U.chance && !U.chance.fired && U.chance.stage !== 'result') { toast('Time\'s up · he takes it himself'); chanceResolve('auto'); } }); }
  ov.innerHTML = `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="chh"><div class="sheet chance${c.stage === 'swipe' ? ' shot' : ''}">${chanceBody(c)}</div></div>`;
  if (c.stage === 'swipe') bindSwipe();
  if (c.stage === 'read') {
    const iq = c.info.shooter.a[3], dur = (c.slow ? 900 : 380) + iq * 6, kp = document.getElementById('kp');
    const dx = c.tell === 'L' ? -28 : c.tell === 'R' ? 28 : 0, rot = c.tell === 'L' ? -22 : c.tell === 'R' ? 22 : 0;
    const t0 = performance.now(); c.readOn = true;
    setTimeout(() => { if (kp) kp.setAttribute('transform', `translate(${160 + dx},86) rotate(${rot})`);  }, 250);
    const tickR = now => { if (!U.chance || U.chance.stage !== 'read') return; const k = Math.min(1, (now - t0 - 250) / dur); const f = document.getElementById('readfill'); if (f) f.style.width = Math.max(0, (1 - k) * 100) + '%'; if (k >= 1 && c.readOn) { c.readOn = false; const kp2 = document.getElementById('kp'); if (kp2) kp2.setAttribute('transform', 'translate(160,86) rotate(0)'); const h = document.getElementById('tellhint'); if (h) h.style.display = 'none'; const tx = document.getElementById('readtxt'); if (tx) tx.textContent = 'Pick your spot!'; document.querySelectorAll('.zonebtn.dim').forEach(z => z.classList.remove('dim')); SFX.tap(); return; } requestAnimationFrame(tickR); };
    requestAnimationFrame(tickR);
  }
  if (c.stage === 'ring') { c.t0 = performance.now(); c.dur = (c.slow ? 2200 : 900) + c.info.shooter.a[1] * 8; requestAnimationFrame(ringFrame); const b = document.getElementById('strikebtn'); if (b) b.focus(); }
  if (c.stage === 'result') { if (c.res.goal && !c.slow) { const cf = document.getElementById('chconf'); if (cf) cf.innerHTML = `<div class="confetti">${Array.from({ length: 30 }, (_, i) => `<i style="left:${(i * 29) % 100}%;background:${['#B6E13B', '#F2B33D', '#2F5BFF', '#EB4A34', '#fff'][i % 5]};animation-delay:${(i % 6) * .06}s"></i>`).join('')}</div>`; if (navigator.vibrate) try { navigator.vibrate([40, 30, 80]); } catch (e) {} } const d = document.getElementById('cdone'); if (d) d.focus(); }
}
function ringFrame(now) {
  const c = U.chance; if (!c || c.stage !== 'ring') return;
  const k = (now - c.t0) / c.dur; c.r = 70 * (1 - k);
  const el = document.getElementById('ring'); if (el) { el.setAttribute('r', Math.max(0, c.r)); const d = Math.abs(c.r - 13); el.setAttribute('stroke', d <= 3.5 ? '#FFD84A' : d <= 8 ? '#B6E13B' : '#fff'); }
  if (c.r <= 0) { c.late = true; c.r = -99; chanceResolve('shoot'); return; }
  requestAnimationFrame(ringFrame);
}
function chanceResolve(mode) {
  const c = U.chance; if (!c || c.stage === 'result') return; stopCountdown();
  let r;
  if (mode === 'shoot') { const d = Math.abs((c.r == null ? -99 : c.r) - 13); c.grade = d <= 3.5 ? 'perfect' : d <= 8 ? 'great' : d <= 14 ? 'good' : 'miss'; }
  if (c.flash) r = TL.shotOutcome2(c.zone, c.grade, c.info.shooter, c.info.gkDef, c.keeper);
  else r = TL.resolveChance(S.match, mode, c.zone, c.grade);
  if (c.grade === 'perfect') SFX.rare('Epic');
  if (mode !== 'shoot') c.zone = null;
  c.res = r; c.stage = 'result';
  if (r.goal) SFX.goal(); else SFX.miss();
  if (!c.flash) { S.tips = S.tips || {}; S.tips.chance = true; if (r.goal) { award('first_goal'); if (c.zone === 'TL' || c.zone === 'TR') award('top_corner'); } Store.save(); }
  drawChance();
}

// ---------- swipe to shoot (DESIGN.md §8) ----------
// The swipe is an adapter: it turns a gesture into a ShotInput { gx, gh, power, curve, type, grade }.
// The engine (TL.shotCapped) alone decides the outcome; everything below only presents it.
const SHOT_TIPS = [
  ['Aim', 'Swipe toward a corner.'],
  ['Power', 'Faster swipe. Harder shot.'],
  ['Curl', 'Curve around the keeper.'],
];
const powerCells = power => TL.clamp(Math.round(power / .065), 1, 20);
const cellZone = n => n <= 5 ? 'weak' : n <= 8 ? 'soft' : n >= 11 && n <= 13 ? 'perfect' : n <= 15 ? 'sweet' : n <= 17 ? 'hot' : 'sky';
const ZONE_NAME = { weak: 'WEAK', soft: 'SOFT', perfect: 'PERFECT BAND', sweet: 'SWEET', hot: 'HOT', sky: 'SKIED' };
// grade from where the power landed (§8.3): the swipe's skill axis
function shotGrade(power) { return power >= .70 && power < .86 ? 'perfect' : power >= .55 && power <= 1.0 ? 'good' : power < .35 || power > 1.15 ? 'poor' : null; }
function powerStrip(power) {
  const n = powerCells(power);
  return `<div class="pstrip" role="meter" aria-label="Shot power ${n} of 20" aria-valuemin="1" aria-valuemax="20" aria-valuenow="${n}">${Array.from({ length: 20 }, (_, i) => `<i class="z-${cellZone(i + 1)}${i < n ? ' on' : ''}${i + 1 === n ? ' at' : ''}"></i>`).join('')}</div>`;
}
// readouts describe the player's aim, never invented ball physics (§8.6b); goal = 7.32 × 2.44 m
function aimText(inp) {
  const fx = inp.gx + TL.clamp(inp.curve || 0, -.35, .35) * .2, fh = Math.max(0, inp.gh);
  if (Math.abs(fx) > 1.02) return `AIMED ${Math.round((Math.abs(fx) - 1) * 366)} CM WIDE`;   // same tolerance as the engine's frame check
  if (fh > 1) return `AIMED ${Math.round((fh - 1) * 244)} CM OVER`;
  const cm = Math.round(Math.max(0, 1 - Math.abs(fx)) * 366);
  return `${fh > .62 ? 'TOP' : fh < .25 ? 'LOW' : 'MID'} ${fx < -.15 ? 'L' : fx > .15 ? 'R' : 'C'} · ${cm ? cm + ' CM FROM POST' : 'ON THE POST'}`;
}
const resultLabel = r => r.goal ? (r.label || 'GOAL!') : ({ saved: 'SAVED!', wide: 'WIDE!', over: 'OVER!', post: 'OFF THE POST!', bar: 'CROSSBAR!', weak: 'TOO SOFT', blocked: 'BLOCKED!' })[r.why] || 'MISSED';
const gradeTag = g => g ? `<span class="gtag g-${g}">${g === 'poor' ? '× POOR' : g.toUpperCase()}</span>` : '<span class="gtag">NO GRADE</span>';
function shotCard(c, r, compact) {
  const inp = c.inp, raw = inp.raw != null ? inp.raw : inp.power, n = powerCells(raw);
  const xg = `${r.xg.before.toFixed(2)} → ${r.xg.after.toFixed(2)}${r.xg.after > r.xg.before + .005 ? ' ▲' : r.xg.after < r.xg.before - .005 ? ' ▼' : ''}`;
  if (compact) return `<button class="shotcard compact" data-act="cardexpand">${esc(resultLabel(r))} · ${inp.grade ? inp.grade.toUpperCase() : 'NO GRADE'} · xG ${xg}</button>`;
  const who = c.flash ? S.coach.name : fullName(c.info.shooter);
  return `<div class="shotcard"><div class="sc-h">${esc(String(who).toUpperCase())} · ${c.minute}' · ${(inp.type || 'normal').toUpperCase()}</div>
    <div class="sc-r"><span>POWER</span>${powerStrip(raw)}<b>${n}/20 ${ZONE_NAME[cellZone(n)]}</b></div>
    <div class="sc-r"><span>GRADE</span><span>${gradeTag(inp.grade)}</span><b>CURVE ${(inp.curve >= 0 ? '+' : '') + (inp.curve || 0).toFixed(2)}</b></div>
    <div class="sc-r"><span>AIM</span><b class="span2">${aimText(inp)}</b></div>
    <div class="sc-r"><span>xG</span><b>${xg}</b><b>${esc(resultLabel(r))}</b></div></div>`;
}
// ---------- camera: every big moment is filmed from a different angle ----------
// World in metres: goal line on z = 0, goal 7.32 × 2.44 m centred on x = 0, the pitch runs toward −z.
// The camera stands behind the shooter looking at goal; presets vary height, distance and side.
const CAMS = [
  { id: 'striker', label: 'Behind the striker', back: 4, h: 1.7 },
  { id: 'low', label: 'Ground level', back: 2.5, h: .4 },
  { id: 'high', label: 'High broadcast', back: 10, h: 6.5 },
  { id: 'close', label: 'Over the shoulder', back: 1.8, h: 1.2 },
  { id: 'drone', label: 'From above', back: 14, h: 11 },
  { id: 'left-oblique', label: 'Left-side replay', back: 5, h: 2.8, side: -4.5 },
  { id: 'right-oblique', label: 'Right-side replay', back: 5, h: 2.8, side: 4.5 },
];
const GW = 3.66, GH = 2.44;
const SHOT_VIEW = { width: 320, height: 250, padX: 18, padY: 18 };
const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; } };
function makeCam(c) {
  const d = (c.dist === 'close' ? 7 : c.dist === 'edge' ? 19 : 12) + (Math.random() - .5) * 2;
  const sx = TL.clamp((c.lane || 0) * (c.dist === 'close' ? 7 : 10), -13, 13);
  let i = Math.floor(Math.random() * CAMS.length);
  if (i === U.lastCam) i = (i + 1 + Math.floor(Math.random() * (CAMS.length - 1))) % CAMS.length;   // never the same angle twice running
  U.lastCam = i;
  const v = CAMS[i];
  const ball = [sx, .11, -d], C = [sx + (v.side || 0), v.h, -(d + v.back)];
  const f = v3.norm(v3.sub([sx, .7, -d * .45], C)),
    r = v3.norm(v3.cross([0, 1, 0], f)), u = v3.cross(f, r);   // right-handed: world +x is screen right
  const raw = (X, Y, Z) => { const q = v3.sub([X, Y, Z], C), z = v3.dot(q, f); return [v3.dot(q, r) / z, v3.dot(q, u) / z, z]; };
  // Fit the whole frame and the ball together; centring on the ball alone clips oblique views.
  const frame = [[-GW - .08, 0, 0], [-GW - .08, GH + .08, 0], [GW + .08, 0, 0], [GW + .08, GH + .08, 0]];
  const points = [...frame.map(q => raw(...q)), raw(ball[0], ball[1], ball[2])], xs = points.map(q => q[0]), ys = points.map(q => q[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const F = Math.min((SHOT_VIEW.width - 2 * SHOT_VIEW.padX) / (maxX - minX), (SHOT_VIEW.height - 2 * SHOT_VIEW.padY) / (maxY - minY));
  const ox = SHOT_VIEW.width / 2 - F * (minX + maxX) / 2, oy = SHOT_VIEW.height / 2 + F * (minY + maxY) / 2;
  const p = (X, Y, Z = 0) => { const q = raw(X, Y, Z); return { x: ox + F * q[0], y: oy - F * q[1], z: q[2], ok: q[2] > .3 }; };
  const g = (gx, gh, z = 0) => p(gx * GW, gh * GH, z);   // a point on the goal face from normalised gx (−1..1), gh (0..1)
  const bp = p(ball[0], ball[1], ball[2]);
  const goalPts = frame.map(q => p(...q)), goalBounds = { left: Math.min(...goalPts.map(q => q.x)), right: Math.max(...goalPts.map(q => q.x)), top: Math.min(...goalPts.map(q => q.y)), bottom: Math.max(...goalPts.map(q => q.y)) };
  return { id: v.id, p, g, F, ballW: ball, ball: bp, ballR: TL.clamp(F * .11 / bp.z, 6.5, 14), goalW: Math.abs(g(1, 0).x - g(-1, 0).x), goalBounds };
}
// a ground or frame segment, sampled and clipped where it passes behind the camera
function camLine(cam, a, b, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, q = cam.p(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t); if (q.ok && q.x > -300 && q.x < 620 && q.y < 520) out.push(q.x.toFixed(1) + ',' + q.y.toFixed(1)); }
  return out.join(' ');
}
// the keeper: jointed flat-vector figure; feet at (0,0), shoulders at (±12,-54), arms 24 long, ~72 units = 1.9 m
const SKIN = '#C98E66', K_SHOULDER = 54, K_ARM = 24;
function keeperFrame(c) { const z = -.4, kx = (c.kx || 0) * GW, feet = c.cam.p(kx, 0, z), head = c.cam.p(kx, 1.9, z); return { x: feet.x, y: feet.y, s: Math.max(.25, (feet.y - head.y) / 72) }; }
const toLocal = (k, pt) => [(pt.x - k.x) / k.s, (pt.y - k.y) / k.s];
function keeperSvg(fr, kit) {
  const arm = (id, sx, rot) => `<g id="${id}" transform="rotate(${rot} ${sx} -${K_SHOULDER})"><path d="M${sx} -${K_SHOULDER} L${sx} -${K_SHOULDER - 15}" stroke="${kit}" stroke-width="6"/><path d="M${sx} -${K_SHOULDER - 15} L${sx} -${K_SHOULDER - K_ARM + 4}" stroke="${SKIN}" stroke-width="4.5"/><rect x="${sx - 4}" y="-${K_SHOULDER - K_ARM + 5}" width="8" height="9" fill="#fff" stroke="#000" stroke-width="1.4"/></g>`;
  return `<g id="kp" transform="translate(${fr.x.toFixed(1)},${fr.y.toFixed(1)}) scale(${fr.s.toFixed(3)})"><g id="kbody">
    <g id="klegL"><path d="M-10 -31 L-13 -4 L-6 -4 L-2 -26 Z" fill="${SKIN}" stroke="#000" stroke-width="1.2"/><path d="M-12.5 -16 L-6 -16 L-6 -4 L-13 -4 Z" fill="${kit}"/><rect x="-15" y="-4" width="10" height="4" fill="#000"/></g>
    <g id="klegR"><path d="M10 -31 L13 -4 L6 -4 L2 -26 Z" fill="${SKIN}" stroke="#000" stroke-width="1.2"/><path d="M12.5 -16 L6 -16 L6 -4 L13 -4 Z" fill="${kit}"/><rect x="5" y="-4" width="10" height="4" fill="#000"/></g>
    <path d="M-11.5 -36 L11.5 -36 L12.5 -26 L1.5 -26 L0 -29 L-1.5 -26 L-12.5 -26 Z" fill="#000"/>
    ${arm('karmL', -12, 38)}${arm('karmR', 12, -38)}
    <path d="M-12 -56 L12 -56 L11 -36 L-11 -36 Z" fill="${kit}" stroke="#000" stroke-width="1.5"/><path d="M-4 -56 L0 -52 L4 -56" fill="none" stroke="#000" stroke-width="1.2"/>
    <rect x="-2.5" y="-61" width="5" height="6" fill="${SKIN}"/><circle cx="0" cy="-66" r="6.5" fill="${SKIN}" stroke="#000" stroke-width="1.2"/><path d="M-6.5 -67 Q0 -76 6.5 -67 L6.5 -69 Q0 -75 -6.5 -69 Z" fill="#1A1A1A"/>
  </g></g>`;
}
// pose in the keeper's own units: feet slide, lift, body tilt (degrees, + = right) and arms aimed at a local point
// pose in the keeper's own units. The body pivots about the hips (0,-36) like a real dive; legs hinge at the hips.
const K_HIP = 36, K_REACH = 42;   // hip height; hip → hands with the arms overhead
function keeperPose(slide, lift, tilt, aim, armBlend, legs) {
  const body = document.getElementById('kbody'); if (!body) return;
  body.setAttribute('transform', `translate(${slide.toFixed(2)},${(-lift).toFixed(2)}) rotate(${tilt.toFixed(1)} 0 -${K_HIP})`);
  const t = tilt * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t), lg = legs || { l: 0, r: 0 };
  const L = document.getElementById('klegL'), Rg = document.getElementById('klegR');
  if (L) L.setAttribute('transform', `rotate(${lg.l.toFixed(1)} -6 -30)`); if (Rg) Rg.setAttribute('transform', `rotate(${lg.r.toFixed(1)} 6 -30)`);
  [['karmL', -12, 38], ['karmR', 12, -38]].forEach(([id, sx, rest]) => {
    let rot = rest;
    if (aim) {   // angle that points this arm at the aim point, in the body's own frame
      const rx = sx, ry = -(K_SHOULDER - K_HIP), wx = slide + rx * cos - ry * sin, wy = -lift - K_HIP + rx * sin + ry * cos;
      const vx = aim[0] - wx, vy = aim[1] - wy, bx = vx * cos + vy * sin, by = -vx * sin + vy * cos;
      let want = Math.atan2(-bx, by) * 180 / Math.PI;
      while (want - rest > 180) want -= 360; while (want - rest < -180) want += 360;
      rot = rest + (want - rest) * armBlend;
    }
    const a = document.getElementById(id); if (a) a.setAttribute('transform', `rotate(${rot.toFixed(1)} ${sx} -${K_SHOULDER})`);
  });
}
// the dive to a local point: the push-off carries the hips sideways, the body tips toward the ball, hands lead
function keeperDive(aim) {
  const dx = aim[0], side = Math.sign(dx) || 1, h = TL.clamp(-aim[1], 0, 110);
  const slide = side * TL.clamp(Math.abs(dx) - K_REACH * .95, 3, 95);   // a full push-off carries the hips up to ~2.5 m (38 units per metre)
  const reachX = Math.max(0, Math.abs(dx) - Math.abs(slide)), ang = Math.asin(TL.clamp(reachX / K_REACH, 0, 1));
  let lift = TL.clamp(h - K_HIP - K_REACH * Math.cos(ang), -30, 26);
  if (Math.abs(dx) < 16 && h < 50) lift = TL.clamp(h - 30, -24, 0);   // at him and low: he drops onto it
  return { slide, lift, tilt: side * ang * 180 / Math.PI, hop: ang > .6 ? 7 : ang > .3 ? 4 : 1.5, side };
}
// the net's side profile: roof from the crossbar back and down a little, then the back panel to the ground 2 m behind the line
const NET_PROF = t => t <= .35 ? [GH - (GH - 2.2) * (t / .35), 1.2 * (t / .35)] : [2.2 * (1 - (t - .35) / .65), 1.2 + .8 * ((t - .35) / .65)];
function swipeSvg(c) {
  if (!c.cam) { c.cam = makeCam(c); c.kf = keeperFrame(c); }
  const cam = c.cam, fr = c.kf, pt = q => q.x.toFixed(1) + ',' + q.y.toFixed(1);
  const poly = pts => pts.map(pt).join(' ');
  const ground = [
    [[-24, 0, 0], [24, 0, 0]],                                                                   // goal line
    [[-9.16, 0, 0], [-9.16, 0, -5.5]], [[-9.16, 0, -5.5], [9.16, 0, -5.5]], [[9.16, 0, -5.5], [9.16, 0, 0]],          // six-yard box
    [[-20.16, 0, -16.5], [20.16, 0, -16.5]], [[-20.16, 0, 0], [-20.16, 0, -16.5]], [[20.16, 0, 0], [20.16, 0, -16.5]],  // penalty area
  ].map(([a, b]) => `<polyline points="${camLine(cam, a, b)}"/>`).join('');
  // net interior (flat shade), then the mesh following the roof, back and sides
  const prof = (x, t) => { const [y, z] = NET_PROF(t); return cam.p(x, y, z); };
  const backFill = poly([cam.p(-GW, GH, 0), ...Array.from({ length: 9 }, (_, i) => prof(-GW, i / 8)), ...Array.from({ length: 9 }, (_, i) => prof(GW, 1 - i / 8)), cam.p(GW, GH, 0)]);
  const sideFill = sd => poly([cam.p(sd * GW, 0, 0), cam.p(sd * GW, GH, 0), ...Array.from({ length: 9 }, (_, i) => prof(sd * GW, i / 8))]);
  let net = '', side = '';
  for (let i = 1; i < 16; i++) { const x = -GW + i * GW / 8; net += `<polyline data-net="v" points="${Array.from({ length: 14 }, (_, k) => pt(prof(x, k / 13))).join(' ')}"/>`; }
  for (let j = 1; j < 10; j++) { const t = j / 10; net += `<polyline data-net="h" points="${Array.from({ length: 17 }, (_, k) => pt(prof(-GW + k * GW / 8, t))).join(' ')}"/>`; }
  [-1, 1].forEach(sd => {
    for (let j = 1; j < 6; j++) { const t = .35 + .65 * j / 6, [y, z] = NET_PROF(t); side += `<polyline points="${pt(cam.p(sd * GW, y, 0))} ${pt(cam.p(sd * GW, y, z))}"/>`; }   // horizontals from the post back to the net
    for (let j = 1; j < 4; j++) { const t = .35 * j / 4, [y, z] = NET_PROF(t); side += `<polyline points="${pt(cam.p(sd * GW, 0, z))} ${pt(cam.p(sd * GW, y, z))}"/>`; }       // uprights under the roof
  });
  // posts and crossbar: solid, 12 cm thick in the world, so they thicken and thin with perspective
  const r = .06, bar = (x0, x1, y0, y1) => `<polygon points="${poly([cam.p(x0, y0, 0), cam.p(x0, y1, 0), cam.p(x1, y1, 0), cam.p(x1, y0, 0)])}"/>`;
  const frame = bar(-GW - r, -GW + r, 0, GH + r) + bar(GW - r, GW + r, 0, GH + r) + bar(-GW - r, GW + r, GH - r, GH + r);
  const B = cam.ball, R = cam.ballR, kshadow = cam.p((c.kx || 0) * GW, 0, -.4);
  return `<svg id="sw" viewBox="0 0 ${SHOT_VIEW.width} ${SHOT_VIEW.height}" aria-label="Goal. Swipe from the ball toward the goal to shoot." data-cam="${cam.id}">
    <g class="ln" stroke-width="1.4" fill="none" opacity=".45">${ground}</g>
    <g class="netfill"><polygon points="${backFill}"/><polygon points="${sideFill(-1)}"/><polygon points="${sideFill(1)}"/></g>
    <g class="ln" stroke-width=".8" fill="none" opacity=".4">${side}</g>
    <g id="net" class="ln" stroke-opacity=".45" stroke-width=".8" fill="none">${net}</g>
    <g id="frame" class="posts">${frame}</g>
    <ellipse class="kshadow" cx="${kshadow.x.toFixed(1)}" cy="${kshadow.y.toFixed(1)}" rx="${(fr.s * 16).toFixed(1)}" ry="${(fr.s * 3).toFixed(1)}"/>
    ${keeperSvg(fr, c.gkKit || '#2B2E34')}
    <path id="trail" class="trail" d="" fill="none" stroke-width="5" stroke-linecap="square"/>
    <path id="trailcore" class="core" d="" fill="none" stroke-width="3"/>
    <ellipse id="ballsh" class="ballsh" cx="${B.x.toFixed(1)}" cy="${B.y.toFixed(1)}" rx="${(R * 1.1).toFixed(1)}" ry="${(R * .35).toFixed(1)}" opacity=".3"/>
    <g id="ballg"><circle id="ball" cx="${B.x.toFixed(1)}" cy="${B.y.toFixed(1)}" r="${R.toFixed(1)}" fill="#fff" stroke="#000" stroke-width="2.2"/><path id="ballp" transform="translate(${B.x.toFixed(1)},${B.y.toFixed(1)}) scale(${(R / 11).toFixed(3)})" d="M0 -5 L5 -1.4 L3 4.4 L-3 4.4 L-5 -1.4 Z" fill="#000"/></g>
  </svg>`;
}
function swipeStage(c) {
  if (!c.cam) { c.cam = makeCam(c); c.kf = keeperFrame(c); }
  const sh = c.info.shooter, tip = (S.shotTut || 0) < SHOT_TIPS.length ? SHOT_TIPS[S.shotTut || 0] : null;
  const situation = { cutback: 'Cut-back', rebound: 'Rebound', through: 'One on one', cross: 'Back-post cross', dribble: 'Take him on', edge: 'Room to shoot', freekick: 'Free kick' }[c.situation] || 'One on one';
  return `<div class="shot-heading"><div><h2 class="display chtitle" id="chh">${c.flash ? 'For the winner' : 'Big chance'}</h2><span class="label">${c.flash ? '90′' : `${c.minute}′ · ${situation}${Math.abs(c.lane || 0) > .5 ? ' · tight angle' : ''}`}</span></div><span class="camera-label">${esc(CAMS.find(v => v.id === c.cam.id).label)}</span>${c.flash ? '' : ringHTML('cd', U.chanceSecs || STOP_TIMER.chance)}</div>
  <div class="shot-player">${avatar(c.flash ? S.coach.look : pLook(sh, uc().kit), 42)}<b>${esc(firstName(sh))}</b>${c.info.shooter && S.match && S.match.hotPlayers && S.match.hotPlayers[c.info.shooter.id] ? '<span class="tagHot">On fire</span>' : ''}</div>
  ${tip ? `<div class="tuthint"><b>TIP ${(S.shotTut || 0) + 1}/3 · ${tip[0].toUpperCase()}</b> ${esc(tip[1])} <button data-act="shottutskip">Skip tips</button></div>` : ''}
  <div class="swipewrap" id="swipewrap">${swipeSvg(c)}<div class="swipehint" id="swipehint">Swipe toward goal</div></div>${c.flash ? '<button class="btn sr-focus" data-act="autoshot">Shoot (keyboard)</button>' : ''}
  <div class="cin" id="swipecin">
  ${c.flash ? '' : '<button class="btn ghost" data-act="chback" style="height:38px;font-size:13px">Back</button>'}</div>`;
}
// smooth a list of points into a path (quadratic through midpoints): no jagged trail
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) { const m = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 }; d += ` Q${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${m.x.toFixed(1)} ${m.y.toFixed(1)}`; }
  const l = pts[pts.length - 1]; return d + ` L${l.x.toFixed(1)} ${l.y.toFixed(1)}`;
}
// keeper on his toes before the shot: small lateral shuffle and bob; he sets when the swipe starts
function keeperIdle(c) {
  const t0 = performance.now();
  const f = now => {
    if (!U.chance || U.chance !== c || c.fired || c.stage !== 'swipe') return;
    const t = (now - t0) / 1000, set = c.setting ? 1 : 0;
    keeperPose(set ? 0 : Math.sin(t * 2.1) * 3, set ? 0 : Math.abs(Math.sin(t * 4.2)) * 1.2, 0, set ? [0, -18] : null, set ? .35 : 0);
    c.idleId = requestAnimationFrame(f);
  };
  if (!reduced()) c.idleId = requestAnimationFrame(f);
}
function bindSwipe() {
  const svg = document.getElementById('sw'), wrap = document.getElementById('swipewrap'); if (!svg) return;
  const c0 = U.chance; if (c0 && !c0.fired) keeperIdle(c0);
  const pt = ev => { const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const r = p.matrixTransform(svg.getScreenCTM().inverse()); return { x: r.x, y: r.y, t: ev.timeStamp || performance.now() }; };
  let pts = null;
  const draw = () => { const tr = document.getElementById('trail'); if (tr && pts) tr.setAttribute('d', smoothPath(pts)); };
  svg.addEventListener('pointerdown', ev => { if (!U.chance || U.chance.fired) return; ev.preventDefault(); try { svg.setPointerCapture(ev.pointerId); } catch (e) {} pts = [pt(ev)]; U.chance.setting = true; const h = document.getElementById('swipehint'); if (h) h.style.display = 'none'; });
  svg.addEventListener('pointermove', ev => {
    if (!pts) return;
    for (const e of (ev.getCoalescedEvents ? ev.getCoalescedEvents() : [ev])) { const p = pt(e), l = pts[pts.length - 1]; if (Math.hypot(p.x - l.x, p.y - l.y) >= 2) pts.push(p); }   // every sample the browser has, for a fluid line
    draw();
  });
  const up = ev => {
    if (!pts) return; pts.push(pt(ev)); const s = pts[0], e = pts[pts.length - 1], all = pts; pts = null;
    const dx = e.x - s.x, dy = e.y - s.y, len = Math.hypot(dx, dy), dt = Math.max(40, e.t - s.t);
    let inp;
    if (len < 16) { if (U.chance) U.chance.setting = false; return; }   // swipe only: a tap does nothing
    else if (dy > -12) { if (U.chance) U.chance.setting = false; const h = document.getElementById('swipehint'); if (h) { h.style.display = 'block'; h.textContent = 'Swipe UP toward the goal ↑'; } const tr = document.getElementById('trail'); if (tr) tr.setAttribute('d', ''); return; }
    else {
      // power comes mostly from the speed at release, like a real strike; direction from the whole swipe
      const tail = all.filter(p => e.t - p.t <= 90), t0p = tail[0] || s, vRel = Math.hypot(e.x - t0p.x, e.y - t0p.y) / Math.max(16, e.t - t0p.t);
      const v = .55 * (len / dt) + .45 * vRel, cam = U.chance.cam, B = cam.ball, ux = dx / len, uy = dy / len;
      const ghAim = TL.clamp((v - .28) / 1.0, 0, 1.05);   // height comes from swipe speed; match the ray at that height so angled cameras aim true
      let gxAim = 0, bestD = 1e9;
      for (let g = -1.8; g <= 1.8001; g += .02) { const q = cam.g(g, ghAim), vx = q.x - B.x, vy = q.y - B.y; if (vx * ux + vy * uy <= 0) continue; const dp = Math.abs(vx * uy - vy * ux); if (dp < bestD) { bestD = dp; gxAim = g; } }
      let bow = 0; all.forEach(p => { const cr = (dx * (p.y - s.y) - dy * (p.x - s.x)) / len; if (Math.abs(cr) > Math.abs(bow)) bow = cr; });
      const raw = TL.clamp(v / 1.1, .15, 1.3), curve = TL.clamp(-bow / len, -.35, .35);
      const type = len < 55 ? 'chip' : Math.abs(curve) > .12 ? 'finesse' : 'normal';   // one motion: no hold-to-charge on the swipe
      inp = { gx: gxAim, gh: TL.clamp((v - .28) / 1.0, 0, 1.4), power: raw, raw, curve, type, grade: shotGrade(raw) };
      if (type === 'chip') { inp.gh = TL.clamp(.85 + (inp.gh - .5) * .1, .85, 1); inp.power = raw * .6; }
      if (type === 'finesse') inp.power = Math.min(raw, .98);
    }
    fireShot(inp);
  };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', () => { pts = null; if (U.chance) U.chance.setting = false; });
  // tap to skip (§7): a tap during the sequence jumps to the shot card, a second tap closes it
  if (wrap) wrap.addEventListener('click', ev => {
    const c = U.chance; if (!c || !c.fired || performance.now() - (c.firedAt || 0) < 300) return;
    if (c.stage === 'anim') { c.skip = true; ev.stopPropagation(); }
    else if (c.stage === 'result' && !ev.target.closest('button')) act('cdone');
  });
}
function fireShot(inp) {
  const c = U.chance; if (!c || c.fired) return; c.fired = true; c.firedAt = performance.now(); c.stage = 'anim'; stopCountdown();
  if (S.settings && S.settings.quickChances) c.skip = true;
  const hh = document.getElementById('swipehint'); if (hh) hh.style.display = 'none';
  SFX.flip();
  let r;
  if (c.flash) r = TL.shotCapped(inp, c.info.shooter, c.info.gkDef, c.kx || 0, c.lean || 0, { lane: c.lane || 0, dist: c.dist || 'box' }, .45);
  else r = TL.resolveChance(S.match, 'swipe', inp);
  c.res = r; c.inp = inp;
  if (c.idleId) cancelAnimationFrame(c.idleId);
  const tr = document.getElementById('trail'), core = document.getElementById('trailcore');
  if (inp.grade === 'perfect' && tr) { tr.classList.add('perfect'); if (core) core.setAttribute('d', tr.getAttribute('d')); }
  [tr, core].forEach(el => el && el.classList.add('fade'));
  const cam = c.cam, fr = c.kf, B = cam.ball, S0 = cam.ballW, sg = Math.sign(r.fx) || 1;
  // where the ball goes, in metres (§8.6b: visuals agree with the aim): goals finish in the net's depth
  const netZ = fh => { const t = TL.clamp(.35 + .65 * (1 - Math.min(fh * GH, 2.2) / 2.2), .4, .98); return NET_PROF(t)[1] * .85; };
  let EW = r.goal ? [r.fx * GW * .97, Math.min(r.fh * GH, 2.15), netZ(r.fh)] : r.why === 'wide' ? [sg * GW * 1.3, Math.min(r.fh, .9) * GH, 0] : r.why === 'post' ? [sg * GW, TL.clamp(r.fh, .1, .95) * GH, 0]
    : r.why === 'over' ? [TL.clamp(r.fx, -1.2, 1.2) * GW, GH * 1.3, 0] : r.why === 'bar' ? [TL.clamp(r.fx, -.95, .95) * GW, GH, 0] : [r.fx * GW, Math.max(.15, r.fh * GH), 0];
  if (r.why === 'weak') EW = [S0[0] + (r.fx * GW - S0[0]) * .6, .11, S0[2] * .4];
  if (r.why === 'blocked') EW = [S0[0] + (r.fx * GW - S0[0]) * .3, .5, S0[2] * .7];
  // gravity: the hump is g·T²/8 for flight time T = distance / strike speed, so soft shots loop and drives stay flat
  const speed = 11 + TL.clamp(inp.power || .7, 0, 1.3) * 20, T = Math.hypot(EW[0] - S0[0], EW[2] - S0[2]) / speed;
  const arc = inp.type === 'chip' ? 2.4 : r.why === 'weak' ? 0 : TL.clamp(9.8 * T * T / 8, .08, 1.1);
  const bendW = -(inp.curve || 0) * 4.5 + (r.deflected ? -sg * 2.2 : 0);   // a curler bulges out, then bends in
  const at = e => { const X = S0[0] + (EW[0] - S0[0]) * e + bendW * Math.sin(Math.PI * e), Z = S0[2] + (EW[2] - S0[2]) * e, Y = S0[1] + (EW[1] - S0[1]) * e + arc * Math.sin(Math.PI * e); return [X, Y, Z]; };
  c.flight = { at, EW, S0 };
  const E = cam.p(EW[0], EW[1], EW[2]); c.end = E; c.endW = EW;
  const ball = document.getElementById('ball'), bp = document.getElementById('ballp'), sh = document.getElementById('ballsh');
  // the keeper goes for the ball on a save; otherwise for where he read it (kdive) at the ball's height
  const tgtPt = r.why === 'saved' ? E : cam.g(TL.clamp(r.kdive, -1.1, 1.1), TL.clamp(r.fh, .05, .95)), aim = toLocal(fr, tgtPt);
  const dive = keeperDive(aim), gk = c.info.gkDef || 55;
  const delay = TL.clamp(.16 + (65 - gk) / 300, .06, .26), diveDur = 1 - delay;   // better keepers react sooner; full stretch as the ball arrives
  const dur = c.slow ? 300 : TL.clamp(1050 - (inp.power || .7) * 500, 480, 950);   // harder strike, quicker flight
  const t0 = performance.now();
  const frame = now => {
    const k = c.skip ? 1 : Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 1.4);   // leaves the boot at swipe speed, then slows
    const W = at(e), P = cam.p(W[0], W[1], W[2]), G = cam.p(W[0], 0, W[2]), rad = TL.clamp(cam.ballR * cam.ball.z / P.z, 2.5, 14);
    if (ball) { ball.setAttribute('cx', P.x.toFixed(1)); ball.setAttribute('cy', P.y.toFixed(1)); ball.setAttribute('r', rad.toFixed(2)); }
    if (bp) bp.setAttribute('transform', `translate(${P.x.toFixed(1)},${P.y.toFixed(1)}) rotate(${(e * 720).toFixed(0)}) scale(${(rad / 11).toFixed(3)})`);
    if (sh) { sh.setAttribute('cx', G.x.toFixed(1)); sh.setAttribute('cy', G.y.toFixed(1)); sh.setAttribute('rx', (rad * 1.1).toFixed(1)); sh.setAttribute('ry', (rad * .35).toFixed(1)); sh.setAttribute('opacity', TL.clamp(.35 - W[1] * .08, .06, .35).toFixed(2)); }
    const q = Math.max(0, Math.min(1, (k - delay) / diveDur)), kk = 1 - Math.pow(1 - q, 2.4);
    if (q <= 0) keeperPose(0, -3 * Math.min(1, k / Math.max(.01, delay)), 0, [0, -20], .4, { l: 7, r: -7 });   // knees bend before the spring
    else {
      const legs = { l: (dive.side > 0 ? -26 : 14) * kk, r: (dive.side > 0 ? -14 : 26) * kk };   // push-off leg extends, the other trails
      c.kpose = { slide: dive.slide * kk, lift: dive.lift * kk + dive.hop * Math.sin(Math.PI * kk), tilt: dive.tilt * Math.pow(kk, .85), aim, legs };
      keeperPose(c.kpose.slide, c.kpose.lift, c.kpose.tilt, aim, Math.min(1, kk * 1.5), legs);
    }
    if (k < 1) requestAnimationFrame(frame); else afterShot();
  };
  requestAnimationFrame(frame);
}
function rippleNet(tx, ty, power, skip) {
  const lines = [...document.querySelectorAll('#net polyline')]; if (!lines.length || skip || reduced()) return;
  const base = lines.map(l => l.getAttribute('points').split(' ').map(s => s.split(',').map(Number)));
  const A = 10 + Math.min(1.3, power || .8) * 8, dur = 1300;
  let t0 = performance.now();
  const frame = now => {
    const t = now - t0, decay = Math.exp(-t / 420);
    lines.forEach((l, i) => l.setAttribute('points', base[i].map(([x, y]) => { const dx = x - tx, dy = y - ty, r = Math.hypot(dx, dy) || 1; const bulge = A * Math.exp(-r / 34) * decay; const wave = A * .55 * Math.exp(-r / 70) * decay * Math.sin(t / 55 - r / 10); const k = (bulge * .9 + wave) / r; return (x + dx * k * .55).toFixed(1) + ',' + (y + dy * k * .55 + bulge * .35).toFixed(1); }).join(' ')));
    const n = document.getElementById('net'); if (n) n.setAttribute('stroke-opacity', (.35 + .45 * decay).toFixed(2));
    if (t < dur && U.chance && !U.chance.closing) requestAnimationFrame(frame); else lines.forEach((l, i) => l.setAttribute('points', base[i].map(p => p.join(',')).join(' ')));
  };
  if (navigator.vibrate) try { navigator.vibrate(25); } catch (e) {}
  setTimeout(() => { t0 = performance.now(); requestAnimationFrame(frame); }, 90);   // hit-stop on the net
}
// goal tiers scale every channel (§8.7); no full-screen flashes, shakes ≤ 4px
const GOAL_FX = { goal: { shake: 0, confetti: 20 }, corner: { shake: 0, confetti: 30, pulse: 1 }, type: { shake: 2, confetti: 40, pulse: 1 }, top: { shake: 3, confetti: 50, pulse: 1 }, worldie: { shake: 4, confetti: 60, pulse: 1, wipe: 1 } };
function goalTier(r) { return r.tier === 'worldie' ? 'worldie' : r.label === 'TOP BINS!' ? 'top' : ['SCREAMER!', 'ROCKET!', 'DINKED IT!'].includes(r.label) ? 'type' : ['WHAT A CURLER!', 'IN THE CORNER!'].includes(r.label) ? 'corner' : 'goal'; }
// after the ball arrives the keeper comes down: a jump lands on his feet, a dive lands on his side
function keeperLand(c, skip) {
  const p = c.kpose; if (!p) return;
  const lying = Math.abs(p.tilt) > 35, endTilt = lying ? Math.sign(p.tilt) * 86 : 0, endLift = lying ? -29 : 0, t0 = performance.now(), dur = 460;
  const f = now => {
    const k = skip ? 1 : Math.min(1, (now - t0) / dur), e = k * k;   // gravity: slow then fast
    keeperPose(p.slide, p.lift + (endLift - p.lift) * e, p.tilt + (endTilt - p.tilt) * e, p.aim, lying ? 1 : 1 - e * .7, { l: p.legs.l * (lying ? 1 : 1 - e), r: p.legs.r * (lying ? 1 : 1 - e) });
    if (k < 1 && U.chance === c) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
// what the ball does after contact, in metres: parried wide or over, caught, off the woodwork, or dropping into the net
function ballAfter(c, skip) {
  const r = c.res, cam = c.cam, EW = c.endW; if (!EW) return;
  const sg = Math.sign(EW[0]) || 1, caught = r.why === 'saved' && Math.abs(r.fx) < .35 && r.fh < .55;
  let AW = null, hop = 0, dur = 420;
  if (r.goal) { AW = [EW[0], .11, EW[2]]; dur = 360; }                                                         // drops onto the net floor
  else if (caught) { AW = [EW[0] * .9, .3, -.3]; dur = 460; }                                                  // held: comes down with him
  else if (r.why === 'saved') { AW = r.fh > .62 ? [EW[0] * 1.05, GH + .9, 1.6] : [EW[0] + sg * 2.4, .11, -2.2]; hop = r.fh > .62 ? 0 : .5; }   // tipped over the bar / palmed out wide
  else if (r.why === 'post') { AW = [EW[0] - sg * 2.6, .11, -5]; hop = .4; }                                   // back into play
  else if (r.why === 'bar') { AW = [EW[0] * 1.05, GH + 1.7, 3]; }                                              // up and over
  else if (r.why === 'wide') { AW = [EW[0] + sg * 1.2, EW[1] * .6, 3.5]; }
  else if (r.why === 'over') { AW = [EW[0], EW[1] + .6, 4]; }
  else if (r.why === 'blocked') { AW = [EW[0] + sg * 2, .11, EW[2] - 2]; hop = .6; }
  c.caught = caught;
  if (!AW) return;
  const ball = document.getElementById('ball'), bp = document.getElementById('ballp'), sh = document.getElementById('ballsh'), t0 = performance.now();
  const f = now => {
    const k = skip ? 1 : Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 1.6);
    const W = [EW[0] + (AW[0] - EW[0]) * e, EW[1] + (AW[1] - EW[1]) * e + hop * Math.sin(Math.PI * e), EW[2] + (AW[2] - EW[2]) * e], P = cam.p(W[0], W[1], W[2]), G = cam.p(W[0], 0, W[2]), rad = TL.clamp(cam.ballR * cam.ball.z / P.z, 2.5, 14);
    if (ball) { ball.setAttribute('cx', P.x.toFixed(1)); ball.setAttribute('cy', P.y.toFixed(1)); ball.setAttribute('r', rad.toFixed(2)); }
    if (bp) bp.setAttribute('transform', `translate(${P.x.toFixed(1)},${P.y.toFixed(1)}) rotate(${(720 + e * 360).toFixed(0)}) scale(${(rad / 11).toFixed(3)})`);
    if (sh) { sh.setAttribute('cx', G.x.toFixed(1)); sh.setAttribute('cy', G.y.toFixed(1)); sh.setAttribute('rx', (rad * 1.1).toFixed(1)); sh.setAttribute('ry', (rad * .35).toFixed(1)); }
    if (k < 1 && U.chance === c) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
function afterShot() {
  const c = U.chance; if (!c || c.stage !== 'anim') return; const r = c.res, inp = c.inp, skip = !!c.skip || c.slow;
  const wrap = document.getElementById('swipewrap'), cin = document.getElementById('swipecin'), frameEl = document.getElementById('frame');
  c.stage = 'result';
  keeperLand(c, skip);
  ballAfter(c, skip);
  announce(`${c.caught ? 'Caught by the keeper' : resultLabel(r)}. xG ${(r.p || r.base || 0).toFixed(2)}.`, true);
  const fx = r.goal ? GOAL_FX[goalTier(r)] : null;
  if (r.tier === 'post') { if (wrap && !skip) { wrap.style.setProperty('--shake', '4px'); wrap.classList.add('camshake'); } SFX.post(); }
  if (fx && fx.shake && wrap && !skip) { wrap.style.setProperty('--shake', fx.shake + 'px'); wrap.classList.add('camshake'); }
  if (wrap) {
    wrap.insertAdjacentHTML('beforeend', `<div class="shotlabel${r.goal ? ' goal' : ''}">${esc(c.caught ? 'CAUGHT!' : r.why === 'saved' && r.fh > .62 ? 'TIPPED OVER!' : resultLabel(r))}</div><div id="chconf"></div>`);
    if (inp.grade && !skip) { const bx = c.end.x / 3.2, by = c.end.y / 2.2; wrap.insertAdjacentHTML('beforeend', `<div class="balltag" style="left:${TL.clamp(bx, 8, 92)}%;top:${TL.clamp(by, 12, 90)}%">${gradeTag(inp.grade)}</div>`); }
  }
  if (r.goal) {
    rippleNet(c.end.x, c.end.y, r.power, skip);
    SFX.goal();
    if (!skip && fx.pulse && frameEl) frameEl.classList.add('pulse');
    if (!skip && fx.wipe && wrap) wrap.insertAdjacentHTML('beforeend', '<div class="wipe"></div>');
    if (!skip) { const cf = document.getElementById('chconf'); if (cf) cf.innerHTML = `<div class="confetti">${Array.from({ length: fx.confetti }, (_, i) => `<i style="left:${(i * 29) % 100}%;background:${['var(--secondary)', 'var(--good)', 'var(--ink)', 'var(--on-primary)'][i % 4]};animation-delay:${(i % 6) * .06}s"></i>`).join('')}</div>`; }
    if (navigator.vibrate && !skip) try { navigator.vibrate([40, 30, 90]); } catch (e) {}
    if (r.tier === 'worldie') SFX.rare('Legendary'); else if (goalTier(r) === 'top' || goalTier(r) === 'corner') SFX.rare('Epic');
  } else SFX.miss();
  if (inp.grade === 'perfect') SFX.rare('Epic');
  if (!c.flash) {
    S.tips = S.tips || {}; S.tips.chance = true;
    const m = S.match;
    if (inp.grade === 'perfect') award('green_band');
    if (r.goal) {
      award('first_goal');
      if (r.label === 'TOP BINS!') award('top_corner'); if (r.label === 'WHAT A CURLER!') award('curler'); if (r.label === 'SCREAMER!') award('screamer');
      if (r.label === 'ROCKET!') award('rocket'); if (r.label === 'DINKED IT!') award('dink');
      if (Math.abs(c.res.fx || 0) > .92) award('farpost'); if (c.dist === 'edge') award('longrange');
      if (inp.grade === 'perfect' && m) { m.perfectGoals = (m.perfectGoals || 0) + 1; if (m.perfectGoals >= 3) award('perfect_hat'); }
    }
    if (r.why === 'post' || r.why === 'bar') { S.woodwork = (S.woodwork || 0) + 1; if (S.woodwork >= 3) award('post_rattler'); }
  }
  if (!inp.tap && (S.shotTut || 0) < SHOT_TIPS.length) S.shotTut = (S.shotTut || 0) + 1;
  Store.save();
  // shot card: full for the first three chances of a session, then compact (§8.8)
  U.shotsSeen = (U.shotsSeen || 0) + 1;
  const compact = (S.settings && S.settings.quickChances) || U.shotsSeen > 3;
  if (cin) cin.innerHTML = `${r.text ? `<div class="why">${esc(r.text)}</div>` : ''}<div id="cardslot">${shotCard(c, r, compact)}</div><div class="kbd">Tap anywhere to carry on.</div><button class="btn primary big" data-act="cdone" id="cdone">${c.flash ? 'Continue' : r.goal ? 'Back to the match' : 'Play on'}</button>`;
  const d = document.getElementById('cdone'); if (d) d.focus();
}

function continueMatch() {
  const m = S.match; if (!m) return;
  if (m.done) return endMatch();
  if (m.mode === 'moments') { render(); clearTimeout(U.momT); U.momT = setTimeout(advanceMoments, reduced() ? 50 : 450); } else { startTimer(); render(); }
}
function advanceMoments() {   // FC-style sim: a fast match clock, one phase (3 minutes) per beat, the ticker streaming
  const m = S.match; if (!m || m.pending || m.mode !== 'moments') return;
  if (U.userPaused) return;
  const before = m.score.slice(), n0 = (m.plays || []).length;
  TL.stepMatch(m);
  const us = m.userHome ? 0 : 1, last = (m.plays || [])[0];
  if (m.score[us] > before[us]) SFX.goal(); else if (m.score[1 - us] > before[1 - us]) SFX.oppGoal();
  if (m.done) return endMatch();
  if (m.pending) { if (m.pending.type === 'half') SFX.whistle(); if (m.pending.type === 'defend' || m.pending.type === 'chance') SFX.chance(); render(); return; }
  render();
  const big = last && (m.plays.length > n0) && ['goal', 'save', 'miss'].includes(last.kind);
  clearTimeout(U.momT); U.momT = setTimeout(advanceMoments, reduced() ? 120 : big ? 1300 : 480);   // linger on the chances
}
function simToEnd() {
  const m = S.match; if (!m) return; stopTimer(); stopCountdown(); U.stopRes = null;
  if (m.mode !== 'quick') m.xpMul = Math.min(m.xpMul == null ? 1 : m.xpMul, .5);
  let g = 0;
  while (!m.done && g++ < 80) {
    if (m.pending) { const pt = m.pending.type; if (pt === 'chance') TL.resolveChance(m, 'auto'); else if (pt === 'defend') TL.resolveDanger(m, 'stay', true); else if (pt === 'half') m.pending = null; else TL.resolveStop(m, TL.stopDefault(m.pending, m), true); continue; }
    TL.stepMatch(m);
  }
  U.chance = null; ov.innerHTML = '';
  endMatch();
}
function defendSheet() {
  const m = S.match, c = m && m.pending, r = U.defRes;
  const opp = TL.clubById(m.userHome ? m.awayId : m.homeId);
  if (r) return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="dfh"><div class="sheet stack defend"><div class="display big" id="dfh" style="color:${r.saved ? 'var(--lime)' : 'var(--signal)'}">${r.saved ? 'SAVED!' : 'GOAL'}</div><div class="why" style="background:rgba(255,255,255,.08)">${esc(r.text)}</div><button class="btn primary big" data-act="defdone" id="defdone">${r.saved ? 'Phew. Play on' : 'Play on'}</button></div></div>`;
  const sh = c && TL.playerById(c.shooter);
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="dfh"><div class="sheet stack defend"><div style="display:flex;justify-content:space-between;align-items:center"><div class="display big" id="dfh">Their chance!</div><span class="label" style="color:rgba(255,255,255,.7)">${c ? c.minute : ''}'</span></div>
    <div style="display:flex;gap:12px;align-items:center">${crest(opp, 44)}<div style="font:700 15px/1.35 Archivo,sans-serif">${esc(sh ? fullName(sh) : 'Their striker')} is through on goal. Where does your keeper go?</div></div>
    <div class="divebtns"><button data-act="dive" data-arg="L">⬅<br>Dive left</button><button data-act="dive" data-arg="C">↑<br>Stay big</button><button data-act="dive" data-arg="R">Dive right →<br></button></div>
    <div class="kbd" style="color:rgba(255,255,255,.7)">Guess right and your keeper has a great chance. Better keepers save more.</div></div></div>`;
}

// ---------- MATCHDAY SPEC: director, stops, live controls ----------
const DIR = { CAP: 180, FLOOR: 60, MIN: .40, BASE: .60, MAX: .90, FIXED: 4, HT_MIN: 8, STOP_MIN: 5 };
const STOP_TIMER = { chance: 13, defend: 8, shout: 10, late: 10, injury: 8, discipline: 8, read: 7, setpiece: 10, flavour: 5, half: 20 };   // seconds to decide
function clockRun(on) { const d = U.dir; if (!d) return; const now = performance.now(); if (d.running) d.acc += (now - d.last) / 1000; d.running = on; d.last = now; }
function clockNow() { const d = U.dir; if (!d) return 0; return d.acc + (d.running ? (performance.now() - d.last) / 1000 : 0); }
function dirStart(m) { const derby = !!m.derby; U.dir = { acc: 0, running: false, last: performance.now(), target: derby ? 135 + Math.random() * 30 : 105 + Math.random() * 30 }; clockRun(true); }
function minutesLeft(m) { return Math.max(0, (TL.PHASES - m.phase) * 3); }
function dirRate(m) {
  const el = clockNow(), ml = Math.max(1, minutesLeft(m)), stopsLeft = Math.max(0, m.stopsAllowed - m.stops) * 7, htLeft = m.halfDone ? 0 : 10;
  let r = (U.dir.target - el - stopsLeft - htLeft - 2) / ml;
  r = Math.max(DIR.MIN, Math.min(DIR.MAX, r));
  if (el + ml * r + stopsLeft * .5 + htLeft < DIR.FLOOR) r = DIR.MAX;
  return r;
}
function dirSpare(m) { return DIR.CAP - clockNow() - minutesLeft(m) * DIR.MIN - (m.halfDone ? 0 : DIR.HT_MIN) - 2; }
function dirStopBudget(m, type) { if (S.settings && S.settings.untimed) return STOP_TIMER[type] || 5; const t = STOP_TIMER[type] || 5, spare = dirSpare(m); if (spare >= t + 2) return t; if (spare >= DIR.STOP_MIN + 1) return Math.max(DIR.STOP_MIN, Math.floor(spare - 1)); return 0; }
// countdown ring shared by every stop card
function ringHTML(id, secs) { return `<div class="cdring" id="${id}" style="--p:1" aria-label="${secs} seconds"><span>${secs}</span></div>`; }
function startCountdown(secs, onEnd) {
  clockRun(false);   // the match clock pauses while the player decides
  stopCountdown(); if (!secs) return;
  if (S && S.settings && S.settings.untimed) { document.querySelectorAll('.cdring span').forEach(sp => { sp.textContent = '–'; }); return; }   // timers off: take as long as you need
  const t0 = performance.now(), el = () => document.querySelector('.cdring');
  U.cd = { id: null, end: onEnd };
  const f = now => { if (!U.cd) return; const left = Math.max(0, secs - (now - t0) / 1000), r = el(); if (r) { r.style.setProperty('--p', (left / secs).toFixed(3)); const sp = r.querySelector('span'); if (sp) sp.textContent = Math.ceil(left); r.classList.toggle('low', left < 2.2); } if (left <= 0) { const cb = U.cd.end; U.cd = null; cb(); return; } U.cd.id = requestAnimationFrame(f); };
  U.cd.id = requestAnimationFrame(f);
}
function stopCountdown() { if (U.cd && U.cd.id) cancelAnimationFrame(U.cd.id); U.cd = null; }
const lateOpts = m => { const us = m.userHome ? 0 : 1, d = m.score[us] - m.score[1 - us]; return d > 0 ? [['shut', 'Shut up shop', 'Defence +3, attack −3'], ['waste', 'Time-waste', 'Run the clock down'], ['go', 'Go for another', 'Attack +3, defence −3']] : d < 0 ? [['go', 'Go for it', 'Attack +3, defence −3'], ...(m.phase >= 28 ? [['keeper', 'Keeper up front', 'All in. Attack +6, defence −6']] : []), ['shut', 'Keep it tight', 'Don\'t lose by more']] : [['go', 'Go for the winner', 'Attack +3, defence −3'], ['shut', 'Settle for a point', 'Defence +3, attack −3']]; };
function stopSpec(st, m) {
  const p = st.pid && TL.playerById(st.pid), sh = st.shooter && TL.playerById(st.shooter), us = m.userHome ? 0 : 1, sc = `${m.score[0]}–${m.score[1]}`;
  switch (st.type) {
    case 'defend': return { title: 'DANGER!', sub: `${sh ? fullName(sh) : 'Their striker'} is through on goal.`, opts: [['close', 'Close him down', 'Big cut to his chance. Might give a foul.'], ['stay', 'Stay on your feet', 'Small cut. No risk.'], ['foul', 'Take one for the team', 'Stops it. Yellow card, small red risk.']], danger: true };
    case 'shout': return { title: st.why === 'conceded' ? 'We\'ve conceded' : 'Losing our grip', sub: 'Get a message to the players. Lasts 10 minutes.', opts: Object.entries(TL.SHOUTS).map(([k, s]) => [k, s.label, fxTxt(s)]) };
    case 'late': return { title: 'Late-game call', sub: `${st.minute}' · ${sc}. How do we finish?`, opts: lateOpts(m) };
    case 'read': return { title: 'Tactical read', sub: ({ fullback: `Their ${st.flank}-back keeps bombing forward.`, tired: `Their ${st.flank} side is tiring.`, press: `They're pressing high down the ${st.flank}.` })[st.what] + ' Exploit it?', opts: [['yes', 'Exploit it', 'Attack +2.5, defence −1.5'], ['ignore', 'Ignore it', 'Stick with the plan']] };
    case 'injury': return { title: `${p ? fullName(p) : 'A player'} is down`, sub: 'He\'s holding his knee.', opts: [['sub', 'Sub now', 'Best like-for-like replacement'], ['play', 'Play on', 'He plays at 80%'], ['physio', 'Physio check', 'Ten men for a spell, then decide']] };
    case 'discipline': return { title: `${p ? fullName(p) : 'He'} is on a yellow`, sub: 'And he just flew into another tackle.', opts: [['calm', 'Calm him down', `Man-management ${S.coach.stats.manage}: better odds`], ['leave', 'Leave him on', 'Real red-card risk'], ['sub', 'Sub him off', 'Safe, costs a sub']] };
    case 'setpiece': return { title: 'Corner!', sub: 'Pick the routine.', opts: [['near', 'Near post', 'Flick-on, chaos'], ['far', 'Back post', 'Big men attack it'], ['short', 'Short', 'Keep it, build again']] };
    case 'flavour': return st.kind === 'dog' ? { title: 'Dog on the pitch!', sub: 'A stray has the ball and won\'t give it back.', opts: [['ok', 'Wait it out', 'Momentum resets']] } : st.kind === 'flood' ? { title: 'Floodlight flicker', sub: 'Half the lights just went out.', opts: [['play', 'Play on', 'Keep the rhythm'], ['stop', 'Ask for a stop', 'Both sides get a breather']] } : { title: 'VAR check', sub: 'Checking the last goal...', opts: [['ok', 'Wait for it', 'Suspense']] };
  }
  return null;
}
function fxTxt(s) { const pr = []; if (s.A) pr.push('attack ' + (s.A > 0 ? '+' : '') + s.A); if (s.M) pr.push('control ' + (s.M > 0 ? '+' : '') + s.M); if (s.D) pr.push('defence ' + (s.D > 0 ? '+' : '') + s.D); return pr.join(', '); }
function stopSheet() {
  const m = S.match, st = m && m.pending; if (!st) return '';
  const sp = stopSpec(st, m); if (!sp) return '';
  const def = TL.stopDefault(st, m), secs = U.stopSecs || STOP_TIMER[st.type];
  S.seenStops = S.seenStops || {};
  const first = !S.seenStops[st.type];
  if (U.stopRes) return `<div class="overlay" role="dialog" aria-modal="true"><div class="sheet stack stopcard${sp.danger ? ' danger' : ''}"><div class="stophead"><div style="flex:1"><div class="label">${st.minute}'</div><h3 class="display">${esc(sp.title)}</h3></div></div><div class="why2">${esc(U.stopRes)}</div></div></div>`;
  return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="sth"><div class="sheet stack stopcard${sp.danger ? ' danger' : ''}"><div class="stophead"><div style="flex:1"><div class="label">${st.minute}' · ${m.score[0]}–${m.score[1]}</div><h3 class="display" id="sth">${esc(sp.title)}</h3></div>${ringHTML('cd', secs)}</div>
    <div class="stopsub">${esc(sp.sub)}</div>
    <div class="stopopts">${sp.opts.map(([k, l, d]) => `<button class="stopopt${k === def ? ' def' : ''}" data-act="stopc" data-arg="${k}"><b>${esc(l)}</b><span>${esc(d)}</span>${k === def ? '<i>Default</i>' : ''}</button>`).join('')}</div></div></div>`;
}
function showStop() {
  const m = S.match, st = m && m.pending; if (!st || ['chance', 'half'].includes(st.type)) return;
  const secs = dirStopBudget(m, st.type);
  if (!secs && st.type !== 'defend') { autoStop('Short on time'); return; }
  U.stopSecs = secs || DIR.STOP_MIN; U.stopRes = null;
  ov.innerHTML = stopSheet(); SFX.chance();
  startCountdown(U.stopSecs, () => answerStop(TL.stopDefault(st, m), true));
}
function autoStop(why) { const m = S.match, st = m.pending; const def = TL.stopDefault(st, m); const sp = stopSpec(st, m); const r = st.type === 'defend' ? TL.resolveDanger(m, def, true) : TL.resolveStop(m, def, true); const lab = sp && sp.opts.find(o => o[0] === def); toast(`Auto: ${lab ? lab[1] : def}${why ? ' · ' + why : ''}`); continueMatch(); }
function answerStop(choice, auto) {
  const m = S.match, st = m && m.pending; if (!st) return; stopCountdown();
  S.seenStops = S.seenStops || {}; S.seenStops[st.type] = true;
  const before = m.score.slice();
  const r = st.type === 'defend' ? TL.resolveDanger(m, choice, auto) : TL.resolveStop(m, choice, auto);
  U.stopRes = (auto ? 'Time\'s up. ' : '') + (r.text || r.label || '');
  m.pending = st; ov.innerHTML = stopSheet(); m.pending = null;
  const us = m.userHome ? 0 : 1;
  if (m.score[us] > before[us]) SFX.goal(); else if (m.score[1 - us] > before[1 - us]) SFX.oppGoal(); else if (st.type === 'defend' && r.saved) { SFX.ach(); award('bigsave'); } else SFX.tap();
  setTimeout(() => { U.stopRes = null; ov.innerHTML = ''; continueMatch(); }, reduced() ? 600 : 1300);
  Store.save();
}
// live interventions: shout chips + queued subs
function liveControls(m) {
  const cool = Math.max(0, (m.shoutCool || 0) - m.phase), c = uc();
  const onP = m.lineup.map(id => c.players.find(x => x.id === id)).filter(Boolean), bench = c.players.filter(p => !m.lineup.includes(p.id) && !p.inj && !(m.subbed || []).includes(p.id) && !(m.queue || []).some(q => q.in === p.id));
  const shoutRow = U.liveShout ? `<div class="chips">${Object.entries(TL.SHOUTS).map(([k, s]) => `<button class="chip" data-act="lshout" data-arg="${k}">${s.label}</button>`).join('')}<button class="chip" data-act="lshoutx">✕</button></div>` : '';
  const subRow = U.liveSub ? (U.liveSub.out == null ? `<div class="hint" style="margin:0">Who comes off? Change happens at the next dead ball.</div><div class="chips">${onP.map(p => `<button class="chip" data-act="lsubout" data-arg="${p.id}">${esc(p.n.split(' ').slice(-1)[0])} · ${p.fit}%</button>`).join('')}<button class="chip" data-act="lsubx">✕</button></div>` : `<div class="hint" style="margin:0">Bring on:</div><div class="chips">${bench.map(p => `<button class="chip" data-act="lsubin" data-arg="${p.id}">${esc(p.n.split(' ').slice(-1)[0])} · ${p.pos} ${ovr(p)}</button>`).join('')}<button class="chip" data-act="lsubx">✕</button></div>`) : '';
  const subsLeft = m.subs - (m.queue || []).length;
  return `<div class="livectl"><button class="btn" data-act="pause" aria-label="${U.timer ? 'Pause' : 'Play'}">${icon(U.timer ? 'pause' : 'play', 18)}</button><button class="btn" data-act="lshoutopen" ${cool || m.done ? 'disabled' : ''}>${cool ? 'Shout in ' + cool * 3 + '\'' : 'Shout'}</button><button class="btn" data-act="lsubopen" ${subsLeft <= 0 || m.done ? 'disabled' : ''}>Sub · ${subsLeft}</button><button class="btn primary" data-act="skip" aria-label="Fast-forward to the next stop" ${m.done || m.pending ? 'disabled' : ''}>▸▸</button></div>${shoutRow}${subRow}${(m.queue || []).length ? `<div class="hint" style="margin:0">Subs queued: ${m.queue.map(q => esc((TL.playerById(q.in) || {}).n || '')).join(', ')} warming up...</div>` : ''}`;
}
function lastEffect(m) { const d = (m.decisions || []).slice().reverse().find(x => x.imp); if (!d) return ''; return `<div class="effline">${esc(d.label)} (${d.min}'): ${esc(fxTxt({ A: Math.round(d.imp.A * 10) / 10, M: Math.round(d.imp.M * 10) / 10, D: Math.round(d.imp.D * 10) / 10 }))}</div>`; }
function turningPoint(m) {
  const ds = (m.decisions || []).filter(d => d.type !== 'talk' || d.imp); if (!ds.length) return null;
  const goalPhases = (m.plays || []).filter(p => p.kind === 'goal').map(p => Math.round(p.min / 3));
  const score = d => (d.imp ? Math.abs(d.imp.A) + Math.abs(d.imp.M) + Math.abs(d.imp.D) : 0) + Math.abs(d.swing || 0) * 4 + (goalPhases.some(g => g >= d.phase && g <= d.phase + 3) ? 3 : 0);
  const best = ds.slice().sort((a, b) => score(b) - score(a))[0];
  const led = goalPhases.some(g => g >= best.phase && g <= best.phase + 3);
  return { ...best, led };
}

// ---------- match control ----------
function tick() {
  const m = S.match; if (!m) return stopTimer();
  const before = m.score.slice();
  TL.stepMatch(m);
  if (m.score[0] !== before[0] || m.score[1] !== before[1]) { const us = m.userHome ? 0 : 1; if (m.score[us] > before[us]) { SFX.goal(); if (navigator.vibrate) try { navigator.vibrate(50); } catch (e) {} } else SFX.oppGoal(); U.shake = true; }
  if (m.pending && m.pending.type === 'half') SFX.whistle();
  if (m.done) { stopTimer(); return endMatch(); }
  if (m.pending) { stopTimer(); Store.save(); }
  render();
  if (U.shake) { U.shake = false; const sb = document.querySelector('.scoreboard'); if (sb) sb.classList.add('shake'); if (!m.pending && !m.done) { const floorRisk = U.dir && clockNow() + minutesLeft(m) * DIR.MAX < DIR.FLOOR + 10; U.holdGoal = true; setTimeout(() => { U.holdGoal = false; if (S.match && !S.match.pending && !S.match.done && !U.timer && !U.userPaused) startTimer(); }, floorRisk ? 3000 : 1500); } }
}
function startTimer() { stopTimer(); const m = S.match; if (!m || m.pending || m.done) return; if (U.dir && !U.dir.running) clockRun(true); const ms = U.dir ? dirRate(m) * 3 * 1000 : 900; U.timer = setTimeout(() => { U.timer = null; tick(); if (S.match && !S.match.pending && !S.match.done && !U.timer && !U.userPaused && !U.holdGoal) startTimer(); }, ms); }
function stopTimer() { if (U.timer) clearTimeout(U.timer); U.timer = null; }
function endMatch() {
  const m = S.match, home = TL.clubById(m.homeId), away = TL.clubById(m.awayId), c = uc(), us = m.userHome ? 0 : 1;
  const won = m.score[us] > m.score[1 - us], lost = m.score[us] < m.score[1 - us];
  const ids = [...new Set(m.lineup.concat(m.subbed || []).filter(Boolean))];
  const ratings = ids.map(id => { const p = c.players.find(x => x.id === id); if (!p) return null; const g = m.events.filter(e => e.t === 'GOAL' && e.pid === id).length; let r = 6.3 + g * .9 + (won ? .4 : lost ? -.4 : 0) + (TL.rnd() - .45) * .9 + (ovr(p) - 55) * .02; if (p.pos === 'GK' || p.pos === 'DEF') r += m.score[1 - us] === 0 ? .6 : -m.score[1 - us] * .15; return { id: p.id, n: fullName(p), pos: p.pos, r: Math.max(4.5, Math.min(9.8, r)) }; }).filter(Boolean).sort((a, b) => b.r - a.r);
  { const conceded = m.score[1 - us]; ratings.forEach((x, k) => { const p = c.players.find(y => y.id === x.id); if (!p) return; const g = m.events.filter(e => e.t === 'GOAL' && e.pid === x.id).length; const ss = p.ss = p.ss || { s: S.season, apps: 0, goals: 0, rSum: 0, cs: 0, motm: 0, last: [] }; if (ss.s !== S.season) Object.assign(ss, { s: S.season, apps: 0, goals: 0, rSum: 0, cs: 0, motm: 0, last: [] }); ss.apps++; ss.goals += g; ss.rSum += x.r; if (conceded === 0 && (p.pos === 'GK' || p.pos === 'DEF')) ss.cs++; if (k === 0) ss.motm++; ss.last = ss.last.concat(Math.round(x.r * 10) / 10).slice(-10); }); }
  clockRun(false); const realSecs = U.dir ? Math.round(clockNow()) : null; U.dir = null; stopCountdown();
  U.result = { tp: turningPoint(m), realSecs, xpMul: m.xpMul, plays: (m.plays || []).filter(p => ['goal', 'save', 'big', 'miss'].includes(p.kind)).slice(0, 8).reverse(), quick: m.mode === 'quick', score: m.score.slice(), events: m.events.slice(), userHome: m.userHome, homeId: home.id, awayId: away.id, homeName: home.name, awayName: away.name, homeShort: home.short, awayShort: away.short, ratings };
  const prevPos = TL.position(), txp0 = S.coach.txp || 0;
  U.result.oppStars = TL.stars(TL.clubById(m.userHome ? m.awayId : m.homeId)); U.result.myStars = TL.stars(uc(), m.lineup);
  SFX.whistle(); setTimeout(() => { if (won) SFX.win(); else if (lost) SFX.lose(); }, 700);
  TL.completeWeek();
  U.result.xp = (S.coach.txp || 0) - txp0;
  if (S.board.lastFail) { setTimeout(() => toast('Board target missed · confidence −25%', 'bad'), 400); S.board.lastFail = null; }
  U.result.lr = S.lastResult;
  if (S.lastResult) { const lr = S.lastResult; if (lr.res === 'W') award('first_win'); if (lr.ga === 0) award('clean_sheet'); const f = S.league.table[S.clubId].form; if (f.slice(-3).join('') === 'WWW') award('streak3'); if (prevPos >= 13 && lr.pos < 13) award('escape'); if (lr.pos <= 6 && S.week > 12) award('top6');
    if (S.coach.rep >= 10) award('level3');
    const us = m.userHome ? 0 : 1, gc = {}; m.events.filter(e2 => e2.t === 'GOAL' && e2.side === us && e2.pid).forEach(e2 => gc[e2.pid] = (gc[e2.pid] || 0) + 1);
    if (Object.values(gc).some(v => v >= 3)) award('hattrick');
    if (m.trailed && lr.res === 'W') award('comeback');
    if (lr.gf >= 5) award('five');
    if (f.length >= 5 && !f.slice(-5).includes('L')) award('unbeaten5');
    if (S.league.table[S.clubId].w >= 10) award('tenwins');
    if (lr.res === 'W' && U.result && U.result.oppStars - U.result.myStars >= 1) award('giant'); }
  U.result.xp = (S.coach.txp || 0) - txp0;
  Store.save(true);
  render(); window.scrollTo(0, 0);
}

// ---------- actions ----------
function readDraftInputs() { const d = U.draft; if (!d) return; const n = document.getElementById('mname'), b = document.getElementById('mborn'); if (n) d.name = n.value; if (b) d.born = b.value; }
function act(a, arg) {
  const m = S && S.match;
  switch (a) {
    case 'go': readDraftInputs(); U.step = arg; render(); window.scrollTo(0, 0); return;
    case 'currency': draft().currency = arg; render(); return;
    case 'nation': if (draft().nation !== arg) { U.draft.nation = arg; U.draft.hometown = null; } render(); return;
    case 'hometown': draft().hometown = arg; render(); return;
    case 'setcurrency': TL.setCurrency(arg); render(); return;
    case 'age': readDraftInputs(); U.draft.age = TL.clamp(U.draft.age + +arg, 28, 60); render(); return;
    case 'look': { readDraftInputs(); const [k, v] = arg.split(':'); U.draft.look[k] = (k === 'skin' || k === 'hairC') ? +v : v; render(); return; }
    case 'begin': { readDraftInputs(); const d = U.draft; const home = TL.starters(d.nation).find(o => o.wid === d.hometown) || TL.starters(d.nation)[0]; S = TL.begin({ nation: d.nation, currency: d.currency, hometown: home.wid, name: (d.name || '').trim() || 'The Gaffer', born: (d.born || '').trim() || home.town, age: d.age, look: d.look }); S.onb = 'flashback'; U.flash = 0; Store.save(true); render(); window.scrollTo(0, 0); return; }
    case 'flashshot': openChance(true); return;
    case 'flashdone': S.onb = 'scout'; render(); window.scrollTo(0, 0); return;
    case 'scoutpick': U.scoutPick = arg; render(); return;
    case 'scoutok': TL.pickScout(U.scoutPick || 'local'); TL.chooseClub(0); S.onb = null; S.tut = 0; S.tips = {}; U.tab = 'hub'; toast('Welcome to ' + uc().name, 'good'); render(); window.scrollTo(0, 0); return;
    case 'welcomed': S.welcomed = true; render(); return;
    case 'tab': SFX.tap(); U.tab = arg; routeTab(); U.player = null; U.sel = null; U.sale = null; if (arg === 'scout' && newFinds().length && !(typeof S.tut === 'number' && S.tut < TUT.length)) { const f = newFinds(); f.forEach(p => { if (TL.rarity(p) === 'Legendary' && !p.tag) p.tag = 'The next ' + S.stars[Math.floor(Math.random() * S.stars.length)].nick; }); U.modal = { type: 'reveal', ids: f.map(p => p.id), flipped: [] }; } render(); window.scrollTo(0, 0); return;
    case 'kickoff': { U.gkMatch = S.growthN || 0; U.gkWeek = S.growthN || 0; if (!S.match && !U.pmOk) { U.prematch = true; render(); window.scrollTo(0, 0); return; } U.pmOk = false; U.prematch = false; U.ball = null; U.ballEvt = null; U.ballEvtN = null; U.userPaused = false; U.lastPlayN = 0; U.mkPrev = null; SFX.whistle(); S.welcomed = true; if (typeof S.tut === 'number' && S.tut < TUT.length) S.tut = TUT.length; const md = S.matchMode || 'watch'; if (!S.match && md === 'quick' && !U.derbyOk) { const fx = TL.weekFixture(); if (fx && S.league.rival === (fx[0] === S.clubId ? fx[1] : fx[0])) { U.modal = { type: 'derbyq' }; ov.innerHTML = modalSheet(); return; } } U.derbyOk = false;
      if (!S.match) { TL.fillLineup(); TL.startMatch(); S.match.mode = md; S.match.xpMul = { watch: 1, moments: .75, quick: .35 }[md]; if (md !== 'quick') dirStart(S.match); } U.result = null; window.scrollTo(0, 0); if (S.match.mode === 'quick') return simToEnd(); if (S.match.mode === 'moments') { render(); setTimeout(advanceMoments, 400); return; } startTimer(); render(); return; }
    case 'mmode': S.matchMode = arg; SFX.tap(); render(); return;
    case 'defmode': S.defMoments = !S.defMoments; render(); return;
    case 'simend': simToEnd(); return;
    case 'dive': { const r = TL.resolveDefend(S.match, arg); U.defRes = r; if (r.saved) { award('bigsave'); SFX.ach(); if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {} } else SFX.oppGoal(); ov.innerHTML = defendSheet(); Store.save(); return; }
    case 'defdone': U.defRes = null; ov.innerHTML = ''; continueMatch(); return;
    case 'advance': { const r = TL.advanceWeek(); U.result = null; weekToasts(r ? [r] : []); render(); return; }
    case 'simnext': { const log = TL.simToNext(); U.result = null; weekToasts(log); render(); window.scrollTo(0, 0); return; }
    case 'pause': if (U.timer || !U.userPaused) { stopTimer(); clearTimeout(U.momT); U.userPaused = true; clockRun(false); } else { U.userPaused = false; clockRun(true); if (m && m.mode === 'moments') { render(); clearTimeout(U.momT); U.momT = setTimeout(advanceMoments, 300); return; } startTimer(); } render(); return;
    case 'speed': U.speed = +arg; if (U.timer) startTimer(); render(); return;
    case 'pshout': if (m && TL.shout(m, arg)) toast(TL.SHOUTS[arg].label + '!'); ov.innerHTML = halfSheet(m); return;
    case 'htout': U.subOut = +arg; ov.innerHTML = halfSheet(m); return;
    case 'htin': if (m && U.subOut != null) { TL.sub(m, U.subOut, +arg, 45); toast('Substitution made'); } U.subOut = null; U.htSubs = false; ov.innerHTML = halfSheet(m); return;
    case 'htcancel': U.subOut = null; U.htSubs = false; ov.innerHTML = halfSheet(m); return;
    case 'htsubs': U.htSubs = true; ov.innerHTML = halfSheet(m); return;
    case 'resume': stopCountdown(); S.tips = S.tips || {}; S.tips.half = true; if (m) { m.pending = null; U.subOut = null; U.htSubs = false; ov.innerHTML = ''; continueMatch(); } return;
    case 'shottutskip': S.shotTut = SHOT_TIPS.length; Store.save(); { const t = document.querySelector('.tuthint'); if (t) t.remove(); } return;
    case 'cardexpand': { const c = U.chance, slot = document.getElementById('cardslot'); if (c && c.res && slot) slot.innerHTML = shotCard(c, c.res, false); return; }
    case 'untimed': S.settings = S.settings || {}; S.settings.untimed = !S.settings.untimed; render(); return;
    case 'autoshot': { const c = U.chance; if (!c || c.fired) return; const gx = (Math.random() < .5 ? -1 : 1) * (.55 + Math.random() * .3); fireShot({ gx, gh: .3 + Math.random() * .4, power: .78, raw: .78, curve: 0, type: 'normal', grade: shotGrade(.78) }); return; }
    case 'quickchances': S.settings = S.settings || {}; S.settings.quickChances = !S.settings.quickChances; render(); return;
    case 'pmopen': U.prematch = true; render(); window.scrollTo(0, 0); return;
    case 'pmback': U.prematch = false; render(); return;
    case 'pmkick': U.pmOk = true; act('kickoff'); return;
    case 'pmcounter': { const sel = S.pmCounters || (S.pmCounters = []), i = sel.indexOf(arg); if (i >= 0) sel.splice(i, 1); else if (sel.length < TL.maxCounters()) sel.push(arg); render(); return; }
    case 'alloc': { const [k, d] = arg.split(':'); TL.setScoutAlloc(k, +d); render(); return; }
    case 'chskip': if (U.chance) { U.chance.stage = U.chance.flash ? 'swipe' : 'decide'; drawChance(); } return;
    case 'chshoot': U.chance.stage = 'swipe'; drawChance(); return;
    case 'chback': U.chance.stage = 'decide'; drawChance(); return;
    case 'chzone': if (U.chance.stage !== 'read') return; U.chance.zone = arg; U.chance.stage = 'ring'; drawChance(); return;
    case 'chstrike': if (U.chance && U.chance.stage === 'ring') chanceResolve('shoot'); return;
    case 'chpass': chanceResolve('pass'); return;
    case 'chauto': chanceResolve('auto'); return;
    case 'cdone': { if (U.chance) U.chance.closing = true; const fl = U.chance && U.chance.flash, res = U.chance && U.chance.res && (U.chance.res.goal ? 'goal' : 'miss'); U.chance = null; ov.innerHTML = ''; if (fl) { U.flash = 1; U.flashRes = res; render(); return; } continueMatch(); return; }
    case 'continue': S.tips = S.tips || {}; S.tips.result = true; U.result = null; U.tab = 'hub'; if ((S.lastEvents || []).length || S.titleWon) { weekToasts([{ events: S.lastEvents }]); S.lastEvents = []; } render(); window.scrollTo(0, 0); return;
    case 'lvl': TL.levelUp(arg); if (S.coach.level >= 3) setTimeout(() => award('level3'), 300); U.modal = S.coach.pendingLevel > 0 ? { type: 'level' } : null; toast(TL.STAT_LABELS[arg] + ' improved', 'good'); render(); return;
    case 'slot': { const i = +arg; if (U.sel && U.sel.slot != null) { if (U.sel.slot !== i) { const t = S.lineup[i]; S.lineup[i] = S.lineup[U.sel.slot]; S.lineup[U.sel.slot] = t; S._tutSwapped = true; } U.sel = null; } else if (U.sel && U.sel.bench) { S.lineup[i] = U.sel.bench; U.sel = null; S._tutSwapped = true; } else U.sel = { slot: i }; render(); return; }
    case 'benchp': { const id = +arg; if (U.sel && U.sel.slot != null) { S.lineup[U.sel.slot] = id; U.sel = null; S._tutSwapped = true; } else if (U.sel && U.sel.bench === id) U.sel = null; else U.sel = { bench: id }; render(); return; }
    case 'formation': { const b0 = winPct(S.lineup); const c = uc(), cur = S.lineup.map(id => c.players.find(p => p.id === id)).filter(Boolean), slots = TL.FORMATIONS[arg], used = new Set(); S.formation = arg; S.lineup = slots.map(pos => { const p = cur.find(x => !used.has(x.id) && x.pos === pos) || cur.find(x => !used.has(x.id) && x.pos !== 'GK' && pos !== 'GK'); if (p) { used.add(p.id); return p.id; } return null; }); TL.fillLineup(); U.sel = null; const a0 = winPct(S.lineup); oddsToast(b0, a0, arg); render(); return; }
    case 'autopick': { const b0 = winPct(S.lineup); S.lineup = TL.autoLineup(uc(), S.formation); U.sel = null; const a0 = winPct(S.lineup); if (b0 != null && a0 != null && Math.abs(a0 - b0) >= .005) oddsToast(b0, a0, 'Best eleven picked'); else toast('Best eleven picked'); render(); return; }
    case 'tac': { const [k, v] = arg.split(':'); const lu = m ? m.lineup : S.lineup, before = winPct(lu); S.tactics[k] = +v; const after = winPct(lu); oddsToast(before, after); if (m && m.pending && m.pending.type === 'half') { ov.innerHTML = halfSheet(m); return; } render(); return; }
    case 'train': S.training = arg; render(); return;
    case 'ownp': U.player = +arg; U.sel = null; render(); window.scrollTo(0, 0); return;
    case 'openp': if (S.reportReady === +arg) S.reportReady = null; U.fullProf = false; U.sale = null; U.player = +arg; U.bid = null; U.terms = null; if (!['market', 'scout'].includes(U.tab)) U.tab = 'market'; render(); if (!isDesk()) window.scrollTo(0, 0); return;
    case 'closep': U.player = null; render(); return;
    case 'sale': U.tab = 'market'; U.player = null; U.sale = arg; U.counter = null; render(); window.scrollTo(0, 0); return;
    case 'saleclose': U.sale = null; U.counter = null; render(); return;
    case 'clubtab': U.tab = 'office'; U.ctab = arg; U.player = null; render(); window.scrollTo(0, 0); return;
    case 'mtabgo': U.tab = 'market'; U.mtab = arg; U.player = null; U.sale = null; render(); window.scrollTo(0, 0); return;
    case 'meet': { const p = TL.anyPlayer(U.player), n = p && TL.negotiation(p); if (!p || !U.bid) return; U.bid.fee = n.ask; U.bid.addons = { sellon: false, bonus: false, swap: false }; U.bid.swap = null; const r = TL.submitBid(p, n.ask, U.bid.addons, null); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.cash(); render(); return; }
    case 'brief': { const [k, v] = arg.split(':'); U.brief[k] = v; render(); return; }
    case 'reglock': toast('Your scout needs 3 stars to travel. Train or hire one below.', 'bad'); return;
    case 'sendscout': { const slot = U.scoutSlot === 1 && S.scout2 ? 1 : 0, sc = slot ? S.scout2 : S.scout; if (TL.sendScout(U.brief, slot)) { toast(sc.name.split(' ')[0] + ' is on the road · back in ' + sc.job.total + (sc.job.total === 1 ? ' week' : ' weeks'), 'good'); } else toast(TL.tripCost(U.brief.region) > (S.scoutFund || 0) ? 'Not enough in the scout fund for that trip' : 'Can\'t send that scout there yet', 'bad'); render(); return; }
    case 'sendscoutOLD': if (TL.sendScout(U.brief)) toast('Scout is on the road · back in ' + S.scout.job.total + (S.scout.job.total === 1 ? ' week' : ' weeks'), 'good'); render(); return;
    case 'mpos': U.mf.pos = arg; render(); return;
    case 'stopc': answerStop(arg, false); return;
    case 'derbyplay': U.modal = null; S.matchMode = 'watch'; act('kickoff'); return;
    case 'derbysim': U.modal = null; U.derbyOk = true; act('kickoff'); return;
    case 'ttalk': if (m && !m.talked) { TL.teamTalk(m, arg); m.talked = arg; SFX.tap(); ov.innerHTML = halfSheet(m); } return;
    case 'lshoutopen': U.liveShout = !U.liveShout; U.liveSub = null; render(); return;
    case 'lshoutx': U.liveShout = false; render(); return;
    case 'lshout': if (m) { const r = TL.liveShout(m, arg); if (r) { toast(TL.SHOUTS[arg].label + '! ' + fxTxt({ A: Math.round(r.A * 10) / 10, M: Math.round(r.M * 10) / 10, D: Math.round(r.D * 10) / 10 }), 'good'); SFX.tap(); } } U.liveShout = false; render(); return;
    case 'lsubopen': U.liveSub = U.liveSub ? null : { out: null }; U.liveShout = false; render(); return;
    case 'lsubx': U.liveSub = null; render(); return;
    case 'lsubout': U.liveSub = { out: +arg }; render(); return;
    case 'lsubin': if (m && U.liveSub) { if (TL.queueSub(m, U.liveSub.out, +arg)) toast((TL.playerById(+arg) || {}).n + ' warming up. On at the next dead ball.'); } U.liveSub = null; render(); return;
    case 'pfrenew': { const p = TL.playerById(+arg); if (!p) return; U.player = null; U.tab = 'office'; U.ctab = 'money'; U.renew = { pid: p.id, wage: TL.renewCost(p), years: 2 }; U.allWages = true; render(); const el = document.querySelector('[data-act="rok"]'); if (el) el.scrollIntoView({ block: 'center' }); return; }
    case 'sqtab': U.sqtab = arg; U.sel = null; render(); return;
    case 'startp': { const c = uc(), p = c.players.find(x => x.id === +arg); if (!p) return; const slots = TL.FORMATIONS[S.formation]; const cur = S.lineup.indexOf(p.id); if (cur >= 0) return;
      let best = -1, worst = 999; slots.forEach((pos, i) => { if (pos !== p.pos) return; const q = c.players.find(x => x.id === S.lineup[i]); const v = q ? ovr(q) - (q.inj ? 99 : 0) : -999; if (v < worst) { worst = v; best = i; } });
      if (best < 0) { toast('No ' + p.pos + ' slot in ' + S.formation, 'bad'); return; } const out = c.players.find(x => x.id === S.lineup[best]); S.lineup[best] = p.id; toast(p.n + ' starts' + (out ? ' · ' + out.n + ' to the bench' : '')); render(); return; }
    case 'dropp': { const c = uc(), i = S.lineup.indexOf(+arg); if (i < 0) return; const slots = TL.FORMATIONS[S.formation], p = c.players.find(x => x.id === +arg);
      const sub = c.players.filter(x => !S.lineup.includes(x.id) && !x.inj && x.pos === slots[i]).sort((a, b) => ovr(b) - ovr(a))[0] || c.players.filter(x => !S.lineup.includes(x.id) && !x.inj).sort((a, b) => ovr(b) - ovr(a))[0];
      S.lineup[i] = sub ? sub.id : null; toast(p.n + ' to the bench' + (sub ? ' · ' + sub.n + ' starts' : '')); render(); return; }
    case 'hfilter': U.hf = arg; render(); return;
    case 'mtab': U.mtab = arg; U.player = null; U.fullProf = false; render(); return;
    case 'fullprof': U.fullProf = !!arg; render(); window.scrollTo(0, 0); return;
    case 'cskill': { const r = TL.trainCoach(arg); toast(r.ok ? TL.STAT_LABELS[arg] + ' up · coach rating +1' : r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.level(); render(); return; }
    case 'hotmkt': U.tab = 'market'; U.mtab = 'hot'; U.player = null; render(); window.scrollTo(0, 0); return;
    case 'mhot': U.mf.hot = !U.mf.hot; render(); return;
    case 'noteadd': { const el = document.getElementById('noteinp'), v = el && el.value.trim(); if (!v) return; S.notes = (S.notes || []).concat({ id: 'n' + Date.now(), t: v }); render(); return; }
    case 'notetog': { const n = (S.notes || []).find(x => x.id === arg); if (n) n.done = !n.done; render(); return; }
    case 'notedel': S.notes = (S.notes || []).filter(x => x.id !== arg); render(); return;
    case 'fundback': { const r = TL.scoutFundBack(); toast(r.msg, r.ok ? 'good' : 'bad'); render(); return; }
    case 'topup': { const r = TL.topUpScoutFund(); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.cash(); render(); return; }
    case 'pers': U.modal = { type: 'pers' }; ov.innerHTML = persSheet(); return;
    case 'slot2': U.scoutSlot = +arg; render(); return;
    case 'scout2ok': award('secondscout'); S.scout2New = false; U.modal = null; U.tab = 'scout'; U.scoutSlot = 1; render(); window.scrollTo(0, 0); return;
    case 'xpshop': U.modal = { type: 'xpshop' }; ov.innerHTML = xpShop(); SFX.tap(); return;
    case 'xptrain': { const [pid, i] = arg.split(':').map(Number); const r = TL.trainPlayer(pid, i); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) { SFX.ach(); const pp = TL.playerById(pid); if (pp && TL.ovr(pp) >= pp.pot) award('maxed'); } render(); return; }
    case 'xpmorale': { const r = TL.spendMorale(); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.ach(); render(); return; }
    case 'xpboard': { const r = TL.spendBoard(); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.ach(); render(); return; }
    case 'xptosquad': U.modal = null; U.tab = 'squad'; U.fullSquad = true; U.player = null; render(); return;
    case 'ownp2': U.tab = 'squad'; U.player = +arg; render(); window.scrollTo(0, 0); return;
    case 'rprof': U.result = null; U.tab = 'squad'; U.player = +arg; render(); window.scrollTo(0, 0); return;
    case 'train1': { const [pid, i] = arg.split(':').map(Number); const r = TL.trainPlayer(pid, i); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) { SFX.ach(); const pp = TL.playerById(pid); if (pp && TL.ovr(pp) >= pp.pot) award('maxed'); } render(); return; }
    case 'scoutp': { const r = TL.scoutPlayer(+arg); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok && r.now) SFX.rare('Rare'); render(); return; }
    case 'scoutxp': { const r = TL.upgradeScoutXP(arg === '1' ? 1 : 0); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.level(); render(); return; }
    case 'hire': { const r = TL.hireScout(+arg); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.cash(); render(); return; }
    case 'negopen': { const o = S.offers.find(x => x.id === arg), p = o && TL.playerById(o.pid); if (!o || !p) return; const L = negoLines(o, p); U.modal = { type: 'nego', id: arg, ask: Math.round(o.fee * 1.15 * 1000) / 1000, log: [{ w: 'them', t: pickL(L.open, o.dseed || 1) }], typing: false }; ov.innerHTML = negoSheet(); SFX.tap(); return; }
    case 'ngask': negoSay(+arg); return;
    case 'ngstep': { const md = U.modal; md.ask = Math.max(.001, Math.round((md.ask + +arg) * 1000) / 1000); ov.innerHTML = negoSheet(); scrollChat(); return; }
    case 'ngaccept': { const md = U.modal, o = S.offers.find(x => x.id === md.id), pp = o && TL.playerById(o.pid), paid = pp ? (pp.paid || 0) : 0; const msg = TL.respondOffer(md.id, true); if (/sold/.test(msg)) { SFX.cash(); md.log.push({ w: 'sys', t: esc(msg) }); if (o.fee > paid) award('profit'); if (paid > 0 && o.fee >= paid * 2) award('doubleup'); } else md.log.push({ w: 'sys', t: esc(msg) }); ov.innerHTML = negoSheet(); render(); ov.innerHTML = negoSheet(); scrollChat(); return; }
    case 'ngwalk': { const md = U.modal; TL.respondOffer(md.id, false); md.log.push({ w: 'you', t: 'No deal. He stays.' }); md.log.push({ w: 'sys', t: 'Offer declined' }); render(); ov.innerHTML = negoSheet(); scrollChat(); return; }
    case 'cask': { const c = U.counter, st = c.ask < .05 ? .001 : c.ask < .2 ? .005 : c.ask < 1 ? .025 : .1; c.ask = Math.max(.001, Math.round((c.ask + st * +arg) * 1000) / 1000); render(); return; }
    case 'ccancel': U.counter = null; render(); return;
    case 'csend': { const r = TL.counterOffer(U.counter.id, U.counter.ask); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok || r.gone) U.counter = null; else { const o = S.offers.find(x => x.id === U.counter.id); if (o) U.counter.ask = Math.round(o.fee * 1.08 * 1000) / 1000; } if (r.ok) SFX.cash(); render(); return; }
    case 'splitok': { const room = Math.max(0, TL.wageRoom()), roomK = room * 40 / 1000, pool = Math.round(S.budget * 1000 + roomK), v = U.splitV; S.budget = Math.max(0, Math.round((pool - v)) / 1000); S.wageCap = TL.wageBill(uc()) + Math.round(v * 1000 / 40); U.splitV = null; toast('Money split locked in', 'good'); render(); return; }
    case 'mute': SFX.toggle(); if (!SFX.muted()) SFX.tap(); render(); return;
    case 'skip': if (m && !m.pending && !m.done) { stopTimer(); let g = 0; const before = m.score.slice(); while (!m.pending && !m.done && g++ < 40) TL.stepMatch(m); if (m.score[0] + m.score[1] > before[0] + before[1]) { const us = m.userHome ? 0 : 1; if (m.score[us] > before[us]) SFX.goal(); else SFX.oppGoal(); } if (m.done) return endMatch(); if (m.pending && m.pending.type === 'half') SFX.whistle(); render(); } return;
    case 'tutnext': { const st = TUT[S.tut]; if (st.last) { S.tut = TUT.length; S.welcomed = true; render(); return; } S.tut++; U.tab = TUT[S.tut].tab; U.player = null; U.browse = false; U.sel = null; render(); return; }
    case 'tutgo': U.tab = TUT[S.tut].tab; U.player = null; U.browse = false; render(); return;
    case 'tutskip': S.tut = TUT.length; S.welcomed = true; toast('Tour skipped · replay it from your career page'); render(); return;
    case 'tutreplay': S.tut = 0; S.tips = {}; U.tab = 'hub'; render(); window.scrollTo(0, 0); return;
    case 'browse': U.browse = !U.browse; U.player = null; render(); return;
    case 'fullsquad': U.fullSquad = !U.fullSquad; render(); return;
    case 'allwages': U.allWages = !U.allWages; render(); return;
    case 'allratings': U.allRatings = !U.allRatings; render(); return;
    case 'allpros': U.allPros = !U.allPros; render(); return;
    case 'mu23': U.mf.u23 = !U.mf.u23; render(); return;
    case 'mshort': U.mf.short = !U.mf.short; render(); return;
    case 'star': { const id = +arg; S.shortlist = S.shortlist.includes(id) ? S.shortlist.filter(x => x !== id) : S.shortlist.concat(id); render(); return; }
    case 'fee': { const b = U.bid, step = b.fee < .05 ? .001 : b.fee < .2 ? .005 : b.fee < 1 ? .025 : .1; b.fee = Math.max(.001, Math.round((b.fee + step * +arg) * 1000) / 1000); render(); return; }
    case 'addon': { const b = U.bid; b.addons[arg] = !b.addons[arg]; if (arg === 'swap' && !b.addons.swap) b.swap = null; render(); return; }
    case 'agent': { const p = TL.anyPlayer(U.player); if (p) U.hint[p.id] = TL.agentHint(p); render(); return; }
    case 'bid': { const p = TL.anyPlayer(U.player), b = U.bid; if (b.addons.swap && !b.swap) return toast('Choose a player for the swap', 'bad'); const r = TL.submitBid(p, b.fee, b.addons, b.swap); toast(r.msg, r.ok ? 'good' : 'bad'); if (r.ok) SFX.cash(); else if (r.kind === 'counter' || r.kind === 'insult') { const n = TL.negotiation(p); b.fee = Math.min(n.ask, Math.round((b.fee + (n.ask - b.fee) * .4) * 1000) / 1000); } render(); return; }
    case 'wage': { const t = U.terms, step = t.wage < 1000 ? 10 : t.wage < 5000 ? 50 : 250; t.wage = Math.max(50, t.wage + step * +arg); render(); return; }
    case 'years': U.terms.years = +arg; render(); return;
    case 'terms': { const p = TL.anyPlayer(U.player), fee = TL.negotiation(p).fee || 0, r = TL.offerTerms(p, U.terms.wage, U.terms.years); if (r.ok) { p.paid = fee; U.player = null; U.modal = { type: 'signed', pid: p.id }; SFX.cash(); award('first_sign'); if (p.age <= 21 && p.pot >= 75) award('wonderkid'); if (p.hot) award('hotsign'); } else toast(r.msg, 'bad'); render(); return; }
    case 'walk': { const p = TL.anyPlayer(U.player); TL.negotiation(p).stage = 'dead'; toast('You walked away'); render(); return; }
    case 'offer': { const [id, y] = arg.split(':'); const o = (S.offers || []).find(x => x.id === id), pp = o && TL.playerById(o.pid); const paid = pp ? (pp.paid || 0) : 0; const msg = TL.respondOffer(id, y === '1'); if (y === '1' && /sold/.test(msg)) { SFX.cash(); U.modal = { type: 'deal' }; } else toast(msg, y === '1' ? 'good' : null); U.sale = null; U.counter = null; if (y === '1' && o && o.fee > paid && /sold/.test(msg)) { award('profit'); if (paid > 0 && o.fee >= paid * 2) award('doubleup'); } render(); return; }
    case 'renewopen': { const p = TL.playerById(+arg); U.renew = { pid: p.id, wage: Math.round(TL.renewCost(p) * .9 / 10) * 10, years: 2 }; render(); return; }
    case 'rwage': { const r = U.renew, step = r.wage < 1000 ? 10 : r.wage < 5000 ? 50 : 250; r.wage = Math.max(50, r.wage + step * +arg); render(); return; }
    case 'ryears': U.renew.years = +arg; render(); return;
    case 'rcancel': U.renew = null; render(); return;
    case 'rok': { const r = TL.renew(U.renew.pid, U.renew.wage, U.renew.years); if (r.ok) { U.renew = null; U.modal = { type: 'deal' }; } else toast(r.msg, 'bad'); render(); return; }
    case 'list': { const p = TL.playerById(+arg); p.listed = !p.listed; toast(p.listed ? p.n + ' is up for sale' : p.n + ' taken off the market'); render(); return; }
    case 'release': { toast(TL.release(+arg)); render(); return; }
    case 'shift': toast(TL.shiftBudget(+arg)); render(); return;
    case 'takeoffer': { const off = S.end && S.end.offers[+arg]; if (off && off.abroad) setTimeout(() => award('abroad'), 500); } TL.nextSeason(+arg); U.tab = 'hub'; U.result = null; S.welcomed = true; toast('New club, new start', 'good'); render(); window.scrollTo(0, 0); return;
    case 'stay': TL.nextSeason(null); { const h = S.history, club = uc().name; if (h.length >= 2 && h.slice(-2).every(x => x.club === club)) setTimeout(() => award('loyal'), 500); } U.tab = 'hub'; U.result = null; toast('Season ' + S.season + ' begins' + (S.lastPrize ? ' · prize money +' + fmtM(S.lastPrize) + ' in the budget' : ''), 'good'); render(); window.scrollTo(0, 0); return;
    case 'newcareer': U.modal = { type: 'confirmnew' }; ov.innerHTML = modalSheet(); return;
    case 'closemodal': U.modal = null; render(); return;
    case 'flip': { const i = +arg; if (!U.modal.flipped.includes(i)) U.modal.flipped.push(i); ov.innerHTML = revealSheet(); const p = TL.anyPlayer(U.modal.ids[i]); SFX.flip(); if (p) SFX.rare(TL.rarity(p)); if (p && (TL.rarity(p) === 'Epic' || TL.rarity(p) === 'Legendary') && navigator.vibrate) try { navigator.vibrate(60); } catch (e) {} return; }
    case 'revealdone': { const ps = U.modal.ids.map(id => TL.anyPlayer(id)).filter(Boolean); ps.forEach(p => p.revealed = true); S.newProspects = 0; U.modal = null; award('first_scout'); if (ps.some(p => ['Epic', 'Legendary'].includes(TL.rarity(p)))) award('rare_find'); if (ps.some(p => TL.rarity(p) === 'Legendary')) award('legend_find'); render(); return; }
    case 'sqsort': U.sqSort = arg === 'pos' ? null : +arg; render(); return;
    case 'confirmnew': stopTimer(); U.modal = null; S = null; TL.S = null; U.step = 'title'; U.draft = null; Store.clear(); render(); return;
  }
}
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; act(el.dataset.act, el.dataset.arg); if (S) Store.save(); });
document.addEventListener('input', e => {
  if (e.target.id === 'split') { U.splitV = +e.target.value; const s = document.querySelector('.split2'); if (s) { const pool = +e.target.max, v = U.splitV; s.children[0].style.width = (pool - v) / pool * 100 + '%'; s.children[1].style.width = v / pool * 100 + '%'; s.children[0].textContent = (pool - v) / pool > .18 ? 'Transfers ' + fmtM((pool - v) / 1000) : ''; s.children[1].textContent = v / pool > .18 ? 'Wages ' + fmtW(v * 1000 / 40) + '/wk' : ''; } return; }
  if (e.target.id === 'msearch') { U.mf.q = e.target.value; render(); }
  if (e.target.id === 'mname' || e.target.id === 'mborn') readDraftInputs();
});
document.addEventListener('change', e => {
  if (e.target.id === 'split') { U.splitV = +e.target.value; render(); } if (e.target.id === 'regionsel') { U.brief.region = e.target.value; render(); } if (e.target.id === 'msort') { U.mf.sort = e.target.value; render(); } if (e.target.id === 'swapsel') { U.bid.swap = +e.target.value || null; render(); } });
document.addEventListener('keydown', e => {
  const typing = e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON' && !e.target.classList.contains('mrow')) { e.preventDefault(); e.target.click(); return; }
  if (!typing && (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) && S && S.started && !U.chance) { e.preventDefault(); U.modal = { type: 'keys' }; render(); const b = ov.querySelector('[data-act="closemodal"]'); if (b) b.focus(); return; }
  if (!typing && (e.key === 'p' || e.key === 'P') && S && S.match && !S.match.done && !U.chance && !S.match.pending) { e.preventDefault(); act('pause'); return; }
  if (e.key === 'Escape' && U.modal && !U.chance) { act('closemodal'); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('mrow')) { e.preventDefault(); act(e.target.dataset.act, e.target.dataset.arg); Store.save(); return; }
  if (e.key === 'Enter' && e.target && e.target.id === 'noteinp') { act('noteadd'); Store.save(); return; }
  if (U.chance && U.chance.stage === 'anim' && (e.code === 'Space' || e.key === 'Escape')) { e.preventDefault(); U.chance.skip = true; return; }
  if (U.chance && U.chance.stage === 'result' && U.chance.fired && e.key === 'Escape') { e.preventDefault(); act('cdone'); return; }
  if (U.chance && U.chance.stage === 'ring' && (e.code === 'Space' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) chanceResolve('shoot'); return; }
  if (e.key === 'Escape' && U.modal && U.modal.type === 'confirmnew') act('closemodal');
});

window.addEventListener('resize', () => { clearTimeout(U.rz); U.rz = setTimeout(() => { if (S && S.started && U.tab === 'market') render(); }, 200); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && U.dir && S && S.match && !U.userPaused && !U.timer) { clockRun(true); } if (document.hidden) { clockRun(false); if (U.timer) { stopTimer(); U.userPaused = true; render(); } Store.flush(); } });

// ---------- boot ----------
(async function boot() {
  try {
    const r = await fetch('data/nations.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    TL.loadWorld(await r.json());
  } catch (e) {
    app.innerHTML = `<div class="onb"><div class="display" style="font-size:28px">World data didn't load</div><p class="muted">Touchline reads <code>data/nations.json</code>, which browsers block when the file is opened directly. Run it from a local server instead: <code>python3 -m http.server 8000</code>, then open <code>http://127.0.0.1:8000/touchline.html</code>.</p><p class="muted">(${esc(e.message)})</p></div>`;
    return;
  }
  const local = Store.readLocal();
  if (local) { S = local; TL.S = S; Store.lastCmp = JSON.stringify(S).replace(/"_savedAt":\d+,?/, ''); }
  if (S && S.match && S.match.done) S.match = null;
  render();
  Store.connect();
})();
})();
