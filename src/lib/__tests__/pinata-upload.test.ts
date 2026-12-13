import { describe, expect, it } from 'vitest'
import { itemOfAddress, thingUri, toolThing, toolThingDocument } from '../item-address'
import { pinItemDocument, type PinMethod } from '../item-pin'
import { PIN_METHOD_WORDS, pinTestLine } from '../admin-setup'
import { testPinning } from '../admin-setup-data'
import { SEED_ENTRIES } from '../seed-items'

/**
 * Etap 12d / 12f: what Pinata is sent is the document's own bytes as a plain file with
 * `cid_version=v1`, and its answer is held to the derived CID. Etap 12f removed the CAR upload that
 * went first (a paid-plan feature that pinned nothing on the owner's plan).
 *
 * The seven vectors are the real atoms ARP created on testnet 13579 (the same seven as
 * item-address.test.ts, read from the indexer on 2026-12-06).
 */
const VECTORS: ReadonlyArray<{ address: string; uri: string }> = [
  { address: 'github.com/intuition-box/ARP', uri: 'ipfs://bafkreiewwuermy3pvwz3jdpmrfemr2qh4j6np3dqbbifu2xv4bngt56pze' },
  { address: 'github.com/SonarSource/sonarqube-mcp-server', uri: 'ipfs://bafkreiauvy35boolvn6gkkr7osxnp72no47uj45bmnvj25mwmzkeauqsya' },
  { address: 'npmjs.com/package/@azure/mcp', uri: 'ipfs://bafkreib7vdpdvb2ub5dy3zia3hzerisidwl5plcjkziczelhyxhivpvahu' },
  { address: 'pypi.org/project/mcp-grafana', uri: 'ipfs://bafkreid4qw6jumhanh6pjnnaky6ylese27urjps6typ4opgwpz73vra7jm' },
  { address: 'hub.docker.com/r/sonarsource/sonarqube-mcp', uri: 'ipfs://bafkreidgj6qmgcrtkggazh55jjgeadycscgrsfykpg722aoac44x4upsia' },
  { address: 'mcp.stripe.com', uri: 'ipfs://bafkreiazg2dshq4k2qqgqgks5c74i7kjlmjzjddcxicg3iuow22k6soqbm' },
  { address: 'mcp.neon.tech/mcp', uri: 'ipfs://bafkreif37ber4a7cwpkh33b6jvpkhi232ujvm74rnet5weh76otttzrgku' },
]
const bytesOf = (address: string) => new TextEncoder().encode(toolThingDocument(address))

const ITEM = itemOfAddress('github.com/modelcontextprotocol/servers')
const item = { url: ITEM.url, address: ITEM.address, atomUri: ITEM.atomUri }
const WRAPPED = 'bafybeidvmsri2mow5bv2e53fft5iv42cfhk53un7ywc3r7bsedgnza2xle' // what pinFileToIPFS answered on production, 2026-12-13

interface Sent { url: string; auth: string | null; fields: Record<string, string>; file: Uint8Array; fileType: string }
/** A Pinata that answers each upload with what `answer` says, and keeps what it was sent. */
function pinata(answer: (sent: Sent) => { status?: number; body?: unknown }) {
  const sent: Sent[] = []
  const fetchImpl = async (url: string, init: RequestInit) => {
    const form = init.body as FormData
    const file = form.get('file') as File
    const fields: Record<string, string> = {}
    form.forEach((value, key) => { if (typeof value === 'string') fields[key] = value })
    const one: Sent = { url, auth: new Headers(init.headers).get('authorization'), fields, file: new Uint8Array(await file.arrayBuffer()), fileType: file.type }
    sent.push(one)
    const { status = 200, body = {} } = answer(one)
    return new Response(JSON.stringify(body), { status })
  }
  return { sent, fetchImpl }
}

