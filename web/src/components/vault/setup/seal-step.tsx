'use client'

import { useId } from 'react'
import { RefreshCw } from 'lucide-react'
import { Field, inputClass, KeyValue } from '@/components/vault/primitives'
import {
  isStellarAccount,
  randomAccountId,
  type ContractSource,
  type Seat,
  type SignerMode,
} from '@/lib/citadel-client'

const SOURCE_LABEL: Record<ContractSource['kind'], string> = {
  'deploy-prototype': '1-Click Testnet deploy (prototype WASM)',
  'upload-wasm': 'Custom WASM upload',
  existing: 'Existing Testnet contract',
}

export function SealStep({
  mode,
  seats,
  source,
  safeAddress,
  recoveryPreimage,
  onSafeAddressChange,
}: {
  mode: SignerMode
  seats: [Seat, Seat, Seat]
  source: ContractSource
  safeAddress: string
  recoveryPreimage: string
  onSafeAddressChange: (v: string) => void
}) {
  const id = useId()
  const invalid = !isStellarAccount(safeAddress)

  if (source.kind === 'existing') {
    return (
      <div className="setup-step-content flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-serif text-xl font-semibold">Connect the existing vault.</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            The contract’s safe destination, escape commitment, spending rules and freeze state are not exposed by its
            public ABI. This app can read its keyset, nonce and live XLM balance.
          </p>
        </div>
        <div className="inset-channel flex flex-col gap-2 rounded-2xl p-4">
          <span className="text-xs text-muted-foreground">Testnet contract</span>
          <code className="break-all font-mono text-xs">{source.contractId}</code>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          The contract will verify any revealed Secret Recovery Preimage against its own SHA-256 hash and send funds only
          to the Safe Destination Address fixed at construction.
        </p>
      </div>
    )
  }

  return (
    <div className="setup-step-content flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-serif text-xl font-semibold">Set your safe destination, then seal.</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          The destination is fixed at setup. Save the separate Secret Recovery Preimage; only its SHA-256 hash is
          stored on-chain.
        </p>
      </div>

      <Field
        label="Safe destination address"
        htmlFor={id}
        hint={invalid ? 'Enter a valid Stellar account (G…, 56 characters).' : 'The committed destination for an escape-hatch sweep.'}
      >
        <div className="flex gap-2">
          <input
            id={id}
            value={safeAddress}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={invalid || undefined}
            onChange={(e) => onSafeAddressChange(e.target.value.toUpperCase())}
            className={`${inputClass} font-mono text-xs`}
          />
          <button
            type="button"
            onClick={() => onSafeAddressChange(randomAccountId())}
            className="carved inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:text-glow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <RefreshCw aria-hidden className="size-4" />
            <span className="sr-only">Generate a new test address</span>
          </button>
        </div>
      </Field>

      <div className="setup-seal-secret flex flex-col gap-2 rounded-2xl border border-glow/40 bg-glow/5 p-4">
        <span className="text-xs font-medium text-glow">Secret Recovery Preimage · save this now</span>
        <code className="break-all font-mono text-xs leading-relaxed text-foreground">{recoveryPreimage}</code>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Enter this preimage in Escape Hatch to authorize a sweep to the safe destination above.
        </p>
      </div>

      <div className="setup-seal-summary inset-channel rounded-2xl p-5">
        <KeyValue
          items={[
            ['Network', 'Stellar Testnet'],
            ['Signers', mode === 'solo' ? 'Solo · 3 isolated virtual signers' : '3-Device Vault'],
            ...seats.map((s): [string, React.ReactNode] => [`Seat ${s.index}`, `${s.deviceName} · ${s.shareFingerprint}`]),
            ['Contract', SOURCE_LABEL[source.kind]],
            ['Policy', '2-of-3 pay() ≤ 20 XLM/day · 3-of-3 may authorize direct transfers'],
          ]}
        />
      </div>
    </div>
  )
}
