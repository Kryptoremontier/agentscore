/**
 * Etap 14f — the one-tool MCP server: `should_i_trust`, read-only, and nothing else.
 *
 * For an agent that wants the gate and not the registry: its whole tools/list answer is under
 * MCP_GATE_TOOLS_LIST_MAX characters (the twelve-tool server at /api/mcp spends about ten times that in
 * every session). The tool is registered from lib/mcp-gate-tool.ts, the same registration /api/mcp uses,
 * so the logic and the answer are the same. No write-shaped tool is here, and none may be added:
 * `mcp-tool-descriptions.test.ts` holds the list to this one name.
 */
import { createMcpHandler } from 'mcp-handler'

import { MCP_CORS_HEADERS, withCors } from '@/lib/mcp-cors'
import { withFreshnessOnEveryTool } from '@/lib/mcp-freshness'
import { registerShouldITrust } from '@/lib/mcp-gate-tool'
import { MCP_GATE_SERVER_NAME } from '@/lib/mcp-tool-text'

const handler = createMcpHandler(
  (mcpServer) => {
    // The answer carries meta.dataAgeSeconds, as on /api/mcp (lib/mcp-freshness.ts).
    registerShouldITrust(withFreshnessOnEveryTool(mcpServer), 'short')
  },
  { serverInfo: { name: MCP_GATE_SERVER_NAME, version: '1.0.0' } },
  { basePath: '/api/mcp-gate', maxDuration: 30, verboseLogs: process.env.NODE_ENV === 'development' },
)

async function handlerWithCors(...args: Parameters<typeof handler>): Promise<Response> {
  return withCors(await handler(...args))
}

export { handlerWithCors as GET, handlerWithCors as POST }

export async function OPTIONS() {
  return new Response(null, { headers: MCP_CORS_HEADERS })
}
