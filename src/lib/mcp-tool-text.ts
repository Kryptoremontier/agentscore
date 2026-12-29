/**
 * Etap 14f — what the MCP servers say about their tools: every title and description, on both servers
 * (`/api/mcp`, twelve tools; `/api/mcp-gate`, one). One file, so one test can read every word.
 *
 * A description describes. It never instructs the model that reads it: a careful agent treats
 * "call this before you …" as an attempt to steer it, and refuses the server. So, in every string here:
 * third person (what the tool returns, what decision it helps with), nobody is addressed, no sentence is a
 * command, and no word is in capitals for emphasis. `mcp-tool-descriptions.test.ts` reads the live tools/list of
 * both servers and fails on any of those. When to ask is the agent owner's rule, in their own
 * instructions file (the one line in gate-docs.ts), never ours.
 *
 * The full list of an answer's fields is not here either: every session of every agent would carry it.
 * It is on /docs (GATE_ANSWER_DOCS_URL) and as a JSON Schema (GATE_ANSWER_SCHEMA_URL).
 */
import { GATE_ANSWER_DOCS_URL, GATE_ANSWER_SCHEMA_URL, SIGNAL_NONE_MEANS } from './gate-docs'

const SITE = 'https://agentscore-gilt.vercel.app'
const FIELDS = `${SITE}/llms.txt`

export interface McpToolText { title: string; description: string }

/** Every tool changes nothing anywhere: a hint a client can show before it adds the server. */
export const READ_ONLY = { readOnlyHint: true } as const

