import { DoorOpen, ScrollText, ScanEye } from 'lucide-react'
import { EscapeHatchVisual, ReceiptsVisual, SignWhatYouSeeVisual } from '@/components/home/novelty-visuals'
import { cn } from '@/lib/utils'

const NOVELTIES = [
  {
    icon: DoorOpen,
    name: 'Hash-Only Escape Hatch',
    headline: 'A secret exit that needs no keys at all.',
    body: 'At setup, you commit to a fixed safe destination address and a separate Secret Recovery Preimage. The vault stores the SHA-256 hash of that preimage. If every signer is ever lost or compromised, revealing the preimage authorizes a sweep to the pre-committed address.',
    points: ['Nothing to sign, nothing to steal', 'Destination fixed at setup', 'Quantum-resistant by construction'],
    Visual: EscapeHatchVisual,
  },
  {
    icon: ScrollText,
    name: 'On-Chain Anchored Receipts',
    headline: 'Every approval, provable forever. Still one signature.',
    body: 'Each keeper’s approval is recorded, hashed together and anchored on-chain alongside the payment. Auditors can later re-check exactly who approved what — while the ledger only ever pays for a single signature.',
    points: ['Who approved, and when', 'Independently re-verifiable', '1 signature, not 3'],
    Visual: ReceiptsVisual,
  },
  {
    icon: ScanEye,
    name: 'Zero-Trust Signers',
    headline: 'Sign what you see, never what you’re told.',
    body: 'Signers never trust the app that asks them to sign. Each one decodes the raw transaction itself and shows plain facts — amount, destination, expiry — before approving. A one-time session nonce means a captured approval can never be replayed.',
    points: ['Independent XDR decode', 'Tampered payloads refused', 'Session replay guard'],
    Visual: SignWhatYouSeeVisual,
  },
]

export function Novelties() {
  return (
    <section id="defenses" className="scroll-mt-16 border-t border-border/60">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <header className="mb-16 flex max-w-2xl flex-col gap-4">
          <p className="text-xs font-medium tracking-[0.25em] text-glow uppercase">What’s new here</p>
          <h2 className="font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Three defenses you won’t find in another wallet.
          </h2>
          <p className="text-lg leading-relaxed text-pretty text-muted-foreground">
            Try them below — each one is live, not a screenshot.
          </p>
        </header>

        <div className="flex flex-col gap-20 lg:gap-28">
          {NOVELTIES.map((n, i) => (
            <article
              key={n.name}
              className={cn(
                'grid items-center gap-10 lg:grid-cols-2 lg:gap-20',
                i % 2 === 1 && 'lg:[&>*:first-child]:order-2',
              )}
            >
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-3">
                  <span className="carved hex-clip inline-flex size-11 items-center justify-center">
                    <n.icon aria-hidden className="size-5 text-glow" />
                  </span>
                  <span className="text-sm font-medium tracking-wide">{n.name}</span>
                </div>
                <h3 className="font-serif text-2xl leading-snug font-semibold text-balance sm:text-3xl">{n.headline}</h3>
                <p className="max-w-xl text-base leading-relaxed text-pretty text-muted-foreground">{n.body}</p>
                <ul className="flex flex-wrap gap-2">
                  {n.points.map((p) => (
                    <li key={p} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="carved rounded-[1.75rem] p-5 sm:p-7">
                <n.Visual />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
