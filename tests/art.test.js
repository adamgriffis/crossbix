// Art checks: the icons, favicons, fonts and share image the page and the manifest name exist, have the right size and stay small.
const fs = require('fs'), path = require('path');
const { test, done, assert, eq } = require('./lib.js');
const pub = path.join(__dirname, '../public'), page = fs.readFileSync(path.join(__dirname, '../src/page.html'), 'utf8');
const bytes = f => fs.statSync(path.join(pub, f)).size;
const jpegSize = b => { for (let i = 2; i < b.length;) { const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; } return null; };
const pngSize = f => { const b = fs.readFileSync(path.join(pub, f)); assert(b.slice(1, 4).toString() === 'PNG', f + ' is not a PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
test('app icons have the sizes the manifest names', () => {
  for (const [f, n] of [['icon-512.png', 512], ['icon-192.png', 192], ['icon-maskable-512.png', 512], ['apple-touch-icon.png', 180]]) eq(pngSize(f), [n, n]);
  const m = JSON.parse(fs.readFileSync(path.join(pub, 'manifest.webmanifest'), 'utf8')); eq(m.name, 'Crossbik’s');
  for (const i of m.icons) { assert(fs.existsSync(path.join(pub, i.src)), i.src); const [w] = i.sizes.split('x').map(Number); eq(pngSize(i.src.slice(1)), [w, w]); }
  assert(m.icons.some(i => i.purpose === 'maskable'), 'a maskable icon');
});
test('favicons have their sizes and the page links each one', () => {
  for (const n of [16, 32, 48]) { eq(pngSize('favicon-' + n + '.png'), [n, n]); assert(page.includes('href="/favicon-' + n + '.png" sizes="' + n + 'x' + n + '"'), 'link ' + n); }
  const svg = fs.readFileSync(path.join(pub, 'favicon.svg'), 'utf8'); assert(svg.startsWith('<svg') && !svg.includes('<image'), 'favicon.svg is vector'); assert(page.includes('href="/favicon.svg"'));
  assert(page.includes('href="/apple-touch-icon.png"'));
});
test('the share card is a 1200x630 JPEG that the page names', () => {
  const b = fs.readFileSync(path.join(pub, 'share-card.jpg')); eq([b[0], b[1]], [0xff, 0xd8]); eq(jpegSize(b), [1200, 630]);
  assert(/<meta property="og:image" content="https:\/\/crossbiks\.adamgriffis\.me\/share-card\.jpg">/.test(page));
});
test('the manifest tagline is the first sentence of the page description', () => {
  const tag = page.match(/property="og:description" content="([^."]+)\./)[1], m = JSON.parse(fs.readFileSync(path.join(pub, 'manifest.webmanifest'), 'utf8'));
  eq(m.description, tag); assert(page.includes('<meta name="description" content="Crossbik’s: ' + tag + '.'), 'meta description starts with the tagline');
});
test('every font the page asks for is served from /fonts with its licence', () => {
  const urls = [...page.matchAll(/url\((\/fonts\/[^)]+)\)/g)].map(m => m[1]); assert(urls.length >= 2, 'fonts declared');
  for (const u of urls) { const b = fs.readFileSync(path.join(pub, u)); eq(b.slice(0, 4).toString(), 'wOF2'); }
  for (const f of ['OFL-libre-franklin.txt', 'OFL-source-serif-4.txt']) assert(/SIL Open Font License/.test(fs.readFileSync(path.join(pub, 'fonts', f), 'utf8')), f);
});
test('art and fonts stay small enough for a phone', () => {
  for (const [f, cap] of [['icon-512.png', 150000], ['icon-maskable-512.png', 150000], ['icon-192.png', 40000], ['apple-touch-icon.png', 40000], ['share-card.jpg', 150000], ['favicon.svg', 4000]]) assert(bytes(f) < cap, f + ' is ' + bytes(f) + ' bytes');
  let fonts = 0; for (const f of fs.readdirSync(path.join(pub, 'fonts')).filter(f => f.endsWith('.woff2'))) fonts += bytes('fonts/' + f); assert(fonts < 100000, 'fonts are ' + fonts + ' bytes');
  let all = 0; for (const f of fs.readdirSync(path.join(__dirname, '../art/source'))) all += fs.statSync(path.join(__dirname, '../art/source', f)).size; assert(all < 200000, 'art sources are ' + all + ' bytes');
});
done('art tests');
