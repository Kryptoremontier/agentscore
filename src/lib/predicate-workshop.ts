/**
 * Etap 14k — the predicate workshop (/admin/predicates). Pure: what the page lists, in which
 * section, the atom each entry is, and what a read of the two chains says about it. The reads are
 * lib/predicate-workshop-data.ts (server); creating is lib/predicate-create.ts (browser).
 *
 * ONE ATOM, ONE ID ON BOTH NETWORKS. An atom's id is `keccak256(ATOM_SALT ‖ keccak256(data))`
 * (`atomIdOfUri`): the same data give the same id on testnet and on mainnet. So every entry here
 * has ONE payload and ONE expected id, and a network either holds that exact id or it does not.
 * A status is the contract's answer (`isTermCreated`) and nothing else: an atom that only shares
 * the label is listed as a different atom, never as this one, and nothing typed into a browser
 * decides a status.
 *
 * THE FORMAT THE CANONICAL ATOMS USE (read on both chains on 2026-12-17, block 10,057,287 on
 * testnet and 12,640,728 on mainnet; the page reads it again on every load, `FORMAT_PROBES`):
 *  - `ipfs://<cid>`, the address of a pinned Thing document
 *    `{"@context":"https://schema.org","@type":"Thing","description","image","name","url"}` (keys
 *    sorted, no whitespace; CIDv1, raw codec, sha2-256): trusts, opposes, resolved to, has agent
 *    skill, evaluated by, reported for, same as, the report categories and the first eight trust
 *    contexts. It is the recipe of lib/item-address.ts (`thingDocument`, `thingUri`): 31 of the 34
 *    documents the indexer shows hash to the CID on chain with it (the other three were stored with
 *    whitespace the indexer trims).
 *  - a plain word: `is skilled in`, and the four contexts of Etap 14e until Etap 14l (design,
 *    payment, infrastructure, automation; now documents, the words listed as "In use elsewhere").
 *  - never inline JSON-LD. The page used to compute ids from an inline JSON-LD string
 *    (`buildPredicateJsonLd`); no such id exists on either network.
 * A NEW entry is therefore a pinned Thing document behind its `ipfs://` address (`document`
 * payloads below), the canonical ontology's format.
 */

import { CANONICAL_DOMAINS_REGISTRY, FORMER_CONTEXT_ATOMS, IS_SKILLED_IN } from './canonical-domains'
import { MAINNET_TERM_IDS } from './predicate-mainnet-ids'
import { DEFAULT_PREDICATE_IMAGE, POST_LAUNCH_PREDICATES, PREDICATE_INVENTORY } from './predicate-inventory'
import { atomIdOfUri, thingDocument, thingUri, type ToolThing } from './item-address'
import { CONTEXTS_V2, contextV2Thing } from './contexts-v2'

export type WorkshopNetwork = 'testnet' | 'mainnet'
export const WORKSHOP_NETWORKS: readonly WorkshopNetwork[] = ['testnet', 'mainnet']

/** The two chains, as the page names them. Ids are `@0xintuition/protocol`'s (a test holds them equal). */
export const NETWORK_FACTS: Record<WorkshopNetwork, { chainId: number; name: string; currency: string; explorer: string }> = {
  testnet: { chainId: 13579, name: 'Intuition Testnet', currency: 'tTRUST', explorer: 'https://testnet.explorer.intuition.systems' },
  mainnet: { chainId: 1155, name: 'Intuition mainnet', currency: 'TRUST', explorer: 'https://explorer.intuition.systems' },
}

/** How an atom's data are written. */
export type AtomFormat = 'pinned' | 'word' | 'json' | 'other'

/** The format of data as read from the contract. */
export function formatOfData(data: string): AtomFormat {
  const d = data.trim()
  if (/^ipfs:\/\/\S+$/.test(d)) return 'pinned'
  if (d.startsWith('{') || d.startsWith('[')) return 'json'
  if (/^[\p{L}\p{N}][\p{L}\p{N} /_.-]*$/u.test(d)) return 'word'
  return 'other'
}

export const FORMAT_WORDS: Record<AtomFormat, string> = {
  pinned: 'a pinned Thing document (ipfs://)',
  word: 'a plain word',
  json: 'inline JSON',
  other: 'other data',
}

