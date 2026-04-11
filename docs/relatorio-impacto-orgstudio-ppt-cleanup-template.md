# Relatório de impacto — Limpeza de artefatos no PPT (template BRQ)

## Contexto / problema

O `.pptx` gerado a partir de `brq-modelo-2026.pptx` pode exibir textos que não fazem parte da entrega:

- Instrução do tipo **“Você pode renomear as tags…”** (tipicamente shape de ajuda no slide de capa ou layout).
- **“Brq.com”** no slide de conteúdo (comum em rodapé de **layout/master**, não necessariamente como um dos placeholders nomeados `CON_*`).

O código atual só **substitui** formas com nomes conhecidos (`CAPA_*`, `CON_*`); qualquer outro texto permanece visível.

## Objetivo

1. Entrega com **apenas** o conteúdo pretendido: capa (título, subtítulo, data + branding desejado) e conteúdo (título, subtítulo, meta, imagem).
2. **Remover ou esvaziar** textos “fantasma” identificados (e similares).
3. Manter **robustez**: placeholders ausentes → warning, sem exceção (comportamento já parcialmente implementado em `safeSetText` / `safeSetImage`).
4. Opcional: limitar overflow de **meta** / textos longos.

---

## Levantamento — comportamento atual

### Arquivos relevantes

| Caminho | Função |
|---------|--------|
| `org_studio/server/src/ppt/generatePpt.ts` | `generatePptFromTemplate`, placeholders, `safeSetText`, `safeSetImage`, fallback de imagem. |
| `org_studio/server/src/routes/ppt.ts` | `POST /api/ppt/generate`, montagem de `PptGeneratePayload`, headers `X-Ppt-Warnings`. |
| `org_studio/server/assets/templates/brq-modelo-2026.pptx` | Template fonte (não versionado no relatório; ver `server/assets/templates/README.md`). |

### Como o template é carregado

- `Automizer` com `templateDir: TEMPLATE_DIR`, `loadRoot(TEMPLATE_FILENAME).load(..., TEMPLATE_LABEL)`.
- Slides adicionados com `pres.addSlide(TEMPLATE_LABEL, 1, callback)` e slide `2` idem.
- Dentro do callback, apenas **`slide.modifyElement("CAPA_TITLE" | …)`** com `ModifyTextHelper.setText` / imagem.

### Warnings e logging

- Placeholder ausente: mensagem em `warnings[]` + `console.warn('[PPT] …')`.
- Falha ao aplicar texto/imagem: `try/catch`, warning, não relança.
- `CON_IMG` ausente: fallback `slide.generate` + `addImage` em área fixa.

### Limitação atual vs artefatos

- Elementos **sem** os nomes `CAPA_*` / `CON_*` **não são tocados**.
- Textos vindos de **slide master/layout** (ex.: rodapé “Brq.com”) podem estar em XML de layout/rels, não como shapes nomeados no slide — exige estratégia extra (ver abaixo).

---

## API `pptx-automizer` (relevante à Fase 2)

A interface `ISlide` expõe, entre outros (`node_modules/pptx-automizer/dist/interfaces/islide.d.ts`):

- `modifyElement(selector, callback)` — já usado.
- **`removeElement(selector)`** — remover forma por nome ou `creationId`.
- **`getAllElements(filterTags?)` → `Promise<ElementInfo[]>`** — inspecionar elementos do slide.
- **`getAllTextElementIds()`** — ids de elementos de texto.
- `prepare` / `modify` — callbacks de modificação do slide (pipeline XML).
- `generate(callback, objectName?)` — já usado no fallback de imagem.

**Implicação:** se os artefatos estiverem em shapes **nomeados** ou identificáveis via `getAllElements` / texto, dá para **limpar texto** (`ModifyTextHelper.setText("")`) ou **`removeElement`**.

Se **“Brq.com”** estiver apenas no **master/layout** herdado, pode ser necessário:

- `modify` / `prepare` com ajuste de XML do slide; ou
- pós-processamento do `.pptx` (ZIP) em `ppt/slides/slideN.xml` / `slideLayouts` / `slideMasters`; ou
- **cobrir** a região com retângulo na cor de fundo via `generate` (PptxGenJS), como fallback.

---

## Strings / artefatos mínimos a tratar (Fase 2)

| Padrão (case-insensitive) | Origem provável |
|----------------------------|-----------------|
| `Você pode renomear as tags` | Shape de instrução no slide 1 ou layout. |
| `Brq.com` | Rodapé / shape de marca no slide 2 ou master. |
| (Opcional) `Slidescópia`, etc. | Texto residual de template |

---

## Estratégias por artefato (recomendações)

1. **Shapes no slide com texto correspondente**  
   - Após preencher placeholders, iterar `getAllElements()` (ou equivalente), ler texto se disponível em `ElementInfo`, e aplicar **`setText("")`** ou **`removeElement`** quando o nome/`creationId` for estável.

2. **Texto só no master/layout**  
   - Tentar `slide.modify` / hooks de XML se documentados no automizer para o slide alvo; senão, **pós-processamento ZIP** substituindo/removendo nós `<a:t>` que contenham as substrings (com cuidado para não quebrar OOXML).  
   - Alternativa: **retângulo de cobertura** no rodapé (coordenadas fixas após inspeção visual do template).

3. **Módulo dedicado**  
   - `sanitizeTemplateArtifacts.ts` com funções puras que recebem `ISlide` e retornam `{ removed: string[]; warnings: string[] }`, chamadas **no final** do callback de cada `addSlide`, antes de `getJSZip()`.

---

## Arquivos impactados (previsão — Fase 2)

| Caminho | Alteração |
|---------|-----------|
| `org_studio/server/src/ppt/generatePpt.ts` | Chamar sanitização nos slides 1 e 2; opcionalmente `safeText` para meta. |
| `org_studio/server/src/ppt/sanitizeTemplateArtifacts.ts` | **Novo:** lógica de limpeza por slide. |
| `org_studio/server/assets/templates/brq-modelo-2026.pptx` | Opcional: editar manualmente o template para remover shapes estáticos (complementa código). |
| `org_studio/server/package.json` | Opcional: `jszip` já pode existir via automizer — para teste de grep em `.pptx` verificar dependência transitiva. |
| `org_studio/server/src/ppt/*.test.ts` | Opcional: teste gerando buffer e buscando strings proibidas no XML descompactado. |

**Não impactado:** rota `ppt.ts` (contrato HTTP igual), PDF (`generatePdf.ts`).

---

## Riscos

| Risco | Mitigação |
|-------|-----------|
| Remover texto demais (falso positivo) | Restringir a substrings conhecidas e, se possível, a elementos fora dos placeholders principais. |
| OOXML frágil em regex | Preferir automizer; pós-processamento ZIP com testes. |
| Master/layout não acessível | Cobertura com shape ou edição manual do `.pptx` no repo. |

---

## Plano de teste

1. **Automatizado (opcional):** gerar PPT em memória, descompactar, garantir ausência de `"Você pode renomear as tags"` e `"Brq.com"` em `ppt/slides/slide*.xml` (e se necessário `slideLayouts/*.xml`).
2. **Manual:** Gerar PPT pela UI, abrir no PowerPoint, revisar slides 1 e 2.

---

## Próximo passo

Implementação (**Fase 2**) após confirmação: **"pode implementar"**.
