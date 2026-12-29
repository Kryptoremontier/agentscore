'use client'

/**
 * /gate — the decision, live (Etap 13, run B). What an agent hears when it asks about this address
 * under this policy: the large ALLOW / DENY / UNKNOWN, the gate's own reason, the people behind
 * it, how old the data is. The first answer comes with the page (read on the server); after that
 * the same endpoint an agent asks is read again every GATE_PAGE_POLL_SECONDS, through its cache.
 *
 * A read that fails shows UNKNOWN with the read's error. It never shows the answer from before:
 * a decision that could not be read is not a decision.
 *
 * The policy is on the page the whole time, in plain words, its age rule included. The page
 * decides nothing: the decision word, the reason and the summary are the gate's own.
 */

import { BuilderMark } from '@/components/people/BuilderMark'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { AttestButton } from '@/components/attest/AttestButton'
import { CANONICAL_DOMAINS_REGISTRY } from '@/lib/canonical-domains'
import { ASK_FIRST_HREF } from '@/lib/gate-docs'
import { INTERNAL_HEADER_NAME } from '@/lib/gate-internal'
import {
  GATE_PAGE_FETCH_TIMEOUT_MS, GATE_PAGE_POLL_SECONDS, gateApiPath, gateViewDecision, gateViewOf, gateViewOfError, type GateView,
} from '@/lib/gate-page'
import { ARP_URL } from '@/lib/arp-usage'
import type { GateFactsFields } from '@/lib/gate-facts'
import { RegistrySays } from '@/components/trust/RegistrySays'
import { itemOfAddress } from '@/lib/item-address'
import { personName } from '@/lib/person-names'
import type { GatePerson, StatedGatePolicy } from '@/lib/trust-gate'
import {
  ARP_REPORT_SOURCE, ARP_REPORT_NOTE, arpReportSentence,
  GATE_PAGE_ASKED_ABOUT, GATE_PAGE_COUNTS, GATE_PAGE_DECISION, GATE_PAGE_DOCS, GATE_PAGE_FAILED, GATE_PAGE_JSON, GATE_PAGE_NO_PEOPLE,
  GATE_PAGE_PAUSED, GATE_PAGE_PEOPLE, GATE_PAGE_POLICY, GATE_PAGE_POLICY_NOTE, GATE_PAGE_YOUR_PEOPLE,
  gatePageAge, gatePageCountsFrom, gatePageEvery, gatePageFailedAt, gatePageMore, gatePageSince, gatePolicyWords,
  SIDE_LABEL, DISPUTED_LABEL,
  ITEM_NOT_AFFILIATED, ITEM_TRUST_CTA, ITEM_USED_IT, PAGE_PURPOSE,
} from '@/lib/people-copy'
import { PagePurpose } from '@/components/shared/PagePurpose'

const TONE = {
  // DENY is plain, not red: most of the time it means "nobody has spoken yet", which is not a warning.
  allow: { text: '#2ECC71', border: 'rgba(46,204,113,0.45)', bg: 'rgba(46,204,113,0.06)' },
  deny: { text: '#E6EDF3', border: 'rgba(255,255,255,0.22)', bg: 'rgba(255,255,255,0.03)' },
  unknown: { text: '#F5A524', border: 'rgba(245,165,36,0.5)', bg: 'rgba(245,165,36,0.05)' },
} as const

function Person({ person }: { person: GatePerson }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2 border-t border-white/5 first:border-t-0" data-testid="gate-person" data-counts={String(person.counts)} data-side={person.side}>
      <span className="text-white font-medium" title={person.wallet}>{personName(person.wallet, person.name)}</span>
      {/* Etap 17: who is speaking. One person like any other; the label changes no count. */}
      <BuilderMark wallet={person.wallet} />
      {/* Etap 11: the side next to the name. Trust: it worked for them. Against: it didn't. */}
      <span className="text-xs font-medium" style={{ color: person.side === 'against' ? '#EF6B6B' : '#2ECC71' }} data-testid="gate-person-side">{SIDE_LABEL[person.side]}</span>
      <span className="text-sm text-[#B5BDC6]">{person.context}</span>
      <span className="text-xs text-[#7A838D]">
        {gatePageSince(person.since)}
        {' · '}
        {person.counts ? GATE_PAGE_COUNTS : gatePageCountsFrom(person.countsFrom)}
      </span>
    </li>
  )
}

