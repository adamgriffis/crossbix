// npm test: text, engine, data and server tests side by side, then the build and browser tests. Under two minutes. Long simulations are in test:slow.
const { spawn } = require('child_process'), path = require('path');
const run = f => new Promise(res => spawn('node', [path.join(__dirname, f)], { stdio: 'inherit', env: process.env }).on('error', () => res(false)).on('close', code => res(code === 0)));
(async () => {
  let ok = (await Promise.all(['text.test.js', 'engine.test.js', 'data.test.js', 'server.test.js', 'art.test.js'].map(run))).every(Boolean);
  if (!process.env.SKIP_BROWSER) { ok = await run('build-check.js') && ok; ok = await run('browser.js') && ok; } // one at a time: both write dist/
  process.exit(ok ? 0 : 1);
})();
