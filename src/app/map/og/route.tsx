import { ImageResponse } from 'next/og'
import { mapAnswerOf, type MapAnswer } from '@/lib/map-address'
import { wholeMap } from '@/lib/map-data'
import { askedOf } from '@/lib/map-links'
import { mapImage } from '@/lib/map-image'
import { litOf, sceneOf } from '@/lib/map-scene-data'
import { countedOf, drawnOf, inMapOrder, isSpoken, nameOf, shortName, type MapTool } from '@/lib/map-tools'
import { createRateLimiter, clientIp } from '@/lib/rate-limit'
import { MAP_PURPOSE, MAP_TITLE, mapAddsMore, mapHeadingEnd, mapReadingHeading, mapRunsOn, mapToolsCount, mapWholeHeading, MAP_IMAGE_UNREAD, MAP_IMAGE_PERSON } from '@/lib/people-copy'

/**
 * GET /map/og?q=<address> (Etap 16): the map's link preview, that address's own map, from the same
 * reads as the page (all cached). Drawn per request and sent no-store, like /gate/og. What could not
 * be read is said, never drawn as an empty map. Without `q`: the whole map.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const size = { width: 1200, height: 630 }
const headers = { 'cache-control': 'no-store' } // lowercase: replaces next/og's own "immutable" key
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 })

const BG = '#08080E'
const ACCENT = '#F5A524'
/** Around a picture this small, fewer tools and larger names. The words say how many there are. */
const TOOLS_IN_IMAGE = 11
const ROOM = { width: 740, height: 590 }

function Picture({ image }: { image: ReturnType<typeof mapImage> }) {
  const k = Math.min(ROOM.width / image.width, ROOM.height / image.height)
  const [w, h] = [Math.round(image.width * k), Math.round(image.height * k)]
  return (
    <div style={{ display: 'flex', position: 'relative', width: w, height: h }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={`data:image/svg+xml;base64,${Buffer.from(image.svg).toString('base64')}`} width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }} />
      {image.names.map((name, i) => (
        <div key={i} style={{ display: 'flex', position: 'absolute', left: Math.round(name.x * k) - 160, top: Math.round(name.y * k), width: 320, justifyContent: 'center', fontSize: Math.round(13 * k), lineHeight: 1, color: name.strong ? '#FFD27A' : '#F4F1EA' }}>{name.text}</div>
      ))}
    </div>
  )
}

function draw(name: string, lines: readonly string[], image: ReturnType<typeof mapImage> | null) {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', background: BG, color: 'white', fontFamily: 'sans-serif', padding: '20px 20px 20px 56px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: image ? 372 : 1000, paddingTop: 36, paddingBottom: 30 }}>
        <div style={{ display: 'flex', fontSize: 28, fontWeight: 700 }}><span>Agent</span><span style={{ color: ACCENT }}>Score</span></div>
        <div style={{ display: 'flex', marginTop: 90, fontSize: name.length > 34 ? 32 : name.length > 16 ? 40 : 54, fontWeight: 700, lineHeight: 1.1, wordBreak: 'break-word' }}>{name}</div>
        {lines.map((l, i) => <div key={i} style={{ display: 'flex', marginTop: 18, fontSize: i === 0 && image ? 34 : 26, lineHeight: 1.3, color: i === 0 && image ? ACCENT : '#B5BDC6' }}>{l}</div>)}
        <div style={{ display: 'flex', flexGrow: 1 }} />
        <div style={{ display: 'flex', fontSize: 20, color: '#7A838D' }}>{name === MAP_TITLE ? MAP_PURPOSE : MAP_TITLE}</div>
      </div>
      {image && <div style={{ display: 'flex', flexGrow: 1, alignItems: 'center', justifyContent: 'flex-end' }}><Picture image={image} /></div>}
    </div>,
    { ...size, headers },
  )
}

const around = (center: MapTool, tools: readonly MapTool[]) => mapImage(sceneOf('yours', center, drawnOf(inMapOrder(tools), TOOLS_IN_IMAGE), new Set()), 580)

export async function GET(request: Request) {
  if (!limiter.take(clientIp(request.headers)).ok) return new Response('rate_limited', { status: 429, headers })
  const asked = askedOf(new URL(request.url).searchParams.get('q') ?? '')
  if (asked.status !== 'ask') {
    const tools = await wholeMap()
    return tools
      ? draw(MAP_TITLE, [mapWholeHeading(tools.length, tools.filter(isSpoken).length)], mapImage(sceneOf('whole', null, tools, new Set()), 700))
      : draw(MAP_TITLE, [MAP_PURPOSE], null)
  }
  const map = await mapAnswerOf(asked.q).catch((): MapAnswer => ({ status: 'unread', host: null }))
  if ('center' in map) {
    const tools = 'tools' in map ? map.tools : []
    const c = countedOf(tools)
    return draw(nameOf(map.center), tools.length ? [mapRunsOn(mapToolsCount(c.main)), ...(c.more > 0 ? [mapAddsMore(c.folders, c.more)] : []), mapHeadingEnd(tools.length, litOf(tools))] : [MAP_PURPOSE], around(map.center, tools))
  }
  if (map.status === 'person') return draw(map.name ?? `${map.wallet.slice(0, 6)}…${map.wallet.slice(-4)}`, [MAP_IMAGE_PERSON], null)
  return draw(mapReadingHeading(shortName(asked.q)), [map.status === 'unread' || map.status === 'slow' ? MAP_IMAGE_UNREAD : MAP_PURPOSE], null)
}
