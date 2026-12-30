'use client'

/**
 * The home page's older anchors (2026-12-30): three sections moved to /how and /docs, and a link
 * somebody kept to one of them (`/#trust-over-time`) still opens it. Draws nothing, asks nothing.
 */

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { MOVED_SECTIONS } from '@/lib/moved-sections'

export function MovedSections() {
  const router = useRouter()
  useEffect(() => {
    const to = MOVED_SECTIONS[window.location.hash.slice(1)]
    if (to) router.replace(to)
  }, [router])
  return null
}
