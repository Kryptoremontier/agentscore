'use client'

/**
 * The panel beside the map's picture (Etap 16): one tool, who said what about it, and the way to say it
 * yourself. The person chooses the side and the trust context here (nothing is chosen for them) and
 * reads the statement as it will stand on Intuition; the button then opens the Trust / Against dialog
 * every other page uses, on that side and context. Before it opens, the address is looked up as /check
 * looks it up: an atom that exists is used as it is, and nothing is ever said about a typo.
 */

import { useEffect, useState, type ReactNode, type Ref } from 'react'
import Link from 'next/link'
import { AttestButton, type Side } from '@/components/attest/AttestButton'
import { PeopleBlock } from '@/components/trust/PeopleBlock'
import { RegistrySays } from '@/components/trust/RegistrySays'
import { MapIcon } from '@/components/map/MapIcon'
import { fetchTool } from '@/lib/map-client'
import type { ToolLookup } from '@/lib/map-data'
import { groupOf, nameOf, type MapTool } from '@/lib/map-tools'
import { decodeCategory } from '@/lib/item-category'
import { itemOfAddress } from '@/lib/item-address'
import { checkHref } from '@/lib/map-links'
import { pickerOrder } from '@/lib/trust-contexts'
import { SIDE_COLOR } from '@/lib/people-block'
import {
  CATEGORY_NAMES, CATEGORY_NONE, CATEGORY_UNREAD, SHOWN_KIND_LABEL, contextWhen,
  MAP_USED_IT, MAP_SAY, MAP_SAY_CHANGE, MAP_FOR_WHAT, MAP_CHOOSE_CONTEXT, MAP_STATEMENT, MAP_STATEMENT_WORD, MAP_STATEMENT_SIDE, MAP_SAY_IT,
  MAP_LOOKING_UP, MAP_NOT_ASKED, MAP_ASK_FIRST, MAP_TOOL_MISSING, MAP_TOOL_UNREAD, MAP_RETRY, MAP_OPEN_CARD, MAP_OPEN, MAP_RUNS_ON, mapNext, mapOpenNothing, mapOpenPassed,
} from '@/lib/people-copy'

const NOBODY = { trust: [], against: [], bothSides: [] }
const CONTEXTS = pickerOrder(null)

/** What "What it runs on" does for this tool: opens it, is reading it, or why it cannot. null = it is the open one. */
export type Opens = 'can' | 'reading' | 'nothing' | 'not-public' | 'passed' | null

export interface MapMark { side: Side; context: string }

