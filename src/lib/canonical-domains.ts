/**
 * Canonical Domain Registry — single source of truth for the attest picker.
 * ──────────────────────────────────────────────────────────────────────────
 * The canonical trust contexts of AgentScore, with everything needed to attest
 * against them on-chain. How many there are is this list's length: no screen and
 * no document types the number.
 *
 *  - The first eight (Etap 2a) — atoms with a rich Thing document.
 *  - Four added in Etap 14e (docs/TRUST_CONTEXTS_V2.md, proposal A, the owner's
 *    decision of 2026-12-15): Design / Creative, Payments / Commerce,
 *    Infrastructure / Data, Automation / Browser. Until Etap 14l they were the
 *    plain-word atoms `design`, `payment`, `infrastructure`, `automation`, shown
 *    under a display name. Since Etap 14l (Part B) each is a pinned Thing document
 *    like the first eight, named by its shown name (docs/contexts-v2/, created by
 *    the owner on both networks and read on both on 2026-12-20: `isTermCreated`
 *    true, the atom's data the document's address). Nobody had spoken in the four,
 *    so no statement was left on a plain word. The word stays in `formerNames`:
 *    the gate's `area` and `/domains?context=` still take it.
 *    New entries go at the END: the order of the older ones is read by ties and lists.
 *
 *  - `label` — the name the app shows and the gate answers with: the on-chain
 *    atom's label, for every context since Etap 14l.
 *  - `onChainLabel` — the atom's own label on chain, equal to `label`; the gate
 *    answers it (`areaLabels`). `formerNames` are the plain words the four of
 *    Etap 14e were before Etap 14l; the gate's `area` still takes them.
 *  - `termId`  — deterministic atom id: keccak-derived from the EXACT data
 *    bytes (`payload`), so the SAME payload minted on any Intuition network
 *    yields the SAME term_id. All exist on MAINNET; on TESTNET Energy and
 *    Safety / Identity are not minted yet (read 2026-12-15) — a missing one is
 *    created on first attest from `payload` (create-if-missing).
 *  - `payload` — exact atom data string recovered from the atoms (`atom.data`):
 *    an ipfs:// URI pointing to the rich Thing JSON, or the plain word.
 *    DO NOT edit — any byte change breaks the term_id (unit-tested).
 *  - `emoji` / `color` — UI hints for the attest picker.
 *
 * Curator provenance: buckets minted by 0x665e3192… (first 3) and community
 * curators (see project memory: canonical domain taxonomy).
 *
 * TODO (post-merge, not done): `domain-aliases.ts` still defines its own
 * overlapping bucket list (`CANONICAL_DOMAINS`) instead of importing this
 * registry. NOT a trivial swap — the shapes have diverged:
 *   - `CanonicalDomain` (domain-aliases.ts) carries a `status:
 *     'canonical' | 'pending_canonical'` axis and allows `termId: null`;
 *     `skill-domain-map.test.ts` asserts exactly that (Agriculture/Energy/
 *     Safety → status 'pending_canonical', termId null).
 *   - `CanonicalDomainDef` (this file) has no `status` field and all 8
 *     term_ids populated (Agriculture/Energy/Safety were minted on mainnet
 *     14 Jun — see project memory), because this registry answers a
 *     different question (attest-picker: mint-if-missing on testnet) than
 *     domain-aliases answers (category-fold: is there a reusable atom at all).
 * Unifying requires either adding a status axis here or reworking the
 * pending_canonical tests in skill-domain-map — do that as its own change,
 * not folded into a merge.
 */

export interface CanonicalDomainDef {
  /** The name shown and answered: the on-chain atom's label exactly (for every context since Etap 14l). */
  label: string
  /** The atom's label on chain. Equal to `label` for every context since Etap 14l; kept because the API answers it (`areaLabels`). */
  onChainLabel: string
  /** Names a request may still use for this context: the plain word of the atom it was until Etap 14l. Never shown, never written. */
  formerNames?: readonly string[]
  /** Deterministic atom term_id (same on testnet + mainnet for this payload). */
  termId: `0x${string}`
  /** Exact atom data bytes (UTF-8 string) — hash(payload) === termId. */
  payload: string
  /** UI hint for the attest picker. */
  emoji: string
  /** UI accent color hint. */
  color: string
}

/**
 * The `is skilled in` predicate — the cross-network canonical skill predicate
 * (same term_id on testnet and mainnet; 69 triples on testnet, verified).
 * Payload is the plain-text label.
 */
export const IS_SKILLED_IN: CanonicalDomainDef = {
  label: 'is skilled in',
  onChainLabel: 'is skilled in',
  termId: '0xe332e7d663cda20970d2e9a9278b6a5be9575c0514379e8574aa61203c549103',
  payload: 'is skilled in',
  emoji: '🔗',
  color: '#8B5CF6',
}

