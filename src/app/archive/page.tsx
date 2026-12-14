import Link from 'next/link'
import type { Metadata } from 'next'
import { PageBackground } from '@/components/shared/PageBackground'
import { ARCHIVE_TITLE, ARCHIVE_INTRO, ARCHIVE_SECTIONS } from '@/lib/people-copy'

/**
 * /archive — every frozen section, one line and one link each (Etap 12, plan §8 "Zamrozić": off the
 * menu and the footer, the code untouched, the route working). The footer's one "Archive" link
 * opens it. A static page: no read, nothing that can fail.
 */
export const metadata: Metadata = {
  title: `${ARCHIVE_TITLE} · AgentScore`,
  description: ARCHIVE_INTRO,
}

export default function ArchivePage() {
  return (
    <PageBackground image="wave" opacity={0.2}>
      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-24 pb-28 lg:pb-16" data-testid="archive-page">
        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-display leading-display text-white">{ARCHIVE_TITLE}</h1>
        <p className="mt-4 text-[#B5BDC6] leading-relaxed" data-page-purpose>{ARCHIVE_INTRO}</p>
        <ul className="mt-8 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-[#0F1113]/80">
          {ARCHIVE_SECTIONS.map((s) => (
            <li key={s.name} className="px-5 py-4" data-testid="archive-section">
              <p className="text-white font-semibold">{s.name}</p>
              <p className="mt-1 text-sm text-[#9BA5B0] leading-relaxed">
                {s.line}{' '}
                <Link href={s.href} className="text-accent font-medium hover:text-[#ffc35a]">{s.link}</Link>
              </p>
            </li>
          ))}
        </ul>
      </main>
    </PageBackground>
  )
}
