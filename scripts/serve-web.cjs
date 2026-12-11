const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { build, prepare, options, outdir } = require('./build-web.cjs');
const { context } = require('esbuild');
const port = Number(process.env.PORT || 5173);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
async function start() {
  let watcher;
  if (process.argv.includes('--production')) { if (!fs.existsSync(path.join(outdir, 'index.html'))) await build(); }
  else { await prepare(); watcher = await context(options); await watcher.rebuild(); await watcher.watch(); }
  const server = http.createServer((req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
    let urlPath;
    try { urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { res.writeHead(400); res.end(); return; }
    const file = path.resolve(outdir, '.' + (urlPath === '/' ? '/index.html' : urlPath));
    if (!file.startsWith(outdir + path.sep)) { res.writeHead(403); res.end(); return; }
    fs.stat(file, (error, stat) => {
      if (error || !stat.isFile()) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') res.end(); else fs.createReadStream(file).pipe(res);
    });
  });
  server.on('error', async error => { console.error(error.code === 'EADDRINUSE' ? `端口 ${port} 已被占用，请设置 PORT 后重试。` : error); if (watcher) await watcher.dispose(); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`志愿填报工作台已启动：http://localhost:${port}`));
  async function stop() { server.close(); if (watcher) await watcher.dispose(); process.exit(0); }
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
start().catch(error => { console.error(error); process.exitCode = 1; });
