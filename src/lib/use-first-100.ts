'use client'

/**
 * The "First 100" marks in the browser (Etap 14h): GET /api/people/first-100, once per page load
 * (every People block, You and the public record share the one request). `undefined` = in flight,
 * `null` = the read failed (no mark is drawn), else the marks. After a statement or a withdrawal made
 * here the marks are read again (`rereadFirstHundred`), so a new person sees "On the way to First 100"
 * without loading the page again.
 */

import { useEffect, useState } from 'react'
import type { FirstHundred, FirstHundredWire } from './first-100'

export type FirstHundredState = FirstHundred | null | undefined

let shared: Promise<FirstHundred | null> | null = null

const read = (url = '/api/people/first-100'): Promise<FirstHundred | null> =>
  fetch(url)
    .then(async (res) => {
      const body = (await res.json().catch(() => null)) as { success?: boolean; data?: FirstHundredWire } | null
      const d = res.ok && body?.success ? body.data : null
      if (!d || !Array.isArray(d.holders) || !Array.isArray(d.pending)) return null
      return { holders: d.holders.map((h) => ({ ...h, countedAt: 0 })), pending: d.pending }
    })
    .catch(() => null)

function load(): Promise<FirstHundred | null> {
  shared ??= read().then((v) => { if (v === null) shared = null; return v }) // a failed read is asked again by the next block
  return shared
}

/** When the marks are read again after a write here: the server's refresh takes about 10 s, the indexer a little more. */
export const REREAD_AFTER_MS = [12_000, 30_000, 60_000] as const
const listeners = new Set<(v: FirstHundred) => void>()
let rereads: Array<ReturnType<typeof setTimeout>> = []
const same = (v: FirstHundred | null) => JSON.stringify([v?.holders, v?.pending])

/** Read the marks again, a few times, until they differ from the ones this page holds. A failed read changes nothing. */
export function rereadFirstHundred(): void {
  if (typeof window === 'undefined') return
  rereads.forEach(clearTimeout)
  const before = shared
  rereads = REREAD_AFTER_MS.map((ms) => setTimeout(async () => {
    // An address of its own, so no cache between here and the server answers with the list from before.
    const v = await read(`/api/people/first-100?after=${Date.now()}`)
    if (v === null || (before && same(await before) === same(v))) return
    rereads.forEach(clearTimeout)
    shared = Promise.resolve(v)
    listeners.forEach((tell) => tell(v))
  }, ms))
}

export function useFirstHundred(): FirstHundredState {
  const [state, setState] = useState<FirstHundredState>(undefined)
  useEffect(() => {
    let cancelled = false
    load().then((v) => { if (!cancelled) setState(v) })
    const tell = (v: FirstHundred) => { if (!cancelled) setState(v) }
    listeners.add(tell)
    return () => { cancelled = true; listeners.delete(tell) }
  }, [])
  return state
}
