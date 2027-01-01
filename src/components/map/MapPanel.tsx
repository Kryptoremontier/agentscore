'use client'

/**
 * The panel beside the map's picture (Etap 16): one tool, who said what about it, and the way to say it
 * yourself. The person chooses the side and the trust context here (nothing is chosen for them) and
 * reads the statement as it will stand on Intuition; the button then opens the Trust / Against dialog
 * every other page uses, on that side and context. Before it opens, the address is looked up as /check
 * looks it up: an atom that exists is used as it is, and nothing is ever said about a typo.
 */

import { useEffect, useState, type ReactNode, type Ref } from 'react'
import { useAccount } from 'wagmi'
import { ChevronRight } from 'lucide-react'
import { AttestButton, type Side } from '@/components/attest/AttestButton'
import { PeopleBlock, PeopleRecord } from '@/components/trust/PeopleBlock'
import { RegistrySays, RegistryWarns, hasWarnings, useRegistries, withVersionNamed } from '@/components/trust/RegistrySays'
import { CARD_ROW_CLASS, CardRow, CardRowLink, CardRows } from '@/components/trust/CardRow'
import { SAY_BUTTON } from '@/components/trust/say-button'
import { Breakable, nameSize } from '@/components/shared/Breakable'
import { MapIcon } from '@/components/map/MapIcon'
import { fetchTool } from '@/lib/map-client'
import type { ToolLookup } from '@/lib/map-data'
import { groupOf, nameOf, type MapTool } from '@/lib/map-tools'
import { decodeCategory } from '@/lib/item-category'
import { itemOfAddress } from '@/lib/item-address'
import { checkHref, isOtherCodeHost } from '@/lib/map-links'
import { pickerOrder } from '@/lib/trust-contexts'
import { SIDE_COLOR } from '@/lib/people-block'
import { registryAnswer } from '@/lib/registry-facts'
import {
  CARD_ROW, runsOnRow, CATEGORY_NAMES, CATEGORY_NONE, CATEGORY_UNREAD, SHOWN_KIND_LABEL, contextWhen,
  MAP_USED_IT, MAP_SAY, MAP_SAY_CHANGE, MAP_FOR_WHAT, MAP_CHOOSE_CONTEXT, MAP_STATEMENT, MAP_STATEMENT_WORD, MAP_STATEMENT_SIDE, MAP_SAY_IT,
  MAP_GITHUB_ONLY, MAP_LOOKING_UP, MAP_NOT_ASKED, MAP_ASK_FIRST, MAP_TOOL_MISSING, MAP_TOOL_UNREAD, MAP_RETRY, MAP_OPEN_CARD, MAP_OPEN, mapNext, mapOpenNothing, mapOpenPassed,
} from '@/lib/people-copy'

const NOBODY = { trust: [], against: [], bothSides: [] }
const CONTEXTS = pickerOrder(null)

/** What "What it runs on" does for this tool: opens it, is reading it, or why it cannot. null = it is the open one. */
export type Opens = 'can' | 'reading' | 'nothing' | 'not-public' | 'passed' | null

export interface MapMark { side: Side; context: string }

