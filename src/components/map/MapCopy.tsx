'use client'

/** One button that copies a text and says so (Etap 16, run 2). A refused copy says what to do instead. */

import { useEffect, useState } from 'react'

export function CopyButton({ text, label, copied, refused, testId, className = 'btn-secondary h-11 px-4' }: { text: string; label: string; copied: string; refused: string; testId?: string; className?: string }) {
  const [said, setSaid] = useState<'copied' | 'refused' | null>(null)
  useEffect(() => { setSaid(null) }, [text])
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setSaid('copied') } catch { setSaid('refused') }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <button type="button" onClick={() => void copy()} className={className} data-testid={testId} data-copied={said === 'copied' ? '' : undefined}>{said === 'copied' ? copied : label}</button>
      <span className="text-sm text-[#B5BDC6]" aria-live="polite">{said === 'refused' ? refused : null}</span>
    </span>
  )
}
