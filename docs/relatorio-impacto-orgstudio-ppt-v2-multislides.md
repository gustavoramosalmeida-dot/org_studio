# Relatório de impacto — PPT v2 (multi-slide: capa + visão + times por coordenador)

## Contexto

O fluxo anterior gerava **um único slide de conteúdo** a partir do canvas principal (`toPng` no `OrgCanvas`), o que combinava com um template de duas páginas (capa + conteúdo), mas:

- Não refletia a estrutura **gerente → coordenadores → times**.
- Falhas de captura (PNG pequeno / vazio) podiam produzir **slide em branco** ou imagem inválida sem feedback claro.

## Objetivo

1. **Capa** (slide 1 do template) inalterada em papel.
2. **Slide 2+**: um slide de conteúdo por “página” enviada no payload v2:
   - Visão **gerente + coordenadores** (sem colunas de time).
   - Um slide por **coordenador** com **membros do time** (folhas diretas).
3. **Validação de PNG** no servidor (tamanho em bytes e dimensões mínimas); falha com **HTTP 422**.
4. **Sanitize pós-ZIP** de textos residuais do template (somente substituição de texto em XML sob `ppt/`), sem alterar imagens embutidas.
5. **Compatibilidade**: se o body **não** incluir `pages` (ou array vazio), o servidor mantém o fluxo legado (capa + **um** slide de conteúdo com `chartPngBase64` / `orgPngBase64`).

---

## Regra de produto — fotos no export (v2, fechada)

- Para **toda** pessoa renderizada no export offscreen (gerente, coordenação, membros): tentar **foto** via `/api/graph/users/:id/photo` quando a identidade for válida (`photoIdentity` / email / UPN / GUID).
- Se a foto **não existir**, falhar na rede ou identidade inválida: **iniciais** permanecem visíveis (base do `Avatar`); nunca “buraco” no slide.
- O export **não falha** por foto ausente; `waitForImages` é **best-effort** (timeout curto, limite de `decode` nas primeiras N imagens) para não travar em times grandes.
- Modo de export: **`exportPhotoMode="all"`** (padrão no app) — todos os avatares podem montar `<img>`; modo `leaders-only` permanece disponível se necessário.

### Prefetch strategy (fotos no export)

**Problema (duas frentes):**

1. Com `<img src="/api/graph/.../photo">`, uma falha de rede ou 204 após o layout pode deixar o nó em estado de erro; bibliotecas de captura (`html-to-image` / `toPng`) podem rejeitar ou falhar ao clonar o subtree.
2. **Blob URLs no export:** usar `URL.createObjectURL(blob)` como `src` do `<img>` faz o `toPng` / `html-to-image` tentar buscar ou inlinear a imagem a partir de `blob:http://...`. Isso pode falhar com `net::ERR_FILE_NOT_FOUND` / `Failed to fetch` (ex.: `dataurl.ts` na lib), quebrando a captura mesmo com foto válida em memória.

**Decisão (fechada):** No modo export (PPT), **nunca** renderizar `<img>` com `src` em esquema `blob:`. Com foto disponível, usar **`data:image/...;base64,...`** (data URL). Sem foto → **só iniciais** (sem `<img>`).

**Solução:** No export offscreen, o `Avatar` usa **`photoStrategy="prefetch"`** (`src/lib/useAvatarPhotoPrefetch.ts`):

1. `fetch` com `credentials: "include"` para a mesma URL da API de foto.
2. Respostas **200** com `Content-Type` de imagem → `blob()` → **`FileReader.readAsDataURL(blob)`** → **só então** monta `<img src={dataUrl}>`.
3. **204 / 4xx / rede** → não monta `<img>`; permanecem **iniciais** (sem elemento de imagem quebrado no DOM).
4. **Cache em memória** por `identity|photoSize` (data URL string) para não repetir N vezes no mesmo export e evitar regressão de performance.

A UI principal (canvas, inspector) mantém **`photoStrategy="direct"`** com `/api/...` — **inalterado** (pode continuar usando URL direta; não precisa data URL na UI).

**Timing:** Após `flushSync` + 2× `requestAnimationFrame`, o `captureExportPng` aguarda **~250 ms** antes de `waitForImages`/`toPng`, dando tempo aos fetches do prefetch sem bloquear de forma rígida.

### GATE — arquivos impactados (paths)

