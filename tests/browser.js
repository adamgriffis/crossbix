// Browser tests (Playwright + Chromium). CHROMIUM_PATH defaults to /opt/pw-browsers/chromium. Sections: node tests/browser.js layout play saves idle campaign
// Tracing is never switched on (the equivalent of `--trace off`).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const { atest, done, assert, eq, days } = require('./lib.js');
const E = require('../src/engine.js'), S = require('../src/solver.js'), T = require('../src/text.js');
const srv = require('../scripts/dev-server.js');
const D = days(), want = process.argv.slice(2).filter(a => !a.startsWith('-'));
const run = name => !want.length || want.includes(name);
const PAGE = fs.readFileSync(path.join(__dirname, '../src/page.html'), 'utf8');
const SAVE_VERSION = +PAGE.match(/SAVE_VERSION = (\d+)/)[1], L = T.L;
const PORT = 5392, URL = 'http://localhost:' + PORT + '/';
const MIN_ARROW = 28; // px, the shortest side of an edge arrow. Never lowered to make a test pass: fix the geometry instead.
const dow = d => E.dateDow(d.date);
const sunday = D.find(d => dow(d) === 0), monday = D.find(d => dow(d) === 1), thursday = D.find(d => dow(d) === 4), tuesday = D.find(d => dow(d) === 2);
const setNow = d => { process.env.CROSSBIX_NOW = d.date + 'T15:00:00Z'; };
let browser;
async function page(vw, vh, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: !!opts.touch, isMobile: !!opts.touch, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) p.errs.push(m.text()); });
  if (opts.seen !== false) await p.addInitScript(() => { try { if (!localStorage.getItem('crossbix.tutorialSeen')) localStorage.setItem('crossbix.tutorialSeen', 'true'); } catch (e) {} });
  if (opts.init) await p.addInitScript(opts.init);
  p.ctx = ctx; return p;
}
async function open(p, d, q = '') { setNow(d); await p.goto(URL + q); await p.waitForSelector('#boardHost .tile'); }
const box = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, shown: e.offsetParent !== null || getComputedStyle(e).position === 'fixed' }; }, sel);
const boxes = (p, sel) => p.$$eval(sel, es => es.map(e => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, id: e.id || e.dataset.axis + e.dataset.line + (e.dataset.dir || '') }; }));
const overlap = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
const inside = (b, w, h) => b.l >= -0.5 && b.r <= w + 0.5 && b.t >= -0.5 && b.b <= h + 0.5;
const todayOf = p => p.evaluate(() => window.__cb.state.day);
const boardOf = p => p.evaluate(() => window.__cb.state.B.board);
const arrow = (axis, line, dir) => `#boardHost .arw[data-axis="${axis}"][data-line="${line}"][data-dir="${dir}"]`;
// Plays one stored move with the arrows: one tap a square, the short way round.
async function playMove(p, d, m) {
  const n = d.size, fwd = m.k <= n / 2, taps = fwd ? m.k : n - m.k;
  for (let i = 0; i < taps; i++) await p.click(arrow(m.axis, m.line, fwd ? 1 : -1));
}
async function playPath(p, d, upTo = d.path.length) { for (const m of d.path.slice(0, upTo)) await playMove(p, d, m); }
const free = (d, axis) => d.free[axis][0];
const LEFT = +PAGE.match(/LEFT_LIMIT = (\d+)/)[1];
const hintText = p => p.textContent('#orderText');
const moveOn = (p, m) => p.evaluate(m => window.__cb.state.B.tryMove(m, 'x'), m);
const anyFree = d => d.free.r.length ? { axis: 'r', line: d.free.r[0] } : { axis: 'c', line: d.free.c[0] };

