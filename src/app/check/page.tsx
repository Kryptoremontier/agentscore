import { PackageReadings } from '@/components/shared/PackageReadings'
import Link from 'next/link'
import type { Metadata } from 'next'
import { PageBackground } from '@/components/shared/PageBackground'
import { checkLookup } from '@/lib/check-data'
import { parseCheckQuery, type CheckResolution } from '@/lib/check-agent'
import { redirect } from 'next/navigation'
import { CheckBox, CheckChange } from '@/components/check/CheckBox'
import { ConfigCheck } from '@/components/check/ConfigCheck'
import { AddWhatYouUse } from '@/components/check/AddWhatYouUse'
import { CheckResultCard } from '@/components/check/CheckResultCard'
import { BuilderDoor } from '@/components/check/BuilderDoor'
import { checkPermalink, BUILDER_ANCHOR } from '@/components/check/CheckShare'
import { contextBySlug } from '@/lib/trust-contexts'
import { encodeForCache } from '@/lib/json-codec'
import type { CheckLookup } from '@/lib/check-data'
import { checkReadOf, type CheckRead } from '@/lib/check-read'
import { COMMAND_SAYS, pageToAsk, toolNamedBy, versionNamedIn } from '@/lib/tool-command'
import { walletOfName } from '@/lib/person-by-name'
import { PersonNameMessage } from '@/components/check/PersonNameMessage'
import { WalletRecordLink } from '@/components/check/WalletRecordLink'
import { listHref, listOfLine } from '@/lib/map-list'
import {
  CHECK_TITLE, CHECK_SUB, CHECK_TRY,
  CHECK_PICK, checkPickMore, CHECK_NOT_FOUND, CHECK_WALLET_NOT_FOUND, CHECK_WALLET_PROFILE, CHECK_BROWSE,
  CHECK_UNREAD, ORIGIN_LABEL, NOBODY_VOUCHES, twoSidesShort, CHECK_BUILDER_NOTE, CHECK_BUILDER_REGISTER,
  itemMissing, itemUnchecked, ITEM_UNUSABLE, ITEM_SEARCH_BY_NAME, CHECK_SEVERAL,
} from '@/lib/people-copy'

/**
 * /check — "Check an agent" (Etap 7 Run B): one box that takes an agent's name, its AgentScore id,
 * its ERC-8004 id (`8453:1380` or the CAIP form) or the wallet that registered it, and answers with
 * one card at its permalink, /check/[id] (lib/check-agent.ts, from the /agents answer in the shared
 * cache). A name that fits more than one agent is a short pick list, never a guess; nothing that
 * fits says so with a way on. A plain GET form: it works before any JS has loaded.
 *
 * Etap 10b — the box also takes an address (a GitHub repo, an npm or PyPI package, an MCP server
 * URL, a website). Its atom id is derived from the address. The atom exists → its card, at the
 * same permalink. No atom yet → the card is drawn here, by address: "Nobody has said anything about
 * this yet", and the trust link `/check?q=<address>&for=<slug>`. A typo or an unknown package
 * (asked of GitHub, npm and PyPI only) gets a plain message, and nothing is created for it.
 *
 * Etap 16 — a name ending in .eth is a person: the box leads to their public record.
 *
 * Etap 16, run 2 — several addresses in the box (public repos, packages, skills) are a list: one link
 * leads to their map (`/map?list=…`). A card is for one tool, so none is looked up.
 */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: `${CHECK_TITLE} · AgentScore`,
  description: CHECK_SUB,
}

const EXAMPLES = ['github.com/intuition-box/ARP', 'Luda', '8453:1380'] as const

