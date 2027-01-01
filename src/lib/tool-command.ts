/**
 * What an agent has in its hand, as an address (Etap 19 A): a command that runs a tool (`npx -y
 * @playwright/mcp@latest`, `uvx mcp-server-fetch`, `docker run -i --rm mcp/github`), a whole
 * `claude mcp add …` line, or a scoped npm name (`@playwright/mcp`, with or without a version).
 *
 * The commands are read by the map's own reader (lib/map-read.ts): only arguments written there, and at
 * the first unknown one it stops, so the value of an unknown flag is never taken for a package. What comes
 * back is a public address and nothing else of the line: no env value, no header, no path of a server's URL.
 *
 * A package stays the package: `npx -y @playwright/mcp` is asked about as npmjs.com/package/@playwright/mcp, whose
 * registry says what is run, and not as the repository our list names for it (that is the answer's `related`).
 *
 * What is installed decides, never the name in front of it: an alias is the package behind it, a package file from the
 * web is `url`, and a command that installs several packages is `packages`, with every one of them named.
 *
 * The version a command or a package page names is kept beside the address (`versionNamedIn`) and is never part of
 * it: the registries are asked about the latest, and the gate says so when another one was named.
 *
 * A line that runs more than one thing is not one question: nobody is asked about the first of them alone.
 *
 * Pure. Used by the gate (REST, batch, MCP), /check and the forms in the browser.
 */

import { itemOfAddress, parseItemAddress } from './item-address'
import { addressOfCommand, addressOfNpmSpec, addressOfServer, isLocalCommand, npmVersionNamed, pypiVersionNamed, runnerAt, type Named } from './map-read'
import { packageReadingsOf, type PackageReading } from './package-readings'

export type NamedByHand =
  /** It names one tool: ask about this address. `version`: the exact one it asks for, when it does. */
  | { status: 'tool'; address: string; version?: string }
  /** More than one command in one line. */
  | { status: 'several' }
  /**
   * One command that installs more than one package (`npx -p a -p b`, `uvx --with b a`). `address` and `version`: the
   * first one's, as an answer about people takes it; `addresses`: every one that has a public address.
   */
  | { status: 'packages'; address: string; version?: string; addresses: string[] }
  /** It runs a file or a repository on the web: no registry stands behind it. */
  | { status: 'url' }
  /** A command that runs something from the person's own machine. */
  | { status: 'own' }
  /** A command, and which tool it runs could not be told. */
  | { status: 'unnamed' }
  /** No command and no scoped name: whatever it is, it is read as it always was. */
  | { status: 'as-is' }

/** Why a command is not asked about. Nothing of the command is repeated. */
export const COMMAND_SAYS = {
  own: 'This command runs something from your own machine, so there is no public address to ask about. Give the address of the tool: a GitHub repository, an npm or PyPI package, an MCP server URL.',
  several: 'This line runs more than one command. Ask about one at a time.',
  packages: 'This command installs more than one package. Ask about each.',
  url: 'This package comes from a URL, so no registry stands behind it and nothing was checked. This is not a yes.',
  unnamed: 'Which tool this command runs could not be told. Give the address of the tool: a GitHub repository, an npm or PyPI package, an MCP server URL.',
} as const

