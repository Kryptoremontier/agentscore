'use client'

/**
 * A person's public record (Etap 14, `/profile/[address]`), drawn from lib/public-record.ts. What
 * the wallet said: the agent or tool, the trust context, Trust or Against, since when, "counts
 * from" while pending, "redeemed on" for one taken back. "This is a record, not a rank.": no
 * amount, no gain, no score, no place among people (P6, P7). A failed read says so, never empty.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAccount } from 'wagmi'
import type { RecordEntry } from '@/lib/public-record'
import { SIDE_COLOR } from '@/lib/people-block'
import { ContextIcon } from '@/components/trust/ContextIcon'
import { PersonName } from '@/components/shared/PersonName'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { FirstMark } from '@/components/people/FirstMark'
import { BuilderMark } from '@/components/people/BuilderMark'
import { useFirstHundred } from '@/lib/use-first-100'
import {
  RECORD_PURPOSE, RECORD_NOT_RANK, RECORD_UNREAD, RECORD_EMPTY, RECORD_EMPTY_LINK, RECORD_OWN, RECORD_OWN_LINK,
  RECORD_DATES_UNREAD, recordSince, recordRedeemedOn, recordCount, countsFromLine, SIDE_LABEL, SHOWN_KIND_LABEL,
} from '@/lib/people-copy'

export interface PublicRecordViewProps {
  address: string
  /** null = the read failed. */
  entries: RecordEntry[] | null
  /** Your own record: a link to You. */
  own?: boolean
}

export function PublicRecordView({ address, entries, own = false }: PublicRecordViewProps) {
  const first = useFirstHundred()
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-24 pb-28 lg:pb-16" data-testid="record-page">
      <h1 className="text-3xl font-extrabold tracking-display leading-display text-white break-words">
        <PersonName wallet={address} />
      </h1>
      <PagePurpose className="mt-2 text-[#B5BDC6]">{RECORD_PURPOSE}</PagePurpose>
      <p className="mt-1 font-mono text-xs text-[#7A838D] break-all" data-testid="record-wallet">{address}</p>
      {/* Etap 17: who is speaking. The wallet that owns AgentScore says so on its own record. */}
      <BuilderMark wallet={address} className="mt-3 mr-2" />
      {/* Etap 14h: the "First 100" mark, or the day this wallet's first statement would count. */}
      <FirstMark wallet={address} first={first} showPending className="mt-3" />
      <p className="mt-3 text-sm text-[#C8963C]" data-testid="record-not-rank">{RECORD_NOT_RANK}</p>
      {own && (
        <p className="mt-3 text-sm text-[#B5BDC6]" data-testid="record-own">
          {RECORD_OWN}{' '}<Link href="/profile" className="text-[#C8963C] hover:underline">{RECORD_OWN_LINK} →</Link>
        </p>
      )}

      {entries === null ? (
        <section className="mt-8 rounded-2xl border border-white/10 bg-[#111318]/85 p-5" data-testid="record-unread">
          <p className="text-[#B5BDC6]">{RECORD_UNREAD}</p>
        </section>
      ) : entries.length === 0 ? (
        <section className="mt-8 rounded-2xl border border-white/10 bg-[#111318]/85 p-5" data-testid="record-empty">
          <p className="text-white">{RECORD_EMPTY}</p>
          <Link href="/agents" className="mt-3 inline-block text-sm font-medium text-[#C8963C] hover:underline">{RECORD_EMPTY_LINK} →</Link>
        </section>
      ) : (
        <section className="mt-8 rounded-2xl border border-[#C8963C]/15 bg-[#111318]/85 p-4 sm:p-5" data-testid="record-list" data-count={entries.length}>
          <p className="text-xs text-[#7A838D]">{recordCount(entries.length)}</p>
          <ul className="mt-2 divide-y divide-white/[0.06]">
            {entries.map((e) => <RecordLine key={e.key} e={e} />)}
          </ul>
        </section>
      )}
    </div>
  )
}

function RecordLine({ e }: { e: RecordEntry }) {
  const when = e.since === null
    ? RECORD_DATES_UNREAD
    : [recordSince(e.since), e.redeemedAt !== null ? recordRedeemedOn(e.redeemedAt) : null, e.countsFrom !== null ? countsFromLine(e.countsFrom) : null].filter(Boolean).join(' · ')
  return (
    <li className="py-3" data-testid="record-line" data-side={e.side} data-state={e.redeemedAt !== null ? 'redeemed' : e.counts ? 'counts' : 'pending'}>
      <p className="text-white break-words">
        <Link href={e.subject.href} className="font-medium hover:underline">{e.subject.name}</Link>
        <span className="ml-2 text-[11px] text-[#7A838D]" data-testid="record-kind">{SHOWN_KIND_LABEL[e.subject.kind]}</span>
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-[#B5BDC6]">
        <span className="inline-flex items-center gap-1 text-[#C8963C]"><ContextIcon label={e.context.label} className="w-3.5 h-3.5" /></span>
        <span>{e.context.label}</span>
        <span aria-hidden>·</span>
        <span style={{ color: SIDE_COLOR[e.side] }} data-side-word>{SIDE_LABEL[e.side]}</span>
        <span aria-hidden>·</span>
        <span className={e.redeemedAt !== null ? 'text-[#7A838D]' : ''} data-testid="record-when">{when}</span>
      </p>
    </li>
  )
}

/** The page's client part: knows whether the record is the connected wallet's own. */
export function PublicRecord(props: Omit<PublicRecordViewProps, 'own'>) {
  const { address: mine } = useAccount()
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  const own = mounted && !!mine && mine.toLowerCase() === props.address.toLowerCase()
  return <PublicRecordView {...props} own={own} />
}
