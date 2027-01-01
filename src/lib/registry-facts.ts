/**
 * What a thing's registry says about it (Etap 17, run B). Pure: no I/O; the reads are
 * lib/registry-facts-read.ts.
 *
 * Registries' facts are their own block, as ARP's reports are (lib/arp-usage.ts). They are never
 * people: the tier, the people count, the people order, the stats and the "First 100" mark never
 * read them (registry-never-counts.test.ts walks their imports). A failed read is `unread`, never
 * "clean". No warning is not safety: NO_WARNING_LINE says so, wherever the block is shown.
 *
 * Every sentence a screen or an answer prints about a fact is made here, from the registry's own
 * words where it has any. A registry's message is somebody else's text: it is quoted, stripped of
 * control and direction characters, and cut at MESSAGE_SHOWN_MAX.
 */

import type { ItemExistenceRef } from './item-address'
import type { GithubDoc, RegistryDoc } from './registry-docs'

/** A registry's own message is shown this long at most. */
export const MESSAGE_SHOWN_MAX = 200
/** "First published less than this many days ago" is said. */
export const NEW_RELEASE_DAYS = 30
/** At most this many advisory ids are listed. */
export const ADVISORY_IDS_MAX = 5

/** The sources a fact can come from, by the name printed. */
export type FactsSource = 'npm' | 'PyPI' | 'GitHub' | 'OSV'

/**
 * `read`: everything asked for was read. `partial`: the registry answered, something beside it did
 * not (`unread` names it). `unread`: the registry itself did not answer; nothing is known, and that
 * is not "no warnings". `none`: there is no registry to ask about this (a website, an MCP server
 * URL, a registry agent, or an answer about no single thing).
 */
export type FactsStatus = 'read' | 'partial' | 'unread' | 'none'

export interface RegistryFacts {
  status: FactsStatus
  /** The sources that answered. */
  sources: FactsSource[]
  /** The registry marks it deprecated: its own message, cut and cleaned. null = it does not. */
  deprecated: { source: FactsSource; message: string } | null
  /** npm keeps this name with a "security holding package" in place of a package. null = not read. */
  securityHold: boolean | null
  /** GitHub marks the repository archived (a package: the repository that confirms it). null = not known. */
  archived: boolean | null
  /** Known advisories for the latest version (OSV). null = not read, or nothing to ask OSV about. */
  advisories: { count: number; ids: string[] } | null
  /**
   * The repository a package names, and whether that repository's own files name the package back.
   * `confirmed: null` = not known: it could not be read (then `unread` names GitHub), or the repository's
   * file is a workspace's root and the package names no folder of it.
   */
  repository: { address: string; confirmed: boolean | null } | null
  firstReleaseAt: string | null
  lastReleaseAt: string | null
  /** When this was put together, ISO 8601; null when nothing was read. */
  readAt: string | null
  /** The latest release was yanked (PyPI), with the reason its maintainers gave. null = it was not. */
  yanked: { source: FactsSource; version: string | null; reason: string | null } | null
  /** The sources that were asked and did not answer. */
  unread: FactsSource[]
  /** The version the registries were asked about: always the latest. null = not read, or a thing with no versions (a repository). */
  version: string | null
  /** The version the caller named, in a command, a config or a page's address. null = none. It is not what was checked, unless it is the latest. */
  versionNamed: string | null
}

/** What the reads brought back for one address. `null` = that read failed; `undefined` = it was not asked. */
export interface FactsParts {
  ref: ItemExistenceRef
  doc: RegistryDoc | null
  /** npm only: the registry's own times for the package's versions. */
  times?: { firstReleaseAt: string | null; lastReleaseAt: string | null } | null
  /** OSV's ids for the latest version; `more`: OSV has further pages. */
  advisories?: { ids: string[]; more: boolean } | null
  /** The repository the package names, and what that repository's own file says. */
  /** `looked: true`: the repository's file was read and it is a workspace's root: not known, and not a failed read. */
  /** `sameHands`: the package and the one that repository names (`names`) share a maintainer in their registry; null = not known, 'unread' = the registry's list did not answer. */
  repository?: { address: string; confirmed: boolean | null; names: string | null; looked?: boolean; sameHands?: boolean | null | 'unread' } | null
  /** The GitHub document of the repository that confirms the package. */
  repositoryDoc?: GithubDoc | null
}

export type WarningKind = 'hold' | 'repository' | 'deprecated' | 'yanked' | 'advisory' | 'archived' | 'new'

export interface FactWarning { kind: WarningKind; text: string }

