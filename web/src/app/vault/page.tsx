import type { Metadata } from 'next'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { VaultApp } from '@/components/vault/vault-app'
import { VaultHeaderMeta } from '@/components/vault/vault-header-meta'

export const metadata: Metadata = {
  title: 'Vault',
  description: 'Set up and operate a Citadel post-quantum threshold vault on Stellar Testnet.',
}

export default function VaultPage() {
  return (
    <>
      <SiteHeader showHomeLink>
        <VaultHeaderMeta />
      </SiteHeader>
      <main className="min-h-[calc(100dvh-4rem)]">
        <VaultApp />
      </main>
      <SiteFooter />
    </>
  )
}
