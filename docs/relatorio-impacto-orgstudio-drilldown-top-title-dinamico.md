# Relatório de impacto — Título dinâmico da faixa superior (apresentação: Gerente / Coordenador / Colaborador)

## Contexto

No **modo apresentação**, a primeira swimlane usa hoje um título **fixo** “Gerente” (`OrgCanvas.tsx`), enquanto o texto “Topo” permanece no modo normal. Após drill-down de um **coordenador** (nova aba com `presentation=1` e root = coordenador), o rótulo “GERENTE” fica semanticamente errado: o root real é **coordenador** (ou, em edge, apenas colaborador sem equipe).

## Objetivo

- **Apresentação:** título da primeira faixa derivado do **papel do root** no domínio:
  - `manager` → **Gerente**
  - `coordinator` → **Coordenador**
  - sem subordinados / papel `member` → **Colaborador** (edge)
- **Modo normal:** manter **“Topo”** (sem mudança).

---

## Levantamento — código atual

### Onde o papel é calculado

| Item | Local |
|------|--------|
| `RoleKind` | `org_studio/src/domain/orgSelectors.ts` — `"manager" \| "coordinator" \| "member"` |
| `buildRoleKindById(...)` | Mesmo arquivo — classifica **todos** os nós com base em subordinados diretos (`directReportsByManager` / `childrenById`). |
| Uso no agrupamento de lanes | `org_studio/src/org/levels/groupByLanes.ts` — chama `buildRoleKindById` e mantém `roleById` **apenas dentro** da função; o retorno `Lanes` **não** expõe o papel do root. |

**Nota de vocabulário:** no domínio o “leaf” é modelado como **`member`** (sem subordinados). Para o tipo `rootRoleKind` pedido (`manager | coordinator | leaf`), na implementação mapear **`member` → `leaf`** apenas no campo exportado (ou usar literal `leaf` no tipo de retorno derivado de `roleById[rootId] === "member"`).

### Onde o título do topo é definido

| Arquivo | Comportamento |
|---------|----------------|
| `org_studio/src/org/OrgCanvas.tsx` (~249) | `title={presentationMode ? "Gerente" : "Topo"}` — fixo em apresentação. |
| `org_studio/src/org/levels/SwimlaneSection.tsx` | Aplica `uppercase` no CSS — os rótulos aparecem como GERENTE / TOPO visualmente. |

### `presentationMode` e labels

- `presentationMode` altera **gap** do container, tamanho do título na seção e a lógica de **lanes** em `groupByLanes` (já existente); o rótulo da primeira faixa é independente e hoje **não** depende de `lanes` além de contagem no subtítulo.

---

## Arquivos impactados (previsão — Fase 2)

| Caminho | Alteração esperada |
|---------|---------------------|
| `org_studio/src/org/levels/groupByLanes.ts` | Incluir no retorno `rootRoleKind: "manager" \| "coordinator" \| "leaf"` (ou equivalente alinhado ao domínio); regra: derivar de `roleById` para o(s) root(s) escolhido(s) — ver risco multi-root abaixo. Atualizar tipo `Lanes`. |
| `org_studio/src/org/OrgCanvas.tsx` | Calcular `topTitle` a partir de `lanes.rootRoleKind` e `presentationMode` (mapa Gerente / Coordenador / Colaborador vs Topo). |
| `org_studio/tests/org/groupByLanes.presentation.test.ts` (e/ou novo arquivo) | Cenários: root manager, root coordinator, root member (solo). |

**Provável sem mudança:** `SwimlaneSection.tsx`, `orgSelectors.ts` (já expõe `buildRoleKindById`).

---

## Solução proposta (Fase 2)

1. **`groupByLanes`:** após `buildRoleKindById`, definir `rootRoleKind` para o root “de referência” (recomendação: **primeiro** id em `top` após filtro `baseVisible`, alinhado à ordem de `roots`; se `top` vazio, fallback `"leaf"`).
2. **`OrgCanvas`:** substituir o ternário fixo por mapeamento `rootRoleKind` → string de título em apresentação; modo normal permanece `"Topo"`.

---

## Riscos

| Risco | Mitigação |
|-------|-----------|
| **Múltiplos roots** na floresta com papéis distintos | Título único pode não representar todos; documentar que reflete o **primeiro root visível** em `lanes.top` (ou política explícita na Fase 2). |
| Regressão visual (texto longo “Coordenador”) | `SwimlaneSection` já trunca via layout; validar em telas estreitas. |
| Foco / `visibleIds` reduz o conjunto | Garantir que `rootRoleKind` use o mesmo root que alimenta `lanes.top` após filtros. |

---

## Plano de teste

- Drill-down abre aba com root coordenador → primeira faixa **Coordenador** (apresentação).
- Snapshot com root gerente → **Gerente**.
- Edge: root sem reports (se aplicável ao modelo) → **Colaborador**.
- Modo normal: continua **Topo** em todos os casos.

---

## Próximo passo

Implementação (**Fase 2**) após confirmação: **"pode implementar"**.
