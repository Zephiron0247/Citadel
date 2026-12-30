import { createServer } from 'node:http'

const roomIdPattern = /^[a-f0-9]{32}$/
const ciphertextPattern = /^[A-Za-z0-9_-]+$/
const maxBodyBytes = 192 * 1024
const maxPageSize = 100
const ttlMs = 60 * 60 * 1000
const rooms = new Map()

function json(response, status, value) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  response.end(JSON.stringify(value))
}

export function startLocalRelay(port = 8788) {
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - ttlMs
    for (const [roomId, messages] of rooms) {
      const activeMessages = messages.filter((message) => message.createdAt >= cutoff)
      if (activeMessages.length) rooms.set(roomId, activeMessages)
      else rooms.delete(roomId)
    }
  }, 60_000)
  cleanup.unref()
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const match = url.pathname.match(/^\/api\/relay\/rooms\/([a-f0-9]{32})\/messages$/)
    if (!match || !roomIdPattern.test(match[1])) return json(response, 404, { error: 'Relay room not found.' })

    const roomId = match[1]
    let messages = rooms.get(roomId)
    if (!messages) {
      messages = []
      rooms.set(roomId, messages)
    }
    const cutoff = Date.now() - ttlMs
    messages = messages.filter((message) => message.createdAt >= cutoff)
    rooms.set(roomId, messages)

    if (request.method === 'POST') {
      const chunks = []
      let size = 0
      for await (const chunk of request) {
        size += chunk.length
        if (size > maxBodyBytes) return json(response, 413, { error: 'Relay message exceeds the size limit.' })
        chunks.push(chunk)
      }

      let payload
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        return json(response, 400, { error: 'Expected a JSON ciphertext envelope.' })
      }
      if (
        typeof payload.ciphertext !== 'string' ||
        payload.ciphertext.length < 38 ||
        payload.ciphertext.length > maxBodyBytes ||
        !ciphertextPattern.test(payload.ciphertext)
      ) {
        return json(response, 400, { error: 'Ciphertext must be base64url-encoded AES-GCM data.' })
      }

      const createdAt = Date.now()
      const id = `${createdAt.toString().padStart(13, '0')}-${crypto.randomUUID()}`
      messages.push({ id, ciphertext: payload.ciphertext, createdAt })
      if (messages.length > 2000) messages.splice(0, messages.length - 2000)
      return json(response, 201, { id, createdAt })
    }

    if (request.method === 'GET') {
      const after = url.searchParams.get('after')
      if (after && !/^\d{13}-[0-9a-f-]{36}$/.test(after)) {
        return json(response, 400, { error: 'Invalid relay cursor.' })
      }
      const remaining = messages.filter((message) => !after || message.id > after)
      const page = remaining.slice(0, maxPageSize)
      return json(response, 200, {
        messages: page,
        nextAfter: remaining.length > maxPageSize ? page.at(-1)?.id ?? after : null,
      })
    }

    response.writeHead(405, { allow: 'GET, POST' })
    response.end('Method not allowed.')
  })

  server.on('close', () => clearInterval(cleanup))
  server.listen(port, '127.0.0.1')
  return server
}
