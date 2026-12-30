'use client'

import { useEffect, useRef, useState } from 'react'
import { KeystoneDiagram, type KeystoneStage } from '@/components/home/keystone-diagram'
import { cn } from '@/lib/utils'

const CHAPTERS: { kicker: string; title: string; body: string[] }[] = [
  {
    kicker: 'The exposed key',
    title: 'Every Stellar account wears its key on its sleeve.',
    body: [
      'A normal Stellar account is identified by its raw public key. That’s fine today — but a large enough quantum computer could work backwards from a public key to the private key that controls it.',
      'Funds you hold for years are a patient target: an attacker can record your key now and break it later.',
    ],
  },
  {
    kicker: 'The single keeper',
    title: 'A quantum-safe wallet on one device is still one device.',
    body: [
      'Post-quantum signatures fix the math. They don’t fix the human side: if that one laptop is stolen, infected or dropped in a lake, the treasury goes with it.',
      'One device means one point of failure — and treasuries deserve better.',
    ],
  },
  {
    kicker: 'The Citadel',
    title: 'One post-quantum key, split across three keepers.',
    body: [
      'Citadel splits a single ML-DSA-44 key into three shares on three independent devices — or three isolated virtual signers in Solo mode. No share alone can sign anything.',
      'Any two keepers approve everyday spending; all three approve the big moves. Their pieces combine into one standard signature, so the chain sees a single, ordinary, quantum-resistant approval.',
    ],
  },
]

export function Story() {
  const [stage, setStage] = useState<KeystoneStage>(0)
  const refs = useRef<(HTMLElement | null)[]>([])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setStage(Number((entry.target as HTMLElement).dataset.stage) as KeystoneStage)
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    )
    refs.current.forEach((element) => element && observer.observe(element))
    return () => observer.disconnect()
  }, [])

  return (
    <section id="story" className="scroll-mt-16 border-t border-border/60">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
        <header className="mb-14 flex max-w-2xl flex-col gap-4">
          <p className="text-xs font-medium tracking-[0.25em] text-glow uppercase">Why Citadel exists</p>
          <h2 className="font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
            Three problems. One keystone.
          </h2>
        </header>

        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="hidden lg:block">
            <div className="sticky top-28 flex flex-col items-center gap-6">
              <div className="inset-channel w-full max-w-md rounded-[2rem] p-8">
                <KeystoneDiagram stage={stage} />
              </div>
              <div className="flex items-center gap-2" aria-hidden>
                {CHAPTERS.map((chapter, index) => (
                  <span
                    key={chapter.kicker}
                    className={cn(
                      'h-1 rounded-full transition-all duration-150',
                      stage === index ? 'w-10 bg-glow' : 'w-4 bg-foreground/20',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col">
            {CHAPTERS.map((chapter, index) => (
              <article
                key={chapter.kicker}
                ref={(element) => {
                  refs.current[index] = element
                }}
                data-stage={index}
                className={cn(
                  'flex flex-col justify-center gap-5 py-8 transition-opacity duration-150 lg:min-h-[72vh]',
                  'lg:opacity-40 lg:data-[active=true]:opacity-100',
                )}
                data-active={stage === index}
              >
                <div className="inset-channel rounded-3xl p-6 lg:hidden">
                  <KeystoneDiagram stage={index as KeystoneStage} className="mx-auto max-w-xs" />
                </div>
                <p
                  className={cn(
                    'text-xs font-medium tracking-[0.25em] uppercase',
                    index === 2 ? 'text-glow' : 'text-destructive',
                  )}
                >
                  {chapter.kicker}
                </p>
                <h3 className="font-serif text-2xl leading-snug font-semibold text-balance sm:text-3xl">
                  {chapter.title}
                </h3>
                {chapter.body.map((paragraph) => (
                  <p
                    key={paragraph.slice(0, 20)}
                    className="max-w-xl text-base leading-relaxed text-pretty text-muted-foreground"
                  >
                    {paragraph}
                  </p>
                ))}
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
