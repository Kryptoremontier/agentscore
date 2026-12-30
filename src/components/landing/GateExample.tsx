/**
 * Agents ask first (on /docs since 2026-12-30, in the API & MCP tab): why, in two lines, and a real
 * should_i_trust call about a real tool's address with the answer the gate gave, the people behind it included (Etap 13). Rendered on the
 * server when the page was built or regenerated (lib/landing-data.ts, the REST and MCP gate's own
 * function), never hand-typed. The JSON is the answer as returned, its meta.dataAgeSeconds
 * included; the caption counts the age again in the browser. One link under it goes to /gate with
 * the same address and policy: the same answer, read again every few seconds.
 */

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { STORY_SECTIONS, GATE_HEADING, GATE_WHY, GATE_FIELDS, GATE_UNREAD, GATE_CAPTION, GATE_LIVE_LINK } from '@/lib/people-copy'
import type { LandingData } from '@/lib/landing-data'
import { GATE_ANSWER_ANCHOR, LIVE_GATE_ANCHOR } from '@/lib/gate-docs'
import { gatePagePath, gatePolicyQuery } from '@/lib/gate-page'
import type { GatePolicy } from '@/lib/trust-gate'
import { DataAge } from '@/components/shared/DataAge'
import { StorySection } from './story-parts'

/** The call as a reader writes it: should_i_trust({ address: "github.com/owner/repo", minPeople: 1 }). */
export function gateCallLine(address: string, policy: GatePolicy): string {
  const args = Object.entries(policy).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(', ')
  return `should_i_trust({ address: ${JSON.stringify(address)}, ${args} })`
}

export function GateExample({ gate }: { gate: LandingData['gate'] }) {
  return (
    <StorySection inside id={LIVE_GATE_ANCHOR} section={STORY_SECTIONS.gate} heading={GATE_HEADING}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-12 items-start">
        <div>
          {GATE_WHY.map((line) => (
            <p key={line} className="text-lg sm:text-xl text-[#B5BDC6] leading-relaxed">{line}</p>
          ))}
          <Link href={`/docs#${GATE_ANSWER_ANCHOR}`} className="group mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:text-[#ffc35a]">
            {GATE_FIELDS}
            <ArrowRight aria-hidden className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>
        <div className="min-w-0" data-testid="gate-example" data-state={gate.status} data-people={gate.status === 'ok' ? gate.value.answer.people.length : undefined}>
          {gate.status === 'ok' ? (
            <>
              <pre className="max-h-[34rem] overflow-auto rounded-2xl border border-white/10 bg-[#0B0D10]/90 p-4 sm:p-5 font-mono text-[11px] sm:text-xs leading-relaxed text-[#B5BDC6] whitespace-pre-wrap break-words" tabIndex={0}>
                <span className="text-accent">{gateCallLine(gate.value.address, gate.value.policy)}</span>
                {'\n'}
                <span className="text-[#7A838D]">{'// →'}</span>
                {'\n'}
                {JSON.stringify(gate.value.answer, null, 2)}
              </pre>
              <p className="mt-2 text-xs text-[#7A838D]">
                {GATE_CAPTION} <DataAge readAt={gate.value.answer.meta.dataReadAt} />
              </p>
              <Link
                href={gatePagePath(gate.value.address, gatePolicyQuery(gate.value.policy))}
                className="group mt-3 inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-accent hover:text-[#ffc35a]"
                data-testid="gate-example-live"
              >
                {GATE_LIVE_LINK}
                <ArrowRight aria-hidden className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </>
          ) : (
            <p className="rounded-2xl border border-white/10 bg-[#0B0D10]/90 p-5 text-sm text-[#B5BDC6]">{GATE_UNREAD}</p>
          )}
        </div>
      </div>
    </StorySection>
  )
}
