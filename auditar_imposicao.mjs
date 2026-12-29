#!/usr/bin/env node
/**
 * Suite de Auditoria Geométrica e de Leitura — Imposição Primacor CAD 3D (Lote 1).
 * Node nativo, zero dependências externas.
 * Uso: node auditar_imposicao.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = rel => fs.readFileSync(path.join(__dirname, rel), 'utf8');

/* Carrega módulos em contexto isolado (mesma ordem do build.py) */
const ctx = {
  console,
  Math,
  Number,
  String,
  Array,
  Object,
  Map,
  Set,
  RegExp,
  Infinity,
  NaN,
  parseInt,
  parseFloat,
  Uint8Array,
  TextDecoder,
  window: {},
  document: { getElementById: () => null, createElement: () => ({ getContext: () => ({}) }) },
  __PRIMACOR_RESOURCES__: {
    folhas: JSON.parse(read('resources/folhas.json')),
    maquinas: JSON.parse(read('resources/maquinas.json')),
    chapas: JSON.parse(read('resources/chapas.json')),
    papeis: JSON.parse(read('resources/papeis.json'))
  }
};
ctx.window.__PRIMACOR_RESOURCES__ = ctx.__PRIMACOR_RESOURCES__;
vm.createContext(ctx);
vm.runInContext(
  read('src/recursos.js') + '\n' +
  read('src/models.js') + '\n' +
  read('src/paineis.js') + '\n' +
  read('src/imposicao.js') + '\n' +
  read('src/leitores.js') + '\n' +
  'globalThis.__T = { Recursos, MODELOS, SEGS_INICIAL, reconhecer, palpite, Imposicao, Leitores };',
  ctx
);
const { Recursos, SEGS_INICIAL, reconhecer, palpite, Imposicao, Leitores } = ctx.__T;

let passed = 0, failed = 0;
function test(nome, fn) {
  try {
    fn();
    console.log(`  [OK] ${nome}`);
    passed++;
  } catch (err) {
    console.error(`  [FALHOU] ${nome}: ${err.message}`);
    failed++;
  }
}

console.log('=== Auditoria de Imposição & Leitores (Lote 1) ===');

/* 1. Tolerância de simplificação na colisão */
test('SIMPLIFY_TOL está entre 0.25 e 0.35 mm', () => {
  assert.ok(Imposicao.SIMPLIFY_TOL >= 0.25 && Imposicao.SIMPLIFY_TOL <= 0.35, `Esperado 0.25–0.35, recebido ${Imposicao.SIMPLIFY_TOL}`);
});

/* 2. Bug do perf manual + meio-corte + cola */
test('Desenhos manuais perf vão para perfs (não creases); halfcut e glue separados', () => {
  const rec = reconhecer(SEGS_INICIAL, 1.5);
  assert.ok(!rec.erro && rec.paineis.length > 0, 'Reconhecimento inicial falhou');
  const desenhos = [
    { tipo: 'line', camada: 'perf', a: [20, 80], b: [100, 80] },
    { tipo: 'line', camada: 'halfcut', a: [20, 90], b: [100, 90] },
    { tipo: 'line', camada: 'glue', a: [5, 80], b: [5, 130] },
    { tipo: 'line', camada: 'crease', a: [20, 100], b: [100, 100] }
  ];
  const basePeca = Imposicao.prepararPeca(rec.paineis, rec.geo, []);
  const peca = Imposicao.prepararPeca(rec.paineis, rec.geo, desenhos);
  assert.equal(peca.orientacoes[0].perfs.length, basePeca.orientacoes[0].perfs.length + 1, 'perf manual deveria entrar em perfs');
  assert.equal(peca.orientacoes[0].creases.length, basePeca.orientacoes[0].creases.length + 1, 'crease manual deveria entrar em creases (sem misturar perf/halfcut/glue)');
  assert.equal(peca.orientacoes[0].halfcuts.length, 1, 'halfcut manual deveria entrar em halfcuts');
  assert.equal(peca.orientacoes[0].glues.length, 1, 'glue manual deveria entrar em glues');
  assert.equal(Math.round(peca.perfLen), 80, `perfLen esperado 80 mm, recebido ${peca.perfLen}`);
  assert.equal(Math.round(peca.halfcutLen), 80, `halfcutLen esperado 80 mm, recebido ${peca.halfcutLen}`);
  assert.equal(Math.round(peca.glueLen), 50, `glueLen esperado 50 mm, recebido ${peca.glueLen}`);
});

