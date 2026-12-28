$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$pin="671999c8d73378f3769139b8373981d959e0f66b"
if(!(Test-Path ../solidcore)){
    git init ../solidcore
    git -C ../solidcore fetch --depth=1 https://github.com/tangency-labs/solidcore.git $pin
    git -C ../solidcore checkout --detach FETCH_HEAD
}
if((git -C ../solidcore rev-parse HEAD) -ne $pin){throw "SolidCore revision mismatch"}
../build.ps1 'rustup target add wasm32-unknown-unknown && cd fleet && cargo build --locked --release --target wasm32-unknown-unknown --lib && cp /target/wasm32-unknown-unknown/release/fleet.wasm site/'
if($LASTEXITCODE){throw "Rust build failed"}
Set-Location $PSScriptRoot
node tests/prepare.js
if($LASTEXITCODE){throw "Failed to prepare compressed assets"}
