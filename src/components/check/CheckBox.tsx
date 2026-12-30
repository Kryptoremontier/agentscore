/**
 * The /check header and its one box (Etap 7 Run B) — on /check and on every card's permalink
 * (/check/[id]). A plain GET form: it works before any JS has loaded.
 */

import Link from 'next/link'
import { CHECK_CHANGE, CHECK_CONFIG_LINK, CHECK_TITLE, CHECK_EYEBROW, CHECK_SUB, CHECK_LABEL, CHECK_PLACEHOLDER, CHECK_BUTTON } from '@/lib/people-copy'
import { Breakable } from '@/components/shared/Breakable'

export function CheckBox({ q = '', builder = false }: {
  q?: string
  /** Builder mode (Etap 9, the landing's second door): kept through the search, so the answer opens on the builder block. */
  builder?: boolean
}) {
  return (
    <>
      <p className="eyebrow eyebrow-slash text-accent">{CHECK_EYEBROW}</p>
      <h1 className="text-3xl sm:text-5xl font-extrabold tracking-display leading-display text-white mt-2">{CHECK_TITLE}</h1>
      <p className="text-[#B5BDC6] mt-2" data-page-purpose>{CHECK_SUB}</p>

      <CheckForm q={q} builder={builder} className="mt-6" />
    </>
  )
}

/**
 * Once something is looked up (Etap 18) the title and the big field fold into one line: what was looked up,
 * and "Change". A plain <details> with the same GET form in it, so it works before any JS has loaded.
 */
export function CheckChange({ address, q = address }: {
  /** What the card is about, in one line: a tool's address, or an agent's id cut in the middle. */
  address: string
  /** What the field starts with. */
  q?: string
}) {
  return (
    <details className="group/change" data-testid="check-change">
      <summary className="flex min-h-[44px] cursor-pointer select-none list-none items-center justify-between gap-4 text-sm [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 text-[#B5BDC6] [overflow-wrap:anywhere]" data-testid="check-asked"><Breakable text={address} /></span>
        <span className="flex-shrink-0 font-medium text-[#E8B84B] underline-offset-4 hover:underline" data-testid="check-change-open">{CHECK_CHANGE}</span>
      </summary>
      <div className="pb-4 pt-2">
        <CheckForm q={q} />
        <Link href="/check#config" className="mt-2 inline-flex min-h-[44px] items-center text-sm text-[#E8B84B] hover:underline" data-testid="check-config-link">{CHECK_CONFIG_LINK}</Link>
      </div>
    </details>
  )
}

function CheckForm({ q, builder = false, className = '' }: { q: string; builder?: boolean; className?: string }) {
  return (
    <>
      <form action="/check" method="get" className={`flex flex-col sm:flex-row gap-2 ${className}`} role="search" data-testid="check-form">
        {builder && <input type="hidden" name="builder" value="1" />}
        <label htmlFor="check-q" className="sr-only">{CHECK_LABEL}</label>
        <input
          id="check-q"
          name="q"
          defaultValue={q}
          placeholder={CHECK_PLACEHOLDER}
          autoComplete="off"
          spellCheck={false}
          className="w-full sm:flex-1 min-w-0 h-12 rounded-sm border border-white/15 bg-[#0D0F13] px-4 text-white placeholder:text-[#7A838D] focus:outline-none focus:border-accent/70"
        />
        <button type="submit" className="btn-primary h-12 px-6">{CHECK_BUTTON}</button>
      </form>
      <p className="mt-2 text-xs text-[#7A838D]">{CHECK_LABEL}</p>
    </>
  )
}
