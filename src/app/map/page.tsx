import { Suspense } from 'react'
import type { Metadata } from 'next'
import { PageBackground } from '@/components/shared/PageBackground'
import { MapPage } from '@/components/map/MapPage'
import { askedOf, mapHref, mapImageHref, mapShareHref, mapShareImageHref } from '@/lib/map-links'
import { listHref, listImageHref, parseList } from '@/lib/map-list'
import { shortName } from '@/lib/map-tools'
import { MAP_IMAGE_ALT, MAP_LIST, MAP_PURPOSE, MAP_TITLE, mapListTitle, mapShareTitle, mapShareTitleOf } from '@/lib/people-copy'

/**
 * /map?q=<address> (Etap 16), the living map: one address in the middle, what it runs on around it,
 * and who said what works. The page is drawn at once and reads in the browser (components/map/MapPage.tsx).
 * Its link preview is that address's map (/map/og). Nothing about who asked for what is kept.
 */
export const dynamic = 'force-dynamic'

type Search = { q?: string | string[]; repo?: string | string[]; with?: string | string[]; list?: string | string[] }

export function generateMetadata({ searchParams }: { searchParams: Search }): Metadata {
  // A list of tools (run 2): our heading, never a word its maker wrote.
  const list = parseList(typeof searchParams.list === 'string' ? searchParams.list : null)
  if (list.status === 'list') {
    const title = mapListTitle(list.addresses.length)
    const images = [{ url: listImageHref(list.addresses), width: 1200, height: 630, alt: title }]
    return {
      title: `${title} · AgentScore`, description: MAP_LIST.notVerdict,
      openGraph: { title, description: MAP_LIST.notVerdict, url: listHref(list.addresses), images },
      twitter: { card: 'summary_large_image', title, description: MAP_LIST.notVerdict, images },
    }
  }
  const given = searchParams.q ?? searchParams.repo
  const asked = askedOf(typeof given === 'string' ? given : '')
  const q = asked.status === 'ask' ? asked.q : null
  const other = q ? askedOf(typeof searchParams.with === 'string' ? searchParams.with : '') : null
  const w = other?.status === 'ask' ? other.q : null
  const title = q && w ? mapShareTitleOf(shortName(q), shortName(w)) : q ? mapShareTitle(shortName(q)) : MAP_TITLE
  const images = [{ url: q && w ? mapShareImageHref(q, w) : q ? mapImageHref(q) : '/map/og', width: 1200, height: 630, alt: MAP_IMAGE_ALT }]
  return {
    title: `${title} · AgentScore`,
    description: MAP_PURPOSE,
    openGraph: { title, description: MAP_PURPOSE, url: q && w ? mapShareHref(q, w) : q ? mapHref(q) : '/map', images },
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
