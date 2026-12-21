// Server tests: only today's puzzle is served, no date can be asked for, an unchecked day is never served, and the tracker handler checks its input.
const { test, atest, done, assert, eq, days } = require('./lib.js');
const D = days();
process.env.CROSSBIX_NOW = '2026-12-20T15:00:00Z';
const { today, dateInZone, clock, servable, publicDay } = require('../src/days.js');
const day = require('../api/day.js');
const call = query => { let out; const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(o) { out = o; } }; day({ query }, res); return out; };
test("today comes from the server clock in the player's time zone", () => {
  const r = call({ tz: 'UTC' }); eq(r.status, 'ok'); eq(r.date, '2026-12-20'); eq(r.puzzle.date, '2026-12-20'); eq(r.puzzle.number, 4);
  eq(dateInZone(Date.parse('2026-12-20T23:30:00Z'), 'Asia/Tokyo'), '2026-12-21'); eq(dateInZone(Date.parse('2026-12-20T02:00:00Z'), 'America/Los_Angeles'), '2026-12-19');
  eq(dateInZone(Date.parse('2026-12-20T12:00:00Z'), 'Not/AZone'), '2026-12-20');
});
test('no date in the request opens another day', () => {
  const a = call({ tz: 'UTC' });
  for (const q of [{ tz: 'UTC', date: '2026-12-25' }, { date: '2026-12-25' }, { tz: 'UTC', day: '1', d: '2026-12-18', crossbix_now: '2026-12-18' }]) eq(call(q).puzzle.date, a.puzzle.date);
});
test('the answer holds one day only, with no stored solution path and no generator notes', () => {
  const r = JSON.stringify(call({ tz: 'UTC' })); for (const d of D) if (d.date !== '2026-12-20') assert(!r.includes('"date":"' + d.date + '"'));
  const p = call({ tz: 'UTC' }).puzzle;
  for (const k of ['path', 'attempts', 'rejects', 'blacks', 'cluesChecked']) assert(!(k in p), k + ' leaked');
  eq(Object.keys(p).sort(), ['date', 'free', 'metric', 'number', 'nums', 'order', 'par', 'size', 'slots', 'solution', 'start']);
  for (const s of p.slots) eq(Object.keys(s).sort(), ['cells', 'clue', 'dir', 'display', 'num']);
});
test('before the first day and after the last there is no puzzle to play', () => {
  const a = today('UTC', Date.parse('2026-12-16T12:00:00Z')); eq(a.status, 'before'); assert(!a.puzzle);
  const b = today('UTC', Date.parse(D[D.length - 1].date + 'T12:00:00Z') + 3 * 86400000); eq(b.status, 'after'); assert(!b.puzzle);
});
test('a day without checked clues is never served', () => {
  const d = D[3], list = D.map(x => ({ ...x }));
  const t = (mut) => { const copy = JSON.parse(JSON.stringify(d)); mut(copy); return today('UTC', Date.parse(d.date + 'T12:00:00Z'), [copy]); };
  eq(t(c => { c.cluesChecked = false; }).status, 'missing'); eq(t(c => { c.slots[0].clue = ''; }).status, 'missing'); eq(t(c => { c.slots[1].clue = c.slots[1].answer; }).status, 'missing'); eq(t(c => { delete c.cluesChecked; }).status, 'missing');
  eq(t(() => {}).status, 'ok'); assert(D.every(servable) && list.length === D.length);
});
test('a day with no entry in the stock says so, rather than serving a neighbour', () => {
  const list = D.filter(x => x.date !== '2026-12-20'); const r = today('UTC', Date.parse('2026-12-20T12:00:00Z'), list); eq(r.status, 'missing'); assert(!r.puzzle);
});
test('a production deployment ignores the pinned clock', () => {
  process.env.VERCEL_ENV = 'production'; const before = clock(); delete process.env.VERCEL_ENV;
  assert(Math.abs(before - Date.now()) < 5000); assert(Math.abs(clock() - Date.parse('2026-12-20T15:00:00Z')) < 1);
});
test('publicDay leaves out the stored path', () => { assert(!('path' in publicDay(D[0]))); });
const P = [];
P.push(atest('the tracker handler refuses bad input and a missing key', async () => {
  const { readDays, readDay, createResultsHandler, trackerBody } = require('../src/dgt-server.js');
  eq(readDays({ days: [{ date: '2026-12-20', result: 'Crossbik’s' }] }).length, 1); eq(readDay({ date: '2026-02-30', result: 'x' }), null); eq(readDays({ days: [] }), null);
  const out = {}; const res = { status(c) { out.code = c; return this; }, json(o) { out.body = o; } };
  await createResultsHandler({ gameUrl: 'u', gameName: 'Crossbik’s', env: {} })({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { days: [{ date: '2026-12-20', result: 'r' }] } }, res); eq(out.code, 500);
  await createResultsHandler({ gameUrl: 'u', gameName: 'Crossbik’s', env: {} })({ method: 'GET', headers: {} }, res); eq(out.code, 405);
  eq(trackerBody('a@b.c', 'https://crossbiks.adamgriffis.me/', 'Crossbik’s', { date: '2026-12-20', result: 'r' }).gameName, 'Crossbik’s');
  const calls = []; const fetchImpl = async u => { calls.push(u); if (u.includes('/auth/v1/user')) return { ok: true, json: async () => ({ id: 'p', email: 'a@b.c' }) }; if (u.includes('dgt_sync')) return { ok: true, json: async () => [{ enabled: true }] }; return { ok: true, json: async () => ({}) }; };
  await createResultsHandler({ gameUrl: 'u', gameName: 'Crossbik’s', env: { VITE_ACCOUNT_SUPABASE_URL: 'https://s', VITE_ACCOUNT_SUPABASE_KEY: 'k', DGT_KEY: 'd' }, fetchImpl })({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { days: [{ date: '2026-12-20', result: 'r' }] } }, res);
  eq(out.body.dates, ['2026-12-20']); assert(calls.some(u => u.includes('daily-game-tracker')));
}));
test('the tracker endpoint names this game', () => {
  const fs = require('fs'), path = require('path');
  const api = fs.readFileSync(path.join(__dirname, '../api/dgt-result.js'), 'utf8'); assert(api.includes("gameName: 'Crossbik’s'") && api.includes('crossbiks.adamgriffis.me'));
});
test('account results: the game id is this game and nothing is left over from another game', () => {
  const fs = require('fs'), src = fs.readFileSync(require('path').join(__dirname, '../src/account.mjs'), 'utf8');
  assert(/validResult/.test(src) && /GAME_ID = 'crossbix'/.test(src) && !/full-rack|fogbound|regattle|alembic/i.test(src));
});
P.push(atest('the account module keeps only well-formed results', async () => {
  const A = await import('../src/account.mjs');
  const ok = { moves: 7, par: 5 };
  assert(A.validResult(ok)); assert(A.validResult({ moves: 5, par: 5 })); assert(!A.validResult({ moves: 4, par: 5 }), 'fewer than par cannot happen'); assert(!A.validResult({ moves: 0, par: 0 })); assert(!A.validResult({ moves: 'x', par: 5 })); assert(!A.validResult({ moves: 7.5, par: 5 })); assert(!A.validResult(null));
  eq(Object.keys(A.cleanResults({ '2026-12-20': ok, '2026-13-40': ok, '2026-12-21': { moves: 1 } })), ['2026-12-20']);
  eq(A.mergeResults({ a: 1 }, { a: 2, b: 3 }), { a: 1, b: 3 }, 'the first result of a day wins');
  eq(A.streakSummary({ '2026-12-20': ok, '2026-12-21': ok, '2026-12-23': ok }).streak, 1);
  eq(A.GAME_ID, 'crossbix');
}));
Promise.all(P).then(() => done('server tests'));
