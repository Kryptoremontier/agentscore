/**
 * Etap 14l — the four trust contexts of Etap 14e as documents, like the first eight. Pure.
 *
 * WHY. The first eight contexts are pinned Thing documents; the four of Etap 14e are plain words
 * (`design`, `payment`, `infrastructure`, `automation`) shown under a display name. The owner wants
 * the four in the same style, the shown name being the atom's own name. Nobody has spoken in the
 * four (read on both networks on 2026-12-19: no "is skilled in" triple has one of them as its
 * object, so there is no position to move).
 *
 * THE SHAPE, read from the eight's documents on 2026-12-19 (the indexer's `value.thing` on mainnet,
 * six of the eight hashed again to the CID on chain with `thingDocument`):
 *  - `{"@context":"https://schema.org","@type":"Thing","description","image","name","url"}`.
 *  - `name`: the context's name. `description`: one sentence, "A category for …" (89 to 129
 *    characters on seven; Social's is its creator's longer text).
 *  - `image`: three of the eight carry one (Agriculture, Energy, Safety / Identity, the owner's own):
 *    a 1024 x 1024 JPEG, a neon line icon on black, INSIDE the document as a
 *    `data:image/jpeg;base64,` address. Three have an empty image, Social a web address.
 *  - `url`: empty on five; the string "null" on the owner's three (the Portal wrote it). The four
 *    take the empty string, as every new document of the workshop does (`laterThing`).
 *
 * THE IMAGE IS PART OF THE ID. The atom's id is derived from the document's bytes, and the image's
 * bytes are in the document. Nothing is pinned or created until the owner approves the images; a
 * changed image, name or description is another id. The images are the files of docs/contexts-v2/,
 * copied into `contexts-v2-images.ts` by `npm run contexts-v2` (a test holds the two equal).
 *
 * SWITCHED IN ETAP 14l, PART B (2026-12-20): the owner created the four atoms on both networks, and
 * `canonical-domains.ts` names them (their ids and `ipfs://` data typed there, held equal to this
 * file by `contexts-v2.test.ts`, so the registry does not carry the images into every page). The
 * plain words stay names the gate's `area` takes (`formerNames`). Only the workshop imports this file.
 */

import { atomIdOfUri, thingDocument, thingUri, type ToolThing } from './item-address'
import { CONTEXTS_V2_IMAGES } from './contexts-v2-images'

export interface ContextV2 {
  /** The file name in docs/contexts-v2/ (`<slug>.jpg`, `<slug>.json`). */
  slug: keyof typeof CONTEXTS_V2_IMAGES
  /** The plain-word atom's label this document is to replace (the registry's `onChainLabel` today). */
  replaces: string
  /** The shown name: the document's `name`, and the atom's label once it exists. */
  name: string
  description: string
}

/** The four, in the registry's order. */
export const CONTEXTS_V2: readonly ContextV2[] = [
  {
    slug: 'design-creative', replaces: 'design', name: 'Design / Creative',
    description: 'A category for visual and interface design, image, video and audio generation, branding, and creative tools.',
  },
  {
    slug: 'payments-commerce', replaces: 'payment', name: 'Payments / Commerce',
    description: 'A category for payments, checkout, invoicing and billing, online stores, and commerce between people and agents.',
  },
  {
    slug: 'infrastructure-data', replaces: 'infrastructure', name: 'Infrastructure / Data',
    description: 'A category for cloud hosting, deployment, databases, data pipelines and storage, and monitoring systems.',
  },
  {
    slug: 'automation-browser', replaces: 'automation', name: 'Automation / Browser',
    description: 'A category for browser automation, web scraping and testing, and workflows that run steps across apps.',
  },
]

/** The document's four fields. */
export const contextV2Thing = (c: ContextV2): ToolThing => ({ name: c.name, description: c.description, image: CONTEXTS_V2_IMAGES[c.slug], url: '' })
/** The exact bytes pinned. */
export const contextV2Document = (c: ContextV2): string => thingDocument(contextV2Thing(c))
/** `ipfs://<cid>` of those bytes: the atom's data. */
export const contextV2Uri = (c: ContextV2): string => thingUri(contextV2Thing(c))
/** The atom's id on any Intuition network. */
export const contextV2Id = (c: ContextV2): `0x${string}` => atomIdOfUri(contextV2Uri(c))
