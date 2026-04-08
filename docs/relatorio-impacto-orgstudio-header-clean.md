## Relatório de impacto — Org Studio Header clean

### 1. Arquivos impactados (mapeamento atual)

- **Header / layout principal**
  - `src/components/BrqHeader.tsx`
    - Componente de header BRQ.
    - Recebe `snapshotLabel`, `rightActions`, `onLogoClick`, `leftExtras`, `presentationMode`.
    - Em `presentationMode = true`:
      - Aumenta o tamanho do texto `Org Studio`.
      - Esconde chip de snapshot (`snapshotLabel`) e `leftExtras`.
  - `src/App.tsx`
    - Monta o header via `BrqHeader`.
      - `headerRightActions`: todos os botões/chips/inputs do lado direito do header.
      - `headerLeftExtras`: mensagem “Shadow org — não altera Teams” + botão de warnings.
    - Controla `presentationMode`:
      - State: `const [presentationMode, setPresentationMode] = useState(getPresentationMode);`
      - Persistência: `useEffect(() => { persistPresentationMode(presentationMode); }, [presentationMode]);`
      - Botão de toggle no header (`Modo apresentação` / `Sair apresentação`).
    - Em `presentationMode = true`:
      - Passa `leftExtras={presentationMode ? null : headerLeftExtras}` para `BrqHeader`.
      - Esconde diversos controles (`!presentationMode` em volta dos blocos).

- **Busca (SearchInput)**
  - `src/org/OrgSearch.tsx`
    - Componente de busca de pessoas usado no header.
    - Props:
      - `query`, `onQueryChange`, `matchCount`, `onGoToFirst`, `placeholder`, `disabled`, `variant`.
    - Renderização:
      - `<input type="search" ... />` com placeholder padrão `"Buscar por nome..."`.
      - Quando `query.trim()` é truthy:
        - Mostra contador: `"{matchCount} resultado(s)"` (inclui `"0 resultados"`).
        - Se `matchCount > 0`, mostra botão `"Ir para"` (vai para o primeiro match).
    - Estilos:
      - Usa Tailwind utility classes inline, com variação `variant="default" | "dark"`.
  - `src/App.tsx`
    - Usa `OrgSearch` em `headerRightActions`:
      - Apenas quando `!presentationMode && orgModel`:
        - `query={searchQuery}`
        - `onQueryChange={setSearchQuery}`
        - `matchCount={matchIds.size}`
        - `onGoToFirst={goToFirstMatch}`
    - Testes relacionados:
      - `tests/ui/App.search.test.tsx`
        - Garante que digitar no input de busca mostra contador e botão `"Ir para"` no header.

- **Estado de busca e filtro**
  - `src/App.tsx`
    - State: `const [searchQuery, setSearchQuery] = useState(getSearchQuery);`
    - Persistência: `useEffect(() => { persistSearchQuery(searchQuery); }, [searchQuery]);`
    - Cálculo de matches:
      - Função `computeSearchMatches(byId, query)`:
        - Normaliza `query` (`trim().toLowerCase()`).
        - Retorna ids cuja `displayName` inclui o termo.
      - Memo de matches:
        - `const matchIds = useMemo(() => { ... computeSearchMatches(..., searchQuery) ... }, [orgModel, searchQuery]);`
      - Navegar para o primeiro match:
        - `goToFirstMatch()` recalcula `computeSearchMatches` e posiciona `selectedId` no primeiro resultado.
  - `src/lib/persistState.ts`
    - `getSearchQuery()` / `setSearchQuery(value: string)`:
      - Persistem a string de busca em `localStorage` com prefixo `"org-studio:searchQuery"`.

