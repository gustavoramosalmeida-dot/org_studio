# run-server-graph.ps1
# Sobe o backend com token Microsoft Graph obtido no host via Azure CLI (GRAPH_AUTH_MODE=azure_cli).
# Local: org_studio/scripts/ — uso: npm run dev:graph (a partir da raiz org_studio)
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$serverPath = Join-Path $repoRoot 'server'
if (!(Test-Path -LiteralPath $serverPath)) {
    Write-Host "[ERRO] Pasta server nao encontrada em: $serverPath" -ForegroundColor Red
    exit 1
}

$azCmd = Get-Command az -ErrorAction SilentlyContinue
if (-not $azCmd) {
    Write-Host "[ERRO] Azure CLI (az) nao encontrado no PATH." -ForegroundColor Red
    Write-Host "Instale: winget install -e --id Microsoft.AzureCLI" -ForegroundColor Yellow
    exit 1
}

Write-Host "==> Verificando Azure CLI (token Graph sera obtido pelo servidor, com cache)..." -ForegroundColor Cyan
az account get-access-token --resource-type ms-graph --query accessToken -o tsv | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERRO] Falha ao obter token. Autentique-se: az login" -ForegroundColor Red
    exit 1
}

# Mesmo desenho da EC2: backend chama Azure CLI; sem GRAPH_ACCESS_TOKEN no ambiente
$env:GRAPH_AUTH_MODE = 'azure_cli'
Remove-Item Env:GRAPH_ACCESS_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:MODE -ErrorAction SilentlyContinue

if ([string]::IsNullOrWhiteSpace([string]$env:PORT)) {
    $env:PORT = '8787'
}

# CA opcional um nível acima de org_studio (ex.: Org/kaspersky-ca.cer)
$caPath = Join-Path (Split-Path -Parent $repoRoot) 'kaspersky-ca.cer'
if ($env:NODE_EXTRA_CA_CERTS -and (Test-Path -LiteralPath $env:NODE_EXTRA_CA_CERTS)) {
    Write-Host "==> Mantendo NODE_EXTRA_CA_CERTS (ambiente)" -ForegroundColor DarkGray
}
elseif (Test-Path -LiteralPath $caPath) {
    $env:NODE_EXTRA_CA_CERTS = $caPath
    Write-Host "==> NODE_EXTRA_CA_CERTS=$caPath" -ForegroundColor DarkGray
}
else {
    Write-Host "[AVISO] CA corporativa nao encontrada em: $caPath (opcional)" -ForegroundColor Yellow
}

Write-Host "GRAPH_AUTH_MODE=azure_cli PORT=$($env:PORT) — subindo npm run dev em server..." -ForegroundColor Green

Push-Location -LiteralPath $serverPath
try {
    npm run dev
}
finally {
    Pop-Location
}
