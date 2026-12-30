'use client'

import { cn } from '@/lib/utils'

export function OptionTile({
  selected,
  onSelect,
  icon: Icon,
  title,
  description,
  badge,
  disabled = false,
}: {
  selected: boolean
  onSelect: () => void
  icon: React.ComponentType<{ className?: string }>
  title: string
  description: string
  badge?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'setup-option-tile group relative flex flex-col items-start gap-3 rounded-2xl p-5 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60',
        selected ? 'carved glow-ring' : 'inset-channel hover:enabled:-translate-y-0.5',
      )}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span
          className={cn(
            'hex-clip flex size-10 items-center justify-center transition-colors',
            selected ? 'bg-glow text-primary-foreground' : 'bg-foreground/10 text-muted-foreground',
          )}
        >
          <Icon className="size-5" />
        </span>
        {badge && (
          <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">{badge}</span>
        )}
      </div>
      <span className="font-serif text-base font-semibold tracking-wide">{title}</span>
      <span className="text-sm leading-relaxed text-muted-foreground">{description}</span>
    </button>
  )
}
