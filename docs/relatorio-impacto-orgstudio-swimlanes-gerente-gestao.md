# Relatório de impacto — Swimlanes apresentação (GERENTE / GESTÃO condicional / COORDENAÇÃO / TIME)

## Contexto

A UI atual organiza o organograma em swimlanes **Topo / Gestão / Coordenação / Time** (`OrgCanvas`). Para **modo apresentação**, o produto quer:

- Não usar o rótulo **"TOPO"** — passar a **"GERENTE"**.
- Exibir a faixa **GESTÃO** apenas quando a hierarquia tiver **três níveis de liderança abaixo do root** (critério objetivo abaixo).
- Quando **GESTÃO** não existir, **COORDENAÇÃO** deve receber os **líderes diretos do root** (incluindo quem hoje cairia em “gestão” por papel estrutural), preservando **TIME** em colunas por líder com leafs diretos e demais regras já documentadas.

## Objetivo (regras de negócio)

1. Em **apresentação**: renomear a swimlane do topo **TOPO → GERENTE** (nunca exibir "TOPO" nesse modo).
2. **GESTÃO** só existe se houver “3º nível” de liderança sob o root, no sentido: existe pelo menos um direto do root que é líder **e** tem pelo menos um subordinado que também é líder (encadeamento root → líder A → líder B → …).
3. Sem **GESTÃO**: **COORDENAÇÃO** = todos os líderes diretos do root (critério a implementar alinhado aos papéis `manager`/`coordinator` atuais).
4. Com **GESTÃO**: manter semântica próxima à atual — **GESTÃO** = gestores no sentido “lideram outros líderes”; **COORDENAÇÃO** = coordenadores (e mistos conforme especificação da Fase 2).
5. Não regressar: **busca**, **contadores**, **DnD**, **PPT** (server não monta swimlanes hoje).

---

## Levantamento — comportamento atual (código)

### Onde as swimlanes são montadas

| Responsabilidade | Arquivo |
|------------------|---------|
| Agregação `top` / `gestao` / `coordenacao` / `timeByLeader` / `leaderOrder` | `org_studio/src/org/levels/groupByLanes.ts` |
| Renderização das seções, títulos e colunas TIME | `org_studio/src/org/OrgCanvas.tsx` |
| Estilo e tipografia (incl. título maior se `presentationMode`) | `org_studio/src/org/levels/SwimlaneSection.tsx` |

### Labels "Topo", "Gestão", "Coordenação", "Time"

- Definidos **em texto fixo** em `OrgCanvas.tsx` (~235–291), nas props `title` de cada `SwimlaneSection`:
  - `"Topo"`, `"Gestão"`, `"Coordenação"`, `"Time"`, e `"Sem líder (dados incompletos)"` para órfãos.

### Como GESTÃO e COORDENAÇÃO são preenchidas hoje

- `groupByLanes` usa `buildRoleKindById` (`org_studio/src/domain/orgSelectors.ts`):
  - **member**: sem subordinados diretos.
  - **coordinator**: tem subordinados e **todos** são members.
  - **manager**: tem subordinados e **pelo menos um** subordinado tem subordinados (lidera outro “líder”).
- Para **cada root** visível, entre os **filhos diretos**:
  - `role === "manager"` → lista `gestao`.
  - `role === "coordinator"` → lista `coordenacao`.
- **TIME**: para cada candidato em `[...coordenacao, ...gestao, ...top]` (nessa ordem), se o líder tiver leafs diretos (`role === "member"`), monta coluna e `leaderOrder`.

### `presentationMode` hoje

- `OrgCanvas` recebe `presentationMode` e repassa a `SwimlaneSection` para **aumentar** o título (`text-lg font-bold` vs `text-xs`).
- **Não** altera a lógica de `groupByLanes` nem os títulos das faixas — ou seja, **"Topo"** aparece igual em modo normal e apresentação.

### PPT / backend

