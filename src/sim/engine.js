// Touchline engine: pure game logic, no DOM. Imported by the UI and by tests/engine.test.js.
// ===== Touchline engine v2 (pure logic, no DOM) =====
const TL = (() => {
  let seed = Date.now() % 2147483647;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function setSeed(s) { seed = (Math.abs(Math.floor(s)) % 2147483646) + 1; }
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const rf = (a, b) => a + rnd() * (b - a);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function poisson(l) { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= rnd(); } while (p > L); return k - 1; }

  // ---------- world data ----------
  // Nations, tiers, clubs, kits, stars and name pools come from data/nations.json (DESIGN.md §11.7).
  // loadWorld() runs once at boot, before any career exists. Runtime-only conveniences:
  // n.tiers / n.tierNotes become arrays of names / notes (n.tierInfo keeps the full objects), n.towns lists every town.
  const C = (name, c1, c2, motto, shape) => ({ name, c1, c2, motto: motto || '', shape: shape || 'shield' });
  const NATIONS = {}, CURRENCIES = [], previewCache = new Map();
  function loadWorld(doc) {
    CURRENCIES.splice(0, CURRENCIES.length, ...doc.currencies);
    previewCache.clear();
    for (const [id, n] of Object.entries(doc.nations)) {
      n.tierInfo = n.tiers;
      n.tiers = n.tiers.map(t => t.name);
      n.tierNotes = n.tierInfo.map(t => t.note);
      n.towns = n.clubs.map(c => c.town);
      NATIONS[id] = n;
    }
  }
  const PERS = ['Leader', 'Grafter', 'Showman', 'Joker', 'Professional', 'Hothead', 'Quiet type', 'Dreamer'];
  // ---------- club palettes (DESIGN.md §2.3–2.7) ----------
  // Starters carry a hand-built palette from the JSON; every other club gets one generated from its kit.
  const THREAT_POOL = { magenta: '#FF3EA5', cyan: '#19D3FF', violet: '#A98BFF', orange: '#FF8A1F', lemon: '#F2EA3B', blue: '#5C7CFF' };
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const linC = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
  const lum = h => { const [r, g, b] = hexRgb(h).map(linC); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  function oklab(h) {
    const [r, g, b] = hexRgb(h).map(linC);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), q = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * q, 1.9779984951 * l - 2.428592205 * m + .4505937099 * q, .0259040371 * l + .7827717662 * m - .808675766 * q];
  }
  const dE = (a, b) => { const x = oklab(a), y = oklab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  const chroma = h => { const [, a, b] = oklab(h); return Math.hypot(a, b); };
  const mixHex = (h, t, k) => '#' + hexRgb(h).map((v, i) => Math.round((v + (hexRgb(t)[i] - v) * k) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
  const onColor = h => contrast(h, '#000000') >= contrast(h, '#FFFFFF') ? '#000000' : '#FFFFFF';
  // lighten toward white until the colour reads on the slate background and carries its own text
  function liftTo(h, min) { let c = h; for (let k = .05; k <= 1 && (contrast(c, '#111215') < min || contrast(c, onColor(c)) < 4.5); k += .05) c = mixHex(h, '#FFFFFF', k); return c; }
  function paletteFor(club, nationId) {
    if (club.palette) return club.palette;
    const nat = NATIONS[nationId || (S && S.nation)], kit = [club.kit, club.kit2].filter(h => h && chroma(h) >= .04).sort((a, b) => chroma(b) - chroma(a));
    const primary = liftTo(kit[0] || nat.nationColor, 4.5);
    let secondary = kit[1] ? liftTo(kit[1], 3) : nat.nationColor;
    if (dE(secondary, primary) < .1) secondary = '#FFFFFF';
    let good = nat.good;
    for (const alt of ['#3BE8C8', '#A6F04A']) if (dE(good, primary) < .1 || dE(good, secondary) < .1) good = alt;
    const threats = [], far = k => Math.min(...[primary, secondary, good, ...threats.map(t => THREAT_POOL[t])].map(x => dE(THREAT_POOL[k], x)));
    for (let i = 0; i < 3; i++) threats.push(Object.keys(THREAT_POOL).filter(k => !threats.includes(k)).sort((a, b) => far(b) - far(a))[0]);
    return { name: club.name, primary, onPrimary: onColor(primary), primaryPress: mixHex(primary, '#000000', .22), secondary, onSecondary: onColor(secondary),
      good, onGood: onColor(good), threats: threats.map((k, i) => ({ rank: i + 1, pool: k, hex: THREAT_POOL[k] })) };
  }
  function clubInfo(c) { return { ...C(c.name, c.kit[0], c.kit[1], '', c.crest), code: c.code, town: c.town, hook: c.hook, wid: c.id }; }
  // the three hand-built hometowns a career can start in (DESIGN.md §11.3)
  function starters(nationId) {
    const n = NATIONS[nationId];
    return n.starters.map(id => {
      const c = n.clubs.find(x => x.id === id), rivalId = c.starter && c.starter.rival, rival = rivalId && n.clubs.find(x => x.id === rivalId);
      return { ...clubInfo(c), region: c.region, starter: c.starter || null, rivalName: rival ? rival.name : null };
    });
  }
  function clubPool(nationId, tier) { return NATIONS[nationId].clubs.filter(c => c.tier === tier).map(clubInfo); }
  function leagueSize(nationId) { return NATIONS[nationId || S.nation].leagueSize; }
  // the league and season shape follow the league size: 16 clubs = 30 matchdays, 20 clubs = 38
  function leagueN() { return S && S.league ? S.league.clubs.length : leagueSize(); }
  function weeks() { return S && S.league ? S.league.fixtures.length : 2 * (leagueSize() - 1); }
  function safeLine() { return leagueN() - (S && S.nation ? zoneRules().zone : 3); }   // lowest position outside the drop zone
  const zoneWord = () => ({ 1: 'bottom spot', 2: 'bottom two', 3: 'bottom three', 4: 'bottom four' })[S && S.nation ? zoneRules().zone : 3] || 'drop zone';
  function wk(w) { return Math.max(1, Math.round(w * weeks() / 30)); }   // scale a week tuned for a 30-week season

  const TIER = [
    { base: 50, budget: .12, wageRoom: 1500 },
    { base: 56, budget: .6, wageRoom: 6000 },
    { base: 63, budget: 3, wageRoom: 30000 },
    { base: 71, budget: 15, wageRoom: 120000 },
  ];
  const ATTR = ['Shot Power', 'Technical', 'Defending', 'IQ', 'Passing'];
  const ATTR_SHORT = ['PWR', 'TEC', 'DEF', 'IQ', 'PAS'];
  const POS = ['GK', 'DEF', 'MID', 'FWD'];
  const W = { GK: [0, .1, .55, .25, .1], DEF: [.05, .1, .5, .2, .15], MID: [.12, .25, .1, .23, .3], FWD: [.4, .3, 0, .15, .15] };
  const TMPL = { GK: [-30, -18, 6, 2, -10], DEF: [-15, -8, 6, 0, -4], MID: [-6, 3, -15, 2, 5], FWD: [6, 3, -35, -2, -6] };
  const FORMATIONS = {
    '4-3-3': ['GK','DEF','DEF','DEF','DEF','MID','MID','MID','FWD','FWD','FWD'],
    '4-4-2': ['GK','DEF','DEF','DEF','DEF','MID','MID','MID','MID','FWD','FWD'],
    '3-5-2': ['GK','DEF','DEF','DEF','MID','MID','MID','MID','MID','FWD','FWD'],
    '4-2-3-1': ['GK','DEF','DEF','DEF','DEF','MID','MID','MID','MID','MID','FWD'],
  };
  const LAYOUT = {
    '4-3-3': [[50,6],[14,26],[38,22],[62,22],[86,26],[25,50],[50,46],[75,50],[18,76],[50,82],[82,76]],
    '4-4-2': [[50,6],[14,26],[38,22],[62,22],[86,26],[12,52],[38,48],[62,48],[88,52],[36,80],[64,80]],
    '3-5-2': [[50,6],[26,22],[50,20],[74,22],[10,52],[32,46],[50,52],[68,46],[90,52],[36,80],[64,80]],
    '4-2-3-1': [[50,6],[14,26],[38,22],[62,22],[86,26],[36,42],[64,42],[18,64],[50,66],[82,64],[50,84]],
  };
  const SCOUTS = [
    { id: 'local', name: 'Paco "El Ojo" Ferrer', note: 'Knows every muddy pitch nearby. Finds cheaper players.', cheap: .7, youth: 0, free: .15 },
    { id: 'youth', name: 'Inês Valadares', note: 'Watches youth games. Finds younger players with more potential.', cheap: 1, youth: 1, free: .1 },
    { id: 'bargain', name: 'Tomás Ruiz', note: 'Lives on the phone. Finds more free agents and loan deals.', cheap: 1, youth: 0, free: .45 },
  ];
  const SHOUTS = {
    push: { label: 'Push up', A: 3, M: 0, D: -3 },
    hold: { label: 'Hold shape', A: -2, M: 0, D: 3 },
    wide: { label: 'Get it wide', A: 1.5, M: .5, D: 0 },
    waste: { label: 'Time-waste', A: -3, M: -1, D: 2.5 },
  };

  // ---------- state ----------
  let S = null;
  function nid() { S.nextId = (S.nextId || 1) + 1; return S.nextId; }
  function nation() { return NATIONS[S.nation]; }
  function tierName(t) { return nation().tiers[t == null ? S.league.tier : t]; }
  function ovr(p) { const w = W[p.pos]; let s = 0; for (let i = 0; i < 5; i++) s += w[i] * p.a[i]; return Math.round(s); }
  const initials = given => given.split('-').map(x => x[0].toUpperCase()).join('.') + '.';
  function pname() {
    const P = nation(), N = P.names;
    if (P.nameOrder === 'family-given') { const g = pick(N.given); return initials(g) + ' ' + pick(N.family) + '|' + g; }
    const f = pick(N.first); return initials(f) + ' ' + pick(N.last) + '|' + f;
  }
  function fullName(given, family, nationId) { return (NATIONS[nationId || S.nation] || {}).nameOrder === 'family-given' ? family + ' ' + given : given + ' ' + family; }
  function randomFullName() { const N = nation().names; return N.family ? fullName(pick(N.given), pick(N.family)) : fullName(pick(N.first), pick(N.last)); }
  function genPlayer(target, pos, age, focus) {
    age = age || ri(18, 33);
    const t = target - (age < 21 ? (21 - age) * 2 : 0) - (age > 31 ? (age - 31) * 1.5 : 0);
    const a = TMPL[pos].map((d, i) => clamp(Math.round(t + d + rf(-5, 5) + (focus === i ? 9 : 0)), 15, 97));
    const nm = pname().split('|');
    const p = { id: nid(), n: nm[0], fn: nm[1], pos, age, a, pot: 0, con: ri(1, 3), mor: 70, fit: 100, g: 0, kit: ri(2, 30), pers: pick(PERS), home: pick(nation().towns), nat: S.nation, foot: rnd() < .72 ? 'Right' : 'Left' };
    const o = ovr(p);
    const growth = age <= 19 ? rf(8, 22) : age <= 22 ? rf(4, 14) : age <= 25 ? rf(0, 6) : 0;
    p.pot = clamp(Math.round(o + growth), o, 94);
    p.wage = wageFor(p);
    return p;
  }
  function value(p) {
    const o = ovr(p);
    const ageF = p.age <= 21 ? 1.25 : p.age <= 24 ? 1.15 : p.age <= 28 ? 1 : p.age <= 30 ? .8 : p.age <= 32 ? .6 : .4;
    let v = .25 * Math.pow(1.15, o - 70) * ageF * (1 + Math.max(0, p.pot - o) * .035);
    if (p.con <= 1) v *= .75;
    return roundMoney(Math.max(.002, v));
  }
  function roundMoney(v) { return v >= 1 ? Math.round(v * 10) / 10 : v >= .1 ? Math.round(v * 100) / 100 : Math.round(v * 1000) / 1000; }
  function wageFor(p) { return Math.max(60, Math.round(value(p) * 1e6 * .006 / 10) * 10); }
  function genSquad(tierBase, quality) {
    const squad = [], plan = { GK: 2, DEF: 7, MID: 7, FWD: 5 };
    for (const pos of POS) for (let i = 0; i < plan[pos]; i++) {
      const starter = (pos === 'GK' && i === 0) || (pos === 'DEF' && i < 4) || (pos === 'MID' && i < 4) || (pos === 'FWD' && i < 3);
      squad.push(genPlayer(tierBase + quality + (starter ? 3 : -3) + rf(-3, 3), pos));
    }
    const names = new Set();
    squad.forEach(p => { let k = 0; while (names.has(p.n) && k++ < 25) { const nm = pname().split('|'); p.n = nm[0]; p.fn = nm[1]; } names.add(p.n); });
    const used = new Set();
    squad.forEach(p => { let k = p.pos === 'GK' ? (used.has(1) ? 13 : 1) : ri(2, 30); while (used.has(k)) k++; used.add(k); p.kit = k; });
    return squad;
  }
  function newClub(info, tier, q) {
    const c = { id: 'c' + nid(), name: info.name, short: info.code, town: info.town, hook: info.hook, wid: info.wid, q, kit: info.c1, kit2: info.c2, motto: info.motto, shape: info.shape, players: genSquad(TIER[tier].base, q) };
    c.players.forEach(p => p.club = c.id);
    return c;
  }
  function stars(club, lineup) {
    const lu = lineup || club._lu || autoLineup(club, club.formation || '4-4-2');
    const o = teamOvr(club, lu);
    return clamp(Math.round(((o - 38) / 8) * 2) / 2, .5, 5);
  }

  // ---------- league ----------
  function fixtures(ids) {
    const list = ids.slice(); if (list.length % 2) list.push('bye');
    const n = list.length, rounds = [], arr = list.slice();
    for (let r = 0; r < n - 1; r++) {
      const games = [];
      for (let i = 0; i < n / 2; i++) { const h = arr[i], a = arr[n - 1 - i]; games.push(r % 2 === 0 ? [h, a] : [a, h]); }
      rounds.push(games.filter(g => !g.includes('bye')));
      arr.splice(1, 0, arr.pop());
    }
    return rounds.concat(rounds.map(g => g.map(([h, a]) => [a, h])));
  }
  function buildLeague(tier, userClub, excludeNames) {
    const n = leagueSize() - 1;
    const pool = shuffle(clubPool(S.nation, tier).filter(x => x.name !== userClub.name && !(excludeNames || []).includes(x.name)));
    const others = pool.slice(0, n);
    const quals = shuffle(Array.from({ length: others.length }, (_, i) => Math.round(5 - i * 9 / (others.length - 1))));
    const clubs = others.map((info, i) => newClub(info, tier, quals[i]));
    clubs.push(userClub);
    if (tier === 3 && S.stars) S.stars.forEach(st => { const c = clubs.find(x => x.name === st.club && x.id !== userClub.id); if (!c) return; const p = genPlayer(st.ovr, st.pos, st.age); let g = 0; while (ovr(p) < st.ovr && g++ < 60) p.a = p.a.map((v, i) => Math.min(97, v + (W[st.pos][i] > .1 ? 1 : 0))); p.n = initials(st.fn) + ' ' + st.ln; p.fn = st.fn; p.nick = st.nick; p.star = true; p.pot = Math.max(p.pot, ovr(p)); p.club = c.id; p.con = 3; p.wage = wageFor(p); c.players.push(p); });
    const table = {}; clubs.forEach(c => table[c.id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
    const fixed = userClub.rivalWid && clubs.find(c => c.wid === userClub.rivalWid);
    // rivalWid: a world id = fixed derby; null = a starter with no rival (Røros); undefined = pick one
    const rival = fixed ? fixed.id : userClub.rivalWid === null ? null : pick(clubs.filter(c => c.id !== userClub.id)).id;
    return { tier, clubs, fixtures: fixtures(shuffle(clubs.map(c => c.id))), table, rival, tt: NATIONS[S.nation].calendar.model === 'two-tournaments' ? [{}, {}] : null };
  }
  function clubById(id) { return S.league.clubs.find(c => c.id === id); }
  function userClub() { return clubById(S.clubId); }
  function playerById(id) { for (const c of S.league.clubs) { const p = c.players.find(x => x.id === id); if (p) return p; } return null; }

  // ---------- strength ----------
  function effRating(p, slotPos) {
    let r = ovr(p);
    if (p.pos !== slotPos) r *= (p.pos === 'GK' || slotPos === 'GK') ? .45 : .86;
    r *= .86 + .14 * (p.fit / 100);
    r *= .97 + .06 * (p.mor / 100);
    return r;
  }
  function autoLineup(club, formation) {
    const slots = FORMATIONS[formation];
    const avail = club.players.filter(p => !p.inj).slice().sort((a, b) => (ovr(b) * (.8 + .2 * b.fit / 100)) - (ovr(a) * (.8 + .2 * a.fit / 100)));
    const used = new Set(), lineup = [];
    slots.forEach(pos => {
      const p = avail.find(x => !used.has(x.id) && x.pos === pos) || avail.find(x => !used.has(x.id) && x.pos !== 'GK') || avail.find(x => !used.has(x.id));
      if (p) { used.add(p.id); lineup.push(p.id); } else lineup.push(null);
    });
    return lineup;
  }
  function chemistry(club, lineup, formation) {
    const slots = FORMATIONS[formation]; let fit = 0, mor = 0, n = 0;
    lineup.forEach((id, i) => { const p = club.players.find(x => x.id === id); if (!p) return; n++; if (p.pos === slots[i]) fit++; mor += p.mor; });
    const score = (fit / 11) * 70 + (mor / Math.max(1, n)) * .3 + (club.familiar || 0);
    return score >= 92 ? 'Great' : score >= 80 ? 'Good' : score >= 65 ? 'OK' : 'Poor';
  }
  function chemScore(club, lineup, formation) {
    const slots = FORMATIONS[formation]; let fit = 0, mor = 0, n = 0;
    lineup.forEach((id, i) => { const p = club.players.find(x => x.id === id); if (!p) return; n++; if (p.pos === slots[i]) fit++; mor += p.mor; });
    return clamp(Math.round(((fit / 11) * 70 + (mor / Math.max(1, n)) * .3 + (club.familiar || 0)) * 100 / 112), 0, 100);
  }
  const CHEM = { Great: 2, Good: 1, OK: 0, Poor: -2 };
  function strength(club, lineup, formation, tactics) {
    const slots = FORMATIONS[formation];
    const g = { GK: [], DEF: [], MID: [], FWD: [] };
    lineup.forEach((id, i) => { const p = club.players.find(x => x.id === id); g[slots[i]].push(p ? effRating(p, slots[i]) : 20); });
    const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 30;
    let A = avg(g.FWD) * .6 + avg(g.MID) * .4, M = avg(g.MID), D = avg(g.DEF) * .75 + avg(g.GK) * .25;
    A += (g.FWD.length - 2) * .8; D += (g.DEF.length - 4) * .9;
    if (tactics) {
      if (tactics.press === 2) { M += 1.5; D -= .5; } if (tactics.press === 0) { D += 1.5; A -= 1.5; }
      if (tactics.width === 2) { A += 1; D -= .5; } if (tactics.width === 0) { D += .7; A -= .5; }
      if (tactics.tempo === 2) { A += 1; M -= 1; } if (tactics.tempo === 0) { M += 1; A -= .5; }
    }
    const ch = CHEM[chemistry(club, lineup, formation)] || 0;
    return { A: A + ch, M: M + ch, D: D + ch };
  }
  const STYLES = {
    b2b: { name: 'Box-to-box', press: 1, width: 1, tempo: 2, tell: 'midfield runners' },
    wide: { name: 'Go out wide', press: 1, width: 2, tempo: 1, tell: 'crosses, full-backs high' },
    middle: { name: 'Through the middle', press: 1, width: 0, tempo: 1, tell: 'narrow, quick combinations' },
    long: { name: 'Long ball', press: 0, width: 1, tempo: 2, tell: 'target forward, second balls' },
    press: { name: 'High press', press: 2, width: 1, tempo: 1, tell: 'pressing your build-up' },
    lowblock: { name: 'Low block', press: 0, width: 0, tempo: 0, tell: 'deep and compact' },
    counter: { name: 'Counter-attack', press: 0, width: 1, tempo: 2, tell: 'sits, then breaks fast' },
    possession: { name: 'Possession', press: 1, width: 1, tempo: 0, tell: 'slow and patient' },
  };
  const AI_FORMS = ['4-4-2', '4-4-2', '4-3-3', '4-2-3-1', '3-5-2'];
  const strHash = str => { let h = 2166136261; for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  // stable per club (from its name), so old saves get identities too
  function ensureAI(club) {
    if (club.style && club.formation) return club;
    const h = strHash(club.name), keys = Object.keys(STYLES), a = keys[h % keys.length];
    let b = keys[(h >>> 8) % keys.length]; if (b === a) b = keys[(keys.indexOf(a) + 3) % keys.length];
    club.style = [a, b]; club.formation = AI_FORMS[(h >>> 16) % AI_FORMS.length]; club._lu = null;
    return club;
  }
  function styleNow(club, m) {   // Plan B: a side losing after the hour switches to its second style
    if (m && club.id !== S.clubId) { const us = m.userHome ? 0 : 1, them = 1 - us; if (m.phase >= 20 && m.score[them] < m.score[us]) return club.style[1]; }
    return club.style[0];
  }
  function aiStrength(club, m) {
    ensureAI(club);
    if (!club._lu || club._luForm !== club.formation) { club._lu = autoLineup(club, club.formation); club._luForm = club.formation; }
    return strength(club, club._lu, club.formation, STYLES[styleNow(club, m)]);
  }
  function teamOvr(club, lineup) { const ps = lineup.map(id => club.players.find(x => x.id === id)).filter(Boolean); return Math.round(ps.reduce((s, p) => s + ovr(p), 0) / Math.max(1, ps.length)); }
  const sum = o => o.A + o.M + o.D;

  // ---------- preview: what your choices do ----------
  function poissonP(l, k) { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; }
  function preview(oppId, tactics, formation, lineup, home) {
    const me = userClub(), opp = clubById(oppId);
    const u = strength(me, lineup || S.lineup, formation || S.formation, tactics || S.tactics);
    const tb = S.coach.stats.tactics * .12; u.A += tb; u.D += tb;
    const o = aiStrength(opp);
    const H = home ? 1.2 : 0, Aw = home ? 0 : 1.2;
    const lu = 1.25 * Math.exp((u.A + H - o.D - Aw) / 16 + (u.M - o.M) / 40), lo = 1.05 * Math.exp((o.A + Aw - u.D - H) / 16 + (o.M - u.M) / 40);
    let w = 0, d = 0;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) { const p = poissonP(lu, i) * poissonP(lo, j); if (i > j) w += p; else if (i === j) d += p; }
    const expCh = clamp(1.5 + (u.A - o.D) / 9, .4, 2.8);
    return { me: u, them: o, w, d, l: Math.max(0, 1 - w - d), expCh };
  }
  // ---------- shot model ----------
  const ZONES = {
    TL: { label: 'Top left', side: 'L', top: true, c: .76, hw: .09, save: [.38, .12] },
    TR: { label: 'Top right', side: 'R', top: true, c: .76, hw: .09, save: [.38, .12] },
    BL: { label: 'Bottom left', side: 'L', top: false, c: .62, hw: .2, save: [.62, .22] },
    BM: { label: 'Bottom middle', side: 'C', top: false, c: .64, hw: .24, save: [.8, .3] },
    BR: { label: 'Bottom right', side: 'R', top: false, c: .62, hw: .2, save: [.62, .22] },
  };
  function shotWindow(zone, shooter) { const z = ZONES[zone]; const k = .75 + (shooter ? shooter.a[1] : 50) / 200; return { c: z.c, hw: z.hw * k }; }
  function keeperOf(club, ids) { const gk = (ids || []).map(id => club.players.find(x => x.id === id)).find(p => p && p.pos === 'GK') || club.players.find(p => p.pos === 'GK'); return gk; }
  function shotOutcome(zone, power, shooter, gkDef) {
    const z = ZONES[zone], win = shotWindow(zone, shooter);
    const r = rnd(), keeper = r < .4 ? 'L' : r < .6 ? 'C' : 'R';
    const off = Math.abs(power - win.c);
    if (power < win.c - win.hw) return { goal: false, keeper, why: 'weak', text: 'Too soft. An easy save.' };
    if (power > win.c + win.hw) return { goal: false, keeper, why: 'over', text: z.top ? 'Too much power. Over the bar.' : 'Too much power. It flew wide.' };
    const q = 1 - off / win.hw;
    const guessed = keeper === z.side;
    let save = (guessed ? z.save[0] : z.save[1]) * (1.12 - .35 * q) * (1 + (gkDef - (shooter ? shooter.a[0] : 50)) / 160);
    save = clamp(save, .02, .95);
    const goal = rnd() > save;
    const kw = keeper === 'L' ? 'left' : keeper === 'R' ? 'right' : 'stayed in the middle';
    const text = (keeper === 'C' ? 'Keeper stayed in the middle. ' : 'Keeper dived ' + kw + '. ') + (goal ? (guessed ? 'He guessed right but it was too good.' : 'Wrong way. ') : guessed ? 'He guessed right and saved it.' : 'Fingertips. Saved.');
    return { goal, keeper, why: goal ? 'goal' : 'saved', text: text.trim(), q };
  }
  const GRADE_Q = { perfect: 1, great: .72, good: .42 };
  function shotOutcome2(zone, grade, shooter, gkDef, keeper) {
    const z = ZONES[zone], kw = keeper === 'L' ? 'dived left' : keeper === 'R' ? 'dived right' : 'stayed big in the middle';
    if (!GRADE_Q[grade]) return { goal: false, keeper, why: 'over', text: 'Mistimed it. ' + (z.top ? 'Over the bar.' : 'Wide of the post.') };
    const q = GRADE_Q[grade], guessed = keeper === z.side;
    let save = guessed ? (z.top ? .38 : z.side === 'C' ? .8 : .64) : (z.top ? .1 : .22);
    save = clamp(save * (1.15 - .45 * q) * (1 + (gkDef - (shooter ? shooter.a[0] : 50)) / 160), .02, .95);
    const goal = rnd() > save;
    return { goal, keeper, why: goal ? 'goal' : 'saved', q, text: 'Keeper ' + kw + '. ' + (goal ? (guessed ? 'He read it, but it was too good.' : 'Sent the wrong way.') : guessed ? 'He read it and saved.' : 'Fingertips. Somehow saved.') };
  }
  function gauss() { return (rnd() + rnd() + rnd() - 1.5) / .5; }
  // swipe shot: gx -1..1 across the goal, gh 0..1 up to the bar, power ~0..1.3, curve signed
  function shotSwipe(inp, shooter, gkDef, kx, lean, ctx) {
    ctx = ctx || { lane: 0, dist: 'box' };
    const tech = shooter ? shooter.a[1] : 50, pwr = shooter ? shooter.a[0] : 50;
    const distK = ctx.dist === 'edge' ? 1.35 : ctx.dist === 'close' ? .75 : 1;
    const sd = (.05 + (1 - tech / 100) * .13 + Math.max(0, inp.power - 1) * .12) * distK;
    const bend = clamp(inp.curve || 0, -.35, .35) * (0.9 + tech / 160);
    let fx = inp.gx + bend * .2 + gauss() * sd, fh = inp.gh + gauss() * sd * .8;
    fh = Math.max(0, fh);
    // weak strikes can't climb: height needs power, and from distance even more
    const maxH = clamp(inp.power * (ctx.dist === 'edge' ? .95 : 1.25), .15, 1.4); if (fh > maxH) fh = maxH - rnd() * .05;
    // tight angle: the near post shrinks
    const nearSide = Math.sign(ctx.lane || 0), steep = Math.abs(ctx.lane || 0);
    if (nearSide && Math.sign(fx) === nearSide) fx += nearSide * steep * .18;
    const label = lab => lab;
    const res = { fx, fh, kx, bend, power: inp.power };
    if (inp.power < .25) { res.goal = false; res.why = 'weak'; res.kdive = fx; res.text = 'Barely hit it. The keeper gathers.'; return res; }
    if (ctx.dist === 'edge' && fh < .3 && inp.power < .8 && rnd() < .3) { res.goal = false; res.why = 'blocked'; res.kdive = kx; res.text = 'Charged down by a defender before it got going.'; return res; }
    if (Math.abs(fx) > 1.06) { res.goal = false; res.why = 'wide'; res.kdive = kx + Math.sign(fx) * .3; res.text = 'Dragged it wide.'; return res; }
    if (fh > 1.06) { res.goal = false; res.why = 'over'; res.kdive = kx; res.text = 'Blazed it over the bar.'; return res; }
    if (Math.abs(fx) > 1.0) { res.goal = false; res.why = 'post'; res.kdive = Math.sign(fx) * .8; res.text = 'Off the post!'; return res; }
    if (fh > 1.0) { res.goal = false; res.why = 'bar'; res.kdive = fx * .7; res.text = 'Smashed the crossbar!'; return res; }
    const kStart = kx + (lean || 0) * .22;
    const R = (.72 + gkDef / 180) * (1.18 - .48 * clamp(inp.power, 0, 1.2)) * (1 - (pwr - 50) / 400) * (ctx.dist === 'edge' ? 1.18 : ctx.dist === 'close' ? .82 : 1);
    const d = Math.hypot(fx - kStart, (fh - .3) * .75);
    let save = d < R * .35 ? .9 : .85 / (1 + Math.exp((d - R * .8) / .12));
    if (Math.abs(fx) > .72 && fh > .62) save *= .6;
    save *= 1 - Math.min(.35, Math.abs(bend) * 1.4);
    const goal = rnd() > save;
    res.goal = goal; res.why = goal ? 'goal' : 'saved';
    res.kdive = goal ? kStart + clamp(fx - kStart, -R, R) * .85 : fx;
    res.label = !goal ? 'SAVED!' : Math.abs(fx) > .72 && fh > .62 ? 'TOP BINS!' : Math.abs(bend) > .1 ? 'WHAT A CURLER!' : inp.power > 1.02 ? 'SCREAMER!' : fh < .2 ? 'IN THE CORNER!' : 'GOAL!';
    const side = fx < -.15 ? 'left' : fx > .15 ? 'right' : 'middle';
    res.text = goal ? (Math.abs(fx - kStart) > R ? 'Keeper had no chance. ' : 'Keeper got a touch, not enough. ') + 'Into the ' + (fh > .62 ? 'top ' : fh < .25 ? 'bottom ' : '') + side + '.' : (lean && Math.sign(fx - kx) === lean ? 'He guessed right and stretched to save.' : 'Too close to the keeper. Saved.');
    return res;
  }
  function chanceBase(c, shooter, gkDef) { return clamp((c.q || .45) * .7 + ((shooter ? shooter.a[0] : 50) - gkDef) / 250 + .05 + (c.hot ? .03 : 0), .08, .65); }
  const SHOT_K = .15, SHOT_G = { perfect: .08, good: .03, poor: -.06 }, OFF_FRAME_P = .04;
  function shotCapped(inp, shooter, gkDef, kx, lean, ctx, base) {
    ctx = ctx || { lane: 0, dist: 'box' };
    const bend = clamp(inp.curve || 0, -.35, .35), fx = inp.gx + bend * .2, fh = Math.max(0, inp.gh);
    const top = Math.abs(fx) > .72 && fh > .62, offFrame = Math.abs(fx) > 1.02 || fh > 1.04 || inp.power < .22;
    const kStart = kx + (lean || 0) * .22, d = Math.hypot(fx - kStart, (fh - .3) * .75);
    let s;
    if (offFrame) s = -1;
    else { const pl = clamp((d - .35) / .5, -1, 1), pw = inp.power < .35 ? -1 : inp.power > 1.15 ? -.6 : inp.power >= .55 && inp.power <= 1.02 ? .6 : .1; s = clamp(pl * .6 + pw * .3 + (top ? .3 : 0) + (Math.abs(bend) > .1 ? .15 : 0) - (ctx.dist === 'edge' && inp.power < .7 ? .3 : 0), -1, 1); }
    // capped dice roll (DESIGN.md §8.6a): the grade term sits outside s so good aim can't clip it away;
    // a chip beats a keeper who has committed; aimed off frame only goes in as a deflection
    if (!offFrame && inp.type === 'chip' && lean) s = clamp(s + .35, -1, 1);
    const g = (SHOT_G[inp.grade] || 0) * (inp.type === 'power' ? 1.5 : 1);
    const p = offFrame ? OFF_FRAME_P : clamp(base + SHOT_K * s + g, .03, .85), goal = rnd() < p;
    const res = { s, p, base, goal, power: inp.power, bend, kx, grade: inp.grade || null, type: inp.type || 'normal', xg: { before: base, after: p }, deflected: goal && offFrame };
    if (goal) {
      res.fx = clamp(fx, -.93, .93); res.fh = clamp(fh, .05, .93); res.why = 'goal'; res.kdive = kStart + clamp(res.fx - kStart, -.6, .6) * .8;
      res.tier = !offFrame && top && s >= .75 && (inp.grade === 'perfect' || inp.grade == null) ? 'worldie' : 'goal';
      res.label = offFrame ? 'DEFLECTED IN!' : res.tier === 'worldie' ? 'WORLDIE!' : top ? 'TOP BINS!' : inp.type === 'chip' ? 'DINKED IT!' : inp.type === 'power' ? 'ROCKET!' : Math.abs(bend) > .1 ? 'WHAT A CURLER!' : inp.power > 1.02 ? 'SCREAMER!' : fh < .2 ? 'IN THE CORNER!' : 'GOAL!';
      res.text = (offFrame ? 'It was going wide... a defender sticks out a leg and it loops in! ' : Math.abs(res.fx - kStart) > .6 ? 'Keeper had no chance. ' : 'Keeper got a touch, not enough. ') + 'Into the ' + (res.fh > .62 ? 'top ' : res.fh < .25 ? 'bottom ' : '') + (res.fx < -.15 ? 'left' : res.fx > .15 ? 'right' : 'middle') + '.';
    }
    else {
      res.fx = fx; res.fh = fh;
      if (inp.power < .22) { res.why = 'weak'; res.text = 'Barely hit it. The keeper gathers.'; res.kdive = fx; }
      else if (ctx.dist === 'edge' && fh < .3 && inp.power < .8 && rnd() < .3) { res.why = 'blocked'; res.text = 'Charged down by a defender.'; res.kdive = kx; }
      else if (Math.abs(fx) > 1.02) { res.why = 'wide'; res.text = 'Dragged it wide.'; res.kdive = kx + Math.sign(fx) * .3; }
      else if (fh > 1.04) { res.why = 'over'; res.text = 'Blazed it over the bar.'; res.kdive = kx; }
      else if (Math.abs(fx) > .85 && rnd() < .4) { res.why = 'post'; res.fx = Math.sign(fx) * 1.0; res.text = 'CLANG! Off the post!'; res.kdive = fx * .8; }
      else if (fh > .88 && rnd() < .35) { res.why = 'bar'; res.fh = 1.0; res.text = 'Rattled the crossbar!'; res.kdive = fx * .7; }
      else { res.why = 'saved'; res.kdive = fx; res.text = d > .6 ? 'Full stretch. What a save.' : 'Too close to the keeper. Saved.'; }
      res.tier = ['post', 'bar'].includes(res.why) ? 'post' : res.why === 'saved' ? 'saved' : 'miss';
    }
    return res;
  }

  function shootEstimate(shooter, gkDef) {
    let tot = 0;
    for (const k in ZONES) { const z = ZONES[k]; const save = ((z.side === 'C' ? .2 : .4) * z.save[0] + (z.side === 'C' ? .8 : .6) * z.save[1]) * .95 * (1 + (gkDef - (shooter ? shooter.a[0] : 50)) / 160); tot += (1 - clamp(save, .02, .95)) * (z.top ? .55 : .72); }
    return clamp(tot / 5, .05, .9);
  }
  function chanceInfo(m) {
    const c = m.pending, us = m.userHome ? 0 : 1, info = sideInfo(m, us);
    const shooter = playerById(c.shooter), mate = weightedScorer(info, c.shooter);
    const opp = clubById(m.userHome ? m.awayId : m.homeId), gk = keeperOf(opp, opp._lu);
    const gkDef = gk ? Math.round((gk.a[2] + gk.a[3]) / 2) : 50;
    const passOdds = clamp(.12 + ((shooter ? shooter.a[4] : 50) - 50) / 180 + ((mate ? mate.a[0] : 50) - gkDef) / 160 + c.q * .3, .06, .6);
    return { shooter, mate, gk, gkDef, shootOdds: shootEstimate(shooter, gkDef), passOdds };
  }

  // ---------- match ----------
  const PHASES = 30;
  function newMatch(homeId, awayId) {
    const userHome = homeId === S.clubId;
    const opp = ensureAI(clubById(userHome ? awayId : homeId));
    opp._lu = autoLineup(opp, opp.formation); opp._luForm = opp.formation;
    const pv = preview(opp.id, null, null, null, userHome);
    const r = rnd() + (pv.expCh - 1.5) * .25;
    const n = r < .5 ? 1 : r < .86 ? 2 : 3;
    const pool = shuffle([3,4,5,6,7,8,9,10,11,12,13,16,17,18,19,20,21,22,23,24,25,26,27,28]).slice(0, n).sort((a, b) => a - b);
    const M = {
      homeId, awayId, userHome, phase: 0, score: [0, 0], events: [], mom: [],
      stats: { poss: [0, 0], shots: [0, 0], sot: [0, 0], corners: [0, 0], fouls: [0, 0] },
      shouts: 2, shoutMods: { A: 0, M: 0, D: 0 }, subs: 5, defOn: !!S.defMoments, lineup: S.lineup.slice(), done: false, pending: null,
      chanceAt: [], chancesTaken: 0, halfDone: false,
    };
    M.chanceAt = pool; M.chanceTotal = n;
    const derby = S.league.rival === opp.id, gap = Math.abs(teamOvr(userClub(), S.lineup) - teamOvr(opp, opp._lu));
    M.derby = derby; M.stopsAllowed = clamp(5 + (derby ? 1 : 0) - (gap > 12 ? 1 : 0) + (S.league.tier === 0 ? 1 : 0), 4, 7);
    M.stops = 0; M.lastStop = -9; M.mods = []; M.decisions = []; M.yellows = {}; M.readPhase = S.coach.bg === 'analyst' ? ri(6, 20) : -1; M.flavourDone = false;
    return M;
  }
  function sides(m) {
    const opp = clubById(m.userHome ? m.awayId : m.homeId);
    const u = strength(userClub(), m.lineup, S.formation, S.tactics);
    u.A += m.shoutMods.A; u.M += m.shoutMods.M; u.D += m.shoutMods.D;
    (m.mods || []).forEach(md => { if (m.phase < md.until) { u.A += md.A || 0; u.M += md.M || 0; u.D += md.D || 0; } });
    const tb = S.coach.stats.tactics * .12; u.A += tb; u.D += tb;
    if (S.tactics.press === 2 && m.phase / PHASES > .6) { u.M -= 1.2; u.D -= 1; }
    const o = aiStrength(opp, m);
    applyCounters(m, opp, u, o);
    applyConditions(m, u, o);
    const home = m.userHome ? u : o, away = m.userHome ? o : u;
    home.A += 1.2; home.M += 1; home.D += 1.2;
    return [home, away];
  }
  // ---------- countermeasures (DESIGN.md §9.5): right = an edge, wrong = a small cost ----------
  const COUNTERS = {
    mark: { label: 'Double-mark their star', beats: 'threat', right: { oA: -1 }, wrong: { M: -.5 }, note: 'Their best player gets fewer chances' },
    inside: { label: 'Show them inside', beats: ['wide'], right: { oA: -1.5 }, wrong: { D: -.5 }, note: 'Beats teams that go wide' },
    middle: { label: 'Pack the middle', beats: ['b2b', 'middle'], right: { oM: -1.5 }, wrong: { A: -.5 }, note: 'Beats box-to-box and central play' },
    deep: { label: 'Drop deeper', beats: ['long', 'counter'], right: { oA: -1.5 }, wrong: { A: -.5 }, note: 'Beats long balls and counters' },
    pressup: { label: 'Press their build-up', beats: ['possession', 'lowblock'], right: { M: 1.5 }, wrong: { D: -.5 }, note: 'Beats possession and low blocks' },
    over: { label: 'Play over the press', beats: ['press'], right: { A: 1.5 }, wrong: { M: -.5 }, note: 'Beats a high press' },
    patient: { label: 'Be patient', beats: ['lowblock'], right: { A: 1 }, wrong: { A: -.5 }, note: 'Beats a low block' },
    rest: { label: 'Rest defence', beats: ['counter'], right: { oA: -1.2 }, wrong: { A: -.5 }, note: 'Beats counter-attacks' },
  };
  const maxCounters = () => S.coach.stats.tactics >= 6 ? 3 : 2;
  function counterHit(id, opp, m) {
    const cm = COUNTERS[id]; if (!cm) return 0; if (cm.beats === 'threat') return 1;
    const now = styleNow(opp, m); return cm.beats.includes(now) ? 1 : cm.beats.includes(opp.style[1]) ? .5 : 0;
  }
  function applyCounters(m, opp, u, o) {
    const k = tactScale();
    (m.counters || []).forEach(id => {
      const hit = counterHit(id, opp, m), eff = hit ? COUNTERS[id].right : COUNTERS[id].wrong, mul = (hit || 1) * k;
      for (const [key, v] of Object.entries(eff)) { if (key[0] === 'o') o[key.slice(1)] += v * mul; else u[key] += v * mul; }
    });
  }
  // ---------- scouting: three functions, one allocation bar (DESIGN.md §9.1–9.3) ----------
  const SCOUT_RATINGS = { local: [2, 4, 2], youth: [4, 2, 2], bargain: [2, 2, 4] };   // youth eye, opposition analysis, senior network
  function scoutRatings(sc) { const b = SCOUT_RATINGS[sc.id] || [2, 2, 2], up = .25 * ((sc.stars || 1) - 1); return b.map(v => Math.min(5, v + up)); }
  function scoutAlloc() { return S.scoutAlloc || (S.scoutAlloc = { youth: 30, opp: 40, senior: 30 }); }
  function setScoutAlloc(fn, delta) {   // move 5% into one function, taken from the largest of the others
    const a = scoutAlloc(), keys = ['youth', 'opp', 'senior'];
    const give = keys.filter(k => k !== fn).sort((x, y) => (delta > 0 ? a[y] - a[x] : a[x] - a[y]))[0];
    const d = delta > 0 ? Math.min(delta, a[give]) : -Math.min(-delta, a[fn]);
    a[fn] += d; a[give] -= d; S.report = null; return a;
  }
  function scoutQ(fn) {   // Q = rating/5 × share^0.6, several scouts combine with diminishing returns
    const share = scoutAlloc()[fn] / 100, idx = { youth: 0, opp: 1, senior: 2 }[fn];
    return 1 - [S.scout, S.scout2].filter(Boolean).reduce((acc, sc) => acc * (1 - Math.min(1, scoutRatings(sc)[idx] / 5 * Math.pow(share, .6))), 1);
  }
  const REPORT_TIERS = [[.75, 'Dossier'], [.5, 'Detailed'], [.25, 'Basic'], [0, 'Rumour']];
  // the pre-match report on the next opponent; every item carries a confidence and is wrong that often
  function scoutReport() {
    const fx = weekFixture(); if (!fx) return null;
    const oppId = fx[0] === S.clubId ? fx[1] : fx[0];
    if (S.report && S.report.week === S.week && S.report.oppId === oppId && S.report.season === S.season) return S.report;
    const opp = ensureAI(clubById(oppId)); aiStrength(opp);
    const q = scoutQ('opp'), tier = REPORT_TIERS.find(t => q >= t[0])[1], keys = Object.keys(STYLES);
    const guess = (truth, options, conf) => rnd() < conf ? truth : pick(options.filter(o => o !== truth));
    const fConf = tier === 'Dossier' ? 1 : tier === 'Detailed' ? .95 : tier === 'Basic' ? .85 : .6;
    const sConf = clamp(Math.round((.6 + .38 * q) * 100) / 100, .6, .98);
    const r = { week: S.week, season: S.season, oppId, q, tier, formation: { shown: guess(opp.formation, Object.keys(FORMATIONS), fConf), conf: fConf } };
    r.styles = tier === 'Rumour' ? [] : (tier === 'Basic' ? [0] : [0, 1]).map(i => ({ key: tier === 'Dossier' ? opp.style[i] : guess(opp.style[i], keys, sConf), conf: tier === 'Dossier' ? 1 : sConf }));
    const xi = opp._lu.map(id => opp.players.find(pl => pl.id === id)).filter(Boolean).filter(pl => pl.pos !== 'GK').sort((x, y) => ovr(y) - ovr(x));
    r.threats = xi.slice(0, tier === 'Rumour' ? 1 : tier === 'Basic' ? 2 : 3).map((pl, i) => ({ id: pl.id, rank: i + 1, n: pl.n, pos: pl.pos, ovr: ovr(pl), foot: tier === 'Dossier' ? pl.foot : null }));
    if (tier === 'Detailed' || tier === 'Dossier') { const sp = xi.slice().sort((x, y) => y.a[1] - x.a[1])[0]; r.setPiece = sp ? sp.n : null; }
    if (tier === 'Dossier') r.planB = opp.style[1];
    S.report = r; return r;
  }
  function tactScale() { return clamp(.6 + (S.coach.stats.tactics - 4) / 16 * .8, .6, 1.4); }
  function addMod(m, d, phases, label) { const k = tactScale(); const md = { A: (d.A || 0) * k, M: (d.M || 0) * k, D: (d.D || 0) * k, until: phases ? m.phase + phases : 999, label }; m.mods.push(md); return md; }
  function stopOK(m) { return m.stops < m.stopsAllowed && m.phase - m.lastStop >= 2; }
  function fireStop(m, st) { m.stops++; m.lastStop = m.phase; m.pending = st; return st; }
  function sideInfo(m, s) {
    const us = m.userHome ? 0 : 1;
    if (s === us) return { club: userClub(), ids: m.lineup, slots: FORMATIONS[S.formation] };
    const c = ensureAI(clubById(m.userHome ? m.awayId : m.homeId)); return { club: c, ids: c._lu, slots: FORMATIONS[c.formation] };
  }
  function weightedScorer(info, excludeId) {
    const cands = info.ids.map((id, i) => ({ p: info.club.players.find(x => x.id === id), pos: info.slots[i] })).filter(c => c.p && c.pos !== 'GK' && c.p.id !== excludeId);
    const marked = S.match && S.match.marked || [];
    const wt = c => (c.pos === 'FWD' ? 3 : c.pos === 'MID' ? 1.4 : .3) * (c.p.a[0] / 60) * (marked.includes(c.p.id) ? .65 : 1);
    const tot = cands.reduce((s, c) => s + wt(c), 0); let r = rnd() * tot;
    for (const c of cands) { r -= wt(c); if (r <= 0) return c.p; }
    return cands[0] && cands[0].p;
  }
  const sur = p => p ? p.n.split(' ').slice(-1)[0] : '';
  function pickRole(info, roles, exclude) { const c = info.ids.map((id, i) => ({ p: info.club.players.find(x => x.id === id), pos: info.slots[i] })).filter(x => x.p && roles.includes(x.pos) && (!exclude || x.p.id !== exclude.id)); return c.length ? pick(c).p : null; }
  function play(m, o) { m.plays = m.plays || []; m.plays.unshift({ n: m.plays.length + 1, min: o.min, ...o, y1: ri(30, 120), y2: ri(40, 110), gy: ri(62, 88) }); if (m.plays.length > 40) m.plays.length = 40; }
  function liveShout(m, key) { if ((m.shoutCool || 0) > m.phase) return null; const s = SHOUTS[key]; const md = addMod(m, s, 3, s.label); m.shoutCool = m.phase + 5; m.decisions.push({ min: Math.max(1, m.phase * 3), type: 'liveshout', label: s.label, imp: { A: md.A, M: md.M, D: md.D }, phase: m.phase }); play(m, { min: Math.max(1, m.phase * 3), side: m.userHome ? 0 : 1, kind: 'shoutl', a: s.label }); return md; }
  function queueSub(m, outId, inId) { m.queue = m.queue || []; if (m.subs - m.queue.length <= 0) return false; m.queue.push({ out: outId, in: inId }); return true; }
  function teamTalk(m, tone) { const k = clamp(.6 + (S.coach.stats.manage - 4) / 16 * .8, .6, 1.4); const t = { calm: { A: 0, M: .5, D: 1 }, fired: { A: 2, M: 0, D: -.5 }, demanding: { A: .5, M: 1.5, D: 0 } }[tone] || { A: 0, M: 0, D: 0 }; const md = { A: t.A * k, M: t.M * k, D: t.D * k, until: 999, label: 'Team talk' }; m.mods.push(md); m.decisions.push({ min: 45, type: 'talk', label: { calm: 'Calm team talk', fired: 'Fired-up team talk', demanding: 'Demanding team talk' }[tone], imp: { A: md.A, M: md.M, D: md.D }, phase: m.phase }); return md; }
  function stepMatch(m) {
    if (m.done || m.pending) return m.pending;
    if (m.queue && m.queue.length) { const mn = Math.max(1, m.phase * 3); m.queue.forEach(q => { if (m.lineup.includes(q.out)) sub(m, q.out, q.in, mn); }); m.queue = []; }
    const [H, Aw] = sides(m), st = [H, Aw];
    const possH = 1 / (1 + Math.exp(-(H.M - Aw.M) / 6)), poss = [possH, 1 - possH];
    m.stats.poss[0] += possH; m.stats.poss[1] += 1 - possH;
    const minute = Math.min(90, Math.round((m.phase + 1) * 3));
    const us = m.userHome ? 0 : 1;
    if (Math.floor(minute / 15) > Math.floor((m.phase * 3) / 15) && minute < 90) { const tp = m.stats.poss[0] + m.stats.poss[1] || 1; play(m, { min: minute, side: possH >= .5 ? 0 : 1, kind: 'stats', ph: Math.round(m.stats.poss[0] / tp * 100), sh: m.stats.shots.slice(), sot: m.stats.sot.slice() }); }   // FC-style stats line every 15 minutes
    let momentum = 0, shotThisPhase = false;
    // scripted user chance: one per half
    if (m.chancesTaken < m.chanceAt.length && m.phase === m.chanceAt[m.chancesTaken]) {
      const info = sideInfo(m, us);
      const shooter = weightedScorer(info);
      m.chancesTaken++;
      m.mom.push(us === 0 ? .4 : -.4);
      m.phase++;
      if (shooter) { const hotP = m.hotPlayers && m.hotPlayers[shooter.id]; const r = rnd(), keeper = r < .4 ? 'L' : r < .6 ? 'C' : 'R'; const honest = rnd() < .65; const tell = honest ? keeper : pick(['L', 'C', 'R'].filter(x => x !== keeper)); m.pending = { type: 'chance', minute, shooter: shooter.id, hot: !!hotP, q: clamp(.42 + (st[us].A - st[1 - us].D) / 60, .25, .65), keeper, tell, kx: 0, lean: rnd() < .3 ? (rnd() < .5 ? -1 : 1) : 0 }; { const pc = m.pending; pc.lane = 0; /* every chance is taken from the middle: the shot camera centres the ball */ const dr = rnd(); pc.dist = dr < .25 ? 'close' : dr < .72 ? 'box' : 'edge'; pc.kx = clamp(pc.lane * (pc.dist === 'close' ? .55 : .4) + rf(-.06, .06), -.5, .5); pc.situation = pick(pc.dist === 'close' ? ['cutback', 'rebound', 'through'] : pc.dist === 'box' ? ['through', 'cross', 'dribble'] : ['edge', 'freekick', 'edge']); } const bp = pickRole(info, ['MID', 'DEF'], shooter); play(m, { min: minute, side: us, kind: 'big', a: sur(shooter), b: sur(bp), aId: shooter.id, bId: bp && bp.id }); return m.pending; }
    }
    for (let s = 0; s < 2; s++) {
      const o = 1 - s;
      const shotP = .44 * poss[s] * Math.exp((st[s].A - st[o].D) / 18) * (1 + (m.phase / PHASES) * .22);
      momentum += (s === 0 ? 1 : -1) * shotP;
      if (rnd() < shotP) {
        m.stats.shots[s]++;
        if (rnd() < .35) m.stats.corners[s]++;
        const info = sideInfo(m, s);
        const shooter = weightedScorer(info);
        // user side background shots are weaker: big chances come from the scripted moments
        const conv = (s === us ? .085 : .105) * Math.exp((st[s].A - st[o].D) / 22) * (.8 + .4 * (shooter ? shooter.a[0] / 70 : 1));
        const onT = rnd() < .45; if (onT) m.stats.sot[s]++;
        const passer = pickRole(info, ['MID', 'FWD', 'DEF'], shooter);
        const r2 = rnd(), how = r2 < .14 ? 'corner' : r2 < .22 ? 'freekick' : r2 < .34 ? 'counter' : r2 < .5 ? 'header' : r2 < .66 ? 'long' : 'open';
        if (rnd() < conv && s !== us && m.defOn && (m.defTaken || 0) < 2 && rnd() < .7 && shooter) { m.defTaken = (m.defTaken || 0) + 1; m.mom.push(momentum); m.phase++; m.pending = { type: 'defend', minute, shooter: shooter.id, side: s }; play(m, { min: minute, side: s, kind: 'big', a: sur(shooter), b: sur(passer), aId: shooter.id, bId: passer && passer.id }); return m.pending; }
        if (rnd() < conv) { m.stats.sot[s] = Math.max(m.stats.sot[s], m.score[s] + 1); goal(m, s, shooter, minute); play(m, { min: minute, side: s, kind: 'goal', how, a: sur(shooter), b: sur(passer), aId: shooter && shooter.id, bId: passer && passer.id, foot: shooter && shooter.foot }); }
        else play(m, { min: minute, side: s, kind: onT ? 'save' : 'miss', how, a: sur(shooter), b: sur(passer), aId: shooter && shooter.id, bId: passer && passer.id, foot: shooter && shooter.foot });
        shotThisPhase = true;
      }
      if (rnd() < .2) m.stats.fouls[s]++;
      if (rnd() < .028) { const info = sideInfo(m, s); let p = info.club.players.find(x => x.id === pick(info.ids.filter(Boolean))); const hh = info.ids.map(id => info.club.players.find(x => x.id === id)).find(x => x && x.pers === 'Hothead'); if (hh && rnd() < .5) p = hh; if (p) { if (s === us && m.yellows[p.id] && !m.pending && stopOK(m)) { m.mom.push(momentum); m.phase++; play(m, { min: minute, side: s, kind: 'card', a: sur(p), aId: p.id }); return fireStop(m, { type: 'discipline', minute, pid: p.id }); } if (s === us) m.yellows[p.id] = 1; m.events.unshift({ min: minute, t: 'CARD', side: s, txt: p.n + ' · yellow' }); play(m, { min: minute, side: s, kind: 'card', a: sur(p), aId: p.id }); } }
    }
    m.mom.push(momentum);
    if (!shotThisPhase) { const s = rnd() < possH ? 0 : 1, info = sideInfo(m, s); const a = pickRole(info, ['DEF', 'MID']), b = pickRole(info, ['MID', 'FWD'], a), c = pickRole(sideInfo(m, 1 - s), ['DEF', 'MID']); const k = rnd(), rec = m.mom.slice(-3), push = rec.length === 3 && rec.every(v => Math.sign(v) === Math.sign(rec[0])) && Math.abs(rec[0] + rec[1] + rec[2]) > .9;
      if (push) { const ps = rec[0] > 0 ? 0 : 1, pi = sideInfo(m, ps), pa = pickRole(pi, ['MID', 'FWD']); play(m, { min: minute, side: ps, kind: 'pressure', a: sur(pa), aId: pa && pa.id }); }
      else play(m, { min: minute, side: s, kind: k < .4 ? 'build' : k < .65 ? 'wing' : k < .82 ? 'press' : k < .92 ? 'offside' : 'foul', a: sur(a), b: sur(b), c: sur(c), aId: a && a.id, bId: b && b.id, cId: c && c.id }); }
    // injuries: automatic, no prompt
    if (rnd() < .005) {
      const id = pick(m.lineup.filter(Boolean)), p = playerById(id);
      if (p && p.pos !== 'GK') {
        p.inj = ri(1, 3);
        const bench = userClub().players.filter(x => !m.lineup.includes(x.id) && !x.inj && !(m.subbed || []).includes(x.id)).sort((a, b) => (b.pos === p.pos) - (a.pos === p.pos) || ovr(b) - ovr(a))[0];
        m.events.unshift({ min: minute, t: 'INJ', side: us, txt: p.n + ' injured' }); play(m, { min: minute, side: us, kind: 'inj', a: sur(p) });
        if (!m.pending && m.subs > 0) { m.phase++; m.stops++; m.lastStop = m.phase; m.pending = { type: 'injury', minute, pid: id }; return m.pending; }
        if (bench && m.subs > 0) sub(m, id, bench.id, minute);
      }
    }
    const usS = m.userHome ? 0 : 1;
    if (!m.pending && m.phase > 1 && m.phase < PHASES - 1) {
      const conceded = m.lastOppGoalPhase === m.phase;
      const swing = m.mom.slice(-3).reduce((s2, v) => s2 + v, 0) * (usS === 0 ? 1 : -1) < -.55;
      const close = Math.abs(m.score[0] - m.score[1]) <= 1;
      if (m.phase >= 26 && !m.lateDone && (close || m.decisions.length < 2)) { m.lateDone = true; m.phase++; m.stops++; m.lastStop = m.phase; m.pending = { type: 'late', minute: Math.round(m.phase * 3) }; return m.pending; }
      if (stopOK(m) && (conceded || swing) && (m.shoutStops || 0) < 2) { m.shoutStops = (m.shoutStops || 0) + 1; m.phase++; return fireStop(m, { type: 'shout', minute, why: conceded ? 'conceded' : 'swing' }); }
      if (stopOK(m) && !m.readDone && m.phase >= 5 && m.phase <= 22 && (m.phase === m.readPhase || rnd() < .03 + S.coach.stats.tactics * .004)) { m.readDone = true; m.phase++; return fireStop(m, { type: 'read', minute, flank: pick(['right', 'left']), what: pick(['fullback', 'tired', 'press']) }); }
      if (stopOK(m) && (m.spDone || 0) < 1 && m.stats.corners[usS] > (m.cornersSeen || 0) && rnd() < .35) { m.spDone = (m.spDone || 0) + 1; m.cornersSeen = m.stats.corners[usS]; m.phase++; return fireStop(m, { type: 'setpiece', minute }); }
      if (stopOK(m) && !m.flavourDone && ((S.league.tier === 0 && rnd() < .015) || (S.league.tier === 3 && m.lastGoalPhase === m.phase && rnd() < .35))) { m.flavourDone = true; m.phase++; return fireStop(m, { type: 'flavour', minute, kind: S.league.tier === 3 ? 'var' : pick(['dog', 'flood']) }); }
      m.cornersSeen = m.stats.corners[usS];
    }
    m.phase++;
    if (m.phase === 15 && !m.halfDone) { m.halfDone = true; m.pending = { type: 'half', minute: 45 }; play(m, { min: 45, side: 0, kind: 'ht' }); return m.pending; }
    { const us2 = m.userHome ? 0 : 1; if (m.score[1 - us2] > m.score[us2]) m.trailed = true; }
    if (m.phase >= PHASES) { m.done = true; play(m, { min: 90, side: 0, kind: 'ft' }); }
    return null;
  }
  function goal(m, s, scorer, minute) {
    m.score[s]++; m.lastGoalPhase = m.phase; if (s !== (m.userHome ? 0 : 1)) m.lastOppGoalPhase = m.phase;
    const info = sideInfo(m, s);
    let assist = null;
    if (rnd() < .7) { const others = info.ids.filter(id => id && (!scorer || id !== scorer.id)); assist = info.club.players.find(x => x.id === pick(others)) || null; }
    m.events.unshift({ min: minute, t: 'GOAL', side: s, txt: (scorer ? scorer.n : info.club.short) + (assist ? ' · assist ' + assist.n : ''), pid: scorer && scorer.id });
  }
  function resolveChance(m, mode, zone, power) {
    const info = chanceInfo(m), c = m.pending; m.pending = null;
    const us = m.userHome ? 0 : 1, p = info.shooter;
    m.stats.shots[us]++;
    let res = null;
    const shooterAdj = p && p.pers === 'Showman' ? { ...p, a: [p.a[0] + 5, p.a[1], p.a[2], p.a[3], p.a[4]] } : p;
    const base = chanceBase(c, shooterAdj, info.gkDef);
    if (mode === 'swipe') res = shotCapped(zone, shooterAdj, info.gkDef, c.kx || 0, c.lean || 0, { lane: c.lane || 0, dist: c.dist || 'box' }, base);
    else if (mode === 'auto') { const g = rnd() < base; res = { goal: g, why: g ? 'goal' : 'saved', text: (p ? firstOf(p) : 'He') + ' takes it on himself. ' + (g ? 'In!' : 'Saved.'), base, p: base, s: 0 }; }
    else if (mode === 'shoot') res = shotOutcome2(zone, power, shooterAdj, info.gkDef, c.keeper || 'C');
    else if (mode === 'pass') { const g = rnd() < info.passOdds; res = { goal: g, text: (p ? firstOf(p) : '') + ' squares it to ' + (info.mate ? firstOf(info.mate) : 'a teammate') + '. ' + (g ? 'Tapped in!' : 'The keeper smothers it.'), scorer: info.mate }; }
    else if (!res) { const g = rnd() < base; res = { goal: g, text: (p ? firstOf(p) : 'He') + ' picks his spot. ' + (g ? 'In!' : 'Saved.') }; }
    const scorer = res.scorer || p;
    play(m, { min: c.minute, side: us, kind: res.goal ? 'goal' : ['over', 'wide', 'post', 'bar', 'weak', 'blocked'].includes(res.why) ? 'miss' : 'save', a: sur(scorer), b: mode === 'pass' ? sur(p) : '', aId: scorer && scorer.id, bId: mode === 'pass' && p ? p.id : null, you: mode !== 'auto', zone });
    if (res.goal) { m.stats.sot[us]++; goal(m, us, scorer, c.minute); m.userChanceGoals = (m.userChanceGoals || 0) + 1; }
    else { if (!['over', 'wide', 'post', 'bar'].includes(res.why)) m.stats.sot[us]++; m.events.unshift({ min: c.minute, t: 'MISS', side: us, txt: (scorer ? scorer.n : '') + ' · ' + (res.why === 'over' ? 'off target' : 'saved') }); }
    if (m.phase >= PHASES) m.done = true;
    res.scorerId = scorer && scorer.id;
    if (mode === 'swipe' && p) { m.perfect = m.perfect || {}; m.perfect[p.id] = res.s >= .75 ? (m.perfect[p.id] || 0) + 1 : 0; if (m.perfect[p.id] >= 2) { m.hotPlayers = m.hotPlayers || {}; m.hotPlayers[p.id] = true; res.hot = true; } }
    m.decisions.push({ min: c.minute, type: 'chance', label: mode === 'pass' ? 'Passed the chance' : mode === 'auto' ? 'Auto shot' : 'Took the shot', auto: mode === 'auto', phase: m.phase, swing: res.goal ? 1 : 0, s: res.s });
    return res;
  }
  const firstOf = p => p.fn || p.n.split(' ').slice(-1)[0];
  const LATE = { shut: { label: 'Shut up shop', A: -3, D: 3 }, go: { label: 'Go for it', A: 3, D: -3 }, waste: { label: 'Time-waste', A: -3, M: -1, D: 2.5 }, keeper: { label: 'Keeper up front', A: 6, D: -6 } };
  function stopDefault(st, m) {
    const us = m.userHome ? 0 : 1, diff = m.score[us] - m.score[1 - us];
    return { shout: 'hold', late: diff > 0 ? 'shut' : 'go', read: 'ignore', injury: 'sub', discipline: 'calm', setpiece: 'far', flavour: 'ok', defend: 'stay', chance: 'auto', half: 'resume' }[st.type];
  }
  function bestSub(m, pid) { const p = playerById(pid); return userClub().players.filter(x => !m.lineup.includes(x.id) && !x.inj && !(m.subbed || []).includes(x.id)).sort((a, b) => (b.pos === (p && p.pos)) - (a.pos === (p && p.pos)) || ovr(b) - ovr(a))[0]; }
  function fx(md) { const parts = []; ['A', 'M', 'D'].forEach(k => { const v = Math.round(md[k] * 10) / 10; if (v) parts.push((k === 'A' ? 'attack ' : k === 'M' ? 'control ' : 'defence ') + (v > 0 ? '+' : '') + v); }); return parts.join(', ') || 'no change'; }
  function resolveStop(m, choice, auto) {
    const st = m.pending; m.pending = null; if (!st) return null;
    const us = m.userHome ? 0 : 1; let label = '', imp = null, text = '';
    if (st.type === 'shout') { const s = SHOUTS[choice] || SHOUTS.hold; imp = addMod(m, s, 3, s.label); label = s.label; text = `${s.label}: ${fx(imp)} for 10 minutes.`; }
    else if (st.type === 'late') { const l = LATE[choice] || LATE.go; imp = addMod(m, l, 99, l.label); label = l.label; text = `${l.label}: ${fx(imp)} to the end.`; }
    else if (st.type === 'read') { if (choice === 'yes') { imp = addMod(m, { A: 2.5, D: -1.5 }, 99, 'Exploit the ' + st.flank); label = 'Exploited the ' + st.flank + ' flank'; text = `Targeting the ${st.flank}: ${fx(imp)}.`; } else { label = 'Ignored the read'; text = 'Stick with the plan.'; } }
    else if (st.type === 'injury') {
      const p = playerById(st.pid);
      if (choice === 'play') { imp = addMod(m, { A: -1.2, M: -1.2, D: -1.2 }, 99, 'Carrying a knock'); label = 'Played on injured'; text = `${p ? p.n : 'He'} plays on at 80%.`; }
      else if (choice === 'physio') { if (rnd() < .55) { imp = addMod(m, { A: -2, M: -2, D: -2 }, 1, 'Ten men for a spell'); label = 'Physio check'; text = 'Back on after treatment.'; if (p) p.inj = 0; } else { const b = bestSub(m, st.pid); if (b) sub(m, st.pid, b.id, st.minute); label = 'Physio said no'; text = 'Can\'t continue. Sub made.'; } }
      else { const b = bestSub(m, st.pid); if (b) sub(m, st.pid, b.id, st.minute); label = 'Sub for the injury'; text = b ? `${b.n} on.` : 'No one fit on the bench.'; }
    }
    else if (st.type === 'discipline') {
      const p = playerById(st.pid); let red = false;
      if (choice === 'sub') { const b = bestSub(m, st.pid); if (b) sub(m, st.pid, b.id, st.minute); label = 'Subbed him off'; text = `${p ? p.n : 'He'} off before he sees red.`; }
      else { const calmP = clamp(.4 + (S.coach.stats.manage - 4) / 16 * .45, .4, .85); red = choice === 'calm' ? rnd() > calmP : rnd() < .4; label = choice === 'calm' ? 'Calmed him down' : 'Left him on'; text = red ? `Too late. ${p ? p.n : 'He'} sees red. Down to ten.` : `${p ? p.n : 'He'} keeps his head.`; if (red) { const i = m.lineup.indexOf(st.pid); if (i >= 0) m.lineup[i] = null; m.events.unshift({ min: st.minute, t: 'CARD', side: us, txt: (p ? p.n : '') + ' · RED' }); play(m, { min: st.minute, side: us, kind: 'card', a: p ? sur(p) : '', aId: st.pid }); } }
    }
    else if (st.type === 'setpiece') {
      const [H, A] = sides(m), me = us === 0 ? H : A, them = us === 0 ? A : H;
      const bs = { near: .1, far: .12, short: .07 }[choice] || .1, pG = clamp(bs * Math.exp((me.A - them.D) / 18), .03, .3);
      label = { near: 'Near-post corner', far: 'Back-post corner', short: 'Short corner' }[choice] || 'Corner';
      if (choice === 'short') addMod(m, { A: 1.5 }, 1, 'Short corner');
      const sc = weightedScorer(sideInfo(m, us));
      if (rnd() < pG) { goal(m, us, sc, st.minute); play(m, { min: st.minute, side: us, kind: 'goal', how: 'corner', a: sur(sc), aId: sc && sc.id }); text = `${label}... ${sc ? sc.n : 'We'} SCORES!`; st.goal = true; }
      else { play(m, { min: st.minute, side: us, kind: 'save', how: 'corner', a: sur(sc), aId: sc && sc.id }); text = `${label}... cleared.`; }
    }
    else if (st.type === 'flavour') {
      if (st.kind === 'dog') { m.mom.push(0); label = 'Dog on the pitch'; text = 'Play stops. Momentum resets.'; }
      else if (st.kind === 'flood') { if (choice === 'stop') { imp = addMod(m, { M: 1 }, 2, 'Breather'); label = 'Asked for a stop'; text = 'Lights fixed. Both teams catch their breath.'; } else { label = 'Played on'; text = 'Played on in the gloom.'; } }
      else if (st.kind === 'var') { const lg = m.events.find(e2 => e2.t === 'GOAL'); if (lg && rnd() < .2) { m.score[lg.side]--; m.events.unshift({ min: st.minute, t: 'VAR', side: lg.side, txt: 'Goal chalked off by VAR' }); label = 'VAR: no goal'; text = 'VAR rules it out!'; st.chalk = lg.side; } else { label = 'VAR: goal stands'; text = 'Goal stands.'; } }
    }
    m.decisions.push({ min: st.minute, type: st.type, label, imp: imp ? { A: imp.A, M: imp.M, D: imp.D } : null, auto: !!auto, phase: m.phase, swing: st.goal ? 1 : 0 });
    if (m.phase >= PHASES) m.done = true;
    return { st, label, text };
  }
  function resolveDanger(m, choice, auto) {
    const c = m.pending; m.pending = null;
    const us = m.userHome ? 0 : 1, s = 1 - us, shooter = playerById(c.shooter) || null;
    const gk = keeperOf(userClub(), m.lineup), gkr = gk ? (gk.a[2] + gk.a[3]) / 2 : 50;
    const nm = shooter ? sur(shooter) : 'Their striker';
    let p = clamp(.5 - (gkr - 50) / 200, .25, .65), text = '', saved = false, label = '';
    if (choice === 'foul') { label = 'Took one for the team'; const def = pickRole(sideInfo(m, us), ['DEF', 'MID']); const red = rnd() < .08; text = `${def ? sur(def) : 'Our defender'} hauls him down. ${red ? 'RED CARD.' : 'Yellow card.'} Chance gone.`; saved = true; if (def) { if (red) { const i = m.lineup.indexOf(def.id); if (i >= 0) m.lineup[i] = null; } else m.yellows[def.id] = 1; m.events.unshift({ min: c.minute, t: 'CARD', side: us, txt: def.n + (red ? ' · RED' : ' · yellow') }); } play(m, { min: c.minute, side: us, kind: 'foul', a: nm, c: def ? sur(def) : '', aId: c.shooter, cId: def && def.id }); }
    else { if (choice === 'close') { p -= .10; label = 'Closed him down'; } else { p -= .04; label = 'Stayed on our feet'; } if (choice === 'close' && rnd() < .15) { p = .1; text = 'Clipped him on the way. '; } saved = rnd() > p; m.stats.shots[s]++; m.stats.sot[s]++; if (saved) { text += `${nm} shoots... SAVED! Big stop.`; play(m, { min: c.minute, side: s, kind: 'save', a: nm, aId: c.shooter }); } else { goal(m, s, shooter, c.minute); text += `${nm} finishes it. Goal.`; play(m, { min: c.minute, side: s, kind: 'goal', a: nm, aId: c.shooter }); } }
    m.decisions.push({ min: c.minute, type: 'danger', label, imp: null, auto: !!auto, phase: m.phase, swing: saved ? 1 : -1 });
    if (m.phase >= PHASES) m.done = true;
    return { saved, text, label };
  }

  function resolveDefend(m, dive) {
    const c = m.pending; m.pending = null;
    const us = m.userHome ? 0 : 1, s = 1 - us, shooter = playerById(c.shooter) || null;
    const gk = keeperOf(userClub(), m.lineup), gkr = gk ? (gk.a[2] + gk.a[3]) / 2 : 50;
    const r = rnd(), shotSide = r < .4 ? 'L' : r < .58 ? 'C' : 'R';
    const right = dive === shotSide;
    const saved = right ? rnd() < clamp(.62 + (gkr - 50) / 120, .45, .9) : rnd() < clamp(.06 + (gkr - 50) / 400, .02, .15);
    m.stats.shots[s]++; m.stats.sot[s]++;
    const nm = shooter ? sur(shooter) : 'Their striker', sideW = { L: 'left', C: 'down the middle', R: 'right' };
    let text;
    if (saved) { text = right ? `${nm} went ${sideW[shotSide]}. You read it. SAVED!` : `${nm} went ${sideW[shotSide]}. Wrong way, but a trailing leg keeps it out!`; play(m, { min: c.minute, side: s, kind: 'save', a: nm, aId: c.shooter }); }
    else { goal(m, s, shooter, c.minute); text = `${nm} went ${sideW[shotSide]}. ${right ? 'Right way, too good.' : 'Sent the wrong way.'} Goal.`; play(m, { min: c.minute, side: s, kind: 'goal', a: nm, aId: c.shooter }); }
    if (m.phase >= PHASES) m.done = true;
    return { saved, shotSide, dive, text };
  }
  function shout(m, key) {
    if (m.shouts <= 0) return false;
    const s = SHOUTS[key]; m.shouts--; m.shoutMods = { A: s.A, M: s.M, D: s.D };
    m.events.unshift({ min: Math.max(1, m.phase * 3), t: 'SHOUT', side: m.userHome ? 0 : 1, txt: s.label });
    return true;
  }
  function sub(m, outId, inId, minute) {
    if (m.subs <= 0) return false;
    const i = m.lineup.indexOf(outId); if (i < 0) return false;
    m.lineup[i] = inId; m.subs--;
    m.subbed = m.subbed || []; m.subbed.push(outId);
    m.subIn = m.subIn || []; m.subIn.push(inId);
    const pi = playerById(inId), po = playerById(outId);
    m.events.unshift({ min: minute || Math.max(1, m.phase * 3), t: 'SUB', side: m.userHome ? 0 : 1, txt: pi.n + ' on · ' + po.n + ' off' }); play(m, { min: minute || Math.max(1, m.phase * 3), side: m.userHome ? 0 : 1, kind: 'sub', a: sur(pi), b: sur(po) });
    return true;
  }
  function quickSim(h, a) {
    const H = aiStrength(clubById(h)), A = aiStrength(clubById(a));
    const lh = 1.25 * Math.exp((H.A - A.D) / 16 + (H.M - A.M) / 40), la = 1.0 * Math.exp((A.A - H.D) / 16 + (A.M - H.M) / 40);
    return [poisson(lh), poisson(la)];
  }
  function record(h, a, gh, ga) {
    const t = S.league.table, th = t[h], ta = t[a];
    th.p++; ta.p++; th.gf += gh; th.ga += ga; ta.gf += ga; ta.ga += gh;
    if (gh > ga) { th.w++; ta.l++; th.pts += 3; th.form.push('W'); ta.form.push('L'); }
    else if (gh < ga) { ta.w++; th.l++; ta.pts += 3; th.form.push('L'); ta.form.push('W'); }
    else { th.d++; ta.d++; th.pts++; ta.pts++; th.form.push('D'); ta.form.push('D'); }
    th.form = th.form.slice(-5); ta.form = ta.form.slice(-5);
    if (S.league.tt) { const t = (S.week || 1) <= weeks() / 2 ? 0 : 1, T = S.league.tt[t]; [h, a].forEach(id => { if (!T[id]) T[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; }); tally(T, h, a, gh, ga); }
  }
  function standings() {
    const t = S.league.table;
    return S.league.clubs.map(c => ({ c, ...t[c.id], gd: t[c.id].gf - t[c.id].ga })).sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.c.name.localeCompare(y.c.name));
  }
  function position(id) { return standings().findIndex(r => r.c.id === (id || S.clubId)) + 1; }

  // ---------- career setup ----------
  function begin(opts) {
    setSeed(Date.now() % 1e9);
    S = { v: 3, nextId: 1, nation: opts.nation, currency: { ...(CURRENCIES.find(c => c.code === opts.currency) || CURRENCIES[0]) }, season: 1, history: [], shortlist: [], negotiations: {}, offers: [], prospects: [], seen: {} };
    S.coach = { name: opts.name || 'The Gaffer', born: opts.born || '', age: opts.age || 34, look: opts.look || {}, stats: { tactics: 2, manage: 2, youth: 2, negotiate: 2 }, rep: 4, xp: 0, level: 1, pendingLevel: 0 };
    // flashback club & position
    const highTier = pick([2, 3]);
    const fbClub = pick(clubPool(S.nation, highTier));
    S.coach.flash = { club: fbClub.name, kit: fbClub.c1, kit2: fbClub.c2, tier: highTier, pos: pick(['winger', 'striker', 'midfielder', 'centre-back']), year: 2026 - (S.coach.age - 27) };
    makeStars();
    // the hometown the player picked (one of the nation's three starters)
    const choices = starters(S.nation), home = choices.find(x => x.wid === opts.hometown) || choices[0];
    S.options = NATIONS[S.nation].regionPack ? [home, ...choices.filter(x => x.wid !== home.wid)] : [home];
    return S;
  }
  function makeStars() { const n = nation(), clubName = id => (n.clubs.find(c => c.id === id) || {}).name; S.stars = n.stars.map((s, i) => ({ id: 's' + i, fn: s.first, ln: s.last, nick: s.nick, pos: s.pos, ovr: s.ovr, age: s.age, club: clubName(s.club) })); }
  function pickScout(id) { const sc = SCOUTS.find(x => x.id === id) || SCOUTS[0]; S.scout = { ...sc, stars: 1, xp: 0, job: null }; }
  function previewData(nationId, wid) {
    const key = `${nationId}:${wid}`;
    if (previewCache.has(key)) return previewCache.get(key);
    const info = starters(nationId).find(x => x.wid === wid);
    if (!info) throw new Error(`Unknown starting club ${wid} in ${nationId}`);
    const previousS = S, previousSeed = seed;
    try {
      let h = 2166136261;
      for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
      S = { nation: nationId, nextId: Math.max(1000, h >>> 0) * 100 };
      setSeed(h >>> 0);
      const club = newClub(info, 0, 0), lineup = autoLineup(club, '4-3-3');
      let guard = 0;
      while (guard++ < 30) {
        const rating = stars(club, lineup);
        if (rating === 2) break;
        const delta = rating > 2 ? -1 : 1;
        club.players.forEach(p => { p.a = p.a.map(v => clamp(v + delta, 15, 97)); });
      }
      club.players.forEach(p => { p.pot = Math.max(p.pot, ovr(p)); p.wage = wageFor(p); });
      const average = ps => Math.round(ps.reduce((sum, p) => sum + ovr(p), 0) / Math.max(1, ps.length));
      const best = (pos, count) => club.players.filter(p => p.pos === pos).sort((a, b) => ovr(b) - ovr(a)).slice(0, count);
      const back = best('DEF', 4), mids = best('MID', 4), forwards = best('FWD', 3);
      const starsPreview = [forwards[0], mids[0], back[0]].filter(Boolean).map(p => ({ ...p, a: p.a.slice() }));
      const data = {
        club: { ...club, players: club.players.map(p => ({ ...p, a: p.a.slice() })) },
        stats: { attack: average(forwards), midfield: average(mids), defense: average(back.concat(best('GK', 1))), overall: teamOvr(club, lineup) },
        stars: starsPreview,
        nextId: S.nextId,
      };
      previewCache.set(key, data);
      return data;
    } finally {
      S = previousS;
      seed = previousSeed;
    }
  }
  function clubPreview(nationId, wid) {
    const data = previewData(nationId, wid);
    return { club: { ...data.club, players: [] }, stats: { ...data.stats }, stars: data.stars.map(p => ({ ...p, a: p.a.slice() })) };
  }
  function chooseClub(idx) {
    const info = S.options[idx];
    const preview = previewData(S.nation, info.wid);
    S.nextId = Math.max(S.nextId || 1, preview.nextId);
    const uc = { ...preview.club, id: 'c' + nid(), players: preview.club.players.map(p => ({ ...p })) };
    uc.players.forEach(p => { p.club = uc.id; });
    if (info.starter) { uc.palette = info.starter.palette; uc.ground = info.starter.ground; uc.rivalWid = info.starter.rival; uc.board = info.starter.board; }
    else uc.palette = paletteFor(uc);
    S.clubId = uc.id;
    S.league = buildLeague(0, uc);
    S.formation = '4-3-3'; S.tactics = { press: 1, width: 1, tempo: 1 }; S.training = 'balanced';
    S.lineup = autoLineup(uc, S.formation);
    // the previous manager lasted 8 games: simulate them, the club sits near the bottom
    const prev = 8;
    const others = [];
    for (let w = 0; w < prev; w++) S.league.fixtures[w].forEach(([h, a]) => { if (h !== S.clubId && a !== S.clubId) others.push([h, a, ...quickSim(h, a)]); });
    let userRes = shuffle(['W', 'D', 'D', 'L', 'L', 'L', 'L', 'L']);
    for (let attempt = 0; attempt < 8; attempt++) {
      S.league.clubs.forEach(c => S.league.table[c.id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] });
      others.forEach(([h, a, x, y]) => record(h, a, x, y));
      for (let w = 0; w < prev; w++) {
        const fx = S.league.fixtures[w].find(([h, a]) => h === S.clubId || a === S.clubId); if (!fx) continue;
        const [h, a] = fx, uh = h === S.clubId, r = userRes[w];
        let x, y;
        if (r === 'W') { x = 1 + (w % 2); y = x - 1; } else if (r === 'L') { y = 1 + (w % 3 === 0 ? 1 : 0); x = y - 1; } else { x = y = w % 2; }
        record(h, a, uh ? x : y, uh ? y : x);
      }
      if (position() >= safeLine()) break;
      const i = userRes.findIndex(r => r !== 'L'); if (i >= 0) userRes[i] = 'L';
    }
    S.week = prev + 1;
    S.startWeek = S.week;
    startSeasonCommon(true);
    S.started = true;
    return uc;
  }
  function startSeasonCommon(midSeason) {
    if (!midSeason) S.seasonLog = [];
    const uc = userClub(), T = TIER[S.league.tier];
    S.budget = roundMoney(T.budget * (1 + Math.max(0, uc.q) * .1));
    S.scoutFund = roundMoney((S.scoutFund || 0) + T.budget * .15);
    S.wageCap = Math.round(wageBill(uc) + T.wageRoom);
    if (!midSeason) { S.week = 1; S.startWeek = 1; }
    S.lineup = autoLineup(uc, S.formation || '4-3-3');
    S.match = null; S.lastResult = null; S.seasonOver = false; S.sacked = false;
    S.cal = buildCalendar(); S.calIdx = midSeason ? Math.max(0, S.cal.findIndex(e => e.md === S.week)) : 0; S.windows = windowsCal(); S.po = null; S.titleWon = null; S.friendlies = [];
    const ranks = S.league.clubs.map(c => ({ id: c.id, s: c.id === S.clubId ? sum(strength(c, S.lineup, S.formation, S.tactics)) : sum(aiStrength(c)) })).sort((a, b) => b.s - a.s);
    const exp = ranks.findIndex(r => r.id === S.clubId) + 1;
    const target = midSeason ? safeLine() : exp <= 2 ? 2 : exp <= 6 ? 6 : exp <= 10 ? 10 : safeLine();
    S.board = { conf: midSeason ? 55 : 65, target };
    S.board.label = target === 2 ? 'Win promotion' : target === safeLine() ? 'Stay out of the ' + zoneWord() : 'Finish top ' + target;
    const w1 = wk(midSeason ? 16 : 12), w2 = wk(23), nn = leagueN();
    S.board.goals = [
      { id: 'g1', week: w1, kind: 'pos', n: Math.min(nn - 1, target + 2), text: 'Be ' + ord(Math.min(nn - 1, target + 2)) + ' or higher by week ' + w1, penalty: 'Board confidence −25%' },
      { id: 'g2', week: w2, kind: 'pos', n: Math.min(nn - 2, target + 1), text: 'Be ' + ord(Math.min(nn - 2, target + 1)) + ' or higher by week ' + w2, penalty: 'Board confidence −25%' },
      { id: 'gs', week: weeks(), kind: 'pos', n: target, text: S.board.label + ' by the end of the season', penalty: 'You get sacked', season: true },
    ];
    S.market = genMarket();
    S.negotiations = {}; S.offers = [];
  }
  function wageBill(c) { return c.players.reduce((s, p) => s + (p.loan ? Math.round(p.wage / 2) : p.wage), 0); }
  function wageRoom() { return S.wageCap - wageBill(userClub()); }
  // ---------- season calendar (DESIGN.md §10) ----------
  // One turn = one week. The league's matchdays (S.week) are laid out over the nation's real months, with
  // pre-season, international breaks and (Colombia) playoffs between them. S.cal[S.calIdx] is "this week".
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthsIn = (from, to) => { const out = []; for (let m = +from; ; m = m % 12 + 1) { out.push(m); if (m === +to) break; } return out; };
  const spread = (n, k) => Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
  const calCfg = () => NATIONS[S.nation].calendar;
  const twoTourn = () => calCfg().model === 'two-tournaments';
  function buildCalendar() {
    const cal = calCfg(), N = weeks(), out = [], breaks = (cal.internationalBreaks || []).map(Number);
    const add = (month, phase, x) => out.push({ i: out.length, month, phase, ...(x || {}) });
    const pre = cal.preseason ? monthsIn(cal.preseason.from, cal.preseason.to) : [1], preN = Math.max(2, pre.length * 2);
    for (let i = 0; i < preN; i++) add(pre[Math.min(pre.length - 1, i >> 1)], 'pre', i >= preN - Math.min(3, preN) ? { friendly: true } : null);   // the last pre-season weeks are friendlies
    const league = (months, from, to) => { const counts = spread(to - from + 1, months.length); let md = from; months.forEach((mo, k) => { for (let j = 0; j < counts[k]; j++) add(mo, 'league', { md: md++ }); if (breaks.includes(mo)) add(mo, 'break'); }); };
    if (twoTourn()) {
      const half = N / 2;
      cal.tournaments.forEach((t, ti) => { const ms = monthsIn(t.from, t.to); league(ms.slice(0, -1), ti * half + 1, (ti + 1) * half); for (let r = 1; r <= 8; r++) add(ms[ms.length - 1], 'po', { tourn: ti, poRound: r }); });
    } else league(monthsIn(cal.league.from, cal.league.to), 1, N);
    return out;
  }
  function windowsCal() {
    return (calCfg().windows || []).map(w => { const ms = monthsIn(w.from, w.to), idx = S.cal.map((e, i) => ms.includes(e.month) ? i : -1).filter(i => i >= 0); return idx.length ? [idx[0], idx[idx.length - 1]] : null; }).filter(Boolean);
  }
  function ensureCal() {   // saves from before the calendar get one, positioned at the current matchday
    if (S && S.league && !S.cal) { S.cal = buildCalendar(); const k = S.cal.findIndex(e => e.md === S.week); S.calIdx = k >= 0 ? k : 0; S.windows = windowsCal(); }
  }
  function calNow() { ensureCal(); return S.cal ? S.cal[S.calIdx] || null : null; }
  function calLabel(e) {
    e = e || calNow(); if (!e) return '';
    const mo = MONTHS[e.month - 1];
    if (e.phase === 'pre') return 'Pre-season · ' + mo;
    if (e.phase === 'break') return 'International break · ' + mo;
    if (e.phase === 'po') return (calCfg().tournaments[e.tourn].name) + ' playoffs · ' + mo;
    return mo + ' · Matchday ' + e.md + '/' + weeks();
  }
  function windowInfo() {
    ensureCal(); const i = S.calIdx || 0;
    for (const [a, b] of S.windows || []) { if (i >= a && i <= b) return { open: true, left: b - i + 1, closes: b }; if (i < a) return { open: false, opens: a - i }; }
    return { open: false, opens: null };
  }
  // ---------- Colombia: two short tournaments, each ending in cuadrangulares and a two-legged final ----------
  function tournTable(t) {
    const tt = (S.league.tt || [])[t] || {}, z = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    return S.league.clubs.map(c => { const r = tt[c.id] || z; return { c, ...r, gd: r.gf - r.ga }; }).sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.c.name.localeCompare(y.c.name));
  }
  const tally = (T, h, a, x, y) => { const H = T[h], A = T[a]; H.p++; A.p++; H.gf += x; H.ga += y; A.gf += y; A.ga += x; if (x > y) { H.w++; H.pts += 3; A.l++; } else if (x < y) { A.w++; A.pts += 3; H.l++; } else { H.d++; A.d++; H.pts++; A.pts++; } };
  function setupPlayoffs(t) {
    const top = tournTable(t).slice(0, 8).map(r => r.c.id), A = [top[0], top[3], top[4], top[7]], B = [top[1], top[2], top[5], top[6]];
    const gA = fixtures(A), gB = fixtures(B), table = {};
    [...A, ...B].forEach(id => table[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
    S.po = { tourn: t, groups: [A, B], rounds: gA.map((r, i) => r.concat(gB[i])), table, final: null, legs: [], champion: null };
  }
  const poWinner = g => S.po.groups[g].slice().sort((x, y) => { const a = S.po.table[x], b = S.po.table[y]; return b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf; })[0];
  function poFixtures(e) {
    if (!S.po || S.po.tourn !== e.tourn) return [];
    if (e.poRound <= 6) return S.po.rounds[e.poRound - 1] || [];
    if (!S.po.final) S.po.final = [poWinner(0), poWinner(1)];
    return [e.poRound === 7 ? S.po.final : [S.po.final[1], S.po.final[0]]];
  }
  function poRecord(e, h, a, x, y) {
    if (e.poRound <= 6) return tally(S.po.table, h, a, x, y);
    S.po.legs.push([h, a, x, y]);
    if (e.poRound === 8) {
      const [f0, f1] = S.po.final; let g0 = 0, g1 = 0;
      S.po.legs.forEach(([hh, , xx, yy]) => { if (hh === f0) { g0 += xx; g1 += yy; } else { g0 += yy; g1 += xx; } });
      S.po.champion = g0 > g1 ? f0 : g1 > g0 ? f1 : (rnd() < .5 ? f0 : f1); S.po.agg = [g0, g1];
      const name = calCfg().tournaments[e.tourn].name;
      (S.titles = S.titles || []).push({ season: S.season, tier: tierName(), name, club: clubById(S.po.champion).name, mine: S.po.champion === S.clubId });
      if (S.po.champion === S.clubId) { S.coach.rep = clamp(S.coach.rep + 6, 0, 100); gainXp(150); S.titleWon = name; }
    }
  }
  // ---------- the week without a match of yours: pre-season, breaks, playoffs you're not in ----------
  function friendly() {
    const opp = pick(S.league.clubs.filter(c => c.id !== S.clubId)), [x, y] = quickSim(S.clubId, opp.id), uc = userClub();
    uc.familiar = Math.min(12, (uc.familiar || 0) + .6);
    const f = { week: S.calIdx, opp: opp.name, code: opp.short, gf: x, ga: y }; (S.friendlies = S.friendlies || []).push(f); return f;
  }
  function youthReport() {   // first week of every month: the youth share of the scouting department reports in
    if (!S.scout || scoutAlloc().youth <= 0) return 0;
    const Qy = scoutQ('youth'), k = Qy > .5 ? 2 : 1, T = TIER[S.league.tier], found = [];
    for (let i = 0; i < k; i++) {
      const p = genPlayer(T.base - 5 + Qy * 6 + rf(-2, 2), pick(['DEF', 'MID', 'FWD', 'MID', 'GK']), ri(15, 18));
      p.pot = clamp(p.pot + Math.round(Qy * ri(4, 10)), ovr(p), 94); p.club = 'free'; p.con = 0; p.scouted = true; p.youthReport = true;
      p.foundWeek = S.week; p.foundSeason = S.season; p.brief = 'Youth report'; found.push(p);
    }
    S.prospects = found.concat(S.prospects || []).slice(0, 18);
    S.market = found.map(p => ({ pid: p.id, type: 'free' })).concat(S.market || []);
    S.known = S.known || {}; found.forEach(p => { S.known[p.id] = true; });
    S.youthNew = found.map(p => p.id); return k;
  }
  function advanceCal() {   // weekly upkeep, then step to the next week and fire its events
    const ev = [], uc = userClub(), g = uc.ground && uc.ground.effect;
    scoutTick(); aiOffers(); negotiationsTick();
    if (g && g.weeklySponsor) S.budget = roundMoney(S.budget + TIER[S.league.tier].budget * .004 * g.weeklySponsor);   // Wando: sea-farm money
    S.calIdx++;
    if (S.calIdx >= S.cal.length) { S.seasonOver = true; S.weekEvents = ev; return ev; }
    const e = S.cal[S.calIdx], prev = S.cal[S.calIdx - 1];
    if (S.windows.some(([a]) => a === S.calIdx)) { S.market = genMarket(); S.negotiations = {}; ev.push({ k: 'window', t: 'Transfer window open' }); }
    if (S.windows.some(([a, b]) => b === S.calIdx && a !== b)) ev.push({ k: 'deadline', t: 'Deadline week: the window shuts after this week' });
    if (prev && prev.month !== e.month) { const n = youthReport(); if (n) ev.push({ k: 'youth', t: `Youth report: ${n} ${n === 1 ? 'prospect' : 'prospects'}` }); }
    if (e.phase === 'po' && e.poRound === 1) { setupPlayoffs(e.tourn); const inIt = S.po.groups.some(gr => gr.includes(S.clubId)); ev.push({ k: 'po', t: `${calCfg().tournaments[e.tourn].name} playoffs: ${inIt ? "you're in the cuadrangulares" : 'you missed the top eight'}` }); }
    if (e.phase === 'break') ev.push({ k: 'break', t: 'International break: no league match, the squad rests' });
    S.weekEvents = ev; return ev;
  }
  function advanceWeek() {
    const e = calNow(); if (!e || S.seasonOver || weekFixture()) return null;
    const uc = userClub(), out = { e };
    if (e.md) { S.league.fixtures[e.md - 1].forEach(([h, a]) => { const [x, y] = quickSim(h, a); record(h, a, x, y); }); S.week++; }
    else if (e.phase === 'po') poFixtures(e).forEach(([h, a]) => { const [x, y] = quickSim(h, a); poRecord(e, h, a, x, y); });
    else uc.players.forEach(p => { p.fit = clamp(p.fit + (e.phase === 'break' ? 15 : 10), 0, 100); if (p.inj) p.inj--; });
    if (!e.md) uc.players.forEach(p => develop(p, false, true));   // a week of training with no match
    else uc.players.forEach(p => develop(p, false));
    if (e.friendly) out.friendly = friendly();
    out.events = advanceCal(); return out;
  }
  function simToNext() {   // like FC career mode's "sim to next event": stops at your next match or anything worth seeing
    const log = []; let n = 0;
    while (n++ < 60) { const r = advanceWeek(); if (!r) break; log.push(r); if (S.seasonOver || weekFixture() || (r.events || []).some(ev => ev.k !== 'break')) break; }
    return log;
  }
  // ---------- weather and hometown traits, by month and venue (DESIGN.md §10.3, §11.3) ----------
  function worldClub(c) { return c && c.wid ? NATIONS[S.nation].clubs.find(x => x.id === c.wid) : null; }
  function conditions(m) {
    const e = calNow(), mo = e ? e.month : 6, home = clubById(m.homeId), hw = worldClub(home), out = [];
    (calCfg().weather || []).forEach(w => {
      const inMonth = !w.months || w.months.map(Number).includes(mo), tierOk = !w.tiers || w.tiers.includes(S.league.tier), regionOk = !w.regions || (hw && w.regions.includes(hw.region));
      if (!inMonth || !tierOk || !regionOk) return;
      if (w.kind === 'altitude') { if (hw && (hw.altitudeM || 0) >= w.minAltitudeM) out.push({ k: 'altitude', t: `Altitude: ${hw.altitudeM.toLocaleString('en')} m`, awayLate: -1.2 }); return; }
      const fx = { snow: { t: 'Snow on the pitch', A: -.6 }, hwangsa: { t: 'Yellow dust in the air', M: -.6 }, jangma: { t: 'Monsoon rain', A: -.5 }, heat: { t: 'Summer heat', late: -.5 }, rainySeason: { t: 'Rainy season', A: -.4 }, caribbeanHeat: { t: 'Caribbean heat', late: -.5 }, midnightSun: { t: 'Midnight sun kick-off' }, artificialTurf: { t: 'Artificial turf' }, typhoon: { t: 'Typhoon season winds', A: -.3 } }[w.kind];
      if (fx && (w.kind !== 'typhoon' || !w.coastalOnly || rnd() < .35)) out.push({ k: w.kind, ...fx });
    });
    return out;
  }
  function applyConditions(m, u, o) {
    const home = m.userHome, late = m.phase >= 20, hs = home ? u : o, as = home ? o : u;
    (m.cond || []).forEach(c => { ['A', 'M', 'D'].forEach(k => { if (c[k]) { u[k] += c[k]; o[k] += c[k]; } }); if (c.late && late) { u.M += c.late; u.D += c.late; o.M += c.late; o.D += c.late; } if (c.awayLate && late) { as.M += c.awayLate; as.D += c.awayLate; } });
    const uc = userClub(), g = uc.ground && uc.ground.effect, e = calNow(), mo = e ? e.month : 0;
    if (!g || !home || (g.months && !g.months.includes(mo))) return;   // traits are about your own ground
    if (g.longBallAccuracy) { o.A -= .6; u.A -= .3; }                             // Svolvær: Vestfjord wind (home side used to it)
    if (g.awayStaminaLate && late) { o.M -= 1; o.D -= 1; }                        // Hammerfest polar light, Mompox river heat
    if (g.homeBoost) { u.A += g.homeBoost * 25; u.M += g.homeBoost * 25; u.D += g.homeBoost * 25; }   // Røros crowd, Uljin crab festival
    if (g.tempoEarlySeason && S.week <= 6) { u.A -= .5; o.A -= .5; }              // Røros: frost plateau
    if (g.awayTravelFatigue) { const k = g.awayTravelFatigue * 13; o.A -= k; o.M -= k; o.D -= k; }   // Leticia, Ulleung: the trip in
    if (g.stormPostponeChance && m.storm) { u.A -= 1; o.A -= 1; }                 // Ulleung: a storm over the harbour
  }
  function zoneRules() {
    const cal = calCfg(), N = leagueN(), pr = cal.promotion || {}, rl = cal.relegation || {};
    const relPo = rl.playoff == null ? [] : [].concat(rl.playoff);
    return { autoUp: pr.auto || 2, poUp: pr.playoff || null, autoDown: rl.auto || 2, relPo, zone: (rl.auto || 2) + relPo.length, N };
  }
  const windowOpen = () => windowInfo().open;

  // ---------- scouting ----------
  const scoutAt = slot => slot === 1 ? S.scout2 : S.scout;
  // scouting trips go anywhere; distance sets the cost and the time
  const CONTINENT = { norway: 'Europe', england: 'Europe', spain: 'Europe', germany: 'Europe', italy: 'Europe', france: 'Europe', netherlands: 'Europe', iberia: 'Europe', nordic: 'Europe', korea: 'Asia', japan: 'Asia', colombia: 'South America', brazil: 'South America', argentina: 'South America', usa: 'North America', mexico: 'North America', nigeria: 'Africa', australia: 'Oceania' };
  const continentOf = id => CONTINENT[id] || 'Other';
  const tripReach = region => !region || region === S.nation ? 0 : continentOf(region) === continentOf(S.nation) ? 1 : 2;   // 0 home, 1 same continent, 2 further
  function scoutWeeks(region, slot) { const sc = scoutAt(slot) || S.scout, r = tripReach(region); return (sc.stars >= 2 ? 1 : 2) + (r === 2 && sc.stars >= 3 ? 1 : r); }
  function tripCost(region) { const ge = userClub() && userClub().ground && userClub().ground.effect, r = tripReach(region); return r ? roundMoney(TIER[S.league.tier].budget * (r === 1 ? .05 : .08) * (ge && ge.ownTravelCost || 1)) : 0; }
  function topUpScoutFund() { const amt = roundMoney(S.budget * .1); if (amt <= 0) return { ok: false, msg: 'No transfer budget to move' }; S.budget = roundMoney(S.budget - amt); S.scoutFund = roundMoney((S.scoutFund || 0) + amt); S.fundIn = roundMoney((S.fundIn || 0) + amt); S.fundStep = amt; return { ok: true, msg: '+' + fmtM(amt) + ' to the scout fund' }; }
  // take back what you moved in: only money you topped up, never the club's own scouting grant
  function scoutFundBack() {
    const amt = roundMoney(Math.min(S.fundIn || 0, S.scoutFund || 0, S.fundStep || Infinity));
    if (amt <= 0) return { ok: false, msg: 'Nothing you moved in is left to take back' };
    S.scoutFund = roundMoney(S.scoutFund - amt); S.fundIn = roundMoney(Math.max(0, (S.fundIn || 0) - amt)); S.budget = roundMoney(S.budget + amt);
    return { ok: true, amt, msg: fmtM(amt) + ' moved back to the transfer budget' };
  }
  const fundBackAmt = () => roundMoney(Math.min(S.fundIn || 0, S.scoutFund || 0, S.fundStep || Infinity));
  function regionOpen() { return true; }   // every country is open; distance is the price
  function unlockScout2() { if (S.scout2 || S.coach.rep < SCOUT2_REP) return false; const b = SCOUTS[(S.scout.id === 'bargain' ? 0 : 2)]; S.scout2 = { ...b, name: 'Marta Quintana', stars: 3, xp: 5, job: null }; S.scout2New = true; return true; }
  function sendScout(brief, slot) {
    const sc = scoutAt(slot); if (!sc || sc.job) return false;
    if (!regionOpen(brief.region, slot)) return false;
    const cost = tripCost(brief.region); if (cost > (S.scoutFund || 0)) return false;
    S.scoutFund = roundMoney((S.scoutFund || 0) - cost);
    const wk = scoutWeeks(brief.region, slot);
    sc.job = { ...brief, weeksLeft: wk, total: wk, sent: S.week };
    return true;
  }
  function scoutTick() { scoutTickOne(S.scout); if (S.scout2) scoutTickOne(S.scout2); }
  function scoutTickOne(sc) {
    if (!sc || !sc.job) return null;
    sc.job.weeksLeft--;
    if (sc.job.weeksLeft > 0) return null;
    const job = sc.job; sc.job = null;
    if (job.type === 'player') { S.known = S.known || {}; S.known[job.pid] = true; sc.xp++; levelScout(sc); S.reportReady = job.pid; return []; }
    const T = TIER[S.league.tier];
    const found = [];
    const n = 2 + (sc.stars >= 3 ? 1 : 0) + (sc.stars >= 5 ? 1 : 0) + (Math.max(scoutQ('youth'), scoutQ('senior')) > .6 ? 1 : 0);
    const focus = ATTR.indexOf(job.focus);
    const homePen = S.nation, region = job.region || homePen, abroad = region !== homePen;
    S.nation = region;
    for (let i = 0; i < n; i++) {
      const pos = job.pos === 'ANY' ? pick(['DEF', 'MID', 'FWD', 'MID', 'DEF', 'GK']) : job.pos;
      const Qy = scoutQ('youth'), Qs = scoutQ('senior'), lean = rnd();   // youth time finds younger talent, senior time finds proven players
      const age = job.age === 'U21' ? ri(17, 20) : job.age === 'U25' ? ri(19, 24) : lean < Qy * .7 ? ri(17, 20) : lean > 1 - Qs * .7 ? ri(27, 33) : ri(19, 31);
      const quality = T.base + 2 + sc.stars * 1.6 + rf(-3, 3) + (age >= 27 ? Qs * 4 : 0);
      const p = genPlayer(quality, pos, sc.youth ? Math.min(age, ri(17, 21)) : age, focus >= 0 ? focus : null);
      if (sc.youth) p.pot = clamp(p.pot + ri(3, 8), ovr(p), 94);
      if (age <= 20) p.pot = clamp(p.pot + Math.round(Qy * ri(2, 7)), ovr(p), 94);
      const r = rnd();
      if (r < sc.free) { p.club = 'free'; p.con = 0; }
      else { const fc = pick(clubPool(S.nation, rnd() < .7 ? S.league.tier : Math.min(3, S.league.tier + 1))); p.club = 'scouted'; p.from = fc.name; p.fromKit = [fc.c1, fc.c2]; p.askF = sc.cheap * rf(.9, 1.15) * (abroad ? 1.15 : 1); }
      if (abroad) { p.region = NATIONS[region].name; p.a = p.a.map(v => Math.min(97, v + 1)); }
      p.scouted = true; p.foundWeek = S.week; p.foundSeason = S.season; p.brief = (job.pos === 'ANY' ? 'Any position' : job.pos) + ' · ' + (job.focus || 'All-round');
      found.push(p);
    }
    S.nation = homePen;
    S.prospects = found.concat(S.prospects).slice(0, 18);
    S.market = found.map(p => ({ pid: p.id, type: p.club === 'free' ? 'free' : 'scouted' })).concat(S.market);
    sc.xp++;
    const need = [0, 2, 5, 9, 14];
    if (sc.stars < 5 && sc.xp >= need[sc.stars]) { sc.stars++; sc.levelled = true; }
    S.newProspects = (S.newProspects || 0) + found.length;
    return found;
  }

  // ---------- market ----------
  function genMarket() {
    const T = TIER[S.league.tier], list = [];
    S.league.clubs.forEach(c => { if (c.id === S.clubId) return; c.players.forEach(p => { if (rnd() < .3) list.push({ pid: p.id, type: 'transfer' }); }); });
    S.freeAgents = [];
    for (let i = 0; i < 8; i++) { const p = genPlayer(T.base + rf(-4, 2), pick(['DEF','MID','FWD','MID','DEF','GK']), ri(24, 33)); p.club = 'free'; p.con = 0; S.freeAgents.push(p); list.push({ pid: p.id, type: 'free' }); }
    S.loanPool = [];
    for (let i = 0; i < 5; i++) { const p = genPlayer(T.base + 1 + rf(-2, 3), pick(['DEF','MID','FWD']), ri(19, 23)); p.club = 'loan'; p.parent = pick(clubPool(S.nation, Math.min(3, S.league.tier + 1))).name; S.loanPool.push(p); list.push({ pid: p.id, type: 'loan' }); }
    const others = S.league.clubs.filter(c => c.id !== S.clubId);
    for (let i = 0; i < 4; i++) {
      const c = pick(others), age = ri(17, 20), pos = pick(['FWD', 'MID', 'DEF', 'FWD', 'MID']);
      const p = genPlayer(T.base + rf(-2, 4), pos, age);
      p.pot = clamp(ri(76, 86) + S.league.tier * 2, ovr(p) + 8, 94); p.hot = true; p.club = c.id; p.con = ri(2, 3); p.wage = wageFor(p);
      c.players.push(p); c._lu = null; list.unshift({ pid: p.id, type: 'transfer' });
    }
    const keep = (S.prospects || []).filter(p => p.club === 'free' || p.club === 'scouted').map(p => ({ pid: p.id, type: p.club === 'free' ? 'free' : 'scouted' }));
    return keep.concat(list);
  }
  function isKnown(p) { return !!(p && (p.club === S.clubId || p.scouted || p.star || (S.known || {})[p.id])); }
  function scoutPlayer(pid) {
    const sc = !S.scout.job ? S.scout : S.scout2 && !S.scout2.job ? S.scout2 : null; if (!sc) return { ok: false, msg: 'Your scouts are all busy' };
    const p = anyPlayer(pid); if (!p) return { ok: false, msg: 'Player not found' };
    if (sc.stars >= 3) { S.known = S.known || {}; S.known[pid] = true; sc.xp++; levelScout(sc); return { ok: true, now: true, msg: sc.name.split(' ')[0] + ' already knows him. Report in.' }; }
    sc.job = { type: 'player', pid, weeksLeft: 1, total: 1, sent: S.week, pos: p.pos, focus: p.n }; return { ok: true, msg: sc.name.split(' ')[0] + ' will watch him this week' };
  }
  function levelScout(sc) { sc = sc || S.scout; const need = [0, 2, 5, 9, 14]; if (sc.stars < 5 && sc.xp >= need[sc.stars]) { sc.stars++; sc.levelled = true; } }
  function anyPlayer(id) { return playerById(id) || (S.freeAgents || []).find(p => p.id === id) || (S.loanPool || []).find(p => p.id === id) || (S.prospects || []).find(p => p.id === id); }
  function clubLabel(p) {
    if (p.club === 'free') return 'Free agent';
    if (p.club === 'loan') return 'Loan · ' + p.parent;
    if (p.club === 'scouted') return p.from;
    const c = clubById(p.club); return c ? c.name : '';
  }
  function sellerKit(p) {
    const c = clubById(p.club); if (c) return [c.kit, c.kit2];
    if (p.fromKit) return p.fromKit;
    if (p.club === 'scouted') { const all = [0, 1, 2, 3].flatMap(t => clubPool(S.nation, t)); const f = all.find(x => x.name === p.from); if (f) return [f.c1, f.c2]; }
    return p.club === 'loan' ? ['#F2B33D', null] : ['#FFFFFF', null];
  }
  function marketRows() { return S.market.map(e => ({ ...e, p: anyPlayer(e.pid) })).filter(e => e.p && e.p.club !== S.clubId); }
  function askingPrice(p) {
    const c = clubById(p.club);
    let f = c ? (1.05 + (c.q > 2 ? .1 : 0) + (p.age < 22 ? .08 : 0)) : 1;
    if (p.club === 'scouted') f = p.askF || 1;
    if (p.hot) f *= 1.7;
    return roundMoney(value(p) * f);
  }
  function negotiation(p) {
    let n = S.negotiations[p.id];
    if (!n) {
      const ask = askingPrice(p);
      n = S.negotiations[p.id] = { ask, walk: roundMoney(ask * rf(.8, .96) * (1 - S.coach.stats.negotiate * .006)), tries: 3, stage: p.club === 'free' || p.club === 'loan' ? 'terms' : 'bid', agentUsed: false, demand: Math.max(60, Math.round(p.wage * (p.club === 'free' ? 1.3 : 1.2) / 10) * 10), wPatience: 3, wFloor: rf(.88, .98), started: S.week };
    }
    if (!n.hist) {   // talks are a log of offers and counters; some players have another club circling
      n.hist = []; n.open = n.ask; n.patience0 = n.tries;
      const rivals = S.league.clubs.filter(c => c.id !== S.clubId && c.id !== p.club);
      n.rival = n.stage === 'bid' && rivals.length && rnd() < (p.hot ? .6 : .25) ? pick(rivals).name : null;
    }
    return n;
  }
  function effectiveBid(fee, addons, swapId) {
    let e = fee;
    if (addons.sellon) e += fee * .08;
    if (addons.bonus) e += fee * .05;
    if (addons.swap && swapId) { const sp = playerById(swapId); if (sp) e += value(sp) * .8; }
    return e;
  }
  function moodWord(r) { return r < .72 ? 'Insulted' : r < .9 ? 'Unimpressed' : r < 1.02 ? 'Tempted' : 'Keen'; }
  function bidMood(p, fee, addons, swapId) { const n = negotiation(p); return moodWord(effectiveBid(fee, addons, swapId) / n.walk); }
  function agentHint(p) { const n = negotiation(p); n.agentUsed = true; return roundMoney(n.walk * rf(1.0, 1.07)); }
  function submitBid(p, fee, addons, swapId) {
    const n = negotiation(p);
    if (n.tries <= 0 || n.stage !== 'bid') return { ok: false, kind: 'dead', msg: clubLabel(p) + ' have ended talks' };
    if (fee > S.budget + 1e-9) return { ok: false, kind: 'budget', msg: 'That bid is over your transfer budget' };
    const eff = effectiveBid(fee, addons, swapId), r = eff / n.walk;
    if (eff >= n.walk) { n.stage = 'terms'; n.fee = fee; n.swap = addons.swap ? swapId : null; n.hist.push({ you: fee, them: 'accept' }); return { ok: true, kind: 'accept', msg: 'Bid accepted. Now agree his wages.' }; }
    const insult = r < .72;
    n.tries = Math.max(0, n.tries - 1);   // an insult costs a turn and moves nothing
    if (n.tries <= 0) { n.stage = 'dead'; n.hist.push({ you: fee, them: 'walk' }); return { ok: false, kind: 'walk', msg: clubLabel(p) + ' have ended talks' }; }
    // they come toward your number, never below what they'd really take
    const give = insult ? 0 : r >= .9 ? rf(.45, .6) : rf(.2, .35);
    n.ask = roundMoney(Math.min(n.ask, Math.max(n.walk * 1.01, n.ask - (n.ask - eff) * give)));   // a counter never goes up
    n.hist.push({ you: fee, them: n.ask, mood: moodWord(r) });
    return { ok: false, kind: insult ? 'insult' : 'counter', ask: n.ask, msg: insult ? `Insulted. They hold at ${fmtM(n.ask)}` : `They come down to ${fmtM(n.ask)}` };
  }
  // what your scouts think a player is worth: a range that tightens with better scouts
  function valueRange(p) {
    if (!isKnown(p)) return null;
    const v = value(p), st = Math.max(S.scout ? S.scout.stars : 1, S.scout2 ? S.scout2.stars : 0);
    const spread = clamp(.24 - st * .035, .06, .24), wob = (((p.id * 7919) % 100) / 100 - .5) * spread * .6;
    return [roundMoney(v * (1 - spread + wob)), roundMoney(v * (1 + spread + wob))];
  }
  // rivals don't wait: each week they push the price up, and sometimes they get there first
  function negotiationsTick() {
    if (!windowOpen()) return;
    Object.entries(S.negotiations || {}).forEach(([id, n]) => {
      if (n.stage !== 'bid' || !n.rival) return;
      if (rnd() < .12) { n.stage = 'lost'; S.market = S.market.filter(e => e.pid !== +id); return; }
      n.walk = roundMoney(n.walk * 1.04); n.ask = roundMoney(Math.max(n.ask, n.walk * 1.03));
    });
  }

  function termsMood(p, wage) { const n = negotiation(p); return moodWord(wage / (n.demand * n.wFloor) * .98 + .02); }
  function offerTerms(p, wage, years) {
    const n = negotiation(p), loan = p.club === 'loan';
    const cost = loan ? Math.round(wage / 2) : wage;
    if (cost > wageRoom()) return { ok: false, msg: 'Not enough wage room · free some up in the Office' };
    if (userClub().players.length >= 28) return { ok: false, msg: 'Squad is full (28 players)' };
    if (wage >= n.demand * n.wFloor) { completeSigning(p, wage, years); return { ok: true, msg: (loan ? 'Loan agreed · ' : 'Signed · ') + p.n + ' joins' }; }
    n.wPatience--;
    if (n.wPatience <= 0) { n.stage = 'dead'; return { ok: false, msg: p.n + ' walked away from talks' }; }
    return { ok: false, msg: 'Wages rejected · he wants more' };
  }
  function completeSigning(p, wage, years) {
    const n = negotiation(p), uc = userClub(), fromName = clubLabel(p), rating = rateBuy(p, (n.fee || 0) + (n.swap && playerById(n.swap) ? value(playerById(n.swap)) * .8 : 0), wage);
    const from = clubById(p.club);
    if (from) { from.players = from.players.filter(x => x.id !== p.id); from._lu = null; }
    if (p.club === 'free') S.freeAgents = (S.freeAgents || []).filter(x => x.id !== p.id);
    if (p.club === 'loan') { S.loanPool = S.loanPool.filter(x => x.id !== p.id); p.loan = true; years = 1; }
    S.prospects = (S.prospects || []).filter(x => x.id !== p.id);
    if (n.fee) S.budget = roundMoney(S.budget - n.fee);
    if (n.swap) { const sp = playerById(n.swap); if (sp) { uc.players = uc.players.filter(x => x.id !== sp.id); if (from) { sp.club = from.id; from.players.push(sp); } S.lineup = S.lineup.map(id => id === sp.id ? null : id); } }
    p.club = uc.id; p.wage = wage; p.con = years; p.mor = 80; p.isNew = true; delete p.askF;
    const used = new Set(uc.players.map(x => x.kit)); while (used.has(p.kit)) p.kit++;
    uc.players.push(p);
    S.market = S.market.filter(e => e.pid !== p.id);
    S.shortlist = S.shortlist.filter(id => id !== p.id);
    n.stage = 'done'; n.doneWeek = S.week;
    S.ledger = S.ledger || []; S.ledger.unshift({ s: S.season, w: S.week, t: 'in', n: p.n, pid: p.id, pos: p.pos, age: p.age, fee: n.fee || 0, wage, years, from: fromName, nation: S.nation, rating });
    fillLineup();
  }
  function fillLineup() {
    const uc = userClub(), slots = FORMATIONS[S.formation];
    const ids = new Set(uc.players.filter(p => !p.inj).map(p => p.id));
    S.lineup = S.lineup.map(id => ids.has(id) ? id : null);
    const used = new Set(S.lineup.filter(Boolean));
    S.lineup = S.lineup.map((id, i) => {
      if (id) return id;
      const c = uc.players.filter(p => !used.has(p.id) && !p.inj).sort((a, b) => (b.pos === slots[i]) - (a.pos === slots[i]) || ovr(b) - ovr(a))[0];
      if (c) { used.add(c.id); return c.id; } return null;
    });
  }
  // offers for your players: passive, they sit in the Office and expire on their own
  function aiOffers() {
    S.offers = (S.offers || []).filter(o => o.expires >= S.week);
    if (!windowOpen()) return;
    const uc = userClub();
    const listed = uc.players.filter(p => p.listed);
    const pool = listed.length && rnd() < .6 ? listed : uc.players.filter(p => ovr(p) >= TIER[S.league.tier].base + 3 && !p.isNew);
    if (!pool.length || rnd() > (listed.length ? .55 : .25)) return;
    const p = pick(pool);
    if (S.offers.some(o => o.pid === p.id)) return;
    const others = S.league.clubs.filter(c => c.id !== S.clubId);
    const from = rnd() < .6 ? pick(others).name : pick(clubPool(S.nation, Math.min(3, S.league.tier + 1))).name;
    const fee = roundMoney(value(p) * rf(p.listed ? .75 : .85, p.listed ? 1.1 : 1.3));
    S.offers.unshift({ id: 'o' + nid(), hist: [], pid: p.id, from, fee, open: fee, max: roundMoney(fee * rf(1.08, 1.35)), patience: 3, expires: S.week + 2, dir: randomFullName(), dseed: ri(1, 999) });
  }
  function respondOffer(id, accept) {
    const o = S.offers.find(x => x.id === id); if (!o) return 'Offer no longer stands';
    S.offers = S.offers.filter(x => x.id !== id);
    if (!accept) return 'Offer declined';
    const uc = userClub(), p = playerById(o.pid);
    if (!p || p.club !== uc.id) return 'Player is no longer at the club';
    const rating = rateSale(p, o.fee);
    uc.players = uc.players.filter(x => x.id !== p.id);
    const to = S.league.clubs.find(c => c.name === o.from);
    if (to) { p.club = to.id; p.listed = false; to.players.push(p); to._lu = null; }
    S.budget = roundMoney(S.budget + o.fee);
    S.ledger = S.ledger || []; S.ledger.unshift({ s: S.season, w: S.week, t: 'out', n: p.n, pid: p.id, pos: p.pos, age: p.age, fee: o.fee, paid: p.paid || 0, wage: p.wage, to: o.from, nation: S.nation, rating });
    fillLineup();
    return p.n + ' sold for ' + fmtM(o.fee);
  }
  function counterOffer(id, ask) {
    const o = S.offers.find(x => x.id === id); if (!o) return { ok: false, kind: 'gone', msg: 'Offer no longer stands' };
    if (o.max == null) { o.max = roundMoney(o.fee * 1.15); o.patience = 3; }
    if (o.patience == null) o.patience = 3;
    if (ask <= o.fee) return { ok: false, kind: 'low', msg: 'That is less than they already offered' };
    o.hist = o.hist || [];
    if (ask <= o.max) { o.fee = roundMoney(ask); o.agreed = true; o.hist.push({ you: ask, them: 'agree' }); return { ok: true, kind: 'agree', fee: o.fee, msg: o.from + ' agree to ' + fmtM(ask) }; }
    o.patience--;
    if (ask > o.max * 1.4 || o.patience <= 0) { o.hist.push({ you: ask, them: 'walk' }); S.offers = S.offers.filter(x => x.id !== id); return { ok: false, gone: true, kind: 'walk', msg: o.from + ' walk away from the deal' }; }
    o.fee = roundMoney(Math.min(o.max, o.fee + (o.max - o.fee) * rf(.4, .7)));
    o.hist.push({ you: ask, them: o.fee });
    return { ok: false, kind: 'counter', fee: o.fee, msg: o.from + ' come back with ' + fmtM(o.fee) };
  }
  // deal ratings: every signing, sale and renewal gets a grade and the reasons behind it
  const GRADE_WORD = { A: 'Excellent deal', B: 'Good deal', C: 'Fair deal', D: 'Poor deal', F: 'Bad deal' };
  const gradeOf = sc => sc >= .8 ? 'A' : sc >= .6 ? 'B' : sc >= .4 ? 'C' : sc >= .2 ? 'D' : 'F';
  const pctTxt = r => Math.round(Math.abs(r - 1) * 100) + '%';
  function wageNote(r) { return r < .95 ? `Wages ${pctTxt(r)} under the going rate` : r > 1.05 ? `Wages ${pctTxt(r)} over the going rate` : 'Wages at the going rate'; }
  function rateBuy(p, fee, wage) {
    const v = value(p), fair = wageFor(p), fr = v > 0 ? fee / v : 0, wr = wage / fair, notes = [];
    const feeS = fee <= 0 ? 1 : clamp((1.35 - fr) / .7, 0, 1), wageS = clamp((1.4 - wr) / .8, 0, 1), up = clamp((p.pot - ovr(p)) / 40 * (p.age <= 21 ? 1 : .5), 0, .2);   // young players with room to grow are worth a premium
    notes.push(fee <= 0 ? 'No fee' : fr < .97 ? `Paid ${pctTxt(fr)} under his value (${fmtM(v)})` : fr > 1.03 ? `Paid ${pctTxt(fr)} over his value (${fmtM(v)})` : `Paid his value (${fmtM(v)})`);
    notes.push(wageNote(wr));
    if (up >= .08) notes.push(`Room to grow: ${ovr(p)} now, ${p.pot} potential`);
    const sc = clamp(.6 * feeS + .4 * wageS + up, 0, 1), g = gradeOf(sc);
    return { g, word: GRADE_WORD[g], score: Math.round(sc * 100) / 100, notes };
  }
  function rateSale(p, fee) {
    const v = value(p), r = v > 0 ? fee / v : 1, notes = [];
    let sc = clamp((r - .75) / .6, 0, 1);
    notes.push(r > 1.03 ? `Sold for ${pctTxt(r)} over his value (${fmtM(v)})` : r < .97 ? `Sold for ${pctTxt(r)} under his value (${fmtM(v)})` : `Sold for his value (${fmtM(v)})`);
    if (p.paid) notes.push(fee >= p.paid ? `Profit of ${fmtM(roundMoney(fee - p.paid))} on what you paid` : `Loss of ${fmtM(roundMoney(p.paid - fee))} on what you paid`);
    const xi = (S.lineup || []).includes(p.id); if (xi) { sc = clamp(sc - .1, 0, 1); notes.push('He was in your XI: you need a replacement'); }
    const g = gradeOf(sc); return { g, word: GRADE_WORD[g], score: Math.round(sc * 100) / 100, notes };
  }
  function rateRenewal(p, wage, years) {
    const wr = wage / wageFor(p), notes = [wageNote(wr)];
    let sc = clamp((1.4 - wr) / .8, 0, 1);
    if (p.age >= 31 && years >= 3) { sc -= .15; notes.push(`${years} years is long for a ${p.age}-year-old`); }
    if (p.age <= 23 && p.pot - ovr(p) >= 8 && years >= 3) { sc += .1; notes.push('Tied down a rising player'); }
    sc = clamp(sc, 0, 1); const g = gradeOf(sc); return { g, word: GRADE_WORD[g], score: Math.round(sc * 100) / 100, notes };
  }
  function renewCost(p) { return Math.max(60, Math.round(Math.max(p.wage, wageFor(p)) * 1.1 / 10) * 10); }
  function renew(pid, wage, years) {
    const p = playerById(pid); if (!p) return { ok: false, msg: 'Player has left' };
    const want = renewCost(p);
    if (wage - p.wage > wageRoom()) return { ok: false, msg: 'Not enough wage room' };
    if (wage < want * (p.mor >= 65 ? .9 : 1)) return { ok: false, msg: p.n + ' wants closer to ' + fmtW(want) };
    const rating = rateRenewal(p, wage, years), was = p.wage;
    p.wage = wage; p.con = years; p.mor = clamp(p.mor + 8, 0, 100);
    S.ledger = S.ledger || []; S.ledger.unshift({ s: S.season, w: S.week, t: 'renew', n: p.n, pid: p.id, pos: p.pos, age: p.age, fee: 0, wage, was, years, nation: S.nation, rating });
    return { ok: true, rating, msg: p.n + ' signs for ' + years + (years === 1 ? ' year' : ' years') };
  }
  function release(pid) {
    const uc = userClub(), p = playerById(pid); if (!p) return 'Player has left';
    const cost = roundMoney(p.wage * 4 / 1e6);
    if (cost > S.budget) return 'Not enough budget to pay him off';
    S.budget = roundMoney(S.budget - cost);
    uc.players = uc.players.filter(x => x.id !== pid);
    fillLineup();
    return p.n + ' released · ' + fmtM(cost) + ' paid off';
  }
  function shiftBudget(dir) {
    // move 10% of transfer budget into weekly wage room, or back
    if (dir > 0) { const amt = roundMoney(S.budget * .1); if (amt <= 0) return 'No budget to move'; S.budget = roundMoney(S.budget - amt); const wk = Math.round(amt * 1e6 / 40); S.wageCap += wk; return '+' + fmtW(wk) + ' wage room'; }
    const room = wageRoom(); const wk = Math.round(room * .5); if (wk < 50) return 'No wage room to move';
    S.wageCap -= wk; const amt = roundMoney(wk * 40 / 1e6); S.budget = roundMoney(S.budget + amt); return '+' + fmtM(amt) + ' transfer budget';
  }

  // ---------- weekly flow ----------
  function weekFixture(w) {
    const mine = r => r ? r.find(([h, a]) => h === S.clubId || a === S.clubId) || null : null;
    if (w != null) return mine(S.league.fixtures[w - 1]);
    const e = calNow(); if (!e) return mine(S.league.fixtures[S.week - 1]);
    if (e.md) return mine(S.league.fixtures[e.md - 1]);
    if (e.phase === 'po') return mine(poFixtures(e));
    return null;
  }
  function startMatch() {
    const fx = weekFixture(); if (!fx) return null; fillLineup(); S.match = newMatch(fx[0], fx[1]);
    const g = userClub().ground && userClub().ground.effect;
    S.match.cond = conditions(S.match); S.match.storm = !!(g && g.stormPostponeChance && S.match.userHome && rnd() < g.stormPostponeChance);
    if (S.match.storm) S.match.cond.push({ k: 'storm', t: 'Storm over the harbour' });
    const rep = scoutReport(), counters = (S.pmCounters || []).filter(id => COUNTERS[id]).slice(0, maxCounters());
    S.match.counters = counters; S.match.threats = rep ? rep.threats.map(t => t.id) : [];
    S.match.marked = counters.includes('mark') && rep && rep.threats[0] ? [rep.threats[0].id] : [];
    S.pmCounters = []; return S.match;
  }
  function expectedPts(m) {
    const me = sum(strength(userClub(), S.lineup, S.formation, S.tactics)) / 3;
    const op = sum(aiStrength(clubById(m.userHome ? m.awayId : m.homeId))) / 3 - (m.userHome ? 1 : -1);
    return 3 * (1 / (1 + Math.exp(-(me - op) / 3))) * .75 + .25;
  }
  function completeWeek() {
    const m = S.match, uc = userClub(), e = calNow(), isPo = !!(e && e.phase === 'po');
    const before = { conf: S.board.conf, rep: S.coach.rep, pos: position() };
    let pts = null, res = null;
    if (m) {
      const us = m.userHome ? 0 : 1, gf = m.score[us], ga = m.score[1 - us];
      const exp = expectedPts(m);
      if (isPo) poRecord(e, m.homeId, m.awayId, m.score[0], m.score[1]); else record(m.homeId, m.awayId, m.score[0], m.score[1]);
      (S.results = S.results || {})[S.calIdx] = { gf, ga, home: m.userHome, opp: clubById(m.userHome ? m.awayId : m.homeId).short };
      const ge = uc.ground && uc.ground.effect; if (ge && ge.matchdayRevenue && m.userHome) S.budget = roundMoney(S.budget + TIER[S.league.tier].budget * .025 * ge.matchdayRevenue);   // Guatapé: tourist gate
      pts = gf > ga ? 3 : gf === ga ? 1 : 0; res = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      let dc = (pts - exp) * 5.5;
      S.board.conf = Math.round(clamp(S.board.conf + dc, 0, 100));
      S.coach.rep = Math.round(clamp(S.coach.rep + (pts - exp) * .3 + (pts === 3 ? .25 : 0), 0, 100) * 10) / 10;
      gainXp(Math.round(((pts === 3 ? 25 : pts === 1 ? 12 : 6) + gf * 4 + (ga === 0 ? 8 : 0)) * (m.xpMul == null ? 1 : m.xpMul)));
      const played = new Set(m.lineup.filter(Boolean).concat(m.subIn || []).concat(m.subbed || []));
      uc.players.forEach(p => {
        if (played.has(p.id)) { p.fit = clamp(p.fit - Math.round(ri(10, 18) * (p.pers === 'Grafter' ? .65 : 1) * (S.coach.bg === 'teacher' ? .75 : 1)), 30, 100); p.mor = clamp(p.mor + (pts === 3 ? 5 : pts === 1 ? 0 : (p.pers === 'Quiet type' ? 0 : -4)), 5, 100); p.apps = (p.apps || 0) + 1; }
        else p.mor = clamp(p.mor - 1 + S.coach.stats.manage * .3, 5, 100);
        develop(p, played.has(p.id));
      });
      m.events.filter(e => e.t === 'GOAL' && e.side === us && e.pid).forEach(e => { const p = playerById(e.pid); if (p) p.goals = (p.goals || 0) + 1; });
      const xi = new Set(m.lineup.filter(Boolean)), lineupP = uc.players.filter(p => xi.has(p.id));
      if (lineupP.some(p => p.pers === 'Leader')) uc.players.forEach(p => p.mor = clamp(p.mor + 2, 5, 100));
      if (uc.players.some(p => p.pers === 'Joker')) uc.players.forEach(p => p.mor = Math.max(p.mor, 40));
      const opp = clubById(m.userHome ? m.awayId : m.homeId);
      S.lastResult = { res, gf, ga, opp: opp.name, home: m.userHome, dConf: S.board.conf - before.conf, dRep: 0, pos: 0, prevPos: before.pos };
    }
    if (isPo) poFixtures(e).forEach(([h, a]) => { if (m && h === m.homeId && a === m.awayId) return; const [x, y] = quickSim(h, a); poRecord(e, h, a, x, y); });
    else S.league.fixtures[S.week - 1].forEach(([h, a]) => { if (m && h === m.homeId && a === m.awayId) return; const [x, y] = quickSim(h, a); record(h, a, x, y); });
    if (!isPo && (S.week >= 9 || S.season > 1)) { const pos = position(); S.board.conf = Math.round(clamp(S.board.conf + (pos <= S.board.target ? 1.2 : pos > S.board.target + 2 ? -2 : -.6) * (1 - S.coach.stats.manage * .02), 0, 100)); }
    if (S.lastResult && m) { (S.seasonLog = S.seasonLog || []).push({ md: isPo ? null : S.week, po: !!isPo, res: S.lastResult.res, gf: S.lastResult.gf, ga: S.lastResult.ga, opp: clubById(m.userHome ? m.awayId : m.homeId).short, home: m.userHome, pos: position() });
      S.lastResult.pos = position(); S.lastResult.dRep = Math.round((S.coach.rep - before.rep) * 10) / 10; S.lastResult.dConf = S.board.conf - before.conf; S.lastResult.headline = headline(res, S.lastResult.gf, S.lastResult.ga, S.lastResult.opp, S.lastResult.pos, before.pos); }
    uc.players.forEach(p => { p.fit = clamp(p.fit + 13 + (S.training === 'fitness' ? 4 : 0), 0, 100); if (p.inj) p.inj--; p.isNew = false; });
    S.league.clubs.forEach(c => { if (c.id !== S.clubId) c._lu = null; });
    uc.familiar = Math.min(12, (uc.familiar || 0) + .4);
    S.match = null;
    (S.board.goals || []).forEach(g => { if (isPo || g.done || g.season || S.week !== g.week) return; g.done = true; g.met = position() <= g.n; if (!g.met) { S.board.conf = Math.max(0, S.board.conf - 25); S.board.lastFail = g.text; } else { S.board.conf = Math.min(100, S.board.conf + 8); gainXp(40); } });
    unlockScout2();
    if (S.board.conf <= 0) { S.sacked = true; return S.lastResult; }
    if (!isPo) S.week++;
    S.lastEvents = advanceCal();   // weekly upkeep, then on to next week (windows, youth reports, playoffs, season end)
    return S.lastResult;
  }
  function headline(res, gf, ga, opp, pos, prev) {
    const sc = gf + '–' + ga;
    if (res === 'W' && gf - ga >= 3) return 'A rout: ' + sc + ' against ' + opp;
    if (res === 'W' && pos < prev) return 'Up to ' + ord(pos) + ' after a ' + sc + ' win over ' + opp;
    if (res === 'W') return 'Three points: ' + sc + ' against ' + opp;
    if (res === 'D') return gf === 0 ? 'Stalemate with ' + opp : 'Honours even, ' + sc + ' with ' + opp;
    if (ga - gf >= 3) return 'A hard day: ' + sc + ' defeat to ' + opp;
    return opp + ' edge it ' + ga + '–' + gf;
  }
  // players grow on their own every week until they reach their potential: fastest when young, faster with minutes
  const AGE_GROW = a => a <= 21 ? 1 : a <= 24 ? .75 : a <= 27 ? .4 : a <= 30 ? .15 : 0;
  function develop(p, played, rest) {
    if (p.pot <= ovr(p) || !AGE_GROW(p.age)) return;
    const tf = S.training === 'balanced' ? 1 : .9;
    p.g = (p.g || 0) + (p.pot - ovr(p)) * .022 * AGE_GROW(p.age) * (played ? 1.3 : rest ? .8 : .7) * (1 + S.coach.stats.youth * .05) * tf * (p.pers === 'Professional' ? 1.2 : p.pers === 'Dreamer' && p.age <= 22 ? 1.12 : 1);
    while (p.g >= 1 && ovr(p) < p.pot) {
      p.g -= 1;
      const focusIdx = { shooting: 0, technical: 1, defending: 2, iq: 3, passing: 4 }[S.training];
      let i;
      if (focusIdx != null && rnd() < .6) i = focusIdx;
      else { const w = W[p.pos]; const r = rnd(); let acc = 0; i = 0; for (let k = 0; k < 5; k++) { acc += w[k]; if (r <= acc) { i = k; break; } } }
      if (p.a[i] >= 97) continue;
      p.a[i] = Math.min(97, p.a[i] + 2); p.upAt = S.calIdx || 0;
      S.growthN = (S.growthN || 0) + 1; (S.growth = S.growth || []).unshift({ k: S.growthN, pid: p.id, n: p.n, i, to: p.a[i], ovr: ovr(p), s: S.season, c: S.calIdx || 0 }); S.growth.length = Math.min(S.growth.length, 80);
    }
  }

  function xpNeed() { return 150 + (S.coach.level - 1) * 60; }
  function gainXp(n) { S.coach.bank = (S.coach.bank || 0) + n; S.coach.txp = (S.coach.txp || 0) + n; }
  const SCOUT2_REP = 35;
  function coachSkillCost(stat) { return 120 + S.coach.stats[stat] * 40; }
  function trainCoach(stat) { const c = coachSkillCost(stat); if ((S.coach.bank || 0) < c) return { ok: false, msg: 'Need ' + c + ' XP' }; if (S.coach.stats[stat] >= 20) return { ok: false, msg: 'Maxed' }; S.coach.bank -= c; S.coach.stats[stat]++; S.coach.rep = Math.min(100, Math.round((S.coach.rep + 1) * 10) / 10); unlockScout2(); return { ok: true, msg: 'Coach skill up' }; }
  function trainDiscount(p) { return p.pot - ovr(p) >= 10 && p.age <= 23; }
  function trainCost(p, i) { const base = 6 + Math.max(0, p.a[i] - 35) * .45; return Math.max(4, Math.round(base * (trainDiscount(p) ? .65 : 1))); }
  function trainPlayer(pid, i) {
    const p = playerById(pid); if (!p || p.club !== S.clubId) return { ok: false, msg: 'Not your player' };
    const cost = trainCost(p, i), bank = S.coach.bank || 0;
    if (bank < cost) return { ok: false, msg: 'Need ' + cost + ' XP · you have ' + bank };
    const before = ovr(p);
    p.a[i] = Math.min(97, p.a[i] + 1);
    if (ovr(p) > p.pot) { p.a[i]--; return { ok: false, msg: 'He has hit his potential (' + p.pot + ')' }; }
    S.coach.bank = bank - cost;
    return { ok: true, msg: ATTR[i] + ' +1' + (ovr(p) > before ? ' · OVR ' + ovr(p) : ''), up: ovr(p) > before };
  }
  function spendMorale() { const c = 40; if ((S.coach.bank || 0) < c) return { ok: false, msg: 'Need ' + c + ' XP' }; S.coach.bank -= c; userClub().players.forEach(p => p.mor = clamp(p.mor + 12, 0, 100)); return { ok: true, msg: 'Squad buzzing · morale up' }; }
  function spendBoard() { const c = 60; if ((S.coach.bank || 0) < c) return { ok: false, msg: 'Need ' + c + ' XP' }; S.coach.bank -= c; S.board.conf = Math.min(100, S.board.conf + 10); return { ok: true, msg: 'Board charmed · confidence +10%' }; }
  function scoutUpgradeCost(slot) { return 150 + (scoutAt(slot) || S.scout).stars * 110; }
  function upgradeScoutXP() {
    const sc = scoutAt(arguments[0]) || S.scout; if (sc.stars >= 5) return { ok: false, msg: 'Already five stars' };
    const cost = scoutUpgradeCost(arguments[0]); if ((S.coach.bank || 0) < cost) return { ok: false, msg: 'Need ' + cost + ' XP' };
    S.coach.bank -= cost; sc.stars++; return { ok: true, msg: sc.name.split(' ')[0] + ' is now ' + sc.stars + ' stars' };
  }
  const HIRE_NAMES = ['Marta Quintana', 'Jorge "Lince" Peña', 'Ana Ferraz', 'Bruno Malatesta', 'Hedda Lie', 'Kofi Asante', 'Lucía Brandão', 'Teo Varga'];
  function scoutMarket() {
    const t = S.league.tier, out = [];
    for (let s = Math.min(5, S.scout.stars + 1); s <= Math.min(5, S.scout.stars + 1); s++) {
      const base = SCOUTS[(s + S.season) % 3];
      out.push({ ...base, id: base.id, name: HIRE_NAMES[(s * 3 + S.season + t) % HIRE_NAMES.length], stars: s, fee: roundMoney(TIER[t].budget * (.35 + s * .25)), rep: [0, 0, 12, 22, 35, 50][s] });
    }
    return out;
  }
  function hireScout(i) {
    const o = scoutMarket()[i]; if (!o) return { ok: false, msg: 'Not available' };
    if (S.hiredSeason === S.season) return { ok: false, msg: 'One new scout per season. Try again next season.' };
    if (S.coach.rep < o.rep) return { ok: false, msg: o.name.split(' ')[0] + ' won\'t work for you yet. Needs coach rating ' + o.rep + '.' };
    if (o.fee > (S.scoutFund || 0)) return { ok: false, msg: 'Need ' + fmtM(o.fee) + ' in the scout fund' };
    S.hiredSeason = S.season;
    S.scoutFund = roundMoney(S.scoutFund - o.fee);
    S.scout = { ...o, xp: [0, 2, 5, 9, 14][o.stars - 1], job: null };
    return { ok: true, msg: o.name + ' joins as your scout' };
  }
  function levelUp(stat) { if (S.coach.pendingLevel > 0) { S.coach.stats[stat] = Math.min(20, S.coach.stats[stat] + 1); S.coach.pendingLevel--; S.coach.rep = Math.min(100, S.coach.rep + 1); } }
  function rarity(p) { const base = TIER[S.league ? S.league.tier : 0].base, o = ovr(p); if (p.pot >= 86 || o >= base + 16) return 'Legendary'; if (p.pot >= 78 || o >= base + 10) return 'Epic'; if (p.pot >= 70 || o >= base + 5) return 'Rare'; return 'Common'; }
  function coachRating() { return Math.round(S.coach.rep); }

  // ---------- season end ----------
  function seasonEnd() {
    const table = standings(), pos = position(), tier = S.league.tier;
    let outcome = 'stay', playoff = null;
    const Z = zoneRules(), tie = (a, b) => { const [x, y] = quickSim(a, b); return x === y ? (rnd() < .5 ? a : b) : x > y ? a : b; };
    if (pos <= Z.autoUp && tier < 3) outcome = 'promoted';
    else if (Z.poUp && pos >= Z.poUp[0] && pos <= Z.poUp[1] && tier < 3) {
      // promotion playoff among those places: highest v lowest, the odd one out waits for the final
      let alive = table.slice(Z.poUp[0] - 1, Z.poUp[1]).map(r => r.c.id), reachedFinal = false;
      while (alive.length > 1) { if (alive.length === 2) reachedFinal = alive.includes(S.clubId); const next = []; if (alive.length % 2) next.push(alive.shift()); while (alive.length) next.push(tie(alive.shift(), alive.pop())); alive = next; }
      playoff = { reached: reachedFinal, won: alive[0] === S.clubId, winner: clubById(alive[0]).name };
      if (alive[0] === S.clubId) outcome = 'promoted';
    } else if (pos > Z.N - Z.autoDown && tier > 0) outcome = 'relegated';
    else if (Z.relPo.includes(pos) && tier > 0) {
      // relegation playoff against a side from the tier below
      const survived = rnd() < .55;
      playoff = { relegation: true, won: survived, winner: survived ? userClub().name : 'the ' + tierName(tier - 1) + ' challenger' };
      if (!survived) outcome = 'relegated';
    }
    const champion = pos === 1;
    let repD = (outcome === 'promoted' ? 10 : 0) + (champion ? 6 : 0) + (outcome === 'relegated' ? -10 : 0);
    const met = pos <= S.board.target || outcome === 'promoted';
    repD += met ? 5 : pos > S.board.target + 2 ? -5 : -1;
    S.coach.rep = clamp(Math.round((S.coach.rep + repD) * 10) / 10, 0, 100); unlockScout2();
    gainXp(champion ? 200 : outcome === 'promoted' ? 150 : met ? 80 : 20);
    const sacked = !met;
    (S.board.goals || []).forEach(g => { if (g.season) { g.done = true; g.met = met; } });
    S.history.push({ season: S.season, nation: S.nation, club: userClub().name, tier: tierName(tier), pos, outcome: champion ? 'champions' : outcome, sacked, pts: S.league.table[S.clubId].pts });
    S.end = { pos, outcome, champion, playoff, met, sacked, repD, prize: prizeMoney(pos, tier, outcome), offers: genOffers(sacked, outcome) };
    return S.end;
  }
  function sackedMidSeason() {
    S.history.push({ season: S.season, club: userClub().name, tier: tierName(), pos: position(), outcome: 'sacked', sacked: true, pts: S.league.table[S.clubId].pts });
    S.coach.rep = clamp(Math.round((S.coach.rep - 4) * 10) / 10, 0, 100);
    S.end = { pos: position(), outcome: 'stay', sacked: true, midSeason: true, repD: -4, offers: genOffers(true, 'stay') };
    return S.end;
  }
  const TIER_REP = [0, 25, 45, 65];
  function genOffers(sacked, outcome) {
    const rep = S.coach.rep, cur = clamp(S.league.tier + (outcome === 'promoted' ? 1 : outcome === 'relegated' ? -1 : 0), 0, 3);
    const offers = [];
    const n = sacked ? ri(1, 2) : (rnd() < .3 + rep / 200 ? ri(1, 3) : 0);
    for (let i = 0; i < n; i++) {
      let t = clamp(cur + (rnd() < .3 ? 1 : 0) - (sacked && rnd() < .6 ? 1 : 0), 0, 3);
      while (t > 0 && TIER_REP[t] > rep + 6) t--;
      if (!sacked && t < cur && rnd() < .7) continue;
      const q = sacked ? ri(-4, 0) : ri(-3, 3);
      const info = pick(clubPool(S.nation, t).filter(x => x.name !== userClub().name && !offers.some(o => o.name === x.name)));
      if (!info) continue;
      offers.push({ ...info, nation: S.nation, tier: t, q, target: q >= 2 ? 'Win promotion' : q >= 0 ? 'Finish top 6' : 'Finish top 10', budget: roundMoney(TIER[t].budget * (1 + Math.max(0, q) * .1)) });
    }
    // clubs in other countries start calling once people know your name
    const calls = rep >= 10 ? (rnd() < .35 + rep / 150 ? 1 : 0) + (rep >= 35 && rnd() < .5 ? 1 : 0) : 0, called = new Set();
    for (let k = 0; k < calls; k++) {
      const others = Object.keys(NATIONS).filter(n => n !== S.nation && !called.has(n)), pen2 = pick(others); called.add(pen2);
      let t = clamp(cur - (rnd() < .5 ? 1 : 0), 0, 3); while (t > 0 && TIER_REP[t] > rep + 2) t--;
      const savePen = S.nation; S.nation = pen2; const info = pick(clubPool(pen2, t)); S.nation = savePen;
      const q = ri(-2, 2);
      if (info) offers.push({ ...info, nation: pen2, abroad: true, tier: t, q, target: q >= 1 ? 'Finish top 6' : 'Finish top 10', budget: roundMoney(TIER[t].budget * (1 + Math.max(0, q) * .1)) });
    }
    if (sacked && !offers.length) { const t = Math.max(0, cur - 1); const info = pick(clubPool(S.nation, t)); offers.push({ ...info, tier: t, q: -3, target: 'Stay out of the bottom three', budget: TIER[t].budget }); }
    return offers;
  }
  // prize money: where you finish pays, winning pays most; it lands in next season's budget if you stay
  function prizeMoney(pos, tier, outcome) {
    const N = leagueN(), B = TIER[tier].budget, lines = [];
    const share = pos === 1 ? .8 : pos === 2 ? .5 : pos === 3 ? .4 : Math.max(.03, .3 * (N - pos) / Math.max(1, N - 4));
    lines.push({ label: pos === 1 ? 'League champions' : `Finished ${ord(pos)} of ${N}`, amt: roundMoney(B * share) });
    if (outcome === 'promoted') lines.push({ label: 'Promotion bonus', amt: roundMoney(B * .4) });
    (S.titles || []).filter(t => t.season === S.season && t.mine).forEach(t => lines.push({ label: `${t.name} winners`, amt: roundMoney(B * .3) }));
    return { lines, total: roundMoney(lines.reduce((a, l) => a + l.amt, 0)) };
  }
  function nextSeason(offerIdx) {
    const end = S.end;
    let uc = userClub();
    let tier = clamp(S.league.tier + (end.outcome === 'promoted' ? 1 : end.outcome === 'relegated' ? -1 : 0), 0, 3);
    if (offerIdx != null && end.offers[offerIdx]) {
      const o = end.offers[offerIdx]; tier = o.tier;
      if (o.nation && o.nation !== S.nation) { S.nation = o.nation; makeStars(); S.known = {}; S.prospects = []; S.shortlist = []; }
      uc = newClub(o, tier, o.q);
      uc.palette = paletteFor(uc);
      S.formation = '4-3-3'; S.tactics = { press: 1, width: 1, tempo: 1 };
    } else {
      uc.players.forEach(p => { p.age++; if (p.age >= 30) p.a = p.a.map((v, i) => clamp(v - (i === 0 ? ri(1, 3) : ri(0, 2)), 15, 97)); p.con--; p.fit = 100; p.inj = 0; p.apps = 0; p.goals = 0; p.ss = null; p.listed = false; });
      uc.players = uc.players.filter(p => p.con > 0 && !p.loan && p.age < 37);
      const base = TIER[tier].base;
      for (let i = 0; i < 2 && uc.players.length < 26; i++) { const yp = genPlayer(base - 6 + S.coach.stats.youth * .3, pick(['DEF','MID','FWD','MID']), ri(16, 17)); const ge = uc.ground && uc.ground.effect; if (ge && ge.youthTEC) yp.a[1] = clamp(yp.a[1] + ge.youthTEC, 15, 97); yp.pot = clamp(yp.pot + ri(4, 10) + S.coach.stats.youth, ovr(yp), 94); yp.club = uc.id; yp.academy = true; yp.wage = 60; yp.con = 3; uc.players.push(yp); }
      const plan = { GK: 2, DEF: 6, MID: 6, FWD: 4 };
      for (const pos in plan) { let have = uc.players.filter(p => p.pos === pos).length; while (have < plan[pos]) { const tp = genPlayer(base - 4 + rf(-2, 2), pos, ri(22, 30)); tp.club = uc.id; tp.con = 1; uc.players.push(tp); have++; } }
      if (end.outcome === 'promoted') uc.q = Math.max(uc.q - 2, -3);
      if (end.outcome === 'relegated') uc.q += 2;
    }
    uc._lu = null;
    S.clubId = uc.id;
    S.league = buildLeague(tier, uc);
    const prize = offerIdx == null && end.prize && !end.sacked ? end.prize.total : 0;
    S.season++; S.end = null; S.sacked = false; S.lineup = [];
    startSeasonCommon(false);
    if (prize) { S.budget = roundMoney(S.budget + prize); S.lastPrize = prize; } else S.lastPrize = 0;
  }

  // ---------- helpers ----------
  const money = () => (S && S.currency && S.currency.symbol) || '€';
  function setCurrency(code) { const c = CURRENCIES.find(x => x.code === code); if (c && S) S.currency = { ...c }; }
  function fmtM(v) { if (v >= 1) return money() + (Math.round(v * 10) / 10).toFixed(1) + 'M'; const k = v * 1000; return money() + (k >= 10 ? Math.round(k) : (Math.round(k * 10) / 10)) + 'K'; }
  function fmtW(v) { return v >= 1000 ? money() + (Math.round(v / 100) / 10).toString().replace(/\.0$/, '') + 'K' : money() + Math.round(v); }
  function ord(n) { const s = ['th','st','nd','rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  const TITLES = [[0, 'Nobody'], [10, 'Local name'], [20, 'Mud legend'], [35, 'Rising coach'], [50, 'Respected'], [65, 'Renowned'], [80, 'Elite']];
  function nextTitle(r) { return TITLES.find(t => t[0] > r) || null; }
  function repTitle(r) { let t = TITLES[0][1]; TITLES.forEach(x => { if (r >= x[0]) t = x[1]; }); return t; }
  function repTitleOld(r) { return r < 10 ? 'Nobody' : r < 20 ? 'Local name' : r < 35 ? 'Mud legend' : r < 50 ? 'Rising coach' : r < 65 ? 'Respected' : r < 80 ? 'Renowned' : 'Elite'; }

  return {
    get S() { return S; }, set S(v) { S = v; },
    get WEEKS() { return weeks(); }, MONTHS, calNow, calLabel, advanceWeek, simToNext, tournTable, zoneRules, zoneWord, conditions, get CAL() { ensureCal(); return S.cal; }, NATIONS, CURRENCIES, loadWorld, starters, get START_REGIONS() { return Object.values(NATIONS).filter(n => n.startable); }, clubPreview, setCurrency, paletteFor, STYLES, COUNTERS, maxCounters, counterHit, scoutReport, scoutQ, scoutRatings, scoutAlloc, setScoutAlloc, ensureAI, leagueN, safeLine, fullName, TIER, ATTR, ATTR_SHORT, FORMATIONS, LAYOUT, SCOUTS, SHOUTS, PHASES, STAT_LABELS: { tactics: 'Tactics', manage: 'Man-management', youth: 'Youth development', negotiate: 'Negotiation' },
    begin, pickScout, chooseClub, clubPool, tierName, stars, ovr, value, clubById, userClub, playerById, anyPlayer, autoLineup, chemistry, teamOvr, strength,
    standings, position, wageBill, wageRoom, windowOpen, windowInfo, marketRows, AGE_GROW, askingPrice, negotiation, bidMood, agentHint, submitBid, valueRange, rateBuy, rateSale, rateRenewal, termsMood, offerTerms,
    respondOffer, renew, renewCost, release, shiftBudget, sendScout, scoutWeeks, weekFixture, startMatch, stepMatch, resolveChance, shout, sub, completeWeek,
    seasonEnd, sackedMidSeason, nextSeason, liveShout, queueSub, teamTalk, resolveStop, resolveDanger, stopDefault, chanceBase, shotCapped, LATE, tactScale, coachSkillCost, trainCoach, nextTitle, SCOUT2_REP, xpNeed, trainDiscount, tripCost, continentOf, tripReach, topUpScoutFund, scoutFundBack, fundBackAmt, resolveDefend, shotSwipe, unlockScout2, shotOutcome2, regionOpen, spendMorale, spendBoard, chemScore, trainCost, trainPlayer, scoutUpgradeCost, upgradeScoutXP, scoutMarket, hireScout, isKnown, scoutPlayer, counterOffer, preview, chanceInfo, shotOutcome, shotWindow, ZONES, gainXp, rarity, levelUp, coachRating, fillLineup, clubLabel, sellerKit, fmtM, fmtW, ord, repTitle, clamp, rnd, quickSim, aiStrength, newClub,
  };
})();

export { TL };
