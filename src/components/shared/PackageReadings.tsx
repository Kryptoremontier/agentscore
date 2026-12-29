/**
 * A bare package name was typed ("react"): the two things it can be, as links (Etap 17).
 * Plain links, never prefetched: nothing is looked up until the person chooses one.
 */

import { packageReadingsOf } from '@/lib/package-readings'
import { PACKAGE_READINGS } from '@/lib/people-copy'

export function PackageReadings({ asked, hrefOf, className = '' }: { asked: string; hrefOf: (address: string) => string; className?: string }) {
  const readings = packageReadingsOf(asked)
  if (!readings.length) return null
  return (
    <div className={className} data-testid="package-readings">
      <p className="text-white [overflow-wrap:anywhere]">{PACKAGE_READINGS.line(asked.trim())}</p>
      <ul className="mt-2 space-y-1">
        {readings.map((r) => (
          <li key={r.host}>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a Link would prefetch the page, and with it the lookup */}
            <a href={hrefOf(r.address)} className="inline-flex min-h-[44px] flex-wrap items-center gap-x-2 text-[#C8963C] hover:underline" data-testid={`package-reading-${r.host}`}>
              <span>{PACKAGE_READINGS.host[r.host]}</span>
              <span className="break-all font-mono text-xs text-[#B5BDC6]">{r.address}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-[#7A838D]">{PACKAGE_READINGS.note}</p>
    </div>
  )
}
