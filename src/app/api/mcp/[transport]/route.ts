import { createMcpHandler } from 'mcp-handler'
import { z } from 'zod'

import {
  getAgentsWithScores,
  getAgentDetail,
  getCohortAgentDetail,
  getAgentTrustBreakdown,
  getDomains,
  getDomainAgents,
  getEvaluatorLeaderboard,
  getEvaluatorProfile,
  trustQuery,
} from '@/lib/api-data'
import { NATIVE_AGENT_LABELS, cohortAgentLabels } from '@/lib/gate-labels'
import { mcpReadFailed } from '@/lib/api-helpers'
import { getStatsWithNorthStar } from '@/lib/north-star'
import { registerShouldITrust } from '@/lib/mcp-gate-tool'
import { MCP_ALL_SERVER_NAME, MCP_TOOL_TEXT, READ_ONLY } from '@/lib/mcp-tool-text'
import { MCP_CORS_HEADERS, withCors } from '@/lib/mcp-cors'
import { fetchTimelineDataCached as fetchTimelineData } from '@/lib/timeline-data'
import { buildAgentTimeline } from '@/lib/trust-timeline'
import { publishedAgentScore } from '@/lib/score-basis'
import { comparedBySkill, comparedOverall, rankComparison } from '@/lib/agent-compare'
import { sortByPeople } from '@/lib/people-headline'
import { withFreshnessOnEveryTool } from '@/lib/mcp-freshness'
import {
  calculateProfileCompleteness,
  serializeAgentCard,
  type AgentCardData,
  type AgentCategory,
} from '@/lib/agent-card'

