// npm run dev: serves dist/ and the /api functions on port 5342 (CROSSBIX_PORT). Run npm run build first.
const http = require('http'), fs = require('fs'), path = require('path'), url = require('url');
const dist = path.join(__dirname, '..', 'dist'), port = +(process.env.CROSSBIX_PORT || 5342);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
function start(p = port) {
  const server = http.createServer((req, res) => {
    const u = url.parse(req.url, true);
    if (u.pathname.startsWith('/api/')) {
      const name = u.pathname.slice(5).replace(/[^a-z-]/g, '');
      let h; try { h = require(path.join(__dirname, '..', 'api', name + '.js')); } catch (e) { res.statusCode = 404; return res.end('no such function'); }
      let body = ''; req.on('data', c => body += c); req.on('end', () => {
        req.query = u.query; try { req.body = body ? JSON.parse(body) : undefined; } catch (e) { req.body = undefined; }
        res.status = c => { res.statusCode = c; return res; }; res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
        h(req, res);
      });
      return;
    }
    let f = path.join(dist, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html');
    res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f));
  });
  return new Promise(r => server.listen(p, () => r(server)));
}
module.exports = { start };
if (require.main === module) start().then(() => console.log('Crossbik dev server on http://localhost:' + port));
