import { robotsTxt } from '@/lib/robots'

/** GET /robots.txt (Etap 19 A): everything may be read; the sitemap and the two files for agents are named. */
export const dynamic = 'force-static'

export function GET() {
  return new Response(robotsTxt(), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } })
}
