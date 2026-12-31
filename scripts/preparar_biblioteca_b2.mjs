#!/usr/bin/env node
/**
 * Lote A: Prepara os arquivos sanitizados (100% marca neutra, PT-BR) da biblioteca externa
 * para publicação no Backblaze B2 sem duplicar os ~1,05 GB de cajas/thumbs no OneDrive.
 *
 * Uso: node scripts/preparar_biblioteca_b2.mjs [caminho_sitebaixado]
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const SRC = process.argv[2] || 'C:\\Users\\Preimpressao-Primaco\\OneDrive - PRIMACOR GRAFICA E EDITORA LTDA\\Documents\\sitebaixado';
const OUT = path.join(REPO, 'tmp_b2_sanitizado');

/* Tradução completa PT-BR + neutralização de todos os 131 nós de categoria */
const CAT_PT = {
  'Library Of Packaging Designs': 'Embalagens',
  'Library Of Displays': 'Displays POP/POS',
  'Corrugated Packaging': 'Papelão Ondulado',
  'Folding Carton': 'Cartão Dobrável',
  'PVC Packaging': 'PVC',
  'Grey Board Boxes': 'Cartão Rígido',
  'Corrugated Structures': 'Estruturas em Ondulado',
  'ICB Structures': 'Estruturas ICB',
  'ECMA': 'Padrão ECMA',
  'FEFCO': 'Padrão FEFCO',
  'FEFCO 0800 Retail and E-commerce Packaging': 'FEFCO 0800 Varejo e E-commerce',
  'Engview': 'Estruturas Paramétricas',
  'Paired Designs': 'Conjuntos Pareados',
  '0100 Commercial Sheets': '0100 Chapas Comerciais',
  '0200 Slotted Containers': '0200 Caixas Normais (Abas)',
  '0300 Telescope-type Boxes': '0300 Caixas Telescópicas (Tampa e Fundo)',
  '0400 Folder-type Boxes&Trays': '0400 Caixas Envoltórias e Bandejas',
  '0500 Slide-type Boxes': '0500 Caixas Deslizantes (Luva/Gaveta)',
  '0600 Rigid-type Boxes': '0600 Caixas Rígidas (2 peças + corpo)',
  '0700 Self-erecting Boxes&Trays': '0700 Caixas e Bandejas Automontáveis',
  '0800 Retail and E-commerce Packaging': '0800 Varejo e E-commerce',
  '0900 Interior Forms': '0900 Berços, Divisórias e Calços',
  'A - Long Seam Rectangular': 'A — Retangulares Colagem Longa',
  'B - Short Seam Rectangular': 'B — Retangulares Colagem Curta',
  'C - Long Seam Non-Rectangular': 'C — Não Retangulares Colagem Longa',
  'D - Short-Long Seam Non-Rectangular': 'D — Não Retangulares Colagem Mista',
  'E - Product-Integrated Cartons': 'E — Cartuchos Integrados ao Produto',
  'F - Other Folding Cartons': 'F — Outros Cartuchos Dobráveis',
  'X - Auxiliary Devices': 'X — Acessórios e Dispositivos Auxiliares',
  'EVC1 Glued Boxes': 'C1 — Caixas Coladas',
  'EVC11 Rectangular': 'C11 — Retangulares',
  'EVC110 Tuck Lock - Snap Lock': 'C110 — Tampa Encaixe / Fundo Trava',
  'EVC111 Tuck Lock - Crash Lock': 'C111 — Tampa Encaixe / Fundo Automático',
  'EVC112 Carrying Handle': 'C112 — Com Alça de Transporte',
  'EVC113 With Dividers': 'C113 — Com Divisórias',
  'EVC119 Misc': 'C119 — Diversas',
  'EVC12 Irregular Boxes': 'C12 — Caixas Irregulares',
  'EVC18 Octagonal': 'C18 — Octogonais',
  'EVC2 Non-Glued Boxes': 'C2 — Caixas Não Coladas (Encaixe)',
  'EVC21 Rectangular': 'C21 — Retangulares',
  'EVC22 Irregular Boxes': 'C22 — Irregulares',
  'EVC3 Glued Trays': 'C3 — Bandejas Coladas',
  'EVC4 Non-Glued Trays': 'C4 — Bandejas Não Coladas',
  'EVC41 Rectangular': 'C41 — Retangulares',
  'EVC410 Trays without Lid': 'C410 — Bandejas sem Tampa',
  'EVC411 Trays with Lids': 'C411 — Bandejas com Tampa',
  'EVC412 Body and Lid': 'C412 — Base e Tampa',
  'EVC413 Tray with Carrying Handle': 'C413 — Bandeja com Alça',
  'EVC46 Hexagonal': 'C46 — Hexagonais',
  'EVC48 Octagonal': 'C48 — Octogonais',
  'EVC5 File Holders': 'C5 — Porta-arquivos / Pastas',
  'EVC6 Displays': 'C6 — Displays',
  'EVC61 Counter Displays': 'C61 — Displays de Balcão',
  'EVC62 Floor Displays': 'C62 — Displays de Chão',
  'EVC620 Shelf Displays': 'C620 — Displays com Prateleiras',
  'EVC621 Cell Displays': 'C621 — Displays com Nichos',
  'EVC622 Step Displays': 'C622 — Displays em Degraus',
  'EVC623 Balcony Displays': 'C623 — Displays com Bandejas Salientes',
  'EVC628 Walls': 'C628 — Paredes / Fundos',
  'EVC629 Misc': 'C629 — Displays Diversos',
  'EVC7 Inserts': 'C7 — Berços e Divisórias',
  'EVC8 Furniture': 'C8 — Móveis em Ondulado',
  'EVC9 Misc': 'C9 — Estruturas Diversas',
  'EVC91 Product-Holding Structures': 'C91 — Suportes para Produto',
  'EVC92 Recycle Bins': 'C92 — Coletores / Lixeiras',
  'EVC99 Misc': 'C99 — Outros Modelos',
  'EVF1 Glued Boxes': 'F1 — Cartuchos Colados',
  'EVF11 Rectangular': 'F11 — Retangulares',
  'EVF110 Tuck Lock - Tuck Lock': 'F110 — Tampa Encaixe / Fundo Encaixe',
  'EVF111 Tuck Lock - Snap Lock': 'F111 — Tampa Encaixe / Fundo Trava',
  'EVF112 Tuck Lock - Crash Lock': 'F112 — Tampa Encaixe / Fundo Automático',
  'EVF114 Semi Auto Lock': 'F114 — Fundo Semiautomático',
  'EVF116 Glued Panels - Glued Panels': 'F116 — Abas Coladas',
  'EVF117 Carrying Handle': 'F117 — Com Alça de Transporte',
  'EVF119 Misc': 'F119 — Diversos',
  'EVF12 Irregular Boxes': 'F12 — Caixas Irregulares',
  'EVF13 Triangular': 'F13 — Triangulares',
  'EVF14 Pyramids': 'F14 — Pirâmides',
  'EVF15 Pentagonal': 'F15 — Pentagonais',
  'EVF16 Hexagonal': 'F16 — Hexagonais',
  'EVF160 Tuck Lock - Tuck Lock': 'F160 — Tampa Encaixe / Fundo Encaixe',
  'EVF161 Tuck Lock - Snap Lock': 'F161 — Tampa Encaixe / Fundo Trava',
  'EVF162 Tuck Lock - Crash Lock': 'F162 — Tampa Encaixe / Fundo Automático',
  'EVF164 Semi Auto Lock': 'F164 — Fundo Semiautomático',
  'EVF165 Glued Panels - Glued Panels': 'F165 — Abas Coladas',
  'EVF18 Octagonal': 'F18 — Octogonais',
  'EVF2 Non-Glued Boxes': 'F2 — Caixas Não Coladas',
  'EVF21 Rectangular': 'F21 — Retangulares',
  'EVF22 Irregular Boxes': 'F22 — Irregulares',
  'EVF23 Carrying Handle': 'F23 — Com Alça',
  'EVF24 Pyramids': 'F24 — Pirâmides',
  'EVF3 Glued Trays': 'F3 — Bandejas Coladas',
  'EVF31 Rectangular': 'F31 — Retangulares',
  'EVF310 Locking Tray with Glued Panels': 'F310 — Bandeja Travada com Abas Coladas',
  'EVF311 Collapsible Trays': 'F311 — Bandejas Dobráveis',
  'EVF312 Buffer Wall Trays': 'F312 — Bandejas com Parede Dupla',
  'EVF313 Tray with Hinged Lid': 'F313 — Bandeja com Tampa Articulada',
  'EVF319 Misc': 'F319 — Diversas',
  'EVF33 Triangular': 'F33 — Triangulares',
  'EVF339 Misc': 'F339 — Diversas',
  'EVF36 Hexagonal': 'F36 — Hexagonais',
  'EVF4 Non-Glued Trays': 'F4 — Bandejas Não Coladas',
  'EVF41 Rectangular': 'F41 — Retangulares',
  'EVF410 Tray': 'F410 — Bandeja Simples',
  'EVF411 Tray with Hinged Lid': 'F411 — Bandeja com Tampa Articulada',
  'EVF412 Buffer Wall Trays': 'F412 — Bandejas com Parede Dupla',
  'EVF46 Hexagonal': 'F46 — Hexagonais',
  'EVF48 Octagonal': 'F48 — Octogonais',
  'EVF5 Files and File Holders': 'F5 — Pastas e Porta-arquivos',
  'EVF51 Files': 'F51 — Pastas',
  'EVF52 File Holders': 'F52 — Porta-arquivos',
  'EVF6 Displays': 'F6 — Displays',
  'EVF61 Counter Displays': 'F61 — Displays de Balcão',
  'EVF7 Inserts': 'F7 — Berços e Divisórias',
  'EVF9 Misc': 'F9 — Diversos',
  'EVF90 CD Sleeves': 'F90 — Capas CD/DVD / Mídia',
  'EVF91 Envelopes and Slipcases': 'F91 — Envelopes e Luvas',
  'EVF92 Labels': 'F92 — Etiquetas e Rótulos',
  'EVF93 Paper Bags': 'F93 — Sacolas de Papel',
  'EVF94 Frames': 'F94 — Molduras',
  'EVF95 Platonic Solids': 'F95 — Sólidos Geométricos',
  'EVF99 Misc': 'F99 — Outros Modelos',
  'EVP1 Rectangular': 'P1 — Retangulares',
  'EVP11 Greenleaf': 'P11 — Trava Automática',
  'EVP12 Tuck Lock': 'P12 — Tampa Encaixe',
  'EVP2 Irregular': 'P2 — Irregulares',
  'ICB1 Displays': 'ICB1 — Displays',
  'ICB10 Floor Displays': 'ICB10 — Displays de Chão',
  'ICB11 Standees': 'ICB11 — Totens e Standees',
  'ICB2 Furniture': 'ICB2 — Móveis Promocionais',
  'ICB4 Walls': 'ICB4 — Paredes e Painéis'
};

