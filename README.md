<p align="center">
  <img src="assets/citadel-emblem.png" alt="Citadel Logo" width="160" />
</p>

<h1 align="center">CITADEL</h1>

<p align="center">
  <strong>Post-Quantum Threshold Treasury Vault for Stellar Smart Accounts</strong><br />
  <em>No single machine holds the key. On-chain, it verifies as one native ML-DSA-44 signature.</em>
</p>

<p align="center">
  <a href="https://paycitadel.pages.dev"><img src="https://img.shields.io/badge/Live%20Demo-paycitadel.pages.dev-0ea5e9?style=flat-square" alt="Live Demo" /></a>
  <a href="<https://youtu.be/euJPwvzMutc
  >"><img src="https://img.shields.io/badge/Video%20Demo-YouTube-ef4444?style=flat-square" alt="YouTube Demo" /></a>
  <img src="https://img.shields.io/badge/Stellar-Protocol%2030%20(CAP--0087)-2563eb?style=flat-square" alt="Stellar Protocol 30" />
  <img src="https://img.shields.io/badge/PQC-Threshold%20ML--DSA--44-06b6d4?style=flat-square" alt="Threshold ML-DSA-44" />
  <img src="https://img.shields.io/badge/On--Chain%20Attack%20Lab-8%2F8%20Blocked-16a34a?style=flat-square" alt="Attack Lab 8/8 Blocked" />
  <img src="https://img.shields.io/badge/License-MIT-3b82f6?style=flat-square" alt="MIT License" />
</p>

<p align="center">
  <a href="https://paycitadel.pages.dev"><strong>Try Live on Stellar Testnet</strong></a> ·
  <a href="<https://youtu.be/euJPwvzMutc
  >"><strong>Watch Walkthrough Video</strong></a> ·
  <a href="#how-to-run"><strong>How to Run</strong></a> ·
  <a href="#verified-stellar-testnet-proof"><strong>On-Chain Proofs</strong></a>
</p>

<p align="center">
  <img src="assets/screenshots/01-hero.png" alt="Citadel Live Vault Overview" width="100%" />
</p>

---

## What Citadel Does

**Citadel** is a post-quantum threshold treasury vault built on **Stellar Soroban** using Protocol 30's native **ML-DSA-44 (FIPS 204 / `CAP-0087`)** signature verification.

Three independent keepers run distributed key generation (DKG) so **no device ever creates, stores, or reconstructs the full private key**. When spending or managing the vault, the required keepers cooperate off-chain to produce **one standard 2,420-byte ML-DSA-44 signature**, which the Soroban smart account verifies natively on-chain inside `__check_auth`.

Around that cryptography, Citadel enforces practical treasury guardrails directly on-chain:

- **2-of-3 daily spending cap** (`20 XLM/day` default) for routine operations and atomic multi-recipient **Batch Payroll**
- **3-of-3 high-value authorization** for large transfers above the daily cap
- **1-of-3 Emergency Freeze** so any single honest keeper can pause 2-of-3 spending for 24 hours
- **48-hour vetoable key rotation** (2-of-3 propose, 1-of-3 veto) plus **3-of-3 instant rotation** without changing the vault address
- **Hash-only Escape Hatch** (SHA-256 preimage sweep to a pre-committed safe destination) that survives both lost signer devices and any future break in lattice cryptography
- **On-chain anchored signed receipts** for individual-keeper auditability without bloating on-chain signature verification

---

## The Problem

1. **Quantum exposure on long-lived treasuries:** Standard Stellar accounts expose Ed25519 public keys on-chain. Treasuries holding tokenized real-world assets or protocol reserves for years cannot wait until cryptographically relevant quantum computers arrive to migrate custody.
2. **Single-key PQ wallets are single points of failure:** Early post-quantum smart-account prototypes keep one full ML-DSA private key on a single device—unacceptable for any team or institutional treasury.
3. **Naive on-chain ML-DSA multisig is prohibitively heavy:** Every ML-DSA-44 signature is **2,420 bytes**. Putting 2 or 3 separate post-quantum signatures on-chain multiplies transaction footprint and verification overhead.
4. **Conventional multisigs fail during real incidents:** Standard M-of-N wallets treat a $5 operational transfer and a $5M treasury drain identically—and if 2 of 3 keys are compromised, the honest third member has no emergency brake, no veto window, and no independent fallback.