| Caminho | Papel |
|---------|--------|
| `org_studio/src/export/OrgPptExportRenderer.tsx` | Variantes de slide; `PptPersonCard` com `photoStrategy="prefetch"`, `showPhoto`, `loading="eager"`. |
| `org_studio/src/App.tsx` | `OrgPptExportRenderer` + `captureExportPng` (+ delay 250 ms) + `waitForImages` + toasts/logs de `failedSrcs`. |
| `org_studio/src/export/waitForImages.ts` | Timeout, best-effort, `maxImagesToDecode` (evita custo de centenas de `decode`). |
| `org_studio/src/components/Avatar.tsx` | `direct` vs `prefetch`; iniciais sempre; overlay só com URL válida. |
| `org_studio/src/lib/useAvatarPhotoPrefetch.ts` | Hook + cache + `fetch` → **data URL** (não `blob:`) para compatibilidade com `toPng`. |
| `org_studio/src/lib/photoIdentity.ts` | Identidade válida para URL de foto. |
| `org_studio/docs/relatorio-impacto-orgstudio-ppt-v2-multislides.md` | Este documento. |

---

## Arquivos impactados

| Caminho | Alteração |
|---------|-----------|
| `org_studio/server/src/ppt/pngMeta.ts` | Novo: `getPngSize`, `assertValidPngForPpt`, `PptImageValidationError`. |
| `org_studio/server/src/ppt/generatePpt.ts` | Tipos `PptPage`, `pages?`; `generatePptV2` (N clones do slide 2); validação PNG; legado com validação se houver imagem. |
| `org_studio/server/src/ppt/sanitizeTemplateArtifacts.ts` | Regex ampliada para `ppt/**/*.xml` (exceto `_rels`). |
| `org_studio/server/src/routes/ppt.ts` | Parse de `pages`; resposta **422** para `PptImageValidationError`. |
| `org_studio/server/src/ppt/*.test.ts` | Testes de PNG e sanitize. |
| `org_studio/src/export/OrgPptExportRenderer.tsx` | Render offscreen para captura por variante. |
| `org_studio/src/export/buildPptV2Plan.ts` | Plano de slides a partir de `groupByLanes` (modo apresentação). |
| `org_studio/src/export/waitForImages.ts` | Espera de `<img>` (avatars). |
| `org_studio/src/App.tsx` | `handleGeneratePpt` v2: `flushSync`, captura por página, payload com `pages`. |
| `org_studio/src/org/OrgSearch.tsx` | Ajuste de tipo de `inputRef` (compatível com `useRef` nullable). |
| `org_studio/src/lib/photoIdentity.ts` | `resolvePhotoIdentity`, `getPhotoIdentityForExport`, `isGuid`, `isEmailOrUpn`. |
| `org_studio/src/lib/useAvatarPhotoPrefetch.ts` | Prefetch de fotos para export PPT (**data URL**; sem `blob:` no DOM; sem `<img>` quebrado no `toPng`). |
| `org_studio/server/src/graph/photoIdentity.ts` | Validação espelhada no servidor. |
| `org_studio/server/src/graph/photo.ts` | 400 InvalidTargetIdentity → sem foto + cache negativo; warn único. |
| `org_studio/server/src/routes/graph.ts` | GET `/users/:id/photo`: identidade inválida → **204** (sem ERROR). |

**Sem mudança de contrato do PDF** neste relatório: `POST /api/ppt/generate-pdf` segue usando o canvas quando o cliente envia `chartPngBase64` como antes.

---

## Photo Trace / debugging (backend)

### Contexto

Regra de produto: **foto quando disponível**, senão **iniciais** (gerente, coordenação, time). Quando o PPT sai sem fotos ou a UI não mostra fotos de time, falta visibilidade **request a request** no servidor: identidade recebida, validade (GUID/email/UPN), acerto de cache (positivo / negativo), status do Graph, tempo e **contexto** (UI vs export PPT).

### GATE — arquivos impactados (paths exatos)

| Caminho | Estado atual (referência) | Papel na FASE 2 |
|---------|---------------------------|-----------------|
| `org_studio/server/src/routes/graph.ts` | `GET /users/:id/photo` — `safeDecodeIdParam`, `isValidPhotoIdentity`, `size`; 204 se vazio/inválido; `fetchUserPhotoWithFallback` → 200 + `Cache-Control` ou 204 | Ler query `src`, `slide`, `who` (só log); montar trace + `console.info` uma linha `[PHOTO] ...`; usar `reqId` do middleware se existir |
| `org_studio/server/src/graph/photo.ts` | `fetchUserPhoto` + LRU em memória (`CACHE_TTL_MS` / `NEGATIVE_CACHE_TTL_MS`); `fetchUserPhotoWithFallback` tenta `photos/{size}` depois `photo/$value` | Expor `PhotoFetchResult` com `status`, `buffer?`, `meta` (`cache`, `graphStatus?`, `attempt?`, `errorCode?`, `durationMs`) para alimentar o log sem duplicar lógica |
| `org_studio/server/src/graph/photoIdentity.ts` | `isValidPhotoIdentity` = GUID ou email/UPN | Opcional: expor `identityType` (`email` \| `guid` \| `invalid`) para o trace (hoje dá para derivar no handler) |
| `org_studio/server/src/middleware/requestId.ts` | *(não existe)* | Novo: `reqId` curto (6–8 chars), header `X-Request-Id`, `durationMs` no `res.on("finish")` |
| `org_studio/server/src/index.ts` | `app.use("/api/graph", graphRoutes)` após JSON | Aplicar middleware em `/api` (ou antes das rotas que precisam) para todas as rotas `/api/*` |
| `org_studio/src/components/Avatar.tsx` | Monta `/api/graph/users/.../photo?size=...` (direct) | Opcional: anexar `&src=ui` ou `&src=export&slide=...&who=...` conforme contexto |
| `org_studio/src/export/OrgPptExportRenderer.tsx` | `photoStrategy="prefetch"` (fetch no cliente) | Mesmas URLs de API passam pelo backend; prefetch pode acrescentar query de trace no `fetch` em `useAvatarPhotoPrefetch` (não no `<img>` direct) |

