// Builds dist/: the page with the engine, solver, practice board and text inlined, the account bundle, and everything in public/.
// No day of the puzzle stock goes into dist/: the page asks /api/day for today's board.
// Env at build time: VITE_ACCOUNT_SUPABASE_URL and VITE_ACCOUNT_SUPABASE_KEY (Griffis login; public values). Without them the account is off.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
const copyDir = (from, to) => { fs.mkdirSync(to, { recursive: true }); for (const e of fs.readdirSync(from, { withFileTypes: true })) { const a = path.join(from, e.name), b = path.join(to, e.name); e.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b); } };
if (fs.existsSync(path.join(root, 'public'))) copyDir(path.join(root, 'public'), dist);
const html = read('src/page.html').replace('/*ENGINE*/', () => read('src/engine.js')).replace('/*SOLVER*/', () => read('src/solver.js')).replace('/*PRACTICE*/', () => read('src/practice.js')).replace('/*TEXT*/', () => read('src/text.js'));
fs.writeFileSync(path.join(dist, 'index.html'), html);
require('esbuild').buildSync({
  entryPoints: [path.join(root, 'src/account.mjs')], bundle: true, minify: true, format: 'iife', target: 'es2019', outfile: path.join(dist, 'account.js'), logLevel: 'warning',
  define: { __SUPABASE_URL__: JSON.stringify(process.env.VITE_ACCOUNT_SUPABASE_URL || ''), __SUPABASE_KEY__: JSON.stringify(process.env.VITE_ACCOUNT_SUPABASE_KEY || '') },
});
console.log('built dist/', html.length, 'bytes of page');
