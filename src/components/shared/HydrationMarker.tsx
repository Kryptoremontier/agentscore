'use client'

import { useEffect } from 'react'

/**
 * Says when the page became interactive: `<html data-hydrated="true">`, set from an effect of the
 * root layout — so React has attached its listeners. Before that, a click or a `<select>` pick
 * changes the DOM and reaches no component. The screenshot harness waits for it before it touches
 * a page (tests/e2e/screenshots.spec.ts `hydrated`); nothing in the app reads it.
 */
export function HydrationMarker() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = 'true'
  }, [])
  return null
}
