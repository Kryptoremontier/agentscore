'use client'

/**
 * /docs had eight tabs until Etap 19 A, and a link somebody kept to one of them (`/docs#evaluators`) still
 * opens it, in the archive. Draws nothing, asks nothing.
 */

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

const MOVED = ['getting-started', 'overview', 'scoring', 'evaluators', 'domains', 'fees', 'contracts']

export function MovedTabs() {
  const router = useRouter()
  useEffect(() => {
    const tab = window.location.hash.slice(1)
    if (tab === 'smart-contracts') router.replace('/archive/docs#contracts')
    else if (MOVED.includes(tab)) router.replace(`/archive/docs#${tab}`)
  }, [router])
  return null
}