/**
 * Worst first: the order of the warnings of one thing, and of a list of things. The placeholder, then what the
 * registry itself says of it (deprecated, yanked), then known advisories, an archived repository, and only then a
 * repository that is not confirmed: loadsh opens with npm's own "typosquat", not with a link.
 */
export const WARNING_WEIGHT: Record<WarningKind, number> = { hold: 100, deprecated: 90, yanked: 85, advisory: 70, archived: 60, repository: 50, new: 20 }

export interface FactsView {
  facts: RegistryFacts
  warnings: FactWarning[]
}

export const SOURCE_NAME: Record<ItemExistenceRef['host'], FactsSource> = { npm: 'npm', pypi: 'PyPI', github: 'GitHub' }

/** The one sentence about what the absence of a warning means. Shown wherever the block is. */
export const NO_WARNING_LINE = 'No warning is not safety: it only means these sources flagged nothing.'
/** What `facts.status: "unread"` means, in one sentence. */
export const FACTS_UNREAD_LINE = 'Couldn’t read what its registry says right now. That is not “no warnings”.'
export const FACTS_NONE_LINE = 'There is no registry to ask about this.'

/** Nothing to ask: no registry stands behind the address, or the answer names no single thing. */
export const NO_FACTS: RegistryFacts = {
  status: 'none', sources: [], deprecated: null, securityHold: null, archived: null, advisories: null, repository: null,
  firstReleaseAt: null, lastReleaseAt: null, readAt: null, yanked: null, unread: [], version: null, versionNamed: null,
}

/** The registry was asked and did not answer. */
export function unreadFacts(source: FactsSource): RegistryFacts {
  return { ...NO_FACTS, status: 'unread', unread: [source] }
}

/**
 * Somebody else's words, made harmless to print and to hand to an agent: control characters and
 * line breaks become spaces, direction and zero-width marks are dropped, a double quote becomes a
 * single one (the sentence around it closes the quotation, never the message), and it is cut.
 */
