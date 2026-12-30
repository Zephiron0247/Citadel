import { deterministicRequestId, type EncryptedRelayRoom, type RelaySeat } from './encrypted-relay'
import type { WasmEngine } from './wasm-engine'

export interface DistributedKeyMaterial {
  name: string
  seatIndex: RelaySeat
  seatState: string
  publicSeats: Array<{ index: number; member_public_key: string; kem_public_key: string }>
  spendPublicKey: string
  fullPublicKey: string
  seats: Array<{ index: RelaySeat; deviceId: string; deviceName: string; publicSeat: DistributedKeyMaterial['publicSeats'][number] }>
}

export interface DistributedSignature {
  signature: string
  receipts: Record<string, unknown>[]
  receiptHash: string
  updatedSeatState: string
}

export async function runDistributedKeygen(
  engine: WasmEngine,
  room: EncryptedRelayRoom,
  seatIndex: RelaySeat,
  seatState: string,
  publicSeat: DistributedKeyMaterial['publicSeats'][number],
  device: { deviceId: string; deviceName: string },
  keysetName = 'keyset-1',
) {
  await room.publish(seatIndex, 'seat-announcement', {
    keysetName,
    seat: publicSeat,
    device,
  })

  const announcements = await room.waitFor<{
    keysetName: string
    seat: DistributedKeyMaterial['publicSeats'][number]
    device: { deviceId: string; deviceName: string }
  }>(
    [0, 1, 2],
    'seat-announcement',
    (body) => body.keysetName === keysetName && [0, 1, 2].includes(body.seat?.index),
  )
  if (
    announcements.some(
      (announcement) =>
        announcement.body.seat.index !== announcement.from ||
        typeof announcement.body.device?.deviceId !== 'string' ||
        typeof announcement.body.device?.deviceName !== 'string',
    )
  ) {
    throw new Error('A signer announcement does not match its encrypted sender seat.')
  }
  const publicSeats = announcements
    .map((announcement) => announcement.body.seat)
    .sort((a, b) => a.index - b.index)
  if (publicSeats.some((seat, index) => seat.index !== index)) {
    throw new Error('The room must contain exactly one public signer announcement for each seat.')
  }

  let currentSeatState = seatState
  let spendPublicKey = ''
  let fullPublicKey = ''

  for (const [keyName, threshold] of [
    ['spend', 2],
    ['full', 3],
  ] as const) {
    const requestId = await deterministicRequestId(room.roomId, keysetName, keyName)
    const session = engine.start_dkg(
      currentSeatState,
      JSON.stringify(publicSeats),
      requestId,
      keyName,
      threshold,
    )
    try {
      const round0 = session.round0()
      await room.publish(seatIndex, 'dkg-round', { keysetName, keyName, requestId, round: 0, payload: round0 })
      for (let round = 1; round <= 4; round += 1) {
        const previous = await room.waitFor<{ keysetName: string; keyName: string; requestId: string; round: number; payload: string }>(
          [0, 1, 2],
          'dkg-round',
          (body) =>
            body.keysetName === keysetName &&
            body.keyName === keyName &&
            body.requestId === requestId &&
            body.round === round - 1,
        )
        const roundMessages = previous.map((message) => message.body.payload)
        const payload = session[`round${round}` as 'round1' | 'round2' | 'round3' | 'round4'](
          JSON.stringify(roundMessages),
        )
        await room.publish(seatIndex, 'dkg-round', { keysetName, keyName, requestId, round, payload })
      }
      const lastRound = await room.waitFor<{
        keysetName: string
        keyName: string
        requestId: string
        round: number
        payload: string
      }>(
        [0, 1, 2],
        'dkg-round',
        (body) =>
          body.keysetName === keysetName &&
          body.keyName === keyName &&
          body.requestId === requestId &&
          body.round === 4,
      )
      const generated = JSON.parse(session.finalize(JSON.stringify(lastRound.map((message) => message.body.payload)))) as {
        seat: number
        key: string
        public_key: string
        seat_state: string
      }
      if (generated.seat !== seatIndex || generated.key !== keyName) {
        throw new Error(`WASM returned an unexpected ${keyName} key for seat ${seatIndex}.`)
      }
      currentSeatState = generated.seat_state
      if (keyName === 'spend') spendPublicKey = generated.public_key
      else fullPublicKey = generated.public_key
    } finally {
      session.free()
    }
  }

  return {
    name: keysetName,
    seatIndex,
    seatState: currentSeatState,
    publicSeats,
    spendPublicKey,
    fullPublicKey,
    seats: announcements.map((announcement) => ({
      index: announcement.from,
      deviceId: announcement.body.device.deviceId,
      deviceName: announcement.body.device.deviceName,
      publicSeat: announcement.body.seat,
    })).sort((a, b) => a.index - b.index),
  } satisfies DistributedKeyMaterial
}

