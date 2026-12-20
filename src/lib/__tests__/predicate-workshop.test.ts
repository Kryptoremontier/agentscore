/**
 * Etap 14k — the predicate workshop (/admin/predicates): what it lists, the id each entry has, what
 * a read of the two chains says, the reads themselves and the two ways an atom is created. No test
 * goes to the network and nothing is signed.
 */

import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { decodeFunctionData, encodeFunctionResult, stringToHex, type Abi, type Hex, type PublicClient, type WalletClient } from 'viem'
import { MultiVaultAbi, getMultiVaultAddressFromChainId, intuitionMainnet, intuitionTestnet } from '@0xintuition/protocol'
import { calculateAtomId } from '@0xintuition/sdk'
import {
  CORE_ENTRIES, CORE_PREDICATE_KEY, FORMAT_PROBES, KNOWN_MAINNET_IDS, NETWORK_FACTS, NEW_CONTEXT_KEYS, WORKSHOP_COPY, WORKSHOP_ENTRIES,
  WORKSHOP_LABELS, WORKSHOP_SECTIONS, chainName, documentOf, formatOfData, heldOn, laterThing, onBoth, otherAtoms, savedBefore, workshopEntry,
  type NetworkRead, type WorkshopEntry, type WorkshopRead,
} from '../predicate-workshop'
import { readAtomsOnChain, readLabelAtoms, readNetwork } from '../predicate-workshop-data'
import { needsPin, rowOf, simulateDirectAtom, workshopPinOf } from '../predicate-create'
import { CANONICAL_DOMAINS_REGISTRY, IS_SKILLED_IN } from '../canonical-domains'
import { TRUST_CONTEXTS } from '../trust-contexts'
import { POST_LAUNCH_PREDICATES, PREDICATE_INVENTORY } from '../predicate-inventory'
import { thingDocument, thingUri } from '../item-address'
import { ITEM_ATOM_GAS, createUndepositedAtomDirect, directAtomCall, FEE_PROXY_ADDRESS } from '../intuition'
import { pinThingDocument } from '../item-pin'

const SRC = path.join(__dirname, '..', '..')
const code = (f: string) => readFileSync(path.join(SRC, f), 'utf8')
const MV = MultiVaultAbi as Abi
const ACCOUNT = '0x00000000000000000000000000000000a11ce103' as const
const entryOf = (key: string): WorkshopEntry => workshopEntry(key)!

describe('the core list is what the core writes', () => {
  it('"is skilled in", then every trust context of the registry, in its order, with the registry\'s ids and data', () => {
    expect(CORE_ENTRIES.map((e) => e.expectedId)).toEqual([IS_SKILLED_IN.termId, ...CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId)])
    expect(CORE_ENTRIES.map((e) => e.payload.data)).toEqual([IS_SKILLED_IN.payload, ...CANONICAL_DOMAINS_REGISTRY.map((d) => d.payload)])
    expect(CORE_ENTRIES[0].key).toBe(CORE_PREDICATE_KEY)
    // The section lists those first; after them only the documents of Etap 14l, which the core does not write on (contexts-v2.test.ts).
    expect(WORKSHOP_SECTIONS[0].keys.slice(0, CORE_ENTRIES.length)).toEqual(CORE_ENTRIES.map((e) => e.key))
    expect(WORKSHOP_SECTIONS[0].keys.slice(CORE_ENTRIES.length).every((k) => workshopEntry(k)!.replaces !== undefined)).toBe(true)
    // The contexts a person can choose are the registry's, nothing more.
    expect(TRUST_CONTEXTS.map((c) => c.termId)).toEqual(CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId))
  })
  it('attest-service and against-service write that predicate and a context of the registry, and name no other atom', () => {
    for (const file of ['lib/attest-service.ts', 'lib/against-service.ts']) {
      const src = code(file)
      expect(src, file).toMatch(/import \{ IS_SKILLED_IN, type CanonicalDomainDef \} from '\.\/canonical-domains'/)
      // No other source of a predicate, and no atom id typed in the file: a second predicate would have to come from one.
      expect(src, file).not.toMatch(/from '\.\/(predicates|predicate-inventory|predicate-mainnet-ids|predicate-workshop)'/)
      expect(src, file).not.toMatch(/0x[0-9a-fA-F]{64}/)
      // Every statement is [subject, IS_SKILLED_IN, the chosen context].
      const predicates = [...src.matchAll(/(\w+(?:\.\w+)?),\s*domain\.termId/g)].map((m) => m[1])
      expect(predicates.length, file).toBeGreaterThan(0)
      expect(new Set(predicates), file).toEqual(new Set(['IS_SKILLED_IN.termId']))
      const objects = [...src.matchAll(/IS_SKILLED_IN\.termId,\s*([\w.]+)/g)].map((m) => m[1])
      expect(new Set(objects), file).toEqual(new Set(['domain.termId']))
    }
    // The dialog offers the registry's contexts and nothing typed by hand.
    expect(code('components/attest/AttestButton.tsx')).toMatch(/import \{ pickerOrder, spokenContexts \} from '@\/lib\/trust-contexts'/)
  })
})

