'use client'

import { useEffect } from 'react'
import { crashReportOf } from '@/lib/crash-report'

/**
 * An error in the root layout itself (the pages' errors are caught by components/shared/ErrorBoundary).
 * Etap 12e: the same facts small under the button (lib/crash-report.ts). Next gives this page no
 * component stack, so the lines are the message, where in the scripts, and the reference.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const report = crashReportOf({
    error,
    path: typeof window !== 'undefined' ? window.location.pathname : null,
    build: process.env.NEXT_PUBLIC_BUILD_SHA,
  })

  useEffect(() => {
    console.error(report.logText)
    console.error(error)
  }, [error]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <html lang="en">
      <body style={{ background: '#0F1113', color: '#fff', fontFamily: 'system-ui', margin: 0, padding: 24, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ maxWidth: 480, textAlign: 'center' }}>
          <h1 style={{ fontSize: 24, marginBottom: 12 }}>Something went wrong</h1>
          <p style={{ color: '#9ca3af', marginBottom: 20 }}>
            The application encountered an error. Try refreshing the page.
          </p>
          <button
            onClick={() => reset()}
            style={{ marginTop: 16, minHeight: 44, padding: '12px 24px', background: '#F4F1EA', color: '#0B0C0E', border: '1px solid #F4F1EA', borderRadius: 2, fontWeight: 600, cursor: 'pointer' }}
          >
            Try again
          </button>
          <pre data-testid="crash-digest" style={{ marginTop: 24, textAlign: 'left', fontSize: 10, lineHeight: 1.35, color: '#9AA3AD', whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontFamily: 'ui-monospace, monospace' }}>
            {report.lines.join('\n')}
          </pre>
        </div>
      </body>
    </html>
  )
}
