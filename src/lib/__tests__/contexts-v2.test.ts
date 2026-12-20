/**
 * Etap 14l — the four new trust contexts as documents: the files of docs/contexts-v2/ are the
 * documents the workshop pinned, their ids are derived, and since Part B the registry names them.
 */
import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { calculateAtomId } from '@0xintuition/sdk'
import { stringToHex } from 'viem'
import { CANONICAL_DOMAINS_REGISTRY, FORMER_CONTEXT_ATOMS } from '../canonical-domains'
import { CONTEXTS_V2, contextV2Document, contextV2Id, contextV2Thing, contextV2Uri } from '../contexts-v2'
import { CONTEXTS_V2_IMAGES } from '../contexts-v2-images'
import { contextsV2Readme } from '../contexts-v2-readme'
import { thingDocument } from '../item-address'
import {
  CORE_ENTRIES, FORMER_CONTEXT_ENTRIES, WORKSHOP_SECTIONS, documentOf, documentShown, imageInDocument, workshopEntry,
} from '../predicate-workshop'

const ROOT = path.join(__dirname, '..', '..', '..')
const DIR = path.join(ROOT, 'docs', 'contexts-v2')
const file = (name: string) => readFileSync(path.join(DIR, name))

/** The first eight's documents as read on mainnet on 2026-12-19 (name, description length, image kind, url). */
const THE_EIGHT_READ = {
  descriptions: [
    'A category for cryptocurrency wallets, DeFi protocols, and blockchain-native applications',
    'A category for AI-powered tools and platforms that assist with software development and coding',
    'A category for tools that enhance personal knowledge management, note-taking, and work productivity',
    'A category for agricultural technology, crop and livestock management, precision farming, and sustainable food production.',
    'A category for energy production, storage, management, and traditional and renewable energy systems.',
    'A category for security, identity verification, harmful content and misinformation detection, and trust and safety systems.',
  ],
  /** The owner's three with an image: a JPEG of this size inside the document. */
  image: { prefix: 'data:image/jpeg;base64,', width: 1024, height: 1024 },
}

/** Width and height of a baseline JPEG: the first SOF0 segment. */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let i = 2
  while (i < bytes.length) {
    const marker = bytes[i + 1]
    const length = bytes.readUInt16BE(i + 2)
    if (marker === 0xc0 || marker === 0xc2) return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) }
    i += 2 + length
  }
  throw new Error('no SOF segment')
}

describe('the four are the four of Etap 14e, under their shown names', () => {
  it('one document per former plain-word context, in the registry\'s order, named by the shown name', () => {
    const four = CANONICAL_DOMAINS_REGISTRY.filter((d) => d.formerNames?.length)
    expect(CONTEXTS_V2.map((c) => c.replaces)).toEqual(four.map((d) => d.formerNames![0]))
    expect(CONTEXTS_V2.map((c) => c.replaces)).toEqual(FORMER_CONTEXT_ATOMS.map((f) => f.word))
    expect(CONTEXTS_V2.map((c) => c.name)).toEqual(four.map((d) => d.label))
    expect(CONTEXTS_V2.map((c) => c.name)).toEqual(['Design / Creative', 'Payments / Commerce', 'Infrastructure / Data', 'Automation / Browser'])
  })
})

