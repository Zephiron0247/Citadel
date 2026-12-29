// Citadel client. Run "node client/citadel.mjs" to see every command.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Address, Asset, BASE_FEE, Contract, Keypair, Networks, Operation, TransactionBuilder,
  authorizeEntry, nativeToScVal, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const server = new rpc.Server("https://soroban-testnet.stellar.org");
export const tokenId = Asset.native().contractId(Networks.TESTNET); // test XLM as a contract
export const token = new Contract(tokenId);
const signerExe = join(root, "signer", "target", "release",
  process.platform === "win32" ? "citadel-signer.exe" : "citadel-signer");

const DAILY_LIMIT = 20; // XLM per day for 2 of 3

// ---- small helpers to build contract values ----
export const address = (a) => nativeToScVal(a, { type: "address" });
export const stroops = (xlm) => BigInt(Math.round(Number(xlm) * 1e7)); // 1 XLM = 10,000,000 stroops
export const amount = (xlm) => nativeToScVal(stroops(xlm), { type: "i128" });
const u32 = (n) => nativeToScVal(Number(n), { type: "u32" });
const symbol = (s) => xdr.ScVal.scvSymbol(s);
const bytes = (hex) => xdr.ScVal.scvBytes(Buffer.from(hex.trim(), "hex"));
const list = (items) => xdr.ScVal.scvVec(items);
// A contract struct is a map whose names must be in alphabetical order.
const struct = (fields) => xdr.ScVal.scvMap(Object.keys(fields).sort()
  .map((name) => new xdr.ScMapEntry({ key: symbol(name), val: fields[name] })));

const read = (...path) => readFileSync(join(root, "keys", ...path), "utf8").trim();
const write = (name, text) => writeFileSync(join(root, "keys", name), text);
const signer = (...args) => execFileSync(signerExe, args.map(String), { encoding: "utf8" }).trim();
export const vaultId = () => read("vault.txt");
export const currentSet = () => read("current.txt"); // which key set the vault uses now

// The public keys of one key set, in the shape the vault expects.
export const keysValue = (set) => struct({
  full: bytes(read(set, "full", "public_key.hex")),
  members: list([0, 1, 2].map((i) => bytes(read(set, `member-${i}.hex`)))),
  spend: bytes(read(set, "spend", "public_key.hex")),
});

export const rulesValue = (safe, secretHex) => struct({
  daily_limit: amount(DAILY_LIMIT),
  escape_hash: bytes(createHash("sha256").update(Buffer.from(secretHex, "hex")).digest("hex")),
  safe: address(safe),
  token: address(tokenId),
});

// A throwaway test account, created once and remembered in keys/.
export async function account(name) {
  const file = join(root, "keys", `${name}.txt`);
  if (existsSync(file)) return Keypair.fromSecret(readFileSync(file, "utf8").trim());
  mkdirSync(join(root, "keys"), { recursive: true });
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error("Friendbot failed, wait a minute and retry");
  writeFileSync(file, kp.secret());
  return kp;
}

// ---- transactions ----
export const build = async (payer, op) =>
  new TransactionBuilder(await server.getAccount(payer.publicKey()), {
    fee: BASE_FEE, networkPassphrase: Networks.TESTNET,
  }).addOperation(op).setTimeout(120).build();

export async function simulate(tx) {
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error.split("\n")[0]);
  return sim;
}

// Sign with the fee account, send, and wait for the result.
export async function send(tx, payer) {
  tx.sign(payer);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("Network refused the transaction");
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== "SUCCESS") throw new Error(`Transaction ${done.status}: ${sent.hash}`);
  console.log(`https://stellar.expert/explorer/testnet/tx/${sent.hash}`);
  return done;
}

// Simulate, attach the fees and resources, send.
const run = async (payer, op) => {
  const tx = await build(payer, op);
  return send(rpc.assembleTransaction(tx, await simulate(tx)).build(), payer);
};

// Reads a value from a contract without sending anything.
const view = async (payer, contract, method, ...args) =>
  scValToNative((await simulate(await build(payer, new Contract(contract).call(method, ...args)))).result.retval);

export const balance = async (of, payer) => Number(await view(payer, tokenId, "balance", address(of))) / 1e7;

