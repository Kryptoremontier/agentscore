'use client'

/**
 * /map (Etap 16): one address in the middle, what it runs on around it, and who said what works.
 *
 * - `?q=<address>` is the whole state a link carries: one field, any address (lib/map-address.ts).
 * - A pasted config is read here and stays here: lib/map-read.ts gives public addresses, only those are
 *   asked about (lib/map-client.ts), the box is cleared, and the page's address stays `/map`.
 * - "Yours" and "The whole map" are two views of the same tools, drawn by the same picture.
 * - "What we share" (run 2): `?q=<address>&with=<address>`, two things and the tools both run on,
 *   compared over everything read on each side (lib/map-share.ts).
 * - `?list=<addresses>` (run 2): a list of tools somebody made, as a ring with nothing in the middle
 *   (lib/map-list.ts). The link holds addresses only; the heading is ours.
 * - The picture is for looking; the list under it has every tool and works with a keyboard.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { BlockBoundary } from '@/components/shared/BlockBoundary'
import { PERSON_NAME_WORDS } from '@/components/check/PersonNameMessage'
import { MapPicture } from '@/components/map/MapPicture'
import { MapPanel } from '@/components/map/MapPanel'
import { MapIcon } from '@/components/map/MapIcon'
import { WarningMark } from '@/components/trust/RegistrySays'
import { MapPaste, type PasteLook } from '@/components/map/MapPaste'
import { MapShare } from '@/components/map/MapShare'
import { MapReadme } from '@/components/map/MapReadme'
import { MapListOffer } from '@/components/map/MapListLink'
import { CopyButton } from '@/components/shared/CopyButton'
import { fetchAddressMap, fetchListMap, fetchToolsMap, fetchWholeMap, tellFromMap, type AddressMap } from '@/lib/map-client'
import { LIST_MAX, listHref, listOfRead, parseList, type ListOffer } from '@/lib/map-list'
import { drawnShare, sameSide, sharedOf, sideOf, type ShareSide } from '@/lib/map-share'
import { SIDE_COLOR } from '@/lib/people-block'
import { DRAWN_MAX, FOLDERS_MAX, askedAbout, countedOf, drawnOf, groupOf, inMapOrder, isSpoken, nameOf, shortName, type MapTool } from '@/lib/map-tools'
import { MAP_HREF, MAP_SITE, askedOf, folderLinkOf, mapHref, mapShareHref } from '@/lib/map-links'
import { PackageReadings } from '@/components/shared/PackageReadings'
import { postOfList, postOfMap, postOfShare } from '@/lib/map-post'
import type { ReadTools } from '@/lib/map-read'
import { decodeCategory } from '@/lib/item-category'
import { goesWith } from '@/lib/map-families'
import { MAP_LINES } from '@/lib/map-icons'
import { groupName, litOf, sceneOf, shareSceneOf } from '@/lib/map-scene-data'
import type { SceneData } from '@/lib/map-scene'
import type { Side } from '@/components/attest/AttestButton'
import type { ItemUnusableReason } from '@/lib/item-address'
import {
  ITEM_NOBODY, ITEM_NOT_AFFILIATED, ITEM_UNUSABLE, ITEMS_NOT_AFFILIATED, checkPickMore, searchPeopleLine,
  MAP_LEGEND_SHARE, MAP_LIST, MAP_SHARE, mapShareReading, mapListLeft, mapListMany, mapListTitle, mapOnlyList, mapShareDrawn, mapShareHeading, mapShareMessage, mapShareNotReadable, mapShareOwn, mapShareSide, mapSharedList,
  MAP_ALONE, MAP_ASK_OTHER, MAP_ASK_WHOLE, MAP_SAY, mapAsk, MAP_BUSY, MAP_CHOOSE, MAP_FIELD_BUTTON, MAP_FIELD_BUTTON_REST, MAP_FIELD_LABEL, MAP_FIELD_PLACEHOLDER, MAP_LEGEND, MAP_LEGEND_FAMILY, MAP_LEGEND_TOGETHER, MAP_LEGEND_UNREAD, mapGoesWith,
  MAP_LIST_CUT, MAP_MAIN_ONLY, MAP_SLOW, MAP_NO_FILES_NOTE, MAP_NOTHING, MAP_NOTHING_HINT, MAP_PACKAGE_NO_TOOLS, MAP_NOT_ASKED, MAP_PASTE, MAP_PEOPLE_UNREAD, MAP_PERSON, MAP_PICTURE_FAILED, MAP_PERSON_LINK, MAP_POST,
  MAP_PURPOSE, MAP_RETRY, MAP_SHOW_REPO, MAP_THE_LIST, MAP_TITLE, MAP_TRY, MAP_VIEW, MAP_VIEWS_LABEL, MAP_WHICH_FILES, MAP_WHOLE_LOADING, MAP_WHOLE_UNREAD,
  MAP_YOURS_EMPTY, MAP_YOUR_AGENT, mapAloneRepo, mapDrawnOf, mapFilesUnread, mapFromFiles, mapDeeper, mapFromPaste, mapFromRegistry, mapHeading, mapReadLine, mapWholeRepo, mapListHeading,
  mapAllInFolders, mapFromFolders, mapHeadingApart, mapHeadingEnd, mapListedAs, mapMissing, mapMoreFiles, mapMoreFolders, mapNoFiles, mapNoTools, mapOwnCode, mapOwnPackages, mapPackagesAreTools, mapReadIn, mapPastedHeading, mapReading, mapReadingHeading, mapShowAll, mapUnnamed,
  mapUnread, mapWholeHeading,
} from '@/lib/people-copy'

type View = 'yours' | 'share' | 'whole'
const VIEWS: readonly View[] = ['yours', 'share', 'whole']
const EXAMPLES = ['openclaw/openclaw', 'intuition-box/Ontology', 'intuition-box/Atlas', 'vercel/ai-chatbot'] as const
/** The phone's bottom bar and a little air: what stands lower than this is not in sight. */
const UNDER_THE_NAV = 84
/** After a statement: when the tool it was about is looked at again, until the people on it have changed (the indexer takes a moment). */
const LIT_AFTER_MS = [4_000, 12_000, 30_000, 60_000] as const
const NO_MARK = { side: null as Side | null, context: '' }

/**
 * Brings `el` to the middle of the screen and keeps it there while the panel round it still grows (its registry's
 * block arrives after a moment and pushes everything under it down, and the statement's button waits for a look at
 * the address), until the person moves the page. `focus`: the person's tap was elsewhere, so the keyboard goes there too.
 */
