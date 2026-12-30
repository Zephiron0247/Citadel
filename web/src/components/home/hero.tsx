import { ArrowRight, Play } from 'lucide-react'
import { Emblem } from '@/components/brand'

const SEATS = [
  { label: 'Seat 0', note: 'Laptop', angle: -90 },
  { label: 'Seat 1', note: 'Phone', angle: 30 },
  { label: 'Seat 2', note: 'Hardware', angle: 150 },
]

function OrbitingEmblem() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[30rem]" aria-hidden>
      <div className="absolute inset-[18%] animate-glow-pulse rounded-full bg-glow/20 blur-3xl" />
      <div className="absolute inset-[6%] rounded-full border border-dashed border-foreground/15" />
      <div className="absolute inset-[20%] rounded-full border border-foreground/10" />

      <div className="absolute inset-[6%] animate-orbit">
        {SEATS.map((seat) => {
          const rad = (seat.angle * Math.PI) / 180
          return (
            <div
              key={seat.label}
              className="absolute"
              style={{ left: `${50 + 50 * Math.cos(rad)}%`, top: `${50 + 50 * Math.sin(rad)}%` }}
            >
              <div className="-translate-x-1/2 -translate-y-1/2">
                <div className="animate-orbit-reverse">
                  <div className="carved flex items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5 text-xs whitespace-nowrap">
                    <span className="hex-clip inline-block size-5 bg-glow" />
                    <span className="font-medium">{seat.label}</span>
                    <span className="text-muted-foreground">{seat.note}</span>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="absolute inset-0 flex items-center justify-center">
        <Emblem priority className="w-[46%] animate-rise" />
      </div>
    </div>
  )
}

export function Hero() {
  return (
    <section className="relative">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-12 pb-20 sm:px-6 md:pt-20 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[1.05fr_0.95fr] lg:gap-6 lg:px-8 lg:py-6">
        <div className="flex flex-col items-start gap-8">
          <p className="inline-flex animate-rise items-center gap-2.5 rounded-full border border-border px-3 py-1 text-xs tracking-wide text-muted-foreground">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-glow opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-glow" />
            </span>
            Live on Stellar Testnet · post-quantum
          </p>

          <h1
            className="animate-rise font-serif text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl"
          >
            One key. Three keepers. <span className="glow-text">No single point of failure.</span>
          </h1>

          <p
            className="max-w-xl animate-rise text-lg leading-relaxed text-pretty text-muted-foreground"
          >
            Citadel is a treasury vault built for the quantum era. It splits one post-quantum key across three
            independent signers, so no thief, lost phone or future quantum computer can drain it alone — and on-chain,
            it still looks like one ordinary signature.
          </p>

          <div className="flex animate-rise flex-wrap items-center gap-3">
            <a
              href="/vault/"
              className="group inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-[0_10px_30px_-10px] shadow-glow/60 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Launch Vault
              <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
            </a>
            <a
              href="https://youtu.be/euJPwvzMutc"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Play aria-hidden className="size-4" />
              Watch Demo
            </a>
          </div>

          <div className="flex gap-4 md:hidden">
            <a href="#story" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Story
            </a>
            <a href="#defenses" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Defenses
            </a>
          </div>

          <dl
            className="grid w-full max-w-xl animate-rise grid-cols-3 gap-px rounded-xl border border-border text-sm"
          >
            {[
              ['Signature', 'ML-DSA-44'],
              ['Everyday', '2 of 3'],
              ['Big moves', '3 of 3'],
            ].map(([k, v]) => (
              <div key={k} className="flex min-w-0 flex-col gap-1 bg-card/60 px-4 py-3">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="whitespace-nowrap font-mono text-sm">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <OrbitingEmblem />
      </div>
    </section>
  )
}
