# Relatório de Impacto — Org Studio: Root inválido (email não encontrado) quebra árvore / zera TIME

**Data:** 2025  
**Escopo:** Resolver root de forma segura; banner e ações quando root não encontrado  
**Fase:** 1 — Levantamento e Relatório (**nenhuma alteração de código nesta fase**)

- **Levantamento:** onde o root é resolvido e por que a árvore zera → **Seção 2**.  
- **Arquivos impactados (paths exatos)** → **Seção 3**.  
- **Desenho do comportamento (resolveRoot, Snapshot mode, UI/UX)** → **Seção 4**.

---

## 1. Contexto e objetivo

### Sintoma
- Em modo Snapshot aparecem apenas TOPO/GESTÃO; COORDENAÇÃO e TIME ficam com 0 pessoas.
- No header surge "0 resultados".
- Causa: root (email ou id) pode estar inválido (ex.: `@brq.co`) ou não existir no snapshot importado.

### Objetivo
1. Impedir que "root inexistente" deixe a UI em estado confuso (árvore vazia / zeros).
2. Em Snapshot, o root deve ser resolvido pelos dados do snapshot (ou escolhido pelo usuário), sem depender de `graphRootEmail` inválido.
3. Quando o root não for encontrado: mostrar aviso claro + ações (Escolher root / Limpar root / Usar root detectado).

---

## 2. Onde o root é resolvido hoje

### Backend (Graph)
- **`server/src/graph/fetchOrgSnapshot.ts`**  
  - Root é obtido por email: `getUserByEmail(client, rootEmail)`.  
  - Se não encontrar: lança `ROOT_NOT_FOUND` (front trata e mostra `graphError`).  
  - Snapshot retornado tem `rootId: root.id` (GUID).  
  - **Não** roda em “Snapshot mode” (import/demo); só quando chama “Atualizar do Graph”.

### Frontend – pipeline de snapshot
- **`src/domain/adapters/snapshotToOrgDataset.ts`**  
  - Usa `snapshot.rootId` direto: `rootIds: [snapshot.rootId]`.  
  - Não valida se `rootId` existe em `peopleById`.

- **`src/domain/org/buildTree.ts`**  
  - `inferRoots(dataset, byId, childrenById)`:  
    - Se `dataset.rootIds` existe e tem length > 0:  
      `return dataset.rootIds.filter((id) => byId.has(id))`.  
    - Se o `rootId` do snapshot **não** está em `byId` (ex.: id/email inválido), o filtro retorna **[]**.  
    - Não há fallback nesse ramo: **roots = []** → floresta vazia → TOPO/GESTÃO/COORDENAÇÃO/TIME zerados.

- **`src/domain/pipeline/loadOrgFromSnapshot.ts`**  
  - Chama `snapshotToOrgDataset(snapshot)` → `validateDataset` → `buildTree`.  
  - Não normaliza nem valida `snapshot.rootId` antes.

### Frontend – onde snapshot/root são usados
- **`src/App.tsx`**  
  - `snapshot` e `orgModel` vêm de: DEMO inicial, import file, fetch Graph, auto-fetch no mount.  
  - Após import: `setSnapshot(parsed)`, `setOrgModel(loadOrgFromSnapshot(parsed))`, `setSelectedId(parsed.rootId)`.  
  - Após fetch Graph: idem com `parsed.rootId`.  
  - `rootIdForInspector = orgModel?.roots[0] ?? null` (pode ser `null` se `roots = []`).  
  - `graphRootEmail` vem do localStorage; auto-fetch usa esse email no mount.  
  - Não há hoje: validação “root existe no snapshot”, nem banner de root inválido, nem “Escolher root / Limpar root”.

- **`src/org/OrgCanvas.tsx`**  
  - Usa `orgModel.roots` e `orgModel.childrenById` (vindos de `loadOrgFromSnapshot`).  
  - Se `roots = []`, as lanes (TOPO/GESTÃO/COORDENAÇÃO/TIME) ficam vazias ou só parcialmente preenchidas.

- **`src/org/OrgSearch.tsx`** + header  
  - “0 resultados” aparece quando a busca não encontra ninguém; pode coincidir com root inválido (árvore vazia).