const canonicalReceipt = (receipt) => ({
  set: receipt.set,
  member: Number(receipt.member),
  tier: Number(receipt.tier),
  members: receipt.members.map(Number).sort((a, b) => a - b),
  payload: receipt.payload.toLowerCase(),
  signature: receipt.signature.toLowerCase(),
});

const receiptGroups = (set) => {
  const folder = join(root, "receipts");
  if (!existsSync(folder)) return [];
  const groups = new Map();
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".json")).sort()) {
    const receipt = canonicalReceipt(JSON.parse(readFileSync(join(folder, name), "utf8")));
    if (receipt.set !== set) continue;
    const key = JSON.stringify([receipt.set, receipt.payload, receipt.tier, receipt.members]);
    if (!groups.has(key)) {
      groups.set(key, { set: receipt.set, payload: receipt.payload, tier: receipt.tier, members: receipt.members, receipts: [] });
    }
    groups.get(key).receipts.push(receipt);
  }
  return [...groups.values()].map((group) => ({
    ...group,
    receipts: group.receipts.sort((a, b) => a.member - b.member),
  }));
};

const hashReceipts = (receipts) =>
  createHash("sha256").update(JSON.stringify(receipts.map(canonicalReceipt)
    .sort((a, b) => a.member - b.member))).digest("hex");

