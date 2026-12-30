'use client'

import { useState } from 'react'
import { Snowflake } from 'lucide-react'
import { formatDuration, useAction, useVaultClock } from '@/components/vault/hooks'
import { ActionButton, Outcome, SeatPicker } from '@/components/vault/primitives'
import { citadel, type SeatIndex, type VaultState } from '@/lib/citadel-client'

export function EmergencyFreeze({ state }: { state: VaultState }) {
  const [seat, setSeat] = useState<SeatIndex[]>([state.localSeatIndex ?? 0])
  const now = useVaultClock()
  const freeze = useAction(() => citadel.emergencyFreeze(seat[0]))
  const frozen = state.status === 'frozen' && state.frozenUntil && state.frozenUntil > now

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <span className="hex-clip flex size-10 shrink-0 items-center justify-center bg-glow/15 text-glow">
          <Snowflake aria-hidden className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <h3 className="font-serif text-lg font-semibold">1-Member Emergency Freeze</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Spot something wrong? Any single keeper can pause 2-of-3 payments for 24 hours (3-of-3 and the escape
            hatch stay available).
          </p>
        </div>
      </div>

      {frozen ? (
        <div className="flex flex-col gap-4">
          <div className="carved glow-ring flex items-center justify-between gap-4 rounded-2xl p-4">
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground">Frozen by Seat {state.frozenBySeat} · lifts in</span>
              <span className="font-mono text-2xl tabular-nums text-glow">{formatDuration(state.frozenUntil! - now)}</span>
            </div>
            <Snowflake aria-hidden className="size-7 animate-[spin_12s_linear_infinite] text-glow" />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            The freeze expires according to the Testnet ledger timestamp. This contract has no early-unfreeze method.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <SeatPicker
            seats={state.seats}
            value={seat}
            onChange={setSeat}
            max={1}
            label="Which keeper pulls the brake?"
            allowedSeats={state.mode === 'multi-device' && state.localSeatIndex !== null ? [state.localSeatIndex] : undefined}
          />
          <ActionButton
            onClick={() => freeze.run()}
            pending={freeze.pending}
            disabled={seat.length !== 1 || state.status === 'escaped'}
            className="self-start"
          >
            {!freeze.pending && <Snowflake aria-hidden />}
            Freeze for 24 hours
          </ActionButton>
          <Outcome error={freeze.error} />
        </div>
      )}
    </div>
  )
}
