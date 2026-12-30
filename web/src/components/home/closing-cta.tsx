import { ArrowRight } from 'lucide-react'
import { Emblem } from '@/components/brand'
import { DemoDialog } from '@/components/home/demo-dialog'

export function ClosingCta() {
  return (
    <section className="border-t border-border/60">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <div className="inset-channel relative flex flex-col items-center gap-8 overflow-hidden rounded-[2.5rem] px-6 py-16 text-center sm:px-12">
          <div className="relative">
            <div aria-hidden className="absolute inset-0 animate-glow-pulse rounded-full bg-glow/25 blur-3xl" />
            <Emblem className="relative w-24 sm:w-28" />
          </div>
          <h2 className="max-w-2xl font-serif text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
            Raise the walls in under a minute.
          </h2>
          <p className="max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">
            Start in Solo mode with three virtual signers, fund it from Testnet Friendbot, then try to break in
            eight different ways.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="/vault/"
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Launch Vault
              <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
            </a>
            <DemoDialog />
          </div>
        </div>
      </div>
    </section>
  )
}