function holdInSight(el: HTMLElement | null, round: HTMLElement | null, focus = false) {
  if (!el || !round) return
  if (focus) el.focus({ preventScroll: true })
  // Never 'auto': the page's own `scroll-behavior: smooth` would turn that into a moving scroll.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Beside the picture it is in sight already: nothing moves.
  const seen = () => { const r = el.getBoundingClientRect(); return r.top >= 72 && r.bottom <= window.innerHeight - UNDER_THE_NAV }
  const bring = () => { if (!seen()) el.scrollIntoView({ block: 'center', behavior: 'instant' }) }
  if (!seen()) el.scrollIntoView({ block: 'center', behavior: calm ? 'instant' : 'smooth' })
  let high = round.offsetHeight
  const watcher = new ResizeObserver(() => { if (round.offsetHeight !== high) { high = round.offsetHeight; bring() } })
  const moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
  const stop = () => { watcher.disconnect(); clearTimeout(landed); clearTimeout(timer); moves.forEach((m) => window.removeEventListener(m, stop)) }
  // A smooth scroll something else cut short still ends where it was going.
  const landed = setTimeout(bring, 900)
  const timer = setTimeout(stop, 6000)
  watcher.observe(round)
  moves.forEach((m) => window.addEventListener(m, stop, { passive: true }))
}

