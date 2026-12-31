#!/usr/bin/env node
/**
 * Auditoria do Lote A:
 * 1. Valida catalogo-primacor.json (2722 itens, PT-BR, zero marcas de terceiros)
 * 2. Valida visor.js sanitizado e ponte-primacor.js (sintaxe + zero nomes proibidos)
 * 3. Testa extrairPecaMm e listaPecasResumo diretamente nos dados reais de 3 modelos:
 *    - 59217 (simples Cartão Dobrável)
 *    - 45450 (multi-peça 14 instâncias / 3 peças únicas)
 *    - 42406 (Display POP/POS Ondulado)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const SAN = path.join(REPO, 'tmp_b2_sanitizado');
const SRC = process.argv[2] || 'C:\\Users\\Preimpressao-Primaco\\OneDrive - PRIMACOR GRAFICA E EDITORA LTDA\\Documents\\sitebaixado';

const PROIBIDO_UI = /\b(engview|frank|cockpit|signa|heidelberg|artioscad|esko|cajasperu|pacdora)\b/i;

const cat = JSON.parse(fs.readFileSync(path.join(SAN, 'data', 'catalogo-primacor.json'), 'utf8'));
assert.equal(cat.length, 2722, 'Catálogo deve manter 2.722 modelos');
assert.equal(cat.filter(x => x.lib === 'emb').length, 2385, '2.385 Embalagens');
assert.equal(cat.filter(x => x.lib === 'disp').length, 337, '337 Displays POP/POS');
for (const x of cat) {
  assert.ok(!PROIBIDO_UI.test(JSON.stringify(x)), `Termo proibido no catálogo: ${x.id} ${x.c}`);
  assert.ok(!/^EV[CFP]/i.test(x.c), `Prefixo EV remanescente em ${x.c}`);
}
console.log('[OK] catalogo-primacor.json: 2.722 itens sanitizados e traduzidos (0 termos proibidos)');

const visorJs = fs.readFileSync(path.join(SAN, 'comun', 'visor.js'), 'utf8');
const ponteJs = fs.readFileSync(path.join(SAN, 'comun', 'ponte-primacor.js'), 'utf8');
assert.ok(!PROIBIDO_UI.test(visorJs), 'visor.js ainda contém termo proibido');
assert.ok(!PROIBIDO_UI.test(ponteJs), 'ponte-primacor.js contém termo proibido');
assert.ok(!/localhost:\d+/i.test(visorJs), 'visor.js não deve conter localhost');
assert.ok(!/localhost:\d+/i.test(ponteJs), 'ponte-primacor.js não deve conter localhost');
new vm.Script(ponteJs);
console.log('[OK] visor.js e ponte-primacor.js sanitizados e sintaticamente válidos');

function testarExtracaoModelo(id, expectMinUnique, expectMaxUnique) {
  const html = fs.readFileSync(path.join(SRC, 'cajas', `${id}.html`), 'utf8');
  const dLine = html.split('\n').find(l => l.trim().startsWith('const D = '));
  assert.ok(dLine, `const D não encontrado em ${id}.html`);
  const D = JSON.parse(dLine.trim().replace(/^const D = /, '').replace(/;$/, ''));

  const posted = [];
  const noop = () => {};
  const elMock = () => ({ style: {}, classList: { toggle: noop, add: noop, remove: noop }, appendChild: noop, setAttribute: noop, addEventListener: noop, querySelectorAll: () => [], querySelector: () => null, value: '0', textContent: '' });
  const ctx = {
    console, Math, Set, Map, Array, Object, Number, String, JSON, RegExp, Error,
    setTimeout: () => 0, clearTimeout: noop, requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
    location: { search: '?primacor=1' },
    document: { title: '', readyState: 'complete', head: elMock(), body: elMock(), createElement: elMock, getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, addEventListener: noop },
    D, PAR: D.parametrico || null,
    window: null
  };
  ctx.window = ctx; ctx.self = ctx;
  ctx.parent = { postMessage: m => posted.push(m) };
  ctx.addEventListener = (ev, fn) => { if (ev === 'message') ctx.__onMsg = fn; };
  vm.createContext(ctx);
  vm.runInContext(ponteJs, ctx);
  ctx.__onMsg({ data: { tipo: 'primacor-vis-cmd', cmd: 'extrair-dieline', pecas: 'unicas' } });

  const msg = posted.find(m => m.tipo === 'primacor-vis-dieline');
  assert.ok(msg && msg.pecas.length >= expectMinUnique && msg.pecas.length <= expectMaxUnique,
    `${id}: peças únicas esperadas ${expectMinUnique}..${expectMaxUnique}, obtidas ${msg?.pecas?.length}`);
  for (const pz of msg.pecas) {
    assert.ok(pz.w > 10 && pz.h > 10, `${id}/${pz.nome}: dimensões inválidas ${pz.w}×${pz.h}`);
    assert.ok(pz.segs.length >= 4, `${id}/${pz.nome}: poucos segmentos (${pz.segs.length})`);
    assert.ok(pz.segs.every(s => ['cut', 'crease', 'perf', 'halfcut', 'glue'].includes(s.t)), `${id}: tipo inválido`);
    assert.ok(pz.segs.every(s => s.a[0] >= -1e-6 && s.a[1] >= -1e-6 && s.b[0] >= -1e-6 && s.b[1] >= -1e-6), `${id}: coordenadas negativas`);
  }
  console.log(`[OK] Extração mm ${id}: ${msg.pecas.map(p => `${p.nome} (${p.w}×${p.h} mm, ${p.segs.length} segs)`).join(' | ')}`);
}

testarExtracaoModelo('59217', 1, 1);
testarExtracaoModelo('45450', 3, 4);
testarExtracaoModelo('42406', 1, 1);
console.log('Lote A aprovado!');