/* 3. Classificação em palpite() e isolamento no reconhecer() */
test('palpite() reconhece meio-corte (halfcut/kisscut), cola (glue), picote e cutcontour', () => {
  assert.equal(palpite({ nome: 'MEIO-CORTE', cor: '#000000', trac: false }), 'halfcut');
  assert.equal(palpite({ nome: 'KissCut', cor: '#000000', trac: false }), 'halfcut');
  assert.equal(palpite({ nome: 'Half_Cut', cor: '#000000', trac: false }), 'halfcut');
  assert.equal(palpite({ nome: 'AREA DE COLA', cor: '#000000', trac: false }), 'glue');
  assert.equal(palpite({ nome: 'Glue Flap', cor: '#000000', trac: false }), 'glue');
  assert.equal(palpite({ nome: 'Spot: *cut', cor: '#ff00ff', trac: false }), 'cut');
  assert.equal(palpite({ nome: 'CutContour', cor: '#ff00ff', trac: false }), 'cut');
  assert.equal(palpite({ nome: 'PICOTE', cor: '#d97706', trac: true }), 'perf');
  assert.equal(palpite({ nome: 'VINCO', cor: '#0000ff', trac: true }), 'crease');
});

test('reconhecer() preserva halfcut/glue sem quebrar topologia de painéis', () => {
  const segsComExtras = [
    ...SEGS_INICIAL,
    { a: [30, 85], b: [90, 85], t: 'halfcut' },
    { a: [2, 85], b: [12, 85], t: 'glue' }
  ];
  const r0 = reconhecer(SEGS_INICIAL, 1.5);
  const r1 = reconhecer(segsComExtras, 1.5);
  assert.equal(r1.paineis.length, r0.paineis.length, 'halfcut/glue não devem alterar quantidade de painéis 3D');
  assert.equal(r1.geo.meioCortes.length, 1);
  assert.equal(r1.geo.colas.length, 1);
});

/* 4. Ausência de sobreposição + respeito à pinça e margens */
test('Poses otimizadas não colidem e respeitam pinça e margens (BB e 658×318)', () => {
  const rec = reconhecer(SEGS_INICIAL, 1.5);
  const peca = Imposicao.prepararPeca(rec.paineis, rec.geo, []);
  const cenarios = [
    { sheetW: 960, sheetH: 660, gripper: 12, margL: 5, margR: 5, margT: 5, centerVert: false, gap: 6, grain: 'free', dedup: false },
    { sheetW: 960, sheetH: 660, gripper: 12, margL: 5, margR: 5, margT: 5, centerVert: true, gap: 0, grain: 'free', dedup: true },
    { sheetW: 660, sheetH: 480, gripper: 12, margL: 6, margR: 6, margT: 5, centerVert: false, gap: 3, grain: '0_180', dedup: false }
  ];
  for (const cfg of cenarios) {
    const res = Imposicao.otimizar(peca, cfg, true);
    assert.ok(res.layouts.length > 0, `Nenhum layout gerado para ${cfg.sheetW}×${cfg.sheetH}`);
    for (const lay of res.layouts) {
      for (let i = 0; i < lay.poses.length; i++) {
        const p = lay.poses[i];
        assert.ok(p.x >= cfg.margL - 0.1, `${lay.id}: pose ${i} invadiu margem esquerda (${p.x} < ${cfg.margL})`);
        assert.ok(p.x + p.s.w <= cfg.sheetW - cfg.margR + 0.1, `${lay.id}: pose ${i} invadiu margem direita`);
        assert.ok(p.y >= cfg.margT - 0.1, `${lay.id}: pose ${i} invadiu contra-pinça (${p.y} < ${cfg.margT})`);
        assert.ok(p.y + p.s.h <= cfg.sheetH - cfg.gripper + 0.1, `${lay.id}: pose ${i} invadiu pinça`);
        for (let j = i + 1; j < lay.poses.length; j++) {
          const q = lay.poses[j];
          assert.equal(
            Imposicao.shapesCollide(p.s, p.x, p.y, q.s, q.x, q.y, Math.max(0, cfg.gap - 0.05)),
            false,
            `${lay.id}: colisão entre poses ${i} e ${j} (gap=${cfg.gap})`
          );
        }
      }
    }
  }
});