export type WorkshopPayload =
  /** The atom's data are this word. */
  | { kind: 'word'; data: string }
  /** The atom's data are this `ipfs://` address; its document is already pinned (the atom exists somewhere). */
  | { kind: 'pinned'; data: string }
  /** A new atom: this document is pinned first, and the atom's data are its `ipfs://` address. */
  | { kind: 'document'; data: string; thing: ToolThing }

export type WorkshopRole = 'predicate' | 'context' | 'category' | 'value' | 'tag'

export interface WorkshopEntry {
  /** Stable key (the pin route takes it). */
  key: string
  /** The atom's label on chain. */
  label: string
  /** The name the app shows, when it is not the label (none since Etap 14l: kept for an entry that needs one). */
  shownAs?: string
  /** The document behind a pinned entry, when this app knows it (the four contexts of Etap 14l): its image is drawn from it. */
  knownThing?: ToolThing
  /** Listed to be read, never created from this page (the plain words of "In use elsewhere"). */
  readOnly?: boolean
  role: WorkshopRole
  payload: WorkshopPayload
  /** The id these data give, on any Intuition network. */
  expectedId: `0x${string}`
  /** One line on what it is for. A `document` entry's own description is in its document. */
  about: string
  /** In intuition-box/Ontology's glossary (src/data/glossary-atoms.ts, read 2026-12-17). */
  inGlossary: boolean
  /** Came from AgentScore: in the glossary's AgentScore block, or created by the owner's wallet for Ontology PR #7. */
  fromAgentScore?: 'glossary-block' | 'ontology-pr-7'
  /** Etap 14l: the plain word this context's atom was until then. */
  replaces?: string
  /** Older labels this app wrote on testnet (`hasAgentSkill`): atoms carrying one are listed as different atoms. */
  olderLabels?: readonly string[]
}

export type WorkshopSectionId = 'core' | 'ontology' | 'ours' | 'safety' | 'elsewhere' | 'later'

export interface WorkshopSection {
  id: WorkshopSectionId
  title: string
  about: string
  keys: readonly string[]
}

const entry = (e: Omit<WorkshopEntry, 'expectedId'>): WorkshopEntry => ({ ...e, expectedId: atomIdOfUri(e.payload.data) })
const pinned = (data: string): WorkshopPayload => ({ kind: 'pinned', data })
const word = (data: string): WorkshopPayload => ({ kind: 'word', data })
const payloadOf = (data: string): WorkshopPayload => (formatOfData(data) === 'pinned' ? pinned(data) : word(data))

// ── "The core writes these": the predicate and the object of every Trust and Against ─────────────

export const CORE_PREDICATE_KEY = 'isSkilledIn'
const contextKey = (onChainLabel: string) => `context:${onChainLabel}`

/** `is skilled in` and every trust context of the registry, in the registry's order. Derived, never retyped. */
export const CORE_ENTRIES: readonly WorkshopEntry[] = [
  entry({
    key: CORE_PREDICATE_KEY, label: IS_SKILLED_IN.onChainLabel, role: 'predicate', payload: payloadOf(IS_SKILLED_IN.payload), inGlossary: false,
    about: 'The predicate of every Trust and Against: [agent or tool] is skilled in [trust context].',
  }),
  ...CANONICAL_DOMAINS_REGISTRY.map((d) => {
    const v2 = CONTEXTS_V2.find((c) => c.name === d.label)
    return entry({
      key: contextKey(d.onChainLabel), label: d.onChainLabel, ...(d.label !== d.onChainLabel ? { shownAs: d.label } : {}), role: 'context' as const,
      payload: payloadOf(d.payload), inGlossary: false,
      ...(v2 ? { knownThing: contextV2Thing(v2), replaces: v2.replaces } : {}),
      about: 'A trust context: the object of a Trust or an Against.',
    })
  }),
]

// ── "In use elsewhere (ARP's tree)": the plain words the four contexts were until Etap 14l ─────────

/**
 * Etap 14l: `design`, `payment`, `infrastructure`, `automation`. Still atoms on both networks, used by
 * ARP's tree and tags (`has tag`, `is a sub-domain of`); the core writes nothing on them since the four
 * contexts became documents. Read only: the page shows what each chain holds and offers nothing to create.
 */