export function MapPanel({ tool, mark, onMark, onDone, next, onNext, opens, onExplore, pasted = false, note = null, say, statement, onSaid, after = null }: {
  /** A statement went through and its dialog is still open. `after`: the page's line in that dialog's last step. */
  onSaid?: () => void
  after?: ReactNode
  /** "For what?": the two buttons under the picture bring it into sight. */
  say?: Ref<HTMLLabelElement>
  /** The whole statement with its button: choosing a context brings it into sight. */
  statement?: Ref<HTMLDivElement>
  /** One short line under the address ("Both run on it.", "Goes with chart.js (npm)."); null = none. */
  note?: string | null
  tool: MapTool
  mark: { side: Side | null; context: string }
  onMark: (mark: { side: Side | null; context: string }) => void
  /** A statement went through: read the people again. */
  onDone: () => void
  /** The next tool nobody has been asked about; null = this is the only one. */
  next: MapTool | null
  onNext: () => void
  opens: Opens
  /** Put this tool in the middle of the picture. */
  onExplore: () => void
  /** The map was made from a pasted text: an address that is not on our list is looked up only when the person asks (Etap 17). */
  pasted?: boolean
}) {
  const name = nameOf(tool)
  const view = decodeCategory(tool.category)
  const category = tool.asked === false ? MAP_NOT_ASKED : view.status === 'declared' ? CATEGORY_NAMES[view.category] : view.status === 'none' ? CATEGORY_NONE : CATEGORY_UNREAD
  const context = CONTEXTS.find((c) => c.label === mark.context) ?? null
  return (
    <section
      className="rounded-2xl border border-[#C8963C]/20 bg-[#111318]/95 p-4 sm:p-5 scroll-mt-20" data-testid="map-panel" data-address={tool.address} data-id={tool.id}
      aria-label={name}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/20 text-white"><MapIcon id={tool.kind === 'agent' ? 'agent' : groupOf(view)} /></span>
        <div className="min-w-0">
          <h2 className="text-xl font-bold leading-tight text-white break-words" data-testid="map-panel-name">{name}</h2>
          <p className="mt-0.5 text-sm text-[#B5BDC6] break-all">{tool.address}</p>
          <p className="mt-0.5 text-sm text-[#7A838D]">{SHOWN_KIND_LABEL[tool.kind]} · {category}</p>
          {note && <p className="mt-0.5 text-sm text-[#D8C79A] [overflow-wrap:anywhere]" data-testid="map-panel-note">{note}</p>}
        </div>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-5 text-sm">
        <Link href={checkHref(tool)} className="inline-flex min-h-[36px] items-center text-[#C8963C] hover:underline" data-testid="map-open-card">{MAP_OPEN_CARD}</Link>
        {(opens === 'can' || opens === 'reading') && (
          <button type="button" onClick={onExplore} aria-busy={opens === 'reading'} className="inline-flex min-h-[36px] items-center text-[#C8963C] hover:underline aria-busy:opacity-60" data-testid="map-explore">{MAP_RUNS_ON}</button>
        )}
        {(opens === 'not-public' || opens === 'passed' || (opens === 'nothing' && /^(?:npmjs\.com|pypi\.org)\//.test(tool.address))) && (
          <span className="inline-flex min-h-[36px] items-center text-[#7A838D] [overflow-wrap:anywhere]" data-testid="map-explore-not">{opens === 'not-public' ? MAP_OPEN.notPublic : opens === 'passed' ? mapOpenPassed(name) : mapOpenNothing(name)}</span>
        )}
      </p>

      {/* Etap 17, run B: what its registry says, above the people. A pasted address that was not looked up is asked nothing. */}
      {tool.name === null && tool.asked !== false && (tool.via?.length
        // Named by a package that belongs to this tool: its registry is asked about the package, and the block says which.
        ? tool.via.map((page) => <RegistrySays key={page} address={page} about={page} folded className="mt-3" />)
        : <RegistrySays key={tool.address} address={tool.address} folded className="mt-3" />)}

      <PeopleBlock framed={false} className="mt-2" sides={tool.people === null ? null : tool.sides ?? NOBODY} count={tool.people} />

      {/* On a phone the question is asked once, under the picture: here only the side chosen there, and a way to change it. */}
      <div className={`mt-4 border-t border-white/[0.08] pt-4 ${mark.side ? '' : 'hidden lg:block'}`} data-testid="map-used-it">
        <p className="mb-2 hidden text-sm font-medium text-white lg:block">{MAP_USED_IT}</p>
        <div className="grid grid-cols-2 gap-2">
          {(['trust', 'against'] as const).map((side) => (
            <button
              key={side} type="button" aria-pressed={mark.side === side} data-testid={`map-say-${side}`} data-side-word
              onClick={() => onMark({ ...mark, side: mark.side === side ? null : side })}
              className={`min-h-[44px] rounded-sm border border-white/20 px-2 text-sm font-semibold text-white ${mark.side === side ? '' : 'hidden lg:block'}`}
              style={mark.side === side ? { borderColor: SIDE_COLOR[side], color: SIDE_COLOR[side], background: `${SIDE_COLOR[side]}1c` } : undefined}
            >
              {MAP_SAY[side]}
            </button>
          ))}
          {mark.side && (
            <button
              type="button" onClick={() => onMark({ ...mark, side: mark.side === 'trust' ? 'against' : 'trust' })} data-testid="map-say-change"
              className="min-h-[44px] px-2 text-sm font-medium text-[#C8963C] hover:underline lg:hidden"
            >
              {MAP_SAY_CHANGE[mark.side]}
            </button>
          )}
        </div>
        {mark.side && (
          <label ref={say} tabIndex={-1} className="mt-3 block scroll-mt-24 focus:outline-none text-sm font-medium text-white">
            {MAP_FOR_WHAT}
            <select
              value={mark.context} onChange={(e) => onMark({ ...mark, context: e.target.value })} data-testid="map-context"
              className="mt-1.5 block h-11 w-full rounded-sm border border-white/15 bg-[#0D0F13] px-3 text-base text-white focus:border-accent/70 focus:outline-none"
            >
              <option value="">{MAP_CHOOSE_CONTEXT}</option>
              {CONTEXTS.map((c) => <option key={c.termId} value={c.label}>{c.label}</option>)}
            </select>
            {context && <span className="mt-1.5 block text-xs font-normal text-[#7A838D]">{contextWhen(context.label)}</span>}
          </label>
        )}
        {mark.side && context && (
          <div ref={statement} className="mt-3 rounded-xl border border-white/10 p-3" data-testid="map-statement" data-side={mark.side}>
            <p className="text-sm text-[#B5BDC6]">{MAP_STATEMENT}</p>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-white">
              <span className="rounded-full border border-[#C8963C] px-3 py-1 break-all">{name}</span>
              <span className="text-[#FFD27A]">{MAP_STATEMENT_WORD}</span>
              <span className="rounded-full border border-[#C8963C] px-3 py-1">{context.label}</span>
            </p>
            <p className="mt-2 text-sm" style={{ color: SIDE_COLOR[mark.side] }} data-side-word>{MAP_STATEMENT_SIDE[mark.side]}</p>
            <SayIt key={tool.id} tool={tool} name={name} side={mark.side} context={context} onDone={onDone} onSaid={onSaid} after={after} pasted={pasted} />
          </div>
        )}
      </div>
      {next && (
        <button type="button" onClick={onNext} className="mt-3 inline-flex min-h-[44px] items-center text-left text-sm font-medium text-[#C8963C] hover:underline break-all" data-testid="map-next">
          {mapNext(nameOf(next))}
        </button>
      )}
    </section>
  )
}

/** The button to the dialog, once the address is looked up. An agent of the registry has its atom already. */
function SayIt({ tool, name, side, context, onDone, onSaid, after, pasted }: { onSaid?: () => void; after: ReactNode; tool: MapTool; name: string; side: Side; context: (typeof CONTEXTS)[number]; onDone: () => void; pasted: boolean }) {
  const [found, setFound] = useState<ToolLookup | null>(null)
  const [again, setAgain] = useState(0)
  // A pasted address that is not on our list: nothing is asked of anyone until the person presses "Look it up".
  const [allowed, setAllowed] = useState(false)
  const registered = tool.name !== null
  const askFirst = pasted && !tool.listed && !registered && !allowed
  useEffect(() => {
    if (registered || askFirst) return
    let cancelled = false
    setFound(null)
    fetchTool(tool.address, { pasted, allowed }).then((r) => { if (!cancelled) setFound(r) })
    return () => { cancelled = true }
  }, [tool.address, registered, askFirst, pasted, allowed, again])

  if (askFirst || found?.status === 'ask-first') {
    return (
      <div className="mt-3" data-testid="map-ask-first">
        <p className="text-sm text-[#B5BDC6]">{MAP_ASK_FIRST.line}</p>
        <button type="button" onClick={() => { setFound(null); setAllowed(true) }} className="btn-secondary mt-2 h-11 px-4" data-testid="map-ask-first-look">{MAP_ASK_FIRST.button}</button>
      </div>
    )
  }
  if (registered || found?.status === 'ready') {
    const item = found?.status === 'ready' ? itemOfAddress(found.address) : null
    return (
      <AttestButton
        className="mt-3" variant="hero" label={MAP_SAY_IT} startSide={side} preselect={context} onDone={onDone} onSaid={onSaid} after={after}
        agentId={found?.status === 'ready' ? found.id : tool.id} agentName={name}
        item={item ? { address: item.address, atomUri: item.atomUri } : null}
      />
    )
  }
  if (!found) return <p className="mt-3 text-sm text-[#7A838D]" aria-live="polite">{MAP_LOOKING_UP}</p>
  return (
    <div className="mt-3" data-testid="map-tool-refused" data-state={found.status}>
      <p className="text-sm text-[#B5BDC6]">{found.status === 'missing' ? MAP_TOOL_MISSING : MAP_TOOL_UNREAD}</p>
      {found.status === 'unread' && <button type="button" onClick={() => setAgain((n) => n + 1)} className="btn-secondary mt-2 h-11 px-4">{MAP_RETRY}</button>}
    </div>
  )
}
