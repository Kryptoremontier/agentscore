'use client'

/**
 * AttestStickyBar — the phone's bar at the bottom of an agent page and the /agents modal (Etap 12f):
 * "Used it?", then Trust and Against, the same pair as /check. Rendered only on a phone (Etap 5a):
 * on desktop the pair is in the People block's header — never both in the DOM.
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
import { ITEM_TRUST_CTA, SAY_BAR_ASK } from '@/lib/people-copy'

interface AttestStickyBarProps {
  agentId: string
  agentName: string
}

/** The bar's ground: the page's own dark, fully opaque. */
export const SAY_BAR_GROUND = '#0B0C10'

export function AttestStickyBar({ agentId, agentName }: AttestStickyBarProps) {
  const desktop = useMediaQuery(DESKTOP_QUERY)
  if (desktop !== false) return null
  return <SayBar agentId={agentId} agentName={agentName} />
}

function SayBar({ agentId, agentName }: AttestStickyBarProps) {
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
      <div className="flex items-center gap-3">
        <p className="flex-shrink-0 text-sm font-medium text-white" data-testid="say-bar-ask">{SAY_BAR_ASK}</p>
        <AttestButton agentId={agentId} agentName={agentName} variant="bar" label={ITEM_TRUST_CTA} both compact className="flex-1 min-w-0" />
      </div>
    </div>
  )
}
