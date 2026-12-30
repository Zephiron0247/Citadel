export type WasmEngine = typeof import('../wasm/wasm_signer.js')

let wasmPromise: Promise<WasmEngine> | undefined

export function normalizeHex(value: string, label = 'Hex input', expectedBytes?: number) {
  if (typeof value !== 'string') {
    throw new TypeError(`${label} must be a hexadecimal string.`)
  }
  const unprefixed = value.trim().replace(/^0x/i, '')
  if (!unprefixed || unprefixed.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(unprefixed)) {
    throw new TypeError(`${label} must be non-empty, even-length ASCII hexadecimal.`)
  }
  if (expectedBytes !== undefined && unprefixed.length !== expectedBytes * 2) {
    throw new TypeError(`${label} must be exactly ${expectedBytes} bytes.`)
  }
  return unprefixed.toLowerCase()
}

export function decodeHex(value: string, label = 'Hex input', expectedBytes?: number) {
  const normalized = normalizeHex(value, label, expectedBytes)
  return Uint8Array.from(normalized.match(/.{2}/g)!, (byte) => Number.parseInt(byte, 16))
}

export function initializeWasmEngine(): Promise<WasmEngine> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('The Citadel WASM signer can only be initialized in a browser.'))
  }

  if (!wasmPromise) {
    wasmPromise = import('../wasm/wasm_signer.js')
      .then(async (engine) => {
        await engine.default()
        return engine
      })
      .catch((error: unknown) => {
        wasmPromise = undefined
        throw error
      })
  }

  return wasmPromise
}

export function sha256HexWithEngine(engine: WasmEngine, preimageHex: string, label = 'SHA-256 preimage') {
  const digest = engine.sha256_hex(normalizeHex(preimageHex, label))
  return normalizeHex(digest, `${label} digest`, 32)
}

export async function sha256Hex(preimageHex: string, label = 'SHA-256 preimage') {
  const normalized = normalizeHex(preimageHex, label)
  const engine = await initializeWasmEngine()
  return normalizeHex(engine.sha256_hex(normalized), `${label} digest`, 32)
}
