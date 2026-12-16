/**
 * Etap 14f — every field of a gate answer, as a JSON Schema: the list that used to be inside the MCP tool
 * description. One source with /docs (lib/gate-docs.ts GATE_ANSWER_FIELDS). `$defs.request` is the tool's
 * inputs with every meaning (lib/mcp-gate-inputs.ts). Static: no read, no secret. A model that follows the
 * link in the tool description reads this; a person reads /docs.
 */
import { gateAnswerSchema } from '@/lib/gate-docs'
import { MCP_CORS_HEADERS } from '@/lib/mcp-cors'
import { gateRequestSchema } from '@/lib/mcp-gate-inputs'

export const dynamic = 'force-static'

export function GET() {
  const schema = { ...gateAnswerSchema(), $defs: { request: gateRequestSchema() } }
  return new Response(JSON.stringify(schema, null, 2), {
    headers: { 'Content-Type': 'application/schema+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600', ...MCP_CORS_HEADERS },
  })
}