Se o front **não** enviar `src`, o backend loga `src=unknown` (comportamento previsto).

### Log estruturado (uma linha — alvo FASE 2)

Formato recomendado para grep:

`[PHOTO] req=abc123 src=export id="…" valid=true type=email cache=miss graph=200 bytes=12345 ms=87 result=photo`

Campos planejados: `reqId`, `src` (`ui` \| `export` \| `unknown`), `idParam` (raw truncado ~40), `decoded` (~60), `valid`, `identityType`, `cache` (`hit` \| `miss` \| `negHit`), `graphStatus` (ou `null` se não houve chamada Graph), `bytes` em 200, `durationMs`, `result` (`photo` \| `no_photo` \| `invalid_identity`). Query opcional: `slide`, `who` apenas no log.

**Nota:** Hoje identidade inválida ou vazia retorna **204** antes de `fetchUserPhotoWithFallback`; o trace deve cobrir esse caminho com `graphStatus=null` e `result=invalid_identity` ou equivalente.

### FASE 2 — escopo (checklist)

1. Middleware `requestId` + header `X-Request-Id` + duração no finish.
2. Query `src`, `slide`, `who` no GET `/photo` (opcionais, sem mudar resposta HTTP).
3. Refatorar `fetchUserPhotoWithFallback` / `fetchUserPhoto` para retornar metadados (`PhotoFetchResult`) mantendo o mesmo comportamento de bytes/status HTTP na rota.
4. `console.info` único por request no handler da foto.
5. (Opcional) Front: `src=ui` / `src=export` + slide/who nas URLs geradas.

**Implementado:** middleware `X-Request-Id` em `/api/*`; query `src`, `slide`, `who` na rota de foto; `PhotoFetchResult` em `photo.ts`; linha `[PHOTO] ...` por request; front opcional com `src=ui` (Avatar direct) e `src=export` (prefetch PPT).

---

## Falha de captura / CORS / imagens

**Sintoma:** toast ao gerar PPT (ex.: slide de um coordenador específico) ou canvas “tainted”.

**Causas comuns:**

1. **Cross-origin:** avatares com URL absoluta para outra porta/origem enquanto o app roda no Vite (`:5173`).
2. **`blob:` no export:** `html-to-image` / `toPng` pode falhar ao buscar ou inlinear `blob:http://...` (`ERR_FILE_NOT_FOUND`, `Failed to fetch`). **Mitigação:** no export, `src` em **data URL** (ver Prefetch strategy).
3. **`waitForImages` rígido:** tratar `naturalWidth === 0` após `load` como “nunca pronto” e estourar timeout, abortando o export.
4. **Muitas fotos:** slide de time com dezenas de `<img>` — mais pontos de falha e carga.

**Mitigação no projeto:**

1. **`vite.config.ts`**: proxy `"/api"` → `http://localhost:8787` (`changeOrigin: true`), também em `preview`.
2. **`src/config.ts`**: em DEV, base vazia para `fetch` via proxy; **`Avatar`** em modo **direct** usa **`src` relativo** `/api/graph/users/.../photo` (mesma origem que a página).
3. **`Avatar`**: `crossOrigin="anonymous"` no modo direct; no export (`prefetch`), **data URL** no `<img>`; com **`exportPhotoMode="all"`** (padrão), **todos** os cards do export podem montar `<img>`; com **`leaders-only`**, membros do time usam só iniciais (`showPhoto={false}`) para reduzir carga.
4. **`waitForImages`**: modo **best-effort** — `complete` + `naturalWidth === 0` conta como falha em `failedSrcs`; **`decode()`** só nas primeiras **`maxImagesToDecode`** imagens (ex.: 40); demais imagens aguardam load/erro com timeout **mais curto** por imagem, sem serializar dezenas de decodes. Retorno `{ failedSrcs }` para log/toast informativo (não aborta o PPT).
5. **`App` / captura:** timeout de espera de imagens ~**2s** no export; `failedSrcs` agrega aviso no toast de sucesso; `toPng`/PNG transparente/exportRoot colapsado continuam sendo os únicos motivos de falha dura; `toPng` com erro → `console.error` com `failedSrcs` e `imgSrcs`.

