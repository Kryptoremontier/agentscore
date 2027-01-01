import { GateAskFirst } from '@/components/gate/GateAskFirst'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { PageBackground } from '@/components/shared/PageBackground'
import { AskInput } from '@/components/shared/AskInput'
import { GateLive } from '@/components/gate/GateLive'
import { readGateForPage, readOtherForPage } from '@/lib/gate-page-data'
import { GATE_POLICY_PARAMS, gateImagePath, gatePageQuery, gatePagePath, gateViewDecision, type PageSearchParams } from '@/lib/gate-page'
import {
  GATE_PAGE_TITLE, GATE_PAGE_EYEBROW, GATE_PAGE_SUB, GATE_PAGE_LABEL, GATE_PAGE_PLACEHOLDER, GATE_PAGE_BUTTON, GATE_PAGE_TRY,
  GATE_PAGE_REFUSED, GATE_PAGE_DECISION, GATE_PAGE_IMAGE_ALT, GATE_PAGE_ASKED_ABOUT, gatePolicyWords,
} from '@/lib/people-copy'

/**
 * /gate?q=<address-or-id>&<policy> — the trust gate's decision, live (Etap 13, run B). The page an
 * agent's builder opens to see what their agent hears: the thing asked about, the policy in plain
 * words, a large ALLOW / DENY / UNKNOWN with the gate's reason, the people behind it and the
 * data's age. The policy is the address's own query (`minTier` | `minPeople` | `minPeopleITrust`
 * with `trustedWallets`, `area`, `minAgeDays`), exactly the REST gate's parameters, so the page
 * is shareable and its JSON twin is one click away.
 *
 * Read on the server first (lib/gate-page-data.ts, the gate's own function), then again in the
 * browser every few seconds through the endpoint's cache (components/gate/GateLive.tsx). A failed
 * read shows UNKNOWN with the read error, never the last answer. The link preview (./og) shows
 * the decision and the data's age.
 */
export const dynamic = 'force-dynamic'

/** Real addresses to start from: a tool people have spoken about, one nobody has, an agent. */
const EXAMPLES: ReadonlyArray<{ q: string; policy: string }> = [
  { q: 'github.com/intuition-box/ARP', policy: 'minPeople=1' },
  { q: 'npmjs.com/package/mcp-handler', policy: '' },
  { q: 'Luda', policy: 'minPeople=1' },
]

export async function generateMetadata({ searchParams }: { searchParams: PageSearchParams }): Promise<Metadata> {
  const { q, policyQuery } = gatePageQuery(searchParams)
  if (!q) return { title: `${GATE_PAGE_TITLE} · AgentScore`, description: GATE_PAGE_SUB }
  const read = await readGateForPage(searchParams)
  // A command is never repeated: not in the title either.
  if (read.status === 'named' || (read.status === 'refused' && !read.q)) return { title: `${GATE_PAGE_TITLE} · AgentScore`, description: GATE_PAGE_SUB }
  const title = `${q} · ${GATE_PAGE_TITLE} · AgentScore`
  if (read.status !== 'asked') return { title, description: GATE_PAGE_SUB }
  const decision = GATE_PAGE_DECISION[gateViewDecision(read.view)]
  const description = `${decision}. ${gatePolicyWords(read.policy)}`
  // The preview is ./og (a no-store route): the decision and the age of its data, printed on it.
  const images = [{ url: gateImagePath(q, policyQuery), width: 1200, height: 630, alt: GATE_PAGE_IMAGE_ALT }]
  return {
    title,
    description,
    openGraph: { title: `${decision}: ${q}`, description, images },
    twitter: { card: 'summary_large_image', title: `${decision}: ${q}`, description, images },
  }
}

function GateBox({ q, searchParams }: { q: string; searchParams: PageSearchParams }) {
  const { policyQuery } = gatePageQuery(searchParams)
  const kept = [...new URLSearchParams(policyQuery).entries()]
  return (
    <>
      <form action="/gate" method="get" className="flex flex-col sm:flex-row gap-2" role="search" data-testid="gate-form">
        <label htmlFor="gate-q" className="sr-only">{GATE_PAGE_LABEL}</label>
        <AskInput id="gate-q" defaultValue={q} placeholder={GATE_PAGE_PLACEHOLDER} />
        {/* The policy stays the caller's through a new question: the same parameters, unchanged. */}
        {kept.map(([name, value], i) => (GATE_POLICY_PARAMS as readonly string[]).includes(name) ? <input key={`${name}-${i}`} type="hidden" name={name} value={value} /> : null)}
        <button type="submit" className="btn-primary h-12 px-6">{GATE_PAGE_BUTTON}</button>
      </form>
      <p className="mt-2 text-xs text-[#7A838D]">{GATE_PAGE_LABEL}</p>
    </>
  )
}

export default async function GatePage({ searchParams }: { searchParams: PageSearchParams }) {
  const read = await readGateForPage(searchParams)
  if (read.status === 'named') redirect(gatePagePath(read.address, read.policyQuery))
  const other = read.status === 'asked' ? await readOtherForPage(read) : null
  return (
    <PageBackground image="wave" opacity={0.2}>
      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-24 pb-28 lg:pb-16">
        <p className="eyebrow eyebrow-slash text-accent">{GATE_PAGE_EYEBROW}</p>
        {read.status === 'asked' ? (
          <>
            <p className="text-lg font-bold text-white mt-2">{GATE_PAGE_TITLE}</p>
            <div className="mt-6">
              <GateLive q={read.q} policyQuery={read.policyQuery} policy={read.policy} initial={read.view} other={other!} />
            </div>
            <div className="mt-10 pt-6 border-t border-white/10">
              <GateBox q="" searchParams={searchParams} />
            </div>
          </>
        ) : (
          <>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-display leading-display text-white mt-2">{GATE_PAGE_TITLE}</h1>
            <p className="text-[#B5BDC6] mt-2" data-page-purpose>{GATE_PAGE_SUB}</p>
            {read.status === 'refused' && (
              <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="gate-refused">
                {read.q && <p className="text-xs uppercase tracking-wider text-[#7A838D]">{GATE_PAGE_ASKED_ABOUT}</p>}
                {read.q && <p className="mb-3 mt-1 text-white break-all">{read.q}</p>}
                {read.q && <p className="text-white">{GATE_PAGE_REFUSED}</p>}
                <p className="mt-1 text-sm text-[#B5BDC6] font-mono break-words" data-testid="gate-refused-error">{read.error}</p>
              </div>
            )}
            <div className="mt-6">
              <GateBox q={read.status === 'refused' ? read.q : ''} searchParams={read.status === 'refused' ? {} : searchParams} />
            </div>
            <p className="mt-6 text-sm text-[#7A838D]" data-testid="gate-examples">
              {GATE_PAGE_TRY}:{' '}
              {EXAMPLES.map((ex, i) => (
                <span key={ex.q}>
                  {i > 0 && ' · '}
                  <a href={gatePagePath(ex.q, ex.policy)} className="text-[#C8963C] hover:underline">{ex.q}</a>
                </span>
              ))}
            </p>
          </>
        )}
        <GateAskFirst />
      </main>
    </PageBackground>
  )
}
