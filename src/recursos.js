/* Gerenciador de Recursos Parametrizados (folhas, máquinas, chapas, papéis).
   Lê os JSONs injetados pelo build.py (window.__PRIMACOR_RESOURCES__) e permite
   override/import/export via localStorage sem quebrar modo offline ou single-file. */
const Recursos = (() => {
  const STORAGE_KEY = 'primacor_resources_v1';
  const CHAVES = ['folhas', 'maquinas', 'chapas', 'papeis'];
  const CHAVES_OBJ = ['marcas', 'biblioteca'];

  const FOLHAS_FALLBACK = [
    { id: 'bb', nome: 'BB / B1 Brasil (660 × 960 mm)', w: 960, h: 660 },
    { id: 'b1', nome: 'B1 Cheio (700 × 1000 mm)', w: 1000, h: 700 },
    { id: '64x88', nome: 'Folha 640 × 880 mm', w: 880, h: 640 },
    { id: 'b2', nome: 'B2 / Meia Folha (500 × 700 mm)', w: 700, h: 500 },
    { id: 'mbb', nome: 'Meia BB (480 × 660 mm)', w: 660, h: 480 },
    { id: 'sra3p', nome: 'SRA3+ Digital (330 × 480 mm)', w: 480, h: 330 },
    { id: 'sra3', nome: 'SRA3 (320 × 450 mm)', w: 450, h: 320 },
    { id: 'b0', nome: 'B0 Cartonagem (1000 × 1400 mm)', w: 1400, h: 1000 },
    { id: 'ond', nome: 'Chapa Ondulado (800 × 1200 mm)', w: 1200, h: 800 },
    { id: 'custom', nome: 'Personalizado', w: 960, h: 660 }
  ];

  const clonar = o => JSON.parse(JSON.stringify(o));

  function basePadrao() {
    const inj = (typeof window !== 'undefined' && window.__PRIMACOR_RESOURCES__) || {};
    return {
      folhas: Array.isArray(inj.folhas) && inj.folhas.length ? clonar(inj.folhas) : clonar(FOLHAS_FALLBACK),
      maquinas: Array.isArray(inj.maquinas) ? clonar(inj.maquinas) : [],
      chapas: Array.isArray(inj.chapas) ? clonar(inj.chapas) : [],
      papeis: Array.isArray(inj.papeis) ? clonar(inj.papeis) : [],
      marcas: (inj.marcas && typeof inj.marcas === 'object') ? clonar(inj.marcas) : null,
      biblioteca: (inj.biblioteca && typeof inj.biblioteca === 'object') ? clonar(inj.biblioteca) : { baseUrl: '', catalogoPath: 'data/catalogo-primacor.json' }
    };
  }

  function validarLista(tipo, lista) {
    if (!Array.isArray(lista)) return false;
    return lista.every(item => item && typeof item.id === 'string' && item.id.trim() && typeof item.nome === 'string');
  }

  let estado = basePadrao();
  let customAtivo = false;

  function carregarStorage() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      let ok = false;
      for (const k of CHAVES) {
        if (parsed[k] !== undefined && validarLista(k, parsed[k])) {
          if (k === 'folhas' && !parsed.folhas.length) continue;
          estado[k] = parsed[k];
          ok = true;
        }
      }
      for (const ko of CHAVES_OBJ) {
        if (parsed[ko] && typeof parsed[ko] === 'object') {
          estado[ko] = parsed[ko];
          ok = true;
        }
      }
      customAtivo = ok;
    } catch {}
  }
  carregarStorage();

  function salvarStorage() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ versao: 1, ...estado }));
    } catch {}
  }

  return {
    CHAVES,
    STORAGE_KEY,
    listar: tipo => clonar(estado[tipo] || []),
    obter: (tipo, id) => {
      const it = (estado[tipo] || []).find(x => x.id === id);
      return it ? clonar(it) : null;
    },
    dados: () => clonar({ versao: 1, custom: customAtivo, ...estado }),
    isCustom: () => customAtivo,
    exportar: () => JSON.stringify({ versao: 1, ...estado }, null, 2),
    importar(jsonOuObj) {
      const obj = typeof jsonOuObj === 'string' ? JSON.parse(jsonOuObj) : jsonOuObj;
      if (!obj || typeof obj !== 'object') throw new Error('JSON de recursos inválido.');
      let alterados = 0;
      const novo = clonar(estado);
      for (const k of CHAVES) {
        if (obj[k] === undefined) continue;
        if (!validarLista(k, obj[k])) throw new Error(`Lista "${k}" inválida (cada item precisa de id e nome).`);
        if (k === 'folhas' && !obj.folhas.length) throw new Error('A lista "folhas" não pode ficar vazia.');
        novo[k] = clonar(obj[k]);
        alterados++;
      }
      for (const ko of CHAVES_OBJ) {
        if (obj[ko] && typeof obj[ko] === 'object') {
          novo[ko] = clonar(obj[ko]);
          alterados++;
        }
      }
      if (!alterados) throw new Error('Nenhuma seção reconhecida (use folhas, maquinas, chapas, papeis, marcas ou biblioteca).');
      estado = novo;
      customAtivo = true;
      salvarStorage();
      return { alterados, custom: true };
    },
    resetar() {
      estado = basePadrao();
      customAtivo = false;
      try { if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY); } catch {}
      return clonar(estado);
    }
  };
})();
