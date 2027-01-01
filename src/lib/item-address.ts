/**
 * An address becomes one atom (Etap 10b, plan §5.1–§5.2).
 *
 * A tool or agent a person actually uses is named by its address — a GitHub repository, an npm or
 * PyPI package, an MCP server URL, a website. Its Intuition atom is a pure function of that
 * address: the same address gives the same document, the same CID and the same atom id on any
 * machine, with no key and no network. This is ARP's recipe, and the atom is shared with ARP:
 * ONE TOOL = ONE ATOM. AgentScore never derives a tool's atom any other way and never mints a
 * second shape (thesis mine 2).
 *
 * ── Copied from ARP, word for word ───────────────────────────────────────────────────────────────
 * `InvalidToolUrlError`, `normaliseToolUrl`, `TOOL_THING_DESCRIPTION`, `toolThing`,
 * `thingDocument`, `base32` and `thingUriOfDigest` below are copied from
 * github.com/intuition-box/ARP (branch `main`, read 2026-12-06), files
 * `packages/protocol/src/declare/tool-url.ts`, `tool-thing.ts`, `thing-cid.ts` and `agent-atom.ts`.
 * MIT License, Copyright (c) 2026 ARP contributors. One changed character in them is a different
 * atom, permanently (Intuition has no deletion): change nothing here without changing it there.
 * The tests pin real atoms ARP created on testnet 13579 (lib/__tests__/item-address.test.ts).
 *
 * ── Ours ─────────────────────────────────────────────────────────────────────────────────────────
 * What we accept as an address and what kind of thing it names (`parseItemAddress`): the kind
 * comes from the host, never from a declaration. Pure: no I/O here. Whether the thing exists is
 * asked only of fixed hosts, in lib/item-existence.ts.
 */

import { encodePacked, keccak256, sha256, stringToHex, toBytes, toHex, type Hex } from 'viem'
import { isTld } from './tlds'

// ═══ ARP's recipe (copied) ═══════════════════════════════════════════════════════════════════════

/** A URL that cannot be normalised, so no atom can be derived from it. */
export class InvalidToolUrlError extends Error {
  readonly input: string

  constructor(input: string, why: string) {
    super(`${JSON.stringify(input)} is not a usable tool URL: ${why}`)
    this.name = 'InvalidToolUrlError'
    this.input = input
  }
}

/**
 * Canonical form of a tool's URL. Deterministic, and the only input to its atom id.
 *
 * | rule | merges |
 * | --- | --- |
 * | a bare host gets `https://` | `github.com/x` with `https://github.com/x` |
 * | the scheme becomes `https` | `http://…` with `https://…` |
 * | `www.` is dropped | `www.github.com` with `github.com` |
 * | `:443` and `:80` are dropped | `https://x:443`, `http://x:80` with `https://x` |
 * | a trailing `.` on the host is dropped | `github.com.` with `github.com` |
 * | a trailing `.git` on the path is dropped | `github.com/x/y.git` with `github.com/x/y` |
 * | the fragment is dropped | `#readme` with none |
 * | a trailing `/` is dropped | `/x/` with `/x` |
 * | query keys are sorted | `?b=2&a=1` with `?a=1&b=2` |
 *
 * The path's **case is kept**. Applying it twice gives the same URL as applying it once.
 */
export function normaliseToolUrl(input: string): string {
  const trimmed = input.trim()
  if (trimmed.length === 0) throw new InvalidToolUrlError(input, 'empty')

  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`

  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    throw new InvalidToolUrlError(input, 'not parseable as a URL')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InvalidToolUrlError(input, `scheme ${url.protocol} is not http or https`)
  }
  if (url.hostname.length === 0) throw new InvalidToolUrlError(input, 'no host')

  // Each strip repeats until nothing changes, so the function is idempotent: a stored, already
  // normalised URL derives the same atom again (`/x/.git` once stripped `.git` and left `/x/`).
  const host = url.hostname.replace(/\.+$/, '').replace(/^(?:www\.)+/, '')
  const path = url.pathname.replace(/(?:\.git|\/)+$/, '')

  const params = [...new URLSearchParams(url.search).entries()].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )
  const query = params.length === 0 ? '' : `?${new URLSearchParams(params).toString()}`

  // `URL` already drops the scheme's own default (`""` for 443 on https). The scheme is forced to
  // https, so either web default is the default of the URL this returns: `http://host:443` and
  // `http://host:80` both name `https://host`.
  const port = url.port === '' || url.port === '80' || url.port === '443' ? '' : `:${url.port}`

  return `https://${host}${port}${path}${query}`
}

