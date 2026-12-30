'use client'

import { useId, useState } from 'react'
import { Plus, ScanEye, Shuffle, Trash2 } from 'lucide-react'
import { fmtXlm, useAction } from '@/components/vault/hooks'
import { ActionButton, Field, inputClass, Outcome } from '@/components/vault/primitives'
import { SignWhatYouSee } from '@/components/vault/payments/sign-what-you-see'
import {
  citadel,
  randomAccountId,
  type DecodedTransaction,
  type PaymentKind,
  type TxResult,
  type VaultState,
} from '@/lib/citadel-client'

type Line = { destination: string; amount: string }

const DEFAULT_LINES: Record<PaymentKind, () => Line[]> = {
  spend: () => [{ destination: '', amount: '5' }],
  payroll: () => [
    { destination: '', amount: '4' },
    { destination: '', amount: '3.5' },
    { destination: '', amount: '2' },
  ],
  'big-payment': () => [{ destination: '', amount: '250' }],
}

export function PaymentComposer({ kind, state }: { kind: PaymentKind; state: VaultState }) {
  const [lines, setLines] = useState<Line[]>(DEFAULT_LINES[kind])
  const [memo, setMemo] = useState('')
  const [decoded, setDecoded] = useState<DecodedTransaction | null>(null)
  const [settled, setSettled] = useState<TxResult | null>(null)
  const baseId = useId()

  const prepare = useAction(async () => {
    const tx = await citadel.preparePayment({
      kind,
      memo,
      lines: lines.map((l) => ({ destination: l.destination, amount: Number(l.amount) })),
    })
    setDecoded(tx)
    return tx
  })

  const total = lines.reduce((a, l) => a + (Number(l.amount) || 0), 0)
  const capLeft =
    state.dailyCapXlm !== null && state.spentTodayXlm !== null
      ? Math.max(0, state.dailyCapXlm - state.spentTodayXlm)
      : null
  const multi = kind === 'payroll'

  if (settled)
    return (
      <div className="flex flex-col gap-4">
        <Outcome result={settled} />
        <ActionButton
          variant="stone"
          className="self-start"
          onClick={() => {
            setSettled(null)
            setLines(DEFAULT_LINES[kind])
            setMemo('')
          }}
        >
          New {kind === 'payroll' ? 'payroll' : 'payment'}
        </ActionButton>
      </div>
    )

  if (decoded)
    return (
      <SignWhatYouSee
        tx={decoded}
        state={state}
        onCancel={() => setDecoded(null)}
        onSettled={(r) => {
          setDecoded(null)
          setSettled(r)
        }}
      />
    )

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault()
        prepare.run()
      }}
    >
      <div className="flex flex-col gap-3">
        {lines.map((line, i) => (
          <div key={i} className="grid grid-cols-[1fr_7rem] items-end gap-2 sm:grid-cols-[1fr_8rem_auto]">
            <Field label={multi ? `Recipient ${i + 1}` : 'Destination'} htmlFor={`${baseId}-d${i}`}>
              <div className="relative">
                <input
                  id={`${baseId}-d${i}`}
                  value={line.destination}
                  onChange={(e) => update(i, { destination: e.target.value.toUpperCase() })}
                  placeholder="G…"
                  spellCheck={false}
                  autoComplete="off"
                  className={`${inputClass} pr-11 font-mono text-xs`}
                />
                <button
                  type="button"
                  onClick={() => update(i, { destination: randomAccountId() })}
                  className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-glow"
                >
                  <Shuffle aria-hidden className="size-3.5" />
                  <span className="sr-only">Fill a sample testnet address</span>
                </button>
              </div>
            </Field>
            <Field label="XLM" htmlFor={`${baseId}-a${i}`}>
              <input
                id={`${baseId}-a${i}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={line.amount}
                onChange={(e) => update(i, { amount: e.target.value })}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </Field>
            {multi && (
              <button
                type="button"
                disabled={lines.length <= 1}
                onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                className="col-span-2 inline-flex h-11 items-center justify-center gap-1.5 rounded-xl text-xs text-muted-foreground hover:enabled:text-destructive disabled:opacity-30 sm:col-span-1 sm:w-11"
              >
                <Trash2 aria-hidden className="size-4" />
                <span className="sm:sr-only">Remove recipient {i + 1}</span>
              </button>
            )}
          </div>
        ))}
        {multi && lines.length < 8 && (
          <button
            type="button"
            onClick={() => setLines((ls) => [...ls, { destination: '', amount: '1' }])}
            className="inline-flex items-center gap-1.5 self-start rounded-full px-2 py-1 text-xs font-medium text-glow hover:underline"
          >
            <Plus aria-hidden className="size-3.5" />
            Add recipient
          </button>
        )}
      </div>

      <Field label="Memo (optional)" htmlFor={`${baseId}-memo`}>
        <input
          id={`${baseId}-memo`}
          value={memo}
          maxLength={28}
          onChange={(e) => setMemo(e.target.value)}
          placeholder={kind === 'payroll' ? 'December contributors' : 'Invoice #1042'}
          className={inputClass}
        />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/70 px-4 py-3 text-sm">
        <span className="text-muted-foreground">
          Total <span className="font-mono text-foreground tabular-nums">{fmtXlm(total)} XLM</span>
        </span>
        {kind === 'big-payment' ? (
          <span className="text-xs text-muted-foreground">No daily cap · all 3 seats must approve</span>
        ) : (
          <span
            className={capLeft !== null && total > capLeft ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}
          >
            {capLeft === null
              ? '2-of-3 cap enforced on-chain · remaining usage unavailable'
              : `${fmtXlm(capLeft)} XLM of today’s 2-of-3 cap left`}
          </span>
        )}
      </div>

      <Outcome error={prepare.error} />

      {state.mode === 'multi-device' && (
        <p className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
          The decoded payment proposal is encrypted to the signer room. Selected devices review the same XDR and sign
          the same Soroban authorization payload before the initiating device submits it.
        </p>
      )}
      <ActionButton type="submit" pending={prepare.pending} className="self-start">
        {!prepare.pending && <ScanEye aria-hidden />}
        {prepare.pending ? 'Building transaction…' : 'Review & decode'}
      </ActionButton>
    </form>
  )
}
