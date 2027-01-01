/**
 * What of a person's own text was not read in full (Etap 20 A2): never silent. Each entry by its name in the config, the
 * ones that run from their own computer as one number. A name is the person's text: it is drawn here and is in no
 * request, no address, no storage and no log (`map-paste-privacy.test.ts`).
 */

import { MAP_PASTE } from '@/lib/people-copy'
import type { ReadTools } from '@/lib/map-read'

/** The entry's name, cut when it is long; a line of a text has none. */
export const notReadName = (name: string): string => { const n = name.trim(); return n === '' ? MAP_PASTE.aLine : n.length > 60 ? `${n.slice(0, 60)}…` : n }

export function NotRead({ of, className = '' }: { of: Pick<ReadTools, 'own' | 'unread' | 'beside'>; className?: string }) {
  if (!of.own && !of.unread?.length && !of.beside) return null
  return (
    <div className={`space-y-1 text-sm text-[#B5BDC6] ${className}`} data-testid="not-read">
      {of.unread?.map((name, i) => (
        <p key={`${i} ${name}`} className="[overflow-wrap:anywhere]" data-testid="not-read-entry"><span className="font-semibold text-white">{notReadName(name)}</span>: {MAP_PASTE.notRead}</p>
      ))}
      {of.own > 0 && <p data-testid="not-read-own">{MAP_PASTE.ownServers(of.own)}</p>}
      {!!of.beside && <p data-testid="not-read-beside">{MAP_PASTE.beside(of.beside)}</p>}
    </div>
  )
}
