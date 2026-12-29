# Creates the group keys (once) and deploys a vault for one mode.
#   powershell -ExecutionPolicy Bypass -File .\deploy.ps1 standard
param([ValidateSet("standard","advanced")][string]$mode = "standard")
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

# 1. Build the signer
cargo build --release --manifest-path signer/Cargo.toml
if ($LASTEXITCODE -ne 0) { throw "Signer build failed" }

# 2. Make this mode's keys, only if they do not exist yet
if (-not (Test-Path "keys/$mode/public_key.hex")) {
    .\signer\target\release\citadel-signer.exe setup $mode
    if ($LASTEXITCODE -ne 0) { throw "Key setup failed" }
}

# 3. Build the vault program
Set-Location vault
stellar contract build
if ($LASTEXITCODE -ne 0) { Set-Location ..; throw "Vault build failed" }
Set-Location ..

# 4. Put a vault on testnet with the group's public key
stellar keys generate deployer --network testnet --fund 2>$null
$pk = (Get-Content "keys/$mode/public_key.hex" -Raw).Trim()
$need = if ($mode -eq "standard") { 2 } else { 3 }
$id = stellar contract deploy --wasm vault/target/wasm32v1-none/release/citadel_vault.wasm --source deployer --network testnet -- --public_key $pk --threshold $need
if ($LASTEXITCODE -ne 0) { throw "Deploy failed" }
Set-Content "keys/$mode/vault.txt" $id -NoNewline
Write-Host "Vault ($mode): $id"