/** The four fields the recipe takes. Everything else in the document is fixed. */
export type ToolThing = {
  name: string
  description: string
  image: string
  url: string
}

/** The one description every tool atom carries. Fixed, so it contributes nothing to the hash. */
export const TOOL_THING_DESCRIPTION =
  'A tool identified by its URL, so every declaration of its use lands on one atom.'

/**
 * The Thing for a tool URL. Every field derives from {@link normaliseToolUrl}'s output.
 * `name` is the normalised URL without its scheme: what a reader of the graph sees as the label.
 */
export function toolThing(url: string): ToolThing {
  const normalised = normaliseToolUrl(url)
  return {
    name: normalised.slice('https://'.length),
    description: TOOL_THING_DESCRIPTION,
    image: '',
    url: normalised,
  }
}

/**
 * The exact bytes that get pinned: the schema.org wrapper, keys in **sorted** order, no whitespace.
 * `JSON.stringify` is the reference implementation: it escapes the way the pinning API does, and
 * it leaves non-ASCII unescaped.
 */
export function thingDocument(thing: ToolThing): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Thing',
    description: thing.description,
    image: thing.image,
    name: thing.name,
    url: thing.url,
  })
}

/** RFC 4648 base32, lowercase, unpadded — the multibase `b` alphabet. */
function base32(bytes: Uint8Array): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567'
  let bits = 0
  let value = 0
  let out = ''
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += alphabet[(value << (5 - bits)) & 31]
  return out
}

/**
 * `ipfs://<cid>` from the sha2-256 digest of {@link thingDocument}'s bytes — CIDv1, raw codec,
 * sha2-256, base32. The four-byte prefix is the CID header: `0x01` version 1, `0x55` raw codec,
 * `0x12` sha2-256, `0x20` digest length.
 */
export function thingUriOfDigest(digest: Uint8Array): string {
  const cid = new Uint8Array(4 + digest.length)
  cid.set([0x01, 0x55, 0x12, 0x20])
  cid.set(digest, 4)
  return `ipfs://b${base32(cid)}`
}

/** `ipfs://<cid>` for a Thing. */
export function thingUri(thing: ToolThing): string {
  return thingUriOfDigest(toBytes(sha256(toBytes(thingDocument(thing))) as Hex))
}

/** `ipfs://<cid>` of a tool's Thing — the atom's `data`, computable before anything is pinned. */
export function toolAtomUri(url: string): string {
  return thingUri(toolThing(url))
}

/** The exact bytes to pin for a tool's atom to be readable. */
export function toolThingDocument(url: string): string {
  return thingDocument(toolThing(url))
}

// ═══ Ours: the atom id ═══════════════════════════════════════════════════════════════════════════

/** MultiVault's salt for atom ids: `keccak256("ATOM_SALT")`. */
const ATOM_SALT = keccak256(toHex('ATOM_SALT'))

/**
 * The atom id MultiVault gives these atom data: `keccak256(ATOM_SALT ‖ keccak256(data))`, the
 * contract's own `calculateAtomId`. Written out here (four lines of viem) so that a server page
 * reading an address does not load the whole Intuition SDK; a test holds it equal to the SDK's
 * function, and the vectors are real atoms on testnet 13579.
 */
export function atomIdOfUri(atomUri: string): `0x${string}` {
  return keccak256(encodePacked(['bytes32', 'bytes'], [ATOM_SALT, keccak256(stringToHex(atomUri) as Hex)]))
}

// ═══ Ours: what we accept as an address ══════════════════════════════════════════════════════════

/** The kind of thing an address names. From the host and the path, never from a declaration. */
export type ItemKind =
  | 'github-repo'
  | 'github-skill'
  | 'npm'
  | 'pypi'
  | 'docker'
  | 'x-account'
  | 'mcp-server'
  | 'website'

