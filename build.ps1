# Optional rebuild of the compiled Rust adapter. npm run build packages the editor.
$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    $revision = "671999c8d73378f3769139b8373981d959e0f66b"
    $source = ".deps/solidcore"
    if (!(Test-Path "$source/.git")) {
        git init --quiet $source
        if ($LASTEXITCODE) { throw "Failed to initialize SolidCore checkout" }
    }
    git -C $source cat-file -e "$revision^{commit}" 2>$null
    if ($LASTEXITCODE) {
        git -C $source fetch --depth=1 https://github.com/tangency-labs/solidcore.git $revision
        if ($LASTEXITCODE) { throw "Failed to fetch pinned SolidCore source" }
    }
    git -C $source checkout --quiet --detach $revision
    if ($LASTEXITCODE) { throw "Failed to check out SolidCore" }
    docker run --rm -v "marina-cargo:/usr/local/cargo" -v "marina-rust:/usr/local/rustup" -v "marina-target:/target" -v "${PWD}:/workspace" -w /workspace -e CARGO_TARGET_DIR=/target rust:1.99.1-bookworm bash -ec 'rustup target add wasm32-unknown-unknown && cargo build --locked --release --target wasm32-unknown-unknown --lib && cp /target/wasm32-unknown-unknown/release/fleet.wasm site/'
    if ($LASTEXITCODE) { throw "Rust build failed" }
    node tests/prepare.js
    if ($LASTEXITCODE) { throw "Failed to refresh preset assets" }
} finally { Pop-Location }
