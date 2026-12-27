/** Etap 16, one field, any address: no address is a dead end, and what a person typed is never fetched. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = vi.hoisted(() => ({
  repo: null as unknown, pack: null as unknown, lookup: null as unknown, person: null as unknown, asked: [] as string[],
}))
vi.mock('../agents-page-data', () => ({ loadItems: vi.fn(async () => ({ items: [], attestations: {} })) }))
vi.mock('../item-category-read', () => ({ categoryOfAddress: vi.fn(async () => ({ status: 'none' })) }))
vi.mock('../repo-read', async () => ({
  ...(await vi.importActual<typeof import('../repo-read')>('../repo-read')),
  loadRepo: vi.fn(async (k: string) => { state.asked.push(k); return state.repo }),
  loadPackage: vi.fn(async (k: string) => { state.asked.push(k); return state.pack }),
}))
vi.mock('../check-data', () => ({ checkLookup: vi.fn(async (q: string) => { state.asked.push(`lookup ${q}`); return state.lookup }) }))
vi.mock('../check-read', () => ({ checkReadOf: vi.fn(async () => ({ kind: 'agent', category: { status: 'none' }, atom: true })) }))
vi.mock('../person-by-name', () => ({ walletOfName: vi.fn(async () => state.person) }))
vi.mock('../person-names-server', () => ({ resolvePersonNames: vi.fn(async () => ({})) }))

import { mapAnswerOf } from '../map-address'

const WALLET = '0x2f76eF07Df7b3904c1350e24Ad192e507fd4ec41'
const none = { resolution: { status: 'not-found' }, card: null, address: null }
const card = (over: object) => ({ id: '0x01', name: 'x', item: null, attesters: [], against: [], sides: null, ...over })

beforeEach(() => {
  state.asked = []
  state.lookup = none
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('nothing here may fetch') }))
})

describe('what stands in the middle', () => {
  it.each(['acme/app', 'https://github.com/acme/app/tree/main', 'github.com/Acme/App'])('a repo: %s', async (q) => {
    state.repo = { status: 'read', repo: 'Acme/App', files: ['package.json'], unreadFiles: [], moreFiles: 0, moreFolders: 0, listCut: false, packages: { names: 1, tools: 1 }, ownPackages: 0, own: 0, unnamed: 0, tools: [{ address: 'npmjs.com/package/viem', in: 'package', from: ['package.json'] }] }
    const r = await mapAnswerOf(q)
    expect(r).toMatchObject({ status: 'repo', center: { address: 'github.com/Acme/App' }, tools: [{ address: 'npmjs.com/package/viem', people: { for: 0, against: 0 }, from: ['package.json'] }], found: { files: ['package.json'] } })
    expect(state.asked).toEqual(['acme/app'])
  })
  it('the repo\'s other three answers stay apart', async () => {
    state.repo = { status: 'missing' }
    expect(await mapAnswerOf('acme/app')).toEqual({ status: 'missing', host: 'github', address: 'github.com/acme/app' })
    state.repo = { status: 'no-files', repo: 'Acme/App' }
    expect(await mapAnswerOf('acme/app')).toMatchObject({ status: 'no-files', repo: 'Acme/App' })
    state.repo = { status: 'unread' }
    expect(await mapAnswerOf('acme/app')).toEqual({ status: 'unread', host: 'github' })
  })
  it('a package, read from its registry; a listed tool\'s package stands as the listed tool', async () => {
    state.pack = { status: 'read', address: 'npmjs.com/package/zod', tools: [] }
    expect(await mapAnswerOf('npmjs.com/package/zod')).toMatchObject({ status: 'package', host: 'npm', address: 'npmjs.com/package/zod', center: { address: 'npmjs.com/package/zod' }, tools: [] })
    state.pack = { status: 'read', address: 'npmjs.com/package/@playwright/mcp', tools: [{ address: 'npmjs.com/package/playwright', in: 'package' }] }
    expect(await mapAnswerOf('npmjs.com/package/@playwright/mcp')).toMatchObject({ address: 'npmjs.com/package/@playwright/mcp', center: { address: 'github.com/microsoft/playwright-mcp' }, tools: [{ address: 'npmjs.com/package/playwright' }] })
    state.pack = { status: 'missing' }
    expect(await mapAnswerOf('pypi.org/project/nope')).toMatchObject({ status: 'missing', host: 'pypi' })
    expect(state.asked).toEqual(['npm:zod', 'npm:@playwright/mcp', 'pypi:nope'])
  })
  it('an MCP server, a website: it stands alone with its people, and the address is not fetched', async () => {
    state.lookup = { ...none, card: card({ item: { kind: 'mcp-server', address: 'mcp.acme.dev/mcp' }, attesters: [1], against: [] }) }
    expect(await mapAnswerOf('https://mcp.acme.dev/mcp')).toMatchObject({ status: 'alone', repo: null, center: { address: 'mcp.acme.dev/mcp', name: null, people: { for: 1, against: 0 } } })
    state.lookup = { ...none, address: { status: 'no-atom', card: card({ item: { kind: 'website', address: 'acme.dev' } }), checked: false } }
    expect(await mapAnswerOf('https://acme.dev')).toMatchObject({ status: 'alone', center: { address: 'acme.dev' } })
    expect(fetch).not.toHaveBeenCalled()
  })
  it('an agent on the list stands alone under its own name; people that could not be read are unread', async () => {
    state.lookup = { ...none, card: card({ name: 'Luda', attesters: null, against: null }) }
    expect(await mapAnswerOf('Luda')).toMatchObject({ status: 'alone', center: { name: 'Luda', people: null, listed: false } })
  })
  it('a skill offers its repository as the next address', async () => {
    state.lookup = { ...none, card: card({ item: { kind: 'github-skill', address: 'github.com/anthropics/skills?skill=pdf' } }) }
    expect(await mapAnswerOf('github.com/anthropics/skills?skill=pdf')).toMatchObject({ status: 'alone', repo: 'github.com/anthropics/skills' })
  })
  it('a wallet and an ENS name are people, and nothing is looked up as a tool', async () => {
    expect(await mapAnswerOf(WALLET.toLowerCase())).toEqual({ status: 'person', wallet: WALLET, name: null })
    state.person = { status: 'found', wallet: WALLET, name: 'ludarep.eth' }
    expect(await mapAnswerOf('LudaRep.eth')).toEqual({ status: 'person', wallet: WALLET, name: 'ludarep.eth' })
    state.person = { status: 'unknown' }
    expect(await mapAnswerOf('nobody-here.eth')).toMatchObject({ status: 'no-person', why: 'unknown' })
    expect(state.asked).toEqual([])
  })
  it('a word that is nothing, and a read that failed, are two answers', async () => {
    expect(await mapAnswerOf('zq-nothing')).toEqual({ status: 'nothing' })
    state.lookup = { ...none, resolution: { status: 'unread' } }
    expect(await mapAnswerOf('zq-nothing')).toEqual({ status: 'unread', host: null })
  })
})