export function GateLive({ q, policyQuery, policy, initial }: {
  q: string
  /** The policy parameters as the page's address carries them (lib/gate-page.ts). */
  policyQuery: string
  /** The policy as the gate states it: the age rule it applies, how many wallets the caller named. */
  policy: StatedGatePolicy
  /** The server's read of the gate for this page: an answer, or a failed read. */
  initial: GateView
}) {
  const [view, setView] = useState<GateView>(initial)
  const [now, setNow] = useState<number | null>(null)
  const [paused, setPaused] = useState(false)
  const apiPath = gateApiPath(q, policyQuery)
  const reading = useRef(false)
  const alive = useRef(true)

  // One read of the endpoint. Whatever it comes to replaces what is on the page: an answer, or the failure.
  const read = useCallback(async () => {
    if (reading.current) return
    reading.current = true
    let next: GateView
    try {
      const res = await fetch(apiPath, { headers: { [INTERNAL_HEADER_NAME]: '1' }, signal: AbortSignal.timeout(GATE_PAGE_FETCH_TIMEOUT_MS) })
      next = gateViewOf(res.status, await res.json().catch(() => null))
    } catch (err) {
      next = gateViewOfError(err)
    }
    reading.current = false
    if (alive.current) setView(next)
  }, [apiPath])

  useEffect(() => {
    alive.current = true
    let cancelled = false
    const tick = () => {
      if (cancelled) return
      // A tab nobody looks at asks nothing; it asks at once when it is looked at again.
      if (document.hidden) { setPaused(true); return }
      setPaused(false)
      void read()
    }
    const poll = setInterval(tick, GATE_PAGE_POLL_SECONDS * 1000)
    const onVisible = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { cancelled = true; alive.current = false; clearInterval(poll); document.removeEventListener('visibilitychange', onVisible) }
  }, [read])

  // The data's age, counted here from the read time the answer carries.
  useEffect(() => {
    let cancelled = false
    const tick = () => { if (!cancelled) setNow(Date.now()) }
    tick()
    const id = setInterval(tick, 1000)
    return () => { cancelled = true; clearInterval(id) }
  }, [])

  const decision = gateViewDecision(view)
  const tone = TONE[decision]
  const answer = view.status === 'answer' ? view.answer : null
  const subject = answer?.subject ?? null
  const area = 'area' in policy ? policy.area : undefined
  const preselect = useMemo(() => CANONICAL_DOMAINS_REGISTRY.find((d) => d.label === area) ?? null, [area])
  // An item is trusted by its address: the atom its address derives (it is created by the first statement).
  const item = useMemo(() => {
    if (subject?.kind !== 'item' || !subject.address) return null
    try { return itemOfAddress(subject.address) } catch { return null }
  }, [subject?.kind, subject?.address])
  // The registry's block is part of the gate's answer (lib/gate-facts.ts); an answer from before it has none.
  const registry = useMemo(() => {
    const a = answer as (typeof answer & Partial<GateFactsFields>) | null
    return a?.facts && a.warnings ? { facts: a.facts, warnings: a.warnings, related: a.related ?? null } : null
  }, [answer])
  // Before the first tick here (and with no script at all): the age the answer itself states.
  const ageSeconds = !answer ? null : now === null ? answer.meta.dataAgeSeconds : Math.max(0, Math.floor((now - Date.parse(answer.meta.dataReadAt)) / 1000))

  return (
    <section data-testid="gate-page" data-decision={decision} data-state={view.status} data-signal={answer?.signal ?? ''} data-disputed={answer ? String(answer.disputed === true) : ''}>
      <p className="text-xs uppercase tracking-wider text-[#7A838D]">{GATE_PAGE_ASKED_ABOUT}</p>
      <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-display leading-display text-white break-all" data-testid="gate-subject">
        {subject?.name ?? q}
      </h1>
      <PagePurpose className="mt-1 text-sm text-[#7A838D]">{PAGE_PURPOSE.gateLive}</PagePurpose>

      <div className="mt-5 rounded-2xl border border-white/10 bg-[#111318]/85 p-4" data-testid="gate-policy">
        <p className="text-xs uppercase tracking-wider text-[#7A838D]">{GATE_PAGE_POLICY}</p>
        <p className="mt-1 text-base sm:text-lg text-white" data-testid="gate-policy-words" data-min-age-days={policy.minAgeDays}>{gatePolicyWords(policy)}</p>
        <p className="mt-1 text-xs text-[#7A838D]">{GATE_PAGE_POLICY_NOTE}</p>
      </div>

      <div
        className="mt-4 rounded-2xl border-2 p-5 sm:p-7"
        style={{ borderColor: tone.border, background: tone.bg, borderStyle: decision === 'unknown' ? 'dashed' : 'solid' }}
        aria-live="polite"
      >
        <p className="text-5xl sm:text-7xl font-extrabold tracking-display leading-none" style={{ color: tone.text }} data-testid="gate-decision">
          {GATE_PAGE_DECISION[decision]}
        </p>
        {answer ? (
          <>
            <p className="mt-4 text-base sm:text-lg text-white" data-testid="gate-reason">{answer.reason}</p>
            {answer.summary !== answer.reason && <p className="mt-2 text-sm text-[#B5BDC6]" data-testid="gate-summary">{answer.summary}</p>}
          </>
        ) : view.status === 'failed' ? (
          <div data-testid="gate-error">
            <p className="mt-4 text-base sm:text-lg text-white">{GATE_PAGE_FAILED}</p>
            <p className="mt-2 text-sm text-[#B5BDC6] font-mono break-words" data-testid="gate-error-detail">{gatePageFailedAt(view.at.slice(11, 19) + ' UTC', view.error)}</p>
          </div>
        ) : null}
        <p className="mt-4 text-xs text-[#7A838D]" data-testid="gate-age" title={answer?.meta.dataReadAt} suppressHydrationWarning>
          {answer && ageSeconds !== null ? `${gatePageAge(ageSeconds)}. ` : ''}
          {paused ? GATE_PAGE_PAUSED : gatePageEvery(GATE_PAGE_POLL_SECONDS)}
        </p>
      </div>

      {/* Etap 17, run B: what its registry says, from the answer itself, above the people. Facts of a registry, never people. */}
      {registry && registry.facts.status !== 'none' && <RegistrySays block={registry} className="mt-4" />}

      {answer && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-[#111318]/85 p-4" data-testid="gate-people" data-count={answer.people.length} data-against={answer.peopleAgainst ?? ''}>
          <p className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-[#7A838D]">
            {GATE_PAGE_PEOPLE}
            {/* Etap 11: Disputed is the tier rule's word, shown beside the people whatever the policy decided. */}
            {answer.disputed === true && (
              <span className="rounded-full border border-[#f97316]/50 px-2 py-px text-[11px] font-semibold normal-case tracking-normal text-[#f97316]" data-testid="gate-disputed">{DISPUTED_LABEL}</span>
            )}
          </p>
          {answer.people.length === 0 ? (
            <p className="mt-2 text-sm text-[#B5BDC6]">{GATE_PAGE_NO_PEOPLE}</p>
          ) : (
            <ul className="mt-1">
              {answer.people.map((p) => <Person key={`${p.side}-${p.wallet}-${p.context}`} person={p} />)}
            </ul>
          )}
          {answer.peopleMore > 0 && <p className="mt-1 text-xs text-[#7A838D]" data-testid="gate-people-more">{gatePageMore(answer.peopleMore)}</p>}
          {answer.peopleYouTrust && (
            <div className="mt-3 pt-3 border-t border-white/10" data-testid="gate-your-people" data-count={answer.peopleYouTrust.count} data-against={answer.peopleYouTrust.against}>
              <p className="text-xs uppercase tracking-wider text-[#7A838D]">{GATE_PAGE_YOUR_PEOPLE}</p>
              {answer.peopleYouTrust.people.length === 0 ? (
                <p className="mt-2 text-sm text-[#B5BDC6]">{GATE_PAGE_NO_PEOPLE}</p>
              ) : (
                <ul className="mt-1">
                  {answer.peopleYouTrust.people.map((p) => <Person key={`mine-${p.side}-${p.wallet}-${p.context}`} person={p} />)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* What agents report through ARP: its own line, a separate signal. It is no part of the decision above. */}
      {answer && subject && subject.atom && (
        <p className="mt-4 text-sm text-[#B5BDC6]" data-testid="gate-usage" data-state={answer.usage ? 'read' : 'unread'} title={ARP_REPORT_NOTE}>
          <span data-testid="gate-usage-line">{arpReportSentence(answer.usage)}</span>{' '}
          <a href={ARP_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white" data-testid="gate-usage-source">{ARP_REPORT_SOURCE}</a>
          <span className="block mt-0.5 text-xs text-[#7A838D]">{ARP_REPORT_NOTE}</span>
        </p>
      )}

      {answer && subject && (item || answer.agentId) && (
        <div className="mt-5" data-testid="gate-trust">
          {item ? (
            <>
              <p className="mb-2 text-sm font-medium text-white">{ITEM_USED_IT}</p>
              <AttestButton
                agentId={answer.agentId ?? item.atomId}
                agentName={subject.name}
                variant="hero"
                preselect={preselect}
                item={{ address: item.address, atomUri: item.atomUri }}
                label={ITEM_TRUST_CTA}
                both
                onDone={() => void read()}
              />
              <p className="mt-3 text-xs text-[#7A838D]" data-testid="not-affiliated">{ITEM_NOT_AFFILIATED}</p>
            </>
          ) : (
            <AttestButton agentId={answer.agentId!} agentName={subject.name} variant="hero" preselect={preselect} label={ITEM_TRUST_CTA} both onDone={() => void read()} />
          )}
        </div>
      )}

      <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <a href={apiPath} className="text-[#C8963C] hover:underline" data-testid="gate-json">{GATE_PAGE_JSON}</a>
        <Link href={ASK_FIRST_HREF} className="text-[#C8963C] hover:underline">{GATE_PAGE_DOCS}</Link>
      </p>
    </section>
  )
}