describe('one atom, one id', () => {
  it('every expected id is the contract\'s id for the entry\'s data (the SDK\'s calculateAtomId)', () => {
    for (const e of WORKSHOP_ENTRIES) expect(e.expectedId, e.key).toBe(calculateAtomId(stringToHex(e.payload.data) as Hex))
    expect(new Set(WORKSHOP_ENTRIES.map((e) => e.key)).size).toBe(WORKSHOP_ENTRIES.length)
    expect(new Set(WORKSHOP_ENTRIES.map((e) => e.expectedId)).size).toBe(WORKSHOP_ENTRIES.length)
  })
  it('the ids this app wrote down before are the ids derived here', () => {
    const NAMED: Record<string, string> = { hasAgentSkill: 'agentHasSkill', opposes: 'personOpposesAgent', evaluatedBy: 'agentEvaluatedBy', personTrustsAgent: 'trusts' }
    const derived = (key: string) => workshopEntry(NAMED[key] ?? key)?.expectedId ?? `no entry for ${key}`
    for (const [key, id] of Object.entries(KNOWN_MAINNET_IDS)) expect(derived(key), key).toBe(id)
    for (const p of PREDICATE_INVENTORY) if (p.mainnetTermId) expect(derived(p.key), p.key).toBe(p.mainnetTermId)
  })
  it('the two chains are the protocol\'s', () => {
    expect(NETWORK_FACTS.testnet.chainId).toBe(intuitionTestnet.id)
    expect(NETWORK_FACTS.mainnet.chainId).toBe(intuitionMainnet.id)
    expect(chainName(13579)).toBe('Intuition Testnet')
    expect(chainName(1155)).toBe('Intuition mainnet')
    expect(chainName(1)).toBe('another network')
  })
  it('the format: a pinned document, a plain word, never taken for one another', () => {
    expect(formatOfData('ipfs://bafkreid2o2onild5mob3g3u4k3s3rmf36skphmm6ef6gjcjgrt7vtgylny')).toBe('pinned')
    expect(formatOfData('is skilled in')).toBe('word')
    expect(formatOfData('hasAgentSkill')).toBe('word')
    expect(formatOfData('{"@context":"https://schema.org","@type":"Thing","name":"x"}')).toBe('json')
    expect(formatOfData('ipfs://a b')).toBe('other')
    expect(FORMAT_PROBES.map((k) => entryOf(k).label)).toEqual(['trusts', 'opposes', 'resolved to', 'is skilled in', 'AI / Coding'])
    // What the page itself lists: the canonical predicates and, since Etap 14l, the four contexts of Etap 14e are pinned
    // documents; the core's predicate and the plain words the four were are words.
    for (const key of ['trusts', 'personOpposesAgent', 'resolvedTo', 'agentHasSkill', 'reportedFor', 'scam', ...NEW_CONTEXT_KEYS]) expect(entryOf(key).payload.kind, key).toBe('pinned')
    expect(NEW_CONTEXT_KEYS.map((k) => entryOf(k).label)).toEqual(['Design / Creative', 'Payments / Commerce', 'Infrastructure / Data', 'Automation / Browser'])
    for (const key of [CORE_PREDICATE_KEY, 'former:design', 'former:payment', 'former:infrastructure', 'former:automation']) expect(entryOf(key).payload.kind, key).toBe('word')
  })
})

