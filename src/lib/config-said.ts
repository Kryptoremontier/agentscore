/**
 * "After a config check, did the person say something about a tool?" (Etap 17, run B), in the
 * browser. A check leaves one mark in this tab's session storage: the word "checked", never an
 * address or a text. The first statement that goes through afterwards tells the server once
 * (POST /api/check/said, no body) and the mark becomes "said". Nothing here can fail a statement.
 */

const KEY = 'agentscore:config-check'

export function markConfigChecked(): void {
  try { if (sessionStorage.getItem(KEY) !== 'said') sessionStorage.setItem(KEY, 'checked') } catch { /* no storage: nothing is counted */ }
}

export function noteSaidAfterCheck(): void {
  try {
    if (sessionStorage.getItem(KEY) !== 'checked') return
    sessionStorage.setItem(KEY, 'said')
    void fetch('/api/check/said', { method: 'POST', keepalive: true }).catch(() => {})
  } catch { /* nothing to do */ }
}
