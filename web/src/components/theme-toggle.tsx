'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      className="carved group relative inline-flex size-9 items-center justify-center overflow-hidden rounded-full text-foreground transition-colors hover:text-glow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="sr-only">Toggle dark mode</span>
      <Sun
        aria-hidden
        className="size-4 rotate-0 scale-100 transition-transform duration-150 dark:-rotate-90 dark:scale-0"
      />
      <Moon
        aria-hidden
        className="absolute size-4 rotate-90 scale-0 transition-transform duration-150 dark:rotate-0 dark:scale-100"
      />
    </button>
  )
}
