'use client'

/**
 * "Put it in your README" (Etap 16, run 2): the repo's map as one picture (GET /map/<owner>/<repo>.svg)
 * and the line that shows it on GitHub. The picture here is the one a README gets: it was made when
 * this repo's map was read a moment ago, and a view of it reads nothing (lib/map-svg-store.ts).
 */

import { CopyButton } from '@/components/shared/CopyButton'
import { mapSvgHref, readmeLine } from '@/lib/map-links'
import { MAP_README, mapReadmeAlt } from '@/lib/people-copy'

export function MapReadme({ repo, shown }: { repo: string; shown: number }) {
  const name = repo.split('/')[1] ?? repo
  const line = readmeLine(repo, mapReadmeAlt(name))
  return (
    <section className="mt-10 max-w-3xl" aria-labelledby="map-readme-heading" data-testid="map-readme">
      <h2 id="map-readme-heading" className="text-lg font-semibold text-white">{MAP_README.heading}</h2>
      <p className="mt-1 text-sm text-[#B5BDC6]">{MAP_README.what}</p>
      {/* `shown` changes when the map was read again, so the picture is asked for again too. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${mapSvgHref(repo)}?r=${shown}`} alt={mapReadmeAlt(name)} width={760} height={200} loading="lazy" className="mt-3 block h-auto w-full max-w-[760px] rounded-xl" data-testid="map-readme-picture" />
      <code className="mt-3 block rounded-lg border border-white/10 bg-[#111318] p-3 font-mono text-xs leading-5 text-[#D7DBE0] [overflow-wrap:anywhere]" data-testid="map-readme-line">{line}</code>
      <p className="mt-3"><CopyButton text={line} label={MAP_README.copy} copied={MAP_README.copied} refused={MAP_README.copyRefused} testId="map-readme-copy" /></p>
    </section>
  )
}
