# Round two: does the live Stellar testnet accept our 2-of-3 and 3-of-3 signatures?
$ErrorActionPreference = "Continue"
Set-Location $PSScriptRoot

stellar keys generate deployer --network testnet --fund 2>$null   # test account (ok if it already exists)

Set-Location verify
stellar contract build
if ($LASTEXITCODE -ne 0) { Set-Location ..; throw "Build failed" }
Set-Location ..

# One contract per mode: standard = 2 of 3, advanced = 3 of 3.
foreach ($mode in "standard", "advanced") {
    $pk  = (Get-Content "data/$mode/public_key.hex" -Raw).Trim()
    $msg = (Get-Content "data/$mode/message.hex" -Raw).Trim()
    $sig = (Get-Content "data/$mode/signature.hex" -Raw).Trim()

    $id = stellar contract deploy --wasm verify/target/wasm32v1-none/release/citadel_verify.wasm --source deployer --network testnet -- --public_key $pk
    if ($LASTEXITCODE -ne 0) { throw "Deploy failed" }
    Write-Host "`n=== $mode mode, contract $id ==="

    Write-Host "--- Real signature (should print true) ---"
    stellar contract invoke --id $id --source deployer --network testnet --send=yes -- verify --message $msg --signature $sig

    Write-Host "--- Changed message (should FAIL) ---"
    stellar contract invoke --id $id --source deployer --network testnet -- verify --message ($msg + "01") --signature $sig
}
