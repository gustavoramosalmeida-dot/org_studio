# Arquivos `.env.example` (frontend vs backend)

Há **dois** modelos versionados, em pastas diferentes — isso evita misturar variáveis `VITE_*` com as do servidor.

| Ficheiro | Projeto | Conteúdo típico |
|----------|---------|------------------|
| [`../.env.example`](../.env.example) | **Frontend** (Vite / React) | Opcional: `VITE_GRAPH_BACKEND_URL` só para API noutro host; omissão = **`/api`** relativo (dev + EC2) |
| [`../server/.env.example`](../server/.env.example) | **Backend** (Express / Graph) | `GRAPH_AUTH_MODE`, `MODE`, `TENANT_ID`, `CLIENT_ID`, `GRAPH_ACCESS_TOKEN`, `PORT`, `AZURE_CLI_PATH` |

## Uso

1. **Frontend:** na raiz de `org_studio`, copie `.env.example` → `.env` se precisar de URL absoluta do backend ou outras variáveis expostas ao Vite.
2. **Backend:** em `org_studio/server`, copie `server/.env.example` → `.env` e configure Microsoft Graph / porta.

Não commite ficheiros `.env` reais. O `.gitignore` ignora `.env` e variantes, exceto os `*.env.example` listados acima.
