/**
 * One trust context's ranked list (Etap 8b Run B) — /domains?context=<slug>. A header with the
 * eyebrow, the big headline and "N agents · M people" with its age; then every agent people trust
 * for this context, distinct people first, then the existing chain (lib/landing-story.ts
 * compareRanked). Nobody yet → says so and invites, never an empty list without words. A failed read
 * → says so (the caller passes `failed`).
 */

import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import {
  CONTEXT_EYEBROW, contextListHeadline, contextListStats, CONTEXT_ALL, CONTEXT_RANK_NOTE, CONTEXT_NOBODY, CONTEXTS_UNREAD, CONTEXT_ITEMS_UNREAD,
  SHOWN_KIND_LABEL, contextWhen, itemTileName, twoSidesShort,
} from '@/lib/people-copy'
import { kindCounts, rankedHref, type ContextSummary } from '@/lib/landing-story'
import type { TrustContext } from '@/lib/trust-contexts'
import { formatTTrust } from '@/lib/format'
import { AccentBlock, DISPLAY, GLASS, StoryEyebrow } from '@/components/landing/story-parts'
import { DataAge } from '@/components/shared/DataAge'
import { ContextIcon } from './ContextIcon'
import { ContextOnChain } from './ContextOnChain'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { PAGE_PURPOSE } from '@/lib/people-copy'
import { InitialsTile } from './InitialsTile'
import { ContextCategories } from './ContextCategories'

export function ContextRanking({ context, summary, readAt }: {
  context: TrustContext
  /** null = the read failed. */
  summary: ContextSummary | null
  readAt: string | null
}) {
  return (
    <section data-section="context-ranking" data-context={context.slug} className="max-w-4xl">
      <Link href="/domains" className="inline-flex items-center gap-1.5 text-sm text-[#B5BDC6] hover:text-white">
        <ArrowLeft aria-hidden className="w-4 h-4" />
        {CONTEXT_ALL}
      </Link>
      <div className="mt-8">
        <StoryEyebrow>
          <ContextIcon label={context.label} className="w-3.5 h-3.5 text-accent" /> {CONTEXT_EYEBROW}
        </StoryEyebrow>
        <h1 className={`mt-4 text-4xl sm:text-6xl ${DISPLAY}`} data-testid="context-headline">
          {contextListHeadline.before} <AccentBlock>{context.label}</AccentBlock>{contextListHeadline.after}
        </h1>
        <PagePurpose className="mt-3 text-base text-[#B5BDC6]">{PAGE_PURPOSE.context}</PagePurpose>
        <p className="mt-2 text-sm text-[#7A838D]">
          <span data-testid="context-when">{contextWhen(context.label)}</span>{' '}
          {/* Etap 14e: a context whose shown name is not its atom's label says what the atom is called. */}
          <ContextOnChain label={context.label} />
        </p>
        {summary && (
          <p className="mt-5 text-lg text-[#B5BDC6]" data-testid="context-stats">
            <span className="text-white font-semibold">{contextListStats(summary.people, kindCounts(summary.agents))}</span>
            {readAt && <> · <DataAge readAt={readAt} className="text-sm text-[#7A838D]" /></>}
          </p>
        )}
        {/* Etap 14c — what they say they do: declared, never an order or a count of people. */}
        {summary && <ContextCategories ids={summary.agents.map((a) => a.id)} className="mt-2" />}
      </div>

      {summary?.itemsUnread && <p className="mt-6 text-sm text-[#B5BDC6]" data-testid="context-items-unread">{CONTEXT_ITEMS_UNREAD}</p>}
      <div className="mt-10" data-testid="context-ranking" data-state={summary ? (summary.agents.length ? 'ok' : 'empty') : 'failed'}>
        {!summary ? (
          <p className="text-[#B5BDC6]">{CONTEXTS_UNREAD}</p>
        ) : summary.agents.length === 0 ? (
          <div className={`${GLASS} p-6`}>
            <p className="text-[#B5BDC6]">
              {CONTEXT_NOBODY.line}{' '}
              <Link href="/check" className="text-accent font-semibold hover:text-[#ffc35a]">{CONTEXT_NOBODY.cta}</Link>
            </p>
          </div>
        ) : (
          <>
            <ol className={`${GLASS} divide-y divide-white/[0.07]`}>
              {summary.agents.map((a, i) => {
                const kind = a.kind ?? 'agent'
                const name = kind === 'agent' ? a.name : itemTileName(a.name)
                return (
                <li key={a.id}>
                  <Link href={rankedHref(a)} className="group flex items-center gap-4 p-4 sm:p-5 hover:bg-white/[0.03] transition-colors" data-testid="context-agent" data-kind={kind}>
                    <span className="font-mono text-sm text-accent tabular-nums w-6">{String(i + 1).padStart(2, '0')}</span>
                    <InitialsTile name={name} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-white break-words">{name}</span>
                      <span className="block text-[11px] uppercase tracking-wider text-[#7A838D]" data-testid="kind-label">{SHOWN_KIND_LABEL[kind]}</span>
                      <span className="block text-sm text-accent">{twoSidesShort(a.people, a.against ?? 0)}</span>
                    </span>
                    <span className="hidden sm:block text-sm text-[#7A838D] tabular-nums">{formatTTrust(a.stakeWei)}</span>
                    <ArrowRight aria-hidden className="w-4 h-4 text-[#7A838D] group-hover:text-white transition-colors" />
                  </Link>
                </li>
                )
              })}
            </ol>
            <p className="mt-3 text-xs text-[#7A838D]">{CONTEXT_RANK_NOTE}</p>
          </>
        )}
      </div>
    </section>
  )
}