export default async function CheckPage({ searchParams }: { searchParams: { q?: string | string[]; builder?: string | string[]; for?: string | string[] } }) {
  const q = typeof searchParams.q === 'string' ? searchParams.q : ''
  // Builder mode (Etap 9): from the landing's second door. The same lookup; the card opens on its builder block.
  const builder = searchParams.builder !== undefined
  // Looked up before the page renders (the /agents answer is a warm cached read — milliseconds), so
  // one agent is a real redirect to its card's permalink, the address a person shares.
  const several = listOfLine(q)
  // Etap 19 A — a command or a scoped npm name is its tool's address (the form does this in the browser already). The
  // rest of the line is in no answer.
  const byHand = several ? null : toolNamedBy(q)
  if (byHand?.status === 'tool') {
    const slug = contextBySlug(typeof searchParams.for === 'string' ? searchParams.for : undefined)?.slug
    redirect(`/check?${new URLSearchParams({ q: pageToAsk(byHand), ...(slug ? { for: slug } : {}), ...(builder ? { builder: '1' } : {}) })}`)
  }
  const command = byHand && byHand.status !== 'as-is' ? COMMAND_SAYS[byHand.status] : null
  const lookup = q.trim() && !several && !command ? await checkLookup(q) : null
  // A trust link by address (`?q=<address>&for=<slug>`) keeps its trust context through the redirect.
  const ask = contextBySlug(typeof searchParams.for === 'string' ? searchParams.for : undefined)
  // The version the ask names goes with it to the card: what was checked is the latest (Etap 20 A).
  const version = several || command ? null : versionNamedIn(q)
  // An ENS name is a person (Etap 16): their public record, never a card, a trust link or a badge.
  const person = lookup?.person ? await walletOfName(lookup.person) : null
  if (person?.status === 'found') redirect(`/profile/${person.wallet}`)
  // Found by a wallet: the card also links to that person's record.
  const asked = parseCheckQuery(q)
  const wallet = asked.kind === 'wallet' ? asked.wallet : null
  if (wallet && lookup?.resolution.status === 'found') {
    redirect(`${checkPermalink(lookup.resolution.id)}?${new URLSearchParams({ wallet, ...(ask ? { for: ask.slug } : {}) })}${builder ? `#${BUILDER_ANCHOR}` : ''}`)
  }
  if (lookup?.resolution.status === 'found') {
    const kept = new URLSearchParams({ ...(ask ? { for: ask.slug } : {}), ...(version ? { v: version } : {}) }).toString()
    redirect(checkPermalink(lookup.resolution.id) + (kept ? `?${kept}` : '') + (builder ? `#${BUILDER_ANCHOR}` : ''))
  }
  // Etap 14c — what we read about it (kind, declared category, atom): never throws, a failed read says so.
  const read = lookup?.address?.status === 'no-atom' ? await checkReadOf(lookup.address.card) : undefined
  const carded = lookup?.address?.status === 'no-atom'
  return (
    <PageBackground image="wave" opacity={0.2} className={carded ? '!min-h-0' : undefined}>
      <main className={`four-sizes max-w-2xl mx-auto px-4 sm:px-6 ${carded ? 'pt-[4.5rem] lg:pt-24 pb-4 lg:pb-6' : 'pt-24 pb-28 lg:pb-16'}`}>
        {/* Etap 18: a card's own page has one line over it; the title and the big field are for a page with no card. */}
        {carded ? <CheckChange address={lookup!.address!.status === 'no-atom' ? lookup!.address!.card.name : q} q={q} /> : <CheckBox q={command ? '' : q} builder={builder} />}
        {builder && (
          <p className="mt-4 text-sm text-[#B5BDC6]" data-testid="check-builder-note">
            {CHECK_BUILDER_NOTE} {CHECK_BUILDER_REGISTER}
          </p>
        )}

        <div className={carded ? 'mt-2' : 'mt-8'}>
          {several ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="check-several">
              <p className="text-white">{CHECK_SEVERAL.line(several.length)}</p>
              <Link href={listHref(several)} className="btn-primary mt-3 h-11 px-4" data-testid="check-several-link">{CHECK_SEVERAL.link}</Link>
            </div>
          ) : command ? (
            <p className="text-white" data-testid="check-command">{command}</p>
          ) : person ? (
            <PersonNameMessage status={person.status} />
          ) : lookup?.address ? (
            <AddressAnswer answer={lookup.address} askSlug={ask?.slug ?? null} read={read} version={version} />
          ) : lookup ? (
            <CheckAnswer resolution={lookup.resolution} anchor={builder ? `#${BUILDER_ANCHOR}` : ''} wallet={wallet} asked={q} />
          ) : (
            <p className="text-sm text-[#7A838D]" data-testid="check-empty">
              {CHECK_TRY}:{' '}
              {EXAMPLES.map((e, i) => (
                <span key={e}>
                  {i > 0 && ' · '}
                  <Link href={`/check?q=${encodeURIComponent(e)}`} className="text-[#C8963C] hover:underline">{e}</Link>
                </span>
              ))}
            </p>
          )}
        </div>

        {/* Etap 17, run B: the main door is a config. Read in the browser; only ticked addresses are sent. Not under a
            card (Etap 18): "Change" leads to it. */}
        {!carded && <ConfigCheck id="config" className="mt-10" />}

        {!carded && <AddWhatYouUse id="check-add" className="mt-10" />}
      </main>
    </PageBackground>
  )
}

