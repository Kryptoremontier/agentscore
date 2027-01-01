'use client'

/**
 * The config check (Etap 17, run B): the main door on /check and on the home page.
 * "Check your agent's config before you turn it on."
 *
 * The box is run A's (components/map/MapPaste.tsx): the text is read in this browser, the addresses
 * found are listed with a tick each, and nothing is sent before the second button; an unticked
 * address is in no request. What comes back is one list, worst first (lib/config-check.ts): for each
 * server what its registry warns about (amber, never a side's colour), then who has spoken about it,
 * then "Nobody has said anything about this yet." A registry that did not answer is said, never
 * drawn as "no warning", and no line here vouches for anything.
 */

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { MapPaste, type PasteLook } from '@/components/map/MapPaste'
import { notReadName } from '@/components/map/NotRead'
import { AMBER } from '@/components/trust/RegistrySays'
import { CONFIG_CHECK, CONFIG_CHECK_MAX, countsOf, isUnread, notReadAt, worstFirst, type ConfigRow } from '@/lib/config-check'
import { markConfigChecked } from '@/lib/config-said'
import { fetchConfigRows } from '@/lib/config-check-client'
import { checkHref, MAP_HREF } from '@/lib/map-links'
import { nameOf, shortName } from '@/lib/map-tools'
import { partLine } from '@/lib/registry-facts'
import { ITEM_NOBODY, ITEMS_NOT_AFFILIATED, MAP_PASTE, SHOWN_KIND_LABEL, searchPeopleLine } from '@/lib/people-copy'

const WORDS = { heading: CONFIG_CHECK.heading, what: CONFIG_CHECK.what, look: CONFIG_CHECK.look, unread: CONFIG_CHECK.unread }

export function ConfigCheck({ id = 'config', className = '', level = 'h2' }: { id?: string; className?: string; level?: 'h2' | 'h3' }) {
  const [answer, setAnswer] = useState<{ rows: ConfigRow[]; left: number; web: number; /** Names and counts out of the person's own text: drawn here, never sent. */ unread: string[]; own: number; beside: number } | null>(null)

  const list = useRef<HTMLElement>(null)
  // The answer is under the box: bring its first line up once it is drawn.
  useEffect(() => { if (answer) list.current?.scrollIntoView({ block: 'start' }) }, [answer])

  const onLook = async (look: PasteLook) => {
    // The ticked addresses, and only those (lib/config-check-client.ts): this file sends nothing itself.
    const rows = await fetchConfigRows(look.tools)
    if (!rows) return false
    setAnswer({ rows: worstFirst(rows), left: look.left, web: look.read.web ?? 0, unread: look.read.unread ?? [], own: look.read.own, beside: look.read.beside ?? 0 })
    markConfigChecked()
    return true
  }

  const { checked, warned, notChecked } = answer ? countsOf(answer.rows, answer) : { checked: 0, warned: 0, notChecked: 0 }
  const at = answer ? notReadAt(answer.rows) : 0
  const unread = answer ? answer.rows.filter((r) => isUnread(r.facts.status)).length : 0
  return (
    <div id={id} className={`scroll-mt-24 ${className}`} data-testid="config-check" data-state={answer ? 'answer' : 'door'}>
      <MapPaste onLook={onLook} words={WORDS} id={`${id}-paste`} className="max-w-2xl" level={level} max={CONFIG_CHECK_MAX} />
      {answer && (
        <section ref={list} className="mt-6 max-w-2xl scroll-mt-24 rounded-2xl border border-white/10 bg-[#111318]/90 p-4" aria-labelledby={`${id}-list-heading`} data-testid="config-list" data-count={answer.rows.length} data-warned={warned}>
          <h3 id={`${id}-list-heading`} className="text-lg font-semibold text-white">{CONFIG_CHECK.listHeading}</h3>
          <p className="mt-1 text-sm text-[#D7DBE0]" data-testid="config-summary">{CONFIG_CHECK.summary(checked, warned, notChecked)}</p>
          {unread > 0 && <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="config-unread">{CONFIG_CHECK.unreadSome(unread)}</p>}
          {answer.left > 0 && <p className="mt-1 text-xs text-[#7A838D]" data-testid="config-left">{CONFIG_CHECK.left(answer.left)}</p>}
          {answer.web > 0 && <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="config-web">{CONFIG_CHECK.web(answer.web)}</p>}
          {answer.own > 0 && <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="config-own">{MAP_PASTE.ownServers(answer.own)}</p>}
          {answer.beside > 0 && <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="config-beside">{MAP_PASTE.beside(answer.beside)}</p>}
          <ol className="mt-3">
            {answer.rows.slice(0, at).map((row) => <Row key={row.asked} row={row} />)}
            {answer.unread.map((name, i) => <NotReadRow key={`${i} ${name}`} name={name} />)}
            {answer.rows.slice(at).map((row) => <Row key={row.asked} row={row} />)}
          </ol>
          <p className="mt-3 text-sm text-[#B5BDC6]" data-testid="config-no-warning-means">{CONFIG_CHECK.noWarning}</p>
          <p className="mt-2 text-xs text-[#7A838D]">{ITEMS_NOT_AFFILIATED}</p>
          <p className="mt-3 flex flex-wrap gap-x-5 text-sm">
            <button type="button" onClick={() => setAnswer(null)} className="inline-flex min-h-[44px] items-center text-[#C8963C] hover:underline" data-testid="config-again">{CONFIG_CHECK.again}</button>
            <Link href={MAP_HREF} className="inline-flex min-h-[44px] items-center text-[#C8963C] hover:underline">{CONFIG_CHECK.map}</Link>
          </p>
        </section>
      )}
    </div>
  )
}

