'use client'

import { useState } from 'react'
import { Ban, KeyRound, Play, Vote, Zap } from 'lucide-react'
import { formatDuration, useAction, useVaultClock } from '@/components/vault/hooks'
import { ActionButton, KeyValue, Outcome, SeatChip, SeatPicker } from '@/components/vault/primitives'
import { citadel, SEAT_INDICES, type SeatIndex, type VaultState } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

function NeedsKeyset() {
  return (
    <div className="inset-channel flex items-center gap-3 rounded-2xl p-4 text-sm text-muted-foreground">
      <KeyRound aria-hidden className="size-4 shrink-0" />
      Generate the next keyset first — rotation swaps to it.
    </div>
  )
}

export function KeysetOp({ state }: { state: VaultState }) {
  const gen = useAction(() => citadel.generateNextKeyset())
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="inset-channel flex flex-col gap-2 rounded-2xl p-4">
          <span className="text-xs text-muted-foreground">Active · keyset v{state.keysetVersion}</span>
          <code className="font-mono text-xs break-all">{state.publicKeyHash}</code>
        </div>
        <div
          className={cn(
            'flex flex-col gap-2 rounded-2xl p-4 transition-all',
            state.nextKeyset ? 'carved glow-ring' : 'rounded-2xl border border-dashed border-border',
          )}
        >
          <span className="text-xs text-muted-foreground">
            Next {state.nextKeyset ? `· keyset v${state.nextKeyset.version}` : '· not generated'}
          </span>
          <code className="font-mono text-xs break-all text-glow">{state.nextKeyset?.publicKeyHash ?? '—'}</code>
        </div>
      </div>
      {state.nextKeyset && (
        <KeyValue
          items={state.nextKeyset.seatFingerprints.map((f, i): [string, React.ReactNode] => [`Seat ${i} share`, f])}
        />
      )}
      <ActionButton onClick={() => gen.run()} pending={gen.pending} className="self-start">
        {!gen.pending && <KeyRound aria-hidden />}
        {gen.pending ? 'Running distributed keygen…' : state.nextKeyset ? 'Regenerate next keyset' : 'Generate next keyset'}
      </ActionButton>
      <Outcome result={gen.result} error={gen.error} />
    </div>
  )
}

export function RotationOp({ state }: { state: VaultState }) {
  const [proposers, setProposers] = useState<SeatIndex[]>([0, 1])
  const [vetoer, setVetoer] = useState<SeatIndex[]>([state.localSeatIndex ?? 2])
  const now = useVaultClock()
  const propose = useAction(() => citadel.proposeRotation(proposers))
  const veto = useAction(() => citadel.vetoRotation(vetoer[0]))
  const execute = useAction(() => citadel.executeRotation())
  const p = state.pendingRotation

  if (!p && !state.nextKeyset)
    return (
      <div className="flex flex-col gap-4">
        <NeedsKeyset />
        <Outcome result={veto.result ?? execute.result} />
      </div>
    )

  if (!p)
    return (
      <div className="flex flex-col gap-5">
        <SeatPicker seats={state.seats} value={proposers} onChange={setProposers} max={2} label="Two seats propose" />
        <ActionButton
          onClick={() => propose.run()}
          pending={propose.pending}
          disabled={proposers.length !== 2 || state.mode !== 'solo'}
          className="self-start"
        >
          {!propose.pending && <Vote aria-hidden />}
          Propose rotation to v{state.nextKeyset!.version}
        </ActionButton>
        <Outcome result={veto.result ?? execute.result} error={propose.error} />
      </div>
    )

  const total = p.executesAt - p.proposedAt
  const left = Math.max(0, p.executesAt - now)
  const pct = 100 - (left / total) * 100

  return (
    <div className="flex flex-col gap-6">
      <div className="carved glow-ring flex flex-col gap-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm">
            Rotation to <span className="font-medium">v{p.nextKeysetVersion}</span> · proposed by Seats{' '}
            {p.proposers.join(' & ')}
          </span>
          <span className="font-mono text-lg tabular-nums text-glow">
            {left > 0 ? formatDuration(left) : 'Ready'}
          </span>
        </div>
        <div className="inset-channel h-2 overflow-hidden rounded-full" aria-hidden>
          <div className="h-full rounded-full bg-glow transition-all duration-150" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">
          During the 48h window, any single keeper can veto. Nothing changes until the timelock ends.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3">
          <SeatPicker
            seats={state.seats}
            value={vetoer}
            onChange={setVetoer}
            max={1}
            label="Member veto (1-of-3)"
            allowedSeats={state.mode === 'multi-device' && state.localSeatIndex !== null ? [state.localSeatIndex] : undefined}
          />
          <ActionButton
            variant="danger"
            onClick={() => veto.run()}
            pending={veto.pending}
            disabled={vetoer.length !== 1}
            className="self-start"
          >
            {!veto.pending && <Ban aria-hidden />}
            Veto rotation
          </ActionButton>
          <Outcome error={veto.error} />
        </div>
        <div className="flex flex-col gap-3 border-t border-border/70 pt-5">
          <span className="text-xs font-medium text-muted-foreground">After the timelock</span>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Stellar ledger time enforces the full 48-hour delay; local time cannot advance it.
          </p>
          <ActionButton onClick={() => execute.run()} pending={execute.pending} disabled={left > 0}>
            {!execute.pending && <Play aria-hidden />}
            Apply rotation
          </ActionButton>
          <Outcome error={execute.error} />
        </div>
      </div>
    </div>
  )
}

export function InstantRotateOp({ state }: { state: VaultState }) {
  const [agreed, setAgreed] = useState<SeatIndex[]>([])
  const rotate = useAction(async () => {
    const r = await citadel.instantRotate()
    setAgreed([])
    return r
  })

  if (!state.nextKeyset)
    return (
      <div className="flex flex-col gap-4">
        <NeedsKeyset />
        <Outcome result={rotate.result} />
      </div>
    )

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
          All three seats must sign · {agreed.length} / 3
        </legend>
        <div className="flex flex-col gap-2 sm:flex-row">
          {SEAT_INDICES.map((i) => (
            <SeatChip
              key={i}
              index={i}
              seat={state.seats[i]}
              selected={agreed.includes(i)}
              sublabel={agreed.includes(i) ? 'Signed' : state.seats[i].deviceName}
              onToggle={() => setAgreed((a) => (a.includes(i) ? a.filter((x) => x !== i) : [...a, i]))}
            />
          ))}
        </div>
      </fieldset>
      <ActionButton
        onClick={() => rotate.run()}
        pending={rotate.pending}
        disabled={agreed.length !== 3 || state.mode !== 'solo'}
        className="self-start"
      >
        {!rotate.pending && <Zap aria-hidden />}
        Rotate to v{state.nextKeyset.version} now
      </ActionButton>
      <Outcome result={rotate.result} error={rotate.error} />
    </div>
  )
}
