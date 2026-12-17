// Icons and share image: node scripts/make-icons.js. Writes only into public/. Needs ImageMagick (`convert`) and Chromium (CHROMIUM_PATH).
// art/source/icon.jpg (the tile block on newsprint) and art/source/paper.jpg (plain newsprint) were painted with the Codex CLI.
// The app icons are resized from icon.jpg. The favicons are vector (favicon.svg), because the painting is muddy at 16 px.
// The share card is the painting, the wordmark and the page's tagline, set in the page's own fonts (public/fonts).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), out = path.join(root, 'public'), src = path.join(root, 'art', 'source');
const PAPER = '#f4f1ea', PAPER_ART = '#f2eae1', INK = '#1c1b19';
// The tagline is the first sentence of the page's og:description.
const TAGLINE = fs.readFileSync(path.join(root, 'src', 'page.html'), 'utf8').match(/property="og:description" content="([^."]+)\./)[1];
const im = args => execFileSync('convert', args, { stdio: 'inherit' });
const dataUrl = (f, type) => 'data:' + type + ';base64,' + fs.readFileSync(f).toString('base64');

// The vector mark: a 3x3 block, two black corners, the middle row slid half a tile to the right.
const favicon = () => {
  const t = 15, g = 2, x0 = 3, y0 = 7.5, cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const black = (r === 0 && c === 0) || (r === 2 && c === 2), x = x0 + c * (t + g) + (r === 1 ? (t + g) / 2 : 0), y = y0 + r * (t + g);
    cells.push(`<rect x="${x}" y="${y}" width="${t}" height="${t}" fill="${black ? INK : '#fffdf7'}" stroke="${INK}" stroke-width="1.6"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${PAPER_ART}"/>${cells.join('')}</svg>\n`;
};
fs.writeFileSync(path.join(out, 'favicon.svg'), favicon());
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({ name: 'Crossbik’s', short_name: 'Crossbik’s', description: TAGLINE, start_url: '/', display: 'standalone', background_color: PAPER, theme_color: PAPER,
  icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }, null, 1) + '\n');

// App icons from the painting. Maskable: the block shrunk into the safe circle (80% of the width) on flat paper.
const icon = path.join(src, 'icon.jpg'), png = ['-strip', '-define', 'png:compression-level=9', '-colors', '256'];
for (const [file, n] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]) im([icon, '-resize', `${n}x${n}`, ...png, path.join(out, file)]);
im(['-size', '512x512', 'xc:' + PAPER_ART, '(', icon, '-resize', '400x400', '-alpha', 'set', '-background', 'none', '-vignette', '0x10+2+2', ')', '-gravity', 'center', '-composite', ...png, path.join(out, 'icon-maskable-512.png')]);

const font = (fam, w, f) => `@font-face{font-family:${fam};font-weight:${w};src:url(${dataUrl(path.join(out, 'fonts', f), 'font/woff2')}) format('woff2')}`;
const card = `<style>${font('Serif', 600, 'source-serif-4-600.woff2')}${font('Sans', 500, 'libre-franklin-500.woff2')}
body{margin:0}.c{position:relative;width:1200px;height:630px;overflow:hidden;background:${PAPER_ART} url(${dataUrl(path.join(src, 'paper.jpg'), 'image/jpeg')}) center/cover}
.rule{position:absolute;left:48px;right:48px;height:9px;border-top:3px solid ${INK};border-bottom:1.5px solid ${INK}}
.mark{position:absolute;left:-14px;top:15px;width:600px;height:600px;background:url(${dataUrl(icon, 'image/jpeg')}) center/contain;-webkit-mask-image:linear-gradient(90deg,transparent 4%,#000 12%,#000 88%,transparent 96%),linear-gradient(transparent 4%,#000 12%,#000 88%,transparent 96%);-webkit-mask-composite:source-in}
.txt{position:absolute;left:560px;right:60px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;color:${INK}}
.name{font:600 128px/1 Serif;letter-spacing:-.01em}.tag{font:500 36px/1.3 Sans;color:#4a463e;margin-top:26px;padding-top:22px;border-top:2px solid ${INK}}</style>
<div class="c"><div class="rule" style="top:36px"></div><div class="rule" style="bottom:36px;border-top-width:1.5px;border-bottom-width:3px"></div><div class="mark"></div>
<div class="txt"><div class="name">Crossbik’s</div><div class="tag">${TAGLINE}</div></div></div>`;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const shot = async (html, w, h, file) => { const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); await p.setContent(`<body style="margin:0">${html}</body>`); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: file }); await p.close(); };
  for (const n of [16, 32, 48]) await shot(`<img src="${dataUrl(path.join(out, 'favicon.svg'), 'image/svg+xml')}" width="${n}" height="${n}" style="display:block">`, n, n, path.join(out, `favicon-${n}.png`));
  const tmp = path.join(require('os').tmpdir(), 'crossbix-share.png');
  await shot(card, 1200, 630, tmp);
  await browser.close();
  im([tmp, '-strip', '-interlace', 'Plane', '-sampling-factor', '4:2:0', '-quality', '84', path.join(out, 'share-card.jpg')]); fs.unlinkSync(tmp);
  for (const n of [16, 32, 48]) im([path.join(out, `favicon-${n}.png`), ...png, path.join(out, `favicon-${n}.png`)]);
})();