/** The words of a shell line, its quotes taken off. An open quote runs to the end. */
function shellWords(line: string): string[] {
  const words: string[] = []
  for (const m of line.matchAll(/(?:[^\s"']+|"(?:\\.|[^"\\])*"?|'[^']*'?)+/g)) {
    words.push(m[0].replace(/"((?:\\.|[^"\\])*)"?|'([^']*)'?/g, (_, d?: string, s?: string) => (d !== undefined ? d.replace(/\\(.)/g, '$1') : s ?? '')))
  }
  return words
}

/**
 * The commands of a shell line: cut at `&&`, `||`, `;`, `|`, `&` and a new line, outside quotes. A backslash before a
 * new line continues the command, `2>&1` is no cut, and a comment runs nothing. A quote nobody closed is a plain character.
 */
function shellParts(line: string): string[] {
  const text = line.replace(/\\\r?\n/g, ' ')
  const parts: string[] = []
  let part = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '\\') { part += c + (text[++i] ?? ''); continue }
    if (c === '"' || c === "'") {
      let end = i + 1
      while (end < text.length && text[end] !== c) end += c === '"' && text[end] === '\\' ? 2 : 1
      if (end < text.length) { part += text.slice(i, end + 1); i = end; continue }
    }
    const redirect = c === '&' && (text[i - 1] === '>' || text[i + 1] === '>')
    if (/[;|&\r\n]/.test(c) && !redirect) { parts.push(part); part = '' } else part += c
  }
  return [...parts, part].map((p) => p.trim()).filter((p) => p !== '' && !p.startsWith('#'))
}
/** A command run inside another: `$(…)`, `<(…)`, backticks. */
const INSIDE = /[$<>]\(([^)]*)\)|`([^`]*)`/g

function runsSeveral(text: string): boolean {
  const parts = shellParts(text)
  // Words alone are no commands: an agent may be called "Tom & Jerry".
  const isCommand = (t: string) => oneNamedBy(t).status !== 'as-is'
  return (parts.length > 1 && parts.some(isCommand)) || (isCommand(text) && [...text.matchAll(INSIDE)].some((m) => isCommand(m[1] ?? m[2])))
}

const SCOPED = /^(@[a-z0-9~][a-z0-9._~-]*\/[a-z0-9~][a-z0-9._~-]*)(?:@([a-z0-9^~*.<>=+-]*))?$/i
/** `lodash@npm:crossenv`, `a@https://…`: one name that installs something else. */
const ALIAS = /^(?:@[^/@\s]+\/)?[^/@\s:]+@(npm:\S+|[a-z+]+:\/\/\S+)$/i
/** `requests==2.31.0`: only PyPI's tools write a version so. */
const PINNED = /^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)={2,3}([^\s,;]+)$/
/** `claude mcp add`, and the same line of the other command line tools that copied it. */
const ADDS = /^\s*(?:\$\s+)?[a-z][\w.-]*\s+mcp\s+add(?:-json)?\s/i

const tool = (address: string, version?: string): NamedByHand => ({ status: 'tool', address, ...(version ? { version } : {}) })
const pageOf = (n: Exclude<Named, string>) => itemOfAddress(n.via ?? n.address).address
const named = (n: Named): NamedByHand => {
  if (typeof n === 'string') return { status: n }
  if (!n.more) return tool(pageOf(n), n.version)
  const addresses = [n, ...n.more].filter((m): m is Exclude<Named, string> => typeof m === 'object').map(pageOf)
  return { status: 'packages', address: pageOf(n), ...(n.version ? { version: n.version } : {}), addresses: [...new Set(addresses)] }
}

/** Flags of `mcp add` whose next word is a value: a header or an env value must never be read as the server. */
const ADD_VALUED = new Set(['-t', '--transport', '-s', '--scope', '-H', '--header', '-e', '--env', '--client-id', '--client-secret', '--callback-port', '--bearer-token-env-var'])

