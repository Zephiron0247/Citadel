'use client'

import { useEffect, useState } from 'react'
import {
  ArrowRightLeft,
  Binary,
  Gauge,
  Hourglass,
  Repeat,
  ShieldCheck,
  Shuffle,
  SquarePen,
  VenetianMask,
} from 'lucide-react'
import { Emblem } from '@/components/brand'
import { ATTACK_TITLES, type AttackId, type AttackOutcome } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

export const ATTACKS: { id: AttackId; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'bit-flip', icon: Binary },
  { id: 'amount-tamper', icon: SquarePen },
  { id: 'thief-redirect', icon: Shuffle },
  { id: 'expired-auth', icon: Hourglass },
  { id: 'cap-breach', icon: Gauge },
  { id: 'direct-transfer', icon: ArrowRightLeft },
  { id: 'impersonation', icon: VenetianMask },
  { id: 'replay', icon: Repeat },
]

const RADIUS = 39

function position(i: number) {
  const a = ((-90 + i * 45) * Math.PI) / 180
  return { left: 50 + RADIUS * Math.cos(a), top: 50 + RADIUS * Math.sin(a) }
}

function Projectile({ from }: { from: { left: number; top: number } }) {
  const [go, setGo] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGo(true)))
    return () => cancelAnimationFrame(id)
  }, [])
  const at = go ? { left: 50, top: 50 } : from
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute z-20 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-destructive shadow-[0_0_16px_4px] shadow-destructive/60 transition-all ease-in',
        go ? 'opacity-0 duration-150' : 'opacity-100 duration-0',
      )}
      style={{ left: `${at.left}%`, top: `${at.top}%` }}
    />
  )
}

export function AttackArena({
  armed,
  onToggleArmed,
  firing,
  busy,
  outcomes,
  impactKey,
  onFire,
}: {
  armed: boolean
  onToggleArmed: () => void
  firing: AttackId | null
  busy: boolean
  outcomes: Partial<Record<AttackId, AttackOutcome>>
  impactKey: number
  onFire: (id: AttackId) => void
}) {
  const firingIndex = firing ? ATTACKS.findIndex((a) => a.id === firing) : -1

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[32rem]">
      <div aria-hidden className="absolute inset-[11%] rounded-full border border-dashed border-foreground/15" />
      <div
        aria-hidden
        className={cn(
          'absolute inset-[30%] rounded-full transition-all duration-150',
          armed ? 'bg-glow/15 blur-2xl' : 'bg-transparent',
        )}
      />

      {firingIndex >= 0 && <Projectile key={`${firing}-${impactKey}`} from={position(firingIndex)} />}

      {ATTACKS.map((a, i) => {
        const p = position(i)
        const outcome = outcomes[a.id]
        const isFiring = firing === a.id
        const verified = outcome && outcome.coverage !== 'needs-signers'
        return (
          <div
            key={a.id}
            className="absolute z-10 flex flex-col items-center gap-1.5 transition-all duration-150 ease-out"
            style={{
              left: `${armed ? p.left : 50}%`,
              top: `${armed ? p.top : 50}%`,
              opacity: armed ? 1 : 0,
              transform: `translate(-50%, -50%) scale(${armed ? 1 : 0.3})`,
              transitionDelay: '0ms',
              pointerEvents: armed ? 'auto' : 'none',
            }}
          >
            <button
              type="button"
              tabIndex={armed ? 0 : -1}
              aria-hidden={!armed}
              disabled={busy}
              onClick={() => onFire(a.id)}
              className={cn(
                'group relative flex size-12 items-center justify-center transition-transform focus-visible:outline-none sm:size-16',
                !busy && 'hover:scale-110',
              )}
            >
              <span
                className={cn(
                  'hex-clip absolute inset-0 transition-colors',
                  isFiring
                    ? 'animate-pulse bg-destructive'
                    : verified
                      ? 'bg-glow'
                      : outcome?.coverage === 'needs-signers'
                        ? 'bg-amber-600'
                        : 'bg-foreground/80 group-hover:bg-destructive',
                )}
              />
              <span className="hex-clip absolute inset-[2px] bg-card" />
              <a.icon
                className={cn(
                  'relative size-5 sm:size-6',
                  isFiring
                    ? 'text-destructive'
                    : verified
                      ? 'text-glow'
                      : outcome?.coverage === 'needs-signers'
                        ? 'text-amber-700'
                        : 'text-foreground group-hover:text-destructive',
                )}
              />
              {verified && (
                <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-glow text-primary-foreground">
                  <ShieldCheck aria-hidden className="size-3" />
                </span>
              )}
              <span className="sr-only">
                Run local verification {i + 1}: {ATTACK_TITLES[a.id]}
                {verified ? ' (verified locally)' : outcome ? ' (local signer shares required)' : ''}
              </span>
            </button>
            <span className="max-w-[5.5rem] text-center text-[10px] leading-tight font-medium text-muted-foreground sm:text-[11px]" aria-hidden>
              {ATTACK_TITLES[a.id]}
            </span>
          </div>
        )
      })}

      <div className="absolute inset-0 flex items-center justify-center">
        <button
          type="button"
          onClick={onToggleArmed}
          disabled={busy}
          aria-pressed={armed}
          className="group relative flex w-[30%] flex-col items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-8 focus-visible:outline-ring"
        >
          <span
            key={impactKey}
            aria-hidden
            className={cn(
              'absolute inset-[-8%] rounded-full',
              impactKey > 0 && 'animate-[ping_0.15s_ease-out_1_forwards] bg-glow/40',
            )}
          />
          <span key={`s${impactKey}`} className={cn('relative block w-full', impactKey > 0 && 'animate-shake')}>
            <Emblem className="w-full transition-transform duration-150 group-hover:scale-105" />
          </span>
          <span className="sr-only">
            {armed ? 'Collapse the verification ring' : 'Reveal 8 local verification checks'}
          </span>
        </button>
      </div>

      {!armed && (
        <p className="pointer-events-none absolute inset-x-0 bottom-[6%] text-center text-sm text-muted-foreground">
          Tap the citadel to reveal local verification checks
        </p>
      )}
    </div>
  )
}
