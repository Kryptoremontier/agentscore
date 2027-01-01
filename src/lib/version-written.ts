/**
 * Is the latest version what a written one would install? (Etap 20 A2)
 *
 * The registries are asked about the latest version and no other, so a version, a range or a tag that the latest does
 * not satisfy was not checked. The same when that cannot be told: what this file does not know how to read is never
 * "satisfied". npm's ranges are read as npm reads them (`1.0` is any 1.0.x, `^`, `~`, `x`, a hyphen, `||`), PyPI's
 * as PEP 440 does (`==1.*`, `~=`, a comma is "and").
 *
 * Pure.
 */

/** Two places may write two versions of one package: both are kept, joined by this. */
export const VERSIONS_AND = ' and '
export const versionsTogether = (a: string | undefined, b: string | undefined): string =>
  [...new Set([a, b].flatMap((v) => (v ? v.split(VERSIONS_AND) : [])))].join(VERSIONS_AND)

// ─── npm ──────────────────────────────────────────────────────────────────────

interface Npm { n: [number, number, number]; pre: string[] }
type Bound = { op: '>' | '>=' | '<' | '<=' | '='; v: Npm }

const npmVersion = (raw: string): Npm | null => {
  const m = /^[v=]*(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(raw.trim())
  return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] ? m[4].toLowerCase().split('.') : [] } : null
}
function compareNpm(a: Npm, b: Npm): number {
  for (let i = 0; i < 3; i++) if (a.n[i] !== b.n[i]) return a.n[i] - b.n[i]
  if (!a.pre.length || !b.pre.length) return b.pre.length - a.pre.length
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const [x, y] = [a.pre[i], b.pre[i]]
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1
    if (x === y) continue
    const [nx, ny] = [/^\d+$/.test(x), /^\d+$/.test(y)]
    return nx && ny ? Number(x) - Number(y) : nx !== ny ? (nx ? -1 : 1) : x < y ? -1 : 1
  }
  return 0
}

