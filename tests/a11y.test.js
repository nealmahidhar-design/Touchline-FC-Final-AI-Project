// Accessibility pass (DESIGN.md §13.4): drives a fresh career through every screen in headless Chrome,
// runs axe-core on each, and checks for horizontal page scroll at 200% zoom.
// Run: node tests/a11y.test.js   (CHROME=/path/to/chrome to override the browser; A11Y_VERBOSE=1 for every node)
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find(p => fs.existsSync(p));
if (!CHROME) { console.error('No Chrome found: set CHROME=/path/to/chrome'); process.exit(1); }

const TYPES = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];   // { screen, width, violations }
const overflow = [];

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--force-prefers-reduced-motion'] });
  try {
    for (const width of [1280, 390]) await pass(browser, url, width);
  } finally { await browser.close(); server.close(); }
  report();
}

async function pass(browser, url, width) {
  const ctx = await browser.createBrowserContext();   // fresh storage: a new career every pass
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width, height: width > 600 ? 800 : 844 });
  await page.goto(url, { waitUntil: 'networkidle0' });
  const act = async (a, arg) => {
    const ok = await page.evaluate((a, arg) => { const el = [...document.querySelectorAll(`[data-act="${a}"]`)].filter(e => arg == null || e.dataset.arg === arg).pop(); if (el) el.click(); return !!el; }, a, arg);
    await sleep(350); return ok;
  };
  const byText = async t => { const ok = await page.evaluate(t => { const el = [...document.querySelectorAll('button,[role=button],a')].find(b => b.textContent.trim().startsWith(t)); if (el) el.click(); return !!el; }, t); await sleep(400); return ok; };
  const check = async (screen, opts = {}) => { await sleep(250); await audit(page, screen, width, opts); };

  await check('title');
  await act('go'); await check('currency');
  await act('currency'); await act('go', 'nation'); await check('nation');
  await act('nation'); await act('go', 'hometown'); await check('hometown');
  await act('hometown'); await act('go', 'manager'); await check('manager');
  for (let i = 0; i < 4 && !(await page.$('[data-act="flashshot"]')); i++) { await act('look'); const g = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-act=go],[data-act=begin]')].pop(); if (b) b.click(); return !!b; }); await sleep(600); if (!g) break; }
  await check('flashback');
  await act('flashshot');
  for (let i = 0; i < 20 && !(await page.$('#sw')); i++) { await sleep(250); await act('chskip'); }
  if (!(await page.$('#sw'))) throw new Error('no shot screen; page shows: ' + await page.evaluate(() => document.body.innerText.slice(0, 200).replace(/\n/g, ' ') + ' || actions: ' + [...document.querySelectorAll('[data-act]')].map(e => e.dataset.act).join(',')));
  await check('flashback shot', { noZoom: true });
  // take the shot: a drag from the ball toward the goal
  await page.evaluate(async () => {
    const sw = document.getElementById('sw'), b = document.getElementById('ball').getBoundingClientRect(), g = sw.getBoundingClientRect();
    const x0 = b.x + b.width / 2, y0 = b.y + b.height / 2, x1 = g.x + g.width * .3, y1 = g.y + g.height * .25;
    const ev = (t, x, y) => sw.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 3, bubbles: true, isPrimary: true }));
    ev('pointerdown', x0, y0); for (let i = 1; i <= 8; i++) { await new Promise(r => setTimeout(r, 22)); ev('pointermove', x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); } ev('pointerup', x1, y1);
  });
  await sleep(2500);
  await check('shot card', { noZoom: true });
  await act('cdone'); await check('flashback result');
  await act('flashdone'); await check('scout pick');
  await act('scoutpick'); await act('scoutok');
  if (!(await page.$('header.top'))) throw new Error('never reached the hub; page shows: ' + await page.evaluate(() => document.body.innerText.slice(0, 160).replace(/\n/g, ' ')));
  for (const tab of ['hub', 'squad', 'scout', 'market', 'calendar', 'office', 'career', 'todo']) { await act('tab', tab); await check(tab); }
  await act('tab', 'squad'); await act('sqtab', 'players'); await page.evaluate(() => { const b = document.querySelector('.pr-main'); if (b) b.click(); }); await sleep(400); await check('player profile');
  await act('closep'); await act('clubtab', 'season'); await check('season stats');
  await act('tab', 'hub'); await act('mmode', 'moments');
  await act('kickoff'); await check('pre-match');
  await byText('Kick off'); await sleep(1500); await check('live match');
  for (let i = 0; i < 120 && !(await page.$('[data-act="chshoot"]')); i++) { if (await page.$('.overlay [data-act]')) { const isChance = await page.$('[data-act="chshoot"]'); if (isChance) break; } await sleep(250); }
  if (await page.$('[data-act="chshoot"]')) await check('chance decision', { noZoom: true });
  if (errors.length) results.push({ screen: 'page errors', width, violations: errors.map(e => ({ id: 'js-error', impact: 'critical', help: e, nodes: [] })) });
  await ctx.close();
}

