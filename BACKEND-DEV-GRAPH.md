# Backend com Graph via Azure CLI (`dev:graph`)

Subir o servidor usando a sessão já autenticada do **Azure CLI**, sem colar token no `.env`.

## Pré-requisitos

- Azure CLI instalado (`az` no PATH)
- `az login` concluído (o script oferece login se não houver sessão)

## Comando

Na pasta **`org-studio`**:

```powershell
npm run dev:graph
```

Ou na pasta **`org-studio/server`**:

```powershell
npm run dev:graph
```

Isso executa `run-server-graph.ps1`: obtém token para `https://graph.microsoft.com/`, define `MODE=manualtoken` e `GRAPH_ACCESS_TOKEN` apenas no processo (não grava em disco), preserva `PORT` se já estiver definido no ambiente (senão `8787`), e inicia `npm run dev` no `server`.

## Modos existentes

- `npm run dev` no `server` — continua usando `.env` (`device`, `clientsecret` ou `manualtoken` manual).
