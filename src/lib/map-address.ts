/**
 * One field, any address (Etap 16): what /map answers for whatever a person typed. No second parser
 * and no second resolver: an address is read by lib/item-address.ts, everything else is found by the
 * resolver /check uses (lib/check-data.ts). `owner/name` is a GitHub repo.
 *
 * - A GitHub repo: what its own files list (lib/repo-read.ts).
 * - An npm or PyPI package: what the package lists in its registry.
 * - Anything whose list is not public (an MCP server, a website, an image, an agent on the list): it
 *   stands alone in the middle, with its people. The address itself is never fetched.
 * - A wallet or an ENS name: a person, with their public record.
 */

import { getAddress } from 'viem'
import { checkLookup } from './check-data'
import { parseCheckQuery, type CheckCandidate, type CheckCard } from './check-agent'
import { checkReadOf } from './check-read'
import { encodeCategory } from './item-category'
import { ensNameOf, parseItemAddress, type ItemUnusableReason } from './item-address'
import { walletOfName } from './person-by-name'
import { resolvePersonNames } from './person-names-server'
import { loadPackage, loadRepo, repoOf, type PackageCount, type PackageHost, type RepoAnswer } from './repo-read'
import { drawnToolsOf, mapToolOf, mapToolsOf } from './map-data'
import { seedOfPackage } from './package-seeds'
import { seedOfAddress } from './seed-items'
import type { MapTool } from './map-tools'
import { pictureOf } from './map-svg'
import { keepGone, keepPicture } from './map-svg-store'
import { factsOfAddress } from './registry-facts-read'
import { unreadFacts, type FactWarning, type RegistryFacts } from './registry-facts'

/** What a repo's read says, without the bare names (they are in `tools`). */
export type RepoFound = Omit<Extract<RepoAnswer, { status: 'read' }>, 'tools' | 'status'>

/**
 * What the registry says about the thing in the middle (Etap 20 A): what its card says, read with the map. `address`
 * is the page that was asked: a package's own, also where a listed tool stands in the middle for it. Not read is
 * `facts.status: 'unread'`. Left out on the home page, which asks only about the tools it draws.
 */
export interface MiddleSaid { address: string; facts: RegistryFacts; warnings: FactWarning[] }

export type MapAnswer =
  | { status: 'repo'; found: RepoFound; center: MapTool; tools: MapTool[]; registry?: MiddleSaid }
  /** The repo is there and has none of the files we read. */
  | { status: 'no-files'; repo: string; center: MapTool; registry?: MiddleSaid }
  /** `address`: the package's own. `center` is the tool our list knows it as, when it does. */
  | { status: 'package'; host: PackageHost; address: string; packages: PackageCount; center: MapTool; tools: MapTool[]; registry?: MiddleSaid }
  /**
   * What it runs on is not public. `repo`: the repo we know it by (a listed tool's own server or
   * image, a skill's repository), offered as the next address; null = none known.
   */
  | { status: 'alone'; repo: string | null; center: MapTool; registry?: MiddleSaid }
  | { status: 'person'; wallet: string; name: string | null }
  /** An ENS name that led to no one wallet: nobody has it, several do, or the read failed. */
  | { status: 'no-person'; why: 'unknown' | 'several' | 'unread'; name: string }
  | { status: 'choose'; candidates: CheckCandidate[]; more: number }
  /** The registry or GitHub says there is nothing at this address. */
  | { status: 'missing'; host: 'github' | PackageHost; address: string }
  | { status: 'unusable'; reason: ItemUnusableReason }
  /** No address, and no agent by this name or id. */
  | { status: 'nothing' }
  /** GitHub's limit: nothing of the repo could be read for now. Never said of a repo that is not there. */
  | { status: 'slow' }
  /** `host`: who did not answer; null = our own read failed. */
  | { status: 'unread'; host: 'github' | PackageHost | null }

/** The tools' own reads may take this long; the middle is asked beside them and never makes the map wait longer. */
const MIDDLE_WAIT_MS = 8_000

/** The whole read its card makes, over the same kept answers. Late or failed = not read, and said so. */
async function middleSaid(address: string): Promise<MiddleSaid> {
  const late = { facts: unreadFacts(address.startsWith('npmjs.com/') ? 'npm' : address.startsWith('pypi.org/') ? 'PyPI' : 'GitHub'), warnings: [] }
  let timer: ReturnType<typeof setTimeout> | undefined
  const { facts, warnings } = await Promise.race([
    factsOfAddress(address, true).catch(() => late),
    new Promise<typeof late>((r) => { timer = setTimeout(() => r(late), MIDDLE_WAIT_MS) }),
  ])
  clearTimeout(timer)
  return { address, facts, warnings }
}

/**
 * `drawnOnly`: the caller shows a repo's picture and its number and nothing else (the home page), so a
 * registry is asked only about the tools that are drawn (`drawnToolsOf`). Everything else is the same.
 */