function limparCodigo(s) {
  return String(s || '').replace(/\bEV([CFP])(\d+)/g, '$1$2');
}

function sanitizarCatalogo() {
  const bruto = JSON.parse(fs.readFileSync(path.join(SRC, 'data', 'catalogo.json'), 'utf8'));
  const faltandoCat = new Set();
  const out = bruto.map(item => {
    const fOrig = item.f || [];
    const f = fOrig.map(node => {
      if (CAT_PT[node]) return CAT_PT[node];
      faltandoCat.add(node);
      return node.replace(/\bEngview\b/gi, 'Estruturas Paramétricas').replace(/\bEV([CFP])/g, '$1');
    });
    const lib = fOrig[0] === 'Library Of Displays' ? 'disp' : 'emb';
    const reg = {
      id: item.id,
      c: limparCodigo(item.c),
      n: limparCodigo(item.n),
      lib,
      f,
      w: item.w,
      h: item.h,
      s: item.s,
      t: item.t,
      pz: item.pz || 1
    };
    if (Array.isArray(item.pzs) && item.pzs.length) {
      reg.pzs = item.pzs.map(p => [limparCodigo(p[0]), p[1], p[2], p[3]]);
    }
    return reg;
  });

  if (faltandoCat.size) {
    console.warn('Categorias sem tradução explícita:', [...faltandoCat]);
  }
  const dest = path.join(OUT, 'data', 'catalogo-primacor.json');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, JSON.stringify(out));
  return { total: out.length, bytes: fs.statSync(dest).size, faltando: [...faltandoCat] };
}

