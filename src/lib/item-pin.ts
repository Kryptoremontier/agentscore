/**
 * Pinning a new item's document (Etap 10b) — server only.
 *
 * An item's atom is `ipfs://<cid>` of a document that is a pure function of its address
 * (lib/item-address.ts). The atom can be created without the document being anywhere; Intuition's
 * indexer then cannot read it and labels the atom `Unknown`. So before the first person signs, the
 * exact bytes are pinned — and the URI the service answers with must be the derived one. A service
 * that answers with any other URI pinned other bytes: that is a mismatch, and nothing is created.
 *
 * The document is always derived here from the address; no caller ever sends bytes. Where it is
 * pinned is configuration, tried in this order (the first that pins the right bytes wins):
 *
 *   ITEM_PIN_SPONSOR_URL     an ARP-compatible sponsoring service: POST <url>/pin-tool { url } → { uri }
 *   INTUITION_PIN_API_KEY    Intuition's pin API (`pinThing`), a partner key
 *                            (INTUITION_PIN_API_URL, INTUITION_PIN_API_KEY_HEADER optional)
 *   PINATA_JWT               Pinata (Etap 12d, below): a CAR file holding the one raw block, then,
 *                            only if that did not pin it, a plain file with `cid_version` v1
 *
 * None configured, or none answering → `unavailable`: the dialog says so, and nothing is signed.
 * These are fixed hosts from our own configuration — never an address a person typed.
 */

import { thingUriOfDigest, toolThing, toolThingDocument, type ItemAddress } from './item-address'
import { rawBlockCar } from './item-car'

export type PinAnswer =
  | { status: 'pinned'; uri: string; via: PinBackend; method: PinMethod }
  /** A service pinned something, under another URI: other bytes. */
  | { status: 'mismatch'; uri: string; expected: string; via: PinBackend; method: PinMethod }
  | { status: 'unavailable'; why: 'not-configured' | 'failed'; tried?: PinAttempt[] }

export type PinBackend = 'sponsor' | 'intuition' | 'pinata'
/** How a backend was asked to pin. Pinata has two ways, tried in this order. */
export type PinMethod = 'pin-tool' | 'pinThing' | 'car' | 'file-v1'
/** One request that pinned nothing: the HTTP status it answered with (0 = no answer), never its body. */
export interface PinAttempt { via: PinBackend; method: PinMethod; http: number }

type Env = Record<string, string | undefined>
type FetchLike = (url: string, init: RequestInit) => Promise<Response>

const TIMEOUT_MS = 20_000
const INTUITION_PIN_URL = 'https://pin.intuition.systems/v1/graphql'
/**
 * Pinata's upload endpoint (docs.pinata.cloud/files/uploading-files, read 2026-12-13 from the
 * documentation's source, github.com/PinataCloud/docs at 9614bf1). The older
 * `api.pinata.cloud/pinning/pinFileToIPFS` wrapped this document in a UnixFS node even with
 * `cidVersion: 1` (production, 2026-12-13: `bafybei…` for a derived `bafkrei…`), so it is not used.
 *
 *   car       "Upload by CAR File": `car=true`, `network=public`, the file a CAR with a single root.
 *             The block arrives with its CID, so nothing is re-hashed. Pinata's requirements: a paid
 *             plan, the public network, one root CID.
 *   file-v1   "CID Version": `cid_version=v1` imports with raw leaves, "matching
 *             `ipfs add --cid-version=1`", where a file of one chunk is one raw block.
 *
 * Whichever answers, its CID is compared with the derived one; no method is trusted to be right.
 */
const PINATA_URL = 'https://uploads.pinata.cloud/v3/files'
const PINATA_METHODS = ['car', 'file-v1'] as const
const PIN_THING = `mutation pinThing($name: String!, $description: String, $image: String, $url: String) {
  pinThing(thing: { name: $name, description: $description, image: $image, url: $url }) { uri }
}`

/** The backends this environment configures, in the order they are tried. */
export function pinBackends(env: Env = process.env): PinBackend[] {
  return [
    ...(env.ITEM_PIN_SPONSOR_URL ? ['sponsor' as const] : []),
    ...(env.INTUITION_PIN_API_KEY ? ['intuition' as const] : []),
    ...(env.PINATA_JWT ? ['pinata' as const] : []),
  ]
}