export const MCP_TOOL_TEXT = {
  search_agents: {
    title: 'AI agents on AgentScore',
    description:
      'Lists the AI agents registered on AgentScore. Each has people { for, against } (distinct people who count) and ' +
      'peoplePending { for, against } (there, not counting yet); null means it could not be read. ' +
      'The default order is people for, most first, then people against, fewest first. ' +
      'Each also carries its tier, kind, declared category and the backing score envelope (capital on the agent\'s own vault: ' +
      'never the headline, never an input to the tier or the gate). qualityScore is null in a list. ' +
      'Test fixtures and duplicate registrations are left out unless includeJunk is set. ' +
      `Field meanings: ${FIELDS}`,
  },
  get_agent_trust: {
    title: 'Agent trust breakdown',
    description:
      'Returns the trust breakdown of one agent: people { for, against } and peoplePending, the tier with what the next rung needs ' +
      '(distinct people who trust it, never backing), the per-skill breakdown, and the backing score envelope with its components. ' +
      'An ERC-8004 agent outside the scored list answers with origin "erc8004", its identity, declared domains and tier, and no score. ' +
      `Field meanings: ${FIELDS}`,
  },
  get_domain_ranking: {
    title: 'Agents ranked in one skill domain',
    description:
      'Returns the agents ranked for one declared skill domain, by that domain\'s backing score. Domain ids come from list_domains.',
  },
  list_domains: {
    title: 'Skill domains',
    description:
      'Lists the declared skill domains, each with its id, agent count, total stake and top agent.',
  },
  trust_query: {
    title: 'Agents matching a filter',
    description:
      'Returns the agents that match a filter (a skill or domain name, a minimum backing score, a minimum number of stakers), ' +
      'ranked by backing score.',
  },
  get_evaluator: {
    title: 'Evaluator profile',
    description:
      'Returns the track record of one wallet as an evaluator: accuracy, weight (0.5x to 1.5x), tier, the agents it backed and ' +
      'whether those picks held, and its attestation gate status (attestationCount, meetsAttestationThreshold, attestationGateActive; ' +
      'the weight is capped at 1.0x below the threshold). A pick whose read failed is null and is left out of the accuracy.',
  },
  top_evaluators: {
    title: 'Evaluators by accuracy',
    description:
      'Lists evaluators by how accurate their picks were, each with its weight (0.5x to 1.5x) and tier.',
  },
  compare_agents: {
    title: 'Agents side by side',
    description:
      'Compares 2 to 5 agents side by side: people { for, against }, peoplePending, tier, momentum and the backing score envelope of each. ' +
      'The default order is people for (who count), most first, then people against, fewest first; recommendation is the first with ' +
      'at least one person for it who counts, or null. sort "backing" orders by the backing score instead: an agent with no stake has ' +
      'comparedScore null (comparedBasis "prior", or "missing" when it lacks the skill), ranks last and is never the recommendation.',
  },
  register_agent: {
    title: 'Prepares agent registration data (signs nothing)',
    description:
      'Prepares registration data and signs nothing: no transaction is sent, no wallet is asked and nothing is written anywhere. ' +
      'Returns the atom label built from the given metadata, a profile completeness percentage, the missing fields, and the steps ' +
      'a person would then take with their own wallet on the registration page.',
  },
  platform_stats: {
    title: 'AgentScore statistics',
    description:
      'Returns AgentScore\'s counts: agents, skills, domains, evaluators, attesters (the people who trust agents here), claims, ' +
      'agentsEstablished and agentsVerified (their sum is the number of agents that pass the default trust gate), ' +
      'items, itemsWithPeople, itemsEstablished, itemsVerified, itemsDisputed, peopleAgainst, trustEvents7d, gateCalls7d, ' +
      'and mostTrusted { id, name, peopleFor, peopleAgainst, tier }: the agent the most people trust, null when nobody counts for any agent. ' +
      'A count whose read failed is null, never 0, and parts says which reads answered. ' +
      'topAgent is deprecated (basis "backing": capital on its own vault). ' +
      `Field meanings: ${FIELDS}`,
  },
  get_agent_timeline: {
    title: 'Agent trust timeline',
    description:
      'Returns the dated on-chain events of one agent, newest first: stakers joining and leaving, skill and domain attestations, ' +
      'evaluator stakes, A2A readiness. Past scores are not stored: currentScore is the measured score or null ' +
      '(scoreBasis "prior" means no stake yet; null means the atom is not a scored AgentScore agent), and there is no score curve.',
  },
  should_i_trust: {
    title: 'Trust gate: allow, deny or unknown for a tool or an agent',
    description:
      'Read-only. Returns allow, deny or unknown for a tool or an agent named by its address (a GitHub repository, an npm or PyPI package, ' +
      'an MCP server URL, a website) or an agent id, under the caller\'s policy, with the people who trust it and the people against it, ' +
      'each with a trust context. It helps with one decision: whether to add or call that tool or agent. ' +
      'unknown means the data could not be read; it is not an allow. signal says what people have said, apart from the policy; ' +
      `"none" means ${SIGNAL_NONE_MEANS}. The default policy is minTier "trusted". ` +
      'facts and warnings carry what its registry says (npm, PyPI, GitHub, OSV), never people: ' +
      'a security placeholder is deny under every policy, and an empty warnings list is no statement about safety. ' +
      'The address is never fetched. People are counted, never money: no price is in any answer, and no parameter or payment changes a decision. ' +
      `Policy parameters and every field of the answer: ${GATE_ANSWER_DOCS_URL} (JSON Schema: ${GATE_ANSWER_SCHEMA_URL})`,
  },
} as const satisfies Record<string, McpToolText>

/**
 * The same tool on the one-tool server (`/api/mcp-gate`): the same logic, the same answer, fewer words.
 * The whole tools/list answer of that server stays under MCP_GATE_TOOLS_LIST_MAX characters (a test measures it).
 */
export const MCP_GATE_TOOL_TEXT: McpToolText = {
  title: 'Trust gate for a tool or an agent',
  description:
    'Read-only. Returns allow, deny or unknown for a tool or an agent named by address or id, with who trusts it, ' +
    'who is against it and registry warnings. It helps with one decision: whether to add or call it. ' +
    'unknown means the data could not be read; it is not an allow. The address is never fetched. ' +
    `Fields: ${GATE_ANSWER_DOCS_URL} (schema: ${GATE_ANSWER_SCHEMA_URL})`,
}

/** What the server says of itself (serverInfo). */
export const MCP_ALL_SERVER_NAME = 'AgentScore Trust MCP'
export const MCP_GATE_SERVER_NAME = 'AgentScore trust gate'
