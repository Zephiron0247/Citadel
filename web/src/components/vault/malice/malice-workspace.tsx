'use client'

import { useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { errorMessage } from '@/components/vault/hooks'
import { ATTACKS, AttackArena } from '@/components/vault/malice/attack-arena'
import { AttackReport } from '@/components/vault/malice/attack-report'
import { EmergencyFreeze } from '@/components/vault/malice/emergency-freeze'
import { ActionButton, HowItWorks, Outcome } from '@/components/vault/primitives'
import { ATTACK_TITLES, citadel, type AttackId, type AttackOutcome, type VaultState } from '@/lib/citadel-client'

export function MaliceWorkspace({ state }: { state: VaultState }) {
  const [armed, setArmed] = useState(false)
  const [firing, setFiring] = useState<AttackId | null>(null)
  const [runningAll, setRunningAll] = useState(false)
  const [selected, setSelected] = useState<AttackId | null>(null)
  const [outcomes, setOutcomes] = useState<Partial<Record<AttackId, AttackOutcome>>>({})
  const [impactKey, setImpactKey] = useState(0)
  const [error, setError] = useState<string | null>(null)
  async function fire(id: AttackId, preserveError = false): Promise<string | null> {
    setFiring(id)
    setSelected(id)
    setOutcomes((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
    if (!preserveError) setError(null)
    try {
      const outcome = await citadel.simulateAttack(id)
      setOutcomes((o) => ({ ...o, [id]: outcome }))
      setImpactKey((k) => k + 1)
      return null
    } catch (e) {
      const message = errorMessage(e)
      setError(message)
      return message
    } finally {
      setFiring(null)
    }
  }

  async function launchAll() {
    setRunningAll(true)
    setOutcomes({})
    setSelected(null)
    setError(null)
    try {
      const failures: string[] = []
      for (const attack of ATTACKS) {
        const failure = await fire(attack.id, true)
        if (failure) failures.push(`${ATTACK_TITLES[attack.id]}: ${failure}`)
      }
      if (failures.length) setError(`Some local checks could not complete: ${failures.join(' · ')}`)
    } finally {
      setRunningAll(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <HowItWorks
        steps={[
          'Each check runs in this browser using local fixture data; no Soroban RPC is contacted and no transaction is built or broadcast.',
          'WASM threshold signing creates real ML-DSA-44 signatures when local Solo signer shares are available. Noble independently verifies the signatures.',
          'Local invariant checks cover expiry, the 20 XLM/day pay() cap, the 2-of-3 call allowlist, direct-transfer authorization, distinct 3-of-3 seats, and member-action nonce replay.',
          'Checks that need signer shares are marked clearly. Policy-only checks remain available in read-only mode.',
          'Below, any single keeper can pause 2-of-3 payments for 24 hours; 3-of-3 and the escape hatch stay available.',
        ]}
      />

      <div className="carved light-card @container rounded-3xl p-5 sm:p-7 lg:p-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="flex max-w-lg flex-col gap-2">
            <p className="text-[11px] font-medium tracking-[0.22em] text-muted-foreground uppercase">
              Local WASM &amp; invariant verification
            </p>
            <h2 className="font-serif text-2xl font-semibold tracking-tight">Defensive self-checks</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Checks use local WASM signatures and policy fixtures only. They do not execute the Soroban contract or
              contact the network; no funds move and nothing is broadcast.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              pending={runningAll}
              disabled={!!firing}
              onClick={launchAll}
            >
              Launch all 8
            </ActionButton>
            {Object.keys(outcomes).length > 0 && !runningAll && (
              <ActionButton
                variant="ghost"
                disabled={!!firing || runningAll}
                onClick={() => {
                  setOutcomes({})
                  setSelected(null)
                  setImpactKey(0)
                  setError(null)
                }}
              >
                <RotateCcw aria-hidden />
                Reset
              </ActionButton>
            )}
          </div>
        </div>

        <div className="grid items-center gap-8 @3xl:grid-cols-[minmax(0,1fr)_18rem]">
          <AttackArena
            armed={armed}
            onToggleArmed={() => setArmed((a) => !a)}
            firing={firing}
            busy={!!firing || runningAll}
            outcomes={outcomes}
            impactKey={impactKey}
            onFire={fire}
          />
          <div className="flex flex-col gap-3">
            <AttackReport selected={selected} firing={firing} outcomes={outcomes} />
            <Outcome error={error} />
          </div>
        </div>
      </div>

      <div className="carved light-card rounded-3xl p-5 sm:p-7 lg:p-8">
        <EmergencyFreeze state={state} />
      </div>
    </div>
  )
}