async function post(fetchImpl: FetchLike, url: string, init: Omit<RequestInit, 'method' | 'signal'>): Promise<unknown | null> {
  try {
    const res = await fetchImpl(url, { ...init, method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

interface Pinned { uri: string | null; method: PinMethod; http: number }

/** One upload to Pinata. The answer's CID as a URI, or null with the HTTP status (0 = no answer). */
async function pinataUpload(method: (typeof PINATA_METHODS)[number], document: string, name: string, jwt: string, fetchImpl: FetchLike): Promise<Pinned> {
  const bytes = new TextEncoder().encode(document)
  const form = new FormData()
  if (method === 'car') {
    form.append('file', new Blob([rawBlockCar(bytes).car as BlobPart], { type: 'application/vnd.ipld.car' }), 'thing.car')
    form.append('car', 'true')
  } else {
    form.append('file', new Blob([bytes as BlobPart], { type: 'application/json' }), 'thing.json')
    form.append('cid_version', 'v1')
  }
  form.append('network', 'public')
  form.append('name', name)
  try {
    const res = await fetchImpl(PINATA_URL, { method: 'POST', headers: { authorization: `Bearer ${jwt}` }, body: form, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
    const http = typeof res.status === 'number' ? res.status : 0
    if (!res.ok) return { uri: null, method, http }
    const body = await res.json() as { data?: { cid?: unknown } | null } | null
    const cid = body?.data?.cid
    return { uri: typeof cid === 'string' && cid.length > 0 ? `ipfs://${cid}` : null, method, http }
  } catch {
    return { uri: null, method, http: 0 }
  }
}

/** What one backend pinned the item's document under, one entry per request it was sent. */
async function pinVia(backend: PinBackend, item: Pick<ItemAddress, 'url' | 'address' | 'atomUri'>, env: Env, fetchImpl: FetchLike): Promise<Pinned[]> {
  if (backend === 'sponsor') {
    const body = await post(fetchImpl, `${env.ITEM_PIN_SPONSOR_URL!.replace(/\/+$/, '')}/pin-tool`, {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: item.url }),
    }) as { uri?: unknown } | null
    return [{ uri: typeof body?.uri === 'string' ? body.uri : null, method: 'pin-tool', http: 0 }]
  }
  if (backend === 'intuition') {
    const thing = toolThing(item.url)
    const body = await post(fetchImpl, env.INTUITION_PIN_API_URL || INTUITION_PIN_URL, {
      headers: { 'content-type': 'application/json', [env.INTUITION_PIN_API_KEY_HEADER || 'x-api-key']: env.INTUITION_PIN_API_KEY! },
      body: JSON.stringify({ query: PIN_THING, variables: thing }),
    }) as { data?: { pinThing?: { uri?: unknown } | null } } | null
    const uri = body?.data?.pinThing?.uri
    return [{ uri: typeof uri === 'string' ? uri : null, method: 'pinThing', http: 0 }]
  }
  // Pinata. The CAR's root is computed here from the bytes; were it ever not the derived URI, the
  // bytes are not the recipe's and nothing is uploaded at all.
  const document = toolThingDocument(item.url)
  if (thingUriOfDigest(rawBlockCar(new TextEncoder().encode(document)).digest) !== item.atomUri) return []
  const answers: Pinned[] = []
  for (const method of PINATA_METHODS) {
    const answer = await pinataUpload(method, document, item.address.slice(0, 200), env.PINATA_JWT!, fetchImpl)
    answers.push(answer)
    if (answer.uri === item.atomUri) break
  }
  return answers
}

/** Pin the item's document. `pinned` only when a service answered with the derived URI. */
export async function pinItemDocument(
  item: Pick<ItemAddress, 'url' | 'address' | 'atomUri'>,
  env: Env = process.env,
  fetchImpl: FetchLike = fetch,
): Promise<PinAnswer> {
  const backends = pinBackends(env)
  if (backends.length === 0) return { status: 'unavailable', why: 'not-configured' }
  let mismatch: Extract<PinAnswer, { status: 'mismatch' }> | null = null
  const tried: PinAttempt[] = []
  for (const via of backends) {
    for (const { uri, method, http } of await pinVia(via, item, env, fetchImpl)) {
      if (uri === item.atomUri) return { status: 'pinned', uri, via, method }
      if (uri !== null) mismatch ??= { status: 'mismatch', uri, expected: item.atomUri, via, method }
      else tried.push({ via, method, http })
    }
  }
  return mismatch ?? { status: 'unavailable', why: 'failed', tried }
}