describe('the sections', () => {
  it('six, in the brief\'s order, every key an entry', () => {
    expect(WORKSHOP_SECTIONS.map((s) => s.id)).toEqual(['core', 'ontology', 'ours', 'safety', 'elsewhere', 'later'])
    expect(WORKSHOP_SECTIONS.map((s) => s.title)).toEqual(['The core writes these', 'In Intuition’s ontology', 'Ours, not yet in the ontology', 'Your safety taxonomy', 'In use elsewhere (ARP’s tree)', 'For later'])
    for (const s of WORKSHOP_SECTIONS) for (const k of s.keys) expect(workshopEntry(k), `${s.id}: ${k}`).not.toBeNull()
    const listed = new Set(WORKSHOP_SECTIONS.flatMap((s) => s.keys))
    for (const e of WORKSHOP_ENTRIES) expect(listed.has(e.key), e.key).toBe(true)
  })
  it('the ontology section is glossary atoms, with the mark on those that came from AgentScore; "ours" is none of the glossary', () => {
    const ontology = WORKSHOP_SECTIONS[1].keys.map(entryOf)
    expect(ontology.every((e) => e.inGlossary)).toBe(true)
    expect(ontology.filter((e) => e.fromAgentScore === 'glossary-block').map((e) => e.label)).toEqual(['has agent skill', 'opposes', 'evaluated by', 'reported for', 'same as'])
    expect(ontology.find((e) => e.label === 'trusts')!.fromAgentScore).toBeUndefined()
    const ours = WORKSHOP_SECTIONS[2].keys.map(entryOf)
    expect(ours[0].label).toBe('is skilled in')
    expect(ours.some((e) => e.inGlossary)).toBe(false)
  })
  it('the safety taxonomy: "reported for", then its categories', () => {
    const safety = WORKSHOP_SECTIONS[3].keys.map(entryOf)
    expect(safety[0].label).toBe('reported for')
    expect(safety.slice(1, 9).map((e) => e.label)).toEqual(['Scam', 'Spam', 'Injection', 'Phishing', 'Drainer', 'Honeypot', 'Exploit', 'Sybil'])
  })
  it('"For later" is the post-launch predicates, their wording unchanged, each a new pinned document', () => {
    const later = WORKSHOP_SECTIONS[5].keys.map(entryOf)
    expect(later.map((e) => e.key)).toEqual(POST_LAUNCH_PREDICATES.map((p) => p.key))
    for (const [i, e] of later.entries()) {
      const p = POST_LAUNCH_PREDICATES[i]
      if (e.payload.kind !== 'document') throw new Error(`${e.key} is not a document entry`)
      expect(e.payload.thing).toEqual(laterThing(p))
      expect(e.payload.thing.name).toBe(p.mainnet)
      expect(e.payload.thing.description).toBe(p.description)
      // The canonical format: the atom's data are the address of the document's own bytes.
      expect(e.payload.data).toBe(thingUri(e.payload.thing))
      expect(documentOf(e)).toBe(thingDocument(e.payload.thing))
      expect(Object.keys(JSON.parse(documentOf(e)!))).toEqual(['@context', '@type', 'description', 'image', 'name', 'url'])
      expect(needsPin(e)).toBe(true)
    }
    expect(needsPin(entryOf('trusts'))).toBe(false)
    expect(documentOf(entryOf('trusts'))).toBeNull()
  })
  it('the labels asked of the indexer: every label and every older label, once', () => {
    for (const l of ['is skilled in', 'has agent skill', 'hasAgentSkill', 'opposes', 'evaluatedBy', 'design', 'Scam']) expect(WORKSHOP_LABELS).toContain(l)
    expect(new Set(WORKSHOP_LABELS).size).toBe(WORKSHOP_LABELS.length)
  })
})

/** A read in which `held` ids exist, and the indexer lists `labels`. */
function readOf(network: 'testnet' | 'mainnet', held: readonly string[], labels: Record<string, Array<{ termId: string; label: string; data?: string }>> | null = {}): NetworkRead {
  const atoms = Object.fromEntries(WORKSHOP_ENTRIES.map((e) => [e.expectedId.toLowerCase(), held.includes(e.key) ? { created: true, data: e.payload.data } : { created: false, data: null }]))
  return {
    status: 'read', network, chainId: NETWORK_FACTS[network].chainId, multiVault: '0x0', block: '1', readAt: '2026-12-18T00:00:00.000Z', atoms,
    labels: labels === null ? null : Object.fromEntries(Object.entries(labels).map(([l, rows]) => [l, rows.map((r) => ({ termId: r.termId, label: r.label, data: r.data ?? null, createdAt: '2026-03-25T00:00:00+00:00' }))])),
  }
}
const PLAIN_HAS_SKILL = `0x2bc5${'0'.repeat(60)}`
const PLAIN_OPPOSES = `0x80f7${'0'.repeat(60)}`

