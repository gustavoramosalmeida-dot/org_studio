# Org Studio — Backend (Microsoft Graph Snapshot)

Serviço Node/Express que busca o organograma no Microsoft Graph e devolve um **Snapshot** JSON no formato consumido pelo Org Studio.

## Estrutura de pastas

```
/server
  package.json
  tsconfig.json
  .env.example          # modelo do backend (ver ../docs/ENV-EXAMPLES.md)
  src/
    index.ts              # Express app, rotas, CORS
    graph/
      auth.ts             # Resolução do modo de token + credenciais Azure Identity
      graphTokenProvider.ts # Manual / Azure CLI / credential — interface GraphTokenProvider
      client.ts           # Cliente Microsoft Graph (token via provider)
      fetchOrgSnapshot.ts  # BFS via directReports → Snapshot
    types/
      snapshot.ts         # Person, Snapshot
  README.md
```

## Variáveis de ambiente

| Variável             | Obrigatório | Descrição |
|----------------------|-------------|-----------|
| `GRAPH_AUTH_MODE`    | Não         | Se definido: `manualtoken` (token em `GRAPH_ACCESS_TOKEN`) ou `azure_cli` (token via Azure CLI no host). Se omitido, o modo de token segue `MODE` (manualtoken vs device/clientsecret). |
| `TENANT_ID`          | Sim*        | GUID do tenant (* não obrigatório se token manual ou `azure_cli`) |
| `CLIENT_ID`          | Sim*        | GUID do App registration (* idem) |
| `CLIENT_SECRET`      | Só se MODE=clientsecret | Secret do app |
| `GRAPH_ACCESS_TOKEN`  | Só modo manualtoken | Token Bearer (Graph Explorer ou script legado); **não** é necessário em `GRAPH_AUTH_MODE=azure_cli` |
| `MODE`               | Não (default: device) | `device`, `clientsecret` ou `manualtoken` |
| `PORT`               | Não (default: 8787) | Porta HTTP |
| `AZURE_CLI_PATH`     | Não         | Caminho do executável `az` se não estiver no `PATH` do processo |

## Como rodar em DEV (Device Code)

1. No Azure Portal, crie um **App registration** (single/multi-tenant conforme necessário).
2. Em **Authentication**, adicione uma plataforma **Mobile and desktop applications** e marque **Device code flow**.
3. Em **API permissions**, adicione permissões **delegated** do Microsoft Graph, por exemplo:
   - `User.Read`
   - `Directory.Read.All` (ou `User.ReadBasic.All` para menos privilégio)
4. Copie o `.env.example` para `.env` e preencha:

   ```env
   TENANT_ID=seu-tenant-guid
   CLIENT_ID=seu-client-id-guid
   MODE=device
   PORT=8787
   ```

5. Instale e suba o servidor:

   ```bash
   cd server
   npm i
   npm run dev
   ```

6. Na primeira requisição que exigir token (ex.: `/api/org/snapshot`), o terminal mostrará uma mensagem para abrir um link e digitar o código. Faça login uma vez; o token é cacheado.

## Como rodar em PROD (Client Secret)

1. No App registration, em **Certificates & secrets**, crie um **Client secret**.
2. Em **API permissions**, use permissões **Application** (não delegated), por exemplo:
   - `User.Read.All` ou `Directory.Read.All`
3. No `.env`:

   ```env
   TENANT_ID=...
   CLIENT_ID=...
   CLIENT_SECRET=...
   MODE=clientsecret
   PORT=8787
   ```

4. Inicie o servidor:

   ```bash
   npm run build
   npm start
   ```

## Como rodar com token manual (Graph Explorer)

