// Servidor local da demonstração.
// Serve dist/ e encaminha as rotas da API para os containers do Docker,
// nos mesmos caminhos do Supabase:  /rest/v1/* → PostgREST   /auth/v1/* → GoTrue (Auth)
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root = new URL('./dist/', import.meta.url);
const mime = {html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png'};
const upstream = {'/rest/v1/': 54331, '/auth/v1/': 54332};

// Permite abrir a página por outro servidor local (ex.: Live Server do VS Code)
// e ainda falar com a API daqui. Só aceita origens localhost/127.0.0.1.
const localOrigin = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
function cors(req) {
  const o = req.headers.origin;
  if (!o || !localOrigin.test(o)) return {};
  return {'Access-Control-Allow-Origin': o, 'Vary': 'Origin', 'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] || 'authorization,content-type,apikey,prefer,x-client-info',
    'Access-Control-Expose-Headers': 'Content-Range,Content-Location', 'Access-Control-Max-Age': '600'};
}

function proxy(req, res, prefix, port) {
  const extra = cors(req);
  if (req.method === 'OPTIONS') { res.writeHead(204, extra); return res.end(); }
  const headers = {...req.headers};
  delete headers.host; delete headers.origin; delete headers.referer;
  const up = http.request({host: '127.0.0.1', port, method: req.method, path: '/' + req.url.slice(prefix.length), headers}, r => {
    const h = {...r.headers};
    for (const k of Object.keys(h)) if (k.startsWith('access-control-')) delete h[k];
    res.writeHead(r.statusCode, {...h, ...extra});
    r.pipe(res);
  });
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502, {'Content-Type': 'application/json', ...extra});
    res.end(JSON.stringify({message: 'Banco indisponível. Rode: docker compose up -d'}));
  });
  req.pipe(up);
}

http.createServer(async (req, res) => {
  const prefix = Object.keys(upstream).find(p => req.url.startsWith(p));
  if (prefix) return proxy(req, res, prefix, upstream[prefix]);
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const target = new URL('.' + (pathname === '/' ? '/index.html' : pathname), root);
    if (!fileURLToPath(target).startsWith(fileURLToPath(root))) throw Error('Invalid path');
    const bytes = await readFile(target);
    res.writeHead(200, {'Content-Type': mime[target.pathname.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff'});
    res.end(bytes);
  } catch {
    res.writeHead(404); res.end('Não encontrado');
  }
}).listen(4173, '127.0.0.1', () => console.log('Facilities disponível em http://localhost:4173'));
