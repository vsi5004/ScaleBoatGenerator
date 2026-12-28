param([string]$Portfolio="$HOME/Desktop/Portfolio-Site")
$ErrorActionPreference="Stop"
Set-Location (Split-Path $PSScriptRoot)
node integration/stage.js
if ($LASTEXITCODE) {throw "Stage failed"}
$fixture="results/astro-check"
New-Item -ItemType Directory -Force "$fixture/src/components","$fixture/src/layouts","$fixture/src/styles","$fixture/public" | Out-Null
Copy-Item results/portfolio/* $fixture -Recurse -Force
foreach($path in "src/layouts/Base.astro","src/components/Nav.astro","src/components/ThemeToggle.astro","src/components/Footer.astro","src/styles/global.css","src/styles/theme.css","public/logo.png","package.json"){
 Copy-Item "$Portfolio/$path" "$fixture/$path" -Force
}
# Only copy installed dependencies into the fixture. Do not run the portfolio
# build scripts or any tasks that publish or modify its files.
if (!(Test-Path "$fixture/node_modules/.bin/astro.cmd")){
 robocopy "$Portfolio/node_modules" "$fixture/node_modules" /E /XJ /R:1 /W:1 /NFL /NDL /NP /NJH /NJS
 if ($LASTEXITCODE -ge 8){throw "Copy dependencies failed"}
}
# The normal production layout injects an external analytics script. Exclude
# that optional block only from this isolated offline test copy.
$layout = Join-Path $fixture "src/layouts/Base.astro"
$source = Get-Content -Raw -LiteralPath $layout
$source.Replace("import.meta.env.PROD &&","false &&") | Set-Content -LiteralPath $layout -Encoding utf8
Push-Location $fixture
try {
$env:ASTRO_TELEMETRY_DISABLED="1"
./node_modules/.bin/astro.cmd build
if ($LASTEXITCODE){throw "Astro check failed"}
if(Select-String -Quiet -Path dist/tools/marina/index.html -Pattern "static.cloudflareinsights.com"){throw "External script detected"}
} finally {
 Pop-Location
}
