'use client'

/**
 * /agents/[id] — the route surface of the agent profile (the /agents modal
 * is the other; both mount the same ETAP 3 profile components).
 *
 * Three tiers, resolved with ONE indexer round-trip first (resolveProfileAtom):
 *   scored      atom is in the AgentScore corpus → scored API → full layout
 *   non-scored  atom exists on-chain (ERC-8004 cohort, an attested human
 *               like Luda, …) → honest minimal profile, no fabricated score
 *   not found   atom does not exist
 * The scored API is only called when the pre-check says it will 200 — the
 * 404-then-fallback console noise from 2c is gone (Task 4).
 *
 * Etap 19 A: page.tsx sends the name and the people in the first HTML (`first`, the card /check reads); it is what
 * stands here until this component's own reads are done.
 */

import { Breakable, nameSize } from '@/components/shared/Breakable'
import { PagePurpose } from '@/components/shared/PagePurpose'
import { AGENT_ON_CHAIN_ONLY, CARD_ROW, LINK_COPY, ORIGIN_LABEL, ROW_UNREAD, agentKindLine, checkReadReport } from '@/lib/people-copy'
import { useMemo, useState, useEffect, useRef, type ReactNode } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowLeft, Share, Flag } from 'lucide-react'
import { PageBackground } from '@/components/shared/PageBackground'
import { AgentAbout } from '@/components/agents/AgentAbout'
import { CardRow, CardRowLink, CardRowReport, CardRows } from '@/components/trust/CardRow'
import { noteSaid, saidLately } from '@/lib/said-here'
import { BackThisAgentSection } from '@/components/profile/BackThisAgentSection'
import { ProfileStatRow } from '@/components/profile/ProfileStatRow'
import { AgentTrustOverTime } from '@/components/trust/AgentTrustOverTime'
import { AgentDetails } from '@/components/profile/AgentDetails'
import { ScoreParts, type ScorePartsView } from '@/components/profile/ScoreParts'
import { BackingScore } from '@/components/agents/BackingScore'
import { NO_STAKE_TOOLTIP } from '@/lib/score-basis'
import { ERC8004_ABOUT, NOT_SCORED_TIP, SEE_BACKING, SEE_BACKING_NOTE } from '@/lib/people-copy'
import { fetchAgentModalData } from '@/lib/agents-page-client'
import { MODAL_HEADER_PARTS, type AgentModalPayload } from '@/lib/agents-page-types'
import { AttestStickyBar } from '@/components/attest/AttestStickyBar'
import { PeopleBlock } from '@/components/trust/PeopleBlock'
import type { CheckCard } from '@/lib/check-agent'
import { decodeFromCache } from '@/lib/json-codec'
import { AgentPeople, AgentPeopleRecord } from '@/components/profile/AgentPeople'
import { YourTrust } from '@/components/trust/YourTrust'
import { DeclaredTopics } from '@/components/profile/DeclaredTopics'
import { ReportsSection } from '@/components/profile/ReportsSection'
import { BackersList } from '@/components/profile/BackersList'
import { Button } from '@/components/ui/button'
import { PageHeaderSkeleton, LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { apiToAgent } from '@/lib/profile-agent'
import {
  resolveProfileAtom,
  fetchAgentProfileVector,
  fetchAgentBackers,
  summarizeAttesters,
  summarizeAgainst,
  statRowView,
  backersFromPositions,
  agentTierOf,
  type AgentProfileVector,
  type Backer,
  type ProfileAtom,
} from '@/lib/agent-profile'
import type { CohortAgent } from '@/lib/cohort-reader'
import { lookupFromStatus } from '@/lib/agent-lookup'
import { CouldNotRead } from '@/components/shared/CouldNotRead'
import type { Agent } from '@/types/agent'
import type { AgentDetailApiItem } from '@/lib/api-data'

const EMPTY_VECTOR: AgentProfileVector = { attested: [], reports: [] }

/** What the page says before its own reads are done: the name and who has spoken, from the server's card. No button yet. */
function FirstCard({ encoded }: { encoded: unknown }) {
  const card = useMemo(() => decodeFromCache<CheckCard>(encoded), [encoded])
  const read = card.attesters !== null && card.against !== null
  return (
    <PageBackground image="hero" opacity={0.35} className="!min-h-0">
      <main className="four-sizes mx-auto max-w-2xl px-4 pb-6 pt-20 sm:px-6 lg:pt-24">
        <div className="flex min-h-[44px] items-center text-sm">
          <Link href="/agents" className="inline-flex min-h-[44px] items-center text-[#B5BDC6] hover:text-white"><ArrowLeft aria-hidden className="mr-2 h-4 w-4" />Back to what people trust</Link>
        </div>
        <article className="mt-2 rounded-2xl border border-[#C8963C]/25 bg-[#111318]/90 p-4 sm:p-6" data-testid="agent-first-card">
          <h1 className={`${nameSize(card.name)} font-extrabold tracking-display leading-tight text-white [overflow-wrap:anywhere]`}><Breakable text={card.name} /></h1>
          <p className="mt-1 text-sm text-[#B5BDC6]" data-page-purpose>{card.origin === 'item' ? AGENT_ON_CHAIN_ONLY : agentKindLine(ORIGIN_LABEL[card.origin])}</p>
          <PeopleBlock
            framed={false} more={false} you={null} sides={card.sides}
            count={read ? { for: card.attesters!.length, against: card.against!.length } : null}
            tier={card.tier}
            className="mt-4"
          />
          <div className="mt-6"><LoadingSkeleton variant="rectangular" height={200} /></div>
        </article>
      </main>
    </PageBackground>
  )
}

export default function AgentDetail({ first = null }: {
  /** The server's card for this agent (lib/check-data.ts), encoded; null = not read in time, or not in the list. */
  first?: unknown
}) {
  const params = useParams()
  const agentId = params['id'] as string
  const [loading, setLoading] = useState(true)
  const [agent, setAgent] = useState<Agent | null>(null)
  // Etap 14 Run B: the free-text topics of its older skill triples, shown as declared topics under Details.
  const [legacySkillNames, setLegacySkillNames] = useState<string[]>([])
  const [minimalAtom, setMinimalAtom] = useState<ProfileAtom | null>(null)
  const [cohortMatch, setCohortMatch] = useState<CohortAgent | null>(null)
  // The ERC-8004 identity read failed: unknown — never shown as "not a cohort agent".
  const [cohortFailed, setCohortFailed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Etap 9d: the read failed or timed out (never "not found"), and when it was attempted. retry → read again.
  const [readFailedAt, setReadFailedAt] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  // ETAP 3 canonical profile vector — shared by every tier.
  const [vector, setVector] = useState<AgentProfileVector>(EMPTY_VECTOR)
  const [backers, setBackers] = useState<Backer[] | null>([])
  const [profileLoading, setProfileLoading] = useState(true)
  // The modal's own answer for this agent (vault positions, signals, reports — cached, our API):
  // the header's stat row reads exactly what the /agents modal reads (Etap 5a). null = not answered
  // yet, or unreachable / not a listed agent — its parts then render "—".
  const [modalData, setModalData] = useState<Partial<AgentModalPayload> | null>(null)
  useEffect(() => {
    let cancelled = false
    setModalData(null)
    // The header's parts only: they never wait on the modal's slow ones (skill triples).
    fetchAgentModalData(agentId, MODAL_HEADER_PARTS).then((d) => { if (!cancelled) setModalData(d) })
    return () => { cancelled = true }
  }, [agentId])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setProfileLoading(true)
      setError(null)
      setReadFailedAt(null)
      setAgent(null)
      setMinimalAtom(null)
      setCohortMatch(null)
      setCohortFailed(false)
      setVector(EMPTY_VECTOR)
      setBackers([])

      // Profile vector + backers are needed by every tier — start immediately.
      const vectorPromise = fetchAgentProfileVector(agentId)
      const backersPromise = fetchAgentBackers(agentId)

      try {
        const resolved = await resolveProfileAtom(agentId)
        if (cancelled) return
        if (resolved.status === 'failed') throw new ReadFailed()
        const { inScope, atom } = resolved

        if (inScope) {
          const response = await fetch(`/api/v1/agents/${agentId}`).catch(() => null)
          if (!response) throw new ReadFailed()
          // 404: the read succeeded and there is no such agent. Any other failure (503 read_failed, a
          // timeout) is our read failing, never "not found".
          if (!response.ok) throw lookupFromStatus(response.status) === 'not-found' ? new Error('Agent not found') : new ReadFailed()
          const data = await response.json()
          if (cancelled) return
          if (!(data.success && data.data)) throw new Error('Invalid response format')
          const api = data.data as AgentDetailApiItem
          setAgent(apiToAgent(api))
          setLegacySkillNames((api.skillBreakdown ?? []).map((k) => k.skillName))
        } else if (atom) {
          setMinimalAtom(atom)
          // ONE agent's ERC-8004 identity + declarations (lib/cohort-reader.ts fetchCohortAgent) —
          // not the whole cohort (~15 requests) to find one row. The same lookup REST/MCP use.
          const { fetchCohortAgent } = await import('@/lib/cohort-reader')
          try {
            const match = await fetchCohortAgent(agentId)
            if (cancelled) return
            setCohortMatch(match)
          } catch {
            if (cancelled) return
            setCohortFailed(true)
          }
        } else {
          throw new Error('Agent not found')
        }
      } catch (err) {
        if (cancelled) return
        console.error('Error fetching agent:', err)
        if (err instanceof ReadFailed) setReadFailedAt(new Date().toISOString())
        else setError(err instanceof Error ? err.message : 'Failed to load agent')
      } finally {
        if (!cancelled) setLoading(false)
      }

      const [v, b] = await Promise.all([vectorPromise, backersPromise])
      if (cancelled) return
      setVector(v)
      setBackers(b)
      setProfileLoading(false)
      setAgent(prev => prev ? { ...prev, attestationCount: v.attested?.length ?? null, reportCount: v.reports?.length ?? null } : prev)
    }

    load()
    return () => { cancelled = true }
  }, [agentId, retry])

  // After this wallet takes its trust back (YourTrust), who trusts it is read again.
  const [vectorNonce, setVectorNonce] = useState(0)
  useEffect(() => {
    if (vectorNonce === 0) return
    let cancelled = false
    fetchAgentProfileVector(agentId).then((v) => { if (!cancelled) setVector(v) })
    return () => { cancelled = true }
  }, [vectorNonce, agentId])
  const onTrustChanged = () => setVectorNonce((n) => n + 1)

  if (loading && first) return <FirstCard encoded={first} />
  if (loading) {
    return (
      <PageBackground image="hero" opacity={0.35}>
        <div className="pt-24 pb-16">
          <div className="container">
            <PageHeaderSkeleton />
            <div className="space-y-6 mt-8">
              <LoadingSkeleton variant="rectangular" height={200} />
              <LoadingSkeleton variant="rectangular" height={300} />
              <LoadingSkeleton variant="rectangular" height={400} />
            </div>
          </div>
        </div>
      </PageBackground>
    )
  }

  // null = the attestation read failed: the Attesters list says so instead of "no one".
  const attesters = vector.attested ? summarizeAttesters(vector.attested) : null
  // Etap 11: the people against, from the same read.
  const againstCount = vector.attested ? summarizeAgainst(vector.attested).length : null
  // The header's stat row — the modal's derivation (lib/agent-profile.ts statRowView) over the same
  // parts: the agent's attestations, and the modal answer's reports, vault positions and signals.
  const vault = modalData?.vault?.status === 'ok' ? modalData.vault.value : null
  const statRow = statRowView({
    attested: profileLoading ? null : vector.attested,
    reportCount: modalData?.reports?.status === 'ok' ? modalData.reports.value.length : null,
    backers: vault ? backersFromPositions(vault.positions, agentId, vault.trustTriple?.counterTermId ?? null) : null,
    signals: modalData?.signals?.status === 'ok' ? modalData.signals.value.totalCount : null,
  })
  // The agent tier — attestations only (thesis §6). null while loading or if the read failed.
  const agentTier = vector.attested ? agentTierOf(vector.attested) : null

  // ── Non-scored tier: cohort agent, attested human, any real atom outside the scored corpus ──
  if (!agent && minimalAtom) {
    const name = minimalAtom.label
    return (
      <AgentCard
        agentId={agentId}
        name={name}
        kind={cohortMatch ? agentKindLine(ORIGIN_LABEL.erc8004) : AGENT_ON_CHAIN_ONLY}
        entries={vector.attested}
        loading={profileLoading}
        onChanged={onTrustChanged}
        about={(
          <>
            <p className="text-sm text-[#B5BDC6]">
              {cohortMatch
                ? ERC8004_ABOUT
                : cohortFailed
                  ? 'Not in the scored AgentScore corpus. Couldn’t read its ERC-8004 identity right now — this is not a “no”.'
                  : 'Not in the scored AgentScore corpus — shown because it has on-chain claims. No score is computed for it.'}
            </p>
            <div className="mt-4"><ProfileStatRow view={statRow} /></div>
          </>
        )}
        events={<AgentTrustOverTime agentId={agentId} agentName={name} people={attesters?.length ?? null} against={againstCount} tier={agentTier} compact bare />}
        reports={vector.reports}
        /* A cohort agent has an atom vault the /agents modal can back (it lists the cohort). */
        backing={<>{cohortMatch && <BackWithTTrust agentId={agentId} />}<BackersList backers={backers} loading={profileLoading} className="mt-6" /></>}
        details={(
          <AgentDetails bare termId={agentId} caipIdentity={cohortMatch?.caipIdentity} backing={<BackingScore variant="line" value={null} tip={NOT_SCORED_TIP} />}>
            <DeclaredTopics categories={cohortFailed ? null : cohortMatch?.declaredDomains} />
          </AgentDetails>
        )}
      />
    )
  }

  // Couldn't read (Etap 9d): our read failed — said as such, with when and a way to try again.
  if (readFailedAt) {
    return (
      <PageBackground image="hero" opacity={0.35}>
        <div className="pt-24 pb-16">
          <div className="container max-w-md">
            <CouldNotRead attemptedAt={readFailedAt} onRetry={() => setRetry((n) => n + 1)} />
            <Link href="/agents" className="mt-4 inline-flex items-center text-sm text-text-secondary hover:text-text-primary">
              <ArrowLeft className="w-4 h-4 mr-2" /> Back to what people trust
            </Link>
          </div>
        </div>
      </PageBackground>
    )
  }

  if (error || !agent) {
    return (
      <PageBackground image="hero" opacity={0.35}>
        <div className="pt-24 pb-16">
          <div className="container">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass rounded-xl p-8 text-center max-w-md mx-auto"
            >
              <div className="mb-4">
                <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                  <Flag className="w-8 h-8 text-red-500" />
                </div>
                <h2 className="text-2xl mb-2 font-extrabold tracking-display leading-display">Agent Not Found</h2>
                <p className="text-text-muted mb-6">
                  {error || 'The agent you are looking for could not be found. It may not exist yet or the data is still being indexed.'}
                </p>
              </div>
              <div className="flex gap-3 justify-center">
                <Button asChild variant="outline">
                  <Link href="/agents">
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Back to what people trust
                  </Link>
                </Button>
                <Button onClick={() => window.location.reload()}>
                  Try Again
                </Button>
              </div>
            </motion.div>
          </div>
        </div>
      </PageBackground>
    )
  }

  // ── Scored tier ──
  // The one backing score (Etap 5b): the card's and the modal's number — the envelope's trustScore
  // (support vs oppose on the atom vault) — only when it is a measurement (scoreBasis 'measured').
  const backingScore = agent.scoreParts?.measured ? Math.round(agent.scoreParts.trustScore) : null
  return (
    <AgentCard
      agentId={agent.id}
      name={agent.name}
      kind={agentKindLine(ORIGIN_LABEL.agentscore)}
      entries={vector.attested}
      loading={profileLoading}
      onChanged={onTrustChanged}
      about={<><AgentAbout agent={agent} /><div className="mt-4"><ProfileStatRow view={statRow} /></div></>}
      events={<AgentTrustOverTime agentId={agent.id} agentName={agent.name} people={attesters?.length ?? null} against={againstCount} tier={agentTier} compact bare />}
      reports={vector.reports}
      backing={<><BackWithTTrust agentId={agent.id} /><BackersList backers={backers} loading={profileLoading} className="mt-6" /></>}
      details={(
        <AgentDetails bare termId={agent.id} backing={<BackingScore variant="line" value={backingScore} tip={NO_STAKE_TOOLTIP} />}>
          <ScoreParts view={scorePartsOf(agent)} />
          <DeclaredTopics categories={cohortMatch?.declaredDomains} skills={legacySkillNames} />
        </AgentDetails>
      )}
    />
  )
}

