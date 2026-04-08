# Aprimoramentos de performance: Drag & Drop (Org Studio)

## Resumo

Melhorias aplicadas para reduzir lentidão no drag & drop: medição, hit-test por bounding box, updates em transição, worker para buildTree, debounce do fitView e memoização.

---

## 1. Medição de performance

- **App.tsx**
  - `console.time("onReparent:validateDataset")` / `console.timeEnd(...)` em torno da validação (usado no fallback síncrono).
  - `console.time("onReparent:buildTree")` / `console.timeEnd(...)` em torno do buildTree (fallback síncrono).
  - `console.time("onReparent:workerPost")` / `console.timeEnd(...)` quando o reparent usa o worker.
- **React Profiler**
  - `FlowCanvas` envolvido em `<React.Profiler id="FlowCanvas" onRender={...}>`.
  - No `onRender`, se `actualDuration > 5` ms, é logado no console (`[Profiler FlowCanvas] phase Xms`) para inspecionar reconciliação/layout.

**Como medir:** abrir DevTools → Console, fazer um drop e observar os tempos; no Profiler, focar em commits com duração alta.

---

## 2. Hit-test por bounding box (sem `elementFromPoint`)

- **graphOps.ts**
  - `getNodeIdUnderPoint` (que usava `document.elementsFromPoint`) foi substituída por **`detectDropTarget(clientX, clientY, orderedIds, nodeEls, draggedId)`**.
  - `detectDropTarget` percorre os nós na ordem visual (do último ao primeiro), lê `getBoundingClientRect()` de cada elemento em `nodeEls` e retorna o primeiro id cujo retângulo contém o ponto.
- **OrgCardNode.tsx** (novo)
  - Componente de nó do ReactFlow que renderiza o card e **registra o elemento** via `registerNodeEl(id, el)` em `useEffect` (ref no div do card).
  - Envolvido em `React.memo`.
- **FlowCanvas.tsx**
  - `useRef(new Map<string, HTMLElement>())` para guardar os elementos dos nós.
  - `registerNodeEl(id, el)` estável com `useCallback`.
  - Nós no modo domain usam `type: "orgCard"` e `data` com `registerNodeEl`, `person`, `selectedId`, `matchIds`, etc.
  - `nodeTypes = { orgCard: OrgCardNode }`.
  - Em `handleNodeDragStop`, o alvo do drop é obtido com `detectDropTarget(clientX, clientY, nodes.map(n => n.id), nodeRefs.current, node.id)`.
  - Removidos imports de `getNodeIdUnderPoint` e `NODE_ID_ATTR` (o atributo `data-nodeid` permanece em `OrgCardNode`).

---

## 3. Agrupar updates (batched)

- **App.tsx**
  - Toda atualização de estado após reparent (`setOrgModel`) está dentro de **`React.startTransition(() => { setOrgModel(...) })`** (tanto no caminho do worker quanto no fallback síncrono).
  - React 18+ já faz batching; `startTransition` marca a atualização como não urgente, reduzindo bloqueio da main thread. Não foi usado `unstable_batchedUpdates` (React 19).

---

## 4. Worker para validateDataset + buildTree

- **src/domain/buildTree.worker.ts** (novo)
  - Worker que recebe `{ dataset, requestId }` e executa `validateDataset(dataset)` e `buildTree(v.dataset, v.byId)`.
  - Envia de volta resultado serializado: `roots`, `childrenByIdEntries`, `byIdEntries`, `forest`, `warnings`, `dataset`; em caso de erro, `{ requestId, error }`.
- **App.tsx**
  - `buildTreeWorkerRef`, `buildTreeRequestIdRef`, `lastReparentDatasetRef`.
  - Em `useEffect`, cria o worker com `new Worker(new URL("./domain/buildTree.worker.ts", import.meta.url), { type: "module" })` **apenas se `typeof Worker !== "undefined"`** (evita quebrar testes em jsdom).
  - Handler `onmessage`: ignora respostas com `requestId` diferente do atual; se `error`, faz fallback síncrono usando `lastReparentDatasetRef.current` e chama `validateDataset` + `buildTree` na main thread e `setOrgModel` em `startTransition`.
  - Em **onReparent**: validações (mesmo nó, ciclo) e `reparentDataset` na main; se o worker existir, guarda o dataset em `lastReparentDatasetRef`, incrementa `requestId`, faz `worker.postMessage({ dataset: newDataset, requestId })` e retorna; senão executa validateDataset + buildTree na main e aplica com `startTransition(setOrgModel)`.