- Nenhuma referência a swimlanes ou `groupByLanes` em `org_studio/server` (grep). Impacto esperado só no **cliente** que renderiza o canvas.

### Testes existentes

- Não há testes unitários atuais para `groupByLanes` ou `OrgCanvas` swimlanes (apenas UI tests em `tests/ui/` para App). A Fase 2 deve adicionar testes em `tests/org/` (ou equivalente) para o helper e cenários de lanes.

---

## Arquivos impactados (previsão — Fase 2)

| Caminho | Natureza da mudança |
|---------|---------------------|
| `org_studio/src/org/levels/groupByLanes.ts` | Estender entrada (ex.: `presentationLayout` / flags) e/ou ramificar `gestao`/`coordenacao`/`leaderOrder` quando não houver tier GESTÃO; exportar `shouldShowGestaoTier` (ou arquivo adjacente). |
| `org_studio/src/domain/orgSelectors.ts` | Opcional: reutilizar `Map` de subordinados; o helper pode receber `childrenById` já usado como “direct reports”. |
| `org_studio/src/org/OrgCanvas.tsx` | Título topo: **"Gerente"** vs **"Topo"** conforme `presentationMode`; render condicional da seção **Gestão**; possivelmente não renderizar swimlane vazia. |
| `org_studio/src/org/levels/SwimlaneSection.tsx` | Provável **sem** mudança (só recebe `title`); a menos que se centralize capitalização. |
| `org_studio/tests/org/*.test.ts` | Novos testes: `shouldShowGestaoTier` + cenários A/B/C de `groupByLanes` / integração mínima. |

**Documentação interna:** `org_studio/docs/SWIMLANES-COLUNAS-TIME.md` pode precisar atualização após a implementação (opcional, não bloqueia GATE).

---

## Mudanças por módulo (esboço Fase 2)

1. **Helper** `shouldShowGestaoTier({ rootId, directReportsById })` conforme especificação do usuário (varredura nos diretos do root e subordinados que também lideram).
2. **`groupByLanes`**: quando o tier GESTÃO estiver desligado para apresentação, realocar diretos do root para `coordenacao` (e esvaziar `gestao`), recalculando `timeByLeader` / `leaderOrder` de forma consistente com a ordem desejada (coordenação + gestão + topo, ou conforme desenho final).
3. **`OrgCanvas`**: `title={presentationMode ? "Gerente" : "Topo"}` (ou só renomear em apresentação); ocultar seção Gestão quando `gestao.length === 0` **após** nova lógica (evitar faixa vazia em apresentação com 2 níveis).

---

## Riscos

| Risco | Mitigação |
|-------|-----------|
| `leaderOrder` / `orderedIds` (DnD) divergirem da ordem visual | Recalcular `orderedIds` a partir das mesmas listas `lanes` após mudança. |
| Contadores de subtítulo (nº de pessoas) incoerentes | Revisar fórmulas por faixa após mover IDs entre gestão/coordenação. |
| Cenário misto (gestor + coord direto ao root) | Cobrir com teste C explicitamente. |
| Modo normal vs apresentação | Definir se **"Topo"** permanece no modo normal (recomendado no relatório do usuário como padrão). |

---

## Plano de teste (aceite)

- **A** — 2 níveis (root → coords → membros): `shouldShowGestaoTier === false`; faixas GERENTE, COORDENAÇÃO, TIME; sem GESTÃO; nunca "TOPO" em apresentação.
- **B** — 3 níveis (root → gestores → coords → membros): `shouldShowGestaoTier === true`; GERENTE, GESTÃO, COORDENAÇÃO, TIME.
- **C** — Misto: GESTÃO com gestor(es); COORDENAÇÃO com coord direto ao root + coords abaixo do gestor.
- Regressão: busca App, PPT, colapso, warnings (smoke).

---

## Próximo passo

Implementação (**Fase 2**) somente após confirmação: **"pode implementar"**.