(async () => {
  const server = await srv.start(PORT);
  require('child_process').execSync('node scripts/build.js', { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });

  if (run('layout')) {
    const SIZES = [['1366x768', 1366, 768], ['1440x900', 1440, 900], ['1920x1080', 1920, 1080], ['phone landscape', 812, 375, true], ['phone landscape small', 667, 375, true], ['phone portrait', 375, 812, true]];
    const checkLayout = async (p, name, w, h, state, n) => {
      const portrait = h > w, out = {};
      for (const k of ['#cluebar', '#orderHint', '#boardHost .board', '#boardHost .boardwrap', '#controls', '#undoBtn', '#resetBtn', '#status', '.wordmark', '#date', '#par', '#moves', '#helpBtn']) out[k] = await box(p, k);
      for (const k of ['#cluebar', '#orderHint', '#boardHost .board', '#boardHost .boardwrap', '#undoBtn', '#resetBtn', '.wordmark', '#date', '#par', '#moves', '#helpBtn']) { const b = out[k]; assert(b && b.shown, `${state} ${k} not shown`); assert(inside(b, w, h), `${state} ${k} not fully visible in ${w}x${h}: ${JSON.stringify(b)}`); }
      const st = out['#status']; if (st.shown && st.h > 0) assert(inside(st, w, h), `${state} status not fully visible: ${JSON.stringify(st)}`);
      const arrows = await boxes(p, '#boardHost .arw'); assert(arrows.length === 4 * n, `${state} arrows ${arrows.length}`);
      for (const a of arrows) { assert(inside(a, w, h), `${state} arrow ${a.id} not fully visible in ${w}x${h}`); assert(Math.min(a.w, a.h) >= MIN_ARROW, `${state} arrow ${a.id} is ${Math.round(Math.min(a.w, a.h))}px on its short side at ${name} (minimum ${MIN_ARROW})`); assert(!overlap(a, out['#boardHost .board']), `${state} arrow ${a.id} overlaps the board`); }
      for (let i = 0; i < arrows.length; i++) for (let j = i + 1; j < arrows.length; j++) assert(!overlap(arrows[i], arrows[j]), `${state} arrows ${arrows[i].id} and ${arrows[j].id} overlap`);
      const dims = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
      assert(dims[0] <= w + 1, `${state} horizontal scroll ${dims[0]} > ${w}`); if (!portrait) assert(dims[1] <= h + 1, `${state} vertical scroll ${dims[1]} > ${h} at ${name}`);
      const hdr = ['.wordmark', '#date', '#par', '#moves', '#helpBtn']; for (let i = 0; i < hdr.length; i++) for (let j = i + 1; j < hdr.length; j++) assert(!overlap(out[hdr[i]], out[hdr[j]]), `${state} ${hdr[i]} overlaps ${hdr[j]}`);
      const ctl = ['#undoBtn', '#resetBtn', ...(st.shown && st.w > 0 && st.h > 0 ? ['#status'] : [])]; for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) assert(!overlap(out[ctl[i]], out[ctl[j]]), `${state} ${ctl[i]} overlaps ${ctl[j]}`);
      assert(!overlap(out['#cluebar'], out['#boardHost .boardwrap']), `${state} clue bar overlaps the board`); assert(!overlap(out['#controls'], out['#boardHost .boardwrap']), `${state} controls overlap the board`);
      for (const k of ['#cluebar', '#boardHost .boardwrap', '#controls']) assert(!overlap(out['#orderHint'], out[k]), `${state} the order line overlaps ${k}`);
      assert(await p.$eval('#orderHint', e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1), `${state} the order line is cut off`);
      const nums = await boxes(p, '#boardHost .num'); for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) assert(!overlap(nums[i], nums[j]), `${state} clue numbers overlap`);
      const tiles = await boxes(p, '#boardHost .tile'); assert(tiles.every(t => t.w >= 24 && Math.abs(t.w - t.h) < 1), `${state} tiles are square and at least 24px`);
    };
    for (const d of [sunday, thursday, monday]) for (const [name, w, h, touch] of SIZES) {
      if (d !== sunday && !['1366x768', 'phone landscape', 'phone portrait'].includes(name)) continue;
      await atest(`layout ${name} ${d.date} (${E.DOW[dow(d)]}, ${d.size}x${d.size}): the board, arrows, clue bar, Undo and Reset fit, nothing overlaps, arrows are tappable`, async () => {
        const p = await page(w, h, { touch }); await open(p, d); await checkLayout(p, name, w, h, 'start', d.size);
        if (d.metric === 'steps') { const a = anyFree(d); for (let i = 0; i < d.par + 2; i++) assert(await moveOn(p, { ...a, k: i % 2 ? d.size - 1 : 1 })); await checkLayout(p, name, w, h, 'past par', d.size); }
        else { await moveOn(p, { ...anyFree(d), k: 1 }); await checkLayout(p, name, w, h, 'after a move', d.size); }
        assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
      });
    }
    await atest('every Sunday board fits at 1366x768 and phone landscape (the 6x6 boards)', async () => {
      for (const [w, h, touch] of [[1366, 768], [812, 375, true]]) { const p = await page(w, h, { touch }); for (const d of D.filter(x => dow(x) === 0).slice(0, 6)) { await open(p, d); await checkLayout(p, 'sweep', w, h, d.date, d.size); } assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close(); }
    });
  }

  if (run('play')) {
    await atest('the first visit opens the tutorial: premise before any mechanic, a practice board on the engine, and a reload does not repeat it', async () => {
      const p = await page(1366, 768, { seen: false }); await open(p, monday); await p.waitForSelector('#tut[open]');
      const t0 = await p.textContent('#tutCard'); assert(t0.includes(T.premise), 'premise first'); assert(!/Undo|arrow|drag|Par|lock/i.test(await p.textContent('#tutText')), 'no mechanic on page one'); eq(await p.textContent('#tutTitle'), T.tutorial(require('../src/practice.js').facts())[0].title);
      await p.click('#tutNext'); await p.click('#tutClues [data-s]'); // clue 1 Across
      await p.waitForFunction(() => /Numbers stay put/.test(document.getElementById('tutTitle').textContent)); await p.click('#tutNext');
      const f = require('../src/practice.js').facts();
      await p.click('#tutBoard ' + `.arw[data-axis="${f.col.axis}"][data-line="${f.col.line}"][data-dir="-1"]`); await p.waitForFunction(() => /Then rows/.test(document.getElementById('tutTitle').textContent));
      eq(await p.textContent('#tutHint'), T.tutorial(f)[3].after);
      await p.click('#tutBoard ' + `.arw[data-axis="${f.row.axis}"][data-line="${f.row.line}"][data-dir="-1"]`); await p.waitForFunction(() => /Moves and par/.test(document.getElementById('tutTitle').textContent));
      eq(await p.textContent('#tutText'), T.tutorialEnd(2, f.par)); eq(await p.textContent('#tutNext'), L.play); await p.click('#tutNext'); assert(!(await p.$('#tut[open]')));
      await p.reload(); await p.waitForSelector('#boardHost .tile'); assert(!(await p.$('#tut[open]')), 'the tutorial came back'); await p.click('#helpBtn'); await p.click('#replayTut'); await p.waitForSelector('#tut[open]');
      assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('a wrong tutorial move is undone with a hint, and Escape closes the tutorial for good', async () => {
      const p = await page(1366, 768, { seen: false }); await open(p, monday); await p.waitForSelector('#tut[open]'); await p.click('#tutNext'); await p.click('#tutBoard .arw[data-axis="r"][data-line="3"][data-dir="1"]');
      eq(await p.textContent('#tutHint'), T.tutReadFirst); await p.keyboard.press('Escape'); assert(!(await p.$('#tut[open]'))); await p.reload(); await p.waitForSelector('#boardHost .tile'); assert(!(await p.$('#tut[open]'))); await p.ctx.close();
    });
    await atest('How to play lists every rule and defines every term; tapping an underlined word opens its line; nothing mentions a move limit', async () => {
      const p = await page(1366, 768); await open(p, thursday); await p.click('#helpBtn'); await p.waitForSelector('#help[open]');
      eq(await p.$$eval('#paneRules ol li', e => e.map(x => x.textContent)), T.RULES); await p.click('#tabTerms'); eq(await p.$$eval('#paneTerms td:first-child', e => e.map(x => x.textContent)), T.TERMS.map(g => g[0]));
      assert(!/limit/i.test(await p.textContent('#paneTerms'))); await p.click('#tabRules'); assert(!/limit/i.test(await p.textContent('#paneRules')));
      await p.click('#tabRules'); const term = await p.$eval('#paneRules .term', e => e.dataset.term); await p.click('#paneRules .term'); const g = T.TERMS.find(x => x[0].split(' / ').includes(term)); assert((await p.textContent('#tip')).startsWith(g[0] + '. ' + g[1]), 'the tip is the glossary line'); await p.click('#helpX'); assert(!(await p.$('#help[open]'))); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('the top bar tells the truth: par and moves used on step days, a live Moves left on slide days from the solver', async () => {
      let p = await page(1366, 768); await open(p, thursday); eq(await p.textContent('#par'), T.topPar(thursday)); eq(await p.textContent('#moves'), T.topMoves(0));
      await playMove(p, thursday, thursday.path[0]); eq(await p.textContent('#moves'), T.topMoves(E.cost(thursday.path[0], 5, 'steps'))); await p.ctx.close();
      for (const d of [monday, tuesday, D.find(x => dow(x) === 3)]) { p = await page(1366, 768); await open(p, d); eq(await p.textContent('#par'), T.movesLeft(d.par, LEFT)); const left = S.movesLeft(d);
        let g = d.start, rest = d.par; for (const m of d.path) { await playMove(p, d, m); g = E.apply(g, d.size, m); rest--; await p.waitForFunction(t => document.getElementById('par').textContent === t, T.movesLeft(left(g, LEFT), LEFT)); eq(left(g, LEFT), rest); }
        await p.ctx.close(); }
    });
    await atest('a wrong move shows Moves left going up, and Undo brings the count and the board back', async () => {
      const d = monday, p = await page(1366, 768); await open(p, d); const a = anyFree(d); const bad = { ...a, k: 2 };
      const after = E.apply(d.start, d.size, bad), want = S.movesLeft(d)(after, LEFT); await moveOn(p, bad); await p.waitForFunction(t => document.getElementById('par').textContent === t, T.movesLeft(want, LEFT));
      eq(await p.textContent('#moves'), T.topMoves(1)); await p.click('#undoBtn'); eq(await boardOf(p), d.start); eq(await p.textContent('#par'), T.movesLeft(d.par, LEFT)); eq(await p.textContent('#moves'), T.topMoves(0)); await p.ctx.close();
    });
    await atest('Undo and Reset say why they are off, work when on, and are free', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d);
      eq(await p.isDisabled('#undoBtn'), true); eq(await p.getAttribute('#undoBtn', 'title'), T.undoWhy(false, false)); eq(await p.isDisabled('#resetBtn'), true); eq(await p.getAttribute('#resetBtn', 'title'), T.resetWhy(false, false));
      assert((await p.getAttribute('#undoBtn', 'aria-label')).includes(T.undoWhy(false, false)));
      await playMove(p, d, d.path[0]); await playMove(p, d, d.path[1]); eq(await p.isDisabled('#undoBtn'), false); await p.click('#undoBtn'); eq(await boardOf(p), E.apply(d.start, d.size, d.path[0]));
      eq(await p.textContent('#moves'), T.topMoves(E.cost(d.path[0], d.size, d.metric))); await p.click('#resetBtn'); eq(await boardOf(p), d.start); eq(await p.textContent('#moves'), T.topMoves(0)); eq(await p.isDisabled('#undoBtn'), true); await p.ctx.close();
    });
    await atest('every line moves by arrow, drag and keyboard, and exactly the lines of the shortest solution are highlighted', async () => {
      for (const d of [monday, sunday]) { const p = await page(1366, 768); await open(p, d); const n = d.size;
        const key = await p.$$eval('#boardHost .arw', es => es.map(e => [e.dataset.axis, +e.dataset.line, e.classList.contains('key'), e.title])); eq(key.length, 4 * n);
        for (const [axis, line, on, title] of key) { eq(on, d.free[axis].includes(line), d.date + axis + line); eq(title, T.keyTip(axis, line, on)); }
        for (const axis of ['r', 'c']) for (let line = 0; line < n; line++) { await p.click(arrow(axis, line, 1)); eq(await boardOf(p), E.apply(d.start, n, { axis, line, k: 1 }), d.date + ' arrow ' + axis + line); await p.click('#undoBtn'); }
        for (const axis of ['r', 'c']) { const line = [...Array(n).keys()].find(i => !d.free[axis].includes(i)); if (line === undefined) continue;
          const t = (await boxes(p, '#boardHost .tile'))[axis === 'r' ? line * n : line], x = t.l + t.w / 2, y = t.t + t.h / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + (axis === 'r' ? t.w : 0), y + (axis === 'c' ? t.h : 0), { steps: 5 }); await p.mouse.up();
          eq(await boardOf(p), E.apply(d.start, n, { axis, line, k: 1 }), d.date + ' drag ' + axis + line); await p.click('#undoBtn'); }
        await p.focus('#boardHost .board'); await p.keyboard.press('Shift+ArrowRight'); assert((await boardOf(p)) !== d.start || d.start.slice(0, n) === E.apply(d.start, n, { axis: 'r', line: 0, k: 1 }).slice(0, n)); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close(); }
    });
    await atest('the line above the board says rows then columns, or columns then rows, as the day needs; it moves on when that direction is done; step days name no order', async () => {
      const slide = D.filter(x => x.metric === 'slides');
      for (const lead of ['r', 'c']) { const d = slide.find(x => E.orderOf(x)[0] === lead), order = E.orderOf(d), p = await page(1366, 768); await open(p, d); const count = d.path.filter(m => m.axis === lead).length;
        eq(await hintText(p), T.orderHint(order, false, false)); eq(await p.textContent('#keyText'), T.keyHint);
        for (let i = 0; i < count; i++) { eq(await hintText(p), T.orderHint(order, false, false)); await playMove(p, d, d.path[i]); }
        eq(await hintText(p), T.orderHint(order, true, false)); await p.click('#undoBtn'); eq(await hintText(p), T.orderHint(order, false, false)); await playMove(p, d, d.path[count - 1]);
        for (const m of d.path.slice(count)) await playMove(p, d, m); await p.waitForSelector('#res[open]'); eq(await hintText(p), T.orderHint(order, true, true)); await p.ctx.close(); }
      const p = await page(1366, 768); await open(p, thursday); eq(await hintText(p), T.orderHint(null, false, false)); await p.ctx.close();
    });
    await atest('dragging a row or column moves it, and one drag is one move on a slide day', async () => {
      const d = monday, p = await page(1366, 768); await open(p, d); const m = d.path[0], t = await boxes(p, '#boardHost .tile'), n = d.size, i = m.axis === 'r' ? m.line * n : m.line, tile = t[i], tw = tile.w;
      const dx = m.axis === 'r' ? m.k * tw : 0, dy = m.axis === 'c' ? m.k * tw : 0, cx = tile.l + tw / 2, cy = tile.t + tw / 2;
      await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + dx / 2, cy + dy / 2, { steps: 4 }); await p.mouse.move(cx + dx, cy + dy, { steps: 4 }); await p.mouse.up();
      eq(await boardOf(p), E.apply(d.start, n, m)); eq(await p.textContent('#moves'), T.topMoves(1)); await p.ctx.close();
    });
    await atest('the keyboard moves a line with Shift and the arrow keys', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); const a = anyFree(d); const start = a.axis === 'r' ? a.line * d.size : a.line;
      await p.evaluate(i => { const b = document.querySelector('#boardHost .board'); b.focus(); }, 0);
      for (let k = 0; k < 40; k++) { const cur = await p.evaluate(() => [...document.querySelectorAll('#boardHost .cursor')].map(e => [e.style.left, e.style.top])[0]); const t = parseFloat(await p.evaluate(() => getComputedStyle(document.querySelector('#boardHost .board')).getPropertyValue('--t'))) || 1; const c = Math.round(parseFloat(cur[0]) / t), r = Math.round(parseFloat(cur[1]) / t); if (a.axis === 'r' ? r === a.line : c === a.line) break; await p.keyboard.press(a.axis === 'r' ? 'ArrowDown' : 'ArrowRight'); }
      await p.keyboard.press(a.axis === 'r' ? 'Shift+ArrowRight' : 'Shift+ArrowDown'); eq(await boardOf(p), E.apply(d.start, d.size, { ...a, k: 1 })); await p.ctx.close();
    });
    await atest('step days have no move limit: moves well past par still play and count, and Undo still works', async () => {
      const d = sunday, p = await page(1366, 768); await open(p, d); const a = anyFree(d); let used = 0;
      for (let i = 0; i < d.par * 2; i++) { const m = { ...a, k: i % 3 ? 1 : 2 }; assert(await moveOn(p, m), 'move ' + i); used += E.cost(m, d.size, d.metric); }
      eq(await p.textContent('#moves'), T.topMoves(used)); eq(await p.textContent('#status'), ''); eq(await p.textContent('#par'), T.topPar(d));
      await p.click('#undoBtn'); eq(await p.textContent('#moves'), T.topMoves(used - E.cost({ ...a, k: (d.par * 2 - 1) % 3 ? 1 : 2 }, d.size, d.metric))); await p.ctx.close();
    });
    await atest('solving in par shows Perfect, with a share card that has no timer, fact, letters or answers; a reload shows the same card with no replay', async () => {
      const d = thursday, p = await page(1366, 768); await open(p, d); await playPath(p, d); await p.waitForSelector('#res[open]');
      const share = T.share(d.date, d.par, d.par); eq(await p.textContent('#shareTxt'), share); eq(await p.textContent('#resHead'), 'Perfect'); eq(await p.textContent('#resLine'), T.resultText(d.par, d.par).line); eq(share.split('\n').length, 3);
      for (const s of d.slots) if (s.answer.length >= 4) assert(!share.toLowerCase().includes(s.answer.toLowerCase()), 'the share card names an answer');
      const card = await p.textContent('#resCard'); assert(!/\b(fact|trivia|did you know|timer|stopwatch)\b/i.test(card), 'no fact or timer on the card'); assert((await p.textContent('#next')).startsWith(T.nextIn(5).split(' ')[0]), await p.textContent('#next'));
      await p.reload(); await p.waitForSelector('#res[open]'); eq(await p.textContent('#shareTxt'), share); eq(await p.textContent('#resHead'), 'Perfect');
      await p.click('#resClose'); eq(await boardOf(p), d.solution); eq(await p.isDisabled('#undoBtn'), true); eq(await p.isDisabled('#resetBtn'), true);
      await p.click(arrow(d.path[0].axis, d.path[0].line, 1), { force: true }).catch(() => {}); eq(await boardOf(p), d.solution, 'no moves after finishing'); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('result lines come from the outcome: Perfect, 1 to 2 over, 3 or more over', async () => {
      // Thursday: two equal moves in a row on one line cost two squares; the long way round costs one more than that.
      const idx = x => x.path.findIndex((m, i) => i && x.path[i - 1].axis === m.axis && x.path[i - 1].line === m.line && x.path[i - 1].k === m.k);
      const th = D.find(x => dow(x) === 4 && idx(x) > 0); let p = await page(1366, 768); await open(p, th); const at = idx(th);
      await playPath(p, th, at - 1); const m = th.path[at]; for (let i = 0; i < th.size - 2; i++) await p.click(arrow(m.axis, m.line, m.k === 1 ? -1 : 1)); for (const x of th.path.slice(at + 1)) await playMove(p, th, x);
      await p.waitForSelector('#res[open]'); const r1 = T.resultText(th.par + 1, th.par); eq(r1.band, 'close'); eq(await p.textContent('#resHead'), r1.big); eq(await p.textContent('#resLine'), r1.line); eq(await p.textContent('#shareTxt'), T.share(th.date, th.par + 1, th.par)); await p.ctx.close();
      // Monday: three extra moves that cancel out
      const d = monday; p = await page(1366, 768); await open(p, d); const a = anyFree(d); for (const k of [1, 2, d.size - 3]) assert(await moveOn(p, { ...a, k })); await playPath(p, d); await p.waitForSelector('#res[open]');
      const r3 = T.resultText(d.par + 3, d.par); eq(r3.band, 'long'); eq(await p.textContent('#resHead'), r3.big); eq(await p.textContent('#resLine'), r3.line); assert(r3.line !== r1.line); await p.ctx.close();
    });
    await atest('Share copies the result text', async () => {
      const d = monday, p = await page(1366, 768); await p.ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {}); await open(p, d); await playPath(p, d); await p.waitForSelector('#res[open]');
      await p.evaluate(() => { navigator.share = undefined; }); await p.click('#shareBtn'); const t = await p.textContent('#shareTxt');
      await p.waitForFunction(() => document.getElementById('shareBtn').textContent === 'Copied', null, { timeout: 3000 }).catch(() => {}); const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => null)); if (clip !== null) eq(clip, t);
      const html = await p.content(); assert(!/\b(timer|stopwatch|countdown)\b/i.test(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, ''))); await p.ctx.close();
    });
    await atest('only today is playable: a date in the address changes nothing, and there is no day picker', async () => {
      const p = await page(1366, 768); await open(p, thursday, '?date=' + monday.date + '&day=1'); assert((await p.textContent('#date')).includes('#' + thursday.number)); eq((await todayOf(p)).date, thursday.date); eq(await p.$$eval('[data-day], .mock', e => e.length), 0);
      const sent = await p.evaluate(() => JSON.stringify(window.__cb.state.day)); assert(!sent.includes('"path"'), 'the page never holds the stored solution path'); await p.ctx.close();
    });
    await atest('before the first day the page says there is no puzzle', async () => {
      const p = await page(1366, 768); process.env.CROSSBIX_NOW = '2026-12-01T12:00:00Z'; await p.goto(URL); await p.waitForFunction(() => !document.getElementById('msg').hidden && !/Loading/.test(document.getElementById('msg').textContent));
      eq(await p.textContent('#msg'), T.noPuzzle.before(D[0].date)); assert(await p.$eval('#game', e => e.hidden)); await p.ctx.close();
    });
    await atest('the account is off without keys: no sign-in chip and no errors', async () => {
      const p = await page(1366, 768); await open(p, monday); assert(await p.$eval('#acct', e => e.hidden)); eq(await p.evaluate(() => window.CrossbikAccount.state()), 'off'); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
  }

  if (run('saves')) {
    await atest('a game in progress resumes after a reload: the board, the moves and Undo', async () => {
      const d = sunday, p = await page(1366, 768); await open(p, d); await playPath(p, d, 3); const board = await boardOf(p), used = E.totalCost(d.path.slice(0, 3), d.size, d.metric);
      await p.reload(); await p.waitForSelector('#boardHost .tile'); eq(await boardOf(p), board); eq(await p.textContent('#moves'), T.topMoves(used)); eq(await p.isDisabled('#undoBtn'), false);
      await p.click('#undoBtn'); assert((await boardOf(p)) !== board); assert(!(await p.$('#res[open]'))); await p.ctx.close();
    });
    await atest('an old save is discarded with a message, never resumed', async () => {
      const d = monday, p = await page(1366, 768, { init: `if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('crossbix.save', JSON.stringify({ v: ${SAVE_VERSION - 1}, date: '${monday.date}', board: '${monday.solution}', hist: [], won: true, done: { moves: 2 } })); }` });
      await open(p, d); assert(!(await p.$('#res[open]')), 'the old finished day was not resumed'); eq(await boardOf(p), d.start); assert(!(await p.$eval('#notice', e => e.hidden))); eq(await p.textContent('#notice'), T.savedOld);
      const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('crossbix.save'))); assert(!saved || saved.v === SAVE_VERSION); await p.ctx.close();
    });
    await atest("another day's save is ignored", async () => {
      const p = await page(1366, 768, { init: `localStorage.setItem('crossbix.save', JSON.stringify({ v: ${SAVE_VERSION}, date: '2020-01-01', board: '${monday.solution}', hist: [], won: true, done: { moves: 2 } }))` });
      await open(p, monday); assert(!(await p.$('#res[open]'))); eq(await boardOf(p), monday.start); await p.ctx.close();
    });
    await atest('the account result shows the finished day on another device, with the share card and no replay; finishing here sends the result to the account', async () => {
      const d = thursday, rec = { moves: d.par + 1, par: d.par };
      const stub = `const R = ${JSON.stringify({ [d.date]: rec })}; window.__sent = []; Object.defineProperty(window, 'CrossbikAccount', { configurable: true, get() { return { mountAccountChip() {}, onAccountResults() {}, loadResults: () => (window.__remote ? R : {}), finishDay: (date, r, text) => window.__sent.push({ date, r, text }) }; }, set() {} });`;
      let p = await page(1366, 768, { init: stub + 'window.__remote = true;' }); await open(p, d); await p.waitForSelector('#res[open]');
      eq(await p.textContent('#shareTxt'), T.share(d.date, d.par + 1, d.par)); eq(await p.textContent('#resHead'), T.resultText(d.par + 1, d.par).big); await p.click('#resClose'); eq(await boardOf(p), d.solution); eq(await p.isDisabled('#undoBtn'), true); await p.ctx.close();
      p = await page(1366, 768, { init: stub }); await open(p, d); await playPath(p, d); await p.waitForSelector('#res[open]');
      const sent = await p.evaluate(() => window.__sent); eq(sent.length, 1); eq(sent[0].date, d.date); eq(sent[0].r, { moves: d.par, par: d.par }); eq(sent[0].text, await p.textContent('#shareTxt')); await p.ctx.close();
    });
  }

  if (run('idle')) {
    await atest('doing nothing loses on every weekday: the page opens unsolved with no result card, Undo and Reset off, and no word is green on a finished board', async () => {
      for (let k = 0; k < 7; k++) { const d = D.find(x => dow(x) === (k + 1) % 7), p = await page(1366, 768); await open(p, d);
        eq(await boardOf(p), d.start, d.date); assert(d.start !== d.solution); assert(!(await p.$('#res[open]')), d.date + ' a result card with no play'); eq(await p.isDisabled('#undoBtn'), true);
        assert((await p.$$eval('#boardHost .tile', e => e.filter(x => x.classList.contains('grn')).length)) < d.size * d.size, 'not all green'); const slots = E.slots(d.solution, d.size).slots;
        assert(slots.filter(s => E.slotDone(d.start, d.solution, s)).length <= Math.floor(0.3 * slots.length), d.date); await p.ctx.close(); }
    });
  }

  if (run('campaign')) {
    await atest('e2e: a seeded Sunday plays from the first tap to the end card, and a reload shows the card again', async () => {
      const d = sunday, p = await page(1366, 768, { seen: false }); await open(p, d); await p.waitForSelector('#tut[open]'); await p.keyboard.press('Escape');
      await playPath(p, d); await p.waitForSelector('#res[open]');
      const share = await p.textContent('#shareTxt'); assert(share.startsWith(T.NAME + ' ' + T.dateShort(d.date)), share); assert(share.split('\n')[0].endsWith('Perfect')); eq(share.split('\n')[1], '🟩'.repeat(d.par)); eq(await p.textContent('#resHead'), 'Perfect');
      const answers = await p.$$eval('#resAnswers span', e => e.map(x => x.textContent)); eq(answers.length, d.slots.length);
      await p.reload(); await p.waitForSelector('#res[open]'); eq(await p.textContent('#shareTxt'), share); eq(await boardOf(p), d.solution); assert(!p.errs.length, p.errs.join('; ')); await p.ctx.close();
    });
    await atest('every weekday plays through to a Perfect end card with the stored shortest way', async () => {
      for (let k = 0; k < 7; k++) { const d = D.slice(0, 14).find(x => dow(x) === (k + 1) % 7), p = await page(1366, 768); await open(p, d); await playPath(p, d); await p.waitForSelector('#res[open]');
        eq(await p.textContent('#shareTxt'), T.share(d.date, d.par, d.par), d.date); eq(await p.textContent('#resHead'), 'Perfect', d.date); assert(!p.errs.length, d.date + ' ' + p.errs.join('; ')); await p.ctx.close(); }
    });
  }
  await browser.close(); server.close(); done('browser tests');
})();
