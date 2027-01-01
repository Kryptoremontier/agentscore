/**
 * Etap 14f — `should_i_trust`, registered on both MCP servers from this one place: `/api/mcp` (with the
 * eleven other tools) and `/api/mcp-gate` (alone). One handler, so the logic and the answer cannot differ.
 * What differs is how many words the tool list spends: `words: 'short'` keeps the one-tool server's whole
 * tools/list answer under MCP_GATE_TOOLS_LIST_MAX characters. The inputs are the same twelve on both.
 *
 * Read-only: it reads the trust gate (lib/gate-any-id.ts) and returns its answer. It signs nothing.
 */
import { gateAnswerFor, gateAnswersFor, parseGateAddresses } from './gate-answer'
import { parseDenyOn } from './gate-facts'
import { headersOfRecord, recordGateCall } from './gate-calls'
import { parseGatePolicy } from './trust-gate'
import { INPUTS_FULL, INPUTS_SHORT } from './mcp-gate-inputs'
import { MCP_GATE_TOOL_TEXT, MCP_TOOL_TEXT, READ_ONLY } from './mcp-tool-text'

type Words = 'full' | 'short'

interface ToolServer {
  registerTool: (...args: never[]) => unknown
}

/** Registers `should_i_trust` on `server`. The server is the one the freshness wrapper returned, so the answer carries `meta`. */
export function registerShouldITrust(server: ToolServer, words: Words): void {
  const text = words === 'full' ? MCP_TOOL_TEXT.should_i_trust : MCP_GATE_TOOL_TEXT
  const register = server.registerTool as unknown as (name: string, config: unknown, cb: unknown) => unknown
  register.call(
    server,
    'should_i_trust',
    { title: text.title, description: text.description, inputSchema: words === 'full' ? INPUTS_FULL : INPUTS_SHORT, annotations: READ_ONLY },
    async (
      { agentId, address, minTier, minPeople, minPeopleITrust, trustedWallets, area, minAgeDays, maxPeopleAgainst, addresses, denyOn, policy }: {
        agentId?: string; address?: string; minTier?: 'trusted' | 'verified'; minPeople?: number; minPeopleITrust?: number
        trustedWallets?: string[]; area?: string; minAgeDays?: number; maxPeopleAgainst?: number
        addresses?: string[]; denyOn?: string[]; policy?: 'warnings'
      },
      extra?: { requestInfo?: { headers?: Record<string, string | string[] | undefined> } },
    ) => {
      const refuse = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })
      const asked = [agentId, address].map((v) => (v ?? '').trim()).filter(Boolean)
      const many = addresses !== undefined
      if (many && asked.length > 0) return refuse('Give addresses (a list) or address (one), not both.')
      if (!many && asked.length === 0) return refuse('Give agentId or address: the address of a tool (github.com/owner/repo) or an agent id.')
      if (asked.length === 2 && asked[0] !== asked[1]) return refuse('Give agentId or address, not both.')
      const parsed = parseGatePolicy({ minTier, minPeople, minPeopleITrust, trustedWallets, area, minAgeDays, maxPeopleAgainst, policy })
      if (!parsed.ok) return refuse(parsed.error)
      // Etap 17: the caller's own rule on what its registry says. A word that is not one of the three is refused.
      const deny = parseDenyOn(denyOn ?? null)
      if (!deny.ok) return refuse(deny.error)
      const ask = { trustedWallets: parsed.trustedWallets, denyOn: deny.denyOn }
      if (many) {
        // Etap 17: several addresses under one policy (a config's servers): the same answer per address, in the order asked.
        const list = parseGateAddresses(addresses)
        if (!list.ok) return refuse(list.error)
        const [results] = await Promise.all([gateAnswersFor(list.addresses, parsed.policy, ask), recordGateCall(headersOfRecord(extra?.requestInfo?.headers))])
        return { content: [{ type: 'text' as const, text: JSON.stringify({ results }, null, 2) }] }
      }
      // Counted for stats `gateCalls7d` (lib/gate-calls.ts) unless the request says it is our own (X-AgentScore-Internal).
      const [decision] = await Promise.all([
        // The decision, then (after every older key) the labels of Etap 14c and what its registry says (Etap 17).
        gateAnswerFor(asked[0], parsed.policy, ask),
        recordGateCall(headersOfRecord(extra?.requestInfo?.headers)),
      ])
      return { content: [{ type: 'text' as const, text: JSON.stringify(decision, null, 2) }] }
    },
  )
}