Logs típicos: `[PPT export] Slide N: fotos com falha (lista):`, `[PPT export] Falha em toPng`, `[PPT export] Falha na página …`.

### PNG transparente / `exportRoot`

**Sintoma:** slide de conteúdo com **CON_IMG** aparentando vazio ou transparente no PowerPoint.

**Causa típica:** o nó capturado pelo `html-to-image` era o wrapper com `left: -10000px`; o clone rasteriza “fora” da área útil → PNG quase todo alpha 0.

**Mitigação:**

1. **`OrgPptExportRenderer`:** stage externo (`#ppt-export-stage`) offscreen; **`ref` só no inner** `#ppt-export-root` (`position: relative`, `left/top: 0`, `width: 1440px`, fundo branco).
2. **`toPng`:** `backgroundColor: #fff` + `style` no clone (`left/top: 0`, `transform: none`).
3. **`assertPngNotTransparent`:** amostra pixels no canvas; se &lt; ~0,5% com alpha significativo → erro; **um retry** com novo `requestAnimationFrame` antes de falhar.
4. **Sanidade:** `getBoundingClientRect()` no `exportRoot` — largura/altura mínimas (ex.: 800×400) antes de capturar.

**Servidor:** resposta **422** para PNG inválido inclui `hint` orientando PNG vazio/transparente na captura (a checagem principal permanece no front).

### Invalid target identity / validação de foto (Graph)

**Sintoma:** logs repetidos `Graph photo 400: ErrorBadRequestInvalidTargetIdentity`; PPT sem fotos.

**Causa:** `/api/graph/users/:id/photo` era chamado com `:id` que não é GUID nem email/UPN (ex.: id interno do snapshot `"caio"`).

**Mitigação:**

1. **`src/lib/photoIdentity.ts`:** `resolvePhotoIdentity` — só monta URL de foto se `isGuid` ou `isEmailOrUpn`.
2. **`Avatar`:** iniciais sempre visíveis; `<img>` só com identidade válida, por cima com `opacity` até `onLoad`; `onError` remove falha silenciosa sem “buraco” visual.
3. **`server/src/graph/photoIdentity.ts`:** mesma validação; rota **GET** `/users/:id/photo` responde **204** sem chamar Graph se inválido (sem `console.error`).
4. **`server/src/graph/photo.ts`:** resposta Graph **400** com identidade inválida → tratar como sem foto, cache negativo 15 min, **um** `console.warn` por identidade (não ERROR em loop).

---

## Payload v2 (resumo)

- `pages[0]`: `kind: "manager_overview"` — PNG da visão gerente + coordenadores; meta com **Root, Coordenadores (N), Pessoas, Relações, Snapshot**.
- `pages[1..]`: `kind: "coordinator"` — um por id em `lanes.coordenacao`; meta com **Root (coordenador), Time, Pessoas (total), Snapshot**.

Cada item inclui `title`, `subtitle`, `meta`, `pngBase64` (data URL ou base64 cru).

---

## Critérios de aceite (referência)

- Contagem: **1 capa + N páginas** = **1 + N** slides de conteúdo.
- Nenhuma inserção silenciosa de **1×1**; PNG inválido → **422** no servidor; front valida tamanho mínimo do data URL e retenta uma vez a captura.
- Artefatos banidos removidos por texto no pacote OOXML após `getJSZip()` (replace global + remoção de runs `<a:t>` fragmentados em parágrafos com “renomear”).
- Fluxo legado preservado quando `pages` está ausente.
- **Fotos no export:** `exportPhotoMode="all"` — tentar foto para todos; fallback iniciais; `waitForImages` best-effort (~2,2s, `maxImagesToDecode: 40`); `failedSrcs` não aborta o fluxo; toast/log quando houver falhas de foto.

---

## Smoke manual sugerido

1. Carregar snapshot com gerente + vários coordenadores; **Gerar PPT**.
2. Conferir ordem: capa → visão → um slide por coordenador.
3. Abrir XML ou inspecionar visualmente: ausência de “Você pode renomear…”, “Brq.com”, “Slidescópia” em áreas de layout.
4. Forçar falha (opcional): payload com PNG pequeno → 422 e mensagem amigável.
