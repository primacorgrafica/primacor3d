/* Motor de Marcas por Regras (inspirado no SignaMarkRule).
   Gera primitivas geométricas em milímetros (float64), Y para baixo (X direita, Y baixo).
   REGRA DE PRÉ-IMPRESSÃO: marcas técnicas usam exclusivamente /Separation /All (Registration)
   e barra de controle usa CMYK puro — NUNCA RGB. */
const Marcas = (() => {
  const PADRAO = {
    espessuraPt: 0.25,
    tamanhoCruzMm: 4.5,
    offsetExternoMm: 2.5,
    regras: {
      cruzesRegistro: true,
      marcasCorteDobra: true,
      barraControle: true,
      identificacaoPinca: true,
      lado: true,
      cabecalhoJob: true,
      data: true,
      tiragem: true,
      qrId: true
    },
    spots: {
      all: { nome: 'All', cmyk: [1, 1, 1, 1], overprint: false },
      cut: { nome: 'CORTE', cmyk: [0, 1, 1, 0], overprint: true, opm: 1, espessuraPt: 0.5 },
      crease: { nome: 'VINCO', cmyk: [1, 0.5, 0, 0], overprint: true, opm: 1, espessuraPt: 0.4, dash: [3, 1.5] },
      perf: { nome: 'PICOTE', cmyk: [0, 0.55, 1, 0], overprint: true, opm: 1, espessuraPt: 0.4, dash: [1.5, 1.5] },
      halfcut: { nome: 'MEIO_CORTE', cmyk: [0.15, 1, 0, 0], overprint: true, opm: 1, espessuraPt: 0.4, dash: [2.5, 1.2] },
      glue: { nome: 'COLA', cmyk: [0.9, 0.1, 0.1, 0], overprint: true, opm: 1, espessuraPt: 0.35, dash: [1, 1.5] }
    }
  };

  function configAtual() {
    if (typeof Recursos !== 'undefined') {
      const d = Recursos.dados();
      if (d && d.marcas && typeof d.marcas === 'object') {
        return {
          ...PADRAO,
          ...d.marcas,
          regras: { ...PADRAO.regras, ...(d.marcas.regras || {}) },
          spots: { ...PADRAO.spots, ...(d.marcas.spots || {}) }
        };
      }
    }
    return JSON.parse(JSON.stringify(PADRAO));
  }

  /* Gera matriz 7x7 determinística (ID visual/tipo QR simplificado) em Registration /All */
  function gerarMatrizId(texto) {
    let h = 2166136261 >>> 0;
    const s = String(texto || 'PRIMACOR');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    const N = 7, m = [];
    for (let r = 0; r < N; r++) {
      const row = [];
      for (let c = 0; c < N; c++) {
        const borda = r === 0 || r === N - 1 || c === 0 || c === N - 1;
        if (borda) row.push((r === 0 && c === N - 1) ? 0 : 1);
        else {
          const bit = (h >>> ((r * N + c) % 31)) & 1;
          row.push(bit);
        }
      }
      m.push(row);
    }
    return m;
  }

  function gerar(cfg, meta = {}, marcasOverride = null) {
    const mc = marcasOverride ? {
      ...configAtual(),
      ...marcasOverride,
      regras: { ...configAtual().regras, ...(marcasOverride.regras || {}) }
    } : configAtual();
    const reg = mc.regras;
    const W = cfg.sheetW, H = cfg.sheetH;
    const gH = Math.max(0, cfg.gripper || 0);
    const mT = Math.max(0, cfg.margT || 0);
    const mL = Math.max(0, cfg.margL || 0);
    const mR = Math.max(0, cfg.margR || 0);
    const cruzes = [];
    const linhas = [];
    const rectsCMYK = [];
    const rectsAll = [];
    const textos = [];

    /* 1. Cruzes de registro (/Separation /All) */
    if (reg.cruzesRegistro) {
      const sz = mc.tamanhoCruzMm || 4.5;
      const rCirc = sz * 0.34;
      const cyMid = (mT + (H - gH)) / 2;
      const cxMid = W / 2;
      const pos = [
        [Math.max(sz * 0.7, mL / 2 + 1.5), Math.max(sz * 0.7, mT / 2 + 1.5)],
        [Math.min(W - sz * 0.7, W - mR / 2 - 1.5), Math.max(sz * 0.7, mT / 2 + 1.5)],
        [Math.max(sz * 0.7, mL / 2 + 1.5), cyMid],
        [Math.min(W - sz * 0.7, W - mR / 2 - 1.5), cyMid],
        [cxMid, Math.max(sz * 0.7, Math.min(H - 1.5, mT / 2 + 1.5))]
      ];
      if (gH >= sz * 1.2) {
        pos.push([cxMid, H - gH / 2]);
      }
      for (const [cx, cy] of pos) cruzes.push({ cx, cy, sz, r: rCirc, cs: 'All' });
    }

    /* 2. Marcas de corte/dobra da área útil e dobra central */
    if (reg.marcasCorteDobra) {
      const len = Math.min(4.0, Math.max(2.0, Math.min(mL, mR, mT) || 3.0));
      const x0 = mL, y0 = mT, x1 = W - mR, y1 = H - gH;
      // Cantos da área útil
      linhas.push({ a: [x0 - len, y0], b: [x0 - 0.5, y0], cs: 'All' });
      linhas.push({ a: [x0, y0 - len], b: [x0, y0 - 0.5], cs: 'All' });
      linhas.push({ a: [x1 + 0.5, y0], b: [x1 + len, y0], cs: 'All' });
      linhas.push({ a: [x1, y0 - len], b: [x1, y0 - 0.5], cs: 'All' });
      linhas.push({ a: [x0 - len, y1], b: [x0 - 0.5, y1], cs: 'All' });
      linhas.push({ a: [x1 + 0.5, y1], b: [x1 + len, y1], cs: 'All' });
      // Marcas de centro de pinça e laterais (tripla referência de registro)
      linhas.push({ a: [W / 2, 0], b: [W / 2, Math.min(3.5, Math.max(1.5, mT))], cs: 'All' });
      linhas.push({ a: [W / 2, H - Math.min(3.5, Math.max(1.5, gH || 3))], b: [W / 2, H], cs: 'All' });
      linhas.push({ a: [0, (y0 + y1) / 2], b: [Math.min(3.5, Math.max(1.5, mL)), (y0 + y1) / 2], cs: 'All' });
      linhas.push({ a: [W - Math.min(3.5, Math.max(1.5, mR)), (y0 + y1) / 2], b: [W, (y0 + y1) / 2], cs: 'All' });
    }

    /* 3. Barra de controle CMYK pura (topo da folha, nunca RGB) */
    if (reg.barraControle && W >= 140) {
      const patches = [
        [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1],
        [0.5, 0, 0, 0], [0, 0.5, 0, 0], [0, 0, 0.5, 0], [0, 0, 0, 0.5],
        [1, 1, 0, 0], [1, 0, 1, 0], [0, 1, 1, 0], [0.7, 0.6, 0.6, 0.25]
      ];
      const pw = Math.min(4.5, Math.max(2.5, (W - 80) / (patches.length * 2.5)));
      const ph = Math.min(3.2, Math.max(1.8, mT > 2.2 ? mT - 1.2 : 2.2));
      const yBar = Math.max(0.4, (mT > ph + 0.6 ? (mT - ph) / 2 : 0.4));
      const totalW = patches.length * pw;
      const startX = Math.max(18, W / 2 - totalW / 2);
      patches.forEach((cmyk, i) => {
        rectsCMYK.push({ x: startX + i * pw, y: yBar, w: pw, h: ph, cmyk });
      });
    }

    /* 4. Identificação de pinça, lado (F/V), job, data e tiragem (/Separation /All) */
    const yPin = gH >= 4 ? (H - gH / 2 + 0.9) : (H - 1.6);
    const fsPin = Math.min(2.6, Math.max(1.6, gH > 0 ? gH * 0.28 : 2.0));
    const partes = [];
    if (reg.cabecalhoJob) partes.push(`JOB: ${meta.job || 'PROJETO'}`);
    if (reg.lado) partes.push(`LADO: ${meta.lado || 'F'}`);
    if (reg.identificacaoPinca) partes.push(`PINCA ${gH.toFixed(1)}mm | ${W.toFixed(0)}x${H.toFixed(0)}mm`);
    if (reg.tiragem && meta.tiragem) partes.push(`TIRAGEM: ${meta.tiragem} un (${meta.folhasTot || 0} fls)`);
    if (reg.data) partes.push(meta.data || new Date().toLocaleDateString('pt-BR'));
    if (partes.length) {
      textos.push({
        x: Math.max(mL + 8, 14),
        y: yPin,
        texto: partes.join('  |  '),
        sizePt: +(fsPin * 2.834645669291339).toFixed(2),
        cs: 'All'
      });
    }

    /* 5. Mini bloco matricial tipo QR/ID em /Separation /All na direita da pinça */
    if (reg.qrId && gH >= 5 && W >= 120) {
      const mat = gerarMatrizId(`${meta.job || 'JOB'}|${W}x${H}|${meta.lado || 'F'}|${meta.data || ''}`);
      const cell = Math.min(0.85, Math.max(0.45, (gH - 1.6) / 7));
      const qx = W - mR - 7 * cell - 8;
      const qy = H - gH / 2 - (7 * cell) / 2;
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (mat[r][c]) rectsAll.push({ x: qx + c * cell, y: qy + r * cell, w: cell, h: cell, cs: 'All' });
        }
      }
    }

    return { espessuraPt: mc.espessuraPt || 0.25, spots: mc.spots, cruzes, linhas, rectsCMYK, rectsAll, textos };
  }

  return { PADRAO, configAtual, gerarMatrizId, gerar };
})();
