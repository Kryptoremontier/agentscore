/**
 * What a config or a package file runs on (Etap 16): text in, public addresses out.
 *
 * Two callers. The server reads a public repo's files (lib/repo-read.ts); the browser reads what a
 * person pastes, and there this module is the wall: what it returns is all that may leave the
 * browser. So it takes names out of a text and keeps nothing else. Never in an answer, a thrown
 * error or a log: env values, headers, the path or query of a server's URL, an argument this file
 * does not know, a local path, or the text itself (lib/__tests__/map-paste-privacy.test.ts).
 *
 * How a command names its tool: only through a runner that names a package (npx, bunx, pnpm dlx,
 * uvx, pipx run, docker run, …), and only while every argument before the package is one written
 * here. At the first argument it does not know it stops, and the entry is counted as not named:
 * the value of an unknown flag must never be read as a package.
 *
 * Pure: no I/O, no DOM.
 */

import { itemOfAddress, parseItemAddress } from './item-address'
import { addressOfPackage, pageOfPackage, seedOfPackage } from './package-seeds'
import { lineRunsInside, runsInside, shellParts, shellWords } from './shell-line'
import { versionsTogether } from './version-written'

/** Where a tool was named. `mcp` = an MCP server entry, `package` = a dependency, `list` = a line that is an address. */
export type NamedIn = 'mcp' | 'package' | 'list'

export interface NamedTool {
  /** A public address (lib/item-address.ts), and nothing more. */
  address: string
  in: NamedIn
  /**
   * The package pages a config named it by, when the package belongs to a listed tool
   * (lib/package-seeds.ts: `@modelcontextprotocol/server-github` is one of the servers of
   * github.com/modelcontextprotocol/servers). People speak about the tool; a registry is asked about
   * the package (Etap 17, run B). Public addresses, shown beside the tick like the address itself.
   */
  via?: string[]
  /**
   * The version a file or a command names, by package page (a tool can be several packages), as it is written: an exact
   * one, a range, or a tag other than `latest` (Etap 20 A, A2). Two places that write two: both (lib/version-written.ts).
   * Shown beside the address when the latest does not satisfy it, never part of it or of the atom. Out of a person's own
   * text it stays in the browser, like everything that is not an address (lib/map-client.ts `sentOf`).
   */
  versions?: Record<string, string>
}

/** At most this many package pages per tool. */
export const VIA_MAX = 8

export interface ReadTools {
  tools: NamedTool[]
  /** MCP servers that run from the person's own files or machine: there is no public address to name. */
  own: number
  /** MCP servers whose tool could not be told from what we know how to read. */
  unnamed: number
  /** MCP servers installed from a file on the web: no registry stands behind them. Left out when there are none. */
  web?: number
  /**
   * The names of the entries counted in `unnamed` (Etap 20 A2), the server's own name in the config, '' for a line that has
   * none: nothing that was not read in full is silent. For the person's own screen and for nothing else: a name is in
   * no request, no address and no log.
   */
  unread?: string[]
  /** Of a pasted package file: the packages it lists that this page does not check, its own, dev and optional ones. */
  beside?: number
}

export const NOTHING_READ: ReadTools = { tools: [], own: 0, unnamed: 0 }

/** Several readings as one: each address once, an MCP server entry winning over a dependency of the same tool. */
export function joinRead(parts: readonly ReadTools[]): ReadTools {
  const byAddress = new Map<string, NamedTool>()
  for (const t of parts.flatMap((p) => p.tools)) {
    const key = t.address.toLowerCase()
    const had = byAddress.get(key)
    const via = [...new Set([...(had?.via ?? []), ...(t.via ?? [])])].slice(0, VIA_MAX)
    const kept = !had || (had.in !== 'mcp' && t.in === 'mcp') ? t : had
    // Every version written for a page is kept: the one that was not checked must not hide behind another.
    const versions = { ...t.versions, ...had?.versions }
    for (const page of Object.keys(t.versions ?? {})) versions[page] = versionsTogether(had?.versions?.[page], t.versions![page])
    byAddress.set(key, { ...kept, ...(via.length ? { via } : {}), ...(Object.keys(versions).length ? { versions } : {}) })
  }
  const web = parts.reduce((n, p) => n + (p.web ?? 0), 0)
  const beside = parts.reduce((n, p) => n + (p.beside ?? 0), 0)
  const unread = parts.flatMap((p) => p.unread ?? [])
  return {
    tools: [...byAddress.values()],
    own: parts.reduce((n, p) => n + p.own, 0),
    unnamed: parts.reduce((n, p) => n + p.unnamed, 0),
    ...(web > 0 ? { web } : {}),
    ...(unread.length > 0 ? { unread } : {}),
    ...(beside > 0 ? { beside } : {}),
  }
}

/** One named thing as a tool of the map, with the page its version is about. */
const toolFrom = (n: Exclude<Named, string>, where: NamedIn): NamedTool => ({
  address: n.address, in: where, ...(n.via ? { via: [n.via] } : {}), ...(n.version ? { versions: { [n.via ?? n.address]: n.version } } : {}),
})

// ─── JSON with comments (VS Code's and Cursor's files allow them) ─────────────

