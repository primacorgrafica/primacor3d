#!/usr/bin/env node
/**
 * Servidor HTTP local apenas para homologação/teste de Lotes B-D no navegador.
 * Sobe:
 *   - http://127.0.0.1:4173 -> dist/ / raiz do 3D-PRIMACOR
 *   - http://127.0.0.1:4174 -> biblioteca externa sanitizada (simula CDN/bucket cross-origin)
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const SAN = path.join(REPO, 'tmp_b2_sanitizado');
const SRC = process.argv[2] || 'C:\\Users\\Preimpressao-Primaco\\OneDrive - PRIMACOR GRAFICA E EDITORA LTDA\\Documents\\sitebaixado';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon'
};

function servirArquivo(res, filePath) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*'
  });
  fs.createReadStream(filePath).pipe(res);
}

const sApp = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const p1 = path.join(REPO, 'dist', rel);
  const p2 = path.join(REPO, rel);
  servirArquivo(res, fs.existsSync(p1) && fs.statSync(p1).isFile() ? p1 : p2);
});

const sBib = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': '*' });
    res.end(); return;
  }
  const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '');
  const pSan = path.join(SAN, rel);
  const pSrc = path.join(SRC, rel);
  servirArquivo(res, fs.existsSync(pSan) && fs.statSync(pSan).isFile() ? pSan : pSrc);
});

sApp.listen(4173, '127.0.0.1', () => console.log('App test server: http://127.0.0.1:4173'));
sBib.listen(4174, '127.0.0.1', () => console.log('Bib CORS test server: http://127.0.0.1:4174'));
