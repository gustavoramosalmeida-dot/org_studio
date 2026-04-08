# Relatório de Impacto — Org Studio: Polimento final para reunião

**Data:** 2025  
**Escopo:** Avatares + Modo Apresentação + PPT resiliente  
**Fase:** 1 — Levantamento e Relatório (**nenhuma alteração de código nesta fase**)

- **Levantamento de Impacto:** lista exata de módulos/arquivos → **Seção 2**.
- **Relatório completo:** contexto, mudanças por módulo, riscos, plano de teste, compatibilidade → **Seções 1 e 3–7**.

---

## 1. Contexto e Objetivo

### Contexto
- Org Studio (React + Vite + TS) consome Microsoft Graph via backend Node/Express.
- UI exibe organograma por seções (TOPO / GESTÃO / COORDENAÇÃO / TIME), com cards e fotos (proxy de foto já implementado).
- Objetivo: fechar a experiência para telão/reunião, evitar travamentos por excesso de imagens e garantir que a geração de PPT não quebre com template incompleto.

### Objetivos
1. **Avatares:** boa performance (lazy + cache + tamanhos corretos por contexto).
2. **Modo Apresentação:** experiência “pronta para telão” (controles reduzidos, maior legibilidade).
3. **PPT:** se faltar placeholder/shape no template, não quebrar — logar/avisar e continuar; agregar e exibir warnings ao final.

---

## 2. Arquivos impactados (lista exata)

### Backend (server)
| Caminho | Descrição |
|--------|-----------|
| `org-studio/server/src/graph/photo.ts` | Cache TTL/negative já existe; possível ajuste de header `Cache-Control` (ex.: `private, max-age=21600`); garantir que logs não exponham token; opcional: log com id encurtado/hash. |
| `org-studio/server/src/routes/graph.ts` | Ajuste de `Cache-Control` na resposta da foto (ex.: `private, max-age=21600`); logs sem dados sensíveis. |
| `org-studio/server/src/ppt/generatePpt.ts` | Hardening: já existem `safeSetText`/`safeSetImage` com try/catch; agregar lista de warnings durante a geração; retornar warnings (ex.: via header ou resposta). |
| `org-studio/server/src/routes/ppt.ts` | Se for retornar warnings ao front: ler resultado de `generatePptFromTemplate` (buffer + warnings) e expor warnings (ex.: header `X-Ppt-Warnings` ou corpo em respostas alternativas). |

### Frontend
| Caminho | Descrição |
|--------|-----------|
| `org-studio/src/components/Avatar.tsx` | Alinhar props ao spec (`idOrUpn`, `displayName`, `size`, `className`); garantir `loading="lazy"`, `decoding="async"`, `onError` sem loop; suporte a tamanhos 24/32/48/64/96. |
| `org-studio/src/org/components/OrgCard.tsx` | Já usa `Avatar`; definir tamanhos por contexto (TIME: 48 ou 32; Coordenação/Topo: 64) via props ou contexto. |
| `org-studio/src/App.tsx` | Modo apresentação: esconder mais controles quando ativo (email, snapshot chip, Importar, Fullscreen, Logoff, etc.); Inspector: adicionar `Avatar` no bloco “Selecionado” (size 96); opcional: exibir toast “Gerado com avisos” quando PPT retornar warnings. |
| `org-studio/src/components/BrqHeader.tsx` | Em modo apresentação: esconder ou simplificar chip de snapshot, `leftExtras` (ex.: “Shadow org”), e eventualmente reduzir ações à direita (manter só “Sair apresentação” e “Gerar PPT” se desejado). |
| `org-studio/src/org/OrgCanvas.tsx` | Já recebe `presentationMode`; eventual ajuste de espaçamento (gap) e densidade quando ativo. |
| `org-studio/src/org/levels/SwimlaneSection.tsx` | Já usa `presentationMode` (título text-base vs text-xs); eventual aumento de contraste/tipografia para telão. |
| `org-studio/src/lib/persistState.ts` | Já persiste `presentationMode`; sem mudança funcional prevista. |
| `org-studio/src/config.ts` | Sem mudança prevista (apenas referência para Avatar/API). |
| `org-studio/tailwind.config.cjs` ou `org-studio/src/index.css` | Opcional: classes utilitárias para modo apresentação (fonte maior, contraste) se não for tudo inline/className. |

