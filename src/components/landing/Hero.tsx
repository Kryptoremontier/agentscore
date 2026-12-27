/**
 * The landing's first screen (Etap 8b): the headline with its one accent block, one line on what
 * this is for, and two ways in — check an agent (primary), or read how it works — and under them
 * a second door for someone who built an agent (Etap 9), and one line for someone building one:
 * make it ask first (Etap 13). On a phone the headline and the Check an
 * agent button are on the first screen (the harness checks it).
 *
 * The page background (app/layout.tsx: a fixed image with its horizon glow) shows through the
 * section's two overlays, as before. Etap 16: a field for a repo, which opens the map (MapDoor, the
 * one part with JavaScript). No data: the live story starts in section 02.
 */

import Link from 'next/link'
import { ArrowRight, ArrowDown } from 'lucide-react'
import { STORY_HEADLINE, STORY_SUB, STORY_HOW_LINK, LANDING_CTA_CHECK, LANDING_DOOR_BUILDER, LANDING_DOOR_ASK_FIRST, LIVE_ON_TESTNET } from '@/lib/people-copy'
import { BUILDER_DOOR_HREF } from '@/components/check/CheckShare'
import { ASK_FIRST_HREF } from '@/lib/gate-docs'
import { MapDoor } from './MapDoor'
import { AccentBlock, DISPLAY, StoryEyebrow } from './story-parts'

export function Hero() {
  return (
    <section data-section="hero" className="relative overflow-hidden lg:min-h-[680px] lg:flex lg:flex-col lg:justify-center">
      {/* Overlays on the fixed page background */}
      <div className="absolute inset-0 bg-gradient-to-b from-[rgb(10,10,15)]/70 via-transparent to-[rgb(10,10,15)]/80" />
      <div className="absolute inset-0 shadow-[inset_0_0_200px_rgba(0,0,0,0.7)]" />

      {/* pt clears the fixed header (64px) */}
      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-14 lg:pt-28 lg:pb-16">
        <StoryEyebrow>{LIVE_ON_TESTNET}</StoryEyebrow>
        <h1 className={`mt-5 text-[2.6rem] sm:text-7xl lg:text-[6.25rem] max-w-5xl ${DISPLAY}`} data-testid="story-headline">
          {STORY_HEADLINE.before} <AccentBlock>{STORY_HEADLINE.accent}</AccentBlock>{STORY_HEADLINE.after}
        </h1>
        <p className="mt-6 text-base sm:text-xl text-slate-300 max-w-2xl leading-relaxed" data-page-purpose>{STORY_SUB}</p>
        <MapDoor />
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <Link href="/check" className="btn-primary group w-full sm:w-auto" data-testid="story-check">
            {LANDING_CTA_CHECK}
            <ArrowRight aria-hidden className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </Link>
          <a href="#how-it-works" className="btn-secondary w-full sm:w-auto">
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
    </section>
  )
}
