import { Suspense } from 'react'
import type { Metadata } from 'next'
import { PageBackground } from '@/components/shared/PageBackground'
import { MapPage } from '@/components/map/MapPage'
import { askedOf, mapHref, mapImageHref } from '@/lib/map-links'
import { shortName } from '@/lib/map-tools'
import { MAP_IMAGE_ALT, MAP_PURPOSE, MAP_TITLE, mapShareTitle } from '@/lib/people-copy'

/**
 * /map?q=<address> (Etap 16), the living map: one address in the middle, what it runs on around it,
 * and who said what works. The page is drawn at once and reads in the browser (components/map/MapPage.tsx).
 * Its link preview is that address's map (/map/og). Nothing about who asked for what is kept.
 */
export const dynamic = 'force-dynamic'

type Search = { q?: string | string[]; repo?: string | string[] }

export function generateMetadata({ searchParams }: { searchParams: Search }): Metadata {
  const given = searchParams.q ?? searchParams.repo
  const asked = askedOf(typeof given === 'string' ? given : '')
  const q = asked.status === 'ask' ? asked.q : null
  const title = q ? mapShareTitle(shortName(q)) : MAP_TITLE
  const images = [{ url: q ? mapImageHref(q) : '/map/og', width: 1200, height: 630, alt: MAP_IMAGE_ALT }]
  return {
    title: `${title} · AgentScore`,
    description: MAP_PURPOSE,
    openGraph: { title, description: MAP_PURPOSE, url: q ? mapHref(q) : '/map', images },
    twitter: { card: 'summary_large_image', title, description: MAP_PURPOSE, images },
  }
}

export default function Page() {
  return (
    <PageBackground image="wave" opacity={0.2}>
      <Suspense><MapPage /></Suspense>
    </PageBackground>
  )
}
