/**
 * The trust contexts (Etap 8b): the canonical domain buckets (lib/canonical-domains.ts) with a URL
 * slug each — `/domains?context=<slug>`. The slug is a URL form of the shown name
 * ("Knowledge / Productivity" → "knowledge-productivity"). How many there are is the registry's
 * length (Etap 14e): nothing here types the number.
 */

import { CANONICAL_DOMAINS_REGISTRY, type CanonicalDomainDef } from './canonical-domains'

export interface TrustContext extends CanonicalDomainDef {
  slug: string
}

export function contextSlug(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export const TRUST_CONTEXTS: readonly TrustContext[] = CANONICAL_DOMAINS_REGISTRY.map((d) => ({ ...d, slug: contextSlug(d.label) }))

/**
 * The context a slug names; null for anything else (an unknown slug is not a context). The slug of
 * a former name is read too (`?context=design` is "Design / Creative", the plain word it was until Etap 14l).
 */
export function contextBySlug(slug: string | null | undefined): TrustContext | null {
  if (!slug) return null
  return TRUST_CONTEXTS.find((c) => c.slug === slug)
    ?? TRUST_CONTEXTS.find((c) => (c.formerNames ?? []).some((n) => contextSlug(n) === slug)) ?? null
}

/**
 * The context a name means: its name (the atom's label) or a former name (the plain word it was
 * until Etap 14l), compared without letter case and without the spaces around it. "payment" and
 * "Payments / Commerce" are one context.
 * null for anything else: a name is never guessed.
 */
export function contextByName(name: string | null | undefined): TrustContext | null {
  const wanted = typeof name === 'string' ? name.trim().toLowerCase() : ''
  if (!wanted) return null
  return TRUST_CONTEXTS.find((c) => c.label.toLowerCase() === wanted)
    ?? TRUST_CONTEXTS.find((c) => (c.formerNames ?? []).some((n) => n.toLowerCase() === wanted)) ?? null
}

/**
 * The order of the trust dialog's picker (Etap 14e): the contexts people already chose for this
 * agent or tool first, in the order given (the caller's: most people first), then every other one
 * in the registry's order. A name that is no context is left out; nothing is listed twice. Nothing
 * is chosen for the person: the order is not a selection.
 */
export function pickerOrder(spoken: readonly string[] | null | undefined): TrustContext[] {
  const first: TrustContext[] = []
  for (const name of spoken ?? []) {
    const c = contextByName(name)
    if (c && !first.includes(c)) first.push(c)
  }
  return [...first, ...TRUST_CONTEXTS.filter((c) => !first.includes(c))]
}

/**
 * The contexts people already chose for one agent or tool, for `pickerOrder`: every context with at
 * least one person live on either side, most people first, a tie in the registry's order. People,
 * never an amount.
 */
export function spokenContexts(entries: readonly { domain: { label: string }; attesterStakes: readonly unknown[]; againstStakes?: readonly unknown[] }[]): string[] {
  const people = new Map<TrustContext, number>()
  for (const e of entries) {
    const c = contextByName(e.domain.label)
    const n = e.attesterStakes.length + (e.againstStakes?.length ?? 0)
    if (c && n > 0) people.set(c, (people.get(c) ?? 0) + n)
  }
  return Array.from(people.entries())
    .sort((a, b) => b[1] - a[1] || TRUST_CONTEXTS.indexOf(a[0]) - TRUST_CONTEXTS.indexOf(b[0]))
    .map(([c]) => c.label)
}

/** The context whose on-chain atom this is; null for any other object. */
export function contextByTermId(termId: string | null | undefined): TrustContext | null {
  if (!termId) return null
  const id = termId.toLowerCase()
  return TRUST_CONTEXTS.find((c) => c.termId.toLowerCase() === id) ?? null
}

/** `/domains?context=<slug>` — the ranked list for one context (the route stays /domains). */
export const contextHref = (c: Pick<TrustContext, 'slug'>) => `/domains?context=${c.slug}`
