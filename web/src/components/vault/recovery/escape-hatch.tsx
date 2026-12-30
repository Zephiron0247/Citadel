'use client'

import { useId, useState } from 'react'
import { DoorOpen, ShieldAlert } from 'lucide-react'
import { fmtXlm, useAction } from '@/components/vault/hooks'
import { ActionButton, Field, inputClass, Outcome } from '@/components/vault/primitives'
import { citadel, type VaultState } from '@/lib/citadel-client'

const PHRASE = 'SWEEP'

export function EscapeHatchOp({ state }: { state: VaultState }) {
  const [preimage, setPreimage] = useState('')
  const [phrase, setPhrase] = useState('')
  const [ack, setAck] = useState(false)
  const addrId = useId()
  const phraseId = useId()
  const ackId = useId()
  const sweep = useAction(() => citadel.escapeHatch(preimage))
  const escaped = state.status === 'escaped'
  const ready = ack && phrase === PHRASE && preimage.length > 0

  return (
    <div className="flex flex-col gap-6">
      {state.escapeCommitment ? (
        <div className="inset-channel flex flex-col gap-2 rounded-2xl p-4">
          <span className="text-xs text-muted-foreground">On-chain commitment</span>
          <code className="font-mono text-xs break-all text-glow">sha256:{state.escapeCommitment}</code>
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-muted-foreground">
          This contract does not expose its escape commitment. The Soroban contract will verify the revealed preimage.
        </p>
      )}
      <div className="inset-channel flex flex-col gap-2 rounded-2xl p-4">
        <span className="text-xs text-muted-foreground">Safe destination fixed at setup</span>
        <code className="break-all font-mono text-xs">{state.safeAddress ?? 'Not exposed by this contract'}</code>
      </div>

      {escaped ? (
        sweep.result ? (
          <Outcome result={sweep.result} />
        ) : (
          <p className="text-sm text-muted-foreground">
            The escape hatch has already fired. Funds are at the safe address.
          </p>
        )
      ) : (
        <>
          <Field
            label="Reveal the Secret Recovery Preimage"
            htmlFor={addrId}
            hint="Enter the preimage you saved during setup. It is checked against the on-chain SHA-256 commitment; funds still go to the safe destination fixed at setup."
          >
            <input
              id={addrId}
              value={preimage}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setPreimage(e.target.value.trim())}
              className={`${inputClass} font-mono text-xs`}
            />
          </Field>

          <div className="flex flex-col gap-4 rounded-2xl border border-destructive/40 bg-destructive/5 p-4">
            <div className="flex items-start gap-3 text-sm">
              <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
              <p className="leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">This cannot be undone.</span> All{' '}
                {fmtXlm(state.balanceXlm)} XLM leaves the vault for good and the vault is retired.
              </p>
            </div>
            <label htmlFor={ackId} className="flex cursor-pointer items-start gap-3 text-sm">
              <input
                id={ackId}
                type="checkbox"
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
                className="mt-0.5 size-4 accent-[var(--destructive)]"
              />
              <span>I understand every signer is bypassed and the vault will be emptied.</span>
            </label>
            <Field label={`Type ${PHRASE} to confirm`} htmlFor={phraseId}>
              <input
                id={phraseId}
                value={phrase}
                autoComplete="off"
                onChange={(e) => setPhrase(e.target.value.toUpperCase())}
                placeholder={PHRASE}
                className={`${inputClass} max-w-48 font-mono tracking-widest`}
              />
            </Field>
          </div>

          <Outcome error={sweep.error} />

          <ActionButton
            variant="danger"
            onClick={() => sweep.run()}
            pending={sweep.pending}
            disabled={!ready}
            className="self-start"
          >
            {!sweep.pending && <DoorOpen aria-hidden />}
            {sweep.pending ? 'Hashing & sweeping…' : 'Fire the escape hatch'}
          </ActionButton>
        </>
      )}
    </div>
  )
}
