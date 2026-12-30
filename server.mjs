// Tiny static server, local only. No caching, so edits show on reload.
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'
const root = import.meta.dirname, port = process.env.PORT || 5180, host = process.env.HOST || '127.0.0.1' // HOST=0.0.0.0 lets other devices on your network open the game
const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', gltf: 'model/gltf+json', glb: 'model/gltf-binary' }
http.createServer(async (q, s) => {
  try {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html'
    const f = path.join(root, p); if (!f.startsWith(root + path.sep) || p.includes('/.')) throw 0
    const b = await readFile(f)
    s.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(b)
  } catch { s.writeHead(404); s.end('not found') }
}).listen(port, host, () => console.log(`Kamote Rally: http://localhost:${port}`))
