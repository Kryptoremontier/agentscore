import { Hero } from '@/components/landing/Hero'
import { ConfigDoor } from '@/components/landing/ConfigDoor'
import { HowItWorks } from '@/components/landing/HowItWorks'
import { MovedSections } from '@/components/landing/MovedSections'
import { CTA } from '@/components/landing/CTA'
import { readHomeMaps } from '@/lib/map-home-data'

/**
 * The home page: one thing per screen (2026-12-30, after the first person from outside).
 *
 *   Hero (the headline, one field, the living map, one button) → the config box → How it works in
 *   three short steps → the closing block. The footer is the site's (app/layout.tsx). What stood
 *   here before is on /how (Trust over time, Trust contexts) and on /docs (the live gate answer).
 *
 * Rendered on the server and regenerated every LANDING_REVALIDATE_SECONDS (ISR): the maps cost a
 * visitor no request (the picture moves once its script is there; its data is in the page).
 *
 * `force-static` keeps the page static even though the shared reads fetch with `cache: 'no-store'`;
 * `default-no-store` keeps every fetch out of Next's data cache, so a regeneration reads the indexer
 * (or the shared complete-reads cache, which records its own age) — never a stale fetch that would
 * claim to be live.
 */
export const dynamic = 'force-static'
// LANDING_REVALIDATE_SECONDS, a literal (Next reads it statically). Next takes the shortest TTL among
// the reads behind the page, so it regenerates more often in practice (30 s, the agent-detail TTL).
export const revalidate = 120
export const fetchCache = 'default-no-store'

export default async function HomePage() {
  const maps = await readHomeMaps()
  return (
    <div className="relative">
      <MovedSections />
      <Hero maps={maps} />
      <ConfigDoor />
      <HowItWorks />
      <CTA />
    </div>
  )
}
