import { openApiDocument } from '@/lib/openapi'

/** GET /openapi.json (Etap 19 A): the public REST API (`/api/v1`) as OpenAPI 3.1. Static: no read, no secret. */
export const dynamic = 'force-static'

export function GET() {
  return new Response(JSON.stringify(openApiDocument(), null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' },
  })
}
