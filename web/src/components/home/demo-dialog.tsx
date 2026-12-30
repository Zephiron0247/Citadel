'use client'

import { Play } from 'lucide-react'
import { Emblem } from '@/components/brand'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { SITE } from '@/lib/site'
import { cn } from '@/lib/utils'

export function DemoDialog({ className }: { className?: string }) {
  return (
    <Dialog>
      <DialogTrigger
        className={cn(
          'carved group inline-flex h-12 items-center gap-3 rounded-full pr-6 pl-2 text-sm font-medium text-foreground transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          className,
        )}
      >
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-foreground text-background transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
          <Play aria-hidden className="size-3.5 translate-x-px fill-current" />
        </span>
        Watch the demo
      </DialogTrigger>
      <DialogContent className="gap-0 overflow-hidden border-0 bg-card p-0 sm:max-w-3xl">
        <div className="flex items-center justify-between gap-4 px-5 pt-5 pb-4 pr-12">
          <div>
            <DialogTitle className="font-serif text-lg tracking-wide">Citadel in four minutes</DialogTitle>
            <DialogDescription className="mt-1">
              Setup, a 2-of-3 spend, eight live attacks and the escape hatch.
            </DialogDescription>
          </div>
        </div>
        <div className="relative aspect-video w-full bg-stone-deep">
          {SITE.demoYoutubeId ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${SITE.demoYoutubeId}?rel=0&modestbranding=1`}
              title="Citadel demo video"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 size-full"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 p-6 text-center">
              <div className="relative">
                <div aria-hidden className="absolute inset-0 animate-glow-pulse rounded-full bg-glow/25 blur-2xl" />
                <Emblem className="relative w-20 opacity-90" />
              </div>
              <div className="flex flex-col items-center gap-1.5">
                <span className="glow-ring inline-flex size-14 items-center justify-center rounded-full bg-card">
                  <Play aria-hidden className="size-5 translate-x-0.5 fill-glow text-glow" />
                </span>
                <p className="mt-3 font-serif text-base tracking-wide">The demo is being forged</p>
                <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                  The video player will appear here. Until then, the vault itself is fully interactive on Testnet.
                </p>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
