// The built page must not carry any day's puzzle, and the repo must not name a model.
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const { test, done, assert, days } = require('./lib.js');
const root = path.join(__dirname, '..');
execSync('node scripts/build.js', { cwd: root, stdio: 'ignore' });
const html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
test('the built page holds no day of the puzzle stock: no solution grid, no start grid, no clue', () => {
  for (const d of days()) { assert(!html.includes(d.solution), 'solution of ' + d.date); assert(!html.includes(d.start), 'start of ' + d.date); assert(!html.includes('"date":"' + d.date + '"'), d.date + ' is in the page'); }
  for (const d of days()) for (const s of d.slots) if (s.clue.length >= 18) assert(!html.includes(s.clue), 'clue in the page: ' + s.clue);
  assert(html.includes('/api/day') && html.includes('/account.js'));
});
test('no data file is served beside the page', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const files = walk(path.join(root, 'dist')).map(f => path.relative(path.join(root, 'dist'), f)); assert(!files.some(f => /days|clues|\.tsv|generation-log/.test(f)), files.join(', '));
});
test('the built page has no day picker and no timer', () => {
  assert(!/data-day=|Mockup|day buttons/.test(html));
  assert(!/\btimer\b|\bstopwatch\b|\bcountdown\b/i.test(html.replace(/<style[\s\S]*?<\/style>/, '').replace(/<script>[\s\S]*?<\/script>/g, '')), 'a timer word in the page');
});
test('the account bundle, icons, manifest and share image are served beside the page', () => {
  for (const f of ['account.js', 'manifest.webmanifest', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'share-card.jpg']) assert(fs.existsSync(path.join(root, 'dist', f)), f + ' missing');
});
test('every image the page names is in the build', () => {
  for (const m of html.matchAll(/(?:href|src|content)="(\/[^"]+\.(?:png|jpg|svg|webp|webmanifest|js))"/g)) assert(fs.existsSync(path.join(root, 'dist', m[1])), m[1]);
});
test('the page loads no web font and no outside script', () => { assert(!/fonts\.(googleapis|gstatic)/.test(html)); assert(!/<script[^>]+src="https?:/.test(html)); });
test('the Nediger fill-list notice ships with the repo', () => {
  const t = fs.readFileSync(path.join(root, 'THIRD-PARTY.md'), 'utf8'); assert(/MIT License/.test(t) && /Nediger/.test(t) && /Permission is hereby granted/.test(t));
});
test('no model name appears anywhere in the repo files', () => {
  const files = execSync('git ls-files -co --exclude-standard', { cwd: root }).toString().split('\n').filter(f => f && fs.existsSync(path.join(root, f)) && !/\.(png|jpg|webp|svg|ico|lock|tsv)$|package-lock|blocklist\.txt/.test(f) && !f.startsWith('data/') && !f.startsWith('tests/'));
  for (const f of files) { const t = fs.readFileSync(path.join(root, f), 'utf8'); assert(!/\b(claude|opus|sonnet|haiku|anthropic)\b/i.test(t), 'model name in ' + f); }
});
done('build checks');
