/* Motor de Exportação PDF Vetorial (pdf-lib, MIT) + Preflight + JDF básico.
   Precisão industrial em ponto flutuante (float64): 1 mm = 2.834645669291339 pt.
   NOTA HONESTA:
   - Gera PDF vetorial incorporando PDFs originais como Form XObjects (zero rasterização),
     marcas técnicas reais em /Separation /All (Registration) e facas em Spot Colors nomeadas
     com ExtGState Overprint (/OP true /op true /OPM 1).
   - Certificação PDF/X-4 final (OutputIntent ICC), trapping e conferência profunda de
     transparências/overprint permanecem sob validação no Prinect Cockpit / RIP. */
const ExportPDF = (() => {
  const MM_TO_PT = 2.834645669291339;
  const PT_TO_MM = 1 / MM_TO_PT;
  const fmtPt = n => (+n).toFixed(4);
  const sanitizeAscii = s => String(s || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const xmlEsc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* Registra /Separation /<nome> /DeviceCMYK com FunctionType 2 (C0=[0 0 0 0], C1=cmyk) */
  function criarSeparationRef(pdfDoc, spotNome, cmykFallback) {
    const { PDFName, PDFNumber } = PDFLib;
    const ctx = pdfDoc.context;
    const tintFn = ctx.obj({
      FunctionType: PDFNumber.of(2),
      Domain: ctx.obj([PDFNumber.of(0), PDFNumber.of(1)]),
      C0: ctx.obj([PDFNumber.of(0), PDFNumber.of(0), PDFNumber.of(0), PDFNumber.of(0)]),
      C1: ctx.obj(cmykFallback.map(v => PDFNumber.of(+v))),
      N: PDFNumber.of(1)
    });
    const csArr = ctx.obj([
      PDFName.of('Separation'),
      PDFName.of(spotNome),
      PDFName.of('DeviceCMYK'),
      ctx.register(tintFn)
    ]);
    return ctx.register(csArr);
  }

  /* Registra /ExtGState com Overprint stroke+fill real (/OP true /op true /OPM 1) */
  function criarOverprintGStateRef(pdfDoc, op = true, opm = 1) {
    const { PDFName, PDFBool, PDFNumber } = PDFLib;
    const ctx = pdfDoc.context;
    const b = op ? PDFBool.True : PDFBool.False;
    const gs = ctx.obj({
      Type: PDFName.of('ExtGState'),
      OP: b,
      op: b,
      OPM: PDFNumber.of(opm)
    });
    return ctx.register(gs);
  }

  /* Adiciona Stream de operadores brutos (PDFOperator via RawStream) diretamente ao /Contents da página */
  function anexarRawStream(page, comandos) {
    const { PDFName } = PDFLib;
    const ctx = page.doc.context;
    const conteudo = comandos.join('\n') + '\n';
    const stream = ctx.flateStream(conteudo);
    const ref = ctx.register(stream);
    const node = page.node;
    const existing = node.get(PDFName.of('Contents'));
    if (!existing) {
      node.set(PDFName.of('Contents'), ref);
    } else if (existing.constructor?.name === 'PDFArray' || typeof existing.push === 'function') {
      existing.push(ref);
    } else {
      const arr = ctx.obj([existing, ref]);
      node.set(PDFName.of('Contents'), arr);
    }
  }

  /* Registra entrada em /Resources/<subDict> da página */
  function registrarResource(page, subDictName, key, ref) {
    const { PDFName, PDFDict } = PDFLib;
    const ctx = page.doc.context;
    let res = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
    if (!res) {
      res = ctx.obj({});
      page.node.set(PDFName.of('Resources'), res);
    }
    let sub = res.lookupMaybe(PDFName.of(subDictName), PDFDict);
    if (!sub) {
      sub = ctx.obj({});
      res.set(PDFName.of(subDictName), sub);
    }
    sub.set(PDFName.of(key), ref);
  }

  /* Constrói matriz [a b c d e f] em pt para posicionar um Form XObject rotacionado 0/90/180/270
     em concordância exata com Imposicao.rotPt() (Y para baixo -> PDF Y para cima). */
  function matrizPosePdf(pose, w0Mm, h0Mm, sheetHMm, scaleX = 1, scaleY = 1) {
    const H = sheetHMm * MM_TO_PT;
    const px = pose.x * MM_TO_PT;
    const py = pose.y * MM_TO_PT;
    const w0 = w0Mm * MM_TO_PT;
    const h0 = h0Mm * MM_TO_PT;
    const ang = pose.s.ang || 0;
    if (ang === 90) return [0, -scaleX, scaleY, 0, px, H - py];
    if (ang === 180) return [-scaleX, 0, 0, -scaleY, px + w0, H - py];
    if (ang === 270) return [0, scaleX, -scaleY, 0, px + h0, H - py - w0];
    return [scaleX, 0, 0, scaleY, px, H - py - h0];
  }

  /* Preflight automático pré-imposição (honesto e determinístico) */
  function preflight(ctx = {}) {
    const itens = [];
    const cfg = ctx.cfg || {};
    const poses = ctx.poses || [];
    const add = (tipo, titulo, detalhe) => itens.push({ tipo, titulo, detalhe });

    if (!poses.length) {
      add('erro', 'Nenhuma pose na folha', 'Ajuste o formato da folha ou a calha para caber ao menos 1 peça.');
    }

    /* Máquina / limites de formato */
    if (ctx.maquina) {
      const m = ctx.maquina;
      const wMin = Math.min(cfg.sheetW, cfg.sheetH), wMax = Math.max(cfg.sheetW, cfg.sheetH);
      const mMin = Math.min(m.minW, m.minH), mMax = Math.max(m.maxW, m.maxH);
      if (wMax > mMax + 0.1 || wMin > Math.min(m.maxW, m.maxH) + 0.1) {
        add('erro', 'Folha acima do máximo da máquina', `Folha ${cfg.sheetW}×${cfg.sheetH} mm excede ${m.nome} (máx ${m.maxW}×${m.maxH} mm).`);
      } else if (wMin < mMin - 0.1) {
        add('aviso', 'Folha abaixo do mínimo da máquina', `Folha ${cfg.sheetW}×${cfg.sheetH} mm abaixo de ${m.nome} (mín ${m.minW}×${m.minH} mm).`);
      } else {
        add('ok', 'Formato compatível com a máquina', `${m.nome} (${m.minW}–${m.maxW} mm).`);
      }
    }

    /* Pinça, margens e colisão entre poses */
    if (poses.length) {
      let foraMargem = 0;
      for (const p of poses) {
        if (p.x < (cfg.margL || 0) - 0.15 || p.x + p.s.w > cfg.sheetW - (cfg.margR || 0) + 0.15 ||
            p.y < (cfg.margT || 0) - 0.15 || p.y + p.s.h > cfg.sheetH - (cfg.gripper || 0) + 0.15) {
          foraMargem++;
        }
      }
      if (foraMargem > 0) add('erro', 'Poses invadindo pinça/margem', `${foraMargem} pose(s) ultrapassam a área útil da folha.`);
      else add('ok', 'Pinça e margens respeitadas', `Todas as ${poses.length} pose(s) dentro da área útil.`);

      if (typeof Imposicao !== 'undefined' && Imposicao.shapesCollide) {
        let colisoes = 0;
        const gapTol = Math.max(0, (cfg.gap || 0) - 0.1);
        for (let i = 0; i < poses.length && colisoes === 0; i++) {
          for (let j = i + 1; j < poses.length; j++) {
            if (Imposicao.shapesCollide(poses[i].s, poses[i].x, poses[i].y, poses[j].s, poses[j].x, poses[j].y, gapTol)) {
              colisoes++;
              break;
            }
          }
        }
        if (colisoes > 0) add('erro', 'Colisão detectada entre poses', 'Há sobreposição ou invasão de calha entre facas vizinhas.');
      }
    }

    /* Tipo de arte (Form XObject vetorial vs Raster vs Sem arte) */
    const temPdfArte = !!(ctx.pdfArteBytes && ctx.pdfArteBytes.length > 0);
    const temRaster = !temPdfArte && !!ctx.rasterDataUrl;
    if (temPdfArte) {
      add('ok', 'Arte em PDF vetorial (Form XObject)', 'Será incorporada sem rasterização preservando vetores, CMYK, Spot e fontes.');
    } else if (temRaster) {
      add('aviso', 'Arte rasterizada (PNG/JPG)', 'Não é PDF vetorial — será embutida como imagem raster (confira resolução e cores RGB/CMYK no Cockpit).');
    } else {
      add('aviso', 'Sem arte externa anexada', 'O PDF sairá com facas em Spot Color e marcas Registration /All (sem grafismo).');
    }

    /* Boxes / Sangria */
    const boxes = ctx.pdfBoxes || null;
    if (boxes) {
      if (!boxes.trimBox) {
        add('aviso', 'TrimBox ausente no PDF de origem', 'Defina o TrimBox no arquivo final antes de gravar chapa.');
      }
      if (!boxes.bleedBox) {
        add('aviso', 'BleedBox ausente no PDF de origem', 'Sangria não declarada no BleedBox — confira visualmente no Prinect Cockpit.');
      } else if (boxes.trimBox) {
        const minS = Math.min(
          boxes.trimBox.x - boxes.bleedBox.x,
          boxes.bleedBox.x + boxes.bleedBox.w - (boxes.trimBox.x + boxes.trimBox.w),
          boxes.trimBox.y - boxes.bleedBox.y,
          boxes.bleedBox.y + boxes.bleedBox.h - (boxes.trimBox.y + boxes.trimBox.h)
        );
        if (minS < 2.0) add('aviso', `Sangria insuficiente (${minS.toFixed(1)} mm)`, 'Recomendado mínimo de 2–3 mm além do TrimBox.');
        else add('ok', `Sangria declarada (${minS.toFixed(1)} mm)`, 'BleedBox cobre adequadamente o TrimBox.');
      }
    } else if (ctx.comSangria === false) {
      add('aviso', 'Exportação sem sangria selecionada', 'Ative "Sangria" para liberar os 3 mm além da linha de corte.');
    }

    /* Lembrete honesto sobre RGB / transparências / PDF/X-4 */
    if (ctx.temRgbDetectado) {
      add('aviso', 'Objetos RGB detectados', 'Converta cores imprimíveis para CMYK/Pantone antes da separação final.');
    }
    add('aviso', 'Validação final PDF/X-4 no Prinect Cockpit', 'O motor preserva Form XObjects, marcas /Separation /All e facas Spot com Overprint (/OP /op /OPM 1). Certificação OutputIntent ICC, trapping e transparências devem ser conferidos no Cockpit.');

    const erros = itens.filter(i => i.tipo === 'erro').length;
    const avisos = itens.filter(i => i.tipo === 'aviso').length;
    const nivel = erros > 0 ? 'erro' : avisos > 0 ? 'aviso' : 'ok';
    return {
      nivel, erros, avisos, itens,
      resumo: erros ? `${erros} erro(s), ${avisos} aviso(s)` : `${avisos} aviso(s) · pronto para conferência`
    };
  }

  /* Gera PDF vetorial completo (Uint8Array) */
  async function gerar(ctx = {}) {
    if (typeof PDFLib === 'undefined') throw new Error('Biblioteca pdf-lib não carregada.');
    const { PDFDocument, StandardFonts, PDFName } = PDFLib;
    const cfg = ctx.cfg;
    if (!cfg || !(cfg.sheetW > 0 && cfg.sheetH > 0)) throw new Error('Dimensões de folha inválidas.');

    const Wpt = cfg.sheetW * MM_TO_PT;
    const Hpt = cfg.sheetH * MM_TO_PT;
    const mLpt = (cfg.margL || 0) * MM_TO_PT;
    const mRpt = (cfg.margR || 0) * MM_TO_PT;
    const mTpt = (cfg.margT || 0) * MM_TO_PT;
    const gPt = (cfg.gripper || 0) * MM_TO_PT;
    const bleedMm = ctx.bleedMm ?? 3;
    const bleedPt = bleedMm * MM_TO_PT;

    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(`${ctx.job || 'Imposicao'} — Primacor CAD 3D`);
    pdfDoc.setProducer('Primacor CAD 3D (pdf-lib MIT) — Form XObjects + /Separation /All');
    pdfDoc.setCreator('Primacor CAD 3D');

    const page = pdfDoc.addPage([Wpt, Hpt]);
    page.setMediaBox(0, 0, Wpt, Hpt);
    page.setTrimBox(mLpt, gPt, Math.max(1, Wpt - mLpt - mRpt), Math.max(1, Hpt - gPt - mTpt));
    const bx0 = Math.max(0, mLpt - bleedPt), by0 = Math.max(0, gPt - bleedPt);
    const bw = Math.min(Wpt - bx0, Math.max(1, Wpt - mLpt - mRpt + 2 * bleedPt));
    const bh = Math.min(Hpt - by0, Math.max(1, Hpt - gPt - mTpt + 2 * bleedPt));
    page.setBleedBox(bx0, by0, bw, bh);

    /* Fonte padrão Type1 para textos técnicos das marcas */
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontRef = font.ref;
    registrarResource(page, 'Font', 'F_TECH', fontRef);

    /* Registra ColorSpaces /Separation reais (/All + facas) */
    const mc = (typeof Marcas !== 'undefined') ? Marcas.configAtual() : { espessuraPt: 0.25, spots: {} };
    const spotsCfg = mc.spots || {};
    const spotDef = (k, nomePad, cmykPad, opm = 1, espPt = 0.4) => ({
      nome: spotsCfg[k]?.nome || nomePad,
      cmyk: spotsCfg[k]?.cmyk || cmykPad,
      overprint: spotsCfg[k]?.overprint !== false,
      opm: spotsCfg[k]?.opm ?? opm,
      espessuraPt: spotsCfg[k]?.espessuraPt ?? espPt,
      dash: spotsCfg[k]?.dash || null
    });

    const csAll = criarSeparationRef(pdfDoc, 'All', [1, 1, 1, 1]);
    registrarResource(page, 'ColorSpace', 'CS_All', csAll);

    const defCut = spotDef('cut', 'CORTE', [0, 1, 1, 0], 1, 0.5);
    const defCrease = spotDef('crease', 'VINCO', [1, 0.5, 0, 0], 1, 0.4);
    const defPerf = spotDef('perf', 'PICOTE', [0, 0.55, 1, 0], 1, 0.4);
    const defHalf = spotDef('halfcut', 'MEIO_CORTE', [0.15, 1, 0, 0], 1, 0.4);
    const defGlue = spotDef('glue', 'COLA', [0.9, 0.1, 0.1, 0], 1, 0.35);

    const csMap = {
      cut: ['CS_CORTE', defCut],
      crease: ['CS_VINCO', defCrease],
      perf: ['CS_PICOTE', defPerf],
      halfcut: ['CS_MEIO_CORTE', defHalf],
      glue: ['CS_COLA', defGlue]
    };
    for (const [k, [csKey, def]] of Object.entries(csMap)) {
      registrarResource(page, 'ColorSpace', csKey, criarSeparationRef(pdfDoc, def.nome, def.cmyk));
    }

    /* ExtGState com Overprint real (/OP true /op true /OPM 1) */
    const usarOverprint = ctx.overprint !== false;
    const gsOpRef = criarOverprintGStateRef(pdfDoc, usarOverprint, 1);
    registrarResource(page, 'ExtGState', 'GS_OP', gsOpRef);

    const poses = ctx.poses || [];
    const w0Mm = ctx.w0 || (poses[0]?.s?.w ?? 100);
    const h0Mm = ctx.h0 || (poses[0]?.s?.h ?? 100);
    const comSangria = ctx.comSangria !== false;
    const comandosArte = [];
    let modoArte = 'nenhuma';

    /* 1. Incorporação vetorial real (Form XObject via embedPdf) ou fallback raster honesto */
    if (ctx.pdfArteBytes && ctx.pdfArteBytes.length > 0 && poses.length) {
      const pagIdx = Math.max(0, (ctx.pdfPagina || 1) - 1);
      const [embedded] = await pdfDoc.embedPdf(ctx.pdfArteBytes, [pagIdx]);
      const xKey = 'XO_ARTE';
      registrarResource(page, 'XObject', xKey, embedded.ref);
      const sx = (embedded.width > 0) ? (w0Mm * MM_TO_PT) / embedded.width : 1;
      const sy = (embedded.height > 0) ? (h0Mm * MM_TO_PT) / embedded.height : 1;
      for (const pose of poses) {
        const m = matrizPosePdf(pose, w0Mm, h0Mm, cfg.sheetH, sx, sy);
        comandosArte.push('q');
        if (!comSangria) {
          const rx = pose.x * MM_TO_PT, ry = (cfg.sheetH - pose.y - pose.s.h) * MM_TO_PT;
          comandosArte.push(`${fmtPt(rx)} ${fmtPt(ry)} ${fmtPt(pose.s.w * MM_TO_PT)} ${fmtPt(pose.s.h * MM_TO_PT)} re W n`);
        }
        comandosArte.push(`${m.map(fmtPt).join(' ')} cm`);
        comandosArte.push(`/${xKey} Do`);
        comandosArte.push('Q');
      }
      modoArte = 'form-xobject';
    } else if (ctx.rasterDataUrl && poses.length) {
      const isJpg = /^data:image\/jpe?g/i.test(ctx.rasterDataUrl);
      const imgObj = isJpg ? await pdfDoc.embedJpg(ctx.rasterDataUrl) : await pdfDoc.embedPng(ctx.rasterDataUrl);
      const xKey = 'IM_ARTE';
      registrarResource(page, 'XObject', xKey, imgObj.ref);
      const extraMm = comSangria ? bleedMm : 0;
      const rw = (w0Mm + 2 * extraMm) * MM_TO_PT;
      const rh = (h0Mm + 2 * extraMm) * MM_TO_PT;
      for (const pose of poses) {
        const m = matrizPosePdf(pose, w0Mm, h0Mm, cfg.sheetH, rw, rh);
        const shiftX = -extraMm * MM_TO_PT, shiftY = -extraMm * MM_TO_PT;
        comandosArte.push('q');
        comandosArte.push(`${m[0].toFixed(4)} ${m[1].toFixed(4)} ${m[2].toFixed(4)} ${m[3].toFixed(4)} ${fmtPt(m[4] + (pose.s.ang === 0 ? shiftX : pose.s.ang === 180 ? -shiftX : pose.s.ang === 90 ? shiftY : -shiftY))} ${fmtPt(m[5] + (pose.s.ang === 0 ? shiftY : pose.s.ang === 180 ? -shiftY : pose.s.ang === 90 ? -shiftX : shiftX))} cm`);
        comandosArte.push(`/${xKey} Do`);
        comandosArte.push('Q');
      }
      modoArte = 'raster';
    }

    if (comandosArte.length) anexarRawStream(page, comandosArte);

    /* 2. Camadas técnicas de faca em /Separation nomeado + Overprint real (/GS_OP gs) */
    if (ctx.incluirFacas !== false) {
      const cmdFaca = [];
      const desenharCamada = (lista, key) => {
        if (!lista || !lista.length) return;
        const [csKey, def] = csMap[key];
        cmdFaca.push('q');
        if (usarOverprint && def.overprint) cmdFaca.push('/GS_OP gs');
        cmdFaca.push(`/${csKey} CS 1 SCN`);
        cmdFaca.push(`${fmtPt(def.espessuraPt || 0.4)} w`);
        if (def.dash && def.dash.length) {
          cmdFaca.push(`[${def.dash.map(v => fmtPt(v * MM_TO_PT)).join(' ')}] 0 d`);
        } else {
          cmdFaca.push('[] 0 d');
        }
        for (const [a, b] of lista) {
          cmdFaca.push(`${fmtPt(a[0] * MM_TO_PT)} ${fmtPt((cfg.sheetH - a[1]) * MM_TO_PT)} m ${fmtPt(b[0] * MM_TO_PT)} ${fmtPt((cfg.sheetH - b[1]) * MM_TO_PT)} l S`);
        }
        cmdFaca.push('Q');
      };
      desenharCamada(ctx.cuts, 'cut');
      desenharCamada(ctx.creases, 'crease');
      desenharCamada(ctx.perfs, 'perf');
      desenharCamada(ctx.halfcuts, 'halfcut');
      desenharCamada(ctx.glues, 'glue');
      if (cmdFaca.length) anexarRawStream(page, cmdFaca);
    }

    /* 3. Marcas técnicas em /Separation /All (Registration) + barra de controle CMYK pura */
    if (ctx.incluirMarcas !== false && typeof Marcas !== 'undefined') {
      const mData = Marcas.gerar(cfg, {
        job: ctx.job || 'Projeto',
        lado: ctx.lado || 'F',
        tiragem: ctx.tiragem || 0,
        folhasTot: ctx.folhasTot || 0,
        data: ctx.data || new Date().toLocaleDateString('pt-BR')
      }, ctx.marcasOverride || null);

      const cmdM = ['q', '/CS_All CS 1 SCN', '/CS_All cs 1 scn', `${fmtPt(mData.espessuraPt)} w`];
      const yPdf = yMm => (cfg.sheetH - yMm) * MM_TO_PT;

      /* Linhas de corte/dobra da folha */
      for (const ln of mData.linhas) {
        cmdM.push(`${fmtPt(ln.a[0] * MM_TO_PT)} ${fmtPt(yPdf(ln.a[1]))} m ${fmtPt(ln.b[0] * MM_TO_PT)} ${fmtPt(yPdf(ln.b[1]))} l S`);
      }

      /* Cruzes de registro (círculo + retículo em /Separation /All) */
      for (const cr of mData.cruzes) {
        const cx = cr.cx * MM_TO_PT, cy = yPdf(cr.cy), h = (cr.sz / 2) * MM_TO_PT, r = cr.r * MM_TO_PT;
        const k = r * 0.5522847498;
        cmdM.push(`${fmtPt(cx - h)} ${fmtPt(cy)} m ${fmtPt(cx + h)} ${fmtPt(cy)} l S`);
        cmdM.push(`${fmtPt(cx)} ${fmtPt(cy - h)} m ${fmtPt(cx)} ${fmtPt(cy + h)} l S`);
        cmdM.push(`${fmtPt(cx + r)} ${fmtPt(cy)} m`);
        cmdM.push(`${fmtPt(cx + r)} ${fmtPt(cy + k)} ${fmtPt(cx + k)} ${fmtPt(cy + r)} ${fmtPt(cx)} ${fmtPt(cy + r)} c`);
        cmdM.push(`${fmtPt(cx - k)} ${fmtPt(cy + r)} ${fmtPt(cx - r)} ${fmtPt(cy + k)} ${fmtPt(cx - r)} ${fmtPt(cy)} c`);
        cmdM.push(`${fmtPt(cx - r)} ${fmtPt(cy - k)} ${fmtPt(cx - k)} ${fmtPt(cy - r)} ${fmtPt(cx)} ${fmtPt(cy - r)} c`);
        cmdM.push(`${fmtPt(cx + k)} ${fmtPt(cy - r)} ${fmtPt(cx + r)} ${fmtPt(cy - k)} ${fmtPt(cx + r)} ${fmtPt(cy)} c S`);
      }

      /* Mini bloco QR / ID em /Separation /All */
      for (const rq of mData.rectsAll) {
        cmdM.push(`${fmtPt(rq.x * MM_TO_PT)} ${fmtPt(yPdf(rq.y + rq.h))} ${fmtPt(rq.w * MM_TO_PT)} ${fmtPt(rq.h * MM_TO_PT)} re f`);
      }

      /* Textos técnicos em /Separation /All */
      for (const tx of mData.textos) {
        cmdM.push('BT', `/F_TECH ${fmtPt(tx.sizePt)} Tf`, `${fmtPt(tx.x * MM_TO_PT)} ${fmtPt(yPdf(tx.y))} Td`, `(${sanitizeAscii(tx.texto)}) Tj`, 'ET');
      }
      cmdM.push('Q');

      /* Barra de controle em CMYK puro (k op) — nunca RGB */
      if (mData.rectsCMYK.length) {
        cmdM.push('q');
        for (const rc of mData.rectsCMYK) {
          const [c, m, y, k] = rc.cmyk;
          cmdM.push(`${c.toFixed(3)} ${m.toFixed(3)} ${y.toFixed(3)} ${k.toFixed(3)} k`);
          cmdM.push(`${fmtPt(rc.x * MM_TO_PT)} ${fmtPt(yPdf(rc.y + rc.h))} ${fmtPt(rc.w * MM_TO_PT)} ${fmtPt(rc.h * MM_TO_PT)} re f`);
        }
        cmdM.push('Q');
      }

      anexarRawStream(page, cmdM);
    }

    const bytes = await pdfDoc.save({ useObjectStreams: false });
    return {
      bytes,
      modoArte,
      widthPt: Wpt,
      heightPt: Hpt,
      trimBoxPt: [mLpt, gPt, Wpt - mRpt, Hpt - mTpt],
      bleedBoxPt: [bx0, by0, bx0 + bw, by0 + bh]
    };
  }

  /* Template básico de JDF XML para teste em hotfolder do Prinect Cockpit */
  function gerarJDF(ctx = {}) {
    const cfg = ctx.cfg || { sheetW: 960, sheetH: 660, gripper: 12, margL: 5, margR: 5, margT: 5 };
    const Wpt = +(cfg.sheetW * MM_TO_PT).toFixed(4);
    const Hpt = +(cfg.sheetH * MM_TO_PT).toFixed(4);
    const jobId = String(ctx.jobId || ctx.job || 'PRIMACOR_JOB').replace(/[^A-Za-z0-9_-]/g, '_');
    const pdfNome = ctx.pdfFilename || `${jobId}.pdf`;
    const tiragem = Math.max(1, parseInt(ctx.tiragem, 10) || 1000);
    const folhas = Math.max(1, parseInt(ctx.folhasTot, 10) || 1);
    const lado = ctx.lado === 'V' ? 'Back' : 'Front';
    const ts = ctx.timestamp || new Date().toISOString();

    return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Template básico JDF para teste no hotfolder do Heidelberg Prinect Cockpit -->
<JDF xmlns="http://www.CIP4.org/JDFSchema_1_1" ID="jdf_${xmlEsc(jobId)}" JobID="${xmlEsc(jobId)}" DescriptiveName="${xmlEsc(ctx.job || 'Projeto Primacor')}" Status="Waiting" Type="Combined" Types="Imposition ConventionalPrinting" Version="1.4">
  <AuditPool>
    <Created AgentName="Primacor CAD 3D" AgentVersion="1.0" TimeStamp="${xmlEsc(ts)}"/>
  </AuditPool>
  <ResourcePool>
    <Media ID="res_media" Class="Consumable" DescriptiveName="${xmlEsc(ctx.papel || 'Cartao')}" Dimension="${Wpt} ${Hpt}" MediaType="Paper"${ctx.gramatura ? ` Weight="${Number(ctx.gramatura)}"` : ''}${ctx.espessuraMm ? ` Thickness="${+(Number(ctx.espessuraMm) * 1000).toFixed(1)}"` : ''}/>
    <RunList ID="res_runlist" Class="Parameter" NPage="1" Status="Available">
      <LayoutElement>
        <FileSpec URL="${xmlEsc(pdfNome)}" MimeType="application/pdf"/>
      </LayoutElement>
    </RunList>
    <Layout ID="res_layout" Class="Parameter" Name="${xmlEsc(ctx.estrategia || 'Imposicao')}" Status="Available">
      <Signature Name="Sig1">
        <Sheet Name="Sheet1" SurfaceContentsBox="0 0 ${Wpt} ${Hpt}">
          <Surface Side="${lado}"/>
        </Sheet>
      </Signature>
    </Layout>
    <Component ID="res_sheet_out" Class="Quantity" ComponentType="Sheet" Status="Unavailable"/>
  </ResourcePool>
  <ResourceLinkPool>
    <MediaLink rRef="res_media" Usage="Input" Amount="${folhas}"/>
    <RunListLink rRef="res_runlist" Usage="Input"/>
    <LayoutLink rRef="res_layout" Usage="Input"/>
    <ComponentLink rRef="res_sheet_out" Usage="Output" Amount="${folhas}"/>
  </ResourceLinkPool>
  <Comment>Tiragem solicitada: ${tiragem} un | Poses por folha: ${ctx.count || 0} | Folhas totais: ${folhas} | Pinça: ${cfg.gripper} mm | Maquina: ${xmlEsc(ctx.maquina || 'Manual')}</Comment>
</JDF>
`;
  }

  return { MM_TO_PT, PT_TO_MM, preflight, gerar, gerarJDF, _internal: { matrizPosePdf, criarSeparationRef, criarOverprintGStateRef } };
})();