/** Where existence can be asked: only these fixed hosts (lib/item-existence.ts). null = never asked. */
export type ItemExistenceRef =
  | { host: 'github'; owner: string; repo: string }
  | { host: 'npm'; name: string }
  | { host: 'pypi'; name: string }

export interface ItemAddress {
  /** The address: the normalised URL without `https://`. This is the atom's label. */
  address: string
  /** The normalised URL. */
  url: string
  kind: ItemKind
  /** The atom's data: `ipfs://<cid>` of the Thing document. */
  atomUri: string
  /** The atom id — whether or not the atom exists yet. */
  atomId: `0x${string}`
  /** Where to ask whether it exists; null = a kind we never fetch. */
  existence: ItemExistenceRef | null
}

export type ItemParse =
  | { status: 'item'; item: ItemAddress }
  /** Reads as an address, but not one we can name a thing by (`github.com/acme` is a user, not a repo). */
  | { status: 'unusable'; input: string; reason: ItemUnusableReason }
  /** An ENS name: a person, never a tool. No atom is ever derived from it (Etap 16). */
  | { status: 'person'; name: string }
  /** Not an address at all: a name, an id — the caller's other lookups apply. */
  | { status: 'not-an-address' }

export type ItemUnusableReason =
  | 'github-not-a-repo'
  | 'npm-not-a-package'
  | 'pypi-not-a-project'
  | 'docker-not-an-image'
  | 'x-not-an-account'
  | 'private-host'
  | 'has-port'
  | 'has-credentials'
  /** `io.github.owner/server`: a name in the MCP registry, not a website (Etap 19 A). */
  | 'mcp-registry-name'

/**
 * The ENS name in what a person typed, or null. `.eth` is no web domain: whatever ends in it, with a
 * scheme or a path around it or not, names a person. Read before anything else, so that nobody can
 * pay to create an atom of a person as a tool (Etap 16). Kept as typed: names are compared case-folded.
 */
export function ensNameOf(raw: string | null | undefined): string | null {
  const host = (raw ?? '').trim().replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '').replace(/\.$/, '')
  return /^[^\s/@:]+\.eth$/i.test(host) ? host : null
}

/**
 * A name as the official MCP registry writes it (`io.github.github/github-mcp-server`): the maker's domain
 * backwards, one slash, the server's name. Read as an address it was a website called `io.github.github`, and a
 * person could have paid for that atom (Etap 19 A). Recognised by what cannot be a website:
 *  - `io.github.<owner>/<name>`, with or without a scheme;
 *  - a name that starts with `com.` and has no scheme (`com.microsoft/azure`);
 *  - a host whose last label is no top-level domain, without a scheme (`ai.smithery/server`, `app.linear/linear`).
 * `app.zerion.io/swap` is a page and stays one. Resolving the name is run C's work: until then it is refused.
 */
export function mcpRegistryNameOf(raw: string | null | undefined): string | null {
  const m = /^(https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z0-9-]+)\/([a-z0-9][a-z0-9._-]*)\/?$/i.exec((raw ?? '').trim())
  if (!m) return null
  const host = m[2].toLowerCase()
  const last = host.slice(host.lastIndexOf('.') + 1)
  const named = /^io\.github\.[a-z0-9-]+$/.test(host) || (!m[1] && (host.startsWith('com.') || !isTld(last)))
  // A machine's own name (`printer.local/x`) has its own refusal.
  return named && !/^\d+$/.test(last) && !/^(?:local|localhost|internal)$/.test(last) ? `${m[2]}/${m[3]}` : null
}

/** The Thing of an already canonical address (a seed entry, an atom's label). Throws on an invalid one. */
export function itemOfAddress(address: string, kind?: ItemKind): ItemAddress {
  const parsed = parseItemAddress(address)
  if (parsed.status !== 'item') throw new InvalidToolUrlError(address, 'not an address AgentScore accepts')
  return kind ? { ...parsed.item, kind } : parsed.item
}

