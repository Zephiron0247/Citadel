'use client'

import { useState } from 'react'
import { DoorOpen, KeyRound, Timer, Zap } from 'lucide-react'
import { HowItWorks, OpNav, Pane } from '@/components/vault/primitives'
import { EscapeHatchOp } from '@/components/vault/recovery/escape-hatch'
import { InstantRotateOp, KeysetOp, RotationOp } from '@/components/vault/recovery/recovery-ops'
import type { VaultState } from '@/lib/citadel-client'

const OPS = [
  { id: 'keyset', label: 'Next Keyset', meta: 'Prepare shares', icon: KeyRound },
  { id: 'rotation', label: '48h Rotation', meta: '2-of-3 · vetoable', icon: Timer },
  { id: 'instant', label: 'Instant Rotate', meta: '3-of-3', icon: Zap },
  { id: 'escape', label: 'Escape Hatch', meta: 'Hash-only sweep', icon: DoorOpen },
] as const

type OpId = (typeof OPS)[number]['id']

export function RecoveryWorkspace({ state }: { state: VaultState }) {
  const [op, setOp] = useState<OpId>('keyset')

  return (
    <div className="flex flex-col gap-5">
      {state.mode === 'multi-device' && (
        <p className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
          Distributed keyset generation, one-member veto, and the escape hatch are available. The 48-hour and instant
          rotation transaction coordinators are currently available in Solo Mode only.
        </p>
      )}
      <HowItWorks
        steps={[
          'Lost a device or worried about one? First generate a fresh set of key shares — the old ones stay active for now.',
          'Two keepers can propose switching to the new keyset. It waits 48 hours, and any single keeper can veto.',
          'If all three keepers agree, the switch happens instantly.',
          'If every signer is gone, reveal the Secret Recovery Preimage to sweep funds to the safe destination fixed at setup.',
        ]}
      />
      <div className="grid gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <OpNav label="Recovery operations" items={[...OPS]} value={op} onChange={setOp} />
        <div className="carved light-card min-w-0 rounded-3xl p-5 sm:p-7 lg:p-8">
          {op === 'keyset' && (
            <Pane
              kicker="Distributed keygen"
              title="Generate next keyset"
              description="Each seat creates a fresh share of a brand-new ML-DSA-44 key. No device ever sees the whole key."
            >
              <KeysetOp state={state} />
            </Pane>
          )}
          {op === 'rotation' && (
            <Pane
              kicker="2-of-3 · 48h timelock"
              title="Propose rotation"
              description="A slow, safe switch to the new keyset. If an attacker controls two seats, the honest third can still say no."
            >
              <RotationOp state={state} />
            </Pane>
          )}
          {op === 'instant' && (
            <Pane
              kicker="3-of-3"
              title="Instant rotate"
              description="When all three keepers agree, there is no one to protect against — rotate immediately."
            >
              <InstantRotateOp state={state} />
            </Pane>
          )}
          {op === 'escape' && (
            <Pane
              kicker="Last resort"
              title="Hash-only escape hatch"
              description="No signatures needed. Reveal the Secret Recovery Preimage; if its SHA-256 matches the on-chain commitment, funds sweep to the safe destination fixed at setup."
            >
              <EscapeHatchOp state={state} />
            </Pane>
          )}
        </div>
      </div>
    </div>
  )
}
