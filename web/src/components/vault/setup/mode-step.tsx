'use client'

import { useEffect, useState } from 'react'
import { Laptop, LoaderCircle, MonitorSmartphone, RadioTower, Users } from 'lucide-react'
import { SeatChip } from '@/components/vault/primitives'
import { OptionTile } from '@/components/vault/setup/option-tile'
import type { PairingRoom, Seat, SeatIndex, SignerMode } from '@/lib/citadel-client'

export function ModeStep({
  mode,
  onModeChange,
  seats,
  pairingRoom,
  pairingBusy,
  pairingReady,
  pairingError,
  onCreateRoom,
  onJoinRoom,
  onGenerateKeys,
}: {
  mode: SignerMode
  onModeChange: (m: SignerMode) => void
  seats: [Seat, Seat, Seat] | null
  pairingRoom: PairingRoom | null
  pairingBusy: boolean
  pairingReady: boolean
  pairingError: string | null
  onCreateRoom: () => void
  onJoinRoom: (code: string, seat: SeatIndex) => void
  onGenerateKeys: () => void
}) {
  const [joinCode, setJoinCode] = useState('')
  const [joinSeat, setJoinSeat] = useState<SeatIndex>(1)

  useEffect(() => {
    if (new URL(window.location.href).searchParams.has('room')) setJoinCode(window.location.href)
  }, [])

  return (
    <div className="setup-step-content flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-serif text-xl font-semibold">Who holds the keys?</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Your post-quantum key is split into three shares. Choose where those shares live.
        </p>
      </div>

      <div role="radiogroup" aria-label="Signer mode" className="setup-option-grid grid gap-3 sm:grid-cols-2">
        <OptionTile
          selected={mode === 'solo'}
          onSelect={() => onModeChange('solo')}
          icon={Laptop}
          title="Solo Mode"
          badge="Fastest"
          description="One device runs three isolated virtual signers. Perfect for exploring every feature."
        />
        <OptionTile
          selected={mode === 'multi-device'}
          onSelect={() => onModeChange('multi-device')}
          icon={MonitorSmartphone}
          title="3-Device Vault"
          badge="Encrypted relay"
          description="Generate separate signer shares on three devices and coordinate keygen over an encrypted room."
        />
      </div>

      {mode === 'solo' && seats && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">Three isolated signers on this device</p>
          <div className="setup-seats-row flex flex-col gap-2 sm:flex-row">
            {seats.map((s) => (
              <SeatChip key={s.index} index={s.index} seat={s} selected sublabel="Virtual signer · isolated" />
            ))}
          </div>
        </div>
      )}

      {mode === 'multi-device' && pairingReady && seats && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">Three signer shares generated independently</p>
          <div className="setup-seats-row flex flex-col gap-2 sm:flex-row">
            {seats.map((seat) => (
              <SeatChip key={seat.index} index={seat.index} seat={seat} selected sublabel="Encrypted relay · separate device" />
            ))}
          </div>
        </div>
      )}

      {mode === 'multi-device' && (
        <div className="flex flex-col gap-4 rounded-2xl border border-border/70 p-4">
          {!pairingRoom ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={pairingBusy}
                onClick={onCreateRoom}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-glow px-4 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                {pairingBusy ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : <RadioTower aria-hidden className="size-4" />}
                Create Seat 0 room
              </button>
              <div className="flex flex-col gap-2">
                <input
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value)}
                  placeholder="Paste the pairing link"
                  aria-label="Pairing link"
                  className="min-h-11 rounded-xl border border-border bg-background px-3 font-mono text-xs"
                />
                <div className="flex gap-2">
                  <select
                    value={joinSeat}
                    onChange={(event) => setJoinSeat(Number(event.target.value) as SeatIndex)}
                    aria-label="Signer seat"
                    className="min-h-10 rounded-xl border border-border bg-background px-3 text-xs"
                  >
                    <option value={1}>Join as Seat 1</option>
                    <option value={2}>Join as Seat 2</option>
                  </select>
                  <button
                    type="button"
                    disabled={pairingBusy}
                    onClick={() => onJoinRoom(joinCode, joinSeat)}
                    className="min-h-10 flex-1 rounded-full border border-border px-4 text-xs font-medium hover:border-glow/60 disabled:opacity-50"
                  >
                    Join room
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Users aria-hidden className="size-4 text-glow" />
                  Room {pairingRoom.roomId.slice(0, 10)} · Seat {pairingRoom.seatIndex}
                </span>
                <input
                  readOnly
                  aria-label="Shareable encrypted pairing link"
                  value={pairingRoom.code}
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-h-10 rounded-xl border border-border bg-background px-3 font-mono text-[10px]"
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  The room key is only in the link fragment and is never sent to the relay. Each device must open this
                  link and generate its key share.
                </p>
              </div>
              <button
                type="button"
                disabled={pairingBusy || pairingReady}
                onClick={onGenerateKeys}
                className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-glow px-5 text-sm font-medium text-primary-foreground disabled:opacity-50"
              >
                {pairingBusy && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
                {pairingReady ? 'Distributed keygen complete' : pairingBusy ? 'Waiting for all 3 devices…' : 'Generate distributed keys'}
              </button>
            </>
          )}
          {pairingError && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {pairingError}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
