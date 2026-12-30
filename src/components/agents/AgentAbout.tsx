'use client'

/**
 * What is known about a listed agent (Etap 18: the "About it" row of its page): its description, when it was
 * registered and the wallet it names. It was the page's header and its About tab; none of it says who trusts it.
 */

import { Copy, ExternalLink } from 'lucide-react'
import { formatDate } from '@/lib/format'
import type { Agent } from '@/types/agent'

export function AgentAbout({ agent }: { agent: Agent }) {
  const wallet = agent.walletAddress
  return (
    <div className="text-sm text-[#B5BDC6]" data-testid="agent-about">
      <p>{agent.description || 'No description provided for this agent.'}</p>
      <p className="mt-1 text-[#7A838D]">Registered {formatDate(agent.createdAt)}. Platform: {agent.platform}.</p>
      {wallet && (
        <p className="mt-1 flex items-center gap-2">
          <span className="text-[#7A838D]">Wallet:</span>
          <code className="font-mono">{wallet.slice(0, 6)}...{wallet.slice(-4)}</code>
          <button type="button" onClick={() => { navigator.clipboard.writeText(wallet) }} aria-label="Copy the wallet's address" className="flex h-11 w-11 items-center justify-center hover:text-white"><Copy aria-hidden className="h-4 w-4" /></button>
          <a href={`https://basescan.org/address/${wallet}`} target="_blank" rel="noopener noreferrer" aria-label="Open the wallet on BaseScan" className="flex h-11 w-11 items-center justify-center hover:text-white"><ExternalLink aria-hidden className="h-4 w-4" /></a>
        </p>
      )}
    </div>
  )
}
