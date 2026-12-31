/* Ponte Cross-Origin e Painel Paramétrico PT-BR — Primacor CAD 3D
   Executa dentro do iframe do modelo paramétrico (ex.: Backblaze B2 / servidor estático)
   e se comunica com o aplicativo principal via window.postMessage. */
(function () {
  if (window.__PRIMACOR_PONTE_OK__) return;
  window.__PRIMACOR_PONTE_OK__ = true;

  const MM = 25.4;
  document.title = 'Primacor CAD 3D — Modelo Paramétrico';

  const embutido = window.self !== window.top || /[?&]primacor=1/.test(location.search);

  /* ---------- CSS Embutido Limpo ---------- */
  if (embutido) {
    const css = document.createElement('style');
    css.id = 'primacor-embed-css';
    css.textContent = `:root{color-scheme:only light}
header,footer,.rotulo,.mando,#cotizador,#pestanas,#enc3d,#btnCotas,#btnCotas2D,#subPiezas,#exportar,#cotas3d,#ventanas,#masInserto{display:none!important}
html,body{background:#475569!important;margin:0;height:100%;overflow:hidden}
main{display:block!important}
#vistas{position:fixed!important;top:0!important;bottom:0!important;right:0!important;left:282px!important;width:auto!important;height:auto!important;display:block!important}
body.panel-oculto #vistas{left:0!important}
.secs{position:absolute!important;inset:0!important;display:block!important}
.secs>section{position:absolute!important;inset:0!important;border:0!important}
.secs>section.oculta{display:none!important}
.secs>section .caja{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}
canvas#lienzo,canvas#plano{width:100%!important;height:100%!important}
#lateral{--panel:#fff;--border:#e2e8f0;--fg:#1e293b;--dim:#64748b;--acc:#0f766e;display:flex!important;flex-direction:column!important;position:fixed!important;left:0;top:0;bottom:0;width:282px!important;flex:none!important;
  background:#fff!important;color:#1e293b!important;font:400 13px "Barlow",system-ui,sans-serif!important;box-shadow:2px 0 12px rgba(15,23,42,.18);z-index:20;overflow:hidden;transition:transform .2s}
body.panel-oculto #lateral{transform:translateX(-100%)}
#lateral::before{content:"Medidas Paramétricas";flex:none;padding:12px 14px 10px;font:700 14px "Barlow Semi Condensed",system-ui,sans-serif;color:#0f172a;border-bottom:1px solid #e2e8f0;letter-spacing:.02em;text-transform:uppercase}
#lateral #fijoGrosor,#lateral #params,#lateral #ventanas{background:#fff!important;color:#1e293b!important}
#lateral #fijoGrosor{border-top:1px solid #e2e8f0;padding:4px 0}
#lateral #params,#lateral #ventanas{display:none!important}
#grosorEd,#selFlauta{background:#f1f5f9!important;color:#0f172a!important;border:1px solid #cbd5e1!important;border-radius:6px!important;font:600 12.5px system-ui,sans-serif!important;padding:4px 8px!important}
#lateral .fgt{padding:6px 14px 2px;font:700 12px system-ui,sans-serif;color:#0f172a}
#lateral .fgt .gn,#lateral small,#lateral #fijoGrosor>div:not(.fgt):not(.fp){display:none!important}
#lateral ::-webkit-scrollbar{width:7px}#lateral ::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:4px}`;
    document.head.appendChild(css);
  }

  /* ---------- Ajuste visual neutro do 3D ---------- */
  function aplicarEstiloCena() {
    try {
      if (typeof scene !== 'undefined' && typeof THREE !== 'undefined') {
        scene.background = new THREE.Color(0x475569);
      }
      if (typeof renderer !== 'undefined' && typeof scene !== 'undefined' && typeof camera !== 'undefined') {
        renderer.render(scene, camera);
      }
    } catch {}
  }

  /* ---------- Dicionário PT-BR de Grupos e Glossário ---------- */
  const GRLBL_PT = {
    'Main': 'Medidas Principais', 'Corrections': 'Correções / Folgas',
    'Score-to-Score': 'Vinco a Vinco', 'Score-to-score': 'Vinco a Vinco',
    'Layers': 'Camadas', 'Flaps': 'Abas', 'Slot': 'Rasgo / Encaixe',
    'Key': 'Chave', 'Cutting Segment': 'Segmento de Corte', 'Chamfer': 'Chanfro',
    'Tongue': 'Língua de Encaixe', 'Tearstrip': 'Fita de Abertura',
    'Tuck End': 'Aba de Fechamento', 'Wrap': 'Revestimento', 'Body': 'Corpo',
    'Bottom': 'Fundo', 'BodyFront': 'Frente do Corpo', 'BodyRear': 'Verso do Corpo',
    'FrontPanel': 'Painel Frontal', 'SidePanel': 'Painel Lateral',
    'RearPanel': 'Painel Traseiro', 'RearWall': 'Parede Traseira',
    'MiddleColumn': 'Coluna Central', 'Side Panel L/R': 'Painel Lateral Esq/Dir',
    'Shelf Insert': 'Prateleira / Inserto', 'Grey Board Position': 'Posição do Cartão Cinza',
    'Otros': 'Outros'
  };

  const GRUPO_NUM_PT = {
    '1135': 'Arco', '1136': 'Parede Amortecedora', '1137': 'Correções', '1138': 'Fundo Automático',
    '1139': 'Fundo Travado', '1143': 'Vinco', '1144': 'Corte', '1147': 'Vinco Duplo',
    '1148': 'Aba Pó', '1149': 'Arredondamento', '1150': 'Aba', '1152': 'Abas',
    '1153': 'Orelha de Cola', '1155': 'Furo de Pendurar', '1158': 'Furo / Recorte',
    '1161': 'Camadas', '1162': 'Tampa', '1164': 'Aba de Fechamento', '1166': 'Sistema de Trava',
    '1168': 'Painel', '1172': 'Rasgo', '1173': 'Língua', '1393': 'Fundo',
    '1744': 'Bandeja', '1844': 'Alça de Transporte', '1961': 'Picote / Fita de Abertura',
    '1990': 'Janela / Visor', '2320': 'Correções', '2322': 'Vinco', '2324': 'Corte',
    '2329': 'Aba Pó', '2335': 'Aba', '2337': 'Abas', '2339': 'Orelha de Cola',
    '2346': 'Furo', '2348': 'Berço / Inserto', '2354': 'Tampa', '2356': 'Aba de Fechamento',
    '2358': 'Sistema de Trava', '2360': 'Painel', '2363': 'Faixa Picotada',
    '2372': 'Rasgo', '2377': 'Língua', '2390': 'Língua de Fechamento',
    '3352': 'Vinco', '3353': 'Corte', '3356': 'Divisória', '3358': 'Vinco Duplo',
    '3359': 'Aba Pó', '3363': 'Aba', '3367': 'Orelha de Cola', '3382': 'Tampa',
    '3391': 'Painel', '3395': 'Picote', '3401': 'Prateleira', '3408': 'Língua',
    '3966': 'Corpo', '3967': 'Bandeja', '3984': 'Parede', '3988': 'Base',
    '3999': 'Testeira', '4033': 'Pé / Base', '4122': 'Prateleiras', '4271': 'Gaveta',
    '4529': 'Divisória', '4530': 'Fundo', '4532': 'Pés', '4533': 'Parede Lateral',
    '4537': 'Parede Traseira', '4548': 'Suporte', '4549': 'Tampa', '5308': 'Berço / Inserto'
  };

  function traduzirGrupo(s) {
    if (GRLBL_PT[s]) return GRLBL_PT[s];
    const m = /^Grupo (\d+)$/.exec(s || '');
    return (m && GRUPO_NUM_PT[m[1]]) || s || 'Outros';
  }

  const EXPL_PT = {
    L: 'Comprimento interno/principal da embalagem.',
    W: 'Largura principal da embalagem.',
    H: 'Altura principal da embalagem.',
    A: 'Comprimento da caixa.',
    B: 'Largura da caixa.',
    DT: 'Tipo de medida: Interna, Vinco a vinco ou Externa.',
    UL: 'Seletor Sim/Não (ex.: abas iguais ou alternadas).',
    _d: 'Espessura do papel/cartão ou onda em mm.',
    GL: 'Largura da orelha de cola.',
    GLA: 'Ângulo da orelha de cola.',
    GLC: 'Correção / folga da orelha de cola (mm).',
    FH: 'Altura da aba de fechamento.',
    DFH: 'Altura da aba guarda-pó.',
    Lss: 'Comprimento real de vinco a vinco.',
    Wss: 'Largura real de vinco a vinco.',
    Hss: 'Altura real de vinco a vinco.',
    HILN: 'Camadas internas somadas na Altura.',
    HOLN: 'Camadas externas somadas na Altura.',
    LILN: 'Camadas internas somadas no Comprimento.',
    LOLN: 'Camadas externas somadas no Comprimento.',
    WILN: 'Camadas internas somadas na Largura.',
    WOLN: 'Camadas externas somadas na Largura.',
    Hlc: 'Compensação de camada na Altura (mm).',
    Llc: 'Compensação de camada no Comprimento (mm).',
    Wlc: 'Compensação de camada na Largura (mm).',
    SW: 'Largura do rasgo / encaixe.',
    SL: 'Comprimento do rasgo / encaixe.',
    DC: 'Distância do vinco duplo.',
    FL: 'Comprimento da aba.',
    TL: 'Comprimento da língua de encaixe.',
    Nx: 'Quantidade de divisões no eixo X.',
    Ny: 'Quantidade de divisões no eixo Y.'
  };

  function expl(n) {
    if (EXPL_PT[n]) return EXPL_PT[n];
    const b = String(n || '').replace(/\d+$/, '');
    return EXPL_PT[b] || null;
  }

  /* ---------- Painel Paramétrico PT-BR (#tablaPanel) ---------- */
  const OPC = { DT: [[-1, 'Interna'], [0, 'Vinco a vinco'], [1, 'Externa']], UL: [[1, 'Sim'], [0, 'Não']] };
  let tp = null;
  let verTodos = false;
  let _oscN = null, _oscRAF = null, _oscBase = null, _oscP = null, _oscTPrev = null, _oscPush = false;

  const E = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const N = v => (typeof v === 'number' && isFinite(v)) ? (Math.abs(v) >= 1e5 ? v.toExponential(2) : String(Math.round(v * 100) / 100)) : E(v);

  function _aplicar(n, v) {
    if (typeof window._mover === 'function') {
      try { window._mover(n, v); return; } catch {}
    }
    if (typeof _entradas !== 'undefined') _entradas[n] = v;
  }

  function _ptsPlano() {
    const out = [];
    try {
      (D.piezas || []).forEach(P => {
        const B = P.datos; if (!B || !B.panels) return;
        B.panels.forEach(pa => (pa.boundary_points || []).forEach(q => out.push(q[0], q[1])));
      });
    } catch {}
    return out;
  }

  function _idPlano() {
    const out = [];
    try {
      (D.piezas || []).forEach((P, pi) => {
        const B = P.datos; if (!B || !B.panels) return;
        B.panels.forEach((pa, ai) => (pa.boundary_points || []).forEach((_, ti) => out.push([pi, ai, ti])));
      });
    } catch {}
    return out;
  }

  function _oscStop() {
    if (_oscRAF) { try { cancelAnimationFrame(_oscRAF); } catch {} _oscRAF = null; }
    window._animActiva = false;
    const ativo = _oscN != null;
    if (ativo) {
      const n = _oscN, p = _oscP;
      if (p && _oscTPrev != null) {
        p.t = _oscTPrev;
        if (_oscPush) {
          const idx = PAR.entradas.indexOf(n);
          if (idx >= 0) PAR.entradas.splice(idx, 1);
        }
        if (typeof _entradas !== 'undefined') delete _entradas[n];
      } else _aplicar(n, _oscBase);
    }
    _oscN = null; _oscBase = null; _oscP = null; _oscTPrev = null; _oscPush = false;
    window._resalteArista = null; window._resaltePts = null; window._resalteGrosor = 0;
    window._resalteKind = null; window._resalteDir = null;
    if (ativo) { try { recalcular(_entradas); } catch {} }
    try { tp && tp.querySelectorAll('.hlb.on').forEach(x => x.classList.remove('on')); } catch {}
  }

  function _oscStart(n, bt) {
    _oscStop();
    if (typeof PAR === 'undefined' || !PAR) return;
    const p = (PAR.lista || []).find(q => q.n === n); if (!p) return;
    const est = Object.assign({}, PAR.parametros, typeof _entradas !== 'undefined' ? _entradas : {});
    let base = (typeof _entradas !== 'undefined' && typeof _entradas[n] === 'number' && isFinite(_entradas[n])) ? _entradas[n]
      : ((PAR.parametros && typeof PAR.parametros[n] === 'number') ? PAR.parametros[n] : p.v);
    if (typeof base !== 'number' || !isFinite(base)) return;

    let lo = -Infinity, hi = Infinity;
    try {
      if (window._topesDe) {
        const r = window._topesDe(n, est, true);
        if (r && isFinite(r[0])) lo = r[0];
        if (r && isFinite(r[1])) hi = r[1];
      }
    } catch {}
    const rangoOK = isFinite(lo) && isFinite(hi) && hi > lo;
    if (p.t !== 'in') {
      _oscTPrev = p.t; p.t = 'in';
      _oscPush = PAR.entradas.indexOf(n) < 0;
      if (_oscPush) PAR.entradas.push(n);
    }

    let amp = NaN, diag = 0, sinEfecto = false, sensU0 = 0;
    window._resaltePts = null; window._resalteKind = null; window._resalteDir = null;
    try {
      const id0 = _idPlano(), p0 = _ptsPlano();
      if (p0.length) {
        let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18;
        for (let t = 0; t < p0.length; t += 2) {
          x0 = Math.min(x0, p0[t]); x1 = Math.max(x1, p0[t]);
          y0 = Math.min(y0, p0[t + 1]); y1 = Math.max(y1, p0[t + 1]);
        }
        diag = Math.hypot(x1 - x0, y1 - y0);
      }
      let probe = Math.max(0.5, Math.abs(base) * 0.03);
      _aplicar(n, base + probe); try { recalcular(_entradas); } catch {}
      if (typeof _entradas !== 'undefined' && typeof _entradas[n] === 'number' && isFinite(_entradas[n])) {
        const d = _entradas[n] - base;
        if (Math.abs(d) > 1e-6) probe = d;
      }
      const p1 = _ptsPlano();
      _aplicar(n, base); try { recalcular(_entradas); } catch {}

      if (p0.length && p0.length === p1.length && Math.abs(probe) > 1e-6) {
        const NP = p0.length / 2, dvx = new Array(NP), dvy = new Array(NP), disp = new Array(NP);
        let mx = 0;
        for (let k = 0; k < NP; k++) {
          const dx = p1[2 * k] - p0[2 * k], dy = p1[2 * k + 1] - p0[2 * k + 1];
          dvx[k] = dx; dvy[k] = dy;
          const dd = Math.hypot(dx, dy); disp[k] = dd;
          if (dd > mx) mx = dd;
        }
        if (!(mx > diag * 1e-5)) sinEfecto = true;
        const sensU = mx / Math.abs(probe); sensU0 = sensU;
        const objetivo = diag * 0.032;
        if (sensU > 1e-6 && objetivo > 0) amp = objetivo / sensU;

        const sum = {};
        for (let k = 0; k < NP; k++) {
          const id = id0[k]; if (!id) continue;
          const key = id[0] + ',' + id[1];
          const s = sum[key] || (sum[key] = [0, 0, 0]);
          s[0] += dvx[k]; s[1] += dvy[k]; s[2]++;
        }
        const rel = new Array(NP); let mxRel = 0;
        for (let k = 0; k < NP; k++) {
          const id = id0[k]; if (!id) { rel[k] = 0; continue; }
          const s = sum[id[0] + ',' + id[1]];
          const rr = Math.hypot(dvx[k] - s[0] / s[2], dvy[k] - s[1] / s[2]);
          rel[k] = rr;
          if (rr > mxRel) mxRel = rr;
        }
        const usarRel = mxRel > mx * 0.15 && mxRel > 1e-6;
        const met = usarRel ? rel : disp, mmax = usarRel ? mxRel : mx;
        if (mmax > 1e-6) {
          const u = mmax * 0.55, movers = [];
          for (let k = 0; k < NP; k++) if (met[k] >= u && id0[k]) movers.push(id0[k]);
          if (movers.length) window._resaltePts = movers;
          window._resalteKind = /^ang/i.test(n) ? 'angle' : (/^(N|Nx|Ny)/.test(n) ? 'count' : 'size');
        }
      }
    } catch {}

    if (sinEfecto) {
      if (_oscTPrev != null) {
        p.t = _oscTPrev;
        if (_oscPush) { const i = PAR.entradas.indexOf(n); if (i >= 0) PAR.entradas.splice(i, 1); }
        delete _entradas[n];
      } else _aplicar(n, base);
      _oscTPrev = null; _oscPush = false;
      try { recalcular(_entradas); } catch {}
      window._resaltePts = null; window._resalteKind = null;
      if (bt) {
        bt.classList.remove('on'); bt.classList.add('inerte');
        bt.title = 'Este parâmetro fixa a contagem da estrutura e não anima ao vivo.';
        setTimeout(() => { try { bt.classList.remove('inerte'); } catch {} }, 1600);
      }
      return;
    }

    if (rangoOK) {
      if (!(amp > 0)) amp = (hi - lo) * 0.15;
      amp = Math.max((hi - lo) * 0.04, Math.min(amp, (hi - lo) * 0.45));
    } else {
      const cap = Math.max(0.5, Math.abs(base) * 0.08);
      amp = (!(amp > 0)) ? cap : Math.min(amp, cap);
    }
    if (!(amp > 0)) amp = 0.5;
    if (window._resalteKind === 'count') amp = Math.max(1, Math.min(amp, 3));

    if (window._resalteKind !== 'count') {
      try {
        const p0s = _ptsPlano();
        if (p0s.length) {
          for (let it = 0; it < 4 && amp > 1e-4; it++) {
            let vt = base + amp; if (rangoOK) vt = Math.max(lo, Math.min(hi, vt));
            _aplicar(n, vt); try { recalcular(_entradas); } catch {}
            const pe = _ptsPlano();
            _aplicar(n, base); try { recalcular(_entradas); } catch {}
            let roto = pe.length !== p0s.length, mxA = 0;
            if (!roto) for (let k = 0; k < pe.length; k += 2) {
              const dx = pe[k] - p0s[k], dy = pe[k + 1] - p0s[k + 1];
              if (!isFinite(dx) || !isFinite(dy)) { roto = true; break; }
              mxA = Math.max(mxA, Math.hypot(dx, dy));
            }
            const paso = Math.abs(vt - base);
            if (!roto && sensU0 > 0 && paso > 1e-6 && mxA > 2.5 * sensU0 * paso) roto = true;
            if (!roto && diag > 0 && mxA > diag * 0.6) roto = true;
            if (!roto) break;
            amp *= 0.5;
          }
        }
        try { recalcular(_entradas); } catch {}
      } catch {}
    }

    _oscN = n; _oscBase = base; _oscP = p;
    if (bt) bt.classList.add('on');
    window._resalteArista = n; window._resalteGrosor = 0;
    try {
      const bs = document.querySelectorAll('#pestanas button');
      if (bs[0] && !bs[0].classList.contains('on')) bs[0].click();
      window.parent?.postMessage({ tipo: 'primacor-vis-troquel' }, '*');
    } catch {}
    window._animActiva = true;
    const CICLOS = 3, PERIODO = 1500, RAMPA = 320, DUR = CICLOS * PERIODO, t0 = performance.now();
    const frame = now => {
      const t = now - t0;
      if (t >= DUR) { _oscStop(); return; }
      window._resalteGrosor = Math.max(0, Math.min(1, t / RAMPA, (DUR - t) / RAMPA));
      let v = base + amp * Math.sin(2 * Math.PI * t / PERIODO);
      v = rangoOK ? Math.max(lo, Math.min(hi, v)) : Math.max(base - amp, Math.min(base + amp, v));
      if (window._resalteKind === 'count') v = Math.round(v);
      _aplicar(n, v);
      try { recalcular(_entradas); } catch {}
      _oscRAF = requestAnimationFrame(frame);
    };
    _oscRAF = requestAnimationFrame(frame);
  }

  function montarTabelaPT() {
    if (typeof PAR === 'undefined' || !PAR || document.getElementById('tablaPanel')) return;
    const lat = document.getElementById('lateral');
    if (!lat) return;
    const paramsEl = document.getElementById('params');

    const st = document.createElement('style');
    st.textContent = `#tablaPanel{flex:1;overflow-y:auto;overflow-x:hidden;background:#fff;color:#1e293b;font:400 13px system-ui,sans-serif}
#tablaPanel .gt{padding:12px 14px 5px;font:700 12.5px system-ui,sans-serif;color:#0f172a;text-transform:uppercase;letter-spacing:.03em;border-top:1px solid #e2e8f0}
#tablaPanel .gt:first-child{border-top:0}
#tablaPanel .cabm,#tablaPanel .fl{display:grid;grid-template-columns:56px 1fr 28px;gap:6px;align-items:center;padding:3px 12px}
#tablaPanel .cabm{height:28px;border-bottom:1px solid #cbd5e1;font:700 11.5px system-ui,sans-serif;color:#475569;position:sticky;top:0;background:#fff;z-index:2}
#tablaPanel .fl{min-height:30px;border-bottom:1px solid #f1f5f9}
#tablaPanel .fl b{color:#0f172a;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#tablaPanel .fl b.glos{cursor:help;border-bottom:1px dotted #94a3b8}
#tablaPanel .fl input,#tablaPanel .fl select{min-width:0;width:100%;box-sizing:border-box;border:1px solid #e2e8f0;background:#f8fafc;padding:4px 7px;font:600 12.5px system-ui,sans-serif;color:#0f172a;border-radius:4px}
#tablaPanel .fl input:focus,#tablaPanel .fl select:focus{outline:2px solid #0f766e;background:#fff;border-color:#0f766e}
#tablaPanel .hlb{width:26px;height:24px;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;color:#475569;font-size:13px}
#tablaPanel .hlb:hover{border-color:#0f766e;color:#0f766e;background:#f0fdfa}
#tablaPanel .hlb.on{background:#0f766e;border-color:#115e59;color:#fff}
#tablaPanel .hlb.inerte{opacity:.35;cursor:not-allowed}
#tablaPanel .fl.ajustado input{background:#fef3c7!important;border-color:#f59e0b!important}
#tablaPanel .aviso{padding:3px 12px 5px 74px;font-size:11px;color:#b45309;background:#fffbeb;border-bottom:1px solid #fde68a}
#tablaPanel .aviso[hidden]{display:none}
#tablaPanel .verTodoWrap{padding:10px 14px;display:flex;justify-content:center}
#tablaPanel .masbtn{display:inline-flex;align-items:center;gap:6px;cursor:pointer;border:1px solid #cbd5e1;border-radius:999px;background:#f8fafc;color:#0f172a;padding:5px 12px;font:600 12px system-ui,sans-serif}
#tablaPanel .masbtn:hover{border-color:#0f766e;color:#0f766e}
#tablaPanel .extra{display:grid;grid-template-rows:0fr;transition:grid-template-rows .28s ease}
#tablaPanel .extra.ab{grid-template-rows:1fr}
#tablaPanel .extra>.exin{overflow:hidden;min-height:0}`;
    document.head.appendChild(st);

    tp = document.createElement('div');
    tp.id = 'tablaPanel';
    lat.insertBefore(tp, paramsEl || null);

    const GR = PAR.grupos || [];
    const ent = new Set(PAR.entradas || []);
    const orig = n => document.querySelector('#params .fp[data-q^="' + String(n).toLowerCase().replace(/"/g, '') + ' "] input.num');
    const esOpc = p => OPC[p.n] && typeof p.v === 'number' && OPC[p.n].some(o => o[0] === p.v) && !p.pz;

    const limites = (p, env, g, o) => {
      let lo = -Infinity, hi = Infinity;
      const ev = new _PE(env, PAR.par, g);
      try { if (p && p.min) { const q = ev.ev(String(p.min)); if (isFinite(q) && Math.abs(q) < 1e30) lo = q; } } catch {}
      try { if (p && p.max) { const q = ev.ev(String(p.max)); if (isFinite(q) && Math.abs(q) < 1e30) hi = q; } } catch {}
      if (o) {
        const a = parseFloat(o.min), c = parseFloat(o.max);
        if (isFinite(a)) lo = Math.max(lo, a);
        if (isFinite(c)) hi = Math.min(hi, c);
      }
      return [lo, hi];
    };

    const recValido = (n, v) => {
      if (!isFinite(v)) return v;
      try {
        const est = (typeof _entradasActuales === 'function' ? _entradasActuales() : Object.assign({}, PAR.parametros, _entradas));
        const r = window._topesDe ? window._topesDe(n, est, true) : null;
        if (r) {
          if (isFinite(r[0]) && v < r[0]) return r[0];
          if (isFinite(r[1]) && v > r[1]) return r[1];
        }
      } catch {}
      return v;
    };

    const avisarCampo = (n, txt) => {
      const av = [...tp.querySelectorAll('.aviso')].find(x => x.dataset.av === n);
      const fl = [...tp.querySelectorAll('.fl')].find(x => x.dataset.fila === n);
      if (!av) return;
      if (txt) { av.textContent = txt; av.hidden = false; if (fl) fl.classList.add('ajustado'); }
      else { av.textContent = ''; av.hidden = true; if (fl) fl.classList.remove('ajustado'); }
    };

    const txtRango = r => (isFinite(r[0]) ? N(r[0]) : 'sem mínimo') + ' a ' + (isFinite(r[1]) ? N(r[1]) : 'sem máximo');
    const curto = (lado, u) => (lado === 'max' ? 'Máximo permitido: ' : 'Mínimo permitido: ') + N(u);

    const filaHTML = p => {
      const o = ent.has(p.n) ? orig(p.n) : null;
      const tip = expl(p.n);
      const bNom = tip
        ? `<b class="glos" title="${E(tip)}">${E(p.n)}</b>`
        : `<b title="${E(p.n)}">${E(p.n)}</b>`;
      if (esOpc(p)) {
        const act = (typeof _entradas !== 'undefined' && _entradas[p.n] !== undefined) ? _entradas[p.n] : p.v;
        return `<div class="fl">${bNom}<select data-o="${E(p.n)}">${OPC[p.n].map(x => `<option value="${x[0]}"${x[0] === act ? ' selected' : ''}>${x[1]}</option>`).join('')}</select><span></span></div>`;
      }
      const num = typeof p.v === 'number' && isFinite(p.v) && p.n !== '_d';
      const val = o
        ? `<input type="text" inputmode="decimal" data-n="${E(p.n)}" value="${E(isFinite(parseFloat(o.value)) ? N(parseFloat(o.value)) : o.value)}">`
        : num
          ? `<input type="text" inputmode="decimal" data-der="${E(p.n)}" title="Fórmula: ${E(p.e)}" value="${E(N(p.v))}">`
          : `<span class="val" data-d="${E(p.n)}" title="${E(p.e)}">${N(p.v)}</span>`;
      const bHL = `<button type="button" class="hlb" data-hl="${E(p.n)}" title="Oscilar ${E(p.n)} para destacar onde altera na faca">↔</button>`;
      return `<div class="fl" data-fila="${E(p.n)}">${bNom}${val}${bHL}</div><div class="aviso" data-av="${E(p.n)}" hidden></div>`;
    };

    const pinta = () => {
      if (tp.childNodes.length && document.activeElement && tp.contains(document.activeElement)) return;
      const lst = (PAR.lista || []).filter(p => p.n !== '_d');
      const hay = new Set(lst.map(p => p.n));
      let main = GR.length ? GR[0][1].slice() : null;
      if (main && !main.some(n => hay.has(n))) {
        let melhor = 0;
        Object.values(PAR.grupos_piezas || {}).forEach(gs => {
          const m = (gs[0] && gs[0][1]) || [], c = m.filter(n => hay.has(n)).length;
          if (c > melhor) { melhor = c; main = m.slice(); }
        });
      }
      const editavel = p => p.t === 'in' || esOpc(p) || p.n === 'UL' || p.n === 'DT';
      let vs = main ? lst.filter(p => (main.indexOf(p.n) >= 0 && !p.h && editavel(p)) || p.n === 'UL') : lst.filter(p => !p.h && editavel(p));
      if (!vs.some(p => p.t === 'in')) {
        const reais = lst.filter(p => p.t === 'in' && !p.h && !/^N[A-Za-z0-9_]*$/.test(p.n) && !/numb/i.test(p.n));
        if (reais.length) vs = vs.concat(reais);
      }
      const dedup = new Set();
      vs = vs.filter(p => dedup.has(p.n) ? false : (dedup.add(p.n), true));

      const porN = {}; lst.forEach(p => { if (porN[p.n] === undefined) porN[p.n] = p; });
      const filasDe = nomes => { const d2 = new Set(); return nomes.map(n => porN[n]).filter(p => p && !d2.has(p.n) && (d2.add(p.n), true)).map(filaHTML).join(''); };
      const mostrados = new Set(vs.map(p => p.n));
      const enGr = new Set(); GR.forEach(g => g[1].forEach(n => enGr.add(n)));
      let ex = '';
      GR.forEach(g => { const f = filasDe(g[1].filter(n => !mostrados.has(n))); if (f) ex += `<div class="gt">${E(traduzirGrupo(g[0]))}</div>${f}`; });
      const fo = filasDe(lst.filter(p => !enGr.has(p.n) && !mostrados.has(p.n)).map(p => p.n));
      if (fo) ex += `<div class="gt">Outros</div>${fo}`;

      let h = '<div class="cabm"><span>Medida</span><span>Valor (mm)</span><span></span></div>' + vs.map(filaHTML).join('');
      if (ex) {
        h += `<div class="verTodoWrap"><button type="button" id="verTodo" class="masbtn" aria-expanded="${verTodos ? 'true' : 'false'}">${verTodos ? '− Menos parâmetros' : '+ Mais parâmetros'}</button></div>`
          + `<div class="extra${verTodos ? ' ab' : ''}"><div class="exin">${ex}</div></div>`;
      }
      tp.innerHTML = h;

      const vt = tp.querySelector('#verTodo');
      if (vt) vt.onclick = () => {
        verTodos = !verTodos;
        tp.querySelector('.extra')?.classList.toggle('ab', verTodos);
        vt.setAttribute('aria-expanded', String(verTodos));
        vt.textContent = verTodos ? '− Menos parâmetros' : '+ Mais parâmetros';
      };

      tp.querySelectorAll('.hlb').forEach(bt => {
        if (_oscN === bt.dataset.hl) bt.classList.add('on');
        bt.onclick = () => { const n = bt.dataset.hl, act = (_oscN === n); _oscStop(); if (!act) _oscStart(n, bt); };
      });

      const refrescar = () => {
        try {
          const est = {};
          (PAR.lista || []).forEach(p => {
            if (ent.has(p.n)) { const o = orig(p.n); est[p.n] = o ? +o.value : p.v; }
            else if (p.t === 'in' && typeof _entradas !== 'undefined' && typeof _entradas[p.n] === 'number') est[p.n] = _entradas[p.n];
          });
          const g = est._d !== undefined ? est._d : (PAR.grosor_proyecto || 0);
          const env = _parEnv(PAR.lista, est, g, PAR.par), rec = env.__rec || {};
          const pDe = n => (PAR.lista || []).find(q => q.n === n);
          const recorte = (n, escrito) => {
            const p = pDe(n), u = env[n];
            if (!p || typeof u !== 'number' || !isFinite(u) || !isFinite(escrito) || Math.abs(escrito - u) <= 0.05) return '';
            return curto(escrito > u ? 'max' : 'min', u);
          };
          const aplicarValorCampo = (inp, val) => {
            const foco = document.activeElement === inp;
            if (foco && inp.dataset.mostrado !== undefined && inp.value !== inp.dataset.mostrado) return;
            inp.value = val; inp.dataset.mostrado = val;
          };
          tp.querySelectorAll('.fl input[data-der]').forEach(inp => {
            const n = inp.dataset.der, v = env[n], p = pDe(n);
            const escrito = (p && p.t === 'in' && typeof _entradas[n] === 'number') ? _entradas[n] : NaN;
            if (typeof v === 'number' && isFinite(v)) aplicarValorCampo(inp, N(v));
            else if (isFinite(escrito)) aplicarValorCampo(inp, N(escrito));
            let msg = isFinite(escrito) ? recorte(n, escrito) : '';
            if (!msg && p && p.t !== 'in' && (p.min || p.max) && typeof v === 'number') {
              try { const crudo = new _PE(env, PAR.par, g).ev(String(p.e)); if (isFinite(crudo) && Math.abs(crudo - v) > 0.05) msg = curto(crudo > v ? 'max' : 'min', v); } catch {}
            }
            inp.title = 'Faixa permitida: ' + txtRango(limites(p, env, g, null));
            avisarCampo(n, msg);
          });
          tp.querySelectorAll('.fl input[data-n]').forEach(inp => {
            const n = inp.dataset.n, o = orig(n); if (!o) return;
            const ap = parseFloat(o.value), p = pDe(n), r = limites(p, env, g, o);
            if (inp.dataset.pedido !== undefined && inp.dataset.pedido !== '') {
              const ped = +inp.dataset.pedido; delete inp.dataset.pedido;
              if (isFinite(ap) && Math.abs(ped - ap) > 0.05) inp.dataset.msg = curto(ped > ap ? 'max' : 'min', ap);
            }
            const msg = (isFinite(ap) && rec[n] !== undefined) ? recorte(n, ap) : '';
            avisarCampo(n, msg || inp.dataset.msg || null);
            inp.title = 'Faixa permitida: ' + txtRango(r);
            const usa = (rec[n] !== undefined && typeof env[n] === 'number' && isFinite(env[n])) ? env[n] : ap;
            aplicarValorCampo(inp, isFinite(usa) ? N(usa) : o.value);
          });
        } catch {}
      };

      tp.querySelectorAll('.fl input[data-n], .fl input[data-der]').forEach(inp => { inp.dataset.mostrado = inp.value; });
      tp.querySelectorAll('.fl input[data-n]').forEach(inp => {
        inp.onchange = () => {
          const o = orig(inp.dataset.n); if (!o) return;
          const pedO = parseFloat(String(inp.value).replace(',', '.'));
          const ped = recValido(inp.dataset.n, pedO);
          inp.dataset.pedido = isFinite(pedO) ? pedO : '';
          delete inp.dataset.msg;
          o.value = isFinite(ped) ? String(ped) : inp.value;
          o.dispatchEvent(new Event('input', { bubbles: true }));
          o.dispatchEvent(new Event('change', { bubbles: true }));
          setTimeout(() => { refrescar(); emitirEstado(); }, 220);
        };
        inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      });
      tp.querySelectorAll('.fl input[data-der]').forEach(inp => {
        inp.onchange = () => {
          const n = inp.dataset.der, v = parseFloat(String(inp.value).replace(',', '.'));
          const p = (PAR.lista || []).find(q => q.n === n);
          if (!p || !isFinite(v)) { inp.value = N(p ? p.v : ''); return; }
          if (p.t !== 'in') { p.t = 'in'; if (PAR.entradas.indexOf(n) < 0) PAR.entradas.push(n); }
          const vr = recValido(n, v);
          if (isFinite(vr) && Math.abs(vr - v) > 0.05) inp.dataset.msg = curto(v > vr ? 'max' : 'min', vr);
          else delete inp.dataset.msg;
          _entradas[n] = isFinite(vr) ? vr : v;
          try { recalcular(_entradas); } catch {}
          setTimeout(() => { refrescar(); emitirEstado(); }, 220);
        };
        inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      });
      tp.querySelectorAll('select[data-o]').forEach(se => {
        se.onchange = () => {
          const n = se.dataset.o, p = (PAR.lista || []).find(q => q.n === n); if (!p) return;
          if (p.t !== 'in') { p.t = 'in'; if (PAR.entradas.indexOf(n) < 0) PAR.entradas.push(n); }
          _entradas[n] = +se.value;
          try { recalcular(_entradas); } catch {}
          setTimeout(() => { refrescar(); emitirEstado(); }, 220);
        };
      });
    };

    tp.addEventListener('focusin', () => { if (_oscRAF) _oscStop(); });
    pinta();
    setTimeout(pinta, 800);
  }

  /* ---------- Extração Exata em mm (5 Camadas) ---------- */
  function classificarCapa(capa, tipoPadrao) {
    const s = String(capa || '').toLowerCase();
    if (/perfor|picot/.test(s)) return 'perf';
    if (/half|kiss|meio/.test(s)) return 'halfcut';
    if (/glue|cola/.test(s)) return 'glue';
    if (/creas|vinc|hendid/.test(s)) return 'crease';
    if (/cut|cort|slot|gilot|wheel cut/.test(s)) return 'cut';
    return tipoPadrao;
  }

  function extrairPecaMm(i) {
    if (typeof D === 'undefined' || !D.piezas || !D.piezas[i]) return null;
    const P = D.piezas[i], B = P.datos;
    if (!B || !B.vertices) return null;

    const EPS = 2e-4;
    const verts = B.vertices;
    const especiais = [];
    Object.values(B.edges || {}).forEach(e => {
      if (!e || !e.capa) return;
      const t = classificarCapa(e.capa, '');
      if (!t || t === 'cut') return;
      const a = verts[e.v1], b = verts[e.v2];
      if (a && b) especiais.push({ a, b, t });
    });

    const ocultas = [];
    Object.values(B.edges || {}).forEach(e => {
      if (e && e.oculta) {
        const a = verts[e.v1], b = verts[e.v2];
        if (a && b) ocultas.push([a, b]);
      }
    });

    const sobre = (p, c, eps = EPS) => {
      const [a, b] = c, dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const t3 = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
      return Math.hypot(p[0] - (a[0] + t3 * dx), p[1] - (a[1] + t3 * dy)) < eps;
    };

    const segs = [];
    const vistos = new Set();
    const chave = (p, q) => {
      const f = v => Math.round(v * 1e4);
      const k1 = f(p[0]) + ',' + f(p[1]), k2 = f(q[0]) + ',' + f(q[1]);
      return k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1;
    };

    const lazo = pts => {
      if (!pts || pts.length < 2) return;
      for (let n = 0; n < pts.length; n++) {
        const p = pts[n], q = pts[(n + 1) % pts.length];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6) continue;
        const k = chave(p, q);
        if (vistos.has(k)) continue;
        vistos.add(k);
        const esp = especiais.find(c => sobre(p, [c.a, c.b]) && sobre(q, [c.a, c.b]));
        if (!esp && ocultas.length && ocultas.some(c => sobre(p, c, 1e-3) && sobre(q, c, 1e-3))) continue;
        segs.push({ a: [p[0] * MM, p[1] * MM], b: [q[0] * MM, q[1] * MM], t: esp ? esp.t : 'cut' });
      }
    };

    if (!D.plana) {
      (B.panels || []).forEach(pa => {
        lazo(pa.boundary_points);
        (pa.holes || []).forEach(h => lazo(h));
      });
    }
    (B.sueltos || []).forEach(tr => {
      const t = classificarCapa(tr.capa, 'cut');
      const pts = tr.pts || [];
      for (let n = 0; n + 1 < pts.length; n++) {
        const p = pts[n], q = pts[n + 1];
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-5) continue;
        const k = chave(p, q);
        if (tr.copia && vistos.has(k)) continue;
        vistos.add(k);
        segs.push({ a: [p[0] * MM, p[1] * MM], b: [q[0] * MM, q[1] * MM], t });
      }
    });

    /* Y para baixo no padrão SVG/Imposição do 3D-PRIMACOR + normalizado para origem (0,0) positiva */
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of segs) {
      s.a[1] = -s.a[1]; s.b[1] = -s.b[1];
      x0 = Math.min(x0, s.a[0], s.b[0]); x1 = Math.max(x1, s.a[0], s.b[0]);
      y0 = Math.min(y0, s.a[1], s.b[1]); y1 = Math.max(y1, s.a[1], s.b[1]);
    }
    if (!isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 0; }
    for (const s of segs) {
      s.a = [s.a[0] - x0, s.a[1] - y0];
      s.b = [s.b[0] - x0, s.b[1] - y0];
    }

    const th = isFinite(P.espesor_pulg) && P.espesor_pulg > 0
      ? Math.round(P.espesor_pulg * MM * 100) / 100
      : (typeof PAR !== 'undefined' && PAR?.grosor_proyecto) || 0.5;

    return {
      index: i,
      nome: P.nombre || `Peça ${i + 1}`,
      espessuraMm: th,
      w: Math.round((x1 - x0) * 1000) / 1000,
      h: Math.round((y1 - y0) * 1000) / 1000,
      segs
    };
  }

  function listaPecasResumo() {
    if (typeof D === 'undefined' || !D.piezas) return [];
    const seen = new Map();
    const res = [];
    D.piezas.forEach((P, idx) => {
      const baseNome = String(P.nombre || `Peça ${idx + 1}`).replace(/\s*\(\d+\)$/, '');
      const segCount = Object.keys(P.datos?.edges || {}).length;
      const key = baseNome + '|' + (P.datos?.panels?.length || 0) + '|' + segCount;
      const duplicada = seen.has(key);
      if (!duplicada) {
        const entry = { index: idx, nome: baseNome, baseNome, duplicada: false, qtd: 1 };
        seen.set(key, entry);
        res.push(entry);
      } else {
        seen.get(key).qtd++;
        res.push({ index: idx, nome: P.nombre || `Peça ${idx + 1}`, baseNome, duplicada: true, qtd: 1 });
      }
    });
    return res;
  }

  /* ---------- Comunicação com 3D-PRIMACOR ---------- */
  function emitirEstado() {
    try {
      const es = document.getElementById('estado');
      const rEl = document.getElementById('t');
      const pEl = document.getElementById('play');
      const med = document.getElementById('medPieza');
      const psEl = document.getElementById('paso');
      const spEl = document.getElementById('pieza');
      const medTxt = (med ? med.textContent : '').replace(/\bpaneles\b/gi, 'painéis').replace(/\bpanel\b/gi, 'painel').replace(/\bpiezas\b/gi, 'peças').replace(/\bpieza\b/gi, 'peça');
      window.parent?.postMessage({
        tipo: 'primacor-vis-estado',
        t: rEl ? +rEl.value : 0,
        maxT: rEl ? +rEl.max : 1000,
        jogando: !!(pEl && /Paus/i.test(pEl.textContent)),
        faseIdx: es ? es.selectedIndex : 0,
        fases: es ? [...es.options].map(o => o.textContent) : ['Uso'],
        passoTxt: (psEl ? psEl.textContent : '').replace(/\bpaso\b/gi, 'passo'),
        medidasTxt: medTxt,
        piezaIdx: spEl ? +spEl.value : 0,
        espessuraMm: (typeof PAR !== 'undefined' && PAR?.parametros?._d) || (D?.piezas?.[0]?.espesor_pulg ? D.piezas[0].espesor_pulg * MM : 0.5)
      }, '*');
    } catch {}
  }

  function emitirPronto() {
    try {
      const es = document.getElementById('estado');
      const gEl = document.getElementById('grosorEd');
      window.parent?.postMessage({
        tipo: 'primacor-vis-pronto',
        titulo: (typeof D !== 'undefined' && D.titulo) || document.title,
        tem3d: !(typeof D !== 'undefined' && D.plana),
        temParams: typeof PAR !== 'undefined' && !!PAR && Array.isArray(PAR.lista) && PAR.lista.length > 0,
        fases: es ? [...es.options].map(o => o.textContent) : ['Uso'],
        pecas: listaPecasResumo(),
        espessuraMm: gEl ? parseFloat(gEl.value) : ((D?.piezas?.[0]?.espesor_pulg || 0.02) * MM)
      }, '*');
      emitirEstado();
    } catch {}
  }

  window.addEventListener('message', ev => {
    const d = ev.data;
    if (!d || d.tipo !== 'primacor-vis-cmd') return;
    try {
      const rEl = document.getElementById('t');
      const pEl = document.getElementById('play');
      const es = document.getElementById('estado');
      const bs = document.querySelectorAll('#pestanas button');
      switch (d.cmd) {
        case 'set-modo': {
          const idx = d.modo === '3d' ? 1 : 0;
          if (bs[idx] && !bs[idx].classList.contains('on')) bs[idx].click();
          if (idx === 0 && typeof dibujarPlano === 'function') setTimeout(() => { try { window._cotasVisibles = false; dibujarPlano(); } catch {} }, 60);
          else if (idx === 1) setTimeout(() => { try { typeof encuadrarPose === 'function' ? encuadrarPose() : encuadrar(); aplicarEstiloCena(); } catch {} }, 80);
          break;
        }
        case 'set-pieza': {
          const k = +d.index || 0;
          const sp = document.querySelectorAll('#subPiezas button');
          if (sp[k]) sp[k].click();
          else {
            const pInp = document.getElementById('pieza');
            if (pInp) { pInp.value = String(k); pInp.dispatchEvent(new Event('input', { bubbles: true })); }
            if (typeof dibujarPlano === 'function') dibujarPlano();
          }
          emitirEstado();
          break;
        }
        case 'set-fase': {
          if (es && es.options[d.index]) {
            es.selectedIndex = d.index;
            es.dispatchEvent(new Event('change', { bubbles: true }));
            setTimeout(() => { try { typeof encuadrarPose === 'function' ? encuadrarPose() : encuadrar(); aplicarEstiloCena(); } catch {} emitirEstado(); }, 100);
          }
          break;
        }
        case 'set-t': {
          if (rEl) {
            rEl.value = String(Math.max(0, Math.min(1000, +d.val || 0)));
            rEl.dispatchEvent(new Event('input', { bubbles: true }));
            emitirEstado();
          }
          break;
        }
        case 'play':
        case 'pause': {
          const jogando = !!(pEl && /Paus/i.test(pEl.textContent));
          if (d.cmd === 'play' && rEl && +rEl.value >= 1000) {
            rEl.value = '0'; rEl.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if ((d.cmd === 'play' && !jogando) || (d.cmd === 'pause' && jogando)) pEl?.click();
          emitirEstado();
          break;
        }
        case 'atras': document.getElementById('atras')?.click(); emitirEstado(); break;
        case 'adelante': document.getElementById('adelante')?.click(); emitirEstado(); break;
        case 'desarmar': document.getElementById('plano0')?.click(); emitirEstado(); break;
        case 'enquadrar':
          if (typeof encuadrarPose === 'function') encuadrarPose();
          else if (typeof encuadrar === 'function') encuadrar();
          if (typeof redimensionar === 'function') redimensionar();
          if (typeof dibujarPlano === 'function') dibujarPlano();
          aplicarEstiloCena();
          break;
        case 'set-espessura': {
          const mm = parseFloat(d.mm);
          if (isFinite(mm) && mm > 0) {
            const gEl = document.getElementById('grosorEd');
            if (gEl) { gEl.value = String(Math.round(mm * 100) / 100); gEl.dispatchEvent(new Event('change', { bubbles: true })); }
            else if (typeof PAR !== 'undefined' && PAR) {
              if (PAR.entradas.indexOf('_d') < 0) PAR.entradas.push('_d');
              _aplicar('_d', mm);
              if (typeof recalcular === 'function') recalcular(_entradas);
            }
            setTimeout(() => { aplicarEstiloCena(); emitirEstado(); }, 180);
          }
          break;
        }
        case 'toggle-panel': {
          document.body.classList.toggle('panel-oculto', !d.aberto);
          window.dispatchEvent(new Event('resize'));
          setTimeout(() => { try { typeof encuadrarPose === 'function' ? encuadrarPose() : encuadrar(); aplicarEstiloCena(); } catch {} }, 180);
          break;
        }
        case 'extrair-dieline': {
          const resumo = listaPecasResumo();
          let alvos;
          if (d.pecas === 'unicas') alvos = resumo.filter(p => !p.duplicada).map(p => p.index);
          else if (d.pecas === 'todas') alvos = resumo.map(p => p.index);
          else {
            const pInp = document.getElementById('pieza');
            alvos = [d.index != null ? +d.index : (pInp ? +pInp.value : 0)];
          }
          const extraidas = alvos.map(idx => extrairPecaMm(idx)).filter(Boolean);
          window.parent?.postMessage({
            tipo: 'primacor-vis-dieline',
            destino: d.destino || 'imposicao',
            titulo: (typeof D !== 'undefined' && D.titulo) || document.title,
            pecas: extraidas
          }, '*');
          break;
        }
      }
    } catch (err) {
      window.parent?.postMessage({ tipo: 'primacor-vis-erro', msg: err?.message || String(err) }, '*');
    }
  });

  function iniciarPonte() {
    window._cotasVisibles = false;
    aplicarEstiloCena();
    montarTabelaPT();
    if (typeof window.recalcular === 'function' && !window.recalcular.__primacorHook) {
      const origRec = window.recalcular;
      window.recalcular = function () {
        const r = origRec.apply(this, arguments);
        setTimeout(() => { aplicarEstiloCena(); emitirEstado(); }, 40);
        return r;
      };
      window.recalcular.__primacorHook = true;
    }
    const rEl = document.getElementById('t');
    if (rEl) rEl.addEventListener('input', () => emitirEstado());
    emitirPronto();
    setTimeout(() => { aplicarEstiloCena(); montarTabelaPT(); emitirPronto(); }, 450);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(iniciarPonte, 120));
  else setTimeout(iniciarPonte, 120);
})();
