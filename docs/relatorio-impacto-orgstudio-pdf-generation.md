# Relatório de impacto — Geração de PDF “clean” (Org Studio backend)

## Contexto / problema

O export **PPTX** usa `pptx-automizer` com template BRQ (`server/assets/templates/brq-modelo-2026.pptx`) e placeholders (`CAPA_*`, `CON_*`). Textos/elementos residuais do template (ex.: instruções internas, rodapés) podem aparecer na saída ou gerar **reflow/sobreposição** quando o fluxo passa por conversão para PDF externa. O objetivo é oferecer um **PDF gerado programaticamente**, sem depender de PowerPoint/LibreOffice, com layout previsível.

## Objetivo

1. PDF **estável** e “clean” (sem artefatos de template PPTX).
2. **Mesmo payload** já usado para PPT (`PptGeneratePayload`), incluindo `chartPngBase64`.
3. **Duas páginas:** capa (título, subtítulo, data) + página com título/subtítulo/meta + imagem PNG (fit/contain).
4. Endpoint HTTP claro para o frontend.
5. **Não alterar** o comportamento de `POST /api/ppt/generate` (PPTX).

---

## Levantamento — estado atual

### Backend PPT

| Item | Local |
|------|--------|
| Tipo do payload | `PptGeneratePayload` exportado em `org_studio/server/src/ppt/generatePpt.ts` (`title`, `subtitle`, `date`, `meta`, `rootName`, `rootEmail`, `snapshotId`, `generatedAt`, `stats`, `orgPngBase64`, `chartPngBase64`, `template`). |
| Geração PPTX | `generatePptFromTemplate(payload)` → `{ buffer, warnings }`. |
| Rota | `org_studio/server/src/routes/ppt.ts` — `POST /generate` (montagem em `app.use("/api/ppt", pptRoutes)` → URL completa **`POST /api/ppt/generate`**). |
| Headers de resposta | `Content-Type` PPTX, `Content-Disposition` attachment, `X-Ppt-Warnings` (base64 JSON) se houver avisos. |
| Entrada JSON | Mesmos campos que o front envia; `chartPngBase64` opcional (`ppt.ts` ~39). |

### Frontend

| Item | Local |
|------|--------|
| Fluxo “Gerar PPT” | `org_studio/src/App.tsx` — `handleGeneratePpt`: `toPng` no canvas, monta `payload` (título, meta, stats, `chartPngBase64`), `fetch` para `${GRAPH_BACKEND_URL}/api/ppt/generate`. |

### Servidor

| Item | Local |
|------|--------|
| Dependências atuais | `org_studio/server/package.json` — sem `pdf-lib`; scripts: `dev`, `build`, `start` (sem `test`). |
| Bootstrap | `org_studio/server/src/index.ts` — registra `/api/ppt`, health, snapshot, etc. |

### Documentação existente

- `org_studio/README-PPT.md` — foco em PPT/template.
- `org_studio/server/README.md` — backend Graph; pode referenciar o novo endpoint após implementação.

---

## Arquivos impactados (previsão — Fase 2)

| Caminho | Papel |
|---------|--------|
| `org_studio/server/package.json` | Adicionar `pdf-lib`; opcional script `test` com `node --test`. |
| `org_studio/server/package-lock.json` | Atualizado por `npm install`. |
| `org_studio/server/src/pdf/generatePdf.ts` | **Novo:** `generatePdfFromPayload(payload)` com `pdf-lib`, 2 páginas 16:9 (ex.: 960×540 pt), texto desenhado, PNG embutido com escala contain + centralização. |
| `org_studio/server/src/ppt/generatePpt.ts` | Opcional: exportar helpers reutilizáveis (`buildDefaultMeta`, formatação de data) para evitar divergência com PDF; ou duplicar mínimo no módulo PDF. |
| `org_studio/server/src/routes/ppt.ts` | **Opção A (recomendada):** novo handler `POST /generate-pdf` (ou rota dedicada). **Opção B:** `POST /generate?format=pdf` com branch. |
| `org_studio/server/src/index.ts` | Log da URL do novo endpoint; sem remover log do PPT. |
| `org_studio/src/App.tsx` | Opcional: `handleGeneratePdf` + botão “Gerar PDF” (mesmo payload, outro URL/headers). |
| `org_studio/README-PPT.md` ou `docs/...` | Documentar curl/smoke e diferença PPT vs PDF. |
| `org_studio/server/src/pdf/generatePdf.test.ts` | Opcional (Fase 2): `node:test` + `getPageCount() === 2`. |

---

## Solução proposta (resumo técnico)

- **`pdf-lib`:** `PDFDocument.create()`, duas páginas com dimensões fixas, `drawText` com fontes embutidas (Standard), `embedPng` a partir de base64; warnings se imagem ausente.
- **Endpoint:** `POST /api/ppt/generate-pdf` com body JSON idêntico ao PPT; resposta `application/pdf`, `Content-Disposition: attachment; filename="org-YYYYMMDD-HHMM.pdf"`, header opcional `X-Pdf-Warnings` (espelhando padrão do PPT).
- **PPT:** rota e `generatePptFromTemplate` **inalterados** na lógica atual.

---

## Riscos

| Risco | Mitigação |
|-------|-----------|
| Texto longo (meta) ultrapassa largura | Quebra de linha manual ou `drawText` com limite de caracteres por linha; fonte menor para meta. |
| PNG muito grande / memória | Limite já existe no `express.json` (15mb); manter decode base64 seguro. |
| Fontes sem acentuação | `pdf-lib` Helvetica padrão — validar caracteres PT-BR; se necessário, embed font (escopo extra). |
| Duplicação de `buildDefaultMeta` | Extrair helper compartilhado em `ppt/generatePpt.ts` ou `shared/exportPayload.ts`. |

---

## Plano de teste

1. **Manual:** `curl` ou Postman com payload mínimo → 200, `Content-Type: application/pdf`, abrir arquivo: 2 páginas, sem texto de template estranho.
2. **Com/sem** `chartPngBase64` → PDF baixa em ambos; header/lista de warnings quando sem imagem.
3. **Regressão:** `POST /api/ppt/generate` continua retornando `.pptx` válido.
4. **Opcional:** teste automatizado `generatePdf.test.ts` validando `getPageCount() === 2`.

---

## Próximo passo

Implementação (**Fase 2**) após confirmação: **"pode implementar"**.