/* 5. Desduplicação de segmentos colineares (faca única) */
test('mesclarSegmentos elimina sobreposição exata de cortes colineares', () => {
  const segs = [
    [[0, 0], [100, 0]],
    [[0, 0], [100, 0]],
    [[100, 0], [150, 0]],
    [[0, 0], [0, 50]]
  ];
  const merged = Imposicao.mesclarSegmentos(segs, 0.08);
  const len = merged.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  assert.equal(merged.length, 2, `Esperado 2 segmentos mesclados, recebido ${merged.length}`);
  assert.ok(Math.abs(len - 200) < 1e-6, `Comprimento esperado 200 mm, recebido ${len}`);
});

/* 6. Leitor CFF2 (ASCII, linhas, arcos, SUB/CALL, unidades, tipos de faca) */
test('Leitor CFF2 lê linhas/arcos, SUB/CALL, unidades IN→mm e tipos 1/2/3/5/6', () => {
  const amostra = [
    'BO',
    'UNITS,MM',
    'SUB,ABA',
    'L,1,0,0,0,0,10,0',
    'L,3,0,0,0,5,10,5',
    'END',
    'MAIN',
    'L,1,0,0,0,0,100,0',
    'L,2,0,0,100,0,100,50',
    'L,5,0,0,10,10,90,10',
    'L,6,0,0,0,10,0,40',
    'A,1,0,0,100,50,80,70,80,50,1',
    'C,ABA,0,50,0,1,1',
    'END'
  ].join('\n');
  const r = Leitores._helpers.cff2(amostra);
  const nomes = Object.values(r.grupos).map(g => g.nome);
  assert.ok(nomes.includes('CORTE'), 'Faltou grupo CORTE');
  assert.ok(nomes.includes('VINCO'), 'Faltou grupo VINCO');
  assert.ok(nomes.includes('PICOTE'), 'Faltou grupo PICOTE');
  assert.ok(nomes.includes('MEIO_CORTE'), 'Faltou grupo MEIO_CORTE');
  assert.ok(nomes.includes('COLA'), 'Faltou grupo COLA');
  assert.ok(r.linhas.length >= 10, `Esperado >= 10 segmentos (incluindo arco e SUB/CALL), recebido ${r.linhas.length}`);

  /* Teste de conversão polegadas → mm (1 in = 25.4 mm exato em float64) */
  const cffIn = 'BO\nUNITS,IN\nMAIN\nL,1,0,0,0,0,2,0\nEND';
  const rIn = Leitores._helpers.cff2(cffIn);
  const seg = rIn.linhas[0];
  assert.ok(Math.abs(Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1]) - 50.8) < 1e-9, 'Conversão IN→mm imprecisa');
});

/* 7. Leitura de Spot/Separation, CMYK e Boxes PDF (sintético + facaaaaa.pdf real) */
test('PDF helpers decodificam nomes #XX, convertem CMYK e extraem Boxes/Separations', () => {
  const { decodificarNomePdf, cmykHex, extrairBoxesPdf, extrairSeparationsPdf } = Leitores._helpers;
  assert.equal(decodificarNomePdf('/Cut#20Contour'), 'Cut Contour');
  assert.equal(cmykHex(0, 1, 1, 0), '#ff0000');
  assert.equal(cmykHex(1, 0, 0, 0), '#00ffff');

  const pdfMock = `
    1 0 obj << /Type /Page /MediaBox [0 0 595.2756 841.8898] /TrimBox [8.5039 8.5039 586.7717 833.3858] /BleedBox [0 0 595.2756 841.8898] >> endobj
    2 0 obj [/Separation /Cut#20Contour /DeviceCMYK 3 0 R] endobj
    4 0 obj << /ColorSpace << /CS0 2 0 R /CS1 [/Separation /Crease /DeviceCMYK 3 0 R] >> >> endobj
  `;
  const boxes = extrairBoxesPdf(pdfMock, 1);
  assert.ok(boxes.mediaBox && Math.abs(boxes.mediaBox.w - 210) < 0.01, `MediaBox W esperado ~210 mm, recebido ${boxes.mediaBox?.w}`);
  assert.ok(boxes.trimBox && Math.abs(boxes.trimBox.w - 204) < 0.01, `TrimBox W esperado ~204 mm, recebido ${boxes.trimBox?.w}`);
  assert.ok(boxes.bleedBox && Math.abs(boxes.bleedBox.w - 210) < 0.01, `BleedBox W esperado ~210 mm, recebido ${boxes.bleedBox?.w}`);
  const seps = extrairSeparationsPdf(pdfMock);
  assert.ok(seps.nomes.includes('Cut Contour'), 'Não extraiu Spot Cut Contour');
  assert.ok(seps.nomes.includes('Crease'), 'Não extraiu Spot Crease');
  assert.equal(seps.aliases.CS0, 'Cut Contour');
  assert.equal(seps.aliases.CS1, 'Crease');
});

