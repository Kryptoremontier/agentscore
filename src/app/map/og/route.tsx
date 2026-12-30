import { ImageResponse } from 'next/og'
import { mapAnswerOf, type MapAnswer } from '@/lib/map-address'
import { mapToolsOf, wholeMap } from '@/lib/map-data'
import { parseList } from '@/lib/map-list'
import { drawnShare, sameSide, sharedOf, sideOf } from '@/lib/map-share'
import { MAP_HREF, askedOf } from '@/lib/map-links'
import { ROUND, SHARED_TYPE, mapImageIn } from '@/lib/map-image'
import { GOLD_MARK } from '@/lib/gold-mark'
import { SITE_URL } from '@/lib/site'
import { litOf, sceneOf, shareSceneOf } from '@/lib/map-scene-data'
import { countedOf, drawnOf, inMapOrder, isSpoken, nameOf, shortName, type MapTool } from '@/lib/map-tools'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { MAP_PURPOSE, MAP_TITLE, mapAddsMore, mapHeadingEnd, mapReadingHeading, mapRunsOn, mapToolsCount, mapWholeHeading, MAP_IMAGE_UNREAD, MAP_IMAGE_PERSON, MAP_LIST, mapListImage, mapListTitle, mapShareImage } from '@/lib/people-copy'

/**
 * GET /map/og?q=<address> (Etap 16): the map's link preview, that address's own map, from the same
 * reads as the page (all cached). Drawn per request and sent no-store, like /gate/og. What could not
 * be read is said, never drawn as an empty map. Without `q`: the whole map.
 *
 * Run 2: `?q=<a>&with=<b>` is what the two share, and `?list=<addresses>` is a list of tools: its
 * names and its lights, under our heading. No tick, no score and no word of judgement is on it.
 *
 * `&size=tall` (sharing a map, 2026-12-30): the same map for a phone, 1080 x 1350. Both sizes are one
 * drawing (lib/map-image.ts `mapImageIn`): every name whole, the gold mark and the map's address at the
 * bottom, no other logo.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const headers = { 'cache-control': 'no-store' } // lowercase: replaces next/og's own "immutable" key
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 })

const BG = '#08080E'
const ACCENT = '#F5A524'
type Size = 'wide' | 'tall'
/** Round a picture this small, fewer tools and larger names; the page and its list have the rest. The words say how many there are. */
const FORMAT = {
  wide: { width: 1200, height: 630, room: { width: 748, height: 594 }, tools: 10, shared: 9, dots: 8 },
  tall: { width: 1080, height: 1350, room: { width: 1016, height: 930 }, tools: 12, shared: 12, dots: 12 },
} as const
type Scene = Parameters<typeof mapImageIn>[0]
type Fitted = ReturnType<typeof mapImageIn>

function Picture({ fitted: { image, scale: k } }: { fitted: Fitted }) {
  const round = Math.round(ROUND * k)
  const [w, h] = [Math.round(image.width * k), Math.round(image.height * k)]
  return (
    <div style={{ display: 'flex', position: 'relative', width: w, height: h }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={`data:image/svg+xml;base64,${Buffer.from(image.svg).toString('base64')}`} width={w + 2 * round} height={h + 2 * round} style={{ position: 'absolute', left: -round, top: -round }} />
      {image.names.map((name, i) => (
        <div key={i} style={{ display: 'flex', position: 'absolute', left: Math.round(name.x * k) - 400, top: Math.round(name.y * k), width: 800, justifyContent: 'center', whiteSpace: 'nowrap', fontSize: Math.round(SHARED_TYPE * k), lineHeight: 1, textShadow: `0 0 ${Math.round(3 * k)}px ${BG}, 0 0 ${Math.round(3 * k)}px ${BG}, 0 0 ${Math.round(2 * k)}px ${BG}`, color: name.strong ? '#FFD27A' : '#F4F1EA' }}>{name.text}</div>
      ))}
    </div>
  )
}

/** The gold mark and where the map is: the only logo on the picture. */
function Foot({ tall }: { tall: boolean }) {
  const width = tall ? 84 : 58
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={GOLD_MARK.src} width={width} height={Math.round((width * GOLD_MARK.height) / GOLD_MARK.width)} />
      <div style={{ display: 'flex', marginLeft: tall ? 18 : 12, fontSize: tall ? 32 : 19, color: '#D8C79A' }}>{`${new URL(SITE_URL).host}${MAP_HREF}`}</div>
    </div>
  )
}