export async function runDistributedThresholdSign(
  engine: WasmEngine,
  room: EncryptedRelayRoom,
  keys: DistributedKeyMaterial,
  payloadHash: string,
  members: RelaySeat[],
  sessionId: string,
  attempt = 0,
) {
  if (!members.includes(keys.seatIndex) || new Set(members).size !== members.length || ![2, 3].includes(members.length)) {
    throw new Error('The local device must be a distinct member of a 2-of-3 or 3-of-3 signing quorum.')
  }
  const sortedMembers = [...members].sort((a, b) => a - b)
  const membersJson = JSON.stringify(sortedMembers)
  const tier = sortedMembers.length as 2 | 3
  const requestId = await deterministicRequestId(room.roomId, sessionId, `sign-${payloadHash}`)
  let lastInsufficientResponse = 'InsufficientResponses'
  for (let currentAttempt = attempt; currentAttempt < attempt + 100; currentAttempt += 1) {
    const session = engine.start_sign(
      keys.seatState,
      JSON.stringify(keys.publicSeats),
      requestId,
      tier,
      payloadHash,
      membersJson,
      sessionId,
      currentAttempt,
    )
    try {
      const phase = async (round: 1 | 2 | 3, payload: string) => {
        await room.publish(keys.seatIndex, 'sign-round', {
          requestId,
          sessionId,
          attempt: currentAttempt,
          round,
          payload,
        })
        return room.waitFor<{
          requestId: string
          sessionId: string
          attempt: number
          round: number
          payload: string
        }>(
          sortedMembers,
          'sign-round',
          (body) =>
            body.requestId === requestId &&
            body.sessionId === sessionId &&
            body.attempt === currentAttempt &&
            body.round === round,
        )
      }

      const round1 = await phase(1, session.round1())
      const round1Json = JSON.stringify(round1.map((message) => message.body.payload))
      const round2 = await phase(2, session.round2(round1Json))
      const round2Json = JSON.stringify(round2.map((message) => message.body.payload))
      const round3 = await phase(3, session.round3(round2Json))
      const round3Json = JSON.stringify(round3.map((message) => message.body.payload))
      const publicKey = tier === 2 ? keys.spendPublicKey : keys.fullPublicKey
      const signature = engine.combine_signature(
        publicKey,
        payloadHash,
        membersJson,
        JSON.stringify(keys.publicSeats),
        requestId,
        sessionId,
        currentAttempt,
        round1Json,
        round2Json,
        round3Json,
      )

      const updatedSeatState = session.seatState()
      const receipt = JSON.parse(
        engine.sign_receipt(updatedSeatState, keys.name, payloadHash, tier, membersJson),
      ) as Record<string, unknown>
      await room.publish(keys.seatIndex, 'sign-receipt', { requestId, sessionId, attempt: currentAttempt, receipt })
      const receipts = (
        await room.waitFor<{
          requestId: string
          sessionId: string
          attempt: number
          receipt: Record<string, unknown>
        }>(
          sortedMembers,
          'sign-receipt',
          (body) =>
            body.requestId === requestId &&
            body.sessionId === sessionId &&
            body.attempt === currentAttempt,
        )
      ).map((message) => message.body.receipt)

      return {
        signature,
        receipts,
        receiptHash: engine.receipt_hash(JSON.stringify(receipts)),
        updatedSeatState,
      } satisfies DistributedSignature
    } catch (error) {
      lastInsufficientResponse = error instanceof Error ? error.message : String(error)
      if (!lastInsufficientResponse.includes('InsufficientResponses')) throw error
    } finally {
      session.free()
    }
  }
  throw new Error(`Threshold signing exhausted its retry limit: ${lastInsufficientResponse}`)
}