export const FORMER_CONTEXT_ENTRIES: readonly WorkshopEntry[] = FORMER_CONTEXT_ATOMS.map((f) => entry({
  key: `former:${f.word}`, label: f.word, role: 'context', inGlossary: false, readOnly: true, payload: word(f.word),
  about: `The plain word that was the trust context “${f.now}” until Etap 14l. ARP’s tree and tags use it; AgentScore writes nothing on it.`,
}))

// ── "In Intuition's ontology": the glossary's atoms this app knows ───────────────────────────────

const olderLabelOf = (key: string): readonly string[] => {
  const p = PREDICATE_INVENTORY.find((e) => e.key === key)
  return p && p.testnet !== p.mainnet ? [p.testnet] : []
}

const ONTOLOGY_ENTRIES: readonly WorkshopEntry[] = [
  entry({ key: 'trusts', label: 'trusts', role: 'predicate', inGlossary: true, payload: pinned('ipfs://bafkreid2o2onild5mob3g3u4k3s3rmf36skphmm6ef6gjcjgrt7vtgylny'), about: 'Subject places trust in object (third-person form).' }),
  entry({ key: 'agentHasSkill', label: 'has agent skill', role: 'predicate', inGlossary: true, fromAgentScore: 'glossary-block', olderLabels: olderLabelOf('agentHasSkill'), payload: pinned('ipfs://bafkreihkofu54aukhh4ewtxg6mzgdqagihr5h2axqqayg5av3nxhviadbi'), about: 'An agent declares a skill: [agent] has agent skill [skill].' }),
  entry({ key: 'personOpposesAgent', label: 'opposes', role: 'predicate', inGlossary: true, fromAgentScore: 'glossary-block', payload: pinned('ipfs://bafkreig2mstrzq6ygxf33it2jsl2nsm7w2ckwdpvpdm7cckx733ymjcmdm'), about: 'Negative attestation against an entity; the counter-signal to trusts.' }),
  entry({ key: 'agentEvaluatedBy', label: 'evaluated by', role: 'predicate', inGlossary: true, fromAgentScore: 'glossary-block', olderLabels: olderLabelOf('agentEvaluatedBy'), payload: pinned('ipfs://bafkreib33hls7dqkbxzhcgqqcmdx2wbbtglqdg3g46cqfchq2voq2vss3a'), about: 'Links a subject to the party that assessed it.' }),
  entry({ key: 'reportedFor', label: 'reported for', role: 'predicate', inGlossary: true, fromAgentScore: 'glossary-block', olderLabels: olderLabelOf('reportedFor'), payload: pinned('ipfs://bafkreidihhrgveckxq3lawbbb5je6hhubii3otalxuzexfu65r4lkuorty'), about: 'Flags an entity for a category of concern; the object atom carries the category.' }),
  entry({ key: 'sameAs', label: 'same as', role: 'predicate', inGlossary: true, fromAgentScore: 'glossary-block', olderLabels: olderLabelOf('sameAs'), payload: pinned('ipfs://bafkreifyxyfpgiwym6g4tpwvfm4vquewogfn6gzbex52qujsnk2rhinmhu'), about: 'Two identifiers of the same underlying entity.' }),
  entry({ key: 'resolvedTo', label: 'resolved to', role: 'predicate', inGlossary: true, fromAgentScore: 'ontology-pr-7', payload: pinned('ipfs://bafkreiet52kroiaznc577d5hagp3ue7mqi5mh7w72bot2j62vw3avhyggm'), about: 'The definitive outcome of a resolved claim.' }),
  entry({ key: 'relatedTo', label: 'related to', role: 'predicate', inGlossary: true, fromAgentScore: 'ontology-pr-7', payload: pinned('ipfs://bafkreiadhgkpbq7xxckfuhetd5kmo7n6hanfiazvzvt7tq2okoregg5wey'), about: 'A weak, neutral association between subject and object.' }),
  entry({ key: 'belongsTo', label: 'belongs to', role: 'predicate', inGlossary: true, fromAgentScore: 'ontology-pr-7', payload: pinned('ipfs://bafkreiaorqrc7jqofh3c2zgu3i24bjrwplagrfhdae3oonoltd5ye2jmi4'), about: 'Membership in a category, collection or group.' }),
  entry({ key: 'trueAtom', label: 'true', role: 'value', inGlossary: true, fromAgentScore: 'ontology-pr-7', payload: pinned('ipfs://bafkreict5rxpezxf25fz7czp3s7g55mqzn5twalkwedzcjzj2xoebnyqee'), about: 'The boolean true value: the object of a resolution.' }),
  entry({ key: 'falseAtom', label: 'false', role: 'value', inGlossary: true, fromAgentScore: 'ontology-pr-7', payload: pinned('ipfs://bafkreiavbklape4dv4cyk27tophseum3qhqrx3wbjg23b2f6bbt66xe6kq'), about: 'The boolean false value: the object of a resolution.' }),
]

