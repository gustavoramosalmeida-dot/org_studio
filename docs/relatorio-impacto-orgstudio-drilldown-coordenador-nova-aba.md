# Relatório de impacto — Drill-down: Coordenação abre nova aba (Org Studio)

## Contexto e objetivo

Ao clicar em um card na swimlane **COORDENAÇÃO**, abrir uma **nova aba** (`window.open`) com o Org Studio focado naquele coordenador, carregando a **estrutura completa** via snapshot do Graph (mesmo fluxo de “Atualizar do Graph”), **sem** alterar estado/scroll da aba atual e **sem** que query params de drill-down vazem para `localStorage` (evitar efeito colateral entre abas).

---

## Levantamento — comportamento atual

### Onde COORDENAÇÃO é renderizada e o clique no card

| Local | Descrição |
|-------|-----------|
| `org_studio/src/org/OrgCanvas.tsx` | A lane **Coordenação** renderiza `coordenacaoIds.map((id) => renderCard(id, { avatarSize: 64 }))` (~260–268). Mesmo `renderCard` usado em Topo, Gestão, Sem líder e TIME. |
| `org_studio/src/org/components/OrgCard.tsx` | O card inteiro tem `onClick={handleClick}` → `onSelect(id)` (~72). O botão **colapsar** (▾/▸) usa `handleToggle` com **`ev.stopPropagation()`** (~45–49), então não dispara seleção no container. Não há menu ⋮ no componente atual. |
| `org_studio/src/App.tsx` | `onSelect={setSelectedId}` passado ao `OrgCanvas` — clique em qualquer card apenas atualiza seleção (Inspector). |

**Conclusão:** hoje não há distinção de handler por swimlane; qualquer clique em card chama `setSelectedId`. Para drill-down só na **COORDENAÇÃO**, será preciso variante de render ou prop opcional (ex.: `onCardClick` por contexto / flag “lane”) sem duplicar `OrgCard` inteiro se possível.

### Snapshot do Graph (refresh)

| Local | Descrição |
|-------|-----------|
| `org_studio/src/lib/fetchGraphSnapshot.ts` | `GET` `${GRAPH_BACKEND_URL}/api/org/snapshot?rootEmail=...&max=500`. |
| `org_studio/src/App.tsx` | `handleFetchGraph()` usa `graphRootEmail.trim()`, valida com `isValidRootEmail`, chama `fetchGraphSnapshot`, `parseSnapshot`, `loadOrgFromSnapshot`, atualiza `snapshot` / `orgModel` / `selectedId` / etc. |
| `org_studio/src/App.tsx` | **Auto-fetch ao montar:** `useEffect` com `didAutoFetchRef` — se `graphRootEmail` não vazio, chama `handleFetchGraph()` uma vez (~347–354). |

### Root email e persistência

| Chave / estado | Onde |
|----------------|------|
| `org-studio:graphRootEmail` | Constante `GRAPH_EMAIL_KEY` em `App.tsx`; `getStoredGraphRootEmail()` na inicialização; `useEffect` grava quando `graphRootEmail` muda (~164–171). |
| `presentationMode` | `persistState.ts` — `getPresentationMode` / `setPresentationMode`; `App` persiste em `useEffect` ao mudar estado. |
| `inspectorVisible` | `persistState.ts` — `getInspectorVisible` / `setInspectorVisible`; `App` persiste ao mudar. |
| Demais | `searchQuery`, `collapsedIds`, etc. em `persistState.ts`. |

**Não existe** hoje leitura de **query string** na inicialização do app (busca em `src/` não encontrou `URLSearchParams` / `location.search` para config).

### Identificadores para `rootEmail` no modelo

- Snapshot (`org_studio/src/domain/snapshot/schema.ts`): `Person` tem `mail` e `userPrincipalName` opcionais.
- Adaptação (`org_studio/src/domain/adapters/snapshotToOrgDataset.ts`): `email: p.mail ?? p.userPrincipalName ?? undefined` no `OrgPerson`.
- `OrgCard` / `Avatar` usam `person?.email ?? id` como identificador de foto.

Para a URL de drill-down, alinhar com o backend: **`fetchGraphSnapshot` espera string tipo email** no query `rootEmail`. Preferência sugerida: **`userPrincipalName` primeiro ou `mail`** conforme produto — hoje o código PPT usa `rootPerson?.mail ?? rootPerson?.userPrincipalName` (`App.tsx` ~405–406).

### Cache local de snapshot por `id`

