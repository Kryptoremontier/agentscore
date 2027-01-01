import { cache } from 'react'
import type { Metadata } from 'next'
import { checkCard } from '@/lib/check-data'
import type { CheckCard } from '@/lib/check-agent'
import { encodeForCache } from '@/lib/json-codec'
import { AGENT_PAGE_DESCRIPTION, TIER_UNREAD } from '@/lib/people-copy'
import AgentDetail from './agent-detail-client'

/**
 * /agents/[id] (Etap 19 A): the page's own HTML has the agent's name and the people who spoke. They come from the
 * answer the list, /check and the gate already share (lib/check-data.ts), so nothing new is read; the rest is
 * read in the browser as before (agent-detail-client.tsx) and takes this card's place.
 *
 * It never waits for long and never says "nobody" for a failed read: an answer that is not there in
 * FIRST_HTML_WAIT_MS leaves the older page, which reads for itself.
 */
export const dynamic = 'force-dynamic'

const FIRST_HTML_WAIT_MS = 4_000

const firstCard = cache(async (id: string): Promise<CheckCard | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((done) => { timer = setTimeout(() => done(null), FIRST_HTML_WAIT_MS) })
  const card = await Promise.race([checkCard(id).catch(() => null), late])
  clearTimeout(timer)
  return card && typeof card !== 'string' ? card : null
})

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const card = await firstCard(params.id)
  if (!card) return { title: 'An agent · AgentScore', description: AGENT_PAGE_DESCRIPTION }
  const description = card.line.claim ?? TIER_UNREAD
  const images = [{ url: `/check/${card.id}/og`, width: 1200, height: 630, alt: card.name }]
  return {
    title: `${card.name} · AgentScore`,
    description,
    alternates: { canonical: `/agents/${card.id}` },
    openGraph: { title: card.name, description, images },
    twitter: { card: 'summary_large_image', title: card.name, description, images },
  }
}

export default async function AgentDetailPage({ params }: { params: { id: string } }) {
  const card = await firstCard(params.id)
  return <AgentDetail first={card ? encodeForCache(card) : null} />
}