export function quotedWords(raw: string, max: number = MESSAGE_SHOWN_MAX): string {
  const clean = raw
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F]+/g, ' ')
    .replace(/["“”]/g, '\'')
    .replace(/`/g, '\'')
    .replace(/\s+/g, ' ')
    .trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean
}

/** npm's placeholder for a name it took back: the version ends in `-security` and the package says what it is. */
export function isSecurityHold(doc: { version: string | null; description: string | null; repository: { url: string } | null }): boolean {
  if (!doc.version || !/-security$/i.test(doc.version)) return false
  return /^security holding package$/i.test(doc.description ?? '') || /github\.com[/:]npm\/security-holder(?:\.git)?$/i.test(doc.repository?.url ?? '')
}

const GITHUB_PART = '[A-Za-z0-9._-]{1,100}'

/**
 * The GitHub repository a registry entry names, as `github.com/owner/repo`; null = it names none we
 * can read. Takes the forms package.json allows (`git+https://…`, `git@github.com:…`, `github:o/r`,
 * `o/r`) and a plain link. A link deeper into a repository names that repository.
 */
export function githubRepoOf(raw: string | null | undefined): string | null {
  const s = (raw ?? '').trim()
  if (!s) return null
  const short = new RegExp(`^(?:github:)?(${GITHUB_PART})/(${GITHUB_PART})$`).exec(s)
  const long = new RegExp(`^(?:git\\+)?(?:https?://|git://|ssh://git@|git@)(?:www\\.)?github\\.com[/:](${GITHUB_PART})/(${GITHUB_PART})(?:[/#?].*)?$`, 'i').exec(s)
  const m = short ?? long
  if (!m) return null
  const repo = m[2].replace(/\.git$/i, '')
  if (!repo || /^\.+$/.test(m[1]) || /^\.+$/.test(repo)) return null
  return `github.com/${m[1]}/${repo}`
}

/** The repository a PyPI project names: a link whose label says source or repository first, then any GitHub link it lists. */
export function pypiRepoOf(urls: ReadonlyArray<{ label: string; url: string }>): string | null {
  const repos = urls.map((u) => ({ label: u.label, repo: githubRepoOf(u.url) })).filter((u): u is { label: string; repo: string } => u.repo !== null)
  return (repos.find((u) => /source|repo|code|github/i.test(u.label)) ?? repos[0])?.repo ?? null
}

/** A PyPI name as PEP 503 compares it. */
export const pypiName = (name: string): string => name.toLowerCase().replace(/[-_.]+/g, '-')

const daysBetween = (from: string, now: number): number => Math.floor((now - Date.parse(from)) / 86_400_000)

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** The registry's own words about a placeholder, as the answer opens with them. */
export const HOLD_WORDS = 'npm says: "security holding package".'
export const HOLD_MEANS = 'npm keeps this name with a placeholder in place of a package.'

/**
 * The public facts and their warnings from what the reads brought back. `full: false` = only the
 * registry's own document and OSV were asked (the map's marks): dates and the repository are then
 * simply not there, and nothing about them is `unread`.
 */
export function factsOf(parts: FactsParts, now: number = Date.now()): FactsView {
  const source = SOURCE_NAME[parts.ref.host]
  const doc = parts.doc
  if (!doc) return { facts: unreadFacts(source), warnings: [] }
  // The registry answered that there is nothing by this name: nothing to say about it.
  if (!doc.found) return { facts: { ...NO_FACTS, status: 'read', sources: [source], readAt: new Date(now).toISOString() }, warnings: [] }

  const sources: FactsSource[] = [source]
  const unread: FactsSource[] = []
  const warnings: FactWarning[] = []
  const facts: RegistryFacts = { ...NO_FACTS, status: 'read', sources, unread, readAt: new Date(now).toISOString() }

  if (doc.source !== 'github') facts.version = doc.version

  if (doc.source === 'npm') {
    facts.securityHold = isSecurityHold(doc)
    if (facts.securityHold) warnings.push({ kind: 'hold', text: `${HOLD_WORDS} ${HOLD_MEANS}` })
    if (doc.deprecated) {
      facts.deprecated = { source, message: quotedWords(doc.deprecated) }
      warnings.push({ kind: 'deprecated', text: `Deprecated. npm says: "${facts.deprecated.message}"` })
    }
    if (parts.times === null) unread.push('npm')
    else if (parts.times) {
      facts.firstReleaseAt = parts.times.firstReleaseAt
      facts.lastReleaseAt = parts.times.lastReleaseAt
    }
  }
  if (doc.source === 'pypi') {
    facts.securityHold = false
    if (doc.inactive) {
      facts.deprecated = { source, message: 'Development Status :: 7 - Inactive' }
      warnings.push({ kind: 'deprecated', text: 'Deprecated. PyPI lists it as "Development Status :: 7 - Inactive".' })
    }
    if (doc.yanked) {
      const reason = doc.yankedReason ? quotedWords(doc.yankedReason) : null
      facts.yanked = { source, version: doc.version, reason }
      warnings.push({ kind: 'yanked', text: `Its latest release${doc.version ? ` (${quotedWords(doc.version, 40)})` : ''} was yanked.${reason ? ` PyPI says: "${reason}"` : ''}` })
    }
    facts.firstReleaseAt = doc.firstReleaseAt
    facts.lastReleaseAt = doc.lastReleaseAt
  }
  if (doc.source === 'github') {
    facts.securityHold = false
    facts.archived = doc.archived
    facts.firstReleaseAt = doc.createdAt
    facts.lastReleaseAt = doc.pushedAt
    if (doc.archived) warnings.push({ kind: 'archived', text: 'GitHub says this repository is archived: it is read-only.' })
  }

  if (parts.repository) {
    const r = parts.repository
    facts.repository = { address: r.address, confirmed: r.confirmed }
    if (r.confirmed === null && !r.looked) unread.push('GitHub')
    else if (!sources.includes('GitHub')) sources.push('GitHub')
    if (r.sameHands === 'unread' && !unread.includes(source)) unread.push(source)
    // Only when it is known that nobody keeps both: a project that moved on to a new name in its own repository is
    // no warning, and neither is a list of maintainers that was not read (`factLines` says the link is not confirmed).
    if (r.confirmed === false && r.names && r.sameHands === false) {
      warnings.push({ kind: 'repository', text: `It names ${r.address} as its repository, but that repository’s own file names another package: "${quotedWords(r.names, 80)}".` })
    }
    if (r.confirmed === true) {
      if (parts.repositoryDoc === null) {
        if (!unread.includes('GitHub')) unread.push('GitHub')
      } else if (parts.repositoryDoc?.found) {
        facts.archived = parts.repositoryDoc.archived
        if (parts.repositoryDoc.archived) warnings.push({ kind: 'archived', text: `GitHub says its repository (${r.address}) is archived: it is read-only.` })
      }
    }
  }

  if (parts.advisories === null) unread.push('OSV')
  else if (parts.advisories) {
    const ids = parts.advisories.ids
    sources.push('OSV')
    facts.advisories = { count: ids.length, ids: ids.slice(0, ADVISORY_IDS_MAX) }
    if (ids.length > 0) {
      const more = ids.length - facts.advisories.ids.length
      const version = doc.source !== 'github' && doc.version ? ` (${quotedWords(doc.version, 40)})` : ''
      warnings.push({
        kind: 'advisory',
        text: `OSV lists ${parts.advisories.more ? 'more than ' : ''}${plural(ids.length, 'known advisory', 'known advisories')} for its latest version${version}: ${facts.advisories.ids.join(', ')}${more > 0 ? ` and ${more} more` : ''}.`,
      })
    }
  }

  if (facts.firstReleaseAt) {
    const days = daysBetween(facts.firstReleaseAt, now)
    if (days >= 0 && days < NEW_RELEASE_DAYS) {
      const when = days === 0 ? 'today' : `${plural(days, 'day', 'days')} ago`
      warnings.push({ kind: 'new', text: doc.source === 'github' ? `New: GitHub says this repository was created ${when}.` : `New: ${source} says it was first published ${when}.` })
    }
  }

  if (unread.length > 0) facts.status = 'partial'
  warnings.sort((a, b) => WARNING_WEIGHT[b.kind] - WARNING_WEIGHT[a.kind])
  return { facts, warnings }
}

/** How bad the worst warning is; 0 = none. The order of a checked list. */
export const worstOf = (warnings: readonly FactWarning[]): number => warnings.reduce((max, w) => Math.max(max, WARNING_WEIGHT[w.kind]), 0)

// ─── The block's own words (every screen prints these; no screen writes its own) ─────────────────

export const REGISTRY_SAYS = {
  heading: 'What its registry says',
  reading: 'Reading what its registry says…',
  unread: FACTS_UNREAD_LINE,
  none: FACTS_NONE_LINE,
  noWarning: NO_WARNING_LINE,
  /** The map's panel keeps the dates and the repository here. */
  details: 'Details',
  /** The mark on a tool with a warning (the map, a checked list). */
  mark: 'Warning',
  /** A package and a repository that name each other: two addresses, two counts. */
  related: { repository: 'Its repository', package: 'Its package' },
  relatedApart: 'It has its own people. They are never added to this one’s.',
  relatedUnread: 'couldn’t read who has spoken about it',
  /** The block is about a package that belongs to the tool on the page. */
  about: (page: string) => `About ${page}, the package this was named by.`,
} as const

const day = (iso: string) => iso.slice(0, 10)
const listed = (names: readonly string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** Is the version a caller named the latest one? Written as each registry compares them; in doubt it is not. */
export function isLatest(address: string, version: string, latest: string): boolean {
  const plain = (v: string) => {
    const bare = v.trim().replace(/^[v=]+/i, '').toLowerCase()
    return address.startsWith('pypi.org/') ? bare.replace(/(?:\.0)+$/, '') : bare.replace(/\+.*$/, '')
  }
  return plain(version) === plain(latest)
}

type Versions = Pick<RegistryFacts, 'sources' | 'version' | 'versionNamed'>

/**
 * What no warning is about (Etap 20 A): "No warnings for its latest version (1.32.3) from npm, GitHub, OSV". `from`
 * left out: the closed row of a card, whose opened part names them. The
 * registries are asked about the latest version and no other, so the line says so wherever it is printed.
 */
export const noWarningsFrom = (version: string | null, from?: string): string => `No warnings${version ? ` for its latest version (${quotedWords(version, 40)})` : ''}${from ? ` from ${from}` : ''}`

/** "server-github asks for 1.0.1. That version was not checked." null = none was named, or it is the latest. */
export function otherVersionLine(facts: Versions, who: string = 'You'): string | null {
  const { version, versionNamed } = facts
  if (!versionNamed || (version && isLatest(facts.sources[0] === 'PyPI' ? 'pypi.org/' : '', versionNamed, version))) return null
  return `${who === 'You' ? 'You asked' : `${who} asks`} for ${quotedWords(versionNamed, 40)}. That version was not checked.`
}

/**
 * The first line when nothing was flagged: "No warnings from npm, GitHub and OSV." Only the sources that answered
 * everything they were asked; one that did not, or did in part, is named by `partLine` as not read. null = none did.
 */
export function noWarningsLine(facts: Pick<RegistryFacts, 'sources' | 'unread' | 'version'>): string | null {
  const read = facts.sources.filter((s) => !facts.unread.includes(s))
  return read.length > 0 ? `${noWarningsFrom(facts.version, listed(read))}.` : null
}

type RegistryReadLike = { status: 'reading' } | { status: 'failed' } | { status: 'read'; block: { facts: Pick<RegistryFacts, 'status' | 'sources' | 'unread' | 'version' | 'versionNamed'>; warnings: readonly unknown[] } }

/**
 * The closed row's answer (2026-12-30), over every page a thing is known by: "2 warnings", "No warnings for its latest
 * version (1.32.3)" (a repository has none: "No warnings from GitHub"), "Couldn’t read OSV", or two of them together. What was not read is always said beside the rest, so
 * an unread source is never taken for a clean one. Why no warning is not enough stands in the opened row. With no
 * warning it also says when another version was asked for (`who`: the thing that asks for it) and not checked.
 */
export function registryAnswer(reads: readonly RegistryReadLike[], who?: string): string {
  if (reads.some((r) => r.status === 'reading')) return 'Reading…'
  const facts = reads.flatMap((r) => (r.status === 'read' ? [r.block.facts] : []))
  const warnings = reads.reduce((n, r) => n + (r.status === 'read' ? r.block.warnings.length : 0), 0)
  const whole = (names: readonly FactsSource[]) => [...new Set(names)]
  // A source that did not answer for one of the pages is not named as read for any.
  const missed = whole(facts.flatMap((f) => f.unread))
  const answered = whole(facts.flatMap((f) => f.sources)).filter((s) => !missed.includes(s))
  const versions = facts.flatMap((f) => (f.version ? [f.version] : []))
  // Everybody asked has answered: the version is what the closed row says, and who was asked stands in the opened one.
  const noWarnings = (from: string) => (versions.length > 1 ? `No warnings for their latest versions${missed.length > 0 ? ` from ${from}` : ''}` : versions[0] && missed.length === 0 ? noWarningsFrom(versions[0]) : noWarningsFrom(versions[0] ?? null, from))
  const other = warnings > 0 || answered.length === 0 ? null : facts.map((f) => otherVersionLine(f, who)).find((l) => l !== null)?.replace(/\.$/, '') ?? null
  const unread = missed.map((s) => (facts.some((f) => f.sources.includes(s)) ? `part of ${s}` : s))
  const said = [
    warnings > 0 ? `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}` : answered.length > 0 ? noWarnings(answered.join(', ')) : null,
    unread.length > 0 ? `Couldn’t read ${unread.join(', ')}` : reads.some((r) => r.status === 'failed') || facts.some((f) => f.status === 'unread') ? 'Couldn’t read it right now' : null,
    other,
  ].filter((s): s is string => s !== null)
  return said.length > 0 ? said.join('. ') : 'No registry to ask'
}

/** The plain lines under the warnings: what was read, with nothing judged. What was not read is `partLine`'s. */
export function factLines(facts: RegistryFacts): string[] {
  if (facts.status === 'none' || facts.status === 'unread') return []
  const lines: string[] = []
  const first = facts.sources[0]
  if (facts.firstReleaseAt || facts.lastReleaseAt) {
    const github = first === 'GitHub'
    const parts = [
      facts.firstReleaseAt ? `${github ? 'created' : 'first published'} ${day(facts.firstReleaseAt)}` : null,
      facts.lastReleaseAt ? `${github ? 'last push' : 'latest release'} ${day(facts.lastReleaseAt)}` : null,
    ].filter((p): p is string => p !== null)
    lines.push(`${first}: ${parts.join(', ')}.`)
  }
  if (facts.repository) {
    const r = facts.repository
    lines.push(r.confirmed === true ? `Repository: ${r.address}. Its own files name this package.`
      : r.confirmed === false ? `It names ${r.address} as its repository. That link is not confirmed: the repository’s files do not name this package.`
      : `It names ${r.address} as its repository. Whether that repository names it back is not known.`)
  }
  if (facts.archived === false && facts.sources.includes('GitHub')) lines.push('GitHub does not mark the repository archived.')
  if (facts.advisories && facts.advisories.count === 0) lines.push('OSV lists no known advisory for its latest version.')
  return lines
}
/**
 * Some of its sources did not answer: which ones. null = all that were asked did. A source that answered one
 * question and not another (GitHub's file that confirms the repository, and not GitHub's own record of it) is
 * in both lists, and is named as a part.
 */
export const partLine = (facts: Pick<RegistryFacts, 'unread'> & Partial<Pick<RegistryFacts, 'sources'>>): string | null =>
  (facts.unread.length > 0 ? `Couldn’t read: ${listed(facts.unread.map((s) => (facts.sources?.includes(s) ? `part of ${s}` : s)))}. What is missing is not known, and is not “none”.` : null)

/** "Read from npm, GitHub and OSV." */
export const sourcesLine = (facts: RegistryFacts): string | null => (facts.sources.length > 0 ? `Read from ${listed(facts.sources)}.` : null)
