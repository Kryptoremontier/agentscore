'use client'

/**
 * /how: a link to /how#<question> (an explainer's "More in How it works") or /how#<group> opens the
 * group that holds it and scrolls to it. Groups are closed <details> otherwise, so the page opens
 * on its list of questions.
 */

import { useEffect } from 'react'

export function OpenFromHash() {
  useEffect(() => {
    const open = () => {
      const id = decodeURIComponent(window.location.hash.slice(1))
      if (!id) return
      const target = document.getElementById(id)
      const group = target?.closest('details')
      if (!target || !group) return
      if (!group.open) group.open = true
      target.scrollIntoView({ block: 'start' })
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])
  return null
}
