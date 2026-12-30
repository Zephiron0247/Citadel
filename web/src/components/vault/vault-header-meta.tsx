'use client'

import { LogOut } from 'lucide-react'
import { useVaultState } from '@/components/vault/hooks'
import { citadel, explorerContract, shortAddress } from '@/lib/citadel-client'

export function VaultHeaderMeta() {
  const state = useVaultState()
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <span className="hidden items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground sm:inline-flex">
        <span className="size-1.5 rounded-full bg-glow" aria-hidden />
        Testnet
      </span>
      {state && (
        <>
          <a
            href={explorerContract(state.contractId)}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden font-mono text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline md:inline"
          >
            {shortAddress(state.contractId, 4, 4)}
            <span className="sr-only"> on StellarExpert (opens in a new tab)</span>
          </a>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Leave this vault and start a new setup? The simulated vault state will be cleared.'))
                citadel.reset()
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <LogOut aria-hidden className="size-3.5" />
            <span className="hidden sm:inline">New vault</span>
            <span className="sr-only sm:hidden">Start a new vault</span>
          </button>
        </>
      )}
    </div>
  )
}