### PPT (lógica de template)
| Caminho | Descrição |
|--------|-----------|
| `org-studio/server/src/ppt/generatePpt.ts` | Único arquivo de mapeamento de shapes/placeholders; hardening já parcial (safeSetText, safeSetImage, fallback CON_IMG); agregar array de warnings e retornar junto ao buffer (ou assinatura que permita ao route expor warnings). |

### Documentação / outros
| Caminho | Descrição |
|--------|-----------|
| `org-studio/docs/relatorio-impacto-orgstudio-polimento-reuniao.md` | Este documento (criado/atualizado na Fase 1). |

---

## 3. Mudanças por módulo

### A) Avatares (frontend)
- **Avatar.tsx:**
  - Props: manter/compatibilizar `id` (idOrUpn), `name` (displayName), `size`, `className`; opcional `photoSize` por contexto.
  - Garantir `<img loading="lazy" decoding="async">` e `onError` que seta fallback uma vez (evitar loop).
  - Fallback: iniciais em círculo (já implementado).
- **OrgCard:** já usa Avatar; passar `size`/`photoSize` conforme contexto (TIME 48 ou 32; demais 64) se OrgCard for usado em vários contextos, ou manter 32/48 atual e padronizar TOPO/COORDENAÇÃO/TIME via props.
- **Inspector (App.tsx):** adicionar `<Avatar id={selectedPerson?.email ?? selectedId} name={selectedPerson?.displayName ?? "—"} size={96} />` no bloco “Selecionado”.

### B) Fotos (backend)
- **photo.ts:**
  - Manter TTL 6h, limite 500, negative cache 15 min (já implementado).
  - Em logs: não logar token; em DEBUG, logar apenas status e identificador encurtado (ex.: hash do id) se necessário.
- **routes/graph.ts:**
  - Alterar header para `Cache-Control: private, max-age=21600` (6h em segundos) na resposta 200 da foto.
  - Manter 204 sem body quando não houver foto.

### C) Modo Apresentação (frontend)
- **App.tsx:**
  - Quando `presentationMode === true`: já esconde email, Atualizar do Graph, erro Graph, Demo, Importar, Fullscreen, Logoff, etc. (condicionados a `!presentationMode`).
  - Revisar se todos os controles “técnicos” estão sob `!presentationMode`; esconder também chip de snapshot e leftExtras no header (passar `leftExtras={null}` ou condicionar no App).
- **BrqHeader.tsx:**
  - Aceitar prop opcional `presentationMode` (ou receber `snapshotLabel` vazio / `leftExtras` null) para esconder chip e “Shadow org” em modo apresentação.
- **OrgCanvas / SwimlaneSection:**
  - Aumentar leve contraste/fonte em títulos e cards quando `presentationMode` (ex.: text-base ou text-lg em títulos, gap maior).
- **Persistência:** manter `getPresentationMode` / `setPresentationMode` em `persistState.ts`; sem alteração.

### D) PPT resiliente (backend + frontend)
- **generatePpt.ts:**
  - Coletar warnings em um array (ex.: “Placeholder CAPA_TITLE não encontrado”, “Falha ao setar CON_META”).
  - Cada `safeSetText`/`safeSetImage` que não encontrar shape ou falhar no modify: adicionar string ao array; não lançar.
  - Retornar objeto `{ buffer, warnings }` em vez de só buffer (ou assinatura compatível).
- **routes/ppt.ts:**
  - Chamar `generatePptFromTemplate` e obter `buffer` + `warnings`.
  - Enviar buffer como hoje (attachment).
  - Expor warnings ao front: ex.: header `X-Ppt-Warnings: base64(JSON.stringify(warnings))` ou resposta 200 com header customizado.
- **App.tsx (handleGeneratePpt):**
  - Após resposta 200, ler header `X-Ppt-Warnings` (se existir); se houver avisos, toast “PPT gerado com avisos: …” ou “Gerado com avisos. Verifique o console do servidor.” (conforme decisão de UX).

---

## 4. Riscos e mitigação

