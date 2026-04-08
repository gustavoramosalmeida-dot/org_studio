# run-server-graph.ps1
# Token Microsoft Graph via Azure CLI + backend MODE=manualtoken. Uso: npm run dev:graph
$ErrorActionPreference = 'Stop'

$serverPath = Join-Path $PSScriptRoot 'server'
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

Write-Host "==> Obtendo token do Microsoft Graph (Azure CLI)..." -ForegroundColor Cyan
$token = az account get-access-token --resource-type ms-graph --query accessToken -o tsv
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERRO] Falha ao obter token. Autentique-se: az login" -ForegroundColor Red
    exit 1
}
if ([string]::IsNullOrWhiteSpace($token)) {
    Write-Host "[ERRO] Token vazio. Autentique-se: az login" -ForegroundColor Red
    exit 1
}

$env:MODE = 'manualtoken'
$env:GRAPH_ACCESS_TOKEN = $token
Remove-Variable -Name token -ErrorAction SilentlyContinue

if ([string]::IsNullOrWhiteSpace([string]$env:PORT)) {
    $env:PORT = '8787'
}

$caPath = Join-Path (Split-Path $PSScriptRoot -Parent) 'kaspersky-ca.cer'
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

$tokLen = $env:GRAPH_ACCESS_TOKEN.Length
Write-Host "Token obtido (comprimento: $tokLen). MODE=manualtoken PORT=$($env:PORT)" -ForegroundColor Green
Write-Host "Subindo npm run dev em server..." -ForegroundColor Green

Push-Location -LiteralPath $serverPath
try {
    npm run dev
}
finally {
    Pop-Location
}