describe('Pinata is sent the plain file (lib/item-pin.ts)', () => {
  it('the document of each of the 7 atoms ARP created hashes to its URI (the check before any upload)', () => {
    expect(VECTORS).toHaveLength(7)
    for (const v of VECTORS) expect(thingUri(toolThing(v.address)), v.address).toBe(v.uri)
  })

  it('the upload: the v3 endpoint, cid_version v1, the public network, and the document\'s own bytes; one request, no CAR', async () => {
    const { sent, fetchImpl } = pinata(() => ({ body: { data: { cid: ITEM.atomUri.slice(7) } } }))
    expect(await pinItemDocument(item, { PINATA_JWT: 'j' }, fetchImpl)).toEqual({ status: 'pinned', uri: ITEM.atomUri, via: 'pinata', method: 'file-v1' })
    expect(sent).toHaveLength(1)
    expect(sent[0].url).toBe('https://uploads.pinata.cloud/v3/files')
    expect(sent[0].auth).toBe('Bearer j')
    expect(sent[0].fields).toEqual({ cid_version: 'v1', network: 'public', name: ITEM.address })
    expect(sent[0].fields.car).toBeUndefined()
    expect(sent[0].fileType).toBe('application/json')
    expect(new TextDecoder().decode(sent[0].file)).toBe(toolThingDocument(ITEM.url))
    expect(Array.from(sent[0].file)).toEqual(Array.from(bytesOf(ITEM.url)))
  })

  it('a Pinata that answers with a different CID is refused: mismatch, never "pinned"', async () => {
    const { sent, fetchImpl } = pinata(() => ({ body: { data: { cid: WRAPPED } } }))
    const got = await pinItemDocument(item, { PINATA_JWT: 'j' }, fetchImpl)
    expect(got).toEqual({ status: 'mismatch', uri: `ipfs://${WRAPPED}`, expected: ITEM.atomUri, via: 'pinata', method: 'file-v1' })
    expect(sent.map((s) => s.fields.cid_version)).toEqual(['v1'])

    const tested = await testPinning({ env: { PINATA_JWT: 'j' }, seedAtomIds: async () => new Set<string>(), pin: (i, e) => pinItemDocument(i, e, fetchImpl), seeds: SEED_ENTRIES.filter((s) => s.item.address === ITEM.address) })
    expect(tested).toMatchObject({ status: 'mismatch', address: ITEM.address, uri: `ipfs://${WRAPPED}`, expected: ITEM.atomUri })
    expect(pinTestLine(tested)).toMatchObject({ tone: 'warn', state: 'mismatch' })
    expect(pinTestLine(tested).detail).toContain('New items would be refused.')
  })

  it('a CID that differs in one character, or in letter case, is a mismatch too', async () => {
    const cid = ITEM.atomUri.slice(7)
    for (const other of [cid.slice(0, -1) + (cid.endsWith('a') ? 'b' : 'a'), cid.toUpperCase(), ` ${cid}`]) {
      const got = await pinItemDocument(item, { PINATA_JWT: 'j' }, pinata(() => ({ body: { data: { cid: other } } })).fetchImpl)
      expect(got.status, other).toBe('mismatch')
    }
  })

  it('nothing pinned: each request and its HTTP status, and never the body', async () => {
    const { fetchImpl } = pinata(() => ({ status: 401, body: { error: 'SECRET-BODY' } }))
    const got = await pinItemDocument(item, { PINATA_JWT: 'j' }, fetchImpl)
    expect(got).toEqual({ status: 'unavailable', why: 'failed', tried: [{ via: 'pinata', method: 'file-v1', http: 401 }] })
    const tested = await testPinning({ env: { PINATA_JWT: 'j' }, seedAtomIds: async () => new Set<string>(), pin: (i, e) => pinItemDocument(i, e, fetchImpl) })
    const line = pinTestLine(tested)
    expect(line.state).toBe('error')
    expect(line.detail).toContain('Tried: PINATA_JWT with a plain file upload with cid_version v1 (POST /v3/files): HTTP 401.')
    expect(JSON.stringify([tested, line])).not.toContain('SECRET-BODY')
  })

  it('an answer with no CID is not a pin', async () => {
    for (const body of [{}, { data: null }, { data: { cid: '' } }, { data: { cid: 5 } }]) {
      const got = await pinItemDocument(item, { PINATA_JWT: 'j' }, pinata(() => ({ body })).fetchImpl)
      expect(got.status).toBe('unavailable')
    }
  })

  it('an item whose URI is not the one its document hashes to is never uploaded', async () => {
    const { sent, fetchImpl } = pinata(() => ({ body: { data: { cid: 'x' } } }))
    expect(await pinItemDocument({ ...item, atomUri: `ipfs://${WRAPPED}` }, { PINATA_JWT: 'j' }, fetchImpl)).toEqual({ status: 'unavailable', why: 'failed', tried: [] })
    expect(sent).toHaveLength(0)
  })
})

describe('"Test pinning" says which method pinned it', () => {
  it('every method the pin code can name has words, and the line prints them', async () => {
    const methods: Record<PinMethod, true> = { 'pin-tool': true, pinThing: true, 'file-v1': true }
    expect(Object.keys(PIN_METHOD_WORDS).sort()).toEqual(Object.keys(methods).sort())
    for (const method of Object.keys(methods) as PinMethod[]) {
      const line = pinTestLine({ status: 'match', address: ITEM.address, uri: ITEM.atomUri, via: 'PINATA_JWT', method })
      expect(line).toMatchObject({ tone: 'ok', state: 'match' })
      expect(line.detail).toBe(`${ITEM.address}: PINATA_JWT pinned ${ITEM.atomUri}, the derived URI. Method: ${PIN_METHOD_WORDS[method]}.`)
    }
  })

  it('through the real pin code: the file', async () => {
    const seeds = SEED_ENTRIES.filter((s) => s.item.address === ITEM.address)
    expect(seeds).toHaveLength(1)
    const run = (fetchImpl: Parameters<typeof pinItemDocument>[2]) =>
      testPinning({ env: { PINATA_JWT: 'j' }, seedAtomIds: async () => new Set<string>(), pin: (i, e) => pinItemDocument(i, e, fetchImpl), seeds })
    const cid = ITEM.atomUri.slice(7)
    expect(await run(pinata(() => ({ body: { data: { cid } } })).fetchImpl)).toEqual({ status: 'match', address: ITEM.address, uri: ITEM.atomUri, via: 'PINATA_JWT', method: 'file-v1' })
  })

  it('a method or an attempt the page does not know prints none of its own words', () => {
    const line = pinTestLine({ status: 'match', address: 'a', uri: 'u', via: 'PINATA_JWT', method: '<b>x</b>' as never })
    expect(line.detail).toBe('a: PINATA_JWT pinned u, the derived URI.')
    const failed = pinTestLine({ status: 'error', error: 'pin-failed', tried: [{ via: 'EVIL' as never, method: 'file-v1', http: 403 }, { via: 'PINATA_JWT', method: 'evil' as never, http: 1 }, { via: 'PINATA_JWT', method: 'car' as never, http: 403 }, { via: 'PINATA_JWT', method: 'file-v1', http: 'x' as never }] })
    expect(failed.detail).toBe('The pin service did not answer with a URI. Tried: PINATA_JWT with a plain file upload with cid_version v1 (POST /v3/files): no usable answer.')
  })
})
