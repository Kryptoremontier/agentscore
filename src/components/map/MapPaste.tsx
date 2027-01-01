'use client'

/**
 * The second way in (Etap 16): paste a config. Two steps since Etap 17, because the box promised more
 * than it kept (a private package's name is an "address" too):
 *
 *  1. "Read it here": the text is read in this browser (lib/map-read.ts) and the box is cleared. No
 *     request is made. What was found is listed, every address with a tick.
 *  2. "Look these up": the addresses still ticked are sent, and nothing else. An unticked one is in
 *     no request, and is not drawn.
 *
 * The text itself is in no request, no storage, no log and no address (`map-paste-privacy.test.ts`
 * and the harness check it, and that nothing is asked before the second button).
 */

import { useEffect, useRef, useState } from 'react'
import { MAP_PASTE, mapPasteWhere } from '@/lib/people-copy'
import { PASTED_ASKS_REGISTRIES } from '@/lib/paste-rule'
import { NOTHING_READ, readPasted, type NamedTool, type ReadTools } from '@/lib/map-read'
import { NotRead } from './NotRead'

/** The words a second door may change (the config check on /check and on the home page): the rest is the box's own. */
export interface PasteWords { heading: string; what: string; look: string; unread: string }

type NotReadOf = Pick<PasteFound, 'unread' | 'beside'>
/** What the browser found in the text: the tools named, or one repo's address. */
export interface PasteFound {
  tools: NamedTool[]; own: number; unnamed: number
  /** Servers installed from a URL: no address to look up. */
  web: number
  repo: string | null
  /** The entries that could not be read in full, by their names in the text, and a package file's own, dev and optional ones (Etap 20 A2). */
  unread?: string[]; beside?: number
}
/** What the person left ticked, to look up. `left`: how many they unticked. */
export interface PasteLook { tools: NamedTool[]; read: ReadTools; repo: string | null; left: number }

/** The first step, pure: what a text names. null = nothing with a public address (`own`: how much of it is the person's own code). */
export function foundInPaste(text: string): PasteFound | ({ nothing: true; own: number; web: number } & NotReadOf) {
  const p = readPasted(text)
  const { unread, beside } = p.kind === 'repo' ? NOTHING_READ : p.read
  const rest: NotReadOf = { ...(unread ? { unread } : {}), ...(beside ? { beside } : {}) }
  if (p.kind === 'repo') return { tools: [{ address: `github.com/${p.repo}`, in: 'list' }], own: 0, unnamed: 0, web: 0, repo: p.repo }
  if (p.kind === 'nothing') return { nothing: true, own: p.read.own, web: p.read.web ?? 0, ...rest }
  return { tools: p.read.tools, own: p.read.own, unnamed: p.read.unnamed, web: p.read.web ?? 0, repo: null, ...rest }
}

/** The second step, pure: of what was found, only what is still ticked. */
export function lookOf(found: PasteFound, unticked: ReadonlySet<string>): PasteLook {
  const tools = found.tools.filter((t) => !unticked.has(t.address))
  return { tools, read: { tools: [], own: found.own, unnamed: found.unnamed, ...(found.web > 0 ? { web: found.web } : {}), ...(found.unread ? { unread: found.unread } : {}), ...(found.beside ? { beside: found.beside } : {}) }, repo: found.repo && tools.length ? found.repo : null, left: found.tools.length - tools.length }
}