- **presentationMode (modo apresentação)**
  - `src/lib/persistState.ts`
    - `getPresentationMode()` / `setPresentationMode(value: boolean)`:
      - Persistem o booleano `"presentationMode"` em `localStorage`.
  - `src/App.tsx`
    - Cria o state `presentationMode` e persiste mudanças.
    - Botão de toggle no header:
      - Sempre renderizado (mesmo em `presentationMode = true`).
      - Label troca entre `"Modo apresentação"` e `"Sair apresentação"`.
    - Impactos visuais no header (lado direito):
      - Quando `presentationMode === false` (modo normal):
        - Input de email root (`graphRootEmail`) + botão `"Atualizar do Graph"` + mensagem de erro / timestamp.
        - `OrgSearch` com contador e botão `"Ir para"`.
        - Botão `"Importar Snapshot"` (input file).
        - Botão `"Fullscreen"` (toggle full screen).
        - Botão `"Logoff"` (limpa estado e volta para DEMO).
        - Botão `"Gerar PPT"` (sempre renderizado).
      - Quando `presentationMode === true`:
        - Esconde tudo que está dentro de blocos `!presentationMode`:
          - Input de email + `"Atualizar do Graph"` + mensagem de erro / timestamp.
          - `OrgSearch` (a busca some completamente hoje).
          - Botão `"Importar Snapshot"`.
          - Botão `"Fullscreen"`.
          - Botão `"Logoff"`.
        - Mantém visíveis:
          - Botão `"Sair apresentação"` (toggle).
          - Botão `"Gerar PPT"` (CTA verde).
    - Impactos fora do header:
      - Esconde o painel `Inspector` (sidebar) quando `presentationMode === true`.
      - Esconde barra de `Warnings` condicionais ao topo.
  - `src/components/BrqHeader.tsx`
    - Usa `presentationMode` apenas para:
      - Aumentar o tamanho do texto `"Org Studio"`.
      - Esconder `snapshotLabel` e `leftExtras` (chips/avisos) em modo apresentação.
  - `src/org/OrgCanvas.tsx`
    - Recebe `presentationMode` via props, com default `false`:
      - Aplica maior espaçamento vertical entre seções no modo apresentação:
        - `className="... ${presentationMode ? "gap-8" : "gap-6"}"`.
      - Propaga `presentationMode` para `SwimlaneSection`.
  - `src/org/levels/SwimlaneSection.tsx`
    - Usa `presentationMode` para tipografia do título:
      - Modo normal: títulos em `text-xs`.
      - Modo apresentação: `text-lg font-bold` (mais legível em telão).

- **Estilos**
  - Não há CSS separado específico para o header ou busca.
  - Estilização feita via Tailwind classes inline em:
    - `BrqHeader.tsx` (estrutura e spacing do header).
    - `App.tsx` (botões, inputs, CTAs no header).
    - `OrgSearch.tsx` (input de busca + contador + botão `"Ir para"`).
    - `OrgCanvas.tsx` e `SwimlaneSection.tsx` (layout “telão”).

---

### 2. Comportamento atual — modo normal vs modo apresentação

- **Modo normal (presentationMode = false)**
  - **Header esquerdo**:
    - Logo BRQ + texto “Building what matters”.
    - Divisor vertical.
    - Texto “Org Studio”.
    - Chip com `snapshotLabel` (ex.: `"Snapshot: demo"`).
    - `leftExtras`:
      - Texto “Shadow org — não altera Teams”.
      - Botão de warnings (quando há `orgModel.warnings.length > 0`).
  - **Header direito (`headerRightActions`)**:
    - Input de email root (`graphRootEmail`) com placeholder `user@company.com`.
    - Botão `"Atualizar do Graph"` (desabilita quando sem email ou durante loading).
    - Mensagem de erro (em vermelho) ou texto de “Atualizado HH:MM”.
    - Componente `OrgSearch`:
      - Input de busca por nome.
      - Contador `{matchCount} resultado(s)` exibido quando há texto na busca (inclui caso `"0 resultados"`).
      - Botão `"Ir para"` se `matchCount > 0`.
    - Botão `"Importar Snapshot"` com input `type="file"` oculto.
    - Botão `"Fullscreen"` (toggle de `document.fullscreenElement`).
    - Botão `"Modo apresentação"` (alternância para modo telão).
    - Botão `"Logoff"` (reseta para DEMO e limpa alguns estados).
    - Botão `"Gerar PPT"` (CTA verde; usa backend para gerar e baixar `.pptx`).
  - **Canvas / restante da tela**:
    - `OrgCanvas` em layout padrão (gap menor entre seções).
    - Sidebar `Inspector` visível com detalhes da pessoa selecionada.
    - Barras de Warnings visíveis quando houver avisos.

- **Modo apresentação (presentationMode = true)**
  - **Header esquerdo**:
    - Logo BRQ + “Building what matters”.
    - Divisor vertical.
    - Texto “Org Studio” em tamanho maior.
    - Esconde chip de snapshot e `leftExtras` (sem texto “Shadow org” e sem botão de warnings).
  - **Header direito (`headerRightActions`)**:
    - Esconde todos os blocos guardados por `!presentationMode`:
      - Input de email root + `"Atualizar do Graph"` + mensagem de erro/timestamp.
      - Componente `OrgSearch` (a busca não aparece hoje no modo apresentação).
      - Botão `"Importar Snapshot"`.
      - Botão `"Fullscreen"`.
      - Botão `"Logoff"`.
    - Mantém:
      - Botão `"Sair apresentação"` (toggle do modo).
      - Botão `"Gerar PPT"` (sempre disponível).
  - **Canvas / restante da tela**:
    - `OrgCanvas` com espaçamento maior entre seções (`gap-8`).
    - Títulos das swimlanes maiores e em negrito (melhor leitura no telão).
    - Sidebar `Inspector` é escondida (apenas organograma central permanece).
    - Barras de warnings condicionais também podem ser escondidas (topo mais “clean”).

---

### 3. Riscos principais