/** JSON, or JSON with comments and trailing commas; undefined = neither. The parser's error is dropped: it quotes the text. */
export function parseJsonc(text: string): unknown {
  try { return JSON.parse(text) } catch { /* try again without comments */ }
  let out = ''
  for (let i = 0; i < text.length;) {
    const c = text[i]
    if (c === '"') {
      let j = i + 1
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1
      out += text.slice(i, j + 1)
      i = j + 1
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2)
      i = end < 0 ? text.length : end + 2
    } else if (c === ',' && /^(?:\s|\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)*[}\]]/.test(text.slice(i + 1, i + 2_000))) {
      i++
    } else {
      out += c
      i++
    }
  }
  try { return JSON.parse(out) } catch { return undefined }
}

// ─── The part of TOML these files use ─────────────────────────────────────────

/** Tables of strings and arrays of strings; a value of any other kind is `true` (it is there, and we do not read it). */
export type TomlTables = Map<string, Map<string, string | string[] | true>>

const tomlString = (raw: string): string | null => {
  const v = raw.trim()
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1)
  if (v.length < 2 || v[0] !== '"' || v[v.length - 1] !== '"') return null
  try { return JSON.parse(v) as string } catch { return null }
}

/** `line` up to its comment: a `#` outside a string. */
function withoutTomlComment(line: string): string {
  let quote = ''
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote) {
      if (c === '\\' && quote === '"') i++
      else if (c === quote) quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (c === '#') return line.slice(0, i)
  }
  return line
}

/** Is every bracket opened in `s` closed, strings left out? */
function bracketsClosed(s: string): boolean {
  const bare = s.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '')
  return (bare.match(/\[/g)?.length ?? 0) <= (bare.match(/\]/g)?.length ?? 0)
}