export async function mapAnswerOf(raw: string, drawnOnly = false): Promise<MapAnswer> {
  const text = raw.trim()
  if (!text) return { status: 'nothing' }

  const ens = ensNameOf(text)
  if (ens) {
    const person = await walletOfName(ens)
    return person.status === 'found' ? { status: 'person', wallet: person.wallet, name: person.name } : { status: 'no-person', why: person.status, name: ens }
  }
  const q = parseCheckQuery(text)
  if (q.kind === 'wallet') {
    const names = await resolvePersonNames([q.wallet]).catch(() => ({} as Record<string, string | null>))
    return { status: 'person', wallet: getAddress(q.wallet), name: names[q.wallet.toLowerCase()] ?? null }
  }

  const repo = repoOf(text)
  if (repo) return repoAnswer(repo, drawnOnly)
  const parsed = parseItemAddress(text)
  if (parsed.status === 'item' && (parsed.item.kind === 'npm' || parsed.item.kind === 'pypi')) {
    const ref = parsed.item.existence as { host: PackageHost; name: string }
    return packageAnswer(ref.host, ref.name, parsed.item.address)
  }

  if (parsed.status === 'item' && (parsed.item.kind === 'mcp-server' || parsed.item.kind === 'website' || parsed.item.kind === 'docker')) {
    // The server or image of a tool on our list is that tool, as in any config that names it.
    const seed = parsed.item.kind === 'docker' ? seedOfPackage('image', parsed.item.address.split('/').slice(-2).join('/')) : seedOfPackage('server', parsed.item.address.split('/')[0])
    if (seed) {
      const [center, registry] = await Promise.all([mapToolOf(seed), middleSaid(seed)])
      return { status: 'alone', repo: repoOf(seed) ? seed : null, center, registry }
    }
  }

  const { resolution, card, address } = await checkLookup(text).catch(() => ({ resolution: { status: 'unread' as const }, card: null, address: null }))
  if (card) return aloneAnswer(card)
  if (address?.status === 'no-atom') return aloneAnswer(address.card)
  if (address?.status === 'missing') return { status: 'missing', host: address.host, address: address.address }
  if (address?.status === 'unchecked') return { status: 'unread', host: address.host }
  if (address?.status === 'unusable') return { status: 'unusable', reason: address.reason }
  if (resolution.status === 'choose') return { status: 'choose', candidates: resolution.candidates, more: resolution.more }
  return resolution.status === 'unread' || address ? { status: 'unread', host: null } : { status: 'nothing' }
}

async function repoAnswer(ref: { owner: string; name: string }, drawnOnly: boolean): Promise<MapAnswer> {
  const answer = await loadRepo(`${ref.owner}/${ref.name}`.toLowerCase()).catch(() => ({ status: 'unread' as const }))
  if (answer.status === 'unread') return { status: 'unread', host: 'github' }
  if (answer.status === 'slow') return { status: 'slow' }
  if (answer.status === 'missing') {
    await keepGone(`${ref.owner}/${ref.name}`).catch(() => {})
    return { status: 'missing', host: 'github', address: `github.com/${ref.owner}/${ref.name}` }
  }
  // GitHub gives a repo's spelling; when it would not answer, what was typed is kept (the read's key is lowercased).
  const spelled = answer.status === 'read' && answer.mainOnly && answer.repo === `${ref.owner}/${ref.name}`.toLowerCase() ? `${ref.owner}/${ref.name}` : answer.repo
  const center = mapToolOf(`github.com/${spelled}`)
  const said = drawnOnly ? undefined : middleSaid(`github.com/${spelled}`)
  // The README picture of this repo is made from this read and from no other (lib/map-svg-store.ts).
  const keep = (tools: readonly MapTool[]) => keepPicture(spelled, pictureOf(spelled.split('/')[1], tools)).catch(() => {})
  if (answer.status === 'no-files') {
    await keep([])
    return { status: 'no-files', repo: answer.repo, center: await center, ...(said ? { registry: await said } : {}) }
  }
  const { tools, status: _read, ...found } = answer
  const [middle, around] = await Promise.all([center, drawnOnly ? drawnToolsOf(tools) : mapToolsOf(tools)])
  // A README's dots are coloured by category: they are made from a read of every tool.
  if (!drawnOnly) await keep(around)
  return { status: 'repo', found: { ...found, repo: spelled }, center: middle, tools: around, ...(said ? { registry: await said } : {}) }
}

async function packageAnswer(host: PackageHost, name: string, address: string): Promise<MapAnswer> {
  const answer = await loadPackage(`${host}:${host === 'pypi' ? name.toLowerCase() : name}`).catch(() => ({ status: 'unread' as const }))
  if (answer.status === 'unread') return { status: 'unread', host }
  if (answer.status === 'missing') return { status: 'missing', host, address }
  // A package of a tool on our list is that tool, here as in any repo that names it: one tool, one place for its people.
  const center = seedOfPackage(host, name) ?? answer.address
  const [middle, around, registry] = await Promise.all([mapToolOf(center), mapToolsOf(answer.tools.filter((t) => t.address.toLowerCase() !== center.toLowerCase())), middleSaid(answer.address)])
  return { status: 'package', host, address: answer.address, packages: answer.packages, center: middle, tools: around, registry }
}

/** A card /check has, as the one thing in the middle. */
async function aloneAnswer(card: CheckCard): Promise<MapAnswer> {
  const [read, registry] = await Promise.all([checkReadOf(card), card.item ? middleSaid(card.item.address) : undefined])
  return {
    ...(registry ? { registry } : {}),
    status: 'alone', repo: card.item?.kind === 'github-skill' ? card.item.address.split('?')[0] : null,
    center: {
      id: card.id, address: card.item?.address ?? card.name, name: card.item ? null : card.name, kind: read.kind, in: null, from: null,
      listed: card.item ? seedOfAddress(card.item.address) !== null : false,
      category: encodeCategory(read.category),
      people: card.attesters && card.against ? { for: card.attesters.length, against: card.against.length } : null,
      sides: card.sides && (card.attesters?.length || card.against?.length) ? card.sides : null,
    },
  }
}
