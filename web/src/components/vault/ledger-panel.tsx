'use client'

import { useState } from 'react'
import { ChevronDown, ScrollText } from 'lucide-react'
import { ExplorerLink } from '@/components/vault/primitives'
import { explorerContract, shortAddress, type TxResult, type VaultState } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

function Entry({ tx }: { tx: TxResult }) {
  const [open, setOpen] = useState(false)
  const ok = tx.status === 'success'
  const time = new Date(tx.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  return (
    <li className="group relative flex min-w-0 gap-3 pb-5 last:pb-0">
      <span aria-hidden className="absolute top-4 bottom-0 left-[5px] w-px bg-border group-last:hidden" />
      <span
        aria-hidden
        className={cn('relative mt-1.5 size-[11px] shrink-0 rounded-full border-2 border-background', ok ? 'bg-glow' : 'bg-destructive')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-medium">{tx.title}</p>
          <time className="shrink-0 font-mono text-[10px] text-muted-foreground">{time}</time>
        </div>
        <p className="break-words text-xs leading-relaxed text-muted-foreground">{tx.summary}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {!ok && <span className="text-[11px] font-medium text-destructive">Blocked · no funds moved</span>}
          {tx.hash && (
            <span className="font-mono text-[10px] text-muted-foreground">
              {shortAddress(tx.hash, 6, 4)}
              {tx.ledger ? ` · L${tx.ledger.toLocaleString()}` : ''}
            </span>
          )}
          {tx.explorerUrl && <ExplorerLink href={tx.explorerUrl}>StellarExpert</ExplorerLink>}
          {tx.details && (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground"
            >
              Details
              <ChevronDown aria-hidden className={cn('size-3 transition-transform', open && 'rotate-180')} />
            </button>
          )}
        </div>
        {open && tx.details && (
          <dl className="inset-channel mt-1 flex flex-col gap-1.5 rounded-xl p-3 text-[11px]">
            {Object.entries(tx.details).map(([k, v]) => (
              <div key={k} className="flex flex-col">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-mono break-words">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  )
}

export function LedgerPanel({ state, collapsible }: { state: VaultState; collapsible?: boolean }) {
  const [open, setOpen] = useState(true)
  const visible = !collapsible || open

  return (
    <aside
      aria-label="Transaction ledger"
      className="flex min-w-0 max-w-full flex-col gap-4 overflow-x-hidden rounded-3xl border border-border p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!collapsible}
          aria-expanded={collapsible ? open : undefined}
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 text-left disabled:cursor-default"
        >
          <ScrollText aria-hidden className="size-4 text-glow" />
          <h2 className="font-serif text-base font-semibold tracking-wide">Ledger</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
            {state.activity.length}
          </span>
          {collapsible && (
            <ChevronDown aria-hidden className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
          )}
        </button>
        <ExplorerLink href={explorerContract(state.contractId)}>Contract</ExplorerLink>
      </div>

      {visible &&
        (state.activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">Transactions will appear here as you use the vault.</p>
        ) : (
          <ol aria-live="polite" className="flex min-w-0 flex-col">
            {state.activity.map((tx) => (
              <Entry key={tx.id} tx={tx} />
            ))}
          </ol>
        ))}
    </aside>
  )
}
