/**
 * An empty page or block says what to do next (Etap 14 Run B): one sentence and one way forward. A
 * link, or one button when the way forward is clearing the page's own filter. Never "No data"; a read
 * that failed is not empty and never draws this (it says "couldn't read").
 */

import Link from 'next/link'
import type { EmptyNextCopy } from '@/lib/people-copy'

export function EmptyNext({ copy, onAction, testId = 'empty-next', className = '' }: {
  copy: EmptyNextCopy
  /** For a copy without `href`: what the button does (clear the filter). */
  onAction?: () => void
  testId?: string
  className?: string
}) {
  return (
    <p className={`text-sm text-[#B5BDC6] ${className}`} data-testid={testId} data-empty-next>
      {copy.line}{' '}
      {copy.href ? (
        <Link href={copy.href} className="font-semibold text-accent hover:text-[#ffc35a] whitespace-nowrap">{copy.link} →</Link>
      ) : (
        <button type="button" onClick={onAction} className="font-semibold text-accent hover:text-[#ffc35a] whitespace-nowrap">{copy.link}</button>
      )}
    </p>
  )
}
