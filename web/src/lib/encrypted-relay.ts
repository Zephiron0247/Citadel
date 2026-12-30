export type RelaySeat = 0 | 1 | 2

export interface EncryptedRelayMessage<T = unknown> {
  id: string
  createdAt: number
  from: RelaySeat
  type: string
  body: T
}

interface RelayPage {
  messages: Array<{ id: string; createdAt: number; ciphertext: string }>
  nextAfter: string | null
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function encodeBase64Url(bytes: Uint8Array) {
  let encoded = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = bytes[i + 1]
    const c = bytes[i + 2]
    encoded += alphabet[a >> 2]
    encoded += alphabet[((a & 3) << 4) | ((b ?? 0) >> 4)]
    if (b !== undefined) encoded += alphabet[((b & 15) << 2) | ((c ?? 0) >> 6)]
    if (c !== undefined) encoded += alphabet[c & 63]
  }
  return encoded
}

function decodeBase64Url(value: string) {
  const output: number[] = []
  let bits = 0
  let buffer = 0
  for (const char of value) {
    const digit = alphabet.indexOf(char)
    if (digit < 0) throw new Error('The encrypted relay returned malformed base64url data.')
    buffer = (buffer << 6) | digit
    bits += 6
    if (bits >= 8) {
      bits -= 8
      output.push((buffer >> bits) & 255)
    }
  }
  if (bits >= 6 || (buffer & ((1 << bits) - 1)) !== 0) {
    throw new Error('The encrypted relay returned malformed base64url data.')
  }
  return Uint8Array.from(output)
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function hexToBytes(value: string) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) throw new Error('Invalid relay room identifier.')
  return Uint8Array.from(value.match(/.{2}/g)!, (byte) => Number.parseInt(byte, 16))
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export class EncryptedRelayRoom {
  readonly roomId: string
  readonly keyFragment: string
  private readonly key: CryptoKey
  private cursor: string | null = null
  private readonly seen = new Set<string>()
  private readonly inbox: EncryptedRelayMessage[] = []
  private pollInProgress: Promise<void> | null = null

  private constructor(roomId: string, keyFragment: string, key: CryptoKey) {
    this.roomId = roomId
    this.keyFragment = keyFragment
    this.key = key
  }

  static async create() {
    const roomBytes = crypto.getRandomValues(new Uint8Array(16))
    const keyBytes = crypto.getRandomValues(new Uint8Array(32))
    return new EncryptedRelayRoom(
      bytesToHex(roomBytes),
      encodeBase64Url(keyBytes),
      await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']),
    )
  }

  static async join(code: string) {
    if (typeof window === 'undefined') throw new Error('Pairing links can only be opened in a browser.')
    let url: URL
    try {
      url = new URL(code.trim() || window.location.href, window.location.origin)
    } catch {
      throw new Error('Enter the complete Citadel pairing link.')
    }
    const roomId = url.searchParams.get('room')
    const key = new URLSearchParams(url.hash.slice(1)).get('k')
    if (!roomId || !/^[a-f0-9]{32}$/.test(roomId) || !key || url.searchParams.has('k')) {
      throw new Error('The pairing link is missing its room id or URL-fragment encryption key.')
    }
    const keyBytes = decodeBase64Url(key)
    if (keyBytes.byteLength !== 32) throw new Error('The pairing link encryption key must be 256 bits.')
    return new EncryptedRelayRoom(
      roomId,
      key,
      await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']),
    )
  }

  get link() {
    if (typeof window === 'undefined') throw new Error('Pairing links can only be created in a browser.')
    return `${window.location.origin}/vault?room=${this.roomId}#k=${this.keyFragment}`
  }

  async publish<T>(from: RelaySeat, type: string, body: T) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const plaintext = encoder.encode(JSON.stringify({ v: 1, from, type, body }))
    const encrypted = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: encoder.encode(this.roomId) },
        this.key,
        plaintext,
      ),
    )
    const ciphertext = encodeBase64Url(new Uint8Array([...iv, ...encrypted]))
    const response = await fetch(this.endpoint(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ciphertext }),
      cache: 'no-store',
    })
    if (!response.ok) throw new Error(await this.responseError(response))
    const created = (await response.json()) as { id: string; createdAt: number }
    this.addMessage({ id: created.id, createdAt: created.createdAt, from, type, body })
  }

  async waitFor<T>(
    fromSeats: readonly RelaySeat[],
    type: string,
    matches: (body: T) => boolean,
    timeoutMs = 180_000,
  ): Promise<EncryptedRelayMessage<T>[]> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      await this.poll()
      const selected = this.inbox.filter(
        (message): message is EncryptedRelayMessage<T> =>
          message.type === type && fromSeats.includes(message.from) && matches(message.body as T),
      )
      const distinct = new Map(selected.map((message) => [message.from, message]))
      if (fromSeats.every((seat) => distinct.has(seat))) {
        return fromSeats.map((seat) => distinct.get(seat)!)
      }
      await delay(500)
    }
    throw new Error(`Timed out waiting for ${type} from seats ${fromSeats.join(', ')}.`)
  }

  async readMessages() {
    await this.poll()
    return [...this.inbox]
  }

  private async poll() {
    if (this.pollInProgress) return this.pollInProgress
    this.pollInProgress = this.readPages()
    try {
      await this.pollInProgress
    } finally {
      this.pollInProgress = null
    }
  }

  private async readPages() {
    let after = this.cursor
    do {
      const url = new URL(this.endpoint(), window.location.origin)
      if (after) url.searchParams.set('after', after)
      const response = await fetch(url, { cache: 'no-store' })
      if (!response.ok) throw new Error(await this.responseError(response))
      const page = (await response.json()) as RelayPage
      for (const message of page.messages) {
        if (this.seen.has(message.id)) continue
        this.seen.add(message.id)
        const packed = decodeBase64Url(message.ciphertext)
        if (packed.byteLength < 28) throw new Error('The relay returned an incomplete encrypted message.')
        const plaintext = await crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv: packed.slice(0, 12),
            additionalData: encoder.encode(this.roomId),
          },
          this.key,
          packed.slice(12),
        )
        const decoded = JSON.parse(decoder.decode(plaintext)) as {
          v?: unknown
          from?: unknown
          type?: unknown
          body?: unknown
        }
        if (
          decoded.v !== 1 ||
          ![0, 1, 2].includes(decoded.from as number) ||
          typeof decoded.type !== 'string'
        ) {
          throw new Error('The relay message did not match the encrypted room protocol.')
        }
        this.addMessage({
          id: message.id,
          createdAt: message.createdAt,
          from: decoded.from as RelaySeat,
          type: decoded.type,
          body: decoded.body,
        })
      }
      if (page.nextAfter) {
        after = page.nextAfter
        this.cursor = page.nextAfter
      } else {
        const latest = page.messages.at(-1)?.id
        if (latest) this.cursor = latest
        after = null
      }
    } while (after)
  }

  private addMessage(message: EncryptedRelayMessage) {
    if (!this.inbox.some((existing) => existing.id === message.id)) this.inbox.push(message)
  }

  private endpoint() {
    return `/api/relay/rooms/${this.roomId}/messages`
  }

  private async responseError(response: Response) {
    const body = (await response.json().catch(() => null)) as { error?: unknown } | null
    return typeof body?.error === 'string' ? body.error : `Relay request failed (${response.status}).`
  }
}

export async function deterministicRequestId(roomId: string, keysetName: string, keyName: string) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`${roomId}:${keysetName}:${keyName}`))
  return bytesToHex(new Uint8Array(digest))
}

export function relayRoomIdFromLocation() {
  if (typeof window === 'undefined') return null
  return new URL(window.location.href).searchParams.get('room')
}

export function relayRoomIdBytes(roomId: string) {
  return hexToBytes(roomId)
}
