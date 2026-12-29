'use client'

/**
 * /map (Etap 16): one address in the middle, what it runs on around it, and who said what works.
 *
 * - `?q=<address>` is the whole state a link carries: one field, any address (lib/map-address.ts).
 * - A pasted config is read here and stays here: lib/map-read.ts gives public addresses, only those are
 *   asked about (lib/map-client.ts), the box is cleared, and the page's address stays `/map`.
 * - "Yours" and "The whole map" are two views of the same tools, drawn by the same picture.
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
import { fetchAddressMap, fetchToolsMap, fetchWholeMap, type AddressMap } from '@/lib/map-client'
import { DRAWN_MAX, FOLDERS_MAX, countedOf, drawnOf, groupOf, inMapOrder, isSpoken, nameOf, shortName, type MapTool } from '@/lib/map-tools'
import { MAP_HREF, askedOf, folderLinkOf, mapHref } from '@/lib/map-links'
import { PackageReadings } from '@/components/shared/PackageReadings'
import type { ReadTools } from '@/lib/map-read'
import { decodeCategory } from '@/lib/item-category'
import { groupName, litOf, sceneOf } from '@/lib/map-scene-data'
import type { SceneData } from '@/lib/map-scene'
import type { Side } from '@/components/attest/AttestButton'
import type { ItemUnusableReason } from '@/lib/item-address'
import {
  ITEM_NOT_AFFILIATED, ITEM_UNUSABLE, ITEMS_NOT_AFFILIATED, checkPickMore, searchPeopleLine,
  MAP_ALONE, MAP_BUSY, MAP_CHOOSE, MAP_FIELD_BUTTON, MAP_FIELD_BUTTON_REST, MAP_FIELD_LABEL, MAP_FIELD_PLACEHOLDER, MAP_LEGEND, MAP_LEGEND_UNREAD,
  MAP_LIST_CUT, MAP_MAIN_ONLY, MAP_SLOW, MAP_NO_FILES_NOTE, MAP_NOTHING, MAP_NOTHING_HINT, MAP_PACKAGE_NO_TOOLS, MAP_NOT_ASKED, MAP_PASTE, MAP_PEOPLE_UNREAD, MAP_PERSON, MAP_PICTURE_FAILED, MAP_PERSON_LINK,
  MAP_PURPOSE, MAP_RETRY, MAP_SHOW_REPO, MAP_THE_LIST, MAP_TITLE, MAP_TRY, MAP_VIEW, MAP_VIEWS_LABEL, MAP_WHICH_FILES, MAP_WHOLE_LOADING, MAP_WHOLE_UNREAD,
  MAP_YOURS_EMPTY, MAP_YOUR_AGENT, mapAloneRepo, mapDrawnOf, mapFilesUnread, mapFromFiles, mapDeeper, mapFromPaste, mapFromRegistry, mapHeading, mapReadLine, mapWholeRepo, mapListHeading,
  mapAllInFolders, mapFromFolders, mapHeadingApart, mapHeadingEnd, mapListedAs, mapMissing, mapMoreFiles, mapMoreFolders, mapNoFiles, mapNoTools, mapOwnCode, mapOwnPackages, mapPackagesAreTools, mapReadIn, mapPastedHeading, mapReading, mapReadingHeading, mapShowAll, mapUnnamed,
  mapUnread, mapWholeHeading,
} from '@/lib/people-copy'

type View = 'yours' | 'whole'
const EXAMPLES = ['openclaw/openclaw', 'intuition-box/Ontology', 'intuition-box/Atlas', 'vercel/ai-chatbot'] as const
const NO_MARK = { side: null as Side | null, context: '' }


export function MapPage() {
  const params = useSearchParams()
  const raw = params.get('q') ?? params.get('repo') ?? ''
  const asked = useMemo(() => askedOf(raw), [raw])
  const q = asked.status === 'ask' ? asked.q : null
  /** `&tool=<address>`: the tool a link opens on (the home page's picture). One that is not on this map is passed over. */
  const wanted = params.get('tool')?.toLowerCase() ?? null

  const [typed, setTyped] = useState(q ?? '')
  /** Said here about what was typed; nothing was sent. */
  const [refused, setRefused] = useState<ItemUnusableReason | null>(asked.status === 'refused' ? asked.reason : null)
  /** A link to a folder inside a repo was asked: the map is of the whole repo, and the page says so. On the screen only. */
  const [folder, setFolder] = useState(() => folderLinkOf(raw))
  const [answer, setAnswer] = useState<{ q: string; map: AddressMap } | null>(null)
  const [pasted, setPasted] = useState<{ tools: MapTool[]; read: ReadTools; left: number } | null>(null)
  const [handed, setHanded] = useState<{ n: number; text: string } | null>(null)
  const [whole, setWhole] = useState<MapTool[] | 'unread' | null>(null)
  const [view, setView] = useState<View>(raw ? 'yours' : 'whole')
  const [picked, setPicked] = useState<string | null>(null)
  const [mark, setMark] = useState(NO_MARK)
  const [all, setAll] = useState(false)
  /** Read again: after a failed read, and after a statement went through. */
  const [again, setAgain] = useState(0)
  const panel = useRef<HTMLDivElement>(null)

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
    setView('yours')
    setTyped(q)
    setRefused(null)
  }, [q])
  // A link that says more than one address (a query, a user name, a path) is replaced by the address.
  useEffect(() => {
    if (raw && asked.status !== 'empty' && raw !== q) window.history.replaceState(null, '', q ? mapHref(q) : MAP_HREF)
  }, [raw, q, asked.status])
  useEffect(() => { setPicked(null); setMark(NO_MARK); setAll(false) }, [q, view, pasted?.read])

  const needsWhole = view === 'whole'
  useEffect(() => {
    if (!needsWhole) return
    let cancelled = false
    fetchWholeMap().then((tools) => { if (!cancelled) setWhole((had) => tools ?? (Array.isArray(had) ? had : 'unread')) })
    return () => { cancelled = true }
  }, [needsWhole, again])

  const go = useCallback((address: string) => { window.history.pushState(null, '', mapHref(address)) }, [])
  const submit = (text: string) => {
    const next = askedOf(text)
    setFolder(folderLinkOf(text))
    if (next.status === 'config') { setTyped(''); setRefused(null); paste(text); return }
    if (next.status === 'refused') { setRefused(next.reason); return }
    setRefused(null)
    if (next.status === 'empty') return
    if (next.q === q) { setAnswer(null); setView('yours'); setAgain((n) => n + 1) } else go(next.q)
  }

  /** A config typed into the one-line field is handed to the paste box, which reads it in the browser and shows its ticks. */
  const paste = (text: string) => setHanded((had) => ({ n: (had?.n ?? 0) + 1, text }))

  /** Step 2 of a paste (Etap 17): the addresses the person left ticked are looked up, and only those. */
  const lookUp = async (look: PasteLook): Promise<boolean> => {
    if (look.repo) { go(`github.com/${look.repo}`); window.scrollTo({ top: 0 }); return true }
    const tools = await fetchToolsMap(look.tools)
    if (!tools) return false
    if (q) window.history.pushState(null, '', MAP_HREF)
    setAnswer(null)
    setTyped('')
    setPasted({ tools, read: look.read, left: look.left })
    setView('yours')
    window.scrollTo({ top: 0 })
    return true
  }

  /** A statement went through: whoever spoke about these is read again. */
  const spokeNow = () => {
    setAgain((n) => n + 1)
    if (pasted) void fetchToolsMap(pasted.tools.map((t) => ({ address: t.address, in: t.in ?? 'list', ...(t.via ? { via: t.via } : {}) }))).then((tools) => { if (tools) setPasted((had) => (had?.read === pasted.read ? { ...had, tools } : had)) })
  }

  // ── What there is to draw ───────────────────────────────────────────────
  const map = q && answer?.q === q ? answer.map : null
  const reading = !!q && !map
  const center: MapTool | null = map && 'center' in map ? map.center : null
  const around = useMemo(() => inMapOrder(pasted ? pasted.tools : map && 'tools' in map ? map.tools : []), [map, pasted])
  const wholeTools = Array.isArray(whole) ? whole : null

  const tools = useMemo(() => {
    if (view === 'yours') return around
    const seen = new Set<string>(center ? [center.id] : [])
    return [...(wholeTools ?? []), ...drawnOf(around)].filter((t) => !seen.has(t.id) && !!seen.add(t.id))
  }, [view, around, wholeTools, center])
  const drawn = useMemo(() => (view === 'yours' ? drawnOf(tools) : tools), [view, tools])
  /** The list opens with what the picture shows. */
  const rows = all || tools.length <= DRAWN_MAX ? tools : view === 'yours' ? drawn : tools.slice(0, DRAWN_MAX)
  const known = useMemo(() => new Map([...(center ? [center] : []), ...tools].map((t) => [t.id, t])), [center, tools])

  const linked = view === 'yours' && wanted ? tools.find((t) => t.address.toLowerCase() === wanted) ?? null : null
  // Nobody has picked yet: the one the link names, the first one somebody spoke about, or simply the first.
  const chosen = (picked && known.get(picked)) || linked || (view === 'whole' ? tools.find(isSpoken) ?? null : tools[0] ?? center)
  const middleName = center ? nameOf(center) : pasted ? MAP_YOUR_AGENT : q ? shortName(q) : null

  const scene = useMemo((): SceneData => ({
    ...sceneOf(view, center ?? middleName, drawn, new Set(around.map((t) => t.id))),
    selected: chosen?.id ?? null,
    mark: chosen && mark.side ? { id: chosen.id, side: mark.side } : null,
  }), [view, center, middleName, drawn, around, chosen, mark.side])

  const showPanel = (from: 'picture' | 'list') => {
    requestAnimationFrame(() => {
      const el = panel.current
      if (!el) return
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const { top } = el.getBoundingClientRect()
      if (from === 'list') { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }) }
      // From the picture: the picture stays in sight above what was tapped.
      else if (top > window.innerHeight * 0.7) window.scrollBy({ top: top - window.innerHeight * 0.55, behavior: calm ? 'auto' : 'smooth' })
    })
  }
  const pick = (id: string, from: 'picture' | 'list') => {
    if (!known.has(id)) return
    if (id !== chosen?.id) setMark(NO_MARK)
    setPicked(id)
    showPanel(from)
  }
  // A link to one tool shows that tool's panel, as a tap on it here does.
  const linkedId = linked?.id ?? null
  useEffect(() => { if (linkedId) showPanel('picture') }, [linkedId])
  const at = chosen ? drawn.findIndex((t) => t.id === chosen.id) : -1
  const next = drawn.length > 1 ? drawn[(at + 1) % drawn.length] : null

  const state = view === 'whole' ? (whole === null ? 'reading' : whole === 'unread' ? 'unread' : 'whole') : reading ? 'reading' : pasted ? 'pasted' : map?.status ?? 'none'
  const showPicture = view === 'whole' ? !!wholeTools : reading || !!center || !!pasted
  const retry = () => { setAnswer(null); setWhole((w) => (w === 'unread' ? null : w)); setAgain((n) => n + 1) }

  const counted = countedOf(around)
  const heading = view === 'whole'
    ? wholeTools ? mapWholeHeading(wholeTools.length, wholeTools.filter(isSpoken).length) : MAP_WHOLE_LOADING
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
      {!q && !pasted && <p className="mt-1.5 flex flex-wrap items-center gap-x-4 text-sm text-[#7A838D]">
        {MAP_TRY}:
        {EXAMPLES.map((e) => (
          <Link key={e} href={mapHref(`github.com/${e}`)} prefetch={false} onClick={(ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); submit(e) }} className="inline-flex min-h-[36px] items-center text-[#C8963C] hover:underline">{e}</Link>
        ))}
      </p>}

      <div className="mt-3 inline-flex rounded-full border border-white/15 p-0.5" role="group" aria-label={MAP_VIEWS_LABEL}>
        {(['yours', 'whole'] as const).map((v) => (
          <button
            key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} data-testid={`map-view-${v}`}
            className={`min-h-[40px] rounded-full px-4 text-sm font-medium ${view === v ? 'bg-accent text-[#0B0C0F]' : 'text-[#B5BDC6]'}`}
          >
            {MAP_VIEW[v]}
          </button>
        ))}
      </div>

      <div className="mt-3 text-sm text-[#B5BDC6]" aria-live="polite" data-testid="map-said">
        {view === 'whole'
          ? whole === 'unread' ? <Said text={MAP_WHOLE_UNREAD} onRetry={retry} /> : whole === null && <p>{mapReading(MAP_THE_LIST)}</p>
          : pasted ? <PastedNotes tools={around.length} drawn={drawn.length} read={pasted.read} left={pasted.left} />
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
            {!reading && <Legend unread={[...known.values()].some((t) => t.people === null)} />}
          </div>
          {chosen && !reading && (
            <div ref={panel} tabIndex={-1} className="scroll-mt-20 focus:outline-none lg:sticky lg:top-20">
              <MapPanel
                key={chosen.id} tool={chosen} mark={mark} onMark={setMark} onDone={spokeNow}
                next={next && next.id !== chosen.id ? next : null} onNext={() => next && pick(next.id, 'picture')}
                onExplore={chosen.id === center?.id ? null : () => { submit(chosen.address); window.scrollTo({ top: 0 }) }}
                pasted={!!pasted && view === 'yours'}
              />
            </div>
          )}
        </div>
      )}

      {!reading && tools.length > 0 && (
        <section className="mt-8" aria-labelledby="map-list-heading">
          <h2 id="map-list-heading" className="text-lg font-semibold text-white">{mapListHeading(tools.length)}</h2>
          <ul className="mt-2 grid gap-x-6 lg:grid-cols-2" data-testid="map-list">
            {rows.map((t) => {
              const view = decodeCategory(t.category)
              return (
                <li key={t.id} className="border-t border-white/[0.08]">
                  <button type="button" onClick={() => pick(t.id, 'list')} aria-pressed={t.id === chosen?.id} data-testid="map-row" data-address={t.address} className="flex min-h-[44px] w-full items-start gap-3 py-2.5 text-left aria-pressed:bg-white/[0.04]">
                    <MapIcon id={groupOf(view)} className={`mt-0.5 h-5 w-5 flex-shrink-0 ${isSpoken(t) ? 'text-[#FFD27A]' : 'text-[#7A838D]'}`} />
                    <span className="min-w-0 text-sm">
                      <span className="block font-semibold text-white break-words">{nameOf(t)}{t.warnings && t.warnings.length > 0 && <WarningMark count={t.warnings.length} className="ml-2 align-middle" />}</span>
                      <span className="block text-[#7A838D] break-all">{t.address}</span>
                      <span className="block text-[#B5BDC6]">{t.people ? searchPeopleLine(t.people.for, t.people.against, t.sides?.bothSides.length) : MAP_PEOPLE_UNREAD} · {t.asked === false ? MAP_NOT_ASKED : groupName(groupOf(view))}</span>
                      {t.from && t.from.length > 0 && <span className="block text-xs text-[#7A838D] [overflow-wrap:anywhere]" data-testid="map-row-from">{mapReadIn(t.from)}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {rows.length < tools.length && <button type="button" onClick={() => setAll(true)} className="btn-secondary mt-4 h-11 px-5" data-testid="map-show-all">{mapShowAll(tools.length)}</button>}
          <p className="mt-3 text-xs text-[#7A838D]">{tools.length === 1 ? ITEM_NOT_AFFILIATED : ITEMS_NOT_AFFILIATED}</p>
        </section>
      )}

      <MapPaste onLook={lookUp} handed={handed} />
    </main>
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

function Legend({ unread }: { unread: boolean }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#B5BDC6]" data-testid="map-legend">
      {MAP_LEGEND.map((l) => (
        <li key={l.id} className="inline-flex items-center gap-2">
          <span aria-hidden className={l.id === 'line' ? 'h-px w-5 bg-[#FFD27A]' : `h-3 w-3 rounded-full border ${l.id === 'lit' ? 'border-[#FFD27A] bg-accent shadow-[0_0_10px_#F5A524]' : 'border-[#8D8675] bg-[#1b1b24]'}`} />
          {l.text}
        </li>
      ))}
      {unread && <li className="inline-flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-full border border-dashed border-[#B5BDC6]" />{MAP_LEGEND_UNREAD}</li>}
    </ul>
  )
}