### How Citadel Compares

| Capability                                          | Standard Ed25519 Multisig | Single-Key ML-DSA Wallet | Naive On-Chain ML-DSA Multisig | **Citadel** |
| :-------------------------------------------------- | :-----------------------: | :----------------------: | :----------------------------: | :---------: |
| Post-quantum (FIPS 204 / `CAP-0087`)                |            No             |           Yes            |              Yes               |   **Yes**   |
| No single point of failure (threshold DKG)          |            Yes            |            No            |              Yes               |   **Yes**   |
| Constant on-chain footprint (1 signature = 2,420 B) |            No             |           Yes            |        No (N × 2,420 B)        |   **Yes**   |
| Tiered spend cap + atomic batch payroll             |            No             |            No            |               No               |   **Yes**   |
| 1-of-3 emergency brake & 48h vetoable rotation      |            No             |            No            |               No               |   **Yes**   |
| Cryptographic diversity (hash-only escape hatch)    |            No             |            No            |               No               |   **Yes**   |
| Individual signer audit trail (anchored receipts)   |         Implicit          |           N/A            |            Implicit            |   **Yes**   |

---

## Who It's For (Market Fit)

Stellar's 2026 growth—over **$5B in tokenized funds and real-world assets** and **$18.5B+ in monthly payment volume**—means high-value, long-horizon capital now lives natively on Soroban. Citadel is built for teams that need both **day-one operational safety** and **post-quantum readiness**:

- **Tokenized RWA Issuers & Institutional Treasuries:** Custody reserves over multi-year horizons where "migrate later" is not an option, while enforcing daily spending limits and full audit trails (`has_receipt` + on-chain events) for compliance teams.
- **DAOs, Protocol Treasuries & Open-Source Collectives:** Run recurring contributor payroll via **Batch Payroll** under 2-of-3 daily caps, reserve **3-of-3** for major allocations, and give every single multisig member an instant **24-hour freeze** if keys are suspected compromised.
- **Cross-Border Payment & Fintech Ops Teams:** Separate day-to-day liquidity payouts from treasury sweeps inside one permanent smart-account address—even across key rotations.
- **AI Agent & Automated Payment Guardrails:** As agentic payments (`x402` / Stellar smart accounts) scale, Citadel's tiered policy model lets automated or hot signers operate strictly inside capped 2-of-3 windows while keeping human cold keepers in control of freezes, vetoes, and emergency recovery.

Teams do not have to wait for Q-Day to get value from Citadel—the tiered caps, batch payroll, 1-member freeze, and vetoable rotation solve real treasury pain points today, while the SHA-256 escape hatch de-risks early post-quantum adoption.

---

## What Makes Citadel Different (5 Core Novelties)

1. **Threshold ML-DSA-44 Verified as One Native Signature (`CAP-0087`)**
   Keepers run distributed key generation and multi-round threshold signing using `threshold-ml-dsa` (based on Mithril, ePrint 2026/013 / USENIX Security 2026). On-chain, Soroban verifies a single standard FIPS 204 signature via `verify_sig_ml_dsa_44`—zero extra signature bytes per signer.
2. **Hash-Only Escape Hatch (Cryptographic Diversity)**
   Lattice cryptography is younger than SHA-256, and threshold implementations carry real-world implementation risk. At deployment, Citadel commits to `SHA-256(preimage)` and a **fixed safe destination address**. Calling `escape(preimage)` bypasses all signers, permanently retires the lattice keys, and sweeps 100% of funds **only** to that pre-committed safe address—so even a stolen preimage cannot redirect funds to an attacker.
