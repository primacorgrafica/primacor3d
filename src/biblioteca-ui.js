/* ---------- Biblioteca Paramétrica Unificada (Embalagens & Displays POP/POS) ---------- */
const dlgBib = $('#dlgBib');
const BIB_URL_KEY = 'primacor_bib_url_v1';
const FAV_KEY_V2 = 'vinco_fav_bib_v2';
const FAV_KEY_OLD = 'vinco_fav_ecma';

let bibModoFonte = 'ext'; // 'ext' (2.722 modelos) | 'ecma' (fallback legado caso baseUrl esteja vazio)
let bibCat = null;
let bibEcmaCodes = null;
let bibFiltrado = [];
let bibLimit = 60;
let bibLib = '';
let bibRota = [];
let bibCardVista = '2d';
let bibListaAtual = [];
let bibItemAtual = null;
let bibIdxAtual = -1;
let bibDetModo = '2d';
let bibDetPanelAberto = true;
let bibDestinoPendente = null;

const normBib = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const limparBarraFinal = u => String(u || '').trim().replace(/\/+$/, '');

function lerFavsBib() {
  try {
    const cur = JSON.parse(localStorage.getItem(FAV_KEY_V2) || 'null');
    if (Array.isArray(cur)) return new Set(cur);
    const old = JSON.parse(localStorage.getItem(FAV_KEY_OLD) || '[]');
    return new Set(Array.isArray(old) ? old : []);
  } catch { return new Set(); }
}
let bibFavs = lerFavsBib();
function salvarFavsBib() { try { localStorage.setItem(FAV_KEY_V2, JSON.stringify([...bibFavs])); } catch {} }

function obterBibBaseUrl() {
  try {
    const q = new URLSearchParams(location.search).get('bibUrl');
    if (q) return limparBarraFinal(q);
    const ls = localStorage.getItem(BIB_URL_KEY);
    if (ls != null && ls.trim()) return limparBarraFinal(ls);
  } catch {}
  const cfg = (typeof Recursos !== 'undefined') ? Recursos.dados()?.biblioteca : null;
  return limparBarraFinal(cfg?.baseUrl || '');
}

function salvarBibBaseUrl(url) {
  const limpa = limparBarraFinal(url);
  try {
    if (limpa) localStorage.setItem(BIB_URL_KEY, limpa);
    else localStorage.removeItem(BIB_URL_KEY);
  } catch {}
  return limpa;
}

function bibResUrl(rel) {
  const base = obterBibBaseUrl();
  if (!base) return rel;
  return base + '/' + String(rel || '').replace(/^\/+/, '');
}

async function garantirEcmaCodes() {
  if (bibEcmaCodes) return bibEcmaCodes;
  try {
    let r = await fetch('ecma/catalogo.json');
    if (!r.ok) r = await fetch('dist/ecma/catalogo.json');
    if (!r.ok) return null;
    const arr = await r.json();
    bibEcmaCodes = new Set(arr.map(x => String(x.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '')));
    return bibEcmaCodes;
  } catch { return null; }
}

function atualizarBotoesTabLib() {
  const tabs = $('#bibLibs');
  if (!tabs) return;
  tabs.hidden = bibModoFonte !== 'ext';
  tabs.querySelectorAll('button[data-lib]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.lib === bibLib));
  });
  if ($('#bibSerie')) $('#bibSerie').hidden = bibModoFonte === 'ext';
  if ($('#bibTree')) $('#bibTree').hidden = bibModoFonte !== 'ext';
  const bodyEl = $('.bib-body');
  if (bodyEl) bodyEl.style.gridTemplateColumns = bibModoFonte === 'ext' ? '' : '1fr';
}

