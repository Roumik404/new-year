// Local preview that behaves like Netlify's _redirects:  node tools/serve.mjs [port] [folder]
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
const port = +process.argv[2] || 8027;
const root = path.resolve(process.argv[3] || path.join(import.meta.dirname, '..'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  if (p === '/g' || p === '/g/') p = '/greeting.html';
  else if (p.startsWith('/g/')) p = p.slice(2);
  const file = path.join(root, p);
  try {
    if (!file.startsWith(root)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
