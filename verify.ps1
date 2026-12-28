param([string]$Marina="$HOME/Desktop/NScaleModelBoatGenerator")
$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$py=Join-Path $Marina ".venv/Scripts/python.exe"
New-Item -ItemType Directory -Force results | Out-Null
node tests/settings.js "$Marina/presets"
if ($LASTEXITCODE){throw "Preset mismatch"}
& $py -B tests/plans.py
if ($LASTEXITCODE){throw "Fleet plan mismatch"}
foreach ($test in "controls","variants","stress","archive","regression","topology"){
    node "tests/$test.js"
    if ($LASTEXITCODE){throw "$test checks failed"}
}
node tests/check.js . fine
if ($LASTEXITCODE){throw "STL export failed"}
& $py -B tests/validate.py
if ($LASTEXITCODE){throw "Independent validation failed"}
