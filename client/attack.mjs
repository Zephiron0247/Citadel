// Citadel attack lab: sends real cheating transactions to the vault on testnet.
//   node attack.mjs standard      or      node attack.mjs advanced
// Every attack is submitted to Stellar, so each refusal has a public link.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Networks, Operation, authorizeEntry, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk";
import { account, address, balance, build, root, send, server, signerExe, simulate, stroops, token, vaultId } from "./pay.mjs";

const mode = process.argv[2] ?? "standard";
const other = mode === "standard" ? "advanced" : "standard";
const members = { standard: "0,2", advanced: "0,1,2" };
const link = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const amount = (xlm) => nativeToScVal(stroops(xlm), { type: "i128" });
const copy = (entry) => xdr.SorobanAuthorizationEntry.fromXdr(entry.toXdr());
const results = [];

// Signs a vault approval with the group keys of the given mode.
const signAs = (keys, entry, vault, validUntil) =>
  authorizeEntry(entry, async (_preimage, payload) => {
    const hex = execFileSync(signerExe,
      ["sign", keys, Buffer.from(payload).toString("hex"), members[keys]], { encoding: "utf8" }).trim();
    return { signatureScVal: xdr.ScVal.scvBytes(Buffer.from(hex, "hex")), address: vault };
  }, validUntil, Networks.TESTNET);

// A transaction carrying this call and approval, priced using the honest dry run.
async function prepare(payer, func, entry, good) {
  const tx = await build(payer, Operation.invokeHostFunction({ func, auth: [entry] }));
  return rpc.assembleTransaction(tx, good).build();
}

// Sends a cheating transaction. It counts as blocked only if Stellar refuses it.
async function attack(name, payer, func, entry, good) {
  const tx = await prepare(payer, func, entry, good);
  const check = await server.simulateTransaction(tx); // gives the reason in words
  const reason = rpc.Api.isSimulationError(check)
    ? (check.error.match(/Error\([^)]*\)/)?.[0] ?? check.error.split("\n")[0]) : "none";
  tx.sign(payer);
  const sent = await server.sendTransaction(tx);
  let status = sent.status;
  if (status !== "ERROR") status = (await server.pollTransaction(sent.hash, { attempts: 30 })).status;
  // Blocked only if Stellar actually ran it and it failed.
  const blocked = status === "FAILED";
  results.push(blocked);
  console.log(`${blocked ? "BLOCKED " : `NOT PROVEN (${status})`}  ${name}`);
  console.log(`          reason: ${reason}\n          ${link(sent.hash)}`);
}

async function main() {
  const payer = await account("fee");
  const friend = await account("friend");
  const thief = await account("thief");
  const vault = vaultId(mode);
  const transfer = (to, xlm) => token.call("transfer", address(vault), address(to.publicKey()), amount(xlm));
  const before = await balance(vault, payer);

  // One honest 1 XLM payment, approved by the group but not sent yet.
  const draft = await build(payer, transfer(friend, 1));
  const first = await simulate(draft);
  const unsigned = first.result.auth[0];
  const approval = await signAs(mode, unsigned, vault, first.latestLedger + 200);
  const func = draft.operations[0].func;
  const good = await simulate(await build(payer, Operation.invokeHostFunction({ func, auth: [approval] })));

  console.log(`\nAttacking the ${mode} vault ${vault} (holds ${before} XLM)\n`);

  // 1. Forged approval: one bit of the signature changed.
  const forged = copy(approval);
  const signature = credentials(forged).signature;
  const bytes = Buffer.from(signature.bytes.value ?? signature.bytes);
  bytes[100] ^= 1;
  credentials(forged).signature = xdr.ScVal.scvBytes(bytes);
  await attack("Forged signature (1 bit changed)", payer, func, forged, good);

  // 2 and 3. Keep the real signature but change what is being paid.
  for (const [name, to, xlm] of [["Amount changed from 1 to 90", friend, 90], ["Money redirected to a thief", thief, 1]]) {
    const changed = transfer(to, xlm);
    const call = (await build(payer, changed)).operations[0].func;
    const entry = copy(approval);
    entry.rootInvocation.function.contractFn.args = call.invokeContract.args;
    await attack(name, payer, call, entry, good);
  }

  // 4. A valid signature from a different group's keys.
  if (existsSync(join(root, "keys", other, "public_key.hex"))) {
    const outsider = await signAs(other, unsigned, vault, first.latestLedger + 200);
    await attack("Signed by a different group", payer, func, outsider, good);
  }

  // 5. A real approval that has already expired.
  const old = await signAs(mode, unsigned, vault, first.latestLedger - 1);
  await attack("Expired approval", payer, func, old, good);

  // The honest payment still works...
  console.log("HONEST    the real 1 XLM payment");
  process.stdout.write("          ");
  await send(await prepare(payer, func, approval, good), payer);

  // 6. ...but the same approval cannot be used twice.
  await attack("Same approval used again (replay)", payer, func, approval, good);

  const after = await balance(vault, payer);
  const exact = Math.abs(before - 1 - after) < 1e-7;
  const blocked = results.filter(Boolean).length;
  console.log(`\n${blocked}/${results.length} attacks blocked. Vault: ${before} -> ${after} XLM (${exact ? "only the honest payment left" : "UNEXPECTED"}).`);
  if (blocked !== results.length || !exact) process.exit(1);
}

// The part of an approval that holds the signature.
function credentials(entry) {
  return entry.credentials.address ?? entry.credentials.addressV2;
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
