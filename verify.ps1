Push-Location $PSScriptRoot
try {
    npm run verify
    exit $LASTEXITCODE
} finally { Pop-Location }