// ── "Ours, not yet in the ontology" ──────────────────────────────────────────────────────────────

const OURS_ENTRIES: readonly WorkshopEntry[] = [
  entry({ key: 'evidences', label: 'evidences', role: 'predicate', inGlossary: false, payload: pinned('ipfs://bafkreifbqp25ymckeyf3nrmujostgbyciig2bxl2j7tceoo4wflo3cvu6i'), about: 'A source provides evidence for a claim: [source] evidences [claim].' }),
  entry({ key: 'refutes', label: 'refutes', role: 'predicate', inGlossary: false, payload: pinned('ipfs://bafkreibmcd3voucxspvhehva3ceuflyet63s7ghy5nhcsi2cmquxzyg72a'), about: 'A source provides evidence against a claim: [source] refutes [claim].' }),
  entry({ key: 'inUseByAgentScore', label: 'In Use By AgentScore', role: 'tag', inGlossary: false, payload: pinned('ipfs://bafkreicjcpwsbhutj4yodfh7jqq47sk6kycwppi5avjs4zcjrsgjcufqyu'), about: 'The tag put on the atoms this app uses.' }),
]

/** The contexts added in Etap 14e (documents since Etap 14l): Intuition's glossary does not list them. */
export const NEW_CONTEXT_KEYS: readonly string[] = CANONICAL_DOMAINS_REGISTRY.filter((d) => d.formerNames?.length).map((d) => contextKey(d.onChainLabel))

// ── "Your safety taxonomy": reported for and its categories ──────────────────────────────────────

const category = (key: string, label: string, uri: string, about: string) => entry({ key, label, role: 'category', inGlossary: false, payload: pinned(uri), about })

const SAFETY_ENTRIES: readonly WorkshopEntry[] = [
  category('scam', 'Scam', 'ipfs://bafkreicpu5f3gouam4sntjtyllhdvnjowba7huvvo3dnc3xbjofdoul544', 'Category: fraud in general.'),
  category('spam', 'Spam', 'ipfs://bafkreigqiv7qecronnnwgdedgp7snk5hwc4bxbqvdklrkwhpazvhnskywi', 'Category: low-value or unsolicited content.'),
  category('injection', 'Injection', 'ipfs://bafkreic2hzoaeahywnzehgkwrqirmc4cjkhl4lbnurl3qdbwadb7txzjcy', 'Category: prompt injection, instruction hijack.'),
  category('phishing', 'Phishing', 'ipfs://bafkreige2dhkooe3ru7lemuhk3qvvemsjt3y7gafw5avb4wx3upluvdlga', 'Category: credential or signature theft through a deceptive screen.'),
  category('drainer', 'Drainer', 'ipfs://bafkreifqdgs33xsm5lzps5dtdeplnfb6z6mfiie5fhq6jbxgbdgx77ef7u', 'Category: a wallet-draining contract or approval abuse.'),
  category('honeypot', 'Honeypot', 'ipfs://bafkreieg5hhnxmoiqsinwgbqe4tjrokpb6dl66rmqp4uyzgx6ikyiav6ia', 'Category: a contract that takes deposits and blocks withdrawals.'),
  category('exploit', 'Exploit', 'ipfs://bafkreicziix54prprjezg4bkee75augqox4gi552jyfzz7s7o7l4na6pzy', 'Category: a known vulnerability or active exploit.'),
  category('sybil', 'Sybil', 'ipfs://bafkreigvrgfy76hkotuvzlucjxxnk4pijqix74cdc6657yaxubgimm7ptu', 'Category: coordinated multi-identity manipulation.'),
  entry({ key: 'flaggedAs', label: 'flagged as', role: 'predicate', inGlossary: false, payload: pinned('ipfs://bafkreib6bm5szkemoe43qnx6c4lhu2pefe7hnhbjfniyeo5ickbtal6kwq'), about: 'The soft signal: [subject] flagged as [suspicious or malicious].' }),
  category('suspicious', 'suspicious', 'ipfs://bafkreieewstc4hioibp26ugaklrimvl5ksa25wmuz3rfoybvcfsjcx25xq', 'Soft signal: unverified, worth caution.'),
  category('malicious', 'malicious', 'ipfs://bafkreicwgvqv7yljqx6dwc74b6jw6gdvy45ts4726db3m4at7oan7fpmii', 'Soft signal: believed harmful, vector unknown.'),
]

