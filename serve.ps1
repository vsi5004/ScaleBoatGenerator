param([int]$Port=8874,[string]$Marina="$HOME/Desktop/NScaleModelBoatGenerator")
Set-Location $PSScriptRoot
& "$Marina/.venv/Scripts/python.exe" -B -m http.server $Port --directory site --bind 127.0.0.1
