/** Etap 16: how many repos were put on the map, and nothing about which or whose. */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { memoryGateCallStore, setGateCallStoreForTests, INTERNAL_HEADER } from '../gate-calls'
import { tinyRedis } from './tiny-redis'
import { MAP_ASKS_DAYS, isGitHubProxy, memoryReadmeStore, readMapRepos, readmeStoreOn, recordMapCount, recordMapRepo, recordReadme, setReadmeStoreForTests } from '../map-asks'
import { mapAsksLine } from '../admin-setup'

const NOW = Date.UTC(2026, 11, 27, 12)
const DAY = 86_400_000
const shares = { sheet: 0, x: 0, telegram: 0, discord: 0, link: 0, picture: 0 }
afterEach(() => { setGateCallStoreForTests(undefined); setReadmeStoreForTests(undefined) })

describe('the count', () => {
  it('fourteen days, today included; our own calls are not counted; a key holds a day and a number only', async () => {
    const store = memoryGateCallStore()
    setGateCallStoreForTests(store)
    await recordMapRepo(new Headers(), NOW)
    await recordMapRepo(null, NOW - (MAP_ASKS_DAYS - 1) * DAY)
    await recordMapRepo(null, NOW - MAP_ASKS_DAYS * DAY)
    await recordMapRepo(new Headers({ [INTERNAL_HEADER]: '1' }), NOW)
    expect(await readMapRepos(NOW)).toEqual({ status: 'read', repos: 2, lists: 0, says: 0, readmes: null, days: MAP_ASKS_DAYS, presses: 0, started: 0, shares })
    for (const k of store.data.keys()) expect(k).toMatch(/^agentscore:\w+:map-repos:v1:\d{4}-\d\d-\d\d$/)
  })
  it('run 2: list links opened and statements started from a list are numbers too, each its own', async () => {
    const store = memoryGateCallStore()
    setGateCallStoreForTests(store)
    await recordMapCount('lists', new Headers(), NOW)
    await recordMapCount('lists', null, NOW - DAY)
    await recordMapCount('says', null, NOW)
    await recordMapCount('says', new Headers({ [INTERNAL_HEADER]: '1' }), NOW)
    await recordMapRepo(null, NOW)
    expect(await readMapRepos(NOW)).toEqual({ status: 'read', repos: 1, lists: 2, says: 1, readmes: null, days: MAP_ASKS_DAYS, presses: 0, started: 0, shares })
    for (const k of store.data.keys()) expect(k).toMatch(/^agentscore:\w+:map-(?:repos|lists|list-says):v1:\d{4}-\d\d-\d\d$/)
    expect(mapAsksLine({ data: { status: 'read', repos: 1, lists: 2, says: 1, days: 14 } }).detail).toContain('List links opened: 2. Trust or Against started from a list: 1.')
  })
  it('the two buttons under the picture, and statements started from any map: the route takes one word and counts a day', async () => {
    const store = memoryGateCallStore()
    setGateCallStoreForTests(store)
    const { POST } = await import('../../app/api/map/said/route')
    const say = (body: unknown, headers: Record<string, string> = {}) => POST(new Request('http://localhost/api/map/said', { method: 'POST', body: JSON.stringify(body), headers }) as never)
    for (const from of ['button', 'button', 'map', 'list']) expect((await say({ from, tool: 'npmjs.com/package/viem', wallet: '0xabc' })).status).toBe(204)
    for (const body of [{ from: 'elsewhere' }, { from: 'toString' }, { from: ['map'] }, {}, null]) expect((await say(body)).status).toBe(400)
    await say({ from: 'button' }, { [INTERNAL_HEADER]: '1' })
    // A list's map is a map: its statements are in both numbers.
    expect(await readMapRepos()).toEqual({ status: 'read', repos: 0, lists: 0, says: 1, readmes: null, days: MAP_ASKS_DAYS, presses: 2, started: 2, shares })
    // A number and a day: no tool, no address, no wallet.
    for (const k of store.data.keys()) expect(k).toMatch(/^agentscore:\w+:map-(?:list-says|button|started):v1:\d{4}-\d\d-\d\d$/)
    expect(mapAsksLine({ data: await readMapRepos() }).detail).toContain('Trust or Against pressed under the picture: 2. Trust or Against started from any map: 2.')
    expect(mapAsksLine({ data: { status: 'read', repos: 1, lists: 2, says: 1, days: 14 } }).detail).not.toContain('button')
  })
  it('a share is counted by its way: a number and a day, nothing about the map', async () => {
    const store = memoryGateCallStore()
    setGateCallStoreForTests(store)
    const { POST } = await import('../../app/api/map/said/route')
    const say = (from: string) => POST(new Request('http://localhost/api/map/said', { method: 'POST', body: JSON.stringify({ from, q: 'github.com/a/b' }) }) as never)
    for (const way of ['sheet', 'x', 'x', 'telegram', 'discord', 'link', 'picture']) expect((await say(`share-${way}`)).status).toBe(204)
    for (const from of ['share-', 'share-mail', 'share', 'x']) expect((await say(from)).status).toBe(400)
    expect(await readMapRepos()).toMatchObject({ repos: 0, presses: 0, started: 0, shares: { sheet: 1, x: 2, telegram: 1, discord: 1, link: 1, picture: 1 } })
    for (const k of store.data.keys()) expect(k).toMatch(/^agentscore:\w+:map-share-(?:sheet|x|telegram|discord|link|picture):v1:\d{4}-\d\d-\d\d$/)
    expect(mapAsksLine({ data: await readMapRepos() }).detail).toContain('Share pressed: 7 (a phone’s share sheet 1, X 2, Telegram 1, Discord 1, the link 1, the picture 1).')
    expect(mapAsksLine({ data: { status: 'read', repos: 1, days: 14 } }).detail).not.toContain('Share')
  })
  it('run 2: READMEs that show a map = the repos GitHub\'s image proxy asked a kept picture for; 1,000 views are one write', async () => {
    setGateCallStoreForTests(memoryGateCallStore())
    const readmes = memoryReadmeStore()
    setReadmeStoreForTests(readmes)
    const github = new Headers({ 'user-agent': 'github-camo (876de43e)' })
    expect(isGitHubProxy(github)).toBe(true)
    for (let i = 0; i < 1000; i++) await recordReadme('Kryptoremontier/agentscore', github)
    await recordReadme('kryptoremontier/AgentScore', github)
    await recordReadme('intuition-box/Atlas', github)
    // A browser, our own page's preview of the picture, nobody: not a README on GitHub.
    for (const ua of ['Mozilla/5.0 (iPhone)', 'not github-camo', '']) await recordReadme('someone/else', new Headers({ 'user-agent': ua }))
    await recordReadme('someone/else', null)
    expect(readmes.adds).toBe(2)
    expect([...readmes.data.keys()]).toEqual(['kryptoremontier/agentscore', 'intuition-box/atlas'])
    expect(await readMapRepos(NOW)).toEqual({ status: 'read', repos: 0, lists: 0, says: 0, readmes: 2, days: MAP_ASKS_DAYS, presses: 0, started: 0, shares })
    expect(mapAsksLine({ data: { status: 'read', repos: 0, lists: 0, says: 0, readmes: 2, days: 14 } }).detail).toContain('READMEs on GitHub that show a map, seen in the last 12 months: 2.')
    expect(mapAsksLine({ data: { status: 'read', repos: 0, lists: 0, says: 0, readmes: null, days: 14 } }).detail).toContain('READMEs on GitHub that show a map: couldn’t check.')
    // A store that fails: not counted, said in the log, and tried again at the next view.
    const failing = { add: async () => { throw new Error('down') }, count: async () => { throw new Error('down') } }
    setReadmeStoreForTests(failing)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await recordReadme('a/b', github)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(await readMapRepos(NOW)).toMatchObject({ status: 'read', readmes: null })
    warn.mockRestore()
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

describe('the names of READMEs leave 12 months after they were last seen (Etap 20 A)', () => {
  const YEAR = 365 * 86_400_000
  const OLD = 'agentscore:testnet:map-readmes:v1'
  it('a name seen again stays; one not seen leaves', async () => {
    const redis = tinyRedis(NOW)
    const store = readmeStoreOn(redis.call)
    await store.add('a/seen', NOW)
    await store.add('b/once', NOW)
    await store.add('a/seen', NOW + 200 * 86_400_000)
    expect(await store.count(NOW + YEAR - 1)).toBe(2)
    expect(await store.count(NOW + YEAR + 1)).toBe(1)
    expect(await store.count(NOW + YEAR + 200 * 86_400_000)).toBe(0)
  })
  it('the names stored before are kept, with the day of the change as their date, and the old set leaves too', async () => {
    const redis = tinyRedis(NOW)
    await redis.call(['SADD', OLD, 'old/one', 'old/two'])
    const store = readmeStoreOn(redis.call)
    expect(await store.count(NOW)).toBe(2)
    expect(await redis.call(['TTL', OLD])).toBe(YEAR / 1000)
    // The build before this one is still writing for a while: its names are not lost, and the limit does not move.
    redis.clock.now = NOW + 2 * 86_400_000
    await redis.call(['SADD', OLD, 'old/three'])
    expect(await readmeStoreOn(redis.call).count(redis.clock.now)).toBe(3)
    expect(Number(await redis.call(['TTL', OLD]))).toBe(YEAR / 1000 - 2 * 86_400)
    redis.clock.now = NOW + YEAR + 1
    expect(await readmeStoreOn(redis.call).count(redis.clock.now)).toBe(1)
    redis.clock.now = NOW + YEAR + 3 * 86_400_000
    expect(await readmeStoreOn(redis.call).count(redis.clock.now)).toBe(0)
  })
  it('a server process notes a name once a day, so a README that stays keeps its name', async () => {
    const readmes = memoryReadmeStore()
    setReadmeStoreForTests(readmes)
    const github = new Headers({ 'user-agent': 'github-camo (876de43e)' })
    for (const at of [NOW, NOW + 1_000, NOW + 86_400_000, NOW + 86_400_001]) await recordReadme('a/b', github, at)
    expect(readmes.adds).toBe(2)
    expect(readmes.data.get('a/b')).toBe(NOW + 86_400_000)
  })
})
