'use client'

/**
 * /admin/predicates — the predicate workshop (Etap 14k). What is listed, and what a read says about
 * it, is lib/predicate-workshop.ts; the read of the two chains is GET /api/admin/predicates. A
 * status here is the contract's answer for the entry's exact id on the tab's network, with the
 * block and the time it was read. Nothing kept in this browser decides one.
 */

import { useCallback, useEffect, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import {
  FORMAT_PROBES, FORMAT_WORDS, NETWORK_FACTS, WORKSHOP_COPY as COPY, WORKSHOP_NETWORKS, WORKSHOP_SECTIONS,
  formatOfData, heldOn, imageInDocument, onBoth, otherAtoms, savedBefore, workshopEntry,
  type NetworkRead, type SavedBefore, type WorkshopEntry, type WorkshopNetwork, type WorkshopRead,
} from '@/lib/predicate-workshop'
import { PredicateCreate } from './PredicateCreate'

type View = { status: 'reading' } | { status: 'unread' } | { status: 'read'; read: WorkshopRead }

const at = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : null)
const otherOf = (n: WorkshopNetwork): WorkshopNetwork => (n === 'testnet' ? 'mainnet' : 'testnet')
const TAB_WORD: Record<WorkshopNetwork, string> = { testnet: 'Testnet', mainnet: 'Mainnet' }

const CHIP = 'text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded border border-white/15 text-[#B5BDC6]'
const CHIP_AMBER = 'text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded border border-[#C8963C]/40 text-[#C8963C]'

