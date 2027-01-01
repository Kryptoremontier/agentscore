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
}

/** At most this many package pages per tool. */
export const VIA_MAX = 8

export interface ReadTools {
  tools: NamedTool[]
  /** MCP servers that run from the person's own files or machine: there is no public address to name. */
  own: number
  /** MCP servers whose tool could not be told from what we know how to read. */
  unnamed: number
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
    byAddress.set(key, via.length ? { ...kept, via } : kept)
  }
  return {
    tools: [...byAddress.values()],
    own: parts.reduce((n, p) => n + p.own, 0),
    unnamed: parts.reduce((n, p) => n + p.unnamed, 0),
  }
}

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

/** A tool, or why there is none: `own` = it runs from the person's own files or machine, `unnamed` = we can't tell. */
export type Named = {
  address: string
  via?: string
  /** The exact version the command asks for (`@1.0.1`, `==1.0`). Beside the address, never part of it; a range or a tag is none. */
  version?: string
} | 'own' | 'unnamed'

/** One npm version, written whole. `1.2`, `^1.2.3` and `latest` can each be several, so they name none. */
export const NPM_EXACT = /^[v=]*\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$/
/** One PyPI version: a number first, and no wildcard. */
export const PYPI_EXACT = /^v?\d[0-9A-Za-z.!+_-]*$/
const versioned = (n: Named, version: string | undefined, exact: RegExp): Named => (typeof n === 'object' && version && exact.test(version) ? { ...n, version } : n)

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

/** A GitHub repository named by a git URL or npm's shorthand; null = it names none. */
function addressOfGit(raw: string): string | null {
  const m = /^(?:git\+)?(?:https?:\/\/|ssh:\/\/git@|git:\/\/|git@)?github(?:\.com[/:]|:)([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:[@#/?].*)?$/.exec(raw.trim())
  if (!m) return null
  const parsed = parseItemAddress(`github.com/${m[1]}/${m[2]}`)
  return parsed.status === 'item' ? parsed.item.address : null
}

/** `@scope/name@1.2` → `@scope/name`; a git address → its repository. */
function addressOfNpmSpec(spec: string): Named {
  const git = addressOfGit(spec)
  if (git) return { address: git }
  if (/^[./~]|^file:|^[a-z]:\\/i.test(spec)) return 'own'
  const m = /^(@[^/@\s]+\/[^/@\s]+|[^/@\s:]+)(?:@([^\s]*))?$/.exec(spec)
  return m ? versioned(namedPackage('npm', m[1]), m[2], NPM_EXACT) : 'unnamed'
}

/** `name[extra]==1.0`, `name@1.0`, `git+https://github.com/o/r` → the project. */
function addressOfPySpec(spec: string): Named {
  // `name @ git+https://github.com/o/r` installs the repository.
  const git = addressOfGit(/^[\w.-]+(?:\[[^\]]*\])?\s*@\s*(\S+:\/\/\S+)/.exec(spec)?.[1] ?? spec)
  if (git) return { address: git }
  if (/^[./~]|^file:|^[a-z]:\\/i.test(spec) || spec.includes('://')) return 'own'
  const name = /^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)(?:\[[^\]]*\])?\s*(?:$|[=<>!~;@\s])/.exec(spec)?.[1]
  // `==1.0` and uv's `@1.0` are one version; `==1.*` and `>=1` are not.
  const version = /^[^=<>!~;@\s]+\s*(?:={2,3}|@)\s*([^\s,;]+)/.exec(spec)?.[1]
  return name ? versioned(namedPackage('pypi', name), version, PYPI_EXACT) : 'unnamed'
}

