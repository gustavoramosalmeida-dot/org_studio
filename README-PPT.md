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
