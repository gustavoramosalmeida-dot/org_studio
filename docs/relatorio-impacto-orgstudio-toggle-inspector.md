# Relatório de impacto — Toggle Inspector (Org Studio)

## Contexto

A sidebar **Inspector** ocupa uma coluna fixa à direita (`340px`). Em reuniões, capturas de tela ou foco no organograma, o usuário precisa ocultá-la para ganhar área útil. No **modo apresentação** o Inspector já não é renderizado; o objetivo é expor o mesmo tipo de ganho de espaço no **modo normal**, com preferência persistida.

## Objetivo

1. Controle **Ocultar / Mostrar Inspector** no modo normal.
2. Persistência em `localStorage` (sem repetir a ação após reload).
3. Layout: área principal expande quando o Inspector some; sem sobreposição.
4. **Regra:** `presentationMode === true` → Inspector sempre oculto, independente da preferência persistida.

---

## Levantamento (código atual)

### Onde o Inspector é renderizado e o espaço é reservado

- Arquivo: `org_studio/src/App.tsx`
- O `<main>` usa **CSS Grid** fixo: `grid grid-cols-[1fr_340px]` (linha ~753).
- A coluna direita é um `<aside>` com título "Inspector" (avatar, dados do selecionado, "Ir para Root", foco, etc.), renderizado apenas quando `!presentationMode` (linhas ~781–836).

### Onde `presentationMode` já oculta o Inspector

- Mesmo arquivo: `App.tsx` — o bloco do `<aside>` está inteiro sob `{!presentationMode && ( ... )}`.
- Estado: `const [presentationMode, setPresentationMode] = useState(getPresentationMode)` com `useEffect` que chama `persistPresentationMode` (linhas ~92–116).
- Botão "Modo apresentação" / "Sair apresentação" em `headerCenterActions` (linhas ~548–554).

**Observação técnica para implementação:** Com `grid-cols-[1fr_340px]` e apenas um filho (`<section>`) quando `presentationMode` é true, o Grid ainda declara **duas colunas**; vale alinhar na Fase 2 a classe do `<main>` ao “inspector efetivamente visível” (`!presentationMode && inspectorVisible`) para evitar faixa vazia à direita e cumprir “conteúdo expande 100%”.

### Padrão de persistência (`persistState`)

- Arquivo: `org_studio/src/lib/persistState.ts`
- Prefixo: `org-studio:`.
- Padrão já usado para booleanos: `getPresentationMode` / `setPresentationMode` (strings `"true"` / ausente).
- `searchQuery` usa get/set com string simples.
- Para o novo flag, seguir o mesmo estilo: chaves `inspectorVisible` ou equivalente, com default **true** no getter.

### Header e botões

- `org_studio/src/components/BrqHeader.tsx` — layout genérico (`left` / `center` / `right`); **não** contém lógica de Inspector.
- Ações do header são montadas em `App.tsx`: `headerCenterActions` (centro) e `headerRightActions` (direita — busca, overflow, Logoff, PPT, etc.). O toggle pode entrar em `headerRightActions` ou próximo aos outros controles “modo normal” (`!presentationMode`), com `aria-label` coerente.

### Atalhos de teclado existentes

- `App.tsx`: listener global para `/` focar a busca, ignorando `INPUT`/`TEXTAREA`/contentEditable (linhas ~127–144). O atalho opcional `I` / `Shift+I` deve reutilizar a mesma ideia de **não disparar em campos de edição**.

### Testes UI

- `org_studio/tests/ui/App.search.test.tsx`, `App.collapse.test.tsx`, `App.warnings.test.tsx` — não referenciam Inspector diretamente hoje.
- Fase 2 pode adicionar teste em `tests/ui/` (ex.: visibilidade do texto "Inspector", persistência mockada de `localStorage`) se fizer sentido para regressão.

---

## Arquivos impactados (previsão)

| Arquivo | Papel |
|--------|--------|
| `org_studio/src/App.tsx` | Estado `inspectorVisible`, derivado “efetivo” com `presentationMode`, persistência via effect, botão no header, layout condicional do `<main>`, atalho opcional |
| `org_studio/src/lib/persistState.ts` | `getInspectorVisible()` / `setInspectorVisible(value)` |
| `org_studio/src/components/BrqHeader.tsx` | **Provável:** nenhuma alteração (composição continua em `App.tsx`) — só se surgir necessidade de slot/prop extra |
| `org_studio/tests/ui/*.tsx` | **Opcional:** novo teste ou ajuste se algum seletor depender do layout |

---

## Mudanças por módulo (Fase 2 — após confirmação)

- **persistState:** nova chave localStorage; default `true`; API espelhando `presentationMode`.
- **App:** `inspectorVisible` + `useEffect` para persistir; variável derivada `showInspector = !presentationMode && inspectorVisible`; condicionar render do `<aside>` e classes do `<main>` (grid 1 coluna vs `1fr` + `340px`); botão "Ocultar inspector" / "Mostrar inspector" visível só em modo normal; transição leve opcional em classes Tailwind.
- **BrqHeader:** apenas se o design exigir mudança estrutural (improvável).
- **Testes:** cobrir persistência e regra de apresentação se adicionados.

---

## Riscos

| Risco | Mitigação |
|-------|-----------|
| Layout quebrado / coluna vazia | Unificar definição de colunas do `<main>` com “inspector visível” e testar modo normal + apresentação |
| Foco / ordem de TAB | Botão nativo com `aria-label`; não remover nós do DOM de forma que pule foco de forma estranha |
| Responsivo (xl overflow, etc.) | Validar `grid` em larguras intermediárias; busca no header já é sensível a espaço |
| Atalho `I` conflita com digitação | Ignorar quando foco em input/textarea/contentEditable; documentar se necessário |
| Jank com transição | Usar transição curta só em propriedades baratas ou desabilitar se notar travamento |

---

## Plano de teste

### Modo normal

- Ocultar → aside some, canvas ocupa largura disponível (sem faixa vazia fixa à direita).
- Mostrar → layout volta ao atual (1fr + 340px).
- Recarregar → preferência mantida.

### Modo apresentação

- Entrar em apresentação → Inspector não aparece (comportamento atual reforçado pelo derivado).
- Sair → respeita `inspectorVisible` persistido.

### Responsivo

- Reduzir largura da janela; sem sobreposição canvas/Inspector; header/search não quebram de forma crítica.

### Acessibilidade

- `aria-label` no toggle coerente com estado (visível/oculto).
- TAB: ordem lógica no header.

---

## Próximo passo

Implementação (**Fase 2**) somente após confirmação explícita: **"pode implementar"**.