async function waitForReceiptHash(set, payload, tier, members) {
  const expected = (typeof members === "string" ? members.split(",").map(Number) : members)
    .sort((a, b) => a - b);
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const group = receiptGroups(set).find((candidate) =>
      candidate.payload === payload && candidate.tier === tier &&
      JSON.stringify(candidate.members) === JSON.stringify(expected) &&
      candidate.receipts.length === expected.length &&
      candidate.receipts.every((receipt, index) => receipt.member === expected[index]));
    if (group) return hashReceipts(group.receipts);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for all ${tier} member receipts for ${payload.slice(0, 16)}`);
}

// The group signs one approval. tier = which group key; claim = what we tell the vault.
export const signEntry = (entry, { set, tier, members, validUntil, claim = tier, receiptHash }) =>
  authorizeEntry(entry, async (preimage) => {
    // Members get the full request, not just a fingerprint, so they can read what they sign.
    const hex = signer("sign", set, tier, Buffer.from(preimage.toXdr()).toString("hex"), members);
    const payload = createHash("sha256").update(preimage.toXdr()).digest("hex");
    const receipt = receiptHash ?? await waitForReceiptHash(set, payload, tier, members);
    return {
      signatureScVal: struct({ receipt_hash: bytes(receipt), signature: bytes(hex), tier: u32(claim) }),
      address: vaultId(),
    };
  }, validUntil, Networks.TESTNET);

// A call that needs the group: dry run, sign, dry run with the signature, send.
async function approved(payer, operation, tier, members) {
  const draft = await build(payer, operation);
  const first = await simulate(draft); // tells us what must be approved
  const auth = await Promise.all(first.result.auth.map((entry) =>
    signEntry(entry, { set: currentSet(), tier, members, validUntil: first.latestLedger + 100 })));
  const signed = await build(payer, Operation.invokeHostFunction({ func: draft.operations[0].func, auth }));
  return send(rpc.assembleTransaction(signed, await simulate(signed)).build(), payer);
}

// A member signs a freeze or veto with their own key.
async function memberCall(payer, action, member) {
  const vault = new Contract(vaultId());
  const nonce = await view(payer, vaultId(), "nonce"); // counter that stops reuse
  const signature = signer("member", currentSet(), member, action, vaultId(), nonce);
  await run(payer, vault.call(action, u32(member), bytes(signature)));
}

// ---- commands ----
const commands = {
  async deploy() {
    const payer = await account("fee");
    const safe = await account("safe"); // the escape hatch sends money here
    const wasm = readFileSync(join(root, "vault/target/wasm32v1-none/release/citadel_vault.wasm"));
    await run(payer, Operation.uploadContractWasm({ wasm }));
    const done = await run(payer, Operation.createCustomContract({
      address: new Address(payer.publicKey()),
      wasmHash: createHash("sha256").update(wasm).digest(),
      salt: randomBytes(32),
      constructorArgs: [keysValue("main"), rulesValue(safe.publicKey(), read("main", "escape.txt"))],
    }));
    const id = scValToNative(done.returnValue);
    write("vault.txt", id);
    write("current.txt", "main");
    console.log(`Vault: ${id}`);
  },
  async fund(xlm) {
    const payer = await account("fee");
    await run(payer, token.call("transfer", address(payer.publicKey()), address(vaultId()), amount(xlm)));
    console.log(`Vault now holds ${await balance(vaultId(), payer)} XLM`);
  },
  // pay <members> <XLM> [XLM ...]   several amounts = one payroll approval
  async pay(members, ...amounts) {
    const payer = await account("fee");
    const payments = [];
    for (const [i, xlm] of amounts.entries()) {
      const to = await account(i === 0 ? "friend" : `friend${i + 1}`);
      payments.push(list([address(to.publicKey()), amount(xlm)]));
    }
    await approved(payer, new Contract(vaultId()).call("pay", list(payments)), 2, members);
    console.log(`Paid ${amounts.join(" + ")} XLM. Vault now holds ${await balance(vaultId(), payer)} XLM`);
  },
  // All three members pay any amount.
  async big(xlm) {
    const payer = await account("fee");
    const friend = await account("friend");
    await approved(payer, token.call("transfer", address(vaultId()), address(friend.publicKey()), amount(xlm)), 3, "0,1,2");
    console.log(`Paid ${xlm} XLM. Vault now holds ${await balance(vaultId(), payer)} XLM`);
  },
  async freeze(member) {
    await memberCall(await account("fee"), "freeze", member);
    console.log(`Member ${member} froze 2-of-3 payments for 24 hours`);
  },
  // Lost device: 2 of 3 ask for new keys; they can be applied after 48 hours.
  async propose(set, members) {
    await approved(await account("fee"), new Contract(vaultId()).call("propose", keysValue(set)), 2, members);
    write("proposed.txt", set);
    console.log(`Key change to '${set}' is waiting 48 hours. Any member can veto.`);
  },
  async veto(member) {
    await memberCall(await account("fee"), "veto", member);
    console.log(`Member ${member} cancelled the key change`);
  },
  async apply() {
    await run(await account("fee"), new Contract(vaultId()).call("apply"));
    write("current.txt", read("proposed.txt"));
    console.log("New keys are active");
  },
  // All three change the keys at once.
  async rotate(set) {
    await approved(await account("fee"), new Contract(vaultId()).call("rotate_now", keysValue(set)), 3, "0,1,2");
    write("current.txt", set);
    console.log(`The vault now uses key set '${set}'`);
  },
  // Emergency: reveal the secret, send everything to the safe address.
  async escape() {
    const payer = await account("fee");
    const safe = await account("safe");
    await run(payer, new Contract(vaultId()).call("escape", bytes(read("main", "escape.txt")), list([address(tokenId)])));
    console.log(`Vault: ${await balance(vaultId(), payer)} XLM. Safe address: ${await balance(safe.publicKey(), payer)} XLM`);
  },
  // Extend the vault's life on Stellar. Anyone can do this; it cannot touch money.
  async keepalive() {
    await run(await account("fee"), new Contract(vaultId()).call("keep_alive"));
    console.log("Vault life extended");
  },
  async health() {
    console.log(signer("ping", currentSet()));
  },
  async receipts() {
    const set = currentSet();
    const local = signer("receipts", set);
    if (local) console.log(local);
    const groups = receiptGroups(set);
    if (!groups.length) return;
    const payer = await account("fee");
    for (const group of groups) {
      const hash = hashReceipts(group.receipts);
      const found = await view(payer, vaultId(), "has_receipt", bytes(hash));
      console.log(`${found ? "VERIFIED ON-CHAIN" : "NOT ON-CHAIN"} ${hash} (${group.payload.slice(0, 16)}...)`);
    }
  },
  async status() {
    const payer = await account("fee");
    console.log(`Vault ${vaultId()}\nHolds ${await balance(vaultId(), payer)} XLM, key set '${currentSet()}'`);
  },
};

// Run a command only when this file is started directly, not when attack.mjs imports it.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, ...args] = process.argv.slice(2);
  if (!Object.hasOwn(commands, name ?? "")) {
    console.log("deploy | fund <XLM> | pay <members> <XLM...> | big <XLM> | freeze <member> |\n" +
      "propose <set> <members> | veto <member> | apply | rotate <set> | escape | status |\n" +
      "health | receipts | keepalive");
  } else commands[name](...args).catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
}