### Conclusão do levantamento
- O “root inválido” que quebra a árvore ocorre quando:
  - Snapshot é **importado** (ou carregado de demo) com `rootId` que **não** existe em `peopleById`, **ou**
  - Por algum bug/fonte externa o snapshot chega com `rootId` inconsistente.
- Em **modo Graph**, o backend já garante root válido (ou falha com ROOT_NOT_FOUND). O problema é **modo Snapshot** (arquivo/demo) e a reutilização de `graphRootEmail` quando o snapshot atual não foi obtido por esse email.

---

## 3. Arquivos impactados (lista exata)

| Caminho | Descrição |
|--------|-----------|
| **Novo** `org-studio/src/domain/root/resolveRoot.ts` (ou `src/lib/resolveRoot.ts`) | Função única `resolveRoot({ snapshot, graphRootEmail })` → `{ rootId, status, message, suggestions }`; lógica de fallback (sem manager / primeiro id). |
| `org-studio/src/domain/snapshot/schema.ts` | Opcional: `meta?: { rootId?: string; rootUpn?: string }` para persistir root preferido no snapshot. |
| `org-studio/src/domain/adapters/snapshotToOrgDataset.ts` | Usar root resolvido (receber `rootId` já validado ou vir de snapshot com root corrigido). |
| `org-studio/src/domain/pipeline/loadOrgFromSnapshot.ts` | Antes de `buildTree`: chamar `resolveRoot` (ou receber snapshot já com `rootId` corrigido) e passar `rootIds` válidos ao dataset; eventualmente retornar `rootResolution: { status, message, suggestions }` para a UI. |
| `org-studio/src/domain/org/buildTree.ts` | Opcional: em `inferRoots`, quando `dataset.rootIds` existe mas após `filter(id => byId.has(id))` sobra `[]`, fazer fallback para “pessoas sem manager” e não retornar `[]`. Mantém compatibilidade com pipeline que já corrige root antes. |
| `org-studio/src/App.tsx` | Após carregar snapshot (import / Graph / demo): chamar `resolveRoot`; se `status !== 'ok'`, mostrar banner com mensagem + [Escolher root] [Limpar root salvo] [Usar root detectado]; persistir/limpar `graphRootEmail` conforme ações; “Limpar busca” quando search ativa e 0 resultados. |
| `org-studio/src/components/BrqHeader.tsx` ou novo componente | Não esconder o banner de root inválido em modo apresentação (deixar visível, mesmo que discreto). |
| `org-studio/src/org/OrgSearch.tsx` ou `App.tsx` | Botão [Limpar busca] quando `searchQuery` ativa e `matchIds.size === 0`. |
| `org-studio/docs/relatorio-impacto-orgstudio-root-invalido.md` | Este documento. |

**Testes**
- **Novo** `org-studio/src/domain/root/resolveRoot.test.ts` (ou em `tests/`) | Testes unitários de `resolveRoot`: rootId no snapshot existe; não existe e fallback; múltiplas raízes; etc.

---

## 4. Desenho do comportamento correto

### A) Resolver root (função única)
- **Assinatura (sugestão):**  
  `resolveRoot({ snapshot, graphRootEmail?: string }): ResolveRootResult`
- **Retorno:**  
  - `rootId: string` — id a usar como root (sempre um id que existe em `snapshot.peopleById`).  
  - `status: 'ok' | 'not_found' | 'fallback'`.  
  - `message: string` — ex.: "Root não encontrado no snapshot: gustavoalmeida@brq.co".  
  - `suggestions: string[]` — ex.: ["Corrigir email", "Escolher root", "Limpar root salvo"].
- **Lógica:**  
  1. Se `snapshot.meta?.rootId` existe e está em `peopleById`, usar e retornar `status: 'ok'`.  
  2. Senão, se `snapshot.rootId` existe em `peopleById`, usar e retornar `status: 'ok'`.  
  3. Senão, tentar resolver por `graphRootEmail`: buscar em `peopleById` alguém com `mail` ou `userPrincipalName` igual a `graphRootEmail`; se achar, usar e retornar `status: 'fallback'` (ou `'ok'`).  
  4. Senão, **fallback estrutural**: pessoas sem manager em `baselineManagerById`; se uma só, usar; se várias, usar a primeira e `status: 'fallback'` + message.  
  5. Último fallback: primeiro id em `peopleById`; `status: 'fallback'`.  
  Assim, **sempre** há um `rootId` válido e a árvore não zera.