Atalho para apresentação ou teste rápido: use um token copiado do [Microsoft Graph Explorer](https://developer.microsoft.com/en-us/graph/graph-explorer). **TENANT_ID** e **CLIENT_ID** não são obrigatórios nesse modo.

1. Acesse [Graph Explorer](https://developer.microsoft.com/en-us/graph/graph-explorer) e faça login.
2. Execute qualquer chamada (ex.: `GET https://graph.microsoft.com/v1.0/me`) para obter um token.
3. Clique em **Access token** (ou abra **Modify permissions** e copie o token).
4. No `.env` do servidor:

   ```env
   MODE=manualtoken
   GRAPH_ACCESS_TOKEN=<cole o Access token do Graph Explorer, sem "Bearer ">
   PORT=8787
   ```

5. Reinicie o servidor e chame `GET /api/org/snapshot?rootEmail=...`.

**Observação:** o token expira em cerca de 1 hora. Quando o Graph retornar 401, o backend responde com **401** e a mensagem: *"Token expirado ou inválido. Gere um novo no Graph Explorer (Access token)."* — basta colar um token novo no `.env` e reiniciar (ou usar MODE=device/clientsecret para não depender de colar token).

## Rodar via PowerShell (sem copiar token no .env)

O script [`scripts/run-server-graph.ps1`](../scripts/run-server-graph.ps1) sobe o servidor com `GRAPH_AUTH_MODE=azure_cli`: o **backend** obtém o token chamando a Azure CLI no host (com cache em memória), alinhado ao desenho recomendado para EC2.

**Pré-requisito:** [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) instalada e autenticada (`az login`).

1. Na pasta **`org_studio`** (raiz do frontend), use o npm script (recomendado):

   ```powershell
   npm run dev:graph
   ```

   Alternativa direta (mesmo efeito):

   ```powershell
   .\scripts\run-server-graph.ps1
   ```

2. O script verifica `az account get-access-token --resource-type ms-graph`, define `GRAPH_AUTH_MODE=azure_cli` (sem `GRAPH_ACCESS_TOKEN` no ambiente) e executa `npm run dev` em `/server`.

3. Teste em outro terminal:

   ```powershell
   curl "http://localhost:8787/api/health"
   curl "http://localhost:8787/api/org/snapshot?rootEmail=SEU_EMAIL&max=120"
   ```

**Dica:** Com várias contas/tenants, fixe o tenant antes:

```powershell
az login --tenant SEU_TENANT_ID
npm run dev:graph
```

Renovação de token é tratada pelo servidor (cache + chamadas à CLI quando perto do vencimento). Se a CLI perder a sessão, autentique de novo no host.

## Deploy na AWS EC2 (token via Azure CLI)

Instruções objetivas: [docs/EC2-AZURE-CLI-GRAPH.md](./docs/EC2-AZURE-CLI-GRAPH.md) (instalação da CLI, login humano vs service principal, variáveis de ambiente).

No **Windows**, o backend invoca a CLI com `shell` habilitado para o `az` resolver corretamente no `PATH` (equivalente ao comando documentado). Em serviços sem `az` no `PATH`, defina `AZURE_CLI_PATH` (veja `.env.example`).

## Pré-GitHub / segredos

- Não commite `.env`, `.env.local` nem dumps com dados reais — o `.gitignore` do projeto ignora `.env`, `**/.env`, `.env.*` (exceto `*.env.example`), `dumps/` e `*.dump` / `*.sql`.
- Modelos versionados: **`server/.env.example`** (backend). O frontend usa **`.env.example`** na raiz de `org_studio`. Tokens reais ficam fora do Git — ver [docs/ENV-EXAMPLES.md](../docs/ENV-EXAMPLES.md).

## Endpoints

### GET /api/health

Resposta: `{ "ok": true }`.

### GET /api/org/snapshot

Retorna o Snapshot do organograma a partir de um usuário raiz identificado por e-mail.

**Query params:**

| Param      | Obrigatório | Descrição |
|------------|-------------|-----------|
| `rootEmail`| Sim         | E-mail ou UPN do usuário raiz |
| `max`      | Não (500)   | Número máximo de pessoas (cap 2000) |

**Exemplo de request:**

```bash
curl "http://localhost:8787/api/org/snapshot?rootEmail=seu.email@empresa.com&max=120"
```

**Exemplo de response (200):**

```json
{
  "snapshotId": "graph-1739123456789",
  "rootId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "peopleById": {
    "a1b2c3d4-e5f6-7890-abcd-ef1234567890": {
      "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "displayName": "Nome do Root",
      "jobTitle": "Diretor",
      "department": "TI",
      "mail": "root@empresa.com",
      "userPrincipalName": "root@empresa.com"
    }
  },
  "baselineManagerById": {
    "a1b2c3d4-e5f6-7890-abcd-ef1234567890": null
  }
}
```

**Erros:**

- **400** — `rootEmail` ausente ou vazio; ou `max` inválido.
- **401** — Token do Graph expirado ou inválido (ex.: MODE=manualtoken). Gere um novo no Graph Explorer.
- **404** — Nenhum usuário encontrado com o e-mail/UPN informado.
- **500** — Erro ao falar com o Graph; ou (só MODE=manualtoken) `GRAPH_ACCESS_TOKEN` não informado no `.env`. Detalhe só em modo desenvolvimento.
- **503** — Backend não configurado (faltam credenciais conforme o modo); ou falha da Azure CLI no host em `GRAPH_AUTH_MODE=azure_cli` (CLI ausente / não autenticada).

## Integração com o front (Org Studio)

O front pode obter o snapshot assim:

```ts
const res = await fetch(
  `http://localhost:8787/api/org/snapshot?rootEmail=${encodeURIComponent(email)}&max=500`
);
if (!res.ok) throw new Error(await res.text());
const snapshot = await res.json();
// Usar snapshot no fluxo atual como se tivesse importado JSON (ex.: parseSnapshot + snapshotToOrgDataset).
```

## Validação do Snapshot

Após receber o JSON, confira:

- `peopleById` tem N entradas.
- `baselineManagerById` tem as mesmas N chaves.
- `baselineManagerById[rootId] === null`.
- Para todo `id` em `baselineManagerById`, exceto o root, `peopleById[managerId]` existe.

## Permissões no Microsoft Graph

Se o Graph retornar 403 ou erro de permissão:

- **Device (MODE=device):** use permissões **Delegated**, por exemplo:
  - `User.Read`
  - `Directory.Read.All` (ler toda a árvore) ou `User.ReadBasic.All` (mais restrito).
- **Client Secret (MODE=clientsecret):** use permissões **Application**:
  - `User.Read.All` ou `Directory.Read.All`
- Admin do tenant precisa **conceder** (Grant admin consent) as permissões no portal.

O backend usa apenas:

- `GET /users?$filter=...` (buscar root por mail/UPN).
- `GET /users/{id}/directReports` (com paginação via `@odata.nextLink`).

Nenhum ` /manager` em lote; assim reduzimos permissões e chamadas.

## Lista de arquivos criados

- `server/package.json`
- `server/tsconfig.json`
- `server/.env.example`
- `server/src/index.ts`
- `server/src/types/snapshot.ts`
- `server/src/graph/auth.ts`
- `server/src/graph/client.ts`
- `server/src/graph/fetchOrgSnapshot.ts`
- `server/README.md`
