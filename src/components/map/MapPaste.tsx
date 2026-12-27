'use client'

/**
 * The second way in (Etap 16): paste a config. The text lives in this box until the button is pressed;
 * then the box is cleared, whatever the answer, and the text is read in this browser. It is in no
 * request, no storage, no log and no address (`map-paste-privacy.test.ts` and the harness check it).
 */

import { useState } from 'react'
import { MAP_PASTE } from '@/lib/people-copy'

export type PasteAnswer = { status: 'shown' | 'repo' | 'unread' } | { status: 'nothing'; own: number }

export function MapPaste({ onPaste }: { onPaste: (text: string) => Promise<PasteAnswer> }) {
  const [text, setText] = useState('')
  const [said, setSaid] = useState<PasteAnswer | null>(null)
  const [busy, setBusy] = useState(false)
  const read = async () => {
    const given = text
    setText('')
    setBusy(true)
    setSaid(await onPaste(given))
    setBusy(false)
  }
  return (
    <section className="mt-10 max-w-2xl" aria-labelledby="map-paste-heading" data-testid="map-paste">
      <h2 id="map-paste-heading" className="text-lg font-semibold text-white">{MAP_PASTE.heading}</h2>
      <p className="mt-1 text-sm text-[#B5BDC6]">{MAP_PASTE.what}</p>
      <label htmlFor="map-paste-text" className="sr-only">{MAP_PASTE.label}</label>
      <textarea
        id="map-paste-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={MAP_PASTE.placeholder} rows={5}
        autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        className="mt-3 block w-full rounded-sm border border-white/15 bg-[#0D0F13] p-3 font-mono text-base text-white placeholder:text-[#5C6570] focus:border-accent/70 focus:outline-none sm:text-sm"
      />
      <p className="mt-2 text-xs text-[#7A838D]">{MAP_PASTE.privacy}</p>
      <button type="button" onClick={() => void read()} disabled={busy || !text.trim()} className="btn-secondary mt-3 h-11 px-5 disabled:opacity-50" data-testid="map-paste-read">{MAP_PASTE.button}</button>
      <p className="mt-2 text-sm text-[#B5BDC6]" aria-live="polite" data-testid="map-paste-said">
        {said?.status === 'nothing' ? (said.own > 0 ? MAP_PASTE.own(said.own) : MAP_PASTE.nothing) : said?.status === 'repo' ? MAP_PASTE.repo : said?.status === 'unread' ? MAP_PASTE.unread : null}
      </p>
    </section>
  )
}
