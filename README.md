# Org Studio

Frontend para visualização e edição de organograma (snapshot JSON). Consome dados do backend em `/server` (Microsoft Graph) ou importação de JSON.

## Backend (Graph)

Em **desenvolvimento** (`npm run dev`), o Vite faz **proxy** de `/api` para `http://localhost:8787`. O padrão é usar URLs relativas (sem `VITE_GRAPH_BACKEND_URL`), assim o browser trata API e fotos como **mesma origem** — necessário para **Gerar PPT** (`toPng` sem canvas “tainted”).

Por omissão o frontend usa **`/api`** na mesma origem (proxy Vite em dev; Nginx em produção na EC2). Só precisa de `.env` com `VITE_GRAPH_BACKEND_URL` se o frontend e a API estiverem em **origens diferentes** (ex.: teste cross-origin). Reinicie o `npm run dev` após alterar `.env`.

### Estrutura (raiz `org_studio`)

| Caminho | Função |
|---------|--------|
| `src/`, `public/` | Frontend React + Vite |
| `server/` | Backend Express (Graph, PPT/PDF) |
| `scripts/` | Utilitários, ex.: [`scripts/run-server-graph.ps1`](scripts/run-server-graph.ps1) (`npm run dev:graph`) |
| `docs/` | Documentação auxiliar ([`docs/README-PPT.md`](docs/README-PPT.md), [`docs/BACKEND-DEV-GRAPH.md`](docs/BACKEND-DEV-GRAPH.md), [`docs/ENV-EXAMPLES.md`](docs/ENV-EXAMPLES.md)) |
| `tests/` | Testes Vitest |

Detalhes do backend: [`server/README.md`](server/README.md).

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
