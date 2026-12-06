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
 *   PINATA_JWT               Pinata, the document uploaded as a file with CID version 1
 *
 * None configured, or none answering → `unavailable`: the dialog says so, and nothing is signed.
 * These are fixed hosts from our own configuration — never an address a person typed.
 */

import { toolThing, toolThingDocument, type ItemAddress } from './item-address'

export type PinAnswer =
  | { status: 'pinned'; uri: string; via: PinBackend }
  /** A service pinned something, under another URI: other bytes. */
  | { status: 'mismatch'; uri: string; expected: string; via: PinBackend }
  | { status: 'unavailable'; why: 'not-configured' | 'failed' }

export type PinBackend = 'sponsor' | 'intuition' | 'pinata'

type Env = Record<string, string | undefined>
type FetchLike = (url: string, init: RequestInit) => Promise<Response>

const TIMEOUT_MS = 20_000
const INTUITION_PIN_URL = 'https://pin.intuition.systems/v1/graphql'
const PINATA_URL = 'https://api.pinata.cloud/pinning/pinFileToIPFS'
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

/** The URI one backend pinned the item's document under; null = it did not answer with one. */
async function pinVia(backend: PinBackend, item: Pick<ItemAddress, 'url' | 'address'>, env: Env, fetchImpl: FetchLike): Promise<string | null> {
  if (backend === 'sponsor') {
    const body = await post(fetchImpl, `${env.ITEM_PIN_SPONSOR_URL!.replace(/\/+$/, '')}/pin-tool`, {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: item.url }),
    }) as { uri?: unknown } | null
    return typeof body?.uri === 'string' ? body.uri : null
  }
  if (backend === 'intuition') {
    const thing = toolThing(item.url)
    const body = await post(fetchImpl, env.INTUITION_PIN_API_URL || INTUITION_PIN_URL, {
      headers: { 'content-type': 'application/json', [env.INTUITION_PIN_API_KEY_HEADER || 'x-api-key']: env.INTUITION_PIN_API_KEY! },
      body: JSON.stringify({ query: PIN_THING, variables: thing }),
    }) as { data?: { pinThing?: { uri?: unknown } | null } } | null
    const uri = body?.data?.pinThing?.uri
    return typeof uri === 'string' ? uri : null
  }
  // Pinata: the document's own bytes as one file. With CID version 1 a file this small is one raw
  // block, so its CID is the recipe's; were Pinata to wrap it, the URI differs and we stop.
  const form = new FormData()
  form.append('file', new Blob([toolThingDocument(item.url)], { type: 'application/json' }), 'thing.json')
  form.append('pinataOptions', JSON.stringify({ cidVersion: 1 }))
  form.append('pinataMetadata', JSON.stringify({ name: item.address.slice(0, 200) }))
  const body = await post(fetchImpl, PINATA_URL, { headers: { authorization: `Bearer ${env.PINATA_JWT!}` }, body: form }) as { IpfsHash?: unknown } | null
  return typeof body?.IpfsHash === 'string' ? `ipfs://${body.IpfsHash}` : null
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
  for (const via of backends) {
    const uri = await pinVia(via, item, env, fetchImpl)
    if (uri === item.atomUri) return { status: 'pinned', uri, via }
    if (uri !== null) mismatch ??= { status: 'mismatch', uri, expected: item.atomUri, via }
  }
  return mismatch ?? { status: 'unavailable', why: 'failed' }
}
