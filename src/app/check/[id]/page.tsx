import Link from 'next/link'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { isAddress } from 'viem'
import { PageBackground } from '@/components/shared/PageBackground'
import { CheckBox, CheckChange } from '@/components/check/CheckBox'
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
import { CHECK_TITLE, CHECK_NOT_FOUND, CHECK_BROWSE, CHECK_IMAGE_ALT, TIER_UNREAD } from '@/lib/people-copy'
import { getTrustStory } from '@/lib/trust-story-data'
import { getArpUsage } from '@/lib/arp-usage'
import { getHonestWarnings } from '@/lib/honest-warnings-data'
import { TrustOverTimeCard, TrustOverTimeUnread } from '@/components/trust/TrustOverTimeCard'

/**
 * /check/[id] — one agent's card at an address a person can share (Etap 7 Run B). The same card as
 * /check, read the same way (lib/check-data.ts), with its permalink and "Share on X"; the link
 * previews as the same card (./og — the same data, its age printed on it). Etap 18: what stood under the
 * card is in its rows: every trust event (the landing's reader, the same <3-events rule), the wallet's own
 * trust, and the builder's door. Etap 9: `?for=<context-slug>` is a trust link — the trust dialog starts on
 * that context — and the "Built it?" row hands that link out (BuilderDoor).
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

export default async function CheckCardPage({ params, searchParams }: { params: { id: string }; searchParams?: { for?: string | string[]; v?: string | string[]; wallet?: string | string[] } }) {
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
  const found = typeof card === 'string' ? null : card
  return (
    <PageBackground image="wave" opacity={0.2} className={found ? '!min-h-0' : undefined}>
      <main className={`four-sizes max-w-2xl mx-auto px-4 sm:px-6 ${found ? 'pt-[4.5rem] lg:pt-24 pb-4 lg:pb-6' : 'pt-24 pb-28 lg:pb-16'}`}>
        {/* Etap 18: the title and the big field fold into one line: what was looked up, and "Change". */}
        {found ? <CheckChange address={found.item?.address ?? `${found.id.slice(0, 10)}…${found.id.slice(-6)}`} q={found.item?.address ?? found.name} /> : <CheckBox />}
        <div className={found ? 'mt-2 space-y-4' : 'mt-8 space-y-4'}>
          {/* Found by the wallet that registered it: the wallet is a person, and has a record of their own. */}
          {typeof searchParams?.wallet === 'string' && isAddress(searchParams.wallet, { strict: false }) && <WalletRecordLink wallet={searchParams.wallet} />}
          {found ? (
            <CheckResultCard
              encoded={encodeForCache(found)}
              askSlug={ask?.slug ?? null}
              usage={usage}
              warnings={warnings}
              read={read}
              versionNamed={typeof searchParams?.v === 'string' && searchParams.v ? (searchParams.v.length > 200 ? `${searchParams.v.slice(0, 200)}…` : searchParams.v) : null}
              // Your trust (Etap 9c): the connected wallet's trust in this agent, and taking it back.
              yourTrust={<CheckYourTrust agentId={found.id} />}
              events={story === null || (story.status === 'ok' && story.events.length === 0) ? null
                : story.status !== 'ok' ? <TrustOverTimeUnread bare /> : (
                  <TrustOverTimeCard
                    agentId={found.id}
                    agentName={found.name}
                    events={story.events}
                    names={story.names}
                    first={story.first}
                    people={found.attesters ? found.attesters.length : new Set(story.events.map((e) => e.wallet.toLowerCase())).size}
                    against={found.against?.length ?? 0}
                    tier={found.tier}
                    readAt={[found.dataReadAt, story.readAt].sort()[0]}
                    now={now}
                    compact
                    bare
                  />
                )}
              builder={(
                <>
                  <BuilderDoor
                    id={found.id}
                    name={found.name}
                    people={found.attesters ? found.attesters.length : null}
                    initialSlug={(ask ?? best)?.slug ?? null}
                    // An item's link is by its address (Etap 10b): the same link works before and after its atom exists.
                    address={found.origin === 'item' ? found.item?.address ?? null : null}
                  />
                  <CheckShare id={found.id} name={found.name} people={found.attesters ? found.attesters.length : null} />
                </>
              )}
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
        </div>
      </main>
    </PageBackground>
  )
}