test('PDF real facaaaaa.pdf: extrai MediaBox/TrimBox e Separation /*cut', () => {
  const realPath = path.join(__dirname, 'facaaaaa.pdf');
  if (!fs.existsSync(realPath)) return;
  const buf = fs.readFileSync(realPath);
  const boxes = Leitores._helpers.extrairBoxesPdf(buf, 1);
  const seps = Leitores._helpers.extrairSeparationsPdf(buf);
  assert.ok(boxes.mediaBox && boxes.mediaBox.w > 100, 'MediaBox de facaaaaa.pdf inválido');
  assert.ok(boxes.trimBox && boxes.trimBox.w > 100, 'TrimBox de facaaaaa.pdf inválido');
  assert.ok(seps.nomes.includes('*cut'), `Esperado spot *cut em facaaaaa.pdf, obtido: ${JSON.stringify(seps.nomes)}`);
});

/* 8. Verificação estática do export SVG de imposição com sangria */
test('imposicaoSVG suporta clip #bClip e camada #SANGRIA sem cortar a sangria quando ativo', () => {
  const ui = read('src/imposicao-ui.js');
  assert.ok(ui.includes('clipPath id="bClip"'), 'Faltou clipPath #bClip para sangria no SVG');
  assert.ok(ui.includes('id="SANGRIA"'), 'Faltou camada #SANGRIA no SVG com sangria');
  assert.ok(ui.includes("const clipId = comSangria ? 'bClip' : 'pClip'"), 'clipId deve alternar entre bClip e pClip');
  assert.ok(ui.includes("meioCortesFolha(ativas).forEach") && ui.includes("'MEIO_CORTE'"), 'DXF deve exportar MEIO_CORTE');
  assert.ok(ui.includes("colasFolha(ativas).forEach") && ui.includes("'COLA'"), 'DXF deve exportar COLA');
});

/* 9. Lote 2 — Integridade dos resources/*.json e compatibilidade retroativa */
test('resources/*.json têm schema válido e preservam os 10 IDs originais de FOLHAS_PADRAO', () => {
  const folhas = JSON.parse(read('resources/folhas.json'));
  const maquinas = JSON.parse(read('resources/maquinas.json'));
  const chapas = JSON.parse(read('resources/chapas.json'));
  const papeis = JSON.parse(read('resources/papeis.json'));

  const esperados = [
    ['bb', 960, 660], ['b1', 1000, 700], ['64x88', 880, 640], ['b2', 700, 500],
    ['mbb', 660, 480], ['sra3p', 480, 330], ['sra3', 450, 320], ['b0', 1400, 1000],
    ['ond', 1200, 800], ['custom', 960, 660]
  ];
  assert.equal(folhas.length, 10, 'folhas.json deve manter os 10 formatos padrão');
  for (const [id, w, h] of esperados) {
    const f = folhas.find(x => x.id === id);
    assert.ok(f && f.w === w && f.h === h, `Folha ${id} divergente ou ausente`);
  }
  assert.ok(maquinas.length > 0 && maquinas.every(m => m.id && m.nome && m.maxW > m.minW && m.maxH > m.minH && Number.isFinite(m.gripper)), 'maquinas.json inválido');
  assert.ok(chapas.length > 0 && chapas.every(c => c.id && c.nome && c.w > 0 && c.h > 0 && Number.isFinite(c.gripper)), 'chapas.json inválido');
  assert.ok(papeis.length > 0 && papeis.every(p => p.id && p.nome && p.gramatura > 0 && p.espessuraMm > 0), 'papeis.json inválido');
});

/* 10. Lote 2 — Injeção no build.py (single-file offline) */
test('build.py injeta window.__PRIMACOR_RESOURCES__ em dist/index.html e dist/vinco.html', () => {
  for (const arq of ['dist/index.html', 'dist/vinco.html']) {
    const html = read(arq);
    assert.ok(html.includes('window.__PRIMACOR_RESOURCES__ = '), `${arq} não contém injeção de recursos`);
    assert.ok(html.includes('"offset_b1_ex"') && html.includes('"triplex_300"') && html.includes('"chapa_b1_ex"'), `${arq} incompleto nos recursos injetados`);
  }
});