export const CANONICAL_DOMAINS_REGISTRY: readonly CanonicalDomainDef[] = [
  {
    label: 'Crypto / Onchain',
    onChainLabel: 'Crypto / Onchain',
    termId: '0xecc2b1dce5f8269777d9001faa532642691d7038eed3c639f04895ac5b312d42',
    payload: 'ipfs://bafkreigib4dxp6k5b3ld723xpap7cfgwdruipcr4deudf66eizni3jyk4m',
    emoji: '⛓️',
    color: '#C8963C',
  },
  {
    label: 'AI / Coding',
    onChainLabel: 'AI / Coding',
    termId: '0x0caa623ae3f31ffaa9bf4e27acd1c25d1f7fe3a141145fd77c82cd21b4f59226',
    payload: 'ipfs://bafkreicy4ebpm7xs75lzyfom5p42cxkrdsqrwwno25f4ukswr4jer2pski',
    emoji: '🤖',
    color: '#8B5CF6',
  },
  {
    label: 'Knowledge / Productivity',
    onChainLabel: 'Knowledge / Productivity',
    termId: '0x8a0e3710014141458ee303a6cc504704ee3da370450d7f5cd5a898186a2f66e4',
    payload: 'ipfs://bafkreia6sn6rohhw4fmgvqwnwbc2nlm5mggbsvgizbgzlyohoipe25ynbu',
    emoji: '📚',
    color: '#2EE6D6',
  },
  {
    label: 'Social',
    onChainLabel: 'Social',
    termId: '0x9c7db27885e2e35f9a2f674943f61b02f321ea22d91dd48dea6d82647f884a91',
    payload: 'ipfs://bafkreiat5zmk5pbpfddfbxppahslpvijtnzcd3qppp4ju3pamqoazogfxm',
    emoji: '💬',
    color: '#F59E0B',
  },
  {
    label: 'Entertainment',
    onChainLabel: 'Entertainment',
    termId: '0x4e0095d1e2ecfcdccc5abe6e562c513924fb5cddc35c5974ea45327c842618e6',
    payload: 'ipfs://bafkreidgxwuvrmwzrxby4u3aipjkudr6muavhlfhttpkt6hgwa56yamwju',
    emoji: '🎭',
    color: '#EC4899',
  },
  {
    label: 'Agriculture',
    onChainLabel: 'Agriculture',
    termId: '0x19c043b6065719f719ceb67cbbb6989d41d69ba81c3c5cc43327ed7a4a135c0e',
    payload: 'ipfs://bafkreieekb3ysrrn32fp5kpv3ih3mpbaujnhgldk7noylr6inyskfimcze',
    emoji: '🌾',
    color: '#10B981',
  },
  {
    label: 'Energy',
    onChainLabel: 'Energy',
    termId: '0xbfac4ea93d9ffa5126ee9a13d97e5fad326a8aeeec33c95d6f93e311b8818968',
    payload: 'ipfs://bafkreibbqn7czoha6xoy3bbvabi55g6ahb5mom6zu7ql7xxtjeavnlzc6e',
    emoji: '⚡',
    color: '#EAB308',
  },
  {
    label: 'Safety / Identity',
    onChainLabel: 'Safety / Identity',
    termId: '0xa4f404dee0ff69863e6782150aecf688dc6337659da87a3fa0ff0b3ff5214eaf',
    payload: 'ipfs://bafkreieudnbi6mgdx6glax2xvjheqdi4f33rc3eurl4meo2nxhnz5qubxe',
    emoji: '🛡️',
    color: '#EF4444',
  },
  // ── Etap 14e, as documents since Etap 14l (docs/contexts-v2/): the plain word stays a name the gate takes ──
  {
    label: 'Design / Creative',
    onChainLabel: 'Design / Creative',
    termId: '0xcc410ee9d5a56970576ea55cb5b57427335e0dd4533bcced96dac1355c0af258',
    payload: 'ipfs://bafkreig7nd2ag7iskgs36skkheirx5ahdsuuexixkicbw5q5fflml7cr5a',
    formerNames: ['design'],
    emoji: '🎨',
    color: '#A855F7',
  },
  {
    label: 'Payments / Commerce',
    onChainLabel: 'Payments / Commerce',
    termId: '0x529d4af3e9a9c78572ef1cd509ed21e10e5cb9c6cbf90e4c3f2ef66542d36300',
    payload: 'ipfs://bafkreiccxq52xuepkzh6stmu5npvsxla2wftiu27bcd2kk4mgakglqwb6a',
    formerNames: ['payment'],
    emoji: '💳',
    color: '#22C55E',
  },
  {
    label: 'Infrastructure / Data',
    onChainLabel: 'Infrastructure / Data',
    termId: '0x56e67ff52fe7f93f4c87ff6f1fa31d07f2c3f2c1bf5fb694c106224e33741ead',
    payload: 'ipfs://bafkreifspyrzwcysmluuzrarpxhowfkzjwdyyqqozawcrpdljbf5amch64',
    formerNames: ['infrastructure'],
    emoji: '🗄️',
    color: '#38B6FF',
  },
  {
    label: 'Automation / Browser',
    onChainLabel: 'Automation / Browser',
    termId: '0xc7fd91390891924d22710a7ee13e54732e308bd248478a9134cd3dbcafff636b',
    payload: 'ipfs://bafkreiblcx7wim7pfx2uzkz2m2hz76q5z4hrf24bidbgvv4mhmuceojvoe',
    formerNames: ['automation'],
    emoji: '🧭',
    color: '#F97316',
  },
] as const

/** The plain-word atoms the four were until Etap 14l: still on both networks, used by ARP's tree; the core writes nothing on them. */
export const FORMER_CONTEXT_ATOMS: readonly { word: string; termId: `0x${string}`; now: string }[] = [
  { word: 'design', termId: '0x1392c1e72e3408bd41c4d2b670e4ac4371ca30c1b92b43b15d8b25a6954cb066', now: 'Design / Creative' },
  { word: 'payment', termId: '0xdf8da6c901961b14f138e608273e9e2bd3556b8cc8dd26b93002eef1f0a62b21', now: 'Payments / Commerce' },
  { word: 'infrastructure', termId: '0x9e08c80d8ffa7aea2106af03322b54e621446749edc5789102bee4060e333885', now: 'Infrastructure / Data' },
  { word: 'automation', termId: '0x39e20dc1a2c652c61c6038fa4c27eb04468c3e787dabd3d9944e01412b8a0564', now: 'Automation / Browser' },
]