// ── "For later": the post-launch predicates, their wording unchanged ─────────────────────────────

/**
 * The document a post-launch predicate is pinned as: the inventory's own name, description and
 * image, word for word. `url` is empty, as on the first eight trust contexts (the Portal wrote the
 * string "null" there for the owner's 2026 atoms; an empty string says the same with no quirk).
 */
export function laterThing(p: { mainnet: string; description: string; image?: string }): ToolThing {
  return { name: p.mainnet, description: p.description, image: p.image ?? DEFAULT_PREDICATE_IMAGE, url: '' }
}

const LATER_ENTRIES: readonly WorkshopEntry[] = POST_LAUNCH_PREDICATES.map((p) => {
  const thing = laterThing(p)
  return entry({
    key: p.key, label: p.mainnet, role: 'predicate', inGlossary: false, olderLabels: p.testnet !== p.mainnet ? [p.testnet] : [],
    payload: { kind: 'document', data: thingUri(thing), thing },
    about: p.description.replace(/\n/g, ' '),
  })
})

// ── Everything, by key, and the sections in the page's order ─────────────────────────────────────

export const WORKSHOP_ENTRIES: readonly WorkshopEntry[] = [...CORE_ENTRIES, ...FORMER_CONTEXT_ENTRIES, ...ONTOLOGY_ENTRIES, ...OURS_ENTRIES, ...SAFETY_ENTRIES, ...LATER_ENTRIES]

const BY_KEY = new Map(WORKSHOP_ENTRIES.map((e) => [e.key, e]))
export const workshopEntry = (key: unknown): WorkshopEntry | null => (typeof key === 'string' ? BY_KEY.get(key) ?? null : null)

const keysOf = (entries: readonly WorkshopEntry[]) => entries.map((e) => e.key)

export const WORKSHOP_SECTIONS: readonly WorkshopSection[] = [
  { id: 'core', title: 'The core writes these', about: 'Every Trust and every Against is one statement: an agent or tool, this predicate, one of these trust contexts. Nothing else is written by the core.', keys: keysOf(CORE_ENTRIES) },
  { id: 'ontology', title: 'In Intuition’s ontology', about: 'Atoms of intuition-box/Ontology’s glossary that this app knows. The mark says which came from AgentScore.', keys: keysOf(ONTOLOGY_ENTRIES) },
  { id: 'ours', title: 'Ours, not yet in the ontology', about: 'Atoms this app uses that the glossary does not list. The draft that adds the first five is docs/ONTOLOGY_PR_DRAFT.md.', keys: [CORE_PREDICATE_KEY, ...NEW_CONTEXT_KEYS, ...keysOf(OURS_ENTRIES)] },
  { id: 'safety', title: 'Your safety taxonomy', about: 'The one report predicate, its categories, and the soft signal with its two values.', keys: ['reportedFor', ...keysOf(SAFETY_ENTRIES)] },
  { id: 'elsewhere', title: 'In use elsewhere (ARP’s tree)', about: 'The plain words four trust contexts were until they became documents. ARP’s tree and tags use them; the core writes nothing on them. Read only.', keys: keysOf(FORMER_CONTEXT_ENTRIES) },
  { id: 'later', title: 'For later', about: 'The post-launch predicates, their wording unchanged. None is needed by the core. Each would be a new pinned document, so look for an atom to reuse first.', keys: keysOf(LATER_ENTRIES) },
]

