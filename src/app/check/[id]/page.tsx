import Link from 'next/link'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isAddress } from 'viem'
import { PageBackground } from '@/components/shared/PageBackground'
import { CheckBox } from '@/components/check/CheckBox'
import { CheckResultCard } from '@/components/check/CheckResultCard'
import { checkReadOf } from '@/lib/check-read'
import { CheckShare } from '@/components/check/CheckShare'
import { BuilderDoor } from '@/components/check/BuilderDoor'
import { CheckYourTrust } from '@/components/check/CheckYourTrust'
import { CheckUnread } from '@/components/check/CheckUnread'
import { checkCard, builderContext } from '@/lib/check-data'
import { nameInPath } from '@/lib/person-by-name'
import { WalletRecordLink } from '@/components/check/WalletRecordLink'
import { contextBySlug } from '@/lib/trust-contexts'
import { encodeForCache } from '@/lib/json-codec'
import { CHECK_TITLE, CHECK_NOT_FOUND, CHECK_BROWSE, CHECK_IMAGE_ALT, TIER_UNREAD, OVER_TIME_NOBODY, STORY_SECTIONS } from '@/lib/people-copy'
import { getTrustStory } from '@/lib/trust-story-data'
import { getArpUsage } from '@/lib/arp-usage'
import { getHonestWarnings } from '@/lib/honest-warnings-data'
import { TrustOverTimeCard, TrustOverTimeUnread } from '@/components/trust/TrustOverTimeCard'

/**
 * /check/[id] — one agent's card at an address a person can share (Etap 7 Run B). The same card as
 * /check, read the same way (lib/check-data.ts), with its permalink and "Share on X"; the link
 * previews as the same card (./og — the same data, its age printed on it). Under it (Etap 8b Run B):
 * the landing's trust-over-time card in compact form — the same reader, the same <3-events rule.
 * Etap 9, the builder's door: `?for=<context-slug>` is a trust link — the trust dialog starts on
 * that context — and the block under the card hands that link out (BuilderDoor).
 */
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const card = await checkCard(params.id)
  if (typeof card === 'string') return { title: `${CHECK_TITLE} · AgentScore` }
  const description = card.line.claim ?? TIER_UNREAD
  // The preview is ./og (a no-store route): the same card, its data's age printed on it.
  const images = [{ url: `/check/${card.id}/og`, width: 1200, height: 630, alt: CHECK_IMAGE_ALT }]
  return {
    title: `${card.name} · ${CHECK_TITLE} · AgentScore`,
    description,
    openGraph: { title: card.name, description, images },
    twitter: { card: 'summary_large_image', title: card.name, description, images },
  }
}

export default async function CheckCardPage({ params, searchParams }: { params: { id: string }; searchParams?: { for?: string | string[]; wallet?: string | string[] } }) {
  // An ENS name is a person (Etap 16): /check resolves it to their public record.
  const person = nameInPath(params.id)
  if (person) redirect(`/check?q=${encodeURIComponent(person)}`)
  const card = await checkCard(params.id)
  // What agents report through ARP (Etap 13): items only, beside the card's own reads. A failed read is null → the line says so.
  const isItem = typeof card !== 'string' && card.origin === 'item'
  // The two honest warnings (Etap 12): only where somebody has spoken; a failed read is null → no line.
  const spoken = typeof card !== 'string' && ((card.attesters?.length ?? 0) > 0 || (card.against?.length ?? 0) > 0)
  // Etap 14c — what we read about it (kind, declared category, atom): never throws, a failed read says so.
  const [story, best, usage, warnings, read] = typeof card !== 'string'
    ? await Promise.all([getTrustStory(card.id), builderContext(card), isItem ? getArpUsage(card.id) : undefined, spoken ? getHonestWarnings(card.id) : undefined, checkReadOf(card)])
    : [null, null, undefined, undefined, undefined]
  // A trust link names its context (`?for=<slug>`); an unknown slug names none.
  const forParam = Array.isArray(searchParams?.for) ? searchParams?.for[0] : searchParams?.for
  const ask = contextBySlug(forParam)
  const now = new Date().toISOString()
  return (
    <PageBackground image="wave" opacity={0.2}>
      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-24 pb-28 lg:pb-16">
        <CheckBox />
        <div className="mt-8 space-y-4">
          {/* Found by the wallet that registered it: the wallet is a person, and has a record of their own. */}
          {typeof searchParams?.wallet === 'string' && isAddress(searchParams.wallet, { strict: false }) && <WalletRecordLink wallet={searchParams.wallet} />}
          {typeof card !== 'string' ? (
            <CheckResultCard
              encoded={encodeForCache(card)}
              askSlug={ask?.slug ?? null}
              usage={usage}
              warnings={warnings}
              read={read}
              footer={<CheckShare id={card.id} name={card.name} people={card.attesters ? card.attesters.length : null} />}
            />
          ) : card === 'not-found' ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="check-notfound">
              <p className="text-white">{CHECK_NOT_FOUND}</p>
              <Link href="/agents" className="mt-3 inline-block text-sm text-[#C8963C] hover:underline">{CHECK_BROWSE}</Link>
            </div>
          ) : (
            // Couldn't read (Etap 9d): our read failed, not the agent missing; when, and try again.
            <div data-testid="check-unread"><CheckUnread attemptedAt={now} /></div>
          )}
          {/* Your trust (Etap 9c): the connected wallet's trust in this agent, and taking it back. */}
          {typeof card !== 'string' && <CheckYourTrust agentId={card.id} />}
          {typeof card !== 'string' && (
            <BuilderDoor
              id={card.id}
              name={card.name}
              people={card.attesters ? card.attesters.length : null}
              initialSlug={(ask ?? best)?.slug ?? null}
              // An item's link is by its address (Etap 10b): the same link works before and after its atom exists.
              address={card.origin === 'item' ? card.item?.address ?? null : null}
            />
          )}
          {typeof card !== 'string' && story && (
            story.status !== 'ok' ? <TrustOverTimeUnread compact />
            // An item nobody has spoken about (Etap 10b): its card already says so, in the words for a tool.
            : story.events.length === 0 ? card.origin === 'item' ? null : (
              <div className="rounded-2xl border border-white/10 bg-[#111318]/85 p-4" data-testid="trust-over-time" data-state="none">
                <p className="eyebrow text-[#7A838D]">{STORY_SECTIONS.overTime.label}</p>
                <p className="mt-3 text-sm text-[#B5BDC6]">{OVER_TIME_NOBODY}</p>
              </div>
            ) : (
              <TrustOverTimeCard
                agentId={card.id}
                agentName={card.name}
                events={story.events}
                names={story.names}
                first={story.first}
                people={card.attesters ? card.attesters.length : new Set(story.events.map((e) => e.wallet.toLowerCase())).size}
                against={card.against?.length ?? 0}
                tier={card.tier}
                readAt={[card.dataReadAt, story.readAt].sort()[0]}
                now={now}
                compact
              />
            )
          )}
        </div>
      </main>
    </PageBackground>
  )
}