---

## 5. Debounce do fitView

- **FlowCanvas.tsx**
  - O `useEffect` que chama `reactFlowInstance.fitView({ nodes: [{ id: selectedId }], duration: 300 })` agora usa um **setTimeout de 80 ms** guardado em `fitViewTimeoutRef`.
  - Se `selectedId` / `reactFlowInstance` / `nodes` mudarem de novo antes de 80 ms, o timeout anterior é cancelado e um novo é agendado, evitando múltiplas chamadas seguidas ao fitView.

---

## 6. Memoização

- **OrgCardNode**: componente envolvido em `React.memo`.
- **FlowCanvas.tsx**
  - `handleNodeClick`, `handleNodeDragStart`, `handleNodeDragStop` com `useCallback`.
  - `nodeTypes` com `useMemo(() => ({ orgCard: OrgCardNode }), [])`.
  - `nodes`/`edges` já vinham de `useMemo`; `registerNodeEl` estável.

---

## 7. Testes de performance (passos)

1. Rodar `npm run dev`, abrir o app no browser.
2. Carregar o cenário (ex.: Demo 120).
3. Abrir DevTools → Console e (opcional) React Profiler.
4. Fazer um drag & drop; observar:
   - `onReparent:workerPost` (ou `onReparent:validateDataset` + `onReparent:buildTree` se worker não estiver ativo).
   - No Profiler, tempo de commit do `FlowCanvas` (objetivo: reduzir para &lt; 200 ms de latência percebida no drop).

---

## 8. Testes unitários

- **isDescendant**: já coberto em `tests/org/isDescendant.test.ts` (4 testes).
- **reparentDataset**: adicionado `tests/org/reparentDataset.test.ts` (4 testes: altera managerId, não altera outros, reparent para null, não muta input).

Executar: `npm run test`.

---

## 9. Arquivos alterados e passos

| Arquivo | Alteração |
|--------|-----------|
| **src/App.tsx** | Import de `React`; refs do worker e requestId/lastDataset; `useEffect` para criar worker e handler `onmessage`; `onReparent` com worker + fallback síncrono, `console.time`/`timeEnd`, `startTransition(setOrgModel)`; `React.Profiler` em volta do `FlowCanvas`. |
| **src/org/FlowCanvas.tsx** | Ref `nodeRefs` e `registerNodeEl`; uso de `detectDropTarget` e `OrgCardNode`; `nodeTypes`; `handleNodeClick`; debounce do fitView com `fitViewTimeoutRef`; dependências do `useMemo` de nodes. |
| **src/org/OrgCardNode.tsx** | Novo: nó customizado com ref e `registerNodeEl`, `React.memo`. |
| **src/lib/graphOps.ts** | Substituição de `getNodeIdUnderPoint` por `detectDropTarget` (sem `elementFromPoint`). |
| **src/domain/buildTree.worker.ts** | Novo: worker com validateDataset + buildTree e postMessage serializado. |
| **tests/org/reparentDataset.test.ts** | Novo: testes para `reparentDataset`. |

**Passos executados**

1. Medir: `console.time`/`timeEnd` em onReparent (buildTree/validateDataset/workerPost); Profiler no FlowCanvas.  
2. Hit-test: `detectDropTarget` + refs em OrgCardNode; remoção de `elementFromPoint`.  
3. Batch: `React.startTransition` em torno de `setOrgModel`.  
4. Worker: `buildTree.worker.ts`; criação condicional em App; onReparent posta para o worker; resposta aplicada em `startTransition`; fallback síncrono em erro.  
5. Debounce: fitView com setTimeout 80 ms em FlowCanvas.  
6. Memo: `React.memo(OrgCardNode)`; `useCallback`/`useMemo` nos handlers e `nodeTypes`.  
7. Testes: `npm run test` (incl. isDescendant e reparentDataset).  
8. Documentação: este arquivo.
