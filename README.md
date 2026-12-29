<p align="center">
  <img src="assets/logo.png" alt="Citadel Logo" width="220" />
</p>

<h1 align="center">CITADEL</h1>

<p align="center">
  <strong>Post-Quantum Threshold Treasury Vault for Stellar Smart Accounts</strong><br />
  <em>No single machine holds the key. On-chain, it looks like one signature.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Stellar-Protocol%2030%20(CAP--0087)-blue?style=flat-square" alt="Stellar Protocol 30" />
  <img src="https://img.shields.io/badge/PQC-Threshold%20ML--DSA--44-0ea5e9?style=flat-square" alt="Threshold ML-DSA-44" />
  <img src="https://img.shields.io/badge/Network-Testnet-2563eb?style=flat-square" alt="Testnet" />
  <img src="https://img.shields.io/badge/Attack%20Lab-8%2F8%20Blocked-16a34a?style=flat-square" alt="Attack Lab 8/8 Blocked" />
  <img src="https://img.shields.io/badge/License-MIT-3b82f6?style=flat-square" alt="MIT License" />
</p>

---

## The Problem

Stellar addresses expose raw Ed25519 public keys on-chain, making them direct targets once cryptographically relevant quantum computers arrive. While Stellar Protocol 30 (`CAP-0087`) added native **ML-DSA (FIPS 204)** verification for Soroban smart accounts, existing post-quantum wallet prototypes still store **one full private key on one device**—creating a single point of failure for teams and treasuries.

On the other hand, naive on-chain multisig with ML-DSA is heavy: every extra signature adds **2,420 bytes** and extra on-chain verification cost.

## The Solution

**Citadel** is a Soroban smart-account vault controlled by **three independent signer processes** using **threshold ML-DSA-44**. The group generates key shares together without any machine ever holding the full private key, and cooperatively produces **one standard FIPS 204 signature** verified natively by Stellar's host function.

---

## What Makes Citadel Different (3 Novelties)

1. **Hash-Only Escape Hatch (Cryptographic Diversity)**
   Lattice cryptography is newer than hashing, and threshold implementations have real-world risks (even our upstream crate patched a DKG bug in Oct 2026). Citadel embeds a **SHA-256 preimage emergency key** chosen at deployment. Triggering `escape` permanently locks the lattice keys and sweeps 100% of vault funds **only to a pre-committed safe address**—so even a thief who steals the escape key cannot steal funds.
2. **On-Chain Anchored Signed Receipts**
   Because a threshold signature hides _which_ members approved a spend, every participating signer issues an individual ML-DSA receipt over the exact payload. Citadel computes the canonical SHA-256 digest of those receipts, anchors it in the vault via `__check_auth` (emitting a `receipt` event), and exposes `has_receipt` for end-to-end treasury auditing.
3. **Zero-Trust Separate Signers ("Sign What You See" + Nonce-Reuse Guard)**
   Each member runs as an isolated Rust process with its own private directory (`m0`, `m1`, `m2`). Before signing, every signer independently decodes the Soroban XDR payload to display the exact contract, recipient, and amount—preventing a compromised coordinator from tricking signers. Each signer also persists a `used-sessions` log to block session-replay attacks that can leak threshold ML-DSA shares (ePrint 2026/2566).

---

## Features

| Feature                                               | How It Works                                                                                                                                            |
| :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tiered Spending ("1 stops, 2 spend, 3 spend big")** | **2-of-3** members can spend up to **20 XLM/day**; larger spends require **3-of-3** (`big`).                                                            |
| **1-Member Emergency Freeze**                         | Any single member can freeze 2-of-3 spending for **24 hours** (`freeze`).                                                                               |
| **Batch Payroll**                                     | One joint approval pays multiple recipients atomically (`pay 1,2 2 3 4`).                                                                               |
| **Lost-Device Recovery & Veto**                       | 2 members can `propose` a new key set with a **48-hour timelock**; the 3rd member can `veto`. All 3 can `rotate` immediately at the same vault address. |
| **Member Health Check**                               | Live cryptographic challenge verifying all 3 signers are online and hold intact shares (`health`).                                                      |
| **State Keep-Alive**                                  | Extends Soroban contract TTL so the vault is never archived (`keepalive`).                                                                              |
| **On-Chain Attack Lab**                               | `client/attack.mjs` fires **8 real attacks** at the live testnet vault—every refusal is publicly verifiable on StellarExpert.                           |

---

## Architecture

```text
  [ Member 0 ]          [ Member 1 ]          [ Member 2 ]
 (m0/ shares)          (m1/ shares)          (m2/ shares)
       \                     |                     /
        +---- encrypted mail/ (ML-KEM + AEAD) ----+
                             |
                  client/citadel.mjs (CLI)
                             |
                1 standard ML-DSA-44 signature
                   + 32-byte receipt_hash
                             v
            vault/src/lib.rs (Soroban Contract)
        CAP-0087 verify_sig_ml_dsa_44 • Limits • Freeze
              Recovery/Veto • Escape Hatch • Events
```

