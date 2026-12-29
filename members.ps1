# Opens three windows, one per member. Each member is a separate program.
#   .\members.ps1          every approval asks you "yes or no"
#   .\members.ps1 -Auto    approve automatically (for the attack lab and tests)
param([switch]$Auto)
Set-Location $PSScriptRoot

cargo build --release --manifest-path signer/Cargo.toml
if ($LASTEXITCODE -ne 0) { throw "Signer build failed (close old member windows first)" }

$flag = if ($Auto) { "--auto" } else { "" }
foreach ($i in 0..2) {
    Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot'; .\signer\target\release\citadel-signer.exe node $i $flag"
}
