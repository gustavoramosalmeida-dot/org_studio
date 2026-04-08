# Reset radical — OrgCanvas (canvas próprio)

## Arquivos criados

| Arquivo | Descrição |
|---------|-----------|
| **`src/org/OrgCanvas.tsx`** | Canvas principal: container com overflow-auto, pan/zoom (scale + translate), DnD com ghost, botões + / − / Centralizar. Modo domain e legado. Ref encaminhada para export PNG/PDF. |
| **`src/org/layout/computeLayout.ts`** | Layout puro: `computeLayout({ roots, childrenById, byId, collapsedIds, focusVisibleIds?, focusLayoutRoot?, visibleIds? })` → `{ positions: Map<id, {x,y,level}>, orderedIds, edges }`. BFS por níveis, X_GAP=260, Y_GAP=140. |
| **`src/org/render/EdgesSvg.tsx`** | SVG de arestas: recebe `positions`, `edges`, `width`, `height`. Desenha paths quadratic bezier do bottom-center do card pai ao top-center do filho. |
| **`src/org/components/OrgCard.tsx`** | Card memoizado: `id`, `person`, `selected`, `matched`, `collapsed`, `hasChildren`, `onToggleCollapse`, `onSelect`, `registerNodeEl`, `draggable`, `onPointerDown`. Estilo corporativo (borda, sombra, destaque seleção/busca). |
| **`src/org/dnd/detectDropTarget.ts`** | Re-export de `lib/graphOps.detectDropTarget` para uso no DnD. |

## Arquivos alterados

| Arquivo | Mudança |
|---------|---------|
| **`src/App.tsx`** | `FlowCanvas` → `OrgCanvas`; `ref={canvasSectionRef}` no OrgCanvas para export; `canvasSectionRef` tipado como `HTMLDivElement`. Profiler id `OrgCanvas`. |
| **`src/org/layout/computeLayout.ts`** | (criado com suporte a `visibleIds` opcional para modo legado.) |
| **`package.json`** | Removida dependência `reactflow`. |

## Arquivos removidos

| Arquivo | Motivo |
|---------|--------|
| **`src/org/FlowCanvas.tsx`** | Substituído por OrgCanvas. |
| **`src/org/layout/buildGraph.ts`** | Era para React Flow; layout agora é `computeLayout`. |
| **`src/org/nodes/OrgCardNode.tsx`** | Substituído por `src/org/components/OrgCard.tsx`. |

---

## Como testar

### Demo 120 e arrastar Lucas → Caio

1. **`npm run dev`** — o app carrega `demo-120.json` em dev.
2. Localize **Lucas** e **Caio** no organograma.
3. Arraste o card de **Lucas** e solte sobre o card de **Caio** (Lucas passa a reportar a Caio).
4. A hierarquia atualiza sem travar (worker + startTransition). Se soltar em si mesmo ou em descendente, aparece alerta de erro.

### Pan / zoom (MVP)

- **+** / **−** no canto superior direito: zoom in/out (scale entre 0.25 e 2).
- **Centralizar**: reseta pan e zoom (translate 0,0 e scale 1).
- **Pan**: clique e arraste no fundo do canvas (área sem card) para mover a vista.

*(Atalhos de teclado não implementados no MVP; apenas botões.)*

### Busca, collapse, foco, export

- **Busca**: campo no header; contador e highlight nos cards (matchIds).
- **Collapse**: botão ▾/▸ em nós com filhos.
- **Foco**: “Focar no selecionado” no inspector.
- **Export PNG/PDF**: ref aponta para o container do OrgCanvas; export continua funcionando.

---

## Critérios de aceite

- Visual sem React Flow: sem grade pontilhada, sem controls padrão, sem minimap.
- 120 pessoas: render rápido (layout puro + divs absolutos + SVG).
- Drag & drop: ghost durante o arraste; no drop, `detectDropTarget` por bbox → validação (não em si mesmo, não em descendente) → `reparentDataset` → worker → `setOrgModel` em `startTransition`.
- Busca, highlight, collapse, foco e export PNG/PDF seguem funcionando.
- **`npm run build`** e **`npm test -- --run`** passam (26 testes).
