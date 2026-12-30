'use client'

import { useId, useState } from 'react'
import { AlertTriangle, FileUp, Link2, Rocket } from 'lucide-react'
import { Field, inputClass, Outcome } from '@/components/vault/primitives'
import { OptionTile } from '@/components/vault/setup/option-tile'
import { isContractId, type ContractSource } from '@/lib/citadel-client'

type Kind = ContractSource['kind']

export function ContractStep({
  value,
  onChange,
}: {
  value: ContractSource | null
  onChange: (v: ContractSource | null) => void
}) {
  const [kind, setKind] = useState<Kind>(value?.kind ?? 'deploy-prototype')
  const [contractId, setContractId] = useState(value?.kind === 'existing' ? value.contractId : '')
  const [file, setFile] = useState<{ name: string; size: number } | null>(
    value?.kind === 'upload-wasm' ? { name: value.fileName, size: value.bytes.length } : null,
  )
  const [fileError, setFileError] = useState<string | null>(null)
  const idField = useId()
  const fileField = useId()

  function choose(k: Kind) {
    setKind(k)
    if (k === 'deploy-prototype') onChange({ kind: k })
    else if (k === 'existing') onChange(isContractId(contractId) ? { kind: k, contractId: contractId.trim() } : null)
    else onChange(null)
    if (k !== 'upload-wasm') {
      setFile(null)
      setFileError(null)
    }
  }

  async function onFile(f: File | undefined) {
    setFileError(null)
    if (!f) return
    const bytes = new Uint8Array(await f.arrayBuffer())
    const isWasm = bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6d
    if (!isWasm) {
      setFile(null)
      onChange(null)
      setFileError('That file is not a WebAssembly module — it’s missing the \\0asm header.')
      return
    }
    setFile({ name: f.name, size: f.size })
    onChange({ kind: 'upload-wasm', fileName: f.name, bytes })
  }

  const idInvalid = contractId.length > 0 && !isContractId(contractId)

  return (
    <div className="setup-step-content flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="font-serif text-xl font-semibold">Which contract guards the vault?</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          The Soroban contract enforces the thresholds, daily cap, freeze and escape hatch.
        </p>
      </div>

      <div role="radiogroup" aria-label="Contract source" className="setup-option-grid grid gap-3 md:grid-cols-3">
        <OptionTile
          selected={kind === 'deploy-prototype'}
          onSelect={() => choose('deploy-prototype')}
          icon={Rocket}
          title="1-Click Deploy"
          badge="Recommended"
          description="Deploy the Citadel prototype WASM to Testnet."
        />
        <OptionTile
          selected={kind === 'upload-wasm'}
          onSelect={() => choose('upload-wasm')}
          icon={FileUp}
          title="Upload .wasm"
          description="Deploy your own build of the Citadel contract."
        />
        <OptionTile
          selected={kind === 'existing'}
          onSelect={() => choose('existing')}
          icon={Link2}
          title="Existing contract"
          description="Connect a Citadel contract already on Testnet."
        />
      </div>

      {kind === 'deploy-prototype' && (
        <div className="setup-warning flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p className="leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">Unaudited prototype.</span> This contract has not been
            security-audited. Use it on Testnet only, never with real funds.
          </p>
        </div>
      )}

      {kind === 'upload-wasm' && (
        <Field label="Contract WASM file" htmlFor={fileField} hint="Must be a compiled Soroban contract (.wasm).">
          <label
            htmlFor={fileField}
            className="setup-contract-upload inset-channel flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm transition-colors hover:border-glow/50 focus-within:border-glow/60"
          >
            <FileUp aria-hidden className="size-5 text-glow" />
            {file ? (
              <span>
                <span className="font-mono">{file.name}</span>{' '}
                <span className="text-muted-foreground">· {(file.size / 1024).toFixed(1)} KB · valid WASM</span>
              </span>
            ) : (
              <span className="text-muted-foreground">Choose a .wasm file</span>
            )}
            <input
              id={fileField}
              type="file"
              accept=".wasm,application/wasm"
              className="sr-only"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          <Outcome error={fileError} />
        </Field>
      )}

      {kind === 'existing' && (
        <Field
          label="Contract ID"
          htmlFor={idField}
          hint={idInvalid ? 'Contract IDs start with “C” and are 56 characters long.' : 'Starts with C… (56 characters).'}
        >
          <input
            id={idField}
            value={contractId}
            aria-invalid={idInvalid || undefined}
            spellCheck={false}
            autoComplete="off"
            placeholder="CA…"
            onChange={(e) => {
              const v = e.target.value.toUpperCase()
              setContractId(v)
              onChange(isContractId(v) ? { kind: 'existing', contractId: v.trim() } : null)
            }}
            className={`${inputClass} font-mono`}
          />
        </Field>
      )}
    </div>
  )
}
