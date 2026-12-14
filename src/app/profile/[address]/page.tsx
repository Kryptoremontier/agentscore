import Link from 'next/link'
import type { Metadata } from 'next'
import { isAddress, getAddress } from 'viem'
import { PageBackground } from '@/components/shared/PageBackground'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { PublicRecord } from '@/components/people/PublicRecord'
import { readPublicRecord, type RecordEntry } from '@/lib/public-record'
import { RECORD_TITLE, RECORD_PURPOSE, RECORD_INVALID, RECORD_INVALID_LINK } from '@/lib/people-copy'

/**
 * /profile/[address] — a person's public record (Etap 14): what this wallet said about agents and
 * tools, and when. Read on the server (lib/public-record.ts); a failed read is "couldn't read",
 * never an empty record. No amount, no gain, no score, no rank.
 */
export const dynamic = 'force-dynamic'

export function generateMetadata({ params }: { params: { address: string } }): Metadata {
  const ok = isAddress(params.address)
  return { title: `${ok ? getAddress(params.address) : RECORD_TITLE} · ${RECORD_TITLE} · AgentScore`, description: RECORD_PURPOSE }
}

export default async function PublicRecordPage({ params }: { params: { address: string } }) {
  if (!isAddress(params.address)) {
    return (
      <PageBackground image="wave" opacity={0.2}>
        <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-24 pb-28 lg:pb-16" data-testid="record-invalid">
          <h1 className="text-3xl font-extrabold tracking-display leading-display text-white">{RECORD_TITLE}</h1>
          <PagePurpose className="mt-2 text-[#B5BDC6]">{RECORD_INVALID}</PagePurpose>
          <Link href="/check" className="mt-4 inline-block text-sm font-medium text-[#C8963C] hover:underline">{RECORD_INVALID_LINK} →</Link>
        </main>
      </PageBackground>
    )
  }
  const address = getAddress(params.address)
  let entries: RecordEntry[] | null
  try {
    entries = await readPublicRecord(address)
  } catch (err) {
    console.error('[public-record] read failed', err)
    entries = null
  }
  return (
    <PageBackground image="wave" opacity={0.2}>
      <PublicRecord address={address} entries={entries} />
    </PageBackground>
  )
}
