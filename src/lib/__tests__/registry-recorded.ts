/**
 * The registries' recorded answers as a network (Etap 17, run B), for tests: the real readers run
 * against fixtures/registry-recorded.json (`npm run record:registry`). The same requests, the same
 * parsing; only the network is replaced, and the caches (which need Next) are stepped over.
 */
import recordedFile from './fixtures/registry-recorded.json'
import { readRegistryDoc, refOfKey, type FetchLike } from '../registry-docs'
import { packageOfRepo, queryOfKey, readAdvisories, readNpmMaintainers, readNpmTimes, readRepoNames, type FactsDeps } from '../registry-facts-read'
import type { GateFactsDeps } from '../gate-facts'

export type Kept = { status: number; body?: unknown; text?: string; from: string }
export const recorded = recordedFile as unknown as { recordedAt: string; answers: Record<string, Kept> }

/** The day the answers were recorded: "first published 30 days ago" is counted from here. */
export const RECORDED_NOW = Date.parse('2026-12-29T08:00:00.000Z')

/** Every request a test's readers made, as `METHOD url[ body]`. A test empties it before it starts. */
export const calls: string[] = []
const keyOf = (url: string, init: RequestInit) => `${init.method ?? 'GET'} ${url}${typeof init.body === 'string' ? ` ${init.body}` : ''}`

/** `down`: hosts that do not answer. `status`: a host that answers with this status instead. */
export function network(opts: { down?: string[]; status?: Record<string, number> } = {}): FetchLike {
  return async (url, init) => {
    const key = keyOf(url, init)
    calls.push(key)
    const host = new URL(url).host
    if (opts.down?.includes(host)) throw new TypeError('fetch failed')
    if (opts.status?.[host]) return new Response('', { status: opts.status[host] })
    const hit = recorded.answers[key]
    if (!hit) throw new TypeError(`fetch failed: not recorded: ${key}`)
    return new Response(hit.body !== undefined ? JSON.stringify(hit.body) : hit.text ?? '', { status: hit.status })
  }
}

export const NOBODY = { people: { for: 0, against: 0 }, peoplePending: { for: 0, against: 0 } }

/** The facts' reads over a network, and nobody behind any related address. `asked`: the addresses whose people were asked for. */
export function recordedDeps(fetchImpl: FetchLike = network(), now = RECORDED_NOW): GateFactsDeps & { asked: string[] } {
  const asked: string[] = []
  const reads: FactsDeps = {
    doc: (key) => readRegistryDoc(refOfKey(key), fetchImpl, () => now),
    times: (name) => readNpmTimes(name, fetchImpl),
    advisories: async (key) => (await readAdvisories([queryOfKey(key)], fetchImpl))[0],
    repoNames: (key) => readRepoNames(key, fetchImpl),
    maintainers: (name) => readNpmMaintainers(name, fetchImpl),
  }
  return { ...reads, now, asked, people: async (address) => { asked.push(address); return NOBODY }, packageOf: (owner, repo) => packageOfRepo(owner, repo, reads) }
}

export const npm = (name: string) => `npmjs.com/package/${name}`
/** GitHub's recorded answer for a repository: the fields the reader takes. */
export const githubRecorded = (repo: string) => recorded.answers[`GET https://api.github.com/repos/${repo}`].body as { archived: boolean; created_at: string | null; pushed_at: string | null }
