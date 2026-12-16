/** `/api/mcp-gate` → `/api/mcp-gate/mcp` (Streamable HTTP), as `/api/mcp` does for the twelve-tool server. */
import { MCP_CORS_HEADERS } from '@/lib/mcp-cors'

function redirectToMcp(request: Request) {
  const url = new URL(request.url)
  url.pathname = '/api/mcp-gate/mcp'
  return new Response(null, { status: 307, headers: { Location: url.toString(), ...MCP_CORS_HEADERS } })
}

export function GET(request: Request) {
  return redirectToMcp(request)
}

export function POST(request: Request) {
  return redirectToMcp(request)
}

export function OPTIONS() {
  return new Response(null, { headers: MCP_CORS_HEADERS })
}
