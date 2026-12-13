import { AlertTriangle, RefreshCw, Home } from 'lucide-react'
import type { CrashReport } from '@/lib/crash-report'

export const CRASH_TITLE = 'Something went wrong'
export const CRASH_TEXT = 'An unexpected error occurred. Please try refreshing the page.'
/** Above the small lines: what they are for. */
export const CRASH_DIGEST_NOTE = 'If you report this, include these lines:'

/**
 * The error screen (Etap 12e): the friendly text and the two buttons, and under them, small, what
 * was caught (lib/crash-report.ts), so a screenshot is enough to find the cause. No hook and no
 * client-only API here: the boundary owns the state, and a test renders this to a string.
 */
export function CrashScreen({ report, onReset }: { report: CrashReport; onReset?: () => void }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 pt-24 pb-16 sm:px-8" data-testid="crash-screen">
      <div className="max-w-md w-full bg-[#171A1D] border border-[#ef4444]/20 rounded-2xl p-6 sm:p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-[#ef4444]/10 flex items-center justify-center mx-auto mb-6">
          <AlertTriangle className="w-8 h-8 text-[#ef4444]" />
        </div>
        <h2 className="text-2xl text-white mb-2 font-extrabold tracking-display leading-display">{CRASH_TITLE}</h2>
        <p className="text-[#B5BDC6] mb-6">{CRASH_TEXT}</p>
        <div className="flex gap-3 justify-center flex-wrap">
          <button type="button" onClick={onReset} className="btn-secondary inline-flex items-center gap-2 min-h-[44px] px-4" data-testid="crash-retry">
            <RefreshCw className="w-4 h-4" />
            Try again
          </button>
          {/* A plain link, not next/link: after a crash the page loads fresh, with nothing kept from the broken render. */}
          <a href="/" className="btn-primary inline-flex items-center gap-2 min-h-[44px] px-4" data-testid="crash-home">
            <Home className="w-4 h-4" />
            Go Home
          </a>
        </div>
        <div className="mt-6 text-left" data-testid="crash-digest">
          <p className="text-[10px] text-[#7A838D] mb-1">{CRASH_DIGEST_NOTE}</p>
          <pre className="text-[10px] leading-snug font-mono text-[#9AA3AD] whitespace-pre-wrap break-all select-all">
            {report.lines.join('\n')}
          </pre>
        </div>
      </div>
    </div>
  )
}
