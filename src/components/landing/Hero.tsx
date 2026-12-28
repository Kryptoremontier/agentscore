/**
 * The landing's first screen (Etap 8b; Etap 16, run 1d): the headline with its one accent block, one
 * line, the field that opens the map, and a living map beside it (under it on a phone, its middle on
 * the first screen: the harness checks it). Then the older ways in, all secondary now: check an agent,
 * how it works, and the two lines for someone who built an agent (Etap 9) or is building one (Etap 13).
 *
 * The page background (app/layout.tsx: a fixed image with its horizon glow) shows through the
 * section's two overlays, as before. The map's words and numbers are read when the page is regenerated
 * (lib/map-home-data.ts) and are in the HTML.
 */

import Link from 'next/link'
import { ArrowRight, ArrowDown } from 'lucide-react'
import { STORY_HEADLINE, STORY_SUB, STORY_HOW_LINK, LANDING_CTA_CHECK, LANDING_DOOR_BUILDER, LANDING_DOOR_ASK_FIRST, LIVE_ON_TESTNET } from '@/lib/people-copy'
import { BUILDER_DOOR_HREF } from '@/components/check/CheckShare'
import { ASK_FIRST_HREF } from '@/lib/gate-docs'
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
          past the screen (two buttons side by side did, on a phone whose letters are wider: 16 px left, 4 px right). */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-1 gap-x-10 px-4 pb-14 pt-20 sm:px-6 sm:pt-24 lg:px-8 xl:grid-cols-2">
        <div className="xl:self-end">
          <StoryEyebrow>{LIVE_ON_TESTNET}</StoryEyebrow>
          <h1 className={`mt-3 text-[2.05rem] sm:mt-5 sm:text-6xl xl:text-[4.1rem] ${DISPLAY}`} data-testid="story-headline">
            {STORY_HEADLINE.before} <AccentBlock>{STORY_HEADLINE.accent}</AccentBlock>{STORY_HEADLINE.after}
          </h1>
          <p className="mt-3 text-base leading-snug text-slate-300 sm:mt-6 sm:text-xl" data-page-purpose>{STORY_SUB}</p>
          <MapDoor />
        </div>
        <div className="mx-auto mt-5 w-full max-w-[600px] sm:mt-8 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:mt-0 xl:self-center">
          <HomeMap maps={maps} />
        </div>
        <div className="mt-6 xl:mt-5">
          {/* Side by side while both fit; on a narrower screen, or with larger letters, one under the other. */}
          <div className="flex flex-wrap gap-2 sm:gap-3">
            <Link href="/check" className="btn-secondary group flex-1 whitespace-nowrap !px-2 sm:flex-none sm:!px-6" data-testid="story-check">
              {LANDING_CTA_CHECK}
              <ArrowRight aria-hidden className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
            <a href="#how-it-works" className="btn-secondary flex-1 whitespace-nowrap !px-2 sm:flex-none sm:!px-6">
              {STORY_HOW_LINK}
              <ArrowDown aria-hidden className="w-4 h-4" />
            </a>
          </div>
          {/* The second door (Etap 9): for someone who built an agent — /check in builder mode. */}
          <p className="mt-5">
            <Link href={BUILDER_DOOR_HREF} className="group inline-flex items-center gap-1.5 min-h-[44px] text-sm sm:text-base font-medium text-accent hover:text-[#ffc35a]" data-testid="story-builder-door">
              {LANDING_DOOR_BUILDER}
              <ArrowRight aria-hidden className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </p>
          {/* For someone building an agent (Etap 13): how to make it ask the gate before it uses a tool. */}
          <p>
            <Link href={ASK_FIRST_HREF} className="group inline-flex items-center gap-1.5 min-h-[44px] text-sm sm:text-base font-medium text-accent hover:text-[#ffc35a]" data-testid="story-ask-first">
              {LANDING_DOOR_ASK_FIRST}
              <ArrowRight aria-hidden className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </p>
        </div>
      </div>
    </section>
  )
}
