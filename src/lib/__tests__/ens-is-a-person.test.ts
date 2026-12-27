import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement, type ReactElement } from 'react'
import { NextRequest } from 'next/server'
import { readFileSync } from 'node:fs'

/**
 * Etap 16, part B: a name ending in .eth is a person. It was read as a website: /check offered Trust
 * and Against on it, so somebody could pay to create an atom of a person as a tool.
 */

const accounts = vi.hoisted(() => ({ rows: [] as Array<{ id: string; label: string }>, fails: false, asked: [] as unknown[] }))
vi.mock('../gql-pager', async (orig) => ({
  ...(await orig<typeof import('../gql-pager')>()),
  gqlRequest: async (query: string, variables: unknown) => {
    accounts.asked.push(variables)
    if (accounts.fails || !query.includes('WalletOfName')) throw new Error('not this read')
    return { accounts: accounts.rows }
  },
}))
const pinned = vi.hoisted(() => ({ calls: 0 }))
vi.mock('../item-pin', () => ({ pinItemDocument: async () => { pinned.calls++; return { status: 'failed', why: 'not-configured' } } }))
const redirected = vi.hoisted(() => (to: string) => { throw new Error(`redirect ${to}`) })
vi.mock('next/navigation', () => ({ redirect: redirected }))

import { ensNameOf, itemOfAtom, parseItemAddress, thingUri, toolThing, atomIdOfUri } from '../item-address'
import { lookupItemForServer } from '../item-data'
import { walletOfName } from '../person-by-name'
import { checkLookup } from '../check-data'
import { badgeState } from '../badge-data'
import { trustGateFor } from '../gate-any-id'
import { gateLabelsOf } from '../gate-labels'
import { DEFAULT_GATE_POLICY } from '../trust-gate'
import { PERSON_NAME_SEVERAL, PERSON_NAME_UNKNOWN, PERSON_NAME_UNREAD } from '../people-copy'

const KRYPTO = '0x139219107C1eBE569f543C581b3B807Cf6740006'
const OTHER = '0xCCA0592b0bf23C10aFc58f65d28eE8C0E78aA21C'
const NAMES = ['kryptoremontier.eth', 'Kryptoremontier.ETH', 'https://kryptoremontier.eth/', 'luda.base.eth', 'kryptoremontier.eth/blog', '  a-b.eth ', '⌐◨-◨.eth']

beforeEach(() => { accounts.rows = []; accounts.fails = false; accounts.asked = []; pinned.calls = 0 })

describe('a name ending in .eth is never an address of a tool', () => {
  it('reads as a person in every spelling, and derives no atom', () => {
    for (const n of NAMES) expect(parseItemAddress(n), n).toEqual({ status: 'person', name: ensNameOf(n) })
  })
  it('leaves everything else as it was', () => {
    for (const n of ['github.com/a/b.eth', 'npmjs.com/package/x.eth', 'eth.limo', 'vitalik.eth.limo', 'ethereum.org', 'x.com/name']) {
      expect(ensNameOf(n), n).toBeNull()
      expect(parseItemAddress(n).status, n).toBe('item')
    }
    expect(ensNameOf('.eth')).toBeNull()
    expect(ensNameOf('two words.eth')).toBeNull()
    expect(ensNameOf('mail@name.eth')).toBeNull()
  })
  it('an atom somebody made of a name in a tool’s shape is not a tool', () => {
    const data = thingUri(toolThing('https://somebody.eth'))
    expect(itemOfAtom({ term_id: atomIdOfUri(data), label: 'somebody.eth', type: 'Thing', data })).toBeNull()
  })
  it('the item lookup, the box and the badge give no card, no invitation and no atom', async () => {
    expect(await lookupItemForServer('kryptoremontier.eth')).toBeNull()
    expect(await checkLookup('Kryptoremontier.eth')).toMatchObject({ card: null, address: null, person: 'Kryptoremontier.eth' })
    expect(await badgeState('kryptoremontier.eth')).toEqual({ kind: 'not-found' })
    expect(accounts.asked).toEqual([])
  })
  it('the pin route refuses it before it looks anything up', async () => {
    const { POST } = await import('@/app/api/items/pin/route')
    for (const address of NAMES) {
      const res = await POST(new NextRequest('http://localhost/api/items/pin', { method: 'POST', body: JSON.stringify({ address }) }))
      expect(res.status, address).toBe(400)
      expect(await res.json()).toMatchObject({ error: 'not_an_address' })
    }
    expect(pinned.calls).toBe(0)
    expect(accounts.asked).toEqual([])
  })
})

