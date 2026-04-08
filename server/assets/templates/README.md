# Template PPT BRQ

Coloque aqui o arquivo do modelo BRQ aprovado:

- **Nome do arquivo no repo:** `brq-modelo-2026.pptx`
- **Origem:** copie de `org-studio/src/assets` o arquivo  
  `PPT Modelo BRQ 2026 - logo BRQ no rodapé (layouts).pptx`  
  e renomeie para `brq-modelo-2026.pptx`.

## Layouts esperados

- **Slide 1:** CAPA (título, subtítulo, data)
- **Slide 2:** CONTEÚDO (título, subtítulo, metadados, área para imagem do organograma)

Para melhor resultado, nomeie no PowerPoint (Painel de Seleção – ALT+F10) as formas:

- CAPA: `CAPA_TITLE`, `CAPA_SUBTITLE`, `CAPA_DATE`
- Conteúdo: `CON_TITLE`, `CON_SUBTITLE`, `CON_META`, `CON_IMG` (placeholder da imagem)

**Fallback:** Se um nome não existir no template, o servidor não quebra: registra um aviso no log (`[PPT] missing placeholder slide N selector: NOME`) e ignora esse campo. O PPT é gerado normalmente. Para `CON_IMG`, se não existir e houver imagem do organograma, a imagem é inserida em uma área padrão no centro do slide.
