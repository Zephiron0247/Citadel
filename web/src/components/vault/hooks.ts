'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { citadel, CitadelError } from '@/lib/citadel-client'

export function useVaultState() {
  return useSyncExternalStore(citadel.subscribe, citadel.getState, () => null)
}

/** Ticks once per second and returns the vault clock (which the testnet sim can fast-forward). */
export function useVaultClock() {
  const [now, setNow] = useState(() => citadel.now())
  useEffect(() => {
    const id = setInterval(() => setNow(citadel.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const state = useVaultState()
  return Math.max(now, state?.now ?? 0)
}

export function errorMessage(e: unknown) {
  if (e instanceof CitadelError) return e.message
  if (e instanceof Error) return e.message
  return 'Something went wrong.'
}

/** Runs a client call while tracking pending / result / error for inline feedback. */
export function useAction<TArgs extends unknown[], TResult>(fn: (...args: TArgs) => Promise<TResult>) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<TResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(
    async (...args: TArgs) => {
      setPending(true)
      setError(null)
      try {
        const r = await fn(...args)
        setResult(r)
        return r
      } catch (e) {
        setError(errorMessage(e))
        setResult(null)
        return null
      } finally {
        setPending(false)
      }
    },
    [fn],
  )

  const reset = useCallback(() => {
    setResult(null)
    setError(null)
  }, [])

  return { run, pending, result, error, reset }
}

export function formatDuration(ms: number) {
  if (ms <= 0) return '0s'
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`
  return `${sec}s`
}

export const fmtXlm = (n: number) =>
  n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })
