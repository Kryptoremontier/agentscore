/**
 * Etap 17, run B: writes src/lib/__tests__/fixtures/registry-recorded.json, the registries' own
 * answers the facts' tests replay (registry-facts-recorded.test.ts).
 *
 *   npm run record:registry
 *
 * For each package: npm's `/<name>/latest` (or PyPI's `/pypi/<name>/json`), npm's whole document cut
 * down to its `time` map, OSV's answer for the latest version, the one file of the repository it names
 * (raw.githubusercontent.com), and GitHub's API answer for that repository. Each answer is kept under
 * the request that got it. What is cut is said in `_note`; no value is changed.
 *
 * `ADD=1` keeps every answer the file already has and writes only the ones it lacks.
 *
 * GitHub's API is not reachable from every machine (the build sandbox reaches it only for our own
 * repository): an answer that could not be read is kept as it was in the file, with its own `from`.
 */
import { it } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const FILE = path.resolve(__dirname, '..', '..', 'src', 'lib', '__tests__', 'fixtures', 'registry-recorded.json')

const NPM = ['crossenv', 'loadsh', 'lodash', '@modelcontextprotocol/server-github', 'request', '@playwright/mcp']
/** A package whose project moved on to a new name in the same repository (2026-12-30): not in the one request for all. */
const NPM_MOVED = ['graphql-request']
/** Who maintains these today: npm's own list. */
const MAINTAINERS = ['graphql-request', 'graffle', 'loadsh', 'lodash']
const PYPI = ['requests']
/** The file that says what a repository's package is: `owner/repo` → the paths asked for. */
const FILES: Record<string, string[]> = {
  'lodash/lodash': ['package.json', 'pnpm-workspace.yaml', 'lerna.json'],
  'request/request': ['package.json'],
  'microsoft/playwright-mcp': ['package.json', 'pnpm-workspace.yaml', 'lerna.json'],
  'modelcontextprotocol/servers': ['package.json', 'src/github/package.json'],
  'psf/requests': ['pyproject.toml', 'setup.cfg'],
  'graffle-js/graffle': ['package.json', 'pnpm-workspace.yaml', 'lerna.json'],
}
const REPOS = ['lodash/lodash', 'request/request', 'microsoft/playwright-mcp', 'modelcontextprotocol/servers', 'psf/requests']

interface Kept { status: number; body?: unknown; text?: string; from: string }
type Answers = Record<string, Kept>

const KEEP_LATEST = ['name', 'version', 'description', 'keywords', 'deprecated', 'repository', 'license', 'homepage']
const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))

/** `created`, `modified`, and the two earliest and two latest versions: what the reader's answer is made of. */
function cutTimes(time: Record<string, string>): Record<string, string> {
  const versions = Object.entries(time).filter(([v]) => v !== 'created' && v !== 'modified').sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]))
  const kept = versions.length > 4 ? [...versions.slice(0, 2), ...versions.slice(-2)] : versions
  return { ...(time.created ? { created: time.created } : {}), ...(time.modified ? { modified: time.modified } : {}), ...Object.fromEntries(kept) }
}

async function get(url: string, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(url, { headers: { 'user-agent': 'agentscore-record', ...headers }, redirect: 'manual', signal: AbortSignal.timeout(30_000) })
}

it('records the registries', async () => {
  const had: { recordedAt?: string; answers: Answers } = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { answers: {} }
  const answers: Answers = {}
  const at = new Date().toISOString()
  const from = `recorded ${at}`
  const versions: Array<{ ecosystem: 'npm' | 'PyPI'; name: string; version: string }> = []

  for (const name of MAINTAINERS) {
    const url = `https://registry.npmjs.org/-/package/${name.replace('/', '%2f')}/collaborators`
    const res = await get(url, { accept: 'application/json' })
    answers[`GET ${url}`] = { status: res.status, ...(res.status === 200 ? { body: await res.json() } : {}), from }
    console.log(`npm       ${name} maintainers  ${res.status}`)
  }

  for (const name of [...NPM, ...NPM_MOVED]) {
    const url = `https://registry.npmjs.org/${name.replace('/', '%2f')}`
    const latest = await get(`${url}/latest`, { accept: 'application/json' })
    const body = latest.status === 200 ? pick(await latest.json() as Record<string, unknown>, KEEP_LATEST) : undefined
    answers[`GET ${url}/latest`] = { status: latest.status, ...(body ? { body } : {}), from }
    if (typeof body?.version === 'string') versions.push({ ecosystem: 'npm', name, version: body.version })
    const whole = await get(url, { accept: 'application/json' })
    const doc = whole.status === 200 ? await whole.json() as { name?: string; time?: Record<string, string> } : null
    answers[`GET ${url}`] = { status: whole.status, ...(doc ? { body: { name: doc.name, time: cutTimes(doc.time ?? {}) } } : {}), from }
    console.log(`npm       ${name}  ${latest.status} ${whole.status}`)
  }

  for (const name of PYPI) {
    const url = `https://pypi.org/pypi/${name}/json`
    const res = await get(url, { accept: 'application/json' })
    if (res.status === 200) {
      const doc = await res.json() as { info: Record<string, unknown>; ownership?: unknown; releases: Record<string, Array<Record<string, unknown>>> }
      const dated = Object.entries(doc.releases).filter(([, files]) => files.length > 0).sort((a, b) => Date.parse(String(a[1][0].upload_time_iso_8601)) - Date.parse(String(b[1][0].upload_time_iso_8601)))
      const releases = Object.fromEntries([dated[0], dated[dated.length - 1]].map(([v, files]) => [v, files.slice(0, 1).map((f) => pick(f, ['upload_time_iso_8601', 'yanked', 'yanked_reason']))]))
      const info = pick(doc.info, ['name', 'version', 'classifiers', 'keywords', 'project_urls', 'home_page', 'yanked', 'yanked_reason', 'summary'])
      answers[`GET ${url}`] = { status: 200, body: { info, releases, ownership: doc.ownership }, from }
      if (typeof info.version === 'string') versions.push({ ecosystem: 'PyPI', name, version: info.version })
    } else answers[`GET ${url}`] = { status: res.status, from }
    console.log(`pypi      ${name}  ${res.status}`)
  }

  // OSV: one question per package (what a single gate call asks), and all of them in one request (a config check).
  const osv = async (queries: typeof versions) => {
    const body = JSON.stringify({ queries: queries.map((q) => ({ package: { name: q.name, ecosystem: q.ecosystem }, version: q.version })) })
    const res = await fetch('https://api.osv.dev/v1/querybatch', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body, signal: AbortSignal.timeout(30_000) })
    answers[`POST https://api.osv.dev/v1/querybatch ${body}`] = { status: res.status, ...(res.status === 200 ? { body: await res.json() } : {}), from }
    console.log(`osv       ${queries.map((q) => q.name).join(', ')}  ${res.status}`)
  }
  for (const q of versions) await osv([q])
  await osv(versions.filter((v) => !NPM_MOVED.includes(v.name)))

  for (const [repo, files] of Object.entries(FILES)) {
    for (const file of files) {
      const url = `https://raw.githubusercontent.com/${repo}/HEAD/${file}`
      const res = await get(url)
      const text = res.status === 200 ? await res.text() : undefined
      // A package.json: the four keys. A TOML or INI file: its table headers and their `name` lines (no author, no address).
      const cut = text === undefined ? undefined
        : file.endsWith('package.json') ? JSON.stringify(pick(JSON.parse(text) as Record<string, unknown>, ['name', 'private', 'workspaces', 'repository']))
        : /\.(?:toml|cfg)$/.test(file) ? text.split(/\r?\n/).filter((l) => /^\s*\[[^\]]+\]\s*$/.test(l) || /^\s*name\s*=/.test(l)).join('\n')
        : ''
      answers[`GET ${url}`] = { status: res.status, ...(cut !== undefined ? { text: cut.slice(0, 20_000) } : {}), from }
      console.log(`raw       ${repo}/${file}  ${res.status}`)
    }
  }

  for (const repo of REPOS) {
    const key = `GET https://api.github.com/repos/${repo}`
    let kept: Kept | null = null
    try {
      const res = await get(`https://api.github.com/repos/${repo}`, { accept: 'application/vnd.github+json' })
      if (res.status === 200) kept = { status: 200, body: pick(await res.json() as Record<string, unknown>, ['full_name', 'private', 'archived', 'created_at', 'pushed_at', 'topics', 'language']), from }
      else if (res.status === 404) kept = { status: 404, from }
    } catch {
      // Not reachable from here.
    }
    if (kept) answers[key] = kept
    else if (had.answers[key]) answers[key] = had.answers[key]
    console.log(`github    ${repo}  ${kept ? kept.status : had.answers[key] ? 'kept as it was' : 'not read, and none kept'}`)
  }

  const add = process.env.ADD === '1'
  if (add) Object.assign(answers, had.answers)
  writeFileSync(FILE, `${JSON.stringify({
    _note: 'Written by `npm run record:registry` (scripts/sim/record-registry.sim.ts). Each answer is kept under the request that got it. Cut, never changed: npm\'s /latest and GitHub\'s repository to the keys shown; npm\'s whole document to `name` and `time`, and `time` to created, modified and the two earliest and two latest versions; npm\'s list of maintainers whole (account names only); PyPI\'s releases to the first and the last, one file each; a package.json to name, private, workspaces, repository; a pyproject.toml or setup.cfg to its table headers and their `name` lines; any other file to nothing (only that it is there). `from` says where an answer came from when it was not this recording.',
    recordedAt: add ? had.recordedAt ?? at : at,
    answers,
  }, null, 1)}\n`)
})
