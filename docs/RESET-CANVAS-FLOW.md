# Reset controlado — Novo fluxo do organograma

## Arquivos criados/alterados

### Criados
- **`src/org/nodes/OrgCardNode.tsx`** — Nó customizado (React.memo). `data` apenas dados: `id`, `person`, `selected`, `matched`, `collapsed`, `hasChildren` + callbacks `onToggleCollapse`, `registerNodeEl`. `data-nodeid` e ref para DnD.
- **`src/org/layout/buildGraph.ts`** — Função pura: `buildGraph({ roots, childrenById, byId, collapsedIds, selectedId, matchIds, focusVisibleIds?, focusLayoutRoot? })` → `{ nodes, edges }`. BFS por níveis, posições fixas (xGap=260, yGap=140), respeita collapse e foco.

### Reescritos
- **`src/org/FlowCanvas.tsx`** — Reescrito do zero:
  - Modo domain: chama `buildGraph()` com insumos do `orgModel` e injeta `onToggleCollapse` e `registerNodeEl` nos nodes.
  - Modo legado: layout inline, nodes com `data.label` (string), sem JSX em `data`.
  - `nodeTypes = { orgCard: OrgCardNode }` em constante (não recriado por render).
  - DnD: `onNodeDragStart` → `onDraggingIdChange(id)`; `onNodeDragStop` → `detectDropTarget(clientX, clientY, orderedIds, nodeRefs, draggedId)` → `setTimeout(0, () => onReparent(draggedId, targetId))`.
  - MiniMap só em dev (`!isProd`).
  - fitView por selectedId (80ms) e após mudança de orgModel (200ms debounce).

### Removidos
- **`src/org/OrgCardNode.tsx`** — Substituído por `src/org/nodes/OrgCardNode.tsx`.

---

## Novo fluxo (resumo)

1. **App** mantém: `orgModel` (loadOrgFromSnapshot / worker após reparent), `collapsedIds`, `selectedId`, `matchIds`, `focusState`, e callbacks estáveis: `toggleCollapse`, `setSelectedId`, `onReparent`, `setDraggingId`.
2. **FlowCanvas** (domain):
   - Recebe: `orgModel`, `collapsedIds`, `matchIds`, `focusVisibleIds`, `focusLayoutRoot`, `selectedId`, `onToggleCollapse`, `onSelect`, `onReparent`, `onDraggingIdChange`.
   - `useMemo`: chama `buildGraph(roots, childrenById, byId, collapsedIds, selectedId, matchIds, focusVisibleIds, focusLayoutRoot)` e adiciona `onToggleCollapse` e `registerNodeEl` em cada `node.data`.
   - React Flow usa `nodeTypes={{ orgCard: OrgCardNode }}` e os nodes/edges gerados.
3. **DnD**: ao soltar, `detectDropTarget` usa refs (bounding box). Validação (não em si mesmo, não em descendente) e `reparentDataset` ficam no App; worker faz rebuild; `setOrgModel` em `startTransition`.
4. **Busca / collapse / foco / export**: inalterados no App; o novo `buildGraph` já usa `collapsedIds`, `focusVisibleIds` e `focusLayoutRoot`, então busca, collapse e foco continuam funcionando.

---

## Como testar com demo-120

1. **Dev**: `npm run dev`. O app já carrega `demo-120.json` em desenvolvimento.
2. **Arrastar e soltar**: arraste um card e solte sobre outro; a hierarquia deve atualizar sem travar (worker + startTransition).
3. **Busca**: use o campo de busca; os nós correspondentes devem ser destacados (matchIds).
4. **Collapse**: clique em ▾/▸ em um nó com filhos; os filhos somem/aparecem.
5. **Foco**: selecione um nó e “Focar no selecionado”; o layout deve mostrar só a subárvore.
6. **Export**: PNG/PDF devem continuar funcionando.
7. **Build e testes**: `npm run build` e `npm test -- --run` devem passar.