- **Regressão visual**
  - **Header**:
    - Reorganizar em zonas (esquerda/centro/direita) pode quebrar alinhamento em resoluções intermediárias.
    - Ajustes em spacing e responsividade podem causar:
      - Quebra de linha indesejada em textos (“Org Studio”, chips, mensagens de erro).
      - Sobreposição/“pulo” dos botões quando a viewport é redimensionada.
    - Alterar a visibilidade de chips/status pode confundir usuários acostumados com a posição atual de root/snapshot/warnings.
  - **Busca**:
    - Introduzir botão de limpar e novo comportamento de `ESC` pode mudar levemente o layout horizontal do input.
    - O contador e mensagem de `"0 resultados"` podem deslocar outros elementos do header se não forem bem alinhados.
  - **Modo apresentação**:
    - Ao deixar apenas poucos controles visíveis, há risco de:
      - CTA `Gerar PPT` parecer “solto” sem contexto.
      - Botão de `Sair apresentação` ficar pouco destacado ou distante da busca.

- **Atalhos e interações**
  - Implementar comportamento de `ESC` na busca pode:
    - Conflitar com atalhos globais do browser/navegador de slides.
    - Mudar a expectativa de quem usa `ESC` para sair de full screen ou modal (principalmente no telão).
  - Botão de limpar (`X`) precisa:
    - Ser claramente clicável em telas de toque.
    - Não interferir com o botão `"Ir para"` já existente.
  - Se houver keyboard shortcuts futuros para “Gerar PPT” ou “Entrar/Sair apresentação”, a organização do DOM pode impactar foco/tab order.

- **Acessibilidade**
  - **Foco e navegação por teclado**:
    - Reorganizar a hierarquia dos elementos pode alterar a ordem de tabulação.
    - É preciso garantir que:
      - A busca seja fácil de alcançar via teclado, especialmente no modo apresentação.
      - Botões críticos (`Sair apresentação`, `Gerar PPT`) estejam próximos no fluxo de TAB.
  - **Leitura por leitores de tela**:
    - Alterar labels ou textos dos botões exige revisar `aria-label`, `role` e feedback textual.
    - O header já utiliza `role="banner"` e `aria-label` em alguns botões; mudanças de layout não devem quebrar isso.
  - **Contraste e tamanho de fonte**:
    - Ajustes de estilo no header e busca precisam respeitar contraste mínimo e tamanhos adequados para leitura em telão.

---

### 4. Plano de teste (alto nível)

- **Cenários de modo normal**
  - Verificar que o header mostra:
    - Logo, “Org Studio”, chip de snapshot e `leftExtras`.
    - Input de email + `"Atualizar do Graph"` + mensagens de feedback.
    - Busca com placeholder, contador de resultados e botão `"Ir para"` quando houver matches.
    - Botões `Importar Snapshot`, `Fullscreen`, `Modo apresentação`, `Logoff`, `Gerar PPT`.
  - Testar:
    - Digitar um nome existente: contador > 0 e `"Ir para"` navega para o primeiro card.
    - Digitar um nome inexistente: contador `"0 resultados"` visível e canvas não destaca ninguém.
    - Persistência de busca: recarregar a página mantém `searchQuery` e resultados em destaque.

- **Cenários de modo apresentação**
  - Ativar `"Modo apresentação"` a partir do header.
  - Verificar hoje (estado atual, antes da refatoração):
    - Header fica mais limpo: some snapshot, textos extras e chips.
    - A busca **não aparece** (ponto de dor atual a ser corrigido).
    - Permanecem apenas:
      - Botão `"Sair apresentação"`.
      - Botão `"Gerar PPT"`.
    - Canvas aumenta espaçamento e títulos das swimlanes.
    - Sidebar `Inspector` e barras de warnings são escondidas.
  - Voltar ao modo normal com `"Sair apresentação"` e garantir restauração completa do layout.

- **Responsivo / diferentes larguras**
  - Testar em:
    - ~1920px (telão / desktop grande).
    - ~1366px (notebook comum).
    - ~1024px e ~768px (tablets / menor largura).
  - Validar:
    - No modo normal, header não quebra em múltiplas linhas de forma desordenada.
    - No modo apresentação, layout continua legível e centrado, sem botões “perdidos”.

- **Acessibilidade / teclado**
  - Com tabulação:
    - Validar ordem de foco do header (logo → busca → botões principais).
    - Garantir que `Gerar PPT` e o toggle de apresentação sejam alcançáveis.
  - Com leitor de tela:
    - Verificar que labels e textos descrevem corretamente os botões e status.

---

Este relatório reflete o comportamento atual do Org Studio para o header, busca e `presentationMode`, e serve como base para a refatoração proposta (header em 3 zonas, modo apresentação clean com busca sempre disponível e melhorias de UX na busca e responsividade).

