#!/usr/bin/env node
/**
 * Lote A: Configura o bucket Backblaze B2 (`allPublic` + CORS) e faz upload concorrente
 * e retomável dos arquivos sanitizados + cajas/thumbs/thumbs3d.
 *
 * Variáveis de ambiente obrigatórias:
 *   B2_KEY_ID, B2_APP_KEY, B2_BUCKET_NAME (padrão: 3dprimacor)
 */
import crypto from 'crypto';
import fs from 'fs';
import https from 'https';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const SRC = process.argv[2] || 'C:\\Users\\Preimpressao-Primaco\\OneDrive - PRIMACOR GRAFICA E EDITORA LTDA\\Documents\\sitebaixado';
const SAN = path.join(REPO, 'tmp_b2_sanitizado');

const KEY_ID = process.env.B2_KEY_ID || '';
const APP_KEY = process.env.B2_APP_KEY || '';
const BUCKET_NAME = process.env.B2_BUCKET_NAME || '3dprimacor';
const CONCURRENCY = Math.max(1, Math.min(24, parseInt(process.env.B2_CONCURRENCY || '16', 10) || 16));
const DRY_RUN = process.argv.includes('--dry-run');

if (!KEY_ID || !APP_KEY) {
  console.error('Defina B2_KEY_ID e B2_APP_KEY no ambiente antes de executar.');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function apiReq(url, opts, bodyBuf = null) {
  return new Promise((resolve, reject) => {
    const r = https.request(url, opts, resp => {
      const chunks = [];
      resp.on('data', c => chunks.push(c));
      resp.on('end', () => {
        const txt = Buffer.concat(chunks).toString('utf8');
        let json = {};
        try { json = txt ? JSON.parse(txt) : {}; } catch {}
        resolve({ status: resp.statusCode, headers: resp.headers, json, raw: txt });
      });
    });
    r.on('error', reject);
    r.setTimeout(90000, () => r.destroy(new Error('HTTP timeout')));
    if (bodyBuf) r.write(bodyBuf);
    r.end();
  });
}

async function authorize() {
  const auth = Buffer.from(`${KEY_ID}:${APP_KEY}`).toString('base64');
  const r = await apiReq('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
    method: 'GET',
    headers: { Authorization: 'Basic ' + auth }
  });
  if (r.status !== 200) throw new Error('Falha auth B2: ' + r.raw);
  return r.json;
}

async function configurarBucket(authInfo) {
  const lb = await apiReq(authInfo.apiUrl + '/b2api/v2/b2_list_buckets', {
    method: 'POST',
    headers: { Authorization: authInfo.authorizationToken, 'Content-Type': 'application/json' }
  }, Buffer.from(JSON.stringify({ accountId: authInfo.accountId, bucketName: BUCKET_NAME })));
  if (lb.status !== 200) throw new Error('Erro list_buckets: ' + lb.raw);
  const b = (lb.json.buckets || []).find(x => x.bucketName === BUCKET_NAME);
  if (!b) throw new Error(`Bucket "${BUCKET_NAME}" não encontrado.`);

  const corsRules = [{
    corsRuleName: 'primacor-web-read',
    allowedOrigins: ['*'],
    allowedHeaders: ['*'],
    allowedOperations: ['b2_download_file_by_name', 'b2_download_file_by_id', 's3_get', 's3_head'],
    exposeHeaders: ['content-length', 'content-type', 'etag'],
    maxAgeSeconds: 86400
  }];

  let up = await apiReq(authInfo.apiUrl + '/b2api/v2/b2_update_bucket', {
    method: 'POST',
    headers: { Authorization: authInfo.authorizationToken, 'Content-Type': 'application/json' }
  }, Buffer.from(JSON.stringify({
    accountId: authInfo.accountId,
    bucketId: b.bucketId,
    bucketType: 'allPublic',
    corsRules
  })));
  if (up.status !== 200 && up.json?.code === 'no_payment_history') {
    console.warn('AVISO: Backblaze bloqueou bucket allPublic (no_payment_history). Mantendo allPrivate com CORS aplicado.');
    up = await apiReq(authInfo.apiUrl + '/b2api/v2/b2_update_bucket', {
      method: 'POST',
      headers: { Authorization: authInfo.authorizationToken, 'Content-Type': 'application/json' }
    }, Buffer.from(JSON.stringify({
      accountId: authInfo.accountId,
      bucketId: b.bucketId,
      bucketType: b.bucketType || 'allPrivate',
      corsRules
    })));
  }
  if (up.status !== 200) throw new Error('Erro update_bucket: ' + up.raw);
  return up.json;
}

async function listarExistentes(authInfo, bucketId) {
  const map = new Map();
  let startFileName = undefined;
  for (;;) {
    const r = await apiReq(authInfo.apiUrl + '/b2api/v2/b2_list_file_names', {
      method: 'POST',
      headers: { Authorization: authInfo.authorizationToken, 'Content-Type': 'application/json' }
    }, Buffer.from(JSON.stringify({ bucketId, maxFileCount: 10000, startFileName })));
    if (r.status !== 200) throw new Error('Erro list_file_names: ' + r.raw);
    for (const f of (r.json.files || [])) {
      map.set(f.fileName, { size: f.contentLength, sha1: f.contentSha1 });
    }
    if (!r.json.nextFileName) break;
    startFileName = r.json.nextFileName;
  }
  return map;
}

