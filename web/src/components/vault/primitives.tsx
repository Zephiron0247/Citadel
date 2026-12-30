'use client'

import { useId, useState } from 'react'
import { AlertTriangle, ArrowUpRight, CheckCircle2, ChevronDown, Loader2, ShieldX } from 'lucide-react'
import { SEAT_INDICES, type Seat, type SeatIndex, type TxResult } from '@/lib/citadel-client'
import { cn } from '@/lib/utils'

export const inputClass =
  'inset-channel light-input h-11 w-full rounded-xl border border-transparent px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 transition-colors focus:border-glow/60 focus:outline-none aria-invalid:border-destructive/70'

export function Field({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string
  hint?: React.ReactNode
  htmlFor?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
    </div>
  )
}

type ButtonVariant = 'primary' | 'stone' | 'danger' | 'ghost'

export function ActionButton({
  pending,
  variant = 'primary',
  className,
  children,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pending?: boolean; variant?: ButtonVariant }) {
  return (
    <button
      {...props}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
        variant === 'primary' && 'bg-primary text-primary-foreground hover:enabled:-translate-y-0.5',
        variant === 'stone' && 'carved text-foreground hover:enabled:-translate-y-0.5',
        variant === 'danger' && 'bg-destructive text-primary-foreground hover:enabled:-translate-y-0.5',
        variant === 'ghost' && 'text-muted-foreground hover:enabled:text-foreground',
        className,
      )}
    >
      {pending && <Loader2 aria-hidden className="animate-spin" />}
      {children}
    </button>
  )
}

export function Pane({
  kicker,
  title,
  description,
  children,
  aside,
}: {
  kicker?: string
  title: string
  description?: React.ReactNode
  children: React.ReactNode
  aside?: React.ReactNode
}) {
  return (
    <section className="flex animate-rise flex-col gap-6" aria-label={title}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-xl flex-col gap-2">
          {kicker && <p className="text-[11px] font-medium tracking-[0.22em] text-glow uppercase">{kicker}</p>}
          <h2 className="font-serif text-2xl font-semibold tracking-tight">{title}</h2>
          {description && <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{description}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  )
}

export function ExplorerLink({ href, children = 'View on StellarExpert' }: { href: string; children?: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs font-medium text-glow underline-offset-4 hover:underline"
    >
      {children}
      <ArrowUpRight aria-hidden className="size-3.5" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  )
}

export function Outcome({ result, error }: { result?: TxResult | null; error?: string | null }) {
  if (error)
    return (
      <div role="alert" className="flex animate-rise items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        <p className="leading-relaxed">{error}</p>
      </div>
    )
  if (!result) return null
  const ok = result.status === 'success'
  return (
    <div
      role="status"
      className={cn(
        'flex animate-rise items-start gap-2.5 rounded-xl border p-3.5 text-sm',
        ok ? 'border-glow/40 bg-glow/10' : 'border-destructive/40 bg-destructive/10',
      )}
    >
      {ok ? (
        <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-glow" />
      ) : (
        <ShieldX aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
      )}
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-medium">{result.title}</p>
        <p className="leading-relaxed text-muted-foreground">{result.summary}</p>
        {result.explorerUrl && <ExplorerLink href={result.explorerUrl} />}
      </div>
    </div>
  )
}

export function SeatChip({
  seat,
  index,
  selected,
  onToggle,
  disabled,
  sublabel,
}: {
  seat?: Seat
  index: SeatIndex
  selected: boolean
  onToggle?: () => void
  disabled?: boolean
  sublabel?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
        selected ? 'carved glow-ring' : 'inset-channel hover:enabled:bg-muted',
      )}
    >
      <span
        className={cn(
          'hex-clip flex size-9 shrink-0 items-center justify-center font-mono text-sm transition-colors',
          selected ? 'bg-glow text-primary-foreground' : 'bg-foreground/10 text-muted-foreground',
        )}
      >
        {index}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">Seat {index}</span>
        <span className="truncate text-xs text-muted-foreground">{sublabel ?? seat?.deviceName ?? '—'}</span>
      </span>
    </button>
  )
}

export function SeatPicker({
  seats,
  value,
  onChange,
  max,
  label,
  allowedSeats,
}: {
  seats: Seat[]
  value: SeatIndex[]
  onChange: (v: SeatIndex[]) => void
  max: number
  label: string
  allowedSeats?: SeatIndex[]
}) {
  const toggle = (i: SeatIndex) => {
    if (value.includes(i)) onChange(value.filter((v) => v !== i))
    else onChange(max === 1 ? [i] : [...value, i].slice(-max))
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</legend>
      <div className="flex flex-col gap-2 sm:flex-row">
        {(allowedSeats ?? SEAT_INDICES).map((i) => (
          <SeatChip key={i} index={i} seat={seats[i]} selected={value.includes(i)} onToggle={() => toggle(i)} />
        ))}
      </div>
    </fieldset>
  )
}

export function HowItWorks({ steps, title = 'How it works' }: { steps: string[]; title?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="rounded-2xl border border-border/70">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex items-center gap-2">
          <span className="hex-clip inline-block size-3 bg-glow" aria-hidden />
          {title}
        </span>
        <ChevronDown aria-hidden className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      <div id={id} hidden={!open} className="px-4 pb-4">
        <ol className="flex flex-col gap-2.5 text-sm leading-relaxed text-muted-foreground">
          {steps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span className="mt-0.5 font-mono text-xs text-glow">{i + 1}</span>
              <span className="text-pretty">{s}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

/** A vertical rail on md+, horizontal scroll strip on mobile. */
export function OpNav<T extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: { id: T; label: string; meta?: string; icon: React.ComponentType<{ className?: string }> }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 md:mx-0 md:overflow-visible md:px-0">
      <ul className="flex gap-2 md:flex-col md:gap-1">
        {items.map((item) => {
          const active = item.id === value
          return (
            <li key={item.id} className="shrink-0">
              <button
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onChange(item.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  active ? 'carved text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <item.icon className={cn('size-4 shrink-0', active && 'text-glow')} />
                <span className="flex flex-col whitespace-nowrap">
                  <span className="font-medium">{item.label}</span>
                  {item.meta && <span className="text-[11px] text-muted-foreground md:block">{item.meta}</span>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function KeyValue({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 font-mono text-xs leading-5 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
