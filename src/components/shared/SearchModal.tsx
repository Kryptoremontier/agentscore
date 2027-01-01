'use client'

/**
 * The search (⌘K). Etap 12h: it lists what the /agents list lists, from the list's own answer
 * (`fetchAgentsPage` → `agentsPageView` → lib/search-list.ts), so the list's hidden rule holds here too:
 * no test fixture, no folded duplicate. An empty query is "People have spoken" (somebody counted or
 * pending, in the people order), then "Tools people use" when that is short. A typed query matches a
 * name or an address; skills and claims read in the browser pass the same junk filter and fold.
 * Every row: the people line (Etap 12g) and "by" the registrant, never the FeeProxy; nothing known → no "by".
 * Rows wrap: no "…" at 390 px. No backing anywhere.
 */

import { useState, useEffect, useRef, useMemo } from 'react'
import { useDialogFocus } from '@/hooks/use-dialog-focus'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, ArrowRight, Shield, Zap, MessageSquare, Package } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/cn'

import { APP_CONFIG } from '@/lib/app-config'
import { TRIPLE_SUBJECT_OR_STR, TRIPLE_OBJECT_OR_STR } from '@/lib/gql-filters'
import { formatPredicateLabel } from '@/lib/predicate-display'
import { fetchSearchPeople, searchPeopleText, type SearchPeople } from '@/lib/search-people'
import { searchEntriesOf, searchSections, visibleClaims, visibleSkills, type SearchEntry, type SearchRegistrant } from '@/lib/search-list'
import { fetchAgentsPage } from '@/lib/agents-page-client'
import { agentsPageView } from '@/lib/agents-page-types'
import {
  SEARCH_BY, SEARCH_CLAIMS, SEARCH_NOBODY_YET, SEARCH_PLACEHOLDER, SEARCH_SKILLS, SEARCH_SPOKEN, SEARCH_TOOLS, SEARCH_UNREAD, searchNoResults, SEARCH_CHECK_LINK,
} from '@/lib/people-copy'
import { PersonName } from '@/components/shared/PersonName'

const GRAPHQL_URL = APP_CONFIG.GRAPHQL_URL

interface SkillResult {
  term_id: string
  label: string
  /** Who has spoken, by the People block's reader; null = the read failed (no line). */
  people?: SearchPeople | null
}

interface ClaimResult {
  term_id: string
  subject: { term_id: string; label: string }
  predicate: { term_id: string; label: string }
  object: { term_id: string; label: string }
}