### B) Snapshot mode
- Ao carregar snapshot (import ou demo):  
  - Chamar `resolveRoot({ snapshot, graphRootEmail })`.  
  - Substituir `snapshot.rootId` pelo `rootId` retornado (ou criar snapshot normalizado com esse root) antes de `loadOrgFromSnapshot`.  
  - Guardar `rootResolution: { status, message, suggestions }` para a UI.  
- **Não** usar `graphRootEmail` como “verdade” no snapshot sem validar que existe em `peopleById`; usar apenas como hint para resolver e para mensagens.

### C) UI/UX
- Quando `rootResolution.status !== 'ok'`:  
  - Banner no topo (não some em modo apresentação):  
    - Ex.: "Root não encontrado. Usando fallback: Ricardo."  
    - Botões: [Escolher root] [Limpar root salvo] [Usar root detectado] (conforme sugestões).  
- **Escolher root:** abrir modal/lista com pessoas do snapshot; ao escolher, atualizar root (patch snapshot/dataset e recarregar org).  
- **Limpar root salvo:** limpar `graphRootEmail` do localStorage e estado; manter snapshot atual com root já resolvido (fallback).  
- **Usar root detectado:** aceitar o fallback e fechar aviso (persistir que o usuário “aceitou” o root atual).  
- Se houver `searchQuery` ativa e "0 resultados": mostrar botão [Limpar busca].

### D) Guardrail
- Se `graphRootEmail` for inválido (ex.: só “@brq.co”) ou root não for encontrado no snapshot:  
  - Não tratar esse email como root válido; persistir ou não no localStorage conforme política (ex.: persistir mas com flag “inválido” ou só limpar ao clicar “Limpar root salvo”).  
  - Evitar que um único email inválido force `roots = []` no buildTree.

---

## 5. Riscos e mitigação

| Risco | Mitigação |
|-------|-----------|
| Regressão em modo Graph | Resolver root só quando necessário (ex.: após import/demo); em fetch Graph o backend já retorna rootId válido; manter fluxo atual. |
| Múltiplas raízes no snapshot | resolveRoot escolhe uma (ex.: primeira sem manager) e registra em message/suggestions; no futuro, “Escolher root” pode listar candidatos. |
| Performance | resolveRoot é O(n) em pessoas; executar uma vez ao carregar snapshot. |
| Persistência de root | Se guardar `snapshot.meta.rootId`, garantir que export/import preservem meta (schema já permite meta opcional). |

---

## 6. Plano de teste (smoke)

- **Root email inválido (@brq.co)** salvo + snapshot importado com ids diferentes → banner + fallback + botões [Escolher root] [Limpar root salvo] [Usar root detectado]; árvore não vazia.  
- **Import snapshot** com rootId que não existe em peopleById → root resolvido por fallback; TIME/COORDENAÇÃO coerentes com a árvore.  
- **Modo apresentação** com root em fallback → banner visível (discreto).  
- **Busca ativa com 0 resultados** → botão [Limpar busca] visível e funcional.

---

## 7. Resumo

- **Causa raiz:** `snapshot.rootId` pode não estar em `peopleById` (import/demo); `inferRoots` devolve `[]` e a árvore fica vazia.  
- **Arquivos impactados:** novo `resolveRoot` + pipeline (loadOrgFromSnapshot / snapshotToOrgDataset) + buildTree (opcional) + App (banner, ações, guardrail) + OrgSearch/header (Limpar busca) + testes.  
- **Comportamento alvo:** root sempre resolvido para um id existente; aviso claro e ações quando status não for `ok`; Snapshot mode não depende de graphRootEmail inválido.

---

**Fim do Relatório de Impacto — Fase 1.**  
Aguardando confirmação explícita **“pode implementar”** para prosseguir à Fase 2 (implementação).
