'use client'

import { useEffect, useState } from 'react'
import { Check, ChevronDown, Eye, Loader2, Send, ShieldCheck } from 'lucide-react'
import { errorMessage } from '@/components/vault/hooks'
import { ActionButton, Outcome } from '@/components/vault/primitives'
import {
  citadel,
  shortAddress,
  type DecodedTransaction,
  type SeatApproval,
  type SeatIndex,
  type TxResult,
  type VaultState,
} from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

const FN_LABEL = { spend: 'Spend', batch_pay: 'Batch payroll', big_pay: 'Big payment' } as const

export function SignWhatYouSee({
  tx,
  state,
  onSettled,
  onCancel,
}: {
  tx: DecodedTransaction
  state: VaultState
  onSettled: (r: TxResult) => void
  onCancel: () => void
}) {
  const [approvals, setApprovals] = useState<SeatApproval[]>([])
  const [signing, setSigning] = useState<SeatIndex | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showRaw, setShowRaw] = useState(false)
  const [pollError, setPollError] = useState<string | null>(null)
  const ready = approvals.filter((approval) => approval.payloadHash === tx.payloadHash).length >= tx.threshold
  const isInitiator = state.mode !== 'multi-device' || tx.relayInitiatorSeat === state.localSeatIndex
  const fn = tx.operations[0]?.fn as keyof typeof FN_LABEL

  useEffect(() => {
    if (state.mode !== 'multi-device') return
    let active = true
    let polling = false
    const refresh = async () => {
      if (polling) return
      polling = true
      try {
        const feed = await citadel.getPaymentRoomFeed()
        if (!active) return
        setApprovals((current) => {
          const merged = new Map(current.map((approval) => [approval.seat, approval]))
          for (const approval of feed.approvals) {
            if (approval.requestId === tx.requestId && approval.payloadHash === tx.payloadHash) {
              merged.set(approval.seat, approval)
            }
          }
          return [...merged.values()]
        })
        setPollError(null)
      } catch (cause) {
        if (active) setPollError(errorMessage(cause))
      } finally {
        polling = false
      }
    }
    void refresh()
    const interval = window.setInterval(() => void refresh(), 1200)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [state.mode, tx.payloadHash, tx.requestId])

  async function approve(seat: SeatIndex) {
    setSigning(seat)
    setError(null)
    try {
      const a = await citadel.approve(tx, seat)
      setApprovals((prev) => [...prev, a])
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSigning(null)
    }
  }

  async function broadcast() {
    setSubmitting(true)
    setError(null)
    try {
      onSettled(await citadel.submitPayment(tx, approvals))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex animate-rise flex-col gap-5">
      <div className="flex items-start gap-3">
        <span className="hex-clip flex size-9 shrink-0 items-center justify-center bg-glow text-primary-foreground">
          <Eye aria-hidden className="size-4" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h3 className="font-serif text-lg font-semibold">Sign what you see</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Review the exact Soroban payload before approving. WASM runs the complete threshold rounds when you combine
            and broadcast.
          </p>
        </div>
      </div>

      <div className="inset-channel flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm text-muted-foreground">
            {FN_LABEL[fn] ?? fn} · <span className="text-foreground">{tx.threshold}-of-3 required</span>
          </span>
          <span className="font-serif text-2xl font-semibold tabular-nums">
            {tx.totalXlm} <span className="text-sm font-normal text-muted-foreground">XLM</span>
          </span>
        </div>

        <ul className="flex flex-col divide-y divide-border/60 rounded-xl border border-border/60">
          {tx.operations.map((op, i) => (
            <li key={i} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <span className="font-mono text-xs break-all">{shortAddress(op.destination, 8, 8)}</span>
              <span className="shrink-0 font-mono text-xs tabular-nums">{op.amountXlm} XLM</span>
            </li>
          ))}
        </ul>

        <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs sm:grid-cols-3">
          {[
            ['Network', 'Testnet'],
            ['Fee', `${tx.feeStroops.toLocaleString()} stroops`],
            ['Memo', tx.memo],
            ['Valid until', `Ledger ${tx.validUntilLedger.toLocaleString()}`],
            ['Session', tx.sessionId],
            ['Nonce', tx.nonce],
          ].map(([k, v]) => (
            <div key={k} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="truncate font-mono">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            aria-expanded={showRaw}
            onClick={() => setShowRaw((s) => !s)}
            className="inline-flex items-center gap-1 self-start text-xs text-muted-foreground hover:text-foreground"
          >
            Raw XDR & payload hash
            <ChevronDown aria-hidden className={cn('size-3.5 transition-transform', showRaw && 'rotate-180')} />
          </button>
          {showRaw && (
            <div className="flex flex-col gap-2 rounded-xl border border-border/60 p-3">
              <code className="max-h-24 overflow-y-auto font-mono text-[10px] leading-relaxed break-all text-muted-foreground">
                {tx.xdr}
              </code>
              <code className="font-mono text-[10px] break-all text-glow">sha256:{tx.payloadHash}</code>
            </div>
          )}
        </div>
      </div>

      {state.mode === 'unknown' && (
        <p className="rounded-xl border border-border/70 p-3 text-xs leading-relaxed text-muted-foreground">
          The connected contract does not expose signer topology, and this browser has no local signer state. Signing is
          unavailable.
        </p>
      )}
      {state.mode === 'multi-device' && (
        <p className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
          Seat {state.localSeatIndex} is this device. Approve here only after reviewing the transaction; peers receive
          the same proposal over the encrypted relay.
        </p>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs font-medium text-muted-foreground">
          Approvals · {approvals.length} / {tx.threshold}
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {state.seats.map((seat) => {
            const a = approvals.find((x) => x.seat === seat.index)
            const busy = signing === seat.index
            const inQuorum = state.mode !== 'multi-device' || tx.relayMembers?.includes(seat.index)
            const canSignHere =
              state.mode !== 'multi-device' ||
              (seat.index === state.localSeatIndex && inQuorum)
            return (
              <div
                key={seat.index}
                className={cn('flex flex-col gap-2 rounded-2xl p-3 transition-all', a ? 'carved glow-ring' : 'inset-channel')}
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'hex-clip flex size-8 shrink-0 items-center justify-center font-mono text-xs',
                      a ? 'bg-glow text-primary-foreground' : 'bg-foreground/10 text-muted-foreground',
                    )}
                  >
                    {a ? <Check aria-hidden className="size-4" /> : seat.index}
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium">Seat {seat.index}</span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {seat.deviceName}
                      {state.mode === 'multi-device' && seat.index === state.localSeatIndex ? ' · this device' : ''}
                    </span>
                  </div>
                </div>
                {a ? (
                  <span className="flex items-center gap-1 text-[10px] text-glow">
                    <ShieldCheck aria-hidden className="size-3" />
                    Approval recorded
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={signing !== null || ready || submitting || state.mode === 'unknown' || !canSignHere}
                    onClick={() => approve(seat.index)}
                    className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-border text-xs font-medium transition-colors hover:enabled:border-glow/60 hover:enabled:text-glow disabled:opacity-40"
                  >
                    {busy && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
                    {busy
                      ? state.mode === 'solo'
                        ? 'Signing…'
                        : state.mode === 'multi-device'
                          ? 'Waiting for device…'
                          : 'Signer state unavailable'
                      : state.mode === 'solo'
                        ? 'Approve'
                        : state.mode === 'multi-device'
                          ? canSignHere
                            ? 'Approve on this device'
                            : inQuorum
                              ? 'Waiting for this device'
                              : 'Not in quorum'
                          : 'Signer state unavailable'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </fieldset>

      <Outcome error={error ?? pollError} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <ActionButton variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </ActionButton>
        {isInitiator ? (
          <ActionButton onClick={broadcast} disabled={!ready} pending={submitting}>
            {!submitting && <Send aria-hidden />}
            {submitting ? 'Submitting on Testnet…' : 'Submit on Testnet'}
          </ActionButton>
        ) : (
          <p className="text-xs text-muted-foreground">
            {ready ? 'Quorum signed. Waiting for the initiating device to submit.' : 'Approve from the selected signer devices.'}
          </p>
        )}
      </div>
    </div>
  )
}