function sanitizarVisor() {
  let js = fs.readFileSync(path.join(SRC, 'comun', 'visor.js'), 'utf8');

  /* Remove bloco legado de inserto local (localhost:8021) */
  const idxInserto = js.indexOf("// --- + INSERTO:");
  if (idxInserto >= 0) {
    const idxFim = js.indexOf("if (PAR.grupos_lista)", idxInserto);
    /* Substituímos apenas a chamada localhost:8021 caso exista */
    js = js.replace(/http:\/\/localhost:\d+/g, '');
  }

  /* Desabilita marca d'água terceirizada e limpa strings de UI visíveis */
  js = js
    .replace(/'cajasperu'/g, "'primacor'")
    .replace(/\bcon el motor de EngView/gi, 'com o motor paramétrico')
    .replace(/\bEngView\b/gi, 'paramétrico')
    .replace(/guion leído del \.evd/g, 'roteiro paramétrico')
    .replace(/medidas y formulas leidas del \.evd/g, 'Medidas e fórmulas paramétricas')
    .replace(/EVC61045/g, 'C61045')
    .replace(/EVP11019/g, 'P11019')
    .replace(/verDerivadosEVD/g, 'verDerivadosCad')
    .replace(/cotasVisiblesEVD/g, 'cotasVisiblesCad')
    .replace(/vistaEVD/g, 'vistaCad')
    /* Evita 404 e malha 3D preta quando texturas ../materiales/ não existem no host estático */
    .replace(/if\s*\(\s*!c\s*\|\|\s*!c\.tex_uri\s*\)\s*return null;/g, "if (!c || !c.tex_uri || /materiales\\//i.test(c.tex_uri)) return null;")
    .replace(/if\s*\(\s*pieza\s*&&\s*pieza\.textura\s*&&\s*pieza\.textura_clase\s*===\s*'color'\s*\)/g, "if (pieza && pieza.textura && !/materiales\\//i.test(pieza.textura) && pieza.textura_clase === 'color')")
    .replace(/if\s*\(\s*!t\s*\|\|\s*!t\.url\s*\)\s*return null;/g, "if (!t || !t.url || /materiales\\//i.test(t.url)) return null;")
    .replace(/function materialEVDcara\(c, uvPulg, opc\) \{[\s\S]*?return new THREE\.MeshStandardMaterial\(p\);\n\}/, `function materialEVDcara(c, uvPulg, opc) {
  opc = opc || {};
  const texOk = u => !!(u && !/materiales\\//i.test(u));
  const temTex = !!(c.textura && texOk(c.textura.url) && !opc.sinMapas);
  const temBump = !!(c.bump && texOk(c.bump.url) && !opc.sinMapas);
  const temOrm = !!(c.orm && texOk(c.orm.url) && !opc.sinMapas);
  const p = { color: new THREE.Color(c.rgb[0] / 255, c.rgb[1] / 255, c.rgb[2] / 255), roughness: c.rugosidad, metalness: c.metal || 0,
              side: THREE.DoubleSide, envMap: entornoCarton(), envMapIntensity: opc.env != null ? opc.env : 0.45 };
  if (!temTex) p.color.convertSRGBToLinear();
  if (opc.colorVertice) p.vertexColors = true;
  if (temTex) p.map = texEVD(c.textura, uvPulg, true, opc.tile);
  if (temBump) {
    const tb = texEVD(c.bump, uvPulg);
    if (tb) {
      if (c.bump.tipo_visual === 3) { p.normalMap = tb; p.normalScale = new THREE.Vector2(c.relieve, c.relieve); }
      else { p.bumpMap = tb; p.bumpScale = c.relieve * 0.02; }
    }
  }
  if (temOrm) { const to = texEVD(c.orm, uvPulg); if (to) { p.roughnessMap = to; p.metalnessMap = to; p.roughness = 1; p.metalness = 1; } }
  if (c.opacidad != null && c.opacidad < 1) { p.transparent = true; p.opacity = c.opacidad; p.depthWrite = false; }
  return new THREE.MeshStandardMaterial(p);
}`);

  /* Remove comentários // e /* *\/ com nomes de terceiros/autores mantendo código intacto */
  js = js.split('\n').map(linha => {
    const idxCom = linha.indexOf('//');
    if (idxCom >= 0) {
      const pre = linha.slice(0, idxCom);
      const com = linha.slice(idxCom);
      /* Evita cortar URLs http:// ou https:// */
      if (!/https?:$/.test(pre) && /(engview|frank|\bevd\b|pacdora|cajasperu|cockpit|signa|heidelberg|artios|esko)/i.test(com)) {
        return pre.trimEnd();
      }
    }
    return linha;
  }).join('\n');

  /* Carrega ponte-primacor.js automaticamente no mesmo diretório de visor.js */
  js += `\n;(function(){
  if (window.__PRIMACOR_PONTE_LOADER__) return;
  window.__PRIMACOR_PONTE_LOADER__ = true;
  try {
    var src = (document.currentScript && document.currentScript.src) || '../comun/visor.js';
    var urlPonte = src.replace(/visor\\.js(\\?.*)?$/, 'ponte-primacor.js');
    var s = document.createElement('script');
    s.src = urlPonte;
    document.head.appendChild(s);
  } catch (e) {}
})();\n`;

  const destVisor = path.join(OUT, 'comun', 'visor.js');
  const destPonte = path.join(OUT, 'comun', 'ponte-primacor.js');
  fs.mkdirSync(path.dirname(destVisor), { recursive: true });
  fs.writeFileSync(destVisor, js, 'utf8');
  fs.copyFileSync(path.join(REPO, 'scripts', 'ponte-primacor.js'), destPonte);

  return {
    visorBytes: fs.statSync(destVisor).size,
    ponteBytes: fs.statSync(destPonte).size
  };
}

const rCat = sanitizarCatalogo();
const rVis = sanitizarVisor();
console.log('Sanitização Lote A concluída:', { rCat, rVis });