/** One token, a dotted host with a letters-only last label, optionally a scheme: `github.com/x/y`, `https://cursor.com`. */
const ADDRESS_SHAPE = /^(?:https?:\/\/)?(?:[^\s/@]+@)?(?:[a-z0-9-]+\.)+[a-z]{2,}\.?(?::\d+)?(?:[/?#]\S*)?$/i

/** First path segments on github.com that are GitHub's own pages, not an owner. */
const GITHUB_RESERVED = new Set([
  'about', 'apps', 'collections', 'contact', 'customer-stories', 'enterprise', 'explore', 'features', 'issues',
  'login', 'marketplace', 'new', 'notifications', 'orgs', 'organizations', 'pricing', 'pulls', 'search', 'security',
  'settings', 'signup', 'site', 'sponsors', 'team', 'topics', 'trending', 'users',
])
const GITHUB_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/
const GITHUB_REPO = /^[A-Za-z0-9._-]{1,100}$/
const NPM_NAME = /^(?:@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i
const PYPI_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/
const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/
const X_RESERVED = new Set(['home', 'explore', 'search', 'i', 'settings', 'notifications', 'messages', 'intent', 'share', 'hashtag', 'login', 'signup'])

function build(url: string, kind: ItemKind, existence: ItemExistenceRef | null): ItemAddress {
  const thing = toolThing(url)
  const atomUri = thingUri(thing)
  return { address: thing.name, url: thing.url, kind, atomUri, atomId: atomIdOfUri(atomUri), existence }
}

/**
 * Read what a person pasted as an address. A known host is reduced to the one address its thing
 * has (a GitHub link to a file names the repository; an npm link to a version names the package),
 * so two links to one thing give one atom. Letter case is kept as typed: GitHub's own spelling is
 * applied by the existence check, which is the only place that knows it.
 */
export function parseItemAddress(raw: string | null | undefined): ItemParse {
  const input = (raw ?? '').trim()
  const person = ensNameOf(input)
  if (person) return { status: 'person', name: person }
  const unusable = (reason: ItemUnusableReason): ItemParse => ({ status: 'unusable', input, reason })
  // Before the address's own shape: an owner may end in a digit (`io.github.user1/server`), a web domain may not.
  if (mcpRegistryNameOf(input)) return unusable('mcp-registry-name')
  if (!input || /\s/.test(input) || !ADDRESS_SHAPE.test(input)) return { status: 'not-an-address' }
  let url: URL
  try {
    // The recipe drops a `user:pass@` silently; a link that carries one is refused before it.
    const typed = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`)
    if (typed.username || typed.password) return unusable('has-credentials')
    url = new URL(normaliseToolUrl(input))
  } catch {
    return { status: 'not-an-address' }
  }
  if (url.port) return unusable('has-port')
  const host = url.hostname.toLowerCase()
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return unusable('private-host')
  const seg = url.pathname.split('/').filter(Boolean)

  if (host === 'github.com') {
    const [owner, repo] = seg
    if (!owner || !repo || GITHUB_RESERVED.has(owner.toLowerCase()) || !GITHUB_NAME.test(owner) || !GITHUB_REPO.test(repo)) return unusable('github-not-a-repo')
    // ARP's form for a skill inside a repository: `?skill=<name>` and nothing else.
    const skill = seg.length === 2 ? url.searchParams.get('skill') : null
    const base = `https://github.com/${owner}/${repo}`
    return {
      status: 'item',
      item: build(skill ? `${base}?skill=${encodeURIComponent(skill)}` : base, skill ? 'github-skill' : 'github-repo', { host: 'github', owner, repo }),
    }
  }

  if (host === 'npmjs.com' || host === 'npmjs.org') {
    if (seg[0] !== 'package') return unusable('npm-not-a-package')
    const name = seg[1]?.startsWith('@') ? `${seg[1]}/${seg[2] ?? ''}` : seg[1] ?? ''
    if (!NPM_NAME.test(name)) return unusable('npm-not-a-package')
    return { status: 'item', item: build(`https://npmjs.com/package/${name}`, 'npm', { host: 'npm', name }) }
  }

  if (host === 'pypi.org') {
    if (seg[0] !== 'project' || !seg[1] || !PYPI_NAME.test(seg[1])) return unusable('pypi-not-a-project')
    // PyPI's own form of a project name (PEP 503): lowercase, runs of - _ . are one hyphen.
    const name = seg[1].toLowerCase().replace(/[-_.]+/g, '-')
    return { status: 'item', item: build(`https://pypi.org/project/${name}`, 'pypi', { host: 'pypi', name }) }
  }

  if (host === 'hub.docker.com') {
    const image = seg[0] === 'r' && seg[1] && seg[2] ? `r/${seg[1]}/${seg[2]}` : seg[0] === '_' && seg[1] ? `_/${seg[1]}` : null
    if (!image) return unusable('docker-not-an-image')
    return { status: 'item', item: build(`https://hub.docker.com/${image.toLowerCase()}`, 'docker', null) }
  }

  if (host === 'x.com' || host === 'twitter.com') {
    const handle = seg[0]?.replace(/^@/, '') ?? ''
    if (seg.length !== 1 || !X_HANDLE.test(handle) || X_RESERVED.has(handle.toLowerCase())) return unusable('x-not-an-account')
    return { status: 'item', item: build(`https://x.com/${handle}`, 'x-account', null) }
  }

  // Anything else: the host and its path. The query is dropped — it can carry a person's own
  // values (a key, a search), and an address names a thing, not a request.
  const address = `https://${host}${url.pathname}`
  const mcp = host.startsWith('mcp.') || host.includes('.mcp.') || /\/(?:mcp|sse)$/i.test(url.pathname.replace(/\/+$/, ''))
  return { status: 'item', item: build(address, mcp ? 'mcp-server' : 'website', null) }
}

// ═══ Ours: reading an atom back as an item ═══════════════════════════════════════════════════════

/** The atom columns the item reads use. */
export interface ItemAtomRow {
  term_id: string
  label: string | null
  type: string | null
  data: string | null
  created_at?: string | null
}

/**
 * The item an atom is, when the atom has the recipe's shape: a `Thing` whose data are exactly the
 * URI the recipe gives for its own label. Anything else (a `TextObject` with the same words, a
 * Thing somebody pinned by hand with another description) is not a tool atom: null. Its spelling
 * is the atom's — we never re-spell an atom that exists.
 */
export function itemOfAtom(row: ItemAtomRow): ItemAddress | null {
  if (row.type !== 'Thing' || !row.label || !row.data) return null
  // An atom somebody made of an ENS name is not a tool, whatever its shape.
  if (ensNameOf(row.label)) return null
  try {
    const thing = toolThing(`https://${row.label}`)
    if (thing.name !== row.label) return null
    const atomUri = thingUri(thing)
    if (atomUri !== row.data) return null
    const atomId = atomIdOfUri(atomUri)
    if (atomId.toLowerCase() !== row.term_id.toLowerCase()) return null
    const parsed = parseItemAddress(row.label)
    const mine = parsed.status === 'item' && parsed.item.atomId === atomId ? parsed.item : null
    return { address: thing.name, url: thing.url, kind: mine?.kind ?? kindOfUnparsed(thing.url), atomUri, atomId, existence: mine?.existence ?? null }
  } catch {
    return null
  }
}

/** The kind of an existing tool atom our own parser would spell differently (ARP keeps a Docker image's capitals). */
function kindOfUnparsed(url: string): ItemKind {
  const u = new URL(url)
  const host = u.hostname
  if (host === 'github.com') return u.searchParams.has('skill') ? 'github-skill' : 'github-repo'
  if (host === 'npmjs.com') return 'npm'
  if (host === 'pypi.org') return 'pypi'
  if (host === 'hub.docker.com') return 'docker'
  if (host === 'x.com') return 'x-account'
  return host.startsWith('mcp.') || host.includes('.mcp.') || /\/(?:mcp|sse)$/i.test(u.pathname) ? 'mcp-server' : 'website'
}

/** `%`, `_` and `\` are wildcards in a GraphQL `_ilike`: escaped, the pattern matches the address and only its letter case varies. */
export function ilikeExact(address: string): string {
  return address.replace(/[\\%_]/g, (c) => `\\${c}`)
}