async function audit(page, screen, width, opts) {
  if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(AXE);
  const r = await page.evaluate(async () => {
    const out = await axe.run(document, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
    return out.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map(n => ({ target: n.target.join(' '), summary: (n.failureSummary || '').split('\n').slice(1, 2).join('').trim() })) }));
  });
  results.push({ screen, width, violations: r });
  if (process.env.A11Y_VERBOSE) console.log(`-- ${screen}@${width}: ` + await page.evaluate(() => (document.querySelector('.overlay h1,.overlay h2,.overlay .display,main h1,main h2,h1,h2,.display') || {}).textContent || '(no heading)'));
  if (!opts.noZoom) {   // reflow (§13.1, WCAG 1.4.10): 200% zoom is half the CSS viewport, never narrower than 320px (1280 at 400%); no sideways scroll
    const vp = page.viewport();
    await page.setViewport({ width: Math.max(320, Math.round(vp.width / 2)), height: Math.round(vp.height / 2) }); await sleep(200);
    const o = await page.evaluate(() => { const d = document.documentElement; const over = d.scrollWidth - d.clientWidth; if (over <= 1) return null; const w = d.clientWidth, culprits = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.right > w + 1 && r.width > 0 && getComputedStyle(e).position !== 'fixed'; }).slice(0, 4).map(e => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + (e.id ? '#' + e.id : '')); return { over, culprits }; });
    if (o) overflow.push({ screen, width, ...o });
    await page.setViewport(vp); await sleep(150);
  }
}

function report() {
  const FAIL = ['critical', 'serious'], byRule = new Map();
  for (const r of results) for (const v of r.violations) {
    const k = v.id; if (!byRule.has(k)) byRule.set(k, { ...v, where: [] });
    byRule.get(k).where.push(`${r.screen}@${r.width}` + (v.nodes.length ? ` (${v.nodes.length})` : ''));
    if (process.env.A11Y_VERBOSE) v.nodes.forEach(n => console.log(`   ${v.id} ${r.screen}@${r.width}: ${n.target} — ${n.summary}`));
  }
  const screens = new Set(results.map(r => r.screen + '@' + r.width)).size;
  console.log(`axe-core: ${screens} screen passes`);
  let failed = 0;
  for (const v of [...byRule.values()].sort((a, b) => FAIL.indexOf(a.impact) - FAIL.indexOf(b.impact))) {
    const bad = FAIL.includes(v.impact); if (bad) failed++;
    console.log(`${bad ? 'FAIL' : 'warn'} [${v.impact}] ${v.id}: ${v.help}\n      ${v.where.slice(0, 8).join(', ')}${v.where.length > 8 ? ` +${v.where.length - 8} more` : ''}`);
    if (bad && v.nodes[0]) console.log(`      e.g. ${v.nodes[0].target}${v.nodes[0].summary ? ' — ' + v.nodes[0].summary : ''}`);
  }
  for (const o of overflow) { failed++; console.log(`FAIL [reflow] ${o.screen}@${o.width} zoomed: page scrolls sideways by ${o.over}px — ${o.culprits.join(', ')}`); }
  console.log(failed ? `a11y: ${failed} failing checks` : 'a11y: clean (no serious or critical violations, no sideways scroll when zoomed)');
  process.exit(failed ? 1 : 0);
}

main().catch(e => { console.error(e); server.close(); process.exit(1); });