function armarArvoreBib() {
  const treeEl = $('#bibTree');
  if (!treeEl) return;
  if (bibModoFonte !== 'ext' || !Array.isArray(bibCat)) { treeEl.innerHTML = ''; return; }

  const raiz = { n: 'Todas', k: 0, rota: [], filhos: new Map() };
  for (const e of bibCat) {
    if (bibLib && e.lib !== bibLib) continue;
    raiz.k++;
    let no = raiz;
    const caminho = e.f || [];
    for (let i = 0; i < caminho.length; i++) {
      const seg = caminho[i];
      if (!no.filhos.has(seg)) no.filhos.set(seg, { n: seg, k: 0, rota: caminho.slice(0, i + 1), filhos: new Map() });
      no = no.filhos.get(seg);
      no.k++;
    }
  }

  const chaveRota = r => r.join('||');
  const atualKey = chaveRota(bibRota);

  const renderNivel = (no, nivel) => {
    const lista = [...no.filhos.values()].sort((a, b) => a.n.localeCompare(b.n, 'pt-BR', { numeric: true }));
    if (!lista.length) return '';
    return lista.map(h => {
      const k = chaveRota(h.rota);
      const ativo = atualKey === k;
      const expandido = atualKey === k || atualKey.startsWith(k + '||') || nivel === 0;
      const temFilhos = h.filhos.size > 0;
      return `<div>
        <button type="button" class="bib-tree-btn${ativo ? ' ativo' : ''}" data-tree-path="${esc(k)}">
          <span>${esc(h.n)}</span><span class="k">${h.k}</span>
        </button>
        ${temFilhos && expandido ? `<div class="bib-tree-sub">${renderNivel(h, nivel + 1)}</div>` : ''}
      </div>`;
    }).join('');
  };

  treeEl.innerHTML = `
    <button type="button" class="bib-tree-btn${atualKey === '' ? ' ativo' : ''}" data-tree-path="">
      <span>Todas as categorias</span><span class="k">${raiz.k}</span>
    </button>
    ${renderNivel(raiz, 0)}`;
}