function namedByAdd(line: string, words: readonly string[]): NamedByHand {
  // `claude mcp add-json name '{"type":"http","url":"…"}'`.
  const json = /\{[\s\S]*\}/.exec(line)?.[0]
  if (json && /\bmcp\s+add-json\s/i.test(line)) {
    try {
      const entry = JSON.parse(json) as { url?: unknown; command?: unknown; args?: unknown }
      if (typeof entry.url === 'string') return named(addressOfServer(entry.url))
      if (typeof entry.command === 'string') return named(addressOfCommand(entry.command, Array.isArray(entry.args) ? entry.args.filter((a): a is string => typeof a === 'string') : []))
    } catch { /* not JSON: nothing of it is repeated */ }
    return { status: 'unnamed' }
  }
  const at = words.indexOf('--')
  if (at >= 0 && words[at + 1]) return named(addressOfCommand(words[at + 1], words.slice(at + 2)))
  const runner = runnerAt(words)
  if (runner >= 0) return named(addressOfCommand(words[runner], words.slice(runner + 1)))
  for (let i = words.indexOf('add') + 1; i > 0 && i < words.length; i++) {
    if (ADD_VALUED.has(words[i])) { i++; continue }
    if (/^(?:https?|wss?|sse):\/\//i.test(words[i])) return named(addressOfServer(words[i]))
  }
  return { status: 'unnamed' }
}

export function toolNamedBy(raw: string | null | undefined): NamedByHand {
  const text = (raw ?? '').trim()
  return /\s/.test(text) && /[;|&\r\n`(]/.test(text) && runsSeveral(text) ? { status: 'several' } : oneNamedBy(text)
}

/** One command, a scoped name or a pinned one. */
function oneNamedBy(raw: string): NamedByHand {
  // What is left of a line after its comments and a trailing sign: `# install`, `npx … ;`.
  const given = raw.trim()
  const parts = /\s/.test(given) ? shellParts(given) : []
  const text = parts.length === 1 ? parts[0] : given
  const scoped = SCOPED.exec(text)
  if (scoped) {
    const parsed = parseItemAddress(`npmjs.com/package/${scoped[1]}`)
    return parsed.status === 'item' ? tool(parsed.item.address, npmVersionNamed(scoped[2]) ?? undefined) : { status: 'as-is' }
  }
  const alias = ALIAS.exec(text)?.[1]
  if (alias) return named(addressOfNpmSpec(alias))
  const pinned = PINNED.exec(text)
  if (pinned && pypiVersionNamed(pinned[2])) return tool(itemOfAddress(`pypi.org/project/${pinned[1]}`).address, pinned[2])
  if (!/\s/.test(text)) return { status: 'as-is' }
  const words = shellWords(text)
  if (ADDS.test(text)) return namedByAdd(text, words)
  // A command starts with its runner, after what a shell allows before it: a prompt, `sudo`, `NAME=value`.
  const first = words.findIndex((w) => !/^(?:\$|sudo|env|[A-Za-z_]\w*=.*)$/.test(w))
  if (first < 0) return { status: 'as-is' }
  const at = runnerAt(words.slice(first))
  const cmd = words.slice(first)
  if (at === 0) return named(addressOfCommand(cmd[0], cmd.slice(1)))
  // Windows: `cmd /c npx …`.
  if (/^cmd(?:\.exe)?$/i.test(cmd[0]) && at > 0) return named(addressOfCommand(cmd[0], cmd.slice(1)))
  return isLocalCommand(cmd) ? { status: 'own' } : { status: 'as-is' }
}

/** The address to ask about: what a command or a scoped name stands for, else the text as it was given. */
export const askedAddress = (raw: string): string => {
  const n = toolNamedBy(raw)
  return n.status === 'tool' || n.status === 'packages' ? n.address : raw
}

/** The exact version a package's own page names: `npmjs.com/package/event-stream/v/3.3.6`, `pypi.org/project/requests/2.31.0`. */
function versionOfPage(raw: string): string | null {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:npmjs\.(?:com|org)\/package\/(?:@[^/\s]+\/)?[^/@\s]+\/v\/([^/?#\s]+)|pypi\.org\/project\/[^/\s]+\/([^/?#\s]+))(?:[/?#]\S*)?$/i.exec(raw.trim())
  const given = m?.[1] ?? m?.[2]
  return (m?.[1] ? npmVersionNamed : pypiVersionNamed)(given)
}

/** A bare name with a version (`viem@1.0.1`, `viem@next`). */
const versionOfName = (raw: string): string | null => npmVersionNamed(/^[A-Za-z0-9][\w.-]*@(\S+)$/.exec(raw.trim())?.[1])

/** The version an ask names, in a command, after a name or in a page's address: an exact one or a tag (`next`); null = none, a range or `latest`. */
export function versionNamedIn(raw: string): string | null {
  const n = toolNamedBy(raw)
  return n.status === 'tool' || n.status === 'packages' ? n.version ?? null : n.status === 'as-is' ? versionOfPage(raw) ?? versionOfName(raw) : null
}

/** What a form asks in place of a command: the tool's address, or its registry's page for the version the command names. */
export const pageToAsk = (n: { address: string; version?: string }): string =>
  n.version ? `${n.address}${n.address.startsWith('npmjs.com/') ? '/v/' : '/'}${n.version}` : n.address

/** A bare name ("viem", "viem@2"): the addresses it can mean, one per registry. Nothing is asked of a registry for it. */
export function nameReadingsOf(raw: string): PackageReading[] {
  return packageReadingsOf(raw.trim().replace(/^([A-Za-z0-9][\w.-]*)(?:@[\w^~*.<>=+-]+|==[\w.*+!-]+)$/, '$1'))
}