- O app **não** mantém cache persistente (IndexedDB) do dataset por `rootId` para reidratar uma aba só com `rootId=`. O estado é React + opcionalmente o último email em `localStorage`.
- **Fallback sem e-mail/UPN:** opções realistas na Fase 2: (a) **não abrir** nova aba e mostrar toast/alerta; ou (b) abrir aba com `rootId` **somente** se o backend passar a aceitar fetch por id (fora do escopo atual). **Recomendação do levantamento:** implementar **toast** e não abrir `window.open` se não houver `mail` nem `userPrincipalName` resolvíveis no nó (e documentar que `rootId` na URL exigiria evolução de API ou outro canal).

---

## Desenho da URL de drill-down (proposta para Fase 2)

Exemplo:

```text
/?rootEmail=<encodeURIComponent(UPN_ou_mail)>&presentation=1&inspector=0&autoUpdate=1
```

| Parâmetro | Efeito desejado (memória, **sem** persistir) |
|-----------|-----------------------------------------------|
| `rootEmail` | Email/UPN usado **apenas nesta aba** como raiz do `fetchGraphSnapshot`; **não** gravar em `org-studio:graphRootEmail`. |
| `presentation=1` | Modo apresentação ligado na aba; **não** chamar `persistPresentationMode(true)`. |
| `inspector=0` | Inspector oculto; **não** chamar `persistInspectorVisible(false)`. |
| `autoUpdate=1` | Disparar **uma vez** o fluxo equivalente a “Atualizar do Graph” após montar (com `rootEmail` da query). |

Precedência sugerida: **query overrides > valores iniciais lidos de `localStorage` para esta sessão**, mas **efeitos de persistência desligados** (ou condicionados) quando qualquer flag de override estiver presente, para não sobrescrever storage ao hidratar estado.

---

## Arquivos impactados (previsão — Fase 2)

| Caminho | Motivo |
|---------|--------|
| `org_studio/src/App.tsx` | Ler `URLSearchParams` no mount; estado derivado para `presentationMode` / `inspectorVisible` / `graphRootEmail` com modo “URL override”; evitar persistir quando overrides ativos; `autoUpdate` + `rootEmail` → um fetch inicial controlado. |
| `org_studio/src/lib/persistState.ts` | Possivelmente **nenhuma** mudança de API; lógica fica no `App` (não chamar setters quando URL manda). |
| `org_studio/src/org/OrgCanvas.tsx` | Callback para clique **apenas** nos cards da lane COORDENAÇÃO (ex.: `onCoordinatorDrilldown?(id)` ou envolver cards dessa lane com handler que chama `window.open` + `preventDefault`/`stopPropagation` conforme desenho). |
| `org_studio/src/org/components/OrgCard.tsx` | Opcional: prop `onClick` customizada ou `drilldown` que substitui/complementa `onSelect` só na lane Coordenação; garantir que botão colapsar continue com `stopPropagation`. |
| `org_studio/tests/...` | Testes unitários do parser de query / flags; eventual teste de integração leve (mock `window.open`). |

---

## Riscos e mitigação

| Risco | Mitigação |
|-------|-----------|
| Persistência inadvertida ao abrir aba com query | Desacoplar: inicializar state a partir da URL e **não** executar `useEffect` que persiste `graphRootEmail` / `presentationMode` / `inspectorVisible` quando `hasUrlOverrides === true`. |
| `didAutoFetchRef` conflita com `autoUpdate` | Unificar: uma única lógica de “fetch inicial” que respeita `rootEmail` da URL e flag `autoUpdate`. |
| Clique dispara drag (pointer) | Drill-down deve ser **click**; DnD usa `pointerdown` — validar que abrir aba não inicia drag (ex.: clique simples sem movimento). |
| Duas definições de “email” | Centralizar helper `resolveRootEmailForGraph(person)` → UPN || mail. |

---

## Plano de teste (aceite)

- **A:** Clique em coordenador → `window.open` com URL esperada; aba atual sem navegação (mesma URL).
- **B:** Nova aba com `autoUpdate=1` carrega organograma com root no coordenador.
- **C:** Ajustar apresentação/inspector na nova aba não altera `localStorage` visto pela aba original (teste manual com duas abas ou inspeção de storage).
- **D:** Nó sem mail/UPN → comportamento acordado (toast / não abrir).

---

## Próximo passo

Implementação (**Fase 2**) somente após confirmação explícita: **"pode implementar"**.
