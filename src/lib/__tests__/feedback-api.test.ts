/**
 * "Report a bug" (Etap 20 A): a report is kept in the store for 12 months, with what the person wrote and nothing about
 * their connection, and with no store the person is told before they write. The routes and the real store run here on a
 * small Redis; nothing is sent anywhere.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { tinyRedis } from './tiny-redis'

const DAY = 86_400_000
const ADMIN = { 'x-admin-token': 'dev-admin' }
const WROTE = { sender: '0xabc', message: 'This bug report is long enough.' }
let redis: ReturnType<typeof tinyRedis>

async function routes(connected = true) {
  // The limiter lives in the route's module: each test starts with a fresh one.
  vi.resetModules()
  const store = await import('../feedback-store')
  store.setFeedbackStoreForTests(connected ? store.feedbackStoreOn(redis.call) : null)
  return { store, feedback: await import('@/app/api/feedback/route'), byId: await import('@/app/api/feedback/[id]/route'), status: await import('@/app/api/feedback/status/route') }
}
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const get = (headers: Record<string, string> = ADMIN) => new NextRequest('http://localhost/api/feedback', { headers })
const patch = (id: string, body: unknown, headers: Record<string, string> = ADMIN) =>
  [new NextRequest(`http://localhost/api/feedback/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), { params: Promise.resolve({ id }) }] as const

beforeEach(() => {
  delete process.env.FEEDBACK_ADMIN_TOKEN
  redis = tinyRedis(Date.now())
})
afterEach(() => vi.useRealTimers())

describe('a report is kept', () => {
  it('what was written comes back to the owner, newest first, and the IP address is nowhere', async () => {
    const { feedback } = await routes()
    const first = await feedback.POST(post(WROTE, { 'x-forwarded-for': '203.0.113.77', 'x-real-ip': '203.0.113.77', 'user-agent': 'Somebody/1.0' }))
    expect(first.status).toBe(201)
    await new Promise((r) => setTimeout(r, 2))
    await feedback.POST(post({ message: 'A second report, with no name.' }))
    const entries = await (await feedback.GET(get())).json()
    expect(entries.map((e: { message: string; sender: string }) => [e.message, e.sender])).toEqual([['A second report, with no name.', 'Anonymous'], [WROTE.message, '0xabc']])
    expect(Object.keys(entries[0])).toEqual(['id', 'sender', 'message', 'createdAt', 'resolved'])
    expect(JSON.stringify(redis.sent)).not.toMatch(/203\.0\.113\.77|Somebody/)
  })
  it('each leaves 12 months after it was sent, also when it was marked done in between', async () => {
    const { feedback, byId, store } = await routes()
    const { id } = await (await feedback.POST(post(WROTE))).json()
    redis.clock.now += 300 * DAY
    const done = await byId.PATCH(...patch(id, { resolved: true }))
    expect([done.status, (await done.json()).resolved]).toEqual([200, true])
    expect((await store.feedbackStore()!.list(redis.clock.now))[0]).toMatchObject({ id, resolved: true })
    redis.clock.now += 66 * DAY
    expect(await store.feedbackStore()!.list(redis.clock.now)).toEqual([])
    expect((await byId.PATCH(...patch(id, { resolved: false }))).status).toBe(404)
    expect(redis.keys().filter((k) => k.includes(id))).toEqual([])
  })
  it('how many and how long: past the cap a new one is refused and said, and no older one is dropped', async () => {
    const { feedback, store } = await routes()
    for (const body of [{ message: 'short' }, { message: 'x'.repeat(store.FEEDBACK_MESSAGE_MAX + 1) }, { sender: 'x'.repeat(store.FEEDBACK_SENDER_MAX + 1), message: WROTE.message }]) {
      expect((await feedback.POST(post(body, { 'x-real-ip': String(Math.random()) }))).status).toBe(400)
    }
    const kept = store.feedbackStore()!
    for (let i = 0; i < store.FEEDBACK_MAX; i++) await kept.add({ id: `${1_700_000_000_000 + i}-abcdef`, sender: 'a', message: 'Long enough.', createdAt: '', resolved: false })
    const res = await feedback.POST(post(WROTE, { 'x-real-ip': 'another' }))
    expect(res.status).toBe(507)
    expect((await res.json()).error).toContain('was not kept')
    expect(await kept.list()).toHaveLength(store.FEEDBACK_MAX)
  })
  it('a flood from one place is stopped for a minute', async () => {
    const { feedback } = await routes()
    const codes = []
    for (let i = 0; i < 6; i++) codes.push((await feedback.POST(post(WROTE, { 'x-real-ip': '198.51.100.4' }))).status)
    expect(codes).toEqual([201, 201, 201, 201, 201, 429])
  })
  it('a store that fails is said, and is never an empty list', async () => {
    const { store, feedback } = await routes()
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    store.setFeedbackStoreForTests(store.feedbackStoreOn(async () => { throw new Error('down') }))
    expect((await feedback.POST(post(WROTE))).status).toBe(502)
    expect((await feedback.GET(get())).status).toBe(502)
    // The log says what failed, never what was written.
    expect(JSON.stringify(quiet.mock.calls)).not.toContain(WROTE.message)
    quiet.mockRestore()
  })
})

describe('no store', () => {
  it('the form knows before anybody writes, and nothing pretends to keep a report', async () => {
    const off = await routes(false)
    expect(await (await off.status.GET()).json()).toEqual({ keeps: false })
    expect((await off.feedback.POST(post(WROTE))).status).toBe(503)
    expect((await off.feedback.GET(get())).status).toBe(503)
    const on = await routes()
    expect(await (await on.status.GET()).json()).toEqual({ keeps: true })
  })
  it('nothing is written to a file', () => {
    for (const f of ['src/lib/feedback-store.ts', 'src/app/api/feedback/route.ts', 'src/app/api/feedback/[id]/route.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/from '(?:node:)?fs/)
  })
})

describe('who may read them', () => {
  it('reading and marking need the admin token', async () => {
    const { feedback, byId } = await routes()
    const { id } = await (await feedback.POST(post(WROTE))).json()
    expect((await feedback.GET(get({}))).status).toBe(401)
    expect((await byId.PATCH(...patch(id, { resolved: true }, {}))).status).toBe(401)
    expect((await byId.PATCH(...patch('../../other-key', { resolved: true }))).status).toBe(404)
  })
})

describe('the form', () => {
  const form = readFileSync('src/components/shared/BugReportModal.tsx', 'utf8')
  it('the connected wallet goes with a report only when the person ticks it', () => {
    expect(form).toMatch(/const \[withWallet, setWithWallet\] = useState\(false\)/)
    expect(form).toMatch(/sender: \(withWallet && address\) \|\| sender\.trim\(\) \|\| 'Anonymous'/)
    expect(form).not.toMatch(/setSender\(address/)
  })
})
