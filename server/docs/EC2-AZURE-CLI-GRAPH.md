# Microsoft Graph na EC2 — token via Azure CLI no host

O backend continua sendo o único cliente do Microsoft Graph. O browser não recebe token do Graph. Em `GRAPH_AUTH_MODE=azure_cli`, o processo Node obtém o token executando **Azure CLI** no próprio host (EC2), com **cache em memória** e renovação antes do vencimento.

## Variáveis

| Variável | Valor | Observação |
|----------|-------|------------|
| `GRAPH_AUTH_MODE` | `azure_cli` | Obrigatório para este modo |
| `GRAPH_ACCESS_TOKEN` | *(omitir)* | Não use token fixo na cloud como solução principal |
| `MODE` | opcional | Pode ficar `device` ou omitido; a origem do token Graph é `azure_cli` |
| `AZURE_CLI_PATH` | opcional | Caminho absoluto do `az` se o processo (systemd, etc.) não tiver o diretório da CLI no `PATH` |

Exemplo mínimo:

```env
GRAPH_AUTH_MODE=azure_cli
PORT=8787
```

## Cenário A — HML / experimento (login humano)

1. Instale Azure CLI na EC2 (Linux):

   ```bash
   curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash
   ```

   (Outros SO: [Install Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli).)

2. Autentique **uma vez** na máquina (fluxo interativo ou device code, conforme sua política):

   ```bash
   az login
   ```

3. Confirme que o token do Graph está acessível:

   ```bash
   az account get-access-token --resource-type ms-graph --query accessToken -o tsv | wc -c
   ```

   (Deve imprimir um número > 0; **não** copie o token para `.env`.)

4. Suba o servidor:

   ```bash
   cd server && npm run build && npm start
   ```

   Ou use `systemd`/PM2 com as mesmas variáveis de ambiente.

## Cenário B — PRD / estável (service principal)

Para não depender de sessão interativa no host:

1. Crie um **App registration** e um **client secret** (ou certificado), com permissões de aplicação adequadas ao Graph (ex.: `User.Read.All`, `Directory.Read.All` conforme política).

2. Na EC2, autentique a CLI com o service principal:

   ```bash
   az login --service-principal \
     -u <appId> \
     -p <clientSecret> \
     --tenant <tenantId>
   ```

   Guarde credenciais em **Secrets Manager**, **SSM Parameter Store** ou variáveis injetadas pelo process manager — **não** commite no repositório.

3. Defina `GRAPH_AUTH_MODE=azure_cli` e suba o backend como no cenário A.

O Node **não** lê `CLIENT_SECRET` para este modo: quem mantém a sessão é a **Azure CLI** no host. Renovações de token são feitas pelo backend chamando `az account get-access-token` quando o cache interno estiver perto de expirar.

## Troubleshooting

- **503** com mensagem sobre Azure CLI: CLI ausente, fora do `PATH`, ou não autenticada (`az login` / SP).
- Opcional: `AZURE_CLI_PATH` apontando para o executável `az` se não estiver no PATH padrão do serviço.
- Logs `[graph-token]` não contêm o access token.

## Compatibilidade local

- `GRAPH_AUTH_MODE=manualtoken` ou `MODE=manualtoken` com `GRAPH_ACCESS_TOKEN` continua igual ao fluxo anterior (token no ambiente).
- Em desenvolvimento Windows, `npm run dev:graph` em `org_studio` executa `scripts/run-server-graph.ps1` com `GRAPH_AUTH_MODE=azure_cli` (espelha a EC2 sem token no `.env`).