function addressOfImage(image: string): Named {
  const name = image.replace(/@sha256:.*$/, '').replace(/:[^/:]*$/, '').toLowerCase().replace(/^docker\.io\//, '')
  const listed = seedOfPackage('image', name)
  if (listed) return { address: listed }
  // Docker Hub's two forms: `owner/image`, and an official image with no owner.
  const hub = /^[a-z0-9_-]+\/[a-z0-9._-]+$/.test(name) ? `r/${name}` : /^[a-z0-9_-]+$/.test(name) ? `_/${name}` : null
  if (!hub) return 'unnamed'
  const parsed = parseItemAddress(`hub.docker.com/${hub}`)
  return parsed.status === 'item' ? { address: parsed.item.address } : 'unnamed'
}

/** What may stand between a runner and the package: flags with no value, and flags whose next argument is a value. */
interface Flags { bare: ReadonlySet<string>; valued: ReadonlySet<string>; names?: ReadonlySet<string>; joined?: RegExp }

const NPX: Flags = { bare: new Set(['-y', '--yes', '-q', '--quiet', '--prefer-offline', '--prefer-online', '--ignore-existing', '--bun', '--silent', '--']), valued: new Set(), names: new Set(['-p', '--package']) }
const UVX: Flags = { bare: new Set(['-q', '--quiet', '--isolated', '--refresh', '--no-cache', '--prerelease=allow', '--']), valued: new Set(['--python', '--with', '--prerelease']), names: new Set(['--from', '--spec']) }
const DOCKER: Flags = {
  bare: new Set(['-i', '-t', '-it', '-ti', '--rm', '--init', '-d', '--interactive', '--tty', '--privileged', '--read-only']),
  valued: new Set(['-e', '--env', '--env-file', '-v', '--volume', '--mount', '--name', '--network', '--net', '-p', '--publish', '-w', '--workdir', '-u', '--user', '--platform', '--pull', '--entrypoint', '--add-host', '-l', '--label', '-m', '--memory', '--cpus']),
  joined: /^--(?:env|env-file|volume|mount|name|network|net|publish|workdir|user|platform|pull|entrypoint|add-host|label|memory|cpus)=/,
}

/** The first argument that names something, or null at the first one we do not know. */
function firstNamed(args: readonly string[], flags: Flags): { value: string; rest: string[] } | null {
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (flags.names?.has(a)) return args[i + 1] === undefined ? null : { value: args[i + 1], rest: args.slice(i + 2) }
    const named = /^(--[a-z]+)=(.+)$/.exec(a)
    if (named && flags.names?.has(named[1])) return { value: named[2], rest: args.slice(i + 1) }
    if (flags.bare.has(a) || flags.joined?.test(a)) continue
    if (flags.valued.has(a)) { i++; continue }
    if (a.startsWith('-')) return null
    return { value: a, rest: args.slice(i + 1) }
  }
  return null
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
    // A bridge to a hosted server: the tool is the server, not the bridge.
    if (/^mcp-remote(?:@|$)/.test(pkg.value)) return pkg.rest[0] ? addressOfServer(pkg.rest[0]) : 'unnamed'
    return addressOfNpmSpec(pkg.value)
  }
  const uvx = name === 'uvx' ? rest
    : name === 'uv' && sub === 'tool' && rest[1] === 'run' ? rest.slice(2)
    : name === 'pipx' && sub === 'run' ? rest.slice(1)
    : null
  if (uvx) {
    const pkg = firstNamed(uvx, UVX)
    return pkg ? addressOfPySpec(pkg.value) : 'unnamed'
  }
  if ((name === 'docker' || name === 'podman') && (sub === 'run' || (sub === 'container' && rest[1] === 'run'))) {
    const image = firstNamed(rest.slice(sub === 'run' ? 1 : 2), DOCKER)
    return image ? addressOfImage(image.value) : 'unnamed'
  }
  return LOCAL_RUNNERS.has(name) || /[\\/]/.test(head ?? '') ? 'own' : 'unnamed'
}

function addressOfEntry(entry: Record<string, unknown>): Named {
  const url = [entry.url, entry.serverUrl, entry.httpUrl].find((u): u is string => typeof u === 'string')
  if (url) return addressOfServer(url)
  // `command` is a word with `args`, or (opencode) the whole line as a list.
  if (Array.isArray(entry.command)) { const [c, ...a] = strings(entry.command); return c ? addressOfCommand(c, a) : 'unnamed' }
  return typeof entry.command === 'string' ? addressOfCommand(entry.command, strings(entry.args)) : 'unnamed'
}

