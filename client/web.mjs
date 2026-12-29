import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const clientDir = dirname(fileURLToPath(import.meta.url));
const root = dirname(clientDir);
const dashboardPath = join(clientDir, "dashboard.html");
const signerExe = join(root, "signer", "target", "release",
  process.platform === "win32" ? "citadel-signer.exe" : "citadel-signer");
const PORT = 3000;
const MAX_BODY_BYTES = 16 * 1024;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
let commandRunning = false;

const sendJson = (response, status, value) => {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(value));
};

function readStatusFile(name) {
  const file = join(root, "keys", name);
  if (!existsSync(file)) return null;
  return readFileSync(file, "utf8").trim() || null;
}

async function readJsonBody(request) {
  if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
    throw Object.assign(new Error("Content-Type must be application/json"), { status: 415 });
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > MAX_BODY_BYTES) {
      throw Object.assign(new Error("Request body is too large"), { status: 413 });
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON"), { status: 400 });
  }
}

function requireExactKeys(value, expected, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw Object.assign(new Error(`${label} must be an object`), { status: 400 });
  }
  const actual = Object.keys(value).sort();
  const required = [...expected].sort();
  if (actual.length !== required.length || actual.some((key, index) => key !== required[index])) {
    throw Object.assign(new Error(`${label} must contain only: ${required.join(", ") || "(no fields)"}`), { status: 400 });
  }
}

function parseAmount(value) {
  if (typeof value !== "string" || !/^\d+(?:\.\d{1,7})?$/.test(value)) {
    throw Object.assign(new Error("Amounts must be positive XLM values with at most 7 decimal places"), { status: 400 });
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > 900_000_000) {
    throw Object.assign(new Error("Amount is outside the supported positive XLM range"), { status: 400 });
  }
  return value;
}

function buildCommand(body) {
  requireExactKeys(body, ["action", "args"], "Request");
  const { action } = body;
  const args = body.args ?? {};
  if (typeof action !== "string") {
    throw Object.assign(new Error("action must be a string"), { status: 400 });
  }

  const noArgs = () => {
    requireExactKeys(args, [], "args");
    return [process.execPath, [join(clientDir, "citadel.mjs"), action]];
  };
  const oneAmount = (command) => {
    requireExactKeys(args, ["amount"], "args");
    return [process.execPath, [join(clientDir, "citadel.mjs"), command, parseAmount(args.amount)]];
  };

  switch (action) {
    case "health":
    case "receipts":
    case "keepalive":
    case "escape":
      return noArgs();
    case "attack":
      requireExactKeys(args, [], "args");
      return [process.execPath, [join(clientDir, "attack.mjs")]];
    case "veto":
      requireExactKeys(args, [], "args");
      return [process.execPath, [join(clientDir, "citadel.mjs"), "veto", "2"]];
    case "rotate":
      requireExactKeys(args, [], "args");
      return [process.execPath, [join(clientDir, "citadel.mjs"), "rotate", "next"]];
    case "fund":
      return oneAmount("fund");
    case "big":
      return oneAmount("big");
    case "pay": {
      requireExactKeys(args, ["signers", "amounts"], "args");
      if (!["0,1", "0,2", "1,2"].includes(args.signers)) {
        throw Object.assign(new Error("signers must be 0,1; 0,2; or 1,2"), { status: 400 });
      }
      if (typeof args.amounts !== "string") {
        throw Object.assign(new Error("amounts must be a space-separated string"), { status: 400 });
      }
      const amounts = args.amounts.trim().split(/\s+/).filter(Boolean).map(parseAmount);
      if (amounts.length < 1 || amounts.length > 20) {
        throw Object.assign(new Error("Pay requires between 1 and 20 amounts"), { status: 400 });
      }
      return [process.execPath, [join(clientDir, "citadel.mjs"), "pay", args.signers, ...amounts]];
    }
    case "freeze":
      requireExactKeys(args, ["member"], "args");
      if (!["0", "1", "2"].includes(String(args.member))) {
        throw Object.assign(new Error("member must be 0, 1, or 2"), { status: 400 });
      }
      return [process.execPath, [join(clientDir, "citadel.mjs"), "freeze", String(args.member)]];
    case "keygen_next":
      requireExactKeys(args, [], "args");
      return [signerExe, ["keygen", "next"]];
    case "propose":
      requireExactKeys(args, [], "args");
      return [process.execPath, [join(clientDir, "citadel.mjs"), "propose", "next", "0,1"]];
    default:
      throw Object.assign(new Error("Action is not allowlisted"), { status: 400 });
  }
}

function appendOutput(current, chunk) {
  const remaining = MAX_OUTPUT_BYTES - Buffer.byteLength(current);
  if (remaining <= 0) return current;
  const part = chunk.subarray(0, remaining).toString("utf8");
  if (chunk.length > remaining) return `${current}${part}\n[output truncated]`;
  return current + part;
}

function runCommand(executable, args) {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let spawnError = null;
    const child = spawn(executable, args, {
      cwd: root,
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk) => { stdout = appendOutput(stdout, chunk); });
    child.stderr.on("data", (chunk) => { stderr = appendOutput(stderr, chunk); });
    child.on("error", (error) => { spawnError = error; });
    child.on("close", (code) => {
      if (spawnError) stderr = appendOutput(stderr, Buffer.from(`\n${spawnError.message}`));
      resolve({ stdout, stderr, exitCode: Number.isInteger(code) ? code : 1 });
    });
  });
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  try {
    if (request.method === "GET" && url.pathname === "/") {
      const html = readFileSync(dashboardPath);
      response.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      response.end(html);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/status") {
      sendJson(response, 200, {
        vaultId: readStatusFile("vault.txt"),
        activeKeyset: readStatusFile("current.txt"),
      });
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/run") {
      const body = await readJsonBody(request);
      const [executable, args] = buildCommand(body);
      if (commandRunning) {
        sendJson(response, 409, { error: "Another Citadel command is already running" });
        return;
      }
      commandRunning = true;
      try {
        sendJson(response, 200, await runCommand(executable, args));
      } finally {
        commandRunning = false;
      }
      return;
    }
    if (request.method !== "GET" && request.method !== "POST") {
      response.setHeader("Allow", "GET, POST");
      sendJson(response, 405, { error: "Method not allowed" });
      return;
    }
    sendJson(response, 404, { error: "Not found" });
  } catch (error) {
    const status = Number.isInteger(error.status) ? error.status : 500;
    sendJson(response, status, { error: error.message || "Request failed" });
  }
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Citadel local console: http://localhost:${PORT}`);
  });
}
