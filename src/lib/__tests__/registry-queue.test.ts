/** 2026-12-30: a registry is asked a few things at a time, a time limit is called one, and a run of failures is one line in the log. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { REGISTRY_LANES, RUN_QUIET_MS, inLanes, inRegistryQueue, resetRegistryQueueForTests, runLine } from '../registry-queue'
import { readRegistryDoc } from '../registry-docs'
import { readAdvisories, readNpmMaintainers, readNpmTimes } from '../registry-facts-read'
import { REFRESH_MIN_INTERVAL_MS, completeReadCache, setRefreshWriteGraceForTests, settleBackgroundForTests } from '../server-cache'
import { fakeNextCache } from './fake-next-cache'

beforeEach(() => { vi.useFakeTimers(); resetRegistryQueueForTests() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); setRefreshWriteGraceForTests(1_500) })

describe('the queue', () => {
  it('never more than its lanes at once, every read is made, in the order asked', async () => {
    let running = 0
    let most = 0
    const started: number[] = []
    const reads = Array.from({ length: 60 }, (_, i) => inRegistryQueue(async () => {
      started.push(i)
      most = Math.max(most, ++running)
      await new Promise((r) => setTimeout(r, 10 + (i % 3)))
      running--
      return i
    }))
    await vi.advanceTimersByTimeAsync(500)
    expect(await Promise.all(reads)).toEqual(Array.from({ length: 60 }, (_, i) => i))
    expect(most).toBe(REGISTRY_LANES)
    expect(started).toEqual(Array.from({ length: 60 }, (_, i) => i))
  })
  it('a read that fails gives its lane back, and its own error reaches the caller', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const all = Array.from({ length: 30 }, (_, i) => inRegistryQueue(async () => { if (i % 2) throw new Error(`no ${i}`); return i }))
    const settled = await Promise.allSettled(all)
    expect(settled.filter((s) => s.status === 'fulfilled')).toHaveLength(15)
    expect((settled[1] as PromiseRejectedResult).reason.message).toBe('no 1')
    expect(await inRegistryQueue(async () => 'after')).toBe('after')
  })
  it('one line for a run, with how many and why, and never which: a name can come from a pasted config', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    await Promise.allSettled(Array.from({ length: 40 }, (_, i) => inRegistryQueue(async () => { if (i < 37) throw new Error(i < 35 ? 'PyPI not read in 6 s' : 'npm answered 503') })))
    expect(warn).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(RUN_QUIET_MS + 1)
    expect(warn.mock.calls).toEqual([['[registry] 37 of 40 reads failed: PyPI not read in 6 s (35), npm answered 503 (2)']])
    expect(error).not.toHaveBeenCalled()
    await inRegistryQueue(async () => 1)
    await vi.advanceTimersByTimeAsync(RUN_QUIET_MS + 1)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(runLine({ reads: 5, failed: new Map() })).toBeNull()
  })
  it('lanes keep the order of the answers', async () => {
    vi.useRealTimers()
    expect(await inLanes([3, 1, 2], 2, async (n) => { await new Promise((r) => setTimeout(r, n)); return n * 10 })).toEqual([30, 10, 20])
    expect(await inLanes([], 4, async (n) => n)).toEqual([])
  })
  it('every registry read that is kept goes through it', () => {
    const src = readFileSync('src/lib/registry-docs.ts', 'utf8') + readFileSync('src/lib/registry-facts-read.ts', 'utf8')
    expect(src.match(/completeReadCache\(\n/g)).toHaveLength(5)
    expect(src.match(/ownRefill: true/g)).toHaveLength(5)
    expect(src.match(/inRegistryQueue\(\(\) =>/g)).toHaveLength(5)
  })
})

describe('our own time limit is named as one', () => {
  const late = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
  /** An answer whose body is cut off by the limit, as the 37 of 16:10 UTC were. */
  const cutOff = async () => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"info":')); c.error(late) } }), { status: 200 })
  const never = async () => { throw late }
  it.each([['before the answer', never], ['in the middle of its body', cutOff]])('%s', async (_when, net) => {
    await expect(readRegistryDoc({ host: 'pypi', name: 'numpy' }, net)).rejects.toThrow('PyPI not read in 6 s')
    await expect(readRegistryDoc({ host: 'npm', name: 'npm' }, net)).rejects.toThrow('npm not read in 6 s')
    await expect(readRegistryDoc({ host: 'github', owner: 'a', repo: 'b' }, net)).rejects.toThrow('GitHub not read in 6 s')
    await expect(readNpmTimes('next', net)).rejects.toThrow('npm not read in 8 s')
    await expect(readNpmMaintainers('next', net)).rejects.toThrow('npm not read in 8 s')
    await expect(readAdvisories([{ ecosystem: 'npm', name: 'a', version: '1.0.0' }], net)).rejects.toThrow('OSV not read in 8 s')
  })
  it('a broken answer is still an unreadable one', async () => {
    const broken = async () => new Response('<html>', { status: 200 })
    await expect(readRegistryDoc({ host: 'pypi', name: 'numpy' }, broken)).rejects.toThrow('PyPI answer unreadable')
    await expect(readRegistryDoc({ host: 'npm', name: 'npm' }, broken)).rejects.toThrow('npm answer unreadable')
  })
})

describe('a kept answer that refills itself (`ownRefill`)', () => {
  const make = () => {
    vi.useRealTimers()
    setRefreshWriteGraceForTests(0)
    const clock = { t: 5_000_000 }
    const net = { fails: false, reads: 0 }
    const next = fakeNextCache(clock)
    const impl = vi.fn(next.impl)
    const get = completeReadCache('own', async (name: string) => {
      net.reads++
      if (net.fails) throw new Error('PyPI not read in 6 s')
      return { value: `${name} ${net.reads}`, complete: true }
    }, { ownRefill: true, revalidate: 100, hardCeilingSeconds: 1_000, tags: () => [], cache: impl as typeof next.impl, now: () => clock.t, random: () => 0.5 })
    return { clock, net, next, impl, get }
  }
  it('past its age it is served at once and read again behind, once a minute; Next starts no refill of its own', async () => {
    const { clock, net, next, get } = make()
    expect(await get('a')).toBe('a 1')
    clock.t += 50_000
    expect(await get('a')).toBe('a 1')
    await settleBackgroundForTests()
    expect(net.reads).toBe(1)
    clock.t += 60_000
    expect(await Promise.all([get('a'), get('a'), get('a')])).toEqual(['a 1', 'a 1', 'a 1'])
    await settleBackgroundForTests()
    await next.settle()
    expect(net.reads).toBe(2)
    expect(await get('a')).toBe('a 2')
  })
  it('a refill that fails keeps the old answer, logs nothing of its own, and is tried again a minute later', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { clock, net, get } = make()
    await get('a')
    net.fails = true
    clock.t += 200_000
    for (let i = 0; i < 5; i++) expect(await get('a')).toBe('a 1')
    await settleBackgroundForTests()
    expect(net.reads).toBe(2)
    expect(warn).not.toHaveBeenCalled()
    net.fails = false
    clock.t += REFRESH_MIN_INTERVAL_MS + 1
    expect(await get('a')).toBe('a 1')
    await settleBackgroundForTests()
    expect(await get('a')).toBe('a 3')
  })
  it('past the ceiling the caller waits for a read, and it is kept', async () => {
    const { clock, net, get } = make()
    await get('a')
    clock.t += 1_001_000
    expect(await get('a')).toBe('a 2')
    expect(await get('a')).toBe('a 2')
    expect(net.reads).toBe(2)
  })
})
