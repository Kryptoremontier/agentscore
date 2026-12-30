/**
 * /how (Etap 14 Run B): the questions people will ask, in six groups, each answer written from the
 * rule it describes (lib/how-questions.ts). Groups are <details>, closed until opened or linked to.
 */

import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { HOW_TITLE, HOW_PURPOSE, HOW_TOC_LABEL, STORY_SECTIONS } from '@/lib/people-copy'
import type { HowView } from '@/lib/how-questions'
import { OpenFromHash } from './OpenFromHash'

export function HowPageView({ view }: { view: HowView }) {
  return (
    <div className="max-w-3xl" data-testid="how-page" data-fee={view.feeRead ? 'read' : 'unread'} data-contract={view.contractRead ? 'read' : 'unread'}>
      <h1 className="text-4xl sm:text-5xl font-extrabold tracking-display leading-display text-white">{HOW_TITLE}</h1>
      <p className="mt-4 text-[#B5BDC6] leading-relaxed" data-page-purpose>{HOW_PURPOSE}</p>

      <nav aria-label={HOW_TOC_LABEL} className="mt-8">
        <ul className="flex flex-wrap gap-2" data-testid="how-toc">
          {view.groups.map((g) => (
            <li key={g.id}>
              <a href={`#${g.id}`} className="inline-flex items-center min-h-[36px] px-3 rounded-lg border border-white/10 bg-white/[0.03] text-sm text-[#B5BDC6] hover:text-white hover:border-accent/40">
                {g.title}
              </a>
            </li>
          ))}
          {/* The two live parts under the questions (app/how/page.tsx); 'trust-contexts' is a question's own id. */}
          {([['trust-over-time', STORY_SECTIONS.overTime.label], ['trusted-for', STORY_SECTIONS.contexts.label]] as const).map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="inline-flex items-center min-h-[36px] px-3 rounded-lg border border-white/10 bg-white/[0.03] text-sm text-[#B5BDC6] hover:text-white hover:border-accent/40">{label}</a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-8 space-y-3">
        {view.groups.map((g) => (
          <details key={g.id} id={g.id} className="group rounded-2xl border border-white/[0.08] bg-[#0F1113]/80" data-testid="how-group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-white font-semibold [&::-webkit-details-marker]:hidden">
              <span>
                {g.title}
                <span className="ml-2 text-xs font-normal text-[#7A838D]">{g.questions.length}</span>
              </span>
              <ChevronDown aria-hidden className="w-4 h-4 text-[#7A838D] transition-transform group-open:rotate-180" />
            </summary>
            <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
              {g.questions.map((q) => (
                <section key={q.id} id={q.id} className="scroll-mt-24 px-5 py-4" data-testid="how-question">
                  <h2 className="text-base font-semibold text-white">{q.q}</h2>
                  <p className="mt-1.5 text-sm text-[#B5BDC6] leading-relaxed">{q.a}</p>
                  {q.link && (q.link.external ? (
                    <a href={q.link.href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-accent hover:text-[#ffc35a]" data-testid="how-external-link">{q.link.text} →</a>
                  ) : (
                    <Link href={q.link.href} className="mt-2 inline-block text-sm text-accent hover:text-[#ffc35a]">{q.link.text} →</Link>
                  ))}
                </section>
              ))}
            </div>
          </details>
        ))}
      </div>
      <OpenFromHash />
    </div>
  )
}
