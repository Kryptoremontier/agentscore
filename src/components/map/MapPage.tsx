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
 * - The map opens from the inside (2026-12-30): a tap on the chosen tool reads what it runs on, and only when that is
 *   there does it take the middle. `&from=` is the way to it. What came before (its view, a list, a pasted text, two
 *   sides) is a note on the browser's own history entry (lib/map-way.ts), so Back is one step back.
 * - The picture is for looking; the list under it has every tool and works with a keyboard.
 */

import { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { BlockBoundary } from '@/components/shared/BlockBoundary'
import { PERSON_NAME_WORDS } from '@/components/check/PersonNameMessage'
import { MapPicture } from '@/components/map/MapPicture'
import { MapPanel, type Opens } from '@/components/map/MapPanel'
import { MapIcon } from '@/components/map/MapIcon'
import { AMBER, MiddleWarns, WarningMark } from '@/components/trust/RegistrySays'
import { NotRead } from './NotRead'
import { MapPaste, type PasteLook } from '@/components/map/MapPaste'
import { MapShare } from '@/components/map/MapShare'
import { CardRow, CardRows } from '@/components/trust/CardRow'
import { SAY_BUTTON } from '@/components/trust/say-button'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { MapWay } from '@/components/map/MapWay'
import { MapReadme } from '@/components/map/MapReadme'
import { MapListOffer } from '@/components/map/MapListLink'
import { CopyButton } from '@/components/shared/CopyButton'
import { fetchAddressMap, fetchListMap, fetchToolsMap, fetchWholeMap, tellFromMap, type AddressMap } from '@/lib/map-client'
import { LIST_MAX, listHref, listOfRead, parseList, type ListOffer } from '@/lib/map-list'
import { askedBy, drawnShare, sameSide, sharedOf, sideOf, type ShareSide } from '@/lib/map-share'
import { SIDE_COLOR } from '@/lib/people-block'
import { DRAWN_MAX, DRAWN_NARROW, FOLDERS_MAX, SHARED_NARROW, askedAbout, countedOf, drawnOf, drawnWith, groupOf, inMapOrder, isSpoken, isWarned, nameOf, runsOnReadable, shortName, type MapTool } from '@/lib/map-tools'
import { EXAMPLES, MAP_HREF, MAP_SITE, askedOf, exampleNamed, isOtherCodeHost, folderLinkOf, fromOf, mapHref, mapShareHref } from '@/lib/map-links'
import { NO_NOTE, PASTED_ID, historyOf, hrefOfRoot, noteOf, rootWords, wayTo, type Root, type Way } from '@/lib/map-way'
import { PackageReadings } from '@/components/shared/PackageReadings'
import { postOfList, postOfMap, postOfShare } from '@/lib/map-post'
import type { ReadTools } from '@/lib/map-read'
import { decodeCategory } from '@/lib/item-category'
import { goesWith } from '@/lib/map-families'
import { MAP_LINES } from '@/lib/map-icons'
import { centerOf, groupName, litOf, sceneOf, shareSceneOf } from '@/lib/map-scene-data'
import type { SceneData } from '@/lib/map-scene'
import type { Side } from '@/components/attest/AttestButton'
import type { ItemUnusableReason } from '@/lib/item-address'
import {
  ITEM_NOBODY, ITEM_NOT_AFFILIATED, ITEM_UNUSABLE, ITEMS_NOT_AFFILIATED, checkPickMore, searchPeopleLine,
  MAP_LEGEND_SHARE, MAP_LIST, MAP_SHARE, mapShareReading, mapListLeft, mapListMany, mapListTitle, mapOnlyList, mapShareDrawn, mapShareHeading, mapShareMessage, mapShareNotReadable, mapShareOwn, mapShareSide, mapSharedList,
  MAP_ALONE, MAP_ASK_OPEN, MAP_ASK_OTHER, MAP_ASK_WHOLE, MAP_OPEN, mapOpenNothing, mapOpenPassed, mapOpenReading, MAP_SAY, mapAsk, MAP_BUSY, MAP_CHOOSE, MAP_FIELD_BUTTON, MAP_FIELD_BUTTON_REST, MAP_FIELD_LABEL, MAP_FIELD_PLACEHOLDER, MAP_LEGEND, MAP_LEGEND_FAMILY, MAP_LEGEND_SHORT, MAP_LEGEND_TOGETHER, MAP_LEGEND_UNREAD, MAP_LEGEND_WARNED, MAP_README, MAP_ROW, mapAddsMore, mapPastedRuns, mapRuns, mapWholeCount, mapWholeEnd, mapGoesWith,
  MAP_LIST_CUT, MAP_MAIN_ONLY, MAP_SLOW, MAP_NO_FILES_NOTE, MAP_NOTHING, MAP_NOTHING_HINT, MAP_PACKAGE_NO_TOOLS, MAP_NOT_ASKED, MAP_PASTE, MAP_PEOPLE_UNREAD, MAP_PERSON, MAP_PICTURE_FAILED, MAP_PERSON_LINK, MAP_POST,
  MAP_PURPOSE, MAP_RETRY, MAP_SHOW_REPO, MAP_THE_LIST, MAP_VIEW, MAP_VIEWS_LABEL, MAP_WHICH_FILES, MAP_WHOLE_LOADING, MAP_WHOLE_UNREAD,
  MAP_YOURS_EMPTY, MAP_YOUR_AGENT, mapAloneRepo, mapDrawnOf, mapFilesUnread, mapFromFiles, mapDeeper, mapFromPaste, mapFromRegistry, mapReadLine, mapWholeRepo, mapListHeading,
  mapAllInFolders, mapFromFolders, mapHeadingEnd, mapListedAs, mapMissing, mapMoreFiles, mapMoreFolders, mapNoFiles, mapNoTools, mapOwnCode, mapOwnPackages, mapPackagesAreTools, mapReadIn, mapReading, mapReadingHeading, mapShowAll, mapUnnamed, mapFromWeb, mapDidYouMean, MAP_YOUR_CONFIG, MAP_TOOLS_ARE, MAP_GITHUB_ONLY, TYPE_AN_ADDRESS,
  mapUnread,
} from '@/lib/people-copy'

type View = 'yours' | 'share' | 'whole'
const VIEWS: readonly View[] = ['yours', 'share', 'whole']
/** The phone's bottom bar and a little air: what stands lower than this is not in sight. */
const UNDER_THE_NAV = 84
/** After a statement: when the tool it was about is looked at again, until the people on it have changed (the indexer takes a moment). */
const LIT_AFTER_MS = [4_000, 12_000, 30_000, 60_000] as const
/** The browser's own back and forward put a page where it was before anything here is drawn; the server has no window. */
/** Which map was on the page, what stood in its middle, and where its picture stood in the window. */
interface Stood { at: string; middle: string | null; top: number | null }
/** Is the map on the page the one its address names? React can draw a step before Next hands over the new address. */
const arrived = (drawn: string) => drawn === new URLSearchParams(window.location.search).toString()
const NOTHING_STOOD: Stood = { at: '', middle: null, top: null }
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect
/** A tap on the chosen tool: its tools are being read, or why it did not open. `map`: what its read said. */
type Opening = { tool: MapTool; status: 'reading' | 'not-public' | 'passed' } | { tool: MapTool; status: 'said'; map: AddressMap }
/** Read, and there: it can be shown again without asking. */
const isRead = (map: AddressMap) => map.status !== 'unread' && map.status !== 'slow' && map.status !== 'busy'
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
  /** `&from=`: the maps this one was opened from. Only beside one address: two sides and a list are the start of a way, never on it. */
  const fromRaw = q && !withRaw ? params.get('from') : null
  const from = useMemo(() => (q ? fromOf(fromRaw, q) : []), [q, fromRaw])

  const [typed, setTyped] = useState(q ?? '')
  /** Said here about what was typed; nothing was sent. */
  const [refused, setRefused] = useState<ItemUnusableReason | 'empty' | null>(asked.status === 'refused' ? asked.reason : listParam === null && params.get('q') !== null && asked.status === 'empty' ? 'empty' : null)
  /** A link to a folder inside a repo was asked: the map is of the whole repo, and the page says so. On the screen only. */
  const [folder, setFolder] = useState(() => folderLinkOf(raw))
  const [answer, setAnswer] = useState<{ q: string; map: AddressMap } | null>(null)
  const [answerB, setAnswerB] = useState<{ q: string; map: AddressMap } | null>(null)
  const [typedWith, setTypedWith] = useState(w ?? '')
  const [refusedWith, setRefusedWith] = useState<ItemUnusableReason | 'empty' | null>(askedWith.status === 'refused' ? askedWith.reason : null)
  /** `left`: how many addresses the person unticked. `offer`: can what they left ticked get a link? Worked out from those public addresses alone. */
  const [pasted, setPasted] = useState<{ tools: MapTool[]; read: ReadTools; left: number; offer: ListOffer | null } | null>(null)
  const [handed, setHanded] = useState<{ n: number; text: string } | null>(null)
  const [list, setList] = useState<{ key: string; tools: MapTool[] | 'unread' } | null>(null)
  /** What a list link said that the page's address no longer holds: it was refused, or entries were left out. */
  const [listSaid, setListSaid] = useState<{ refused: 'many' | 'none' } | { left: number; key: string } | null>(null)
  const [whole, setWhole] = useState<MapTool[] | 'unread' | null>(null)
  const [viewKept, setViewKept] = useState<View>(listParam !== null ? 'yours' : q && w ? 'share' : raw ? 'yours' : 'whole')
  /** Where a step goes, until both the step and its address are drawn: React may draw one before the other, and the picture must not leave in between. */
  const goingTo = useRef<Way | null>(null)
  const view = goingTo.current?.view ?? viewKept
  const setView = useCallback((to: View | ((had: View) => View)) => { goingTo.current = null; setViewKept(to) }, [])
  const toldSaid = useRef(new Set<string>())
  const [picked, setPicked] = useState<string | null>(null)
  const [mark, setMark] = useState(NO_MARK)
  const [all, setAll] = useState(false)
  /** Read again: after a failed read, and after a statement went through. */
  const [again, setAgain] = useState(0)
  /** A phone's picture has room for fewer names, at a size that can be read; the list has every one (Etap 18). */
  const narrow = useMediaQuery('(max-width: 639px)') === true
  const wide = useMediaQuery('(min-width: 1024px)') === true
  const panel = useRef<HTMLDivElement>(null)
  /** The question under the picture, and "For what?" in the panel. */
  const question = useRef<HTMLDivElement>(null)
  const say = useRef<HTMLLabelElement>(null)
  /** The whole statement with its button, once a context is chosen. */
  const statement = useRef<HTMLDivElement>(null)
  /** Under the question: what a tap on the chosen tool does, or why it did not open. */
  const answerLine = useRef<HTMLDivElement>(null)

  // ── What was read, kept while the page is open ───────────────────────────
  /** By address: a step back asks nothing, and a tool opened twice is read once. `fresh`: which round of reads it is from (a statement or a retry starts a new one). */
  const [kept] = useState(() => new Map<string, { map: AddressMap; fresh: number }>())
  const [onTheWay] = useState(() => new Map<string, Promise<AddressMap>>())
  const round = useRef(0)
  round.current = again
  const keptMap = (address: string | null) => (address ? kept.get(address.toLowerCase())?.map ?? null : null)
  const readMap = (address: string, signal?: AbortSignal): Promise<AddressMap> => {
    const [key, fresh] = [address.toLowerCase(), round.current]
    const had = kept.get(key)
    if (had && had.fresh === fresh) return Promise.resolve(had.map)
    const asking = onTheWay.get(key)
    if (asking) return asking
    const read = fetchAddressMap(address, signal).then((map) => {
      if (isRead(map)) kept.set(key, { map, fresh })
      return map
    }).finally(() => { if (onTheWay.get(key) === read) onTheWay.delete(key) })
    // One that the page may leave is not shared: leaving would fail the other asker too.
    if (!signal) onTheWay.set(key, read)
    return read
  }

  // ── The address in the link ─────────────────────────────────────────────
  useEffect(() => {
    if (!q) return
    const leaving = new AbortController()
    let cancelled = false
    readMap(q, leaving.signal).then((map) => { if (!cancelled) setAnswer({ q, map }) })
    return () => { cancelled = true; leaving.abort() }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` = ask again
  }, [q, again])
  useEffect(() => {
    if (!q) return
    setPasted(null)
    // In "What we share" a new first address stays there: the other one is asked for next.
    setView((v) => historyOf().view ?? (w || v === 'share' ? 'share' : 'yours'))
    setTyped(q)
    setRefused(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new address decides the view; the other side has its own effect
  }, [q])
  // ── The other side of "What we share" ───────────────────────────────────
  useEffect(() => {
    if (!w) return
    const leaving = new AbortController()
    let cancelled = false
    readMap(w, leaving.signal).then((map) => { if (!cancelled) setAnswerB({ q: w, map }) })
    return () => { cancelled = true; leaving.abort() }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` = ask again
  }, [w, again])
  useEffect(() => {
    setTypedWith(w ?? '')
    if (w) { setView('share'); setRefusedWith(null) }
  }, [w, setView])
  const listRead = useRef(0)
  // ── A list link ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!listed || !listKey) return
    // Back to a list that is here already: it is not opened a second time.
    if (list?.key === listKey && Array.isArray(list.tools) && listRead.current === again) return
    listRead.current = again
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
  }, [listParam, setView])
  // A link that says more than one address (a query, a user name, a path) is replaced by the address.
  useEffect(() => {
    if (raw && asked.status !== 'empty' && (raw !== q || withRaw !== (w ?? '') || (fromRaw !== null && fromRaw !== from.join(',')))) window.history.replaceState(noteOf(historyOf()), '', q ? (w ? mapShareHref(q, w) : mapHref(q, undefined, from)) : MAP_HREF)
  }, [raw, q, asked.status, withRaw, w, fromRaw, from])
  /** One more for every step, so that what a step changes is set right even where the address was drawn before it. */
  const [stepCount, setStepCount] = useState(0)
  const stepsTaken = useRef(0)
  // One step along the way keeps the ring on the one just left, where it is in the picture; any other change starts anew.
  useEffect(() => { setPicked(stepped.current); if (stepCount === stepsTaken.current && arrived(drawnFor.current)) { stepped.current = null; if (!goingTo.current?.view || goingTo.current.view === viewKept) goingTo.current = null } setMark(NO_MARK); setAll(false); setOpening(null); turn.current++ }, [q, w, listKey, view, viewKept, pasted?.read, stepCount])

  const needsWhole = view === 'whole'
  useEffect(() => {
    if (!needsWhole) return
    let cancelled = false
    fetchWholeMap().then((tools) => { if (!cancelled) setWhole((had) => tools ?? (Array.isArray(had) ? had : 'unread')) })
    return () => { cancelled = true }
  }, [needsWhole, again])

  // ── The way: from one open map to the next, and back ────────────────────
  /** What the browser's entry for this map says of how it was reached (lib/map-way.ts). */
  const [hereKept, setHere] = useState<Way>(NO_NOTE)
  const here = goingTo.current ?? hereKept
  useEffect(() => { setHere(historyOf()) }, [])
  const [opening, setOpening] = useState<Opening | null>(null)
  /** Another tool was chosen, or the map changed: an opening that comes later opens nothing. */
  const turn = useRef(0)
  /** The one that stood in the middle before a step along the way. */
  const stepped = useRef<string | null>(null)
  /** The pasted map a tool was opened from: in this page's memory only, never in the entry. */
  const pastedBefore = useRef<typeof pasted>(null)
  /** Where the picture stood in the window before the page changed round it. */
  const stoodAt = useRef<number | null>(null)
  const pictureBox = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const middleId = useRef<string | null>(null)
  /** Everything a step changes is changed at once, so the picture is handed one new picture and never a half of one. */
  const measure = () => {
    stepped.current = middleId.current
    stoodAt.current = pictureBox.current?.getBoundingClientRect().top ?? null
  }
  const take = (to: Way) => {
    setStepCount(++stepsTaken.current)
    setHere(to)
    if (to.view) setView(to.view)
    setPasted(to.pasted ? pastedBefore.current : null)
    setFolder(null)
    setListSaid(null)
  }
  const step = (to: Way) => { measure(); take(to); goingTo.current = to }
  /** On the way the page itself puts the picture in sight: the browser's own memory of the scroll comes later and would cut its top off. */
  const ownScroll = () => { window.history.scrollRestoration = 'manual' }
  useEffect(() => () => { window.history.scrollRestoration = 'auto' }, [])
  /**
   * Back is Next's to answer first, and React draws its answer before our listener is called (measured in Chromium, 2026-12-30).
   * So what stood where is kept as it was last seen: `now` for the map on the page, `was` for the one before it.
   */
  const seen = useRef<{ now: Stood; was: Stood }>({ now: NOTHING_STOOD, was: NOTHING_STOOD })
  const drawnFor = useRef('')
  drawnFor.current = params.toString()
  useBeforePaint(() => {
    const top = pictureBox.current?.getBoundingClientRect().top ?? null
    const now = { at: drawnFor.current, middle: middleId.current, top }
    seen.current = seen.current.now.at === now.at ? { now, was: seen.current.was } : { now, was: seen.current.now }
  })
  useEffect(() => {
    const onScroll = () => { seen.current.now = { ...seen.current.now, top: pictureBox.current?.getBoundingClientRect().top ?? null } }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const onBack = useRef(take)
  onBack.current = take
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const { now, was } = seen.current
      const left = arrived(now.at) ? was : now
      stepped.current = left.middle
      stoodAt.current = left.top
      startTransition(() => onBack.current(historyOf(e.state)))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const go = useCallback((address: string, other?: string | null) => { setHere(NO_NOTE); window.history.pushState(null, '', other ? mapShareHref(address, other) : mapHref(address)) }, [])
  const submit = (text: string) => {
    const next = askedOf(text)
    setFolder(folderLinkOf(text))
    if (next.status === 'config') { setTyped(''); setRefused(null); paste(text); return }
    if (next.status === 'refused') { setRefused(next.reason); return }
    setRefused(next.status === 'empty' ? 'empty' : null)
    if (next.status === 'empty') return
    setListSaid(null)
    // In "What we share" a new first address keeps the other side.
    const other = view === 'share' ? w : null
    if (next.q === q && !listed && (w ?? null) === other) { setAnswer(null); setView(other ? 'share' : 'yours'); setAgain((n) => n + 1) } else go(next.q, other)
  }
  const submitWith = (text: string) => {
    const next = askedOf(text)
    if (next.status === 'refused') { setRefusedWith(next.reason); return }
    setRefusedWith(next.status === 'empty' ? 'empty' : null)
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
  const map = q && answer?.q === q ? answer.map : keptMap(q)
  const mapB = w && answerB?.q === w ? answerB.map : keptMap(w)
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
  const shareDrawn = useMemo(() => (share ? drawnShare(share, narrow ? SHARED_NARROW : undefined) : null), [share, narrow])
  const readingShare = view === 'share' && !!q && !!w && !same && (!map || !mapB)

  /** What the picture draws of one map: the tool a link names is always among them. */
  const most = narrow ? DRAWN_NARROW : DRAWN_MAX
  const tools = useMemo(() => {
    if (view === 'share') return share ? [...share.shared, ...share.a, ...share.b] : []
    if (view === 'yours') return around
    const seen = new Set<string>(center ? [center.id] : [])
    return [...(wholeTools ?? []), ...(inList ?? drawnOf(around))].filter((t) => !seen.has(t.id) && !!seen.add(t.id))
  }, [view, around, wholeTools, center, share, inList])
  const drawn = useMemo(() => (view === 'share' ? (shareDrawn ? [...shareDrawn.shared, ...shareDrawn.a, ...shareDrawn.b] : []) : view === 'yours' ? (inList ?? drawnWith(tools, most, wanted)) : tools), [view, tools, shareDrawn, inList, most, wanted])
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
  /** The one question under the picture is about the tool with the ring: `chosen`, and nothing else. The whole map puts none forward. */
  const askedTool = view === 'whole' && !(picked && known.has(picked)) ? null : chosen
  const middleName = center ? nameOf(center) : pasted ? MAP_YOUR_AGENT : q ? shortName(q) : null

  // ── The way to the open one ─────────────────────────────────────────────
  middleId.current = view === 'yours' ? center?.id ?? null : null
  const onWay = view === 'yours' && !!q && !pasted
  // A pasted text's map is in this page's memory: after a reload there is nothing to go back to.
  const root = onWay && here.root && (here.root.kind !== 'pasted' || pastedBefore.current) ? here.root : null
  const steps = onWay ? [...(root ? [rootWords(root)] : []), ...from.map(shortName)] : []
  /** Ids and addresses of what is on the way: such a tool is marked, and not opened a second time inside itself. */
  const passed = useMemo(() => new Set(onWay ? from.flatMap((address) => { const m = keptMap(address); return [address.toLowerCase(), ...(m && 'center' in m ? [m.center.id.toLowerCase(), m.center.address.toLowerCase()] : [])] }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what is kept of them does not change while this map is open
    [onWay, from, map])
  const isPassed = (t: MapTool) => passed.has(t.id.toLowerCase()) || passed.has(t.address.toLowerCase())
  /**
   * What stood in the middle before: beside this one only when that map was read here and names it, because a link's
   * `from` is only somebody's word. Two sides both stay; one of them opened leaves the other.
   */
  const before = useMemo(() => {
    if (!onWay || !center) return []
    const last = from[from.length - 1]
    if (!last && root?.kind === 'pasted') return [{ ...centerOf(MAP_YOUR_AGENT), id: PASTED_ID }]
    const pair = !last && root?.kind === 'share'
    return (last ? [last] : root?.kind === 'share' ? [root.a, root.b] : []).flatMap((address) => {
      const m = keptMap(address)
      return m && 'center' in m && m.center.id !== center.id && (pair || ('tools' in m && m.tools.some((t) => t.id === center.id))) ? [centerOf(m.center)] : []
    }).filter((c) => !drawn.some((t) => t.id === c.id))
  // eslint-disable-next-line react-hooks/exhaustive-deps -- what is kept of the one before does not change while this map is open
  }, [onWay, center, from, root, drawn])

  /** What a tap on the chosen one does. null = it is open already. */
  const opensOf = (t: MapTool): Opens => {
    if (view === 'yours' && t.id === center?.id) return null
    if (isPassed(t)) return 'passed'
    if (!runsOnReadable(t.address)) return 'not-public'
    const m = keptMap(t.address)
    if (opening?.tool.id === t.id && opening.status === 'reading') return 'reading'
    return m && !('tools' in m && m.tools.length > 0) ? 'nothing' : 'can'
  }
  const opens = chosen ? opensOf(chosen) : null
  const isReading = opens === 'reading'

  const scene = useMemo((): SceneData => {
    const drawing = view === 'share' && sideA && sideB && shareDrawn
      ? shareSceneOf(sideA.center, sideB.center, shareDrawn)
      // A list has nothing in the middle: it is a ring.
      : sceneOf(view, inList && view === 'yours' ? null : center ?? middleName, drawn, new Set(around.map((t) => t.id)))
    return {
      ...drawing,
      center: pasted && view === 'yours' && drawing.center ? { ...drawing.center, id: PASTED_ID } : drawing.center,
      tools: passed.size ? drawing.tools.map((t, i) => (drawn[i] && (passed.has(t.id.toLowerCase()) || passed.has(drawn[i].address.toLowerCase())) ? { ...t, passed: true as const } : t)) : drawing.tools,
      back: before,
      open: askedTool && chosen && (opens === 'can' || opens === 'reading') ? { id: chosen.id, reading: isReading } : null,
      selected: chosen?.id ?? null,
      mark: chosen && mark.side ? { id: chosen.id, side: mark.side } : null,
    }
  }, [view, center, middleName, drawn, around, chosen, mark.side, sideA, sideB, shareDrawn, inList, pasted, passed, before, opens, isReading, askedTool])

  /** What npm says the tool in the panel goes with: only what stands beside it in the picture. */
  const kin = useMemo(() => (view === 'yours' && chosen ? goesWith(chosen, drawn) : []), [view, chosen, drawn])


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
  /** What was said about the chosen one stands under the question: the page moves by as much as that takes, and the picture stays above it. */
  const showAnswer = () => {
    const el = answerLine.current
    if (!el) return
    const { top, bottom } = el.getBoundingClientRect()
    const by = top < 76 ? top - 76 : Math.max(0, bottom + 8 - (window.innerHeight - (window.matchMedia('(min-width: 1024px)').matches ? 0 : UNDER_THE_NAV)))
    if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  /**
   * The chosen tool opens in place. What it runs on is read first, once, while the picture stays as it is; only a map
   * with something on it takes the middle. The person chose another one meanwhile: nothing opens.
   */
  const openTool = (tool: MapTool) => {
    const does = opensOf(tool)
    if (does === null || does === 'reading') return
    const mine = ++turn.current
    const said = (o: Opening) => { setOpening(o); requestAnimationFrame(showAnswer) }
    if (does === 'passed' || does === 'not-public') return said({ tool, status: does })
    const at = askedOf(tool.address)
    if (at.status !== 'ask') return
    if (does === 'nothing') return said({ tool, status: 'said', map: keptMap(at.q)! })
    said({ tool, status: 'reading' })
    void readMap(at.q).then((found) => {
      if (turn.current !== mine) return
      if (!('tools' in found) || found.tools.length === 0) return said({ tool, status: 'said', map: found })
      const now = view === 'yours' && !pasted && !listKey ? q : null
      const start: Root | null = now ? here.root : view === 'share' && q && w ? { kind: 'share', a: q, b: w } : view === 'whole' ? { kind: 'whole', q } : pasted ? { kind: 'pasted' } : listed ? { kind: 'list', addresses: listed } : null
      const next = wayTo(now, from, start, here.depth)
      if (pasted) pastedBefore.current = pasted
      // What this entry was is noted on it, so that Back finds it as it stood.
      window.history.replaceState(noteOf({ ...here, view, pasted: !!pasted }), '')
      startTransition(() => { step(next.way); ownScroll(); window.history.pushState(noteOf(next.way), '', mapHref(at.q, undefined, next.from)) })
    })
  }
  /** Back to the `i`-th step of the way: the browser's own Back when that step lies behind this entry, else a new entry. */
  const stepTo = (i: number) => {
    const far = steps.length - i
    if (far < 1) return
    if (here.depth >= far) { window.history.go(-far); return }
    startTransition(() => {
      if (root && i === 0) {
        const way: Way = { view: root.kind === 'share' ? 'share' : root.kind === 'whole' ? 'whole' : 'yours', pasted: root.kind === 'pasted', root: null, depth: 0 }
        step(way); ownScroll(); window.history.pushState(noteOf(way), '', hrefOfRoot(root))
      } else {
        const k = i - (root ? 1 : 0)
        const way: Way = { view: 'yours', pasted: false, root, depth: 0 }
        step(way); ownScroll(); window.history.pushState(noteOf(way), '', mapHref(from[k], undefined, from.slice(0, k)))
      }
    })
  }
  // The page changed round the picture: it stays where it stood in the window, and is then brought whole into sight.
  useBeforePaint(() => {
    if (stoodAt.current === null || stepCount !== stepsTaken.current || !arrived(drawnFor.current)) return
    const box = pictureBox.current
    if (box) window.scrollBy({ top: box.getBoundingClientRect().top - stoodAt.current, behavior: 'instant' })
    stoodAt.current = null
    // A screen reader hears what is open.
    headingRef.current?.focus({ preventScroll: true })
    const bring = (behavior: ScrollBehavior) => {
      const el = pictureBox.current
      if (!el) return
      const { top, bottom } = el.getBoundingClientRect()
      const high = top - 76
      // As much of it as fits, from the way above it down.
      const by = high < 0 ? high : Math.min(high, Math.max(0, bottom - (window.innerHeight - UNDER_THE_NAV)))
      if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior })
    }
    requestAnimationFrame(() => requestAnimationFrame(() => bring(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth')))
  }, [q, w, listKey, view, pasted, stepCount])
  // Escape: one step back along the way, when nothing lies over the page and nobody is writing.
  const back = useRef<(() => void) | null>(null)
  back.current = steps.length > 0 ? () => stepTo(steps.length - 1) : null
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !back.current) return
      if (e.target instanceof Element && e.target.closest('input,textarea,select,[role="dialog"]')) return
      if (document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest('.fixed')) return
      back.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  /** Enter opens the chosen tool, from anywhere on the page that has no use of its own for it. */
  const enter = useRef<(() => void) | null>(null)
  enter.current = chosen ? () => openTool(chosen) : null
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented || !enter.current) return
      const on = e.target instanceof Element ? e.target : null
      if (on?.closest('a,button,input,textarea,select,summary,[role="dialog"]') || (on !== document.body && !on?.closest('main'))) return
      e.preventDefault()
      enter.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const pick = (id: string, from: 'picture' | 'list') => {
    // What stood in the middle before: a tap goes back to it.
    if (from === 'picture' && before.some((c) => c.id === id)) { back.current?.(); return }
    if (!known.has(id)) return
    if (from === 'picture' && id === askedTool?.id && opensOf(askedTool) !== null) { setPicked(id); openTool(askedTool); return }
    if (id !== chosen?.id) { setMark(NO_MARK); setOpening(null); turn.current++ }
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
  /** What a registry says of the thing in the middle, or of both sides: it came with the map. */
  const middles = view === 'share' ? [map, mapB].flatMap((m) => (share && m && 'registry' in m && m.registry ? [{ said: m.registry, name: 'center' in m ? nameOf(m.center) : undefined }] : []))
    : view === 'yours' && !pasted && !listKey && map && 'registry' in map && map.registry ? [{ said: map.registry, name: undefined }] : []
  /** Who asks for a version of the chosen tool, where that is known: the thing in the middle, one of two sides, or the person's own text. */
  const asker = view === 'share' ? (chosen && sideA && sideB ? askedBy(chosen, sideA, sideB) : null) : null
  const versionsOf = { who: asker ? nameOf(asker.side.center) : pasted ? MAP_YOUR_CONFIG : map?.status === 'package' ? shortName(map.address) : middleName ?? undefined, versions: asker ? asker.versions : chosen?.versions }
  const askLine = askedTool
    ? <p className="text-base font-semibold text-white [overflow-wrap:anywhere]" aria-live="polite" data-testid="map-ask-question">{mapAsk(nameOf(askedTool))}</p>
    : <p className="text-sm font-medium text-white">{MAP_ASK_WHOLE}</p>

  const counted = countedOf(around)
  /** The finding in one line, and who has said if it works in the next. How it was counted is in "What was read". */
  const [heading, under] = view === 'whole'
    ? wholeTools ? [mapWholeCount(wholeTools.length), mapWholeEnd(wholeTools.length, wholeTools.filter(isSpoken).length)] : [MAP_WHOLE_LOADING, null]
    : view === 'share' ? (!q ? [MAP_SHARE.first, null] : !w ? [MAP_SHARE.which, null] : same ? [MAP_SHARE.same, null]
      : sideA && sideB && share ? [mapShareHeading(nameOf(sideA.center), nameOf(sideB.center), share.shared.length), share.shared.length ? mapHeadingEnd(share.shared.length, litOf(share.shared)) : null]
      : [mapShareReading(shortName(q), shortName(w)), null])
    : listSaid && 'refused' in listSaid ? [MAP_YOURS_EMPTY.heading, null]
    : listed ? [mapListTitle(listed.length), inList ? mapHeadingEnd(inList.length, litOf(inList)) : null]
    : pasted ? [mapPastedRuns(around.length), mapHeadingEnd(around.length, litOf(around))]
    : !q ? [MAP_YOURS_EMPTY.heading, null]
    : center && around.length ? [mapRuns(nameOf(center), counted.main), `${counted.more > 0 ? `${mapAddsMore(counted.folders, counted.more)} ` : ''}${mapHeadingEnd(around.length, litOf(around))}`]
    : center ? [nameOf(center), map?.status === 'repo' ? mapNoTools(map.found.files) : map?.status === 'package' ? MAP_PACKAGE_NO_TOOLS : null]
    : map?.status === 'person' ? [map.name ?? map.wallet, null]
    : [mapReadingHeading(shortName(q)), null]

  const viewSwitch = (
    <div className="inline-flex max-w-full rounded-full border border-white/15 p-0.5" role="group" aria-label={MAP_VIEWS_LABEL}>
      {VIEWS.map((v) => (
        <button
          key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} data-testid={`map-view-${v}`}
          className={`min-h-[44px] rounded-full px-3 text-sm font-medium sm:px-4 ${view === v ? 'bg-accent text-[#0B0C0F]' : 'text-[#B5BDC6]'}`}
        >
          {MAP_VIEW[v]}
        </button>
      ))}
    </div>
  )

  /** How the number came to be: one row under the picture. null = there is nothing to say of it. */
  const wasRead = view === 'share' && !same && !readingShare && sideA && sideB && share
    ? <ShareNotes a={map!} b={mapB!} sideA={sideA} sideB={sideB} shared={share.shared.length} drawn={shareDrawn!.shared.length} ownA={share.a.length} ownB={share.b.length} />
    : view !== 'yours' || (listSaid && 'refused' in listSaid) ? null
    : inList ? <><p data-testid="map-list-order">{MAP_LIST.order}</p>{listSaid && 'left' in listSaid && listSaid.key === listKey && <p data-testid="map-list-left">{mapListLeft(listSaid.left)}</p>}</>
    : pasted ? <PastedNotes tools={around.length} drawn={drawn.length} read={pasted.read} left={pasted.left} />
    : map && (map.status === 'repo' || map.status === 'package') ? <ReadNotes map={map} around={around} drawn={drawn.length} /> : null
  const wholeRepo = map?.status === 'repo' && folder && q && `github.com/${folder.repo}`.toLowerCase() === q.toLowerCase() ? mapWholeRepo(folder.folder, map.found.repo) : null

  /** A part of it could not be read: said on the closed row, because the number may be too low. */
  const partRead = map?.status === 'repo' && view === 'yours' && !pasted && !listKey && (map.found.unreadFiles.length > 0 || map.found.mainOnly || map.found.listCut) ? MAP_ROW.part : null

  /** What the legend explains: only what this picture has. */
  const legend: LegendId[] = showPicture ? [
    ...(drawn.some(isSpoken) ? ['lit' as const] : []),
    ...(drawn.some((t) => t.people !== null && !isSpoken(t)) ? ['dark' as const] : []),
    ...(drawn.some((t) => t.people === null) ? ['unread' as const] : []),
    ...(share && shareDrawn?.shared.length ? ['line' as const] : []),
    ...(share && shareDrawn && shareDrawn.a.length + shareDrawn.b.length > 0 ? ['dot' as const] : []),
    ...(scene.lines.length > 0 ? ['together' as const] : []),
    ...((scene.families?.length ?? 0) > 0 ? ['family' as const] : []),
    ...(before.length > 0 ? ['back' as const] : []),
    ...(drawn.some(isWarned) ? ['warned' as const] : []),
  ] : []

  return (
    <main className="four-sizes mx-auto max-w-6xl px-4 pb-6 pt-[4.5rem] sm:px-6 lg:pt-24" data-testid="map-page" data-view={view} data-state={state}>
      <h1 ref={headingRef} tabIndex={-1} className="max-w-4xl focus:outline-none text-[22px] font-extrabold leading-7 tracking-display text-white [overflow-wrap:anywhere] sm:text-[30px] sm:leading-9" data-testid="map-heading">{heading}</h1>
      <PagePurpose className="mt-1 text-sm text-[#B5BDC6]">{under ?? MAP_PURPOSE}</PagePurpose>
      {pasted && view === 'yours' && <NotRead of={pasted.read} className="mt-1" />}
      {view === 'yours' && !pasted && !listKey && map?.status === 'repo' && around.length > 0 && <p className="text-sm text-[#B5BDC6]" data-testid="map-tools-are">{MAP_TOOLS_ARE}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-4">
        <form action={MAP_HREF} role="search" className="flex w-full max-w-2xl gap-2 lg:flex-1" data-testid="map-form" onSubmit={(e) => { e.preventDefault(); submit(typed) }}>
          <label htmlFor="map-q" className="sr-only">{MAP_FIELD_LABEL}</label>
          <input
            id="map-q" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={MAP_FIELD_PLACEHOLDER}
            autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
            className="h-12 min-w-0 flex-1 rounded-sm border border-white/15 bg-[#0D0F13] px-4 text-base text-white placeholder:text-[#7A838D] focus:border-accent/70 focus:outline-none"
          />
          <button type="submit" className="btn-primary h-12 flex-shrink-0 px-5"><span>{MAP_FIELD_BUTTON}<span className="hidden sm:inline">{MAP_FIELD_BUTTON_REST}</span></span></button>
        </form>
        {wide && viewSwitch}
      </div>
      {refused && <p className="mt-2 text-sm text-[#B5BDC6]" role="alert" data-testid="map-refused">{refused === 'empty' ? TYPE_AN_ADDRESS : ITEM_UNUSABLE[refused]}</p>}

      {view === 'share' && q && (
        <form className="mt-2 flex max-w-2xl gap-2" data-testid="map-with-form" onSubmit={(e) => { e.preventDefault(); submitWith(typedWith) }}>
          <label htmlFor="map-with" className="sr-only">{MAP_SHARE.label}</label>
          <input
            id="map-with" value={typedWith} onChange={(e) => setTypedWith(e.target.value)} placeholder={MAP_SHARE.placeholder}
            autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go"
            className="h-12 min-w-0 flex-1 rounded-sm border border-white/15 bg-[#0D0F13] px-4 text-base text-white placeholder:text-[#7A838D] focus:border-accent/70 focus:outline-none"
          />
          <button type="submit" className="btn-primary h-12 flex-shrink-0 px-5">{MAP_SHARE.button}</button>
        </form>
      )}
      {view === 'share' && refusedWith && <p className="mt-2 text-sm text-[#B5BDC6]" role="alert" data-testid="map-with-refused">{refusedWith === 'empty' ? TYPE_AN_ADDRESS : ITEM_UNUSABLE[refusedWith]}</p>}

      {/* Only what a person has to know before the picture: a read that is on its way or failed, or an address that is something else. */}
      <div className="mt-2 text-sm text-[#B5BDC6] empty:hidden" aria-live="polite" data-testid="map-said">
        {view === 'whole'
          ? whole === 'unread' ? <Said text={MAP_WHOLE_UNREAD} onRetry={retry} /> : whole === null && <p>{mapReading(MAP_THE_LIST)}</p>
          : view === 'share'
            ? !q ? <p>{MAP_SHARE.firstLine}</p>
              : !w ? <p>{MAP_SHARE.whichLine}</p>
              : same ? <p data-testid="map-share-same">{MAP_SHARE.sameLine}</p>
              : readingShare ? <p>{mapReading(shortName(!map ? q : w))}</p>
              : share ? null
              // One of the two is not a thing whose tools can be read: what its own read said, under its name.
              : <ShareRefused sides={[{ q, map: map!, side: sideA }, { q: w, map: mapB!, side: sideB }]} onRetry={retry} onAsk={submit} />
          : listSaid && 'refused' in listSaid ? <Said text={listSaid.refused === 'many' ? mapListMany(LIST_MAX) : MAP_LIST.none} />
          : listKey ? (listTools === 'unread' ? <Said text={MAP_LIST.unread} onRetry={retry} /> : !inList && <p>{mapReading(MAP_LIST.reading)}</p>)
          : pasted ? null
          : reading ? <p>{mapReading(shortName(q!))}</p>
          : map ? (wholeRepo ? <p data-testid="map-whole-repo" className="text-white">{wholeRepo}</p> : map.status !== 'repo' && map.status !== 'package' && <><Meant asked={q ?? ''} onAsk={submit} /><AddressSaid map={map} asked={q ?? ''} onRetry={retry} onAsk={submit} /></>)
          : !q && !refused && <p>{MAP_YOURS_EMPTY.line}</p>}
      </div>
      {/* What the card of the thing in the middle says of its registry, over what it runs on (Etap 20 A). */}
      {middles.map(({ said, name }) => <MiddleWarns key={said.address} said={said} name={name} className="mt-3" />)}
      {!wide && !showPicture && <div className="mt-4">{viewSwitch}</div>}

      {showPicture && (
        <div className="mt-2 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
          <div>
            <div ref={pictureBox}>
              {steps.length > 0 && <MapWay steps={steps} open={shortName(q!)} onStep={stepTo} />}
              <BlockBoundary name="map-picture" line={MAP_PICTURE_FAILED}>
                <MapPicture data={scene} onPick={(id) => pick(id, 'picture')} />
              </BlockBoundary>
            </div>
            {!reading && drawn.length > 0 && (
              <div ref={question} className="mt-2 scroll-mt-20" data-testid="map-ask" data-address={askedTool?.address}>
                {post ? <MapShare post={post}>{askLine}</MapShare> : askLine}
                {askedTool && (
                  <>
                    <div className="mt-2 grid max-w-md grid-cols-2 gap-2">
                      {(['trust', 'against'] as const).map((side) => (
                        <button
                          key={side} type="button" aria-pressed={mark.side === side} onClick={() => sayFor(side)} data-testid={`map-ask-${side}`} data-side-word
                          className={SAY_BUTTON}
                          style={mark.side === side ? { borderColor: SIDE_COLOR[side], color: SIDE_COLOR[side], background: `${SIDE_COLOR[side]}1c` } : undefined}
                        >
                          {MAP_SAY[side]}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {(askedTool || opening) && (
                  <div ref={answerLine} className="mt-1.5 text-xs text-[#B5BDC6]" aria-live="polite" data-testid="map-open-said" data-state={opening?.status ?? opens ?? 'open'}>
                    {opening ? <OpenSaid opening={opening} onRetry={() => openTool(opening.tool)} /> : <p>{opens === 'can' ? MAP_ASK_OPEN : MAP_ASK_OTHER}</p>}
                  </div>
                )}
              </div>
            )}
            {!reading && <Legend items={legend} />}
            {/* A list is somebody's choice of tools, and says nothing by itself. */}
            {inList && view === 'yours' && <p className="mt-4 text-sm text-[#B5BDC6]" data-testid="map-list-not-verdict">{MAP_LIST.notVerdict} <span className="text-[#7A838D]">{inList.length === 1 ? ITEM_NOT_AFFILIATED : ITEMS_NOT_AFFILIATED}</span></p>}
            {inList && view === 'yours' && <p className="mt-2"><CopyButton text={`${MAP_SITE}${listHref(listed!)}`} label={MAP_LIST.copyLink} copied={MAP_LIST.copied} refused={MAP_LIST.copyRefused} testId="map-list-copy" /></p>}
            {pasted?.offer && view === 'yours' && <MapListOffer offer={pasted.offer} onMake={(addresses) => { window.history.pushState(null, '', listHref(addresses)); window.scrollTo({ top: 0 }) }} />}
            {!wide && <div className="mt-4">{viewSwitch}</div>}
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
                opens={opens} onExplore={() => openTool(chosen)} runsOn={mainOf(keptMap(chosen.address))}
                pasted={!!pasted && view === 'yours'} versions={versionsOf.versions} who={versionsOf.who}
              />
            </div>
          )}
        </div>
      )}

      {/* Everything else is one tap away, in rows under the picture. */}
      <CardRows className="mt-6">
        {!q && !pasted && !listKey && (
          <CardRow title={MAP_ROW.examples} testId="map-examples" startOpen={view === 'yours'}>
            {EXAMPLES.map((e) => (
              <Link key={e} href={mapHref(`github.com/${e}`)} prefetch={false} onClick={(ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); submit(e) }} className="flex min-h-[44px] w-fit items-center text-sm text-[#E8B84B] hover:underline">{e}</Link>
            ))}
          </CardRow>
        )}
        {!reading && (wasRead || showPicture) && (
          <CardRow title={wasRead ? MAP_ROW.read : MAP_ROW.legend} note={partRead} testId="map-read" id="read">
            {wasRead && <div className="space-y-1 text-sm text-[#B5BDC6]">{wasRead}</div>}
            {showPicture && <LegendWords items={legend} className={wasRead ? 'mt-4' : ''} />}
          </CardRow>
        )}
        {!reading && listedRows.length > 0 && (
          <CardRow title={view === 'share' ? mapSharedList(listedRows.length) : mapListHeading(listedRows.length)} testId="map-all">
            <Rows tools={rows} chosen={chosen?.id ?? null} onPick={(id) => pick(id, 'list')} nobody={inList && view === 'yours' ? ITEM_NOBODY : null} />
            {rows.length < listedRows.length && <button type="button" onClick={() => setAll(true)} className="btn-secondary mt-4 h-11 px-5" data-testid="map-show-all">{mapShowAll(listedRows.length)}</button>}
            <p className="mt-2 text-sm text-[#7A838D]">{listedRows.length === 1 ? ITEM_NOT_AFFILIATED : ITEMS_NOT_AFFILIATED}</p>
          </CardRow>
        )}
        {share && sideA && sideB && ([[sideA, share.a, 'a'], [sideB, share.b, 'b']] as const).map(([side, own, key]) => own.length > 0 && (
          <CardRow key={key} title={mapOnlyList(nameOf(side.center), own.length)} testId={`map-only-${key}`}>
            <Rows tools={own} chosen={chosen?.id ?? null} onPick={(id) => pick(id, 'list')} nobody={null} />
          </CardRow>
        ))}
        {share && sideA && sideB && share.shared.length > 0 && (
          <CardRow title={MAP_SHARE.message} testId="map-share-message">
            <ShareMessage a={nameOf(sideA.center)} b={nameOf(sideB.center)} names={share.shared.map(nameOf)} href={`${MAP_SITE}${mapShareHref(q!, w!)}`} />
          </CardRow>
        )}
        {view === 'yours' && !pasted && !listKey && map?.status === 'repo' && <CardRow title={MAP_README.heading} testId="map-readme"><MapReadme repo={map.found.repo} shown={again} /></CardRow>}
        <CardRow title={MAP_PASTE.heading} testId="map-paste-row" startOpen={state === 'none'}><MapPaste bare className="max-w-2xl" onLook={lookUp} handed={handed} /></CardRow>
      </CardRows>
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

/** The number in the heading of a map that was opened; null = it was not, or it names none. */
const mainOf = (map: AddressMap | null): number | null => (map && 'tools' in map && map.tools.length > 0 ? countedOf(map.tools).main : null)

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
            ? <p>{'center' in s.map && isOtherCodeHost(s.map.center.address) ? MAP_GITHUB_ONLY : mapShareNotReadable('center' in s.map ? nameOf(s.map.center) : shortName(s.q))}</p>
            : <AddressSaid map={s.map} asked={s.q} onRetry={onRetry} onAsk={onAsk} />}
        </div>
      ))}
    </div>
  )
}

/** "Copy a message for the other side": the text is on the page before it is copied. */
function ShareMessage({ a, b, names, href }: { a: string; b: string; names: readonly string[]; href: string }) {
  const text = mapShareMessage(a, b, names)
  return (
    <div className="max-w-2xl">
      <p className="mt-2 rounded-lg border border-white/10 bg-[#111318] p-3 text-sm text-[#D7DBE0] [overflow-wrap:anywhere]" data-testid="map-share-text">{text}</p>
      <p className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={text} label={MAP_SHARE.copy} copied={MAP_SHARE.copied} refused={MAP_SHARE.copyRefused} testId="map-share-copy" />
        <CopyButton text={href} label={MAP_SHARE.copyLink} copied={MAP_SHARE.copied} refused={MAP_SHARE.copyRefused} testId="map-share-link" />
      </p>
    </div>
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
function ReadNotes({ map, around: tools, drawn }: { map: AddressMap; around: readonly MapTool[]; drawn: number }) {
  const around = tools.length
  switch (map.status) {
    case 'repo': {
      const f = map.found
      const c = countedOf(tools)
      return (
        <>
          <p data-testid="map-read-line">{mapReadLine(f)}</p>
          {f.deeper > 0 && <p data-testid="map-deeper">{mapDeeper(f.deeper)}</p>}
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
          {!!f.web && <p data-testid="map-web">{mapFromWeb(f.web)}</p>}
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
    default: return null
  }
}

/** A bare name that is one of our examples: offered before anything else that name could be. */
function Meant({ asked, onAsk }: { asked: string; onAsk: (address: string) => void }) {
  const address = exampleNamed(asked)
  return address && <p className="mb-2"><button type="button" onClick={() => onAsk(address)} className="min-h-[44px] text-left text-base font-semibold text-[#E8B84B] hover:underline [overflow-wrap:anywhere]" data-testid="map-did-you-mean">{mapDidYouMean(address)}</button></p>
}

/** An address that is something else than a repo or a package with tools, or that was not read: what it is, in plain words. */
function AddressSaid({ map, asked, onRetry, onAsk }: { map: AddressMap; asked: string; onRetry: () => void; onAsk: (address: string) => void }) {
  switch (map.status) {
    case 'repo': case 'package': return null
    case 'no-files': return <Said text={mapNoFiles(map.repo)} note={MAP_NO_FILES_NOTE} />
    case 'alone':
      return (
        <p data-testid="map-alone">
          {isOtherCodeHost(map.center.address) ? MAP_GITHUB_ONLY : map.repo ? mapAloneRepo(map.repo) : MAP_ALONE}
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

/** Why the chosen tool did not open, or that it is being read: one line under the question, and the picture stays as it was. */
function OpenSaid({ opening, onRetry }: { opening: Opening; onRetry: () => void }) {
  const name = nameOf(opening.tool)
  if (opening.status !== 'said') return <p className="text-sm [overflow-wrap:anywhere]">{opening.status === 'reading' ? mapOpenReading(name) : opening.status === 'passed' ? mapOpenPassed(name) : isOtherCodeHost(opening.tool.address) ? MAP_GITHUB_ONLY : MAP_OPEN.notPublic}</p>
  const { map } = opening
  const again = map.status === 'unread' || map.status === 'slow' || map.status === 'busy'
  const text = map.status === 'package' ? mapOpenNothing(name)
    : map.status === 'repo' ? mapNoTools(map.found.files)
    : map.status === 'no-files' ? mapNoFiles(map.repo)
    : map.status === 'missing' ? mapMissing(map.host, map.address)
    : map.status === 'slow' ? MAP_SLOW : map.status === 'busy' ? MAP_BUSY : map.status === 'unread' ? MAP_OPEN.unread : MAP_OPEN.notPublic
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="text-sm text-white [overflow-wrap:anywhere]">{text}</p>
      {again && <button type="button" onClick={onRetry} className="btn-secondary h-11 px-4" data-testid="map-open-retry">{MAP_RETRY}</button>}
    </div>
  )
}

function PastedNotes({ tools, drawn, read, left }: { tools: number; drawn: number; read: ReadTools; left: number }) {
  return (
    <>
      <p data-testid="map-source">{mapFromPaste(tools)}{tools > drawn && ` ${mapDrawnOf(drawn)}`}</p>
      {left > 0 && <p data-testid="map-paste-left">{MAP_PASTE.left(left)}</p>}
      {!!read.web && <p data-testid="map-web">{mapFromWeb(read.web)}</p>}
    </>
  )
}

type LegendId = keyof typeof MAP_LEGEND_SHORT
const LONG: Record<LegendId, string> = {
  lit: MAP_LEGEND[0].text, dark: MAP_LEGEND[1].text, unread: MAP_LEGEND_UNREAD, together: MAP_LEGEND_TOGETHER, family: MAP_LEGEND_FAMILY,
  back: MAP_OPEN.legend, line: MAP_LEGEND_SHARE[2].text, dot: MAP_LEGEND_SHARE[3].text, warned: MAP_LEGEND_WARNED,
}

/** How each thing looks in the picture: the lines have the picture's own colours (`MAP_LINES`). */
function Sign({ id }: { id: LegendId }) {
  const line = id === 'line' ? MAP_LINES.lit : id === 'together' ? MAP_LINES.together : id === 'family' ? MAP_LINES.family : null
  if (line) return <span aria-hidden className={`w-4 flex-shrink-0 ${id === 'together' ? 'h-0.5' : 'h-px'}`} style={{ background: line }} />
  const look: Record<Exclude<LegendId, 'line' | 'together' | 'family'>, string> = {
    lit: 'h-3 w-3 border border-[#FFD27A] bg-accent shadow-[0_0_10px_#F5A524]', dark: 'h-3 w-3 border border-[#8D8675] bg-[#1b1b24]', unread: 'h-3 w-3 border border-dashed border-[#B5BDC6]',
    dot: 'h-1.5 w-1.5 border border-[#8D8675] bg-[#1b1b24]', back: 'h-3 w-3 border border-accent bg-[#14110A]', warned: 'h-2 w-2',
  }
  return <span aria-hidden className={`flex-shrink-0 rounded-full ${look[id as keyof typeof look]}`} style={id === 'warned' ? { background: AMBER } : undefined} />
}

/** One line under the picture, only of what is in it (Etap 18). */
function Legend({ items }: { items: readonly LegendId[] }) {
  if (items.length === 0) return null
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#B5BDC6]" data-testid="map-legend">
      {items.map((id) => <li key={id} className="inline-flex items-center gap-1.5" data-sign={id}><Sign id={id} />{MAP_LEGEND_SHORT[id]}</li>)}
    </ul>
  )
}

/** The same signs with their whole sentences, in the row under the picture. */
function LegendWords({ items, className = '' }: { items: readonly LegendId[]; className?: string }) {
  if (items.length === 0) return null
  return (
    <ul className={`space-y-1 text-sm text-[#B5BDC6] ${className}`} data-testid="map-legend-words">
      {items.map((id) => <li key={id} className="flex items-center gap-2" data-sign={id}><Sign id={id} />{LONG[id]}</li>)}
    </ul>
  )
}
