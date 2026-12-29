/**
 * The folders a repo itself says its packages are in (Etap 17). Pure.
 *
 * Until now the map looked into `apps`, `packages` and `services` (and `lib`, `libs`) because many
 * repos keep their packages there. A repo that keeps them somewhere else was read as its main folder
 * alone, and the page said that number as if it were the whole: modelcontextprotocol/servers read
 * "1 tool" while its package.json says `"workspaces": ["src/*"]`. What the repo declares is followed
 * first:
 *
 *  - package.json: `workspaces` (a list, or `{ packages: [...] }`)
 *  - pnpm-workspace.yaml: `packages:`
 *  - pyproject.toml: uv's `[tool.uv.workspace] members`, and Poetry's dependencies with a `path`
 *
 * One level of each pattern: `src/*` is the folders directly in `src`; `packages/**` is read as
 * `packages/*`; `apps/web` is that one folder. What a pattern asks for deeper than that is not
 * followed, and the page says so. A pattern that leaves the repo (`../x`, `/x`) is not a pattern.
 */

import { parseJsonc, parseTomlTables } from './map-read'

/** Asked for by name in the main folder, beside the files that name tools: it names folders only. */
export const PNPM_WORKSPACE = 'pnpm-workspace.yaml'

/**
 * Where a repo can declare its workspace folders, as `declaredIn` reads them: package.json `workspaces`,
 * pnpm-workspace.yaml `packages:`, uv's `[tool.uv.workspace] members`, Poetry's dependencies with a `path`.
 * /how names each of these (`MAP_DECLARED` in people-copy.ts; a test holds the two lists equal).
 */
export const WORKSPACE_SOURCES = ['npm', 'pnpm', 'uv', 'poetry'] as const
export type WorkspaceSource = (typeof WORKSPACE_SOURCES)[number]

/** How many patterns of one repo are followed, and how deep a pattern's own folder may be. */
export const PATTERNS_MAX = 12
const DEPTH_MAX = 3

export interface WorkspacePattern {
  /** The folder whose direct children are meant; '' = the main folder. */
  parent: string
  /** Which of its children: every one (null), or the ones this matches (`web`, `pkg-*`). */
  child: RegExp | null
  /** The pattern has no star: this one folder of `parent`, which needs no listing. */
  exact: string | null
  /** The pattern goes on below that level (a second star further down, or `**`): not followed. */
  deeper: boolean
}

const SEGMENT = /^[A-Za-z0-9._@+~-]+$/
const globOf = (segment: string): RegExp => new RegExp(`^${segment.split('*').map((s) => s.replace(/[.+~]/g, '\\$&')).join('[^/]*')}$`)

/** One declared pattern as the reader follows it; null = not one we follow (an exclusion, a way out of the repo, the main folder itself). */
export function patternOf(raw: string): WorkspacePattern | null {
  const text = raw.trim().replace(/^\.\//, '').replace(/\/+$/, '')
  if (!text || text === '.' || text.startsWith('!') || text.startsWith('/') || text.includes('\\') || text.length > 200) return null
  const parts = text.split('/')
  if (parts.some((p) => p === '..' || p === '.' || p === '')) return null
  const at = parts.findIndex((p) => p.includes('*'))
  // No star: that one folder. A star: the children of what stands before it.
  const cut = at < 0 ? parts.length - 1 : at
  const parent = parts.slice(0, cut)
  const here = parts[cut]
  if (parent.length > DEPTH_MAX || !parent.every((p) => SEGMENT.test(p))) return null
  const any = /^\*+$/.test(here)
  if (!any && !SEGMENT.test(here.replace(/\*/g, ''))) return null
  // `**` alone, or anything after the starred folder, asks for more than one level.
  const deeper = at >= 0 && (parts.length > cut + 1 || here.includes('**'))
  return { parent: parent.join('/'), child: any ? null : globOf(here.replace(/\*+/g, '*')), exact: at < 0 ? here : null, deeper }
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** `packages:` of a pnpm-workspace.yaml: the items of that one list, quoted or not. Nothing else of the file is read. */
function pnpmPackages(text: string): string[] {
  const out: string[] = []
  let inList = false
  for (const line of text.split(/\r?\n/)) {
    const bare = line.replace(/\s+#.*$/, '')
    if (/^packages\s*:/.test(bare)) {
      inList = true
      // `packages: ['a/*', "b"]` on one line.
      out.push(...[...bare.slice(bare.indexOf(':') + 1).matchAll(/["']([^"']+)["']/g)].map((m) => m[1]))
      continue
    }
    if (!inList) continue
    const item = /^\s*-\s*(?:"([^"]*)"|'([^']*)'|(\S.*?))\s*$/.exec(bare)
    if (item) out.push(item[1] ?? item[2] ?? item[3])
    else if (/^\S/.test(bare)) inList = false
  }
  return out
}

/**
 * What one of the main folder's files declares, as written. `path` is the file's name there:
 * package.json, pnpm-workspace.yaml or pyproject.toml; any other file declares nothing.
 */
export function declaredIn(path: string, text: string): string[] {
  if (path === 'package.json') {
    const root = parseJsonc(text)
    const w = root && typeof root === 'object' && !Array.isArray(root) ? (root as { workspaces?: unknown }).workspaces : null
    return Array.isArray(w) ? strings(w) : w && typeof w === 'object' ? strings((w as { packages?: unknown }).packages) : []
  }
  if (path === PNPM_WORKSPACE) return pnpmPackages(text)
  if (path === 'pyproject.toml') {
    const toml = parseTomlTables(text)
    const members = toml.get('tool.uv.workspace')?.get('members')
    // Poetry has no workspaces; a monorepo names its own packages as dependencies with a path.
    const paths = [...text.matchAll(/^\s*[A-Za-z0-9._-]+\s*=\s*\{[^}\n]*\bpath\s*=\s*["']([^"']+)["'][^}\n]*\}/gm)].map((m) => m[1])
    return [...(Array.isArray(members) ? members : []), ...paths]
  }
  return []
}

/** The patterns of a repo's main files, each once, in the order declared, at most PATTERNS_MAX. `more`: how many were left. */
export function patternsOf(files: ReadonlyArray<{ path: string; text: string }>): { patterns: WorkspacePattern[]; more: number } {
  const seen = new Set<string>()
  const all: WorkspacePattern[] = []
  for (const f of files) {
    for (const raw of declaredIn(f.path, f.text)) {
      const p = patternOf(raw)
      const key = p && `${p.parent}|${p.child?.source ?? '*'}`
      if (!p || seen.has(key!)) continue
      seen.add(key!)
      all.push(p)
    }
  }
  return { patterns: all.slice(0, PATTERNS_MAX), more: Math.max(0, all.length - PATTERNS_MAX) }
}

/** Files of a language the map does not read, by the file a project of that language keeps in its main folder. */
const MANIFESTS: ReadonlyArray<[RegExp, string]> = [
  [/^Cargo\.toml$/, 'Rust'], [/^go\.mod$/, 'Go'], [/^(?:pom\.xml|build\.gradle(?:\.kts)?)$/, 'Java'], [/^Gemfile$/, 'Ruby'],
  [/^composer\.json$/, 'PHP'], [/^mix\.exs$/, 'Elixir'], [/\.(?:csproj|sln)$/, '.NET'], [/^Package\.swift$/, 'Swift'],
]
/** The languages whose project file is among these file names, in the table's order. */
export const languagesOf = (fileNames: readonly string[]): string[] => MANIFESTS.filter(([re]) => fileNames.some((f) => re.test(f))).map(([, name]) => name).filter((n, i, a) => a.indexOf(n) === i)