export function MapPanel({ tool, mark, onMark, onDone, next, onNext, opens, onExplore, runsOn = null, pasted = false, versions, who, note = null, say, statement, onSaid, after = null }: {
  /** A statement went through and its dialog is still open. `after`: the page's line in that dialog's last step. */
  onSaid?: () => void
  after?: ReactNode
  /** "For what?": the two buttons under the picture bring it into sight. */
  say?: Ref<HTMLLabelElement>
  /** The whole statement with its button: choosing a context brings it into sight. */
  statement?: Ref<HTMLDivElement>
  /** The versions named for it, by package page, and who names them (Etap 20 A): what was checked is the latest. */
  versions?: Record<string, string>
  who?: string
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
  /** How many tools its map has, when that map was opened in this visit; null = it was not. */
  runsOn?: number | null
  /** The map was made from a pasted text: an address that is not on our list is looked up only when the person asks (Etap 17). */
  pasted?: boolean
}) {
  const name = nameOf(tool)
  const view = decodeCategory(tool.category)
  const category = tool.asked === false ? MAP_NOT_ASKED : view.status === 'declared' ? CATEGORY_NAMES[view.category] : view.status === 'none' ? CATEGORY_NONE : CATEGORY_UNREAD
  const context = CONTEXTS.find((c) => c.label === mark.context) ?? null
  const { address: wallet } = useAccount()
  // Named by a package that belongs to a listed tool: its registry is asked about the package, and the words say which.
  // A pasted address that was not looked up is asked nothing.
  const pages = tool.name !== null || tool.asked === false ? [] : tool.via?.length ? tool.via : [tool.address]
  const reads = withVersionNamed(useRegistries(pages), pages, versions)
  const about = (i: number) => (tool.via?.length ? pages[i] : undefined)
  const warned = reads.some(hasWarnings)
  // On how many tools it runs, when that is known: from its map if it was opened, else from the read of its own registry page.
  const own = reads[pages.indexOf(tool.address)]
  const known = runsOn ?? (own?.status === 'read' ? own.block.runsOn ?? null : null)
  const sides = tool.sides ?? NOBODY
  const spoken = tool.people !== null && sides.trust.length + sides.against.length + sides.bothSides.length > 0
  const cannotOpen = opens === 'not-public' ? (isOtherCodeHost(tool.address) ? MAP_GITHUB_ONLY : MAP_OPEN.notPublic) : opens === 'passed' ? mapOpenPassed(name) : opens === 'nothing' && /^(?:npmjs\.com|pypi\.org)\//.test(tool.address) ? mapOpenNothing(name) : null
  return (
    <section
      className="rounded-2xl border border-[#C8963C]/20 bg-[#111318]/95 p-4 sm:p-5 scroll-mt-20" data-testid="map-panel" data-address={tool.address} data-id={tool.id}
      aria-label={name}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-white/20 text-white"><MapIcon id={tool.kind === 'agent' ? 'agent' : groupOf(view)} /></span>
        <div className="min-w-0">
          <h2 className={`${nameSize(name)} font-bold leading-tight text-white [overflow-wrap:anywhere]`} data-testid="map-panel-name"><Breakable text={name} /></h2>
          <p className="mt-0.5 text-sm text-[#B5BDC6]">{SHOWN_KIND_LABEL[tool.kind]} · {category}</p>
          {note && <p className="mt-0.5 text-sm text-[#D8C79A] [overflow-wrap:anywhere]" data-testid="map-panel-note">{note}</p>}
        </div>
      </div>

      {/* The card's order (Etap 18): a warning, then the people, then rows. */}
      {reads.map((read, i) => <RegistryWarns key={pages[i]} read={read} about={about(i)} className="mt-4" />)}
      <PeopleBlock framed={false} more={false} second={warned} className="mt-4" you={wallet ?? null} sides={tool.people === null ? null : sides} count={tool.people} />

      {/* On a phone the question is asked once, under the picture: here only the side chosen there, and a way to change it. */}
      <div className={`mt-4 border-t border-white/[0.08] pt-4 ${mark.side ? '' : 'hidden lg:block'}`} data-testid="map-used-it">
        <p className="mb-2 hidden text-sm font-medium text-white lg:block">{MAP_USED_IT}</p>
        <div className="grid grid-cols-2 gap-2">
          {(['trust', 'against'] as const).map((side) => (
            <button
              key={side} type="button" aria-pressed={mark.side === side} data-testid={`map-say-${side}`} data-side-word
              onClick={() => onMark({ ...mark, side: mark.side === side ? null : side })}
              className={`${SAY_BUTTON} ${mark.side === side ? '' : 'hidden lg:block'}`}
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
            {context && <span className="mt-1.5 block text-xs font-normal text-[#B5BDC6]">{contextWhen(context.label)}</span>}
          </label>
        )}
        {mark.side && context && (
          <div ref={statement} className="mt-4 border-t border-white/[0.08] pt-4" data-testid="map-statement" data-side={mark.side}>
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
      <CardRows className="mt-4">
        {pages.length > 0 && (
          <CardRow title={CARD_ROW.registry} answer={registryAnswer(reads, who)} testId="map-row-registry">
            <div className="space-y-4">{reads.map((read, i) => <RegistrySays key={pages[i]} read={read} about={about(i)} who={who} bare />)}</div>
          </CardRow>
        )}
        {(opens === 'can' || opens === 'reading') && (
          <button type="button" onClick={onExplore} aria-busy={opens === 'reading'} className={`${CARD_ROW_CLASS} aria-busy:opacity-60`} data-testid="map-explore">
            <span className="min-w-0">{runsOnRow(known)}</span>
            <ChevronRight aria-hidden className="h-5 w-5 flex-shrink-0 text-[#7A838D]" />
          </button>
        )}
        {cannotOpen && <p className="py-4 text-sm text-[#B5BDC6] [overflow-wrap:anywhere]" data-testid="map-explore-not">{cannotOpen}</p>}
        {spoken && <CardRow title={CARD_ROW.when} testId="map-row-when"><PeopleRecord sides={sides} /></CardRow>}
        <CardRowLink title={MAP_OPEN_CARD} href={checkHref(tool)} testId="map-open-card" />
        {next && (
          <button type="button" onClick={onNext} className={CARD_ROW_CLASS} data-testid="map-next">
            <span className="min-w-0 [overflow-wrap:anywhere]">{mapNext(nameOf(next))}</span>
            <ChevronRight aria-hidden className="h-5 w-5 flex-shrink-0 text-[#7A838D]" />
          </button>
        )}
      </CardRows>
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
