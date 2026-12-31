#!/usr/bin/env node
/**
 * Prepara o diretório do Firebase Hosting FORA do OneDrive/Git (%LOCALAPPDATA%/primacor-bib-firebase)
 * contendo os 2.722 modelos higienizados, thumbnails e CORS liberado para Vercel e plugin CEP.
 *
 * Uso: node scripts/preparar_firebase.mjs [firebase-project-id] [caminho_sitebaixado]
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const SAN = path.join(REPO, 'tmp_b2_sanitizado');
const PROJECT_ID = (process.argv[2] && !process.argv[2].includes('\\') && !process.argv[2].includes('/'))
  ? process.argv[2]
  : (process.env.FIREBASE_PROJECT_ID || '');
const SRC = (process.argv[2] && (process.argv[2].includes('\\') || process.argv[2].includes('/')))
  ? process.argv[2]
  : (process.argv[3] || 'C:\\Users\\Preimpressao-Primaco\\OneDrive - PRIMACOR GRAFICA E EDITORA LTDA\\Documents\\sitebaixado');

const DEST = path.join(process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || 'C:\\Temp', 'AppData', 'Local'), 'primacor-bib-firebase');
const PUB = path.join(DEST, 'public');

/* 1. Garante arquivos sanitizados atualizados */
execFileSync(process.execPath, [path.join(REPO, 'scripts', 'preparar_biblioteca_b2.mjs'), SRC], { stdio: 'inherit' });

/* 2. Configuração Firebase Hosting com CORS aberto (para Vercel + CEP) */
fs.mkdirSync(PUB, { recursive: true });
const firebaseJson = {
  hosting: {
    public: 'public',
    ignore: ['firebase.json', '**/.*', '**/node_modules/**'],
    headers: [
      {
        source: '**',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET, HEAD, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: '*' },
          { key: 'Cache-Control', value: 'public, max-age=604800' }
        ]
      },
      {
        source: '/data/catalogo-primacor.json',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600' }
        ]
      }
    ]
  }
};
fs.writeFileSync(path.join(DEST, 'firebase.json'), JSON.stringify(firebaseJson, null, 2) + '\n', 'utf8');

if (PROJECT_ID) {
  fs.writeFileSync(path.join(DEST, '.firebaserc'), JSON.stringify({ projects: { default: PROJECT_ID } }, null, 2) + '\n', 'utf8');
}

/* Página raiz neutra mínima */
fs.writeFileSync(path.join(PUB, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Primacor — Repositório de Estruturas</title><p>Biblioteca Paramétrica Primacor CAD 3D.</p>', 'utf8');

function linkOuCopiar(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  try {
    if (fs.existsSync(dst)) {
      const s1 = fs.statSync(src), s2 = fs.statSync(dst);
      if (s1.size === s2.size && s1.ino === s2.ino) return 'skip';
      fs.unlinkSync(dst);
    }
    fs.linkSync(src, dst);
    return 'link';
  } catch {
    fs.copyFileSync(src, dst);
    return 'copy';
  }
}

let linked = 0, copied = 0, skipped = 0;

/* Arquivos sanitizados (sempre copiados) */
for (const rel of [
  path.join('data', 'catalogo-primacor.json'),
  path.join('comun', 'visor.js'),
  path.join('comun', 'ponte-primacor.js')
]) {
  const dst = path.join(PUB, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(SAN, rel), dst);
  copied++;
}

/* Pastas estáticas do pacote (hardlink quando mesmo volume) */
for (const dir of ['thumbs', 'thumbs3d', 'cajas']) {
  const dSrc = path.join(SRC, dir);
  const dDst = path.join(PUB, dir);
  fs.mkdirSync(dDst, { recursive: true });
  for (const f of fs.readdirSync(dSrc)) {
    const p = path.join(dSrc, f);
    if (!fs.statSync(p).isFile()) continue;
    const r = linkOuCopiar(p, path.join(dDst, f));
    if (r === 'link') linked++;
    else if (r === 'copy') copied++;
    else skipped++;
  }
}

console.log(`Firebase Hosting preparado em: ${DEST}`);
console.log({ linked, copied, skipped, projectId: PROJECT_ID || '(não definido ainda)' });