export function MapPage() {
  const params = useSearchParams()
  /** `?list=`: a list of tools somebody made. It is the whole link: an address beside it is not read. */
  const listParam = params.get('list')
  const listed = useMemo(() => { const p = listParam === null ? null : parseList(listParam); return p?.status === 'list' ? p.addresses : null }, [listParam])
  const listKey = listed?.join(',') ?? null
  const raw = listParam === null ? params.get('q') ?? params.get('repo') ?? '' : ''
  const asked = useMemo(() => askedOf(raw), [raw])
  const q = asked.status === 'ask' ? asked.q : null
  /** `&with=<address>`: the other side of "What we share". */
  const withRaw = q ? params.get('with') ?? '' : ''
  const askedWith = useMemo(() => askedOf(withRaw), [withRaw])
  const w = askedWith.status === 'ask' ? askedWith.q : null
  /** `&tool=<address>`: the tool a link opens on (the home page's picture). One that is not on this map is passed over. */
  const wanted = params.get('tool')?.toLowerCase() ?? null

  const [typed, setTyped] = useState(q ?? '')
  /** Said here about what was typed; nothing was sent. */
  const [refused, setRefused] = useState<ItemUnusableReason | null>(asked.status === 'refused' ? asked.reason : null)
  /** A link to a folder inside a repo was asked: the map is of the whole repo, and the page says so. On the screen only. */
  const [folder, setFolder] = useState(() => folderLinkOf(raw))
  const [answer, setAnswer] = useState<{ q: string; map: AddressMap } | null>(null)
  const [answerB, setAnswerB] = useState<{ q: string; map: AddressMap } | null>(null)
  const [typedWith, setTypedWith] = useState(w ?? '')
  const [refusedWith, setRefusedWith] = useState<ItemUnusableReason | null>(askedWith.status === 'refused' ? askedWith.reason : null)
  /** `left`: how many addresses the person unticked. `offer`: can what they left ticked get a link? Worked out from those public addresses alone. */
  const [pasted, setPasted] = useState<{ tools: MapTool[]; read: ReadTools; left: number; offer: ListOffer | null } | null>(null)
  const [handed, setHanded] = useState<{ n: number; text: string } | null>(null)
  const [list, setList] = useState<{ key: string; tools: MapTool[] | 'unread' } | null>(null)
  /** What a list link said that the page's address no longer holds: it was refused, or entries were left out. */
  const [listSaid, setListSaid] = useState<{ refused: 'many' | 'none' } | { left: number; key: string } | null>(null)
  const [whole, setWhole] = useState<MapTool[] | 'unread' | null>(null)
  const [view, setView] = useState<View>(listParam !== null ? 'yours' : q && w ? 'share' : raw ? 'yours' : 'whole')
  const toldSaid = useRef(new Set<string>())
  const [picked, setPicked] = useState<string | null>(null)
  const [mark, setMark] = useState(NO_MARK)
  const [all, setAll] = useState(false)
  /** Read again: after a failed read, and after a statement went through. */
  const [again, setAgain] = useState(0)
  const panel = useRef<HTMLDivElement>(null)
  /** The question under the picture, and "For what?" in the panel. */
  const question = useRef<HTMLDivElement>(null)
  const say = useRef<HTMLLabelElement>(null)
  /** The whole statement with its button, once a context is chosen. */
  const statement = useRef<HTMLDivElement>(null)

  // ── The address in the link ─────────────────────────────────────────────
  useEffect(() => {
    if (!q) return
    const leaving = new AbortController()
    let cancelled = false
    fetchAddressMap(q, leaving.signal).then((map) => { if (!cancelled) setAnswer({ q, map }) })
    return () => { cancelled = true; leaving.abort() }
  }, [q, again])
  useEffect(() => {
    if (!q) return
    setPasted(null)
    // In "What we share" a new first address stays there: the other one is asked for next.
    setView((v) => (w || v === 'share' ? 'share' : 'yours'))
    setTyped(q)
    setRefused(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new address decides the view; the other side has its own effect
  }, [q])
  // ── The other side of "What we share" ───────────────────────────────────
  useEffect(() => {
    if (!w) return
    const leaving = new AbortController()
    let cancelled = false
    fetchAddressMap(w, leaving.signal).then((map) => { if (!cancelled) setAnswerB({ q: w, map }) })
    return () => { cancelled = true; leaving.abort() }
  }, [w, again])
  useEffect(() => {
    setTypedWith(w ?? '')
    if (w) { setView('share'); setRefusedWith(null) }
  }, [w])
  // ── A list link ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!listed || !listKey) return
    let cancelled = false
    // Read again after a statement: the same list, not another one opened.
    fetchListMap(listed, again > 0).then((tools) => { if (!cancelled) setList((had) => ({ key: listKey, tools: tools ?? (had?.key === listKey && Array.isArray(had.tools) ? had.tools : 'unread') })) })
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `listed` is `listKey` as a list
  }, [listKey, again])
  useEffect(() => {
    if (listParam === null) return
    const p = parseList(listParam)
    // What is not a list is said here, and the page's address stops holding it.
    if (p.status !== 'list') { setListSaid({ refused: p.status }); window.history.replaceState(null, '', MAP_HREF); return }
    const key = p.addresses.join(',')
    if (p.left > 0) setListSaid({ left: p.left, key })
    setPasted(null)
    setView('yours')
    setTyped('')
    setRefused(null)
    // The link keeps addresses only: anything else that was in it is taken out of the page's address.
    if (listParam !== key) window.history.replaceState(null, '', listHref(p.addresses))
  }, [listParam])
  // A link that says more than one address (a query, a user name, a path) is replaced by the address.
  useEffect(() => {
    if (raw && asked.status !== 'empty' && (raw !== q || withRaw !== (w ?? ''))) window.history.replaceState(null, '', q ? (w ? mapShareHref(q, w) : mapHref(q)) : MAP_HREF)
  }, [raw, q, asked.status, withRaw, w])
  useEffect(() => { setPicked(null); setMark(NO_MARK); setAll(false) }, [q, w, listKey, view, pasted?.read])

  const needsWhole = view === 'whole'
  useEffect(() => {
    if (!needsWhole) return
    let cancelled = false
    fetchWholeMap().then((tools) => { if (!cancelled) setWhole((had) => tools ?? (Array.isArray(had) ? had : 'unread')) })
    return () => { cancelled = true }
  }, [needsWhole, again])

  const go = useCallback((address: string, other?: string | null) => { window.history.pushState(null, '', other ? mapShareHref(address, other) : mapHref(address)) }, [])
  const submit = (text: string) => {
    const next = askedOf(text)
    setFolder(folderLinkOf(text))
    if (next.status === 'config') { setTyped(''); setRefused(null); paste(text); return }
    if (next.status === 'refused') { setRefused(next.reason); return }
    setRefused(null)
    if (next.status === 'empty') return
    setListSaid(null)
    // In "What we share" a new first address keeps the other side.
    const other = view === 'share' ? w : null
    if (next.q === q && !listed && (w ?? null) === other) { setAnswer(null); setView(other ? 'share' : 'yours'); setAgain((n) => n + 1) } else go(next.q, other)
  }
  const submitWith = (text: string) => {
    const next = askedOf(text)
    if (next.status === 'refused') { setRefusedWith(next.reason); return }
    setRefusedWith(null)
    if (next.status !== 'ask' || !q) return
    if (next.q === w) { setAnswerB(null); setAgain((n) => n + 1) } else go(q, next.q)
  }

  /** A config typed into the one-line field is handed to the paste box, which reads it in the browser and shows its ticks. */
  const paste = (text: string) => setHanded((had) => ({ n: (had?.n ?? 0) + 1, text }))

  /** Step 2 of a paste (Etap 17): the addresses the person left ticked are looked up, and only those. */
  const lookUp = async (look: PasteLook): Promise<boolean> => {
    if (look.repo) { go(`github.com/${look.repo}`); window.scrollTo({ top: 0 }); return true }
    const tools = await fetchToolsMap(look.tools)
    if (!tools) return false
    if (q || listParam !== null) window.history.pushState(null, '', MAP_HREF)
    setAnswer(null)
    setTyped('')
    setListSaid(null)
    // A link is offered only for what the person left ticked, and only when all of it is public addresses written as such.
    setPasted({ tools, read: look.read, left: look.left, offer: listOfRead({ ...look.read, tools: look.tools }) })
    setView('yours')
    window.scrollTo({ top: 0 })
    return true
  }

  /** A statement went through: whoever spoke about these is read again. */
  const spokeNow = () => {
    setAgain((n) => n + 1)
    if (pasted) void fetchToolsMap(pasted.tools.map((t) => ({ address: t.address, in: t.in ?? 'list', ...(t.via ? { via: t.via } : {}) }))).then((tools) => { if (tools) setPasted((had) => (had?.read === pasted.read ? { ...had, tools } : had)) })
  }

  /** The tool somebody here has just spoken about, while its dialog is still open; and was the map read again since? */
  const [saidOf, setSaidOf] = useState<string | null>(null)
  const freshSince = useRef(false)
  const waits = useRef<Array<ReturnType<typeof setTimeout>>>([])
  useEffect(() => () => waits.current.forEach(clearTimeout), [])
  /** A statement went through: that one tool is looked at again a few times, and the map is read once its people have changed. */
  const justSaid = (tool: MapTool) => {
    setSaidOf(tool.id)
    freshSince.current = false
    waits.current.forEach(clearTimeout)
    waits.current = LIT_AFTER_MS.map((ms) => setTimeout(async () => {
      const now = (await fetchToolsMap([{ address: tool.address, in: 'list' }]))?.[0]?.people
      if (freshSince.current || !now || (tool.people && now.for === tool.people.for && now.against === tool.people.against)) return
      freshSince.current = true
      waits.current.forEach(clearTimeout)
      spokeNow()
    }, ms))
  }

  // ── What there is to draw ───────────────────────────────────────────────
  const map = q && answer?.q === q ? answer.map : null
  const mapB = w && answerB?.q === w ? answerB.map : null
  const listTools = listKey && list?.key === listKey ? list.tools : null
  /** A list's own tools, in its own order. */
  const inList = Array.isArray(listTools) ? listTools : null
  const reading = listKey ? listTools === null : !!q && !map
  const center: MapTool | null = !listKey && map && 'center' in map ? map.center : null
  // A list is its maker's order: it is never put in ours.
  const around = useMemo(() => (pasted ? inMapOrder(pasted.tools) : inList ? inList : inMapOrder(map && 'tools' in map ? map.tools : [])), [map, pasted, inList])
  const wholeTools = Array.isArray(whole) ? whole : null

  // ── What we share: both sides read, and they are two different things ────
  const sideA = useMemo(() => sideOf(map), [map])
  const sideB = useMemo(() => sideOf(mapB), [mapB])
  const same = !!q && !!w && (q.toLowerCase() === w.toLowerCase() || (!!sideA && !!sideB && sameSide(sideA.center, sideB.center)))
  const share = useMemo(() => (view === 'share' && sideA && sideB && !same ? sharedOf(sideA, sideB) : null), [view, sideA, sideB, same])
  const shareDrawn = useMemo(() => (share ? drawnShare(share) : null), [share])
  const readingShare = view === 'share' && !!q && !!w && !same && (!map || !mapB)

  const tools = useMemo(() => {
    if (view === 'share') return share ? [...share.shared, ...share.a, ...share.b] : []
    if (view === 'yours') return around
    const seen = new Set<string>(center ? [center.id] : [])
    return [...(wholeTools ?? []), ...(inList ?? drawnOf(around))].filter((t) => !seen.has(t.id) && !!seen.add(t.id))
  }, [view, around, wholeTools, center, share, inList])
  const drawn = useMemo(() => (view === 'share' ? (shareDrawn ? [...shareDrawn.shared, ...shareDrawn.a, ...shareDrawn.b] : []) : view === 'yours' ? (inList ?? drawnOf(tools)) : tools), [view, tools, shareDrawn, inList])
  /** What the list under the picture is about: in "What we share", the tools both run on. */
  const listedRows = view === 'share' ? share?.shared ?? [] : tools
  const firstRows = view === 'share' ? shareDrawn?.shared ?? [] : view === 'yours' ? drawn : tools.slice(0, DRAWN_MAX)
  /** The list opens with what the picture shows. */
  const rows = all || listedRows.length <= firstRows.length ? listedRows : firstRows
  const known = useMemo(() => new Map([...(center ? [center] : []), ...(view === 'share' && sideB && share ? [sideB.center] : []), ...tools].map((t) => [t.id, t])), [center, tools, view, sideB, share])

  const linked = view === 'yours' && wanted ? tools.find((t) => t.address.toLowerCase() === wanted) ?? null : null
  // The dark tool the map puts forward until somebody taps one.
  const ask = useMemo(() => askedAbout(drawn, view === 'share' ? shareDrawn?.shared : undefined), [drawn, view, shareDrawn])
  // Nobody has picked yet: the one the link names, then that same dark tool; when all are lit, the first one.
  const chosen = (picked && known.get(picked)) || linked || ask || (view === 'share' ? share?.shared[0] ?? null : view === 'whole' ? tools.find(isSpoken) ?? null : tools[0] ?? center)
  const middleName = center ? nameOf(center) : pasted ? MAP_YOUR_AGENT : q ? shortName(q) : null

  const scene = useMemo((): SceneData => ({
    ...(view === 'share' && sideA && sideB && shareDrawn
      ? shareSceneOf(sideA.center, sideB.center, shareDrawn)
      // A list has nothing in the middle: it is a ring.
      : sceneOf(view, inList && view === 'yours' ? null : center ?? middleName, drawn, new Set(around.map((t) => t.id)))),
    selected: chosen?.id ?? null,
    mark: chosen && mark.side ? { id: chosen.id, side: mark.side } : null,
  }), [view, center, middleName, drawn, around, chosen, mark.side, sideA, sideB, shareDrawn, inList])

  /** What npm says the tool in the panel goes with: only what stands beside it in the picture. */
  const kin = useMemo(() => (view === 'yours' && chosen ? goesWith(chosen, drawn) : []), [view, chosen, drawn])

  /** The one question under the picture is about the tool with the ring: `chosen`, and nothing else. The whole map puts none forward. */
  const askedTool = view === 'whole' && !picked ? null : chosen

  const showPanel = (from: 'picture' | 'list') => {
    requestAnimationFrame(() => {
      const el = panel.current
      if (!el) return
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const asks = question.current
      if (asks && !window.matchMedia('(min-width: 1024px)').matches) {
        // One column: the question about the tool just picked is what is brought into sight; the panel is under it.
        if (from === 'list') { el.focus({ preventScroll: true }); asks.scrollIntoView({ block: 'start', behavior: calm ? 'instant' : 'smooth' }) } else {
          const under = asks.getBoundingClientRect().bottom - (window.innerHeight - UNDER_THE_NAV)
          if (under > 0) window.scrollBy({ top: under, behavior: calm ? 'instant' : 'smooth' })
        }
        return
      }
      const { top } = el.getBoundingClientRect()
      if (from === 'list') { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start', behavior: calm ? 'instant' : 'smooth' }) }
      // From the picture: the picture stays in sight above what was tapped.
      else if (top > window.innerHeight * 0.7) window.scrollBy({ top: top - window.innerHeight * 0.55, behavior: calm ? 'instant' : 'smooth' })
    })
  }
  const pick = (id: string, from: 'picture' | 'list') => {
    if (!known.has(id)) return
    if (id !== chosen?.id) setMark(NO_MARK)
    setPicked(id)
    showPanel(from)
  }
  /** The person chose a side, or changed it or its context, here or in the panel: one choice, shown in both. */
  const marked = (m: typeof mark) => {
    if (!chosen) return
    // Trust or Against started from a map: a number (lib/map-asks.ts), once for a tool.
    if (m.side && !toldSaid.current.has(chosen.id)) { toldSaid.current.add(chosen.id); tellFromMap(inList && view === 'yours' ? 'list' : 'map') }
    // It is the person's tool from here on: once it is lit, the panel stays on it.
    setPicked(chosen.id)
    setMark(m)
    // What the choice opened is brought into sight: "For what?" after a side, the whole statement after a context.
    const opened = m.side && m.context && m.context !== mark.context ? statement : m.side && m.side !== mark.side && !m.context ? say : null
    if (opened) requestAnimationFrame(() => holdInSight(opened.current, panel.current))
  }
  /** Trust or Against under the picture: that side in the panel, at "For what?". The context stays the person's to choose. */
  const sayFor = (side: Side) => {
    tellFromMap('button')
    marked({ ...mark, side })
    requestAnimationFrame(() => holdInSight(say.current, panel.current, true))
  }
  // A link to one tool shows that tool's panel, as a tap on it here does.
  const linkedId = linked?.id ?? null
  useEffect(() => { if (linkedId) showPanel('picture') }, [linkedId])
  // "Next" walks what has a name in the picture: in "What we share", the tools both run on.
  const walked = view === 'share' ? shareDrawn?.shared ?? [] : drawn
  const at = chosen ? walked.findIndex((t) => t.id === chosen.id) : -1
  const next = walked.length > 1 ? walked[(at + 1) % walked.length] : null

  const state = view === 'whole' ? (whole === null ? 'reading' : whole === 'unread' ? 'unread' : 'whole')
    : view === 'share' ? (!q ? 'share-first' : !w ? 'share-which' : same ? 'share-same' : readingShare ? 'reading' : share ? 'share' : 'share-no')
    : listSaid && 'refused' in listSaid ? `list-${listSaid.refused}`
    : reading ? 'reading' : listKey ? (inList ? 'list' : 'list-unread') : pasted ? 'pasted' : map?.status ?? 'none'
  const showPicture = view === 'whole' ? !!wholeTools : view === 'share' ? !!share : listKey ? !!inList : reading || !!center || !!pasted
  const retry = () => { setAnswer(null); setAnswerB(null); setList(null); setWhole((w) => (w === 'unread' ? null : w)); setAgain((n) => n + 1) }

  /** What "Share" gives (lib/map-post.ts): a map somebody else can open. A pasted text's map has none, and the whole map is nobody's. */
  const post = useMemo(() => {
    if (view === 'share') return share && sideA && sideB && q && w ? postOfShare({ q, name: nameOf(sideA.center) }, { q: w, name: nameOf(sideB.center) }, share.shared.length) : null
    if (view !== 'yours' || pasted) return null
    if (inList && listed) return postOfList(listed)
    return q && center ? postOfMap(q, nameOf(center), around) : null
  }, [view, share, sideA, sideB, q, w, pasted, inList, listed, center, around])
  const askLine = askedTool
    ? <p className="text-base font-semibold text-white [overflow-wrap:anywhere]" aria-live="polite" data-testid="map-ask-question">{mapAsk(nameOf(askedTool))}</p>
    : <p className="text-sm font-medium text-white">{MAP_ASK_WHOLE}</p>

  const counted = countedOf(around)
  const heading = view === 'whole'
    ? wholeTools ? mapWholeHeading(wholeTools.length, wholeTools.filter(isSpoken).length) : MAP_WHOLE_LOADING
    : view === 'share' ? (!q ? MAP_SHARE.first : !w ? MAP_SHARE.which : same ? MAP_SHARE.same : sideA && sideB && share ? mapShareHeading(nameOf(sideA.center), nameOf(sideB.center), share.shared.length) : mapShareReading(shortName(q), shortName(w)))
    : listSaid && 'refused' in listSaid ? MAP_YOURS_EMPTY.heading
    : listed ? mapListTitle(listed.length)
    : pasted ? mapPastedHeading(around.length, litOf(around))
    : !q ? MAP_YOURS_EMPTY.heading
    : center && counted.more > 0 ? mapHeadingApart(nameOf(center), counted.main, counted.folders, counted.more)
    : center && around.length ? mapHeading(nameOf(center), around.length, litOf(around))
    : center ? nameOf(center)
    : map?.status === 'person' ? map.name ?? map.wallet
    : mapReadingHeading(shortName(q))

  return (
    <main className="mx-auto max-w-6xl px-4 pb-28 pt-20 sm:px-6 lg:pb-16 lg:pt-24" data-testid="map-page" data-view={view} data-state={state}>
      <p className="eyebrow eyebrow-slash text-accent">{MAP_TITLE}</p>
      <h1 className="mt-1.5 max-w-4xl text-2xl font-extrabold leading-display tracking-display text-white [overflow-wrap:anywhere] sm:text-4xl" data-testid="map-heading">{heading}</h1>
      <PagePurpose className="mt-1 text-sm text-[#B5BDC6]">{MAP_PURPOSE}</PagePurpose>

      <form action={MAP_HREF} role="search" className="mt-4 flex max-w-2xl gap-2" data-testid="map-form" onSubmit={(e) => { e.preventDefault(); submit(typed) }}>
        <label htmlFor="map-q" className="sr-only">{MAP_FIELD_LABEL}</label>
        <input
          id="map-q" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={MAP_FIELD_PLACEHOLDER}
          autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
          className="h-12 min-w-0 flex-1 rounded-sm border border-white/15 bg-[#0D0F13] px-4 text-base text-white placeholder:text-[#5C6570] focus:border-accent/70 focus:outline-none"
        />
        <button type="submit" className="btn-primary h-12 flex-shrink-0 px-5"><span>{MAP_FIELD_BUTTON}<span className="hidden sm:inline">{MAP_FIELD_BUTTON_REST}</span></span></button>
      </form>
      {refused && <p className="mt-2 text-sm text-[#B5BDC6]" role="alert" data-testid="map-refused">{ITEM_UNUSABLE[refused]}</p>}
      {!q && !pasted && !listKey && <p className="mt-1.5 flex flex-wrap items-center gap-x-4 text-sm text-[#7A838D]">
        {MAP_TRY}:
        {EXAMPLES.map((e) => (
          <Link key={e} href={mapHref(`github.com/${e}`)} prefetch={false} onClick={(ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); submit(e) }} className="inline-flex min-h-[36px] items-center text-[#C8963C] hover:underline">{e}</Link>
        ))}
      </p>}

      <div className="mt-3 inline-flex rounded-full border border-white/15 p-0.5" role="group" aria-label={MAP_VIEWS_LABEL}>
        {VIEWS.map((v) => (
          <button
            key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} data-testid={`map-view-${v}`}
            className={`min-h-[40px] rounded-full px-4 text-sm font-medium ${view === v ? 'bg-accent text-[#0B0C0F]' : 'text-[#B5BDC6]'}`}
          >
            {MAP_VIEW[v]}
          </button>
        ))}
      </div>

      {view === 'share' && q && (
        <form className="mt-3 flex max-w-2xl gap-2" data-testid="map-with-form" onSubmit={(e) => { e.preventDefault(); submitWith(typedWith) }}>
          <label htmlFor="map-with" className="sr-only">{MAP_SHARE.label}</label>
          <input
            id="map-with" value={typedWith} onChange={(e) => setTypedWith(e.target.value)} placeholder={MAP_SHARE.placeholder}
            autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
            className="h-12 min-w-0 flex-1 rounded-sm border border-white/15 bg-[#0D0F13] px-4 text-base text-white placeholder:text-[#5C6570] focus:border-accent/70 focus:outline-none"
          />
          <button type="submit" className="btn-primary h-12 flex-shrink-0 px-5">{MAP_SHARE.button}</button>
        </form>
      )}
      {view === 'share' && refusedWith && <p className="mt-2 text-sm text-[#B5BDC6]" role="alert" data-testid="map-with-refused">{ITEM_UNUSABLE[refusedWith]}</p>}

      <div className="mt-3 text-sm text-[#B5BDC6]" aria-live="polite" data-testid="map-said">
        {view === 'whole'
          ? whole === 'unread' ? <Said text={MAP_WHOLE_UNREAD} onRetry={retry} /> : whole === null && <p>{mapReading(MAP_THE_LIST)}</p>
          : view === 'share'
            ? !q ? <p>{MAP_SHARE.firstLine}</p>
              : !w ? <p>{MAP_SHARE.whichLine}</p>
              : same ? <p data-testid="map-share-same">{MAP_SHARE.sameLine}</p>
              : readingShare ? <p>{mapReading(shortName(!map ? q : w))}</p>
              : sideA && sideB && share ? <ShareNotes a={map!} b={mapB!} sideA={sideA} sideB={sideB} shared={share.shared.length} drawn={shareDrawn!.shared.length} ownA={share.a.length} ownB={share.b.length} />
              // One of the two is not a thing whose tools can be read: what its own read said, under its name.
              : <ShareRefused sides={[{ q, map: map!, side: sideA }, { q: w, map: mapB!, side: sideB }]} onRetry={retry} onAsk={submit} />
          : listSaid && 'refused' in listSaid ? <Said text={listSaid.refused === 'many' ? mapListMany(LIST_MAX) : MAP_LIST.none} />
          : listKey ? (
            listTools === 'unread' ? <Said text={MAP_LIST.unread} onRetry={retry} />
              : !inList ? <p>{mapReading(MAP_LIST.reading)}</p>
              : (
                <>
                  <p data-testid="map-list-order">{MAP_LIST.order}</p>
                  {listSaid && 'left' in listSaid && listSaid.key === listKey && <p data-testid="map-list-left">{mapListLeft(listSaid.left)}</p>}
                  <p className="mt-2"><CopyButton text={`${MAP_SITE}${listHref(listed!)}`} label={MAP_LIST.copyLink} copied={MAP_LIST.copied} refused={MAP_LIST.copyRefused} testId="map-list-copy" /></p>
                </>
              )
          )
          : pasted ? <><PastedNotes tools={around.length} drawn={drawn.length} read={pasted.read} left={pasted.left} />{pasted.offer && <MapListOffer offer={pasted.offer} onMake={(addresses) => window.history.pushState(null, '', listHref(addresses))} />}</>
          : reading ? <p>{mapReading(shortName(q!))}</p>
          : map ? <AddressNotes map={map} asked={q ?? ''} around={around} drawn={drawn.length} folder={folder && q && `github.com/${folder.repo}`.toLowerCase() === q.toLowerCase() ? folder.folder : null} onRetry={retry} onAsk={submit} />
          : !q && !refused && <p>{MAP_YOURS_EMPTY.line}</p>}
      </div>

      {showPicture && (
        <div className="mt-2 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21.5rem]">
          <div>
            <BlockBoundary name="map-picture" line={MAP_PICTURE_FAILED}>
              <MapPicture data={scene} onPick={(id) => pick(id, 'picture')} />
            </BlockBoundary>
            {!reading && drawn.length > 0 && (
              <div ref={question} className="mt-3 scroll-mt-20" data-testid="map-ask" data-address={askedTool?.address}>
                {post ? <MapShare post={post}>{askLine}</MapShare> : askLine}
                {askedTool && (
                  <>
                    <div className="mt-2 grid max-w-md grid-cols-2 gap-2">
                      {(['trust', 'against'] as const).map((side) => (
                        <button
                          key={side} type="button" aria-pressed={mark.side === side} onClick={() => sayFor(side)} data-testid={`map-ask-${side}`} data-side-word
                          className="min-h-[44px] rounded-sm border border-white/30 bg-white/[0.05] px-2 text-sm font-semibold text-white"
                          style={mark.side === side ? { borderColor: SIDE_COLOR[side], color: SIDE_COLOR[side], background: `${SIDE_COLOR[side]}1c` } : undefined}
                        >
                          {MAP_SAY[side]}
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-[#B5BDC6]">{MAP_ASK_OTHER}</p>
                  </>
                )}
              </div>
            )}
            {!reading && <Legend share={view === 'share'} together={scene.lines.length > 0} family={(scene.families?.length ?? 0) > 0} unread={[...known.values()].some((t) => t.people === null)} />}
            {/* A list is somebody's choice of tools, and says nothing by itself. */}
            {inList && view === 'yours' && <p className="mt-3 text-sm text-[#B5BDC6]" data-testid="map-list-not-verdict">{MAP_LIST.notVerdict} <span className="text-[#7A838D]">{inList.length === 1 ? ITEM_NOT_AFFILIATED : ITEMS_NOT_AFFILIATED}</span></p>}
          </div>
          {chosen && !reading && (
            <div ref={panel} tabIndex={-1} className="scroll-mt-20 focus:outline-none lg:sticky lg:top-20">
              <MapPanel
                key={chosen.id} tool={chosen} mark={mark} say={say}
                onDone={() => { setSaidOf(null); if (!freshSince.current) spokeNow() }} onSaid={() => justSaid(chosen)}
                // Only once the map shows it: until its light is read, nothing here says that it is lit.
                after={post && saidOf === chosen.id && isSpoken(chosen) ? <MapShare post={post} label={MAP_POST.litUp} testId="map-share-lit" /> : null}
                statement={statement}
                onMark={marked}
                note={view === 'share' && share?.shared.some((t) => t.id === chosen.id) ? MAP_SHARE.both : kin.length > 0 ? mapGoesWith(kin.map(nameOf)) : null}
                next={next && next.id !== chosen.id ? next : null} onNext={() => next && pick(next.id, 'picture')}
                onExplore={chosen.id === center?.id ? null : () => { setView('yours'); setFolder(null); go(chosen.address); window.scrollTo({ top: 0 }) }}
                pasted={!!pasted && view === 'yours'}
              />
            </div>
          )}
        </div>
      )}

      {share && sideA && sideB && share.shared.length > 0 && (
        <ShareMessage a={nameOf(sideA.center)} b={nameOf(sideB.center)} names={share.shared.map(nameOf)} href={`${MAP_SITE}${mapShareHref(q!, w!)}`} />
      )}

      {!reading && listedRows.length > 0 && (
        <section className="mt-8" aria-labelledby="map-list-heading">
          <h2 id="map-list-heading" className="text-lg font-semibold text-white">{view === 'share' ? mapSharedList(listedRows.length) : mapListHeading(listedRows.length)}</h2>
          <Rows tools={rows} chosen={chosen?.id ?? null} onPick={(id) => pick(id, 'list')} nobody={inList && view === 'yours' ? ITEM_NOBODY : null} />
          {rows.length < listedRows.length && <button type="button" onClick={() => setAll(true)} className="btn-secondary mt-4 h-11 px-5" data-testid="map-show-all">{mapShowAll(listedRows.length)}</button>}
          <p className="mt-3 text-xs text-[#7A838D]">{listedRows.length === 1 ? ITEM_NOT_AFFILIATED : ITEMS_NOT_AFFILIATED}</p>
        </section>
      )}
      {share && sideA && sideB && ([[sideA, share.a, 'a'], [sideB, share.b, 'b']] as const).map(([side, own, key]) => own.length > 0 && (
        <details key={key} className="mt-4" data-testid={`map-only-${key}`}>
          <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-sm font-semibold text-[#C8963C]">{mapOnlyList(nameOf(side.center), own.length)}</summary>
          <Rows tools={own} chosen={chosen?.id ?? null} onPick={(id) => pick(id, 'list')} nobody={null} />
        </details>
      ))}

      {view === 'yours' && !pasted && !listKey && map?.status === 'repo' && <MapReadme repo={map.found.repo} shown={again} />}

      <MapPaste onLook={lookUp} handed={handed} />
    </main>
  )
}

/** The tools as rows: the list a keyboard and a screen reader use. `nobody`: what a list's map says of a tool nobody spoke about. */
function Rows({ tools, chosen, onPick, nobody }: { tools: readonly MapTool[]; chosen: string | null; onPick: (id: string) => void; nobody: string | null }) {
  return (
    <ul className="mt-2 grid gap-x-6 lg:grid-cols-2" data-testid="map-list">
      {tools.map((t) => {
        const view = decodeCategory(t.category)
        return (
          <li key={t.id} className="border-t border-white/[0.08]">
            <button type="button" onClick={() => onPick(t.id)} aria-pressed={t.id === chosen} data-testid="map-row" data-address={t.address} data-id={t.id} className="flex min-h-[44px] w-full items-start gap-3 py-2.5 text-left aria-pressed:bg-white/[0.04]">
              <MapIcon id={groupOf(view)} className={`mt-0.5 h-5 w-5 flex-shrink-0 ${isSpoken(t) ? 'text-[#FFD27A]' : 'text-[#7A838D]'}`} />
              <span className="min-w-0 text-sm">
                <span className="block font-semibold text-white break-words">{nameOf(t)}{t.warnings && t.warnings.length > 0 && <WarningMark count={t.warnings.length} className="ml-2 align-middle" />}</span>
                <span className="block text-[#7A838D] break-all">{t.address}</span>
                {nobody && t.people && !isSpoken(t)
                  // A whole sentence stands on its own line: what it does goes under it.
                  ? <><span className="block text-[#B5BDC6]" data-testid="map-row-people">{nobody}</span><span className="block text-[#7A838D]">{t.asked === false ? MAP_NOT_ASKED : groupName(groupOf(view))}</span></>
                  : <span className="block text-[#B5BDC6]" data-testid="map-row-people">{t.people ? searchPeopleLine(t.people.for, t.people.against, t.sides?.bothSides.length) : MAP_PEOPLE_UNREAD} · {t.asked === false ? MAP_NOT_ASKED : groupName(groupOf(view))}</span>}
                {t.from && t.from.length > 0 && <span className="block text-xs text-[#7A838D] [overflow-wrap:anywhere]" data-testid="map-row-from">{mapReadIn(t.from)}</span>}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Where a side's number was read: its files, its folders, or its registry. Two sources are never one sentence. */
function sourceOf(map: AddressMap, tools: readonly MapTool[]): string {
  if (map.status === 'package') return tools.length ? mapFromRegistry(tools.length, map.host) : MAP_PACKAGE_NO_TOOLS
  if (map.status === 'repo') {
    const c = countedOf(tools)
    return c.more > 0 ? mapFromFolders(c.main, c.more, c.folders) : tools.length ? mapFromFiles(tools.length, map.found.files) : mapNoTools(map.found.files)
  }
  return map.status === 'no-files' ? MAP_SHARE.noFiles : ''
}

function ShareNotes({ a, b, sideA, sideB, shared, drawn, ownA, ownB }: { a: AddressMap; b: AddressMap; sideA: ShareSide; sideB: ShareSide; shared: number; drawn: number; ownA: number; ownB: number }) {
  return (
    <>
      <p data-testid="map-share-a">{mapShareSide(nameOf(sideA.center), sourceOf(a, sideA.tools))}</p>
      <p data-testid="map-share-b">{mapShareSide(nameOf(sideB.center), sourceOf(b, sideB.tools))}</p>
      {shared > drawn && <p data-testid="map-share-drawn">{mapShareDrawn(drawn, shared)}</p>}
      {ownA + ownB > 0 && <p data-testid="map-share-own">{mapShareOwn(nameOf(sideA.center), ownA, nameOf(sideB.center), ownB)}</p>}
    </>
  )
}

/** One of the two cannot be compared: each side that cannot says why, in the words its own map uses. */
function ShareRefused({ sides, onRetry, onAsk }: { sides: ReadonlyArray<{ q: string; map: AddressMap; side: ShareSide | null }>; onRetry: () => void; onAsk: (address: string) => void }) {
  return (
    <div data-testid="map-share-no">
      {sides.filter((s) => !s.side).map((s) => (
        <div key={s.q} className="mb-2">
          <p className="font-semibold text-white break-all">{shortName(s.q)}</p>
          {'center' in s.map || s.map.status === 'person'
            ? <p>{mapShareNotReadable('center' in s.map ? nameOf(s.map.center) : shortName(s.q))}</p>
            : <AddressNotes map={s.map} asked={s.q} around={[]} drawn={0} folder={null} onRetry={onRetry} onAsk={onAsk} />}
        </div>
      ))}
    </div>
  )
}

/** "Copy a message for the other side": the text is on the page before it is copied. */
function ShareMessage({ a, b, names, href }: { a: string; b: string; names: readonly string[]; href: string }) {
  const text = mapShareMessage(a, b, names)
  return (
    <section className="mt-8 max-w-2xl" aria-labelledby="map-share-message-heading" data-testid="map-share-message">
      <h2 id="map-share-message-heading" className="text-lg font-semibold text-white">{MAP_SHARE.message}</h2>
      <p className="mt-2 rounded-lg border border-white/10 bg-[#111318] p-3 text-sm text-[#D7DBE0] [overflow-wrap:anywhere]" data-testid="map-share-text">{text}</p>
      <p className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={text} label={MAP_SHARE.copy} copied={MAP_SHARE.copied} refused={MAP_SHARE.copyRefused} testId="map-share-copy" />
        <CopyButton text={href} label={MAP_SHARE.copyLink} copied={MAP_SHARE.copied} refused={MAP_SHARE.copyRefused} testId="map-share-link" />
      </p>
    </section>
  )
}

function Said({ text, note, onRetry }: { text: string; note?: string; onRetry?: () => void }) {
  return (
    <div className="max-w-2xl rounded-2xl border border-white/10 bg-[#111318]/85 p-4" data-testid="map-message">
      <p className="text-white [overflow-wrap:anywhere]">{text}</p>
      {note && <p className="mt-1">{note}</p>}
      {onRetry && <button type="button" onClick={onRetry} className="btn-secondary mt-3 h-11 px-4" data-testid="map-retry">{MAP_RETRY}</button>}
    </div>
  )
}

/** What was read, from where, and what was not: one short line each, only when true. */
function AddressNotes({ map, asked, around: tools, drawn, folder, onRetry, onAsk }: { map: AddressMap; asked: string; around: readonly MapTool[]; drawn: number; folder: string | null; onRetry: () => void; onAsk: (address: string) => void }) {
  const around = tools.length
  switch (map.status) {
    case 'repo': {
      const f = map.found
      const c = countedOf(tools)
      return (
        <>
          {folder && <p data-testid="map-whole-repo" className="text-white">{mapWholeRepo(folder, f.repo)}</p>}
          <p data-testid="map-read-line">{mapReadLine(f)}</p>
          {f.deeper > 0 && <p data-testid="map-deeper">{mapDeeper(f.deeper)}</p>}
          {c.more > 0 && <p data-testid="map-spoken">{mapHeadingEnd(around, litOf(tools))}</p>}
          <p data-testid="map-source">{c.more > 0 ? mapFromFolders(c.main, c.more, c.folders) : around ? mapFromFiles(around, f.files) : mapNoTools(f.files)}{around > drawn && ` ${mapDrawnOf(drawn)}`}</p>
          {f.mainOnly && <p data-testid="map-main-only">{MAP_MAIN_ONLY}</p>}
          {c.allInFolders && <p data-testid="map-all-in-folders">{mapAllInFolders(c.folders)}</p>}
          {f.packages.names > f.packages.tools && <p data-testid="map-packages">{mapPackagesAreTools(f.packages.names, f.packages.tools)}</p>}
          {f.ownPackages > 0 && <p data-testid="map-own-packages">{mapOwnPackages(f.ownPackages, f.repo.split('/')[0])}</p>}
          {f.unreadFiles.length > 0 && <p data-testid="map-files-unread">{mapFilesUnread(f.unreadFiles)}</p>}
          {f.moreFiles > 0 && <p data-testid="map-more-files">{mapMoreFiles(f.moreFiles, f.files.length + f.unreadFiles.length)}</p>}
          {f.moreFolders > 0 && <p>{mapMoreFolders(f.moreFolders, FOLDERS_MAX)}</p>}
          {f.listCut && <p>{MAP_LIST_CUT}</p>}
          {f.own > 0 && <p>{mapOwnCode(f.own)}</p>}
          {f.unnamed > 0 && <p>{mapUnnamed(f.unnamed)}</p>}
          {f.files.length > 1 && (
            <details data-testid="map-files">
              <summary className="inline-flex min-h-[36px] cursor-pointer items-center text-[#C8963C]">{MAP_WHICH_FILES}</summary>
              <ul className="mb-2 break-all font-mono text-xs leading-6">{f.files.map((p) => <li key={p}>{p}</li>)}</ul>
            </details>
          )}
        </>
      )
    }
    case 'package':
      return (
        <>
          <p data-testid="map-source">{around ? mapFromRegistry(around, map.host) : MAP_PACKAGE_NO_TOOLS}{around > drawn && ` ${mapDrawnOf(drawn)}`}</p>
          {map.packages.names > map.packages.tools && <p data-testid="map-packages">{mapPackagesAreTools(map.packages.names, map.packages.tools)}</p>}
          {map.center.address.toLowerCase() !== map.address.toLowerCase() && <p>{mapListedAs(map.address)}</p>}
        </>
      )
    case 'no-files': return <Said text={mapNoFiles(map.repo)} note={MAP_NO_FILES_NOTE} />
    case 'alone':
      return (
        <p data-testid="map-alone">
          {map.repo ? mapAloneRepo(map.repo) : MAP_ALONE}
          {map.repo && <button type="button" onClick={() => onAsk(map.repo!)} className="ml-1.5 inline-flex min-h-[36px] items-center text-[#C8963C] hover:underline">{MAP_SHOW_REPO}</button>}
        </p>
      )
    case 'person':
      return (
        <div className="max-w-2xl rounded-2xl border border-white/10 bg-[#111318]/85 p-4" data-testid="map-person">
          <p className="text-white">{MAP_PERSON}</p>
          {map.name && <p className="mt-1 break-all font-mono text-xs">{map.wallet}</p>}
          <Link href={`/profile/${map.wallet}`} className="btn-primary mt-3 h-11 px-4">{MAP_PERSON_LINK}</Link>
        </div>
      )
    case 'no-person': return <Said text={PERSON_NAME_WORDS[map.why]} onRetry={map.why === 'unread' ? onRetry : undefined} />
    case 'choose':
      return (
        <div data-testid="map-choose">
          <p className="text-white">{MAP_CHOOSE}</p>
          <ul className="mt-1">{map.candidates.map((c) => (
            <li key={c.id}><button type="button" onClick={() => onAsk(c.id)} className="min-h-[44px] text-left text-[#C8963C] hover:underline break-all">{c.name}</button></li>
          ))}</ul>
          {map.more > 0 && <p>{checkPickMore(map.more)}</p>}
        </div>
      )
    case 'missing': return <Said text={mapMissing(map.host, map.address)} />
    case 'unusable': return <Said text={ITEM_UNUSABLE[map.reason]} />
    case 'nothing':
      return (
        <>
          <Said text={MAP_NOTHING} note={MAP_NOTHING_HINT} />
          <PackageReadings asked={asked} hrefOf={(address) => mapHref(address)} className="max-w-2xl rounded-2xl border border-white/10 bg-[#111318]/85 p-4" />
        </>
      )
    case 'slow': return <Said text={MAP_SLOW} onRetry={onRetry} />
    case 'busy': return <Said text={MAP_BUSY} onRetry={onRetry} />
    case 'unread': return <Said text={mapUnread(map.host)} onRetry={onRetry} />
  }
}

function PastedNotes({ tools, drawn, read, left }: { tools: number; drawn: number; read: ReadTools; left: number }) {
  return (
    <>
      <p data-testid="map-source">{mapFromPaste(tools)}{tools > drawn && ` ${mapDrawnOf(drawn)}`}</p>
      {left > 0 && <p data-testid="map-paste-left">{MAP_PASTE.left(left)}</p>}
      {read.own > 0 && <p>{mapOwnCode(read.own)}</p>}
      {read.unnamed > 0 && <p>{mapUnnamed(read.unnamed)}</p>}
    </>
  )
}

function Legend({ unread, share = false, together = false, family = false }: { unread: boolean; share?: boolean; together?: boolean; family?: boolean }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#B5BDC6]" data-testid="map-legend">
      {(share ? MAP_LEGEND_SHARE : MAP_LEGEND).map((l) => (
        <li key={l.id} className="inline-flex items-center gap-2">
          <span aria-hidden style={l.id === 'line' ? { background: MAP_LINES.lit } : undefined} className={l.id === 'line' ? 'h-px w-5' : l.id === 'dot' ? 'h-1.5 w-1.5 rounded-full border border-[#8D8675] bg-[#1b1b24]' : `h-3 w-3 rounded-full border ${l.id === 'lit' ? 'border-[#FFD27A] bg-accent shadow-[0_0_10px_#F5A524]' : 'border-[#8D8675] bg-[#1b1b24]'}`} />
          {l.text}
        </li>
      ))}
      {/* A line is explained only when the picture has one. */}
      {together && <li className="inline-flex items-center gap-2" data-testid="map-legend-together"><span aria-hidden className="h-0.5 w-5 flex-shrink-0" style={{ background: MAP_LINES.together }} />{MAP_LEGEND_TOGETHER}</li>}
      {family && <li className="inline-flex items-center gap-2" data-testid="map-legend-family"><span aria-hidden className="h-px w-5 flex-shrink-0" style={{ background: MAP_LINES.family }} />{MAP_LEGEND_FAMILY}</li>}
      {unread && <li className="inline-flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-full border border-dashed border-[#B5BDC6]" />{MAP_LEGEND_UNREAD}</li>}
    </ul>
  )
}
