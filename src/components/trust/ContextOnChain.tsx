'use client'

/**
 * "?" next to a trust context whose shown name is not its atom's label on Intuition (Etap 14e):
 * "Design / Creative" is the atom `design`. One sentence: what the atom is called, that the shown name
 * is ours, and that the gate takes either. A context whose name IS its label draws nothing.
 */

import { InfoPopover } from '@/components/shared/Explainer'
import { contextByName } from '@/lib/trust-contexts'
import { hasDisplayName } from '@/lib/canonical-domains'
import { CONTEXT_ON_CHAIN, HOW_MORE } from '@/lib/people-copy'

export function ContextOnChain({ label, className = '' }: { label: string; className?: string }) {
  const context = contextByName(label)
  if (!context || !hasDisplayName(context)) return null
  return (
    <InfoPopover
      label={CONTEXT_ON_CHAIN.label}
      button="?"
      testId="context-on-chain"
      term={context.onChainLabel}
      buttonClassName={`relative z-10 inline-flex items-center justify-center w-4 h-4 flex-shrink-0 rounded-full border border-[#C8963C]/40 text-[#C8963C] text-[10px] font-bold leading-none align-middle hover:bg-[#C8963C]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 ${className}`}
    >
      {CONTEXT_ON_CHAIN.text(context.label, context.onChainLabel)}
      <a href="/how#trust-contexts" className="mt-2 block text-[#C8963C] underline underline-offset-2 hover:text-[#E8B84B]" data-testid="explainer-how">
        {HOW_MORE} →
      </a>
    </InfoPopover>
  )
}