describe('what a read says', () => {
  const hasSkill = entryOf('agentHasSkill')
  const opposes = entryOf('personOpposesAgent')
  const read: WorkshopRead = {
    testnet: readOf('testnet', ['trusts', CORE_PREDICATE_KEY], {
      hasAgentSkill: [{ termId: PLAIN_HAS_SKILL, label: 'hasAgentSkill', data: 'hasAgentSkill' }],
      opposes: [{ termId: PLAIN_OPPOSES, label: 'opposes', data: 'opposes' }],
      trusts: [{ termId: entryOf('trusts').expectedId, label: 'trusts' }, { termId: `0xfdc3${'0'.repeat(60)}`, label: 'trusts', data: 'ipfs://bafkreiother' }],
      'works bad with': [{ termId: `0x20a4${'0'.repeat(60)}`, label: 'works bad with', data: 'works bad with' }, { termId: `0x20a5${'0'.repeat(60)}`, label: 'works bad with', data: 'works bad with ' }],
    }),
    mainnet: readOf('mainnet', ['trusts', CORE_PREDICATE_KEY, 'agentHasSkill', 'personOpposesAgent']),
  }
  it('held = the contract has the exact id; an atom that shares the label never makes it held', () => {
    expect(heldOn(hasSkill, read.testnet)).toBe(false)
    expect(heldOn(opposes, read.testnet)).toBe(false)
    expect(heldOn(hasSkill, read.mainnet)).toBe(true)
    expect(heldOn(entryOf('trusts'), read.testnet)).toBe(true)
    expect(onBoth(entryOf('trusts'), read)).toBe('both')
    expect(onBoth(hasSkill, read)).toBe('mainnet-only')
    expect(onBoth(entryOf('agentDelegatedTo'), read)).toBe('neither')
  })
  it('a network that was not read is not read: never missing, never held', () => {
    const unread: WorkshopRead = { ...read, mainnet: { status: 'unread', network: 'mainnet', chainId: 1155, error: 'not_read' } }
    expect(heldOn(hasSkill, unread.mainnet)).toBeNull()
    expect(onBoth(hasSkill, unread)).toBe('unread')
    expect(otherAtoms(hasSkill, unread.mainnet, 'unread')).toEqual([])
  })
  it('the atoms with the label, or an older label, are different atoms; the entry\'s own atom is not among them', () => {
    const forSkill = otherAtoms(hasSkill, read.testnet, onBoth(hasSkill, read))
    expect(forSkill.map((a) => [a.termId, a.sameLabel, a.format, a.useThis])).toEqual([[PLAIN_HAS_SKILL, false, 'word', false]])
    const forTrusts = otherAtoms(entryOf('trusts'), read.testnet, 'both')
    expect(forTrusts.map((a) => a.termId)).toEqual([`0xfdc3${'0'.repeat(60)}`])
    expect(WORKSHOP_COPY.different(PLAIN_OPPOSES)).toBe(`A different atom has this label: ${PLAIN_OPPOSES}`)
    expect(WORKSHOP_COPY.differentOlder('hasAgentSkill', PLAIN_HAS_SKILL)).toBe(`A different atom has the older label “hasAgentSkill”: ${PLAIN_HAS_SKILL}`)
  })
  it('"Use this one": the oldest atom with the entry\'s own label, only when neither network holds the entry\'s atom', () => {
    // Mainnet holds "opposes" exactly: the same data here give the same id, so the plain-word atom is not recommended.
    expect(otherAtoms(opposes, read.testnet, onBoth(opposes, read)).map((a) => a.useThis)).toEqual([false])
    const bad = entryOf('worksBadWith')
    expect(onBoth(bad, read)).toBe('neither')
    expect(otherAtoms(bad, read.testnet, 'neither').map((a) => a.useThis)).toEqual([true, false])
    // An older label alone is never "this one".
    const well = entryOf('worksWellWith')
    const withOlder: NetworkRead = readOf('testnet', [], { worksWellWith: [{ termId: `0x5679${'0'.repeat(60)}`, label: 'worksWellWith' }] })
    expect(otherAtoms(well, withOlder, 'neither').map((a) => [a.sameLabel, a.useThis])).toEqual([[false, false]])
  })
  it('an indexer that did not answer lists nothing and changes no status', () => {
    const noLabels = readOf('testnet', ['trusts'], null)
    expect(otherAtoms(hasSkill, noLabels, 'mainnet-only')).toEqual([])
    expect(heldOn(entryOf('trusts'), noLabels)).toBe(true)
  })
})