export function parseTomlTables(text: string): TomlTables {
  const tables: TomlTables = new Map()
  let table = new Map<string, string | string[] | true>()
  tables.set('', table)
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = withoutTomlComment(lines[i]).trim()
    if (!line) continue
    const head = /^\[\[?\s*([^\]]+?)\s*\]\]?$/.exec(line)
    if (head) {
      const name = head[1].replace(/["']/g, '')
      table = tables.get(name) ?? new Map()
      tables.set(name, table)
      continue
    }
    const pair = /^("[^"]+"|'[^']+'|[A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(line)
    if (!pair) continue
    let value = pair[2]
    if (value.startsWith('[')) {
      while (!bracketsClosed(value) && i + 1 < lines.length) value += `\n${withoutTomlComment(lines[++i])}`
      table.set(pair[1].replace(/["']/g, ''), [...value.matchAll(/"(?:\\.|[^"\\])*"|'[^']*'/g)].map((m) => tomlString(m[0])).filter((s): s is string => s !== null))
    } else {
      table.set(pair[1].replace(/["']/g, ''), tomlString(value) ?? true)
    }
  }
  return tables
}

// ─── One MCP server entry ─────────────────────────────────────────────────────

/**
 * A tool, or why there is none: `own` = it runs from the person's own files or machine, `url` = a package file or a
 * repository somewhere on the web, with no registry behind it, `unnamed` = we can't tell.
 */
export type Named = {
  address: string
  via?: string
  /**
   * What the command writes after the name, unless it is `latest`: `1.0.1`, `1.0`, `^1.0.0`, `next`, `<1.5`. What a registry
   * says about the latest is about it only when the latest satisfies it (lib/version-written.ts). Of a repository: the
   * branch, tag or commit. Beside the address, never part of it.
   */
  version?: string
  /** What the same command installs beside it (`npx -p a -p b`, `uvx --with b a`): each is a question of its own. */
  more?: Named[]
} | 'own' | 'url' | 'unnamed'

/** What is written after a name, or null: nothing, or `latest`. */
export const versionGiven = (given: string | null | undefined): string | null => {
  const v = (given ?? '').trim()
  return v === '' || /^latest$/i.test(v) ? null : v
}
const versioned = (n: Named, version: string | null): Named => (typeof n === 'object' && version ? { ...n, version } : n)

/** A package's tool: the listed tool it belongs to (then `via` is the package's own page), or its own page. */
function namedPackage(host: 'npm' | 'pypi', name: string): Named {
  const address = addressOfPackage(host, name)
  if (!address) return 'unnamed'
  const own = pageOfPackage(host, name)
  return own && own !== address ? { address, via: own } : { address }
}

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null)
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/**
 * A server's URL → its public address: the listed tool its host belongs to, else the host alone.
 * The path and the query are never kept: they can be a person's own (`…/mcp/s/<their key>/mcp`).
 * A machine's own name, a private network or an address with a port has none.
 */
export function addressOfServer(raw: string): Named {
  let url: URL
  try { url = new URL(raw.trim()) } catch { return 'unnamed' }
  if (!/^(?:https?|wss?|sse):$/.test(url.protocol)) return 'unnamed'
  const host = url.hostname.toLowerCase().replace(/\.+$/, '')
  if (!host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host) || url.port || /\.(?:local|localhost|internal|lan|home|corp|test|example)$/.test(host)) return 'own'
  const listed = seedOfPackage('server', host)
  if (listed) return { address: listed }
  const parsed = parseItemAddress(host)
  return parsed.status === 'item' ? { address: parsed.item.address } : 'unnamed'
}

/** A GitHub repository named by a git URL or npm's shorthand, with the branch, tag, commit or file it asks for; null = it names none. */
function addressOfGit(raw: string): { address: string; version?: string } | null {
  const m = /^(?:git\+)?(?:https?:\/\/|ssh:\/\/git@|git:\/\/|git@)?github(?:\.com[/:]|:)([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:([@#/?].*))?$/.exec(raw.trim())
  if (!m) return null
  const parsed = parseItemAddress(`github.com/${m[1]}/${m[2]}`)
  if (parsed.status !== 'item') return null
  // pip: `@v1#egg=x`. npm: `#v1`. A query may be a token: it is never kept.
  const ref = (m[3] ?? '').replace(/\?.*$/, '').replace(/#(?:egg|subdirectory)=.*$/, '').replace(/^[@#/]+/, '').replace(/^archive\/(?:refs\/(?:tags|heads)\/)?|^releases\/download\//, '').replace(/\.(?:tgz|tar\.gz|zip|whl)$/, '')
  return { address: parsed.item.address, ...(ref && !/[\s=]/.test(ref) ? { version: ref } : {}) }
}

/** What npm reads as a folder or a package file of the machine it runs on. */
const LOCAL_SPEC = /^[./~]|^(?:file|link|portal|workspace):|^[a-z]:\\|^[^:]*\.(?:tgz|tar|tar\.gz)$/i
/** npm's shorthand for a repository on GitHub: `owner/repo`, `owner/repo#branch`. */
const GITHUB_SHORT = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+(?:#.*)?$/
/** Anything else with a place in it: a file on the web, a repository on another host. */
const FROM_WEB = /:\/\/|^(?:git@|gitlab:|bitbucket:|gist:)/i

/**
 * What an npm spec installs: `@scope/name@1.2` → `@scope/name`; a git address → its repository. What stands after the
 * name decides, not the name: `lodash@npm:crossenv` is crossenv, and `a@https://…` is whatever that file holds.
 */
export function addressOfNpmSpec(spec: string): Named {
  const git = addressOfGit(spec) ?? (GITHUB_SHORT.test(spec) ? addressOfGit(`github:${spec}`) : null)
  if (git) return git
  if (LOCAL_SPEC.test(spec)) return 'own'
  const alias = /^npm:(.+)$/i.exec(spec)?.[1]
  if (alias) return addressOfNpmSpec(alias)
  const m = /^(@[^/@\s]+\/[^/@\s]+|[^/@\s:]+)(?:@(.*))?$/.exec(spec)
  if (!m) return FROM_WEB.test(spec) ? 'url' : 'unnamed'
  const after = m[2] ?? ''
  return /[:/]/.test(after) || LOCAL_SPEC.test(after) ? addressOfNpmSpec(after) : versioned(namedPackage('npm', m[1]), versionGiven(after))
}

/** `name[extra]==1.0`, `name@1.0`, `git+https://github.com/o/r` → the project. */
function addressOfPySpec(spec: string): Named {
  // `name @ git+https://github.com/o/r` installs the repository.
  const from = /^[\w.-]+(?:\[[^\]]*\])?\s*@\s*(\S+:\/\/\S+)/.exec(spec)?.[1] ?? spec
  const git = addressOfGit(from)
  if (git) return git
  if (/^[./~]|^(?:git\+)?file:|^[a-z]:\\/i.test(from)) return 'own'
  if (from.includes('://')) return 'url'
  const name = /^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)(?:\[[^\]]*\])?\s*(?:$|[=<>!~;@\s(])/.exec(spec)?.[1]
  if (!name) return 'unnamed'
  // After the name, its extras and a marker: `==1.0` and uv's `@1.0` are one version, everything else stands as written.
  const after = spec.slice(name.length).replace(/^\[[^\]]*\]/, '').split(';')[0].replace(/^\s*\((.*)\)\s*$/, '$1').replace(/\s+/g, '')
  return versioned(namedPackage('pypi', name), versionGiven(/^(?:={2,3}|@)([^,]*)$/.exec(after)?.[1] ?? after))
}

function addressOfImage(image: string): Named {
  const name = image.replace(/@sha256:.*$/, '').replace(/:[^/:]*$/, '').toLowerCase().replace(/^docker\.io\//, '')
  const tag = versionGiven(/@(sha256:.*)$/.exec(image)?.[1] ?? /:([^/:]*)$/.exec(image)?.[1])
  const listed = seedOfPackage('image', name)
  if (listed) return versioned({ address: listed }, tag)
  // Docker Hub's two forms: `owner/image`, and an official image with no owner.
  const hub = /^[a-z0-9_-]+\/[a-z0-9._-]+$/.test(name) ? `r/${name}` : /^[a-z0-9_-]+$/.test(name) ? `_/${name}` : null
  if (!hub) return 'unnamed'
  const parsed = parseItemAddress(`hub.docker.com/${hub}`)
  return parsed.status === 'item' ? versioned({ address: parsed.item.address }, tag) : 'unnamed'
}

/** What may stand between a runner and the package: flags with no value, and flags whose next argument is a value. */
interface Flags {
  bare: ReadonlySet<string>; valued: ReadonlySet<string>; joined?: RegExp
  /** The next argument is the package. npx takes several of them. */
  names?: ReadonlySet<string>
  /** The next argument is one more package, installed beside it. */
  beside?: ReadonlySet<string>
}

const NPX: Flags = { bare: new Set(['-y', '--yes', '-q', '--quiet', '--prefer-offline', '--prefer-online', '--ignore-existing', '--bun', '--silent', '--']), valued: new Set(), names: new Set(['-p', '--package']) }
const UVX: Flags = { bare: new Set(['-q', '--quiet', '--isolated', '--refresh', '--no-cache', '--prerelease=allow', '--']), valued: new Set(['-p', '--python', '--prerelease']), names: new Set(['--from', '--spec']), beside: new Set(['-w', '--with']) }
const DOCKER: Flags = {
  bare: new Set(['-i', '-t', '-it', '-ti', '--rm', '--init', '-d', '--interactive', '--tty', '--privileged', '--read-only']),
  valued: new Set(['-e', '--env', '--env-file', '-v', '--volume', '--mount', '--name', '--network', '--net', '-p', '--publish', '-w', '--workdir', '-u', '--user', '--platform', '--pull', '--entrypoint', '--add-host', '-l', '--label', '-m', '--memory', '--cpus']),
  joined: /^--(?:env|env-file|volume|mount|name|network|net|publish|workdir|user|platform|pull|entrypoint|add-host|label|memory|cpus)=/,
}

/**
 * The first argument that names something, with every other package the same command installs (`beside`); null at the
 * first argument we do not know. `rest`: what the tool itself is given.
 */
function firstNamed(args: readonly string[], flags: Flags): { value: string; rest: string[]; beside: string[] } | null {
  const beside: string[] = []
  let value: string | null = null
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    const joined = /^(--[a-z]+)=(.+)$/.exec(a)
    const flag = joined?.[1] ?? a
    if (flags.names?.has(flag) || flags.beside?.has(flag)) {
      const given = joined ? joined[2] : args[++i]
      if (given === undefined) return value === null ? null : { value, rest: [], beside }
      if (flags.names?.has(flag) && value === null) value = given
      else if (given !== value) beside.push(...(flags.beside?.has(flag) ? given.split(',').filter(Boolean) : [given]))
      continue
    }
    if (flags.bare.has(a) || flags.joined?.test(a)) continue
    if (flags.valued.has(a)) { i++; continue }
    if (a.startsWith('-')) {
      // An argument we do not know. Before the package: not named. After it: what it takes is not known, so any further
      // package flag on the line counts as one more package, never as nothing.
      if (value === null) return null
      const more = args.slice(i + 1).flatMap((w, j, left) => (flags.names?.has(w) || flags.beside?.has(w) ? left.slice(j + 1, j + 2) : /^--(?:package|with)=(.+)$/.exec(w)?.slice(1) ?? []))
      return { value, rest: args.slice(i), beside: [...beside, ...more] }
    }
    // The first plain word: the package, or the command of the one a flag has named.
    return value === null ? { value: a, rest: args.slice(i + 1), beside } : { value, rest: args.slice(i + 1), beside }
  }
  return value === null ? null : { value, rest: [], beside }
}

/** One command's tool, with whatever it installs beside it. */
function withBeside(first: Named, beside: readonly string[], addressOf: (spec: string) => Named): Named {
  const more = beside.map(addressOf)
  if (more.length === 0) return first
  // The first one has no address of its own, and another has: that one carries the rest, so nothing named is lost.
  if (typeof first !== 'object') {
    const at = more.findIndex((n) => typeof n === 'object')
    if (at < 0) return first
    return { ...(more[at] as Exclude<Named, string>), more: [first, ...more.filter((_, i) => i !== at)] }
  }
  return { ...first, more }
}

const baseName = (command: string) => (command.split(/[\\/]/).pop() ?? '').toLowerCase().replace(/\.(?:exe|cmd|bat|ps1)$/, '')
const LOCAL_RUNNERS = new Set(['node', 'deno', 'bun', 'tsx', 'ts-node', 'python', 'python3', 'py', 'uv', 'go', 'cargo', 'java', 'ruby', 'php', 'dotnet', 'npm', 'pnpm', 'yarn', 'poetry', 'make'])

/** A command line → its tool. */
export function addressOfCommand(command: string, args: readonly string[] = []): Named {
  const words = args.length ? [command, ...args] : command.trim().split(/\s+/)
  let [head, ...rest] = words
  let name = baseName(head ?? '')
  // Windows: `cmd /c npx …`.
  if (name === 'cmd' && /^\/[ck]$/i.test(rest[0] ?? '')) { head = rest[1] ?? ''; rest = rest.slice(2); name = baseName(head) }
  const sub = rest[0] ?? ''
  const npx = name === 'npx' || name === 'bunx' || name === 'pnpx' ? rest
    : (name === 'pnpm' || name === 'yarn') && sub === 'dlx' ? rest.slice(1)
    : name === 'npm' && (sub === 'exec' || sub === 'x') ? rest.slice(1)
    : name === 'bun' && sub === 'x' ? rest.slice(1)
    : null
  if (npx) {
    const pkg = firstNamed(npx, NPX)
    if (!pkg) return 'unnamed'
    // A bridge to a hosted server: the tool is the server. The bridge is a package that runs too, so it is named beside it.
    if (/^mcp-remote(?:@|$)/.test(pkg.value)) {
      const server = pkg.rest[0] ? addressOfServer(pkg.rest[0]) : 'unnamed'
      return typeof server === 'object' ? withBeside(server, [pkg.value, ...pkg.beside], addressOfNpmSpec) : server
    }
    return withBeside(addressOfNpmSpec(pkg.value), pkg.beside, addressOfNpmSpec)
  }
  const uvx = name === 'uvx' ? rest
    : name === 'uv' && sub === 'tool' && rest[1] === 'run' ? rest.slice(2)
    : name === 'pipx' && sub === 'run' ? rest.slice(1)
    : null
  if (uvx) {
    const pkg = firstNamed(uvx, UVX)
    return pkg ? withBeside(addressOfPySpec(pkg.value), pkg.beside, addressOfPySpec) : 'unnamed'
  }
  if ((name === 'docker' || name === 'podman') && (sub === 'run' || (sub === 'container' && rest[1] === 'run'))) {
    const image = firstNamed(rest.slice(sub === 'run' ? 1 : 2), DOCKER)
    return image ? addressOfImage(image.value) : 'unnamed'
  }
  return (LOCAL_RUNNERS.has(name) || SHELLS.has(name) || /[\\/]/.test(head ?? '')) && runsOwnFile(name, head ?? '', rest) ? 'own' : 'unnamed'
}

/** Programs that run what they are given: a file of the machine, or a command that stands in their arguments. */
const SHELLS = new Set(['sh', 'bash', 'zsh', 'fish', 'dash', 'ksh', 'pwsh', 'powershell', 'cmd'])
const WRAPPERS = new Set(['env', 'sudo', 'nohup', 'time', 'timeout', 'nice', 'xargs', 'exec', 'watch'])
/**
 * Is it a file of the person's own machine, and nothing beside it (Etap 20 A2)? Code written in the command (`bash -c`,
 * `node -e`), a package it fetches first (`uv run --with x`, `deno run npm:x`, `npm install x`) and a command behind a wrapper
 * are not: we cannot say what those run.
 */
function runsOwnFile(name: string, head: string, args: readonly string[]): boolean {
  if (/\s-/.test(head) || WRAPPERS.has(name)) return false
  const plain = args.findIndex((a) => !a.startsWith('-'))
  const flags = plain < 0 ? args : args.slice(0, plain)
  const words = args.filter((a) => !a.startsWith('-'))
  if (SHELLS.has(name)) return flags.length === 0 && words.length > 0
  if (!LOCAL_RUNNERS.has(name)) return true
  if (flags.some((f) => /^-(?:e|c|p|pe)$|^--(?:eval|print)\b/.test(f))) return false
  if (args.some((a) => /^--(?:with|from|with-requirements|with-editable|package)(?:=|$)/.test(a))) return false
  if (/^(?:npm|pnpm|yarn|bun|cargo|go|poetry|uv)$/.test(name) && /^(?:i|add|install|get|ci|tool|pip|dlx|exec|x|create|init)$/.test(words[0] ?? '')) return false
  if (/^(?:python3?|py)$/.test(name) && flags.includes('-m') && /^(?:pip|pipx|uv)$/.test(words[0] ?? '')) return false
  // What it is told to run: a file, not an address somewhere else.
  const file = (words[0] === 'run' ? words[1] : words[0]) ?? ''
  return !/^(?:npm|jsr):|:\/\//.test(file) && !(name === 'go' && file.includes('@'))
}

/** An entry's command, whole: nothing between its words was left out. null = there is something in it we do not read. */
function commandOfEntry(entry: Record<string, unknown>): string[] | null {
  const list = Array.isArray(entry.command) ? [...entry.command, ...(Array.isArray(entry.args) ? entry.args : [])] : [entry.command, ...(Array.isArray(entry.args) ? entry.args : [])]
  if (entry.args !== undefined && !Array.isArray(entry.args)) return null
  if (list.some((w) => typeof w !== 'string' && typeof w !== 'number' && typeof w !== 'boolean')) return null
  let words = list.map(String)
  // The whole line in one string, or its start: `"command": "npx -y viem"`.
  if (/\s/.test(words[0].trim()) && runnerAt(shellWords(words[0])) === 0) {
    if (shellParts(words[0]).length > 1) return null
    words = [...shellWords(words[0]), ...words.slice(1)]
  }
  return words.some((w) => runsInside(w) || /^(?:&&?|\|\|?|;|>>?|<)$/.test(w) || /[\r\n]/.test(w)) ? null : words
}

/** One MCP server entry → its tool, read the same way in a config and in a `claude mcp add-json` line. */
export function addressOfEntry(entry: Record<string, unknown>): Named {
  const urls = [entry.url, entry.serverUrl, entry.httpUrl].filter((u): u is string => typeof u === 'string')
  // `command` is a word with `args`, or (opencode) the whole line as a list.
  const hasCommand = typeof entry.command === 'string' ? entry.command.trim() !== '' : Array.isArray(entry.command) && entry.command.length > 0
  // Both, or two different servers: which one runs is the client's choice, and we do not know it.
  if (urls.length && (hasCommand || new Set(urls).size > 1)) return 'unnamed'
  if (urls.length) return addressOfServer(urls[0])
  const words = hasCommand ? commandOfEntry(entry) : null
  return words ? addressOfCommand(words[0], words.slice(1)) : 'unnamed'
}

/** The machine the config is on, by any of its names. An address with a port somewhere else is not that. */
const OWN_MACHINE = /^(?:localhost|.+\.localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\]|host\.docker\.internal)$/
function onOwnMachine(entry: Record<string, unknown>): boolean {
  const url = [entry.url, entry.serverUrl, entry.httpUrl].find((u): u is string => typeof u === 'string')
  if (url === undefined) return true
  try { return OWN_MACHINE.test(new URL(url.trim()).hostname.toLowerCase()) } catch { return false }
}

/** An entry as a config names it. `null`: something stands where an entry should, and it is not one. */
type Entry = readonly [name: string, entry: Record<string, unknown> | null]

function readEntries(entries: readonly Entry[]): ReadTools {
  return joinRead(entries.map(([name, entry]) => {
    const first = entry ? addressOfEntry(entry) : 'unnamed'
    // A command that installs several packages names several: each is looked up, none is hidden behind the first.
    const named = typeof first === 'object' && first.more ? [first, ...first.more] : [first]
    const own = named.filter((n) => n === 'own').length
    const elsewhere = own > 0 && entry !== null && !onOwnMachine(entry) ? own : 0
    const web = named.filter((n) => n === 'url').length
    const unnamed = named.filter((n) => n === 'unnamed').length + elsewhere
    return {
      // Two servers of one listed tool are one tool; joinRead keeps each one's package page in `via`.
      tools: named.filter((n): n is Exclude<Named, string> => typeof n === 'object').map((n) => toolFrom(n, 'mcp')),
      own: own - elsewhere, unnamed,
      ...(web > 0 ? { web } : {}),
      ...(unnamed > 0 ? { unread: [name] } : {}),
    }
  }))
}

// ─── The files ────────────────────────────────────────────────────────────────

/** The names the clients give the table of servers: Claude, Cursor, Windsurf · VS Code · opencode · Zed. */
const SERVER_TABLES = ['mcpServers', 'servers', 'mcp', 'context_servers']
const looksLikeEntry = (v: unknown) => { const e = record(v); return !!e && (typeof e.url === 'string' || typeof e.serverUrl === 'string' || typeof e.httpUrl === 'string' || typeof e.command === 'string' || Array.isArray(e.command)) }

/** Every server entry in a parsed config with its name, wherever its client keeps the table (settings files nest it). */
function serverEntries(root: unknown): Entry[] {
  const found: Entry[] = []
  // In a table of servers everything is a server: what does not look like one is an entry we could not read.
  const entriesOf = (table: Record<string, unknown>): Entry[] => Object.entries(table).map(([name, v]) => [name, looksLikeEntry(v) ? record(v) : null] as const)
  const walk = (v: unknown, depth: number) => {
    const node = record(v)
    if (!node || depth > 6) return
    for (const [key, child] of Object.entries(node)) {
      // A list of servers, each with its name in it (Continue).
      if (SERVER_TABLES.includes(key) && Array.isArray(child) && child.some(looksLikeEntry)) {
        found.push(...child.map((v): Entry => [String(record(v)?.name ?? ''), looksLikeEntry(v) ? record(v) : null]))
        continue
      }
      const table = record(child)
      if (!table) continue
      const values = Object.values(table)
      const isTable = SERVER_TABLES.includes(key) && (values.some(looksLikeEntry) || (key === 'mcpServers' && values.length > 0))
      if (isTable) found.push(...entriesOf(table))
      else walk(table, depth + 1)
    }
  }
  walk(root, 0)
  // The table on its own, without its name: `{ "notion": { "url": … } }`; or one entry and nothing around it.
  const bare = record(root)
  if (!found.length && bare && bare.command !== undefined && looksLikeEntry(bare)) found.push(['', bare])
  else if (!found.length && bare && Object.values(bare).every(record) && Object.values(bare).some(looksLikeEntry)) found.push(...entriesOf(bare))
  return found
}

/** `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json` and their like. null = not JSON. */
export function readMcpConfig(text: string): ReadTools | null {
  const root = parseJsonc(text)
  return root === undefined ? null : readEntries(serverEntries(root))
}

/**
 * What the server keeps while it reads one repo's package files (lib/repo-read.ts). A pasted text is
 * read without one: a package's bare name is not among what this module may return there.
 */
export interface PackageLedger {
  /** The names of the repo's other package.json files: its own packages. */
  workspace: ReadonlySet<string>
  /** The names of the repo's pyproject.toml files, as PyPI folds them: its own packages too. */
  projects: ReadonlySet<string>
  /** The npm scope of the repo's makers, lowercased, without the `@`: `openclaw` for `@openclaw/*`. */
  scope: string | null
  /** The repo's own packages this file names: left out of its tools. */
  own: Set<string>
  /** Every package named, under the address of its tool, lowercased: several may be one tool on our list. */
  names: Map<string, Set<string>>
}
export const packageLedger = (workspace: ReadonlySet<string> = new Set(), scope: string | null = null, projects: ReadonlySet<string> = new Set()): PackageLedger => ({ workspace, projects, scope, own: new Set(), names: new Map() })

function keepName(ledger: PackageLedger | undefined, address: string, name: string) {
  if (!ledger) return
  const key = address.toLowerCase()
  ledger.names.set(key, (ledger.names.get(key) ?? new Set()).add(name.toLowerCase()))
}

/** The package's own name in a package.json; null = none. */
export function packageNameOf(text: string): string | null {
  const name = record(parseJsonc(text))?.name
  return typeof name === 'string' ? name : null
}

/**
 * package.json: its `dependencies` only. No `@types`, and no package of the repo itself: its other
 * package.json files, anything linked from inside it, and the npm scope of its own makers.
 */
export function readPackageJson(text: string, ledger?: PackageLedger): ReadTools | null {
  const root = record(parseJsonc(text))
  if (!root) return null
  const tools: NamedTool[] = []
  // A pasted file (no ledger) says what of it is not looked up; a repo's map has its own words for that.
  const unread: string[] = []
  let [web, beside] = [0, ledger ? 0 : ['devDependencies', 'optionalDependencies', 'peerDependencies'].reduce((n, k) => n + Object.keys(record(root[k]) ?? {}).length, 0)]
  for (const [name, version] of Object.entries(record(root.dependencies) ?? {})) {
    const v = typeof version === 'string' ? version.trim() : ''
    if (name.startsWith('@types/')) { beside++; continue }
    // `"react": "npm:preact@10"` installs preact; `github:owner/repo` installs the repository.
    const alias = /^npm:(.+)$/.exec(v)?.[1]
    if (ledger?.workspace.has(name) || /^(?:workspace|file|link|portal|catalog:workspace):/.test(v) || (ledger?.scope && (alias ?? name).toLowerCase().startsWith(`@${ledger.scope}/`))) { ledger?.own.add(name.toLowerCase()); beside++; continue }
    const git = addressOfGit(v) ?? (GITHUB_SHORT.test(v) ? addressOfGit(`github:${v}`) : null)
    // A tarball or a repository somewhere else: the name says nothing about what is installed.
    if (!git && v.includes('://')) { web++; continue }
    const named: Named = git ?? (alias ? addressOfNpmSpec(alias) : versioned(addressOfNpmSpec(name), versionGiven(v)))
    if (typeof named !== 'object') { unread.push(name); continue }
    tools.push(toolFrom(named, 'package'))
    keepName(ledger, named.address, git ? named.address : (alias ?? name).replace(/(?!^)@.*$/, ''))
  }
  if (!ledger) return { tools, own: 0, unnamed: unread.length, ...(web ? { web } : {}), ...(unread.length ? { unread } : {}), ...(beside ? { beside } : {}) }
  return { ...NOTHING_READ, tools }
}

/** PyPI reads `a_b`, `a.b` and `A-B` as one project. */
const pyName = (name: string): string => name.toLowerCase().replace(/[._-]+/g, '-')

/** The project's own name in a pyproject.toml, as PyPI folds it; null = none. */
export function projectNameOf(text: string): string | null {
  const name = ownProject(parseTomlTables(text))
  return typeof name === 'string' ? pyName(name) : null
}
const ownProject = (toml: ReturnType<typeof parseTomlTables>) => toml.get('project')?.get('name') ?? toml.get('tool.poetry')?.get('name')

function fromPySpecs(specs: readonly string[], ledger?: PackageLedger): ReadTools {
  const tools: NamedTool[] = []
  for (const spec of specs) {
    const name = /^[A-Za-z0-9._-]+/.exec(spec.trim())?.[0]
    if (name && ledger?.projects.has(pyName(name))) { ledger.own.add(pyName(name)); continue }
    const named = addressOfPySpec(spec)
    if (typeof named !== 'object') continue
    tools.push(toolFrom(named, 'package'))
    keepName(ledger, named.address, pyName(name ?? named.address))
  }
  return { ...NOTHING_READ, tools }
}

/** requirements.txt: one requirement a line; options (`-r`, `--index-url`) and comments are left out. */
export function readRequirements(text: string, ledger?: PackageLedger): ReadTools {
  const specs = text.split(/\r?\n/).map((l) => l.replace(/(?:^|\s)#.*$/, '').trim()).filter((l) => l && !l.startsWith('-'))
  return fromPySpecs(specs, ledger)
}

/** pyproject.toml: `[project] dependencies`, and Poetry's table of them. */
export function readPyproject(text: string, ledger?: PackageLedger): ReadTools {
  const toml = parseTomlTables(text)
  const own = ownProject(toml)
  const listed = toml.get('project')?.get('dependencies')
  const poetry = [...(toml.get('tool.poetry.dependencies')?.keys() ?? [])].filter((n) => n.toLowerCase() !== 'python')
  return fromPySpecs([...(Array.isArray(listed) ? listed : []), ...poetry].filter((n) => n !== own), ledger)
}

/** A config in TOML (Codex): `[mcp_servers.<name>]` tables. */
function readTomlServers(text: string): ReadTools {
  const tables = [...parseTomlTables(text)].filter(([name]) => name.startsWith('mcp_servers'))
  return readEntries(tables.flatMap(([name, t]): Entry[] => {
    const given = name.slice('mcp_servers.'.length)
    // `[mcp_servers]` with a server written in one line, which we do not read.
    if (name === 'mcp_servers') return [...t.keys()].map((k) => [k.split('.')[0], null])
    if (!given.includes('.')) return [[given, Object.fromEntries(t)]]
    // `[mcp_servers.x.env]` belongs to x. A name with a dot in it is a server we cannot tell apart from that.
    return /\.(?:env|headers|http_headers|env_http_headers|tools)(?:\.|$)/.test(name) || !(t.has('command') || t.has('url')) ? [] : [[given, null]]
  }))
}

// ─── What a person pastes ─────────────────────────────────────────────────────

export type Pasted =
  /** One repository's address and nothing else: it is read as a repo. */
  | { kind: 'repo'; repo: string }
  | { kind: 'tools'; read: ReadTools }
  /** A config we could read, with nothing in it that names a tool; or a text that is none of these. */
  | { kind: 'nothing'; read: ReadTools }

/** An address on a line of its own. A website or a server keeps its host only, as a config's URL does. */
function addressOfToken(token: string): string | null {
  const t = token.replace(/^[<("'`]+|[>)"'`,;.]+$/g, '')
  const parsed = parseItemAddress(t)
  if (parsed.status !== 'item') return null
  if (parsed.item.kind !== 'website' && parsed.item.kind !== 'mcp-server') return parsed.item.address
  // A dotted token is not always a host: a key can be `aaa.bbb.ccc` too. Only what is written as a host is one.
  if (!/^(?:https?:\/\/)?(?:[a-z0-9-]{1,40}\.)+[a-z]{2,12}(?:[/?#]|$)/.test(t)) return null
  const server = addressOfServer(`https://${new URL(parsed.item.url).hostname}`)
  return typeof server === 'object' ? itemOfAddress(server.address).address : null
}

const RUNNERS = /^(?:npx|bunx|pnpx|uvx|pipx|docker|podman)$/
/** Runners of two words: `pnpm dlx`, `uv tool run`. The first word alone (`npm install x`) runs nothing we read. */
const RUNNERS_OF_TWO = /^(?:(?:pnpm|yarn) dlx|npm (?:exec|x)|bun x|uv tool)$/

/** Where the runner stands in a command line's words; -1 = there is none. */
/** `node server.js`, `python -m x`, `./run.sh`: a command of the person's own machine, never words with a space in them. */
export const isLocalCommand = (words: readonly string[]): boolean =>
  words.length > 1 && (/^(?:\.{0,2}|~)[\\/]/.test(words[0]) || (LOCAL_RUNNERS.has(baseName(words[0])) && /^-|[\\/]|\.\w+$/.test(words[1])))

export const runnerAt = (words: readonly string[]): number =>
  words.findIndex((w, i) => RUNNERS.test(baseName(w)) || RUNNERS_OF_TWO.test(`${baseName(w)} ${words[i + 1] ?? ''}`))

/** A line that runs or installs something, or names a package in a registry's own short form: never a line of words. */
const ADDS_SERVER = /^(?:\$\s+)?[a-z][\w.-]*\s+mcp\s+add(?:-json)?\s/i
const INSTALLS = /^(?:\$\s+|sudo\s+)*(?:(?:npm|pnpm|yarn|bun|cargo|go|gem|brew|uv|poetry|pip3?)\s+(?:i|add|install|get|ci|tool|pip|create)|(?:\S*\/)?(?:ba|z|da|k|fi)?sh\s+-\w*c|curl\b.*\|\s*(?:ba|z)?sh)\b/i
const SHORT_FORM = /^(?:@[a-z0-9~][\w.~-]*\/[a-z0-9~][\w.~-]*(?:@\S*)?|[a-z0-9][\w.-]*(?:\[[^\]]*\])?\s*(?:==|>=|<=|~=)\s*\d\S*|[a-z0-9][\w.-]*@(?:npm:\S+|[v^~<>=]*\d\S*))$/i

function readLines(text: string): ReadTools {
  const parts: ReadTools[] = []
  const notRead: Entry = ['', null]
  for (const raw of text.replace(/\\\r?\n/g, ' ').split(/\r?\n/)) {
    // A list's sign, and the marks a page puts around a command: they are not the shell's own.
    const line = raw.trim().replace(/^[-*•]\s+/, '').replace(/^`+([^`]*)`+$/, '$1')
    const words = line.split(/[\s,]+/).filter(Boolean)
    // A command to run or to add a server (`claude mcp add x -- npx -y <package>`): read from its runner on.
    const command = shellWords(line)
    const at = runnerAt(command)
    if (at >= 0) {
      // Another command beside it or inside it was not read, so the line was not.
      const whole = shellParts(line).length <= 1 && !lineRunsInside(line)
      parts.push(readEntries([whole ? ['', { command: command[at], args: command.slice(at + 1) }] : notRead]))
      continue
    }
    const tools = words.map(addressOfToken).filter((a): a is string => a !== null).map((address) => ({ address, in: 'list' as const }))
    if (ADDS_SERVER.test(line) ? tools.length === 0 : INSTALLS.test(line) || SHORT_FORM.test(line) || runnerAt(words.map((w) => w.replace(/^[`"'(]+/, ''))) >= 0) parts.push(readEntries([notRead]))
    else parts.push({ ...NOTHING_READ, tools, own: tools.length === 0 && isLocalCommand(command) ? 1 : 0 })
  }
  return joinRead(parts)
}

export function readPasted(text: string): Pasted {
  const trimmed = text.trim()
  if (trimmed && !/\s/.test(trimmed)) {
    const one = parseItemAddress(trimmed)
    if (one.status === 'item' && one.item.kind === 'github-repo') return { kind: 'repo', repo: one.item.address.slice('github.com/'.length) }
  }
  const config = /^[{[]/.test(trimmed) || /^\/[/*]/.test(trimmed) ? parseJsonc(trimmed) : undefined
  let read: ReadTools
  if (config !== undefined) read = joinRead([readEntries(serverEntries(config)), readPackageJson(trimmed) ?? NOTHING_READ])
  // JSON that does not parse is not read as lines: a broken config is full of things that are not addresses.
  else if (/^[{[]/.test(trimmed) && !/^\[[\w.-]+/.test(trimmed)) read = NOTHING_READ
  else if (/^\s*\[mcp_servers[.\]]/m.test(text)) read = joinRead([readTomlServers(text)])
  else read = readLines(text)
  return read.tools.length ? { kind: 'tools', read } : { kind: 'nothing', read }
}
