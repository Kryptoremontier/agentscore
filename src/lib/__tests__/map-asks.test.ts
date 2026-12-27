/** Etap 16: how many repos were put on the map, and nothing about which or whose. */
import { describe, it, expect, afterEach } from 'vitest'
import { memoryGateCallStore, setGateCallStoreForTests, INTERNAL_HEADER } from '../gate-calls'
import { MAP_ASKS_DAYS, readMapRepos, recordMapRepo } from '../map-asks'
import { mapAsksLine } from '../admin-setup'

const NOW = Date.UTC(2026, 11, 27, 12)
const DAY = 86_400_000
afterEach(() => setGateCallStoreForTests(undefined))

describe('the count', () => {
  it('fourteen days, today included; our own calls are not counted; a key holds a day and a number only', async () => {
    const store = memoryGateCallStore()
    setGateCallStoreForTests(store)
    await recordMapRepo(new Headers(), NOW)
    await recordMapRepo(null, NOW - (MAP_ASKS_DAYS - 1) * DAY)
    await recordMapRepo(null, NOW - MAP_ASKS_DAYS * DAY)
    await recordMapRepo(new Headers({ [INTERNAL_HEADER]: '1' }), NOW)
    expect(await readMapRepos(NOW)).toEqual({ status: 'read', repos: 2, days: MAP_ASKS_DAYS })
    for (const k of store.data.keys()) expect(k).toMatch(/^agentscore:\w+:map-repos:v1:\d{4}-\d\d-\d\d$/)
  })
  it('no store is not zero, a failing store is not zero, and neither throws', async () => {
    setGateCallStoreForTests(null)
    await recordMapRepo(null, NOW)
    expect(await readMapRepos(NOW)).toEqual({ status: 'not-connected' })
    setGateCallStoreForTests({ incr: async () => { throw new Error('down') }, mget: async () => { throw new Error('down') } })
    await recordMapRepo(null, NOW)
    expect(await readMapRepos(NOW)).toEqual({ status: 'unread' })
    expect(mapAsksLine({ data: { status: 'unread' } }).tone).toBe('unknown')
    expect(mapAsksLine({ data: { status: 'read', repos: 3, days: 14 } }).state).toBe('3 in the last 14 days')
  })
})
