/**
 * /domains (Etap 14 Run B): the trust contexts of the registry, explained. Each tile: its icon, its name, one
 * line on when to choose it (CONTEXT_WHEN, the same line the trust dialog's picker prints), how many
 * people trust anything for it, and how many agents, tools and skills that is. Each links to its
 * ranked list (/domains?context=<slug>). An empty context says so and invites; a failed read says so
 * and draws no tile with a zero.
 *
 * Etap 14c — in a useful order: the contexts people have spoken in first, most people first; the
 * others after them, muted, "Nobody has spoken here yet. Be the first." (lib/landing-story.ts contextsInOrder).
 *
 * The older free-text topics that used to be listed under the grid are declared topics: they are on
 * the archive (/archive/topics) and under Details on an agent's page, never here.
 */

import Link from 'next/link'
import { ArrowRight, Layers } from 'lucide-react'
import {
  DOMAINS_TITLE, CONTEXTS_PAGE_PURPOSE, CONTEXTS_UNREAD, CONTEXTS_GRID_LABEL, CONTEXT_NOBODY_YET, CONTEXT_ITEMS_UNREAD,
  contextWhen, kindsLine, people as peopleCount,
} from '@/lib/people-copy'
import type { LandingData } from '@/lib/landing-data'
import { kindCounts, contextsInOrder } from '@/lib/landing-story'
import { contextHref } from '@/lib/trust-contexts'
import { DataAge } from '@/components/shared/DataAge'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { ContextIcon } from './ContextIcon'
import { GLASS } from '@/components/landing/story-parts'

export function ContextsOverview({ contexts, notice }: { contexts: LandingData['contexts']; notice?: React.ReactNode }) {
  const ok = contexts.status === 'ok' ? contexts.value : null
  const itemsUnread = ok?.summaries.some((s) => s.itemsUnread) ?? false
  // Etap 14c — the contexts with people first, most people first; then, muted, the ones nobody has spoken in.
  const ordered = ok ? contextsInOrder(ok.summaries) : null
  const tiles = ordered ? [...ordered.spoken, ...ordered.quiet] : []
  return (
    <section data-section="contexts-overview" className="max-w-5xl">
      <div className="flex items-center gap-3">
        <Layers aria-hidden className="w-6 h-6 text-accent" />
        <h1 className="text-2xl sm:text-3xl text-white font-extrabold tracking-display leading-display">{DOMAINS_TITLE}</h1>
      </div>
      <PagePurpose className="mt-2 text-sm sm:text-base text-[#B5BDC6]">{CONTEXTS_PAGE_PURPOSE}</PagePurpose>
      {notice}

      {!ok ? (
        <p className="mt-8 text-[#B5BDC6]" data-testid="trust-contexts" data-state="failed">{CONTEXTS_UNREAD}</p>
      ) : (
        <div className="mt-8" data-testid="trust-contexts" data-state="ok">
          {itemsUnread && <p className="mb-4 text-sm text-[#B5BDC6]" data-testid="context-items-unread">{CONTEXT_ITEMS_UNREAD}</p>}
          <nav aria-label={CONTEXTS_GRID_LABEL}>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3" data-testid="context-grid" data-shown={ok.summaries.length} data-open={0}>
              {tiles.map((s) => {
                const kinds = kindsLine(kindCounts(s.agents))
                const quiet = s.people === 0
                return (
                  <li key={s.context.slug}>
                    <Link
                      href={contextHref(s.context)}
                      className={`${GLASS} group flex items-start gap-3 p-4 sm:p-5 h-full hover:border-accent/40 transition-colors ${quiet ? 'opacity-70' : ''}`}
                      data-testid="context-tile"
                      data-context={s.context.slug}
                      data-people={s.people}
                      data-quiet={quiet ? 'true' : undefined}
                    >
                      <span className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-white/[0.05] text-accent flex-shrink-0">
                        <ContextIcon label={s.context.label} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-white">{s.context.label}</span>
                        <span className="mt-1 block text-sm text-[#B5BDC6]" data-testid="context-when">{contextWhen(s.context.label)}</span>
                        {s.people > 0 ? (
                          <span className="mt-2 block text-xs text-[#7A838D]" data-testid="context-kinds">
                            <span className="text-white font-semibold">{peopleCount(s.people)}</span>
                            {kinds && <> · {kinds}</>}
                          </span>
                        ) : (
                          <span className="mt-2 block text-xs text-[#7A838D]" data-testid="context-kinds">
                            {CONTEXT_NOBODY_YET.line} <span className="text-accent font-semibold">{CONTEXT_NOBODY_YET.cta}</span>
                          </span>
                        )}
                      </span>
                      <ArrowRight aria-hidden className="mt-3 w-4 h-4 text-[#7A838D] group-hover:text-accent transition-colors flex-shrink-0" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
          <p className="mt-4 text-xs text-[#7A838D]"><DataAge readAt={ok.dataReadAt} /></p>
        </div>
      )}
    </section>
  )
}
