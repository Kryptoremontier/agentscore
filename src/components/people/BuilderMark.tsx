/**
 * "builds AgentScore" (Etap 17, lib/builder-wallet.ts): a small neutral label beside the wallet that
 * owns AgentScore, wherever a person is listed: the People block, the gate's people, the public
 * record. It says who is speaking. It is not a mark of merit and it changes no count: a grey chip,
 * and no link. Nothing is drawn for any other wallet.
 */

import { BUILDS_AGENTSCORE, BUILDS_AGENTSCORE_MEANS, buildsAgentScore } from '@/lib/builder-wallet'

export function BuilderMark({ wallet, className = '' }: { wallet: string; className?: string }) {
  if (!buildsAgentScore(wallet)) return null
  return (
    <span
      className={`inline-block align-baseline rounded-full border border-white/20 bg-white/[0.04] px-2 py-px font-sans text-[11px] font-normal leading-5 tracking-normal text-[#B5BDC6] whitespace-nowrap ${className}`}
      title={BUILDS_AGENTSCORE_MEANS}
      data-testid="builder-mark"
    >
      {BUILDS_AGENTSCORE}
    </span>
  )
}
