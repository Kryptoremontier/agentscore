import type { Metadata } from 'next'
import { createPublicClient, http, type PublicClient } from 'viem'
import { intuitionTestnet } from '@0xintuition/protocol'
import { PageBackground } from '@/components/shared/PageBackground'
import { HowPageView } from '@/components/how/HowPage'
import { howView, readHowFee, readHowMinimums } from '@/lib/how-questions'
import { HOW_TITLE, HOW_PURPOSE } from '@/lib/people-copy'

/**
 * /how (Etap 14 Run B): the questions people will ask. Rendered on the server: the answers come from
 * the rule constants, and the fee, the contract's minimum deposit and its creation costs are read when the page is made (a failed read is
 * said, never a number). Regenerated every 5 minutes.
 */
export const revalidate = 300

export const metadata: Metadata = {
  title: `${HOW_TITLE} · AgentScore`,
  description: HOW_PURPOSE,
}

export default async function HowPage() {
  const pub = createPublicClient({
    chain: intuitionTestnet,
    transport: http(process.env.NEXT_PUBLIC_INTUITION_RPC_URL || 'https://testnet.rpc.intuition.systems/http'),
  }) as PublicClient
  const [fee, minimums] = await Promise.all([readHowFee(pub), readHowMinimums(pub)])
  return (
    <PageBackground image="wave" opacity={0.2}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-28 lg:pb-16">
        <HowPageView view={howView(fee, minimums)} />
      </div>
    </PageBackground>
  )
}
