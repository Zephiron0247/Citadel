import Image from 'next/image'
import { cn } from '@/lib/utils'

export function Emblem({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/citadel-emblem.png"
      alt=""
      width={802}
      height={955}
      priority={priority}
      sizes="(min-width: 1024px) 240px, 160px"
      className={cn('h-auto select-none drop-shadow-[0_6px_14px_rgb(0_0_0/0.35)]', className)}
      draggable={false}
    />
  )
}

export function BrandLink({ className }: { className?: string }) {
  return (
    <a
      href="/"
      className={cn(
        'group inline-flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
        className,
      )}
    >
      <Emblem className="w-7" />
      <span className="font-serif text-lg font-semibold tracking-[0.22em]">CITADEL</span>
    </a>
  )
}
