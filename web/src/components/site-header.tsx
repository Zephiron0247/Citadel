import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { BrandLink } from '@/components/brand'
import { ThemeToggle } from '@/components/theme-toggle'

const NAV = [
  { href: '#story', label: 'Story' },
  { href: '#defenses', label: 'Defenses' },
]

export function SiteHeader({
  children,
  showHomeLink = false,
}: {
  children?: React.ReactNode
  showHomeLink?: boolean
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <BrandLink />
        <div className="flex items-center gap-2 sm:gap-4">
          {children ?? (
            <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
              {NAV.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          )}
          {showHomeLink && (
            <a
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeft aria-hidden className="size-3.5" />
              Home
            </a>
          )}
          <ThemeToggle />
          {!children && (
            <a
              href="/vault/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Launch Vault
              <ArrowUpRight aria-hidden className="size-4" />
            </a>
          )}
        </div>
      </div>
    </header>
  )
}
