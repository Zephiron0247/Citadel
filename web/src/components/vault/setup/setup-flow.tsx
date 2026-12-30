'use client'

import { useState } from 'react'
import { ArrowLeft, ArrowRight, Castle } from 'lucide-react'
import { Emblem } from '@/components/brand'
import { useAction } from '@/components/vault/hooks'
import { ActionButton, Outcome } from '@/components/vault/primitives'
import { ContractStep } from '@/components/vault/setup/contract-step'
import { ModeStep } from '@/components/vault/setup/mode-step'
import { SealStep } from '@/components/vault/setup/seal-step'
import {
  citadel,
  randomRecoveryPreimage,
  type ContractSource,
  type PairingRoom,
  type Seat,
  type SeatIndex,
  type SignerMode,
} from '@/lib/citadel-client'
import type { DistributedKeyMaterial } from '@/lib/distributed-signer'
import { cn } from '@/lib/utils'

const STEPS = ['Signers', 'Contract', 'Seal'] as const

export function SetupFlow() {
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<SignerMode>('solo')
  const [seats, setSeats] = useState<[Seat, Seat, Seat] | null>(() => citadel.createVirtualSeats())
  const [distributedSeats, setDistributedSeats] = useState<[Seat, Seat, Seat] | null>(null)
  const [source, setSource] = useState<ContractSource | null>({ kind: 'deploy-prototype' })
  const [safeAddress, setSafeAddress] = useState('')
  const [recoveryPreimage] = useState(() => randomRecoveryPreimage())
  const [pairingRoom, setPairingRoom] = useState<PairingRoom | null>(null)
  const [pairingKeys, setPairingKeys] = useState<DistributedKeyMaterial | null>(null)
  const [pairingBusy, setPairingBusy] = useState(false)
  const [pairingError, setPairingError] = useState<string | null>(null)

  const deploy = useAction(async () => {
    if (!seats || !source) throw new Error('Finish the earlier steps first.')
    return citadel.deployVault({
      mode,
      source,
      seats,
      safeAddress: safeAddress.trim(),
      recoveryPreimage,
      distributedKeys: pairingKeys ?? undefined,
    })
  })
  const connectPaired = useAction(async () => {
    if (!seats) throw new Error('Complete distributed keygen first.')
    return citadel.awaitPairingVault(seats)
  })

  const canNext = step === 0 ? !!seats : step === 1 ? !!source : true
  const createRoom = async () => {
    setPairingBusy(true)
    setPairingError(null)
    try {
      const room = await citadel.createPairingRoom(citadel.localDevice())
      setPairingRoom(room)
      setSeats(null)
      setDistributedSeats(null)
      setPairingKeys(null)
    } catch (error) {
      setPairingError(error instanceof Error ? error.message : String(error))
    } finally {
      setPairingBusy(false)
    }
  }
  const joinRoom = async (code: string, seatIndex: SeatIndex) => {
    setPairingBusy(true)
    setPairingError(null)
    try {
      const room = await citadel.joinPairingRoom(code || window.location.href, citadel.localDevice(), seatIndex)
      setPairingRoom(room)
      setSeats(null)
      setDistributedSeats(null)
      setPairingKeys(null)
    } catch (error) {
      setPairingError(error instanceof Error ? error.message : String(error))
    } finally {
      setPairingBusy(false)
    }
  }
  const generatePairingKeys = async () => {
    setPairingBusy(true)
    setPairingError(null)
    try {
      const result = await citadel.generatePairingKeys()
      setPairingKeys(result.keys)
      setDistributedSeats(result.seats)
      setSeats(result.seats)
    } catch (error) {
      setPairingError(error instanceof Error ? error.message : String(error))
    } finally {
      setPairingBusy(false)
    }
  }

  return (
    <div className="setup-fit mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-10 sm:px-6 md:py-16 lg:max-w-4xl">
      <header className="setup-fit-header flex flex-col items-center gap-5 text-center">
        <div className="relative">
          <div aria-hidden className="absolute inset-0 animate-glow-pulse rounded-full bg-glow/20 blur-2xl" />
          <Emblem priority className="setup-fit-emblem relative w-16" />
        </div>
        <div className="setup-fit-heading flex flex-col gap-2">
          <h1 className="setup-fit-title font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Raise your Citadel
          </h1>
          <p className="setup-fit-subtitle text-pretty text-muted-foreground">
            Three short steps on Stellar Testnet — no real funds. A browser-generated fee-payer key covers gas and
            Friendbot funding only; it cannot authorize vault actions.
          </p>
        </div>
        <ol className="setup-fit-progress flex items-center gap-2" aria-label="Setup progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-2">
              <button
                type="button"
                disabled={i > step}
                onClick={() => setStep(i)}
                aria-current={i === step ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-xs font-medium transition-colors disabled:cursor-default',
                  i === step ? 'carved text-foreground' : i < step ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'hex-clip flex size-6 items-center justify-center font-mono text-[11px]',
                    i <= step ? 'bg-glow text-primary-foreground' : 'bg-foreground/10',
                  )}
                >
                  {i + 1}
                </span>
                {label}
              </button>
              {i < STEPS.length - 1 && <span aria-hidden className="h-px w-5 bg-border sm:w-10" />}
            </li>
          ))}
        </ol>
      </header>

      <div className="setup-fit-card carved light-card rounded-[2rem] p-5 sm:p-8">
        {step === 0 && (
          <ModeStep
            mode={mode}
            onModeChange={(m) => {
              setMode(m)
              setSeats(m === 'solo' ? citadel.createVirtualSeats() : distributedSeats)
            }}
            seats={seats}
            pairingRoom={pairingRoom}
            pairingBusy={pairingBusy}
            pairingReady={!!pairingKeys}
            pairingError={pairingError}
            onCreateRoom={createRoom}
            onJoinRoom={joinRoom}
            onGenerateKeys={generatePairingKeys}
          />
        )}
        {step === 1 && <ContractStep value={source} onChange={setSource} />}
        {step === 2 && seats && source &&
          (mode === 'multi-device' && pairingKeys?.seatIndex !== 0 ? (
            <div className="setup-step-content flex flex-col gap-4">
              <h2 className="font-serif text-xl font-semibold">Waiting for Seat 0 to seal the vault.</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Your device keeps only its own signer share. Seat 0 selects the contract and safe destination, deploys
                the group keys, then sends the contract reference through this encrypted room.
              </p>
            </div>
          ) : (
            <SealStep
              mode={mode}
              seats={seats}
              source={source}
              safeAddress={safeAddress}
              recoveryPreimage={recoveryPreimage}
              onSafeAddressChange={setSafeAddress}
            />
          ))}

        <div className="setup-fit-card-footer mt-8 flex flex-col gap-4 border-t border-border/70 pt-6">
          {step === 2 && <Outcome error={deploy.error ?? connectPaired.error} />}
          <div className="flex items-center justify-between gap-3">
            {step === 0 ? (
              <a
                href="/"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-full px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <ArrowLeft aria-hidden className="size-4" />
                Home
              </a>
            ) : (
              <ActionButton variant="ghost" onClick={() => setStep((s) => s - 1)} className="px-2">
                <ArrowLeft aria-hidden />
                Back
              </ActionButton>
            )}
            {step < 2 ? (
              <ActionButton onClick={() => setStep((s) => s + 1)} disabled={!canNext}>
                Continue
                <ArrowRight aria-hidden />
              </ActionButton>
            ) : (
              mode === 'multi-device' && pairingKeys && pairingKeys.seatIndex !== 0 ? (
                <ActionButton onClick={() => connectPaired.run()} pending={connectPaired.pending}>
                  {connectPaired.pending ? 'Waiting for Seat 0…' : 'Connect after Seat 0 seals'}
                </ActionButton>
              ) : (
                <ActionButton onClick={() => deploy.run()} pending={deploy.pending}>
                  {!deploy.pending && <Castle aria-hidden />}
                  {deploy.pending
                    ? source?.kind === 'existing'
                      ? 'Connecting to Testnet…'
                      : 'Sealing on Testnet…'
                    : source?.kind === 'existing'
                      ? 'Connect vault'
                      : 'Seal the vault'}
                </ActionButton>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
