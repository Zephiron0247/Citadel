'use client'

import { useState } from 'react'
import { Coins, LifeBuoy, Swords } from 'lucide-react'
import { LedgerPanel } from '@/components/vault/ledger-panel'
import { MaliceWorkspace } from '@/components/vault/malice/malice-workspace'
import { PaymentsWorkspace } from '@/components/vault/payments/payments-workspace'
import { RecoveryWorkspace } from '@/components/vault/recovery/recovery-workspace'
import { StatusStrip } from '@/components/vault/status-strip'
import type { VaultState } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

const TABS = [
  { id: 'payments', label: 'Payments & Audit', short: 'Payments', icon: Coins },
  { id: 'malice', label: 'Malice & Defense', short: 'Defense', icon: Swords },
  { id: 'recovery', label: 'Recovery & Emergency', short: 'Recovery', icon: LifeBuoy },
] as const

type TabId = (typeof TABS)[number]['id']

export function Workspace({ state }: { state: VaultState }) {
  const [tab, setTab] = useState<TabId>('payments')

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 md:py-8 lg:px-8">
      <StatusStrip state={state} />

      <div
        role="tablist"
        aria-label="Vault workspaces"
        className="inset-channel grid grid-cols-3 gap-1 self-stretch rounded-full p-1 sm:self-start"
      >
        {TABS.map((t) => {
          const active = t.id === tab
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={active}
              aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={cn(
                'inline-flex h-10 items-center justify-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5',
                active ? 'carved text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <t.icon aria-hidden className={cn('size-4 shrink-0', active && 'text-glow')} />
              <span className="hidden md:inline">{t.label}</span>
              <span className="md:hidden">{t.short}</span>
            </button>
          )
        })}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="min-w-0">
          {tab === 'payments' && <PaymentsWorkspace state={state} />}
          {tab === 'malice' && <MaliceWorkspace state={state} />}
          {tab === 'recovery' && <RecoveryWorkspace state={state} />}
        </div>

        <div className="hidden xl:sticky xl:top-24 xl:block xl:max-h-[calc(100dvh-7rem)] xl:overflow-y-auto">
          <LedgerPanel state={state} />
        </div>
        <div className="xl:hidden">
          <LedgerPanel state={state} collapsible />
        </div>
      </div>
    </div>
  )
}