- **`vault/`** — Soroban smart-account contract (`14` exported functions: `__check_auth`, `pay`, `freeze`, `propose`, `veto`, `apply`, `rotate_now`, `escape`, `keep_alive`, `has_receipt`, `keys`, `member_message`, `nonce`, `__constructor`).
- **`signer/`** — Rust threshold ML-DSA-44 node (`main.rs`, `node.rs`, `mail.rs`, `show.rs`) using `threshold-ml-dsa v0.5.1`, `ml-kem v0.2.3`, and `chacha20poly1305`.
- **`client/`** — Node.js vault controller (`citadel.mjs`) and adversarial test suite (`attack.mjs`).
- **`verify/`** — Minimal Protocol 30 ML-DSA verification harness (`round2.ps1`).

---

## Verified Testnet Proof

**Latest Vault (with on-chain receipt anchoring):**
`CAOZDGLCGP56MIJFYPTPNFZFAAP4YGTJHHHRUGI2ST5ZHQ322IHBF6ZS`

### Core Operations & Receipt Verification

| Action                                    | Result              | StellarExpert Proof                                                                                                                                                                                                                          |
| :---------------------------------------- | :------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deploy & Initialize Vault                 | Deployed            | [tx/8e535f…](https://stellar.expert/explorer/testnet/tx/8e535f68c47bcf33e11e13248745e6976551988a74591bb307f9c0f0ed7c1f29)                                                                                                                    |
| 2-of-3 Payment + On-Chain Receipt Anchor  | `VERIFIED ON-CHAIN` | [tx/c6ebf0…](https://stellar.expert/explorer/testnet/tx/c6ebf03b9fbcd3a3556ad19a4179d432342d770a70a789cae4c4f83530b91f2e)                                                                                                                    |
| Interactive `yes`/`yes` Sign-What-You-See | 1 XLM Paid          | [tx/2c1c96…](https://stellar.expert/explorer/testnet/tx/2c1c9643678f46687de03305d8abfddeaf4ce6eb4ae5a4009eba6b64deef743a)                                                                                                                    |
| Batch Payroll (`2 + 3 + 4 XLM`)           | Paid in 1 Auth      | [tx/c40057…](https://stellar.expert/explorer/testnet/tx/c400571ef88f0c2025475955e34bfa1f8c8e95ae7c6727ae03f0ae6af13689a4)                                                                                                                    |
| 3-of-3 Big Payment (`30 XLM`)             | Paid Above Cap      | [tx/96f988…](https://stellar.expert/explorer/testnet/tx/96f988458745c6a5a71eadd737e9e6910f73b9eac8ef25606adc0d6a80fa4f80)                                                                                                                    |
| Propose Key Rotation → Member 2 Veto      | Cancelled           | [Propose](https://stellar.expert/explorer/testnet/tx/c76497d604abdbba57af4375ebc5c6389ad5b34d583a67e9af4aa0819731864f) · [Veto](https://stellar.expert/explorer/testnet/tx/9f907829a9ae45f472b2292970a91157394746b38d9fded6ea44fc669f622c6c) |
| Instant 3-of-3 Key Rotation               | Keys Rotated        | [tx/b039c6…](https://stellar.expert/explorer/testnet/tx/b039c6a04a82356b19bfa8bf9618093470511a6a39f472bd380e18546ca782e7)                                                                                                                    |
| 24h Emergency Freeze (Member 1)           | 2-of-3 Blocked      | [tx/2b7a99…](https://stellar.expert/explorer/testnet/tx/2b7a9979e61c5e5de09f1d0e79aa71156cae7c10fd9b74adbb128c118bd9d68d)                                                                                                                    |
| Hash-Only Escape Hatch                    | 90 XLM → Safe Addr  | [tx/4019fd…](https://stellar.expert/explorer/testnet/tx/4019fde81a6758fcb785a3e1eaf96102f254f88f1a57c11bec9374784217a261)                                                                                                                    |

### Attack Lab (`8/8 Blocked` on `CAOZDGL…`)

| Attack Vector                      | On-Chain Error               | Proof                                                                                                                     |
| :--------------------------------- | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| Forged signature (1 bit flipped)   | `Error(Auth, InvalidAction)` | [tx/88be75…](https://stellar.expert/explorer/testnet/tx/88be759dbc8cdb2457ed74c54f7c23916bd86a02e2682ae8b401da2f18067c0c) |
| Amount tampered after signing      | `Error(Auth, InvalidAction)` | [tx/454a21…](https://stellar.expert/explorer/testnet/tx/454a219f77a12b75bb1306052ec3d259b31cda98cfb189439e25587b6a5fb56d) |
| Recipient redirected to thief      | `Error(Auth, InvalidAction)` | [tx/6ef4b0…](https://stellar.expert/explorer/testnet/tx/6ef4b0c811a3b8ed8a92f2992a8e6063b6f1f083fcd42377f33bd1f9fdfbeb25) |
| Expired authorization              | `Error(Auth, InvalidInput)`  | [tx/7b111e…](https://stellar.expert/explorer/testnet/tx/7b111eb087a86dbe83e933e083256ed8fa70593d99289cd1cb80bbc90dc8c090) |
| 2-of-3 exceeds 20 XLM daily cap    | `Error(Contract, #5)`        | [tx/ad3787…](https://stellar.expert/explorer/testnet/tx/ad3787f269b7fa04f562fb21d1a9605f3624e0153accaa9c0032ca7d66515710) |
| Direct token transfer limit bypass | `Error(Auth, InvalidAction)` | [tx/ab72d3…](https://stellar.expert/explorer/testnet/tx/ab72d34378ae47621771884d1ac1b15c2060267937f059afa71ee286d7e91b67) |
| 2 members impersonating 3-of-3     | `Error(Auth, InvalidAction)` | [tx/2c615b…](https://stellar.expert/explorer/testnet/tx/2c615b1d5e02ce9c225661a59a9f5424845c07d01cbd95b6a68120c5adf1031a) |
| Honest control payment (1 XLM)     | **Succeeded**                | [tx/ceb437…](https://stellar.expert/explorer/testnet/tx/ceb4376d2b97c098a2ffb8f640b5bc33fdc45de3171ea9868efc5a27bf19b34d) |
| Replay of honest approval          | `Error(Auth, ExistingValue)` | [tx/592fa5…](https://stellar.expert/explorer/testnet/tx/592fa5383bd12ad4c5e0e66f94e43e4eb077b1b98eff46c585818d3b0f684144) |

---

## Quick Start (Test It Yourself)

**Prerequisites:** Rust (`wasm32v1-none` target), Stellar CLI `>= 30.1.0`, Node.js `>= 22`, PowerShell (Windows).

```powershell
# 1. Install client dependencies
cd client && npm install && cd ..

# 2. Launch the 3 isolated signer processes (opens 3 windows)
#    Omit -Auto to interactively inspect and type yes/no in each window
powershell -ExecutionPolicy Bypass -File .\members.ps1 -Auto

# 3. Run distributed keygen and deploy the vault to Stellar Testnet
powershell -ExecutionPolicy Bypass -File .\deploy.ps1

# 4. Fund the vault, check signer health, pay, verify receipts, and run the Attack Lab
node client/citadel.mjs fund 90
node client/citadel.mjs health
node client/citadel.mjs pay 0,2 1
node client/citadel.mjs receipts
node client/attack.mjs
```

### Local Test Console

Run `node client/web.mjs` and open `http://127.0.0.1:3000` to drive every vault action and the Attack Lab from a local dashboard.

![Citadel Local Test Console](assets/dashboard.png)
![Isolated Signer — Sign What You See](assets/signer.png)

---

## Scope & Security Notes

- **Prototype / Testnet Only:** Uses `threshold-ml-dsa v0.5.1` (research-grade cryptography, unaudited). Not for mainnet funds without an independent security audit.
- **Local Process Isolation:** The 3 signers run as separate OS processes with isolated key directories on one machine using a local encrypted `mail/` directory. Moving them to separate machines only requires swapping the mailbox transport for a network relay.
- **Receipt Integrity:** Each member signs its own receipt off-chain with its ML-DSA key. The contract anchors and emits the client-supplied `receipt_hash` after threshold verification rather than verifying individual member receipts on-chain, preserving single-signature on-chain efficiency.
- **Fee Payer:** The outer Stellar transaction fee (~0.0015 XLM) is paid by a classic testnet helper account; it holds no vault funds and cannot authorize vault actions.

---

## Research & References

- **NIST FIPS 204** — _Module-Lattice-Based Digital Signature Standard (ML-DSA)_
- **Stellar Protocol 30 / CAP-0087** — _Native ML-DSA Host Functions for Soroban_ ([stellar-protocol/cap-0087](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0087.md))
- **Mithril (ePrint 2026/013, USENIX Security 2026)** — _Practical Threshold ML-DSA Signatures_
- **Nonce/Randomness Reuse in Threshold ML-DSA** — _Cryptanalysis motivating Citadel's persistent `used-sessions` guard_ ([ePrint 2026/2566](https://eprint.iacr.org/2026/2566))
- **`threshold-ml-dsa` v0.5.1** — _Threshold ML-DSA Rust implementation (includes Oct 2026 DKG fix)_ ([crates.io](https://crates.io/crates/threshold-ml-dsa))
- **NIST Statement on Recent Lattice Research (Dec 3, 2026)** & **Stellar Quantum Preparedness Plan** ([nist.gov](https://www.nist.gov/pqc/nist-statement-implications-recent-research-cryptographic-security) · [stellar.org](https://stellar.org/quantum-readiness))

---

## License

MIT — see [LICENSE](LICENSE).