describe('what an older version left in the browser', () => {
  it('is read and listed with its ids, both networks, the custom lists too', () => {
    const store: Record<string, string> = {
      testnet_termid_agentHasSkill: ' 0xaaa ',
      mainnet_termid_reportedFor: '0xbbb',
      testnet_custom_predicates: JSON.stringify([{ id: '1', name: 'has domain expertise', termId: '0xccc', notes: 'CREATE new' }, { name: '' }, { name: 'no id yet', termId: '' }]),
      mainnet_custom_predicates: 'not json',
      unrelated: 'x',
    }
    expect(savedBefore((k) => store[k] ?? null)).toEqual([
      { network: 'testnet', name: 'has agent skill', termId: '0xaaa' },
      { network: 'testnet', name: 'has domain expertise', termId: '0xccc', note: 'CREATE new' },
      { network: 'testnet', name: 'no id yet', termId: '' },
      { network: 'mainnet', name: 'reported for', termId: '0xbbb' },
    ])
    expect(savedBefore(() => null)).toEqual([])
  })
  it('decides no status: the page only reads the browser\'s store, through that one function, and writes nothing to it', () => {
    const page = code('components/admin/PredicateWorkshop.tsx') + code('components/admin/PredicateCreate.tsx') + code('app/admin/predicates/page.tsx')
    expect(page.match(/localStorage/g)).toHaveLength(1)
    expect(page).toMatch(/setSaved\(savedBefore\(\(key\) => window\.localStorage\.getItem\(key\)\)\)/)
    expect(page).not.toMatch(/setItem|removeItem|activeLabel|buildPredicateJsonLd|mainnetNote|Registered/)
    // Nothing that judges a status takes what was saved.
    const lib = code('lib/predicate-workshop.ts')
    for (const fn of ['heldOn', 'onBoth', 'otherAtoms']) expect(lib.slice(lib.indexOf(`export function ${fn}`)).split('\n}\n')[0], fn).not.toMatch(/savedBefore|SavedBefore|getItem/)
  })
})

/** A client whose multicall answers `isTermCreated` and `atom` for the ids in `held`. */
function chainClient(chainId: number, held: Record<string, string>, fail = false) {
  const multicall = vi.fn(async ({ contracts, blockNumber, allowFailure }: { contracts: Array<{ address: string; functionName: string; args: [string] }>; blockNumber: bigint; allowFailure: boolean }) => {
    if (fail) throw new Error('rpc')
    expect(allowFailure).toBe(false)
    expect(blockNumber).toBe(777n)
    return contracts.map((c) => {
      expect(c.address).toBe(getMultiVaultAddressFromChainId(chainId))
      if (c.functionName === 'isTermCreated') return c.args[0].toLowerCase() in held
      expect(c.functionName).toBe('atom')
      return stringToHex(held[c.args[0].toLowerCase()])
    })
  })
  return { chain: { id: chainId }, multicall, getBlockNumber: async () => 777n } as unknown as PublicClient
}

