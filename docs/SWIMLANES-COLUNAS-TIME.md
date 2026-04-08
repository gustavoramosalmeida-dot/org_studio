# Swimlanes + colunas por coordenador (TIME)

## Arquivos criados

| Arquivo | Descrição |
|---------|-----------|
| **`src/org/levels/groupByLanes.ts`** | Helper puro: `groupByLanes({ roots, childrenById, byId, collapsedIds?, visibleIds? })` → `Lanes`: `top`, `gestao`, `coordenacao` (depth 0,1,2), `timeByCoordinator: Map<coordId, string[]>` (depth ≥3 agrupados pelo ancestor em depth 2), `coordinatorOrder`. BFS com depth e parentById; ordenação por displayName. |
| **`src/org/levels/SwimlaneSection.tsx`** | Seção de swimlane: título, subtitle opcional, children. Layout em seção com borda e fundo; cabeçalho em `<div>` (evita role banner em testes). |

## Arquivos alterados

| Arquivo | Mudança |
|---------|---------|
| **`src/org/OrgCanvas.tsx`** | Passa a usar `groupByLanes` em vez de `groupByLevel`. Render: TOPO / GESTÃO / COORDENAÇÃO em faixas com cards em linha (`flex flex-wrap gap-3`). TIME em **grid de colunas** (1/2/3/4 cols responsivo): cada coluna = header (nome do coordenador + contador) + lista de cards do time (`space-y-2`). Se o coordenador está em `collapsedIds`, a coluna mostra só o header (sem lista). **Sem linhas/edges.** DnD inalterado (bbox + `orderedIds`). |
| **`src/org/levels/SwimlaneSection.tsx`** | Cabeçalho da seção em `<div>` em vez de `<header>` para não conflitar com `getByRole("banner")` no teste de busca. |

## Comportamento

- **TOPO / GESTÃO / COORDENAÇÃO**: uma faixa cada, cards na horizontal.
- **TIME**: uma faixa “Time” com várias colunas; cada coluna = um coordenador (depth 2): header com nome + “N pessoas” e, se não colapsado, lista vertical de cards (time daquele coordenador).
- **Foco**: `visibleIds` (ex.: `focusVisibleIds`) restringe os ids; as lanes só incluem quem está no set.
- **Collapse**: coordenador colapsado → coluna mostra só o header, sem cards do time.
- **Busca/highlight**: `matchIds` continua aplicado nos cards.
- **DnD**: soltar em um card (coordenador ou do time) chama `onReparent(draggedId, targetId)`; mover alguém do time do Lucas para o Caio troca de coluna após o rebuild.

## Como testar (demo-120: mover 1 pessoa do Lucas para o Caio)

1. **`npm run dev`** e carregar demo-120 (botão “Demo 120” ou carga automática em dev).
2. Na faixa **Coordenação** devem aparecer os coordenadores (ex.: Caio, Lucas, Gustavo).
3. Na faixa **Time**, conferir **3 colunas** (uma por coordenador), com nome e contador no topo e cards empilhados em cada coluna.
4. Arrastar um card de uma pessoa do time do **Lucas** e soltar em cima do card do **Caio** (no header da coluna ou em um card da coluna do Caio).
5. Após o drop, a hierarquia atualiza (worker + startTransition) e a pessoa passa a aparecer na **coluna do Caio**.
6. Colapsar um coordenador: a coluna dele deve mostrar só o header (nome + contador), sem lista de cards.
7. Busca e highlight seguem funcionando; não há linhas/edges.

## Critérios de aceite

- TIME em colunas por coordenador (ex.: Caio, Lucas, Gustavo), cards empilhados por coluna.
- Sem linhas/links.
- Foco e collapse respeitados.
- Busca/highlight ativos.
- demo-120 legível; DnD move pessoa entre colunas.
- **`npm test`** e **`npm run build`** passam.
