// Dev tool: node tests/camera-preview.js → tests/out/cams.html (every camera preset × four shooter positions)
// Renders every camera preset for two shooter positions into one HTML page (dev check only).
const fs = require('fs'), html = fs.readFileSync(require("path").join(__dirname, "..", "touchline.html"), 'utf8');
const ui = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)][1][1];
const a = ui.indexOf('// ---------- camera:'), b = ui.indexOf('function swipeStage(c) {');
const block = ui.slice(a, b);
const TL = { clamp: (v, x, y) => Math.max(x, Math.min(y, v)) }, U = {};
const make = new Function('TL', 'U', 'Math', block + '; return { CAMS, makeCam, swipeSvg };');
let out = '';
for (const [dist, lane] of [['box', 0], ['box', .7], ['close', -.5], ['edge', .3]]) {
  for (let i = 0; i < 5; i++) {
    const seq = [.5, i / 5 + .01, .9]; let k = 0;   // distance jitter 0, preset i, orbit side
    const M = Object.create(Math); M.random = () => seq[Math.min(k++, seq.length - 1)];
    const api = make(TL, { lastCam: -1 }, M);
    const c = { dist, lane, kx: 0, gkKit: '#2B6CB0' };
    out += `<figure><div class="sheet chance shot"><div class="swipewrap">${api.swipeSvg(c)}</div></div><figcaption>${dist} lane ${lane} · ${c.cam.id}</figcaption></figure>`;
  }
}
const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
fs.writeFileSync(require("path").join(__dirname, "out", "cams.html"), `<!doctype html><meta charset="utf-8"><style>${css}
body{padding:12px}main{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}figure{margin:0}figcaption{font:600 11px var(--font-mono);color:var(--ink-2);padding:4px}
:root{--primary:#E8412C;--on-primary:#000;--good:#43EE96;--secondary:#1FA3C7}</style><main>${out}</main>`);
