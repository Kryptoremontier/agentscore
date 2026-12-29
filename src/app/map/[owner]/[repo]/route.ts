import { mapAnswerOf } from '@/lib/map-address'
import { repoOf } from '@/lib/repo-read'
import { inBackground } from '@/lib/server-cache'
import { SVG_CACHE, SVG_CACHE_NEUTRAL, SVG_WORDS, mapSvg, neutralSvg } from '@/lib/map-svg'
import { claimRefresh, lookPicture } from '@/lib/map-svg-store'
import { recordReadme } from '@/lib/map-asks'

/**
 * GET /map/<owner>/<repo>.svg (Etap 16, run 2): the map of a public repo as one picture for its README.
 *
 * Served from what is kept (lib/map-svg-store.ts): a view reads GitHub and the indexer never. A kept
 * picture older than six hours is served as it is while a new one is made after the response, at most
 * once an hour for a repo. A repo nobody has put on the map, one GitHub does not know and a busy minute
 * each answer a neutral picture that says so. Always 200 with an image: a README shows a broken
 * picture for anything else.
 */
export const dynamic = 'force-dynamic'

const image = (svg: string, cache: string) => new Response(svg, {
  headers: {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    // Opened on its own it can load and run nothing; as an image it could not anyway.
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
  },
})

export async function GET(request: Request, { params }: { params: { owner: string; repo: string } }) {
  const ref = /\.svg$/i.test(params.repo) ? repoOf(`${params.owner}/${params.repo.replace(/\.svg$/i, '')}`) : null
  if (!ref) return image(neutralSvg(SVG_WORDS.missing, null), SVG_CACHE_NEUTRAL)
  const repo = `${ref.owner}/${ref.name}`
  const look = await lookPicture(repo)
  if (look.status === 'busy') return image(neutralSvg(SVG_WORDS.busy, ref.name), 'no-store')
  if (look.status === 'unknown') return image(neutralSvg(SVG_WORDS.unknown, ref.name), SVG_CACHE_NEUTRAL)
  // Old: the same picture now, a new one after the response (the map's own cached reads make and keep it).
  if (look.stale && await claimRefresh(repo, look.kept)) inBackground(`map-svg:${repo.toLowerCase()}`, () => mapAnswerOf(`github.com/${repo}`))
  const { picture } = look.kept
  // Asked by GitHub's image proxy: this repo's README shows its map. Counted once, after the answer.
  if (picture) inBackground(`map-readme:${repo.toLowerCase()}`, () => recordReadme(repo, request.headers))
  return picture ? image(mapSvg(picture), SVG_CACHE) : image(neutralSvg(SVG_WORDS.missing, ref.name), SVG_CACHE_NEUTRAL)
}
