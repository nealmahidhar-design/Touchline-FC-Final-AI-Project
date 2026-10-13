// Headless engine checks: node tests/engine.test.js
// Loads the TL engine from touchline.html with the real world data and plays career starts and season ends.
const fs = require('fs');
const path = require('path'), root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'touchline.html'), 'utf8');
const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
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
  TL.begin({ nation, currency: CUR[i], hometown: h.wid, name: 'T', born: '', age: 34, look: {} }); TL.pickScout('local'); TL.chooseClub(0);
  const me = TL.userClub(), riv = TL.clubById(TL.S.league.rival);
  ok(me.wid === h.wid, `${h.town}: club is the hometown`);
  ok(me.palette && me.palette.primary === h.starter.palette.primary, `${h.town}: palette attached`);
  if (h.starter.rival) ok(riv && riv.wid === h.starter.rival, `${h.town}: rival is ${h.rivalName}, got ${riv && riv.name}`);
  ok(TL.fmtM(1).startsWith({ EUR: '€', GBP: '£', USD: '$' }[CUR[i]]), `${h.town}: currency`);
  console.log(`  ${nation.padEnd(9)} ${h.town.padEnd(11)} ${me.short} ${me.palette.name.padEnd(10)} rival=${riv ? riv.name : '-'} ${TL.fmtM(6.8)}`);
});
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