/** An entry that could not be read in full (Etap 20 A2): its name in the config, and that nothing of it was checked. */
function NotReadRow({ name }: { name: string }) {
  return (
    <li className="border-t border-white/[0.08] py-3" data-testid="config-row-not-read">
      <p className="text-sm font-semibold text-white [overflow-wrap:anywhere]">{notReadName(name)}</p>
      <p className="mt-1 text-sm text-[#D7DBE0]">{MAP_PASTE.notRead}</p>
    </li>
  )
}

function Row({ row }: { row: ConfigRow }) {
  const { tool, facts, warnings, asked } = row
  const part = asked !== tool.address
  const people = tool.people
  const version = facts.status === 'none' ? null : CONFIG_CHECK.rowVersion(facts)
  const nobody = people !== null && people.for + people.against === 0 && (tool.sides?.bothSides.length ?? 0) === 0
  const state = warnings.length > 0 ? 'warnings' : isUnread(facts.status) ? 'unread' : facts.status === 'none' ? 'none' : 'no-warnings'
  return (
    <li className="border-t border-white/[0.08] py-3" data-testid="config-row" data-address={asked} data-tool={tool.address} data-state={state}>
      <p className="text-sm font-semibold text-white break-words">{part ? shortName(asked) : nameOf(tool)}</p>
      <p className="text-sm text-[#7A838D] break-all">{asked} · {SHOWN_KIND_LABEL[tool.kind]}</p>
      {warnings.length > 0 && (
        <ul className="mt-1.5 space-y-1.5" data-testid="config-row-warnings">
          {warnings.map((w) => (
            <li key={w.text} className="flex items-start gap-2 text-sm" style={{ color: AMBER }} data-testid="config-row-warning" data-kind={w.kind}>
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{w.text}</span>
            </li>
          ))}
        </ul>
      )}
      {isUnread(facts.status) && <p className="mt-1.5 text-sm text-[#B5BDC6]" data-testid="config-row-unread">{facts.status === 'partial' ? partLine(facts) ?? CONFIG_CHECK.rowUnread : CONFIG_CHECK.rowUnread}</p>}
      {warnings.length === 0 && !isUnread(facts.status) && <p className="mt-1.5 text-sm text-[#7A838D]" data-testid="config-row-quiet">{facts.status === 'none' ? CONFIG_CHECK.rowNone : CONFIG_CHECK.rowNoWarning(facts)}</p>}
      {version && <p className="mt-1 text-sm text-[#B5BDC6]" data-testid="config-row-version">{version}</p>}
      {part && <p className="mt-1 text-xs text-[#7A838D] break-words" data-testid="config-row-part">{CONFIG_CHECK.partOf(tool.address)}</p>}
      <p className={`${part ? '' : 'mt-1 '}text-sm text-[#B5BDC6]`} data-testid="config-row-people" data-nobody={String(nobody)}>
        {people === null ? CONFIG_CHECK.peopleUnread : nobody ? ITEM_NOBODY : searchPeopleLine(people.for, people.against, tool.sides?.bothSides.length)}
      </p>
      <Link href={checkHref(tool)} target="_blank" rel="noopener" className="inline-flex min-h-[44px] items-center text-sm text-[#C8963C] hover:underline" data-testid="config-row-card">{CONFIG_CHECK.card}</Link>
    </li>
  )
}
