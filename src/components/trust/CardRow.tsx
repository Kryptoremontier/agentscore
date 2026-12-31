'use client'

/**
 * A row of the card (Etap 18): what is not the answer stands behind one, closed, with an arrow. A plain
 * <details>: it opens without JavaScript, and what is in it is in the page for a reader that never opens
 * it. No box in a box: the content has no frame of its own.
 *
 * A link that names the row (`/check/<id>#builder`) opens it and brings it into sight.
 */

import { useEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { ReportBugLink } from '@/components/layout/ReportBugLink'

/** The look of a row, for the one that is a button of its page's own. */
export const CARD_ROW_CLASS = 'flex w-full min-h-[56px] items-center justify-between gap-3 py-2 text-left text-base text-white hover:text-[#E8B84B]'
const ARROW = 'h-5 w-5 flex-shrink-0 text-[#7A838D]'

/** The rows of one card, under one hairline each. */
export function CardRows({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`divide-y divide-white/[0.08] border-y border-white/[0.08] ${className}`} data-testid="card-rows">{children}</div>
}

export function CardRow({ title, answer = null, note = null, testId, id, startOpen = false, children }: {
  title: string
  /** What the row's content says, in a few words: then the title is the small line over it, and the answer is what is read. */
  answer?: string | null
  /** A few words beside the title, only when they are news: a failed read, a count of reports. */
  note?: string | null
  testId: string
  /** The row's anchor. */
  id?: string
  startOpen?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!id) return
    const openIfNamed = () => {
      const el = ref.current
      if (!el || window.location.hash !== `#${id}`) return
      el.open = true
      el.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    openIfNamed()
    window.addEventListener('hashchange', openIfNamed)
    return () => window.removeEventListener('hashchange', openIfNamed)
  }, [id])
  return (
    <details ref={ref} id={id} open={startOpen || undefined} className="group/row scroll-mt-24" data-testid={testId}>
      <summary className={`${CARD_ROW_CLASS} cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden`} data-testid={`${testId}-open`}>
        {answer ? (
          <span className="min-w-0">
            <span className="block text-sm text-[#B5BDC6]">{title}</span>
            <span className="block [overflow-wrap:anywhere]" data-testid={`${testId}-answer`} aria-live="polite">{answer}</span>
          </span>
        ) : <span className="min-w-0">{title}</span>}
        <span className="flex flex-shrink-0 items-center gap-2 text-sm text-[#B5BDC6]">
          {note}
          <ChevronRight aria-hidden className={`${ARROW} transition-transform group-open/row:rotate-90 motion-reduce:transition-none`} />
        </span>
      </summary>
      <div className="pb-5 pt-1">{children}</div>
    </details>
  )
}

/** A row that leads to another page. */
export function CardRowLink({ title, href, testId }: { title: string; href: string; testId: string }) {
  return (
    <Link href={href} className={CARD_ROW_CLASS} data-testid={testId}>
      <span className="min-w-0">{title}</span>
      <ChevronRight aria-hidden className={ARROW} />
    </Link>
  )
}

/** The last row of every card: the report form, with the card named in it. */
export function CardRowReport({ title, message, testId }: { title: string; message: string; testId: string }) {
  return <ReportBugLink label={title} initialMessage={message} testId={testId} arrow className={CARD_ROW_CLASS} />
}