/** The atoms whose data the page shows as "the format found on chain" (the brief's five). */
export const FORMAT_PROBES: readonly string[] = ['trusts', 'personOpposesAgent', 'resolvedTo', CORE_PREDICATE_KEY, contextKey('AI / Coding')]

/** The labels asked of each network's indexer: every entry's label and its older labels. */
export const WORKSHOP_LABELS: readonly string[] = [...new Set(WORKSHOP_ENTRIES.flatMap((e) => [e.label, ...(e.olderLabels ?? [])]))]

/** Ids this app's files already name for an entry: held equal to the ids derived here by a test. */
export const KNOWN_MAINNET_IDS: Readonly<Record<string, string>> = MAINNET_TERM_IDS

// ── What a read says ─────────────────────────────────────────────────────────────────────────────

/** One atom as the contract answered: does it exist, and its data when it does. */
export interface AtomRead { created: boolean; data: string | null }

/** An atom the network's indexer lists under a label. A hint for reuse: never a status. */
export interface LabelAtom { termId: string; label: string; data: string | null; createdAt: string | null }

export type NetworkRead =
  | {
    status: 'read'
    network: WorkshopNetwork
    chainId: number
    multiVault: string
    /** The block the contract was read at. */
    block: string
    /** When, ISO. */
    readAt: string
    /** By expected id (lowercase). */
    atoms: Record<string, AtomRead>
    /** By exact label; null when the indexer did not answer (the contract's answers above still stand). */
    labels: Record<string, LabelAtom[]> | null
  }
  | { status: 'unread'; network: WorkshopNetwork; chainId: number; error: string }

export type WorkshopRead = Record<WorkshopNetwork, NetworkRead>

/** Does this network hold the entry's exact atom? `null` when the network was not read. */
export function heldOn(e: WorkshopEntry, read: NetworkRead): boolean | null {
  if (read.status !== 'read') return null
  const atom = read.atoms[e.expectedId.toLowerCase()]
  return atom ? atom.created : null
}

export type BothNetworks = 'both' | 'testnet-only' | 'mainnet-only' | 'neither' | 'unread'

/** One atom, one id: which networks hold the exact id. */
export function onBoth(e: WorkshopEntry, read: WorkshopRead): BothNetworks {
  const t = heldOn(e, read.testnet)
  const m = heldOn(e, read.mainnet)
  if (t === null || m === null) return 'unread'
  return t && m ? 'both' : t ? 'testnet-only' : m ? 'mainnet-only' : 'neither'
}

export interface OtherAtom extends LabelAtom {
  /** The label is the entry's own, letter for letter (not an older label). */
  sameLabel: boolean
  format: AtomFormat | null
  /** "Use this one": the reuse the page recommends before creating (see `otherAtoms`). */
  useThis: boolean
}

/**
 * The atoms on a network that carry the entry's label (or an older label of it) under ANOTHER id.
 * Never this atom, never "registered".
 *
 * "Use this one" (reuse first, thesis §9) is said of the oldest atom whose label is the entry's own
 * when the entry's exact atom is on NEITHER network: then nothing ties the entry to its id yet, and
 * an atom people may already use is better than a second one. When the other network holds the
 * exact atom, creating the same data here gives the same id, and that is what the page says instead.
 */
export function otherAtoms(e: WorkshopEntry, read: NetworkRead, both: BothNetworks): OtherAtom[] {
  if (read.status !== 'read' || !read.labels) return []
  const labels = [e.label, ...(e.olderLabels ?? [])]
  const rows = labels.flatMap((l) => read.labels![l] ?? []).filter((a) => a.termId.toLowerCase() !== e.expectedId.toLowerCase())
  const firstSame = both === 'neither' ? rows.find((a) => a.label === e.label) : undefined
  return rows.map((a) => ({ ...a, sameLabel: a.label === e.label, format: a.data === null ? null : formatOfData(a.data), useThis: a === firstSame }))
}

