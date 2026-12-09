/**
 * Etap 13 — one read in flight per key and arguments in the whole server process, not per module
 * instance. `next dev` evaluates lib/server-cache.ts again for every route it compiles; with a
 * list per instance each of them read the same thing at once (the agent corpus three times in the
 * first seven seconds of a cold harness start), which is what spent the indexer's 75 requests a
 * minute before the first shot. Two instances of the module must share one read.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import type { CacheImpl } from '../server-cache'

// A cache that never holds anything: every call reaches the read, so only the in-flight list dedupes.
const passthrough: CacheImpl = (cb) => cb

async function freshInstance() {
  vi.resetModules()
  return import('../server-cache')
}

afterEach(async () => { (await import('../server-cache')).resetInflightForTests() })

describe('reads in flight are the process\'s', () => {
  it('two instances of the module, one key: one read, one answer for both', async () => {
    const a = await freshInstance()
    const b = await freshInstance()
    expect(a.completeReadCache).not.toBe(b.completeReadCache) // really two instances
    let reads = 0
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const read = async () => { reads++; await gate; return { value: 'corpus', complete: true } }
    const fromA = a.completeReadCache('agent-corpus', read, { revalidate: 60, tags: () => [], cache: passthrough })
    const fromB = b.completeReadCache('agent-corpus', read, { revalidate: 60, tags: () => [], cache: passthrough })
    const both = Promise.all([fromA(), fromB(), fromA()])
    await Promise.resolve()
    release()
    expect(await both).toEqual(['corpus', 'corpus', 'corpus'])
    expect(reads).toBe(1)
  })

  it('another key, or other arguments, is another read', async () => {
    const m = await freshInstance()
    let reads = 0
    const read = async (id: string) => { reads++; return { value: id, complete: true } }
    const one = m.completeReadCache('agent-vault', read, { revalidate: 60, tags: () => [], cache: passthrough })
    const other = m.completeReadCache('agent-signals', read, { revalidate: 60, tags: () => [], cache: passthrough })
    expect(await Promise.all([one('0xa'), one('0xb'), other('0xa')])).toEqual(['0xa', '0xb', '0xa'])
    expect(reads).toBe(3)
  })

  it('nothing is kept once the read settles: the next call reads again, and a failure is not shared afterwards', async () => {
    const m = await freshInstance()
    let reads = 0
    const read = async () => { reads++; if (reads === 1) throw new Error('indexer down'); return { value: reads, complete: true } }
    const get = m.completeReadCache('k', read, { revalidate: 60, tags: () => [], cache: passthrough })
    await expect(get()).rejects.toThrow('indexer down')
    expect(await get()).toBe(2)
    expect(reads).toBe(2)
  })

  it('the list lives on globalThis, in the cache module only', () => {
    const src = readFileSync('src/lib/server-cache.ts', 'utf8')
    expect(src).toMatch(/g\.__agentscoreReadsInFlight \?\?= new Map\(\)/)
    expect(src).not.toMatch(/const inflight = new Map</)
  })
})
