interface RelayMessage {
  id: string
  ciphertext: string
  createdAt: number
}

interface RelayKv {
  get(key: string): Promise<string | null>
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>
  list(options: {
    prefix: string
    limit?: number
    startAfter?: string
  }): Promise<{ keys: Array<{ name: string }>; list_complete: boolean }>
}

interface RelayEnv {
  RELAY_ROOMS?: RelayKv
}

interface RelayContext {
  request: Request
  env: RelayEnv
  params: { roomId: string }
}

const ROOM_ID = /^[a-f0-9]{32}$/
const CIPHERTEXT = /^[A-Za-z0-9_-]+$/
const MAX_BODY_BYTES = 192 * 1024
const MAX_PAGE_SIZE = 100
const MESSAGE_TTL_SECONDS = 60 * 60

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export async function onRequest({ request, env, params }: RelayContext) {
  const { roomId } = params
  if (!ROOM_ID.test(roomId)) return json({ error: 'Invalid room id.' }, 400)
  if (!env.RELAY_ROOMS) return json({ error: 'The RELAY_ROOMS KV binding is not configured.' }, 503)

  const prefix = `${roomId}:`

  if (request.method === 'POST') {
    const body = await request.text()
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
      return json({ error: 'Relay message exceeds the size limit.' }, 413)
    }

    let payload: { ciphertext?: unknown }
    try {
      payload = JSON.parse(body) as { ciphertext?: unknown }
    } catch {
      return json({ error: 'Expected a JSON ciphertext envelope.' }, 400)
    }

    if (
      typeof payload.ciphertext !== 'string' ||
      payload.ciphertext.length < 38 ||
      payload.ciphertext.length > MAX_BODY_BYTES ||
      !CIPHERTEXT.test(payload.ciphertext)
    ) {
      return json({ error: 'Ciphertext must be base64url-encoded AES-GCM data.' }, 400)
    }

    const createdAt = Date.now()
    const id = `${createdAt.toString().padStart(13, '0')}-${crypto.randomUUID()}`
    const message: RelayMessage = { id, ciphertext: payload.ciphertext, createdAt }
    await env.RELAY_ROOMS.put(`${prefix}${id}`, JSON.stringify(message), {
      expirationTtl: MESSAGE_TTL_SECONDS,
    })
    return json({ id, createdAt }, 201)
  }

  if (request.method === 'GET') {
    const after = new URL(request.url).searchParams.get('after')
    if (after && !/^\d{13}-[0-9a-f-]{36}$/.test(after)) {
      return json({ error: 'Invalid relay cursor.' }, 400)
    }
    const listing = await env.RELAY_ROOMS.list({
      prefix,
      limit: MAX_PAGE_SIZE + 1,
      ...(after ? { startAfter: `${prefix}${after}` } : {}),
    })
    const page = listing.keys.slice(0, MAX_PAGE_SIZE)
    const messages = await Promise.all(
      page.map(async ({ name }) => {
        const value = await env.RELAY_ROOMS!.get(name)
        if (!value) return null
        try {
          return JSON.parse(value) as RelayMessage
        } catch {
          return null
        }
      }),
    )
    const validMessages = messages.filter((message): message is RelayMessage => message !== null)
    return json({
      messages: validMessages,
      nextAfter: listing.keys.length > MAX_PAGE_SIZE ? validMessages.at(-1)?.id ?? after : null,
    })
  }

  return new Response('Method not allowed.', {
    status: 405,
    headers: { allow: 'GET, POST' },
  })
}
