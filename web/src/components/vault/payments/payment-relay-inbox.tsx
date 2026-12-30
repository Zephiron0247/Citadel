'use client'

import { useEffect, useState } from 'react'
import { Check, Eye, LoaderCircle } from 'lucide-react'
import { ActionButton, Outcome } from '@/components/vault/primitives'
import { SignWhatYouSee } from '@/components/vault/payments/sign-what-you-see'
import { citadel, type DecodedTransaction, type PaymentRoomFeed, type TxResult, type VaultState } from '@/lib/citadel-client'

export function PaymentRelayInbox({ state }: { state: VaultState }) {
  const [feed, setFeed] = useState<PaymentRoomFeed>({ proposals: [], approvals: [], settlements: [] })
  const [selected, setSelected] = useState<DecodedTransaction | null>(null)
  const [settled, setSettled] = useState<TxResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (state.mode !== 'multi-device') return
    let active = true
    let polling = false

    const refresh = async () => {
      if (polling) return
      polling = true
      try {
        const next = await citadel.getPaymentRoomFeed()
        if (!active) return
        setFeed(next)
        setError(null)
        const latestSettlement = selected
          ? next.settlements.find((item) => item.requestId === selected.requestId)
          : null
        if (latestSettlement) {
          setSettled(latestSettlement.result)
          setSelected(null)
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : String(cause))
      } finally {
        polling = false
        if (active) setLoading(false)
      }
    }

    void refresh()
    const interval = window.setInterval(() => void refresh(), 1200)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [selected, state.mode])

  if (state.mode !== 'multi-device') return null

  if (selected) {
    return (
      <div className="carved light-card flex flex-col gap-4 rounded-3xl p-5 sm:p-7">
        <SignWhatYouSee
          tx={selected}
          state={state}
          onCancel={() => setSelected(null)}
          onSettled={(result) => {
            setSettled(result)
            setSelected(null)
          }}
        />
      </div>
    )
  }

  const pending = feed.proposals.filter((proposal) => proposal.relayInitiatorSeat !== state.localSeatIndex)
  const localSeat = state.localSeatIndex
  const approvalsByRequest = new Map<string, Set<number>>()
  for (const approval of feed.approvals) {
    const seats = approvalsByRequest.get(approval.requestId) ?? new Set<number>()
    seats.add(approval.seat)
    approvalsByRequest.set(approval.requestId, seats)
  }

  return (
    <div className="carved light-card flex flex-col gap-4 rounded-3xl p-5 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium tracking-[0.2em] text-muted-foreground uppercase">Encrypted room</p>
          <h2 className="mt-1 font-serif text-xl font-semibold">Pending device approvals</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Review the relayed XDR and payload on this device. The initiating device submits only after the selected
            quorum derives the same signature.
          </p>
        </div>
        {loading && <LoaderCircle aria-label="Checking encrypted room" className="mt-1 size-4 animate-spin text-glow" />}
      </div>

      {settled && (
        <div className="flex flex-col gap-2 rounded-2xl border border-glow/30 bg-glow/5 p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-glow">
            <Check aria-hidden className="size-4" />
            Payment settled on Stellar Testnet
          </p>
          <Outcome result={settled} />
        </div>
      )}
      <Outcome error={error} />

      {pending.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
          No peer payment proposals are waiting for this device.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {pending.map((proposal) => {
            const approvals = approvalsByRequest.get(proposal.requestId)?.size ?? 0
            return (
              <li
                key={proposal.requestId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 p-4"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {proposal.kind === 'payroll' ? 'Batch payroll' : proposal.kind === 'big-payment' ? 'Big payment' : 'Spend'}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {proposal.threshold}-of-3 · {approvals}/{proposal.threshold} approved
                    </span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {proposal.totalXlm} XLM · {proposal.operations.length} recipient
                    {proposal.operations.length === 1 ? '' : 's'} · Seat {proposal.relayInitiatorSeat}
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                    Payload sha256:{proposal.payloadHash}
                  </p>
                </div>
                <ActionButton
                  onClick={() => {
                    setSettled(null)
                    setSelected(proposal)
                  }}
                  disabled={localSeat === null || !proposal.relayMembers?.includes(localSeat)}
                  variant="stone"
                >
                  <Eye aria-hidden />
                  {localSeat !== null && proposal.relayMembers?.includes(localSeat) ? 'Review & approve' : 'Not in quorum'}
                </ActionButton>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
