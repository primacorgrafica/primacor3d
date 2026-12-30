# Regras do Projeto — Primacor CAD 3D

## Git e Deploy (Vercel)
- Após concluir e validar alterações solicitadas, faça `git commit` e `git push origin main` automaticamente para atualizar a Vercel — a menos que o usuário peça explicitamente para manter apenas local / não enviar.
- Nunca inclua pastas temporárias de teste (ex.: `tmp_teste_cockpit/`) no commit.

## Build, Plugin CEP e Validação
- Sempre rode `python build.py` após editar arquivos em `src/` ou `resources/`.
- Sempre reempacote `Plugin_Primacor3D_Illustrator.zip` e copie para `dist/Plugin_Primacor3D_Illustrator.zip` após editar `illustrator-plugin/`.
- Quando alterar imposição, leitores, recursos ou exportação PDF/JDF/OS, rode `node auditar_imposicao.mjs` (e `node --check` nos JS alterados) antes de enviar ao Git.
- Nunca use `localhost` no plugin CEP do Adobe Illustrator (`https://primacor3d.vercel.app/?cep=1`).

## Nomenclatura e Idioma
- Responda sempre em português (`pt-BR`).
- Não use nomes de softwares/fornecedores concorrentes (ex.: `Prinect`, `Cockpit`, `Heidelberg`, `Signa`, `ArtiosCAD`, `Esko`) em textos de UI, comentários de código, exports (PDF/JDF/OS) ou documentação; use termos neutros como `RIP / fluxo de pré-impressão`.
