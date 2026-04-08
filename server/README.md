# Org Studio — Backend (Microsoft Graph Snapshot)

Serviço Node/Express que busca o organograma no Microsoft Graph e devolve um **Snapshot** JSON no formato consumido pelo Org Studio.

## Estrutura de pastas

```
/server
  package.json
  tsconfig.json
  .env.example
  src/
    index.ts              # Express app, rotas, CORS
    graph/
      auth.ts             # DeviceCodeCredential / ClientSecretCredential
      client.ts           # Cliente Microsoft Graph
      fetchOrgSnapshot.ts  # BFS via directReports → Snapshot
    types/
      snapshot.ts         # Person, Snapshot
  README.md
```

## Variáveis de ambiente

| Variável             | Obrigatório | Descrição |
|----------------------|-------------|-----------|
| `TENANT_ID`          | Sim*        | GUID do tenant Azure AD / Entra (* não obrigatório se MODE=manualtoken) |
| `CLIENT_ID`          | Sim*        | GUID do App registration (* não obrigatório se MODE=manualtoken) |
| `CLIENT_SECRET`      | Só se MODE=clientsecret | Secret do app |
| `GRAPH_ACCESS_TOKEN`  | Só se MODE=manualtoken | Token Bearer copiado do Graph Explorer |
| `MODE`               | Não (default: device) | `device`, `clientsecret` ou `manualtoken` |
| `PORT`               | Não (default: 8787) | Porta HTTP |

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
   GRAPH_ACCESS_TOKEN=eyJ0eXAiOiJKV1QiLCJub25jZSI6...  # cole o token aqui (sem "Bearer ")
   PORT=8787
   ```

5. Reinicie o servidor e chame `GET /api/org/snapshot?rootEmail=...`.

**Observação:** o token expira em cerca de 1 hora. Quando o Graph retornar 401, o backend responde com **401** e a mensagem: *"Token expirado ou inválido. Gere um novo no Graph Explorer (Access token)."* — basta colar um token novo no `.env` e reiniciar (ou usar MODE=device/clientsecret para não depender de colar token).

## Rodar via PowerShell (sem copiar token)

Para não precisar copiar o token do Graph Explorer manualmente, use o script que obtém o token via **Azure CLI** e já sobe o backend com `MODE=manualtoken`.

**Pré-requisito:** [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) instalado (não precisa de App Registration).

1. Na **raiz do repositório**, no PowerShell:

   ```powershell
   .\run-server-graph.ps1
   ```

2. O script:
   - Faz `az login` (abre o navegador se você ainda não estiver logado).
   - Obtém o token com: `az account get-access-token --resource https://graph.microsoft.com/`
   - Define `MODE=manualtoken`, `GRAPH_ACCESS_TOKEN` e `PORT=8787` no ambiente.
   - Executa `npm run dev` dentro de `/server`.

3. Teste em outro terminal:

   ```powershell
   curl "http://localhost:8787/api/health"
   curl "http://localhost:8787/api/org/snapshot?rootEmail=SEU_EMAIL&max=120"
   ```

**Dica:** Se você tiver mais de uma conta/tenant, fixe o tenant antes de rodar o script:

```powershell
az login --tenant SEU_TENANT_ID
.\run-server-graph.ps1
```

O token continua expirando (~1h); quando der 401, feche o servidor (Ctrl+C) e rode `.\run-server-graph.ps1` de novo para obter um token novo.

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
- **503** — Backend não configurado (faltam TENANT_ID/CLIENT_ID ou GRAPH_ACCESS_TOKEN conforme o MODE).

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
