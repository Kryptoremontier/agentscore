'use client'

/**
 * The list's categories (Etap 14c): GET /api/items/labels once the list is drawn. The list never waits
 * on it. `undefined` = in flight (no label is drawn yet, and the "What it does" row waits); `null` =
 * the read failed (every card reads "couldn't read its category"); else id → category.
 */

import { useEffect, useState } from 'react'
import { decodeCategory, type CategoryView } from './item-category'

export type LabelsState = Map<string, CategoryView> | null | undefined

export function useLabels(): LabelsState {
  const [labels, setLabels] = useState<LabelsState>(undefined)
  useEffect(() => {
    let cancelled = false
    fetch('/api/items/labels')
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as { success?: boolean; data?: { labels?: Record<string, string> } } | null
        if (cancelled) return
        const raw = res.ok && body?.success ? body.data?.labels : null
        setLabels(raw ? new Map(Object.entries(raw).map(([id, w]) => [id.toLowerCase(), decodeCategory(w)])) : null)
      })
      .catch(() => { if (!cancelled) setLabels(null) })
    return () => { cancelled = true }
  }, [])
  return labels
}