async function carregarCatalogoBib(forcarRecarga = false) {
  const baseUrl = obterBibBaseUrl();
  if ($('#bibUrlInp') && document.activeElement !== $('#bibUrlInp')) $('#bibUrlInp').value = baseUrl;

  if (!baseUrl && bibModoFonte === 'ext') {
    if ($('#bibUseEcmaFallback')) $('#bibUseEcmaFallback').hidden = false;
    const okEcma = await carregarCatalogoEcmaFallback();
    if (okEcma) {
      $('#bibUrlPanel').hidden = false;
      $('#bibInfo').textContent = 'Catálogo ECMA local ativo. Configure a URL externa acima para carregar os 2.722 modelos paramétricos.';
      return;
    }
    bibCat = [];
    $('#bibUrlPanel').hidden = false;
    $('#bibInfo').textContent = 'Configure a URL pública da Biblioteca Paramétrica (Backblaze B2 / Cloudflare R2 / Servidor) para carregar os 2.722 modelos.';
    renderBiblioteca();
    return;
  }

  if (!forcarRecarga && bibCat && bibCat._fonteUrl === (baseUrl || 'ecma')) return;

  $('#bibInfo').textContent = 'Carregando catálogo paramétrico…';
  try {
    const cfg = (typeof Recursos !== 'undefined') ? Recursos.dados()?.biblioteca : null;
    const catRel = cfg?.catalogoPath || 'data/catalogo-primacor.json';
    const r = await fetch(bibResUrl(catRel), { mode: 'cors' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const dados = await r.json();
    if (!Array.isArray(dados)) throw new Error('Formato de catálogo inválido');
    bibModoFonte = 'ext';
    bibCat = dados;
    bibCat._fonteUrl = baseUrl;
    if ($('#bibDedupWrap')) $('#bibDedupWrap').hidden = false;
    if ($('#bibUseEcmaFallback')) $('#bibUseEcmaFallback').hidden = true;
    atualizarBotoesTabLib();
    armarArvoreBib();
    filtrarBiblioteca();
  } catch (err) {
    $('#bibInfo').textContent = `Não foi possível carregar o catálogo em "${baseUrl}": ${err?.message || err}`;
    if ($('#bibUrlPanel')) $('#bibUrlPanel').hidden = false;
    if ($('#bibUseEcmaFallback')) $('#bibUseEcmaFallback').hidden = false;
  }
}

async function carregarCatalogoEcmaFallback() {
  try {
    let r = await fetch('ecma/catalogo.json');
    if (!r.ok) r = await fetch('dist/ecma/catalogo.json');
    if (!r.ok) return false;
    const raw = await r.json();
    bibModoFonte = 'ecma';
    bibCat = raw;
    bibCat._fonteUrl = 'ecma';
    const series = [...new Set(bibCat.map(x => x.series))].sort();
    if ($('#bibSerie')) {
      $('#bibSerie').innerHTML = '<option value="">Todas as séries (' + bibCat.length + ')</option>' +
        series.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    }
    if ($('#bibDedupWrap')) $('#bibDedupWrap').hidden = true;
    atualizarBotoesTabLib();
    armarArvoreBib();
    filtrarBiblioteca();
    return true;
  } catch { return false; }
}

function abrirBiblioteca() {
  dlgBib.dataset.bibMode = 'lista';
  if (!dlgBib.open) dlgBib.showModal();
  carregarCatalogoBib(false);
}

function filtrarBiblioteca() {
  if (!Array.isArray(bibCat)) return;
  const q = normBib($('#bibBusca')?.value || '');
  const toks = q.split(/\s+/).filter(Boolean);
  const soFav = $('#bibSoFav')?.checked;
  const soMulti = $('#bibSoMulti')?.checked;
  const dedup = $('#bibDedupEcma')?.checked;

  if (bibModoFonte === 'ecma') {
    const ser = $('#bibSerie')?.value || '';
    bibFiltrado = bibCat.filter(x =>
      x.ok !== false &&
      (!soFav || bibFavs.has(x.id)) &&
      (!ser || x.series === ser) &&
      (!toks.length || toks.every(t => normBib(`${x.code} ${x.name} ${x.series}`).includes(t)))
    );
  } else {
    bibFiltrado = bibCat.filter(x => {
      if (x.s === -1) return false;
      if (bibLib && x.lib !== bibLib) return false;
      if (soFav && !bibFavs.has(x.id)) return false;
      if (soMulti && !(Array.isArray(x.pzs) && x.pzs.length > 1) && !(x.pz > 1)) return false;
      if (dedup && bibEcmaCodes) {
        const cNorm = String(x.c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (bibEcmaCodes.has(cNorm) || bibEcmaCodes.has('ECMA' + cNorm)) return false;
      }
      for (let i = 0; i < bibRota.length; i++) if ((x.f || [])[i] !== bibRota[i]) return false;
      if (toks.length) {
        const hay = normBib(`${x.c} ${x.n} ${(x.f || []).join(' ')}`);
        if (!toks.every(t => hay.includes(t))) return false;
      }
      return true;
    });
  }
  bibLimit = 60;
  renderBiblioteca();
}

function renderBiblioteca() {
  const mostra = bibFiltrado.slice(0, bibLimit);
  if (bibModoFonte === 'ecma') {
    $('#bibInfo').textContent = `${bibFiltrado.length} modelo(s) ECMA local`;
    $('#bibGrid').innerHTML = mostra.map(x => `
      <button class="bib-card" data-bib-ecma="${esc(x.id)}">
        <div class="bib-thumb-box">
          ${x.thumb ? `<img class="bib-thumb" src="${esc(x.thumb)}" alt="${esc(x.name)}" loading="lazy" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src='dist/'+this.getAttribute('src');}">` : `<div class="bib-thumb empty"><span>${esc(x.code)}</span></div>`}
        </div>
        <span class="bib-code">${esc(x.code)}</span>
        <strong>${esc(x.name)}</strong>
        <small>${esc(x.series)}</small>
        <span class="bib-dim">Planificado ${fmt(x.w)} × ${fmt(x.h)} mm</span>
        <span class="bib-fav${bibFavs.has(x.id) ? ' ativo' : ''}" data-fav-id="${esc(x.id)}" role="button" tabindex="0" title="Favoritar">${bibFavs.has(x.id) ? '★' : '☆'}</span>
      </button>`).join('');
  } else {
    const trilha = bibRota.length ? bibRota.join(' › ') : (bibLib === 'disp' ? 'Displays POP/POS' : bibLib === 'emb' ? 'Embalagens' : 'Toda a Biblioteca Paramétrica');
    $('#bibInfo').textContent = `${trilha} — ${bibFiltrado.length} modelo(s)`;
    const cfg = (typeof Recursos !== 'undefined') ? Recursos.dados()?.biblioteca : null;
    const th2dDir = cfg?.thumbsDir || 'thumbs';
    const th3dDir = cfg?.thumbs3dDir || 'thumbs3d';
    $('#bibGrid').innerHTML = mostra.map((x, idx) => {
      const th2 = x.t ? bibResUrl(`${th2dDir}/${x.id}.svg`) : '';
      const th3 = x.s !== 2 ? bibResUrl(`${th3dDir}/${x.id}.jpg`) : '';
      const nPzs = Array.isArray(x.pzs) && x.pzs.length > 1 ? x.pzs.length : (x.pz > 1 ? x.pz : 0);
      const catSub = (x.f || []).slice(1, 3).join(' · ');
      return `
      <button class="bib-card${bibCardVista === '3d' ? ' es3d' : ''}" data-bib-idx="${idx}">
        <div class="bib-thumb-box">
          ${th2 ? `<img class="bib-thumb" src="${esc(th2)}" alt="${esc(x.n)}" loading="lazy">` : `<div class="bib-thumb empty"><span>${esc(x.c)}</span></div>`}
          ${th3 ? `<img class="bib-thumb bib-thumb-3d" src="${esc(th3)}" alt="" loading="lazy" onload="this.classList.add('ok')" onerror="this.remove()">` : ''}
        </div>
        <div class="bib-badges">
          <span class="bib-code">${esc(x.c)}</span>
          ${nPzs > 1 ? `<span class="bib-badge">${nPzs} peças</span>` : ''}
          ${x.s === 2 ? `<span class="bib-badge d2">Somente 2D</span>` : ''}
        </div>
        <strong>${esc(x.n)}</strong>
        <small>${esc(catSub)}</small>
        <span class="bib-dim">Planificado ${fmt(x.w)} × ${fmt(x.h)} mm</span>
        <span class="bib-fav${bibFavs.has(x.id) ? ' ativo' : ''}" data-fav-id="${esc(x.id)}" role="button" tabindex="0" title="${bibFavs.has(x.id) ? 'Remover dos favoritos' : 'Salvar nos favoritos'}">${bibFavs.has(x.id) ? '★' : '☆'}</span>
      </button>`;
    }).join('');
  }
  $('#bibMais').hidden = bibFiltrado.length <= bibLimit;
}

/* ---------- Detalhe Paramétrico (Lote C) ---------- */
function popularPapeisDetalheBib() {
  const sel = $('#bibDetPapel');
  if (!sel || typeof Recursos === 'undefined') return;
  const papeis = Recursos.listar('papeis');
  sel.innerHTML = '<option value="">Espessura do modelo</option>' +
    papeis.map(p => `<option value="${esc(p.id)}" data-mm="${p.espessuraMm}">${esc(p.nome)} (${String(p.espessuraMm).replace('.', ',')} mm)</option>`).join('');
}

function postCmdBib(cmdObj) {
  const fr = $('#bibFrame');
  try {
    fr?.contentWindow?.postMessage({ tipo: 'primacor-vis-cmd', ...cmdObj }, '*');
  } catch {}
}

function atualizarModoDetBib(m) {
  bibDetModo = m;
  $('#bibDetModo2d')?.setAttribute('aria-pressed', String(m === '2d'));
  $('#bibDetModo3d')?.setAttribute('aria-pressed', String(m === '3d'));
  if ($('#bibDetPlaybar')) $('#bibDetPlaybar').hidden = m !== '3d';
  postCmdBib({ cmd: 'set-modo', modo: m });
}

function abrirDetalheBib(idx) {
  const item = bibFiltrado[idx];
  if (!item) return;
  bibListaAtual = bibFiltrado;
  bibIdxAtual = idx;
  bibItemAtual = item;
  bibDetModo = '2d';
  bibDetPanelAberto = true;
  popularPapeisDetalheBib();

  dlgBib.dataset.bibMode = 'detalhe';
  $('#bibDetTit').textContent = `${item.c} — ${item.n}`;
  $('#bibDetMeta').textContent = `${(item.f || []).join(' › ')} · ${fmt(item.w)} × ${fmt(item.h)} mm`;
  $('#bibDetStatus').textContent = 'Carregando geometria paramétrica…';
  $('#bibPrev').disabled = idx <= 0;
  $('#bibNext').disabled = idx >= bibFiltrado.length - 1;
  $('#bibDetModo3d').disabled = item.s === 2;
  $('#bibDetPecaWrap').hidden = true;
  $('#bibDetFase').innerHTML = '<option value="0">Uso</option>';
  $('#bibDetPanelBtn').setAttribute('aria-pressed', 'true');
  atualizarModoDetBib('2d');

  const cfg = (typeof Recursos !== 'undefined') ? Recursos.dados()?.biblioteca : null;
  const cajasDir = cfg?.cajasDir || 'cajas';
  const th2dDir = cfg?.thumbsDir || 'thumbs';
  const fr = $('#bibFrame');
  const loadEl = $('#bibDetLoad');
  const fbEl = $('#bibDetFallback');

  fbEl.hidden = true;
  loadEl.hidden = false;
  fr.src = bibResUrl(`${cajasDir}/${item.id}.html?primacor=1`);
  clearTimeout(fr._loadTm);
  fr._loadTm = setTimeout(() => {
    if (!loadEl.hidden) {
      loadEl.hidden = true;
      $('#bibDetStatus').textContent = 'Visualização carregada. Ajuste as medidas no painel lateral ou envie direto para Imposição.';
    }
  }, 8000);
}

/* Eventos de ponte vindo do iframe paramétrico */
window.addEventListener('message', ev => {
  const d = ev.data;
  if (!d || typeof d !== 'object') return;
  if (d.tipo === 'primacor-vis-pronto') {
    if ($('#bibDetLoad')) $('#bibDetLoad').hidden = true;
    const fEl = $('#bibDetFase');
    if (fEl && Array.isArray(d.fases) && d.fases.length) {
      fEl.innerHTML = d.fases.map((f, i) => `<option value="${i}">${esc(f)}</option>`).join('');
    }
    const pWrap = $('#bibDetPecaWrap'), pSel = $('#bibDetPeca');
    const unicas = Array.isArray(d.pecas) ? d.pecas.filter(p => !p.duplicada) : [];
    const listP = unicas.length ? unicas : (d.pecas || []);
    if (pWrap && pSel && listP.length > 1) {
      pWrap.hidden = false;
      pSel.innerHTML = listP.map(p => `<option value="${p.index}">${esc(p.nome)}${p.qtd > 1 ? ` (${p.qtd}×)` : ''}</option>`).join('');
    } else if (pWrap) pWrap.hidden = true;
    if ($('#bibDetPanelBtn')) {
      bibDetPanelAberto = !!d.temParams;
      $('#bibDetPanelBtn').hidden = !d.temParams;
      $('#bibDetPanelBtn').setAttribute('aria-pressed', String(bibDetPanelAberto));
    }
    if ($('#bibDetStatus')) {
      $('#bibDetStatus').textContent = `Pronto · Espessura: ${fmt(d.espessuraMm || 0.5)} mm${d.temParams ? ' · Edite medidas à esquerda ou envie para produção' : ''}`;
    }
  } else if (d.tipo === 'primacor-vis-estado') {
    const tEl = $('#bibDetT');
    if (tEl && document.activeElement !== tEl) tEl.value = String(d.t || 0);
    if ($('#bibDetPasso')) $('#bibDetPasso').textContent = d.passoTxt || '';
    if ($('#bibDetPlay')) $('#bibDetPlay').textContent = d.jogando ? '❚❚ Pausar' : '▶ Animar';
    if ($('#bibDetFase') && document.activeElement !== $('#bibDetFase') && d.faseIdx >= 0) {
      $('#bibDetFase').selectedIndex = d.faseIdx;
    }
    if (d.medidasTxt && $('#bibDetStatus')) $('#bibDetStatus').textContent = d.medidasTxt;
  } else if (d.tipo === 'primacor-vis-troquel') {
    atualizarModoDetBib('2d');
  } else if (d.tipo === 'primacor-vis-erro') {
    if ($('#bibDetStatus')) $('#bibDetStatus').textContent = 'Aviso: ' + (d.msg || 'erro no modelo paramétrico');
  } else if (d.tipo === 'primacor-vis-dieline') {
    const destino = bibDestinoPendente || d.destino || 'imposicao';
    bibDestinoPendente = null;
    aplicarPecasParametricas(d, destino);
  }
});

/* ---------- Lote D: Conversão Direta mm → Editor / Illustrator CEP / Imposição ---------- */
function prepararEstadoPecaDeDieline(pz, nomeProjeto, thPadrao) {
  const segs = (pz.segs || []).map(s => ({ a: [+s.a[0], +s.a[1]], b: [+s.b[0], +s.b[1]], t: s.t || 'cut' }));
  let rec = reconhecer(segs, 1.5);
  let plana = false;
  if (rec.erro) {
    plana = true;
    const segsT = t => segs.filter(s => s.t === t).map(s => [[...s.a], [...s.b]]);
    const w = Math.max(1, +pz.w || 100), h = Math.max(1, +pz.h || 100);
    rec = {
      paineis: [{ id: 'base', pts: [[0, 0], [w, 0], [w, h], [0, h]], parent: null, angle: 0, layer: 0 }],
      furos: [],
      geo: { cortes: segsT('cut'), vincos: segsT('crease'), picotes: segsT('perf'), meioCortes: segsT('halfcut'), colas: segsT('glue'), bbox: { x: 0, y: 0, w, h }, area: w * h }
    };
  }
  const baseP = estimarDimensoes(rec.paineis, rec.geo);
  const th = (+pz.espessuraMm > 0) ? +pz.espessuraMm : (thPadrao || 0.5);
  const faceNovaLocal = base => ({ base, src: null, nome: '', escala: 100, x: 0, y: 0, rot: 0 });
  return {
    rec,
    nomePeca: pz.nome || nomeProjeto,
    estadoPeca: {
      modelo: 'importada',
      p: { ...baseP, th },
      faces: { ext: faceNovaLocal('#f4f1ea'), int: faceNovaLocal('#b99467') },
      desenhos: [],
      exemplo: false,
      importada: {
        nome: `${nomeProjeto}${pz.nome ? ' — ' + pz.nome : ''}`,
        segs,
        baseSegs: segs,
        baseP,
        folga: 1.5,
        plana,
        base: null,
        eixo: 'z',
        ajustes: {}
      }
    }
  };
}

function aplicarPecasParametricas(dados, destino = 'imposicao') {
  const lista = (dados?.pecas || []).filter(p => Array.isArray(p.segs) && p.segs.length);
  if (!lista.length) {
    avisar('Nenhuma geometria válida foi extraída deste modelo.');
    return false;
  }

  const selPapId = $('#bibDetPapel')?.value || '';
  const pap = (selPapId && typeof Recursos !== 'undefined') ? Recursos.obter('papeis', selPapId) : null;
  const thSel = pap?.espessuraMm || null;
  const baseTitulo = bibItemAtual ? `${bibItemAtual.c} - ${bibItemAtual.n}` : (dados.titulo || 'Modelo Paramétrico');

  const preparadas = lista.map(pz => prepararEstadoPecaDeDieline(pz, baseTitulo, thSel));

  if (preparadas.length > 1) {
    pecas = preparadas.map((item, idx) => ({
      uid: 'P' + (idx + 1),
      nome: item.nomePeca || `Peça ${idx + 1}`,
      estado: item.estadoPeca,
      pos: [0, 0, idx * 4],
      rot: [0, 0, 0],
      visible: true
    }));
    pecaAtiva = 0;
    Object.assign(estado, structuredClone(pecas[0].estado));
    $('#nome').value = `${baseTitulo} (${pecas.length} peças)`;
  } else {
    pecas = [];
    pecaAtiva = 0;
    Object.assign(estado, structuredClone(preparadas[0].estadoPeca));
    $('#nome').value = baseTitulo;
  }

  img.ext = img.int = null;
  selecionado = -1; painelSel = null; inicio = medida = null;
  if (pap && $('#impPapel')) {
    $('#impPapel').value = pap.id;
    if (pap.fibraPadrao && $('#impGrain')) $('#impGrain').value = pap.fibraPadrao;
  }

  if (dlgBib.open) dlgBib.close();
  $('#bibFrame').src = 'about:blank';

  montarModelos(); montarCampos(); montarFaces(); montarMontagem(); reconstruir(true);
  if (!preparadas[0].estadoPeca.importada.plana) setFold(100);
  if (pecas.length > 1) {
    for (let i = 0; i < pecas.length; i++) {
      pecaAtiva = i;
      Object.assign(estado, structuredClone(pecas[i].estado));
      $('#nome').value = pecas[i].nome;
      reconstruir(false);
      salvarPecaAtual();
    }
    pecaAtiva = 0;
    Object.assign(estado, structuredClone(pecas[0].estado));
    $('#nome').value = pecas[0].nome;
    reconstruir(true);
    montarMontagem();
  }

  if (destino === 'imposicao') {
    $('#app').dataset.view = 'imp';
    $$('button[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === 'imp' ? 'true' : 'false'));
    requestAnimationFrame(() => {
      recalcularImposicao(true);
      /* Se a(s) peça(s) forem maiores que a folha atual, escolhe automaticamente a menor folha compatível */
      if (!impRes?.layouts?.length && typeof Recursos !== 'undefined') {
        const folhas = Recursos.listar('folhas')
          .filter(f => f.id !== 'custom')
          .sort((a, b) => (a.w * a.h) - (b.w * b.h));
        for (const f of folhas) {
          $('#impFolha').value = f.id;
          if (typeof popularCortesFolha === 'function') popularCortesFolha(f.id, '0');
          $('#impSheetW').value = f.w;
          $('#impSheetH').value = f.h;
          recalcularImposicao(true);
          if (impRes?.layouts?.length) {
            avisar(`Folha ajustada para ${f.nome} (${preparadas.length} peça${preparadas.length > 1 ? 's' : ''}).`);
            return;
          }
        }
        /* Se em kit "Juntas" não coube nem na maior folha, alterna para "Separada" para exibir o aproveitamento por peça */
        if (pecas.length > 1 && $('#impMtgModo')?.value === 'juntas') {
          $('#impMtgModo').value = 'separada';
          recalcularImposicao(true);
        }
      }
    });
    avisar(`Modelo enviado para Imposição (${preparadas.length} peça${preparadas.length > 1 ? 's' : ''}).`);
  } else {
    if (typeof cepAbrirPeca === 'function') cepAbrirPeca();
    avisar(`Modelo carregado no Editor/3D (${preparadas.length} peça${preparadas.length > 1 ? 's' : ''}).`);
  }
  return true;
}

/* ---------- Fallback de carregamento ECMA legado (enquanto existir) ---------- */
const ECMA_PRESETS = {
  ecma_x85: {
    base: 'p12',
    ajustes: {
      p7: { angle: 15 }, p4: { angle: -15 }, p3: { angle: 179 }, p2: { angle: -15 },
      p1: { angle: 15 }, p11: { angle: 91 }, p17: { angle: 1 }, p18: { angle: 1 }
    }
  }
};

async function carregarModeloEcma(id) {
  const item = bibCat?.find(x => x.id === id);
  if (!item) return;
  $('#bibInfo').textContent = `Carregando ${item.code}…`;
  try {
    let r = await fetch(`ecma/modelos/${id}.json`);
    if (!r.ok) r = await fetch(`dist/ecma/modelos/${id}.json`);
    if (!r.ok) throw 0;
    const d = await r.json();
    const segs = d.s.map(([x0, y0, x1, y1, t]) => ({ a: [x0, y0], b: [x1, y1], t: t === 0 ? 'cut' : 'crease' }));
    const rec = reconhecer(segs, 1.5);
    if (rec.erro) { $('#bibInfo').textContent = rec.erro; return; }
    const preset = ECMA_PRESETS[id];
    const baseP = estimarDimensoes(rec.paineis, rec.geo);
    estado.importada = {
      nome: `${item.code} — ${item.name}`, segs, baseSegs: segs, baseP, folga: 1.5,
      base: preset?.base || null, eixo: 'z',
      ajustes: preset?.ajustes ? JSON.parse(JSON.stringify(preset.ajustes)) : {}
    };
    estado.modelo = 'importada';
    estado.p = { ...baseP, th: item.p?.th || 0.5 };
    estado.desenhos = []; estado.exemplo = false;
    img.ext = img.int = null;
    Object.assign(estado.faces, { ext: faceNova('#f4f1ea'), int: faceNova('#b99467') });
    selecionado = -1; painelSel = null; inicio = medida = null;
    $('#nome').value = `${item.code} - ${item.name}`;
    dlgBib.close();
    montarModelos(); montarCampos(); montarFaces(); reconstruir(true); setFold(100);
    avisar(`Modelo ${item.code} carregado (${rec.paineis.length} painéis).`);
  } catch {
    $('#bibInfo').textContent = `Erro ao carregar a geometria de ${item.code}.`;
  }
}

/* ---------- Listeners do Catálogo e Detalhe ---------- */
$('#btnBib').onclick = abrirBiblioteca;
$('#bibFechar').onclick = () => { $('#bibFrame').src = 'about:blank'; dlgBib.close(); };
$('#bibDetFechar').onclick = () => { $('#bibFrame').src = 'about:blank'; dlgBib.close(); };
$('#bibBack').onclick = () => { $('#bibFrame').src = 'about:blank'; dlgBib.dataset.bibMode = 'lista'; };

$('#bibUrlBtn')?.addEventListener('click', () => { $('#bibUrlPanel').hidden = !$('#bibUrlPanel').hidden; });
$('#bibUrlSave')?.addEventListener('click', () => {
  salvarBibBaseUrl($('#bibUrlInp').value);
  bibModoFonte = 'ext'; bibRota = []; bibLib = '';
  carregarCatalogoBib(true);
});
$('#bibUrlReset')?.addEventListener('click', () => {
  salvarBibBaseUrl('');
  const cfg = (typeof Recursos !== 'undefined') ? Recursos.dados()?.biblioteca : null;
  if ($('#bibUrlInp')) $('#bibUrlInp').value = cfg?.baseUrl || '';
  bibModoFonte = 'ext'; bibRota = []; bibLib = '';
  carregarCatalogoBib(true);
});
$('#bibUseEcmaFallback')?.addEventListener('click', () => carregarCatalogoEcmaFallback());

$('#bibLibs')?.addEventListener('click', e => {
  const b = e.target.closest('button[data-lib]');
  if (!b) return;
  bibLib = b.dataset.lib;
  bibRota = [];
  atualizarBotoesTabLib();
  armarArvoreBib();
  filtrarBiblioteca();
});
$('#bibTree')?.addEventListener('click', e => {
  const b = e.target.closest('button[data-tree-path]');
  if (!b) return;
  const p = b.dataset.treePath;
  bibRota = p ? p.split('||') : [];
  armarArvoreBib();
  filtrarBiblioteca();
});
$('#bibCard2d')?.addEventListener('click', () => {
  bibCardVista = '2d';
  $('#bibCard2d').setAttribute('aria-pressed', 'true');
  $('#bibCard3d').setAttribute('aria-pressed', 'false');
  renderBiblioteca();
});
$('#bibCard3d')?.addEventListener('click', () => {
  bibCardVista = '3d';
  $('#bibCard2d').setAttribute('aria-pressed', 'false');
  $('#bibCard3d').setAttribute('aria-pressed', 'true');
  renderBiblioteca();
});

$('#bibBusca').addEventListener('input', filtrarBiblioteca);
$('#bibSerie')?.addEventListener('change', filtrarBiblioteca);
$('#bibSoFav')?.addEventListener('change', filtrarBiblioteca);
$('#bibSoMulti')?.addEventListener('change', filtrarBiblioteca);
$('#bibDedupEcma')?.addEventListener('change', async () => {
  if ($('#bibDedupEcma').checked) await garantirEcmaCodes();
  filtrarBiblioteca();
});
$('#bibMais').onclick = () => { bibLimit += 60; renderBiblioteca(); };

$('#bibGrid').addEventListener('click', e => {
  const fav = e.target.closest('[data-fav-id]');
  if (fav) {
    e.stopPropagation();
    const id = fav.dataset.favId;
    if (bibFavs.has(id)) bibFavs.delete(id); else bibFavs.add(id);
    salvarFavsBib();
    renderBiblioteca();
    return;
  }
  const ecmaBtn = e.target.closest('[data-bib-ecma]');
  if (ecmaBtn) { carregarModeloEcma(ecmaBtn.dataset.bibEcma); return; }
  const cardBtn = e.target.closest('[data-bib-idx]');
  if (cardBtn) abrirDetalheBib(+cardBtn.dataset.bibIdx);
});

$('#bibPrev')?.addEventListener('click', () => { if (bibIdxAtual > 0) abrirDetalheBib(bibIdxAtual - 1); });
$('#bibNext')?.addEventListener('click', () => { if (bibIdxAtual + 1 < bibFiltrado.length) abrirDetalheBib(bibIdxAtual + 1); });
$('#bibDetModo2d')?.addEventListener('click', () => atualizarModoDetBib('2d'));
$('#bibDetModo3d')?.addEventListener('click', () => atualizarModoDetBib('3d'));
$('#bibDetPeca')?.addEventListener('change', e => postCmdBib({ cmd: 'set-pieza', index: +e.target.value }));
$('#bibDetPapel')?.addEventListener('change', e => {
  const opt = e.target.selectedOptions?.[0];
  const mm = parseFloat(opt?.dataset?.mm || '');
  if (isFinite(mm) && mm > 0) postCmdBib({ cmd: 'set-espessura', mm });
});
$('#bibDetPanelBtn')?.addEventListener('click', () => {
  bibDetPanelAberto = !bibDetPanelAberto;
  $('#bibDetPanelBtn').setAttribute('aria-pressed', String(bibDetPanelAberto));
  postCmdBib({ cmd: 'toggle-panel', aberto: bibDetPanelAberto });
});
$('#bibDetFase')?.addEventListener('change', e => postCmdBib({ cmd: 'set-fase', index: e.target.selectedIndex }));
$('#bibDetT')?.addEventListener('input', e => postCmdBib({ cmd: 'set-t', val: +e.target.value }));
$('#bibDetPlay')?.addEventListener('click', () => {
  const pausar = /Paus/i.test($('#bibDetPlay').textContent);
  postCmdBib({ cmd: pausar ? 'pause' : 'play' });
});
$('#bibDetAtras')?.addEventListener('click', () => postCmdBib({ cmd: 'atras' }));
$('#bibDetAdelante')?.addEventListener('click', () => postCmdBib({ cmd: 'adelante' }));
$('#bibDetDesarmar')?.addEventListener('click', () => postCmdBib({ cmd: 'desarmar' }));
$('#bibDetEnquadrar')?.addEventListener('click', () => postCmdBib({ cmd: 'enquadrar' }));

$('#bibUseEditor')?.addEventListener('click', () => {
  bibDestinoPendente = 'editor';
  $('#bibDetStatus').textContent = 'Extraindo faca exata em mm…';
  postCmdBib({ cmd: 'extrair-dieline', pecas: 'unicas', destino: 'editor' });
});
$('#bibUseImp')?.addEventListener('click', () => {
  bibDestinoPendente = 'imposicao';
  $('#bibDetStatus').textContent = 'Extraindo faca exata em mm para imposição…';
  postCmdBib({ cmd: 'extrair-dieline', pecas: 'unicas', destino: 'imposicao' });
});