3. **On-Chain Anchored Signed Receipts**
   Because a threshold signature hides _which_ 2 of 3 keepers approved a spend, every participating signer issues an individual ML-DSA receipt over the exact payload. Citadel hashes the canonical receipt set into a 32-byte `receipt_hash`, anchors it on-chain inside `__check_auth` (emitting a `receipt` event), and exposes `has_receipt(hash)` for verifiable treasury auditing without paying on-chain verification costs for extra PQ signatures.
4. **"1 Stops, 2 Spend, 3 Spend Big" + 48h Vetoable Rotation**
   - **1 keeper** can trigger a 24h emergency freeze (`freeze`) or veto a pending key rotation (`veto`).
   - **2 keepers** can send capped daily payments (`pay`) or propose a key rotation (`propose`) locked behind a Stellar ledger-time 48-hour delay.
   - **3 keepers** can execute uncapped transfers (`big`) or rotate keys immediately (`rotate_now`) at the same vault address.
5. **Zero-Trust Signers ("Sign What You See" + Nonce-Reuse Defense)**
   In the native CLI mode, each keeper runs as an isolated OS process (`m0/`, `m1/`, `m2/`) communicating over post-quantum encrypted envelopes (`ML-KEM` + `ChaCha20-Poly1305`). Before signing, every signer independently decodes the Soroban XDR payload to display the exact contract, recipient, and amount—blocking compromised-coordinator attacks—and logs every signing session to a persistent `used-sessions` store to defeat threshold ML-DSA nonce-reuse share extraction (ePrint 2026/2566).

---

## Live Product Walkthrough

