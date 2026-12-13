/**
 * A CAR file that holds one raw block (Etap 12d) — server only, pure apart from the hash.
 *
 * An item's atom is `ipfs://<cid>` where the CID is CIDv1, raw codec, sha2-256 of the document's
 * bytes (lib/item-address.ts, ARP's recipe). A pinning service that imports a file its own way may
 * wrap those bytes in a UnixFS node and answer with another CID. A CAR (Content Addressable
 * aRchive, https://ipld.io/specs/transport/car/carv1/) carries the block itself with its CID, so
 * the service stores exactly that block under exactly that CID.
 *
 * CARv1 with one root and one block is two length-prefixed sections:
 *
 *   varint(len(header)) ‖ header      header = dag-cbor { roots: [CID], version: 1 }
 *   varint(len(cid ‖ data)) ‖ cid ‖ data
 *
 * With one 36-byte root the header is always the same 58 bytes around the CID, so it is written
 * out here rather than built with a CBOR library. A test reads every CAR made here back with
 * `@ipld/car` (the IPLD team's reader, a dev dependency) and holds the root to the derived CID for
 * the real ARP atoms.
 */

import { createHash } from 'node:crypto'

/** CIDv1 · raw codec · sha2-256 · 32-byte digest: the same four bytes as `thingUriOfDigest`. */
const RAW_SHA256_CID_PREFIX = [0x01, 0x55, 0x12, 0x20] as const

const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0))

/** Unsigned LEB128, the varint CAR sections are prefixed with. */
function varint(value: number): number[] {
  const out: number[] = []
  let rest = value
  while (rest >= 0x80) {
    out.push((rest % 0x80) | 0x80)
    rest = Math.floor(rest / 0x80)
  }
  out.push(rest)
  return out
}

export interface RawBlockCar {
  /** The CAR file's bytes. */
  car: Uint8Array
  /** sha2-256 of the block: what `thingUriOfDigest` turns into the atom's URI. */
  digest: Uint8Array
  /** The root CID's 36 bytes. */
  cid: Uint8Array
}

/** The CARv1 file whose single root is the raw block `data`. */
export function rawBlockCar(data: Uint8Array): RawBlockCar {
  const digest = new Uint8Array(createHash('sha256').update(data).digest())
  const cid = Uint8Array.from([...RAW_SHA256_CID_PREFIX, ...digest])
  // dag-cbor: map(2) · "roots" · array(1) · tag 42 · bytes(37) = 0x00 ‖ cid · "version" · 1.
  // Keys are in dag-cbor's order (shorter first), which is the order every CAR writer emits.
  const header = [
    0xa2,
    0x65, ...ascii('roots'), 0x81, 0xd8, 0x2a, 0x58, cid.length + 1, 0x00, ...cid,
    0x67, ...ascii('version'), 0x01,
  ]
  const car = Uint8Array.from([
    ...varint(header.length), ...header,
    ...varint(cid.length + data.length), ...cid, ...data,
  ])
  return { car, digest, cid }
}