/**
 * The one card of an agent's page (Etap 18), in both tiers: its name, who has spoken, then rows. The same order
 * as /check and the /agents modal. The page's one Trust / Against pair is under the people on a desktop
 * (AgentPeople) and the bar at the bottom on a phone — never both in the DOM.
 */
function AgentCard({ agentId, name, kind, entries, loading, onChanged, about, events, reports, backing, details }: {
  agentId: string
  name: string
  kind: string
  entries: AgentProfileVector['attested']
  loading: boolean
  /** The wallet's own trust changed: who trusts it is read again. */
  onChanged: () => void
  about: ReactNode
  events: ReactNode
  reports: AgentProfileVector['reports']
  backing: ReactNode
  details: ReactNode
}) {
  // After the person's own statement it is read until their line is there (AgentPeople shows it and ends this).
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const onSaid = () => {
    noteSaid(agentId)
    const again = () => { if (alive.current && saidLately(agentId)) { onChanged(); setTimeout(again, 5_000) } }
    again()
  }
  return (
    <PageBackground image="hero" opacity={0.35} className="!min-h-0">
      <main className="four-sizes mx-auto max-w-2xl px-4 pb-6 pt-20 sm:px-6 lg:pt-24">
        <div className="flex min-h-[44px] items-center justify-between gap-4 text-sm">
          <Link href="/agents" className="inline-flex min-h-[44px] items-center text-[#B5BDC6] hover:text-white"><ArrowLeft aria-hidden className="mr-2 h-4 w-4" />Back to what people trust</Link>
          <button type="button" onClick={() => { navigator.clipboard.writeText(window.location.href) }} aria-label={LINK_COPY} className="flex h-11 w-11 items-center justify-center text-[#B5BDC6] hover:text-white"><Share aria-hidden className="h-5 w-5" /></button>
        </div>
        <article className="mt-2 rounded-2xl border border-[#C8963C]/25 bg-[#111318]/90 p-4 sm:p-6" data-testid="agent-card">
          <h1 className={`${nameSize(name)} font-extrabold tracking-display leading-tight text-white [overflow-wrap:anywhere]`}><Breakable text={name} /></h1>
          <PagePurpose className="mt-1 text-sm text-[#B5BDC6]">{kind}</PagePurpose>
          <AgentPeople entries={entries} loading={loading} agentId={agentId} agentName={name} onSaid={onSaid} className="mt-4" />
          <CardRows className="mt-6">
            <YourTrust agentId={agentId} onChanged={onChanged} />
            <CardRow title={CARD_ROW.about} testId="row-about">{about}</CardRow>
            <CardRow title={CARD_ROW.events} testId="row-events"><div className="space-y-6"><AgentPeopleRecord entries={entries} />{events}</div></CardRow>
            <CardRow title={CARD_ROW.problems} note={!loading && reports === null ? ROW_UNREAD : reports?.length ? String(reports.length) : null} testId="row-problems"><ReportsSection reports={reports} loading={loading} bare /></CardRow>
            <CardRow title={CARD_ROW.backing} testId="row-backing">{backing}</CardRow>
            <CardRow title={CARD_ROW.details} testId="row-details">{details}</CardRow>
            <CardRowLink title={CARD_ROW.builder} href={`/check/${agentId}#builder`} testId="row-builder" />
            <CardRowReport title={CARD_ROW.wrong} message={checkReadReport(name)} testId="row-wrong" />
          </CardRows>
        </article>
      </main>
      <AttestStickyBar agentId={agentId} agentName={name} onDone={onSaid} />
    </PageBackground>
  )
}

