/* ---------- Interface e Exportação do Modo Imposição ---------- */
const impSvg = $('#impSvg');
let impPeca = null, impRes = { layouts: [], nearMiss: null }, impIdx = 0;
let impDesativadas = new Set(), impView = { x: -40, y: -40, s: 0.7 }, impHover = -1;

/* Preenche presets de folha e recursos parametrizados (Recursos / JSON / localStorage) */
function popularCortesFolha(folhaId, corteIdx = '0') {
  const selC = $('#impCorte');
  const info = $('#impCorteInfo');
  if (!selC) return;
  const folhas = (typeof Recursos !== 'undefined') ? Recursos.listar('folhas') : Imposicao.FOLHAS_PADRAO;
  const f = folhas.find(x => x.id === folhaId);
  const cortes = (f && Array.isArray(f.cortes)) ? f.cortes : [];
  if (!cortes.length) {
    selC.innerHTML = '<option value="custom">Personalizado</option>';
    selC.value = 'custom';
    if (info) info.hidden = true;
    return;
  }
  selC.innerHTML = cortes.map((c, i) => `<option value="${i}">${esc(c.nome)}</option>`).join('') + '<option value="custom">Personalizado</option>';
  selC.value = (corteIdx !== 'custom' && cortes[+corteIdx]) ? String(corteIdx) : (corteIdx === 'custom' ? 'custom' : '0');
  atualizarInfoCorte();
}

function obterCorteAtual() {
  const folhas = (typeof Recursos !== 'undefined') ? Recursos.listar('folhas') : Imposicao.FOLHAS_PADRAO;
  const f = folhas.find(x => x.id === $('#impFolha')?.value) || null;
  const v = $('#impCorte')?.value;
  if (!f || !Array.isArray(f.cortes) || v === 'custom' || v === '' || v == null) {
    return { folha: f, corte: null, qtd: 1 };
  }
  const c = f.cortes[+v] || null;
  return { folha: f, corte: c, qtd: c?.qtd || 1 };
}

function atualizarInfoCorte() {
  const info = $('#impCorteInfo');
  if (!info) return;
  const { folha, corte } = obterCorteAtual();
  if (!folha || !corte || corte.qtd <= 1) { info.hidden = true; return; }
  info.hidden = false;
  info.innerHTML = `1 folha-mãe <b>${esc(folha.nome.split(' (')[0])}</b> rende <b>${String(corte.qtd).padStart(2, '0')} cortes</b> de <b>${esc(corte.nome.split(' (')[0])}</b>.`;
}

function popularRecursosImposicao() {
  const folhas = (typeof Recursos !== 'undefined') ? Recursos.listar('folhas') : Imposicao.FOLHAS_PADRAO;
  const maquinas = (typeof Recursos !== 'undefined') ? Recursos.listar('maquinas') : [];
  const chapas = (typeof Recursos !== 'undefined') ? Recursos.listar('chapas') : [];
  const papeis = (typeof Recursos !== 'undefined') ? Recursos.listar('papeis') : [];
  const prevF = $('#impFolha').value || 'bb';
  const prevCte = $('#impCorte')?.value ?? '0';
  const prevM = $('#impMaquina')?.value || '';
  const prevC = $('#impChapa')?.value || '';
  const prevP = $('#impPapel')?.value || '';
  $('#impFolha').innerHTML = folhas.map(f => `<option value="${esc(f.id)}">${esc(f.nome)}</option>`).join('');
  $('#impFolha').value = folhas.some(f => f.id === prevF) ? prevF : (folhas[0]?.id || 'custom');
  popularCortesFolha($('#impFolha').value, prevCte);
  if ($('#impMaquina')) {
    const offsets = maquinas.filter(m => m.tipo === 'offset');
    const digitais = maquinas.filter(m => m.tipo === 'digital');
    const outras = maquinas.filter(m => m.tipo !== 'offset' && m.tipo !== 'digital');
    const opt = m => `<option value="${esc(m.id)}">${esc(m.nome)}</option>`;
    let htmlM = '<option value="">Manual (sem máquina)</option>';
    if (offsets.length) htmlM += `<optgroup label="OFFSET">${offsets.map(opt).join('')}</optgroup>`;
    if (digitais.length) htmlM += `<optgroup label="DIGITAL">${digitais.map(opt).join('')}</optgroup>`;
    if (outras.length) htmlM += outras.map(opt).join('');
    $('#impMaquina').innerHTML = htmlM;
    $('#impMaquina').value = maquinas.some(m => m.id === prevM) ? prevM : '';
    atualizarInfoMaquina();
  }
  if ($('#impChapa')) {
    $('#impChapa').innerHTML = '<option value="">Manual / Não aplicável</option>' + chapas.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('');
    $('#impChapa').value = chapas.some(c => c.id === prevC) ? prevC : '';
  }
  if ($('#impPapel')) {
    $('#impPapel').innerHTML = '<option value="">Não especificado</option>' + papeis.map(p => `<option value="${esc(p.id)}">${esc(p.nome)} (${p.gramatura} g/m² · ${String(p.espessuraMm).replace('.', ',')} mm)</option>`).join('');
    $('#impPapel').value = papeis.some(p => p.id === prevP) ? prevP : '';
  }
}
popularRecursosImposicao();

function atualizarInfoMaquina() {
  const info = $('#impMaqInfo');
  if (!info || typeof Recursos === 'undefined') return;
  const maq = $('#impMaquina')?.value ? Recursos.obter('maquinas', $('#impMaquina').value) : null;
  if (!maq) { info.hidden = true; return; }
  const parts = [];
  parts.push(`<b>${maq.tipo === 'digital' ? 'DIGITAL' : 'OFFSET'}</b>${maq.cores ? ` · ${esc(maq.cores)}` : ''}`);
  parts.push(`Papel: ${maq.minW}×${maq.minH} a ${maq.maxW}×${maq.maxH} mm`);
  if (maq.manchaMaxW && maq.manchaMaxH) parts.push(`Mancha máx: ${maq.manchaMaxW}×${maq.manchaMaxH} mm`);
  if (maq.bannerMaxW && maq.bannerMaxH) parts.push(`Banner: ${maq.bannerMaxW}×${maq.bannerMaxH} mm`);
  parts.push(`Pinça: ${String(maq.gripper).replace('.', ',')} mm`);
  if (maq.velocidadeMax) parts.push(esc(maq.velocidadeMax));
  info.hidden = false;
  info.innerHTML = parts.join(' · ');
}

function validarFormatoMaquina(cfg = lerCfgImposicao()) {
  const warn = $('#impMaqWarn');
  if (!warn || typeof Recursos === 'undefined') return;
  const maq = $('#impMaquina')?.value ? Recursos.obter('maquinas', $('#impMaquina').value) : null;
  if (!maq) { warn.hidden = true; return; }
  const wMin = Math.min(cfg.sheetW, cfg.sheetH), wMax = Math.max(cfg.sheetW, cfg.sheetH);
  const mMin = Math.min(maq.minW, maq.minH), mMax = Math.max(maq.maxW, maq.maxH);
  if (wMax > mMax + 0.1 || wMin > Math.min(maq.maxW, maq.maxH) + 0.1) {
    warn.hidden = false;
    warn.innerHTML = `<b>Atenção:</b> Folha ${fmt(cfg.sheetW)} × ${fmt(cfg.sheetH)} mm acima do máximo de <b>${esc(maq.nome)}</b> (${maq.maxW} × ${maq.maxH} mm).`;
  } else if (wMin < mMin - 0.1) {
    warn.hidden = false;
    warn.innerHTML = `<b>Atenção:</b> Folha ${fmt(cfg.sheetW)} × ${fmt(cfg.sheetH)} mm abaixo do mínimo de <b>${esc(maq.nome)}</b> (${maq.minW} × ${maq.minH} mm).`;
  } else {
    warn.hidden = true;
  }
}

