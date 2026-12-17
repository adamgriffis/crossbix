// npm test: text, engine, data and server tests, then the build and browser tests. Under two minutes. Long simulations are in test:slow.
const { spawnSync } = require('child_process'), path = require('path');
const run = f => spawnSync('node', [path.join(__dirname, f)], { stdio: 'inherit', env: process.env }).status === 0;
let ok = true;
for (const f of ['text.test.js', 'engine.test.js', 'data.test.js', 'server.test.js', 'art.test.js']) ok = run(f) && ok;
if (!process.env.SKIP_BROWSER) { ok = run('build-check.js') && ok; ok = run('browser.js') && ok; }
process.exit(ok ? 0 : 1);
