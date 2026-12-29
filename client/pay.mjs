// Citadel client: fund the vault, then pay out of it with the group's approval.
//   node pay.mjs fund <mode> <XLM>                e.g. node pay.mjs fund standard 100
//   node pay.mjs pay  <mode> <members> <XLM>      e.g. node pay.mjs pay standard 0,2 10
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Asset, BASE_FEE, Contract, Keypair, Networks, Operation, TransactionBuilder,
  authorizeEntry, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const server = new rpc.Server("https://soroban-testnet.stellar.org");
export const token = new Contract(Asset.native().contractId(Networks.TESTNET)); // test XLM as a contract
export const signerExe = join(root, "signer", "target", "release",
  process.platform === "win32" ? "citadel-signer.exe" : "citadel-signer");

export const address = (a) => nativeToScVal(a, { type: "address" });
export const stroops = (xlm) => BigInt(Math.round(Number(xlm) * 1e7)); // 1 XLM = 10,000,000 stroops

// A throwaway test account, created once and remembered in keys/.
export async function account(name) {
  const file = join(root, "keys", `${name}.txt`);
  if (existsSync(file)) return Keypair.fromSecret(readFileSync(file, "utf8").trim());
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error("Friendbot failed, wait a minute and retry");
  writeFileSync(file, kp.secret());
  return kp;
}

export const build = async (payer, op) =>
  new TransactionBuilder(await server.getAccount(payer.publicKey()), {
    fee: BASE_FEE, networkPassphrase: Networks.TESTNET,
  }).addOperation(op).setTimeout(120).build();

// Sign with the fee account, send, and wait for the result.
export async function send(tx, payer) {
  tx.sign(payer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("Network refused the transaction");
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== "SUCCESS") throw new Error(`Transaction ${done.status}: ${sent.hash}`);
  console.log(`https://stellar.expert/explorer/testnet/tx/${sent.hash}`);
}

export async function simulate(tx) {
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error.split("\n")[0]);
  return sim;
}

export async function balance(of, payer) {
  const sim = await simulate(await build(payer, token.call("balance", address(of))));
  return Number(scValToNative(sim.result.retval)) / 1e7;
}

export const vaultId = (mode) => readFileSync(join(root, "keys", mode, "vault.txt"), "utf8").trim();

async function fund(mode, xlm) {
  const payer = await account("fee");
  const vault = vaultId(mode);
  const tx = await build(payer, token.call("transfer",
    address(payer.publicKey()), address(vault), nativeToScVal(stroops(xlm), { type: "i128" })));
  await send(rpc.assembleTransaction(tx, await simulate(tx)).build(), payer);
  console.log(`Vault now holds ${await balance(vault, payer)} XLM`);
}

async function pay(mode, members, xlm) {
  const payer = await account("fee"); // only pays the network fee, cannot touch the vault
  const friend = await account("friend"); // who receives the money
  const vault = vaultId(mode);

  // 1. Dry run: Stellar tells us what the vault has to approve.
  const draft = await build(payer, token.call("transfer",
    address(vault), address(friend.publicKey()), nativeToScVal(stroops(xlm), { type: "i128" })));
  const first = await simulate(draft);
  const validUntil = first.latestLedger + 100; // approval expires in about 8 minutes

  // 2. The group signs that exact payment.
  const auth = await Promise.all(first.result.auth.map((entry) =>
    authorizeEntry(entry, async (_preimage, payload) => {
      const hex = execFileSync(signerExe,
        ["sign", mode, Buffer.from(payload).toString("hex"), members], { encoding: "utf8" }).trim();
      return { signatureScVal: xdr.ScVal.scvBytes(Buffer.from(hex, "hex")), address: vault };
    }, validUntil, Networks.TESTNET)));

  // 3. Dry run again WITH the approval (the vault checks it), then send.
  const signed = await build(payer, Operation.invokeHostFunction({ func: draft.operations[0].func, auth }));
  const second = await simulate(signed);
  await send(rpc.assembleTransaction(signed, second).build(), payer);
  console.log(`Paid ${xlm} XLM. Vault now holds ${await balance(vault, payer)} XLM`);
}

// Run the commands only when this file is started directly, not when attack.mjs imports it.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, mode, a, b] = process.argv.slice(2);
  const run = command === "fund" ? () => fund(mode, a) : command === "pay" ? () => pay(mode, a, b) : null;
  if (!run) console.log("usage: fund <mode> <XLM> | pay <mode> <members> <XLM>");
  else run().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
}