function lerCfgImposicao() {
  const gap = Math.max(0, Math.min(40, parseFloat($('#impGap').value) || 0));
  return {
    sheetW: Math.max(50, Math.min(3000, parseFloat($('#impSheetW').value) || 960)),
    sheetH: Math.max(50, Math.min(3000, parseFloat($('#impSheetH').value) || 660)),
    gripper: Math.max(0, Math.min(80, parseFloat($('#impGripper').value) || 0)),
    margL: Math.max(0, Math.min(50, parseFloat($('#impMargSide').value) || 0)),
    margR: Math.max(0, Math.min(50, parseFloat($('#impMargSide').value) || 0)),
    margT: Math.max(0, Math.min(50, parseFloat($('#impMargTop').value) || 0)),
    centerVert: $('#impCenterV').checked,
    gap,
    grain: $('#impGrain').value,
    dedup: $('#impDedup').checked
  };
}

function enquadrarImposicao() {
  const r = impSvg.getBoundingClientRect(); if (!r.width || !r.height) return;
  const cfg = lerCfgImposicao(), m = 36;
  impView.s = Math.max(0.08, Math.min((r.width - 2 * m) / cfg.sheetW, (r.height - 2 * m) / cfg.sheetH));
  impView.x = cfg.sheetW / 2 - r.width / 2 / impView.s;
  impView.y = cfg.sheetH / 2 - r.height / 2 / impView.s;
  desenharImposicao();
}

function posesAtivasLayout(layout) {
  return layout ? layout.poses.filter((_, i) => !impDesativadas.has(i)) : [];
}

function cortesFolha(poses, dedup) {
  const segs = [];
  for (const p of poses) {
    for (const [a, b] of p.s.cuts) segs.push([[a[0] + p.x, a[1] + p.y], [b[0] + p.x, b[1] + p.y]]);
  }
  return dedup ? Imposicao.mesclarSegmentos(segs) : segs;
}

function vincosFolha(poses) {
  const segs = [];
  for (const p of poses) {
    for (const [a, b] of p.s.creases) segs.push([[a[0] + p.x, a[1] + p.y], [b[0] + p.x, b[1] + p.y]]);
  }
  return segs;
}
function picotesFolha(poses) {
  const segs = [];
  for (const p of poses) {
    for (const [a, b] of p.s.perfs || []) segs.push([[a[0] + p.x, a[1] + p.y], [b[0] + p.x, b[1] + p.y]]);
  }
  return segs;
}
function meioCortesFolha(poses) {
  const segs = [];
  for (const p of poses) {
    for (const [a, b] of p.s.halfcuts || []) segs.push([[a[0] + p.x, a[1] + p.y], [b[0] + p.x, b[1] + p.y]]);
  }
  return segs;
}
function colasFolha(poses) {
  const segs = [];
  for (const p of poses) {
    for (const [a, b] of p.s.glues || []) segs.push([[a[0] + p.x, a[1] + p.y], [b[0] + p.x, b[1] + p.y]]);
  }
  return segs;
}

function rotTransformStr(ang, w0, h0) {
  if (ang === 90) return `translate(${h0},0) rotate(90)`;
  if (ang === 180) return `translate(${w0},${h0}) rotate(180)`;
  if (ang === 270) return `translate(0,${w0}) rotate(270)`;
  return '';
}

