// Local test server: node --env-file=.env dev.js   then open http://localhost:3100
const http = require('http'), fs = require('fs'), path = require('path');
const types = { '.html': 'text/html', '.png': 'image/png', '.webp': 'image/webp', '.js': 'text/javascript' };
http.createServer((req, res) => {
  const m = /^\/api\/([a-z]+)/.exec(req.url);
  if (m && fs.existsSync(path.join(__dirname, 'api', m[1] + '.js')) && m[1][0] !== '_') {
    let raw = '';
    req.on('data', c => (raw += c));
    req.on('end', () => {
      try { req.body = raw ? JSON.parse(raw) : {}; } catch (e) { req.body = null; }
      res.status = c => { res.statusCode = c; return res; };
      res.json = j => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(j)); };
      require('./api/' + m[1] + '.js')(req, res);
    });
    return;
  }
  const f = path.join(__dirname, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  if (!f.startsWith(__dirname) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream');
  fs.createReadStream(f).pipe(res);
}).listen(3100, () => console.log('http://localhost:3100'));