/**
 * The profile's backing (Etap 12): the modal's backing lines, one link away (`back=1` scrolls to
 * them). No Buy, no Sell: a wallet with a backing position finds its amount and Redeem backing there.
 */
function BackWithTTrust({ agentId }: { agentId: string }) {
  return (
    <BackThisAgentSection>
      <Link
        href={`/agents?open=${agentId}&back=1`}
        className="inline-flex items-center justify-center w-full sm:w-auto px-4 py-2 rounded-xl text-sm font-medium transition-colors bg-[#171A1D] border border-[#C8963C]/25 text-[#C8963C] hover:bg-[#C8963C]/10"
        data-testid="back-with-ttrust"
      >
        {SEE_BACKING}
      </Link>
      <p className="text-[#7A838D] text-[11px] mt-2">{SEE_BACKING_NOTE}</p>
    </BackThisAgentSection>
  )
}

/** The REST detail's envelope as the Details' rows — "—" throughout unless it is a measurement. */
function scorePartsOf(agent: Agent): ScorePartsView {
  const p = agent.scoreParts
  const m = p?.measured === true
  const total = agent.positiveStake + agent.negativeStake
  return {
    trustScore: m ? p!.trustScore : null,
    composite: m ? p!.qualityScore : null,
    hybrid: m ? p!.objectScore : null,
    supportWei: agent.positiveStake,
    opposeWei: agent.negativeStake,
    supportPct: m && total > 0n ? Number((agent.positiveStake * 1000n) / total) / 10 : null,
  }
}

/** The agent's read failed or timed out (Etap 9d): shown as "couldn't read", never "not found". */
class ReadFailed extends Error {
  constructor() { super('read failed') }
}
