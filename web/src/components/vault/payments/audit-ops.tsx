'use client'

import { useState } from 'react'
import { Activity, BadgeCheck, Droplets, HeartPulse, Timer } from 'lucide-react'
import { errorMessage, fmtXlm, useAction } from '@/components/vault/hooks'
import { ActionButton, ExplorerLink, Outcome } from '@/components/vault/primitives'
import { citadel, shortAddress, type ReceiptVerification, type VaultState } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

const FUND_PRESETS = [100, 1000, 9000]

export function FundOp() {
  const [amount, setAmount] = useState(1000)
  const fund = useAction(() => citadel.fund(amount))
  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Amount from Friendbot</legend>
        <div className="flex flex-wrap gap-2">
          {FUND_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={amount === p}
              onClick={() => setAmount(p)}
              className={cn(
                'h-11 rounded-xl px-5 font-mono text-sm tabular-nums transition-all',
                amount === p ? 'carved glow-ring' : 'inset-channel text-muted-foreground hover:text-foreground',
              )}
            >
              {fmtXlm(p)} XLM
            </button>
          ))}
        </div>
      </fieldset>
      <ActionButton onClick={() => fund.run()} pending={fund.pending} className="self-start">
        {!fund.pending && <Droplets aria-hidden />}
        {fund.pending ? 'Asking Friendbot…' : 'Fund vault'}
      </ActionButton>
      <Outcome result={fund.result} error={fund.error} />
    </div>
  )
}

export function ReceiptsOp({ state }: { state: VaultState }) {
  const [checks, setChecks] = useState<Record<string, ReceiptVerification | 'pending' | { error: string }>>({})

  async function verify(id: string) {
    setChecks((c) => ({ ...c, [id]: 'pending' }))
    try {
      const v = await citadel.verifyReceipt(id)
      setChecks((c) => ({ ...c, [id]: v }))
    } catch (e) {
      setChecks((c) => ({ ...c, [id]: { error: errorMessage(e) } }))
    }
  }

  if (!state.receipts.length)
    return (
      <div className="inset-channel flex flex-col items-center gap-2 rounded-2xl px-6 py-10 text-center">
        <BadgeCheck aria-hidden className="size-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">No receipts yet. Settle a spend, payroll or big payment first.</p>
      </div>
    )

  return (
    <ul className="flex flex-col gap-3">
      {state.receipts.map((r) => {
        const check = checks[r.id]
        const verified = check && typeof check === 'object' && 'valid' in check ? check : null
        return (
          <li key={r.id} className="inset-channel flex flex-col gap-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-sm font-medium capitalize">
                  {r.kind.replace('-', ' ')} · {r.totalXlm} XLM
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  tx {shortAddress(r.txHash, 8, 6)} · ledger {r.anchorLedger.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {r.approvals.map((a) => (
                  <span
                    key={a.seat}
                    title={`Seat ${a.seat} · ${a.partialSignatureFingerprint}`}
                    className="hex-clip flex size-6 items-center justify-center bg-glow font-mono text-[10px] text-primary-foreground"
                  >
                    {a.seat}
                  </span>
                ))}
              </div>
            </div>
            {verified ? (
              <div role="status" className="flex flex-col gap-1.5 rounded-xl border border-glow/40 bg-glow/10 p-3 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-glow">
                  <BadgeCheck aria-hidden className="size-4" />
                  Recomputed hash matches the on-chain anchor
                </span>
                <code className="font-mono break-all text-muted-foreground">sha256:{verified.recomputedHash}</code>
                <ExplorerLink href={verified.explorerUrl}>Anchoring transaction</ExplorerLink>
              </div>
            ) : check && typeof check === 'object' && 'error' in check ? (
              <Outcome error={check.error} />
            ) : (
              <ActionButton
                variant="stone"
                className="self-start"
                pending={check === 'pending'}
                onClick={() => verify(r.id)}
              >
                Verify on-chain
              </ActionButton>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function KeepAliveOp({ state }: { state: VaultState }) {
  const keep = useAction(() => citadel.keepAlive())
  const days = state.ttlLedgers === null ? null : (state.ttlLedgers * 5) / 86400
  return (
    <div className="flex flex-col gap-5">
      <div className="inset-channel flex items-center gap-4 rounded-2xl p-5">
        <Timer aria-hidden className="size-6 shrink-0 text-glow" />
        <div className="flex flex-col">
          {days === null ? (
            <>
              <span className="text-sm text-muted-foreground">Contract storage TTL</span>
              <span className="text-sm">Not exposed by this contract</span>
            </>
          ) : (
            <>
              <span className="text-sm text-muted-foreground">Contract storage lives for</span>
              <span className="font-serif text-2xl font-semibold tabular-nums">
                ~{days.toFixed(0)} days{' '}
                <span className="font-mono text-xs font-normal text-muted-foreground">
                  {state.ttlLedgers!.toLocaleString()} ledgers
                </span>
              </span>
            </>
          )}
        </div>
      </div>
      <ActionButton onClick={() => keep.run()} pending={keep.pending} className="self-start">
        {!keep.pending && <Activity aria-hidden />}
        Extend TTL
      </ActionButton>
      <Outcome result={keep.result} error={keep.error} />
    </div>
  )
}

export function HealthOp() {
  const health = useAction(() => citadel.healthCheck())
  return (
    <div className="flex flex-col gap-5">
      <ActionButton onClick={() => health.run()} pending={health.pending} className="self-start">
        {!health.pending && <HeartPulse aria-hidden />}
        {health.pending ? 'Pinging seats…' : 'Run health check'}
      </ActionButton>
      <Outcome error={health.error} />
      {health.result && (
        <div className="flex animate-rise flex-col gap-3">
          <ul className="grid gap-2 sm:grid-cols-3">
            {health.result.seats.map((s) => (
              <li key={s.seat} className="carved flex flex-col gap-2 rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Seat {s.seat}</span>
                  <span className="flex items-center gap-1.5 text-xs text-glow">
                    <span className="size-1.5 rounded-full bg-glow" aria-hidden />
                    {s.reachable ? 'Reachable' : 'Offline'}
                  </span>
                </div>
                <span className="font-mono text-2xl tabular-nums">
                  {s.latencyMs}
                  <span className="text-xs text-muted-foreground"> ms</span>
                </span>
                <span className="truncate font-mono text-[10px] text-muted-foreground">
                  {s.shareFingerprint} · v{s.keysetVersion}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-glow" role="status">
            Threshold reachable — the vault can sign 2-of-3 and 3-of-3.
          </p>
        </div>
      )}
    </div>
  )
}