/** The exact bytes pinned for a `document` entry (the page shows them before anything is pinned). */
export const documentOf = (e: WorkshopEntry): string | null => (e.payload.kind === 'document' ? thingDocument(e.payload.thing) : null)

/** An image carried inside the document itself (a `data:image/` address), or null. The page draws it: nothing is fetched. */
export function imageInDocument(e: WorkshopEntry): string | null {
  const thing = e.payload.kind === 'document' ? e.payload.thing : e.knownThing ?? null
  return thing && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(thing.image) ? thing.image : null
}

/** The document as the page prints it: the same bytes, an image inside it cut to its first characters with its length said. */
export function documentShown(e: WorkshopEntry): string | null {
  const bytes = documentOf(e)
  const image = imageInDocument(e)
  if (bytes === null || image === null) return bytes
  return bytes.replace(image, `${image.slice(0, 40)}… (${image.length.toLocaleString('en-US')} characters, the image above)`)
}

// ── What an older version of this page left in the browser ───────────────────────────────────────

export interface SavedBefore { network: WorkshopNetwork; name: string; termId: string; note?: string }

/**
 * The ids an older version of the page kept in localStorage (`testnet_termid_<key>`,
 * `mainnet_termid_<key>`, and the two "custom predicates" lists). Read once and shown, so nothing
 * the owner pasted is lost. They decide no status: this function is the only thing that reads them.
 */
export function savedBefore(getItem: (key: string) => string | null): SavedBefore[] {
  const out: SavedBefore[] = []
  for (const network of WORKSHOP_NETWORKS) {
    for (const p of PREDICATE_INVENTORY) {
      const termId = getItem(`${network}_termid_${p.key}`)?.trim()
      if (termId) out.push({ network, name: p.mainnet, termId })
    }
    try {
      const custom = JSON.parse(getItem(`${network}_custom_predicates`) ?? '[]') as unknown
      if (Array.isArray(custom)) {
        for (const c of custom as Array<{ name?: unknown; termId?: unknown; notes?: unknown }>) {
          if (typeof c?.name !== 'string' || !c.name.trim()) continue
          out.push({ network, name: c.name.trim(), termId: typeof c.termId === 'string' ? c.termId.trim() : '', ...(typeof c.notes === 'string' && c.notes.trim() ? { note: c.notes.trim() } : {}) })
        }
      }
    } catch {
      // not a list: nothing to show from it
    }
  }
  return out
}

// ── Words ────────────────────────────────────────────────────────────────────────────────────────

export const shortId = (id: string) => (id.length > 20 ? `${id.slice(0, 10)}…${id.slice(-6)}` : id)