const at = (n: [number, number, number], pre: string[] = []): Npm => ({ n, pre })
/** One comparator → its bounds; null = not one we can read. An empty list takes every version. */
function npmBounds(token: string): Bound[] | null {
  const m = /^(>=|<=|>|<|=|\^|~>?)?[v=]*(\d+|[xX*])(?:\.(\d+|[xX*])(?:\.(\d+|[xX*])(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?)?)?$/.exec(token)
  if (!m) return null
  const given = [m[2], m[3], m[4]].map((p) => (p === undefined || /[xX*]/.test(p) ? null : Number(p)))
  const size = given.findIndex((p) => p === null) < 0 ? 3 : given.findIndex((p) => p === null)
  const n = given.map((p, i) => (i < size ? p! : 0)) as [number, number, number]
  const low = at(n, size === 3 && m[5] ? m[5].toLowerCase().split('.') : [])
  const op = m[1] ?? '='
  /** The first version after everything `n` covers down to place `i`. */
  const after = (i: number): Npm => at(n.map((p, j) => (j < i ? p : j === i ? p + 1 : 0)) as [number, number, number], ['0'])
  if (size === 0) return op === '<' || op === '>' ? [{ op: '<', v: at([0, 0, 0], ['0']) }] : []
  if (op === '^') {
    const first = n.findIndex((p, i) => i < size && p !== 0)
    return [{ op: '>=', v: low }, { op: '<', v: after(first < 0 ? size - 1 : first) }]
  }
  if (op.startsWith('~')) return [{ op: '>=', v: low }, { op: '<', v: after(size === 1 ? 0 : 1) }]
  if (size === 3) return [{ op: op as Bound['op'], v: low }]
  if (op === '=') return [{ op: '>=', v: low }, { op: '<', v: after(size - 1) }]
  if (op === '>') return [{ op: '>=', v: at(after(size - 1).n) }]
  if (op === '<=') return [{ op: '<', v: after(size - 1) }]
  return [{ op: op as Bound['op'], v: op === '<' ? at(n, ['0']) : low }]
}
const holds = (v: Npm, b: Bound): boolean => {
  const c = compareNpm(v, b.v)
  return b.op === '=' ? c === 0 : b.op === '>' ? c > 0 : b.op === '>=' ? c >= 0 : b.op === '<' ? c < 0 : c <= 0
}
function npmSatisfied(written: string, latest: string): boolean {
  const text = written.trim()
  if (text === '' || text === '*' || /^latest$/i.test(text)) return true
  const v = npmVersion(latest)
  if (!v) return false
  return text.split('||').some((part) => {
    const range = part.trim()
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(range)
    const tokens = hyphen ? [`>=${hyphen[1]}`, `<=${hyphen[2]}`] : range.replace(/([<>=~^])\s+/g, '$1').split(/\s+/).filter(Boolean)
    const bounds: Bound[] = []
    for (const t of tokens) { const b = npmBounds(t); if (!b) return false; bounds.push(...b) }
    // A pre-release is installed only when the range names one of the same version.
    if (v.pre.length && !bounds.some((b) => b.v.pre.length && b.v.pre[0] !== '0' && b.v.n.every((p, i) => p === v.n[i]))) return false
    return bounds.every((b) => holds(v, b))
  })
}

// ─── PyPI ─────────────────────────────────────────────────────────────────────

const pyPlain = (v: string) => v.trim().replace(/^[v=]+/i, '').toLowerCase()
/** A release and its post number; a pre-release, an epoch and a local version are null: compared only word for word. */
function pyVersion(raw: string): { n: number[]; post: number } | null {
  const m = /^(\d+(?:\.\d+)*)(?:[.-]?post(\d+))?$/.exec(pyPlain(raw))
  return m ? { n: m[1].split('.').map(Number), post: m[2] === undefined ? -1 : Number(m[2]) } : null
}
function compareReleases(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d) return d }
  return 0
}
function pyHolds(clause: string, latest: string): boolean {
  const m = /^(===|==|~=|!=|<=|>=|<|>)?\s*([^\s<>=!~]+)$/.exec(clause.trim())
  if (!m) return false
  const op = m[1] ?? '=='
  const wild = /^v?(\d+(?:\.\d+)*)\.\*$/.exec(m[2])
  const v = pyVersion(latest)
  if (wild) {
    if (!v || (op !== '==' && op !== '!=')) return false
    const prefix = wild[1].split('.').map(Number)
    return prefix.every((p, i) => p === (v.n[i] ?? 0)) === (op === '==')
  }
  const same = pyPlain(m[2]).replace(/(?:\.0)+$/, '') === pyPlain(latest).replace(/(?:\.0)+$/, '')
  const w = pyVersion(m[2])
  if (!v || !w) return same && op !== '!=' && op !== '<' && op !== '>'
  const release = compareReleases(v.n, w.n)
  const c = release || v.post - w.post
  switch (op) {
    case '!=': return c !== 0
    case '<=': return c <= 0
    case '>=': return c >= 0
    case '<': return c < 0
    // "> 1.0" leaves 1.0.post1 out, unless the one written is a post-release itself.
    case '>': return w.post < 0 ? release > 0 : c > 0
    case '~=': return w.n.length > 1 && c >= 0 && w.n.slice(0, -1).every((p, i) => p === (v.n[i] ?? 0))
    default: return c === 0
  }
}
const pySatisfied = (written: string, latest: string): boolean =>
  /^(?:latest)?$/i.test(written.trim()) || written.split(',').map((c) => c.trim()).filter(Boolean).every((c) => pyHolds(c, latest))

// ─── Both ─────────────────────────────────────────────────────────────────────

/** One version written whole (`1.0.1`), or a tag: an answer names these even when the latest is the same one. */
export const isOneVersion = (address: string, written: string): boolean =>
  (address.startsWith('pypi.org/') ? /^v?\d[0-9A-Za-z.!+_-]*$/ : /^[v=]*\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]+)?$|^(?!x$|x\.|v\d)[a-z][\w.-]*$/i).test(written)

/** Of what was written for this address, what the latest does not satisfy; null = the latest is what would be installed. */
export function notTheLatest(address: string, written: string | null | undefined, latest: string | null | undefined): string | null {
  if (!written) return null
  const host = /^(npmjs\.com|pypi\.org)\//.exec(address)?.[1]
  const other = written.split(VERSIONS_AND).filter((w) => !(latest && (host === 'npmjs.com' ? npmSatisfied(w, latest) : host === 'pypi.org' && pySatisfied(w, latest))))
  return other.length ? other.join(VERSIONS_AND) : null
}
