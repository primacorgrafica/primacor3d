# Checklist de Validação Pré-Impressão (Prinect Cockpit / RIP)

Use este checklist antes de liberar qualquer chapa ou arquivo imposto para gravação no CTP / impressão offset ou digital.

> [!NOTE]
> O motor **Exportar PDF Vetorial (Cockpit)** gera PDF vetorial incorporando PDFs originais como **Form XObjects** (`1 mm = 2,834645669 pt`), marcas técnicas reais em **`/Separation /All` (Registration)** e facas em **Spot Colors nomeadas com Overprint (`/OP true /op true /OPM 1`)**. A certificação final **PDF/X-4 (`OutputIntent` ICC)**, *trapping* e conferência profunda de transparências/*overprint* permanecem sob validação no **Prinect Cockpit**.

## 1. Geometria e Boxes do PDF
- [ ] **`MediaBox`**, **`TrimBox`** e **`BleedBox`** definidos corretamente (sem valores divergentes da OS).
- [ ] **Sangria mínima:** ≥ `3,0 mm` além do contorno de corte (`TrimBox`) em todas as bordas (ou conforme especificação da faca/máquina).
- [ ] **Escala real 1:1** (100%) — confira uma cota conhecida em milímetros no Acrobat / Prinect PDF Toolbox.
- [ ] **Pinça e contra-pinça** respeitadas conforme a impressora selecionada (nenhum grafismo ou corte crítico dentro da faixa de pinça).

## 2. Separações de Tinta e Cores Especiais (Spot / Pantone)
- [ ] **Zero objetos em RGB** nas camadas imprimíveis ou técnicas (tudo em **CMYK** ou **Spot / Separation**).
- [ ] **Marcas técnicas e de registro** exclusivamente em **`/Separation /All` (Registration)** — nunca em RGB ou CMYK composto fora de padrão.
- [ ] **Linhas da faca** (*Corte*, *Vinco*, *Picote*, *Meio-corte*, *Cola*) em cores especiais nomeadas distintas (ex.: `CutContour` / `*cut`, `Crease`, `Perf`, `HalfCut`, `Glue`) e **excluídas da impressão** quando não forem guia de prova.
- [ ] **Contagem de chapas** bate exatamente com o pedido (ex.: CMYK = 4 chapas + Pantones previstos).

## 3. Overprint, Transparência e Fontes
- [ ] **Faca configurada com *Overprint Stroke* ligado** (não pode vazar/furar a arte por baixo!).
- [ ] **Textos pretos pequenos** (100% K) com *overprint* e sem preto calçado (CMYK rico) em corpo fino.
- [ ] **Branco sem *overprint*** acidental (erro clássico que faz texto/logo branco sumir no RIP!).
- [ ] **Fontes 100% incorporadas** ou convertidas em curvas.
- [ ] **Transparências e modos de mesclagem** testados na prévia de separações do Prinect Cockpit.

## 4. Resolução e Integridade da Arte
- [ ] Imagens raster com resolução efetiva **≥ 300 ppi** na escala final (ou ≥ 150 ppi para grandes formatos).
- [ ] Códigos de barras e QR codes em **100% K** puro (ou cor escura de alto contraste), com área de silêncio livre e leitura testada.
- [ ] Frente e verso conferidos em espelhamento (**Sheetwise**, **Work & Turn** ou **Work & Tumble**) e orientação cabeça/pé.

## 5. Facaria & Acabamento (DXF / CFF2)
- [ ] Arquivo **DXF** (`AC1009`, `$INSUNITS = 4` = mm) ou **CFF2** conferido em camada separada: `CORTE`, `VINCO`, `PICOTE`, `MEIO_CORTE`, `COLA`.
- [ ] Se **calha = 0 mm (faca única)**, opção *"Mesclar faca única"* ativada e sem segmentos duplos sobrepostos.
- [ ] **Nenhuma colisão** entre abas ou cortes vizinhos dentro da tolerância da facaria.
- [ ] **Sentido da fibra do papel/cartão** compatível com o vinco principal da embalagem.