/** An address with no card at a permalink: nobody has said anything yet, or we can't make an item of it. */
function AddressAnswer({ answer, askSlug, read, version }: { answer: NonNullable<CheckLookup['address']>; askSlug: string | null; read?: CheckRead; version: string | null }) {
  if (answer.status === 'no-atom') {
    const { card } = answer
    return (
      <CheckResultCard
        encoded={encodeForCache(card)} askSlug={askSlug} lookedUp={answer.checked} read={read} versionNamed={version}
        builder={<BuilderDoor id={card.id} name={card.name} people={0} initialSlug={askSlug} address={card.name} />}
      />
    )
  }
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="check-item-message" data-state={answer.status}>
      <p className={answer.status === 'unchecked' ? 'text-[#B5BDC6]' : 'text-white'}>
        {answer.status === 'missing' ? itemMissing(answer.host, answer.address)
          : answer.status === 'unchecked' ? itemUnchecked(answer.host, answer.address)
          : answer.status === 'unusable' ? ITEM_UNUSABLE[answer.reason]
          : CHECK_UNREAD}
      </p>
      {answer.status === 'unusable' && <p className="mt-2 text-sm text-[#7A838D]">{ITEM_SEARCH_BY_NAME}</p>}
      {answer.status !== 'unchecked' && (
        <Link href="/agents" className="mt-3 inline-block text-sm text-[#C8963C] hover:underline">{CHECK_BROWSE}</Link>
      )}
    </div>
  )
}

function CheckAnswer({ resolution, anchor, wallet, asked }: { resolution: CheckResolution; anchor: string; wallet: string | null; asked: string }) {
  if (resolution.status === 'choose') {
    return (
      <div data-testid="check-picklist">
        <p className="text-white font-medium mb-3">{CHECK_PICK}</p>
        <ul className="space-y-2">
          {resolution.candidates.map((c) => (
            <li key={c.id}>
              <Link
                href={checkPermalink(c.id) + anchor}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 hover:border-accent/50"
              >
                <span className="min-w-0">
                  <span className="block text-white font-medium truncate">{c.name}</span>
                  {/* The short id tells two agents with one name apart. */}
                  <span className="block text-xs text-[#7A838D]">{ORIGIN_LABEL[c.origin]} · <span className="font-mono">{c.id.slice(0, 8)}…{c.id.slice(-4)}</span></span>
                </span>
                <span className="text-xs text-[#B5BDC6] flex-shrink-0">
                  {c.people === null ? '—' : c.people === 0 && !c.against ? NOBODY_VOUCHES : twoSidesShort(c.people, c.against ?? 0)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {resolution.more > 0 && <p className="mt-3 text-xs text-[#7A838D]">{checkPickMore(resolution.more)}</p>}
        {wallet && <WalletRecordLink wallet={wallet} className="mt-4" />}
      </div>
    )
  }

  if (resolution.status === 'not-found') {
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="check-notfound">
        <p className="text-white">{wallet ? CHECK_WALLET_NOT_FOUND : CHECK_NOT_FOUND}</p>
        {!wallet && <PackageReadings asked={asked} hrefOf={(address) => `/check?q=${encodeURIComponent(address)}`} className="mt-4 border-t border-white/10 pt-4" />}
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {wallet && <Link href={`/profile/${wallet}`} className="text-[#C8963C] hover:underline">{CHECK_WALLET_PROFILE}</Link>}
          <Link href="/agents" className="text-[#C8963C] hover:underline">{CHECK_BROWSE}</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="check-unread">
      <p className="text-[#B5BDC6]">{CHECK_UNREAD}</p>
    </div>
  )
}
