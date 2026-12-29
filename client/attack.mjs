// Citadel attack lab: sends real cheating transactions to the vault on testnet.
//   node client/attack.mjs
// An attack counts as BLOCKED only if it failed on chain AND for the expected reason.
import { Contract, Operation, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import {
  account, address, amount, balance, build, currentSet, send, server, signEntry, simulate, token, vaultId,
} from "./citadel.mjs";

const link = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
const copy = (entry) => xdr.SorobanAuthorizationEntry.fromXdr(entry.toXdr());
const credentials = (entry) => entry.credentials.address ?? entry.credentials.addressV2;
const testSignEntry = (entry, options) =>
  signEntry(entry, { ...options, receiptHash: "00".repeat(32) });
const results = [];

// A transaction carrying this call and approval, priced from an honest dry run.
async function prepare(payer, func, entry, priced) {
  const tx = await build(payer, Operation.invokeHostFunction({ func, auth: [entry] }));
  return rpc.assembleTransaction(tx, priced).build();
}

async function attack(name, expected, payer, func, entry, priced) {
  const tx = await prepare(payer, func, entry, priced);
  const check = await server.simulateTransaction(tx); // gives the reason in words
  const reason = rpc.Api.isSimulationError(check)
    ? (check.error.match(/Error\([^)]*\)/)?.[0] ?? check.error.split("\n")[0]) : "none";
  tx.sign(payer);
  const sent = await server.sendTransaction(tx);
  let status = sent.status;
  if (status !== "ERROR") status = (await server.pollTransaction(sent.hash, { attempts: 30 })).status;
  const blocked = status === "FAILED" && reason === expected;
  results.push(blocked);
  console.log(`${blocked ? "BLOCKED " : `NOT PROVEN (${status})`}  ${name}`);
  console.log(`          reason: ${reason}\n          ${link(sent.hash)}`);
}

// An honest call: dry run, group signature, priced dry run.
async function honest(payer, operation, tier, members) {
  const draft = await build(payer, operation);
  const first = await simulate(draft);
  const unsigned = first.result.auth[0];
  const validUntil = first.latestLedger + 200;
  const entry = await testSignEntry(unsigned, { set: currentSet(), tier, members, validUntil });
  const func = draft.operations[0].func;
  const priced = await simulate(await build(payer, Operation.invokeHostFunction({ func, auth: [entry] })));
  return { func, entry, priced, unsigned, validUntil, latest: first.latestLedger };
}

async function main() {
  const payer = await account("fee");
  const friend = await account("friend");
  const thief = await account("thief");
  const vault = new Contract(vaultId());
  const set = currentSet();
  const payCall = (to, xlm) => vault.call("pay", xdr.ScVal.scvVec(
    [xdr.ScVal.scvVec([address(to.publicKey()), amount(xlm)])]));
  const funcOf = async (operation) => (await build(payer, operation)).operations[0].func;
  const before = await balance(vaultId(), payer);
  console.log(`\nAttacking vault ${vaultId()} (holds ${before} XLM)\n`);

  // The honest 1 XLM payment, signed by members 0 and 2 but not sent yet.
  const good = await honest(payer, payCall(friend, 1), 2, "0,2");
  const AUTH = "Error(Auth, InvalidAction)";

  const forged = copy(good.entry);
  // The signature sits inside a map: {signature, tier}.
  const field = credentials(forged).signature.map
    .find(({ key }) => scValToNative(key) === "signature");
  if (!field) throw new Error("approval signature field is missing");
  const raw = Buffer.from(field.val.bytes.value ?? field.val.bytes);
  raw[100] ^= 1;
  field.val = xdr.ScVal.scvBytes(raw);
  await attack("Forged signature (1 bit changed)", AUTH, payer, good.func, forged, good.priced);

  for (const [name, to, xlm] of [["Amount changed after signing", friend, 9], ["Money redirected to a thief", thief, 1]]) {
    const func = await funcOf(payCall(to, xlm));
    const entry = copy(good.entry);
    entry.rootInvocation.function.contractFn.args = func.invokeContract.args;
    await attack(name, AUTH, payer, func, entry, good.priced);
  }

  const old = await testSignEntry(good.unsigned, { set, tier: 2, members: "0,2", validUntil: good.latest - 1 });
  await attack("Expired approval", "Error(Auth, InvalidInput)", payer, good.func, old, good.priced);

  // Two members sign properly, but ask for more than the daily limit (error 5).
  const big = await funcOf(payCall(friend, 50));
  const bigDraft = await build(payer, payCall(friend, 1));
  const bigFirst = await simulate(bigDraft);
  const bigEntry = copy(bigFirst.result.auth[0]);
  bigEntry.rootInvocation.function.contractFn.args = big.invokeContract.args;
  const bigSigned = await testSignEntry(bigEntry, { set, tier: 2, members: "0,2", validUntil: good.validUntil });
  await attack("2 members pay over the daily limit", "Error(Contract, #5)", payer, big, bigSigned, good.priced);

  // Two members try to skip pay() and move the token directly.
  const direct = token.call("transfer", address(vaultId()), address(thief.publicKey()), amount(1));
  const three = await honest(payer, direct, 3, "0,1,2"); // only used for its price
  const two = await testSignEntry(three.unsigned, { set, tier: 2, members: "0,2", validUntil: three.validUntil });
  await attack("2 members bypass the limit with a direct transfer", AUTH, payer, three.func, two, three.priced);

  const liar = await testSignEntry(three.unsigned, { set, tier: 2, members: "0,2", validUntil: three.validUntil, claim: 3 });
  await attack("2 members pretend to be 3", AUTH, payer, three.func, liar, three.priced);

  console.log("HONEST    the real 1 XLM payment");
  process.stdout.write("          ");
  await send(await prepare(payer, good.func, good.entry, good.priced), payer);
  await attack("Same approval used again (replay)", "Error(Auth, ExistingValue)", payer, good.func, good.entry, good.priced);

  const after = await balance(vaultId(), payer);
  const exact = Math.abs(before - 1 - after) < 1e-7;
  const blocked = results.filter(Boolean).length;
  console.log(`\n${blocked}/${results.length} attacks blocked. Vault: ${before} -> ${after} XLM (${exact ? "only the honest payment left" : "UNEXPECTED"}).`);
  if (blocked !== results.length || !exact) process.exit(1);
}

main().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
