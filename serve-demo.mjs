import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('./dist/',import.meta.url);
const mime={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',woff2:'font/woff2'};
http.createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const target=new URL('.'+(pathname==='/'?'/index.html':pathname),root);if(!fileURLToPath(target).startsWith(fileURLToPath(root)))throw Error('Invalid path');const bytes=await readFile(target);res.writeHead(200,{'Content-Type':mime[target.pathname.split('.').pop()]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(bytes)}catch{res.writeHead(404);res.end('Não encontrado')}}).listen(4173,'127.0.0.1',()=>console.log('Facilities disponível em http://localhost:4173'));
