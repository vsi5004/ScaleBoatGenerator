param([int]$Port = 8874)
Push-Location $PSScriptRoot
try {
    node scripts/serve.js site $Port
    exit $LASTEXITCODE
} finally { Pop-Location }
