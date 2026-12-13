'use client'

/**
 * AgentTabs — /agents/[id] tab strip. The first tab is the backers (own-vault positions);
 * the people who trust it are the People block above the tabs (Etap 12f). The About tab
 * no longer hardcodes tags/capabilities/"last active" copy (thesis §6/§9 —
 * no fabricated profile content).
 */

import { motion } from 'framer-motion'
import { FileText, Shield } from 'lucide-react'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { BackersList } from '@/components/profile/BackersList'
import { formatDate } from '@/lib/format'
import type { Agent } from '@/types/agent'
import type { Backer } from '@/lib/agent-profile'
import { BACKERS_HEADING, LEGACY_CLAIMS_COUNTED } from '@/lib/people-copy'

// The former Activity tab rendered generateMockActivities (fabricated
// wallets/amounts/timestamps) — retired. The /agents modal's Activity tab
// reads real signals; a real feed here is a separate task.

interface AgentTabsProps {
  agent: Agent
  /** null = that read failed (shown as unavailable, never as empty). */
  backers: Backer[] | null
  profileLoading: boolean
  /** Count of pre-canonical skill claims (hasAgentSkill / isTrustedFor) — surfaced, not hidden. */
  legacySkillClaimCount?: number
}

export function AgentTabs({ agent, backers, profileLoading, legacySkillClaimCount = 0 }: AgentTabsProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 }}
    >
      <Tabs defaultValue="attestations" className="w-full">
        <TabsList className="w-full lg:w-auto">
          <TabsTrigger value="attestations" className="flex-1 lg:flex-initial">
            <Shield className="w-4 h-4 mr-2" />
            {BACKERS_HEADING}
          </TabsTrigger>
          <TabsTrigger value="overview" className="flex-1 lg:flex-initial">
            <FileText className="w-4 h-4 mr-2" />
            About
          </TabsTrigger>
        </TabsList>

        {/* Backers (own vault). The people who trust it are the People block above (Etap 12f). */}
        <TabsContent value="attestations">
          <div className="glass rounded-xl p-6">
            <BackersList backers={backers} loading={profileLoading} />
          </div>
        </TabsContent>

        {/* About — only what is actually known about the atom */}
        <TabsContent value="overview" className="space-y-6">
          <div className="glass rounded-xl p-6">
            <h3 className="text-xl font-semibold mb-4">About This Agent</h3>
            <div className="space-y-4 text-text-secondary">
              <p>{agent.description || 'No description provided for this agent.'}</p>
              <div className="grid sm:grid-cols-2 gap-4 pt-4">
                <div>
                  <p className="text-sm text-text-muted mb-1">Platform</p>
                  <p className="font-medium text-text-primary capitalize">{agent.platform}</p>
                </div>
                <div>
                  <p className="text-sm text-text-muted mb-1">First Seen</p>
                  <p className="font-medium text-text-primary">{formatDate(agent.createdAt)}</p>
                </div>
              </div>
              {legacySkillClaimCount > 0 && (
                <p className="text-xs text-text-muted pt-2 border-t border-white/10">
                  {legacySkillClaimCount} legacy skill claim{legacySkillClaimCount !== 1 ? 's' : ''} on-chain
                  (pre-canonical <code className="font-mono">hasAgentSkill</code> {LEGACY_CLAIMS_COUNTED}
                </p>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </motion.div>
  )
}
