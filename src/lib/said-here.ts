/**
 * "I have just said something about this one" (Etap 18): kept in this page's memory only, so that the card
 * that is read again after a signature opens with the person's own line in sight. Nothing is stored or sent.
 */
const FRESH_MS = 90_000
let said: { id: string; at: number } | null = null

export function noteSaid(id: string): void { said = { id: id.toLowerCase(), at: Date.now() } }
export function saidLately(id: string): boolean { return said !== null && said.id === id.toLowerCase() && Date.now() - said.at < FRESH_MS }
export function clearSaid(): void { said = null }

/** The connected wallet's own line, brought into the middle of the screen when it is not in sight already. */
export function showOwnLine(root: ParentNode = document): boolean {
  const el = root.querySelector<HTMLElement>('[data-testid="who-person"][data-you]')
  if (!el) return false
  const r = el.getBoundingClientRect()
  if (r.top < 90 || r.bottom > window.innerHeight - 200) el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  return true
}
