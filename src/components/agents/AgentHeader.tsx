'use client'

import { PagePurpose } from '@/components/shared/PagePurpose'
import { PAGE_PURPOSE } from '@/lib/people-copy'
import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Shield, ExternalLink, Copy } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import type { Agent } from '@/types/agent'
import type { AgentTierResult } from '@/lib/agent-tier'
import { AgentTierChip } from '@/components/agents/AgentTierChip'
import { Explainer } from '@/components/shared/Explainer'

interface AgentHeaderProps {
  agent: Agent
  /** The agent tier (attestations only, lib/agent-tier.ts); null = loading or unknown. */
  tier: AgentTierResult | null
  tierLoading: boolean
  /** Primary action slot rendered directly under the agent name — the hero CTA. */
  action?: ReactNode
  /** The stat row + Backers line (components/profile/ProfileStatRow) — the modal's, full width. */
  stats?: ReactNode
}

export function AgentHeader({ agent, action, stats, tier, tierLoading }: AgentHeaderProps) {
  const handleCopyAddress = () => {
    if (agent.walletAddress) {
      navigator.clipboard.writeText(agent.walletAddress)
      // TODO: Show toast notification
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl p-5 sm:p-8"
    >
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Left: Agent Info */}
        <div className="flex-1">
          <div className="flex items-start gap-4 mb-6">
            {/* Avatar */}
            <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-primary to-accent-cyan flex items-center justify-center flex-shrink-0">
              <Shield className="w-7 h-7 sm:w-10 sm:h-10 text-white" />
            </div>

            {/* Name & Platform — min-w-0 + wrapping: at 390 px a long name (OPEN CLAW's) and the
                tier chip beside it pushed the page 187 px past the screen (Etap 5a). */}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2">
                <h1 className="text-2xl sm:text-3xl break-words min-w-0 font-extrabold tracking-display leading-display">{agent.name}</h1>
                {/* Was a "Verified" badge on every scored agent (verificationLevel is hardcoded
                    'wallet'). The tier comes only from attestations (thesis §6). */}
                <span className="inline-flex items-center gap-1.5">
                  <AgentTierChip tier={tier} loading={tierLoading} size="lg" />
                  <Explainer term="tiers" />
                </span>
              </div>
              <PagePurpose className="mb-2 text-sm text-[#7A838D]">{PAGE_PURPOSE.agent}</PagePurpose>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-text-secondary">
                <Badge variant="secondary">{agent.platform}</Badge>
                <span className="text-sm">
                  Registered {formatDate(agent.createdAt)}
                </span>
              </div>
            </div>
          </div>

          {/* Primary action — hero CTA under the name, above the fold */}
          {action && <div className="mb-6 sm:max-w-xs">{action}</div>}

          {/* Description */}
          {agent.description && (
            <p className="text-text-secondary mb-6">
              {agent.description}
            </p>
          )}

          {/* Addresses */}
          <div className="space-y-3">
            {/* Wallet Address */}
            {agent.walletAddress && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-text-muted">Wallet:</span>
                <code className="font-mono text-text-secondary">
                  {agent.walletAddress.slice(0, 6)}...{agent.walletAddress.slice(-4)}
                </code>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleCopyAddress}
                  className="h-6 w-6 p-0"
                >
                  <Copy className="w-3 h-3" />
                </Button>
                <a
                  href={`https://basescan.org/address/${agent.walletAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button size="sm" variant="ghost" className="h-6 w-6 p-0">
                    <ExternalLink className="w-3 h-3" />
                  </Button>
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* The modal's stat row and Backers line — same component, same data (Etap 5a) */}
      {stats && <div className="mt-6">{stats}</div>}
    </motion.div>
  )
}