function EntryRow({ entry, network, read, onCreated }: { entry: WorkshopEntry; network: WorkshopNetwork; read: WorkshopRead; onCreated: () => void }) {
  const [creating, setCreating] = useState(false)
  const here = read[network]
  const facts = NETWORK_FACTS[network]
  const other = NETWORK_FACTS[otherOf(network)]
  const held = heldOn(entry, here)
  const both = onBoth(entry, read)
  const others = otherAtoms(entry, here, both)
  const sameLabel = others.filter((a) => a.sameLabel)
  const heldOnOther = heldOn(entry, read[otherOf(network)]) === true
  const state = held === null ? 'unread' : held ? 'held' : 'missing'
  const image = imageInDocument(entry)

  return (
    <li className="px-4 sm:px-5 py-4 border-t border-white/[0.06] first:border-t-0" data-testid="workshop-entry" data-entry={entry.key} data-state={state} data-both={both}>
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-sm font-mono font-semibold text-white [overflow-wrap:anywhere]">{entry.label}</code>
        {entry.shownAs && <span className="text-xs text-[#B5BDC6]">shown as {entry.shownAs}</span>}
        <span className={CHIP}>{entry.role}</span>
        <span className={CHIP}>{FORMAT_WORDS[formatOfData(entry.payload.data)]}</span>
        {entry.inGlossary && <span className={CHIP}>{COPY.inGlossary}</span>}
        {entry.fromAgentScore && <span className={CHIP_AMBER} data-testid="workshop-from-agentscore">{COPY.fromAgentScore}</span>}
      </div>
      <p className="mt-1 text-xs text-[#7A838D] break-words">{entry.about}</p>
      {entry.replaces && <p className="mt-1 text-xs text-[#B5BDC6] break-words" data-testid="workshop-replaces">{COPY.replaces(entry.replaces)}</p>}
      {image && (
        <div className="mt-3 flex flex-wrap items-start gap-3" data-testid="workshop-image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt={COPY.imageAlt(entry.label)} width={96} height={96} className="h-24 w-24 rounded-xl border border-white/10" />
          <p className="flex-1 min-w-[12rem] text-xs text-[#B5BDC6] break-words">{COPY.imagePartOfId}</p>
        </div>
      )}
      <p className="mt-2 text-[11px] text-[#B5BDC6] [overflow-wrap:anywhere]">
        <span className="text-[#7A838D]">{COPY.expected}: </span>
        <code className="font-mono" data-testid="workshop-expected-id">{entry.expectedId}</code>
      </p>
      <p className="mt-1 text-[11px] text-[#7A838D] [overflow-wrap:anywhere]">
        <span>Data: </span><code className="font-mono text-[#B5BDC6]">{entry.payload.data}</code>
      </p>

      <p className={`mt-2 text-sm break-words ${state === 'held' ? 'text-white' : 'text-[#F59E0B]'}`} data-testid="workshop-status">
        {state === 'unread' ? COPY.statusUnread : state === 'held' ? COPY.held(facts.name) : COPY.missing(facts.name)}
      </p>
      <p className="mt-0.5 text-xs text-[#B5BDC6]" data-testid="workshop-both">{COPY.both[both]}</p>

      {others.map((a) => (
        <p key={a.termId} className="mt-1 text-xs text-[#F59E0B] [overflow-wrap:anywhere]" data-testid="workshop-different" data-id={a.termId}>
          {a.sameLabel ? COPY.different(a.termId) : COPY.differentOlder(a.label, a.termId)}
          <span className="text-[#7A838D]">{a.format ? ` (${FORMAT_WORDS[a.format]}${day(a.createdAt) ? `, created ${day(a.createdAt)}` : ''})` : ''}</span>
        </p>
      ))}

      {state === 'missing' && entry.readOnly && <p className="mt-2 text-xs text-[#7A838D]" data-testid="workshop-read-only">{COPY.readOnly}</p>}
      {state === 'missing' && !entry.readOnly && (
        <div className="mt-3 rounded-xl border border-white/[0.08] p-3" data-testid="workshop-reuse">
          <p className="eyebrow text-[#7A838D]">{COPY.reuseTitle}</p>
          {heldOnOther && <p className="mt-2 text-xs text-white break-words" data-testid="workshop-same-data">{COPY.reuseSameData(other.name)}</p>}
          {here.status === 'read' && here.labels === null ? (
            <p className="mt-2 text-xs text-[#F59E0B]">{COPY.labelsUnread}</p>
          ) : sameLabel.length === 0 ? (
            <p className="mt-2 text-xs text-[#B5BDC6]">{COPY.reuseNone(facts.name)}</p>
          ) : (
            <>
              <p className="mt-2 text-xs text-[#B5BDC6]">{COPY.reuseSome(facts.name)}</p>
              <ul className="mt-1 space-y-1">
                {sameLabel.map((a) => (
                  <li key={a.termId} className="text-[11px] [overflow-wrap:anywhere]" data-testid="workshop-reuse-atom" data-use={a.useThis ? 'yes' : 'no'}>
                    <code className="font-mono text-white/90">{a.termId}</code>
                    <span className="text-[#7A838D]">{a.format ? ` · ${FORMAT_WORDS[a.format]}` : ''}{day(a.createdAt) ? ` · created ${day(a.createdAt)}` : ''}</span>
                    {a.useThis && <span className={`ml-2 ${CHIP_AMBER}`} data-testid="workshop-use-this">{COPY.useThis}</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className="btn-secondary mt-3 h-9 px-3 text-xs" onClick={() => setCreating((v) => !v)} data-testid="workshop-create-open">
            {creating ? COPY.createClose : COPY.create}
          </button>
          {creating && <PredicateCreate entry={entry} network={network} onCreated={onCreated} />}
        </div>
      )}
    </li>
  )
}

function FormatFound({ network, read }: { network: WorkshopNetwork; read: WorkshopRead }) {
  const here = read[network]
  const there = read[otherOf(network)]
  if (here.status !== 'read') return null
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#111318]/90 p-5 mb-6" data-testid="workshop-format">
      <p className="eyebrow text-[#7A838D]">{COPY.formatTitle}</p>
      <p className="mt-2 text-xs text-[#B5BDC6] break-words">{COPY.formatAbout}</p>
      <ul className="mt-3 space-y-1.5">
        {FORMAT_PROBES.map((key) => {
          const e = workshopEntry(key)!
          const id = e.expectedId.toLowerCase()
          const data = here.atoms[id]?.data ?? null
          const elsewhere = there.status === 'read' ? there.atoms[id]?.data ?? null : null
          const shown = data ?? elsewhere
          return (
            <li key={key} className="text-xs [overflow-wrap:anywhere]" data-testid="workshop-format-probe" data-entry={key} data-format={shown === null ? 'none' : formatOfData(shown)}>
              <code className="font-mono font-semibold text-white">{e.label}</code>
              <span className="text-[#7A838D]"> · </span>
              {shown === null ? <span className="text-[#F59E0B]">{COPY.statusUnread}</span> : (
                <>
                  <span className="text-[#B5BDC6]">{FORMAT_WORDS[formatOfData(shown)]}: </span>
                  <code className="font-mono text-[#B5BDC6]">{shown}</code>
                  {data === null && <span className="text-[#F59E0B]"> · {COPY.formatMissing(NETWORK_FACTS[otherOf(network)].name)}</span>}
                </>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function ReadLine({ read, busy, onAgain }: { read: NetworkRead; busy: boolean; onAgain: () => void }) {
  const facts = NETWORK_FACTS[read.network]
  return (
    <div className="flex flex-wrap items-center gap-3 mb-6" data-testid="workshop-read" data-status={read.status}>
      <p className={`text-xs break-words flex-1 min-w-[14rem] ${read.status === 'read' ? 'text-[#B5BDC6]' : 'text-[#F59E0B]'}`} data-testid="workshop-read-line">
        {read.status === 'read' ? COPY.readLine(facts.name, read.multiVault, read.block, at(read.readAt)) : COPY.unread(facts.name)}
      </p>
      <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={onAgain} disabled={busy} data-testid="workshop-read-again">
        <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> {COPY.again}
      </button>
    </div>
  )
}

export function PredicateWorkshop() {
  const [network, setNetwork] = useState<WorkshopNetwork>('testnet')
  const [view, setView] = useState<View>({ status: 'reading' })
  const [busy, setBusy] = useState(false)
  const [nonce, setNonce] = useState<{ n: number; fresh: boolean }>({ n: 0, fresh: false })
  const [saved, setSaved] = useState<SavedBefore[]>([])

  useEffect(() => {
    let cancelled = false
    setBusy(true)
    fetch(`/api/admin/predicates${nonce.fresh ? '?fresh=1' : ''}`, { cache: 'no-store' })
      .then(async (res) => {
        const body = await res.json().catch(() => null) as { success?: boolean; data?: WorkshopRead } | null
        if (cancelled) return
        setView(res.ok && body?.success && body.data ? { status: 'read', read: body.data } : { status: 'unread' })
      })
      .catch(() => { if (!cancelled) setView({ status: 'unread' }) })
      .finally(() => { if (!cancelled) setBusy(false) })
    return () => { cancelled = true }
  }, [nonce])

  // Read once: what an older version of this page kept in this browser. Shown, never used.
  useEffect(() => {
    try { setSaved(savedBefore((key) => window.localStorage.getItem(key))) } catch { /* no storage: nothing to show */ }
  }, [])

  const again = useCallback(() => setNonce((v) => ({ n: v.n + 1, fresh: true })), [])

  return (
    <div data-testid="workshop" data-network={network} data-status={view.status}>
      <div className="flex gap-1 mb-6 p-1 rounded-xl w-fit border border-white/[0.08] bg-[#0f1113]" role="tablist">
        {WORKSHOP_NETWORKS.map((tab) => (
          <button
            key={tab} type="button" role="tab" aria-selected={network === tab} onClick={() => setNetwork(tab)} data-testid={`workshop-tab-${tab}`}
            className={`px-5 py-2 rounded-lg text-sm font-medium border ${network === tab ? 'bg-[#C8963C]/15 text-[#C8963C] border-[#C8963C]/30' : 'text-[#7A838D] border-transparent'}`}
          >
            {TAB_WORD[tab]}
          </button>
        ))}
      </div>

      {view.status === 'reading' ? (
        <p className="text-sm text-[#7A838D] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {COPY.reading}</p>
      ) : view.status === 'unread' ? (
        <div className="flex flex-wrap items-center gap-3" data-testid="workshop-unread">
          <p className="text-sm text-[#F59E0B]">{COPY.unread('the chains')}</p>
          <button type="button" className="btn-secondary h-9 px-3 text-xs" onClick={again} disabled={busy}>{COPY.again}</button>
        </div>
      ) : (
        <>
          <ReadLine read={view.read[network]} busy={busy} onAgain={again} />
          {view.read[network].status === 'read' && (view.read[network] as Extract<NetworkRead, { status: 'read' }>).labels === null && (
            <p className="text-xs text-[#F59E0B] mb-6" data-testid="workshop-labels-unread">{COPY.labelsUnread}</p>
          )}
          <FormatFound network={network} read={view.read} />

          <div className="space-y-8">
            {WORKSHOP_SECTIONS.map((section) => {
              const entries = section.keys.map((k) => workshopEntry(k)!)
              const heldCount = entries.filter((e) => heldOn(e, view.read[network]) === true).length
              return (
                <section key={section.id} data-testid="workshop-section" data-section={section.id}>
                  <h2 className="text-lg font-semibold text-white">{section.title}</h2>
                  <p className="mt-1 text-xs text-[#B5BDC6] break-words">{section.about}</p>
                  {view.read[network].status === 'read' && (
                    <p className="mt-1 text-xs text-[#7A838D]" data-testid="workshop-section-count" data-held={heldCount} data-all={entries.length}>
                      {heldCount} of {entries.length} on {NETWORK_FACTS[network].name}
                    </p>
                  )}
                  <ul className="mt-3 rounded-2xl border border-white/[0.08] bg-[#111318]/90">
                    {entries.map((e) => <EntryRow key={`${network}:${e.key}`} entry={e} network={network} read={view.read} onCreated={again} />)}
                  </ul>
                </section>
              )
            })}
          </div>
        </>
      )}

      {saved.length > 0 && (
        <section className="mt-8 rounded-2xl border border-white/[0.08] bg-[#111318]/90 p-5" data-testid="workshop-saved">
          <p className="eyebrow text-[#7A838D]">{COPY.savedTitle}</p>
          <p className="mt-2 text-xs text-[#B5BDC6] break-words">{COPY.savedAbout}</p>
          <ul className="mt-3 space-y-1.5">
            {saved.map((s, i) => (
              <li key={i} className="text-xs [overflow-wrap:anywhere]" data-testid="workshop-saved-row">
                <span className="text-[#7A838D]">{TAB_WORD[s.network]} · </span>
                <code className="font-mono font-semibold text-white">{s.name}</code>
                <span className="text-[#7A838D]"> · </span>
                <code className="font-mono text-[#B5BDC6]">{s.termId || COPY.savedNoId}</code>
                {s.note && <span className="text-[#7A838D]"> · {s.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
