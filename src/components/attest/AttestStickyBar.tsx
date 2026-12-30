'use client'

/**
 * AttestStickyBar — the phone's bar at the bottom of every card: /check, the agent page and the /agents
 * modal (Etap 12f; /check since Etap 18). "Used react? Did it work?", then Trust and Against. Rendered only
 * on a phone (Etap 5a): on desktop the pair is under the people (SayPair) — never both in the DOM.
 *
 * It sits directly on the bottom nav (`--bottom-nav-height`: the nav's row, its border and the
 * safe-area inset), with an opaque ground so no page text shows through. Its own height is published
 * as `--say-bar-height` while it is mounted, and the footer keeps that much more free under its last
 * line (components/layout/Footer.tsx), so the bar never hides the end of a page. The harness's
 * `phoneEndOfPage` holds it to all of this. z-[45] beats the nav; the trust dialog (z-50) opens above.
 */

import { useEffect, useRef } from 'react'
import { AttestButton } from './AttestButton'
import { useMediaQuery, DESKTOP_QUERY } from '@/hooks/useMediaQuery'
import { ITEM_TRUST_CTA, mapAsk } from '@/lib/people-copy'
import type { ItemSubject } from '@/lib/attest-service'
import type { CanonicalDomainDef } from '@/lib/canonical-domains'

interface AttestStickyBarProps {
  agentId: string
  /** The name in the question and in the dialog. */
  agentName: string
  /** A tool named by its address (/check): the first statement creates its atom. */
  item?: ItemSubject | null
  preselect?: CanonicalDomainDef | null
  onDone?: () => void
}

/** The bar's ground: the page's own dark, fully opaque. */
export const SAY_BAR_GROUND = '#0B0C10'

export function AttestStickyBar(props: AttestStickyBarProps) {
  const desktop = useMediaQuery(DESKTOP_QUERY)
  if (desktop !== false) return null
  return <SayBar {...props} />
}

function SayBar({ agentId, agentName, item, preselect, onDone }: AttestStickyBarProps) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const root = document.documentElement
    const publish = () => root.style.setProperty('--say-bar-height', `${Math.ceil(el.getBoundingClientRect().height)}px`)
    publish()
    const ro = new ResizeObserver(publish)
    ro.observe(el)
    return () => { ro.disconnect(); root.style.removeProperty('--say-bar-height') }
  }, [])
  return (
    <div
      ref={ref}
      className="fixed left-0 right-0 z-[45] px-4 py-2.5 border-t border-[#C8963C]/20"
      // NO backdrop-filter here — it would create a containing block and trap the dialog (fixed) inside this bar.
      style={{ bottom: 'var(--bottom-nav-height)', background: SAY_BAR_GROUND }}
      data-testid="say-bar"
    >
      <p className="mb-2 text-base font-medium leading-5 text-white [overflow-wrap:anywhere]" data-testid="say-bar-ask">{mapAsk(agentName)}</p>
      <AttestButton agentId={agentId} agentName={agentName} item={item} preselect={preselect} onDone={onDone} variant="bar" label={ITEM_TRUST_CTA} both compact />
    </div>
  )
}