/** The first line under the name is the map's number, in the accent; without a picture there is no number. */
function draw(size: Size, name: string, lines: readonly string[], scene: Scene | null) {
  const f = FORMAT[size]
  const tall = size === 'tall'
  const fitted = scene && mapImageIn(scene, f.room)
  const nameSize = tall ? (name.length > 60 ? 40 : name.length > 28 ? 52 : 68) : name.length > 34 ? 32 : name.length > 16 ? 40 : 54
  const heading = <div style={{ display: 'flex', fontSize: nameSize, fontWeight: 700, lineHeight: 1.1, wordBreak: 'break-word' }}>{name}</div>
  const words = lines.map((l, i) => <div key={i} style={{ display: 'flex', marginTop: tall ? 12 : 18, fontSize: i === 0 && scene ? (tall ? 44 : 34) : tall ? 32 : 26, lineHeight: 1.25, color: i === 0 && scene ? ACCENT : '#B5BDC6' }}>{l}</div>)
  return new ImageResponse(
    tall ? (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: BG, color: 'white', fontFamily: 'sans-serif', padding: '56px 32px 44px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', padding: '0 24px' }}>{heading}{words}</div>
        <div style={{ display: 'flex', flexGrow: 1, alignItems: 'center', justifyContent: 'center' }}>{fitted && <Picture fitted={fitted} />}</div>
        <div style={{ display: 'flex', padding: '0 24px' }}><Foot tall /></div>
      </div>
    ) : (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: BG, color: 'white', fontFamily: 'sans-serif', padding: '18px 16px 18px 52px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: fitted ? 372 : 1000, paddingTop: 60, paddingBottom: 26 }}>
          {heading}{words}
          <div style={{ display: 'flex', flexGrow: 1 }} />
          <Foot tall={false} />
        </div>
        {fitted && <div style={{ display: 'flex', flexGrow: 1, alignItems: 'center', justifyContent: 'center' }}><Picture fitted={fitted} /></div>}
      </div>
    ),
    { width: f.width, height: f.height, headers },
  )
}

const around = (size: Size, center: MapTool, tools: readonly MapTool[]) => sceneOf('yours', center, drawnOf(inMapOrder(tools), FORMAT[size].tools), new Set())

/** A list of tools: its names and its lights. */
async function listImage(size: Size, addresses: readonly string[]) {
  const tools = await mapToolsOf(addresses.map((address) => ({ address, in: 'list' as const })), Date.now(), false, true).catch(() => null)
  if (!tools) return draw(size, mapListTitle(addresses.length), [MAP_IMAGE_UNREAD], null)
  return draw(size, mapListTitle(tools.length), [mapListImage(tools.length, litOf(tools)), MAP_LIST.notVerdict], sceneOf('yours', null, tools, new Set()))
}

/** What two addresses share. One that cannot be compared (or the same one twice) is the first one's own map. */
async function shareImage(size: Size, a: MapAnswer, b: MapAnswer) {
  const [sideA, sideB] = [sideOf(a), sideOf(b)]
  if (!sideA || !sideB || sameSide(sideA.center, sideB.center)) return null
  const shared = sharedOf(sideA, sideB)
  const drawn = drawnShare(shared)
  const scene = shareSceneOf(sideA.center, sideB.center, { shared: drawn.shared.slice(0, FORMAT[size].shared), a: drawn.a.slice(0, FORMAT[size].dots), b: drawn.b.slice(0, FORMAT[size].dots) })
  return draw(size, `${nameOf(sideA.center)} and ${nameOf(sideB.center)}`, [mapShareImage(shared.shared.length)], scene)
}

export async function GET(request: Request) {
  if (!limiter.take(clientIp(request.headers)).ok) return new Response('rate_limited', { status: 429, headers })
  const params = new URL(request.url).searchParams
  const size: Size = params.get('size') === 'tall' ? 'tall' : 'wide'
  const list = parseList(params.get('list'))
  if (list.status === 'list') return listImage(size, list.addresses)
  const asked = askedOf(params.get('q') ?? '')
  if (asked.status !== 'ask') {
    const tools = await wholeMap()
    return tools
      ? draw(size, MAP_TITLE, [mapWholeHeading(tools.length, tools.filter(isSpoken).length)], sceneOf('whole', null, tools, new Set()))
      : draw(size, MAP_TITLE, [MAP_PURPOSE], null)
  }
  const map = await mapAnswerOf(asked.q).catch((): MapAnswer => ({ status: 'unread', host: null }))
  const other = askedOf(params.get('with') ?? '')
  if (other.status === 'ask') {
    const shared = await shareImage(size, map, await mapAnswerOf(other.q).catch((): MapAnswer => ({ status: 'unread', host: null })))
    if (shared) return shared
  }
  if ('center' in map) {
    const tools = 'tools' in map ? map.tools : []
    const c = countedOf(tools)
    return draw(size, nameOf(map.center), tools.length ? [mapRunsOn(mapToolsCount(c.main)), ...(c.more > 0 ? [mapAddsMore(c.folders, c.more)] : []), mapHeadingEnd(tools.length, litOf(tools))] : [MAP_PURPOSE], around(size, map.center, tools))
  }
  if (map.status === 'person') return draw(size, map.name ?? `${map.wallet.slice(0, 6)}…${map.wallet.slice(-4)}`, [MAP_IMAGE_PERSON], null)
  return draw(size, mapReadingHeading(shortName(asked.q)), [map.status === 'unread' || map.status === 'slow' ? MAP_IMAGE_UNREAD : MAP_PURPOSE], null)
}
