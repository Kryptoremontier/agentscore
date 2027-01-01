'use client'

/**
 * The living map on the home page (Etap 16, run 1d): OpenClaw's, and two more behind chips.
 *
 * Everything in it came with the page (lib/map-home.ts): the words, the numbers, and a still picture
 * drawn as SVG with a link on every tool, so it is there before any script and asks nobody anything.
 * Then, when the browser is idle, /map's own picture (components/map/MapPicture.tsx) is loaded and laid
 * exactly over the still one, from the same places. With reduced motion it never is: the still picture stays.
 *
 * Two still pictures are in the HTML, a phone's and a wider one; CSS shows one. Their heights are the
 * same for all three maps, so a chip moves nothing else on the page.
 */

import { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { DataAge } from '@/components/shared/DataAge'
import { BlockBoundary } from '@/components/shared/BlockBoundary'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { marksOf } from '@/lib/map-image'
import { mapHref } from '@/lib/map-links'
import type { HomeMap as HomeMapData, HomeSize } from '@/lib/map-home'
import type { SceneData } from '@/lib/map-scene'
import { HOME_MAP, MAP_TOOLS_ARE, homeMapRuns, homeMapUnread } from '@/lib/people-copy'

const MapPicture = dynamic(() => import('@/components/map/MapPicture').then((m) => m.MapPicture), { ssr: false, loading: () => null })
const SHOWN_AT: Record<HomeSize, string> = { phone: 'sm:hidden', wide: 'hidden sm:block' }
const noGroupNames = () => ''

export function HomeMap({ maps }: { maps: readonly HomeMapData[] }) {
  const router = useRouter()
  const [at, setAt] = useState(0)
  const map = maps[at]
  const wide = useMediaQuery('(min-width: 640px)')
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [idle, setIdle] = useState(false)
  /** The moving picture has drawn its first frame: the still one under it is not seen any more. */
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    const go = () => setIdle(true)
    if (!('requestIdleCallback' in window)) { const t = setTimeout(go, 800); return () => clearTimeout(t) }
    const id = window.requestIdleCallback(go, { timeout: 3000 })
    return () => window.cancelIdleCallback(id)
  }, [])

  const alive = idle && calm === false && wide !== null && map.status === 'read'
  useEffect(() => { if (!alive) setMoving(false) }, [alive])
  const scene = useMemo((): SceneData => ({ ...map.scene, selected: null, mark: null, nameOfGroup: noGroupNames, placed: map.places[wide ? 'wide' : 'phone'] }), [map, wide])

  const hrefOf = (id: string) => (id === map.address ? mapHref(map.address) : mapHref(map.address, id))
  const runs = map.count === null ? null : homeMapRuns(map.name, map.count)

  return (
    <div data-testid="home-map" data-status={map.status} data-moving={moving} data-map={map.address}>
      <div aria-live="polite">
        <p className="text-lg font-semibold text-white" data-testid="home-map-runs">
          {runs ? <>{runs.before}<span className="text-accent">{runs.number}</span>{runs.after}</> : homeMapUnread(map.name)}
        </p>
        <p className="min-h-[1.25rem] text-sm text-[#B5BDC6]" data-testid="home-map-said">{map.said}</p>
        <p className="min-h-[1.25rem] text-sm text-[#B5BDC6]" data-testid="home-map-tools-are">{runs && MAP_TOOLS_ARE}</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={HOME_MAP.chips} data-testid="home-map-chips">
        {maps.map((m, i) => (
          <button
            key={m.address} type="button" aria-pressed={i === at} onClick={() => setAt(i)}
            className={`min-h-[44px] whitespace-nowrap rounded-full border px-2.5 text-xs font-medium sm:px-4 sm:text-sm ${i === at ? 'border-accent text-accent' : 'border-white/20 text-[#B5BDC6] hover:border-white/50 hover:text-white'}`}
          >
            {m.name}
          </button>
        ))}
      </div>

      <div className="relative mt-1" data-testid="home-map-picture">
        {(['phone', 'wide'] as const).map((size) => (
          <Still key={size} map={map} size={size} seen={!moving} hrefOf={hrefOf} onOpen={(href) => router.push(href)} />
        ))}
        {alive && (
          // Could not be drawn: the still picture is under it, and stays.
          <BlockBoundary name="home-map" line="" fallback={() => null}>
            <MapPicture data={scene} onPick={(id) => router.push(hrefOf(id))} onFirstFrame={() => setMoving(true)} className="absolute inset-0" />
          </BlockBoundary>
        )}
      </div>

      {/* Always there, so that another agent's map moves nothing; empty when there is no number. */}
      <p className="mt-1 flex min-h-[24px] flex-wrap items-center gap-x-3 text-xs text-[#7A838D]" data-testid="home-map-counted">
        {map.count !== null && (
          <span>
            {HOME_MAP.counted(map.allInFolders)}{' '}
            <Link href={mapHref(map.address)} className="inline-flex min-h-[24px] items-center text-[#B5BDC6] underline underline-offset-2 hover:text-white">{HOME_MAP.whatWasRead}</Link>
          </span>
        )}
        {map.readAt && <DataAge readAt={map.readAt} />}
      </p>
    </div>
  )
}

/** The picture as it stands before anything moves: marks, names, and a link over every tool. */
function Still({ map, size, seen, hrefOf, onOpen }: { map: HomeMapData; size: HomeSize; seen: boolean; hrefOf: (id: string) => string; onOpen: (href: string) => void }) {
  const p = map.places[size]
  const marks = useMemo(() => marksOf(map.scene, { ...p, groups: [] }, `home-glow-${size}`), [map, p, size])
  const things = [...(map.scene.center ? [{ id: map.scene.center.id, name: map.scene.center.name, at: p.center, middle: true }] : []), ...map.scene.tools.map((t, i) => ({ id: t.id, name: t.name, at: p.nodes[i], middle: false }))]
  return (
    <svg width={p.width} height={p.height} viewBox={`0 0 ${p.width} ${p.height}`} className={`h-auto w-full ${SHOWN_AT[size]}`} role="group" aria-label={HOME_MAP.picture(map.name)} data-testid={`home-map-still-${size}`}>
      <g aria-hidden className={`transition-opacity duration-300 ${seen ? '' : 'opacity-0'}`}>
        <g dangerouslySetInnerHTML={{ __html: marks }} />
        <g fontSize={p.type} textAnchor="middle" stroke="#08080E" strokeWidth={4} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
          {things.map(({ id, at, middle }) => at.lines.map((line, i) => (
            <text key={`${id} ${i}`} x={at.x} y={Math.round((at.y + at.r + 17 + i * 15) * 10) / 10} fill={middle ? '#FFD27A' : '#F4F1EA'} fontWeight={middle ? 600 : 500}>{line}</text>
          )))}
        </g>
      </g>
      {things.map(({ id, name, at }) => (
        <a
          key={id} href={hrefOf(id)} aria-label={name} className="group outline-none"
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onOpen(hrefOf(id)) }}
        >
          <circle cx={at.x} cy={at.y} r={at.r + 7} fill="transparent" strokeWidth={2} className="stroke-transparent group-focus-visible:stroke-white" />
        </a>
      ))}
    </svg>
  )
}
