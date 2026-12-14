import type { Metadata } from 'next'
import { DECLARED_TOPICS_TITLE, DECLARED_TOPICS_PURPOSE } from '@/lib/people-copy'
import { TopicsClient } from './topics-client'

/**
 * /archive/topics (Etap 14 Run B): declared topics, what agents say about themselves (the free-text
 * objects of older "is skilled in" triples). They used to be listed under the trust contexts on
 * /domains; they count for nothing, so they are in the archive. The client is the one that was on
 * /domains, without its trust-context section (that is /domains itself now).
 */
export const metadata: Metadata = {
  title: `${DECLARED_TOPICS_TITLE} · AgentScore`,
  description: DECLARED_TOPICS_PURPOSE,
}

export default function DeclaredTopicsPage() {
  return <TopicsClient />
}
