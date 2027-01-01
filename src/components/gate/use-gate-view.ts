'use client'

/**
 * One decision of the gate, read again every GATE_PAGE_POLL_SECONDS through the endpoint an agent asks (Etap 13; a
 * hook since Etap 19 A, when the page began to show two policies). Whatever a read comes to replaces what is on the
 * page: an answer, or the failure. Never the answer from before.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { INTERNAL_HEADER_NAME } from '@/lib/gate-internal'
import { GATE_PAGE_FETCH_TIMEOUT_MS, GATE_PAGE_POLL_SECONDS, gateViewOf, gateViewOfError, type GateView } from '@/lib/gate-page'

export function useGateView(apiPath: string, initial: GateView): { view: GateView; paused: boolean; read: () => Promise<void> } {
  const [view, setView] = useState<GateView>(initial)
  const [paused, setPaused] = useState(false)
  const reading = useRef(false)
  const alive = useRef(true)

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

  return { view, paused, read }
}