Every screenshot below was captured from a live end-to-end run on **Stellar Testnet** at **[paycitadel.pages.dev](https://paycitadel.pages.dev)**:

### 1. Vault Setup & Sealing (1-Click Testnet Deploy)

Configure 3 signers (**Solo Mode** in-browser WASM or **3-Device Mode**), deploy the Soroban contract in 1 click (or upload custom `.wasm` / connect an existing contract), lock in the Safe Destination Address, and save the Secret Recovery Preimage (only its SHA-256 hash goes on-chain).

![Seal the Vault](assets/screenshots/02-seal.png)

### 2. Tiered Payments, Batch Payroll, Receipts & Keep-Alive

Fund via Testnet Friendbot, execute 2-of-3 **Spend** and multi-recipient **Batch Payroll** up to the `20 / 20 XLM` daily cap, send an uncapped 3-of-3 **Big Payment**, verify anchored **Receipts** on-chain, refresh Soroban TTL via **Keep-Alive**, and run signer **Health Check**—with every transaction linked directly to StellarExpert in the live **LEDGER**.

![Payments, Daily Cap, and Live Ledger](assets/screenshots/03-payments.png)

### 3. Malice & Defense (8/8 Defensive Self-Checks + 1-Member Emergency Freeze)

Run all 8 browser WASM signature and policy invariant checks, then pull the **1-Member Emergency Freeze** brake on-chain to halt 2-of-3 spending for 24 hours while keeping 3-of-3 and the Escape Hatch open.

![Malice and Defense with Emergency Freeze](assets/screenshots/04-defense.png)

### 4. Distributed Keygen, 48h Vetoable Rotation & Instant Rotate

Generate a fresh **keyset v2** via distributed keygen, propose a 2-of-3 **48h Rotation** enforced by Stellar ledger time where any single honest seat can click **Veto rotation**, and execute **Instant Rotate** when all 3 seats agree.

![48h Rotation Timelock and Member Veto](assets/screenshots/05-rotation.png)

### 5. Hash-Only Escape Hatch & Live StellarExpert Proof

Reveal the Secret Recovery Preimage to sweep 100% of remaining vault funds directly to the pre-committed Safe Destination Address with zero signer signatures required—verifiable end-to-end on StellarExpert.

![Hash-Only Escape Hatch Swept](assets/screenshots/06-escape-hatch.png)
![StellarExpert On-Chain Contract Verification](assets/screenshots/07-stellarexpert.png)

---

## Architecture & Repository Layout

Citadel uses **one Soroban smart-account contract** (`vault/`) backed by **two interchangeable threshold signing frontends**: a zero-install browser WASM app (`web/` + `wasm-signer/`) and an OS-process-isolated native Rust CLI + adversarial Attack Lab (`signer/` + `client/`).

```text
  Browser Mode (paycitadel.pages.dev)          Native CLI Mode (OS Process Isolation)
  ┌──────────────────────────────────┐         ┌──────────────────────────────────────┐
  │ web/ (Next.js static export)     │         │ signer/ (3 separate Rust processes)  │
  │   └─ wasm-signer/ (Rust → WASM)  │         │   m0/   m1/   m2/ + ML-KEM/AEAD mail │
  │      Solo Mode or 3-Device Mode  │         │   └─ client/citadel.mjs & attack.mjs │
  └────────────────┬─────────────────┘         └──────────────────┬───────────────────┘
                   │                                              │
                   └──────► 1 standard ML-DSA-44 signature ◄──────┘
                              + 32-byte receipt_hash
                                         │
                                         ▼
                        vault/src/lib.rs (Soroban Contract)
            CAP-0087 verify_sig_ml_dsa_44 • Daily Caps • 24h Freeze
             48h Vetoable Rotation • Receipt Anchoring • Escape Hatch
```

### Directory Structure

| Path           | Role                                                                                                                                      | Tech Stack                                                                 |
| :------------- | :---------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------- |
| `vault/`       | Soroban smart-account contract enforcing all threshold policies, limits, freeze, rotation, receipt anchoring, and escape hatch            | Rust, `soroban-sdk` (Protocol 30 / `CAP-0087`)                             |
| `wasm-signer/` | Browser-compiled threshold ML-DSA-44 signer powering in-browser DKG, signing, and local self-checks                                       | Rust (`wasm32-unknown-unknown`), `wasm-bindgen`, `threshold-ml-dsa v0.5.1` |
| `web/`         | Full interactive web app deployed to Cloudflare Pages (`paycitadel.pages.dev`)                                                            | Next.js (static export), TypeScript, Tailwind CSS                          |
| `signer/`      | Standalone OS-isolated Rust signer node (`main.rs`, `node.rs`, `mail.rs`, `show.rs`) with XDR "Sign What You See" & `used-sessions` guard | Rust, `threshold-ml-dsa v0.5.1`, `ml-kem v0.2.3`, `chacha20poly1305`       |
| `client/`      | Vault CLI controller (`citadel.mjs`), live on-chain adversarial suite (`attack.mjs`), and local test console (`web.mjs`)                  | Node.js `>= 22`, `@stellar/stellar-sdk`                                    |
| `verify/`      | Standalone Protocol 30 ML-DSA verification harness (`round2.ps1`)                                                                         | PowerShell, Stellar CLI                                                    |

### Soroban Smart Contract Interface (`vault/src/lib.rs` — 14 Functions)

| Function                            | Auth Requirement         | Purpose                                                                                                     |
| :---------------------------------- | :----------------------- | :---------------------------------------------------------------------------------------------------------- |
| `__constructor`                     | Deploy time              | Locks initial 2-of-3 & 3-of-3 ML-DSA-44 public keys, daily cap, safe address, and SHA-256 escape commitment |
| `__check_auth`                      | Native Soroban auth      | Verifies ML-DSA-44 signature via `CAP-0087`, checks policy/freeze/caps, and anchors `receipt_hash`          |
| `pay`                               | 2-of-3 (capped)          | Executes single or atomic multi-recipient **Batch Payroll** inside the 24h rolling daily limit              |
| `freeze`                            | 1-of-3 member sig        | Pauses all 2-of-3 spending for 24 hours (leaves 3-of-3 and Escape Hatch active)                             |
| `propose`                           | 2-of-3                   | Schedules a keyset rotation behind a 48-hour ledger-time timelock                                           |
| `veto`                              | 1-of-3 member sig        | Cancels a pending 48-hour key rotation                                                                      |
| `apply`                             | Permissionless after 48h | Activates a non-vetoed rotation once 48 hours of ledger time have elapsed                                   |
| `rotate_now`                        | 3-of-3                   | Immediately rotates the vault to a new keyset without changing the vault address                            |
| `escape`                            | SHA-256 preimage only    | Permanently retires lattice keys and sweeps 100% of vault XLM to the fixed safe destination                 |
| `keep_alive`                        | Any caller               | Extends Soroban contract instance and persistent storage TTL                                                |
| `has_receipt`                       | Read-only                | Confirms whether a canonical `receipt_hash` is anchored on-chain                                            |
| `keys` / `member_message` / `nonce` | Read-only                | Exposes active keysets, domain-separated member signing payloads, and replay-protection nonce               |

---

## How to Run

### Option A: Instant Live Demo (Fastest for Judges — Zero Setup)

1. Open **[https://paycitadel.pages.dev](https://paycitadel.pages.dev)** and click **Launch Vault**.
2. Choose **Solo Mode** → **1-Click Deploy** → click **`↻`** to fill a Safe Destination Address, copy the **Secret Recovery Preimage**, and click **Seal the vault**.
3. Run through **Payments & Audit** (Fund → Spend → Batch Payroll → Big Payment → Receipts → Keep-Alive → Health Check), **Malice & Defense** (Launch all 8 → 24h Emergency Freeze), and **Recovery & Emergency** (Generate Next Keyset → 48h Rotation + Veto → Instant Rotate → Escape Hatch).
4. Click **`Contract ↗`** or any **`StellarExpert ↗`** link in the live LEDGER panel to inspect every real Testnet transaction.

---

### Option B: Run the Web App Locally (macOS / Linux / Windows)

**Prerequisites:** Node.js `>= 20` (no Rust toolchain required to run the prebuilt WASM bundle in `web/`).

**Environment Variables:** **None required.** No API keys or secrets are needed—the app connects directly to Stellar Testnet RPC (`soroban-testnet.stellar.org`) and Testnet Friendbot out of the box.

```bash
# 1. Clone the repository
git clone <https://github.com/Zephiron0247/Citadel>
cd citadel/web

# 2. Install dependencies
npm install

# 3. Start the demo (one command)
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser.

To verify a production static build:

```bash
npx tsc --noEmit && npm run build
```

---

### Option C: Run the Native 3-Process Rust Signers, CLI & On-Chain Attack Lab

**Prerequisites:** Rust (with `wasm32v1-none` target), Stellar CLI `>= 30.1.0`, Node.js `>= 22`, PowerShell (Windows).

**Environment Variables:** **None required** (Testnet helper account is funded automatically via Friendbot during `deploy.ps1`).

```powershell
# 1. Install CLI client dependencies
cd client && npm install && cd ..

# 2. Launch 3 OS-isolated signer processes (opens 3 separate windows)
#    Omit -Auto to inspect decoded Soroban XDR and approve yes/no interactively in each window
powershell -ExecutionPolicy Bypass -File .\members.ps1 -Auto

# 3. Run distributed ML-DSA-44 keygen and deploy a fresh vault to Stellar Testnet
powershell -ExecutionPolicy Bypass -File .\deploy.ps1

# 4. Fund, verify signer health, send a 2-of-3 payment, audit receipts, and fire 8 live on-chain attacks
node client/citadel.mjs fund 90
node client/citadel.mjs health
node client/citadel.mjs pay 0,2 1
node client/citadel.mjs receipts
node client/attack.mjs
```

---

## Verified Stellar Testnet Proof

All transactions below are live, publicly verifiable records on **Stellar Testnet**.

- **Web App Showcase Vault (Latest Run):** `<CC3U5UQOHG2QJDV4L4UYV3VJEEKNEN6GUHOQIO3ANKMVDVCVHPLULAPO>`
- **Full Audit & Attack Lab Vault:** [`CAOZDGLCGP56MIJFYPTPNFZFAAP4YGTJHHHRUGI2ST5ZHQ322IHBF6ZS`](https://stellar.expert/explorer/testnet/contract/CAOZDGLCGP56MIJFYPTPNFZFAAP4YGTJHHHRUGI2ST5ZHQ322IHBF6ZS)

### Core Operations & Receipt Verification (`CAOZDGL…`)

| Action                                    | Outcome             | StellarExpert Proof                                                                                                                                                                                                                          |
| :---------------------------------------- | :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deploy & Initialize Vault                 | Deployed            | [tx/8e535f…](https://stellar.expert/explorer/testnet/tx/8e535f68c47bcf33e11e13248745e6976551988a74591bb307f9c0f0ed7c1f29)                                                                                                                    |
| 2-of-3 Payment + On-Chain Receipt Anchor  | `VERIFIED ON-CHAIN` | [tx/c6ebf0…](https://stellar.expert/explorer/testnet/tx/c6ebf03b9fbcd3a3556ad19a4179d432342d770a70a789cae4c4f83530b91f2e)                                                                                                                    |
| Interactive `yes`/`yes` Sign-What-You-See | 1 XLM Paid          | [tx/2c1c96…](https://stellar.expert/explorer/testnet/tx/2c1c9643678f46687de03305d8abfddeaf4ce6eb4ae5a4009eba6b64deef743a)                                                                                                                    |
| Batch Payroll (`2 + 3 + 4 XLM`)           | Paid in 1 Auth      | [tx/c40057…](https://stellar.expert/explorer/testnet/tx/c400571ef88f0c2025475955e34bfa1f8c8e95ae7c6727ae03f0ae6af13689a4)                                                                                                                    |
| 3-of-3 Big Payment (`30 XLM`)             | Paid Above Cap      | [tx/96f988…](https://stellar.expert/explorer/testnet/tx/96f988458745c6a5a71eadd737e9e6910f73b9eac8ef25606adc0d6a80fa4f80)                                                                                                                    |
| Propose 48h Key Rotation → Member 2 Veto  | Cancelled           | [Propose](https://stellar.expert/explorer/testnet/tx/c76497d604abdbba57af4375ebc5c6389ad5b34d583a67e9af4aa0819731864f) · [Veto](https://stellar.expert/explorer/testnet/tx/9f907829a9ae45f472b2292970a91157394746b38d9fded6ea44fc669f622c6c) |
| Instant 3-of-3 Key Rotation               | Keys Rotated        | [tx/b039c6…](https://stellar.expert/explorer/testnet/tx/b039c6a04a82356b19bfa8bf9618093470511a6a39f472bd380e18546ca782e7)                                                                                                                    |
| 24h Emergency Freeze (Member 1)           | 2-of-3 Blocked      | [tx/2b7a99…](https://stellar.expert/explorer/testnet/tx/2b7a9979e61c5e5de09f1d0e79aa71156cae7c10fd9b74adbb128c118bd9d68d)                                                                                                                    |
| Hash-Only Escape Hatch                    | 90 XLM → Safe Addr  | [tx/4019fd…](https://stellar.expert/explorer/testnet/tx/4019fde81a6758fcb785a3e1eaf96102f254f88f1a57c11bec9374784217a261)                                                                                                                    |

### Live On-Chain Attack Lab (`8/8 Blocked` on `CAOZDGL…`)

Every row below is an actual adversarial transaction submitted to Stellar Testnet by `client/attack.mjs` and rejected by the Soroban contract:

| Attack Vector                      | On-Chain Error               | StellarExpert Proof                                                                                                       |
| :--------------------------------- | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| Forged signature (1 bit flipped)   | `Error(Auth, InvalidAction)` | [tx/88be75…](https://stellar.expert/explorer/testnet/tx/88be759dbc8cdb2457ed74c54f7c23916bd86a02e2682ae8b401da2f18067c0c) |
| Amount tampered after signing      | `Error(Auth, InvalidAction)` | [tx/454a21…](https://stellar.expert/explorer/testnet/tx/454a219f77a12b75bb1306052ec3d259b31cda98cfb189439e25587b6a5fb56d) |
| Recipient redirected to attacker   | `Error(Auth, InvalidAction)` | [tx/6ef4b0…](https://stellar.expert/explorer/testnet/tx/6ef4b0c811a3b8ed8a92f2992a8e6063b6f1f083fcd42377f33bd1f9fdfbeb25) |
| Expired authorization              | `Error(Auth, InvalidInput)`  | [tx/7b111e…](https://stellar.expert/explorer/testnet/tx/7b111eb087a86dbe83e933e083256ed8fa70593d99289cd1cb80bbc90dc8c090) |
| 2-of-3 exceeds 20 XLM daily cap    | `Error(Contract, #5)`        | [tx/ad3787…](https://stellar.expert/explorer/testnet/tx/ad3787f269b7fa04f562fb21d1a9605f3624e0153accaa9c0032ca7d66515710) |
| Direct token transfer limit bypass | `Error(Auth, InvalidAction)` | [tx/ab72d3…](https://stellar.expert/explorer/testnet/tx/ab72d34378ae47621771884d1ac1b15c2060267937f059afa71ee286d7e91b67) |
| 2 members impersonating 3-of-3     | `Error(Auth, InvalidAction)` | [tx/2c615b…](https://stellar.expert/explorer/testnet/tx/2c615b1d5e02ce9c225661a59a9f5424845c07d01cbd95b6a68120c5adf1031a) |
| Honest control payment (1 XLM)     | **Succeeded**                | [tx/ceb437…](https://stellar.expert/explorer/testnet/tx/ceb4376d2b97c098a2ffb8f640b5bc33fdc45de3171ea9868efc5a27bf19b34d) |
| Replay of honest approval          | `Error(Auth, ExistingValue)` | [tx/592fa5…](https://stellar.expert/explorer/testnet/tx/592fa5383bd12ad4c5e0e66f94e43e4eb077b1b98eff46c585818d3b0f684144) |

---

## Project Scope & Security Transparency

- **Testnet Prototype (Unaudited):** Built for Stellar Testnet using `threshold-ml-dsa v0.5.1` (research-grade Rust threshold cryptography). Both the smart contract and cryptographic implementation require an independent security audit before holding real mainnet funds.
- **Two Verification Suites (Local WASM vs. Live On-Chain):**
  - Inside the web app (**Malice & Defense**), the **8 Defensive Self-Checks** run locally in the browser WASM signer against policy fixtures (no funds move, zero RPC delay).
  - In the CLI (`client/attack.mjs`), the **8-Attack Lab** broadcasts live adversarial transactions directly to Stellar Testnet—all 8 on-chain rejections are linked above.
- **Receipt Anchoring Design Choice:** Individual member ML-DSA receipts are verified off-chain while the Soroban contract anchors and emits the canonical 32-byte `receipt_hash` post-threshold-verification. This preserves single-signature on-chain cost while delivering verifiable non-repudiation for auditors.
- **Transaction Fee Sponsorship:** Outer Stellar transaction fees (~0.0015 XLM) are paid by a Testnet fee-payer account funded via Friendbot. It holds zero vault funds and has zero signing authority over the vault.

---

## Research & References

- **NIST FIPS 204** — _Module-Lattice-Based Digital Signature Standard (ML-DSA)_
- **Stellar Protocol 30 / CAP-0087** — _Native ML-DSA Host Functions for Soroban_ ([cap-0087.md](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md))
- **Mithril (ePrint 2026/013, USENIX Security 2026)** — _Practical Threshold ML-DSA Signatures_
- **Nonce/Randomness Reuse in Threshold ML-DSA** — _Cryptanalysis motivating Citadel's persistent `used-sessions` guard_ ([ePrint 2026/2566](https://eprint.iacr.org/2026/2566))
- **`threshold-ml-dsa` v0.5.1** — _Threshold ML-DSA Rust implementation (includes Oct 2026 DKG patch)_ ([crates.io](https://crates.io/crates/threshold-ml-dsa))
- **NIST Statement on Recent Lattice Research (Dec 3, 2026)** & **Stellar Quantum Preparedness Plan** ([nist.gov](https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security) · [stellar.org](https://stellar.org/quantum-readiness))

---

## License

MIT — see [LICENSE](LICENSE).