async function fetchSkillsFromIntuition(search: string): Promise<SkillResult[]> {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query SearchSkills($q: String!) {
          atoms(
            where: { _and: [{ label: { _ilike: "Skill:%" } }, { label: { _ilike: $q } }] }
            order_by: { created_at: desc }
            limit: 12
          ) { term_id label }
        }
      `,
      variables: { q: `%${search.trim()}%` },
    }),
  })
  const data = await res.json()
  if (data.errors) return []
  const skills = visibleSkills<SkillResult>(data.data?.atoms ?? []).slice(0, 6)
  const people = await fetchSearchPeople(skills.map(s => s.term_id))
  return skills.map(s => ({ ...s, people: people?.get(s.term_id) ?? null }))
}

async function fetchClaimsFromIntuition(search: string): Promise<ClaimResult[]> {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `
        query SearchClaims($q: String!) {
          triples(
            where: { _and: [{ ${TRIPLE_SUBJECT_OR_STR} }, { ${TRIPLE_OBJECT_OR_STR} }], subject: { label: { _ilike: $q } } }
            order_by: { block_number: desc }
            limit: 12
          ) {
            term_id
            subject { term_id label }
            predicate { term_id label }
            object { term_id label }
          }
        }
      `,
      variables: { q: `%${search.trim()}%` },
    }),
  })
  const data = await res.json()
  if (data.errors) return []
  return visibleClaims<ClaimResult>(data.data?.triples ?? []).slice(0, 5)
}

function skillName(label: string | null | undefined) {
  if (!label || typeof label !== 'string') return 'Unnamed'
  return label.replace(/^Skill:(?:\w+:)?\s*/i, '').split(' - ')[0].trim()
}

/** The row's lines under the name: who has spoken (nothing when unread), then who registered it (nothing when unknown). Both wrap. */
function RowLines({ people, registrant }: { people: SearchPeople | null | undefined; registrant: SearchRegistrant | null }) {
  const line = searchPeopleText(people)
  if (!line && !registrant) return null
  return (
    <div className="text-sm text-slate-400 break-words" data-testid="search-row-lines">
      {line && <div className="text-[#B5BDC6]" data-testid="search-people">{line}</div>}
      {registrant && (
        <div data-testid="search-by">
          {SEARCH_BY} <PersonName wallet={registrant.wallet} label={registrant.label} />
        </div>
      )}
    </div>
  )
}

interface SearchModalProps {
  open: boolean
  onClose: () => void
}

type Hit =
  | { type: 'entry'; item: SearchEntry }
  | { type: 'skill'; item: SkillResult }
  | { type: 'claim'; item: ClaimResult }

export function SearchModal({ open, onClose }: SearchModalProps) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useDialogFocus(box, onClose, open)

  const [query, setQuery] = useState('')
  /** The list's rows; undefined = reading, null = the read failed. */
  const [entries, setEntries] = useState<SearchEntry[] | null | undefined>(undefined)
  const [skillResults, setSkillResults] = useState<SkillResult[]>([])
  const [claimResults, setClaimResults] = useState<ClaimResult[]>([])
  const [loading, setLoading] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  // Reset + focus on open; read the list's answer (the same request the list makes, shared and cached).
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setQuery('')
    setSkillResults([])
    setClaimResults([])
    setActiveIndex(0)
    setTimeout(() => inputRef.current?.focus(), 50)
    fetchAgentsPage().then((payload) => {
      if (cancelled) return
      const view = agentsPageView(payload)
      setEntries(view.unreachable && !view.items ? null : searchEntriesOf(view))
    }).catch(() => { if (!cancelled) setEntries(null) })
    return () => { cancelled = true }
  }, [open])

  // Lock body scroll
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  // A typed query: the skills and claims are read in the browser (debounced); agents and tools come from the list.
  useEffect(() => {
    if (!open) return
    if (!query.trim()) {
      setSkillResults([])
      setClaimResults([])
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const t = setTimeout(async () => {
      try {
        const [skills, claims] = await Promise.all([fetchSkillsFromIntuition(query), fetchClaimsFromIntuition(query)])
        if (cancelled) return
        setSkillResults(skills)
        setClaimResults(claims)
        setActiveIndex(0)
      } catch {
        if (cancelled) return
        setSkillResults([])
        setClaimResults([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 250)
    return () => { cancelled = true; clearTimeout(t) }
  }, [query, open])

  const typed = query.trim()
  const sections = useMemo(() => (entries ? searchSections(entries, typed) : null), [entries, typed])

  const groups: Array<{ key: string; heading: string; icon: typeof Shield; hits: Hit[] }> = []
  if (sections) {
    if (sections.spoken.length) groups.push({ key: 'spoken', heading: SEARCH_SPOKEN, icon: Shield, hits: sections.spoken.map(item => ({ type: 'entry', item })) })
    if (sections.tools.length) groups.push({ key: 'tools', heading: SEARCH_TOOLS, icon: Package, hits: sections.tools.map(item => ({ type: 'entry', item })) })
    if (sections.others.length) groups.push({ key: 'others', heading: SEARCH_NOBODY_YET, icon: Shield, hits: sections.others.map(item => ({ type: 'entry', item })) })
  }
  if (typed && !loading) {
    if (skillResults.length) groups.push({ key: 'skills', heading: SEARCH_SKILLS, icon: Zap, hits: skillResults.map(item => ({ type: 'skill', item })) })
    if (claimResults.length) groups.push({ key: 'claims', heading: SEARCH_CLAIMS, icon: MessageSquare, hits: claimResults.map(item => ({ type: 'claim', item })) })
  }
  const combinedList = groups.flatMap(g => g.hits)

  function go(hit: Hit) {
    onClose()
    if (hit.type === 'entry') router.push(hit.item.href)
    else if (hit.type === 'claim') router.push(`/claims?open=${hit.item.term_id}`)
    else router.push(`/skills?open=${hit.item.term_id}`)
  }

  // Keyboard: arrows + enter (Escape, Tab and where the focus goes back to: useDialogFocus)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (combinedList.length === 0) return
      if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex(i => Math.min(i + 1, combinedList.length - 1)) }
      if (e.key === 'ArrowUp')   { e.preventDefault(); setActiveIndex(i => Math.max(i - 1, 0)) }
      if (e.key === 'Enter') {
        e.preventDefault()
        const hit = combinedList[activeIndex]
        if (hit) go(hit)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, combinedList, activeIndex])

  const noResults = !!typed && !loading && entries !== undefined && combinedList.length === 0

  let globalIndex = 0
  const rowClass = (idx: number) => cn(
    'w-full flex items-start gap-3 sm:gap-4 px-3 py-3 rounded-xl transition-colors text-left group',
    idx === activeIndex ? 'bg-white/10' : 'hover:bg-white/5',
  )
  const iconBox = 'w-10 h-10 rounded-full bg-[#171A1D] border border-[#C8963C]/25 flex items-center justify-center shrink-0'

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -20 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-3 sm:inset-x-4 top-[10%] md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-full md:max-w-2xl z-50 focus:outline-none"
            ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={SEARCH_PLACEHOLDER}
          >
            <div className="glass-card overflow-hidden" data-testid="search-modal" data-state={entries === undefined ? 'loading' : entries === null ? 'unread' : 'ok'}>

              {/* Search input row */}
              <div className="flex items-center gap-2 sm:gap-3 p-3 sm:p-4 border-b border-white/10">
                <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 shrink-0" />
                {/* Typed text stays 16 px on a phone (no zoom on focus); the placeholder is 15 px there so it fits whole at 390 px. */}
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={e => { setQuery(e.target.value); setActiveIndex(0) }}
                  placeholder={SEARCH_PLACEHOLDER}
                  aria-label={SEARCH_PLACEHOLDER}
                  data-testid="search-input"
                  className="flex-1 min-w-0 bg-transparent text-base sm:text-lg outline-none placeholder:text-slate-500 placeholder:text-[15px] sm:placeholder:text-lg"
                />
                <button
                  onClick={query ? () => { setQuery(''); inputRef.current?.focus() } : onClose}
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0"
                  aria-label={query ? 'Clear' : 'Close'}
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>

              {/* Results area */}
              <div className="max-h-[60vh] overflow-y-auto p-2">

                {(entries === undefined || loading) && (
                  <div className="px-3 py-2 text-xs text-slate-500">Searching...</div>
                )}

                {entries === null && (
                  <div className="px-3 py-4 text-sm text-[#B5BDC6]" data-testid="search-unread">{SEARCH_UNREAD}</div>
                )}

                {noResults && (
                  <div className="px-3 py-6 text-center text-sm break-words text-[#B5BDC6]" data-testid="search-none" data-empty-next>
                    {searchNoResults(typed)}{' '}
                    <button
                      type="button"
                      onClick={() => { onClose(); router.push(`/check?q=${encodeURIComponent(typed)}`) }}
                      className="font-semibold text-accent hover:text-[#ffc35a] whitespace-nowrap"
                      data-testid="search-check-link"
                    >
                      {SEARCH_CHECK_LINK} →
                    </button>
                  </div>
                )}

                {groups.map((g) => (
                  <div className="p-2" key={g.key} data-testid={`search-section-${g.key}`}>
                    <div className="flex items-center gap-2 px-2 py-1.5 text-xs font-medium text-slate-500 uppercase tracking-wider">
                      <g.icon className="w-3 h-3" />
                      <span data-testid="search-section-heading">{g.heading}</span>
                    </div>
                    {g.hits.map((hit) => {
                      const idx = globalIndex++
                      if (hit.type === 'entry') {
                        const e = hit.item
                        const Icon = e.kind === 'tool' ? Package : Shield
                        return (
                          <button key={e.id} onClick={() => go(hit)} onMouseEnter={() => setActiveIndex(idx)} className={rowClass(idx)} data-testid="search-row" data-kind={e.kind}>
                            <div className={iconBox}><Icon className="w-5 h-5 text-[#C8963C]" /></div>
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-white break-words" data-testid="search-row-name">{e.name}</div>
                              <RowLines people={e.people} registrant={e.registrant} />
                            </div>
                            <ArrowRight className="w-4 h-4 mt-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </button>
                        )
                      }
                      if (hit.type === 'skill') {
                        const s = hit.item
                        return (
                          <button key={s.term_id} onClick={() => go(hit)} onMouseEnter={() => setActiveIndex(idx)} className={rowClass(idx)} data-testid="search-row" data-kind="skill">
                            <div className={iconBox}><Zap className="w-5 h-5 text-[#C8963C]" /></div>
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-white break-words" data-testid="search-row-name">{skillName(s.label)}</div>
                              <RowLines people={s.people} registrant={null} />
                            </div>
                            <ArrowRight className="w-4 h-4 mt-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </button>
                        )
                      }
                      const c = hit.item
                      const subjName = (c.subject?.label || '').replace(/^(Agent|Skill):\s*/i, '').split(' - ')[0].trim() || 'Unnamed'
                      const objName  = (c.object?.label || '').replace(/^(Agent|Skill):\s*/i, '').split(' - ')[0].trim() || 'Unnamed'
                      return (
                        <button key={c.term_id} onClick={() => go(hit)} onMouseEnter={() => setActiveIndex(idx)} className={rowClass(idx)} data-testid="search-row" data-kind="claim">
                          <div className={iconBox}><MessageSquare className="w-5 h-5 text-[#C8963C]" /></div>
                          <div className="flex-1 min-w-0 font-medium text-sm break-words" data-testid="search-row-name">
                            <span className="text-white">{subjName}</span>
                            <span className="text-slate-500 mx-1">{formatPredicateLabel(c.predicate?.label)}</span>
                            <span className="text-white">{objName}</span>
                          </div>
                          <ArrowRight className="w-4 h-4 mt-3 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-4 py-3 border-t border-white/10 text-xs text-slate-500">
                <div className="flex items-center gap-4">
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 bg-white/10 rounded">↑↓</kbd>
                    Navigate
                  </span>
                  <span className="flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 bg-white/10 rounded">↵</kbd>
                    Open
                  </span>
                </div>
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 bg-white/10 rounded">esc</kbd>
                  Close
                </span>
              </div>

            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