function readEntries(entries: readonly Record<string, unknown>[]): ReadTools {
  const named = entries.map(addressOfEntry)
  return {
    // Two servers of one listed tool are one tool; joinRead keeps each one's package page in `via`.
    tools: named.filter((n): n is { address: string; via?: string } => typeof n === 'object').map((n) => ({ address: n.address, in: 'mcp', ...(n.via ? { via: [n.via] } : {}) })),
    own: named.filter((n) => n === 'own').length,
    unnamed: named.filter((n) => n === 'unnamed').length,
  }
}

// ─── The files ────────────────────────────────────────────────────────────────

/** The names the clients give the table of servers: Claude, Cursor, Windsurf · VS Code · opencode · Zed. */
const SERVER_TABLES = ['mcpServers', 'servers', 'mcp', 'context_servers']
const looksLikeEntry = (v: unknown) => { const e = record(v); return !!e && (typeof e.url === 'string' || typeof e.serverUrl === 'string' || typeof e.httpUrl === 'string' || typeof e.command === 'string' || Array.isArray(e.command)) }

/** Every server entry in a parsed config, wherever its client keeps the table (settings files nest it). */
function serverEntries(root: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = []
  const walk = (v: unknown, depth: number) => {
    const node = record(v)
    if (!node || depth > 4) return
    for (const [key, child] of Object.entries(node)) {
      const table = record(child)
      if (!table) continue
      const entries = SERVER_TABLES.includes(key) ? Object.values(table).filter(looksLikeEntry) : []
      if (entries.length) found.push(...entries as Record<string, unknown>[])
      else walk(table, depth + 1)
    }
  }
  walk(root, 0)
  // The table on its own, without its name: `{ "notion": { "url": … } }`.
  const bare = record(root)
  if (!found.length && bare && Object.values(bare).length > 0 && Object.values(bare).every(looksLikeEntry)) found.push(...Object.values(bare) as Record<string, unknown>[])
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
  for (const [name, version] of Object.entries(record(root.dependencies) ?? {})) {
    const v = typeof version === 'string' ? version.trim() : ''
    if (name.startsWith('@types/')) continue
    // `"react": "npm:preact@10"` installs preact; `github:owner/repo` installs the repository.
    const alias = /^npm:(.+)$/.exec(v)?.[1]
    if (ledger?.workspace.has(name) || /^(?:workspace|file|link|portal|catalog:workspace):/.test(v) || (ledger?.scope && (alias ?? name).toLowerCase().startsWith(`@${ledger.scope}/`))) { ledger?.own.add(name.toLowerCase()); continue }
    const git = addressOfGit(v)
    // A tarball or a repository somewhere else: the name says nothing about what is installed.
    if (!git && v.includes('://')) continue
    const named: Named = git ? { address: git } : addressOfNpmSpec(alias ?? name)
    if (typeof named !== 'object') continue
    tools.push({ address: named.address, in: 'package', ...(named.via ? { via: [named.via] } : {}) })
    keepName(ledger, named.address, git ? named.address : (alias ?? name).replace(/(?!^)@.*$/, ''))
  }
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
    tools.push({ address: named.address, in: 'package', ...(named.via ? { via: [named.via] } : {}) })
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
  const entries = [...parseTomlTables(text)].filter(([name]) => /^mcp_servers\.[^.]+$/.test(name)).map(([, t]) => Object.fromEntries(t))
  return readEntries(entries)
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

function readLines(text: string): ReadTools {
  const parts: ReadTools[] = []
  for (const line of text.split(/\r?\n/)) {
    const words = line.trim().replace(/^[-*•]\s+/, '').split(/[\s,]+/).filter(Boolean)
    // A command to run or to add a server (`claude mcp add x -- npx -y <package>`): read from its runner on.
    const at = runnerAt(words)
    if (at >= 0) { parts.push(readEntries([{ command: words[at], args: words.slice(at + 1) }])); continue }
    parts.push({ ...NOTHING_READ, tools: words.map(addressOfToken).filter((a): a is string => a !== null).map((address) => ({ address, in: 'list' })) })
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
  else if (/^\s*\[mcp_servers\./m.test(text)) read = joinRead([readTomlServers(text)])
  else read = readLines(text)
  return read.tools.length ? { kind: 'tools', read } : { kind: 'nothing', read }
}
