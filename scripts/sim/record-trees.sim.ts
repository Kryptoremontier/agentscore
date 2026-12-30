/**
 * Etap 17: writes tests/e2e/github-trees.json, the map's repositories for the harness, from clones.
 *
 *   CLONES_DIR=/path/to/clones npm run record:trees
 *
 * The build sandbox cannot reach api.github.com, so the harness server answers a repo's folder lists
 * from this file (indexer-pace-server.cjs); the files themselves are read for real from the raw host.
 * A clone is `git clone --depth 1 --filter=blob:none --no-checkout https://github.com/<owner>/<repo>
 * $CLONES_DIR/<owner>_<repo>` (lower case). Recorded per repo: every folder of its main folder, the
 * folders the reader lists (the usual ones and the ones the repo declares, lib/map-workspaces.ts) with
 * their children, and which of the files the map reads each of those holds. Entries that are answers,
 * not repositories (`status`), and a repo with no clone, are kept as they were.
 */
import { it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { FILES } from '../../src/lib/repo-read'
import { LIB_FOLDERS, WORKSPACE_FOLDERS } from '../../src/lib/map-tools'
import { PNPM_WORKSPACE, patternsOf } from '../../src/lib/map-workspaces'

const FILE = path.resolve(__dirname, '..', '..', 'tests', 'e2e', 'github-trees.json')
/** Repos added with Etap 17: a declared `src/*`, and one that declares nothing; then a stranger's repo that shares tools with ours (2026-12-29); then the map of the first person from outside (2026-12-30). */
const ADDED: Record<string, string> = { 'modelcontextprotocol/servers': 'modelcontextprotocol/servers', 'run-llama/llama_index': 'run-llama/llama_index', 'omni6nt/viewpoint': 'omni6nt/viewpoint', 'intuition-box/signal-finder': 'intuition-box/signal-finder' }
/** Project files of languages the map does not read: recorded so that the line under the headline can name them. A README, so that a repo with none of our files still has a file. */
const OTHER = /^(?:README(?:\.md)?|Cargo\.toml|go\.mod|pom\.xml|build\.gradle(?:\.kts)?|Gemfile|composer\.json|mix\.exs|Package\.swift|.*\.(?:csproj|sln))$/

it('records the trees', () => {
  const clones = process.env.CLONES_DIR
  if (!clones) throw new Error('CLONES_DIR is not set')
  const had = JSON.parse(readFileSync(FILE, 'utf8')) as { _note: string; repos: Record<string, { full_name?: string; status?: number; paths?: string[]; dirs?: string[] }> }
  for (const [key, full] of Object.entries(ADDED)) had.repos[key] ??= { full_name: full, paths: [] }
  for (const [key, repo] of Object.entries(had.repos)) {
    const dir = path.join(clones, key.replace('/', '_'))
    if (repo.status || !existsSync(dir)) { console.log(`kept      ${key}`); continue }
    const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
    const list = (folder: string) => {
      try {
        return git('ls-tree', folder ? `HEAD:${folder}` : 'HEAD').split('\n').filter(Boolean).map((l) => ({ tree: l.split(/\s+/)[1] === 'tree', name: l.slice(l.indexOf('\t') + 1) }))
      } catch { return null }
    }
    const main = list('') ?? []
    const blobs = new Set(main.filter((e) => !e.tree).map((e) => e.name))
    const dirs = new Set(main.filter((e) => e.tree).map((e) => e.name))
    const paths = new Set<string>([...blobs].filter((b) => (FILES as readonly string[]).includes(b) || b === PNPM_WORKSPACE || OTHER.test(b)))
    // The two editors' configs that live in a folder of the main folder.
    for (const f of FILES.filter((x) => x.includes('/'))) if (list(path.dirname(f))?.some((e) => !e.tree && e.name === path.basename(f))) paths.add(f)
    const declaring = [...paths].filter((p) => p === 'package.json' || p === PNPM_WORKSPACE || p === 'pyproject.toml').map((p) => ({ path: p, text: git('show', `HEAD:${p}`) }))
    const holds = (folder: string) => { for (const e of list(folder) ?? []) if (!e.tree && (FILES as readonly string[]).includes(e.name)) paths.add(`${folder}/${e.name}`) }
    const parents = new Set<string>([...WORKSPACE_FOLDERS, ...LIB_FOLDERS])
    for (const p of patternsOf(declaring).patterns) {
      if (p.exact) { const folder = p.parent ? `${p.parent}/${p.exact}` : p.exact; if (list(folder)) { dirs.add(folder); holds(folder) } } else if (p.parent) parents.add(p.parent)
    }
    for (const parent of parents) {
      const children = list(parent)
      if (!children) continue
      // Every folder on the way down is listed too.
      parent.split('/').forEach((_, i, a) => dirs.add(a.slice(0, i + 1).join('/')))
      for (const c of children.filter((e) => e.tree)) { dirs.add(`${parent}/${c.name}`); holds(`${parent}/${c.name}`) }
    }
    had.repos[key] = { full_name: repo.full_name, paths: [...paths].sort(), dirs: [...dirs].sort() }
    console.log(`recorded  ${key}: ${paths.size} files, ${dirs.size} folders`)
  }
  had._note = had._note.replace(/ Recorded again .*$/, '') + ` Recorded again on ${new Date().toISOString().slice(0, 10)} with \`npm run record:trees\` (Etap 17): every folder of each main folder, and the folders each repo declares its packages in.`
  writeFileSync(FILE, `${JSON.stringify(had, null, 1)}\n`)
})
