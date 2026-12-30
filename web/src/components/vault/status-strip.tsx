'use client'

import { DoorOpen, Snowflake } from 'lucide-react'
import { fmtXlm, formatDuration, useVaultClock } from '@/components/vault/hooks'
import type { VaultState } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

export function StatusStrip({ state }: { state: VaultState }) {
  const now = useVaultClock()
  const capKnown = state.dailyCapXlm !== null && state.spentTodayXlm !== null
  const capPct = capKnown ? Math.min(100, (state.spentTodayXlm! / state.dailyCapXlm!) * 100) : 0
  const freezeActive =
    state.status === 'frozen' && state.frozenUntil !== null && state.frozenUntil > now

  return (
    <div className="flex flex-col gap-4">
      {freezeActive && state.frozenUntil !== null && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-glow/40 bg-glow/10 px-4 py-3 text-sm">
          <Snowflake aria-hidden className="size-4 shrink-0 text-glow" />
          <p>
            <span className="font-medium">Emergency freeze active</span>
            <span className="text-muted-foreground">
              {' '}
              · 2-of-3 payments paused; 3-of-3 and escape hatch available · lifts in{' '}
              {formatDuration(state.frozenUntil - now)}
            </span>
          </p>
        </div>
      )}
      {state.status === 'escaped' && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <DoorOpen aria-hidden className="size-4 shrink-0 text-destructive" />
          <p>
            <span className="font-medium">Escape hatch fired.</span>
            <span className="text-muted-foreground"> All funds were swept to the pre-committed safe address.</span>
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-border bg-border lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 flex flex-col gap-1 bg-background px-5 py-4 lg:col-span-1">
          <span className="text-xs text-muted-foreground">Vault balance</span>
          <span className="flex items-baseline gap-2">
            <span className="font-serif text-3xl font-semibold tabular-nums sm:text-4xl">{fmtXlm(state.balanceXlm)}</span>
            <span className="text-sm text-muted-foreground">XLM</span>
          </span>
        </div>

        <div className="flex flex-col gap-2 bg-background px-5 py-4">
          <span className="text-xs text-muted-foreground">2-of-3 daily limit</span>
          {capKnown ? (
            <>
              <span className="font-mono text-sm tabular-nums">
                {fmtXlm(state.spentTodayXlm!)} / {state.dailyCapXlm} XLM
              </span>
              <div
                className="inset-channel h-1.5 overflow-hidden rounded-full"
                role="progressbar"
                aria-label="Daily cap used"
                aria-valuemin={0}
                aria-valuemax={state.dailyCapXlm!}
                aria-valuenow={state.spentTodayXlm!}
              >
                <div
                  className={cn('h-full rounded-full transition-all duration-150', capPct >= 100 ? 'bg-destructive' : 'bg-glow')}
                  style={{ width: `${capPct}%` }}
                />
              </div>
            </>
          ) : (
            <span className="text-xs leading-relaxed text-muted-foreground">
              Enforced on-chain · remaining usage unavailable
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2 bg-background px-5 py-4">
          <span className="text-xs text-muted-foreground">Seats · keyset v{state.keysetVersion}</span>
          <div className="flex items-center gap-1.5">
            {state.seats.map((s) => (
              <span
                key={s.index}
                title={`Seat ${s.index} · ${s.deviceName}`}
                className="hex-clip flex size-7 items-center justify-center bg-glow font-mono text-[11px] text-primary-foreground"
              >
                {s.index}
              </span>
            ))}
          </div>
        </div>

        <div className="col-span-2 flex flex-col gap-2 bg-background px-5 py-4 lg:col-span-1">
          <span className="text-xs text-muted-foreground">Status</span>
          <span className="flex items-center gap-2 text-sm font-medium">
            <span
              aria-hidden
              className={cn(
                'size-2 rounded-full',
                state.status === 'active' && 'bg-glow',
                freezeActive && 'animate-pulse bg-glow',
                state.status === 'escaped' && 'bg-destructive',
                state.status === 'unknown' && 'bg-muted-foreground',
                state.status === 'frozen' && !freezeActive && 'bg-muted-foreground',
              )}
            />
            {state.status === 'active'
              ? 'Guarded'
              : state.status === 'frozen'
                ? freezeActive
                  ? 'Frozen'
                  : 'Freeze expiry reached · refresh on-chain state'
                : state.status === 'escaped'
                  ? 'Escaped'
                  : 'On-chain state unavailable'}
            <span className="font-normal text-muted-foreground">
              · {state.mode === 'solo' ? 'Solo' : state.mode === 'multi-device' ? '3-Device' : 'Mode unavailable'}
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}