/* 11. Lote 2 — Round-trip Recursos (importar/exportar/resetar) */
test('Recursos suporta exportar, importar customização e restaurar padrão', () => {
  const originalLen = Recursos.listar('maquinas').length;
  const exp = JSON.parse(Recursos.exportar());
  exp.maquinas.push({ id: 'teste_maq', nome: 'Offset Teste', tipo: 'offset', minW: 200, minH: 200, maxW: 1000, maxH: 700, gripper: 11, margT: 5, margL: 5, margR: 5 });
  const res = Recursos.importar(JSON.stringify(exp));
  assert.ok(res.alterados >= 1 && Recursos.isCustom());
  assert.equal(Recursos.listar('maquinas').length, originalLen + 1);
  assert.equal(Recursos.obter('maquinas', 'teste_maq')?.gripper, 11);
  Recursos.resetar();
  assert.equal(Recursos.isCustom(), false);
  assert.equal(Recursos.listar('maquinas').length, originalLen);
});

/* 12. Lote 2 — Geração da Ordem de Serviço (OS) HTML imprimível */
test('gerarOsHTML gera ficha A4 válida, sem NaN/undefined e com todas as métricas', () => {
  const uiSrc = read('src/imposicao-ui.js');
  const mStart = uiSrc.indexOf('function gerarOsHTML(');
  const mEnd = uiSrc.indexOf("$('#impExpOs')", mStart);
  assert.ok(mStart > 0 && mEnd > mStart, 'Função gerarOsHTML não encontrada em src/imposicao-ui.js');
  const osCtx = {
    esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    Number, String
  };
  vm.createContext(osCtx);
  vm.runInContext(uiSrc.slice(mStart, mEnd) + '\nglobalThis.gerarOsHTML = gerarOsHTML;', osCtx);

  const html = osCtx.gerarOsHTML({
    job: 'Caixa Perfume 100ml',
    arquivoFaca: 'perfume.pdf',
    data: '29/12/2026',
    maquina: '[EXEMPLO] Offset Folha Inteira B1/BB',
    chapa: '[EXEMPLO] Chapa B1 (1030×790 mm)',
    papel: 'Cartão Triplex 300 g/m² (300 g/m² · 0,42 mm)',
    cfg: { sheetW: 960, sheetH: 660, gripper: 12, margT: 5, margL: 5, margR: 5, gap: 6, grain: '0_180', dedup: true },
    count: 12,
    aprovPct: 68.4,
    sobraPct: 31.6,
    sobraMm2: 200218,
    tiragem: 5000,
    folhasLiq: 417,
    acerto: 150,
    folhasTot: 567,
    totalM2: 359.3,
    cutLen: 14200,
    creaseLen: 8400,
    perfLen: 1200,
    halfcutLen: 600,
    glueLen: 400,
    estrategia: 'Cabeça-com-pé 0°/180°',
    cutsD: 'M0 0L100 0L100 50Z',
    creasesD: 'M50 0L50 50',
    perfsD: 'M10 0L10 50',
    halfcutsD: 'M20 0L20 50',
    gluesD: 'M30 0L30 50'
  });

  assert.ok(!/\bNaN\b/.test(html), 'OS contém NaN');
  assert.ok(!/\bundefined\b/.test(html), 'OS contém undefined');
  assert.ok(html.includes('@media print'), 'OS precisa de @media print para A4');
  assert.ok(html.includes('Caixa Perfume 100ml') && html.includes('perfume.pdf'), 'Cabeçalho da OS ausente');
  assert.ok(html.includes('14,20 m') && html.includes('8,40 m') && html.includes('1,20 m') && html.includes('0,60 m') && html.includes('0,40 m'), 'Metragens de faca (corte/vinco/picote/meio-corte/cola) ausentes');
  assert.ok(html.includes('417 fls') && html.includes('150 fls') && html.includes('567 fls'), 'Cálculo de folhas líquidas + acerto = total ausente');
  assert.ok(html.includes('<svg') && html.includes('PINÇA: 12,0 mm'), 'Miniatura vetorial com pinça ausente');
  assert.ok(html.includes('type="checkbox"'), 'Checkboxes de conferência ausentes');
});

console.log(`\nResultado: ${passed} passaram, ${failed} falharam.`);
if (failed > 0) process.exit(1);