function atualizarPainelImposicao() {
  const cfg = lerCfgImposicao();
  const layout = impRes.layouts[impIdx];
  const kpiEl = $('#impKpis'), tipEl = $('#impNearMiss'), listEl = $('#impLista');

  if (!layout) {
    kpiEl.innerHTML = '<div class="imp-kpi full"><small>Sem encaixe</small><strong>0 peças</strong></div>';
    tipEl.hidden = true; listEl.innerHTML = '<p class="hint">Nenhuma peça coube nesta folha com as margens atuais. Tente aumentar a folha ou girar.</p>';
    atualizarTiragem(0, cfg);
    desenharImposicao();
    return;
  }

  const ativas = posesAtivasLayout(layout);
  const count = ativas.length;
  const areaFolha = cfg.sheetW * cfg.sheetH;
  const somaArea = ativas.reduce((s, p) => s + (p.area ?? impPeca.area), 0);
  const aprov = areaFolha > 0 ? (somaArea / areaFolha) * 100 : 0;
  const apara = Math.max(0, 100 - aprov);
  const cuts = cortesFolha(ativas, cfg.dedup);
  const rawLen = ativas.reduce((s, p) => s + (p.cutLen ?? impPeca.cutLen), 0);
  const cutLen = cuts.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  const econ = Math.max(0, rawLen - cutLen);
  const creaseLen = ativas.reduce((s, p) => s + (p.creaseLen ?? impPeca.creaseLen), 0);
  const perfLen = picotesFolha(ativas).reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  const halfLen = meioCortesFolha(ativas).reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  const corBar = aprov >= 68 ? 'var(--bleed)' : aprov >= 48 ? '#d97706' : 'var(--cut)';

  const b = ativas.reduce((u, p) => ({
    x0: Math.min(u.x0, p.x), y0: Math.min(u.y0, p.y),
    x1: Math.max(u.x1, p.x + p.s.w), y1: Math.max(u.y1, p.y + p.s.h)
  }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  const manchaTxt = count ? `${fmt(b.x1 - b.x0)} × ${fmt(b.y1 - b.y0)} mm` : '—';

  kpiEl.innerHTML = `
    <div class="imp-kpi"><small>Peças / folha</small><strong>${count} un</strong></div>
    <div class="imp-kpi"><small>Apara / perda</small><strong>${fmt(apara)}%</strong></div>
    <div class="imp-kpi full hero">
      <small>Aproveitamento real da folha</small>
      <strong>${fmt(aprov)}%</strong>
      <div class="imp-meter"><i style="width:${Math.min(100, aprov).toFixed(1)}%"></i></div>
    </div>
    <div class="imp-kpi full">
      <small>Faca (${cfg.dedup ? 'faca única ativa' : 'corte padrão'})</small>
      <strong style="font-size:15px">Corte: ${(cutLen / 1000).toFixed(2).replace('.', ',')} m · Vinco: ${(creaseLen / 1000).toFixed(2).replace('.', ',')} m${perfLen > 1 ? ` · Picote: ${(perfLen / 1000).toFixed(2).replace('.', ',')} m` : ''}${halfLen > 1 ? ` · Meio-corte: ${(halfLen / 1000).toFixed(2).replace('.', ',')} m` : ''}</strong>
      ${econ > 1 ? `<small style="color:var(--bleed);margin-top:2px">Economia de ${(econ / 1000).toFixed(2).replace('.', ',')} m com corte compartilhado</small>` : ''}
    </div>
    <div class="imp-kpi full"><small>Mancha imposta</small><strong style="font-size:15px">${manchaTxt}</strong></div>`;

  if (impRes.nearMiss) {
    tipEl.hidden = false;
    tipEl.innerHTML = `<b>Dica inteligente:</b> ${esc(impRes.nearMiss)}`;
  } else tipEl.hidden = true;

  listEl.innerHTML = impRes.layouts.map((l, i) => `
    <button class="imp-card" data-imp-idx="${i}" aria-pressed="${i === impIdx}">
      <span class="row"><span>#${i + 1} · ${esc(l.titulo)}</span><span>${l.count} un · ${fmt(l.aprov)}%</span></span>
      <small>${esc(l.desc)}</small>
    </button>`).join('');

  atualizarTiragem(count, cfg);
  atualizarPreflightImposicao(ativas, cfg);
  desenharImposicao();
}

function contextoExportacaoPdf(ativas, cfg) {
  const l = impRes.layouts[impIdx];
  const tiragem = Math.max(1, parseInt($('#impRunQty')?.value, 10) || 1000);
  const acerto = Math.max(0, parseInt($('#impSetupSheets')?.value, 10) || 0);
  const folhasLiq = ativas.length ? Math.ceil(tiragem / ativas.length) : 0;
  const maq = ($('#impMaquina')?.value && typeof Recursos !== 'undefined') ? Recursos.obter('maquinas', $('#impMaquina').value) : null;
  const pap = ($('#impPapel')?.value && typeof Recursos !== 'undefined') ? Recursos.obter('papeis', $('#impPapel').value) : null;
  const temPdfBytes = (typeof pdfArteBytes !== 'undefined' && pdfArteBytes.ext) ? pdfArteBytes.ext : null;
  const metaPdf = (typeof pdfArteMeta !== 'undefined' && pdfArteMeta.ext) ? pdfArteMeta.ext : null;
  return {
    job: $('#nome').value || 'Projeto',
    pdfFilename: `${slug()}-imposicao-${ativas.length}un.pdf`,
    cfg,
    poses: ativas,
    w0: impPeca?.w0 || geo?.bbox?.w || 100,
    h0: impPeca?.h0 || geo?.bbox?.h || 100,
    bleedMm: BLEED,
    comSangria: $('#impShowBleed')?.checked ?? true,
    incluirMarcas: $('#impPdfMarcas')?.checked ?? true,
    incluirFacas: $('#impPdfFacas')?.checked ?? true,
    overprint: $('#impPdfOverprint')?.checked ?? true,
    lado: 'F',
    tiragem,
    folhasTot: folhasLiq + acerto,
    count: ativas.length,
    estrategia: l?.titulo || l?.nome || 'Imposicao',
    maquina: maq,
    papel: pap ? pap.nome : 'Cartao',
    gramatura: pap?.gramatura || null,
    espessuraMm: pap?.espessuraMm || null,
    pdfArteBytes: temPdfBytes,
    pdfBoxes: metaPdf?.boxes || null,
    rasterDataUrl: (!temPdfBytes && $('#impShowArt')?.checked && urls.ext) ? urls.ext : null,
    cuts: cortesFolha(ativas, cfg.dedup),
    creases: vincosFolha(ativas),
    perfs: picotesFolha(ativas),
    halfcuts: meioCortesFolha(ativas),
    glues: colasFolha(ativas)
  };
}

function atualizarPreflightImposicao(ativas, cfg) {
  const el = $('#impPreflight');
  if (!el || typeof ExportPDF === 'undefined') return;
  const pf = ExportPDF.preflight(contextoExportacaoPdf(ativas, cfg));
  const icone = pf.nivel === 'erro' ? '⛔' : pf.nivel === 'aviso' ? '⚠' : '✓';
  el.innerHTML = `<div class="imp-pf-badge ${pf.nivel}">${icone} Preflight: ${esc(pf.resumo)}</div>` +
    pf.itens.map(it => `<div class="imp-pf-item ${it.tipo}"><strong>${esc(it.titulo)}</strong>${esc(it.detalhe)}</div>`).join('');
}

function atualizarTiragem(pecasPorFolha, cfg = lerCfgImposicao()) {
  const q = Math.max(1, parseInt($('#impRunQty').value, 10) || 1000);
  const acerto = Math.max(0, parseInt($('#impSetupSheets')?.value, 10) || 0);
  if (!pecasPorFolha) { $('#impRunInfo').textContent = 'Ajuste a folha para calcular o consumo.'; return; }
  const folhasLiq = Math.ceil(q / pecasPorFolha);
  const folhasTot = folhasLiq + acerto;
  const areaFolhaM2 = (cfg.sheetW * cfg.sheetH) / 1e6;
  const totalM2 = folhasTot * areaFolhaM2;
  const m2Milheiro = (1000 / pecasPorFolha) * areaFolhaM2;
  const sobraUn = folhasLiq * pecasPorFolha - q;
  const { qtd: qtdCortes, folha: folhaMae } = obterCorteAtual();
  const flsMaeTxt = (qtdCortes > 1 && folhaMae)
    ? ` · ${Math.ceil(folhasTot / qtdCortes).toLocaleString('pt-BR')} folhas-mãe (${folhaMae.nome.split(' (')[0]}, ${qtdCortes} cortes/fl)`
    : '';
  $('#impRunInfo').textContent = `${folhasLiq.toLocaleString('pt-BR')} fls líquidas${acerto ? ` + ${acerto.toLocaleString('pt-BR')} acerto = ${folhasTot.toLocaleString('pt-BR')} fls totais` : ''}${flsMaeTxt} · ${totalM2.toFixed(1).replace('.', ',')} m² (${m2Milheiro.toFixed(2).replace('.', ',')} m²/milheiro${sobraUn ? `, +${sobraUn} un sobra` : ''}).`;
}

function desenharImposicao() {
  if ($('#app').dataset.view !== 'imp' || !geo) return;
  const r = impSvg.getBoundingClientRect(); if (!r.width || !r.height) return;
  const cfg = lerCfgImposicao();
  const px = 1 / impView.s;
  const vw = r.width / impView.s, vh = r.height / impView.s;
  impSvg.setAttribute('viewBox', `${impView.x.toFixed(2)} ${impView.y.toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`);

  const W = cfg.sheetW, H = cfg.sheetH;
  const ux0 = cfg.margL, uy0 = cfg.margT, uw = W - cfg.margL - cfg.margR, uh = H - cfg.margT - cfg.gripper;
  const showArt = $('#impShowArt').checked, showBleed = $('#impShowBleed').checked, showDims = $('#impShowDims').checked;
  const bx = geo.bbox.x, by = geo.bbox.y, w0 = geo.bbox.w, h0 = geo.bbox.h;
  const a = caixaArte();

  /* Geometria normalizada base (0..w0, 0..h0) para reutilização nas poses */
  const normPath = pts => 'M' + pts.map(([x, y]) => `${(x - bx).toFixed(2)} ${(y - by).toFixed(2)}`).join('L') + 'Z';
  const baseSeg = list => list.map(([p, q]) => `M${p[0].toFixed(2)} ${p[1].toFixed(2)}L${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join('');
  const panelsD = paineis.map(p => normPath(p.pts)).join('');
  const o0 = impPeca?.orientacoes?.[0];
  const creasesD = baseSeg(o0 ? o0.creases : []);
  const perfsD = baseSeg(o0 ? (o0.perfs || []) : []);
  const halfcutsD = baseSeg(o0 ? (o0.halfcuts || []) : []);
  const gluesD = baseSeg(o0 ? (o0.glues || []) : []);
  const cutsD = baseSeg(o0 ? o0.cuts : []);
  const holesD = furos.map(f => normPath(f)).join('');

  const out = [];
  out.push(`<defs>
    <pattern id="impPin" width="${8 * px}" height="${8 * px}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="${8 * px}" stroke="var(--cut)" stroke-opacity=".28" stroke-width="${1.5 * px}"/>
    </pattern>
    <clipPath id="impClip"><path d="${panelsD}"/></clipPath>
    <g id="impBase">${paineis.map(p => `<path d="${normPath(p.pts)}" fill="var(--sheet)"/>`).join('')}
      ${showArt && urls.ext ? `<g clip-path="url(#impClip)"><image href="${urls.ext}" x="${(a.x - bx).toFixed(2)}" y="${(a.y - by).toFixed(2)}" width="${a.w.toFixed(2)}" height="${a.h.toFixed(2)}" preserveAspectRatio="none"/></g>` : ''}
      ${holesD ? `<path d="${holesD}" fill="var(--table)"/>` : ''}
      ${creasesD ? `<path d="${creasesD}" fill="none" stroke="var(--crease)" stroke-width="${1.15 * px}" stroke-dasharray="${5 * px} ${3 * px}"/>` : ''}
      ${perfsD ? `<path d="${perfsD}" fill="none" stroke="var(--perf)" stroke-width="${1.25 * px}" stroke-dasharray="${3 * px} ${2.5 * px}"/>` : ''}
      ${halfcutsD ? `<path d="${halfcutsD}" fill="none" stroke="#c026d3" stroke-width="${1.2 * px}" stroke-dasharray="${4 * px} ${2 * px}"/>` : ''}
      ${gluesD ? `<path d="${gluesD}" fill="none" stroke="#0891b2" stroke-width="${1.2 * px}" stroke-dasharray="${1.5 * px} ${2.5 * px}"/>` : ''}
      ${!cfg.dedup && cutsD ? `<path d="${cutsD}" fill="none" stroke="var(--cut)" stroke-width="${1.35 * px}"/>` : ''}
    </g>
  </defs>`);

  /* Sombra + Folha */
  out.push(`<rect x="${4 * px}" y="${5 * px}" width="${W}" height="${H}" fill="#000" opacity=".12"/>`);
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="var(--sheet)" stroke="var(--ink)" stroke-width="${1.5 * px}"/>`);

  /* Faixa de Pinça + Área Útil */
  if (cfg.gripper > 0) {
    out.push(`<rect x="0" y="${H - cfg.gripper}" width="${W}" height="${cfg.gripper}" fill="url(#impPin)"/>`);
    out.push(`<line x1="0" y1="${H - cfg.gripper}" x2="${W}" y2="${H - cfg.gripper}" stroke="var(--cut)" stroke-opacity=".55" stroke-width="${px}" stroke-dasharray="${6 * px} ${4 * px}"/>`);
    const pFs = Math.min(11 * px, cfg.gripper * 0.72);
    if (pFs >= 3 * px) {
      out.push(`<text x="${W / 2}" y="${H - cfg.gripper / 2 + pFs * 0.35}" text-anchor="middle" font-size="${pFs}" fill="var(--cut)" font-weight="700" opacity=".82">PINÇA (${fmt(cfg.gripper)} mm)</text>`);
    }
  }
  if (uw > 0 && uh > 0) {
    out.push(`<rect x="${ux0}" y="${uy0}" width="${uw}" height="${uh}" fill="none" stroke="var(--dim)" stroke-opacity=".35" stroke-width="${px}" stroke-dasharray="${4 * px} ${4 * px}"/>`);
  }

  const layout = impRes.layouts[impIdx];
  if (layout) {
    const ativas = [];
    layout.poses.forEach((p, idx) => {
      const off = impDesativadas.has(idx);
      if (!off) ativas.push(p);
      if (p.pecaNome) {
        const segD = list => list.map(([a, b]) => `M${a[0].toFixed(2)} ${a[1].toFixed(2)}L${b[0].toFixed(2)} ${b[1].toFixed(2)}`).join('');
        const polyD = p.s.rawPolys.map(pts => `M${pts.map(q => q.map(v => v.toFixed(2)).join(' ')).join('L')}Z`).join('');
        out.push(`<g class="imp-pose${off ? ' off' : ''}" data-imp-pose="${idx}" transform="translate(${p.x.toFixed(2)},${p.y.toFixed(2)})">`);
        if (showBleed) out.push(`<path d="${polyD}" fill="none" stroke="var(--bleed)" stroke-opacity=".32" stroke-width="${2 * BLEED}" stroke-linejoin="round"/>`);
        out.push(`<path d="${polyD}" fill="var(--sheet)"/>`);
        if (p.s.creases.length) out.push(`<path d="${segD(p.s.creases)}" fill="none" stroke="var(--crease)" stroke-width="${1.15 * px}" stroke-dasharray="${5 * px} ${3 * px}"/>`);
        if (p.s.perfs?.length) out.push(`<path d="${segD(p.s.perfs)}" fill="none" stroke="var(--perf)" stroke-width="${1.25 * px}" stroke-dasharray="${3 * px} ${2.5 * px}"/>`);
        if (p.s.halfcuts?.length) out.push(`<path d="${segD(p.s.halfcuts)}" fill="none" stroke="#c026d3" stroke-width="${1.2 * px}" stroke-dasharray="${4 * px} ${2 * px}"/>`);
        if (p.s.glues?.length) out.push(`<path d="${segD(p.s.glues)}" fill="none" stroke="#0891b2" stroke-width="${1.2 * px}" stroke-dasharray="${1.5 * px} ${2.5 * px}"/>`);
        if (!cfg.dedup && p.s.cuts.length) out.push(`<path d="${segD(p.s.cuts)}" fill="none" stroke="var(--cut)" stroke-width="${1.35 * px}"/>`);
        if (idx === impHover) out.push(`<path d="${polyD}" fill="var(--accent)" fill-opacity=".22"/>`);
        out.push(`</g>`);
        if (showDims && !off && p.s.w * impView.s > 36 && p.s.h * impView.s > 22) {
          out.push(`<text x="${p.x + p.s.w / 2}" y="${p.y + p.s.h / 2 + 4 * px}" text-anchor="middle" font-size="${10.5 * px}" font-weight="700" paint-order="stroke" stroke="var(--sheet)" stroke-width="${3 * px}" pointer-events="none">${esc(p.pecaNome)} · ${p.s.ang}°</text>`);
        }
      } else {
        const tf = `translate(${p.x.toFixed(2)},${p.y.toFixed(2)}) ${rotTransformStr(p.s.ang, w0, h0)}`;
        out.push(`<g class="imp-pose${off ? ' off' : ''}" data-imp-pose="${idx}" transform="${tf}">`);
        if (showBleed) out.push(`<path d="${panelsD}" fill="none" stroke="var(--bleed)" stroke-opacity=".32" stroke-width="${2 * BLEED}" stroke-linejoin="round"/>`);
        out.push(`<use href="#impBase"/>`);
        if (idx === impHover) out.push(`<path d="${panelsD}" fill="var(--accent)" fill-opacity=".22"/>`);
        out.push(`</g>`);
        if (showDims && !off && p.s.w * impView.s > 36 && p.s.h * impView.s > 22) {
          out.push(`<text x="${p.x + p.s.w / 2}" y="${p.y + p.s.h / 2 + 4 * px}" text-anchor="middle" font-size="${11 * px}" font-weight="700" paint-order="stroke" stroke="var(--sheet)" stroke-width="${3 * px}" pointer-events="none">#${idx + 1} · ${p.s.ang}°</text>`);
        }
      }
    });

    /* Se faca única / dedup ativo, desenha os cortes unificados por cima sem sobreposição */
    if (cfg.dedup && ativas.length) {
      const merged = cortesFolha(ativas, true);
      const d = merged.map(([p, q]) => `M${p[0].toFixed(2)} ${p[1].toFixed(2)}L${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join('');
      out.push(`<path d="${d}" fill="none" stroke="var(--cut)" stroke-width="${1.4 * px}" stroke-linecap="round" pointer-events="none"/>`);
    }

    /* Cotas da folha e mancha */
    if (showDims) {
      const fs = 12 * px, off = 18 * px;
      const cotaF = (x1, y1, x2, y2, ox, oy, txt) =>
        `<line x1="${x1}" y1="${y1}" x2="${x1 + ox}" y2="${y1 + oy}" stroke="var(--dim)" stroke-width="${.8 * px}"/>` +
        `<line x1="${x2}" y1="${y2}" x2="${x2 + ox}" y2="${y2 + oy}" stroke="var(--dim)" stroke-width="${.8 * px}"/>` +
        `<line x1="${x1 + ox}" y1="${y1 + oy}" x2="${x2 + ox}" y2="${y2 + oy}" stroke="var(--dim)" stroke-width="${.9 * px}"/>` +
        `<text x="${(x1 + x2) / 2 + ox}" y="${(y1 + y2) / 2 + oy - 4 * px}" text-anchor="middle" font-size="${fs}">${txt}</text>`;
      out.push(cotaF(0, 0, W, 0, 0, -off, `Folha ${fmt(W)} mm`));
      out.push(`<g transform="rotate(-90 ${-off} ${H / 2})"><text x="${-off}" y="${H / 2 - 4 * px}" text-anchor="middle" font-size="${fs}">Altura ${fmt(H)} mm</text></g>`);
      out.push(`<line x1="0" y1="0" x2="${-off}" y2="0" stroke="var(--dim)" stroke-width="${.8 * px}"/>`);
      out.push(`<line x1="0" y1="${H}" x2="${-off}" y2="${H}" stroke="var(--dim)" stroke-width="${.8 * px}"/>`);
      out.push(`<line x1="${-off}" y1="0" x2="${-off}" y2="${H}" stroke="var(--dim)" stroke-width="${.9 * px}"/>`);

      /* Indicador do sentido da fibra */
      const fTxt = cfg.grain === '0_180' ? 'FIBRA TRAVADA 0°/180° ↔' : cfg.grain === '90_270' ? 'FIBRA CRUZADA 90°/270° ↕' : cfg.grain === '0_only' ? 'SENTIDO ÚNICO 0°' : 'FIBRA LIVRE ↻';
      out.push(`<text x="${W - 6 * px}" y="${-6 * px}" text-anchor="end" font-size="${11 * px}" fill="var(--accent)" font-weight="600">${fTxt}</text>`);
    }
  }
  impSvg.innerHTML = out.join('');
}

function recalcularImposicao(enquadrar = false) {
  if (!geo || !paineis.length) return;
  const cfg = lerCfgImposicao();
  const mtgBox = $('#impMtgBox');
  if (typeof pecas !== 'undefined' && pecas.length > 1) {
    salvarPecaAtual();
    mtgBox.hidden = false;
    const selP = $('#impMtgPeca');
    const prevIdx = selP.value !== '' ? +selP.value : pecaAtiva;
    selP.innerHTML = pecas.map((p, i) => `<option value="${i}">${i + 1}. ${esc(p.nome)}</option>`).join('');
    selP.value = String(Math.min(pecas.length - 1, Math.max(0, prevIdx)));
    const modo = $('#impMtgModo').value;
    $('#impMtgPecaWrap').hidden = modo !== 'separada';
    if (modo === 'juntas') {
      const itens = pecas.map(p => ({
        nome: p.nome,
        peca: Imposicao.prepararPeca(p.model3d.panels, p.geo, p.estado.desenhos)
      })).filter(x => x.peca);
      impPeca = itens[0]?.peca || Imposicao.prepararPeca(paineis, geo, estado.desenhos);
      impRes = Imposicao.otimizarConjunto(itens, cfg);
    } else {
      const alvo = pecas[+selP.value] || pecas[pecaAtiva];
      impPeca = Imposicao.prepararPeca(alvo.model3d.panels, alvo.geo, alvo.estado.desenhos);
      impRes = Imposicao.otimizar(impPeca, cfg, true);
      if (alvo !== pecas[pecaAtiva] && impRes.layouts.length) {
        impRes.layouts.forEach(l => l.poses.forEach(ps => ps.pecaNome = alvo.nome));
      }
    }
  } else {
    if (mtgBox) mtgBox.hidden = true;
    impPeca = Imposicao.prepararPeca(paineis, geo, estado.desenhos);
    impRes = Imposicao.otimizar(impPeca, cfg, true);
  }
  impIdx = 0; impDesativadas.clear();
  atualizarPainelImposicao();
  validarFormatoMaquina(cfg);
  if (enquadrar) enquadrarImposicao();
}

$('#impMtgModo')?.addEventListener('change', () => recalcularImposicao(false));
$('#impMtgPeca')?.addEventListener('change', () => recalcularImposicao(false));

/* Eventos dos parâmetros e controles da Imposição */
$('#impMaquina')?.addEventListener('change', e => {
  const m = (typeof Recursos !== 'undefined' && e.target.value) ? Recursos.obter('maquinas', e.target.value) : null;
  if (m) {
    $('#impGripper').value = m.gripper ?? 12;
    $('#impMargTop').value = m.margT ?? 5;
    $('#impMargSide').value = m.margL ?? 5;
    if ($('#impSetupSheets') && Number.isFinite(m.acertoFolhas)) $('#impSetupSheets').value = m.acertoFolhas;
    if ($('#impChapa')) $('#impChapa').value = m.chapaPadrao || '';
    if (m.folhaPadrao) {
      const f = Recursos.obter('folhas', m.folhaPadrao);
      if (f && f.id !== 'custom') {
        $('#impFolha').value = f.id;
        popularCortesFolha(f.id, '0');
        $('#impSheetW').value = f.w;
        $('#impSheetH').value = f.h;
      }
    }
  }
  atualizarInfoMaquina();
  recalcularImposicao(true);
});
$('#impPapel')?.addEventListener('change', e => {
  const p = (typeof Recursos !== 'undefined' && e.target.value) ? Recursos.obter('papeis', e.target.value) : null;
  if (p?.fibraPadrao) $('#impGrain').value = p.fibraPadrao;
  recalcularImposicao(false);
});
$('#impResExp')?.addEventListener('click', () => {
  if (typeof Recursos === 'undefined') return;
  baixar('primacor-recursos.json', Recursos.exportar(), 'application/json');
});
$('#impResImp')?.addEventListener('click', () => $('#fResJson')?.click());
$('#fResJson')?.addEventListener('change', e => {
  const arq = e.target.files?.[0]; e.target.value = ''; if (!arq || typeof Recursos === 'undefined') return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const info = Recursos.importar(r.result);
      popularRecursosImposicao();
      recalcularImposicao(true);
      avisar(`Recursos importados (${info.alterados} seção(ões) salva(s) neste navegador).`);
    } catch (err) { avisar(err.message || 'Falha ao importar JSON de recursos.'); }
  };
  r.readAsText(arq);
});
$('#impResReset')?.addEventListener('click', () => {
  if (typeof Recursos === 'undefined') return;
  Recursos.resetar();
  popularRecursosImposicao();
  recalcularImposicao(true);
  avisar('Recursos restaurados para o padrão embutido.');
});

$('#impFolha').addEventListener('change', e => {
  const folhas = (typeof Recursos !== 'undefined') ? Recursos.listar('folhas') : Imposicao.FOLHAS_PADRAO;
  const f = folhas.find(x => x.id === e.target.value);
  popularCortesFolha(e.target.value, '0');
  if (f && f.id !== 'custom') {
    const c0 = Array.isArray(f.cortes) && f.cortes[0];
    $('#impSheetW').value = c0 ? c0.w : f.w;
    $('#impSheetH').value = c0 ? c0.h : f.h;
    recalcularImposicao(true);
  }
});
$('#impCorte')?.addEventListener('change', e => {
  const { corte } = obterCorteAtual();
  atualizarInfoCorte();
  if (corte) {
    $('#impSheetW').value = corte.w;
    $('#impSheetH').value = corte.h;
    recalcularImposicao(true);
  }
});
['#impSheetW', '#impSheetH'].forEach(s => $(s).addEventListener('change', () => {
  if ($('#impCorte')) $('#impCorte').value = 'custom';
  atualizarInfoCorte();
  recalcularImposicao(true);
}));
$('#impRotSheet').onclick = () => {
  const w = $('#impSheetW').value; $('#impSheetW').value = $('#impSheetH').value; $('#impSheetH').value = w;
  if ($('#impCorte')) $('#impCorte').value = 'custom';
  atualizarInfoCorte();
  recalcularImposicao(true);
};
['#impGripper', '#impMargSide', '#impMargTop', '#impCenterV', '#impGap', '#impGrain', '#impDedup'].forEach(s =>
  $(s).addEventListener('change', () => {
    if (s === '#impGap' && parseFloat($('#impGap').value) === 0) $('#impDedup').checked = true;
    recalcularImposicao(false);
  })
);
$$('[data-gap]').forEach(b => b.onclick = () => {
  $('#impGap').value = b.dataset.gap;
  if (+b.dataset.gap === 0) $('#impDedup').checked = true;
  recalcularImposicao(false);
});
$('#impRun').onclick = () => recalcularImposicao(false);
['#impRunQty', '#impSetupSheets'].forEach(s => $(s)?.addEventListener('input', () => {
  const l = impRes.layouts[impIdx];
  atualizarTiragem(l ? posesAtivasLayout(l).length : 0);
}));
['#impShowArt', '#impShowBleed', '#impShowDims'].forEach(s => $(s).addEventListener('change', () => {
  const l = impRes.layouts[impIdx];
  if (l) atualizarPreflightImposicao(posesAtivasLayout(l), lerCfgImposicao());
  desenharImposicao();
}));
$('#impFit').onclick = enquadrarImposicao;
$('#impLista').addEventListener('click', e => {
  const b = e.target.closest('[data-imp-idx]'); if (!b) return;
  impIdx = +b.dataset.impIdx; impDesativadas.clear(); atualizarPainelImposicao();
});

/* Pan, Zoom e Clique em poses no SVG de Imposição */
const impDedos = new Map(); let impArr = null, impPinca = 0;
const impLocal = e => { const r = impSvg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const impZoom = (f, [sx, sy]) => {
  const s = Math.max(0.05, Math.min(25, impView.s * f));
  impView.x += sx / impView.s - sx / s; impView.y += sy / impView.s - sy / s; impView.s = s; desenharImposicao();
};
impSvg.addEventListener('pointerdown', e => {
  impSvg.focus({ preventScroll: true }); impSvg.setPointerCapture(e.pointerId);
  const l = impLocal(e); impDedos.set(e.pointerId, l);
  if (impDedos.size > 1) { impArr = null; return; }
  const pose = e.target.closest('[data-imp-pose]');
  impArr = { de: l, vx: impView.x, vy: impView.y, moveu: false, poseIdx: pose ? +pose.dataset.impPose : -1 };
});
impSvg.addEventListener('pointermove', e => {
  const l = impLocal(e);
  if (impDedos.has(e.pointerId)) impDedos.set(e.pointerId, l);
  if (impDedos.size === 2) {
    const [a, b] = [...impDedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (impPinca) impZoom(d / impPinca, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    impPinca = d; return;
  }
  $('#coord').textContent = `X ${fmt(l[0] / impView.s + impView.x)}  Y ${fmt(l[1] / impView.s + impView.y)}`;
  if (impArr) {
    const dx = l[0] - impArr.de[0], dy = l[1] - impArr.de[1];
    if (Math.hypot(dx, dy) > 3) impArr.moveu = true;
    impView.x = impArr.vx - dx / impView.s; impView.y = impArr.vy - dy / impView.s; desenharImposicao(); return;
  }
  const pose = e.target.closest('[data-imp-pose]');
  const idx = pose ? +pose.dataset.impPose : -1;
  if (idx !== impHover) {
    impHover = idx;
    if (idx >= 0 && impRes.layouts[impIdx]?.poses[idx]) {
      const p = impRes.layouts[impIdx].poses[idx];
      avisar(`Pose #${idx + 1} (${p.s.ang}°) em X=${fmt(p.x)} mm, Y=${fmt(p.y)} mm. Clique para ativar/desativar.`);
    }
    desenharImposicao();
  }
});
const impSoltar = e => {
  impDedos.delete(e.pointerId); impPinca = 0;
  if (impArr && !impArr.moveu && impArr.poseIdx >= 0) {
    if (impDesativadas.has(impArr.poseIdx)) impDesativadas.delete(impArr.poseIdx);
    else impDesativadas.add(impArr.poseIdx);
    atualizarPainelImposicao();
  }
  impArr = null;
};
impSvg.addEventListener('pointerup', impSoltar); impSvg.addEventListener('pointercancel', impSoltar);
impSvg.addEventListener('pointerleave', () => { if (impHover >= 0) { impHover = -1; desenharImposicao(); } });
impSvg.addEventListener('wheel', e => { e.preventDefault(); impZoom(Math.exp(-e.deltaY * .0012), impLocal(e)); }, { passive: false });

/* Exportações da Imposição (SVG e DXF industriais) */
function imposicaoSVG(opcoes = {}) {
  const cfg = opcoes.cfg || lerCfgImposicao(), layout = opcoes.layout || impRes.layouts[impIdx];
  const ativas = opcoes.ativas || posesAtivasLayout(layout), W = cfg.sheetW, H = cfg.sheetH;
  const bx = geo.bbox.x, by = geo.bbox.y, w0 = geo.bbox.w, h0 = geo.bbox.h, a = caixaArte();
  const f = v => +v.toFixed(3);
  const normPath = pts => 'M' + pts.map(([x, y]) => `${f(x - bx)} ${f(y - by)}`).join('L') + 'Z';
  const panelsD = paineis.map(p => normPath(p.pts)).join('');
  const cuts = cortesFolha(ativas, cfg.dedup), creases = vincosFolha(ativas), perfs = picotesFolha(ativas);
  const halfcuts = meioCortesFolha(ativas), glues = colasFolha(ativas);
  const ln = ([p, q]) => `<line x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(q[0])}" y2="${f(q[1])}"/>`;
  const comArte = (opcoes.comArte ?? $('#impShowArt').checked) && !!urls.ext;
  const comSangria = opcoes.comSangria ?? $('#impShowBleed').checked;
  const clipId = comSangria ? 'bClip' : 'pClip';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}mm" height="${f(H)}mm" viewBox="0 0 ${f(W)} ${f(H)}">
<title>${esc($('#nome').value)} - Imposição (${ativas.length} poses${comSangria ? `, sangria ${BLEED}mm` : ''})</title>
<defs>
  <clipPath id="pClip"><path d="${panelsD}"/></clipPath>
  <clipPath id="bClip"><rect x="${f(a.x - bx)}" y="${f(a.y - by)}" width="${f(a.w)}" height="${f(a.h)}"/></clipPath>
</defs>
<g id="FOLHA" fill="none" stroke="#000000" stroke-width="0.35"><rect x="0" y="0" width="${f(W)}" height="${f(H)}"/></g>
<g id="PINCA" fill="none" stroke="#888888" stroke-width="0.2" stroke-dasharray="4 2">
  ${cfg.gripper > 0 ? `<line x1="0" y1="${f(H - cfg.gripper)}" x2="${f(W)}" y2="${f(H - cfg.gripper)}"/>` : ''}
  <rect x="${f(cfg.margL)}" y="${f(cfg.margT)}" width="${f(W - cfg.margL - cfg.margR)}" height="${f(H - cfg.margT - cfg.gripper)}"/>
</g>
${comSangria ? `<g id="SANGRIA" fill="none" stroke="#00a060" stroke-opacity="0.35" stroke-width="${f(2 * BLEED)}" stroke-linejoin="round">${ativas.map(p => `<g transform="translate(${f(p.x)},${f(p.y)}) ${rotTransformStr(p.s.ang, w0, h0)}"><path d="${panelsD}"/></g>`).join('')}</g>` : ''}
${comArte ? `<g id="ARTE">${ativas.map(p => `<g transform="translate(${f(p.x)},${f(p.y)}) ${rotTransformStr(p.s.ang, w0, h0)}" clip-path="url(#${clipId})"><image href="${urls.ext}" x="${f(a.x - bx)}" y="${f(a.y - by)}" width="${f(a.w)}" height="${f(a.h)}" preserveAspectRatio="none"/></g>`).join('')}</g>` : ''}
<g id="CORTE" fill="none" stroke="#ff0000" stroke-width="0.25">${cuts.map(ln).join('')}</g>
<g id="VINCO" fill="none" stroke="#0000ff" stroke-width="0.25" stroke-dasharray="3 1.5">${creases.map(ln).join('')}</g>
${perfs.length ? `<g id="PICOTE" fill="none" stroke="#d97706" stroke-width="0.25" stroke-dasharray="1.5 1.5">${perfs.map(ln).join('')}</g>` : ''}
${halfcuts.length ? `<g id="MEIO_CORTE" fill="none" stroke="#c026d3" stroke-width="0.25" stroke-dasharray="2 1">${halfcuts.map(ln).join('')}</g>` : ''}
${glues.length ? `<g id="COLA" fill="none" stroke="#0891b2" stroke-width="0.25" stroke-dasharray="1 1.5">${glues.map(ln).join('')}</g>` : ''}
</svg>`;
}

function imposicaoDXF() {
  const cfg = lerCfgImposicao(), layout = impRes.layouts[impIdx];
  const ativas = posesAtivasLayout(layout), W = cfg.sheetW, H = cfg.sheetH;
  const o = [], par = (...v) => o.push(...v), Y = y => H - y;
  const ln = (p, q, layer, color) => par(0, 'LINE', 8, layer, 62, color, 10, p[0].toFixed(4), 20, Y(p[1]).toFixed(4), 11, q[0].toFixed(4), 21, Y(q[1]).toFixed(4));
  par(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  /* Folha e linha de pinça */
  [[[0, 0], [W, 0]], [[W, 0], [W, H]], [[W, H], [0, H]], [[0, H], [0, 0]]].forEach(([p, q]) => ln(p, q, 'FOLHA', 7));
  if (cfg.gripper > 0) ln([0, H - cfg.gripper], [W, H - cfg.gripper], 'PINCA', 3);
  cortesFolha(ativas, cfg.dedup).forEach(([p, q]) => ln(p, q, 'CORTE', 1));
  vincosFolha(ativas).forEach(([p, q]) => ln(p, q, 'VINCO', 5));
  picotesFolha(ativas).forEach(([p, q]) => ln(p, q, 'PICOTE', 30));
  meioCortesFolha(ativas).forEach(([p, q]) => ln(p, q, 'MEIO_CORTE', 6));
  colasFolha(ativas).forEach(([p, q]) => ln(p, q, 'COLA', 4));
  par(0, 'ENDSEC', 0, 'EOF');
  return o.join('\r\n') + '\r\n';
}

/* Ordem de Serviço (OS) / Ficha Técnica imprimível em A4 */
function gerarOsHTML(d) {
  const n = (v, dec = 1) => Number.isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : '0,0';
  const mm = v => `${n(v, 1)} mm`;
  const mLin = v => `${n((v || 0) / 1000, 2)} m`;
  const fibTxt = { free: 'Livre (0°/90°/180°/270°)', '0_180': 'Travada 0°/180° (cabeça-com-pé)', '90_270': 'Cruzada 90°/270°', '0_only': 'Sentido único (0°)' }[d.cfg.grain] || d.cfg.grain;
  const f = v => (+v || 0).toFixed(2);
  const svgMini = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -14 ${f(d.cfg.sheetW + 24)} ${f(d.cfg.sheetH + 28)}" style="width:100%;max-height:92mm;background:#fff;border:1px solid #cbd5e1;border-radius:6px">
    <rect x="0" y="0" width="${f(d.cfg.sheetW)}" height="${f(d.cfg.sheetH)}" fill="#ffffff" stroke="#0f172a" stroke-width="${f(Math.max(1.2, d.cfg.sheetW * 0.0022))}"/>
    ${d.cfg.gripper > 0 ? `<rect x="0" y="${f(d.cfg.sheetH - d.cfg.gripper)}" width="${f(d.cfg.sheetW)}" height="${f(d.cfg.gripper)}" fill="#fee2e2"/><line x1="0" y1="${f(d.cfg.sheetH - d.cfg.gripper)}" x2="${f(d.cfg.sheetW)}" y2="${f(d.cfg.sheetH - d.cfg.gripper)}" stroke="#dc2626" stroke-width="1" stroke-dasharray="6 4"/>` : ''}
    <rect x="${f(d.cfg.margL)}" y="${f(d.cfg.margT)}" width="${f(Math.max(0, d.cfg.sheetW - d.cfg.margL - d.cfg.margR))}" height="${f(Math.max(0, d.cfg.sheetH - d.cfg.margT - d.cfg.gripper))}" fill="none" stroke="#64748b" stroke-width="0.8" stroke-dasharray="5 5"/>
    <path d="${d.cutsD}" fill="none" stroke="#dc2626" stroke-width="${f(Math.max(0.8, d.cfg.sheetW * 0.0014))}"/>
    ${d.creasesD ? `<path d="${d.creasesD}" fill="none" stroke="#2563eb" stroke-width="${f(Math.max(0.6, d.cfg.sheetW * 0.001))}" stroke-dasharray="5 3"/>` : ''}
    ${d.perfsD ? `<path d="${d.perfsD}" fill="none" stroke="#d97706" stroke-width="${f(Math.max(0.6, d.cfg.sheetW * 0.001))}" stroke-dasharray="3 2"/>` : ''}
    ${d.halfcutsD ? `<path d="${d.halfcutsD}" fill="none" stroke="#c026d3" stroke-width="${f(Math.max(0.6, d.cfg.sheetW * 0.001))}" stroke-dasharray="4 2"/>` : ''}
    ${d.gluesD ? `<path d="${d.gluesD}" fill="none" stroke="#0891b2" stroke-width="${f(Math.max(0.6, d.cfg.sheetW * 0.001))}" stroke-dasharray="2 2"/>` : ''}
    <text x="${f(d.cfg.sheetW / 2)}" y="-3" text-anchor="middle" font-family="sans-serif" font-size="${f(Math.max(12, d.cfg.sheetW * 0.022))}" fill="#0f172a">${n(d.cfg.sheetW, 0)} × ${n(d.cfg.sheetH, 0)} mm</text>
    ${d.cfg.gripper > 0 ? `<text x="${f(d.cfg.sheetW / 2)}" y="${f(d.cfg.sheetH + 11)}" text-anchor="middle" font-family="sans-serif" font-size="${f(Math.max(10, d.cfg.sheetW * 0.017))}" fill="#b91c1c">PINÇA: ${mm(d.cfg.gripper)}</text>` : ''}
  </svg>`;
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OS / Ficha Técnica — ${esc(d.job)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:18px;font:12.5px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;color:#0f172a;background:#f1f5f9}
  .sheet{max-width:210mm;margin:0 auto;background:#fff;padding:14mm;border-radius:8px;box-shadow:0 8px 30px rgba(15,23,42,.1)}
  .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:12px}
  .top h1{font-size:18px;margin:0;letter-spacing:.02em}.top p{margin:3px 0 0;color:#475569;font-size:12px}
  .badge{background:#0f172a;color:#fff;padding:4px 10px;border-radius:4px;font-weight:700;font-size:11px}
  h2{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:#e11d48;margin:12px 0 6px;border-bottom:1px solid #e2e8f0;padding-bottom:3px}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  .box{border:1px solid #e2e8f0;border-radius:6px;padding:7px 9px;background:#f8fafc}
  .box small{display:block;font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:.04em}
  .box strong{font-size:13.5px}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #e2e8f0;padding:5px 8px;text-align:left}
  th{background:#f1f5f9;font-weight:700}
  .checks{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;font-size:11.5px}
  .checks label{display:flex;align-items:center;gap:6px}
  .printbar{max-width:210mm;margin:0 auto 10px;display:flex;justify-content:flex-end;gap:8px}
  .printbar button{background:#0f172a;color:#fff;border:none;border-radius:6px;padding:8px 14px;font-weight:600;cursor:pointer}
  @media print{body{background:#fff;padding:0}.sheet{box-shadow:none;border-radius:0;padding:8mm;max-width:none}.printbar{display:none}@page{size:A4 portrait;margin:8mm}}
</style></head><body>
<div class="printbar"><button onclick="window.print()">Imprimir / Salvar PDF</button></div>
<div class="sheet">
  <div class="top">
    <div><h1>ORDEM DE SERVIÇO — FICHA TÉCNICA DE IMPOSIÇÃO</h1><p><strong>Job / Projeto:</strong> ${esc(d.job)} · <strong>Faca:</strong> ${esc(d.arquivoFaca)}</p></div>
    <div style="text-align:right"><span class="badge">PRIMACOR CAD 3D</span><p>${esc(d.data)}</p></div>
  </div>
  <h2>Máquina, Chapa e Substrato</h2>
  <div class="grid">
    <div class="box"><small>Máquina</small><strong>${esc(d.maquina)}</strong></div>
    <div class="box"><small>Chapa</small><strong>${esc(d.chapa)}</strong></div>
    <div class="box"><small>Papel / Substrato</small><strong>${esc(d.papel)}</strong></div>
    <div class="box"><small>Formato de Corte</small><strong>${n(d.cfg.sheetW, 0)} × ${n(d.cfg.sheetH, 0)} mm${d.folhaMaeInfo ? ` <span style="font-weight:400;color:#475569">(${esc(d.folhaMaeInfo)})</span>` : ''}</strong></div>
    <div class="box"><small>Pinça / Contra-pinça / Laterais</small><strong>${mm(d.cfg.gripper)} / ${mm(d.cfg.margT)} / ${mm(d.cfg.margL)}</strong></div>
    <div class="box"><small>Sentido da Fibra</small><strong>${esc(fibTxt)}</strong></div>
  </div>
  <h2>Aproveitamento e Consumo</h2>
  <div class="grid4">
    <div class="box"><small>Poses / Folha</small><strong>${d.count} un</strong></div>
    <div class="box"><small>Aproveitamento</small><strong>${n(d.aprovPct, 1)}%</strong></div>
    <div class="box"><small>Sobra / Apara</small><strong>${n(d.sobraPct, 1)}% (${n(d.sobraMm2, 0)} mm²)</strong></div>
    <div class="box"><small>Calha / Faca Única</small><strong>${mm(d.cfg.gap)} / ${d.cfg.dedup ? 'Sim' : 'Não'}</strong></div>
    <div class="box"><small>Tiragem Solicitada</small><strong>${d.tiragem.toLocaleString('pt-BR')} un</strong></div>
    <div class="box"><small>Folhas Líquidas</small><strong>${d.folhasLiq.toLocaleString('pt-BR')} fls</strong></div>
    <div class="box"><small>Acerto / Perda</small><strong>${d.acerto.toLocaleString('pt-BR')} fls</strong></div>
    <div class="box"><small>Total Folhas / Área</small><strong>${d.folhasTot.toLocaleString('pt-BR')} fls (${n(d.totalM2, 1)} m²)</strong></div>
  </div>
  <h2>Metragem de Faca (por folha)</h2>
  <table>
    <thead><tr><th>Corte</th><th>Vinco</th><th>Picote</th><th>Meio-corte</th><th>Cola</th><th>Estratégia</th></tr></thead>
    <tbody><tr><td>${mLin(d.cutLen)}</td><td>${mLin(d.creaseLen)}</td><td>${mLin(d.perfLen)}</td><td>${mLin(d.halfcutLen)}</td><td>${mLin(d.glueLen)}</td><td>${esc(d.estrategia)}</td></tr></tbody>
  </table>
  <h2>Miniatura da Imposição (Pinça na base)</h2>
  ${svgMini}
  <h2>Conferência de Produção</h2>
  <div class="checks">
    <label><input type="checkbox"> Pré-impressão: TrimBox, BleedBox e sangria conferidos</label>
    <label><input type="checkbox"> Separações: sem RGB indevido / Pantones conferidos</label>
    <label><input type="checkbox"> Overprint da faca e marcas Registration /All ok</label>
    <label><input type="checkbox"> Chapa gravada e furo de registro conferidos</label>
    <label><input type="checkbox"> Faca / DXF conferida (corte, vinco, picote, cola)</label>
    <label><input type="checkbox"> Fibra do papel e pinça validadas na máquina</label>
  </div>
</div></body></html>`;
}

$('#impExpPdf')?.addEventListener('click', async () => {
  const l = impRes.layouts[impIdx]; if (!l) return avisar('Nenhuma imposição válida para exportar PDF.');
  const cfg = lerCfgImposicao(), ativas = posesAtivasLayout(l);
  const ctxPdf = contextoExportacaoPdf(ativas, cfg);
  const pf = ExportPDF.preflight(ctxPdf);
  atualizarPreflightImposicao(ativas, cfg);
  if (pf.erros > 0) return avisar(`Preflight bloqueou exportação: ${pf.itens.find(i => i.tipo === 'erro')?.titulo || 'corrija os erros'}.`);
  try {
    avisar('Gerando PDF vetorial com marcas /Separation /All...');
    const res = await ExportPDF.gerar(ctxPdf);
    const blob = new Blob([res.bytes], { type: 'application/pdf' });
    baixar(ctxPdf.pdfFilename, blob, 'application/pdf');
    avisar(`PDF vetorial gerado (${res.modoArte === 'form-xobject' ? 'Form XObject' : res.modoArte === 'raster' ? 'imagem raster' : 'somente facas/marcas'}).`);
  } catch (err) {
    avisar('Erro ao gerar PDF: ' + (err?.message || err));
  }
});

$('#impExpJdf')?.addEventListener('click', () => {
  const l = impRes.layouts[impIdx]; if (!l) return avisar('Nenhuma imposição válida para exportar JDF.');
  const cfg = lerCfgImposicao(), ativas = posesAtivasLayout(l);
  const ctxPdf = contextoExportacaoPdf(ativas, cfg);
  const jdf = ExportPDF.gerarJDF({
    ...ctxPdf,
    maquina: ctxPdf.maquina?.nome || 'Manual'
  });
  baixar(`${slug()}-imposicao-${ativas.length}un.jdf`, jdf, 'application/xml');
});

$('#impExpOs')?.addEventListener('click', () => {
  const l = impRes.layouts[impIdx]; if (!l) return avisar('Nenhuma imposição válida para gerar a OS.');
  const cfg = lerCfgImposicao(), ativas = posesAtivasLayout(l);
  const segPath = list => list.map(([a, b]) => `M${a[0].toFixed(2)} ${a[1].toFixed(2)}L${b[0].toFixed(2)} ${b[1].toFixed(2)}`).join('');
  const cuts = cortesFolha(ativas, cfg.dedup), creases = vincosFolha(ativas), perfs = picotesFolha(ativas);
  const halfcuts = meioCortesFolha(ativas), glues = colasFolha(ativas);
  const len = list => list.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  const areaFolha = cfg.sheetW * cfg.sheetH;
  const somaArea = ativas.reduce((s, p) => s + (p.area ?? impPeca.area), 0);
  const aprovPct = areaFolha > 0 ? (somaArea / areaFolha) * 100 : 0;
  const sobraMm2 = Math.max(0, areaFolha - somaArea);
  const tiragem = Math.max(1, parseInt($('#impRunQty')?.value, 10) || 1000);
  const acerto = Math.max(0, parseInt($('#impSetupSheets')?.value, 10) || 0);
  const folhasLiq = ativas.length ? Math.ceil(tiragem / ativas.length) : 0;
  const folhasTot = folhasLiq + acerto;
  const maq = ($('#impMaquina')?.value && typeof Recursos !== 'undefined') ? Recursos.obter('maquinas', $('#impMaquina').value) : null;
  const chp = ($('#impChapa')?.value && typeof Recursos !== 'undefined') ? Recursos.obter('chapas', $('#impChapa').value) : null;
  const pap = ($('#impPapel')?.value && typeof Recursos !== 'undefined') ? Recursos.obter('papeis', $('#impPapel').value) : null;
  const { folha: fMae, corte: cMae, qtd: qCortes } = obterCorteAtual();
  const folhaMaeInfo = (fMae && cMae && qCortes > 1)
    ? `${qCortes} cortes/fl de ${fMae.nome.split(' (')[0]} · ${Math.ceil(folhasTot / qCortes).toLocaleString('pt-BR')} fls-mãe`
    : (fMae && fMae.id !== 'custom' ? `Folha-mãe ${fMae.nome.split(' (')[0]}` : '');
  const html = gerarOsHTML({
    job: $('#nome').value || 'Projeto',
    arquivoFaca: estado.importada?.nome || 'Modelo ECMA',
    data: new Date().toLocaleDateString('pt-BR'),
    maquina: maq ? maq.nome : 'Manual / Não informada',
    chapa: chp ? `${chp.nome} (${chp.w}×${chp.h} mm)` : 'Não informada',
    papel: pap ? `${pap.nome} (${pap.gramatura} g/m² · ${String(pap.espessuraMm).replace('.', ',')} mm)` : 'Não informado',
    folhaMaeInfo,
    cfg,
    count: ativas.length,
    aprovPct,
    sobraPct: Math.max(0, 100 - aprovPct),
    sobraMm2,
    tiragem,
    folhasLiq,
    acerto,
    folhasTot,
    totalM2: folhasTot * areaFolha / 1e6,
    cutLen: len(cuts),
    creaseLen: len(creases),
    perfLen: len(perfs),
    halfcutLen: len(halfcuts),
    glueLen: len(glues),
    estrategia: l.titulo || l.nome || 'Otimizada',
    cutsD: segPath(cuts),
    creasesD: segPath(creases),
    perfsD: segPath(perfs),
    halfcutsD: segPath(halfcuts),
    gluesD: segPath(glues)
  });
  baixar(`${slug()}-os-imposicao-${ativas.length}un.html`, html, 'text/html');
});

$('#impExpSvg').onclick = () => {
  const l = impRes.layouts[impIdx]; if (!l) return avisar('Nenhuma imposição válida para exportar.');
  baixar(`${slug()}-imposicao-${posesAtivasLayout(l).length}un.svg`, imposicaoSVG(), 'image/svg+xml');
};
$('#impExpDxf').onclick = () => {
  const l = impRes.layouts[impIdx]; if (!l) return avisar('Nenhuma imposição válida para exportar.');
  baixar(`${slug()}-imposicao-${posesAtivasLayout(l).length}un.dxf`, imposicaoDXF(), 'application/dxf');
};

let impLastW = 0;
new ResizeObserver(() => {
  if ($('#app').dataset.view === 'imp' && impSvg.clientWidth) {
    if (!impSvg.dataset.ok || Math.abs(impSvg.clientWidth - impLastW) > 40) {
      impSvg.dataset.ok = 1; impLastW = impSvg.clientWidth; enquadrarImposicao();
    } else desenharImposicao();
  }
}).observe(impSvg);
