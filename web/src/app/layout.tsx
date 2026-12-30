import type { Metadata, Viewport } from 'next'
import { Cinzel, Geist, Geist_Mono } from 'next/font/google'
import { ThemeProvider } from '@/components/theme-provider'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' })
const cinzel = Cinzel({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-cinzel' })

export const metadata: Metadata = {
  title: {
    default: 'Citadel — Post-Quantum Threshold Vault on Stellar',
    template: '%s · Citadel',
  },
  description:
    'Citadel splits one ML-DSA-44 post-quantum key across three independent signers and settles on Stellar as a single signature. 2-of-3 everyday spends, 3-of-3 big payments, a hash-only escape hatch and on-chain receipts.',
  generator: 'v0.app',
  icons: {
    icon: '/icon.png',
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark light',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e9edee' },
    { media: '(prefers-color-scheme: dark)', color: '#12181c' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable} ${cinzel.variable} bg-background`}
    >
      <body className="stone-grain min-h-dvh font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
