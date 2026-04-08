# Missão OrgCanvas — Entregável

## Lista de arquivos criados/alterados/removidos

### Alterados (alinhados ao spec)

| Arquivo | Mudança |
|---------|---------|
| **`src/org/layout/computeLayout.ts`** | Constantes do spec: `NODE_W=220`, `NODE_H=90`, `GAP_X=40`, `GAP_Y=50`. `NodePosition` com `depth` e `row`. Retorno inclui `bounds: { width, height }`. |
| **`src/org/render/EdgesSvg.tsx`** | Usa `NODE_W`/`NODE_H`; curva **cubic bezier** (C) de bottom-center do pai ao top-center do filho; `className="absolute inset-0 pointer-events-none"`. |
| **`src/org/components/OrgCard.tsx`** | `w-[220px]`, `min-h-[90px]`; nova prop `dropTarget?: boolean` para outline emerald durante DnD. |
| **`src/org/OrgCanvas.tsx`** | **Só modo domain**: props `orgModel`, `selectedId`, `onSelect`, `collapsedIds`, `onToggleCollapse`, `matchIds`, `focusVisibleIds`, `focusLayoutRoot`, `onReparent`, `onDraggingIdChange`, `presentationMode`. Container `overflow-hidden`; zoom entre 0.5 e 1.6; pan por pointer no fundo; **drop target highlight** (dropTargetId durante move, outline no card); **ctrl+wheel** para zoom; controles + / − / Centralizar; em modo apresentação controles de zoom ocultos. |
| **`src/App.tsx`** | Removidos: `useDomainModel`, toggle DEV domain, modo legado (FlowCanvas com snapshot/managerById), `override`, `fanEnabled`/`fanDepth`/`fanDirection`, `managerById`, `visibleIds`, bloco "Modo Leque" no inspector. Só renderiza `<OrgCanvas />` quando `orgModel` existe; passa `presentationMode`; ref de export continua no container do OrgCanvas. |

### Não mexidos (conforme spec)

- `src/domain/**` (org, snapshot, adapters, pipeline, worker)
- `src/lib/persistState.ts` (funções `getUseDomainModel`/`setUseDomainModel` permanecem no arquivo; App não as usa mais)
- `src/lib/subtreeFocus.ts`
- Testes do domain (`tests/org/*`, pipeline, adapters, snapshots)
- Testes UI: sem alteração de selectors; todos passando

### Removidos / já removidos antes

- React Flow e CSS (já removidos)
- `FlowCanvas.tsx` (já removido)
- Uso de Background/Controls/MiniMap (já removido)

---

## Passo a passo de teste manual (demo-120: arrastar Lucas → Caio)

1. **`npm run dev`** — o app carrega; em dev o efeito de carregar demo-120 ao abrir pode estar ativo (ver `useEffect` que faz fetch de `demo-120.json`). Se não carregar sozinho, use o botão **Demo 120** no header.
2. Localize **Lucas** e **Caio** no organograma (busca ou rolagem).
3. **Arrastar Lucas para Caio**:  
   - Pressione no card de **Lucas** e arraste.  
   - Um ghost segue o cursor; o card sob o cursor (drop target válido) ganha **outline verde** (emerald).  
   - Solte em cima do card de **Caio**.  
   - A árvore atualiza (Lucas passa a reportar a Caio) sem travar; rebuild no worker + `startTransition`.
4. **Validações**:  
   - Soltar em si mesmo → barra vermelha: "Não pode soltar em si mesmo."  
   - Soltar em um descendente (criaria ciclo) → "Operação inválida: criaria ciclo."
5. **Pan**: clique e arraste no fundo do canvas (área sem card).  
6. **Zoom**: botões **+** / **−** no canto ou **Ctrl + roda do mouse**. **Centralizar** reseta pan e zoom.  
7. **Modo apresentação**: ative no header; os controles de zoom do canvas somem.  
8. **Busca**, **collapse/expand** (▾/▸), **Focar no selecionado**, **Export PNG/PDF**: devem seguir iguais.

---

## Critérios de aceite

- Canvas custom: fundo liso, sem grid React Flow, sem controles/minimap do Flow.
- demo-120 renderiza sem travar.
- Drag & drop suave; reparent funciona; drop target com outline; erros em barra no topo.
- Busca + highlight, collapse/expand, foco, modo apresentação, warnings, export PNG/PDF funcionando.
- **`npm test`** e **`npm run build`** passam.