describe('the shape of the first eight', () => {
  it('the same keys in the same order, and an empty url', () => {
    for (const c of CONTEXTS_V2) {
      const doc = JSON.parse(contextV2Document(c)) as Record<string, string>
      expect(Object.keys(doc)).toEqual(['@context', '@type', 'description', 'image', 'name', 'url'])
      expect(doc['@context']).toBe('https://schema.org')
      expect(doc['@type']).toBe('Thing')
      expect(doc.name).toBe(c.name)
      expect(doc.url).toBe('')
      expect(contextV2Document(c)).toBe(thingDocument(contextV2Thing(c)))
    }
  })
  it('the description: one sentence in the eight\'s voice, within their lengths', () => {
    const lengths = THE_EIGHT_READ.descriptions.map((d) => d.length)
    for (const c of CONTEXTS_V2) {
      expect(c.description, c.name).toMatch(/^A category for [a-z].*[a-z]\.$/)
      expect(c.description.length, c.name).toBeGreaterThanOrEqual(Math.min(...lengths))
      expect(c.description.length, c.name).toBeLessThanOrEqual(Math.max(...lengths))
      expect(c.description.split('. ').length, c.name).toBe(1)
    }
  })
  it('the image: a 1024 x 1024 JPEG inside the document, as on the three that carry one', () => {
    for (const c of CONTEXTS_V2) {
      const image = CONTEXTS_V2_IMAGES[c.slug]
      expect(image.startsWith(THE_EIGHT_READ.image.prefix), c.slug).toBe(true)
      const bytes = Buffer.from(image.slice(THE_EIGHT_READ.image.prefix.length), 'base64')
      expect([bytes[0], bytes[1]], c.slug).toEqual([0xff, 0xd8])
      expect(jpegSize(bytes), c.slug).toEqual({ width: THE_EIGHT_READ.image.width, height: THE_EIGHT_READ.image.height })
      // The eight's largest document is under 60 KB; a document far larger would not be "their shape".
      expect(contextV2Document(c).length, c.slug).toBeLessThan(60_000)
    }
  })
})

describe('docs/contexts-v2/ is what the workshop pins', () => {
  it('each image file is the image in the document, byte for byte', () => {
    for (const c of CONTEXTS_V2) expect(CONTEXTS_V2_IMAGES[c.slug], c.slug).toBe(`data:image/jpeg;base64,${file(`${c.slug}.jpg`).toString('base64')}`)
  })
  it('each .json file is the exact bytes pinned, and its address is the sha-256 of those bytes', () => {
    for (const c of CONTEXTS_V2) {
      const bytes = file(`${c.slug}.json`)
      expect(bytes.toString('utf8'), c.slug).toBe(contextV2Document(c))
      // CIDv1, raw codec, sha2-256: 0x01 0x55 0x12 0x20 + the digest, base32 lowercase behind "b".
      const cid = Buffer.concat([Buffer.from([0x01, 0x55, 0x12, 0x20]), createHash('sha256').update(bytes).digest()])
      const alphabet = 'abcdefghijklmnopqrstuvwxyz234567'
      let bits = ''
      for (const b of cid) bits += b.toString(2).padStart(8, '0')
      let out = ''
      for (let i = 0; i < bits.length; i += 5) out += alphabet[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]
      expect(contextV2Uri(c), c.slug).toBe(`ipfs://b${out}`)
    }
  })
  it('each id is the contract\'s id for that address, and the README prints the four', () => {
    const readme = file('README.md').toString('utf8')
    expect(readme).toBe(contextsV2Readme())
    for (const c of CONTEXTS_V2) {
      expect(contextV2Id(c)).toBe(calculateAtomId(stringToHex(contextV2Uri(c))))
      expect(readme).toContain(contextV2Id(c))
      expect(readme).toContain(contextV2Uri(c))
    }
    expect(new Set(CONTEXTS_V2.map(contextV2Id)).size).toBe(CONTEXTS_V2.length)
  })
  it('the folder holds those files and nothing else', () => {
    expect(readdirSync(DIR).sort()).toEqual(['README.md', 'draw-images.cjs', ...CONTEXTS_V2.flatMap((c) => [`${c.slug}.jpg`, `${c.slug}.json`])].sort())
  })
})

