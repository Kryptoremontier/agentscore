'use client'

/**
 * "Report a bug" in the footer (Etap 9): it was a button under the nav's More, on the sidebar and in
 * the phone's sheet; the nav is three places now, so the one way to report sits where every page
 * has it. Opens the same modal.
 */

import { useState } from 'react'
import dynamic from 'next/dynamic'

// Loaded on the first click: the footer is on every page, the modal (wallet hooks, a form) is rarely opened.
const BugReportModal = dynamic(() => import('@/components/shared/BugReportModal').then((m) => m.BugReportModal), { ssr: false })

export const REPORT_BUG_LABEL = 'Report a bug'

/**
 * Etap 14c — the same form opened from a card ("Something is wrong here"): its own words, its own
 * test id, and the message's first words naming what the card read.
 */
export function ReportBugLink({ className, label = REPORT_BUG_LABEL, initialMessage, testId = 'report-bug' }: {
  className?: string
  label?: string
  initialMessage?: string
  testId?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} data-testid={testId}>
        {label}
      </button>
      {open && <BugReportModal open onClose={() => setOpen(false)} initialMessage={initialMessage} />}
    </>
  )
}