export function MapPaste({ onLook, handed, words, id = 'map-paste', className = 'mt-10 max-w-2xl', level = 'h2', max, bare = false }: {
  /** In a row of the map (Etap 18): the row has the heading. */
  bare?: boolean
  /** Looks the ticked addresses up. false = the answer did not come. */
  onLook: (look: PasteLook) => Promise<boolean>
  /** A config typed into the page's one-line field: read here, like a paste. `n` changes with each one. */
  handed?: { n: number; text: string } | null
  /** Another door's heading and button (the config check). */
  words?: PasteWords
  /** The ids of its heading and field, when a page has more than one. */
  id?: string
  className?: string
  level?: 'h2' | 'h3'
  /** At most this many may stay ticked; more is said, and nothing is sent. */
  max?: number
}) {
  const w = { heading: MAP_PASTE.heading, what: MAP_PASTE.what, look: MAP_PASTE.look, unread: MAP_PASTE.unread, ...words }
  const Heading = level
  const [text, setText] = useState('')
  const [found, setFound] = useState<PasteFound | null>(null)
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set())
  const [said, setSaid] = useState<string | null>(null)
  /** Of a text with no address in it: what was there and not read. */
  const [rest, setRest] = useState<(NotReadOf & { own: number }) | null>(null)
  const [busy, setBusy] = useState(false)
  const section = useRef<HTMLElement>(null)

  /** Step 1: here, in the browser. Nothing is sent. */
  const read = (given: string) => {
    setText('')
    const f = foundInPaste(given)
    setUnticked(new Set())
    setRest('nothing' in f && (f.unread || f.beside) ? f : null)
    if ('nothing' in f) { setFound(null); setSaid(f.web > 0 ? MAP_PASTE.web(f.web) : f.unread || f.beside ? MAP_PASTE.noAddress : f.own > 0 ? MAP_PASTE.own(f.own) : MAP_PASTE.nothing); return }
    setFound(f)
    setSaid(null)
  }
  const seen = useRef(0)
  useEffect(() => {
    if (!handed || handed.n === seen.current) return
    seen.current = handed.n
    read(handed.text)
    const row = section.current?.closest('details')
    if (row) row.open = true
    section.current?.scrollIntoView({ block: 'start' })
  }, [handed])

  /** Step 2: the ticked addresses, and only those. */
  const look = async () => {
    if (!found) return
    const picked = lookOf(found, unticked)
    if (!picked.tools.length) { setSaid(MAP_PASTE.none); return }
    if (max !== undefined && picked.tools.length > max) { setSaid(MAP_PASTE.tooMany(max, picked.tools.length)); return }
    setBusy(true)
    setSaid(null)
    const shown = await onLook(picked)
    setBusy(false)
    if (shown) { setFound(null); setUnticked(new Set()) } else setSaid(w.unread)
  }
  const tick = (address: string, on: boolean) => setUnticked((had) => { const next = new Set(had); if (on) next.delete(address); else next.add(address); return next })

  return (
    <section ref={section} className={`${className} scroll-mt-20`} aria-labelledby={bare ? undefined : `${id}-heading`} aria-label={bare ? w.heading : undefined} data-testid="map-paste" data-step={found ? 'found' : 'empty'}>
      {!bare && <Heading id={`${id}-heading`} className="text-lg font-semibold text-white">{w.heading}</Heading>}
      {!found ? (
        <>
          <p className="mt-1 text-sm text-[#B5BDC6]">{w.what}</p>
          {!words && (
            <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="map-paste-list">
              {MAP_PASTE.list}{' '}
              {MAP_PASTE.examples.map((e) => <code key={e} className="mr-2 inline-block break-all font-mono text-xs text-[#D7DBE0]">{e}</code>)}
            </p>
          )}
          <label htmlFor={`${id}-text`} className="sr-only">{MAP_PASTE.label}</label>
          <textarea
            id={`${id}-text`} value={text} onChange={(e) => setText(e.target.value)} placeholder={MAP_PASTE.placeholder} rows={5}
            autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            className="mt-3 block w-full rounded-sm border border-white/15 bg-[#0D0F13] p-3 font-mono text-base text-white placeholder:text-[#5C6570] focus:border-accent/70 focus:outline-none sm:text-sm"
          />
          <p className="mt-2 text-xs text-[#7A838D]" data-testid="map-paste-privacy">{MAP_PASTE.privacy}</p>
          <button type="button" onClick={() => read(text)} disabled={!text.trim()} className="btn-secondary mt-3 h-11 px-5 disabled:opacity-50" data-testid="map-paste-read">{MAP_PASTE.button}</button>
        </>
      ) : (
        <div className="mt-2 rounded-2xl border border-white/10 bg-[#111318]/85 p-4" data-testid="map-paste-found">
          <p className="text-sm text-white" data-testid="map-paste-count">{MAP_PASTE.found(found.tools.length)}</p>
          {found.repo && <p className="mt-1 text-sm text-[#B5BDC6]">{MAP_PASTE.repo}</p>}
          {found.web > 0 && <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="map-paste-web">{MAP_PASTE.web(found.web)}</p>}
          <NotRead of={found} className="mt-3" />
          <ul className="mt-3">
            {found.tools.map((t) => (
              <li key={t.address} className="border-t border-white/[0.08]">
                <label className="flex min-h-[44px] cursor-pointer items-start gap-3 py-2.5">
                  <input
                    type="checkbox" checked={!unticked.has(t.address)} onChange={(e) => tick(t.address, e.target.checked)}
                    className="mt-0.5 h-5 w-5 flex-shrink-0 accent-[#C8963C]" data-testid="map-paste-tick" data-address={t.address}
                  />
                  <span className="min-w-0 text-sm">
                    <span className="block font-mono text-[#D7DBE0] break-all">{t.address}</span>
                    <span className="block text-xs text-[#7A838D]">{MAP_PASTE.in[t.in]}</span>
                    {t.via?.map((page) => <span key={page} className="block text-xs text-[#7A838D] break-all" data-testid="map-paste-via">{MAP_PASTE.via(page)}</span>)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm font-semibold text-white" data-testid="map-paste-promise">{MAP_PASTE.ticked}</p>
          {!found.repo && <p className="mt-1 text-xs text-[#7A838D]" data-testid="map-paste-where">{mapPasteWhere(PASTED_ASKS_REGISTRIES)}</p>}
          <p className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void look()} disabled={busy} className="btn-primary h-11 px-5 disabled:opacity-50" data-testid="map-paste-look">{w.look}</button>
            <button type="button" onClick={() => { setFound(null); setUnticked(new Set()); setSaid(null) }} disabled={busy} className="btn-secondary h-11 px-5 disabled:opacity-50" data-testid="map-paste-forget">{MAP_PASTE.forget}</button>
          </p>
        </div>
      )}
      <p className="mt-2 text-sm text-[#B5BDC6]" aria-live="polite" data-testid="map-paste-said">{said}</p>
      {rest && <NotRead of={rest} className="mt-2" />}
    </section>
  )
}