describe('the workshop lists them with the core, as documents, and the plain words as read only', () => {
  it('the four core rows are the documents: their id, their data, their image', () => {
    for (const c of CONTEXTS_V2) {
      const e = CORE_ENTRIES.find((x) => x.label === c.name)!
      expect(e, c.name).toBeDefined()
      expect(WORKSHOP_SECTIONS[0].keys).toContain(e.key)
      expect(e.role).toBe('context')
      expect(e.replaces).toBe(c.replaces)
      expect(e.shownAs).toBeUndefined()
      expect(e.expectedId).toBe(contextV2Id(c))
      expect(e.payload.data).toBe(contextV2Uri(c))
      expect(e.knownThing).toEqual(contextV2Thing(c))
    }
  })
  it('the plain words are under "In use elsewhere", read only, with their own ids', () => {
    const elsewhere = WORKSHOP_SECTIONS.find((x) => x.id === 'elsewhere')!
    expect(elsewhere.keys).toEqual(FORMER_CONTEXT_ENTRIES.map((e) => e.key))
    expect(FORMER_CONTEXT_ENTRIES.map((e) => [e.label, e.expectedId, e.readOnly])).toEqual(
      FORMER_CONTEXT_ATOMS.map((f) => [f.word, f.termId, true]))
    for (const e of FORMER_CONTEXT_ENTRIES) expect(e.payload).toEqual({ kind: 'word', data: e.label })
  })
  it('the page draws the image from the document itself and the create panel prints the document with the image cut short', () => {
    for (const c of CONTEXTS_V2) {
      const e = CORE_ENTRIES.find((x) => x.label === c.name)!
      const image = imageInDocument(e)!
      expect(image).toBe(CONTEXTS_V2_IMAGES[c.slug])
      // A document still to pin is printed with the image cut short (the create panel).
      const toPin = { ...e, payload: { kind: 'document' as const, data: contextV2Uri(c), thing: contextV2Thing(c) } }
      const shown = documentShown(toPin)!
      expect(shown.length).toBeLessThan(600)
      expect(shown).toContain(`"name":"${e.label}"`)
      expect(shown).toContain(`${image.length.toLocaleString('en-US')} characters`)
    }
    // An entry with a web address for an image: nothing is drawn from it, and its document is printed whole.
    const later = workshopEntry(WORKSHOP_SECTIONS.find((x) => x.id === 'later')!.keys[0])!
    expect(imageInDocument(later)).toBeNull()
    expect(documentShown(later)).toBe(documentOf(later))
    const page = readFileSync(path.join(ROOT, 'src', 'components', 'admin', 'PredicateWorkshop.tsx'), 'utf8')
    expect(page).toMatch(/<img src=\{image\}/)
    expect(page).not.toMatch(/<img src=\{(?!image\})/)
  })
})

describe('Part B: the registry names the documents', () => {
  it('the four contexts are the four atoms, named by their documents; the plain words are former names', () => {
    const four = CANONICAL_DOMAINS_REGISTRY.filter((d) => d.formerNames?.length)
    expect(four.map((d) => [d.label, d.onChainLabel, d.payload, d.termId, d.formerNames])).toEqual(
      CONTEXTS_V2.map((c) => [c.name, c.name, contextV2Uri(c), contextV2Id(c), [c.replaces]]))
    const ids = new Set(CANONICAL_DOMAINS_REGISTRY.map((d) => d.termId.toLowerCase()))
    for (const f of FORMER_CONTEXT_ATOMS) expect(ids.has(f.termId.toLowerCase())).toBe(false)
  })
  it('only the workshop and the document\'s own files import the documents: no rule, gate, service or screen for people', () => {
    const SRC = path.join(ROOT, 'src')
    const allowed = new Set([
      'lib/contexts-v2.ts', 'lib/contexts-v2-readme.ts', 'lib/predicate-workshop.ts',
      'lib/__tests__/contexts-v2.test.ts',
    ])
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
      const p = path.join(dir, n)
      return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : []
    })
    const importers = walk(SRC).filter((p) => /from '(\.\.?\/|@\/lib\/)(?:\.\.\/)*contexts-v2(-images|-readme)?'/.test(readFileSync(p, 'utf8'))).map((p) => path.relative(SRC, p))
    for (const p of importers) expect(allowed.has(p), p).toBe(true)
    expect(importers).toContain('lib/predicate-workshop.ts')
  })
})
