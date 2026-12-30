import { Hero } from '@/components/home/hero'
import { Novelties } from '@/components/home/novelties'
import { Story } from '@/components/home/story'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <Story />
        <Novelties />
      </main>
      <SiteFooter />
    </>
  )
}
