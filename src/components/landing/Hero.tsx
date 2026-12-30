/**
 * The landing's first screen (Etap 8b; Etap 16, run 1d): the headline with its one accent block, one
 * line, the field that opens the map, and a living map beside it (under it on a phone, its middle on
 * the first screen: the harness checks it). Under the map one button, to the config box (2026-12-30: the
 * first person from outside found the page dense). The older ways in are in the footer's Start column.
 *
 * The page background (app/layout.tsx: a fixed image with its horizon glow) shows through the
 * section's two overlays, as before. The map's words and numbers are read when the page is regenerated
 * (lib/map-home-data.ts) and are in the HTML.
 */

import { ArrowDown } from 'lucide-react'
import { STORY_HEADLINE, STORY_SUB, HOME_CONFIG_BUTTON, LIVE_ON_TESTNET } from '@/lib/people-copy'
import type { HomeMap as HomeMapData } from '@/lib/map-home'
import { HomeMap } from './HomeMap'
import { MapDoor } from './MapDoor'
import { AccentBlock, DISPLAY, StoryEyebrow } from './story-parts'

export function Hero({ maps }: { maps: readonly HomeMapData[] }) {
  return (
    <section data-section="hero" className="relative overflow-hidden">
      {/* Overlays on the fixed page background */}
      <div className="absolute inset-0 bg-gradient-to-b from-[rgb(10,10,15)]/70 via-transparent to-[rgb(10,10,15)]/80" />
      <div className="absolute inset-0 shadow-[inset_0_0_200px_rgba(0,0,0,0.7)]" />

      {/* pt clears the fixed header (64px). One column of `minmax(0, 1fr)`: no child's widest line can widen the column
          past the screen (two buttons side by side once did, on a phone whose letters are wider: 16 px left, 4 px right). */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 gap-x-10 px-4 pb-14 pt-[4.5rem] sm:px-6 sm:pt-24 lg:px-8 xl:grid-cols-2">
        <div className="xl:self-center">
          <StoryEyebrow>{LIVE_ON_TESTNET}</StoryEyebrow>
          <h1 className={`mt-2 text-[2.05rem] sm:mt-5 sm:text-6xl xl:text-[4.1rem] ${DISPLAY}`} data-testid="story-headline">
            {STORY_HEADLINE.before} <AccentBlock>{STORY_HEADLINE.accent}</AccentBlock>{STORY_HEADLINE.after}
          </h1>
          <p className="mt-3 text-base leading-snug text-slate-300 sm:mt-6 sm:text-xl" data-page-purpose>{STORY_SUB}</p>
          <MapDoor />
        </div>
        <div className="mx-auto mt-5 w-full max-w-[600px] sm:mt-8 xl:mt-0 xl:self-center">
          <HomeMap maps={maps} />
          {/* The one button under the map (2026-12-30): the config box is the next thing on the page. */}
          <a href="#config-door" className="btn-secondary mt-3 w-full sm:w-auto" data-testid="story-config">
            {HOME_CONFIG_BUTTON}
            <ArrowDown aria-hidden className="w-4 h-4" />
          </a>
        </div>
      </div>
    </section>
  )
}
