'use client'

/**
 * The "First 100" mark (Etap 14h, lib/first-100.ts): a small neutral chip, "First 100 · #7", beside a
 * name in the People block, on the public record and on You. A wallet inside its first days sees
 * "On the way to First 100 · counts from <date>" where `showPending` is set (its own pages).
 * Nothing is drawn while the marks are in flight, when their read failed, or for a wallet with none:
 * a failed read is never "no mark". It is a mark, never a count: a neutral chip with the amber hairline.
 */

import Link from 'next/link'
import { FIRST_HUNDRED, firstMarkOf } from '@/lib/first-100'
import type { FirstHundredState } from '@/lib/use-first-100'
import { firstMark, firstMarkTitle, firstOnTheWay, FIRST_MARK_HOW } from '@/lib/people-copy'

export function FirstMark({ wallet, first, showPending = false, className = '' }: { wallet: string; first: FirstHundredState; showPending?: boolean; className?: string }) {
  if (!first) return null
  const mark = firstMarkOf(first, wallet)
  if (mark.state === 'holder') {
    return (
      <Link
        href={FIRST_MARK_HOW}
        className={`inline-block align-baseline rounded-full border border-[#C8963C]/40 bg-white/[0.04] px-2 py-px font-sans text-[11px] leading-5 text-[#E8D9B8] whitespace-nowrap hover:border-[#C8963C] ${className}`}
        title={firstMarkTitle(FIRST_HUNDRED, mark.number)}
        data-testid="first-mark"
        data-number={mark.number}
      >
        {firstMark(FIRST_HUNDRED, mark.number)}
      </Link>
    )
  }
  if (mark.state === 'pending' && showPending) {
    return (
      <Link href={FIRST_MARK_HOW} className={`inline-block text-xs text-[#B5BDC6] hover:underline ${className}`} data-testid="first-on-the-way">
        {firstOnTheWay(FIRST_HUNDRED, mark.countsFrom)}
      </Link>
    )
  }
  return null
}
