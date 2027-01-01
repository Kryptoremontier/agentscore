'use client'

/**
 * A dialog that a keyboard can use (Etap 20 A). While it is open the focus is in it: it goes in when the dialog opens,
 * Tab and Shift+Tab go round inside it, Escape closes it, and when it closes the focus is back on what opened it.
 * With one dialog over another only the upper one answers the keys.
 */

import { useEffect, useRef, type RefObject } from 'react'

const CAN_HOLD = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'

/** What Tab stops at, in order: only what is drawn. */
const stopsIn = (box: HTMLElement): HTMLElement[] => [...box.querySelectorAll<HTMLElement>(CAN_HOLD)].filter((el) => el.getClientRects().length > 0)

/** The open dialogs, the upper one last. */
const open: object[] = []

/** `box`: the dialog, with `tabIndex={-1}`. `active`: false while it fades out, so the focus goes back at once. */
export function useDialogFocus(box: RefObject<HTMLElement>, onClose: () => void, active: boolean): void {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!active) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const me = {}
    open.push(me)
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      const dialog = box.current
      if (!dialog || open[open.length - 1] !== me) return
      if (e.key === 'Escape') {
        // What is under the dialog has an Escape of its own (the map goes one step back): it is not for this one.
        e.preventDefault()
        e.stopPropagation()
        close.current()
        return
      }
      if (e.key !== 'Tab') return
      const stops = stopsIn(dialog)
      const [first, last] = [stops[0], stops[stops.length - 1]]
      const on = document.activeElement
      if (!first) { e.preventDefault(); dialog.focus({ preventScroll: true }); return }
      const outside = !dialog.contains(on) || on === dialog
      if (e.shiftKey ? outside || on === first : outside || on === last) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
    }
    // Before anybody else's: the page under it must not act on the same key.
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      const at = open.indexOf(me)
      if (at >= 0) open.splice(at, 1)
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true })
    }
  }, [active, box])
}