describe('whose name it is (lib/person-by-name.ts)', () => {
  it('the account with exactly that label, letter case folded, as a checksummed wallet', async () => {
    accounts.rows = [{ id: KRYPTO.toLowerCase(), label: 'kryptoremontier.eth' }]
    expect(await walletOfName('KryptoRemontier.eth')).toEqual({ status: 'found', wallet: KRYPTO, name: 'kryptoremontier.eth' })
  })
  it('a wildcard in a name is a letter, and a row with another label is not it', async () => {
    accounts.rows = [{ id: KRYPTO, label: 'abc.eth' }]
    expect(await walletOfName('a_c.eth')).toEqual({ status: 'unknown' })
    expect(accounts.asked).toEqual([{ label: 'a\\_c.eth' }])
  })
  it('two wallets with one label, no wallet, a failed read: three answers, never a guess', async () => {
    accounts.rows = [{ id: KRYPTO, label: 'x.eth' }, { id: OTHER, label: 'X.eth' }]
    expect(await walletOfName('x.eth')).toEqual({ status: 'several' })
    accounts.rows = []
    expect(await walletOfName('x.eth')).toEqual({ status: 'unknown' })
    accounts.fails = true
    expect(await walletOfName('x.eth')).toEqual({ status: 'unread' })
  })
})

describe('the pages', () => {
  const page = async (load: () => Promise<{ default: unknown }>, props: unknown) =>
    renderToStaticMarkup(await ((await load()).default as (p: unknown) => Promise<ReactElement>)(props))
  const check = (q: string, more = {}) => page(() => import('@/app/check/page'), { searchParams: { q, ...more } })
  const profile = (address: string) => page(() => import('@/app/profile/[address]/page'), { params: { address } })

  it('/check?q=name.eth and a trust link with it lead to the public record; so does /profile/name.eth', async () => {
    accounts.rows = [{ id: KRYPTO, label: 'kryptoremontier.eth' }]
    await expect(check('kryptoremontier.eth')).rejects.toThrow(`redirect /profile/${KRYPTO}`)
    await expect(check('kryptoremontier.eth', { for: 'social' })).rejects.toThrow(`redirect /profile/${KRYPTO}`)
    await expect(profile('Kryptoremontier.eth')).rejects.toThrow(`redirect /profile/${KRYPTO}`)
    const { default: card } = await import('@/app/check/[id]/page')
    await expect(card({ params: { id: 'kryptoremontier.eth' } })).rejects.toThrow('redirect /check?q=kryptoremontier.eth')
  })
  it('no such name, two wallets, a failed read: each in its own words, with nothing to trust', async () => {
    const two = [{ id: KRYPTO, label: 'x.eth' }, { id: OTHER, label: 'x.eth' }]
    for (const [rows, fails, words] of [[[], false, PERSON_NAME_UNKNOWN], [two, false, PERSON_NAME_SEVERAL], [[], true, PERSON_NAME_UNREAD]] as const) {
      accounts.rows = [...rows]
      accounts.fails = fails
      for (const html of [await check('x.eth'), await profile('x.eth')]) {
        expect(html).toContain(words)
        expect(html).not.toMatch(/attest-cta|against-cta|builder-door|check-result|badge/)
      }
    }
  })
})

describe('the gate: the same decision, every field, another reason', () => {
  it('deny, signal none, nobody; the reason says it is a person', async () => {
    const a = await trustGateFor('kryptoremontier.eth', DEFAULT_GATE_POLICY)
    // What the gate answered before (read on production, 2026-12-27), but for the reason and the summary.
    expect(a).toMatchObject({
      decision: 'deny', tier: 'unverified', peopleVouching: 0, peoplePending: 0, areas: [], signal: 'none', people: [], peopleMore: 0,
      sayUrl: 'https://agentscore-gilt.vercel.app/check?q=kryptoremontier.eth', peopleYouTrust: null, agentId: null,
      subject: { kind: 'item', name: 'kryptoremontier.eth', address: 'kryptoremontier.eth', atom: false },
      disputed: false, peopleAgainst: 0, peopleAgainstPending: 0, areasAgainst: [],
    })
    expect(a.usage).toMatchObject({ source: 'arp', worked: 0, failed: 0, topReason: null })
    expect(a.reason).toBe('kryptoremontier.eth is a person, not a tool. AgentScore answers about agents, tools and skills.')
    expect(a.summary).toBe(a.reason)
    expect(await gateLabelsOf(a)).toEqual({ kind: null, category: null, categoryStatus: 'none' })
  })
})

describe('the icons are square, gold and the size they say', () => {
  const png = (path: string) => {
    const b = readFileSync(path)
    expect(b.subarray(1, 4).toString(), path).toBe('PNG')
    return [b.readUInt32BE(16), b.readUInt32BE(20)]
  }
  it('every file is a PNG of its size, and the manifest names files that are', () => {
    for (const [path, n] of [['public/favicon-16x16.png', 16], ['public/favicon-32x32.png', 32], ['public/apple-touch-icon.png', 180], ['public/favicon.png', 192], ['src/app/icon.png', 192]] as const) {
      expect(png(path), path).toEqual([n, n])
    }
    for (const i of JSON.parse(readFileSync('public/site.webmanifest', 'utf8')).icons) {
      expect(png(`public${i.src}`).join('x'), i.src).toBe(i.sizes)
    }
  })
})
