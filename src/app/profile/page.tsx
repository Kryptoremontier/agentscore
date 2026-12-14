import type { Metadata } from 'next'
import { PageBackground } from '@/components/shared/PageBackground'
import { YouPage } from '@/components/you/YouPage'
import { YOU_TITLE, YOU_PURPOSE } from '@/lib/people-copy'

/**
 * /profile — You (Etap 14, the owner's map: More → You, with a wallet connected). Everything the
 * connected wallet said and everything it holds, each with a way to redeem it
 * (components/you/YouPage.tsx). The older tabs (My Agents, Supporting, P&L, Evaluator, Badges,
 * Settings) are gone: every position they showed is in one of the three blocks.
 */
export const metadata: Metadata = {
  title: `${YOU_TITLE} · AgentScore`,
  description: YOU_PURPOSE,
}

export default function ProfilePage() {
  return (
    <PageBackground image="wave" opacity={0.2}>
      <YouPage />
    </PageBackground>
  )
}