function coletarArquivos() {
  const lista = [];
  const addFile = (localPath, b2Name, alwaysOverwrite = false) => {
    lista.push({ localPath, b2Name: b2Name.replace(/\\/g, '/'), alwaysOverwrite });
  };
  const addDir = (dirPath, prefix) => {
    if (!fs.existsSync(dirPath)) return;
    for (const f of fs.readdirSync(dirPath)) {
      const full = path.join(dirPath, f);
      if (fs.statSync(full).isFile()) addFile(full, `${prefix}/${f}`, false);
    }
  };

  addFile(path.join(SAN, 'data', 'catalogo-primacor.json'), 'data/catalogo-primacor.json', true);
  addFile(path.join(SAN, 'comun', 'visor.js'), 'comun/visor.js', true);
  addFile(path.join(SAN, 'comun', 'ponte-primacor.js'), 'comun/ponte-primacor.js', true);
  addDir(path.join(SRC, 'thumbs'), 'thumbs');
  addDir(path.join(SRC, 'thumbs3d'), 'thumbs3d');
  addDir(path.join(SRC, 'cajas'), 'cajas');
  return lista;
}

async function getUploadUrl(authInfo, bucketId) {
  const r = await apiReq(authInfo.apiUrl + '/b2api/v2/b2_get_upload_url', {
    method: 'POST',
    headers: { Authorization: authInfo.authorizationToken, 'Content-Type': 'application/json' }
  }, Buffer.from(JSON.stringify({ bucketId })));
  if (r.status !== 200) throw new Error('Erro get_upload_url: ' + r.raw);
  return r.json;
}

async function main() {
  const t0 = Date.now();
  const auth = await authorize();
  const bucket = await configurarBucket(auth);
  const publicBase = `${auth.downloadUrl}/file/${bucket.bucketName}/`;
  console.log(`Bucket ${bucket.bucketName} (${bucket.bucketType}) pronto em: ${publicBase}`);

  const existentes = await listarExistentes(auth, bucket.bucketId);
  console.log(`Arquivos já no bucket: ${existentes.size}`);

  const todos = coletarArquivos();
  const pendentes = [];
  for (const item of todos) {
    const st = fs.statSync(item.localPath);
    const ex = existentes.get(item.b2Name);
    if (!item.alwaysOverwrite && ex && ex.size === st.size) continue;
    if (ex && item.alwaysOverwrite) {
      const buf = fs.readFileSync(item.localPath);
      const sha1 = crypto.createHash('sha1').update(buf).digest('hex');
      if (ex.sha1 === sha1 && ex.size === buf.length) continue;
    }
    pendentes.push(item);
  }
  console.log(`Total de arquivos: ${todos.length} | Pendentes para envio: ${pendentes.length}`);
  if (DRY_RUN || !pendentes.length) return;

  let idx = 0, ok = 0, bytesEnv = 0;
  async function worker() {
    let slot = await getUploadUrl(auth, bucket.bucketId);
    while (idx < pendentes.length) {
      const item = pendentes[idx++];
      const buf = fs.readFileSync(item.localPath);
      const sha1 = crypto.createHash('sha1').update(buf).digest('hex');
      const ext = path.extname(item.b2Name).toLowerCase();
      const mime = MIME[ext] || 'application/octet-stream';

      let enviado = false;
      for (let tent = 0; tent < 4 && !enviado; tent++) {
        try {
          const res = await apiReq(slot.uploadUrl, {
            method: 'POST',
            headers: {
              Authorization: slot.authorizationToken,
              'X-Bz-File-Name': encodeURIComponent(item.b2Name).replace(/%2F/g, '/'),
              'Content-Type': mime,
              'Content-Length': buf.length,
              'X-Bz-Content-Sha1': sha1,
              'X-Bz-Info-b2-cache-control': 'public, max-age=604800'
            }
          }, buf);
          if (res.status === 200) {
            enviado = true;
            ok++;
            bytesEnv += buf.length;
            if (ok % 150 === 0 || ok === pendentes.length) {
              const segs = ((Date.now() - t0) / 1000).toFixed(1);
              console.log(`[${ok}/${pendentes.length}] ${(bytesEnv / 1048576).toFixed(1)} MB (${segs}s)`);
            }
          } else {
            slot = await getUploadUrl(auth, bucket.bucketId);
          }
        } catch {
          slot = await getUploadUrl(auth, bucket.bucketId);
        }
      }
      if (!enviado) throw new Error(`Falha ao enviar ${item.b2Name}`);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`Upload concluído! ${ok} arquivo(s), ${(bytesEnv / 1048576).toFixed(1)} MB em ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
}

main().catch(e => { console.error(e); process.exit(1); });
