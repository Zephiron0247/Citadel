# Builds everything, creates the keys once, and deploys a new vault.
#   1. powershell -ExecutionPolicy Bypass -File .\members.ps1 -Auto   (start the 3 members)
#   2. powershell -ExecutionPolicy Bypass -File .\deploy.ps1
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

# The signer is already built by members.ps1 (Windows cannot rebuild it while members are running)
if (-not (Test-Path "signer/target/release/citadel-signer.exe")) { throw "Run members.ps1 first" }

# The three running members create the keys together, only if they do not exist yet
if (-not (Test-Path "keys/main")) {
    .\signer\target\release\citadel-signer.exe keygen main
    if ($LASTEXITCODE -ne 0) { throw "Key setup failed (are the members running?)" }
}

Set-Location vault
stellar contract build
if ($LASTEXITCODE -ne 0) { Set-Location ..; throw "Vault build failed" }
Set-Location ..

node client/citadel.mjs deploy
if ($LASTEXITCODE -ne 0) { throw "Deploy failed" }
