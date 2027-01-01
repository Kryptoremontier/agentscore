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
 * Pure. Used by the gate (REST, batch, MCP), /check and the forms in the browser.
 */

import { itemOfAddress, parseItemAddress } from './item-address'
import { addressOfCommand, addressOfServer, isLocalCommand, runnerAt, type Named } from './map-read'
import { packageReadingsOf, type PackageReading } from './package-readings'

export type NamedByHand =
  /** It names one tool: ask about this address. */
  | { status: 'tool'; address: string }
  /** A command that runs something from the person's own machine. */
  | { status: 'own' }
  /** A command, and which tool it runs could not be told. */
  | { status: 'unnamed' }
  /** No command and no scoped name: whatever it is, it is read as it always was. */
  | { status: 'as-is' }

/** Why a command is not asked about. Nothing of the command is repeated. */
export const COMMAND_SAYS = {
  own: 'This command runs something from your own machine, so there is no public address to ask about. Give the address of the tool: a GitHub repository, an npm or PyPI package, an MCP server URL.',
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

const SCOPED = /^(@[a-z0-9~][a-z0-9._~-]*\/[a-z0-9~][a-z0-9._~-]*)(?:@[a-z0-9^~*.<>=+-]*)?$/i
/** `claude mcp add`, and the same line of the other command line tools that copied it. */
const ADDS = /^\s*(?:\$\s+)?[a-z][\w.-]*\s+mcp\s+add(?:-json)?\s/i

const named = (n: Named): NamedByHand => (typeof n === 'string' ? { status: n } : { status: 'tool', address: itemOfAddress(n.via ?? n.address).address })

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
  const scoped = SCOPED.exec(text)
  if (scoped) {
    const parsed = parseItemAddress(`npmjs.com/package/${scoped[1]}`)
    return parsed.status === 'item' ? { status: 'tool', address: parsed.item.address } : { status: 'as-is' }
  }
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
  return n.status === 'tool' ? n.address : raw
}

/** A bare name ("viem", "viem@2"): the addresses it can mean, one per registry. Nothing is asked of a registry for it. */
export function nameReadingsOf(raw: string): PackageReading[] {
  return packageReadingsOf(raw.trim().replace(/^([A-Za-z0-9][\w.-]*)(?:@[\w^~*.<>=+-]+|==[\w.*+!-]+)$/, '$1'))
}