describe('the reads', () => {
  const trusts = entryOf('trusts')
  const skilled = entryOf(CORE_PREDICATE_KEY)
  it('each id is asked of that network\'s MultiVault at one block: exists or not, and its data', async () => {
    const got = await readAtomsOnChain(chainClient(1155, { [trusts.expectedId]: trusts.payload.data }), [trusts.expectedId, skilled.expectedId])
    expect(got.block).toBe(777n)
    expect(got.atoms).toEqual({ [trusts.expectedId]: { created: true, data: trusts.payload.data }, [skilled.expectedId]: { created: false, data: null } })
  })
  it('a network: the contract\'s answers with the block and the time, and the indexer\'s atoms by label', async () => {
    const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe('https://mainnet.intuition.sh/v1/graphql')
      expect(JSON.parse(String(init.body)).variables.labels).toEqual(WORKSHOP_LABELS)
      return new Response(JSON.stringify({ data: { atoms: [{ term_id: '0x1', label: 'trusts', data: 'ipfs://x', created_at: '2025-11-01T00:00:00+00:00' }, { term_id: '0x2', label: 'trusts', data: null, created_at: null }, { label: 'no id' }] } }))
    }) as unknown as typeof fetch
    const read = await readNetwork('mainnet', chainClient(1155, { [trusts.expectedId]: trusts.payload.data }), fetchImpl)
    if (read.status !== 'read') throw new Error('not read')
    expect(read.chainId).toBe(1155)
    expect(read.multiVault).toBe(getMultiVaultAddressFromChainId(1155))
    expect(read.block).toBe('777')
    expect(Number.isNaN(Date.parse(read.readAt))).toBe(false)
    expect(Object.keys(read.atoms)).toHaveLength(WORKSHOP_ENTRIES.length)
    expect(heldOn(trusts, read)).toBe(true)
    expect(heldOn(skilled, read)).toBe(false)
    expect(read.labels).toEqual({ trusts: [{ termId: '0x1', label: 'trusts', data: 'ipfs://x', createdAt: '2025-11-01T00:00:00+00:00' }, { termId: '0x2', label: 'trusts', data: null, createdAt: null }] })
  })
  it('the indexer failing leaves the contract\'s answers; the contract failing is "unread", never "missing"', async () => {
    for (const bad of [async () => new Response('nope', { status: 502 }), async () => new Response(JSON.stringify({ errors: [{ message: 'timeout' }] })), async () => { throw new Error('net') }]) {
      expect(await readLabelAtoms('testnet', bad as unknown as typeof fetch)).toBeNull()
    }
    const noIndexer = await readNetwork('testnet', chainClient(13579, { [trusts.expectedId]: trusts.payload.data }), (async () => { throw new Error('net') }) as unknown as typeof fetch)
    expect(noIndexer.status === 'read' && noIndexer.labels === null && heldOn(trusts, noIndexer) === true).toBe(true)
    const noChain = await readNetwork('testnet', chainClient(13579, {}, true), (async () => new Response(JSON.stringify({ data: { atoms: [] } }))) as unknown as typeof fetch)
    expect(noChain).toEqual({ status: 'unread', network: 'testnet', chainId: 13579, error: 'not_read' })
    expect(heldOn(trusts, noChain)).toBeNull()
  })
  it('the read and its route hold no wallet and send nothing; a status never comes from the indexer', () => {
    for (const f of ['lib/predicate-workshop-data.ts', 'app/api/admin/predicates/route.ts', 'lib/predicate-workshop.ts']) {
      expect(code(f), f).not.toMatch(/writeContract|sendTransaction|walletClient|privateKey|createWalletClient/)
    }
    const lib = code('lib/predicate-workshop.ts')
    expect(lib.slice(lib.indexOf('export function heldOn')).split('\n}\n')[0]).not.toMatch(/labels/)
  })
})

