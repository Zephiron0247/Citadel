'use client'

import { useEffect, useState } from 'react'
import { Check, Eye, FileCode2, Lock, LockOpen, ShieldCheck } from 'lucide-react'
import { sha256Hex } from '@/lib/wasm-engine'
import { cn } from '@/lib/utils'

const SAFE_DESTINATION = 'GBSAFEKEEPQ7N2W3XKJ5LZ4EMRHC6VYTD2OUQ3PB7AFNIGL5S4WXK2RA'
const RECOVERY_PREIMAGE = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff'

export function EscapeHatchVisual() {
  const [hash, setHash] = useState('')
  const [hashError, setHashError] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    let active = true
    sha256Hex(RECOVERY_PREIMAGE, 'Demo recovery preimage')
      .then((value) => {
        if (active) setHash(value)
      })
      .catch((error: unknown) => {
        if (active) setHashError(error instanceof Error ? error.message : String(error))
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="flex flex-col gap-4">
      <div className="inset-channel flex flex-col gap-2 rounded-2xl p-4">
        <span className="text-xs text-muted-foreground">Stored on-chain (SHA-256 of the preimage)</span>
        <code className="font-mono text-xs leading-relaxed break-all text-glow">
          {hashError ? `Hash unavailable: ${hashError}` : `sha256:${hash || '…'}`}
        </code>
      </div>
      <div
        className={cn(
          'flex flex-col gap-2 rounded-2xl border border-dashed p-4 transition-colors duration-150',
          revealed ? 'border-glow/60 bg-glow/5' : 'border-border',
        )}
      >
        <span className="text-xs text-muted-foreground">Secret Recovery Preimage (shown at setup)</span>
        <code
          className={cn(
            'font-mono text-xs leading-relaxed break-all transition-all duration-150',
            revealed ? 'blur-0' : 'blur-[5px] select-none',
          )}
          aria-hidden={!revealed}
        >
          {RECOVERY_PREIMAGE}
        </code>
        {revealed && (
          <p className="flex animate-rise items-center gap-1.5 text-xs text-glow">
            <Check aria-hidden className="size-3.5" />
            SHA-256 matches. Funds sweep to the safe destination fixed at setup.
          </p>
        )}
      </div>
      <div className="inset-channel flex flex-col gap-2 rounded-2xl p-4">
        <span className="text-xs text-muted-foreground">Fixed safe destination (committed at setup)</span>
        <code className="break-all font-mono text-xs leading-relaxed">{SAFE_DESTINATION}</code>
      </div>
      <button
        type="button"
        onClick={() => setRevealed((r) => !r)}
        className="carved inline-flex h-10 items-center justify-center gap-2 self-start rounded-full px-4 text-sm font-medium transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {revealed ? <Lock aria-hidden className="size-4" /> : <LockOpen aria-hidden className="size-4" />}
        {revealed ? 'Seal it again' : 'Reveal & check the hash'}
      </button>
    </div>
  )
}

export function ReceiptsVisual() {
  const [approved, setApproved] = useState([true, true, false])
  const count = approved.filter(Boolean).length
  const met = count >= 2

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Approvals from each seat">
        {approved.map((on, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={on}
            onClick={() => setApproved((a) => a.map((v, j) => (j === i ? !v : v)))}
            className={cn(
              'flex flex-col items-center gap-2 rounded-2xl p-3 text-xs transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              on ? 'carved glow-ring' : 'inset-channel text-muted-foreground',
            )}
          >
            <span
              className={cn(
                'hex-clip flex size-9 items-center justify-center transition-colors',
                on ? 'bg-glow text-primary-foreground' : 'bg-foreground/10',
              )}
            >
              {on ? <Check aria-hidden className="size-4" /> : <span className="font-mono">{i}</span>}
            </span>
            <span className="font-medium">Seat {i}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{on ? `σ${i}:a4${i}f…` : 'pending'}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-3 px-1" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        <span className="font-mono text-[10px] tracking-widest text-muted-foreground">COMBINE</span>
        <span className="h-px flex-1 bg-border" />
      </div>
      <div
        className={cn(
          'flex items-center justify-between gap-3 rounded-2xl p-4 transition-all duration-150',
          met ? 'carved glow-ring' : 'inset-channel opacity-70',
        )}
        aria-live="polite"
      >
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">{met ? '1 on-chain signature' : `${count} of 2 approvals`}</span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {met ? `receipt sha256:7e1c…${count}b09 · anchored` : 'waiting for threshold'}
          </span>
        </div>
        <ShieldCheck aria-hidden className={cn('size-6 shrink-0', met ? 'text-glow' : 'text-muted-foreground')} />
      </div>
    </div>
  )
}

const RAW_XDR =
  'AAAAAgAAAAB6Qp3mN0c1e+Vt3kq0Yw9nP3d8yKc2b4Tz0mXq1hLwAAAAZAADmK4AAAAJAAAAAQAAAAAAAAAAAAAAAGeR2UAAAAAAAAAAAQAAAAEAAAAA3l0hWk8sPy5rO9cJbq0mT1UuGx2N8bF0n4Qe6v8wAAAAGAAAAAAAAAAB'

export function SignWhatYouSeeVisual() {
  const [decoded, setDecoded] = useState(true)

  return (
    <div className="flex flex-col gap-4">
      <div className="inline-flex self-start rounded-full p-1 inset-channel" role="tablist" aria-label="View mode">
        {[
          { v: false, label: 'Raw XDR', icon: FileCode2 },
          { v: true, label: 'What you sign', icon: Eye },
        ].map((t) => (
          <button
            key={t.label}
            type="button"
            role="tab"
            aria-selected={decoded === t.v}
            onClick={() => setDecoded(t.v)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors',
              decoded === t.v ? 'carved text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <t.icon aria-hidden className="size-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      <div className="inset-channel min-h-48 rounded-2xl p-4">
        {decoded ? (
          <dl className="grid animate-rise grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-sm">
            {[
              ['Action', 'Spend (2-of-3)'],
              ['Pay', '12.5 XLM'],
              ['To', 'GDQX…K7PA · Supplier'],
              ['Valid until', 'Ledger 1,286,412'],
              ['Session', 'sess_9c21e4 · nonce fresh'],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-mono text-xs leading-5">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <code className="block animate-rise font-mono text-[11px] leading-relaxed break-all text-muted-foreground">
            {RAW_XDR}
          </code>
        )}
      </div>
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck aria-hidden className="size-3.5 text-glow" />
        Each signer decodes the bytes itself, and every approval is bound to a one-time session nonce.
      </p>
    </div>
  )
}
