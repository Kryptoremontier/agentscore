/** 2026-12-30: after a statement made here the marks are read again, so a new person sees "On the way to First 100". */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'

const wire = (pending: string[]) => new Response(JSON.stringify({ success: true, data: { holders: [], pending: pending.map((wallet) => ({ wallet, countsFrom: '2027-01-05' })), readAt: '' } }), { status: 200 })
let asked: string[] = []
let answers: Array<() => Response> = []

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  asked = []
  vi.stubGlobal('window', {})
  vi.stubGlobal('fetch', async (url: string) => { asked.push(url); return (answers.shift() ?? (() => new Response('', { status: 503 })))() })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('after a statement', () => {
  it('the server is asked to refresh, then the marks are read until they change, past any cache', async () => {
    answers = [() => new Response('{}', { status: 202 }), () => new Response('', { status: 503 }), () => wire(['0xa'])]
    const { requestRefresh } = await import('../refresh-client')
    const { REREAD_AFTER_MS } = await import('../use-first-100')
    requestRefresh(`0x${'1'.repeat(64)}`)
    expect(asked).toEqual(['/api/v1/refresh'])
    await vi.advanceTimersByTimeAsync(REREAD_AFTER_MS[2] + 1)
    // The first try failed, the second one had the new person: no third.
    expect(asked).toHaveLength(3)
    expect(asked.slice(1).every((u) => /^\/api\/people\/first-100\?after=\d+$/.test(u))).toBe(true)
  })
  it('the edge keeps the marks for seconds, not minutes', () => {
    const route = readFileSync('src/app/api/people/first-100/route.ts', 'utf8')
    expect(Number(/s-maxage=(\d+)/.exec(route)![1])).toBeLessThanOrEqual(10)
  })
})
