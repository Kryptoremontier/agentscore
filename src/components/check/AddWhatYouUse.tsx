/**
 * "Add what you use" (Etap 14): one door for an agent, a tool or a skill, on /check and at the top
 * of the list. The box is /check's own GET form: it works before any JS has loaded, an address with
 * a card opens it, an address nobody has spoken about opens the card where the person can be the
 * first. Nothing is created here (the first Trust creates the item, `attest-service.ts`).
 */

import { ChevronDown } from 'lucide-react'
import { ADD_TITLE, ADD_SENTENCE, ADD_LABEL, ADD_PLACEHOLDER, ADD_BUTTON, ADD_LINES } from '@/lib/people-copy'

export function AddWhatYouUse({ id = 'add', className = '', bare = false }: { id?: string; className?: string; bare?: boolean }) {
  const inputId = `${id}-q`
  return (
    <section className={`rounded-2xl border border-[#C8963C]/20 bg-[#111318]/85 p-4 sm:p-5 ${className}`} data-testid="add-what-you-use" aria-labelledby={`${id}-heading`}>
      {bare ? <span id={`${id}-heading`} className="sr-only">{ADD_TITLE}</span> : <h2 id={`${id}-heading`} className="text-lg font-semibold text-white">{ADD_TITLE}</h2>}
      <p className="mt-1 text-sm text-[#B5BDC6]">{ADD_SENTENCE}</p>
      <form action="/check" method="get" className="mt-3 flex flex-col sm:flex-row gap-2" data-testid="add-form">
        <label htmlFor={inputId} className="sr-only">{ADD_LABEL}</label>
        <input
          id={inputId}
          name="q"
          placeholder={ADD_PLACEHOLDER}
          autoComplete="off"
          spellCheck={false}
          className="w-full sm:flex-1 min-w-0 h-11 rounded-sm border border-white/15 bg-[#0D0F13] px-4 text-white placeholder:text-[#5C6570] focus:outline-none focus:border-accent/70"
        />
        <button type="submit" className="btn-secondary h-11 px-5">{ADD_BUTTON}</button>
      </form>
      <ul className="mt-3 space-y-1 text-sm text-[#B5BDC6]">
        {ADD_LINES.map((l) => (
          <li key={l.kind} className="break-words" data-testid="add-line" data-kind={l.kind}>
            <span className="font-medium text-white">{l.label}:</span> {l.line}
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * At the top of the list: the same box. On a phone it is one line that opens (the first card stays on
 * the first screen, 390 × 844); from `sm` up it is open.
 */
export function AddWhatYouUseOnList({ className = '' }: { className?: string }) {
  return (
    <div className={className}>
      <AddWhatYouUse id="list-add" className="hidden sm:block" />
      <details className="sm:hidden group rounded-2xl border border-[#C8963C]/20 bg-[#111318]/85" data-testid="add-what-you-use-phone">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm font-semibold text-white [&::-webkit-details-marker]:hidden">
          {ADD_TITLE}
          <ChevronDown aria-hidden className="h-4 w-4 text-[#7A838D] transition-transform group-open:rotate-180" />
        </summary>
        <AddWhatYouUse id="list-add-phone" className="!border-0 !bg-transparent !pt-0" bare />
      </details>
    </div>
  )
}
