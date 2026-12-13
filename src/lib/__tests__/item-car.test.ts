import { describe, expect, it } from 'vitest'
import { CarReader } from '@ipld/car'
import { rawBlockCar } from '../item-car'
import { itemOfAddress, thingUriOfDigest, toolThingDocument } from '../item-address'
import { pinItemDocument, type PinMethod } from '../item-pin'
import { PIN_METHOD_WORDS, pinTestLine } from '../admin-setup'
import { testPinning } from '../admin-setup-data'
import { SEED_ENTRIES } from '../seed-items'

/**
 * Etap 12d: what Pinata is sent is a CAR file whose single root is the derived CID.
 *
 * The seven vectors are the real atoms ARP created on testnet 13579 (the same seven as
 * item-address.test.ts, read from the indexer on 2026-12-06). The CAR is read back with `@ipld/car`,
 * the IPLD team's own reader, so the bytes written by hand in lib/item-car.ts are held to the format
 * by a second implementation.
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

describe('the CAR file (lib/item-car.ts)', () => {
  it("its single root is the derived CID, for the 7 atoms ARP created", async () => {
    expect(VECTORS).toHaveLength(7)
    for (const v of VECTORS) {
      const data = bytesOf(v.address)
      const { car, digest, cid } = rawBlockCar(data)
      expect(thingUriOfDigest(digest), v.address).toBe(v.uri)

      const reader = await CarReader.fromBytes(car)
      expect(reader.version).toBe(1)
      const roots = await reader.getRoots()
      expect(roots).toHaveLength(1)
      expect(`ipfs://${roots[0].toString()}`, v.address).toBe(v.uri)
      expect(roots[0].version).toBe(1)
      expect(roots[0].code).toBe(0x55) // raw
      expect(roots[0].multihash.code).toBe(0x12) // sha2-256
      expect(Array.from(roots[0].bytes)).toEqual(Array.from(cid))

      // One block, the document's own bytes, under that CID: nothing wrapped around it.
      const blocks = []
      for await (const block of reader.blocks()) blocks.push(block)
      expect(blocks).toHaveLength(1)
      expect(blocks[0].cid.equals(roots[0])).toBe(true)
      expect(new TextDecoder().decode(blocks[0].bytes)).toBe(toolThingDocument(v.address))
    }
  })

  it('is the same bytes every time, and the two sections are length-prefixed as CARv1 says', () => {
    const data = bytesOf('github.com/intuition-box/ARP')
    const { car, cid } = rawBlockCar(data)
    expect(Array.from(rawBlockCar(data).car)).toEqual(Array.from(car))
    expect(car[0]).toBe(58) // the header's length: always 58 bytes with one 36-byte root
    expect(car.length).toBe(1 + 58 + 2 + cid.length + data.length) // this document's section length takes a 2-byte varint
    expect(Array.from(car.slice(car.length - data.length))).toEqual(Array.from(data))
  })

  it('a document that is not ASCII, and one long enough for a 3-byte length, still read back whole', async () => {
    for (const data of [new TextEncoder().encode('{"name":"zażółć gęślą jaźń ✓"}'), new Uint8Array(20_000).fill(0x61), new Uint8Array(0)]) {
      const reader = await CarReader.fromBytes(rawBlockCar(data).car)
      const [root] = await reader.getRoots()
      const block = await reader.get(root)
      expect(Array.from(block!.bytes)).toEqual(Array.from(data))
    }
  })
})

describe('Pinata is sent the CAR first (lib/item-pin.ts)', () => {
  it('the upload: the v3 endpoint, car=true, the public network, and a file that is the CAR of the derived CID', async () => {
    const { sent, fetchImpl } = pinata(() => ({ body: { data: { cid: ITEM.atomUri.slice(7) } } }))
    expect(await pinItemDocument(item, { PINATA_JWT: 'j' }, fetchImpl)).toEqual({ status: 'pinned', uri: ITEM.atomUri, via: 'pinata', method: 'car' })
    expect(sent).toHaveLength(1) // pinned: the second method is never asked
    expect(sent[0].url).toBe('https://uploads.pinata.cloud/v3/files')
    expect(sent[0].auth).toBe('Bearer j')
    expect(sent[0].fields).toEqual({ car: 'true', network: 'public', name: ITEM.address })
    expect(sent[0].fileType).toBe('application/vnd.ipld.car')
    const [root] = await (await CarReader.fromBytes(sent[0].file)).getRoots()
    expect(`ipfs://${root.toString()}`).toBe(ITEM.atomUri)
  })

  it('a Pinata that answers with a different CID is refused: mismatch, never "pinned"', async () => {
    const { sent, fetchImpl } = pinata(() => ({ body: { data: { cid: WRAPPED } } }))
    const got = await pinItemDocument(item, { PINATA_JWT: 'j' }, fetchImpl)
    expect(got).toEqual({ status: 'mismatch', uri: `ipfs://${WRAPPED}`, expected: ITEM.atomUri, via: 'pinata', method: 'car' })
    expect(sent.map((s) => s.fields.car ?? s.fields.cid_version)).toEqual(['true', 'v1']) // both were asked; neither pinned the derived CID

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

  it('the CAR refused (a plan without CAR uploads): the plain file with cid_version v1 is sent, and its CID is compared the same way', async () => {
    const answer = (cid: string) => (s: Sent) => (s.fields.car ? { status: 403, body: { error: 'paid plan required' } } : { body: { data: { cid } } })
    const ok = pinata(answer(ITEM.atomUri.slice(7)))
    expect(await pinItemDocument(item, { PINATA_JWT: 'j' }, ok.fetchImpl)).toEqual({ status: 'pinned', uri: ITEM.atomUri, via: 'pinata', method: 'file-v1' })
    expect(ok.sent[1].fields).toEqual({ cid_version: 'v1', network: 'public', name: ITEM.address })
    expect(new TextDecoder().decode(ok.sent[1].file)).toBe(toolThingDocument(ITEM.url)) // the document's own bytes

    const wrapped = pinata(answer(WRAPPED))
    expect(await pinItemDocument(item, { PINATA_JWT: 'j' }, wrapped.fetchImpl)).toEqual({ status: 'mismatch', uri: `ipfs://${WRAPPED}`, expected: ITEM.atomUri, via: 'pinata', method: 'file-v1' })
  })

  it('nothing pinned: each request and its HTTP status, and never the body', async () => {
    const { fetchImpl } = pinata((s) => ({ status: s.fields.car ? 403 : 401, body: { error: 'SECRET-BODY' } }))
    const got = await pinItemDocument(item, { PINATA_JWT: 'j' }, fetchImpl)
    expect(got).toEqual({ status: 'unavailable', why: 'failed', tried: [{ via: 'pinata', method: 'car', http: 403 }, { via: 'pinata', method: 'file-v1', http: 401 }] })
    const tested = await testPinning({ env: { PINATA_JWT: 'j' }, seedAtomIds: async () => new Set<string>(), pin: (i, e) => pinItemDocument(i, e, fetchImpl) })
    const line = pinTestLine(tested)
    expect(line.state).toBe('error')
    expect(line.detail).toContain('Tried: PINATA_JWT with a CAR file holding the one raw block (POST /v3/files, car=true): HTTP 403; PINATA_JWT with a plain file upload with cid_version v1 (POST /v3/files): HTTP 401.')
    expect(JSON.stringify([tested, line])).not.toContain('SECRET-BODY')
  })

  it('an answer with no CID (a CAR still being processed) is not a pin', async () => {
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
    const methods: Record<PinMethod, true> = { 'pin-tool': true, pinThing: true, car: true, 'file-v1': true }
    expect(Object.keys(PIN_METHOD_WORDS).sort()).toEqual(Object.keys(methods).sort())
    for (const method of Object.keys(methods) as PinMethod[]) {
      const line = pinTestLine({ status: 'match', address: ITEM.address, uri: ITEM.atomUri, via: 'PINATA_JWT', method })
      expect(line).toMatchObject({ tone: 'ok', state: 'match' })
      expect(line.detail).toBe(`${ITEM.address}: PINATA_JWT pinned ${ITEM.atomUri}, the derived URI. Method: ${PIN_METHOD_WORDS[method]}.`)
    }
  })

  it('through the real pin code: the CAR, then the file', async () => {
    const seeds = SEED_ENTRIES.filter((s) => s.item.address === ITEM.address)
    expect(seeds).toHaveLength(1)
    const run = (fetchImpl: Parameters<typeof pinItemDocument>[2]) =>
      testPinning({ env: { PINATA_JWT: 'j' }, seedAtomIds: async () => new Set<string>(), pin: (i, e) => pinItemDocument(i, e, fetchImpl), seeds })
    const cid = ITEM.atomUri.slice(7)
    expect(await run(pinata(() => ({ body: { data: { cid } } })).fetchImpl)).toEqual({ status: 'match', address: ITEM.address, uri: ITEM.atomUri, via: 'PINATA_JWT', method: 'car' })
    expect(await run(pinata((s) => (s.fields.car ? { status: 403 } : { body: { data: { cid } } })).fetchImpl)).toMatchObject({ status: 'match', method: 'file-v1' })
  })

  it('a method or an attempt the page does not know prints none of its own words', () => {
    const line = pinTestLine({ status: 'match', address: 'a', uri: 'u', via: 'PINATA_JWT', method: '<b>x</b>' as never })
    expect(line.detail).toBe('a: PINATA_JWT pinned u, the derived URI.')
    const failed = pinTestLine({ status: 'error', error: 'pin-failed', tried: [{ via: 'EVIL' as never, method: 'car', http: 403 }, { via: 'PINATA_JWT', method: 'evil' as never, http: 1 }, { via: 'PINATA_JWT', method: 'car', http: 'x' as never }] })
    expect(failed.detail).toBe('The pin service did not answer with a URI. Tried: PINATA_JWT with a CAR file holding the one raw block (POST /v3/files, car=true): no usable answer.')
  })
})