const handler = createMcpHandler(
  (mcpServer) => {
    // Every tool answer carries meta.dataAgeSeconds (lib/mcp-freshness.ts).
    const server = withFreshnessOnEveryTool(mcpServer)

    // ═══════════════════════════════════════════
    // TOOL 1: search_agents
    // ═══════════════════════════════════════════
    server.registerTool(
      'search_agents',
      {
        ...MCP_TOOL_TEXT.search_agents,
        annotations: READ_ONLY,
        inputSchema: {
          sort: z.enum(['people', 'backing', 'score', 'stakers', 'newest']).optional()
            .describe('The order: people (default: people for, then people against fewest first), backing (the backing score; score = the same), stakers, newest'),
          minTrust: z.number().min(0).max(100).optional()
            .describe('Minimum backing score (0-100)'),
          limit: z.number().min(1).max(50).optional()
            .describe('Max results to return (default: 20, max: 50)'),
          includeJunk: z.boolean().optional()
            .describe('With true, test fixtures and duplicates are listed too, each tagged junkReason (default: false)'),
        },
      },
      async ({ sort, minTrust, limit, includeJunk }) => {
        try {
          const { agents, total, junkFiltered, truncated } = await getAgentsWithScores({
            sort: sort || 'people',
            limit: limit || 20,
            offset: 0,
            minTrust: minTrust || 0,
            includeJunk: includeJunk || false,
          })
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                agents: agents.map(a => ({
                  id: a.id,
                  name: a.name,
                  score: a.score,
                  scoreBasis: a.scoreBasis,
                  agentScore: a.agentScore,
                  tier: a.trustTier,
                  tierBasis: a.tierBasis,
                  disputed: a.disputed,
                  momentum: a.momentumDirection,
                  stakers: a.stakerCount,
                  skills: a.skillCount,
                  ...(a.junkReason ? { junkReason: a.junkReason } : {}),
                  people: a.people,
                  peoplePending: a.peoplePending,
                  // Etap 14c: kind and the declared category (lib/gate-labels.ts), after every older key.
                  ...NATIVE_AGENT_LABELS,
                })),
                // Corpus total after filters — was agents.length, i.e. the page size.
                total,
                junkFiltered,
                truncated,
                network: process.env.NEXT_PUBLIC_NETWORK || 'testnet',
              }, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 2: get_agent_trust
    // ═══════════════════════════════════════════
    server.registerTool(
      'get_agent_trust',
      {
        ...MCP_TOOL_TEXT.get_agent_trust,
        annotations: READ_ONLY,
        inputSchema: {
          agentId: z.string()
            .describe('Agent\'s term ID (get from search_agents)'),
        },
      },
      async ({ agentId }) => {
        try {
          const [detail, trust] = await Promise.all([
            getAgentDetail(agentId),
            getAgentTrustBreakdown(agentId),
          ])
          if (!detail) {
            // Not in the scored corpus: an ERC-8004 cohort agent still answers (tier from attestations).
            const cohort = await getCohortAgentDetail(agentId)
            if (!cohort) return { content: [{ type: 'text' as const, text: 'Agent not found' }] }
            return { content: [{ type: 'text' as const, text: JSON.stringify({ agent: { ...cohort, ...cohortAgentLabels(cohort) } }, null, 2) }] }
          }
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                agent: {
                  id: detail.id,
                  name: detail.name,
                  score: detail.score,
                  scoreBasis: detail.scoreBasis,
                  agentScore: detail.agentScore,
                  tier: detail.trustTier,
                  tierBasis: detail.tierBasis,
                  disputed: detail.disputed,
                  people: detail.people,
                  peoplePending: detail.peoplePending,
                  ...NATIVE_AGENT_LABELS,
                },
                skillBreakdown: detail.skillBreakdown,
                trustAnalysis: trust,
              }, null, 2),
            }],
          }
        } catch (error) {
          return mcpReadFailed(error) // a failed read: read_failed, never "not found" (Etap 9d)
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 3: get_domain_ranking
    // ═══════════════════════════════════════════
    server.registerTool(
      'get_domain_ranking',
      {
        ...MCP_TOOL_TEXT.get_domain_ranking,
        annotations: READ_ONLY,
        inputSchema: {
          domainId: z.string()
            .describe('Domain/skill term ID (get from list_domains)'),
          minTrust: z.number().min(0).max(100).optional()
            .describe('Minimum domain score to include'),
          limit: z.number().min(1).max(20).optional()
            .describe('Max results (default: 10)'),
        },
      },
      async ({ domainId, minTrust, limit }) => {
        try {
          const result = await getDomainAgents(domainId, {
            minTrust: minTrust || 0,
            limit: limit || 10,
          })
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify(result, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 4: list_domains
    // ═══════════════════════════════════════════
    server.registerTool(
      'list_domains',
      {
        ...MCP_TOOL_TEXT.list_domains,
        annotations: READ_ONLY,
        inputSchema: {},
      },
      async () => {
        try {
          const domains = await getDomains()
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                domains: domains.map(d => ({
                  id: d.id,
                  name: d.name,
                  agentCount: d.agentCount,
                  totalStake: d.totalStake,
                  topAgent: d.topAgent,
                  topAgentScore: d.topAgentScore,
                })),
                total: domains.length,
              }, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 5: trust_query (THE LENS)
    // ═══════════════════════════════════════════
    server.registerTool(
      'trust_query',
      {
        ...MCP_TOOL_TEXT.trust_query,
        annotations: READ_ONLY,
        inputSchema: {
          skill: z.string().optional()
            .describe('Skill/domain name to filter by (case-insensitive partial match). Example: \'developer\', \'code\', \'web3\''),
          minTrust: z.number().min(0).max(100).optional()
            .describe('Minimum trust score (0-100). Default: 0'),
          minStakers: z.number().min(0).optional()
            .describe('Minimum number of stakers. Default: 0'),
          sort: z.enum(['score', 'stakers']).optional()
            .describe('The order: score (default) or stakers'),
          limit: z.number().min(1).max(20).optional()
            .describe('Max results (default: 10)'),
        },
      },
      async ({ skill, minTrust, minStakers, sort, limit }) => {
        try {
          const result = await trustQuery({
            skill,
            minTrust: minTrust || 0,
            minStakers: minStakers || 0,
            sort: sort || 'score',
            limit: limit || 10,
          })
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                query: { skill, minTrust, minStakers, sort },
                results: result.results,
                total: result.total,
                info: 'Scores include 7-layer anti-manipulation with attestation gate; no separate soft gate is applied.',
              }, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 6: get_evaluator
    // ═══════════════════════════════════════════
    server.registerTool(
      'get_evaluator',
      {
        ...MCP_TOOL_TEXT.get_evaluator,
        annotations: READ_ONLY,
        inputSchema: {
          address: z.string()
            .describe('Wallet address (0x...) of the evaluator'),
        },
      },
      async ({ address }) => {
        try {
          const profile = await getEvaluatorProfile(address)
          if (!profile) {
            return { content: [{ type: 'text' as const, text: 'Evaluator not found' }] }
          }
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify(profile, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 7: top_evaluators
    // ═══════════════════════════════════════════
    server.registerTool(
      'top_evaluators',
      {
        ...MCP_TOOL_TEXT.top_evaluators,
        annotations: READ_ONLY,
        inputSchema: {
          minAccuracy: z.number().min(0).max(1).optional()
            .describe('Minimum accuracy (0.0-1.0). Example: 0.7 for 70%+'),
          tier: z.string().optional()
            .describe('Only this tier: newcomer, scout, analyst, oracle, sage'),
          limit: z.number().min(1).max(50).optional()
            .describe('Max results (default: 20)'),
        },
      },
      async ({ minAccuracy, tier, limit }) => {
        try {
          const evaluators = await getEvaluatorLeaderboard({
            minAccuracy,
            tier,
            limit: limit || 20,
          })
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                evaluators,
                total: evaluators.length,
                info: 'Evaluator weight directly multiplies stake influence on agent scores',
              }, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 8: compare_agents
    // ═══════════════════════════════════════════
    server.registerTool(
      'compare_agents',
      {
        ...MCP_TOOL_TEXT.compare_agents,
        annotations: READ_ONLY,
        inputSchema: {
          agentIds: z.array(z.string()).min(2).max(5)
            .describe('Array of agent term IDs to compare'),
          skill: z.string().optional()
            .describe('Optional: compare within a specific skill domain'),
          sort: z.enum(['people', 'backing']).optional()
            .describe('people (default): people for, then people against fewest first. backing: by the backing score, as before Etap 12.'),
        },
      },
      async ({ agentIds, skill, sort }) => {
        try {
          const comparisons = await Promise.all(
            agentIds.map(async (id) => {
              const detail = await getAgentDetail(id)
              if (!detail) return { id, error: 'not found' as const }

              // The score this agent is compared on — measured, or null with its basis
              // (lib/agent-compare.ts). A prior is never ranked as if it were measured.
              const bySkill = skill ? comparedBySkill(detail.skillBreakdown, skill) : null
              const compared = bySkill ?? comparedOverall(detail)

              return {
                id: detail.id,
                name: detail.name,
                comparedScore: compared.score,
                comparedBasis: compared.basis,
                score: detail.score,
                scoreBasis: detail.scoreBasis,
                agentScore: detail.agentScore,
                tier: detail.trustTier,
                tierBasis: detail.tierBasis,
                disputed: detail.disputed,
                momentum: detail.momentumDirection,
                domainScore: bySkill ? bySkill.score : null,
                domainName: bySkill ? bySkill.skillName : null,
                totalSkills: detail.skillBreakdown?.length || 0,
                stakerCount: detail.stakerCount,
                people: detail.people,
                peoplePending: detail.peoplePending,
              }
            })
          )

          const found = comparisons.filter((c): c is Exclude<typeof c, { error: 'not found' }> => !('error' in c))
          const notFound = comparisons.filter((c) => 'error' in c)
          // Etap 12 (thesis §6 P4): people decide the order and the recommendation; backing only on request.
          const byBacking = sort === 'backing'
          const backing = rankComparison(found, (c) => ({ score: c.comparedScore, basis: c.comparedBasis }))
          const ranked = byBacking ? backing.ranked : sortByPeople(found).map((row, i) => ({ ...row, rank: i + 1 }))
          const recommendation = byBacking ? backing.recommendation : (ranked.find((r) => (r.people?.for ?? 0) > 0) ?? null)
          const note = byBacking
            ? 'No compared agent has a measured score — nothing to recommend on.'
            : 'Nobody who counts trusts any of these agents yet — nothing to recommend on.'

          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                comparison: [...ranked, ...notFound],
                skill: skill || 'overall',
                recommendation: recommendation?.name ?? null,
                ...(recommendation ? {} : { recommendationNote: note }),
                sort: byBacking ? 'backing' : 'people',
              }, null, 2),
            }],
          }
        } catch (error) {
          return mcpReadFailed(error) // a failed read: read_failed, never "not found" (Etap 9d)
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 10: register_agent
    // ═══════════════════════════════════════════
    server.registerTool(
      'register_agent',
      {
        ...MCP_TOOL_TEXT.register_agent,
        annotations: READ_ONLY,
        inputSchema: {
          name: z.string()
            .describe('Agent name (required). E.g. "CodeBuddy"'),
          description: z.string().optional()
            .describe('One-line description of what the agent does (max 500 chars)'),
          category: z.string().optional()
            .describe('Category: developer-tools | data-analysis | content-creation | defi-trading | security-audit | customer-support | research | education | healthcare | gaming | social | infrastructure | other'),
          skills: z.array(z.string()).optional()
            .describe('Array of skill/capability names. E.g. ["code-review", "bug-detection"]'),
          apiEndpoint: z.string().optional()
            .describe('REST API URL where the agent can be reached. E.g. "https://codebuddy.ai/api"'),
          mcpEndpoint: z.string().optional()
            .describe('MCP server URL for agent-to-agent communication. E.g. "https://codebuddy.ai/mcp"'),
          a2aCard: z.string().optional()
            .describe('A2A agent card URL. E.g. "https://codebuddy.ai/.well-known/agent.json"'),
          github: z.string().optional()
            .describe('GitHub repository. E.g. "github.com/org/repo"'),
          version: z.string().optional()
            .describe('Current version. E.g. "v2.1.0"'),
          license: z.string().optional()
            .describe('License. E.g. "MIT", "Apache-2.0", "Proprietary"'),
          framework: z.string().optional()
            .describe('Agent framework. E.g. "LangChain", "CrewAI", "ElizaOS", "Custom"'),
          website: z.string().optional()
            .describe('Agent website URL'),
          twitter: z.string().optional()
            .describe('Twitter/X handle. E.g. "@agentname"'),
        },
      },
      async ({ name, description, category, skills, apiEndpoint, mcpEndpoint, a2aCard, github, version, license, framework, website, twitter }) => {
        try {
          const cardData: AgentCardData = {
            name,
            description,
            category: category as AgentCategory | undefined,
            skills,
            endpoints: {
              api:     apiEndpoint,
              mcp:     mcpEndpoint,
              a2aCard: a2aCard,
              website: website,
            },
            source: { github, version, license, framework },
            social: { twitter },
          }

          const atomLabel    = serializeAgentCard(cardData)
          const completeness = calculateProfileCompleteness(cardData)

          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                status: 'prepared',
                atomLabel,
                skills: skills || [],
                profileCompleteness: completeness.percentage,
                isA2AReady: completeness.isA2AReady,
                missingFields: completeness.missingFields,
                nextSteps: [
                  '1. Connect wallet to Intuition Testnet (Chain ID: 13579)',
                  '2. Use the AgentScore registration flow/helpers so createAtom routes through FeeProxy',
                  '3. Create type triple: [Agent] [is] [AI Agent] through FeeProxy',
                  '4. Create skill triples using the existing FeeProxy-backed helper for each skill',
                  '5. Profile will appear on AgentScore once indexed',
                ],
                registrationUrl: `${process.env.NEXT_PUBLIC_APP_URL || 'https://agentscore-gilt.vercel.app'}/register`,
                network: process.env.NEXT_PUBLIC_NETWORK || 'testnet',
              }, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 9: platform_stats
    // ═══════════════════════════════════════════
    server.registerTool(
      'platform_stats',
      {
        ...MCP_TOOL_TEXT.platform_stats,
        annotations: READ_ONLY,
        inputSchema: {},
      },
      async () => {
        try {
          const stats = await getStatsWithNorthStar()
          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify(stats, null, 2),
            }],
          }
        } catch (error) {
          return { content: [{ type: 'text' as const, text: `Error: ${error}` }] }
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 11: get_agent_timeline
    // ═══════════════════════════════════════════
    server.registerTool(
      'get_agent_timeline',
      {
        ...MCP_TOOL_TEXT.get_agent_timeline,
        annotations: READ_ONLY,
        inputSchema: {
          agentId: z.string().describe("Agent's term ID (from search_agents or get_agent_trust)"),
          limit: z.number().min(1).max(50).optional().describe('Max events to return (default: 20)'),
          type: z.enum([
            'staker_joined', 'staker_opposed', 'staker_left',
            'skill_added', 'domain_attested', 'tier_upgrade', 'evaluator_staked',
            'registered', 'a2a_ready',
          ]).optional().describe('Only this event type'),
        },
      },
      async ({ agentId, limit, type }) => {
        try {
          const [rawData, agentDetail] = await Promise.all([
            fetchTimelineData(agentId),
            getAgentDetail(agentId),
          ])

          // null = no such atom; a failed read throws → "Error: …" below, never "not found".
          if (!rawData) {
            return { content: [{ type: 'text' as const, text: 'Agent not found.' }] }
          }

          // Measured AGENTSCORE or null — never the 50 prior (lib/score-basis.ts).
          const published = publishedAgentScore(agentDetail)
          const timeline = buildAgentTimeline({
            agentId: rawData.agentId,
            agentName: rawData.agentName,
            createdAt: rawData.createdAt,
            currentScore: published.score,
            currentTier: agentDetail?.trustTier ?? null, // attestation tier; null = unknown
            tierMilestones: 'none',
            stakingEvents: rawData.stakingEvents,
            skillEvents: rawData.skillEvents,
          })

          let events = timeline.events
          if (type) events = events.filter(e => e.type === type)
          events = events.slice(0, limit ?? 20)

          return {
            content: [{
              type: 'text' as const,
              text: JSON.stringify({
                agentName: timeline.agentName,
                currentScore: timeline.currentScore,
                scoreBasis: published.scoreBasis,
                currentTier: timeline.currentTier,
                tierBasis: 'attestations',
                summary: timeline.summary,
                events: events.map(e => ({
                  date: e.timestamp,
                  type: e.type,
                  title: e.title,
                  description: e.description,
                  scoreAtEvent: e.scoreAtEvent,
                  severity: e.severity,
                })),
                info: 'Timeline reconstructed from on-chain signals and skill triples. Events are ordered newest first.',
              }, null, 2),
            }],
          }
        } catch (error) {
          return mcpReadFailed(error) // a failed read: read_failed, never "not found" (Etap 9d)
        }
      }
    )

    // ═══════════════════════════════════════════
    // TOOL 12: should_i_trust (lib/mcp-gate-tool.ts: the same registration as the one-tool server, /api/mcp-gate)
    // ═══════════════════════════════════════════
    registerShouldITrust(server, 'full')
  },
  {
    serverInfo: {
      name: MCP_ALL_SERVER_NAME,
      version: '1.0.0',
    },
  },
  {
    basePath: '/api/mcp',
    maxDuration: 30,
    verboseLogs: process.env.NODE_ENV === 'development',
  }
)

async function handlerWithCors(...args: Parameters<typeof handler>): Promise<Response> {
  return withCors(await handler(...args))
}

export { handlerWithCors as GET, handlerWithCors as POST }

export async function OPTIONS() {
  return new Response(null, { headers: MCP_CORS_HEADERS })
}
