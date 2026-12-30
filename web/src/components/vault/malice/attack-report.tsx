'use client'

import { Crosshair, KeyRound, Loader2, ShieldCheck } from 'lucide-react'
import { ATTACKS } from '@/components/vault/malice/attack-arena'
import { ATTACK_TITLES, type AttackId, type AttackOutcome } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

export function AttackReport({
  selected,
  firing,
  outcomes,
}: {
  selected: AttackId | null
  firing: AttackId | null
  outcomes: Partial<Record<AttackId, AttackOutcome>>
}) {
  const outcome = selected ? outcomes[selected] : undefined
  const completed = ATTACKS.filter(
    (attack) =>
      outcomes[attack.id]?.coverage !== undefined && outcomes[attack.id]?.coverage !== 'needs-signers',
  ).length

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-muted-foreground">Local checks verified</span>
          <span className="font-serif text-xl font-semibold tabular-nums">{completed}/{ATTACKS.length}</span>
        </div>
        <div className="grid grid-cols-8 gap-1" aria-hidden>
          {ATTACKS.map((a) => (
            <span
              key={a.id}
              className={cn(
                'h-1.5 rounded-full transition-colors duration-150',
                outcomes[a.id]?.coverage === 'wasm-and-invariant'
                  ? 'bg-glow'
                  : outcomes[a.id]?.coverage === 'invariant-only'
                    ? 'bg-foreground/50'
                    : outcomes[a.id]?.coverage === 'needs-signers'
                      ? 'bg-amber-500'
                      : 'bg-foreground/10',
              )}
            />
          ))}
        </div>
      </div>

      <div className="inset-channel min-h-64 rounded-2xl p-5" aria-live="polite">
        {firing ? (
          <div className="flex h-full flex-col gap-3">
            <span className="flex items-center gap-2 text-sm font-medium text-destructive">
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Verifying {ATTACK_TITLES[firing]} locally…
            </span>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Running WASM cryptography and local invariant checks. No RPC call or transaction is made.
            </p>
          </div>
        ) : outcome ? (
          <div key={`${outcome.attack}-${outcome.coverage}`} className="flex flex-col gap-4">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  'hex-clip flex size-9 items-center justify-center text-primary-foreground',
                  outcome.coverage === 'needs-signers' ? 'bg-amber-600' : 'bg-glow',
                )}
              >
                {outcome.coverage === 'needs-signers' ? (
                  <KeyRound aria-hidden className="size-4" />
                ) : (
                  <ShieldCheck aria-hidden className="size-4" />
                )}
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold">
                  {outcome.coverage === 'wasm-and-invariant'
                    ? 'WASM verified'
                    : outcome.coverage === 'invariant-only'
                      ? 'Invariant checked'
                      : 'Local signer shares required'}
                  : {ATTACK_TITLES[outcome.attack]}
                </span>
                <span className="text-xs text-muted-foreground">Guard · {outcome.guard}</span>
              </div>
            </div>
            <ol className="flex flex-col gap-2.5">
              {outcome.steps.map((s, i) => (
                <li
                  key={s}
                  className="flex animate-rise gap-3 text-sm leading-relaxed"
                >
                  <span
                    className={cn(
                      'mt-1.5 size-1.5 shrink-0 rounded-full',
                      i === outcome.steps.length - 1 ? 'bg-glow' : i === 0 ? 'bg-destructive' : 'bg-foreground/40',
                    )}
                    aria-hidden
                  />
                  <span className={i === outcome.steps.length - 1 ? 'font-medium' : 'text-muted-foreground'}>{s}</span>
                </li>
              ))}
            </ol>
            <code
              className="animate-rise rounded-lg border border-border/70 bg-muted/40 px-3 py-2 font-mono text-[10px] break-normal text-muted-foreground"
            >
              {outcome.checkCode}
            </code>
          </div>
        ) : (
          <div className="flex h-full flex-col items-start gap-3">
            <Crosshair aria-hidden className="size-5 text-muted-foreground" />
            <p className="text-sm leading-relaxed text-muted-foreground">
              Select a check to run its local WASM signature and invariant verification. These checks do not execute the
              Soroban contract or contact RPC.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
