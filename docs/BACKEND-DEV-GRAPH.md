# Backend com Graph via Azure CLI (`dev:graph`)

Subir o servidor usando a sessão já autenticada do **Azure CLI**, sem colar token no `.env`. O backend usa `GRAPH_AUTH_MODE=azure_cli` e obtém o token no processo (cache em memória, renovação automática).

## Pré-requisitos

- Azure CLI instalado (`az` no PATH)
- `az login` concluído (ou execute o script após autenticar; o script valida `az account get-access-token --resource-type ms-graph`)

## Comando

Na pasta **`org_studio`**:

```powershell
npm run dev:graph
```

Ou na pasta **`org_studio/server`**:

```powershell
npm run dev:graph
```

Isso executa [`scripts/run-server-graph.ps1`](../scripts/run-server-graph.ps1): verifica acesso ao token MS Graph via CLI, define `GRAPH_AUTH_MODE=azure_cli` (sem `GRAPH_ACCESS_TOKEN` no ambiente), preserva `PORT` se já estiver definido (senão `8787`), e inicia `npm run dev` no `server`.

## Modos existentes

- `npm run dev` no `server` — continua usando `.env` (`device`, `clientsecret`, `manualtoken` com `GRAPH_ACCESS_TOKEN`, ou `GRAPH_AUTH_MODE=azure_cli` manualmente).

Deploy EC2: [server/docs/EC2-AZURE-CLI-GRAPH.md](server/docs/EC2-AZURE-CLI-GRAPH.md).