| Risco | Mitigação |
|-------|------------|
| **Excesso de requests de imagem** | Manter `loading="lazy"`, `src` estável (sem cache-buster), tamanhos adequados (48/64/96); cache no backend (6h) e negative cache (15 min); header `Cache-Control` para o browser não refazer pedidos desnecessários. |
| **Regressão visual** | Alterações de layout/visibilidade restritas ao Modo Apresentação e ao Inspector; manter comportamento atual quando `presentationMode === false`. Teste visual em lista grande (80+ pessoas). |
| **PPT quebrar por placeholder faltando** | Já existe try/catch em `safeSetText`/`safeSetImage`; garantir que nenhum `modifyElement` seja chamado sem verificação de existência e que exceções sejam capturadas e virar apenas warning; assinatura de retorno do `generatePptFromTemplate` deve sempre retornar buffer (ou lançar só se template não existir). |
| **Graph 404/403/204** | Backend já retorna 204; frontend Avatar já usa `onError` e fallback de iniciais. Garantir que 204 não seja tratado como erro de rede (img pode falhar ao “decodificar” e acionar onError — comportamento aceitável). |
| **Template PPT variando** | `buildPlaceholderInfo` já verifica existência por nome; todas as escritas condicionadas a `exists`; fallback para CON_IMG. Documentar placeholders esperados (CAPA_*, CON_*) para quem alterar o template. |

---

## 5. Plano de teste (manual + smoke)

### Checklist mínimo
- [ ] **Auto-fetch:** Abrir com `graphRootEmail` salvo no localStorage → uma única chamada “Atualizar do Graph” implícita; visão alinhada ao root do email.
- [ ] **Scroll TIME (80+ pessoas):** Não travar; imagens carregam progressivamente (lazy); sem enxurrada de requests repetidos ao rolar.
- [ ] **Usuário sem foto:** Backend retorna 204; UI mostra iniciais no Avatar sem quebrar layout nem entrar em loop de erro.
- [ ] **Modo apresentação:** Ativar toggle → chip snapshot, email, Logoff, Importar, etc. escondidos; títulos/cards com legibilidade aumentada; reduzir ruído no topo.
- [ ] **PPT com template incompleto:** Remover um placeholder do template (ex.: CAPA_TITLE) ou usar template sem CON_IMG → geração termina; PPT é baixado; aviso registrado (console e/ou toast “Gerado com avisos”).
- [ ] **Logs/console:** Sem log de token; sem spam de debug em produção; opcional DEBUG para cache hit/miss.

### Smoke rápido
1. Build frontend e server; iniciar backend e frontend.
2. Atualizar do Graph com um root válido; rolar até TIME com muitas pessoas; ativar Modo apresentação; gerar PPT.
3. Conferir que nenhuma regra existente quebrou (persistência, roles, sem “OUTROS” com members, header sem Demo/Export PNG/PDF).

---

## 6. Observações de compatibilidade

- **Graph 404/403/204:** Comportamento atual mantido: 204 sem body; front trata falha de carga da img com fallback. Nenhuma mudança de contrato da API de foto.
- **Template PPT variando:** Placeholders opcionais; ausência gera apenas warning e segue geração. Compatível com versões antigas do template (menos placeholders) e com versões futuras (mais placeholders).
- **Persistência e regras:** Não alterar lógica de `getCollapsedIds`/`setCollapsedIds`, `getPresentationMode`/`setPresentationMode`, `getSearchQuery`/`setSearchQuery`; não reintroduzir bloco “OUTROS” com members; manter header sem Demo, Export PNG, Export PDF; manter “Gerar PPT”.

---

## 7. Resumo

- **Arquivos impactados:** 10–12 (server: 4; frontend: 6–7; docs: 1).
- **Principais entregas na Fase 2 (após “pode implementar”):** Avatar integrado em todos os cards + Inspector com tamanhos corretos; endpoint de foto com cache headers e logs seguros; Modo apresentação com visibilidade e tipografia ajustadas; PPT resiliente com warnings agregados e expostos ao usuário; testes manuais conforme checklist; logs limpos.

---

**Fim do Relatório de Impacto — Fase 1.**  
Aguardando confirmação explícita **“pode implementar”** para prosseguir à Fase 2 (implementação).
