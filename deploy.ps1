# Builds everything, creates the keys once, and deploys a new vault.
#   powershell -ExecutionPolicy Bypass -File .\deploy.ps1
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

cargo build --release --manifest-path signer/Cargo.toml
if ($LASTEXITCODE -ne 0) { throw "Signer build failed" }

# Make the key set only if it does not exist yet
if (-not (Test-Path "keys/main")) {
    .\signer\target\release\citadel-signer.exe setup main
    if ($LASTEXITCODE -ne 0) { throw "Key setup failed" }
}

Set-Location vault
stellar contract build
if ($LASTEXITCODE -ne 0) { Set-Location ..; throw "Vault build failed" }
Set-Location ..

node client/citadel.mjs deploy
if ($LASTEXITCODE -ne 0) { throw "Deploy failed" }
