import { describe, expect, it, vi } from 'vitest'

// The lookup's own reads are handed in below; the module's default readers are never reached.
vi.mock('../api-data', () => ({ loadSubjectAttestations: vi.fn(async () => []) }))

import { lookupItem, type ItemLookupDeps } from '../item-data'
import { itemCardOf } from '../check-agent'
import { itemOfAddress, type ItemAddress, type ItemExistenceRef } from '../item-address'
import type { ItemExistence } from '../item-existence'

/**
 * Etap 10b, /check takes an address: the atom (any letter case) → our own list → the fixed host.
 * A typo never becomes a card; a failed read is never "nobody".
 */

const AGE = { dataAgeSeconds: 0, dataReadAt: '2026-12-06T00:00:00.000Z' }

function deps(over: {
  atoms?: (item: Pick<ItemAddress, 'address' | 'atomId'>) => ItemAddress[]
  exists?: (ref: ItemExistenceRef) => ItemExistence
  known?: ReadonlyMap<string, string>
} = {}) {
  const asked: ItemExistenceRef[] = []
  const read: string[] = []
  const d: ItemLookupDeps = {
    readAtoms: async (item) => { read.push(item.address); return over.atoms?.(item) ?? [] },
    exists: async (ref) => { asked.push(ref); return over.exists?.(ref) ?? { status: 'unchecked' } },
    card: async (item) => itemCardOf(item, [], true, AGE),
    known: over.known,
  }
  return { d, asked, read }
}

describe('an address whose atom exists', () => {
  it('is its card, and the host is never asked', async () => {
    const arp = itemOfAddress('github.com/intuition-box/ARP')
    const { d, asked } = deps({ atoms: () => [arp] })
    const answer = await lookupItem('https://github.com/intuition-box/ARP', d)
    expect(answer?.status).toBe('atom')
    if (answer?.status !== 'atom') return
    expect(answer.card).toMatchObject({ id: arp.atomId, name: 'github.com/intuition-box/ARP', origin: 'item', item: { kind: 'github-repo', atom: true } })
    expect(asked).toEqual([])
  })

  it('typed in another letter case: the atom that exists is used, in its own spelling — never a second atom', async () => {
    const arp = itemOfAddress('github.com/intuition-box/ARP')
    const { d } = deps({ atoms: () => [arp] })
    const answer = await lookupItem('github.com/Intuition-Box/arp', d)
    expect(answer?.status === 'atom' && answer.card.id).toBe(arp.atomId)
    expect(answer?.status === 'atom' && answer.card.name).toBe('github.com/intuition-box/ARP')
  })
})

describe('an address with no atom yet', () => {
  it('GitHub confirms it: "nobody has said anything", under GitHub\'s own spelling', async () => {
    const { d } = deps({ exists: () => ({ status: 'exists', canonical: 'github.com/modelcontextprotocol/servers' }) })
    const answer = await lookupItem('github.com/ModelContextProtocol/Servers/tree/main/src', d)
    expect(answer?.status).toBe('no-atom')
    if (answer?.status !== 'no-atom') return
    const canonical = itemOfAddress('github.com/modelcontextprotocol/servers')
    expect(answer.checked).toBe(true)
    expect(answer.card).toMatchObject({ id: canonical.atomId, name: canonical.address, attesters: [], item: { atom: false, atomUri: canonical.atomUri } })
    expect(answer.card.line.kind).toBe('none')
  })

  it('a renamed repository is looked up again under its new name, once', async () => {
    const renamed = itemOfAddress('github.com/fresh/name')
    const { d, read } = deps({
      atoms: (item) => (item.address === 'github.com/fresh/name' ? [renamed] : []),
      exists: () => ({ status: 'exists', canonical: 'github.com/fresh/name' }),
    })
    const answer = await lookupItem('github.com/old/name', d)
    expect(read).toEqual(['github.com/old/name', 'github.com/fresh/name'])
    expect(answer?.status === 'atom' && answer.card.id).toBe(renamed.atomId)
  })

  it('a skill keeps its `?skill=` under the repository\'s spelling', async () => {
    const { d } = deps({ exists: () => ({ status: 'exists', canonical: 'github.com/Anthropics/skills' }) })
    const answer = await lookupItem('github.com/anthropics/skills?skill=pdf', d)
    expect(answer?.status === 'no-atom' && answer.card.name).toBe('github.com/Anthropics/skills?skill=pdf')
  })

  it('an address on our own list is known to exist: the host is not asked, and the listed spelling stands', async () => {
    const { d, asked } = deps({ known: new Map([['github.com/aider-ai/aider', 'github.com/Aider-AI/aider']]) })
    const answer = await lookupItem('github.com/aider-ai/aider', d)
    expect(answer?.status === 'no-atom' && answer.card.name).toBe('github.com/Aider-AI/aider')
    expect(asked).toEqual([])
  })

  it('a kind we never fetch (a website, an MCP server URL) has a card that says it was not looked up', async () => {
    const { d, asked } = deps()
    const answer = await lookupItem('example.dev/mcp', d)
    expect(answer).toMatchObject({ status: 'no-atom', checked: false, card: { item: { kind: 'mcp-server', atom: false } } })
    expect(asked).toEqual([])
  })
})

describe('an address that gets a plain message, and never an atom', () => {
  it('a typo: the host says there is nothing there', async () => {
    const { d } = deps({ exists: () => ({ status: 'missing' }) })
    expect(await lookupItem('github.com/acme/weather-mpc', d)).toEqual({ status: 'missing', address: 'github.com/acme/weather-mpc', kind: 'github-repo', host: 'github' })
    expect(await lookupItem('npmjs.com/package/no-such-pkg', d)).toMatchObject({ status: 'missing', host: 'npm' })
    expect(await lookupItem('pypi.org/project/No_Such.Project', d)).toMatchObject({ status: 'missing', host: 'pypi', address: 'pypi.org/project/no-such-project' })
  })

  it('the host did not answer: we cannot say, and there is no card to trust', async () => {
    const { d } = deps({ exists: () => ({ status: 'unchecked' }) })
    expect(await lookupItem('github.com/acme/weather-mcp', d)).toMatchObject({ status: 'unchecked', host: 'github' })
  })

  it('a link that is not a thing', async () => {
    const { d, read } = deps()
    expect(await lookupItem('github.com/acme', d)).toEqual({ status: 'unusable', input: 'github.com/acme', reason: 'github-not-a-repo' })
    expect(await lookupItem('https://user:pass@example.com/x', d)).toMatchObject({ status: 'unusable', reason: 'has-credentials' })
    expect(read).toEqual([])
  })

  it('our own read failing is "unread", never "nobody"', async () => {
    const d: ItemLookupDeps = { readAtoms: async () => { throw new Error('indexer down') }, exists: async () => ({ status: 'exists', canonical: null }) }
    expect(await lookupItem('github.com/intuition-box/ARP', d)).toEqual({ status: 'unread' })
  })

  it('a name or an id is not an address: null, and the other lookups apply', async () => {
    const { d } = deps()
    expect(await lookupItem('Luda', d)).toBeNull()
    expect(await lookupItem('8453:1380', d)).toBeNull()
    expect(await lookupItem('0x6c55098b3dd4758ace3fd2ca1be35ec9e06d7c77feb56304e800880dd9d32e31', d)).toBeNull()
  })
})