describe('creating: the pin, the simulation, the two rails', () => {
  const later = entryOf('agentDelegatedTo')
  it('only the derived address is a pin that matches', () => {
    expect(workshopPinOf(later, { success: true, data: { uri: later.payload.data } }, true)).toEqual({ status: 'match' })
    expect(workshopPinOf(later, { success: true, data: { uri: 'ipfs://bafyother' } }, true)).toEqual({ status: 'mismatch', uri: 'ipfs://bafyother' })
    expect(workshopPinOf(later, { success: false, error: 'pin_not_configured' }, false)).toEqual({ status: 'error', error: 'pin_not_configured' })
    expect(workshopPinOf(later, { success: true, data: { uri: later.payload.data } }, false).status).toBe('error')
    expect(rowOf(later)).toEqual({ address: 'delegated to', atomUri: later.payload.data, atomId: later.expectedId })
  })
  it('the pin route takes an entry\'s key and nothing else, and only an entry that is a new document', () => {
    const route = code('app/api/admin/predicates/pin/route.ts')
    expect(route).toMatch(/const entry = workshopEntry\(body\?\.key\)\s+if \(!entry \|\| entry\.payload\.kind !== 'document'\) return json\(\{ success: false, error: 'not_a_document_entry' \}, 400\)/)
    expect(route).not.toMatch(/writeContract|sendTransaction|createAtom|wagmi|privateKey|process\.env/)
  })
  it('a predicate\'s document is pinned as its own bytes, and only the derived address is "pinned"', async () => {
    if (later.payload.kind !== 'document') throw new Error('not a document')
    const sent: string[] = []
    const pinata = (cid: string) => (async (_url: string, init: RequestInit) => {
      sent.push(await ((init.body as FormData).get('file') as Blob).text())
      return new Response(JSON.stringify({ data: { cid } }), { status: 200 })
    })
    const env = { PINATA_JWT: 'x' }
    const ok = await pinThingDocument(later.payload.thing, later.payload.data, 'predicate delegated to', env, pinata(later.payload.data.slice('ipfs://'.length)))
    expect(ok).toMatchObject({ status: 'pinned', uri: later.payload.data, via: 'pinata' })
    expect(sent[0]).toBe(documentOf(later))
    expect(await pinThingDocument(later.payload.thing, later.payload.data, 'n', env, pinata('bafyother'))).toMatchObject({ status: 'mismatch' })
    // An address that is not the document's own: nothing is uploaded at all.
    sent.length = 0
    expect(await pinThingDocument(later.payload.thing, 'ipfs://bafkreinotthisone', 'n', env, pinata('x'))).toMatchObject({ status: 'unavailable' })
    expect(sent).toEqual([])
    expect(await pinThingDocument(later.payload.thing, later.payload.data, 'n', {})).toEqual({ status: 'unavailable', why: 'not-configured' })
    // A sponsor pins tools from their URL: it is never asked for a predicate.
    const asked = vi.fn(async () => new Response('{}'))
    await pinThingDocument(later.payload.thing, later.payload.data, 'n', { ITEM_PIN_SPONSOR_URL: 'https://sponsor.example' }, asked as never)
    expect(asked).not.toHaveBeenCalled()
  })

  const COST = 100_000_000_001_000_000n
  const MAINNET_MV = getMultiVaultAddressFromChainId(1155)
  function simClient(created: 'expected' | 'other' | 'revert', shares = 0n) {
    const request = vi.fn(async ({ method, params }: { method: string; params: [{ blockStateCalls: Array<{ calls: Array<{ to: string; data: `0x${string}`; value: string }> }> }] }) => {
      expect(method).toBe('eth_simulateV1')
      return [{
        calls: params[0].blockStateCalls[0].calls.map((c, i) => {
          expect(c.to).toBe(MAINNET_MV)
          const d = decodeFunctionData({ abi: MV, data: c.data })
          if (i === 0) {
            expect(d.functionName).toBe('createAtoms')
            expect(d.args).toEqual([[stringToHex(later.payload.data)], [COST]])
            expect(BigInt(c.value)).toBe(COST)
            if (created === 'revert') return { status: '0x0', returnData: '0x', error: { data: '0x' } }
            return { status: '0x1', returnData: encodeFunctionResult({ abi: MV, functionName: 'createAtoms', result: [created === 'expected' ? later.expectedId : `0x${'9'.repeat(64)}`] }) }
          }
          expect(d.functionName).toBe('getShares')
          return { status: '0x1', returnData: encodeFunctionResult({ abi: MV, functionName: 'getShares', result: i === 1 ? shares : 0n }) }
        }),
      }]
    })
    const readContract = vi.fn(async ({ address, functionName }: { address: string; functionName: string }) => {
      expect(address).toBe(MAINNET_MV)
      expect(functionName).toBe('getAtomCost')
      return COST
    })
    return { chain: { id: 1155 }, request, readContract, getBlockNumber: async () => 12_640_000n } as unknown as PublicClient
  }
  it('mainnet: straight on the MultiVault with exactly the creation cost; the total is the contract\'s, the creator holds nothing', async () => {
    expect(await simulateDirectAtom(simClient('expected'), ACCOUNT, rowOf(later))).toEqual({ ok: true, count: 1, atomCostWei: COST, totalWei: COST, creatorSharesAfter: 0n, gas: ITEM_ATOM_GAS, blockNumber: 12_640_000n })
    expect(await simulateDirectAtom(simClient('expected', 5n), ACCOUNT, rowOf(later))).toMatchObject({ ok: true, creatorSharesAfter: 5n })
    expect(await simulateDirectAtom(simClient('other'), ACCOUNT, rowOf(later))).toEqual({ ok: false, error: 'another_atom_id' })
    expect((await simulateDirectAtom(simClient('revert'), ACCOUNT, rowOf(later))).ok).toBe(false)
    const dead = { chain: { id: 1155 }, readContract: async () => { throw new Error('rpc down') }, getBlockNumber: async () => 1n } as unknown as PublicClient
    expect(await simulateDirectAtom(dead, ACCOUNT, rowOf(later))).toEqual({ ok: false, error: 'rpc down' })
  })
  it('the mainnet write: one call to the MultiVault, the cost as its value, explicit gas, and only with the wallet on that chain', async () => {
    const call = directAtomCall(MAINNET_MV, later.payload.data, COST)
    expect(call).toMatchObject({ to: MAINNET_MV, fn: 'createAtoms', value: COST })
    expect(call.to).not.toBe(FEE_PROXY_ADDRESS)
    const writeContract = vi.fn(async () => `0x${'ab'.repeat(32)}`)
    const publicClient = { chain: intuitionMainnet, waitForTransactionReceipt: async () => ({ status: 'success' }) } as unknown as PublicClient
    const wallet = (chainId: number, answers = chainId) => ({ account: { address: ACCOUNT }, chain: { id: chainId }, getChainId: async () => answers, writeContract }) as unknown as WalletClient
    await expect(createUndepositedAtomDirect({ walletClient: wallet(13579), publicClient, address: MAINNET_MV }, later.payload.data, COST)).rejects.toThrow('another network')
    // The chain id is read from the wallet again before anything is sent.
    await expect(createUndepositedAtomDirect({ walletClient: wallet(1155, 13579), publicClient, address: MAINNET_MV }, later.payload.data, COST)).rejects.toThrow('another network')
    expect(writeContract).not.toHaveBeenCalled()
    await createUndepositedAtomDirect({ walletClient: wallet(1155), publicClient, address: MAINNET_MV }, later.payload.data, COST)
    expect(writeContract).toHaveBeenCalledTimes(1)
    expect(writeContract.mock.calls[0]).toEqual([expect.objectContaining({ address: MAINNET_MV, functionName: 'createAtoms', args: [[stringToHex(later.payload.data)], [COST]], value: COST, gas: ITEM_ATOM_GAS, chain: intuitionMainnet })])
  })
  it('the page: no sign button for a wallet on another chain, a confirm before mainnet\'s wallet window, the faucet on testnet only', () => {
    const panel = code('components/admin/PredicateCreate.tsx')
    // The button is drawn only in the branch after `!onThisChain`, and `onThisChain` is the wallet's own chain id.
    expect(panel).toMatch(/const onThisChain = isConnected && chainId === facts\.chainId/)
    expect(panel.indexOf('data-testid="workshop-wrong-chain"')).toBeLessThan(panel.indexOf('data-testid="workshop-sign"'))
    expect(panel).toMatch(/\) : !onThisChain \? \(/)
    expect(panel).toMatch(/onClick=\{network === 'mainnet' \? \(\) => setConfirming\(true\) : sign\}/)
    expect(panel).toMatch(/const faucet = network === 'testnet' \? faucetFor\(facts\.chainId\) : null/)
    expect(panel).toMatch(/enough\.status !== 'enough' \|\| !onThisChain\) return/)
    expect(WORKSHOP_COPY.sign('Intuition mainnet', 1155)).toBe('Sign on Intuition mainnet (chain 1155): create 1 atom')
    expect(WORKSHOP_COPY.confirm('delegated to', '0.100000000001')).toBe('You are about to create “delegated to” on Intuition mainnet (chain 1155). It costs 0.100000000001 TRUST plus gas, paid from your wallet. An atom cannot be changed or removed.')
    expect(WORKSHOP_COPY.wrongChainMainnet('Intuition Testnet', 13579)).toBe('Your wallet is on Intuition Testnet (chain 13579). The sign button appears when it is on Intuition mainnet (chain 1155).')
  })
})
