/**
 * Etap 14f — `should_i_trust`, registered on both MCP servers from this one place: `/api/mcp` (with the
 * eleven other tools) and `/api/mcp-gate` (alone). One handler, so the logic and the answer cannot differ.
 * What differs is how many words the tool list spends: `words: 'short'` keeps the one-tool server's whole
 * tools/list answer under MCP_GATE_TOOLS_LIST_MAX characters. The inputs are the same nine on both.
 *
 * Read-only: it reads the trust gate (lib/gate-any-id.ts) and returns its answer. It signs nothing.
 */
import { trustGateFor } from './gate-any-id'
import { withGateLabels } from './gate-labels'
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
      { agentId, address, minTier, minPeople, minPeopleITrust, trustedWallets, area, minAgeDays, maxPeopleAgainst }: {
        agentId?: string; address?: string; minTier?: 'trusted' | 'verified'; minPeople?: number; minPeopleITrust?: number
        trustedWallets?: string[]; area?: string; minAgeDays?: number; maxPeopleAgainst?: number
      },
      extra?: { requestInfo?: { headers?: Record<string, string | string[] | undefined> } },
    ) => {
      const refuse = (text: string) => ({ isError: true, content: [{ type: 'text' as const, text }] })
      const asked = [agentId, address].map((v) => (v ?? '').trim()).filter(Boolean)
      if (asked.length === 0) return refuse('Give agentId or address: the address of a tool (github.com/owner/repo) or an agent id.')
      if (asked.length === 2 && asked[0] !== asked[1]) return refuse('Give agentId or address, not both.')
      const parsed = parseGatePolicy({ minTier, minPeople, minPeopleITrust, trustedWallets, area, minAgeDays, maxPeopleAgainst })
      if (!parsed.ok) return refuse(parsed.error)
      // Counted for stats `gateCalls7d` (lib/gate-calls.ts) unless the request says it is our own (X-AgentScore-Internal).
      const [decision] = await Promise.all([
        // Etap 14c: kind and the declared category, read after the decision and added after every older key.
        trustGateFor(asked[0], parsed.policy, { trustedWallets: parsed.trustedWallets }).then(withGateLabels),
        recordGateCall(headersOfRecord(extra?.requestInfo?.headers)),
      ])
      return { content: [{ type: 'text' as const, text: JSON.stringify(decision, null, 2) }] }
    },
  )
}
