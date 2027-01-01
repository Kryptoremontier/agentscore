/**
 * /gate's two policies, side by side (Etap 19 A): the question each one answers and what the gate says to it now. The
 * one under the page's own policy is marked; the other is a link to its page. Words only: both decisions are the
 * gate's, read by the page.
 */

import { GATE_POLICIES } from '@/lib/gate-docs'
import { gatePagePath, gateViewDecision, type GateView } from '@/lib/gate-page'
import { GATE_PAGE_DECISION, GATE_PAGE_POLICIES } from '@/lib/people-copy'

export function GatePolicies({ q, active, views, queries }: {
  q: string
  active: 'people' | 'warnings'
  views: Record<'people' | 'warnings', GateView>
  /** The policy parameters of each, as its page's address carries them. */
  queries: Record<'people' | 'warnings', string>
}) {
  return (
    <nav aria-label={GATE_PAGE_POLICIES.label} className="mt-4 grid grid-cols-2 gap-2" data-testid="gate-policies">
      {GATE_POLICIES.map((p) => {
        const decision = gateViewDecision(views[p.id])
        const here = p.id === active
        const inside = (
          <>
            <span className="block text-sm text-[#B5BDC6]">{p.question}</span>
            <span className="mt-1 block text-xl font-extrabold text-white" data-testid={`gate-policy-${p.id}-decision`}>{GATE_PAGE_DECISION[decision]}</span>
            <span className={`mt-1 block text-sm ${here ? 'text-[#7A838D]' : 'text-[#E8B84B]'}`}>{here ? GATE_PAGE_POLICIES.here : GATE_PAGE_POLICIES.why}</span>
          </>
        )
        const box = 'block h-full rounded-xl border p-4 text-left'
        return here
          ? <div key={p.id} aria-current="true" className={`${box} border-white/40 bg-white/[0.06]`} data-testid={`gate-policy-${p.id}`} data-decision={decision}>{inside}</div>
          : <a key={p.id} href={gatePagePath(q, queries[p.id])} className={`${box} border-white/10 hover:border-white/30`} data-testid={`gate-policy-${p.id}`} data-decision={decision}>{inside}</a>
      })}
    </nav>
  )
}
