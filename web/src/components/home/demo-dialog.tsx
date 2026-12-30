'use client'

import { Play } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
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
            <DialogTitle className="font-serif text-lg tracking-wide">CITADEL LIVE WALKTHROUGH</DialogTitle>
            <DialogDescription className="mt-1">
              End-to-end Testnet demo: setup, tiered spends, freeze, rotation, and escape hatch.
            </DialogDescription>
          </div>
        </div>
        <div className="relative aspect-video w-full bg-stone-deep">
          <iframe
            src="https://www.youtube.com/embed/euJPwvzMutc"
            title="Citadel live walkthrough"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        </div>
        <a
          href="https://youtu.be/euJPwvzMutc"
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-3 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Open on YouTube ↗
        </a>
      </DialogContent>
    </Dialog>
  )
}
