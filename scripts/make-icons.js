// Placeholder icons and share image, drawn as SVG and rendered with Chromium: node scripts/make-icons.js
// Writes only into public/. They stand in until the art pass.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const out = path.join(__dirname, '..', 'public');
const BG = '#1c1b19', PAPER = '#f4f1ea', GREEN = '#9cc98f';
// A 3x3 mini grid: black corner squares, one row slid out of line.
const mark = (x, y, s) => {
  const t = s / 3.35, cells = [];
  const grid = [['#', 'A', 'B'], ['C', 'D', 'E'], ['F', 'G', '#']];
  grid.forEach((row, r) => row.forEach((ch, c) => {
    const px = x + c * t + (r === 1 ? t * 0.35 : 0), py = y + r * t, black = ch === '#';
    cells.push(`<rect x="${px + t * 0.04}" y="${py + t * 0.04}" width="${t * 0.92}" height="${t * 0.92}" rx="${t * 0.08}" fill="${black ? '#000' : r === 1 ? GREEN : PAPER}"/>`);
  }));
  return cells.join('');
};
const icon = (size, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${BG}"/>${mark(size * pad, size * pad, size * (1 - 2 * pad))}</svg>`;
fs.writeFileSync(path.join(out, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${BG}"/>${mark(10, 10, 44)}</svg>\n`);
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({ name: 'Crossbik’s', short_name: 'Crossbik’s', start_url: '/', display: 'standalone', background_color: BG, theme_color: PAPER,
  icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1) + '\n');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const shot = async (html, w, h, file, type = 'png') => { const p = await browser.newPage({ viewport: { width: w, height: h } }); await p.setContent(`<body style="margin:0">${html}</body>`); await p.screenshot({ path: path.join(out, file), type, ...(type === 'jpeg' ? { quality: 88 } : {}) }); await p.close(); };
  for (const [file, s, pad] of [['icon-192.png', 192, 0.14], ['icon-512.png', 512, 0.14], ['icon-maskable-512.png', 512, 0.22], ['apple-touch-icon.png', 180, 0.14], ['favicon-32.png', 32, 0.08]]) await shot(icon(s, pad), s, s, file);
  await shot(`<div style="width:1200px;height:630px;background:${BG};display:flex;align-items:center;font-family:Georgia,serif;color:${PAPER}"><div style="margin:0 70px 0 90px">${icon(420, 0.04).replace('<rect width="420" height="420" fill="' + BG + '"/>', '')}</div><div><div style="font-size:92px;font-weight:bold">Crossbik’s</div><div style="font-size:38px;margin-top:18px;color:#cfc8b8;max-width:560px">A daily crossword. Slide the rows and columns back into place.</div></div></div>`, 1200, 630, 'share-card.jpg', 'jpeg');
  await browser.close();
})();
