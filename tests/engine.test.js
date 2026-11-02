// Headless engine checks: node tests/engine.test.js
// Loads the TL engine from src/sim/engine.js with the real world data and plays career starts and season ends.
const fs = require('fs');
const path = require('path'), root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/sim/engine.js'), 'utf8').replace(/^export \{ TL \};?\s*$/m, '');   // the engine module, minus its export line
const TL = new Function(src + '; return TL;')();
TL.loadWorld(JSON.parse(fs.readFileSync(path.join(root, 'data/nations.json'), 'utf8')));
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('  FAIL', m); } };
for (const nation of ['norway', 'colombia', 'korea']) {
  const S = TL.begin({ nation, currency: 'GBP', name: 'Test', born: '', age: 34, look: {} });
  TL.pickScout('local');
  ok(S.options.length === 1, 'hometown is the only option');
  ok(TL.fmtM(6.8) === '£6.8M' && TL.fmtW(18000) === '£18K', 'currency symbol: ' + TL.fmtM(6.8));
  ok(S.stars.every(s => s.club), 'stars have clubs');
  TL.chooseClub(0);
  const n = TL.NATIONS[nation].leagueSize, L = TL.S.league;
  ok(L.clubs.length === n, `league size ${L.clubs.length} vs ${n}`);
  ok(TL.WEEKS === 2 * (n - 1), `weeks ${TL.WEEKS}`);
  ok(new Set(L.clubs.map(c => c.short)).size === n, 'unique codes in league');
  ok(L.fixtures.every(r => r.length === n / 2), 'every club plays every week');
  const me = TL.userClub();
  const p = me.players[0];
  console.log(`${nation.padEnd(9)} clubs=${L.clubs.length} weeks=${TL.WEEKS} windows=${JSON.stringify(TL.S.windows)} board=${TL.S.board.label} goals=${TL.S.board.goals.map(g => g.week + ':' + g.n).join(',')}`);
  console.log(`          club=${me.name} (${me.short}, ${me.town}) player="${p.n}" full="${TL.fullName(p.fn, p.n.split(' ').slice(1).join(' '), p.nat)}" home=${p.home} star=${TL.fullName(TL.S.stars[0].fn, TL.S.stars[0].ln)} @ ${TL.S.stars[0].club}`);
  // force a season end, then take an offer abroad if one exists
  TL.S.week = TL.WEEKS + 1; TL.S.seasonOver = true;
  const end = TL.seasonEnd();
  ok(end && end.pos >= 1, 'season end');
  const idx = end.offers.findIndex(o => o.abroad);
  TL.nextSeason(idx >= 0 ? idx : null);
  ok(TL.S.league.clubs.length === TL.NATIONS[TL.S.nation].leagueSize, 'next season league size');
  console.log(`          season 2: nation=${TL.S.nation} tier=${TL.S.league.tier} clubs=${TL.S.league.clubs.length} weeks=${TL.WEEKS} (offers: ${end.offers.map(o => o.name + (o.abroad ? ' ✈' : '')).join(', ') || 'none'})`);
}
// every starter hometown: right club, palette attached, fixed rival in the league
const CUR = ['EUR', 'GBP', 'USD'];
for (const nation of Object.keys(TL.NATIONS)) TL.starters(nation).forEach((h, i) => {
  TL.begin({ nation, currency: CUR[i % CUR.length], hometown: h.wid, name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const me = TL.userClub(), riv = TL.clubById(TL.S.league.rival);
  ok(me.wid === h.wid, `${h.town}: club is the hometown`);
  ok(me.palette && me.palette.primary, `${h.town}: palette attached`);
  if (h.starter && h.starter.palette) ok(me.palette.primary === h.starter.palette.primary, `${h.town}: starter palette preserved`);
  if (h.starter && h.starter.rival) ok(riv && riv.wid === h.starter.rival, `${h.town}: rival is ${h.rivalName}, got ${riv && riv.name}`);
  ok(TL.fmtM(1).startsWith({ EUR: '€', GBP: '£', USD: '$' }[CUR[i % CUR.length]]), `${h.town}: currency`);
  if (i === 0) console.log(`  ${nation.padEnd(9)} ${h.town.padEnd(11)} ${me.short} ${me.palette.name.padEnd(10)} rival=${riv ? riv.name : '-'} ${TL.fmtM(6.8)}`);
});
{
  ok(TL.START_REGIONS.map(n => n.id).sort().join(',') === 'iberia,nordic', 'only fictional peninsula worlds are new-career starts');
  for (const nation of ['iberia', 'nordic']) {
    const options = TL.starters(nation);
    ok(options.length === 16, `${nation}: 16 clubs in the starting tier`);
    const choice = options[7], before = TL.clubPreview(nation, choice.wid), again = TL.clubPreview(nation, choice.wid);
    ok(JSON.stringify(before) === JSON.stringify(again), `${nation}: club preview is stable`);
    ok(['attack', 'midfield', 'defense'].every(k => before.stats[k] >= 1), `${nation}: preview has attack, midfield and defense ratings`);
    ok(before.stars.length === 3 && before.stars.every(p => p.n && p.pos), `${nation}: preview shows three spotlight players`);
    const S = TL.begin({ nation, hometown: choice.wid, currency: 'EUR', name: 'Test', born: '', age: 34, look: {} });
    ok(S.options.length === 16 && S.options[0].wid === choice.wid, `${nation}: selected club is first in the startup choices`);
    TL.pickScout('local'); TL.chooseClub(0);
    const chosen = TL.userClub();
    ok(chosen.wid === choice.wid && TL.S.league.clubs.length === 16, `${nation}: selected club starts a full league`);
    ok(before.stars.every(p => chosen.players.some(x => x.n === p.n && x.pos === p.pos && TL.ovr(x) === TL.ovr(p))), `${nation}: spotlight players match the selected squad`);
  }
}
// shot model (DESIGN.md §8.6a): capped roll, grade outside s, off frame = deflections only
{
  const base = .38, sh = { a: [60, 60, 40, 60, 60] }, ctx = { lane: 0, dist: 'box' };
  const P = inp => TL.shotCapped(inp, sh, 55, 0, 0, ctx, base);
  const off = P({ gx: 1.3, gh: .4, power: .8, curve: 0, grade: 'perfect' });
  const avg = P({ gx: .35, gh: .45, power: .5, curve: 0, grade: null });
  const perf = P({ gx: .85, gh: .8, power: .78, curve: 0, grade: 'perfect' });
  const rocket = P({ gx: .85, gh: .8, power: .95, curve: 0, grade: 'perfect', type: 'power' });
  ok(off.p === .04, 'off frame p = 0.04, got ' + off.p);
  ok(perf.xg.after === perf.p && perf.xg.before === base, 'xg before/after reported');
  const delta = perf.p - avg.p;
  ok(delta >= .15 && delta <= .25, 'perfect beats average by 0.15–0.25, got ' + delta.toFixed(3));
  ok(rocket.p > perf.p, 'power shot PERFECT pays more');
  console.log(`  shot p: off=${off.p} avg=${avg.p.toFixed(3)} perfect=${perf.p.toFixed(3)} rocket=${rocket.p.toFixed(3)} (base ${base})`);
  // labels and honesty: 2000 rolls — off-frame goals are always deflections, woodwork only from the band
  let defl = 0, offGoals = 0, badPost = 0;
  for (let i = 0; i < 2000; i++) {
    const a = P({ gx: 1.2, gh: .5, power: .8, curve: 0, grade: null }); if (a.goal) { offGoals++; if (a.label === 'DEFLECTED IN!') defl++; }
    const b = P({ gx: .2, gh: .4, power: .8, curve: 0, grade: null }); if (b.why === 'post' || b.why === 'bar') badPost++;
  }
  ok(offGoals === defl, `every off-frame goal is DEFLECTED IN! (${defl}/${offGoals})`);
  ok(badPost === 0, 'no woodwork from a central aim, got ' + badPost);
}
// scouting & opposition intel (DESIGN.md §9)
{
  TL.begin({ nation: 'norway', currency: 'EUR', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const tierAt = share => { const a = TL.scoutAlloc(); a.youth = (100 - share) / 2; a.opp = share; a.senior = (100 - share) / 2; TL.S.report = null; return TL.scoutReport(); };
  const lo = tierAt(0), hi = tierAt(100);
  ok(lo.tier === 'Rumour' && hi.q > lo.q, `allocation drives report quality (${lo.tier} q${lo.q.toFixed(2)} → ${hi.tier} q${hi.q.toFixed(2)})`);
  ok(lo.threats.length === 1 && hi.threats.length >= 2, 'better reports reveal more threats');
  // a Dossier never lies about the formation
  TL.S.scout.stars = 5; let wrong = 0;
  for (let i = 0; i < 40; i++) { const r = tierAt(100); const opp = TL.clubById(r.oppId); if (r.tier === 'Dossier' && r.formation.shown !== opp.formation) wrong++; }
  ok(wrong === 0, 'Dossier formation is always right');
  const r = tierAt(60), opp = TL.clubById(r.oppId);
  const right = Object.keys(TL.COUNTERS).find(id => TL.COUNTERS[id].beats !== 'threat' && TL.COUNTERS[id].beats.includes(opp.style[0]));
  if (right) ok(TL.counterHit(right, opp, null) === 1, 'counter beats the primary style');
  ok(TL.counterHit('mark', opp, null) === 1, 'double-mark always applies');
  TL.S.pmCounters = ['mark', right || 'deep', 'over', 'rest'];
  const m = TL.startMatch();
  ok(m && m.counters.length === TL.maxCounters(), 'match takes at most maxCounters countermeasures: ' + (m && m.counters.join(',')));
  ok(m.marked.length === 1 && m.threats.length >= 1, 'double-marked star and revealed threats carried into the match');
  console.log(`  report: ${r.tier} · ${opp.name} plays ${opp.formation} (${TL.STYLES[opp.style[0]].name} / ${TL.STYLES[opp.style[1]].name}) · shown ${r.formation.shown} @${Math.round(r.formation.conf * 100)}% · threats ${r.threats.map(t => t.n).join(', ')}`);
}
// season calendar (DESIGN.md §10): play every week of a full season in each nation
function playMatch() {
  const m = TL.startMatch(); let g = 0;
  while (!m.done && g++ < 600) {
    if (m.pending) { const pt = m.pending.type; if (pt === 'chance') TL.resolveChance(m, 'auto'); else if (pt === 'defend') TL.resolveDanger(m, 'stay', true); else if (pt === 'half') m.pending = null; else TL.resolveStop(m, TL.stopDefault(m.pending, m), true); continue; }
    TL.stepMatch(m);
  }
  TL.completeWeek();
}
for (const nation of ['norway', 'colombia', 'korea']) {
  TL.begin({ nation, currency: 'EUR', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  TL.S.coach.rep = 0;   // keep the test on the same nation
  TL.S.board.conf = 100; const keepJob = () => { if (TL.S.board) TL.S.board.conf = Math.max(TL.S.board.conf, 60); };
  // jump to season 2 so the whole calendar (pre-season → end) is exercised
  while (!TL.S.seasonOver && !TL.S.sacked) { keepJob(); if (TL.weekFixture()) playMatch(); else TL.advanceWeek(); }
  if (TL.S.sacked) { TL.sackedMidSeason(); } else TL.seasonEnd();
  TL.nextSeason(null);
  const cal = TL.CAL, N = TL.WEEKS, kinds = {}; cal.forEach(e => kinds[e.phase] = (kinds[e.phase] || 0) + 1);
  ok(cal[0].phase === 'pre' && TL.S.calIdx === 0, `${nation}: new season starts in pre-season`);
  ok(cal.filter(e => e.md).length === N, `${nation}: calendar holds all ${N} matchdays`);
  let weeksPlayed = 0, matches = 0, windowsSeen = 0, wasOpen = false, events = new Set();
  while (!TL.S.seasonOver && !TL.S.sacked && weeksPlayed < 200) {
    const wi = TL.windowInfo(); if (wi.open && !wasOpen) windowsSeen++; wasOpen = wi.open;
    keepJob(); if (TL.weekFixture()) { playMatch(); matches++; } else TL.advanceWeek();
    (TL.S.weekEvents || []).forEach(ev => events.add(ev.k)); weeksPlayed++;
  }
  ok(TL.S.seasonOver || TL.S.sacked, `${nation}: season reaches its end`);
  if (TL.S.sacked) console.log(`  ${nation.padEnd(9)} sacked after ${weeksPlayed} weeks (week ${TL.S.week}) phases=${JSON.stringify(kinds)}`);
  if (TL.S.seasonOver) {
    ok(TL.S.week - 1 === N, `${nation}: all ${N} matchdays played (S.week ${TL.S.week})`);
    const ps = TL.S.league.clubs.map(c => TL.S.league.table[c.id].p);
    ok(ps.every(x => x === N), `${nation}: every club played ${N} (${Math.min(...ps)}–${Math.max(...ps)})`);
    if (nation === 'colombia') ok((TL.S.titles || []).filter(t => t.season === TL.S.season).length === 2, 'colombia: Apertura and Finalización both crowned a champion');
    const end = TL.seasonEnd();
    console.log(`  ${nation.padEnd(9)} weeks=${weeksPlayed} your matches=${matches} phases=${JSON.stringify(kinds)} windows=${windowsSeen} events=${[...events].join(',')} → ${TL.ord(end.pos)} (${end.outcome}) titles=${(TL.S.titles || []).map(t => t.name + ':' + t.club).join(' | ')}`);
  }
}
// shot camera (UI script): world left must draw on screen left for every preset and shooter position
{
  const ui = fs.readFileSync(path.join(root, 'src/ui/app.js'), 'utf8'), a = ui.indexOf('// ---------- camera:'), b = ui.indexOf('function keeperFrame');
  const make = new Function('TL', 'U', 'Math', ui.slice(a, b) + '; return { makeCam, CAMS };');
  let bad = 0, clipped = 0, n = 0;
  for (const dist of ['close', 'box', 'edge']) for (const lane of [-.8, 0, .8]) for (let i = 0; i < 7; i++) for (const side of [.01, .99]) {
    const seq = [.5, (i + .01) / 7, side]; let k = 0; const M = Object.create(Math); M.random = () => seq[Math.min(k++, 2)];
    const cam = make({ clamp: (v, x, y) => Math.max(x, Math.min(y, v)) }, { lastCam: -1 }, M).makeCam({ dist, lane });
    n++; if (!(cam.g(-1, 0).x < cam.g(1, 0).x && cam.g(0, 1).y < cam.g(0, 0).y)) bad++;
    const b = cam.goalBounds;
    if (b.left < 16 || b.right > 304 || b.top < 16 || b.bottom > 234) clipped++;
  }
  ok(bad === 0, `camera handedness: ${n - bad}/${n} views have left-left and up-up`);
  ok(clipped === 0, `full goal stays inside the shot frame: ${n - clipped}/${n} camera and shooter combinations`);
}
// transfer talks: counters come down toward you but never below their real floor; insults hold; patience ends talks
{
  TL.begin({ nation: 'norway', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const S = TL.S; S.budget = 50;
  const others = S.league.clubs.filter(c => c.id !== S.clubId).flatMap(c => c.players);
  let below = 0, held = 0, moved = 0, ended = 0, rangeOk = 0, ranged = 0;
  others.slice(0, 40).forEach(p => {
    S.negotiations = {}; const n = TL.negotiation(p), ask0 = n.ask;
    const r1 = TL.submitBid(p, n.walk * .5, {}, null);           // insulting
    if (r1.kind === 'insult' && n.ask === ask0) held++;
    const r2 = TL.submitBid(p, n.walk * .9, {}, null);            // close
    if (r2.kind === 'counter' && (n.ask < ask0 || (ask0 < .05 && n.ask <= ask0))) moved++;   // tiny fees round to the nearest thousand
    if (n.ask < n.walk) below++;
    const r3 = TL.submitBid(p, n.walk * .8, {}, null);            // third strike
    if (r3.kind === 'walk' && n.stage === 'dead') ended++;
    S.known = S.known || {}; S.known[p.id] = true; const rg = TL.valueRange(p);
    if (rg) { ranged++; if (rg[0] <= TL.value(p) * 1.001 && rg[1] >= TL.value(p) * .999) rangeOk++; }
  });
  ok(held === 40, `an insult moves nothing (${held}/40)`);
  ok(moved === 40, `a close offer brings a counter (${moved}/40)`);
  ok(below === 0, 'a counter never drops below their real floor');
  ok(ended === 40, `three misses end talks (${ended}/40)`);
  ok(ranged === 40 && rangeOk >= 36, `scout range brackets the true value (${rangeOk}/${ranged})`);
  S.negotiations = {}; const p = others[0], n = TL.negotiation(p);
  const r = TL.submitBid(p, n.ask, {}, null); ok(r.ok && n.stage === 'terms', 'paying their price always agrees the fee');
}
// deal ratings: cheap buys rate well, overpaying rates badly, every deal lands in the history with its rating
{
  TL.begin({ nation: 'norway', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const S = TL.S, p = S.league.clubs.find(c => c.id !== S.clubId).players[0], v = TL.value(p), fair = Math.max(60, Math.round(v * 1e6 * .006 / 10) * 10);
  const steal = TL.rateBuy(p, v * .6, fair * .8), rob = TL.rateBuy(p, v * 1.6, fair * 1.5);
  ok(steal.g === 'A' && 'DF'.includes(rob.g), `buy ratings: steal ${steal.g}, overpay ${rob.g}`);
  ok(steal.notes.some(n => /under his value/.test(n)) && rob.notes.some(n => /over his value/.test(n)), 'buy notes say why');
  ok(TL.rateSale(p, v * 1.4).g === 'A' && 'DF'.includes(TL.rateSale(p, v * .7).g), 'sale ratings follow the fee against value');
  const old = { ...p, age: 33 }; ok(TL.rateRenewal(old, 60, 4).score < TL.rateRenewal(old, 60, 1).score, 'a long deal for an old player rates worse');
  S.budget = 50; S.negotiations = {}; const n = TL.negotiation(p); TL.submitBid(p, n.ask, {}, null); n.wFloor = 1; TL.offerTerms(p, Math.max(n.demand, 60), 2);
  const l = S.ledger[0]; ok(l && l.t === 'in' && l.pid === p.id && l.rating && l.from, 'a signing is recorded with its rating and selling club');
  const mine = TL.userClub().players.find(x => x.id !== p.id); S.offers = [{ id: 'o1', hist: [], pid: mine.id, from: S.league.clubs[1].name, fee: TL.value(mine), open: TL.value(mine), max: TL.value(mine) * 1.2, patience: 3, expires: S.week + 2 }];
  TL.respondOffer('o1', true); ok(S.ledger[0].t === 'out' && S.ledger[0].rating, 'a sale is recorded with its rating');
  const r = TL.userClub().players[2]; S.wageCap = 1e9; const rr = TL.renew(r.id, TL.renewCost(r), 2); ok(rr.ok && S.ledger[0].t === 'renew' && S.ledger[0].rating, 'a renewal is recorded with its rating');
}
// prize money: finishing higher pays more, champions most, and staying puts it in next season's budget
{
  TL.begin({ nation: 'norway', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const S = TL.S, tbl = S.league.table, me = S.clubId, others = S.league.clubs.filter(c => c.id !== me);
  others.forEach((c, i) => { tbl[c.id].pts = 40 - i; }); tbl[me].pts = 99; S.week = TL.WEEKS + 1; S.seasonOver = true; S.board.target = 16;
  const top = TL.seasonEnd(); ok(top.champion && top.prize.lines[0].label === 'League champions', 'champions are paid as champions');
  S.history.pop(); tbl[me].pts = -5; S.end = null; const bottom = TL.seasonEnd();
  ok(top.prize.total > bottom.prize.total * 5 && bottom.prize.total > 0, `prize scales with position (${top.prize.total} v ${bottom.prize.total})`);
  S.end = top; S.end.sacked = false; S.end.offers = []; const before = top.prize.total; TL.nextSeason(null);
  ok(S.lastPrize === before && S.budget > before, 'staying adds the prize to next season\'s budget');
}
// scout fund: money you move in can come back out, the club's own grant can't
{
  TL.begin({ nation: 'norway', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const S = TL.S, b0 = S.budget, f0 = S.scoutFund;
  ok(!TL.scoutFundBack().ok, 'nothing to take back before a top-up');
  TL.topUpScoutFund(); const moved = S.fundIn; ok(moved > 0 && S.scoutFund > f0, 'top-up moves money in');
  const r = TL.scoutFundBack(); ok(r.ok && Math.abs(S.budget - b0) < 1e-6 && Math.abs(S.scoutFund - f0) < 1e-6, 'taking it back restores both');
  ok(!TL.scoutFundBack().ok, 'the grant itself stays in the fund');
}
// scouting abroad: every country is open from day one; distance sets cost and time; finds come from that country
{
  TL.begin({ nation: 'norway', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const S = TL.S; S.scout.stars = 1;
  ok(TL.tripReach('norway') === 0 && TL.tripReach('england') === 1 && TL.tripReach('japan') === 2, 'trip reach: home, same continent, further');
  ok(TL.scoutWeeks('england', 0) < TL.scoutWeeks('brazil', 0) && TL.tripCost('england') < TL.tripCost('brazil'), 'further trips take longer and cost more');
  for (const region of ['spain', 'japan', 'argentina']) {
    S.scoutFund = 99; S.scout.job = null; S.prospects = [];
    ok(TL.sendScout({ pos: 'ANY', focus: 'Technical', age: 'ANY', region }, 0), `a 1-star scout can go to ${region}`);
    let g = 0; while (S.scout.job && g++ < 10) { if (TL.weekFixture()) { TL.S.board.conf = 100; playMatch(); } else TL.advanceWeek(); }
    const clubs = new Set(TL.NATIONS[region].clubs.map(c => c.name)), found = (S.prospects || []).filter(p => p.region);
    ok(found.length > 0 && found.every(p => p.club === 'free' || clubs.has(p.from)), `${region}: finds come from ${region} clubs (${found.length})`);
  }
}
// growth: players improve on their own every week, young ones fastest, never past potential, not after 30
{
  TL.begin({ nation: 'norway', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const S = TL.S, uc = TL.userClub(), ovr = p => TL.ovr(p);
  const mk = (age) => { const p = JSON.parse(JSON.stringify(uc.players[0])); p.id = 9000 + age * 10 + Math.floor(Math.random() * 9); p.age = age; p.a = [40, 40, 40, 40, 40]; p.pot = 80; p.g = 0; return p; };
  const young = Array.from({ length: 6 }, () => mk(19)), mid = Array.from({ length: 6 }, () => mk(26)), old = Array.from({ length: 6 }, () => mk(32));
  const all = young.concat(mid, old); uc.players.push(...all); const start = new Map(all.map(p => [p.id, ovr(p)]));
  S.board.conf = 100; let wk = 0;
  while (!S.seasonOver && wk++ < 80) { S.board.conf = Math.max(S.board.conf, 60); if (TL.weekFixture()) playMatch(); else TL.advanceWeek(); }
  const gain = ps => ps.reduce((a, p) => a + ovr(p) - start.get(p.id), 0) / ps.length;
  ok(gain(young) > gain(mid) && gain(mid) > 0 && gain(old) === 0, `growth by age: 19→+${gain(young).toFixed(1)}, 26→+${gain(mid).toFixed(1)}, 32→+${gain(old).toFixed(1)}`);
  ok(all.every(p => ovr(p) <= p.pot), 'nobody grows past potential');
  ok((S.growth || []).length > 0 && S.growth.every(g => g.pid != null && g.to > 0), 'growth is logged');
  console.log(`  growth  19yo +${gain(young).toFixed(1)} · 26yo +${gain(mid).toFixed(1)} · 32yo +${gain(old).toFixed(1)} over a season`);
}
// worldwide jobs: take a job in every job-offer country and play its whole season
{
  const world = Object.keys(TL.NATIONS).filter(k => !(TL.NATIONS[k].starters || []).length);
  ok(world.length >= 10, `job-offer countries: ${world.length}`);
  const lines = [];
  for (const nation of world) {
    const N0 = TL.NATIONS[nation];
    ok(N0.clubs.length === 64 && [0, 1, 2, 3].every(t => N0.clubs.filter(c => c.tier === t).length === 16), `${nation}: 4 tiers of 16 clubs`);
    ok(new Set(N0.clubs.map(c => c.code)).size === 64 && new Set(N0.clubs.map(c => c.town)).size === 64, `${nation}: unique codes and towns`);
    ok(N0.clubs.every(c => c.kit.every(k => /^#[0-9A-F]{6}$/i.test(k)) && c.kit[0] !== c.kit[1]), `${nation}: two-colour kits`);
    TL.begin({ nation: 'norway', currency: 'EUR', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
    TL.S.week = TL.WEEKS + 1; TL.S.seasonOver = true; const end = TL.seasonEnd();
    const club = TL.NATIONS[nation].clubs.find(c => c.tier === 1), info = { name: club.name, c1: club.kit[0], c2: club.kit[1], code: club.code, town: club.town, wid: club.id, crest: club.crest };
    end.offers.push({ ...info, nation, abroad: true, tier: 1, q: 0, target: 'Finish top 10', budget: .6 });
    TL.nextSeason(end.offers.length - 1);
    ok(TL.S.nation === nation && TL.S.league.clubs.length === 16, `${nation}: moved, league of 16`);
    TL.S.board.conf = 100; const keepJob = () => { TL.S.board.conf = Math.max(TL.S.board.conf, 60); };
    let weeks = 0, matches = 0, windows = 0, open = false;
    while (!TL.S.seasonOver && !TL.S.sacked && weeks < 200) { const wi = TL.windowInfo(); if (wi.open && !open) windows++; open = wi.open; keepJob(); if (TL.weekFixture()) { playMatch(); matches++; } else TL.advanceWeek(); weeks++; }
    ok(TL.S.seasonOver, `${nation}: season reaches its end`);
    ok(TL.S.league.clubs.every(c => TL.S.league.table[c.id].p === TL.WEEKS), `${nation}: every club played ${TL.WEEKS}`);
    ok(windows === 2, `${nation}: two transfer windows (${windows})`);
    const e2 = TL.seasonEnd();
    lines.push(`${nation}:${TL.CAL[0].month}→${TL.CAL[TL.CAL.length - 1].month} ${matches}m ${TL.ord(e2.pos)}`);
  }
  console.log('  world  ' + lines.join(' · '));
}
console.log(fail ? `${fail} FAILURES` : 'ALL CHECKS PASSED');
if (fail) process.exitCode = 1;
// abroad: a well-known manager gets foreign offers; take one and check the new league
{
  const fs2 = require('fs');
  TL.begin({ nation: 'norway', name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  TL.S.coach.rep = 80;
  let end, idx = -1, tries = 0;
  while (idx < 0 && tries++ < 50) { TL.S.end = null; end = TL.seasonEnd(); idx = end.offers.findIndex(o => o.abroad); TL.S.history.pop(); }
  console.log('abroad offer after', tries, 'tries:', idx >= 0 ? end.offers[idx].name + ' (' + end.offers[idx].nation + ', tier ' + end.offers[idx].tier + ')' : 'none');
  if (idx >= 0) {
    TL.nextSeason(idx);
    const L = TL.S.league, n = TL.NATIONS[TL.S.nation].leagueSize;
    console.log(`moved to ${TL.S.nation}: league ${L.clubs.length}/${n}, weeks ${TL.WEEKS}, stars ${TL.S.stars.map(s => TL.fullName(s.fn, s.ln)).slice(0, 2).join(', ')}`);
    const p = TL.userClub().players[0]; console.log('player sample:', p.n, '/', TL.fullName(p.fn, p.n.split(' ').slice(1).join(' '), p.nat));
    if (L.clubs.length !== n) { console.log('FAIL abroad league size'); process.exitCode = 1; }
  }
}