export const WORKSHOP_COPY = {
  title: 'Predicate workshop',
  lead: 'The atoms the core writes and knows, read from both chains: which exist, under which id, and what is still to create.',
  reading: 'Reading both chains…',
  readLine: (name: string, multiVault: string, block: string, at: string) => `Read from ${name}’s MultiVault ${shortId(multiVault)} at block ${block}, ${at}.`,
  unread: (name: string) => `Couldn’t read ${name} right now. No status is shown for it.`,
  labelsUnread: 'The indexer did not answer, so atoms that share a label are not listed. Every status below is still the contract’s.',
  again: 'Read again',
  formatTitle: 'The format found on chain',
  formatAbout: 'The data of five canonical atoms, as this network’s contract holds them. A new entry is created in the ontology’s format: a pinned Thing document behind an ipfs:// address.',
  formatMissing: (other: string) => `not on this network (${other} holds it)`,
  held: (name: string) => `On ${name}: yes, this exact atom.`,
  missing: (name: string) => `Not on ${name}.`,
  statusUnread: 'not read',
  both: {
    both: 'One id on both networks.',
    'testnet-only': 'On testnet only. Mainnet does not hold this id.',
    'mainnet-only': 'On mainnet only. Testnet does not hold this id.',
    neither: 'On neither network yet.',
    unread: 'One of the two networks was not read.',
  } as Record<BothNetworks, string>,
  different: (id: string) => `A different atom has this label: ${id}`,
  differentOlder: (label: string, id: string) => `A different atom has the older label “${label}”: ${id}`,
  useThis: 'Use this one',
  reuseTitle: 'Reuse first',
  reuseSameData: (other: string) => `${other} holds this exact atom. Created here from the same data, it gets the same id.`,
  reuseNone: (name: string) => `No atom on ${name} has this label.`,
  reuseSome: (name: string) => `Atoms on ${name} with this label:`,
  fromAgentScore: 'From AgentScore',
  inGlossary: 'In the glossary',
  expected: 'Expected id',
  showDocument: 'The document',
  replaces: (word: string) => `A document since Etap 14l. Until then this trust context was the plain word “${word}”, listed under “In use elsewhere”.`,
  imagePartOfId: 'The image is inside the document, so it is part of the id: another image would be another atom.',
  readOnly: 'Read only: nothing to create here.',
  imageAlt: (label: string) => `The image of ${label}`,
  savedTitle: 'Saved in this browser before',
  savedAbout: 'Ids an older version of this page kept in this browser. They are shown so nothing is lost, and they decide no status.',
  savedNoId: 'no id saved',
  create: 'Create it',
  createClose: 'Close',
  connect: 'Connect a wallet to simulate and sign.',
  prepare: (needsPin: boolean) => (needsPin ? 'Pin the document and simulate' : 'Simulate'),
  preparing: 'Working…',
  pinned: 'Pinned: the address answered is the derived one.',
  pinMismatch: (uri: string) => `Pinned under ${uri}, not the derived address, so there is nothing to sign.`,
  pinError: (error: string) => (error === 'pin_not_configured' ? 'No pin service is configured, so the document cannot be pinned and there is nothing to sign.' : error === 'rate_limited' ? 'Too many requests, try again shortly.' : 'The pin service did not pin it, so there is nothing to sign.'),
  simFailed: (error: string) => `The simulation did not go through (${error}), so there is nothing to sign.`,
  total: (total: string, currency: string, name: string) => `Creating this atom on ${name} costs ${total} ${currency}, plus gas: the contract’s creation cost. Nothing is deposited, so there is no fee.`,
  sharesAfterSim: (shares: string) => `Simulated from your wallet, nothing sent. Your shares on it afterwards: ${shares}.`,
  sharesNotZero: 'The simulation leaves the creator with shares, so there is nothing to sign.',
  walletShort: (have: string, need: string, currency: string) => `Your wallet holds ${have} ${currency}. This needs ${need} ${currency} with gas.`,
  wrongChainTestnet: 'Switch the wallet to Intuition Testnet to sign.',
  wrongChainMainnet: (onName: string, chainId: number | undefined) => `Your wallet is on ${onName}${chainId === undefined ? '' : ` (chain ${chainId})`}. The sign button appears when it is on Intuition mainnet (chain ${NETWORK_FACTS.mainnet.chainId}).`,
  sign: (name: string, chainId: number) => `Sign on ${name} (chain ${chainId}): create 1 atom`,
  confirmTitle: 'Confirm: this is mainnet',
  confirm: (label: string, total: string) => `You are about to create “${label}” on Intuition mainnet (chain ${NETWORK_FACTS.mainnet.chainId}). It costs ${total} TRUST plus gas, paid from your wallet. An atom cannot be changed or removed.`,
  confirmYes: (total: string) => `Yes, create it on Intuition mainnet for ${total} TRUST`,
  confirmNo: 'Cancel',
  signing: 'Waiting for your wallet, then for the transaction…',
  signNote: 'One signature in your wallet. Nothing is deposited for anyone.',
  rejected: 'Not signed. Nothing was sent.',
  failed: (why: string) => `The transaction did not go through: ${why}`,
  done: (shares: string) => `Created: the contract now has this atom. Your shares on it: ${shares}.`,
  doneMissing: 'The transaction is confirmed, but the contract does not show the atom yet. Press Read again.',
  doneUnread: 'The transaction is confirmed. Couldn’t read the atom back right now; press Read again.',
} as const

/** The network a chain id names, for the "your wallet is on …" line. */
export function chainName(chainId: number | undefined): string {
  if (chainId === NETWORK_FACTS.testnet.chainId) return NETWORK_FACTS.testnet.name
  if (chainId === NETWORK_FACTS.mainnet.chainId) return NETWORK_FACTS.mainnet.name
  return chainId === undefined ? 'no network' : 'another network'
}
