'use client'

/**
 * The "First 100" marks in the browser (Etap 14h): GET /api/people/first-100, once per page load
 * (every People block, You and the public record share the one request). `undefined` = in flight,
 * `null` = the read failed (no mark is drawn), else the marks.
 */

import { useEffect, useState } from 'react'
import type { FirstHundred, FirstHundredWire } from './first-100'

export type FirstHundredState = FirstHundred | null | undefined

let shared: Promise<FirstHundred | null> | null = null

function load(): Promise<FirstHundred | null> {
  shared ??= fetch('/api/people/first-100')
    .then(async (res) => {
      const body = (await res.json().catch(() => null)) as { success?: boolean; data?: FirstHundredWire } | null
      const d = res.ok && body?.success ? body.data : null
      if (!d || !Array.isArray(d.holders) || !Array.isArray(d.pending)) return null
      return { holders: d.holders.map((h) => ({ ...h, countedAt: 0 })), pending: d.pending }
    })
    .catch(() => null)
    .then((v) => { if (v === null) shared = null; return v }) // a failed read is asked again by the next block
  return shared
}

export function useFirstHundred(): FirstHundredState {
  const [state, setState] = useState<FirstHundredState>(undefined)
  useEffect(() => {
    let cancelled = false
    load().then((v) => { if (!cancelled) setState(v) })
    return () => { cancelled = true }
  }, [])
  return state
}
