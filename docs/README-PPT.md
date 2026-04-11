# Gerar PPT localmente (template BRQ)

## Pré-requisitos

1. **Template no servidor**  
   Copie o arquivo do modelo BRQ para o servidor:
   - Pasta: `server/assets/templates/`
   - Nome do arquivo: `brq-modelo-2026.pptx`  
   (Opcional: manter também em `org-studio/src/assets` para versionamento. Veja `server/assets/templates/README.md`.)

2. **Backend rodando**  
   No diretório `server`:
   ```bash
   npm run dev
   ```
   O servidor sobe em `http://localhost:8787`.

3. **Frontend rodando**  
   Na raiz do projeto (org-studio):
   ```bash
   npm run dev
   ```

## Como gerar o PPT

1. No frontend, carregue um snapshot (demo, importar JSON ou “Atualizar do Graph”).
2. Clique em **Gerar PPT** no header.
3. O navegador fará o download do arquivo `org-YYYYMMDD-HHMM.pptx`.

O backend usa o template BRQ: slide 1 = capa, slide 2 = conteúdo (título, metadados, imagem do organograma quando disponível). Se a captura do PNG falhar, o PPT é gerado sem imagem.

## Placeholders e fallback

- **Slide 1 (capa):** `CAPA_TITLE`, `CAPA_SUBTITLE`, `CAPA_DATE`
- **Slide 2 (conteúdo):** `CON_TITLE`, `CON_SUBTITLE`, `CON_META`, `CON_IMG` (imagem)

Os placeholders devem existir **no slide** (não só no layout/master) e ser nomeados no PowerPoint (Painel de Seleção – ALT+F10). Se algum placeholder **não existir**, o servidor **não quebra**: grava um aviso no log (`[PPT] missing placeholder slide N selector: NOME`) e segue. O PPT é gerado mesmo assim. Para `CON_IMG`, se o placeholder não existir e houver imagem do organograma, a imagem é inserida em uma área padrão no centro do slide (fallback).

## Endpoint (uso direto)

- **POST** `http://localhost:8787/api/ppt/generate`
- Body (JSON): `title`, `subtitle`, `date`, `meta`, `chartPngBase64` (opcional), `template` (ex.: `"brq"`). Também aceitos: `rootName`, `rootEmail`, `snapshotId`, `generatedAt`, `stats`, `orgPngBase64` (alias para imagem).
- Resposta: arquivo `.pptx` com `Content-Disposition: attachment; filename="org-YYYYMMDD-HHMM.pptx"`.

Payloads até 15 MB são aceitos para a imagem em base64.

---

## Gerar PDF (sem template PPTX)

O endpoint **`POST /api/ppt/generate-pdf`** gera um **PDF de 2 páginas** (960×540 pt, estilo 16:9) com `pdf-lib`: capa (título, subtítulo, data) e página de conteúdo com cabeçalho fixo + meta + imagem do organograma (PNG em *contain*, centralizada). Não usa o arquivo `.pptx`, portanto **não há textos “fantasma”** do template.

- **Body:** o mesmo JSON do PPT (`title`, `subtitle`, `date`, `meta`, `chartPngBase64`, etc.).
- **Resposta:** `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="org-YYYYMMDD-HHMM.pdf"`.
- **Avisos:** opcionalmente `X-Pdf-Warnings` (base64 JSON), por exemplo quando não há PNG (`Sem imagem do organograma`).

No frontend, use o botão **Gerar PDF** no header (mesmo fluxo de captura `toPng` do canvas que o PPT).

### Smoke test manual (PDF)

1. Suba o servidor: `cd server && npm run dev`.
2. Envie um POST mínimo (PowerShell exemplo):

```powershell
$body = '{"title":"Teste","subtitle":"Sub","date":"10 de abril de 2026","meta":"Pessoas: 1"}'
Invoke-RestMethod -Uri "http://localhost:8787/api/ppt/generate-pdf" -Method POST -Body $body -ContentType "application/json" -OutFile "$env:TEMP\org-smoke.pdf"
```

3. Abra o PDF: deve ter **2 páginas**, texto legível sem sobreposição; se incluir `chartPngBase64` (PNG em base64), a imagem deve caber na segunda página.

### Smoke rápido (arquivo em disco)

No diretório `server`:

```bash
npx tsx src/pdf/generatePdf.smoke.ts
```

Escreve um PDF em pasta temp e imprime o caminho no console.
